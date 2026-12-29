// 2026-10-28 (-3) : générateur de QR codes (qrcode-generator, MIT — même fichier que l'application, lx-qrcode.js) pour
// /api/qr (QR des e-mails de bons cadeaux, sans service tiers). wrangler regroupe ce module au déploiement.
import lxQrcode from "../lx-qrcode.js";
// 2026-10-31 (-3, contre-audit bons v2 R1) : rendu de l'e-carte côté serveur (même module que l'application ; présentation
// uniquement, sans DOM au chargement) -> globalThis.LXBon.emailDocument. wrangler regroupe ce fichier au déploiement.
import "../lx-bon-cadeau.js";
// ============================================================
// LUXYRA WORKER — Cloudflare Worker
// Gère : Stripe, Brevo Email/SMS, Clean URLs, Subdomains, SMS Native Link, Slugs salons
// FIX W1: Stripe webhook signature HMAC verification
// FIX W3: Clean routes corrected (mentions-legales, politique-confidentialite)
// FIX W4: "conforme NF525" (not "certifié")
// FIX W5: Basic rate limiting on SMS/email endpoints
// FIX W6: SMS sender .trim() to avoid trailing space
// NEW SMS-NATIVE: /api/sms/generate-link-token + /api/sms/link-device
// FIX W7: Added /suppression-donnees route for Google Play data deletion page
// NEW SLUG (28 avr 2026): /<slug> → /site.html avec window.__SALON_SLUG injecté
// ============================================================

// FIX W5: Simple in-memory rate limiter (per isolate, resets on redeploy)
const RATE_LIMITS = new Map(); // key → {count, resetAt}
function checkRateLimit(key, maxPerMinute) {
  const now = Date.now();
  // 03/11/2026 (contre-audit audience) : table bornée — au-delà de 5 000 clés, purge des entrées expirées ;
  // si elle reste trop grosse (flot de clés), les plus anciennes sont retirées (ordre d'insertion de la Map).
  if (RATE_LIMITS.size > 5000) {
    for (const [k, e] of RATE_LIMITS) { if (now > e.resetAt) RATE_LIMITS.delete(k); }
    if (RATE_LIMITS.size > 20000) { let n = RATE_LIMITS.size - 15000; for (const k of RATE_LIMITS.keys()) { if (n-- <= 0) break; RATE_LIMITS.delete(k); } }
  }
  const entry = RATE_LIMITS.get(key);
  if (!entry || now > entry.resetAt) {
    RATE_LIMITS.set(key, { count: 1, resetAt: now + 60000 });
    return true;
  }
  if (entry.count >= maxPerMinute) return false;
  entry.count++;
  return true;
}

// 03/11/2026 (contre-audit 77e2ca4) : limitation de débit de l'AUDIENCE dans une table À PART, pour qu'un flot de clés
// d'audience ne puisse jamais purger ni remettre à zéro les limites sensibles (sms:, email_*…) de RATE_LIMITS.
// Clé = IP hachée avec un sel aléatoire du jour gardé en mémoire du worker (jamais stocké, renouvelé chaque jour) :
// changer d'en-tête navigateur ne crée plus de nouvelle clé.
const RATE_LIMITS_AUD = new Map();
function checkRateLimitAud(key, maxPerMinute) {
  const now = Date.now();
  if (RATE_LIMITS_AUD.size > 5000) {
    for (const [k, e] of RATE_LIMITS_AUD) { if (now > e.resetAt) RATE_LIMITS_AUD.delete(k); }
    if (RATE_LIMITS_AUD.size > 20000) RATE_LIMITS_AUD.clear();
  }
  const e = RATE_LIMITS_AUD.get(key);
  if (!e || now > e.resetAt) { RATE_LIMITS_AUD.set(key, { count: 1, resetAt: now + 60000 }); return true; }
  if (e.count >= maxPerMinute) return false;
  e.count++;
  return true;
}
let LX_AUD_SEL = { jour: "", sel: "" };
async function lxAudienceCleDebit(request) {
  const ip = request.headers.get("cf-connecting-ip") || "";
  if (!ip) return "?";
  const jour = new Date().toISOString().slice(0, 10);
  if (LX_AUD_SEL.jour !== jour) {
    const r = new Uint8Array(16); crypto.getRandomValues(r);
    LX_AUD_SEL = { jour, sel: Array.from(r).map((b) => b.toString(16).padStart(2, "0")).join("") };
  }
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(LX_AUD_SEL.sel + "|" + ip));
  return Array.from(new Uint8Array(d)).slice(0, 16).map((b) => b.toString(16).padStart(2, "0")).join("");
}

// ============================================================
// 03/11/2026 — MESURE D'AUDIENCE SANS COOKIE (panel « 📊 Audience & clients »)
// Cadre CNIL « mesure d'audience » : aucun cookie ni traceur dans le navigateur, finalité strictement statistique pour
// Luxyra seul, statistiques AGRÉGÉES (compteurs par jour, rubrique, provenance, appareil), aucun recoupement.
// L'IP n'est jamais stockée : seule une empreinte SHA-256 (IP + navigateur) est transmise ; la base la re-hache avec un sel
// aléatoire du jour et efface empreintes et sel dès le lendemain (seul le NOMBRE de visiteurs distincts reste).
// Robots, préchargements et navigateurs « Do Not Track » / « Global Privacy Control » ne sont pas comptés.
// Jamais bloquant : exécuté après la réponse (ctx.waitUntil), toute erreur est ignorée.
// ============================================================
// 15/12/2026 : scripts du site public (jamais chargés par la caisse ni l'administration) servis avec un numéro de version
const LX_JS_VERSIONNES = new Set(["/lx-client-app.js", "/lx-play-banner.js"]);
const LX_AUD_BOTS = /bot|crawl|spider|slurp|preview|facebookexternalhit|embedly|whatsapp|telegram|discord|headless|lighthouse|pingdom|uptime|monitor|curl|wget|python|axios|node-fetch|undici|go-http|java\/|libwww|httpclient|okhttp|scrapy|semrush|ahrefs|mj12|petal|yandex|baidu|applebot|duckduck|inspectiontool|gtmetrix|statuscake|feedfetcher|validator/i;
const LX_AUD_ANNUAIRE = { "coiffeur": "coiffure", "institut-de-beaute": "esthetique", "spa-massage": "spa", "onglerie": "ongles", "extension-de-cils": "regard", "barbier": "barbier" };
const LX_AUD_EXCLUS = new Set(["app", "app-play", "admin", "admin-twa", "proposal", "acompte", "reset-password", "clear", "bons-cadeaux-success",
  "preview-email-confirmation", "annuaire-retrait", "annuaire-retrait-confirmer", "annuaire-gerant", "404", "offline"]);
const LX_AUD_RACINE_AUTRES = new Set(["verif-nf525", "home"]);
const LX_AUD_RACINE_IGNOREES = new Set(["health", "robots", "sitemap", "sitemap-index", "email", "store", "fonts", "icons", "vendor", "docs", "sw", "manifest", "favicon", "unsubscribe", "desinscription"]);
function lxAudiencePage(pathname) {
  let p = String(pathname || "/").toLowerCase().replace(/\/+$/, "").replace(/\.html?$/, "").replace(/^\/+/, "");
  if (p === "" || p === "index") return "accueil";
  const seg = p.split("/");
  if (seg[0] === "api" || seg[0] === "s" || seg[0] === "stop" || seg[0] === "admin" || seg[0] === ".well-known") return null;
  if (LX_AUD_EXCLUS.has(seg[0])) return null;
  if (seg[0] === "recherche" || LX_AUD_ANNUAIRE[seg[0]]) return seg.length <= 2 ? "recherche" : null;
  if (/^(pro|tarifs|sans-commission|nf525-attestation-generale)$/.test(seg[0]) || /^logiciel-/.test(seg[0])) return seg.length === 1 ? "pro" : null;
  if (/^(demo|a-propos|about|migration)$/.test(seg[0])) return seg.length === 1 ? "vitrine" : null; // 03/11 : hors entonnoir « pro »
  if (seg[0] === "inscription") return "inscription";
  if (seg[0] === "blog") return "blog";
  if (/^(cgv|cgu|mentions|mentions-legales|politique-confidentialite|confidentialite|securite-rgpd|securite|rgpd|suppression-donnees|dpa)$/.test(seg[0])) return "legal";
  if (seg[0] === "compte" || seg[0] === "client") return "espace_client";
  if (seg[0] === "aide") return "aide";
  if (seg[0] === "site" || seg[0] === "bons-cadeaux") return "etablissement";
  // 03/11 (contre-audit) : pages racine connues qui ne sont PAS des pages d'établissement
  if (LX_AUD_RACINE_AUTRES.has(seg[0])) return "autre";
  if (LX_AUD_RACINE_IGNOREES.has(seg[0])) return null;
  if (seg.length === 1 || (seg.length === 2 && seg[1] === "reserver")) return /^[a-z0-9-]{2,80}$/.test(seg[0]) ? "etablissement" : null;
  return "autre";
}
function lxAudienceSource(ref) {
  if (!ref) return "direct";
  let h = "";
  try { const u = new URL(ref); h = u.hostname.toLowerCase(); if (u.protocol === "android-app:") h = u.hostname.toLowerCase(); } catch (_) { return "direct"; }
  if (h === "luxyra.fr" || h.endsWith(".luxyra.fr")) return "interne";
  if (/(^|\.)google\.[a-z.]+$/.test(h) || h === "com.google.android.googlequicksearchbox") return "google";
  if (/(^|\.)bing\.com$/.test(h)) return "bing";
  if (/(^|\.)(duckduckgo\.com|qwant\.com|ecosia\.org|yahoo\.[a-z.]+|search\.brave\.com|startpage\.com|yandex\.[a-z.]+|lilo\.org)$/.test(h)) return "autres_moteurs";
  if (/(^|\.)(facebook\.com|fb\.com|instagram\.com|t\.co|twitter\.com|x\.com|linkedin\.com|lnkd\.in|pinterest\.[a-z.]+|tiktok\.com|snapchat\.com|youtube\.com|whatsapp\.com|messenger\.com)$/.test(h)) return "reseaux";
  return "autres_sites";
}
function lxAudienceRefuse(request) {
  const ua = request.headers.get("user-agent") || "";
  if (!ua || LX_AUD_BOTS.test(ua)) return true;
  if (/prefetch|prerender/i.test(request.headers.get("sec-purpose") || request.headers.get("purpose") || "")) return true;
  if (request.headers.get("dnt") === "1" || request.headers.get("sec-gpc") === "1") return true;
  return false;
}
async function lxAudienceEmpreinte(request) {
  const ip = request.headers.get("cf-connecting-ip") || "";
  if (!ip) return null;
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(ip + "|" + (request.headers.get("user-agent") || "")));
  return Array.from(new Uint8Array(d)).map((b) => b.toString(16).padStart(2, "0")).join("");
}
// 14/12/2026 : mesure fiabilisée. Une page vue n'est plus comptée à l'envoi de la page (les robots qui se font passer
// pour un navigateur gonflaient les chiffres) mais quand le navigateur confirme l'affichage : un petit script ajouté à la
// page appelle POST /api/audience/vue après 1,5 s d'affichage réel. Toujours sans cookie ni traceur ni identifiant.
// À l'envoi de la page on ne tient plus que trois compteurs journaliers (lx_audience_brut) : page servie à un navigateur
// apparent, robot déclaré écarté, accès depuis un centre de données écarté.
const LX_AUD_IA = /chatgpt|gptbot|oai-search|openai|claude|anthropic|perplexity|cohere|bytedance|bytespider|meta-external|ccbot|diffbot|dataforseo|googleother|google-extended|amazonbot|youbot|mistral|phind|kagi|timpi|omgili|imagesift|playwright|puppeteer|selenium|phantomjs|httrack|scraper|fetch\/|http_request|guzzle|ruby|perl|php\//i;
// Hébergeurs et centres de données (un particulier n'arrive pas de là). Akamai, Cloudflare et Fastly ne sont PAS listés :
// le Relais privé d'Apple (iPhone, Mac) sort par leurs réseaux.
const LX_AUD_CENTRES = /amazon|aws|google|microsoft|azure|ovh|digitalocean|hetzner|linode|vultr|scaleway|online s\.?a\.?s|contabo|leaseweb|alibaba|tencent|oracle|datacamp|m247|choopa|hostinger|ionos|gcore|huawei|bytedance|facebook|meta platforms|servers|server|hosting|hosted|datacenter|data center|colocation|vps|cloud|dedicated|cdn77|packet|equinix|zenlayer|psychz|quadranet|colocrossing|netcup|strato|aruba|hostwinds|interserver|limestone|worldstream|serverius|g-core|kamatera|upcloud|latitude|oxylabs|bright data|proxy/i;
function lxAudienceCentre(request) {
  try { const o = String((request.cf && request.cf.asOrganization) || ""); return !!o && LX_AUD_CENTRES.test(o); } catch (_) { return false; }
}
function lxAudienceRobotDeclare(request) {
  const ua = request.headers.get("user-agent") || "";
  return !ua || LX_AUD_BOTS.test(ua) || LX_AUD_IA.test(ua);
}
function lxAudienceBrut(env, nature) {
  return fetch(`${CONFIG.SUPABASE_URL}/rest/v1/rpc/lx_audience_brut`, { method: "POST", headers: _sbHeaders(env), body: JSON.stringify({ p_nature: nature }) }).catch(() => null);
}
const LX_AUD_SCRIPT = '<script>(function(){try{if(navigator.webdriver)return;var e=function(){try{navigator.sendBeacon("/api/audience/vue",new Blob([JSON.stringify({p:location.pathname,r:document.referrer||""})],{type:"application/json"}))}catch(_){}};var v=function(){if(document.visibilityState==="visible"){document.removeEventListener("visibilitychange",v);setTimeout(e,1500)}};if(document.visibilityState==="visible")setTimeout(e,1500);else document.addEventListener("visibilitychange",v)}catch(_){}})();</script>';
// À l'envoi d'une page : compteur journalier + ajout du script de confirmation. Rend la réponse (modifiée ou non).
function lxAudienceVue(request, url, rep, env, ctx) {
  if (!ctx || typeof ctx.waitUntil !== "function" || !env || !env.SUPABASE_SERVICE_KEY) return rep;
  if (url.hostname !== "luxyra.fr" || request.method !== "GET" || !rep || rep.status !== 200) return rep;
  if (!/text\/html/i.test(rep.headers.get("content-type") || "")) return rep;
  if (!lxAudiencePage(url.pathname)) return rep;
  if (/prefetch|prerender/i.test(request.headers.get("sec-purpose") || request.headers.get("purpose") || "")) return rep;
  if (request.headers.get("dnt") === "1" || request.headers.get("sec-gpc") === "1") return rep;
  const nature = lxAudienceRobotDeclare(request) ? "robot_declare" : (lxAudienceCentre(request) ? "centre_donnees" : "page");
  ctx.waitUntil((async () => {
    try { if (checkRateLimitAud("audb:" + (await lxAudienceCleDebit(request)), 240)) await lxAudienceBrut(env, nature); } catch (_) { /* jamais bloquant */ }
  })());
  if (nature !== "page") return rep;
  // pas d'ajout sur une page qui porte sa propre règle de sécurité de contenu (le script y serait refusé)
  if (rep.headers.get("content-security-policy") || typeof HTMLRewriter === "undefined") return rep;
  try {
    return new HTMLRewriter().on("body", { element(el) { el.append(LX_AUD_SCRIPT, { html: true }); } }).transform(rep);
  } catch (_) { return rep; }
}
// POST /api/audience/vue {p, r} — envoyé par la page elle-même après 1,5 s d'affichage réel (aucun cookie, aucun identifiant).
async function handleAudienceVue(request, env, ctx) {
  const vide = new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
  try {
    if (lxAudienceRefuse(request) || LX_AUD_IA.test(request.headers.get("user-agent") || "") || lxAudienceCentre(request) || !env.SUPABASE_SERVICE_KEY) return vide;
    const sfs = request.headers.get("sec-fetch-site") || "", org = request.headers.get("origin") || "";
    if (!(sfs === "same-origin" || org === "https://luxyra.fr")) return vide;
    const b = await request.json().catch(() => ({}));
    const chemin = String((b && b.p) || "").slice(0, 200);
    if (!chemin.startsWith("/")) return vide;
    const page = lxAudiencePage(chemin);
    if (!page) return vide;
    const ua = request.headers.get("user-agent") || "";
    const args = { p_page: page, p_source: lxAudienceSource(String((b && b.r) || "").slice(0, 300)),
                   p_appareil: /Mobi|Android|iPhone|iPad|iPod/i.test(ua) ? "mobile" : "ordinateur", p_ph: null };
    const ann = page === "recherche" ? chemin.toLowerCase().match(/^\/([a-z-]+)\/([a-z0-9-]{2,80})\/?$/) : null;
    const travail = (async () => {
      try {
        args.p_ph = await lxAudienceEmpreinte(request);
        // 03/11 (contre-audit 77e2ca4) : table de limitation à part, clé = IP hachée avec le sel du jour
        if (!checkRateLimitAud("aud:" + (await lxAudienceCleDebit(request)), 120)) return;
        await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/rpc/lx_audience_vue`, { method: "POST", headers: _sbHeaders(env), body: JSON.stringify(args) });
        if (ann && LX_AUD_ANNUAIRE[ann[1]]) {
          await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/rpc/lx_audience_recherche`, { method: "POST", headers: _sbHeaders(env),
            body: JSON.stringify(Object.assign({ p_origine: "annuaire", p_metier: LX_AUD_ANNUAIRE[ann[1]], p_ville: ann[2], p_nb: null },
              lxAudCommuneArgs(await lxAudienceCommune(ann[2])))) });
        }
      } catch (_) { /* jamais bloquant */ }
    })();
    if (ctx && typeof ctx.waitUntil === "function") ctx.waitUntil(travail); else await travail;
  } catch (_) { /* jamais bloquant */ }
  return vide;
}
// POST /api/audience/recherche {metier, ville, nb} — envoyé par recherche.html après une recherche (aucun cookie, aucun
// identifiant) ; la base ne garde que métier connu + commune connue (sinon « autre ») + « avec / sans résultat ».
async function handleAudienceRecherche(request, env, ctx) {
  const vide = new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
  try {
    if (lxAudienceRefuse(request) || !env.SUPABASE_SERVICE_KEY) return vide;
    // 03/11 (contre-audit) : seulement depuis les pages de luxyra.fr (évite le gonflement des statistiques par un tiers)
    const sfs = request.headers.get("sec-fetch-site") || "", org = request.headers.get("origin") || "";
    if (!(sfs === "same-origin" || org === "https://luxyra.fr")) return vide;
    // 03/11 (contre-audit 77e2ca4) : le corps (petit) est lu tout de suite ; la réponse 204 part immédiatement et
    // la limitation, l'appel geo.api.gouv.fr et l'écriture en base se font après (ctx.waitUntil).
    const b = await request.json().catch(() => ({}));
    const travail = (async () => {
      try {
        if (!checkRateLimitAud("audr:" + (await lxAudienceCleDebit(request)), 30)) return;
        const nb = Number.isFinite(Number(b && b.nb)) ? Math.max(0, Math.min(100000, Math.floor(Number(b.nb)))) : null;
        const ville = String((b && b.ville) || "").slice(0, 80);
        await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/rpc/lx_audience_recherche`, { method: "POST", headers: _sbHeaders(env),
          body: JSON.stringify(Object.assign({ p_origine: "recherche", p_metier: String((b && b.metier) || "").slice(0, 30), p_ville: ville, p_nb: nb },
            lxAudCommuneArgs(await lxAudienceCommune(ville)))) });
      } catch (_) { /* jamais bloquant */ }
    })();
    if (ctx && typeof ctx.waitUntil === "function") ctx.waitUntil(travail); else await travail;
  } catch (_) { /* jamais bloquant */ }
  return vide;
}
// 03/11/2026 (contre-audit) : ville saisie -> commune OFFICIELLE via l'API publique de l'État geo.api.gouv.fr (base INSEE).
// Appel fait par notre serveur (aucune donnée du visiteur transmise : seulement le nom de ville ou le code postal saisi).
// Nom : correspondance exacte (sans accents ni casse) avec la commune la plus peuplée ; code postal : commune la plus peuplée.
// Sans réponse dans les 2,5 s ou sans correspondance : null (la base garde alors sa règle « commune connue, sinon autre »).
const LX_AUD_COMMUNES = new Map();
let LX_AUD_GEO_KO_JUSQUA = 0; // 03/11 (contre-audit 77e2ca4) : service indisponible -> plus d'appel pendant 60 s
function lxAudSlug(v) { return String(v || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, ""); }
async function lxAudienceCommune(saisie) {
  const s = lxAudSlug(saisie).slice(0, 80);
  if (!s || s.length < 2) return null;
  if (LX_AUD_COMMUNES.has(s)) return LX_AUD_COMMUNES.get(s);
  if (Date.now() < LX_AUD_GEO_KO_JUSQUA) return null;
  let res = null;
  try {
    const cp = /^[0-9]{5}$/.test(s) ? s : null;
    const q = cp ? "codePostal=" + cp : "nom=" + encodeURIComponent(s.replace(/-/g, " ")) + "&boost=population&limit=10";
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 2500);
    try {
      const r = await fetch("https://geo.api.gouv.fr/communes?" + q + "&fields=nom,code,codeDepartement,population&format=json", { signal: ctl.signal });
      if (!r.ok) { LX_AUD_GEO_KO_JUSQUA = Date.now() + 60000; return null; } // erreur du service : pas de mise en cache
      const l = (await r.json()) || []; // le délai de 2,5 s couvre aussi la lecture du corps
      const ok = (Array.isArray(l) ? l : []).filter((c) => c && c.code && c.nom && c.codeDepartement && (cp || lxAudSlug(c.nom) === s))
        .sort((a, b) => (Number(b.population) || 0) - (Number(a.population) || 0));
      if (ok.length) res = { code: String(ok[0].code), nom: String(ok[0].nom).slice(0, 80), dep: String(ok[0].codeDepartement) };
    } finally { clearTimeout(t); }
  } catch (_) { LX_AUD_GEO_KO_JUSQUA = Date.now() + 60000; return null; }
  if (LX_AUD_COMMUNES.size > 3000) LX_AUD_COMMUNES.clear();
  LX_AUD_COMMUNES.set(s, res);
  return res;
}
function lxAudCommuneArgs(c) { return c ? { p_commune_code: c.code, p_commune_nom: c.nom, p_commune_dep: c.dep } : {}; }

const CONFIG = {
  SUPABASE_URL: "https://kxdgjtvrkwugbifgppai.supabase.co",
  // Cle ANON (publique — deja exposee dans luxyra-supabase.js / le navigateur).
  // Utilisee UNIQUEMENT pour le SSR SEO : la RLS garantit qu'on ne lit que du
  // public. Ne JAMAIS s'en servir pour une ecriture privilegiee.
  SUPABASE_ANON_KEY: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imt4ZGdqdHZya3d1Z2JpZmdwcGFpIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzMwNDE2NTgsImV4cCI6MjA4ODYxNzY1OH0.J3jVuoHSWA0wXyaWxiRzILEWVNr8hbbgVYg73UEDTuI",
  PRICE_ESSENTIAL: "price_1TIBRRPk42Psx94TsYdIG0UF",
  PRICE_PRO: "price_1TIBROPk42Psx94Tjr6g8OEF",
  // Tarif "Pro Fondateur" — 14,99€/mois à vie pour les 100 premiers Pro
  // Stripe lookup_key: pro_founder_monthly_eur
  PRICE_PRO_FOUNDER: "price_1TXTu6Pk42Psx94TokzLzD33",
};

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};

// ============================================================
// reportWorkerError : helper pour logger les erreurs serveur Cloudflare
// dans server_errors via Supabase REST. Non-throwing (best-effort).
// ============================================================
async function reportWorkerError(env, source, error, context, severity) {
  try {
    const msg = error && error.message ? String(error.message).slice(0, 800) : String(error || "Unknown error").slice(0, 800);
    const stack = error && error.stack ? String(error.stack).slice(0, 3000) : null;
    const sbKey = env.SUPABASE_SERVICE_KEY;
    if (!sbKey) return; // si pas de clé, on log juste en console
    await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/rpc/report_server_error`, {
      method: "POST",
      headers: {
        "apikey": sbKey,
        "Authorization": `Bearer ${sbKey}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        p_source: String(source || "worker:unknown").slice(0, 200),
        p_message: msg,
        p_severity: severity || "error",
        p_stack: stack,
        p_context: context || null
      })
    }).catch(function(e){ console.warn("[reportWorkerError] POST failed:", e?.message); });
  } catch (e) {
    console.error("[reportWorkerError] exception:", e?.message);
  }
}

// /health endpoint pour monitoring externe (UptimeRobot, Better Stack)
// Renvoie 200 si tout va bien, 503 si le système de monitoring lui-même est dégradé.
// Couvre : heartbeat PG, Cloudflare worker en vie, DB Supabase accessible.
async function handleHealth(request, env) {
  const url = "https://kxdgjtvrkwugbifgppai.supabase.co/rest/v1/rpc/get_monitoring_status";
  // 2026-10-14 SECURITE : get_monitoring_status n'est plus exécutable par anon -> appel avec la clé service
  const SB_ANON = env.SUPABASE_SERVICE_KEY || env.SUPABASE_ANON_KEY || "";
  try {
    const r = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "apikey": SB_ANON,
        "Authorization": "Bearer " + SB_ANON
      },
      body: "{}"
    });
    if (!r.ok) {
      return new Response(JSON.stringify({ status: "degraded", reason: "supabase_unreachable", code: r.status }), {
        status: 503,
        headers: { "Content-Type": "application/json", "Cache-Control": "no-store" }
      });
    }
    const data = await r.json();
    const ok = data && data.alive === true;
    return new Response(JSON.stringify(Object.assign({ worker: "alive" }, data || {})), {
      status: ok ? 200 : 503,
      headers: { "Content-Type": "application/json", "Cache-Control": "no-store" }
    });
  } catch (e) {
    return new Response(JSON.stringify({ status: "down", reason: "exception", message: String(e && e.message || e).slice(0, 200) }), {
      status: 503,
      headers: { "Content-Type": "application/json", "Cache-Control": "no-store" }
    });
  }
}

// Wrapper séparé pour les handlers /api/* (séparé pour clarté)
async function __wrappedApiHandler(request, url, env) {
    try {
      // SECURITE 2026-10-08 : routes d'un salon -> proprietaire du salon (ou appel serveur / admin)
      if (request.method === "POST" && LX_ROUTES_SALON.has(url.pathname)) {
        const _b = await lxBodyCopie(request);
        const _refus = await lxGuardSalon(request, env, _b && _b.salon_id);
        if (_refus) return _refus;
      }
      // Endpoint /health (GET) — monitoring externe
      if (url.pathname === "/health" || url.pathname === "/api/health") return await handleHealth(request, env);
      if (url.pathname === "/api/qr" && request.method === "GET") return handleQr(url); // 2026-10-28 (-3)
      // 02/11/2026 (conformité) : adresse IP publique du signataire du contrat, lue par Luxyra (plus de service tiers ipify)
      if (url.pathname === "/api/mon-ip" && request.method === "GET") return new Response(JSON.stringify({ ip: String(request.headers.get("cf-connecting-ip") || "").slice(0, 64) }), { headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
      if (url.pathname.startsWith("/api/qr/t/") && request.method === "GET") return await handleQrJeton(url, env); // 2026-10-31 (-3) R3
      if (url.pathname === "/api/bons/ecarte" && request.method === "POST") return await handleBonEcarte(request, env); // 2026-10-31 (-3) R1
      // 2026-10-31 : factures d'abonnement Luxyra (rendu FR complet, lien signé, envoi à l'abonné, Stripe en français)
      if (url.pathname === "/api/factures-luxyra/voir" && request.method === "GET") return await handleFactureLuxyraVoir(url, env);
      if (url.pathname === "/api/factures-luxyra/html" && request.method === "POST") return await handleFactureLuxyraHtml(request, env);
      if (url.pathname === "/api/factures-luxyra/envoyer" && request.method === "POST") return await handleFactureLuxyraEnvoyer(request, env);
      if (url.pathname === "/api/stripe/locale-fr" && request.method === "POST") return await handleStripeLocaleFr(request, env);
      if (url.pathname === "/api/stripe/create-checkout" && request.method === "POST") return await handleCreateCheckout(request, env);
      if (url.pathname === "/api/stripe/webhook" && request.method === "POST") return await handleWebhook(request, env);
      if (url.pathname === "/api/siret" && request.method === "GET") return await handleSiret(request, env);
      if (url.pathname.startsWith("/api/e/o/") && request.method === "GET") return await handlePixelOuverture(request, env, url);
      if (url.pathname === "/api/stripe/webhook-connect" && request.method === "POST") return await handleWebhookConnect(request, env);
      if (url.pathname === "/api/brevo/sms-event" && request.method === "POST") return await handleBrevoSmsEvent(request, env);
      // 2026-10-17 : webhook global Brevo (réponses STOP / START aux SMS publicitaires)
      if (url.pathname === "/api/brevo/sms-stop" && request.method === "POST") return await handleBrevoSmsStopWebhook(request, env);
      if (url.pathname === "/api/sms/recharge-auto" && request.method === "POST") return await handleSmsRechargeAuto(request, env);
      // 2026-10-27 : envoi automatique des documents comptables au comptable de l'établissement (route salon)
      if (url.pathname === "/api/compta/envoi" && request.method === "POST") return await handleComptaEnvoi(request, env);
      if (url.pathname === "/api/stripe/portal" && request.method === "POST") return await handlePortal(request, env);
      if (url.pathname === "/api/stripe/switch-plan" && request.method === "POST") return await handleSwitchPlan(request, env);
      if (url.pathname === "/api/admin/offer-month" && request.method === "POST") return await handleOfferMonth(request, env);
      if (url.pathname === "/api/admin/stripe" && request.method === "POST") return await handleAdminStripe(request, env);
      if (url.pathname === "/api/admin/email-etablissement" && request.method === "POST") return await handleAdminEmailEtablissement(request, env); // admin lot 4 : message commercial aux établissements
      // 2026-10-15 : crédits restants du compte Brevo Luxyra (admin seulement, lecture seule)
      if (url.pathname === "/api/admin/brevo" && request.method === "GET") return await handleAdminBrevo(request, env, url);
      // 2026-10-17 soir : STOP SMS — réinscription d'un numéro, déblocage Brevo des rappels (admin ou x-lx-internal)
      if (url.pathname === "/api/admin/sms-stop" && request.method === "POST") return await handleAdminSmsStop(request, env);
      if (url.pathname === "/api/admin/connexion" && request.method === "POST") return await handleAdminConnexion(request, env); // 31/10 audit M3
      if (url.pathname === "/api/admin/csp-rapport" && request.method === "POST") return await handleCspRapport(request, env); // 31/10 lot B
      // 2026-10-15 : statistiques e-mails Brevo (7 / 30 j) et état des automatismes GitHub (admin seulement, lecture seule)
      if (url.pathname === "/api/admin/brevo-emails" && request.method === "GET") return await handleAdminBrevoEmails(request, env, url);
      if (url.pathname === "/api/admin/github-actions" && request.method === "GET") return await handleAdminGithubActions(request, env, url);
      // Stripe Connect
      if (url.pathname === "/api/stripe/connect-onboard" && request.method === "POST") return await handleConnectOnboard(request, env);
      if (url.pathname === "/api/stripe/connect-status" && request.method === "POST") return await handleConnectStatus(request, env);
      if (url.pathname === "/api/stripe/connect-dashboard" && request.method === "POST") return await handleConnectDashboard(request, env);
      if (url.pathname === "/api/stripe/connect-payment" && request.method === "POST") return await handleConnectPayment(request, env);
      // 2026-10-08 : Click & Collect
      if (url.pathname === "/api/cc/commande" && request.method === "POST") return await handleCcCommande(request, env);
      if (url.pathname === "/api/cc/finalize" && request.method === "POST") return await handleCcFinalize(request, env);
      if (url.pathname === "/api/cc/action" && request.method === "POST") return await handleCcAction(request, env);
      if (url.pathname === "/api/client/commandes" && request.method === "POST") return await handleClientCommandes(request, env);
      // 2026-10-14 audit : bons cadeaux (succès + espace client) et avis du client
      if (url.pathname === "/api/bons-cadeaux/statut" && request.method === "POST") return await handleBonCadeauStatut(request, env);
      if (url.pathname === "/api/client/bons-cadeaux" && request.method === "POST") return await handleClientBonsCadeaux(request, env);
      if (url.pathname === "/api/client/avis" && request.method === "POST") return await handleClientAvis(request, env);
      // FIX 2026-05-13 : Export NF525 (conservation 6 ans / audit fiscal)
      if (url.pathname === "/api/admin/export-nf525" && request.method === "POST") return await handleExportNF525(request, env);
      // FIX 2026-05-12 : Path A empreinte (post-Checkout, stocke le PI ID dans rdv_online)
      if (url.pathname === "/api/stripe/empreinte-finalize" && request.method === "POST") return await handleEmpreinteFinalize(request, env);
      // FIX 2026-05-23 : Path A acompte (post-Checkout, stocke le PI ID → remboursement auto possible)
      if (url.pathname === "/api/stripe/acompte-finalize" && request.method === "POST") return await handleAcompteFinalize(request, env);
      if (url.pathname === "/api/rdv/acompte-info" && request.method === "POST") return await handleRdvAcompteInfo(request, env);
      // FIX 2026-05-12 : Path A pour RDV sur mesure (acompte direct au salon)
      if (url.pathname === "/api/rdv-demande/connect-pay" && request.method === "POST") return await handleRdvDemandeConnectPay(request, env);
      if (url.pathname === "/api/rdv-demande/finalize" && request.method === "POST") return await handleRdvDemandeFinalize(request, env);
      // 2026-10-30 : RDV sur mesure v2 (plusieurs options) — e-mails du serveur (appel interne) et actions de l'établissement
      if (url.pathname === "/api/rdv-demande/notifier" && request.method === "POST") return await handleRdvDemandeNotifier(request, env);
      // 03/11/2026 (conformité L221-13) : e-mail de confirmation automatique d'une réservation en ligne confirmée sans action de l'établissement (appel interne de la base)
      if (url.pathname === "/api/rdv-online/confirmation-auto" && request.method === "POST") return await handleRdvOnlineConfirmationAuto(request, env);
      if (url.pathname === "/api/franchise/rappel" && request.method === "POST") return await handleFranchiseRappel(request, env);
      if (url.pathname === "/api/rdv-demande/salon-action" && request.method === "POST") return await handleRdvDemandeSalonAction(request, env);
      // 2026-10-30 (contre-audit, a) : retour depuis Stripe / autre choix / refus -> session de paiement ouverte expirée tout de suite
      if (url.pathname === "/api/rdv-demande/liberer-paiement" && request.method === "POST") return await handleRdvDemandeLibererPaiement(request, env);
      if (url.pathname === "/api/email/ticket" && request.method === "POST") return await handleEmailTicket(request, env);
      if (url.pathname === "/api/email/welcome" && request.method === "POST") return await handleEmailWelcome(request, env);
      if (url.pathname === "/api/email/custom" && request.method === "POST") return await handleEmailCustom(request, env);
      // 2026-10-30 : adresse d'un client rejetée (signalée par lx-brevo-webhook, vérifiée ici auprès de Brevo)
      if (url.pathname === "/api/email/rejet-signale" && request.method === "POST") return await handleEmailRejetSignale(request, env);
      if (url.pathname === "/api/sms/rappel" && request.method === "POST") return await handleSmsRappel(request, env);
      if (url.pathname === "/api/sms/custom" && request.method === "POST") return await handleSmsCustom(request, env);
      // NEW: SMS Native companion app linking
      if (url.pathname === "/api/sms/generate-link-token" && request.method === "POST") return await handleSmsGenerateLinkToken(request, env);
      if (url.pathname === "/api/sms/link-device" && request.method === "POST") return await handleSmsLinkDevice(request, env);
      if (url.pathname === "/api/client/tickets" && request.method === "POST") return await handleClientTickets(request, env);
      // FIX 2026-05-13 : transparence frais Stripe — pull en temps réel des balance_transactions
      // du compte Stripe Connect du salon. Read-only, authentifié par JWT Supabase.
      if (url.pathname === "/api/stripe/fees" && request.method === "POST") return await handleStripeFees(request, env);
      // FIX 2026-05-14 : désabonnement RGPD 1-clic depuis lien email
      if (url.pathname === "/api/unsubscribe" && (request.method === "GET" || request.method === "POST")) return await handleUnsubscribe(request, env); // 2026-10-17 : GET = confirmation, POST = désinscription
      // Endpoints espace client compte.html — bypass RLS via service_role
      // après vérification du session_token JWT (issu de lx-login/lx-signup).
      // Permet de DROP les policies anon USING(true) qui leakaient toutes les
      // données client cross-salons à n'importe quel détenteur de l'anon key.
      if (url.pathname === "/api/client/cartes" && request.method === "POST") return await handleClientCartes(request, env);
      if (url.pathname === "/api/client/fidelite" && request.method === "POST") return await handleClientFidelite(request, env);
      if (url.pathname === "/api/client/rdvs" && request.method === "POST") return await handleClientRdvs(request, env);
      if (url.pathname === "/api/client/favoris" && request.method === "POST") return await handleClientFavoris(request, env);
      if (url.pathname.startsWith("/api/salon-logo/") && request.method === "GET") return await handleSalonLogo(url.pathname.slice(16).replace(/\.png$/, ""), env);
      if (url.pathname === "/api/client/alertes" && request.method === "POST") return await handleClientAlertes(request, env);
      if (url.pathname === "/api/client/notifs" && request.method === "POST") return await handleClientNotifs(request, env);
      if (url.pathname === "/api/rdv/acompte-rembourser" && request.method === "POST") return await handleAcompteRembourser(request, env);
      if (url.pathname === "/api/alertes/creneau-libere" && request.method === "POST") return await handleCreneauLibere(request, env);
      if (url.pathname === "/api/client/rdv-update" && request.method === "POST") return await handleClientRdvUpdate(request, env);
      if (url.pathname === "/api/client/anonymize" && request.method === "POST") return await handleClientAnonymize(request, env);
      // Invitations clients (magic link "créer mot de passe")
      if (url.pathname === "/api/client/invite" && request.method === "POST") return await handleClientInvite(request, env);
      if (url.pathname === "/api/client/invite/verify" && request.method === "POST") return await handleClientInviteVerify(request, env);
      if (url.pathname === "/api/salon/availability" && request.method === "POST") return await handleSalonAvailability(request, env);
      if (url.pathname === "/api/rdv/cancel" && request.method === "POST") return await handleRdvCancel(request, env);
      // 2026-10-14 SECURITE (audit) : remplacent des accès anonymes directs à la base
      if (url.pathname === "/api/client/salons" && request.method === "POST") return await handleClientSalons(request, env);
      if (url.pathname === "/api/rdv/abandon" && request.method === "POST") return await handleRdvAbandon(request, env);
      if (url.pathname === "/api/inscription/email-check" && request.method === "POST") return await handleInscriptionEmailCheck(request, env);
      if (url.pathname === "/api/annuaire/signaler" && request.method === "POST") return await handleAnnuaireSignaler(request, env);
      if (url.pathname === "/api/annuaire/retrait" && request.method === "POST") return await handleAnnuaireRetrait(request, env);
      // 03/11/2026 : mesure d'audience des recherches (statistiques agrégées, sans cookie ; voir lxAudienceVue)
      if (url.pathname === "/api/audience/recherche" && request.method === "POST") return await handleAudienceRecherche(request, env, null); // repli (normalement intercepté dans fetch() avec ctx)
      // Endpoint admin pour déclencher manuellement le job de rétention (debug/test).
      // Sécurisé par un secret bearer token dans env.RETENTION_ADMIN_TOKEN.
      // 2026-10-15 : aussi déclenchable depuis le panneau admin (session support@luxyra.fr + double authentification),
      // bouton « Lancer maintenant » de la page RGPD & purges. Le job ne traite que les candidats déjà dus
      // (préavis envoyés, délais écoulés) : mêmes règles que la tâche de nuit, rien n'est forcé.
      if (url.pathname === "/api/admin/retention-purge" && request.method === "POST") {
        const auth = request.headers.get("Authorization") || "";
        let parAdmin = null;
        if (!(env.RETENTION_ADMIN_TOKEN && lxEgal(auth, `Bearer ${env.RETENTION_ADMIN_TOKEN}`))) {
          const u = await lxAuthUser(request);
          if (!u || !lxIsAdminUser(u)) return jsonResponse({ error: "unauthorized" }, 401);
          parAdmin = String(u.email || "admin");
        }
        const result = await runRetentionPurgeJob(env);
        if (parAdmin) {
          try {
            await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/admin_log`, { method: "POST", headers: _sbHeaders(env, { Prefer: "return=minimal" }),
              body: JSON.stringify({ action: "RETENTION_MANUELLE", admin_email: parAdmin, cible: "conservation", details: JSON.stringify({ warned: result.warned, purged: result.purged, errors: result.errors, devis: result.devisPurged || 0 }).slice(0, 1000) }) });
          } catch (_) {}
        }
        return jsonResponse({ success: true, ...result });
      }
      return jsonResponse({ error: "Not found" }, 404);
    } catch (err) {
      console.error("Worker error:", err);
      // 2026-10-31 audit final : jamais le détail technique au navigateur (il reste dans les journaux du worker)
      return jsonResponse({ error: "Erreur interne" }, 500);
    }
}

// 2026-10-31 (audit sécurité admin M1) : en-têtes de sécurité sur TOUTES les réponses de admin.luxyra.fr
// (CSP avec frame-ancestors 'self' = aucun autre site ne peut encadrer l'admin, anti-encadrement, nosniff, pas de référent, jamais indexé, permissions minimales).
// 'unsafe-inline' reste nécessaire (gestionnaires onclick de admin.html et app.html) ; les origines de scripts / connexions
// sont limitées à l'inventaire exact (luxyra.fr, Supabase, api.github.com, géo/adresse data.gouv.fr pour la vue admin).
// HSTS avec includeSubDomains (posé sur admin.luxyra.fr : ne couvre que *.admin.luxyra.fr, inexistants).
// 2026-10-31 (lot B) : admin.html n'exécute plus AUCUN code inline (scripts dans /admin/admin-garde.js et /admin/admin.js,
// gestionnaires remplacés par un répartiteur unique) -> CSP stricte script-src 'self' sur les pages de l'administration.
// (lot D) Plus aucune page avec 'unsafe-inline' sur admin.luxyra.fr : /app.html est sur vue.luxyra.fr (lot C),
// /admin-twa.html charge admin/admin-twa.js.
const LX_ADMIN_CSP_STRICTE = [
  "default-src 'self'",
  "script-src 'self'", "script-src-attr 'none'",
  "style-src 'self' https://luxyra.fr 'unsafe-inline'",
  "img-src 'self' data: blob: https://luxyra.fr https://kxdgjtvrkwugbifgppai.supabase.co",
  "font-src 'self' https://luxyra.fr data:",
  "connect-src 'self' https://luxyra.fr https://kxdgjtvrkwugbifgppai.supabase.co wss://kxdgjtvrkwugbifgppai.supabase.co https://api.github.com",
  "worker-src 'self'", "manifest-src 'self'", "frame-src 'none'", "child-src 'self'",
  "object-src 'none'", "base-uri 'none'", "form-action 'self'", "frame-ancestors 'self'",
  "report-uri /api/admin/csp-rapport", "report-to lx-csp"
].join("; ");
// (lot D) l'ancienne CSP avec 'unsafe-inline' (LX_ADMIN_CSP) est supprimée : plus aucune page inline sur admin.luxyra.fr.
function lxEntetesAdmin(resp, chemin) {
  try {
    const h = new Headers(resp.headers);
    // 2026-10-31 (lot A, S5) : une réponse /api qui n'est pas du JSON (HTML, texte…) ne peut rien exécuter sur l'origine admin
    const _ct = String(h.get("Content-Type") || "").toLowerCase();
    const _ch = String(chemin || "");
    // lot D : /admin-twa.html n'a plus de script inline (admin/admin-twa.js) -> CSP stricte partout sur l'origine admin
    h.set("Content-Security-Policy", (_ch.startsWith("/api/") && _ct.indexOf("application/json") < 0)
      ? "sandbox; default-src 'none'; style-src 'unsafe-inline'; img-src data: https:" : LX_ADMIN_CSP_STRICTE);
    h.set("Reporting-Endpoints", 'lx-csp="/api/admin/csp-rapport"');
    h.set("X-Frame-Options", "SAMEORIGIN"); // (contre-audit lot B, M3) aucun iframe dans l'administration : frame-src 'none' (aligné sur la balise meta)
    h.set("X-Content-Type-Options", "nosniff");
    h.set("Referrer-Policy", "no-referrer");
    h.set("X-Robots-Tag", "noindex, nofollow");
    h.set("Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()");
    h.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
    h.set("Cross-Origin-Opener-Policy", "same-origin");
    h.delete("Access-Control-Allow-Origin");
    return new Response(resp.body, { status: resp.status, statusText: resp.statusText, headers: h });
  } catch (_) { return resp; }
}
// ============================================================================================
// 2026-10-31 LOT C : vue établissement en LECTURE SEULE sur son origine séparée vue.luxyra.fr
// ============================================================================================
// - Jamais la session admin ici : la vue reçoit un jeton opaque de 15 min pour UN établissement (créé par
//   admin_vue_jeton_creer, tracé), passé dans le fragment de l'adresse puis gardé en mémoire.
// - Seules pages servies : /app.html (+ ses fichiers statiques). Aucune route /api, aucun service worker, aucun manifeste.
// - Les lectures passent par le relais same-origin /sb/rest/v1/* en GET (et la seule RPC publique founders_stats) :
//   jeton vérifié (lx_vue_jeton_etat, clé service, cache 30 s), puis appel Supabase avec la clé PUBLIQUE + x-lx-vue ;
//   la base ne renvoie que les lignes de l'établissement du jeton (politiques lx_vue_lecture, FOR SELECT).
// - CSP : connect-src 'self' (le relais) : même une faille de script ne peut rien envoyer ailleurs que vers ce relais.
const LX_VUE_CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' https://luxyra.fr",
  "style-src 'self' 'unsafe-inline' https://luxyra.fr",
  "img-src 'self' data: blob: https://luxyra.fr https://kxdgjtvrkwugbifgppai.supabase.co",
  "font-src 'self' data: https://luxyra.fr",
  "connect-src 'self'",
  "worker-src 'none'", "manifest-src 'none'", "frame-src 'self' blob: data:", "child-src 'self' blob:",
  "object-src 'none'", "base-uri 'none'", "form-action 'none'", "frame-ancestors 'none'",
  // (lot D) reste à faire pour une CSP stricte ici : app.html sans script inline (~2 000 gestionnaires). En attendant :
  // garde-fou de navigation dans luxyra-supabase.js (window.open, liens et formulaires externes bloqués) + jeton 15 min.
  "upgrade-insecure-requests"
].join("; ");
const LX_VUE_TABLES = new Set(["salons","app_config","nf525_cles","salon_slug_aliases",
  "appointments","audit_log","avis_salon","cartes_abo_clients","cartes_cadeaux","clients","clotures","clotures_annotations",
  "clotures_annuelles","clotures_exercices","clotures_mensuelles","collaborateurs","commandes_online","corrections_reglement",
  "devis","factures_clients","factures_luxyra","fidelite_client","forfaits","fournisseurs","inventaires","messaging_log",
  "migrated_invoices","mouvements_stock","nf525_attestations","nf525_duplicatas","nf525_jet","nf525_signatures","notifications",
  "packs_clients","produits","produits_prix_historique","rdv_demande_options","rdv_demande_paiements","rdv_demandes","rdv_online",
  "recettes_en_ligne","services","site_config","sms_differes","sms_queue","stripe_versements","tickets","tickets_attente"]);
const LX_VUE_RPC = new Set(["founders_stats"]);
// 31/10 (contre-audit lot C, I1) : tables contenant des secrets (jetons, identifiants d'appareil ou de paiement) -> lues via
// la vue SQL public.lxv_<table> (mêmes colonnes, colonnes sensibles = NULL). La base ne laisse plus la vue lire ces tables
// directement (politique lx_vue_lecture retirée) : même un appel direct à Supabase avec le jeton n'y lit rien.
const LX_VUE_MASQUEES = new Set(["salons","rdv_online","rdv_demandes","rdv_demande_paiements","sms_queue","commandes_online",
  "recettes_en_ligne","cartes_cadeaux","cartes_abo_clients","factures_luxyra",
  "produits"]); // 31/10 lot D : produits lus via lxv_produits (la table n'est plus lisible par le rôle public)
// (M4) tables jamais lisibles par la vue : réponse vide (pas d'erreur, pas de faux bandeau)
const LX_VUE_VIDES = new Set(["salon_operateurs","support_conversations","support_messages"]);
// (M2) limitation de débit par IP (mémoire de l'instance) : 600 lectures / min, 30 jetons refusés / 10 min
const _lxVueIp = new Map();
function lxVueDebit(ip, refus) {
  const now = Date.now(); let e = _lxVueIp.get(ip);
  if (!e || now - e.t > 60000) { e = { t: now, n: 0, k: e && now - e.tk < 600000 ? e.k : 0, tk: e && now - e.tk < 600000 ? e.tk : now }; }
  if (refus) { e.k++; } else { e.n++; }
  _lxVueIp.set(ip, e); if (_lxVueIp.size > 5000) _lxVueIp.clear();
  return e.n <= 600 && e.k <= 30;
}
const _lxVueCache = new Map();
async function lxVueJetonValide(env, jeton) {
  if (!/^[0-9a-f]{64}$/.test(jeton || "")) return false;
  const c = _lxVueCache.get(jeton);
  if (c && c.t > Date.now() - 30000) return c.ok && c.exp > Date.now();
  let ok = false, exp = 0;
  try {
    const r = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/rpc/lx_vue_jeton_etat`, { method: "POST",
      headers: { "Content-Type": "application/json", apikey: env.SUPABASE_SERVICE_KEY, Authorization: `Bearer ${env.SUPABASE_SERVICE_KEY}` },
      body: JSON.stringify({ p_jeton: jeton }) });
    if (r.ok) { const j = await r.json(); ok = !!(j && j.ok); exp = ok ? Date.parse(j.expire_le) || 0 : 0; }
  } catch (_) { ok = false; }
  if (_lxVueCache.size > 500) _lxVueCache.clear();
  _lxVueCache.set(jeton, { ok, exp, t: Date.now() });
  return ok && exp > Date.now();
}
function lxVueEntetes(resp, html) {
  const h = new Headers(resp.headers);
  h.set("Content-Security-Policy", LX_VUE_CSP);
  h.set("X-Frame-Options", "DENY");
  h.set("X-Content-Type-Options", "nosniff");
  h.set("Referrer-Policy", "no-referrer");
  h.set("X-Robots-Tag", "noindex, nofollow");
  h.set("Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()");
  h.set("Strict-Transport-Security", "max-age=31536000");
  h.set("Cross-Origin-Opener-Policy", "same-origin");
  h.delete("Access-Control-Allow-Origin");
  if (html) h.set("Cache-Control", "no-store");
  return new Response(resp.body, { status: resp.status, statusText: resp.statusText, headers: h });
}
function lxVueJson(status, obj, extra) {
  return lxVueEntetes(new Response(JSON.stringify(obj), { status, headers: Object.assign({ "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }, extra || {}) }), false);
}
async function lxVueRequete(request, env, worker) {
  const url = new URL(request.url);
  const m = request.method;
  const p = url.pathname;
  if (p.startsWith("/sb/")) {
    const sous = p.slice(3); // /rest/v1/...
    const mt = /^\/rest\/v1\/([a-z0-9_]+)$/.exec(sous), mr = /^\/rest\/v1\/rpc\/([a-z0-9_]+)$/.exec(sous);
    const ip = request.headers.get("cf-connecting-ip") || "?";
    const jeton = request.headers.get("x-lx-vue") || "";
    // (M2) refus tôt : jeton absent ou mal formé = aucune requête vers la base
    if (!/^[0-9a-f]{64}$/.test(jeton)) { lxVueDebit(ip, true); return lxVueJson(401, { error: "Vue expirée : rouvrez-la depuis l'administration", code: "LX_VUE_EXPIREE" }, { "x-lx-vue-expiree": "1" }); }
    if (!lxVueDebit(ip, false)) return lxVueJson(429, { error: "Trop de requêtes, réessayez dans une minute" });
    const lecture = (m === "GET" || m === "HEAD") && mt && (LX_VUE_TABLES.has(mt[1]) || LX_VUE_VIDES.has(mt[1]));
    const rpc = m === "POST" && mr && LX_VUE_RPC.has(mr[1]);
    if (!lecture && !rpc) return lxVueJson(403, { error: "Lecture seule (vue établissement)", code: "LX_LECTURE_SEULE" });
    if (!(await lxVueJetonValide(env, jeton))) { lxVueDebit(ip, true); return lxVueJson(401, { error: "Vue expirée : rouvrez-la depuis l'administration", code: "LX_VUE_EXPIREE" }, { "x-lx-vue-expiree": "1" }); }
    if (lecture && LX_VUE_VIDES.has(mt[1])) return lxVueJson(200, [], { "Content-Range": "*/0" });
    const h = new Headers();
    // (M1) jamais accept-profile / content-profile : la vue ne lit que le schéma public
    for (const k of ["accept", "range", "range-unit"]) { const v = request.headers.get(k); if (v) h.set(k, v); }
    const pref = request.headers.get("prefer"); if (pref && /^count=(exact|planned|estimated)$/.test(pref.trim())) h.set("Prefer", pref.trim());
    { const _ak = env.SUPABASE_ANON_KEY || CONFIG.SUPABASE_ANON_KEY; h.set("apikey", _ak); h.set("Authorization", `Bearer ${_ak}`); } h.set("x-lx-vue", jeton);
    const chemin = (lecture && LX_VUE_MASQUEES.has(mt[1])) ? `/rest/v1/lxv_${mt[1]}` : sous;
    const cible = `${CONFIG.SUPABASE_URL}${chemin}${url.search}`;
    let corps;
    if (rpc) { const t = await request.text(); if (t.length > 4096) return lxVueJson(413, { error: "Requête trop grande" }); corps = t || "{}"; h.set("Content-Type", "application/json"); }
    const r = await fetch(cible, { method: m, headers: h, body: corps });
    const rh = new Headers();
    for (const k of ["content-type", "content-range", "range-unit", "preference-applied"]) { const v = r.headers.get(k); if (v) rh.set(k, v); }
    rh.set("Cache-Control", "no-store");
    return lxVueEntetes(new Response(r.body, { status: r.status, headers: rh }), false);
  }
  if (m !== "GET" && m !== "HEAD") return lxVueJson(405, { error: "Méthode non autorisée" });
  if (p === "/robots.txt") return lxVueEntetes(new Response("User-agent: *\nDisallow: /\n", { headers: { "Content-Type": "text/plain; charset=utf-8" } }), false);
  if (p.startsWith("/api/") || p.startsWith("/.well-known/") || p.startsWith("/admin") || p === "/sw.js" || /^\/manifest.*\.json$/i.test(p) || /^\/sw[-_].*\.js$/i.test(p)) {
    return lxVueEntetes(new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } }), false);
  }
  const estPage = /\.html?$/i.test(p) || !/\.[a-z0-9]{1,8}$/i.test(p);
  if (estPage && p !== "/app.html") return Response.redirect("https://luxyra.fr/", 302);
  if (p === "/app.html" && !/^[0-9a-f-]{36}$/i.test(url.searchParams.get("vue_admin") || "")) return Response.redirect("https://luxyra.fr/", 302);
  // Fichier servi exactement comme sur luxyra.fr (mêmes routes statiques), sans aucun cookie ni en-tête du visiteur.
  if (p.indexOf("..") >= 0 || p.indexOf("//") >= 0) return lxVueEntetes(new Response("Not found", { status: 404 }), false);
  const o = await fetch(`https://luxyra-fr.github.io/luxyra.fr${p}`, { method: m, headers: { "Accept": request.headers.get("accept") || "*/*", "Cache-Control": "no-cache" }, cf: { cacheTtl: 0, cacheEverything: false } });
  const oh = new Headers();
  for (const k of ["content-type", "etag", "last-modified"]) { const v = o.headers.get(k); if (v) oh.set(k, v); }
  oh.set("Cache-Control", (estPage || /\.js$/i.test(p)) ? "no-store" : "public, max-age=300");
  return lxVueEntetes(new Response(o.body, { status: o.status, headers: oh }), estPage);
}

export default {
  async fetch(request, env, ctx) {
    const _uA = new URL(request.url);
    // 01/11/2026 (audit global serveur I11) : fichiers de travail du dépôt jamais servis (documentation interne, SQL, notes,
    // sources des fonctions serveur) — sur tous les domaines (luxyra.fr, sous-domaines, admin, vue).
    {
      let _pBloc = _uA.pathname; try { _pBloc = decodeURIComponent(_uA.pathname); } catch (_) {}
      _pBloc = _pBloc.toLowerCase();
      if (/^\/(docs|\.git|\.github|node_modules|supabase|scripts|android|twa[^/]*)(\/|$)/.test(_pBloc) || /^\/[^/]*\.(md|sql|toml|ts|mjs|sh|py|yml|yaml|lock|env|log|bak)$/.test(_pBloc) || /^\/(\.env|\.gitignore|\.dev\.vars|package(-lock)?\.json|wrangler\.toml)$/.test(_pBloc)) {
        return new Response("Not found", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });
      }
    }
    if (_uA.hostname === "vue.luxyra.fr") {
      try { return await lxVueRequete(request, env, this); }
      catch (e) { console.error("vue.luxyra.fr", e); return new Response(JSON.stringify({ error: "Erreur interne" }), { status: 500, headers: { "Content-Type": "application/json" } }); }
    }
    if (_uA.hostname === "admin.luxyra.fr") return lxEntetesAdmin(await this._fetchPrincipal(request, env), _uA.pathname);
    // 03/11/2026 (contre-audit 77e2ca4) : recherche d'audience traitée ici pour disposer de ctx (réponse 204 immédiate)
    if (_uA.hostname === "luxyra.fr" && _uA.pathname === "/api/audience/recherche" && request.method === "POST") return await handleAudienceRecherche(request, env, ctx);
    if (_uA.hostname === "luxyra.fr" && _uA.pathname === "/api/audience/vue" && request.method === "POST") return await handleAudienceVue(request, env, ctx);
    const _rep = await this._fetchPrincipal(request, env);
    // 03/11/2026 : mesure d'audience côté serveur (après la réponse, jamais bloquante ; voir lxAudienceVue)
    try { return lxAudienceVue(request, _uA, _rep, env, ctx) || _rep; } catch (_) {}
    return _rep;
  },
  async _fetchPrincipal(request, env) {
    const url = new URL(request.url);
    if (request.method === "OPTIONS") return new Response(null, { headers: CORS_HEADERS });
    // ============ TRY/CATCH GLOBAL : toute exception non gérée arrive ici ============
    try {
      // 2026-10-26 SEO : une seule adresse pour Google -> https://luxyra.fr (www et http redirigés en 301, GET/HEAD seulement).
      // Avant : www.luxyra.fr servait les mêmes pages (liens internes en www) => doublons « canonique » et exploration gaspillée.
      if ((request.method === "GET" || request.method === "HEAD") && !url.pathname.startsWith("/api/")
          && (url.hostname === "www.luxyra.fr" || (url.protocol === "http:" && url.hostname === "luxyra.fr"))) {
        return Response.redirect("https://luxyra.fr" + url.pathname + url.search, 301);
      }
      // 2026-10-31 : administration sur son propre sous-domaine admin.luxyra.fr, HORS du périmètre des applis Play (TWA)
      // déclarées pour luxyra.fr dans assetlinks.json -> les notifications admin restent dans Chrome.
      // Sur ce sous-domaine : jamais de .well-known (aucune appli ne peut le revendiquer), « / » et « /admin » = admin.html,
      // les fichiers (js, css, icônes, polices, service worker) et /api/* passent normalement, toute autre page HTML -> luxyra.fr.
      if (url.hostname === "admin.luxyra.fr") {
        if (url.pathname.startsWith("/.well-known/")) return new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });
        // 2026-10-31 (lot A, S5) : sur l'origine admin, seules les routes /api/admin/*, les quelques routes utilisées par le panneau
        // et les LECTURES (GET/HEAD, routes de lecture de la vue établissement) sont servies ; tout le reste = 403.
        if (url.pathname.startsWith("/api/") && request.method !== "GET" && request.method !== "HEAD"
            && !url.pathname.startsWith("/api/admin/") && !LX_ROUTES_ORIGINE_ADMIN.has(url.pathname) && !LX_ROUTES_SALON_ADMIN_LECTURE.has(url.pathname)) {
          return new Response(JSON.stringify({ error: "Route non disponible depuis l'administration" }), { status: 403, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });
        }
        if (!url.pathname.startsWith("/api/") && (request.method === "GET" || request.method === "HEAD")) {
          const _p = url.pathname;
          if (_p === "/" || _p === "/index.html" || _p === "/admin" || _p === "/admin/") {
            const _u = new URL(url); _u.pathname = "/admin.html";
            return await handleExistingRoutes(new Request(_u.toString(), request), _u, env);
          }
          // 31/10 (lot C) : l'origine admin n'exécute PLUS JAMAIS app.html (la vue est sur vue.luxyra.fr, avec un jeton de lecture)
          if (_p === "/app.html") return Response.redirect("https://admin.luxyra.fr/", 302);
          // jamais le service worker de l'appli ni ses manifestes ici (ils prendraient le contrôle de l'admin)
          if (_p === "/sw.js" || (/^\/manifest.*\.json$/i.test(_p) && _p !== "/manifest-admin.json")) return new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });
          const _estPage = /\.html?$/i.test(_p) || !/\.[a-z0-9]{1,8}$/i.test(_p);
          if (_estPage && !/^\/(admin|admin-twa)\.html$/i.test(_p) && !_p.startsWith("/admin/")) {
            return Response.redirect("https://luxyra.fr" + _p + url.search, 302);
          }
        }
      }
      // 2026-10-31 : l'administration n'existe plus sur luxyra.fr (doublon supprimé) -> redirection permanente vers admin.luxyra.fr
      // (les fichiers /admin/*.js restent servis pour les anciens service workers ; seules les pages sont redirigées).
      if ((url.hostname === "luxyra.fr" || url.hostname === "www.luxyra.fr") && (request.method === "GET" || request.method === "HEAD")
          && /^\/admin(\.html|\/)?$/.test(url.pathname)) {
        return Response.redirect("https://admin.luxyra.fr/" + url.search, 301);
      }
      // 31/10 (audit I3) : la vue admin n'est plus servie sur luxyra.fr (elle y exposait la session admin) -> admin.luxyra.fr
      if ((url.hostname === "luxyra.fr" || url.hostname === "www.luxyra.fr") && (request.method === "GET" || request.method === "HEAD")
          && url.pathname === "/app.html" && url.searchParams.has("vue_admin")) {
        return Response.redirect("https://admin.luxyra.fr/", 302); // lot C : la vue s'ouvre depuis la fiche (jeton), jamais par lien direct
      }
      // admin.luxyra.fr : jamais indexé
      if (url.hostname === "admin.luxyra.fr" && url.pathname === "/robots.txt") {
        return new Response("User-agent: *\nDisallow: /\n", { headers: { "Content-Type": "text/plain; charset=utf-8" } });
      }
      // /health (et /api/health) — monitoring externe (UptimeRobot, Better Stack, etc.)
      // Capté AVANT le routing normal pour répondre vite (pas de DOM/HTML).
      if (url.pathname === "/health" || url.pathname === "/api/health") {
        return await handleHealth(request, env);
      }
      // 2026-10-17 audit réglages (#4) : lien de désinscription (pied des e-mails, SMS publicitaires)
      // 2026-10-17 lien court : SMS « Stop SMS: luxyra.fr/s/<code 6 [a-z0-9]> » ; anciens liens /stop/<10 hex> toujours valides.
      // GET = page de confirmation (rien n'est fait à la simple ouverture), POST = désinscription.
      { const _stop = url.pathname.match(/^\/stop\/([0-9a-f]{10}|[a-z0-9]{6})\/?$/) || url.pathname.match(/^\/s\/([a-z0-9]{6})\/?$/);
        if (_stop && (request.method === "GET" || request.method === "POST")) return await lxPageStop(request, env, _stop[1], url.pathname.startsWith("/s/") ? "/s/" : "/stop/"); }
      // admin lot 4 : désinscription d'un établissement des messages commerciaux de Luxyra (GET = confirmation, POST = désinscription)
      { const _etab = url.pathname.match(/^\/stop\/etab\/([0-9a-f]{32})\/?$/);
        if (_etab && (request.method === "GET" || request.method === "POST")) return await lxPageStopEtab(request, env, _etab[1]); }
      // Route les pages non-/api/ vers handleExistingRoutes
      if (!url.pathname.startsWith("/api/")) {
        try {
          return await handleExistingRoutes(request, url, env);
        } catch (eh) {
          await reportWorkerError(env, "worker:handleExistingRoutes", eh, {
            method: request.method, path: url.pathname
          }, "critical");
          return new Response("Service temporairement indisponible. Veuillez réessayer.", { status: 500 });
        }
      }
      // /api/* — wrapper qui catch les erreurs des handlers individuels
      const apiResult = await __wrappedApiHandler(request, url, env);
      // Log les 5xx pour visibilité (sans modifier le comportement)
      if (apiResult && apiResult.status >= 500) {
        try {
          var bodyClone = apiResult.clone();
          var bodyText = "";
          try { bodyText = (await bodyClone.text()).slice(0, 500); } catch(_) {}
          await reportWorkerError(env, "worker:api_5xx", new Error("5xx response: " + bodyText), {
            method: request.method, path: url.pathname, status: apiResult.status
          }, "error");
        } catch(_){}
      }
      return apiResult;
    } catch (eFatal) {
      // Exception NON-CATCHÉE remontée jusqu'au fetch() → critique
      try {
        await reportWorkerError(env, "worker:fatal", eFatal, {
          method: request.method, path: url.pathname, ua: request.headers.get("user-agent")
        }, "critical");
      } catch(_) {}
      return new Response("Une erreur interne est survenue. Notre équipe a été notifiée.", { status: 500 });
    }
  },

  // Cron trigger Cloudflare — appelé selon la config wrangler.toml [triggers].crons.
  // Pour l'instant 1×/jour à 3h UTC : job de rétention (préavis + purge 6 ans).
  async scheduled(event, env, ctx) {
    console.log(`[cron] scheduled event triggered: ${event.cron} at ${new Date(event.scheduledTime).toISOString()}`);
    // 2026-10-09 : cron de 08:00 UTC = relances d'essai uniquement
    if (event.cron === "0 8 * * *") {
      try { console.log("[cron] relances essai:", await runRelancesEssaiJob(env)); }
      catch (err) { await reportWorkerError(env, "cron:relances-essai", err, null, "error"); }
      try { console.log("[cron] rappel attestation:", await runAttestationRelanceJob(env)); }
      catch (err) { await reportWorkerError(env, "cron:rappel-attestation", err, null, "warning"); }
      try { console.log("[cron] rapprochement SMS:", await runSmsRapprochementJob(env)); }
      catch (err) { await reportWorkerError(env, "cron:sms-rapprochement", err, null, "warning"); }
      // 2026-10-17 : réponses STOP / START des 2 derniers jours (API d'événements SMS Brevo) -> lx_sms_stop
      try { console.log("[cron] STOP SMS:", await lxSmsStopRattrapage(env)); }
      catch (err) { await reportWorkerError(env, "cron:sms-stop", err, null, "warning"); }
      return;
    }
    try {
      const result = await runRetentionPurgeJob(env);
      console.log(`[cron] retention-purge done:`, result);
    } catch (err) {
      console.error(`[cron] retention-purge FAILED:`, err?.message || err);
      await reportWorkerError(env, "cron:retention-purge", err, { event_cron: event.cron }, "critical");
      // On ne re-throw pas — on veut que le cron continue de tourner les jours suivants.
    }
    // Job cartes pending orphelines : créées via doVenteCarteAbo mais jamais
    // confirmées par un paiement (ex: vente abandonnée, double-clic supprimé).
    // Sans ce purge, elles restent en "pending" et peuvent réapparaître dans
    // l'UI. Avec notre fix anti-bug 2026-05-05, l'ancienne carte n'est plus
    // marquée replaced à tort — mais on veut quand même nettoyer les pending
    // qui traînent (≥ 24 h).
    try {
      const result2 = await runPendingCartesAboPurgeJob(env);
      console.log(`[cron] pending-cartes-purge done:`, result2);
    } catch (err) {
      console.error(`[cron] pending-cartes-purge FAILED:`, err?.message || err);
      await reportWorkerError(env, "cron:pending-cartes-purge", err, null, "error");
    }
    // FIX 2026-05-12 : job purge RDV pending_payment abandonnés (> 1h, payment_intent_id NULL)
    // Évite la pollution de la table rdv_online par des paiements Stripe abandonnés.
    // Le client-side filtre déjà > 15 min, mais on nettoie la DB pour de bon.
    try {
      const result3 = await runPendingPaymentRdvPurgeJob(env);
      console.log(`[cron] pending-payment-rdv-purge done:`, result3);
    } catch (err) {
      console.error(`[cron] pending-payment-rdv-purge FAILED:`, err?.message || err);
      await reportWorkerError(env, "cron:pending-payment-rdv-purge", err, null, "error");
    }
    // FIX 2026-05-13 : Job d'audit intégrité quotidien sur tous les salons actifs.
    // Appelle public.check_data_integrity() (READ-ONLY) sur chaque salon, agrège les
    // anomalies, et envoie un email à support@luxyra.fr SEULEMENT si problème détecté.
    // Inbox vide = tout va bien.
    try {
      const result4 = await runIntegrityCheckJob(env);
      console.log(`[cron] integrity-check done:`, result4);
    } catch (err) {
      console.error(`[cron] integrity-check FAILED:`, err?.message || err);
      await reportWorkerError(env, "cron:integrity-check", err, null, "critical");
    }
    // 2026-10-09 : surveillance Stripe (litiges à traiter, comptes Stripe des salons bloqués)
    try {
      const resS = await runStripeSurveillanceJob(env);
      console.log(`[cron] stripe-surveillance done:`, resS);
    } catch (err) {
      await reportWorkerError(env, "cron:stripe-surveillance", err, null, "error");
    }
    // FIX 2026-05-23 : réconciliation des remboursements d'acompte (annulations
    // non encore remboursées dans le délai). Filet + rattrapage.
    try {
      const result5 = await runRefundReconcileJob(env);
      console.log(`[cron] refund-reconcile done:`, result5);
    } catch (err) {
      console.error(`[cron] refund-reconcile FAILED:`, err?.message || err);
      await reportWorkerError(env, "cron:refund-reconcile", err, null, "error");
    }
  },

};



// ============================================================
// FIX W1: STRIPE WEBHOOK SIGNATURE VERIFICATION (HMAC SHA-256)
// ============================================================
async function verifyStripeSignature(payload, sigHeader, secret) {
  if (!sigHeader || !secret) return null;
  const parts = {};
  sigHeader.split(",").forEach(function(p) { const [k, v] = p.split("="); parts[k.trim()] = v; });
  const timestamp = parts["t"];
  const sig = parts["v1"];
  if (!timestamp || !sig) return null;
  // Reject timestamps older than 5 minutes
  if (Math.abs(Math.floor(Date.now() / 1000) - parseInt(timestamp)) > 300) return null;
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signatureBytes = await crypto.subtle.sign("HMAC", key, encoder.encode(timestamp + "." + payload));
  const expected = Array.from(new Uint8Array(signatureBytes)).map(b => b.toString(16).padStart(2, "0")).join("");
  if (expected !== sig) return null;
  try { return JSON.parse(payload); } catch (e) { return null; }
}

// ============================================================
// NEW SMS-NATIVE: HMAC helper for link token signing
// ============================================================
async function hmacSignHex(message, secret) {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw", encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" }, false, ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, encoder.encode(message));
  return Array.from(new Uint8Array(sig))
    .map(b => b.toString(16).padStart(2, "0")).join("");
}

// Constant-time string comparison to avoid timing attacks
function constantTimeEquals(a, b) {
  if (a.length !== b.length) return false;
  let result = 0;
  for (let i = 0; i < a.length; i++) {
    result |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return result === 0;
}

// Generate a UUID v4 (for tokens and device IDs)
function generateUuidV4() {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  bytes[6] = (bytes[6] & 0x0f) | 0x40; // version 4
  bytes[8] = (bytes[8] & 0x3f) | 0x80; // variant 10
  const hex = Array.from(bytes).map(b => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0,8)}-${hex.slice(8,12)}-${hex.slice(12,16)}-${hex.slice(16,20)}-${hex.slice(20,32)}`;
}

// ============================================================
// CLIENT SESSION VERIFY — délègue à lx-profile edge function
// ============================================================
// Plutôt que de tenter une vérif HMAC locale (qui dépendrait d'un secret
// partagé exact entre Cloudflare et Supabase Edge Functions, fragile en
// pratique car les noms de secrets varient), on délègue la validation
// à l'edge function `lx-profile` qui a elle-même signé le token : si
// elle renvoie 200 avec un user, le token est valide. Coût ~50-100 ms
// par appel — acceptable pour des actions user-initiated (pas de hot path).
//
// Renvoie { lx_id, email } si valide, sinon null.
async function verifyClientSession(token, env) {
  if (!token || typeof token !== "string") return null;
  if (!env.SUPABASE_SERVICE_KEY) {
    console.error("[verifyClientSession] SUPABASE_SERVICE_KEY missing");
    return null;
  }
  try {
    const r = await fetch(`${CONFIG.SUPABASE_URL}/functions/v1/lx-profile`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        // Apikey requise par Supabase Functions gateway
        "apikey": env.SUPABASE_SERVICE_KEY,
        "Authorization": "Bearer " + env.SUPABASE_SERVICE_KEY
      },
      body: JSON.stringify({ session_token: token, action: "get" })
    });
    if (!r.ok) {
      const errText = await r.text().catch(() => "");
      console.error("[verifyClientSession] lx-profile non-OK:", r.status, errText.slice(0, 200));
      return null;
    }
    const data = await r.json().catch(() => null);
    if (!data || !data.user) {
      console.error("[verifyClientSession] lx-profile no user in response:", JSON.stringify(data).slice(0, 200));
      return null;
    }
    const u = data.user;
    if (!u.id) return null;
    // 2026-10-14 SECURITE : email_verified transmis. Tant que l'email n'est pas vérifié, AUCUNE donnée n'est
    // rattachée au compte par l'email (rendez-vous, tickets, cartes, fidélité, annulation…) : seulement par lx_id.
    // (lx-profile vérifie aussi la version de session : jeton refusé après changement de mot de passe.)
    return { lx_id: String(u.id), email: String(u.email || "").toLowerCase().trim(), email_verified: u.email_verified === true };
  } catch (e) {
    console.error("[verifyClientSession] exception:", e?.message || e);
    return null;
  }
}

// 2026-10-14 : email utilisable pour rattacher des données au compte = seulement s'il est vérifié (sinon "")
function lxEmailVerifie(session) { return session && session.email_verified === true && session.email ? session.email : ""; }

// Helper Supabase REST avec service_role pour les endpoints client/*
function _sbHeaders(env, opts = {}) {
  const sbKey = env.SUPABASE_SERVICE_KEY;
  return Object.assign({
    "apikey": sbKey,
    "Authorization": "Bearer " + sbKey,
    "Content-Type": "application/json"
  }, opts);
}

// ============================================================
// SECURITE 2026-10-08 : identification de l'appelant des routes /api/*
// - appel serveur (edge functions, base) : en-tete x-lx-internal = cle service du projet ;
// - salon connecte : Authorization: Bearer <JWT Supabase> + proprietaire du salon_id ;
// - admin Luxyra : JWT de support@luxyra.fr.
// ============================================================
function lxEgal(a, b) { a = String(a || ""); b = String(b || ""); if (!a || a.length !== b.length) return false; let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i); return r === 0; }
const _lxInternalCache = new Map();
async function lxIsInternal(request, env) {
  const t = String(request.headers.get("x-lx-internal") || "").trim();
  if (!t) return false;
  if (env.SUPABASE_SERVICE_KEY && lxEgal(t, env.SUPABASE_SERVICE_KEY)) return true;
  if (_lxInternalCache.has(t)) return _lxInternalCache.get(t);
  let ok = false;
  try {
    // Cle service sous une autre forme (JWT ou cle secrete « sb_secret_… ») : seule une cle service
    // du projet peut lister les comptes. Verifiee aupres de Supabase une fois par isolat.
    if (t.length >= 30 && t !== CONFIG.SUPABASE_ANON_KEY) {
      const _jwt = t.split(".").length === 3;
      const r = await fetch(`${CONFIG.SUPABASE_URL}/auth/v1/admin/users?per_page=1`, { headers: _jwt ? { apikey: t, Authorization: "Bearer " + t } : { apikey: t } });
      ok = r.ok;
    }
  } catch (e) { ok = false; }
  if (_lxInternalCache.size > 50) _lxInternalCache.clear();
  _lxInternalCache.set(t, ok);
  return ok;
}
async function lxAuthUser(request) {
  const t = String(request.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "").trim();
  if (!t || t === CONFIG.SUPABASE_ANON_KEY) return null;
  try {
    const r = await fetch(`${CONFIG.SUPABASE_URL}/auth/v1/user`, { headers: { apikey: CONFIG.SUPABASE_ANON_KEY, Authorization: "Bearer " + t } });
    if (!r.ok) return null;
    const u = await r.json();
    if (u && u.id) { try { u._aal = JSON.parse(atob(t.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).aal || "aal1"; } catch (_) { u._aal = "aal1"; } }
    // 2026-10-31 audit final F5 : pour le compte admin, la base reste seule juge (public.is_admin() :
    // aal2 + session encore ouverte + moins de 12 h). Un appel de plus, seulement pour ce compte.
    if (u && u.id && String(u.email || "").toLowerCase() === "support@luxyra.fr") {
      u._adminOk = false;
      try {
        const ra = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/rpc/is_admin`, { method: "POST", headers: { apikey: CONFIG.SUPABASE_ANON_KEY, Authorization: "Bearer " + t, "Content-Type": "application/json" }, body: "{}" });
        u._adminOk = ra.ok && (await ra.json()) === true;
      } catch (_) { u._adminOk = false; }
    }
    return (u && u.id) ? u : null;
  } catch (e) { return null; }
}
// 2026-10-10 : si l'admin a activé la double authentification, la session doit l'avoir validée (aal2)
// 2026-10-14 SECURITE : aal2 désormais EXIGÉ dans tous les cas (la double authentification est activée sur
// support@luxyra.fr ; un compte admin sans second facteur n'a plus aucun droit admin) — aligné sur public.is_admin().
function lxIsAdminUser(u) {
  if (!(u && String(u.email || "").toLowerCase() === "support@luxyra.fr")) return false;
  return u._aal === "aal2" && u._adminOk === true; // 2026-10-31 F5 : + session < 12 h vérifiée par la base
}
async function lxOwnsSalon(env, userId, salonId) {
  if (!userId || !salonId || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(salonId))) return false;
  try {
    const r = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/salons?select=id&id=eq.${encodeURIComponent(salonId)}&user_id=eq.${encodeURIComponent(userId)}&limit=1`, { headers: _sbHeaders(env) });
    if (!r.ok) return false;
    const a = await r.json();
    return Array.isArray(a) && a.length > 0;
  } catch (e) { return false; }
}
async function lxBodyCopie(request) { try { return await request.clone().json(); } catch (e) { return {}; } }
// null si autorise, sinon une reponse 401/403 a renvoyer telle quelle.
async function lxGuardSalon(request, env, salonId) {
  if (await lxIsInternal(request, env)) return null;
  const u = await lxAuthUser(request);
  if (!u) return jsonResponse({ error: "Authentification requise" }, 401);
  if (lxIsAdminUser(u)) {
    let _p = ""; try { _p = new URL(request.url).pathname; } catch (_) {}
    // 2026-10-31 audit final I5 : l'admin ne peut plus AGIR à la place d'un établissement (SMS, paiements, remboursements,
    // invitations, envoi au comptable, réponses aux demandes…) : seules les lectures dont le panneau a besoin restent permises.
    // Garantie serveur de la « vue admin lecture seule », même si le filtre du navigateur était contourné.
    const _refus = !LX_ROUTES_SALON_ADMIN_LECTURE.has(_p);
    // 03/11/2026 (audit E M1) : export NF525 par l'admin = motif obligatoire, écrit par le serveur dans le journal
    let _motif = "";
    if (!_refus && _p === "/api/admin/export-nf525") {
      const _b = await lxBodyCopie(request);
      _motif = String((_b && _b.motif) || "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, 300);
    }
    const _motifManque = !_refus && _p === "/api/admin/export-nf525" && _motif.length < 5;
    // 2026-10-31 audit final F6 : l'admin sur une route d'établissement laisse une trace serveur, y compris quand
    // il est refusé (route + établissement + compte, jamais le contenu de la demande)
    try {
      const _sid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(salonId || "")) ? String(salonId) : null;
      const _ligne = { action: _refus ? "ADMIN_ROUTE_REFUSEE" : "ADMIN_ROUTE_ETABLISSEMENT", admin_user_id: u.id || null, admin_email: String(u.email || "admin"), salon_id: _sid, cible: _p.slice(0, 200), details: (_refus ? "Refusé (lecture seule) : " : "Accès admin via ") + _p.slice(0, 200) + (_sid ? "" : (salonId ? " (établissement " + String(salonId).slice(0, 40) + ")" : "")), origine: "auto" };
      if (_motifManque) { _ligne.action = "ADMIN_ROUTE_REFUSEE"; _ligne.details = "Refusé : export NF525 sans motif"; }
      else if (_motif) { _ligne.action = "EXPORT_NF525"; _ligne.details = ("Export NF525 — motif : " + _motif).slice(0, 4000); }
      const _post = (o) => fetch(`${CONFIG.SUPABASE_URL}/rest/v1/admin_log`, { method: "POST", headers: _sbHeaders(env, { Prefer: "return=minimal" }), body: JSON.stringify(o) });
      let _rl = await _post(_ligne);
      // établissement inexistant (clé étrangère) : la trace est gardée sans lien, avec l'identifiant dans les détails
      if (!_rl.ok && _sid) { _rl = await _post({ ..._ligne, salon_id: null, details: _ligne.details + " (établissement " + _sid + ")" }); }
      if (!_rl.ok) console.error("admin_log route admin : échec " + _rl.status);
    } catch (_) {}
    if (_refus) return jsonResponse({ error: "Administration : lecture seule sur les établissements" }, 403);
    if (_motifManque) return jsonResponse({ error: "Motif obligatoire pour exporter les données de caisse d'un établissement" }, 403);
    return null;
  }
  if (!(await lxOwnsSalon(env, u.id, salonId))) return jsonResponse({ error: "Accès refusé" }, 403);
  return null;
}
// Appel serveur OU utilisateur connecte (n'importe quel salon) OU admin.
async function lxGuardConnecte(request, env) {
  if (await lxIsInternal(request, env)) return { ok: true, internal: true, user: null };
  const u = await lxAuthUser(request);
  if (!u) return { ok: false, user: null };
  return { ok: true, internal: false, user: u };
}
// Routes qui agissent pour UN salon (salon_id dans le corps) : proprietaire du salon obligatoire.
const LX_ROUTES_SALON = new Set([
  "/api/stripe/create-checkout", "/api/stripe/portal", "/api/stripe/switch-plan",
  "/api/stripe/connect-onboard", "/api/stripe/connect-status", "/api/stripe/connect-dashboard",
  "/api/admin/export-nf525", "/api/sms/rappel", "/api/sms/custom", "/api/sms/generate-link-token",
  "/api/client/invite", "/api/cc/action", "/api/sms/recharge-auto", "/api/rdv/acompte-rembourser",
  "/api/compta/envoi" // 2026-10-27 : envoi au comptable (propriétaire du salon)
]);
// 2026-10-31 audit final I5 : routes d'établissement que l'admin peut encore appeler (lecture / lien de consultation)
// (2026-10-31 contre-audit : /api/stripe/portal retiré — le portail permet de résilier ou de changer la carte ;
//  le panneau ouvre à la place la fiche client dans le tableau de bord Stripe)
// lot A (S5) : routes POST autorisées sur admin.luxyra.fr en plus de /api/admin/* (utilisées par admin.html)
const LX_ROUTES_ORIGINE_ADMIN = new Set(["/api/email/custom", "/api/siret", "/api/health", "/api/factures-luxyra/html"]);
const LX_ROUTES_SALON_ADMIN_LECTURE = new Set(["/api/admin/export-nf525", "/api/stripe/connect-status"]);
function lxUrlLuxyra(u) {
  try { const x = new URL(String(u)); return x.protocol === "https:" && (x.hostname === "luxyra.fr" || x.hostname.endsWith(".luxyra.fr")); } catch (e) { return false; }
}

// ============================================================
// 1. CRÉER UNE SESSION CHECKOUT
// ============================================================
async function handleCreateCheckout(request, env) {
  try {
    const body = await request.json();
    const { salon_id, plan, email } = body;
    if (!salon_id || !plan || !email) return jsonResponse({ error: "salon_id, plan et email requis" }, 400);

    // Lit les prix de packs SMS depuis app_config (centralisé, modif depuis admin)
    // Fallback hardcodé si la table n'est pas accessible
    const smsPacks = {
      sms_100: { amount: 1099, qty: 100, label: "Pack 100 SMS" },
      sms_250: { amount: 2399, qty: 250, label: "Pack 250 SMS" },
      sms_500: { amount: 4499, qty: 500, label: "Pack 500 SMS" },
      sms_1000: { amount: 8299, qty: 1000, label: "Pack 1000 SMS" },
    };
    try {
      const cfgRes = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/app_config?id=eq.1&select=config`, {
        headers: { apikey: env.SUPABASE_SERVICE_KEY, Authorization: `Bearer ${env.SUPABASE_SERVICE_KEY}` }
      });
      const cfgRows = await cfgRes.json();
      if (cfgRows && cfgRows[0] && cfgRows[0].config) {
        const cfg = cfgRows[0].config;
        // Conversion € → cents (Stripe attend des cents en entier)
        if (cfg.sms_pack_100_eur != null) smsPacks.sms_100.amount = Math.round(Number(cfg.sms_pack_100_eur) * 100);
        if (cfg.sms_pack_250_eur != null) smsPacks.sms_250.amount = Math.round(Number(cfg.sms_pack_250_eur) * 100);
        if (cfg.sms_pack_500_eur != null) smsPacks.sms_500.amount = Math.round(Number(cfg.sms_pack_500_eur) * 100);
        if (cfg.sms_pack_1000_eur != null) smsPacks.sms_1000.amount = Math.round(Number(cfg.sms_pack_1000_eur) * 100);
      }
    } catch (e) { console.warn("app_config fetch failed for SMS packs, using fallback:", e?.message); }

    // 2026-10-08 : packs SMS réservés au forfait Pro PAYÉ (pas pendant l'essai, ni en Essentiel :
    // l'envoi serait de toute façon refusé par gateSmsAndDecrementCredit → crédits payés inutilisables).
    if (smsPacks[plan]) {
      const sPack = await supabaseGet(env, salon_id);
      if (!sPack || sPack.plan !== "pro") {
        return jsonResponse({ error: "Les SMS sont disponibles avec l'abonnement Pro (pas pendant l'essai gratuit)." }, 403);
      }
    }

    let customerId = await getOrCreateStripeCustomer(env, email, salon_id);
    if (!customerId) return jsonResponse({ error: "Impossible de créer le client Stripe." }, 500);

    if (smsPacks[plan]) {
      const pack = smsPacks[plan];
      const session = await stripeAPI(env, "checkout/sessions", {
        customer: customerId, mode: "payment", locale: "fr",
        "line_items[0][price_data][currency]": "eur",
        "line_items[0][price_data][product_data][name]": pack.label,
        "line_items[0][price_data][unit_amount]": String(pack.amount),
        "line_items[0][quantity]": "1",
        "payment_intent_data[description]": `${pack.label} — Luxyra`,
        success_url: `https://luxyra.fr/app?sms_pack=success&qty=${pack.qty}`,
        cancel_url: "https://luxyra.fr/app?sms_pack=cancel",
        "metadata[salon_id]": salon_id, "metadata[type]": "sms_pack", "metadata[sms_qty]": String(pack.qty),
      });
      if (!session?.url) { try { await reportWorkerError(env, "worker:api", new Error('Stripe SMS error'), { reponse: JSON.stringify(session).slice(0, 500) }, "error"); } catch (_) {} return jsonResponse({ error: "Paiement momentanément indisponible, merci de réessayer." }, 500); }
      return jsonResponse({ url: session.url, session_id: session.id });
    }

    // === Programme "100 Fondateurs" ===
    // Si plan = pro ET il reste des places fondateur disponibles, on bascule sur
    // le price Pro Fondateur (14,99€/mois à vie au lieu de 24,99€).
    // Note importante : on CHECK seulement la dispo ici, on ne CLAIM PAS le slot
    // (un user qui annule ne consomme pas une place). Le claim réel se fait dans
    // le webhook Stripe "customer.subscription.created" pour les souscriptions
    // taggées is_founder=true (voir handleStripeWebhook).
    // 2026-10-10 : un salon inscrit « en cours d'immatriculation » doit renseigner son SIRET avant de s'abonner
    // (la base refuse un salon actif sans SIRET : sans ce contrôle, le paiement passerait sans activer le compte).
    {
      let _sal = null;
      try { _sal = await lxLireEtablissement(env, salon_id); } // 27/12/2026 (m1) : état inconnu -> pas de paiement
      catch (_) { return jsonResponse({ error: "Impossible de vérifier votre compte pour le moment. Réessayez dans une minute.", code: "base_indisponible" }, 503); }
      if (_sal && !String(_sal.siret || "").trim()) return jsonResponse({ error: "Ajoutez d'abord votre SIRET (Paramètres → Infos établissement) : il est obligatoire pour activer l'abonnement.", code: "siret_requis" }, 400);
      // 26/12/2026 (n° 6) : compte suspendu par l'administration : pas de nouvel abonnement (il serait payé sans rendre l'accès)
      if (lxSuspenduParAdmin(_sal)) return jsonResponse({ error: "Votre compte est suspendu. Écrivez à support@luxyra.fr avant de vous abonner.", code: "compte_suspendu" }, 403);
      // 2026-10-31 (contre-audit 4, B3) : jamais un 2e abonnement si un abonnement Stripe vivant (non programmé pour
      // s'arrêter) existe déjà : le changement de forfait passe par /api/stripe/switch-plan.
      if (_sal && _sal.stripe_subscription_id) {
        const _sub = await stripeAPI(env, `subscriptions/${encodeURIComponent(_sal.stripe_subscription_id)}`, null, "GET");
        // 2026-10-31 (contre-audit 5, R4) : lecture Stripe impossible -> on ne prend aucun risque de double abonnement
        const _absent = _sub && _sub.error && (String(_sub.error.code || "") === "resource_missing" || Number(_sub.error.http_status) === 404);
        if (!_sub || (_sub.error && !_absent)) return jsonResponse({ error: "Impossible de vérifier votre abonnement pour le moment. Réessayez dans une minute.", code: "stripe_indisponible" }, 503);
        const _st = _absent ? "" : String(_sub.status || "");
        const _vivant = ["active", "trialing", "past_due", "unpaid", "incomplete"].includes(_st);
        // R5 : impayé -> régulariser par le portail (jamais un 2e abonnement)
        if (_st === "past_due" || _st === "unpaid") return jsonResponse({ error: "Un paiement de votre abonnement n'a pas abouti. Mettez à jour votre moyen de paiement pour le régulariser.", code: "regulariser" }, 409);
        if (_vivant && !_sub.cancel_at_period_end && !_sub.cancel_at) {
          return jsonResponse({ error: "Vous avez déjà un abonnement Luxyra en cours. Pour changer de formule : Paramètres → « Changer de forfait » (en haut).", code: "abonnement_actif" }, 409);
        }
        // R2 : abonnement encore en cours mais programmé pour s'arrêter -> on le RÉACTIVE (pas de 2e abonnement, pas de double prélèvement)
        if ((_st === "active" || _st === "trialing") && (_sub.cancel_at_period_end || _sub.cancel_at)) {
          const _re = await stripeAPI(env, `subscriptions/${encodeURIComponent(_sub.id)}`, { cancel_at_period_end: "false", cancel_at: "" }, "POST", null, "lx-reactiver-" + _sub.id + "-" + String(_sub.cancel_at || _sub.current_period_end || ""));
          if (!_re || _re.error) return jsonResponse({ error: "La reprise de votre abonnement n'a pas abouti. Réessayez ou écrivez à contact@luxyra.fr.", code: "stripe_indisponible" }, 503);
          const _planActuel = (_sal.plan === "pro") ? "pro" : "essential";
          const _planVoulu = (plan === "pro") ? "pro" : "essential";
          let _chg = null;
          if (_planVoulu !== _planActuel) _chg = await lxChangerFormuleSub(env, _sal, _planVoulu, _re);
          if (_sal.status === "cancelled" || _sal.status === "suspended") await supabaseUpdate(env, salon_id, { status: "active" });
          return jsonResponse({ reactive: true, plan: _chg && _chg.ok ? _planVoulu : _planActuel, message: "Votre abonnement est repris : il continue sans interruption" + (_chg && !_chg.ok ? " (le changement de formule n'a pas pu se faire : Paramètres → « Changer de forfait »)" : "") + "." });
        }
      }
    }
    // 2026-10-31 (B3) : une seule session de paiement d'abonnement ouverte par établissement (deux onglets = deux paiements sinon)
    try {
      const _ouv = await stripeAPI(env, `checkout/sessions?customer=${encodeURIComponent(customerId)}&status=open&limit=20`, null, "GET");
      for (const _cs of (_ouv && Array.isArray(_ouv.data) ? _ouv.data : [])) {
        if (_cs && _cs.mode === "subscription" && _cs.metadata && _cs.metadata.salon_id === salon_id) await stripeAPI(env, `checkout/sessions/${encodeURIComponent(_cs.id)}/expire`, {}, "POST");
      }
    } catch (e) { console.warn("[create-checkout] expiration des sessions ouvertes:", e?.message); }
    let priceId = plan === "pro" ? CONFIG.PRICE_PRO : CONFIG.PRICE_ESSENTIAL;
    let isFounder = false;
    if (plan === "pro") {
      try {
        const r = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/rpc/founders_stats`, {
          method: "POST",
          headers: _sbHeaders(env),
          body: JSON.stringify({})
        });
        if (r.ok) {
          const stats = await r.json();
          const remaining = Array.isArray(stats) && stats[0] ? Number(stats[0].remaining) : 0;
          if (remaining > 0) {
            priceId = CONFIG.PRICE_PRO_FOUNDER;
            isFounder = true;
          }
        }
      } catch (e) {
        // Si l'appel founders_stats échoue, on bascule en mode safe :
        // price Pro standard (mieux que de bloquer la souscription)
        console.warn("[founders_stats] check failed, fallback to standard price:", e?.message);
      }
    }

    const planLabel = plan === "pro" ? (isFounder ? "Pro Fondateur" : "Pro") : "Essentiel";
    const sessionParams = {
      customer: customerId, mode: "subscription", locale: "fr", // 31/10 : page de paiement Stripe en français
      // 2026-06-17 : on NE force PLUS payment_method_types. Stripe Checkout utilise
      // les moyens de paiement actives dans le dashboard (carte par defaut ; SEPA si/quand
      // tu l'actives). Evite l'erreur "sepa_debit is invalid" si SEPA non active en live.
      allow_promotion_codes: "true",
      "line_items[0][price]": priceId, "line_items[0][quantity]": "1",
      success_url: `https://luxyra.fr/app?checkout=success&plan=${plan}${isFounder ? "&founder=1" : ""}`,
      cancel_url: "https://luxyra.fr/app?checkout=cancel",
      "metadata[salon_id]": salon_id, "metadata[plan]": plan, "metadata[is_founder]": isFounder ? "true" : "false",
      "subscription_data[description]": `Abonnement Luxyra ${planLabel} — Mensuel`,
      "subscription_data[metadata][salon_id]": salon_id,
      "subscription_data[metadata][plan]": plan,
      "subscription_data[metadata][is_founder]": isFounder ? "true" : "false",
    };
    const session = await stripeAPI(env, "checkout/sessions", sessionParams);
    if (!session?.url) { try { await reportWorkerError(env, "worker:api", new Error('Stripe checkout error'), { reponse: JSON.stringify(session).slice(0, 500) }, "error"); } catch (_) {} return jsonResponse({ error: "Paiement momentanément indisponible, merci de réessayer." }, 500); }
    return jsonResponse({ url: session.url, session_id: session.id });
  } catch(e) { { try { await reportWorkerError(env, "worker:api", e, { route: 'Checkout error' }, "error"); } catch (_) {} return jsonResponse({ error: "Erreur interne, réessayez dans un instant." }, 500); } }
}

// ============================================================
// 2. WEBHOOK STRIPE — FIX W1: SIGNATURE VERIFIED
// ============================================================
// 27/12/2026 (m1) : base illisible ou injoignable pendant un évènement -> rien n'est décidé, réponse 500 : Stripe renvoie l'évènement.
async function handleWebhook(request, env) {
  try { return await lxWebhookTraiter(request, env); }
  catch (e) {
    if (!e || !e.lxRejouer) throw e;
    console.error("Stripe webhook, à rejouer :", e.message);
    try { await reportWorkerError(env, "worker:stripe-webhook", e, { suite: "réponse 500 : Stripe renverra l'évènement" }, "error"); } catch (_) {}
    return jsonResponse({ error: "Base momentanément indisponible, évènement à renvoyer" }, 500);
  }
}
async function lxWebhookTraiter(request, env) {
  const payload = await request.text();
  const sig = request.headers.get("stripe-signature");

  let event;
  if (env.STRIPE_WEBHOOK_SECRET) {
    event = await verifyStripeSignature(payload, sig, env.STRIPE_WEBHOOK_SECRET);
    if (!event) {
      console.error("Stripe webhook: invalid signature rejected");
      return jsonResponse({ error: "Invalid signature" }, 401);
    }
  } else {
    // SECURITE 2026-10-08 : sans secret, l'evenement recu n'est PAS cru : il est relu chez Stripe.
    let recu = null;
    try { recu = JSON.parse(payload); } catch (e) { return jsonResponse({ error: "Invalid payload" }, 400); }
    if (!recu || typeof recu.id !== "string" || !/^evt_[A-Za-z0-9]+$/.test(recu.id)) return jsonResponse({ error: "Invalid event" }, 400);
    const relu = await stripeAPI(env, `events/${recu.id}`, null, "GET");
    if (!relu || relu.error || relu.id !== recu.id) {
      await reportWorkerError(env, "worker:stripe-webhook", new Error("STRIPE_WEBHOOK_SECRET absent et evenement non verifiable"), { event_id: recu.id }, "critical");
      return jsonResponse({ error: "Event not verifiable" }, 401);
    }
    event = relu;
  }

  const type = event.type;
  const data = event.data?.object;
  console.log("Stripe webhook:", type);

  switch (type) {
    case "checkout.session.completed": {
      const salonId = data.metadata?.salon_id;
      const plan = data.metadata?.plan || "pro";
      const isFounder = data.metadata?.is_founder === "true";
      if (data.metadata?.type === "sms_pack") {
        const qty = parseInt(data.metadata.sms_qty || "0");
        if (salonId && qty > 0) {
          // 2026-10-09 : idempotent — un même paiement Stripe (évènement rejoué) ne crédite qu'une fois
          try {
            const _deja = await (await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/sms_mouvements?select=id&salon_id=eq.${encodeURIComponent(salonId)}&type=eq.achat_pack&motif=ilike.*${encodeURIComponent(String(data.id || "x"))}*&limit=1`, { headers: _sbHeaders(env) })).json();
            if (Array.isArray(_deja) && _deja.length) { console.log("[sms_pack] déjà crédité :", data.id); break; }
          } catch (_) {}
          // 2026-10-09 : crédit ATOMIQUE + historique (avant : lecture puis écriture, un SMS envoyé entre les deux était perdu)
          const _cr = await lxCrediterSms(env, salonId, qty, "achat_pack", (Number(data.amount_total) || 0) / 100, "Pack " + qty + " SMS (Stripe " + String(data.id || "") + ")", "salon");
          if (!_cr || !_cr.ok) {
            const salon = await supabaseGet(env, salonId);
            await supabaseUpdate(env, salonId, { sms_credits: (salon?.sms_credits || 0) + qty });
          }
          await lxFactureSms(env, salonId, qty, (Number(data.amount_total) || 0) / 100, data.payment_intent || data.id, false);
          // (les SMS en attente repartent via le déclencheur trg_sms_recharge sur salons)
        }
        break;
      }
      // 2026-10-08 : Click & Collect payé en ligne (filet si le client ferme l'onglet avant le retour)
      if (data.metadata?.type === "click_collect") {
        // 28/12/2026 (7.0.16) : base ou Stripe illisible, alerte non écrite -> 500, Stripe renvoie l'évènement (avant : perdu en silence)
        try { const _rc = await ccFinaliserPaiement(env, data.metadata.commande_id, data, event && event.created, null); if (_rc && _rc.code >= 500) throw lxARejouer(_rc.erreur); }
        catch (e) { console.error("cc finalize webhook:", e); if (e && e.lxRejouer) return jsonResponse({ error: "processing" }, 500); }
        break;
      }
      // FAILLE CORRIGÉE 2026-10-08 : TOUT paiement Checkout portant un salon_id (acompte d'un client,
      // bon cadeau, carte...) passait ici comme un ABONNEMENT : le salon passait Pro/actif, et son
      // véritable abonnement Luxyra était ANNULÉ chez Stripe (anti-double-facturation de updateSalonPlan).
      // Seules les sessions d'abonnement modifient le forfait.
      if (data.mode !== "subscription" || !data.subscription) break;
      if (salonId) {
        // 2026-10-17 audit réglages (#1) : forfait AVANT l'abonnement (réouverture du site seulement si on passe en Pro)
        let _ancienPlan = "pro";
        try { const _av = await supabaseGet(env, salonId); _ancienPlan = (_av && _av.status !== "cancelled") ? (_av.plan || "essential") : "essential"; } catch (_) {}
        const _applique = await updateSalonPlan(env, salonId, plan, data.subscription, data.customer);
        if (_applique === false) break; // 2026-10-31 (R1) : rejeu / doublon -> rien d'autre (site, Fondateur) n'est touché
        if (plan === "pro") { try { await lxSiteApresPassagePro(env, salonId, _ancienPlan); } catch (e) { console.warn("[site après Pro]", e?.message); } }
        // === Programme "100 Fondateurs" : claim atomique du slot ===
        // Appelé uniquement si la session checkout est taguée is_founder=true.
        // claim_founder_slot() est atomique côté DB (SELECT FOR UPDATE + counter)
        // et idempotent (si déjà fondateur, retourne le founder_num existant).
        if (isFounder) {
          try {
            const r = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/rpc/claim_founder_slot`, {
              method: "POST",
              headers: _sbHeaders(env),
              body: JSON.stringify({ p_salon_id: salonId })
            });
            if (r.ok) {
              const founderNum = await r.json();
              console.log(`[FOUNDER] Salon ${salonId} marqué Fondateur #${founderNum}`);
            } else {
              console.warn(`[FOUNDER] claim_founder_slot HTTP ${r.status} pour salon ${salonId}`);
            }
          } catch (e) {
            console.warn(`[FOUNDER] claim_founder_slot exception pour salon ${salonId}:`, e?.message);
          }
        }
      }
      break;
    }

    case "invoice.paid": {
      // Support both old format (data.subscription) and new Stripe API 2026+ (data.parent.subscription_details)
      const subId = data.subscription || data.parent?.subscription_details?.subscription;
      const subMeta = data.parent?.subscription_details?.metadata || {};
      console.log("invoice.paid: subId=", subId, "directMeta=", JSON.stringify(subMeta));

      // Get salon_id: from parent metadata, line item metadata, or subscription fetch
      let salonId = subMeta.salon_id || data.lines?.data?.[0]?.metadata?.salon_id;
      let plan = subMeta.plan || data.lines?.data?.[0]?.metadata?.plan || "essential";

      if (!salonId && subId) {
        const sub = await lxLireAbonnement(env, subId); // 28/12/2026 (lot 2b) : Stripe illisible -> évènement renvoyé, jamais un paiement oublié
        salonId = sub?.metadata?.salon_id;
        plan = sub?.metadata?.plan || plan;
        console.log("invoice.paid: fetched sub metadata salonId=", salonId);
      }

      console.log("invoice.paid: final salonId=", salonId, "plan=", plan);

      if (salonId) {
        // Active + reset past_due_since (au cas où retry Stripe a réussi)
        // 26/12/2026 (n° 6) : sauf un compte suspendu par l'administration, qui le reste ; le paiement est noté au journal et signalé
        // 27/12/2026 (m1, m2) : état illisible -> évènement renvoyé par Stripe, jamais une réactivation au hasard ; une facture = une seule trace
        // 28/12/2026 (lot 2b) : hors renouvellement normal, l'état de l'abonnement est relu chez Stripe : l'accès n'est rendu que si le
        // paiement solde vraiment l'abonnement en cours (ni abonnement terminé, ni facture ancienne livrée en retard)
        const _avantPaiement = await lxLireEtablissement(env, salonId);
        const _verdict = lxSuspenduParAdmin(_avantPaiement) ? "suspendu_admin" : await lxVerdictPaiement(env, _avantPaiement, subId, data.id);
        if (_verdict === "suspendu_admin") {
          await lxEcrireEtablissement(env, salonId, { past_due_since: null });
          if (Number(data.amount_paid || 0) > 0 && await lxTraceStripeUneFois(env, "PAIEMENT_COMPTE_SUSPENDU", salonId, `${saEur(data.amount_paid)} € reçus (facture ${data.number || data.id || "?"}) : compte laissé suspendu`, data.id || event.id)) {
            try { await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/rpc/notify_admins`, { method: "POST", headers: _sbHeaders(env), body: JSON.stringify({ p_event_type: "payment_failed", p_title: "Paiement reçu d'un compte suspendu", p_body: `${_avantPaiement.nom || "Établissement"} : ${saEur(data.amount_paid)} €. Le compte reste suspendu ; mettez la facturation en pause ou réactivez-le.`, p_url: "/admin.html?tab=revenus&sub=stripe", p_payload: {} }) }); } catch (_) {}
          }
        } else if (_verdict === "reste_du") {
          // 28/12/2026 (lot 2b) : une autre facture, plus récente, reste impayée : le compte garde son statut et la date du premier échec
          if (Number(data.amount_paid || 0) > 0 && await lxTraceStripeUneFois(env, "PAIEMENT_RESTE_DU", salonId, `${saEur(data.amount_paid)} € reçus (facture ${data.number || data.id || "?"}), une facture plus récente reste impayée : statut du compte inchangé (${_avantPaiement.status})`, data.id || event.id)) {
            try { await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/rpc/notify_admins`, { method: "POST", headers: _sbHeaders(env), body: JSON.stringify({ p_event_type: "payment_failed", p_title: "Paiement reçu, une facture reste impayée", p_body: `${_avantPaiement.nom || "Établissement"} : ${saEur(data.amount_paid)} €. Une facture plus récente reste à régler ; le statut du compte ne change pas.`, p_url: "/admin.html?tab=revenus&sub=stripe", p_payload: {} }) }); } catch (_) {}
          }
        } else if (_verdict === "termine") {
          // 28/12/2026 (lot 2) : paiement arrivé APRÈS la résiliation : le statut ne change pas ; noté une fois au journal et signalé
          if (Number(data.amount_paid || 0) > 0 && await lxTraceStripeUneFois(env, "PAIEMENT_ABONNEMENT_TERMINE", salonId, `${saEur(data.amount_paid)} € reçus (facture ${data.number || data.id || "?"}) pour un abonnement déjà terminé : statut du compte inchangé (${_avantPaiement.status})`, data.id || event.id)) {
            try { await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/rpc/notify_admins`, { method: "POST", headers: _sbHeaders(env), body: JSON.stringify({ p_event_type: "payment_failed", p_title: "Paiement reçu après la fin d'un abonnement", p_body: `${_avantPaiement.nom || "Établissement"} : ${saEur(data.amount_paid)} €. ${_avantPaiement.status === "cancelled" ? "Le compte n'est pas rouvert" : "Le statut du compte ne change pas"} ; vérifiez dans Stripe s'il faut rembourser.`, p_url: "/admin.html?tab=revenus&sub=stripe", p_payload: {} }) }); } catch (_) {}
          }
        } else await lxEcrireEtablissement(env, salonId, { status: "active", past_due_since: null });

        // === BONUS 150 SMS one-shot au 1er paiement Pro (LIVE uniquement) ===
        // - data.livemode = true sur les paiements réels (false en mode test Stripe)
        // - welcome_sms_bonus_given = false → bonus pas encore donné
        // - plan === "pro" → seul le plan Pro a le bonus SMS
        // amount_paid > 0 : un VRAI 1er paiement (pas une facture à 0 € : code promo 100 %, prorata…)
        // 28/12/2026 (lot 2b) : pas d'avantage de bienvenue ni de parrainage pour un paiement reçu après la fin de l'abonnement (seule la facture est établie)
        const _avantages = _verdict !== "termine";
        if (_avantages && data.livemode === true && plan === "pro" && Number(data.amount_paid || 0) > 0) {
          try {
            const salonRow = await supabaseGet(env, salonId);
            if (salonRow && salonRow.welcome_sms_bonus_given !== true) {
              const newCredits = (salonRow.sms_credits || 0) + 150;
              await supabaseUpdate(env, salonId, {
                sms_credits: newCredits,
                welcome_sms_bonus_given: true
              });
              try { await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/sms_mouvements`, { method: "POST", headers: _sbHeaders(env, { Prefer: "return=minimal" }), body: JSON.stringify({ salon_id: salonId, type: "bonus", delta: 150, solde_apres: newCredits, motif: "Bonus 1er paiement Pro", auteur: "systeme" }) }); } catch (_) {}
              console.log("invoice.paid: 150 SMS bonus credited to salon", salonId, "new total=", newCredits);
            }
          } catch (e) { console.warn("SMS bonus error:", e?.message || e); }
        }

        // === PARRAINAGE (2026-10-10) : 1er VRAI paiement du filleul -> 1 mois offert au parrain ;
        // et si CE salon est un parrain qui vient de s'abonner, ses mois offerts en attente sont appliqués.
        if (_avantages && Number(data.amount_paid || 0) > 0) {
          // 2026-10-10 : date du 1er paiement (départ des 15 jours pour fournir les justificatifs)
          try { const _sa = await supabaseGet(env, salonId); if (_sa && (!_sa.abonne_depuis || (!_sa.documents_kbis && _sa.documents_kbis_supprime_le && new Date(_sa.abonne_depuis) < new Date(_sa.documents_kbis_supprime_le)))) await supabaseUpdate(env, salonId, { abonne_depuis: new Date().toISOString() }); } catch (_) {} // 03/11 : reprise après suppression du Kbis (5 ans) -> nouveau départ des 15 jours
          try { await lxParrainageRecompenser(env, salonId); } catch (e) { console.error("parrainage:", e?.message || e); }
        }
        if (_avantages) try { await lxParrainageAppliquerEnAttente(env, salonId); } catch (e) { console.error("parrainage attente:", e?.message || e); }

        try {
          // Lit le prix réel + TVA réelle depuis app_config (centralisation : un seul endroit à modifier)
          // Fallback hardcodé si la table n'est pas accessible (planPrix = HT, tvaPct = % TVA Luxyra)
          let planPrix = plan === "pro" ? 24.99 : 14.99;
          let tvaPct = 0;  // 0 en franchise micro (art. 293B), 20 en SAS assujetti
          try {
            const cfgRes = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/app_config?id=eq.1&select=config`, {
              headers: { apikey: env.SUPABASE_SERVICE_KEY, Authorization: `Bearer ${env.SUPABASE_SERVICE_KEY}` }
            });
            const cfgRows = await cfgRes.json();
            if (cfgRows && cfgRows[0] && cfgRows[0].config) {
              const cfg = cfgRows[0].config;
              if (plan === "pro" && cfg.plan_pro_eur != null) planPrix = Number(cfg.plan_pro_eur);
              else if (plan !== "pro" && cfg.plan_essential_eur != null) planPrix = Number(cfg.plan_essential_eur);
              if (cfg.luxyra_tva_pct != null) tvaPct = Number(cfg.luxyra_tva_pct);
            }
          } catch (e) { console.warn("app_config fetch failed, using fallback:", e?.message); }
          // Calcul HT/TVA/TTC : planPrix est interprété comme HT
          // → en franchise (tvaPct=0) : HT = TTC, TVA = 0 (comportement actuel inchangé)
          // → en SAS (tvaPct=20) : TVA et TTC calculés automatiquement
          let ht = planPrix;
          let tvaAmount = Math.round(ht * tvaPct) / 100;  // arrondi au centime
          let ttc = Math.round((ht + tvaAmount) * 100) / 100;
          // 2026-10-08 : la facture reprend le montant REELLEMENT paye (tarif Fondateur, prorata, remise).
          // 2026-10-10 : y compris 0 € (mois offert, parrainage, code 100 %) : avant, une facture à 0 € était
          // émise au prix catalogue. Le prix avant remise et la remise sont détaillés sur la facture.
          let brut = null, remise = 0, remiseLib = null;
          if (typeof data.amount_paid === "number") {
            ttc = Math.round(data.amount_paid) / 100;
            ht = Math.round((ttc / (1 + tvaPct / 100)) * 100) / 100;
            tvaAmount = Math.round((ttc - ht) * 100) / 100;
            const sub0 = typeof data.subtotal === "number" ? data.subtotal / 100 : ttc;
            brut = Math.max(sub0, ttc);
            remise = Math.round((brut - ttc) * 100) / 100;
            if (remise > 0.004) {
              const libs = [];
              if (Number(data.starting_balance || 0) < 0) {
                let estParrainage = false;
                try { const pp = await lxSbGet(env, `parrainages?select=id&parrain_id=eq.${salonId}&statut=eq.recompense&limit=1`); estParrainage = pp.length > 0; } catch (_) {}
                libs.push(estParrainage ? "mois offert — parrainage" : "crédit (geste commercial)");
              }
              const ds = (data.total_discount_amounts || []).filter((x) => Number(x.amount) > 0);
              if (ds.length || (data.discount && data.discount.coupon)) libs.push("remise" + (data.discount && data.discount.coupon && data.discount.coupon.name ? " « " + data.discount.coupon.name + " »" : ""));
              remiseLib = libs.join(" + ") || "remise";
            }
          }
          let _fondateur = false;
          try { const _s = await supabaseGet(env, salonId); _fondateur = !!(_s && _s.is_founder); } catch (_e) {}
          const sbUrl = CONFIG.SUPABASE_URL;
          // 2026-10-10 : numéro attribué par la base à l'insertion (verrou : ni trou ni doublon) ; une seule facture par facture Stripe
          const numero = null;
          const periodStart = data.lines?.data?.[0]?.period?.start ? new Date(data.lines.data[0].period.start * 1000).toISOString().slice(0, 10) : null;
          const periodEnd = data.lines?.data?.[0]?.period?.end ? new Date(data.lines.data[0].period.end * 1000).toISOString().slice(0, 10) : null;
          // Detect actual payment method used
          let modePaiement = "carte";
          try {
            if (data.charge) {
              const charge = await stripeAPI(env, `charges/${data.charge}`, null, "GET");
              if (charge.payment_method_details?.type === "sepa_debit") modePaiement = "sepa";
            } else if (data.payment_intent) {
              const pi = await stripeAPI(env, `payment_intents/${data.payment_intent}`, null, "GET");
              if (pi.payment_method_types?.includes("sepa_debit") && !pi.payment_method_types?.includes("card")) modePaiement = "sepa";
              else if (pi.charges?.data?.[0]?.payment_method_details?.type === "sepa_debit") modePaiement = "sepa";
            }
          } catch(e) {}
          const insertBody = {
            salon_id: salonId, numero, montant_ht: ht, taux_tva: tvaPct, montant_tva: tvaAmount, montant_ttc: ttc,
            type: "abonnement", montant_brut: brut, remise, remise_libelle: remiseLib,
            date_paiement: data.status_transitions?.paid_at ? new Date(data.status_transitions.paid_at * 1000).toISOString() : new Date().toISOString(),
            description: `Abonnement Luxyra ${plan === "pro" ? (_fondateur ? "Pro Fondateur" : "Pro") : "Essentiel"} - Mensuel`,
            plan, periode_debut: periodStart, periode_fin: periodEnd,
            stripe_invoice_id: data.id || null, stripe_payment_intent: data.payment_intent || data.charge || null,
            mode_paiement: Number(data.amount_paid || 0) > 0 ? modePaiement : "aucun (montant nul)", status: "paid"
          };
          console.log("invoice.paid: inserting facture", numero);
          const insertRes = await fetch(`${sbUrl}/rest/v1/factures_luxyra`, {
            method: "POST",
            headers: { "apikey": env.SUPABASE_SERVICE_KEY, "Authorization": `Bearer ${env.SUPABASE_SERVICE_KEY}`, "Content-Type": "application/json", "Prefer": "return=representation" },
            body: JSON.stringify(insertBody)
          });
          console.log("invoice.paid: insert status=", insertRes.status);
          if (!insertRes.ok) {
            const errText = await insertRes.text();
            console.log("invoice.paid: insert error=", errText);
          } else {
            // 2026-10-31 : identité figée + facture FR envoyée à l'abonné (une seule fois par facture)
            try {
              const _rows = await insertRes.json();
              const _f = Array.isArray(_rows) ? _rows[0] : null;
              if (_f && _f.id) { await lxFactMeta(env, _f, null); await lxFactureLuxyraEnvoyer(env, _f.id); }
            } catch (e) { try { await reportWorkerError(env, "worker:facture-luxyra-email", e, { stripe_invoice: data.id || null }, "error"); } catch (_) {} }
          }
        } catch (e) { console.log("Invoice generation error:", e.message); }
      } else {
        console.log("invoice.paid: NO salonId found anywhere");
      }
      break;
    }

    case "charge.dispute.created": {
      // 2026-10-09 : alerte immédiate (à activer dans Stripe : évènement charge.dispute.created sur ce webhook)
      try {
        const ech = data.evidence_details?.due_by ? new Date(data.evidence_details.due_by * 1000).toLocaleDateString("fr-FR") : "?";
        await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/rpc/notify_admins`, { method: "POST", headers: _sbHeaders(env), body: JSON.stringify({ p_event_type: "payment_failed", p_title: "⚠️ Nouveau litige Stripe", p_body: `${(data.amount || 0) / 100} € — motif ${data.reason} — réponse avant le ${ech}`, p_url: "/admin.html#stripe", p_payload: {} }) });
      } catch (_) {}
      break;
    }

    case "invoice.payment_failed": {
      const subId = data.subscription || data.parent?.subscription_details?.subscription;
      const pfMeta = data.parent?.subscription_details?.metadata || {};
      let pfSalonId = pfMeta.salon_id;
      if (!pfSalonId && subId) {
        const sub = await lxLireAbonnement(env, subId);
        pfSalonId = sub?.metadata?.salon_id;
      }
      if (pfSalonId) {
        // 26/12/2026 (n° 6) : un compte suspendu par l'administration ne redevient pas « impayé » (l'impayé garde l'accès à l'application)
        // 28/12/2026 (lot 2b) : l'avis d'échec peut arriver en retard ou concerner un premier paiement refusé : l'état réel est relu chez
        // Stripe avant d'agir. Illisible -> rien n'est modifié, Stripe renvoie l'évènement.
        const _avantEchec = await lxLireEtablissement(env, pfSalonId);
        if (!_avantEchec) break;
        const _sansEffet = await lxEchecSansEffet(env, _avantEchec, subId, data.id);
        if (_sansEffet) {
          await lxTraceStripeUneFois(env, "ECHEC_ABONNEMENT_TERMINE", pfSalonId, `Paiement refusé (facture ${data.number || data.id || "?"}), ${_sansEffet} : statut du compte inchangé (${_avantEchec.status})`, data.id || event.id);
          break;
        }
        // Un compte déjà suspendu le reste : l'accès revient quand le paiement est reçu (invoice.paid). La date du PREMIER échec est gardée
        // tant que le compte est impayé (elle fait courir les 10 jours de la tâche de nuit) ; un compte à jour repart d'une date neuve,
        // même s'il porte encore la date d'un ancien impayé.
        const _dejaImpaye = _avantEchec.status === "past_due" && !!_avantEchec.past_due_since;
        if (_avantEchec.status !== "suspended" && !_dejaImpaye) await lxEcrireEtablissement(env, pfSalonId, { status: "past_due", past_due_since: new Date().toISOString() });
        // E-mail « Échec du prélèvement » : au premier échec ; ensuite les rappels de la tâche de nuit (3 et 7 jours) prennent le relais
        if (!_dejaImpaye) {
          try { await callBillingEmail(env, pfSalonId, "payment_failed"); }
          catch (e) { console.warn("billing-email payment_failed failed:", e?.message || e); }
        }
      }
      break;
    }

    case "customer.subscription.deleted": {
      const salonId = data.metadata?.salon_id;
      if (salonId) {
        // GARDE-FOU CRITIQUE : ignore si la sub deletée n'est PAS la sub active du salon.
        // Sans ça, l'expiration d'une vieille sub annulée écraserait le statut alors
        // qu'une nouvelle sub est en cours (cas réel rencontré 2026-05-03).
        const salon = await lxLireEtablissement(env, salonId);
        // 27/12/2026 (M1) : résiliation déjà enregistrée pendant une suspension : un renvoi de Stripe ne touche plus au compte
        if (salon && !salon.stripe_subscription_id && await lxTraceStripeExiste(env, "ABONNEMENT_RESILIE_COMPTE_SUSPENDU", data.id)) break;
        if (salon && salon.stripe_subscription_id && salon.stripe_subscription_id !== data.id) {
          console.log(`[ignored] subscription.deleted pour ${data.id} ≠ sub active ${salon.stripe_subscription_id} du salon ${salonId}`);
          break;
        }
        // 28/12/2026 (lot 2b) : essai en cours, aucun abonnement enregistré : une souscription jamais payée vient d'expirer ; ni le statut d'essai ni la
        // caisse test ne changent (quitter le statut « essai » fait passer la caisse en réel)
        if (salon && salon.status === "trial" && !salon.stripe_subscription_id) break;
        // cancelled_at = ancrage légal des 6 ans de conservation des données comptables.
        // On ne l'écrase pas s'il est déjà défini (ré-résiliation, ou l'utilisateur a
        // résilié via /api/cancel-subscription qui set déjà cancelled_at).
        // Toujours la date de la DERNIÈRE résiliation effective : les 6 ans courent à partir
        // de la fin réelle de l'abonnement (un ancien cancelled_at, ex. résiliation puis
        // réabonnement, raccourcirait à tort la durée légale de conservation).
        // 2026-10-10 : fin de la garantie Fondateur à la résiliation (CGV art. 5 bis) — la place redevient disponible
        const updates = { plan: "essential", status: "cancelled", past_due_since: null, cancelled_at: new Date().toISOString(), is_founder: false, founder_num: null };
        // 27/12/2026 (M1) : compte suspendu par l'administration : il RESTE suspendu (« résilié » permettait de se réabonner et de rouvrir
        // le compte). L'abonnement terminé est détaché : à la réactivation, il faudra choisir un essai daté ou une offre.
        const _suspenduAdmin = lxSuspenduParAdmin(salon);
        if (_suspenduAdmin) { delete updates.status; updates.stripe_subscription_id = null; }
        await lxEcrireEtablissement(env, salonId, updates);
        if (_suspenduAdmin) await lxTraceStripeUneFois(env, "ABONNEMENT_RESILIE_COMPTE_SUSPENDU", salonId, `Abonnement ${data.id} terminé : compte laissé suspendu`, data.id);
        await lxSiteCouperForfait(env, salonId);  // 2026-10-17 audit réglages (#1) : état mémorisé pour le retour en Pro
      }
      break;
    }

    case "customer.subscription.updated": {
      const salonId = data.metadata?.salon_id;
      const priceId = data.items?.data?.[0]?.price?.id;
      if (salonId && priceId) {
        // GARDE-FOU : ignore si la sub updatée n'est PAS la sub active du salon
        const salon = await supabaseGet(env, salonId);
        if (salon && salon.stripe_subscription_id && salon.stripe_subscription_id !== data.id) {
          console.log(`[ignored] subscription.updated pour ${data.id} ≠ sub active ${salon.stripe_subscription_id} du salon ${salonId}`);
          break;
        }
        // 28/12/2026 (lot 2) : compte résilié : une modification renvoyée en retard ne lui rend ni forfait ni site (un réabonnement passe par
        // checkout.session.completed)
        if (salon && salon.status === "cancelled") break;
        // FIX 2026-10-09 : le prix Fondateur est un forfait Pro (avant : il repassait le salon en Essentiel
        // à chaque évènement Stripe). Un prix inconnu ne change plus le forfait.
        const newPlan = (priceId === CONFIG.PRICE_PRO || priceId === CONFIG.PRICE_PRO_FOUNDER) ? "pro"
          : (priceId === CONFIG.PRICE_ESSENTIAL ? "essential" : null);
        if (!newPlan) { console.warn(`[subscription.updated] prix inconnu ${priceId} pour ${salonId} : forfait inchangé`); break; }
        // Si la sub est marquée pour annulation à la fin de période (cancel_at_period_end),
        // on garde status=active jusqu'à l'expiration réelle (c'est subscription.deleted qui passera à cancelled).
        // L'utilisateur conserve son accès jusqu'à la fin de la période payée.
        // 2026-10-10 : passage en Essentiel = fin de la garantie Fondateur (CGV art. 5 bis)
        await supabaseUpdate(env, salonId, newPlan === "pro" ? { plan: newPlan } : { plan: newPlan, is_founder: false, founder_num: null });
        // 2026-10-17 audit réglages (#1) : cet évènement arrive aussi à CHAQUE renouvellement mensuel. Avant, il remettait
        // site_actif / reservation_active à true pour tout salon Pro (un salon fermé pour congés était rouvert).
        // Désormais : coupure seulement en passant en Essentiel ; réouverture seulement lors d'un vrai passage Essentiel -> Pro.
        if (newPlan !== "pro") { if (!salon || salon.plan === "pro") await lxSiteCouperForfait(env, salonId); }
        else await lxSiteApresPassagePro(env, salonId, salon ? salon.plan : "pro");
      }
      break;
    }

    // Stripe Connect: account status changed
    case "account.updated": {
      const connectId = data.id;
      if (connectId) {
        // Find salon by Connect ID
        const salonRes = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/salons?stripe_connect_id=eq.${connectId}&select=id&limit=1`, {
          headers: { apikey: env.SUPABASE_SERVICE_KEY, Authorization: `Bearer ${env.SUPABASE_SERVICE_KEY}` }
        });
        const salons = await salonRes.json();
        if (Array.isArray(salons) && salons[0]) {
          // 2026-10-14 audit : même codification partout (avant : « payouts_pending » jamais écrit ici -> salon
          // qui encaissait affiché « vérification en cours » et acompte coupé sur le site)
          const status = lxConnectStatut(data);
          await supabaseUpdate(env, salons[0].id, { stripe_connect_status: status });
          console.log("Connect account.updated:", connectId, "status:", status);
        }
      }
      break;
    }
  }

  return jsonResponse({ received: true });
}

// ============================================================
// 3. CUSTOMER PORTAL
// ============================================================
async function handlePortal(request, env) {
  try {
    const { salon_id } = await request.json();
    if (!salon_id) return jsonResponse({ error: "salon_id requis" }, 400);
    const salon = await supabaseGet(env, salon_id);
    if (!salon?.stripe_customer_id) return jsonResponse({ error: "Pas d'abonnement Stripe trouvé" }, 400);
    const session = await stripeAPI(env, "billing_portal/sessions", { customer: salon.stripe_customer_id, return_url: "https://luxyra.fr/app" });
    if (!session?.url) { try { await reportWorkerError(env, "worker:api", new Error('Erreur Stripe'), { reponse: JSON.stringify(session).slice(0, 500) }, "error"); } catch (_) {} return jsonResponse({ error: "Paiement momentanément indisponible, merci de réessayer." }, 500); }
    return jsonResponse({ url: session.url });
  } catch(e) { { try { await reportWorkerError(env, "worker:api", e, { route: 'Portal error' }, "error"); } catch (_) {} return jsonResponse({ error: "Erreur interne, réessayez dans un instant." }, 500); } }
}

// ============================================================
// 4. SWITCH PLAN
// ============================================================
async function handleOfferMonth(request, env) {
  try {
    const { salon_id, months, jwt } = await request.json();
    if (!salon_id || !months) return jsonResponse({ error: "salon_id et months requis" }, 400);
    const n = Math.max(1, Math.min(12, parseInt(months) || 0));
    if (!n) return jsonResponse({ error: "Nombre de mois invalide (1 à 12)" }, 400);
    // Verif admin : on rejoue is_admin() dans le contexte du JWT admin du panel
    if (!jwt) return jsonResponse({ error: "Authentification requise" }, 401);
    let isAdmin = false;
    try {
      const chk = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/rpc/is_admin`, {
        method: "POST",
        headers: { apikey: env.SUPABASE_ANON_KEY || CONFIG.SUPABASE_ANON_KEY, Authorization: "Bearer " + jwt, "Content-Type": "application/json" },
        body: "{}"
      });
      isAdmin = (await chk.json()) === true;
    } catch (_) { isAdmin = false; }
    if (!isAdmin) return jsonResponse({ error: "Accès réservé à l'administrateur" }, 403);
    const salon = await supabaseGet(env, salon_id);
    if (!salon) return jsonResponse({ error: "Établissement introuvable" }, 404);
    if (!salon.stripe_subscription_id) return jsonResponse({ error: "Cet établissement n'a pas d'abonnement Stripe : aucune échéance à décaler (geste réservé aux abonnés payants)." }, 400);
    const sub = await stripeAPI(env, `subscriptions/${salon.stripe_subscription_id}`, null, "GET");
    if (!sub || !sub.id || sub.status === "canceled") return jsonResponse({ error: "Abonnement Stripe introuvable ou annulé" }, 400);
    // Nouvelle echeance = max(fin de periode courante, maintenant) + N mois (calendaire)
    const nowS = Math.floor(Date.now() / 1000);
    const baseS = Math.max(Number(sub.current_period_end) || nowS, nowS);
    const d = new Date(baseS * 1000);
    d.setMonth(d.getMonth() + n);
    const newTrialEnd = Math.floor(d.getTime() / 1000);
    const updated = await stripeAPI(env, `subscriptions/${salon.stripe_subscription_id}`, {
      trial_end: String(newTrialEnd),
      proration_behavior: "none"
    });
    if (!updated || !updated.id) return jsonResponse({ error: "Stripe a refusé de décaler l'échéance. Rien n'a été modifié." }, 500);
    const nextStr = d.toISOString().slice(0, 10);
    try { await supabaseUpdate(env, salon_id, { free_until: nextStr }); } catch (_) {}
    try {
      await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/admin_log`, {
        method: "POST",
        headers: { apikey: env.SUPABASE_SERVICE_KEY, Authorization: `Bearer ${env.SUPABASE_SERVICE_KEY}`, "Content-Type": "application/json", Prefer: "return=minimal" },
        body: JSON.stringify({ action: "OFFER_MONTHS", salon_id: salon_id, details: "+" + n + " mois offerts — prochaine échéance Stripe repoussée au " + nextStr })
      });
    } catch (_) {}
    return jsonResponse({ success: true, months: n, next_billing: nextStr });
  } catch (e) { return jsonResponse({ error: "L'opération n'a pas abouti : vérifiez l'échéance dans Stripe avant de recommencer." }, 500); }
}

async function handleSwitchPlan(request, env) {
  try {
    const { salon_id, plan } = await request.json();
    if (!salon_id || !plan) return jsonResponse({ error: "salon_id et plan requis" }, 400);
    const salon = await supabaseGet(env, salon_id);
    if (!salon?.stripe_subscription_id) return jsonResponse({ error: "Pas d'abonnement actif" }, 400);
    const sub = await stripeAPI(env, `subscriptions/${salon.stripe_subscription_id}`, {}, "GET");
    if (!sub?.items?.data?.[0]) return jsonResponse({ error: "Impossible de lire l'abonnement" }, 500);
    const _r = await lxChangerFormuleSub(env, salon, plan, sub);
    if (_r.ok) return jsonResponse({ success: true, plan });
    try { await reportWorkerError(env, "worker:switch-plan", new Error("changement de formule refusé par Stripe"), { salon_id: salon.id, reponse: JSON.stringify(_r.updated || null).slice(0, 400) }, "error"); } catch (_) {}
    return jsonResponse({ error: "Le changement de formule n'a pas pu être fait. Réessayez dans un instant ou contactez le support." }, 500);
  } catch(e) { { try { await reportWorkerError(env, "worker:api", e, { route: 'Switch error' }, "error"); } catch (_) {} return jsonResponse({ error: "Erreur interne, réessayez dans un instant." }, 500); } }
}
// 2026-10-31 (contre-audit 5, R2) : cœur du changement de formule, partagé par switch-plan et la reprise d'un abonnement
async function lxChangerFormuleSub(env, salon, plan, sub) {
  {
    const salon_id = salon.id;
    if (!sub?.items?.data?.[0]) return { ok: false, updated: sub };
    // 2026-10-08 : même règle que create-checkout (CGV art. 5 bis) — un passage Essentiel → Pro
    // bénéficie du tarif Fondateur tant qu'il reste des places (ou si le salon est déjà Fondateur).
    // claim_founder_slot est atomique et idempotent : NULL = plus de place → tarif Pro standard.
    let priceId = plan === "pro" ? CONFIG.PRICE_PRO : CONFIG.PRICE_ESSENTIAL;
    let isFounder = false;
    if (plan === "pro") {
      try {
        const r = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/rpc/claim_founder_slot`, {
          method: "POST", headers: _sbHeaders(env), body: JSON.stringify({ p_salon_id: salon_id })
        });
        if (r.ok) { const num = await r.json(); if (num !== null && num !== undefined) { priceId = CONFIG.PRICE_PRO_FOUNDER; isFounder = true; } }
      } catch (e) { console.warn("[switch-plan] claim_founder_slot:", e?.message); }
    }
    const subParams = {
      "items[0][id]": sub.items.data[0].id,
      "items[0][price]": priceId,
      proration_behavior: "create_prorations",
    };
    if (plan === "pro") subParams["metadata[is_founder]"] = isFounder ? "true" : "false";
    subParams["metadata[plan]"] = plan === "pro" ? "pro" : "essential"; // FIX 2026-10-09 : facture et bonus SMS au bon forfait
    const updated = await stripeAPI(env, `subscriptions/${salon.stripe_subscription_id}`, subParams);
    if (updated?.id) {
      await supabaseUpdate(env, salon_id, plan === "pro" ? { plan: "pro" } : { plan: "essential", is_founder: false, founder_num: null });
      // 2026-10-17 audit réglages (#1) : jamais de réactivation de ce que le pro a coupé (voir lxSiteApresPassagePro)
      if (plan !== "pro") { if (salon.plan === "pro") await lxSiteCouperForfait(env, salon_id); }
      else await lxSiteApresPassagePro(env, salon_id, salon.plan);
      return { ok: true, updated };
    }
    return { ok: false, updated };
  }
}

// ============================================================
// 5. STRIPE CONNECT — Onboarding, Status, Dashboard, Payment
// ============================================================

// Create Express connected account + onboarding link
async function handleConnectOnboard(request, env) {
  try {
    const { salon_id, email, salon_name } = await request.json();
    if (!salon_id || !email) return jsonResponse({ error: "salon_id et email requis" }, 400);

    const salon = await supabaseGet(env, salon_id);

    // If salon already has a Connect account, just create new onboarding link
    if (salon?.stripe_connect_id) {
      const link = await stripeAPI(env, "account_links", {
        account: salon.stripe_connect_id,
        refresh_url: `https://luxyra.fr/app?connect=refresh`,
        return_url: `https://luxyra.fr/app?connect=success`,
        type: "account_onboarding",
      });
      if (!link?.url) return jsonResponse({ error: "Erreur Stripe: " + JSON.stringify(link) }, 500);
      return jsonResponse({ url: link.url, account_id: salon.stripe_connect_id });
    }

    // Create new connected account — modèle STANDARD (= controller.dashboard "full")
    // FIX 2026-05-12 : Stripe a déprécié `type: "express"` pour les plateformes EU
    // en LIVE depuis juin 2024. Il faut utiliser le nouveau format `controller[]`
    // qui DOIT matcher exactement le profil de plateforme configuré sur Stripe.
    //
    // Choix de modèle Luxyra (Option B — sécurisé pour la plateforme) :
    //   - Dashboard          = "Dashboard Stripe complet" → stripe_dashboard.type=full
    //   - Frais Stripe payés par : le marchand            → fees.payer=account
    //   - Responsabilité pertes/chargebacks : Stripe      → losses.payments=stripe
    //   - Inscription : hébergée par Stripe (KYC FR)      → requirement_collection=stripe
    //
    // Conséquence : pas de risque financier pour Luxyra (les salons paient leurs
    // propres frais + assument leurs litiges). Le salon doit faire un onboarding
    // KYC complet ~15 min mais une seule fois.
    //
    // ⚠️ Règle Stripe EU : avec stripe_dashboard=express, la plateforme DOIT
    // payer les frais ET être responsable des pertes (=Option A risquée).
    // C'est pour ça qu'on reste sur "full".
    const account = await stripeAPI(env, "accounts", {
      "controller[stripe_dashboard][type]": "full",
      "controller[fees][payer]": "account",
      "controller[losses][payments]": "stripe",
      "controller[requirement_collection]": "stripe",
      country: "FR",
      email: email,
      "capabilities[card_payments][requested]": "true",
      "capabilities[transfers][requested]": "true",
      "business_type": "individual",
      "business_profile[name]": salon_name || "Salon",
      "business_profile[product_description]": "Prestations de coiffure et beauté",
      "business_profile[mcc]": "7230",
      "metadata[salon_id]": salon_id,
      "settings[payouts][schedule][interval]": "daily",
    });

    if (!account?.id) return jsonResponse({ error: "Erreur création compte: " + JSON.stringify(account) }, 500);

    // Save Connect account ID to Supabase
    await supabaseUpdate(env, salon_id, { stripe_connect_id: account.id, stripe_connect_status: "pending" });

    // Create onboarding link
    const link = await stripeAPI(env, "account_links", {
      account: account.id,
      refresh_url: `https://luxyra.fr/app?connect=refresh`,
      return_url: `https://luxyra.fr/app?connect=success`,
      type: "account_onboarding",
    });

    if (!link?.url) { try { await reportWorkerError(env, "worker:connect-onboard", new Error("lien d'inscription Stripe non créé"), { reponse: JSON.stringify(link || null).slice(0, 400) }, "error"); } catch (_) {} return jsonResponse({ error: "Le lien d'inscription Stripe n'a pas pu être créé. Réessayez dans un instant." }, 500); }
    return jsonResponse({ url: link.url, account_id: account.id });
  } catch(e) { { try { await reportWorkerError(env, "worker:api", e, { route: 'Connect onboard error' }, "error"); } catch (_) {} return jsonResponse({ error: "Erreur interne, réessayez dans un instant." }, 500); } }
}

// Check Connect account status
// 2026-10-14 audit : statut Stripe Connect d'un compte — UNE seule codification pour les deux webhooks
// (plateforme + Connect), handleConnectStatus et le contrôle quotidien. « payouts_pending » = le salon
// encaisse déjà (charges_enabled), seuls les virements attendent la validation du RIB.
function lxConnectStatut(acc) {
  const ch = !!(acc && acc.charges_enabled), po = !!(acc && acc.payouts_enabled), de = !!(acc && acc.details_submitted);
  return ch && po ? "active" : (ch ? "payouts_pending" : (de ? "pending_verification" : "incomplete"));
}

async function handleConnectStatus(request, env) {
  try {
    const { salon_id } = await request.json();
    if (!salon_id) return jsonResponse({ error: "salon_id requis" }, 400);

    const salon = await supabaseGet(env, salon_id);
    if (!salon?.stripe_connect_id) return jsonResponse({ connected: false, status: "not_started" });

    // Fetch account from Stripe to get real status
    const account = await stripeAPI(env, `accounts/${salon.stripe_connect_id}`, null, "GET");
    if (!account?.id) return jsonResponse({ connected: false, status: "error" });

    const charges = account.charges_enabled || false;
    const payouts = account.payouts_enabled || false;
    const details = account.details_submitted || false;

    // 2026-10-14 audit : codification unique (lxConnectStatut), identique aux webhooks et au contrôle quotidien
    const status = lxConnectStatut(account);

    // Update status in Supabase
    await supabaseUpdate(env, salon_id, { stripe_connect_status: status });

    return jsonResponse({
      connected: true,
      status: status,
      account_id: salon.stripe_connect_id,
      charges_enabled: charges,
      payouts_enabled: payouts,
      details_submitted: details,
      business_name: account.business_profile?.name || "",
      email: account.email || "",
    });
  } catch(e) { { try { await reportWorkerError(env, "worker:api", e, { route: 'Connect status error' }, "error"); } catch (_) {} return jsonResponse({ error: "Erreur interne, réessayez dans un instant." }, 500); } }
}

// Get dashboard link for connected account
// FIX 2026-05-12 : login_links est réservé aux comptes Express. Pour les
// comptes Standard (controller.stripe_dashboard.type=full), Stripe ne génère
// pas de lien de connexion auto — l'utilisateur se logue directement sur
// dashboard.stripe.com avec ses identifiants Stripe perso.
async function handleConnectDashboard(request, env) {
  try {
    const { salon_id } = await request.json();
    if (!salon_id) return jsonResponse({ error: "salon_id requis" }, 400);

    const salon = await supabaseGet(env, salon_id);
    if (!salon?.stripe_connect_id) return jsonResponse({ error: "Compte Connect non configuré" }, 400);

    // Détection du type de compte (Express vs Standard) via l'API account
    const account = await stripeAPI(env, "accounts/" + salon.stripe_connect_id, null, "GET");
    const dashboardType = account?.controller?.stripe_dashboard?.type || (account?.type === "express" ? "express" : "full");

    if (dashboardType === "express") {
      // Express → login_link auto-généré
      const link = await stripeAPI(env, "accounts/" + salon.stripe_connect_id + "/login_links", {});
      if (!link?.url) return jsonResponse({ error: "Erreur Stripe: " + JSON.stringify(link) }, 500);
      return jsonResponse({ url: link.url, type: "express" });
    } else {
      // Standard → renvoie vers dashboard.stripe.com (login propre du salon)
      return jsonResponse({
        url: "https://dashboard.stripe.com/login",
        type: "standard",
        message: "Connectez-vous avec vos identifiants Stripe perso pour gérer ce compte."
      });
    }
  } catch(e) { { try { await reportWorkerError(env, "worker:api", e, { route: 'Connect dashboard error' }, "error"); } catch (_) {} return jsonResponse({ error: "Erreur interne, réessayez dans un instant." }, 500); } }
}

// Create payment on connected account (acompte or product purchase)
// 0% Luxyra commission — only Stripe fees apply
// FIX 2026-05-12 : supporte capture_method=manual pour empreinte bancaire
// (pré-autorisation sans débit, capture/cancel ultérieur via Worker)
async function handleConnectPayment(request, env) {
  try {
    const _body = await readJsonBody(request);
    const { salon_id, description, customer_email, customer_name, metadata, capture_method } = _body;
    // 2026-10-14 audit : le montant d'un acompte / d'une empreinte n'est plus celui envoyé par le navigateur : il est relu en
    // base (rdv_online.acompte_montant / empreinte_amount) ; un écart avec le montant demandé est refusé.
    let amount = _body.amount;
    let _rdvLib = null;
    if (!salon_id || !amount) return jsonResponse({ error: "salon_id et amount requis" }, 400);
    // 01/11/2026 (audit global serveur I2) : route publique -> seulement acompte / empreinte / carte d'abonnement d'un RDV
    // ou d'une carte réellement en attente (montant relu en base) ; description écrite ici ; UUID validé ; débit limité.
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(salon_id))) return jsonResponse({ error: "Établissement invalide" }, 400);
    {
      const _tp = metadata?.type || "acompte";
      if (!["acompte", "empreinte", "carte_abo"].includes(_tp)) return jsonResponse({ error: "Type de paiement non pris en charge" }, 400);
      const _ip = request.headers.get("cf-connecting-ip") || "?";
      if (!checkRateLimit("connect-pay:" + _ip, 10) || !checkRateLimit("connect-pay-salon:" + salon_id, 60)) return jsonResponse({ error: "Trop de demandes de paiement : réessayez dans une minute." }, 429);
    }
    // SECURITE 2026-10-08 : montants et redirections bornes ; un acompte/une empreinte doit viser un RDV de CE salon.
    if (!(Number(amount) > 0 && Number(amount) <= 5000)) return jsonResponse({ error: "Montant invalide" }, 400);
    if (metadata?.return_url && !lxUrlLuxyra(metadata.return_url)) return jsonResponse({ error: "URL de retour invalide" }, 400);
    if (metadata?.cancel_url && !lxUrlLuxyra(metadata.cancel_url)) return jsonResponse({ error: "URL d'annulation invalide" }, 400);
    // 28/12/2026 (7.0.16) : caisse en mode formation -> aucun paiement en ligne (avant toute écriture et tout appel à Stripe)
    const salon = await supabaseGet(env, salon_id);
    if (lxCaisseFormation(salon)) return lxRefusPaiementFerme(metadata?.type === "carte_abo" ? LX_VENTE_FERMEE : LX_PAIEMENT_FERME);
    {
      const _type = metadata?.type || "acompte";
      if (_type === "click_collect") return jsonResponse({ error: "Utilisez /api/cc/commande (prix calculés côté serveur)" }, 400);
      // 2026-10-28 (-3, constat MAJEUR 4) : carte d'abonnement -> montant = tarif ENREGISTRÉ sur la carte en attente de paiement
      // (recopié de la configuration de l'établissement par la base à la création), jamais celui du navigateur.
      if (_type === "carte_abo") {
        const _cid = String(metadata?.carte_abo_id || metadata?.rdv_id || "");
        if (!/^[0-9a-f-]{36}$/i.test(_cid)) return jsonResponse({ error: "carte_abo_id requis" }, 400);
        const _r = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/cartes_abo_clients?select=id,salon_id,status,tarif&id=eq.${encodeURIComponent(_cid)}&limit=1`, { headers: _sbHeaders(env) });
        const _c = _r.ok ? await _r.json() : [];
        if (!Array.isArray(_c) || !_c[0] || String(_c[0].salon_id) !== String(salon_id)) return jsonResponse({ error: "Carte introuvable pour ce salon" }, 400);
        if (_c[0].status !== "pending_payment") return jsonResponse({ error: "Cette carte n'est plus en attente de paiement" }, 409);
        const _mt = Math.round((Number(_c[0].tarif) || 0) * 100);
        if (!(_mt > 0)) return jsonResponse({ error: "Tarif de la carte introuvable" }, 409);
        if (Math.abs(Math.round(Number(amount) * 100) - _mt) > 1) {
          await reportWorkerError(env, "worker:connect-payment", new Error("Carte d'abonnement : montant demandé différent du tarif enregistré"), { carte: _cid, demande: Math.round(Number(amount) * 100), enregistre: _mt }, "warning");
          return jsonResponse({ error: "Montant incohérent avec la carte : rechargez la page." }, 409);
        }
        amount = _mt / 100;
      }
      if (_type === "acompte" || _type === "empreinte" || capture_method === "manual") {
        const _rid = String(metadata?.rdv_id || "");
        if (!/^[0-9a-f-]{36}$/i.test(_rid)) return jsonResponse({ error: "rdv_id requis" }, 400);
        const _r = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/rdv_online?select=id,salon_id,status,acompte_paye,acompte_montant,empreinte_amount,empreinte_status,service_nom,date_rdv,heure_rdv&id=eq.${encodeURIComponent(_rid)}&limit=1`, { headers: _sbHeaders(env) });
        const _a = _r.ok ? await _r.json() : [];
        if (!Array.isArray(_a) || !_a[0] || String(_a[0].salon_id) !== String(salon_id)) return jsonResponse({ error: "Rendez-vous introuvable pour ce salon" }, 400);
        // 2026-10-11 : jamais de paiement pour un RDV annulé / refusé / terminé, ni d'acompte déjà payé
        if (!["pending", "pending_payment", "confirmed"].includes(String(_a[0].status || ""))) return jsonResponse({ error: "Ce rendez-vous n'est plus actif" }, 409);
        if (_type === "acompte" && _a[0].acompte_paye === true) return jsonResponse({ error: "L'acompte de ce rendez-vous est déjà réglé" }, 409);
        // 2026-10-14 audit (caisse + site) : montant = valeur ENREGISTRÉE sur le rendez-vous (calculée par la base à
        // l'insertion, jamais celle du navigateur) ; un écart avec le montant demandé est refusé et journalisé.
        const _estEmpreinte = _type === "empreinte" || capture_method === "manual";
        const _mtBase = Math.round((Number(_estEmpreinte ? _a[0].empreinte_amount : _a[0].acompte_montant) || 0) * 100);
        if (!(_mtBase > 0)) return jsonResponse({ error: _estEmpreinte ? "Aucune empreinte n'est prévue pour ce rendez-vous" : "Aucun acompte n'est dû pour ce rendez-vous" }, 409);
        if (_estEmpreinte && !["none", "pending", null, undefined, ""].includes(_a[0].empreinte_status)) return jsonResponse({ error: "L'empreinte de ce rendez-vous est déjà enregistrée" }, 409);
        // Tolérance d'arrondi : 1 centime (le navigateur et la base peuvent arrondir différemment) ; le montant
        // facturé reste TOUJOURS celui de la base (_mtBase).
        if (!(Math.abs(Math.round(Number(amount) * 100) - _mtBase) <= 1)) {
          await reportWorkerError(env, "worker:connect-payment", new Error("Montant demandé différent du montant enregistré"), { rdv_id: _rid, demande: Math.round(Number(amount) * 100), enregistre: _mtBase, type: _type }, "warning");
          return jsonResponse({ error: "Montant incohérent avec le rendez-vous : rechargez la page." }, 409);
        }
        amount = _mtBase / 100;
        _rdvLib = _a[0]; // 01/11 (contre-audit S2) : prestation / date / heure relues en base pour le libellé du paiement
        // 02/11/2026 (conformité B-1, page acompte.html des RDV à domicile) : demande expresse d'exécution avant la fin
        // du délai de rétractation, cochée par le client -> mémorisée sur la réservation (sans effet sur le paiement si échec).
        if (_type === "acompte" && (metadata?.exec_retract === "1" || metadata?.exec_retract === true)) {
          try {
            await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/rdv_online?id=eq.${encodeURIComponent(_rid)}`, { method: "PATCH",
              headers: { ..._sbHeaders(env), "Content-Type": "application/json", "Prefer": "return=minimal" },
              body: JSON.stringify({ exec_avant_retractation: true }) });
          } catch (_) {}
        }
      }
    }

    if (!salon?.stripe_connect_id) return jsonResponse({ error: "Ce salon n'a pas configuré ses paiements en ligne" }, 400);
    // 01/11/2026 : libellé construit ici (plus jamais le texte du navigateur sur la page de paiement)
    {
      const _tp = metadata?.type || "acompte";
      const _nom = String(salon.nom || "Établissement").replace(/[\u0000-\u001f<>]/g, "").slice(0, 60);
      const _lib = _tp === "carte_abo" ? "Carte d'abonnement" : ((_tp === "empreinte" || capture_method === "manual") ? "Empreinte bancaire (garantie du rendez-vous)" : "Acompte du rendez-vous");
      let _det = "";
      if (_rdvLib) {
        const _pr = String(_rdvLib.service_nom || "").replace(/[\u0000-\u001f<>]/g, "").slice(0, 60);
        const _dt = /^\d{4}-\d{2}-\d{2}$/.test(String(_rdvLib.date_rdv || "")) ? String(_rdvLib.date_rdv).split("-").reverse().join("/") : "";
        const _hr = String(_rdvLib.heure_rdv || "").slice(0, 5);
        _det = [_pr, _dt && ("le " + _dt + (/^\d{2}:\d{2}$/.test(_hr) ? " à " + _hr : ""))].filter(Boolean).join(" ");
      }
      _body.__desc = `${_lib}${_det ? " : " + _det : ""} — ${_nom}`.slice(0, 200);
    }

    // Check Connect account is active
    const account = await stripeAPI(env, `accounts/${salon.stripe_connect_id}`, null, "GET");
    if (account?.error?.type === "upstream_non_json") { console.error("connect stripe accounts non-JSON:", account.error.http_status, account.error.raw); return jsonResponse({ error: "Service de paiement momentanément indisponible, merci de réessayer." }, 502); }
    if (!account?.charges_enabled) return jsonResponse({ error: "Le compte de paiement du salon n'est pas encore actif" }, 400);

    // Create Checkout Session — 0% platform fee, 100% transfert au salon
    const sessionParams = {
      mode: "payment",
      "line_items[0][price_data][currency]": "eur",
      "line_items[0][price_data][product_data][name]": _body.__desc,
      "line_items[0][price_data][unit_amount]": String(Math.round(amount * 100)),
      "line_items[0][quantity]": "1",
      customer_email: /^[^\s@<>]{1,64}@[^\s@<>]{1,190}\.[a-z]{2,24}$/i.test(String(customer_email || "")) ? String(customer_email) : "",
      success_url: metadata?.return_url || `https://luxyra.fr/site.html?payment=success&salon=${salon_id}`,
      cancel_url: metadata?.cancel_url || `https://luxyra.fr/site.html?payment=cancel&salon=${salon_id}`,
      "metadata[salon_id]": salon_id,
      "metadata[type]": metadata?.type || "acompte",
      "metadata[rdv_id]": metadata?.rdv_id || "",
      "metadata[customer_name]": String(customer_name || "").slice(0, 100),
      "payment_intent_data[description]": _body.__desc,
      // 2026-10-13 : page de paiement valable 31 min (le créneau en attente de paiement est bloqué 35 min)
      expires_at: String(Math.floor(Date.now() / 1000) + 31 * 60),
    };
    // 2026-10-09 : charge directe sur le compte du salon (ou ancien mode destination si interrupteur OFF)
    const _direct = await lxChargesDirectes(env);
    lxParamsPaiementSalon(sessionParams, _direct, salon.stripe_connect_id);
    // Empreinte : capture manuelle (pré-autorisation, débit différé)
    if (capture_method === "manual") {
      sessionParams["payment_intent_data[capture_method]"] = "manual";
      sessionParams["metadata[subtype]"] = "empreinte";
    }
    lxBrandingSalon(sessionParams, salon);
    const session = await stripeAPI(env, "checkout/sessions", sessionParams, "POST", _direct ? salon.stripe_connect_id : null);

    if (session?.error?.type === "upstream_non_json") { console.error("connect session non-JSON:", session.error.http_status, session.error.raw); return jsonResponse({ error: "Service de paiement momentanément indisponible, merci de réessayer." }, 502); }
    if (!session?.url) { await reportWorkerError(env, "worker:connect-payment", new Error("session Stripe non créée"), { reponse: JSON.stringify(session).slice(0, 500) }, "error"); return jsonResponse({ error: "Paiement momentanément indisponible, merci de réessayer." }, 500); }
    // Mémorise le compte Stripe qui porte le paiement (finalisation, capture, remboursement)
    if (_direct) {
      try {
        const _t = metadata?.type || "acompte";
        const _tbl = _t === "carte_abo" ? "cartes_abo_clients" : "rdv_online";
        const _id = _t === "carte_abo" ? (metadata?.carte_abo_id || metadata?.rdv_id) : metadata?.rdv_id;
        if (_id && /^[0-9a-f-]{36}$/i.test(String(_id))) await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/${_tbl}?id=eq.${encodeURIComponent(_id)}&salon_id=eq.${encodeURIComponent(salon_id)}`, { method: "PATCH", headers: _sbHeaders(env, { Prefer: "return=minimal" }), body: JSON.stringify({ stripe_account: salon.stripe_connect_id }) });
      } catch (_) {}
    }
    return jsonResponse({ url: session.url, session_id: session.id });
  } catch(e) { try { await reportWorkerError(env, "worker:connect-payment", e, {}, "error"); } catch (_) {} return jsonResponse({ error: "Paiement momentanément indisponible, merci de réessayer." }, 500); }
}

// ============================================================
// QR CODE (2026-10-28 -3) — GET /api/qr?d=<code>&s=<px> -> image GIF générée ici (qrcode-generator, MIT). Remplace
// api.qrserver.com dans l'e-mail des bons cadeaux : le code du bon n'est plus transmis à un tiers. Texte court et sans
// caractère spécial (codes de bon, n° de commande) ; mise en cache longue (le contenu ne dépend que de l'URL).
// ============================================================
function handleQr(url) {
  const d = String(url.searchParams.get("d") || "");
  if (!/^[A-Za-z0-9._-]{1,64}$/.test(d)) return new Response("QR : texte invalide", { status: 400, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  const px = Math.max(80, Math.min(400, parseInt(url.searchParams.get("s") || "160", 10) || 160));
  try {
    const qr = lxQrcode(0, "M"); qr.addData(d); qr.make();
    const n = qr.getModuleCount() + 8; // marge de 4 modules de chaque côté
    const cell = Math.max(1, Math.floor(px / n));
    const dataUrl = qr.createDataURL(cell, cell * 4);
    const b64 = dataUrl.slice(dataUrl.indexOf(",") + 1);
    const bin = atob(b64); const out = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return new Response(out, { status: 200, headers: { "Content-Type": "image/gif", "Cache-Control": "public, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff" } });
  } catch (e) { return new Response("QR : erreur", { status: 500, headers: { "Content-Type": "text/plain; charset=utf-8" } }); }
}

// 2026-10-31 (-3, contre-audit bons v2 R3) — GET /api/qr/t/<jeton> : QR d'un bon par jeton opaque (lx_prive.qr_jetons) ;
// le code du bon n'apparaît plus dans l'URL de l'image (journaux, proxys d'images, caches partagés). Cache privé.
async function lxRpc(env, nom, args) {
  const r = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/rpc/${nom}`, { method: "POST", headers: _sbHeaders(env), body: JSON.stringify(args || {}) });
  if (!r.ok) throw new Error(`rpc ${nom} HTTP ${r.status}`);
  return await r.json();
}
async function lxQrJetonUrl(env, code, salonId) {
  try { const j = await lxRpc(env, "lx_qr_jeton", { p_code: String(code || ""), p_salon: salonId || null }); return (typeof j === "string" && /^[A-Za-z0-9_-]{24}$/.test(j)) ? `https://luxyra.fr/api/qr/t/${j}` : ""; }
  catch (e) { return ""; }
}
async function handleQrJeton(url, env) {
  const t = url.pathname.slice("/api/qr/t/".length);
  const non = (st, m) => new Response(m, { status: st, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
  if (!/^[A-Za-z0-9_-]{24}$/.test(t)) return non(400, "QR : jeton invalide");
  let code = null;
  try { code = await lxRpc(env, "lx_qr_resoudre", { p_jeton: t }); } catch (e) { return non(503, "QR : indisponible"); }
  if (typeof code !== "string" || !/^[A-Za-z0-9._-]{1,64}$/.test(code)) return non(404, "QR : inconnu");
  const u = new URL("https://luxyra.fr/api/qr"); u.searchParams.set("d", code); u.searchParams.set("s", url.searchParams.get("s") || "160");
  const r = handleQr(u);
  if (r.status !== 200) return r;
  return new Response(r.body, { status: 200, headers: { "Content-Type": "image/gif", "Cache-Control": "private, max-age=86400", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer" } });
}

// 2026-10-31 (-3) — quota quotidien PERSISTANT par établissement (lx_prive.envois_quota, RPC lx_envoi_quota, service_role)
let _lxQuotaAlerteA = 0;
async function lxQuotaJour(env, id, type, max) {
  try { const ok = await lxRpc(env, "lx_envoi_quota", { p_salon: id, p_type: type, p_max: max }); if (ok === true || ok === false) return ok; throw new Error("réponse inattendue"); }
  catch (e) {
    // 2026-10-31 (contre-audit bons v3) : vraie alerte (au plus 1 par heure et par instance), sans donnée nominative
    if (Date.now() - _lxQuotaAlerteA > 3600 * 1000) { _lxQuotaAlerteA = Date.now(); try { await reportWorkerError(env, "worker:quota-indisponible", e, { type }, "warning"); } catch (_) {} }
    return null; // null = quota indisponible (l'appelant décide)
  }
}
// 2026-10-31 (contre-audit bons v3, R2a/R3a) : rend une unité quand l'envoi n'a finalement pas eu lieu (échec Brevo)
async function lxQuotaRendre(env, id, type) {
  try { await lxRpc(env, "lx_envoi_quota_rendre", { p_salon: id, p_type: type }); } catch (e) {}
}
async function lxConfigNombre(env, cle, defaut) {
  try {
    const r = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/app_config?id=eq.1&select=config`, { headers: _sbHeaders(env) });
    const a = r.ok ? await r.json() : []; const v = a && a[0] && a[0].config ? Number(a[0].config[cle]) : NaN;
    return (isFinite(v) && v > 0) ? Math.floor(v) : defaut;
  } catch (e) { return defaut; }
}

// ============================================================
// 2026-10-31 (-3, contre-audit bons v2 R1) — POST /api/bons/ecarte {salon_id, bon_id, to}
// E-carte d'un bon vendu en caisse : propriétaire de l'établissement uniquement ; le bon est RELU ici (établissement de
// l'appelant, actif, solde > 0, payé, non expiré) et l'e-mail est CONSTRUIT ici (aucun HTML venant du navigateur) ;
// plafond quotidien persistant par établissement ; anti-doublon (1 envoi / bon / adresse / jour, clé hachée).
// Présentation uniquement : aucun montant, code, ticket ni TVA n'est modifié.
// ============================================================
function lxBonMentionTvaCaisse(b, tauxEtab) {
  // identique à _lxBonMentionTva (app.html) avec le chargement du bon (luxyra-supabase.js : tvaRate BUM = 0, sinon tva_rate || 0,20)
  const u = (b && (b.usage_tva || (b.qualif_tva && b.qualif_tva.usage))) || null;
  const _r = b ? b.tva_rate : null; // 2026-11-05 (6.8.10, audit D11) : un taux 0 (franchise, bon offert) reste 0 (avant « || 0,20 »)
  // 2026-11-05 (6.8.10, contre-audit d3f72dd) : bon sans taux -> taux de l'établissement (plus de 20 % en dur)
  const _te = (tauxEtab !== null && tauxEtab !== undefined && tauxEtab !== "" && isFinite(Number(tauxEtab))) ? Number(tauxEtab) / 100 : 0.20;
  const rate = (u === "BUM") ? 0 : ((_r !== null && _r !== undefined && _r !== "" && isFinite(Number(_r))) ? Number(_r) : _te);
  const tx = rate * 100;
  let t = (tx <= 0) ? "TVA non applicable, art. 293 B du CGI" : ("TVA " + String(Math.round(tx * 10) / 10).replace(".", ",") + " % incluse");
  if (u === "BUM") t = "Bon \u00e0 usage multiple \u2013 TVA exigible \u00e0 l\u2019utilisation (CGI art. 256 ter)";
  // bon OFFERT : « 293 B » seulement si l'établissement est en franchise ; sinon mention neutre (aucune TVA collectée à l'émission)
  if (b && (b.is_offert === true || b.pay_method === "Offert")) t = (_te <= 0) ? "Bon offert \u00e0 titre gracieux \u00b7 TVA non applicable, art. 293 B du CGI" : "Bon offert \u00e0 titre gracieux \u2013 sans contrepartie";
  return t;
}
// ============================================================
// 2026-10-31 — FACTURES D'ABONNEMENT LUXYRA (factures_luxyra) : rendu unique, complet et en français
// Mentions : art. 242 nonies A ann. II CGI, art. L441-9 C. com., art. 293 B CGI (franchise), mentions « EI ».
// Identité client / vendeur FIGÉE à l'émission (lx_prive.factures_luxyra_meta) ; e-mail à l'abonné à chaque paiement,
// lien signé (HMAC) vers la facture imprimable : GET /api/factures-luxyra/voir?id=&k= ; l'app (Mes factures) utilise
// POST /api/factures-luxyra/html {facture_id} (propriétaire de l'établissement ou admin).
// ============================================================
function lxFactFmtEur(n) { return Number(n || 0).toFixed(2).replace(".", ",") + " €"; }
function lxFactDate(d) { try { const x = new Date(String(d).length <= 10 ? String(d) + "T12:00:00Z" : d); return x.toLocaleDateString("fr-FR", { timeZone: "Europe/Paris" }); } catch (_) { return String(d || ""); } }
function lxFactSiret(s) { const d = String(s || "").replace(/\D/g, ""); return d.length === 14 ? d.replace(/(\d{3})(\d{3})(\d{3})(\d{5})/, "$1 $2 $3 $4") : d; }
async function lxFactSigne(env, id) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode("facture-luxyra|" + String(env.SUPABASE_SERVICE_KEY || "")), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(String(id)));
  return Array.from(new Uint8Array(sig)).slice(0, 20).map((b) => b.toString(16).padStart(2, "0")).join("");
}
async function lxFactRpc(env, nom, args) {
  const r = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/rpc/${nom}`, { method: "POST", headers: _sbHeaders(env), body: JSON.stringify(args) });
  if (!r.ok) return null;
  try { return await r.json(); } catch (_) { return null; }
}
async function lxFactConfig(env) {
  try { const r = await lxSbGet(env, "app_config?id=eq.1&select=config"); return (r && r[0] && r[0].config) || {}; } catch (_) { return {}; }
}
function lxFactVendeur(cfg) {
  return {
    nom: "Alexandre JENSEN", ei: true, marque: "Luxyra",
    forme: String(cfg.luxyra_forme_juridique || "Entreprise individuelle (micro-entrepreneur)"),
    adresse: String(cfg.luxyra_adresse || "29 rue de l'Abbé Alexandre Pax, 57200 Sarreguemines"),
    siret: String(cfg.luxyra_siret_editeur || "91092846400023"),
    tva_intra: String(cfg.luxyra_tva_intra || ""), tva_pct: Number(cfg.luxyra_tva_pct || 0),
    email: "contact@luxyra.fr", site: "luxyra.fr",
  };
}
function lxFactClient(s) {
  s = s || {};
  const forme = String(s.forme_juridique || "");
  const ei = /entrepreneur individuel|entreprise individuelle|micro/i.test(forme);
  const legal = [s.gerant_prenom, s.gerant_nom ? String(s.gerant_nom).toUpperCase() : ""].filter(Boolean).join(" ");
  const siret = String(s.siret || "").replace(/\D/g, "");
  return {
    denomination: String(s.nom || ""), nom_legal: legal ? legal + (ei ? " EI" : "") : "", forme,
    adresse: String(s.adresse || ""), cp: String(s.cp || ""), ville: String(s.ville || ""),
    siret, siren: String(s.siren || "").replace(/\D/g, "") || (siret.length >= 9 ? siret.slice(0, 9) : ""),
    tva_intra: String(s.tva_intra || s.tva || ""), email: String(s.email || ""),
  };
}
// Lit (ou fige au premier appel) l'identité client/vendeur de la facture
// 2026-10-31 : moyen de paiement figé sur la facture (marque + 4 derniers chiffres de la carte, référence du paiement Stripe).
// Lu chez Stripe UNE fois, à la création de l'identité figée de la facture ; jamais de numéro de carte complet.
async function lxFactPaiement(env, f) {
  try {
    if (!(Number(f.montant_ttc) > 0)) return null;
    let pi = /^pi_/.test(String(f.stripe_payment_intent || "")) ? String(f.stripe_payment_intent) : "";
    let ch = /^(ch|py)_/.test(String(f.stripe_payment_intent || "")) ? String(f.stripe_payment_intent) : "";
    if (!pi && !ch && /^in_/.test(String(f.stripe_invoice_id || ""))) {
      const inv = await stripeAPI(env, `invoices/${encodeURIComponent(f.stripe_invoice_id)}`, null, "GET");
      if (inv && !inv.error) { pi = typeof inv.payment_intent === "string" ? inv.payment_intent : (inv.payment_intent && inv.payment_intent.id) || ""; ch = typeof inv.charge === "string" ? inv.charge : (inv.charge && inv.charge.id) || ""; }
      if (!pi && !ch) { // API Stripe récente : paiements de facture séparés
        const ip = await stripeAPI(env, `invoice_payments?invoice=${encodeURIComponent(f.stripe_invoice_id)}&limit=3`, null, "GET");
        const pay = ip && Array.isArray(ip.data) ? (ip.data.find((x) => x && x.status === "paid") || ip.data[0]) : null;
        const pp = pay && pay.payment ? pay.payment : null;
        if (pp) { pi = typeof pp.payment_intent === "string" ? pp.payment_intent : (pp.payment_intent && pp.payment_intent.id) || ""; ch = typeof pp.charge === "string" ? pp.charge : (pp.charge && pp.charge.id) || ""; }
      }
    }
    let charge = null;
    if (pi) { const p = await stripeAPI(env, `payment_intents/${encodeURIComponent(pi)}?expand[]=latest_charge`, null, "GET"); if (p && !p.error && p.latest_charge && typeof p.latest_charge === "object") charge = p.latest_charge; }
    if (!charge && ch) { const c = await stripeAPI(env, `charges/${encodeURIComponent(ch)}`, null, "GET"); if (c && !c.error) charge = c; }
    if (!charge) return pi ? { ref: pi } : null;
    const d = charge.payment_method_details || {};
    const out = { ref: String(charge.id || pi || "").slice(0, 60) };
    if (charge.receipt_number) out.recu = String(charge.receipt_number).slice(0, 40);
    if (d.type === "card" && d.card) { out.type = "carte"; out.marque = String(d.card.brand || "").slice(0, 20); out.last4 = String(d.card.last4 || "").replace(/\D/g, "").slice(0, 4); if (d.card.wallet && d.card.wallet.type) out.wallet = String(d.card.wallet.type).slice(0, 20); }
    else if (d.type === "sepa_debit" && d.sepa_debit) { out.type = "sepa"; out.last4 = String(d.sepa_debit.last4 || "").replace(/\D/g, "").slice(0, 4); }
    else if (d.type) out.type = String(d.type).slice(0, 20);
    return out;
  } catch (_) { return null; }
}
async function lxFactMeta(env, f, salon) {
  let m = await lxFactRpc(env, "lx_facture_luxyra_meta_lire", { p_facture: f.id });
  if (m && m.client) return m;
  const s = salon || await supabaseGet(env, f.salon_id);
  const cfg = await lxFactConfig(env);
  const paiement = await lxFactPaiement(env, f);
  m = await lxFactRpc(env, "lx_facture_luxyra_meta_poser", { p_facture: f.id, p_client: lxFactClient(s), p_vendeur: lxFactVendeur(cfg), p_paiement: paiement });
  return m && m.client ? m : { client: lxFactClient(s), vendeur: lxFactVendeur(cfg), paiement: paiement };
}
function lxFactPaiementTexte(f, meta) {
  const p = (meta && meta.paiement) || null;
  let t = f.mode_paiement === "sepa" ? "prélèvement SEPA" : "carte bancaire";
  if (!p) return t;
  const marques = { visa: "Visa", mastercard: "Mastercard", amex: "American Express", cartes_bancaires: "CB", discover: "Discover", jcb: "JCB", unionpay: "UnionPay", diners: "Diners" };
  const wallets = { apple_pay: "Apple Pay", google_pay: "Google Pay", link: "Link" };
  if (p.type === "carte") t = "carte bancaire" + (p.marque ? " " + (marques[p.marque] || p.marque) : "") + (p.last4 ? " •••• " + p.last4 : "") + (p.wallet ? " (" + (wallets[p.wallet] || p.wallet) + ")" : "");
  else if (p.type === "sepa") t = "prélèvement SEPA" + (p.last4 ? " (compte •••• " + p.last4 + ")" : "");
  const ref = [p.recu ? "reçu n° " + p.recu : "", p.ref ? "réf. paiement " + p.ref : ""].filter(Boolean).join(", ");
  return t + (ref ? " — " + ref : "");
}
function lxFactureLuxyraHtml(f, meta, opts) {
  opts = opts || {};
  const e = ccEsc, c = meta.client || {}, v = meta.vendeur || {};
  const taux = Number(f.taux_tva || 0), assuj = taux > 0;
  const plan = f.plan === "pro" ? (/Fondateur/i.test(String(f.description || "")) ? "Pro Fondateur" : "Pro") : "Essentiel";
  const lib = (f.type && f.type !== "abonnement") ? String(f.description || "Pack SMS") : ("Abonnement au logiciel Luxyra — formule " + plan + " — mensuel");
  const brut = f.montant_brut != null ? Number(f.montant_brut) : Number(f.montant_ttc);
  const rem = Number(f.remise || 0);
  const puHT = assuj ? Math.round(brut / (1 + taux / 100) * 100) / 100 : brut;
  const remHT = assuj ? Math.round(rem / (1 + taux / 100) * 100) / 100 : rem;
  const periode = f.periode_debut ? ("du " + lxFactDate(f.periode_debut) + " au " + lxFactDate(f.periode_fin)) : "—";
  const paye = Number(f.montant_ttc) > 0;
  const mode = lxFactPaiementTexte(f, meta);
  const adrC = [c.adresse, [c.cp, c.ville].filter(Boolean).join(" ")].filter(Boolean).join(", ");
  const mentionTva = assuj ? "TVA acquittée sur les encaissements" : "TVA non applicable, art. 293 B du CGI";
  const css = "body{font-family:Arial,Helvetica,sans-serif;color:#1a1a1a;margin:0;background:#f4f1ea;font-size:13px;line-height:1.5}" +
    ".page{max-width:780px;margin:24px auto;background:#fff;padding:40px 44px;border:1px solid #e6dcc3;border-radius:10px}" +
    ".hd{display:flex;justify-content:space-between;gap:20px;border-bottom:3px solid #c8a84e;padding-bottom:18px;margin-bottom:22px}" +
    ".mq{font-family:Georgia,serif;font-size:26px;letter-spacing:5px;color:#9a7b2c}.pt{font-size:11.5px;color:#444;margin-top:6px}" +
    "h1{font-family:Georgia,serif;font-weight:400;font-size:26px;margin:0;text-align:right}.num{font-size:15px;font-weight:700;color:#9a7b2c;text-align:right}" +
    ".blocs{display:flex;gap:16px;margin-bottom:18px}.bl{flex:1;background:#faf6ec;border:1px solid #e6dcc3;border-radius:8px;padding:12px 14px;font-size:12px}" +
    ".bl b.t{display:block;font-size:10px;letter-spacing:1.5px;text-transform:uppercase;color:#9a7b2c;margin-bottom:4px}" +
    "table{width:100%;border-collapse:collapse;margin:8px 0 14px}th{background:#f5f0e8;text-align:left;font-size:11px;padding:8px;border-bottom:2px solid #c8a84e}" +
    "td{padding:9px 8px;border-bottom:1px solid #eee;vertical-align:top}.r{text-align:right;white-space:nowrap}" +
    ".tot{margin-left:auto;width:300px}.tot div{display:flex;justify-content:space-between;padding:3px 0}.tot .g{font-size:16px;font-weight:700;border-top:2px solid #1a1a1a;margin-top:4px;padding-top:6px}" +
    ".mn{font-size:10.5px;color:#555;margin-top:18px;line-height:1.55}.bt{text-align:center;margin:0 auto 10px;max-width:780px}" +
    ".bt button{background:#c8a84e;border:0;border-radius:24px;padding:11px 22px;font-weight:700;cursor:pointer;font-size:14px}" +
    "@media print{body{background:#fff}.page{border:0;margin:0;padding:10mm 8mm;max-width:none}.bt{display:none}}@page{size:A4;margin:10mm}";
  let h = '<!DOCTYPE html><html lang="fr"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Facture ' + e(f.numero) + ' — Luxyra</title><style>' + css + '</style></head><body>';
  if (!opts.sansBouton) h += '<div class="bt" style="padding-top:16px"><button onclick="window.print()">Imprimer / enregistrer en PDF</button></div>';
  h += '<div class="page"><div class="hd"><div><div class="mq">LUXYRA</div><div class="pt"><b>' + e(v.nom) + ' — EI</b><br>' + e(v.forme) + '<br>' + e(v.adresse) +
    '<br>SIRET ' + e(lxFactSiret(v.siret)) + (v.tva_intra ? '<br>N° TVA intracom. : ' + e(v.tva_intra) : '') + '<br>' + e(v.email) + ' — ' + e(v.site) + '</div></div>' +
    '<div><h1>FACTURE</h1><div class="num">N° ' + e(f.numero) + '</div><div style="text-align:right;font-size:12px;margin-top:6px">Date d’émission : ' + e(lxFactDate(f.date_facture)) + '</div></div></div>';
  h += '<div class="blocs"><div class="bl"><b class="t">Client</b><b>' + e(c.denomination) + '</b>' + (c.nom_legal ? '<br>' + e(c.nom_legal) : '') +
    (adrC ? '<br>' + e(adrC) : '') + (c.siren ? '<br>SIREN ' + e(c.siren) + (c.siret && c.siret.length === 14 ? ' — SIRET ' + e(lxFactSiret(c.siret)) : '') : '') +
    (c.tva_intra ? '<br>N° TVA intracom. : ' + e(c.tva_intra) : '') + '</div>' +
    '<div class="bl"><b class="t">Opération</b>Nature : prestation de services (logiciel en ligne par abonnement)<br>Période : ' + e(periode) +
    '<br>Date de la prestation : ' + e(periode) + '<br>Adresse de livraison : sans objet (service en ligne)</div></div>';
  h += '<table><tr><th>Désignation</th><th class="r">Qté</th><th class="r">Prix unitaire ' + (assuj ? 'HT' : '') + '</th><th class="r">Montant ' + (assuj ? 'HT' : '') + '</th></tr>';
  h += '<tr><td>' + e(lib) + '<br><span style="font-size:11px;color:#777">Période ' + e(periode) + '</span></td><td class="r">1</td><td class="r">' + lxFactFmtEur(puHT) + '</td><td class="r">' + lxFactFmtEur(puHT) + '</td></tr>';
  if (rem > 0.004) h += '<tr><td>' + e(f.remise_libelle ? String(f.remise_libelle).charAt(0).toUpperCase() + String(f.remise_libelle).slice(1) : "Remise") + '</td><td class="r">1</td><td class="r">− ' + lxFactFmtEur(remHT) + '</td><td class="r">− ' + lxFactFmtEur(remHT) + '</td></tr>';
  h += '</table><div class="tot">';
  if (assuj) {
    h += '<div><span>Total HT</span><span>' + lxFactFmtEur(f.montant_ht) + '</span></div><div><span>TVA ' + String(taux).replace(".", ",") + ' %</span><span>' + lxFactFmtEur(f.montant_tva) + '</span></div>';
    h += '<div class="g"><span>Total TTC</span><span>' + lxFactFmtEur(f.montant_ttc) + '</span></div>';
  } else {
    h += '<div><span>Total HT</span><span>' + lxFactFmtEur(f.montant_ht) + '</span></div><div><span>TVA</span><span>0,00 €</span></div>';
    h += '<div class="g"><span>Net à payer</span><span>' + lxFactFmtEur(f.montant_ttc) + '</span></div>';
  }
  h += '</div><div style="text-align:right;font-size:11px;color:#555;margin-top:4px">' + e(mentionTva) + '</div>';
  h += '<div class="mn"><b>' + (paye ? 'Facture acquittée le ' + e(lxFactDate(f.date_paiement || f.date_facture)) + ' par ' + mode + '.' : 'Montant nul : aucun paiement dû.') + '</b><br>' +
    'Date d’échéance : paiement à la souscription, puis à chaque échéance mensuelle (prélèvement automatique). Pas d’escompte pour paiement anticipé.<br>' +
    'En cas de retard de paiement : pénalités au taux d’intérêt appliqué par la BCE à son opération de refinancement la plus récente majoré de 10 points, ' +
    'et indemnité forfaitaire pour frais de recouvrement de 40 € (art. L441-10 et D441-5 du Code de commerce).<br>' +
    'Conditions générales de vente : luxyra.fr/cgv — Facture établie par ' + e(v.nom) + ' EI (' + e(v.marque) + '), ' + e(v.adresse) + ', SIRET ' + e(lxFactSiret(v.siret)) + '. ' + e(mentionTva) + '.</div>';
  h += '</div></body></html>';
  return h;
}
async function lxFactLire(env, id) {
  if (!/^[0-9a-f-]{36}$/i.test(String(id || ""))) return null;
  const r = await lxSbGet(env, `factures_luxyra?id=eq.${encodeURIComponent(id)}&select=*&limit=1`);
  return (r && r[0]) || null;
}
// GET /api/factures-luxyra/voir?id=&k=  (lien signé reçu par e-mail)
async function handleFactureLuxyraVoir(url, env) {
  const id = url.searchParams.get("id") || "", k = url.searchParams.get("k") || "";
  const page = (msg, st) => new Response('<!DOCTYPE html><meta charset="utf-8"><title>Facture</title><p style="font-family:Arial;padding:30px">' + msg + '</p>', { status: st, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
  if (!/^[0-9a-f-]{36}$/i.test(id) || !/^[0-9a-f]{40}$/.test(k) || k !== await lxFactSigne(env, id)) return page("Lien de facture invalide.", 403);
  const f = await lxFactLire(env, id);
  if (!f) return page("Facture introuvable.", 404);
  const meta = await lxFactMeta(env, f, null);
  return new Response(lxFactureLuxyraHtml(f, meta), { status: 200, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex", "Referrer-Policy": "no-referrer" } });
}
// POST /api/factures-luxyra/html {facture_id}  (app : Paramètres › Mes factures)
async function handleFactureLuxyraHtml(request, env) {
  let b = {}; try { b = await request.json(); } catch (_) {}
  const f = await lxFactLire(env, b.facture_id);
  if (!f) return jsonResponse({ error: "Facture introuvable" }, 404);
  const u = await lxAuthUser(request);
  if (!u) return jsonResponse({ error: "Authentification requise" }, 401);
  if (!lxIsAdminUser(u) && !(await lxOwnsSalon(env, u.id, f.salon_id))) return jsonResponse({ error: "Accès refusé" }, 403);
  const meta = await lxFactMeta(env, f, null);
  return jsonResponse({ html: lxFactureLuxyraHtml(f, meta), lien: `https://luxyra.fr/api/factures-luxyra/voir?id=${f.id}&k=${await lxFactSigne(env, f.id)}` });
}
// Envoi de la facture à l'abonné (une seule fois par facture ; réservation avant envoi, libérée si Brevo refuse)
async function lxFactureLuxyraEnvoyer(env, factureId, opts) {
  opts = opts || {};
  const f = await lxFactLire(env, factureId);
  if (!f) return { ok: false, erreur: "facture introuvable" };
  const salon = await supabaseGet(env, f.salon_id);
  const meta = await lxFactMeta(env, f, salon);
  const to = String((salon && salon.email) || (meta.client && meta.client.email) || "").trim();
  if (!/^[^@\s]+@[^@\s]+\.[A-Za-z]{2,}$/.test(to)) return { ok: false, erreur: "pas d'adresse e-mail" };
  if (!opts.forcer) {
    const res = await lxFactRpc(env, "lx_facture_luxyra_envoi_marquer", { p_facture: f.id, p_ref: "en cours" });
    if (res !== true) return { ok: true, deja: true };
  }
  const lien = `https://luxyra.fr/api/factures-luxyra/voir?id=${f.id}&k=${await lxFactSigne(env, f.id)}`;
  const prenom = salon && salon.gerant_prenom ? ccEsc(String(salon.gerant_prenom).slice(0, 60)) : "";
  const plan = f.plan === "pro" ? (/Fondateur/i.test(String(f.description || "")) ? "Pro Fondateur" : "Pro") : "Essentiel";
  const corps = `<p>Bonjour${prenom ? " " + prenom : ""},</p><p>Merci pour votre confiance. Voici votre facture Luxyra <b>${ccEsc(f.numero)}</b>.</p>` +
    `<table style="width:100%;border-collapse:collapse;font-size:14px;margin:6px 0 4px">` +
    `<tr><td style="padding:6px 0;border-bottom:1px solid #eee">Formule</td><td style="text-align:right;border-bottom:1px solid #eee"><b>${ccEsc(plan)}</b> — mensuel</td></tr>` +
    (f.periode_debut ? `<tr><td style="padding:6px 0;border-bottom:1px solid #eee">Période</td><td style="text-align:right;border-bottom:1px solid #eee">du ${ccEsc(lxFactDate(f.periode_debut))} au ${ccEsc(lxFactDate(f.periode_fin))}</td></tr>` : "") +
    `<tr><td style="padding:6px 0">Montant réglé</td><td style="text-align:right"><b>${lxFactFmtEur(f.montant_ttc)}</b></td></tr></table>` +
    `<p style="font-size:12px;color:#777;margin:0">${Number(f.taux_tva || 0) > 0 ? "TVA incluse" : "TVA non applicable, art. 293 B du CGI"}</p>` +
    lxMailBouton("Voir et télécharger ma facture", lien) +
    `<p style="font-size:13px;color:#555">Vos factures sont aussi disponibles dans l’application : Paramètres › Abonnement › Mes factures.</p>`;
  const r = await brevoSendEmail(env, { to, toName: salon && salon.nom ? String(salon.nom) : "", senderName: "Luxyra", subject: `Votre facture Luxyra ${f.numero}`,
    htmlContent: lxMailLayout(corps, { titre: "Votre facture" }), replyTo: "contact@luxyra.fr",
    textContent: `Bonjour,\n\nVoici votre facture Luxyra ${f.numero} (${lxFactFmtEur(f.montant_ttc)}).\nVoir et télécharger : ${lien}\n\nLuxyra` });
  if (!r || !r.messageId) {
    if (!opts.forcer) await lxFactRpc(env, "lx_facture_luxyra_envoi_liberer", { p_facture: f.id, p_ref: null });
    try { await reportWorkerError(env, "worker:facture-luxyra-email", new Error("Brevo : " + String((r && (r.message || r.code)) || "refus")), { facture: f.numero }, "error"); } catch (_) {}
    return { ok: false, erreur: "envoi refusé" };
  }
  if (!opts.forcer) await lxFactRpc(env, "lx_facture_luxyra_envoi_liberer", { p_facture: f.id, p_ref: String(r.messageId) });
  return { ok: true, messageId: r.messageId };
}
// POST /api/factures-luxyra/envoyer {facture_id, forcer?}  — interne (x-lx-internal) ou admin : (r)envoi manuel
async function handleFactureLuxyraEnvoyer(request, env) {
  let b = {}; try { b = await request.json(); } catch (_) {}
  if (!(await lxIsInternal(request, env))) { const u = await lxAuthUser(request); if (!lxIsAdminUser(u)) return jsonResponse({ error: "Accès refusé" }, 403); }
  return jsonResponse(await lxFactureLuxyraEnvoyer(env, b.facture_id, { forcer: b.forcer === true }));
}
// POST /api/stripe/locale-fr — interne/admin : passe en français (preferred_locales) les clients Stripe des établissements
async function handleStripeLocaleFr(request, env) {
  if (!(await lxIsInternal(request, env))) { const u = await lxAuthUser(request); if (!lxIsAdminUser(u)) return jsonResponse({ error: "Accès refusé" }, 403); }
  const rows = await lxSbGet(env, "salons?select=stripe_customer_id&stripe_customer_id=not.is.null");
  let ok = 0, ko = 0;
  for (const s of rows || []) {
    const c = await stripeAPI(env, `customers/${encodeURIComponent(s.stripe_customer_id)}`, { "preferred_locales[0]": "fr" });
    if (c && c.id) ok++; else ko++;
  }
  return jsonResponse({ ok, ko });
}

async function handleBonEcarte(request, env) {
  try {
    if (await lxIsInternal(request, env)) return jsonResponse({ error: "Réservé à l'établissement" }, 403);
    const u = await lxAuthUser(request);
    if (!u) return jsonResponse({ error: "Authentification requise" }, 401);
    const b = await readJsonBody(request);
    const salonId = String(b.salon_id || ""), bonId = String(b.bon_id || "");
    const to = String(b.to || "").trim().toLowerCase();
    if (!/^[0-9a-f-]{36}$/i.test(salonId) || !/^[0-9a-f-]{36}$/i.test(bonId)) return jsonResponse({ error: "Paramètres invalides" }, 400);
    if (to.length > 200 || !/^[a-z0-9._%+'-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,24}$/.test(to)) return jsonResponse({ error: "Adresse e-mail invalide" }, 400);
    if (!(await lxOwnsSalon(env, u.id, salonId))) return jsonResponse({ error: "Accès refusé" }, 403);
    if (!checkRateLimit("bon_ecarte_u:" + u.id, 10)) return jsonResponse({ error: "Trop de requêtes. Réessayez dans 1 minute." }, 429);
    // bon relu côté serveur
    const rb = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/cartes_cadeaux?select=id,salon_id,code,valeur,restant,status,payment_status,date_expiration,de,pour,message,theme_id,scope,usage_tva,qualif_tva,tva_rate,is_offert,pay_method,tk_num&id=eq.${encodeURIComponent(bonId)}&salon_id=eq.${encodeURIComponent(salonId)}&limit=1`, { headers: _sbHeaders(env) });
    const ab = rb.ok ? await rb.json() : [];
    const bon = Array.isArray(ab) ? ab[0] : null;
    if (!bon) return jsonResponse({ error: "Bon introuvable" }, 404);
    if (bon.status !== "active") return jsonResponse({ error: "Ce bon n’est plus actif (annulé ou utilisé) : l’e-carte ne peut pas être envoyée.", code: "inactif" }, 409);
    if (!(Number(bon.restant) > 0.004)) return jsonResponse({ error: "Ce bon est entièrement utilisé.", code: "epuise" }, 409);
    if (bon.payment_status && bon.payment_status !== "paid") return jsonResponse({ error: "Ce bon n’est pas payé.", code: "non_paye" }, 409);
    const auj = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" });
    if (bon.date_expiration && String(bon.date_expiration).slice(0, 10) < auj) return jsonResponse({ error: "Ce bon est expiré.", code: "expire" }, 409);
    if (!/^[A-Za-z0-9._-]{1,64}$/.test(String(bon.code || ""))) return jsonResponse({ error: "Code du bon invalide" }, 409);
    // établissement (sa propre fiche, clé service)
    const rs = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/salons?select=id,nom,sous_titre,adresse,cp,ville,tel,logo,couleur_primaire,siret,taux_tva,email,config_json,ferme_le&id=eq.${encodeURIComponent(salonId)}&limit=1`, { headers: _sbHeaders(env) });
    const as = rs.ok ? await rs.json() : [];
    const sal = Array.isArray(as) ? as[0] : null;
    if (!sal || sal.ferme_le) return jsonResponse({ error: "Établissement introuvable" }, 404);
    let cfg = sal.config_json; if (typeof cfg === "string") { try { cfg = JSON.parse(cfg); } catch (_) { cfg = null; } }
    const LXB = globalThis.LXBon;
    const modele = LXB && LXB.modeleValide ? LXB.modeleValide(cfg && cfg.bonModele) : "";
    if (!modele || !LXB.emailDocument) return jsonResponse({ error: "Choisissez d’abord un modèle de bon (Bons cadeaux › Modèle des bons).", code: "sans_modele" }, 409);
    const dateExp = bon.date_expiration ? new Date(String(bon.date_expiration).slice(0, 10) + "T12:00:00Z").toLocaleDateString("fr-FR", { timeZone: "Europe/Paris" }) : "";
    const perimetre = bon.scope === "prestations" ? "Prestations" : (bon.scope === "produits" ? "Produits" : "Prestations et produits");
    const qrUrl = await lxQrJetonUrl(env, bon.code, salonId);
    const o = {
      nom: sal.nom || "", sous: sal.sous_titre || "", logo: (/^https:\/\/[^\s"'<>]+$/i.test(String(sal.logo || "")) ? sal.logo : ""),
      occasion: (LXB.occasionDepuisTheme && bon.theme_id) ? (LXB.occasionDepuisTheme(bon.theme_id) || "") : "",
      pour: bon.pour || "", de: bon.de || "", msg: (bon.message && bon.message !== "Bon offert") ? bon.message : "", valeur: Number(bon.valeur) || 0, code: bon.code,
      dateExp, perimetre, mentionTva: lxBonMentionTvaCaisse(bon, sal.taux_tva), tkNum: bon.tk_num || null,
      couleur: sal.couleur_primaire || "#c8a84e", palette: (LXB.paletteValide ? LXB.paletteValide(cfg && cfg.bonPalette) : ""),
      adresse: [sal.adresse, [sal.cp, sal.ville].filter(Boolean).join(" ")].filter(Boolean).join(" "), tel: sal.tel || "", siret: sal.siret || "",
      intro: "Bonjour,\nvoici votre carte cadeau " + (sal.nom || "") + ". Présentez-la sur place, sur papier ou sur votre téléphone.",
      qrUrl
    };
    const html = LXB.emailDocument(modele, o);
    const val = (Number(bon.valeur) || 0).toFixed(2).replace(".", ",");
    const subject = `Votre carte cadeau ${sal.nom || ""} — ${val} €`;
    const texte = `Bonjour,\n\nVoici votre carte cadeau ${sal.nom || ""} : ${val} €.\nCode : ${bon.code}${dateExp ? `\nValable jusqu'au ${dateExp}` : ""}\nÀ présenter sur place, sur papier ou sur votre téléphone.\n\n${sal.nom || ""}`;
    // anti-doublon : 1 envoi par bon, adresse et jour (clé HACHÉE : ni code ni adresse en clair dans messaging_log.dedup_key)
    const h = (await lxSha256Hex(String(bon.code) + "|" + to)).slice(0, 40);
    const res = await lxEmailReserver(env, { salonId, to, toName: "", subject, html, context: "bon_ecarte", dedupKey: `${salonId}|ecarte|${h}|${auj}` });
    if (res.doublon) return jsonResponse({ success: true, deduplique: true });
    // plafond quotidien par établissement (persistant) — 2026-10-31 (R2a) : décompté APRÈS l'anti-doublon, rendu si l'envoi échoue
    const maxJour = await lxConfigNombre(env, "bon_ecarte_max_jour", 50);
    const q = await lxQuotaJour(env, salonId, "bon_ecarte", maxJour);
    if (q !== true) {
      await lxEmailLiberer(env, res.cle);
      return jsonResponse({ error: q === false ? `Limite du jour atteinte : ${maxJour} e-cartes par jour pour un établissement. Réessayez demain.` : "Envoi momentanément indisponible. Réessayez dans une minute.", code: q === false ? "quota_jour" : "quota_indispo" }, q === false ? 429 : 503);
    }
    let result;
    try { result = await brevoSendEmail(env, { to, toName: "", senderName: sal.nom || "Luxyra", senderEmail: "contact@luxyra.fr", replyTo: sal.email || undefined, subject, htmlContent: html, textContent: texte, attachment: null, headers: null }); }
    catch (e) { await lxEmailLiberer(env, res.cle); await lxQuotaRendre(env, salonId, "bon_ecarte"); throw e; }
    if (result && (result.code || result.message)) { await lxEmailLiberer(env, res.cle); await lxQuotaRendre(env, salonId, "bon_ecarte"); return jsonResponse({ success: false, error: "Envoi refusé par le service d’e-mail" }, 502); }
    return jsonResponse({ success: true, messageId: result && result.messageId });
  } catch (e) {
    await reportWorkerError(env, "worker:bons-ecarte", e, {}, "error");
    return jsonResponse({ error: "Erreur serveur" }, 500);
  }
}

// ============================================================
// CLICK & COLLECT (2026-10-08) — commande, paiement, préparation, retrait
// ============================================================
// Toute la logique est côté serveur : prix et total recalculés ici (avant : envoyés par le
// navigateur, donc falsifiables), numéro de commande, code de retrait, statuts tracés.
// Statuts : pending_payment -> a_preparer -> prete -> retiree ; annulee (avant retrait).
const CC_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
function ccCode() {
  const b = new Uint8Array(6); crypto.getRandomValues(b);
  let s = ""; for (const x of b) s += CC_ALPHABET[x % CC_ALPHABET.length];
  return s;
}
// 2026-11-18 (7.0.6 « Promos ») : prix d'une ligne de commande = prix CATALOGUE (produits.prix). Les anciennes colonnes
// produits.promo_* ne sont plus appliquées (remplacées par les promos de l'établissement ; 0 produit concerné en production
// au 18/11, colonnes gardées pour la 8.0.0) : jamais deux promos cumulées. Promos de la boutique en ligne : pas encore
// (canal « boutique » désactivé dans l'application) ; le ticket des commandes payées en ligne, créé par le serveur
// (lx_prive.recette_traiter, inchangé), porte une remise 0 par ligne et ne sait pas recevoir une remise de ligne exacte.
function ccPrix(p) {
  return Math.round(Number(p.prix) * 100) / 100;
}
function ccEsc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); }
function ccEur(n) { return (Number(n) || 0).toFixed(2).replace(".", ",") + " €"; }
function ccLignesHtml(items) {
  return (items || []).map((i) => `<tr><td style="padding:6px 0">${ccEsc(i.nom)} × ${Number(i.qty) || 1}</td><td style="padding:6px 0;text-align:right">${ccEur((Number(i.prix) || 0) * (Number(i.qty) || 1))}</td></tr>`).join("");
}
// 2026-10-10 : mise en page commune des emails Luxyra (logo, noir et or, mentions de l'expéditeur)
function lxMailLayout(corpsHtml, opts) {
  opts = opts || {};
  const titre = opts.titre ? `<h1 style="margin:0 0 16px;font-family:Georgia,'Times New Roman',serif;font-size:22px;font-weight:400;color:#1a1a1a;line-height:1.3">${opts.titre}</h1>` : "";
  // 02/11/2026 (conformité, recommandation CNIL sur les pixels de suivi) : plus aucun pixel d'ouverture dans les e-mails.
  //   (/api/e/o/ répond toujours pour les anciens e-mails déjà envoyés, sans rien enregistrer de nouveau.)
  const pixel = "";
  // 2026-10-27 : opts.salon = nom de l'établissement pour lequel Luxyra envoie (envoi au comptable) : en-tête + pied
  // « envoyé pour le compte de … via Luxyra ». Sans opts.salon : rendu strictement inchangé.
  const _salonNom = opts.salon ? ccEsc(String(opts.salon).slice(0, 120)) : "";
  const pied = (opts.pied ? `<div style="margin-bottom:6px">${opts.pied}</div>` : "") + (_salonNom ? `<div style="margin-bottom:6px">Envoi pour le compte de <b>${_salonNom}</b> via <span style="color:#b8922e">Luxyra</span>, logiciel de caisse et de gestion.</div>` : "");
  return `<div style="background:#f4f1ea;padding:24px 10px;margin:0">
  <div style="max-width:580px;margin:0 auto;background:#ffffff;border-radius:14px;overflow:hidden;border:1px solid #e6dcc3;font-family:-apple-system,'Segoe UI',Arial,sans-serif;color:#1a1a1a;font-size:15px;line-height:1.6">
    <div style="background:#0b0b0b;padding:26px 20px 20px;text-align:center;border-bottom:3px solid #c8a84e">
      <img src="https://luxyra.fr/email/luxyra-logo-128.png" width="64" height="64" alt="Luxyra" style="display:block;margin:0 auto 10px;border-radius:12px">
      <div style="color:#d4a843;font-family:Georgia,'Times New Roman',serif;font-size:22px;letter-spacing:6px">LUXYRA</div>
      <div style="color:#8c8270;font-size:11px;letter-spacing:1px;margin-top:4px">${_salonNom ? ccEsc(String(opts.salon).slice(0, 120).toUpperCase()) : "GESTION &amp; CAISSE POUR LES PROFESSIONNELS DE LA BEAUTÉ ET DU BIEN-ÊTRE"}</div>
    </div>
    <div style="padding:28px 26px 8px">${titre}${corpsHtml}</div>
    <div style="padding:16px 26px 22px;font-size:11px;color:#8a8a8a;border-top:1px solid #eee;margin-top:18px;line-height:1.5">${pied}Luxyra — Alexandre JENSEN, entrepreneur individuel — SIRET 910 928 464 00023<br>29 rue de l'Abbé Alexandre Pax, 57200 Sarreguemines — <a href="mailto:contact@luxyra.fr" style="color:#b8922e">contact@luxyra.fr</a> — <a href="https://luxyra.fr" style="color:#b8922e">luxyra.fr</a></div>
  </div>${pixel}</div>`;
}
function lxMailBouton(texte, url) {
  return `<p style="text-align:center;margin:22px 0"><a href="${url}" style="display:inline-block;background:#c8a84e;color:#111;text-decoration:none;font-weight:700;padding:13px 26px;border-radius:30px">${texte}</a></p>`;
}
function ccMail(titre, corps) {
  return lxMailLayout(corps, { titre, pied: "Commande Click &amp; Collect passée via Luxyra." });
}
async function ccSalonEtConfig(env, salonId) {
  const salon = await supabaseGet(env, salonId);
  if (!salon) return { erreur: "Salon introuvable" };
  const proActif = salon.plan === "pro" || (salon.status === "trial" && salon.trial_end && new Date(salon.trial_end) > new Date());
  if (!proActif || salon.status === "suspended" || salon.status === "cancelled") return { erreur: "La boutique de ce salon n'est pas disponible" };
  const r = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/site_config?select=boutique_active,produits_en_ligne&salon_id=eq.${encodeURIComponent(salonId)}&limit=1`, { headers: _sbHeaders(env) });
  const c = r.ok ? (await r.json())[0] : null;
  if (!c || c.boutique_active !== true) return { erreur: "La boutique de ce salon n'est pas active" };
  return { salon, cfg: c };
}
async function ccLire(env, id) {
  const r = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/commandes_online?select=*&id=eq.${encodeURIComponent(id)}&limit=1`, { headers: _sbHeaders(env) });
  const a = r.ok ? await r.json() : [];
  return Array.isArray(a) ? a[0] || null : null;
}
async function ccMaj(env, id, patch, filtreStatuts, filtreSup) {
  let q = `${CONFIG.SUPABASE_URL}/rest/v1/commandes_online?id=eq.${encodeURIComponent(id)}`;
  if (filtreStatuts) q += `&status=in.(${filtreStatuts.join(",")})`;
  if (filtreSup) q += filtreSup;
  const r = await fetch(q, { method: "PATCH", headers: _sbHeaders(env, { Prefer: "return=representation" }), body: JSON.stringify(patch) });
  const a = r.ok ? await r.json() : [];
  return Array.isArray(a) ? a[0] || null : null;
}
async function ccMailsNouvelleCommande(env, cmd, salon) {
  const lignes = ccLignesHtml(cmd.items);
  const reglement = cmd.paye ? "Payée en ligne" : "À régler au salon lors du retrait";
  try {
    if (cmd.client_email) await brevoSendEmail(env, {
      to: cmd.client_email, toName: cmd.client_nom, senderName: salon.nom || "Luxyra", replyTo: salon.email || undefined,
      subject: `Commande n°${cmd.numero} reçue — ${salon.nom || ""}`,
      htmlContent: ccMail(`Commande n°${cmd.numero} reçue`, `<p>Bonjour ${ccEsc(cmd.client_nom)},</p><p>${ccEsc(salon.nom)} a bien reçu votre commande. Vous recevrez un email dès qu'elle sera prête.</p>
        <table style="width:100%;font-size:14px;border-collapse:collapse">${lignes}<tr><td style="padding-top:10px;font-weight:700">Total</td><td style="padding-top:10px;text-align:right;font-weight:700">${ccEur(cmd.total)}</td></tr></table>
        <p style="margin-top:14px">${reglement}</p>
        <div style="margin:18px 0;padding:14px;background:#fff8e6;border-left:4px solid #d4a843"><div style="font-size:12px;color:#666">Votre code de retrait</div><div style="font-size:26px;font-weight:800;letter-spacing:4px">${ccEsc(cmd.code_retrait)}</div><div style="font-size:12px;color:#666">À présenter au salon pour récupérer votre commande.</div></div>`)
    });
  } catch (e) { console.error("cc mail client:", e); }
  try {
    if (salon.email) await brevoSendEmail(env, {
      to: salon.email, toName: salon.nom, subject: `🛍 Nouvelle commande Click & Collect n°${cmd.numero}`,
      htmlContent: ccMail(`Nouvelle commande n°${cmd.numero}`, `<p><b>${ccEsc(cmd.client_nom)}</b> — ${ccEsc(cmd.client_tel)}</p>
        <table style="width:100%;font-size:14px;border-collapse:collapse">${lignes}<tr><td style="padding-top:10px;font-weight:700">Total</td><td style="padding-top:10px;text-align:right;font-weight:700">${ccEur(cmd.total)}</td></tr></table>
        <p>${reglement}</p><p>À traiter dans l'application : tuile <b>Commandes</b>.</p>`)
    });
  } catch (e) { console.error("cc mail salon:", e); }
}

// POST /api/cc/commande  {salon_id, items:[{id,qty}], nom, tel, message, session_token}
async function handleCcCommande(request, env) {
  try {
    const b = await readJsonBody(request);
    const session = await verifyClientSession(b.session_token, env);
    if (!session) return jsonResponse({ error: "Connectez-vous pour commander" }, 401);
    if (!/^[0-9a-f-]{36}$/i.test(String(b.salon_id || ""))) return jsonResponse({ error: "Salon invalide" }, 400);
    const sc = await ccSalonEtConfig(env, b.salon_id);
    if (sc.erreur) return jsonResponse({ error: sc.erreur }, 403);
    // 28/12/2026 (7.0.16) : commande qui serait payée en ligne, caisse en mode formation -> refusée (rien n'est créé)
    if (lxConnectPret(sc.salon) && lxCaisseFormation(sc.salon)) return lxRefusPaiementFerme(LX_VENTE_FERMEE);
    const demandes = (Array.isArray(b.items) ? b.items : []).map((i) => ({ id: parseInt(i.id), qty: parseInt(i.qty) })).filter((i) => i.id > 0 && i.qty > 0);
    if (!demandes.length || demandes.length > 30) return jsonResponse({ error: "Panier vide ou invalide" }, 400);
    if (demandes.some((i) => i.qty > 20)) return jsonResponse({ error: "Quantité maximale : 20 par produit" }, 400);
    const ids = [...new Set(demandes.map((i) => i.id))];
    const pr = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/produits?select=id,nom,prix,stock,actif,for_sale,coup_coeur&salon_id=eq.${encodeURIComponent(b.salon_id)}&id=in.(${ids.join(",")})`, { headers: _sbHeaders(env) });
    const prods = pr.ok ? await pr.json() : [];
    const items = []; let total = 0;
    for (const d of demandes) {
      const p = (prods || []).find((x) => Number(x.id) === d.id);
      // 2026-10-17 audit réglages (#23) : l'ancienne liste site_config.produits_en_ligne (plus modifiable depuis l'app)
      // ne filtre plus : seul « Disponible en Click & Collect » (coup_coeur) + vente + actif comptent.
      if (!p || p.actif === false || p.for_sale === false || p.coup_coeur !== true) return jsonResponse({ error: "Un produit n'est plus disponible à la vente" }, 409);
      const qtyTot = demandes.filter((x) => x.id === d.id).reduce((a, x) => a + x.qty, 0);
      if (p.stock != null && Number(p.stock) < qtyTot) return jsonResponse({ error: `« ${p.nom} » : stock insuffisant (${Math.max(0, Number(p.stock) || 0)} disponible)` }, 409);
      const prix = ccPrix(p);
      items.push({ produit_id: p.id, nom: p.nom, prix, qty: d.qty });
      total += prix * d.qty;
    }
    total = Math.round(total * 100) / 100;
    if (!(total > 0) || total > 5000) return jsonResponse({ error: "Montant de commande invalide" }, 400);
    const salon = sc.salon;
    const connectOk = !!salon.stripe_connect_id && ["active", "enabled", "payouts_pending"].includes(String(salon.stripe_connect_status || ""));
    const row = {
      salon_id: b.salon_id, client_nom: String(b.nom || session.email).slice(0, 120), client_tel: String(b.tel || "").slice(0, 30),
      client_email: session.email, client_luxyra_id: session.lx_id, items, total,
      message: b.message ? String(b.message).slice(0, 500) : null,
      code_retrait: ccCode(), mode_paiement: connectOk ? "en_ligne" : "au_salon",
      status: connectOk ? "pending_payment" : "a_preparer", paye: false
    };
    const ins = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/commandes_online`, { method: "POST", headers: _sbHeaders(env, { Prefer: "return=representation" }), body: JSON.stringify(row) });
    const insA = ins.ok ? await ins.json() : null;
    const cmd = Array.isArray(insA) ? insA[0] : null;
    if (!cmd) { console.error("cc insert:", ins.status, await ins.text().catch(() => "")); return jsonResponse({ error: "Commande non enregistrée" }, 500); }
    if (!connectOk) {
      await ccMailsNouvelleCommande(env, cmd, salon);
      return jsonResponse({ ok: true, commande_id: cmd.id, numero: cmd.numero, code_retrait: cmd.code_retrait, total, paiement: "au_salon" });
    }
    const base = lxUrlLuxyra(b.retour) ? String(b.retour).split("?")[0] : "https://luxyra.fr/site.html";
    const sep = `?s=${encodeURIComponent(b.salon_id)}&`;
    const params = {
      mode: "payment", customer_email: session.email,
      success_url: `${base}${sep}order=success&cmd=${cmd.id}&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${base}${sep}order=cancel&cmd=${cmd.id}`,
      "metadata[type]": "click_collect", "metadata[commande_id]": cmd.id, "metadata[salon_id]": b.salon_id,
      "payment_intent_data[description]": `Click & Collect n°${cmd.numero} — ${salon.nom || ""}`.slice(0, 200),
      "payment_intent_data[metadata][commande_id]": cmd.id,
      expires_at: String(Math.floor(Date.now() / 1000) + 31 * 60),
    };
    items.forEach((it, i) => {
      params[`line_items[${i}][price_data][currency]`] = "eur";
      params[`line_items[${i}][price_data][product_data][name]`] = String(it.nom).slice(0, 120);
      params[`line_items[${i}][price_data][unit_amount]`] = String(Math.round(it.prix * 100));
      params[`line_items[${i}][quantity]`] = String(it.qty);
    });
    const _directCc = await lxChargesDirectes(env);
    lxParamsPaiementSalon(params, _directCc, salon.stripe_connect_id);
    lxBrandingSalon(params, salon);
    const s = await stripeAPI(env, "checkout/sessions", params, "POST", _directCc ? salon.stripe_connect_id : null);
    if (_directCc && s?.url) await ccMaj(env, cmd.id, { stripe_account: salon.stripe_connect_id });
    if (!s?.url) {
      await ccMaj(env, cmd.id, { status: "annulee", cancelled_at: new Date().toISOString(), cancelled_by: "systeme", cancel_reason: "paiement impossible" });
      return jsonResponse({ error: "Paiement en ligne indisponible pour ce salon : " + (s?.error?.message || "erreur Stripe") }, 502);
    }
    return jsonResponse({ ok: true, url: s.url, commande_id: cmd.id, numero: cmd.numero });
  } catch (e) { console.error("cc commande:", e); return jsonResponse({ error: "Erreur serveur" }, 500); }
}

// Vérifie le paiement Stripe et passe la commande « à préparer » (idempotent). Webhook + retour client.
async function ccFinaliserPaiement(env, commandeId, sessionStripe, payeSec, compte) {
  if (!/^[0-9a-f-]{36}$/i.test(String(commandeId || ""))) return { erreur: "commande invalide", code: 400 };
  const s = sessionStripe;
  if (!s || s.payment_status !== "paid") return { erreur: "Paiement non confirmé", code: 402 };
  if (!s.metadata || s.metadata.type !== "click_collect" || String(s.metadata.commande_id) !== String(commandeId)) return { erreur: "Paiement non lié à cette commande", code: 403 };
  const cmd = await ccLire(env, commandeId);
  if (!cmd) return { erreur: "Commande introuvable", code: 404 };
  if (String(cmd.salon_id) !== String(s.metadata.salon_id)) return { erreur: "Paiement non lié à ce salon", code: 403 };
  if (cmd.paye === true) return { ok: true, deja: true, cmd };
  // 28/12/2026 (7.0.16) : commencé en formation et déjà remboursé -> jamais enregistré ; caisse en mode formation -> rien n'est enregistré, alerte
  {
    const _cp = compte !== undefined ? compte : (cmd.stripe_account || null), _inf = { type: "click_collect", objet: cmd.id, numero: cmd.numero, compte: _cp };
    let _rf = await lxPaiementRendu(env, cmd.salon_id, s, _cp, _inf);
    if (!_rf) { const _sf = await lxLireEtablissement(env, cmd.salon_id); if (lxCaisseFormation(_sf)) _rf = await lxPaiementATraiter(env, _sf, s, _inf); }
    if (_rf) { const _rj = await _rf.json(); return { erreur: _rj.error, code: _rf.status, reponse: _rj }; }
  }
  if (Number(s.amount_total || 0) + 1 < Math.round(Number(cmd.total) * 100)) return { erreur: "Montant payé insuffisant", code: 402 };
  // 2026-10-28 (-3) : webhook (reprise de secours) -> date de règlement = date de l'évènement Stripe (paye_at posé à now() par la base sinon)
  const _pc = { paye: true, stripe_payment_id: s.id, payment_intent_id: s.payment_intent || null, status: "a_preparer" };
  if (Number(payeSec) > 0) _pc.paye_at = new Date(Number(payeSec) * 1000).toISOString();
  const maj = await ccMaj(env, cmd.id, _pc, ["pending_payment", "annulee"]);
  if (!maj) { const re = await ccLire(env, commandeId); return re && re.paye ? { ok: true, deja: true, cmd: re } : { erreur: "Mise à jour impossible", code: 409 }; }
  const salon = await supabaseGet(env, maj.salon_id);
  await ccMailsNouvelleCommande(env, maj, salon || {});
  return { ok: true, cmd: maj };
}
// POST /api/cc/finalize {commande_id, session_id}
async function handleCcFinalize(request, env) {
  try {
    const { commande_id, session_id } = await readJsonBody(request);
    if (!/^cs_[A-Za-z0-9_]+$/.test(String(session_id || ""))) return jsonResponse({ error: "session invalide" }, 400);
    const _c = /^[0-9a-f-]{36}$/i.test(String(commande_id || "")) ? await ccLire(env, commande_id) : null;
    let _comptes = [];
    if (_c) { _comptes.push(_c.stripe_account); const _sl = await supabaseGet(env, _c.salon_id); if (_sl) _comptes.push(_sl.stripe_connect_id); }
    const { session: s, compte: _cptS } = await lxSessionOu(env, session_id, _comptes);
    const r = await ccFinaliserPaiement(env, commande_id, s, undefined, _cptS);
    if (r.erreur) return jsonResponse(r.reponse || { error: r.erreur }, r.code || 400);
    return jsonResponse({ ok: true, numero: r.cmd.numero, code_retrait: r.cmd.code_retrait, total: r.cmd.total });
  } catch (e) { return jsonResponse({ error: "Erreur serveur" }, 500); }
}

// POST /api/cc/action {salon_id, commande_id, action: prete|retiree|annulee, code, sans_code, operateur, ticket_num, motif}
// (route salon : propriétaire du salon vérifié par LX_ROUTES_SALON)
async function handleCcAction(request, env) {
  try {
    const b = await readJsonBody(request);
    const cmd = await ccLire(env, b.commande_id);
    if (!cmd || String(cmd.salon_id) !== String(b.salon_id)) return jsonResponse({ error: "Commande introuvable" }, 404);
    const op = String(b.operateur || "").slice(0, 80) || "Salon";
    const now = new Date().toISOString();
    const salon = await supabaseGet(env, cmd.salon_id) || {};
    if (b.action === "prete") {
      const maj = await ccMaj(env, cmd.id, { status: "prete", ready_at: now }, ["a_preparer"]);
      if (!maj) return jsonResponse({ error: "Commande déjà " + cmd.status.replace("_", " ") }, 409);
      try {
        if (maj.client_email) await brevoSendEmail(env, {
          to: maj.client_email, toName: maj.client_nom, senderName: salon.nom || "Luxyra", replyTo: salon.email || undefined,
          subject: `Votre commande n°${maj.numero} est prête — ${salon.nom || ""}`,
          htmlContent: ccMail(`Votre commande est prête ✅`, `<p>Bonjour ${ccEsc(maj.client_nom)},</p><p>Votre commande n°${maj.numero} vous attend chez <b>${ccEsc(salon.nom)}</b>${salon.adresse ? " — " + ccEsc(salon.adresse) + " " + ccEsc(salon.cp || "") + " " + ccEsc(salon.ville || "") : ""}.</p>
            <p>${maj.paye ? "Elle est déjà payée." : "Montant à régler au salon : <b>" + ccEur(maj.total) + "</b>."}</p>
            <div style="margin:18px 0;padding:14px;background:#fff8e6;border-left:4px solid #d4a843"><div style="font-size:12px;color:#666">Code de retrait à présenter</div><div style="font-size:26px;font-weight:800;letter-spacing:4px">${ccEsc(maj.code_retrait)}</div></div>`)
        });
      } catch (e) { console.error("cc mail prete:", e); }
      return jsonResponse({ ok: true, commande: maj });
    }
    if (b.action === "retiree") {
      if (cmd.status === "retiree") return jsonResponse({ error: `Déjà remise le ${new Date(cmd.collected_at).toLocaleString("fr-FR", { timeZone: "Europe/Paris" })} par ${cmd.collected_by || "?"}`, deja: true, commande: cmd }, 409);
      const codeOk = String(b.code || "").trim().toUpperCase() === String(cmd.code_retrait || "").toUpperCase();
      if (!codeOk && b.sans_code !== true) return jsonResponse({ error: "Code de retrait incorrect" }, 403);
      // 2026-10-09 (NF525) : toute remise est rattachée à un ticket de caisse scellé (payée en ligne ou au salon)
      // 2026-10-28 (-2, recettes en ligne) : commande payée en ligne DÉJÀ en caisse (ticket créé par le serveur au paiement,
      // recette_tk_num) -> la remise reprend ce ticket, aucun nouveau ticket ; un autre n° de ticket est refusé (double CA).
      // 2026-10-28 (-3) : commande remboursée sur Stripe (ticket négatif déjà créé) -> plus remettable
      if (cmd.recette_remb_tk_num) return jsonResponse({ error: `Cette commande a été remboursée (ticket d'annulation n°${cmd.recette_remb_tk_num}) : elle ne peut plus être remise.` }, 409);
      if (cmd.paye && cmd.recette_tk_num) {
        if (String(b.ticket_num || "").trim() && String(b.ticket_num).trim() !== String(cmd.recette_tk_num)) return jsonResponse({ error: `Cette commande est déjà en caisse (ticket n°${cmd.recette_tk_num}, créé au paiement en ligne) : la remise ne crée pas de nouveau ticket. Rechargez l'application.` }, 409);
        b.ticket_num = String(cmd.recette_tk_num);
      }
      if (!String(b.ticket_num || "").trim()) return jsonResponse({ error: cmd.paye ? "Remise sans ticket impossible : passez par la caisse (mode « Payé en ligne »). Mettez l'application à jour (rechargez la page)." : "Commande non payée : encaissez-la d'abord en caisse" }, 409);
      const maj = await ccMaj(env, cmd.id, {
        status: "retiree", collected_at: now,
        collected_by: op + (codeOk ? " (code vérifié)" : " (sans code, identité vérifiée)"),
        ticket_num: b.ticket_num ? String(b.ticket_num).slice(0, 40) : cmd.ticket_num
      }, ["a_preparer", "prete"]);
      if (!maj) { const re = await ccLire(env, cmd.id); return jsonResponse({ error: re && re.status === "retiree" ? `Déjà remise le ${new Date(re.collected_at).toLocaleString("fr-FR", { timeZone: "Europe/Paris" })} par ${re.collected_by || "?"}` : "Commande non remettable (" + (re ? re.status : "?") + ")", deja: !!(re && re.status === "retiree"), commande: re }, 409); }
      return jsonResponse({ ok: true, commande: maj });
    }
    if (b.action === "annulee") {
      if (!["pending_payment", "a_preparer", "prete"].includes(cmd.status)) return jsonResponse({ error: "Commande non annulable (" + cmd.status + ")" }, 409);
      let refundId = null;
      if (cmd.paye && cmd.payment_intent_id) {
        // 01/11 (contre-audit S2 I-3) : remboursement déjà fait (reprise) -> repris ; sinon clé avec tranche de 10 min
        const _fdC = await lxRemboursementsFaits(env, cmd.payment_intent_id, cmd.stripe_account || null);
        const rf = (_fdC && _fdC.premier && _fdC.total >= Math.round((Number(cmd.total) || 0) * 100)) ? { id: _fdC.premier } : (cmd.stripe_account
          ? await stripeAPI(env, "refunds", { payment_intent: cmd.payment_intent_id, "metadata[commande_id]": cmd.id }, "POST", cmd.stripe_account, lxIdemTranche(`lx_cc_rbt_${cmd.id}`))
          : await stripeAPI(env, "refunds", { payment_intent: cmd.payment_intent_id, reverse_transfer: "true", "metadata[commande_id]": cmd.id }, "POST", null, lxIdemTranche(`lx_cc_rbt_${cmd.id}`)));
        if (!rf?.id) { try { await reportWorkerError(env, "worker:cc-annulation", new Error("remboursement refusé : " + String(rf?.error?.message || "erreur").slice(0, 200)), { commande_id: cmd.id }, "warning"); } catch (_) {} return jsonResponse({ error: "Le remboursement n'a pas pu être fait pour le moment. Réessayez dans quelques minutes ou contactez le support." }, 502); }
        refundId = rf.id;
      }
      // FIX 2026-10-09 : si la commande n'était pas payée à la lecture, on n'annule que si elle ne l'est toujours pas
      // (un paiement finalisé entre-temps ne doit jamais finir « annulée sans remboursement »).
      const maj = await ccMaj(env, cmd.id, { status: "annulee", cancelled_at: now, cancelled_by: op, cancel_reason: b.motif ? String(b.motif).slice(0, 300) : null, refund_id: refundId }, ["pending_payment", "a_preparer", "prete"], cmd.paye ? "" : "&paye=eq.false");
      if (!maj && !cmd.paye) { const re = await ccLire(env, cmd.id); if (re && re.paye && re.status !== "annulee") return jsonResponse({ error: "Le client vient de payer cette commande : relancez l'annulation pour la rembourser.", commande: re }, 409); }
      try {
        if (maj && maj.client_email) await brevoSendEmail(env, {
          to: maj.client_email, toName: maj.client_nom, senderName: salon.nom || "Luxyra", replyTo: salon.email || undefined,
          subject: `Commande n°${maj.numero} annulée — ${salon.nom || ""}`,
          htmlContent: ccMail("Commande annulée", `<p>Bonjour ${ccEsc(maj.client_nom)},</p><p>Votre commande n°${maj.numero} chez ${ccEsc(salon.nom)} a été annulée${b.motif ? " : " + ccEsc(b.motif) : ""}.</p>${refundId ? "<p>Le paiement de " + ccEur(maj.total) + " vous est remboursé (délai bancaire de 5 à 10 jours).</p>" : ""}`)
        });
      } catch (e) { console.error("cc mail annulee:", e); }
      return jsonResponse({ ok: true, commande: maj, rembourse: !!refundId });
    }
    return jsonResponse({ error: "Action inconnue" }, 400);
  } catch (e) { console.error("cc action:", e); return jsonResponse({ error: "Erreur serveur" }, 500); }
}

// POST /api/client/commandes {session_token} — commandes du client connecté
async function handleClientCommandes(request, env) {
  try {
    const { session_token } = await readJsonBody(request);
    const session = await verifyClientSession(session_token, env);
    if (!session) return jsonResponse({ error: "Session invalide" }, 401);
    const q = `${CONFIG.SUPABASE_URL}/rest/v1/commandes_online?select=id,salon_id,numero,items,total,status,paye,mode_paiement,code_retrait,created_at,ready_at,collected_at,cancelled_at&${lxEmailVerifie(session) ? `or=(client_luxyra_id.eq.${encodeURIComponent(session.lx_id)},client_email.eq.%22${encodeURIComponent(session.email)}%22)` : `client_luxyra_id=eq.${encodeURIComponent(session.lx_id)}`}&status=neq.pending_payment&order=created_at.desc&limit=50`;
    const r = await fetch(q, { headers: _sbHeaders(env) });
    const rows = r.ok ? await r.json() : [];
    const salonIds = [...new Set((rows || []).map((x) => x.salon_id))];
    let noms = {};
    if (salonIds.length) {
      const s = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/salons?select=id,nom&id=in.(${salonIds.join(",")})`, { headers: _sbHeaders(env) });
      (s.ok ? await s.json() : []).forEach((x) => { noms[x.id] = x.nom; });
    }
    return jsonResponse({ commandes: (rows || []).map((x) => Object.assign({}, x, { salon_nom: noms[x.salon_id] || "", code_retrait: x.status === "retiree" || x.status === "annulee" ? null : x.code_retrait })) });
  } catch (e) { return jsonResponse({ error: "Erreur serveur" }, 500); }
}

// ============================================================
// 2026-10-14 audit — BONS CADEAUX (page de succès + espace client) ET AVIS DU CLIENT
// ============================================================
// cartes_cadeaux n'est lisible que par le salon (RLS) : la page de succès et l'onglet « Bons cadeaux »
// de compte.html lisaient la table en anon -> toujours vide. Lecture désormais par le worker.
function lxMasquerEmail(e) {
  const m = String(e || "").match(/^([^@]{0,2})[^@]*(@.*)$/);
  return m ? m[1] + "•••" + m[2] : "";
}
// 28/12/2026 (7.0.16) : bon payé mais jamais émis (caisse en mode formation, ou bon retiré à la mise en service) -> phrase vraie pour l'acheteur.
// {} = cas ordinaire (paiement en cours de confirmation).
async function lxBonNonEmis(env, sid, bc) {
  try {
    let al = null, illisible = false; try { al = await lxAlertePaiement(env, "paiement_a_traiter", sid); } catch (_) { illisible = true; }
    const salon = !al && bc ? await lxLireEtablissement(env, bc.salon_id).catch(() => null) : null;
    if (!al && !lxCaisseFormation(salon)) return {}; // caisse réelle : réponse d'avant, même si le journal des alertes est illisible
    if (illisible) return { en_cours: true, message: LX_MSG_EN_COURS };
    const { session, compte } = await lxSessionOu(env, sid, al ? [al.context && al.context.compte] : [bc.stripe_account, salon.stripe_connect_id]);
    if (!session) return { en_cours: true, message: LX_MSG_EN_COURS };
    if (session.payment_status !== "paid") return {};
    const infos = { type: "bon_cadeau", objet: bc ? bc.id : null, compte };
    const r = await ((await lxPaiementRendu(env, (bc && bc.salon_id) || (al.context && al.context.salon_id), session, compte, infos)) || (al ? jsonResponse({ a_traiter: true, error: lxMsgATraiter("bon_cadeau") }) : await lxPaiementATraiter(env, salon, session, infos))).json();
    return { a_traiter: !!r.a_traiter, rembourse: !!r.rembourse, en_cours: !!r.en_cours, message: r.error };
  } catch (_) { return { en_cours: true, message: LX_MSG_EN_COURS }; }
}
// POST /api/bons-cadeaux/statut {session_id, session_token?}
// La session Stripe (cs_…) n'est connue que de l'acheteur (URL de retour) : elle suffit à afficher le code.
// Si l'acheteur est connecté, le bon est rattaché à son compte (acheteur_luxyra_id).
async function handleBonCadeauStatut(request, env) {
  try {
    const b = await readJsonBody(request);
    const sid = String(b.session_id || "");
    if (!/^cs_(test|live)_[A-Za-z0-9]{10,}$/.test(sid)) return jsonResponse({ error: "Session invalide" }, 400);
    const r = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/cartes_cadeaux?select=id,salon_id,code,valeur,payment_status,buyer_email,acheteur_luxyra_id,date_expiration,de,pour,message,theme_id,scope,usage_tva,tva_rate&stripe_session_id=eq.${encodeURIComponent(sid)}&limit=1`, { headers: _sbHeaders(env) });
    const a = r.ok ? await r.json() : [];
    const bc = Array.isArray(a) ? a[0] : null;
    if (!bc || bc.payment_status !== "paid") return jsonResponse(Object.assign({ ok: true, paye: false }, await lxBonNonEmis(env, sid, bc)));
    if (b.session_token && !bc.acheteur_luxyra_id) {
      try {
        const sess = await verifyClientSession(b.session_token, env);
        if (sess && sess.lx_id) await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/cartes_cadeaux?id=eq.${encodeURIComponent(bc.id)}&acheteur_luxyra_id=is.null`, { method: "PATCH", headers: _sbHeaders(env, { Prefer: "return=minimal" }), body: JSON.stringify({ acheteur_luxyra_id: sess.lx_id }) });
      } catch (_) {}
    }
    // 2026-10-31 : de quoi afficher la carte au modèle de l'établissement (« Maison » / « Écrin ») sur la page de confirmation.
    // De / pour / message : saisis par l'acheteur lui-même (seul détenteur de la session Stripe). Établissement : données publiques (salons_public).
    let carte = null;
    try {
      const sr = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/salons_public?select=nom,sous_titre,adresse,cp,ville,tel,logo,couleur_primaire,taux_tva,config_json&id=eq.${encodeURIComponent(bc.salon_id)}&limit=1`, { headers: _sbHeaders(env) });
      const sa = sr.ok ? await sr.json() : [];
      const s0 = Array.isArray(sa) ? sa[0] : null;
      let cfg = s0 && s0.config_json; if (typeof cfg === "string") { try { cfg = JSON.parse(cfg); } catch (_) { cfg = null; } }
      const modele = cfg && (cfg.bonModele === "maison" || cfg.bonModele === "ecrin") ? cfg.bonModele : "";
      if (s0 && modele) carte = { modele, palette: (cfg && typeof cfg.bonPalette === "string" && /^[a-z_]{1,20}$/.test(cfg.bonPalette)) ? cfg.bonPalette : "", de: bc.de || "", pour: bc.pour || "", message: bc.message || "", theme_id: bc.theme_id || "", scope: bc.scope || "tout", usage_tva: bc.usage_tva || null, tva_rate: bc.tva_rate,
        salon: { nom: s0.nom || "", sous_titre: s0.sous_titre || "", adresse: s0.adresse || "", cp: s0.cp || "", ville: s0.ville || "", tel: s0.tel || "", logo: (s0.logo && String(s0.logo).length <= 400000) ? s0.logo : "", /* logo trop lourd : carte typographique */ couleur_primaire: s0.couleur_primaire || "", taux_tva: s0.taux_tva } };
    } catch (_) { carte = null; }
    return jsonResponse({ ok: true, paye: true, code: bc.code, valeur: Number(bc.valeur) || 0, date_expiration: bc.date_expiration || null, email: lxMasquerEmail(bc.buyer_email), carte });
  } catch (e) { return jsonResponse({ error: "Erreur serveur" }, 500); }
}
// POST /api/client/bons-cadeaux {session_token}
// Bons rattachés au compte (acheteur_luxyra_id), plus ceux achetés avec l'e-mail du compte SEULEMENT
// si cet e-mail est vérifié (clients_luxyra.email_verified) : sans vérification, n'importe qui pourrait
// créer un compte avec l'e-mail d'un autre et voir ses codes.
async function handleClientBonsCadeaux(request, env) {
  try {
    const { session_token } = await readJsonBody(request);
    const session = await verifyClientSession(session_token, env);
    if (!session) return jsonResponse({ error: "Session invalide" }, 401);
    let verifie = false;
    try {
      const v = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/clients_luxyra?select=email_verified&id=eq.${encodeURIComponent(session.lx_id)}&limit=1`, { headers: _sbHeaders(env) });
      const va = v.ok ? await v.json() : [];
      verifie = !!(Array.isArray(va) && va[0] && va[0].email_verified === true);
    } catch (_) {}
    const filtre = verifie && session.email
      ? `or=(acheteur_luxyra_id.eq.${encodeURIComponent(session.lx_id)},buyer_email.ilike.${encodeURIComponent(session.email.replace(/[*,()]/g, "").replace(/([\\%_])/g, "\\$1"))})`
      : `acheteur_luxyra_id=eq.${encodeURIComponent(session.lx_id)}`;
    const q = `${CONFIG.SUPABASE_URL}/rest/v1/cartes_cadeaux?select=id,salon_id,code,valeur,restant,utilise,de,pour,message,date_expiration,created_at,visuel_url,status,salons(nom,adresse,cp,ville,tel,logo,slug)&${filtre}&payment_status=eq.paid&order=created_at.desc&limit=100`;
    const r = await fetch(q, { headers: _sbHeaders(env) });
    const rows = r.ok ? await r.json() : [];
    return jsonResponse({ bons: Array.isArray(rows) ? rows : [], email_verifie: verifie });
  } catch (e) { return jsonResponse({ error: "Erreur serveur" }, 500); }
}
// POST /api/client/avis {session_token}
// Tous les avis du client, y compris signalés / masqués / non approuvés (l'anon ne voit que les publiés :
// un avis masqué réapparaissait en « Laisser un avis »).
async function handleClientAvis(request, env) {
  try {
    const { session_token } = await readJsonBody(request);
    const session = await verifyClientSession(session_token, env);
    if (!session) return jsonResponse({ error: "Session invalide" }, 401);
    const r = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/avis_salon?select=id,salon_id,rdv_online_id,ticket_id,note,texte,created_at,updated_at,note_accueil,note_proprete,note_cadre,note_qualite,photos,approved,reported,hidden_by_luxyra&client_luxyra_id=eq.${encodeURIComponent(session.lx_id)}&limit=500`, { headers: _sbHeaders(env) });
    const rows = r.ok ? await r.json() : [];
    return jsonResponse({ avis: (Array.isArray(rows) ? rows : []).map((x) => Object.assign({}, x, { en_moderation: x.approved !== true || x.reported === true || x.hidden_by_luxyra === true })) });
  } catch (e) { return jsonResponse({ error: "Erreur serveur" }, 500); }
}

// ============================================================
// STRIPE — GESTION DEPUIS LE PANNEAU ADMIN (2026-10-09)
// ============================================================
// POST /api/admin/stripe {op, ...}  — réservé au compte admin (support@luxyra.fr, JWT vérifié).
// Lecture : overview, salon, urssaf. Actions (toutes journalisées dans admin_log) : coupon, retirer_coupon,
// changer_forfait, annuler_fin_periode, reprendre, relancer_facture, rembourser, lien_inscription.
function saEur(c) { return Math.round(Number(c || 0)) / 100; }
function saPlanDuPrix(priceId) {
  if (priceId === CONFIG.PRICE_PRO_FOUNDER) return "pro_fondateur";
  if (priceId === CONFIG.PRICE_PRO) return "pro";
  if (priceId === CONFIG.PRICE_ESSENTIAL) return "essentiel";
  return "autre";
}
async function saListe(env, chemin, max = 500, compte = null) {
  const out = []; let after = null; // 28/12/2026 (lot 2) : « max » est respecté (avant : 10 pages au plus, soit 1 000 lignes, sans le dire)
  for (let i = 0; i < Math.ceil(max / 100) && out.length < max; i++) {
    const sep = chemin.includes("?") ? "&" : "?";
    const r = await stripeAPI(env, `${chemin}${sep}limit=100${after ? "&starting_after=" + after : ""}`, null, "GET", compte);
    if (!r || !Array.isArray(r.data)) { if (r && r.error) throw new Error(r.error.message || "Stripe"); break; }
    out.push(...r.data);
    out.incomplet = !!r.has_more; // 27/12/2026 (m11) : la liste continue chez Stripe
    if (!r.has_more || !r.data.length) break;
    after = r.data[r.data.length - 1].id;
  }
  return out;
}
// 28/12/2026 (lot 2) : abonnements en cours seulement, toutes les pages : les abonnements terminés, de plus en plus nombreux, ne sont pas relus.
// Un abonnement qui change d'état pendant la lecture n'est compté qu'une fois.
const SA_ABOS_MAX = 5000;
async function saAbonnementsEnCours(env) {
  const l = await Promise.all(["active", "past_due", "trialing", "unpaid"].map((st) => saListe(env, `subscriptions?status=${st}&expand[]=data.discounts`, SA_ABOS_MAX)));
  const vus = new Map(); l.forEach((x) => x.forEach((s) => vus.set(s.id, s)));
  const out = [...vus.values()]; out.incomplet = l.some((x) => x.incomplet);
  return out;
}
async function saSalons(env) {
  const r = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/salons?select=id,nom,plan,status,is_free,is_founder,stripe_customer_id,stripe_subscription_id,stripe_connect_id,stripe_connect_status`, { headers: _sbHeaders(env) });
  return r.ok ? await r.json() : [];
}
async function saSalonsLus(env) { // 27/12/2026 (m3) : null si la liste n'a pas pu être lue (saSalons rend une liste vide)
  try {
    const tous = []; // 28/12/2026 (lot 2) : par pages de 1 000, plafond d'une réponse de la base
    for (let i = 0; i < 20; i++) {
      const r = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/salons?select=id,nom,plan,status,is_free,is_founder,stripe_customer_id,stripe_subscription_id,stripe_connect_id,stripe_connect_status&order=id&limit=1000&offset=${i * 1000}`, { headers: _sbHeaders(env) });
      const j = r.ok ? await r.json() : null; if (!Array.isArray(j)) return null;
      tous.push(...j); if (j.length < 1000) return tous;
    }
    return null;
  } catch (_) { return null; }
}
async function saLog(env, action, salonId, details) {
  try {
    await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/admin_log`, { method: "POST", headers: _sbHeaders(env, { Prefer: "return=minimal" }), body: JSON.stringify({ action, salon_id: salonId || null, details: String(details || "").slice(0, 1000) }) });
  } catch (_) {}
}
// 26/12/2026 (revue du panneau, n° 6) : compte suspendu PAR L'ADMINISTRATION (date posée par admin_salon_maj). Un paiement ne le
// réactive pas. Colonne vide ou absente (suspension automatique pour impayé, base pas encore à jour) : comportement inchangé.
function lxSuspenduParAdmin(salon) { return !!(salon && salon.status === "suspended" && salon.suspension_admin_le); }
// 27/12/2026 (M5) : selon la version de Stripe, la remise est dans « discount » ou « discounts » (la même, à ne compter qu'une fois), et son
// coupon dans « coupon » ou « source.coupon », développé ou réduit à son identifiant.
function saRemises(sub) {
  const l = Array.isArray(sub.discounts) ? sub.discounts.filter((d) => d && typeof d === "object") : [];
  return l.length ? l : (sub.discount && typeof sub.discount === "object" ? [sub.discount] : []);
}
function saCouponDe(d) { const c = d.coupon || d.source?.coupon; return c && typeof c === "object" ? c : null; }
// Complète les coupons réduits à leur identifiant (relus chez Stripe). Rend le nombre d'abonnements dont une remise reste illisible.
async function saRemisesCompleter(env, subs) {
  const coupons = {}; let illisibles = 0;
  for (const s of (subs || [])) {
    if (!["active", "past_due", "trialing", "unpaid"].includes(s.status)) continue;
    let ok = true;
    if (Array.isArray(s.discounts) && s.discounts.some((d) => typeof d === "string")) {
      const x = await stripeAPI(env, `subscriptions/${encodeURIComponent(s.id)}?expand[]=discounts`, null, "GET").catch(() => null);
      if (x && x.id === s.id && Array.isArray(x.discounts) && !x.discounts.some((d) => typeof d === "string")) s.discounts = x.discounts; else ok = false;
    }
    for (const d of saRemises(s)) {
      if (d.end && d.end * 1000 < Date.now()) continue;
      const ref = d.coupon || d.source?.coupon;
      if (typeof ref === "string") {
        if (!(ref in coupons)) { const c = await stripeAPI(env, `coupons/${encodeURIComponent(ref)}`, null, "GET").catch(() => null); coupons[ref] = c && !c.error ? c : null; }
        if (coupons[ref]) d.coupon = coupons[ref];
      }
      const c = saCouponDe(d);
      if (!c || !(Number(c.percent_off) > 0 || Number(c.amount_off) > 0)) ok = false;
    }
    if (!ok) illisibles++;
  }
  return illisibles;
}
// 28/12/2026 (lot 2) : durée d'une période de facturation, en mois (trimestre = 3, année = 12), pour ramener chaque montant au mois
function saMoisParPeriode(p) {
  const n = Math.max(1, Number(p?.recurring?.interval_count) || 1);
  return n * ({ year: 12, week: 12 / 52, day: 12 / 365 }[p?.recurring?.interval] || 1);
}
function saMontantMensuel(sub) {
  let t = 0;
  const periode = saMoisParPeriode(sub.items?.data?.[0]?.price);
  for (const it of (sub.items?.data || [])) {
    const p = it.price || {}; const q = it.quantity == null ? 1 : Number(it.quantity);
    t += Number(p.unit_amount ?? p.unit_amount_decimal ?? 0) * q / saMoisParPeriode(p);
  }
  for (const d of saRemises(sub)) {
    const c = saCouponDe(d) || {};
    if (d.end && d.end * 1000 < Date.now()) continue;
    if (c.percent_off) t = t * (1 - c.percent_off / 100);
    else if (c.amount_off) t = Math.max(0, t - c.amount_off / periode); // remise en euros : par facture
  }
  return t;
}


// 26/12/2026 (revue du panneau, n° 18) : UNE définition du revenu mensuel, servie aux trois écrans (Aujourd'hui, Revenus, Stripe) :
// abonnements facturables en cours (actifs ou impayés), remises déduites. Exclus : essais et mois offerts, facturation en pause,
// établissements de démonstration. « avant_remise » = mêmes abonnements, au tarif.
function lxRevenuMensuel(subs, salons) {
  const parId = {}, parCust = {};
  (salons || []).forEach((s) => { parId[s.id] = s; if (s.stripe_customer_id) parCust[s.stripe_customer_id] = s; });
  const c2 = (v) => Math.round(v);
  const r = { total: 0, avant_remise: 0, abonnements: 0, impayes: 0, mois_offerts: 0, en_pause: 0, par_etablissement: {}, pauses: [] };
  for (const s of (subs || [])) {
    // 27/12/2026 (M3) : prélèvements en pause, pour l'alerte du tableau de bord (le panneau écarte suspendus, fermés et offres en cours)
    if (s.pause_collection && ["active", "past_due", "trialing", "unpaid"].includes(s.status)) {
      const p = parId[s.metadata?.salon_id] || parCust[typeof s.customer === "string" ? s.customer : s.customer?.id];
      if (p && (!p.stripe_subscription_id || p.stripe_subscription_id === s.id)) r.pauses.push({ salon_id: p.id, ...saPauseDe(s) });
    }
    if (s.status === "trialing") { r.mois_offerts++; continue; }
    if (s.status !== "active" && s.status !== "past_due") continue;
    if (s.pause_collection) { r.en_pause++; continue; }
    const e = parId[s.metadata?.salon_id] || parCust[typeof s.customer === "string" ? s.customer : s.customer?.id] || null;
    if (e && /^\s*(salon|luxyra)\s+d[eé]mo/i.test(e.nom || "")) continue;
    const net = c2(saMontantMensuel(s)), brut = c2(saMontantMensuel({ items: s.items }));
    r.total += net; r.avant_remise += brut; r.abonnements++;
    if (s.status === "past_due") r.impayes += net;
    if (e) r.par_etablissement[e.id] = saEur(Math.round((Number(r.par_etablissement[e.id]) || 0) * 100) + net);
  }
  r.total = saEur(r.total); r.avant_remise = saEur(r.avant_remise); r.impayes = saEur(r.impayes);
  return r;
}

// 27/12/2026 (m3, M5) : liste des établissements ou remise illisible -> pas de chiffre plutôt qu'un chiffre faux
async function lxRevenuCalculer(env, subs, salons) {
  let erreur = "";
  if (!salons) erreur = "liste des établissements illisible, revenu mensuel non calculé";
  else { const n = await saRemisesCompleter(env, subs); if (n) erreur = `remise illisible chez Stripe pour ${n} abonnement(s), revenu mensuel non calculé`; }
  if (!erreur && subs && subs.incomplet) erreur = `plus de ${SA_ABOS_MAX.toLocaleString("fr-FR")} abonnements chez Stripe, liste lue en partie, revenu mensuel non calculé`;
  const r = lxRevenuMensuel(subs, salons || []);
  return erreur ? { total: null, avant_remise: null, abonnements: null, impayes: null, erreur, pauses: r.pauses } : r;
}
// État de la pause d'un abonnement (null si le prélèvement est actif)
function saPauseDe(sub) {
  const p = sub && sub.pause_collection; if (!p) return null;
  return { mode: p.behavior || "void", reprise: Number(p.resumes_at) || null, reprise_le: p.resumes_at ? new Date(p.resumes_at * 1000).toISOString().slice(0, 10) : null };
}

// ============================================================
// WEBHOOK « COMPTES CONNECTÉS » (2026-10-09) — /api/stripe/webhook-connect
// Reçoit les évènements des comptes Stripe des salons (paiements directs des clients).
// Authenticité : l'évènement est RELU chez Stripe au nom du compte (aucun secret à configurer).
// ============================================================
// 01/11/2026 (audit global I1) : cohérence compte Connect / établissement / objet payé
async function lxConnectEvenementLegitime(env, compte, md) {
  try {
    const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    const sid = String(md.salon_id || "");
    // 01/11 (contre-audit S2 I-1a) : base indisponible -> exception -> 500 (Stripe rejoue) ; false = introuvable / incohérent seulement
    const lire = async (q) => { const r = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/${q}`, { headers: _sbHeaders(env) }); if (!r.ok) throw new Error("lecture " + r.status); const j = await r.json(); if (!Array.isArray(j)) throw new Error("lecture invalide"); return j; };
    let salonObjet = null, compteObjet = null;
    if (md.type === "click_collect") {
      if (!uuid.test(String(md.commande_id || ""))) return false;
      const c = await lire(`commandes_online?id=eq.${md.commande_id}&select=salon_id,stripe_account&limit=1`);
      if (!c || !c[0]) return false; salonObjet = c[0].salon_id; compteObjet = c[0].stripe_account || null;
    } else if (md.type === "carte_abo") {
      const id = String(md.carte_abo_id || md.rdv_id || ""); if (!uuid.test(id)) return false;
      const c = await lire(`cartes_abo_clients?id=eq.${id}&select=salon_id&limit=1`);
      if (!c || !c[0]) return false; salonObjet = c[0].salon_id;
    } else if (md.type === "rdv_demande_acompte") {
      const tk = String(md.proposal_token || ""); if (!/^[A-Za-z0-9_-]{10,200}$/.test(tk)) return false;
      const c = await lire(`rdv_demandes?proposal_token=eq.${encodeURIComponent(tk)}&select=salon_id&limit=1`);
      // 01/11 (I-1b) : lien remplacé (jeton disparu) -> on continue avec md.salon_id contrôlé contre le compte Connect,
      // pour que la finalisation rembourse automatiquement le paiement orphelin
      if (c[0]) salonObjet = c[0].salon_id;
    } else if (md.rdv_id) {
      if (!uuid.test(String(md.rdv_id))) return false;
      const c = await lire(`rdv_online?id=eq.${md.rdv_id}&select=salon_id,stripe_account&limit=1`);
      if (!c || !c[0]) return false; salonObjet = c[0].salon_id; compteObjet = c[0].stripe_account || null;
    }
    const salonId = salonObjet || sid;
    if (!uuid.test(String(salonId || ""))) return false;
    if (sid && salonObjet && sid !== salonObjet) return false;
    if (compteObjet && compteObjet === compte) return true;
    const s = await lire(`salons?id=eq.${salonId}&select=stripe_connect_id&limit=1`);
    return !!(s && s[0] && s[0].stripe_connect_id && s[0].stripe_connect_id === compte);
  } catch (e) { throw e; } // erreur technique : remonte au gestionnaire (500, Stripe rejoue)
}

// 28/12/2026 (7.0.16) : paiement commencé en formation dont le rendez-vous (ou la commande, la carte) n'existe plus. null = autre cas
async function lxPaiementSansObjet(env, session, compte) {
  const md = (session && session.metadata) || {};
  if (!/^[0-9a-f-]{36}$/i.test(String(md.salon_id || ""))) return null;
  const salon = await lxLireEtablissement(env, md.salon_id);
  if (!lxCommenceEnFormation(salon, session) || String(salon.stripe_connect_id || "") !== String(compte)) return null;
  // l'objet existe mais appartient à un autre établissement : ce n'est pas notre cas (évènement refusé comme avant)
  const [table, id] = md.type === "click_collect" ? ["commandes_online", md.commande_id] : md.type === "carte_abo" ? ["cartes_abo_clients", md.carte_abo_id || md.rdv_id] : ["rdv_online", md.rdv_id];
  if (!/^[0-9a-f-]{36}$/i.test(String(id || ""))) return null;
  const r = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/${table}?select=id&id=eq.${id}&limit=1`, { headers: _sbHeaders(env) }); const a = r.ok ? await r.json() : null;
  if (!Array.isArray(a)) throw lxARejouer("lecture " + r.status);
  if (a.length) return null;
  const empreinte = md.subtype === "empreinte", infos = { type: empreinte ? "empreinte" : (md.type || "acompte"), empreinte, objet: String(id), compte };
  return (await lxPaiementRendu(env, salon, session, compte, infos)) || (await lxPaiementATraiter(env, salon, session, infos));
}
async function handleWebhookConnect(request, env) {
  let recu = null;
  try { recu = JSON.parse(await request.text()); } catch (e) { return jsonResponse({ error: "Invalid payload" }, 400); }
  if (!recu || !/^evt_[A-Za-z0-9]+$/.test(String(recu.id || "")) || !/^acct_[A-Za-z0-9]+$/.test(String(recu.account || ""))) return jsonResponse({ error: "Invalid event" }, 400);
  const event = await stripeAPI(env, `events/${recu.id}`, null, "GET", recu.account);
  if (!event || event.id !== recu.id) {
    // 01/11 (contre-audit S2b M-4) : panne Stripe -> 500 (rejoué) ; évènement inexistant chez Stripe (faux appel) -> 200 + trace
    // 01/11 (contre-audit S2c, IMPORTANT 2) : 200 « ignoré » SEULEMENT si l'évènement n'existe pas (resource_missing) ; tout autre échec (429, 401, 5xx…) -> 500
    if (!event || !event.error || event.error.code !== "resource_missing") return jsonResponse({ error: "Stripe indisponible" }, 500);
    try { await reportWorkerError(env, "worker:webhook-connect", new Error("Évènement Connect invérifiable (ignoré)"), { evt: String(recu.id).slice(0, 40), account: String(recu.account).slice(0, 40) }, "warning"); } catch (_) {}
    return jsonResponse({ received: true, ignore: "invérifiable" });
  }
  const compte = recu.account;
  const data = event.data?.object || {};
  // Trace (visible dans l'admin) : preuve que le webhook « comptes connectés » fonctionne
  try { await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/app_secrets?on_conflict=key`, { method: "POST", headers: _sbHeaders(env, { Prefer: "resolution=merge-duplicates,return=minimal" }), body: JSON.stringify({ key: "stripe_webhook_connect_dernier", value: new Date().toISOString() + " " + event.type, description: "Dernier évènement reçu sur /api/stripe/webhook-connect" }) }); } catch (_) {}
  try {
    if ((event.type === "checkout.session.completed" || event.type === "checkout.session.async_payment_succeeded") && data.payment_status === "paid") {
      const t = data.metadata?.type;
      // 01/11/2026 (audit global serveur I1) : l'évènement doit venir du compte Stripe de l'établissement concerné ET l'objet
      // (commande, RDV, carte, demande) doit appartenir à cet établissement — sinon un établissement pouvait, depuis SON compte,
      // marquer « payée » la commande d'un autre (métadonnées choisies par lui). Refus = 200 (Stripe ne rejoue pas) + trace.
      const _okCompte = await lxConnectEvenementLegitime(env, compte, data.metadata || {});
      if (!_okCompte) {
        // 7.0.16 : rendez-vous ou commande effacés entre-temps, établissement et compte cohérents, paiement commencé en formation -> à signaler
        const _so = await lxPaiementSansObjet(env, data, compte);
        if (_so) { if (_so.status >= 500) throw lxARejouer("paiement sans rendez-vous ni commande non signalé"); return jsonResponse({ received: true, a_traiter: true }); }
        await reportWorkerError(env, "worker:stripe-webhook-connect", new Error("évènement refusé : compte Stripe ou établissement incohérent"), { session: data.id, compte, type: t || null }, "warning");
        return jsonResponse({ received: true, ignored: true });
      }
      // 28/12/2026 (7.0.16) : caisse en mode formation -> bon ou carte non transmis ; alerte faite, réponse 200 (pas de rejeu automatique)
      const _aTraiter = (t === "bon_cadeau" || t === "carte_abo") ? await lxBonOuCarteATraiter(env, data, compte) : null;
      if (_aTraiter) { if (_aTraiter.status >= 500) throw lxARejouer(`${t} : paiement non signalé ou état illisible`); return jsonResponse({ received: true, a_traiter: true }); }
      if (t === "click_collect") { const _rc = await ccFinaliserPaiement(env, data.metadata.commande_id, data, event.created, compte); if (_rc && _rc.code >= 500) throw lxARejouer("commande non finalisée : " + _rc.erreur); }
      else if (t === "bon_cadeau") {
        // Traitement confié à la fonction des bons cadeaux (emails, notification), évènement déjà vérifié ici.
        const _rb = await fetch(`${CONFIG.SUPABASE_URL}/functions/v1/gc-stripe-webhook`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${env.SUPABASE_SERVICE_KEY}`, "x-lx-internal": env.SUPABASE_SERVICE_KEY },
          // account inclus : si la clé interne n'est pas reconnue, la fonction relit elle-même l'évènement chez Stripe
          body: JSON.stringify(Object.assign({}, event, { account: compte }))
        });
        // 7.0.16 : 503 rendu par la fonction elle-même (paiement commencé en formation) -> à renvoyer ; tout autre échec : comme avant
        if (_rb.status === 503 && /etat du paiement illisible|alerte non enregistree/.test(await _rb.text().catch(() => ""))) throw lxARejouer("bon cadeau : état du paiement illisible");
      } else {
        // 2026-10-09 : filet si le client ferme la page avant le retour du paiement. On rejoue EXACTEMENT la
        // finalisation de la page (mêmes contrôles, idempotente : « déjà enregistré » si la page l'a déjà fait).
        const md = data.metadata || {};
        const appel = (corps) => new Request("https://luxyra.fr/interne", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corps) });
        let rep = null;
        if (md.subtype === "empreinte" && md.rdv_id) rep = await handleEmpreinteFinalize(appel({ session_id: data.id, rdv_id: md.rdv_id }), env);
        else if ((!t || t === "acompte") && md.rdv_id) rep = await handleAcompteFinalize(appel({ session_id: data.id, rdv_id: md.rdv_id }), env, { payeSec: event.created });
        else if (t === "rdv_demande_acompte" && md.proposal_token) rep = await handleRdvDemandeFinalize(appel({ token: md.proposal_token, session_id: data.id }), env, { compte }); // 2026-10-30 : compte connu même si le lien n'existe plus
        else if (t === "carte_abo" && (md.carte_abo_id || md.rdv_id)) {
          rep = await fetch(`${CONFIG.SUPABASE_URL}/functions/v1/carte-abo-confirm-payment`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ carte_id: md.carte_abo_id || md.rdv_id, stripe_session_id: data.id }) });
        }
        if (rep) {
          const st = rep.status, txt = await rep.text().catch(() => "");
          // 5xx -> Stripe réessaiera ; 4xx « déjà traité / déjà enregistré » = normal (la page l'a fait)
          if (st >= 500) throw new Error(`finalisation ${t || md.subtype || "?"} ${st} ${txt.slice(0, 200)}`);
          // 2026-10-14 audit : 202 = confirmation en cours ailleurs -> Stripe rejouera (filet si l'autre appel échoue)
          if (st === 202) return jsonResponse({ error: "en cours" }, 409);
          if (/"paiement_a_traiter"/.test(txt)) return jsonResponse({ received: true, a_traiter: true }); // 7.0.16 : alerte déjà faite
          if (/"paiement_rembourse"/.test(txt)) return jsonResponse({ received: true, rembourse: true }); // 7.0.16 : remboursé, rien à enregistrer
          if (st >= 400 && !/d[ée]j[àa]|already/i.test(txt)) await reportWorkerError(env, "worker:stripe-webhook-connect", new Error(`finalisation refusée ${t || md.subtype} ${st}`), { session: data.id, compte, reponse: txt.slice(0, 300) }, "warning");
        }
      }
    } else if (event.type === "charge.refunded") {
      // 2026-10-28 (-2, recettes en ligne) : remboursement fait HORS Luxyra (tableau de bord Stripe du salon, litige…) -> ticket
      // négatif scellé côté serveur (RPC lx_recette_remboursement_externe, idempotente par refund_id ; les remboursements faits
      // par Luxyra sont reconnus et ignorés). Les remboursements sont relus chez Stripe au nom du compte (jamais crus sur parole).
      await lxRemboursementsExternes(env, compte, data);
    } else if (event.type === "payout.paid") {
      // 2026-10-28 (-8, Luxyra 6.8.6, mineur de l'audit « frais Stripe absents des exports, compte 580100 jamais soldé ») : versement
      // arrivé sur le compte bancaire du salon -> versement et détail des opérations (brut, frais Stripe, net) RELUS chez Stripe au
      // nom du compte, enregistrés (stripe_versements / _lignes, idempotent) ; les exports soldent le 580100 par la banque + 627.
      // À cocher dans Stripe : webhook « comptes connectés », évènement payout.paid (registre NF525, intervention -8).
      await lxStripeVersementEnregistrer(env, compte, data);
    } else if (event.type === "charge.dispute.created") {
      const sr = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/salons?select=nom&stripe_connect_id=eq.${encodeURIComponent(compte)}&limit=1`, { headers: _sbHeaders(env) });
      const sa = sr.ok ? await sr.json() : [];
      const ech = data.evidence_details?.due_by ? new Date(data.evidence_details.due_by * 1000).toLocaleDateString("fr-FR") : "?";
      await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/rpc/notify_admins`, { method: "POST", headers: _sbHeaders(env), body: JSON.stringify({ p_event_type: "payment_failed", p_title: "⚠️ Litige chez un salon", p_body: `${(sa[0] && sa[0].nom) || compte} : ${(data.amount || 0) / 100} € — motif ${data.reason} — réponse avant le ${ech} (dans son Stripe)`, p_url: "/admin.html?tab=finance&sub=stripe", p_payload: {} }) });
    } else if (event.type === "account.updated") {
      const statut = lxConnectStatut(data); // 2026-10-14 audit : helper commun
      await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/salons?stripe_connect_id=eq.${encodeURIComponent(compte)}`, { method: "PATCH", headers: _sbHeaders(env, { Prefer: "return=minimal" }), body: JSON.stringify({ stripe_connect_status: statut }) });
    }
  } catch (e) {
    try { await reportWorkerError(env, "worker:stripe-webhook-connect", e, { type: event.type, account: compte }, "error"); } catch (_) {}
    return jsonResponse({ error: "processing" }, 500);  // Stripe réessaiera
  }
  return jsonResponse({ received: true });
}

// 2026-10-28 (-8, Luxyra 6.8.6) : versement Stripe (payout) d'un compte connecté -> public.stripe_versements (+ lignes). Montants en
// euros (Stripe : centimes). brut = paiements − remboursements compris ; frais = commissions Stripe (fee des opérations + frais
// facturés à part, type stripe_fee) ; autres = le reste (litiges, ajustements) ; montant = net viré (= brut − frais + autres).
// Rien n'est cru sur parole : le versement et ses opérations sont relus chez Stripe ; rejouable (on_conflict payout_id / bt_id).
async function lxStripeVersementEnregistrer(env, compte, po) {
  const pid = String((po && po.id) || "");
  if (!/^po_[A-Za-z0-9]+$/.test(pid) || !/^acct_[A-Za-z0-9]+$/.test(String(compte || ""))) return { ok: false, raison: "identifiants" };
  const sr = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/salons?select=id&stripe_connect_id=eq.${encodeURIComponent(compte)}&limit=1`, { headers: _sbHeaders(env) });
  const sa = sr.ok ? await sr.json() : [];
  if (!sa || !sa[0]) { await reportWorkerError(env, "worker:stripe-versement", new Error("compte Stripe sans établissement"), { compte, payout: pid }, "warning"); return { ok: false, raison: "salon" }; }
  const salon = sa[0].id;
  const p = await stripeAPI(env, `payouts/${encodeURIComponent(pid)}`, null, "GET", compte);
  if (!p || p.id !== pid) throw new Error("versement Stripe illisible " + pid);
  if (p.status !== "paid") return { ok: false, raison: "statut " + p.status };
  let ops = [], apres = null;
  for (let i = 0; i < 50; i++) {
    // 2026-10-29 : source développée (expand[]=data.source) -> payment_intent de la charge / du remboursement renseigné (lecture seule)
    const r = await stripeAPI(env, `balance_transactions?payout=${encodeURIComponent(pid)}&limit=100&expand%5B%5D=data.source` + (apres ? `&starting_after=${encodeURIComponent(apres)}` : ""), null, "GET", compte);
    if (!r || r.error || !Array.isArray(r.data)) throw new Error("opérations du versement illisibles " + pid);
    ops = ops.concat(r.data); if (!r.has_more || !r.data.length) break; apres = r.data[r.data.length - 1].id;
  }
  ops = ops.filter((t) => t && t.type !== "payout");
  const c2 = (n) => Math.round(Number(n) || 0) / 100;
  const ENC = ["charge", "payment", "refund", "payment_refund"];
  let brut = 0, frais = 0, net = 0;
  const lignes = ops.map((t) => {
    const fee = (t.type === "stripe_fee") ? -Number(t.amount || 0) : Number(t.fee || 0);
    if (ENC.includes(t.type)) brut += Number(t.amount || 0);
    frais += fee; net += Number(t.net || 0);
    const src = typeof t.source === "string" ? t.source : (t.source && t.source.id) || null;
    const pi = (t.source && typeof t.source === "object" && t.source.payment_intent) ? String(t.source.payment_intent) : null;
    return { salon_id: salon, payout_id: pid, bt_id: String(t.id), type: String(t.type || ""), source: src, payment_intent: pi,
      date_operation: new Date((Number(t.created) || 0) * 1000).toLocaleDateString("en-CA", { timeZone: "Europe/Paris" }),
      brut: ENC.includes(t.type) ? c2(t.amount) : 0, frais: c2(fee), net: c2(t.net), description: t.description ? String(t.description).slice(0, 200) : null };
  });
  const montant = c2(p.amount), autres = Math.round((montant - c2(brut) + c2(frais)) * 100) / 100;
  if (Math.abs(c2(net) - montant) > 0.005) await reportWorkerError(env, "worker:stripe-versement", new Error("somme des opérations différente du versement"), { payout: pid, montant, net: c2(net) }, "warning");
  const v = { salon_id: salon, compte, payout_id: pid, montant, brut: c2(brut), frais: c2(frais), autres, devise: String(p.currency || "eur"), statut: "paid", nb_operations: lignes.length,
    date_versement: new Date((Number(p.arrival_date) || Number(p.created) || 0) * 1000).toLocaleDateString("en-CA", { timeZone: "Europe/Paris" }),
    details: { automatic: p.automatic === true, method: p.method || null, statement_descriptor: p.statement_descriptor || null } };
  const h = _sbHeaders(env, { Prefer: "resolution=merge-duplicates,return=minimal" });
  const w1 = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/stripe_versements?on_conflict=payout_id`, { method: "POST", headers: h, body: JSON.stringify(v) });
  if (!w1.ok) throw new Error("enregistrement du versement refusé " + w1.status);
  if (lignes.length) { const w2 = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/stripe_versements_lignes?on_conflict=bt_id`, { method: "POST", headers: h, body: JSON.stringify(lignes) }); if (!w2.ok) throw new Error("enregistrement des opérations refusé " + w2.status); }
  return { ok: true, payout: pid, montant, brut: v.brut, frais: v.frais, autres, nb: lignes.length };
}

// 2026-10-28 (-2, recettes en ligne) : remboursements d'un paiement client (compte connecté) -> tickets négatifs côté serveur.
// charge = objet « charge » de l'évènement charge.refunded (relu chez Stripe). Chaque remboursement réussi ou en cours est
// transmis une fois à lx_recette_remboursement_externe (idempotente : refund_id) ; échec -> exception (Stripe réessaie).
async function lxSignaleNonEnregistre(env, pi) {
  try {
    if (!(await lxAlertePaiement(env, "payment_intent", pi))) return false;
    for (const q of ["recettes_en_ligne?payment_intent", "rdv_online?acompte_paye=is.true&payment_intent_id", "commandes_online?paye=is.true&payment_intent_id", "cartes_cadeaux?payment_intent_id", "cartes_abo_clients?payment_intent_id"]) {
      const r = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/${q}=eq.${encodeURIComponent(pi)}&select=id&limit=1`, { headers: _sbHeaders(env) }), a = r.ok ? await r.json() : null;
      if (!Array.isArray(a) || a.length) return false;
    }
    return true;
  } catch (_) { return false; }
}
async function lxRemboursementsExternes(env, compte, charge) {
  const pi = charge && charge.payment_intent ? String(charge.payment_intent) : "";
  if (!/^pi_[A-Za-z0-9_]+$/.test(pi)) return { ok: false, ignore: "sans payment_intent" };
  const liste = await stripeAPI(env, `refunds?payment_intent=${encodeURIComponent(pi)}&limit=100`, null, "GET", compte);
  const refunds = (liste && Array.isArray(liste.data)) ? liste.data : [];
  const out = [];
  // 28/12/2026 (7.0.16) : paiement signalé et jamais enregistré -> son remboursement est la suite attendue : rien à écrire en caisse, pas de
  // seconde alerte « à enregistrer ». Au moindre doute (lecture impossible, paiement enregistré depuis), circuit habituel.
  if (await lxSignaleNonEnregistre(env, pi)) return { ok: true, ignore: "paiement signalé, jamais enregistré" };
  for (const rf of refunds) {
    if (!rf || !rf.id || ["failed", "canceled"].includes(String(rf.status || ""))) continue;
    const r = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/rpc/lx_recette_remboursement_externe`, { method: "POST", headers: _sbHeaders(env),
      // 2026-10-28 (-3) : métadonnées du remboursement (commande_id / rdv_id posés par Luxyra) -> rattachement direct, et clé
      // partagée avec l'annulation Click & Collect (un seul ticket négatif, quel que soit l'ordre d'arrivée)
      body: JSON.stringify({ p_pi: pi, p_refund_id: rf.id, p_cents: Number(rf.amount) || 0, p_at: new Date((Number(rf.created) || Math.floor(Date.now() / 1000)) * 1000).toISOString(),
        p_meta: (rf.metadata && typeof rf.metadata === "object") ? { commande_id: rf.metadata.commande_id || null, rdv_id: rf.metadata.rdv_id || null, carte_abo_id: rf.metadata.carte_abo_id || null, motif: rf.metadata.motif || null } : {} }) });
    if (!r.ok) throw new Error("lx_recette_remboursement_externe " + r.status + " " + (await r.text().catch(() => "")).slice(0, 200));
    out.push(await r.json().catch(() => null));
  }
  return { ok: true, resultats: out };
}

// ============================================================
// BREVO — CRÉDITS DU COMPTE (2026-10-15) — GET /api/admin/brevo[?refresh=1]
// Réservé à l'admin (support@luxyra.fr + aal2, comme /api/admin/stripe). Lecture seule de
// GET https://api.brevo.com/v3/account. On ne renvoie QUE l'identité du compte et les plans/crédits
// (jamais relay, clé Marketing Automation, ids internes). Cache 5 min (mémoire + caches.default).
// ============================================================
const LX_BREVO_CACHE_TTL = 300000;
const LX_BREVO_CACHE_KEY = "https://luxyra.fr/__lx_cache/admin-brevo-account";
let _lxBrevoCache = null; // { at: ms, data: {...} }
function lxBrevoNettoyer(ja) {
  const num = (v) => (v == null || v === "" || !isFinite(Number(v)) ? null : Number(v));
  const plans = (Array.isArray(ja && ja.plan) ? ja.plan : []).map((p) => ({
    type: String(p.type || ""), credits: num(p.credits), creditsType: p.creditsType != null ? String(p.creditsType) : null,
    startDate: p.startDate || null, endDate: p.endDate || null
  }));
  const verticals = (Array.isArray(ja && ja.planVerticals) ? ja.planVerticals : []).map((v) => ({
    planCategory: v.planCategory || null, planType: v.planType || null, name: v.name || null, status: v.status || null, credits: num(v.credits), endDate: v.endDate || null
  }));
  const sms = plans.filter((p) => p.type.toLowerCase() === "sms");
  return {
    account: { email: ja && ja.email || null, companyName: ja && ja.companyName || null, firstName: ja && ja.firstName || null, lastName: ja && ja.lastName || null },
    plans, planVerticals: verticals,
    smsCredits: sms.length ? sms.reduce((t, p) => t + (p.credits || 0), 0) : null,
    emailPlans: plans.filter((p) => p.type.toLowerCase() !== "sms")
  };
}
async function handleAdminBrevo(request, env, url) {
  try {
    const u = await lxAuthUser(request);
    if (!u || !lxIsAdminUser(u)) return jsonResponse({ error: "Accès réservé à l'administrateur" }, 403);
    if (!env.BREVO_API_KEY) return jsonResponse({ error: "Clé API Brevo absente du worker (variable BREVO_API_KEY)" }, 503);
    const now = Date.now();
    // « Actualiser » contourne le cache, mais pas plus d'un appel Brevo toutes les 30 s
    const forcer = url.searchParams.get("refresh") === "1";
    const sortie = (c, cached) => jsonResponse(Object.assign({ ok: true }, c.data, { fetchedAt: new Date(c.at).toISOString(), cached, ageSec: Math.round((now - c.at) / 1000) }));
    if (!_lxBrevoCache) {
      try {
        const hit = await caches.default.match(LX_BREVO_CACHE_KEY);
        if (hit) { const j = await hit.json(); if (j && j.at && j.data) _lxBrevoCache = j; }
      } catch (_) {}
    }
    if (_lxBrevoCache && (now - _lxBrevoCache.at) < (forcer ? 30000 : LX_BREVO_CACHE_TTL)) return sortie(_lxBrevoCache, true);
    let r;
    try {
      r = await fetch("https://api.brevo.com/v3/account", { headers: { "api-key": env.BREVO_API_KEY, Accept: "application/json" }, signal: AbortSignal.timeout(10000) });
    } catch (e) {
      if (_lxBrevoCache) return jsonResponse(Object.assign({ ok: true, stale: true, warning: "Brevo injoignable, dernières valeurs connues" }, _lxBrevoCache.data, { fetchedAt: new Date(_lxBrevoCache.at).toISOString(), cached: true, ageSec: Math.round((now - _lxBrevoCache.at) / 1000) }));
      return jsonResponse({ error: "Brevo injoignable (délai dépassé ou réseau)" }, 504);
    }
    if (!r.ok) {
      const txt = await r.text().catch(() => "");
      let msg = ""; try { msg = String(JSON.parse(txt).message || ""); } catch (_) { msg = txt; }
      msg = msg.slice(0, 200);
      if (r.status === 401 || r.status === 403) return jsonResponse({ error: "Clé API Brevo refusée par Brevo (" + r.status + ")" + (msg ? " : " + msg : ""), brevoStatus: r.status }, 502);
      if (r.status === 429) return jsonResponse({ error: "Brevo limite le nombre d'appels, réessayer dans une minute", brevoStatus: 429 }, 503);
      return jsonResponse({ error: "Erreur Brevo " + r.status + (msg ? " : " + msg : ""), brevoStatus: r.status }, 502);
    }
    const ja = await r.json().catch(() => null);
    if (!ja || typeof ja !== "object") return jsonResponse({ error: "Réponse Brevo illisible" }, 502);
    _lxBrevoCache = { at: now, data: lxBrevoNettoyer(ja) };
    try {
      await caches.default.put(LX_BREVO_CACHE_KEY, new Response(JSON.stringify(_lxBrevoCache), { headers: { "Content-Type": "application/json", "Cache-Control": "max-age=300" } }));
    } catch (_) {}
    return sortie(_lxBrevoCache, false);
  } catch (e) {
    try { await reportWorkerError(env, "worker:admin-brevo", e, {}, "warning"); } catch (_) {}
    return jsonResponse({ error: "Erreur interne : " + String(e && e.message || e).slice(0, 200) }, 500);
  }
}

// ============================================================
// BREVO — STATISTIQUES E-MAILS (2026-10-15) — GET /api/admin/brevo-emails[?refresh=1]
// Admin seulement (support@luxyra.fr + aal2). Lecture seule, même clé que les crédits (BREVO_API_KEY).
// Brevo GET /v3/smtp/statistics/aggregatedReport?days=7|30 (envoyés, délivrés, ouvertures, rejets, bloqués…)
// + 30 derniers incidents (rejets, bloqués, spam, invalides) des 7 derniers jours. Cache 10 min.
// ============================================================
const LX_BREVO_STATS_TTL = 600000;
const LX_BREVO_STATS_KEY = "https://luxyra.fr/__lx_cache/admin-brevo-emails";
let _lxBrevoStatsCache = null;
function lxBrevoAgreger(j) {
  const n = (v) => (v == null || !isFinite(Number(v)) ? 0 : Number(v));
  return {
    envoyes: n(j && j.requests), delivres: n(j && j.delivered), ouvertures: n(j && j.opens), ouvertures_uniques: n(j && j.uniqueOpens),
    clics: n(j && j.clicks), clics_uniques: n(j && j.uniqueClicks), rejets_definitifs: n(j && j.hardBounces), rejets_temporaires: n(j && j.softBounces),
    bloques: n(j && j.blocked), invalides: n(j && j.invalid), spam: n(j && j.spamReports), desabonnes: n(j && j.unsubscribed),
    periode: (j && j.range) || null
  };
}
async function handleAdminBrevoEmails(request, env, url) {
  try {
    const u = await lxAuthUser(request);
    if (!u || !lxIsAdminUser(u)) return jsonResponse({ error: "Accès réservé à l'administrateur" }, 403);
    if (!env.BREVO_API_KEY) return jsonResponse({ error: "Clé API Brevo absente du worker (variable BREVO_API_KEY)" }, 503);
    const now = Date.now();
    const forcer = url.searchParams.get("refresh") === "1";
    if (!_lxBrevoStatsCache) {
      try { const hit = await caches.default.match(LX_BREVO_STATS_KEY); if (hit) { const j = await hit.json(); if (j && j.at && j.data) _lxBrevoStatsCache = j; } } catch (_) {}
    }
    if (_lxBrevoStatsCache && (now - _lxBrevoStatsCache.at) < (forcer ? 30000 : LX_BREVO_STATS_TTL)) {
      return jsonResponse(Object.assign({ ok: true, cached: true, ageSec: Math.round((now - _lxBrevoStatsCache.at) / 1000) }, _lxBrevoStatsCache.data));
    }
    const h = { "api-key": env.BREVO_API_KEY, Accept: "application/json" };
    const appel = async (chemin) => {
      const r = await fetch("https://api.brevo.com/v3/" + chemin, { headers: h, signal: AbortSignal.timeout(10000) });
      if (!r.ok) { const t = await r.text().catch(() => ""); let m = ""; try { m = String(JSON.parse(t).message || ""); } catch (_) { m = t; } throw Object.assign(new Error("Brevo " + r.status + (m ? " : " + m.slice(0, 160) : "")), { status: r.status }); }
      return r.json();
    };
    let s7, s30, ev;
    try {
      [s7, s30, ev] = await Promise.all([
        appel("smtp/statistics/aggregatedReport?days=7"),
        appel("smtp/statistics/aggregatedReport?days=30"),
        appel("smtp/statistics/events?limit=100&days=7&sort=desc").catch(() => ({ events: [] }))
      ]);
    } catch (e) {
      if (_lxBrevoStatsCache) return jsonResponse(Object.assign({ ok: true, stale: true, warning: "Brevo injoignable, dernières valeurs connues" }, _lxBrevoStatsCache.data));
      const st = e && e.status;
      return jsonResponse({ error: (st === 401 || st === 403) ? "Clé API Brevo refusée (" + st + ")" : (st === 429 ? "Brevo limite le nombre d'appels, réessayer dans une minute" : String(e && e.message || e).slice(0, 200)) }, st === 429 ? 503 : 502);
    }
    const TYPES = { hardBounces: "Rejet définitif", softBounces: "Rejet temporaire", blocked: "Bloqué", spam: "Signalé comme spam", invalid: "Adresse invalide", error: "Erreur", deferred: "Différé" };
    const incidents = (Array.isArray(ev && ev.events) ? ev.events : [])
      .filter((x) => TYPES[x.event])
      .slice(0, 30)
      .map((x) => ({ date: x.date || null, type: TYPES[x.event], email: String(x.email || "").slice(0, 120), sujet: String(x.subject || "").slice(0, 160), raison: String(x.reason || "").slice(0, 200) }));
    const data = { j7: lxBrevoAgreger(s7), j30: lxBrevoAgreger(s30), incidents, fetchedAt: new Date(now).toISOString() };
    _lxBrevoStatsCache = { at: now, data };
    try { await caches.default.put(LX_BREVO_STATS_KEY, new Response(JSON.stringify(_lxBrevoStatsCache), { headers: { "Content-Type": "application/json", "Cache-Control": "max-age=600" } })); } catch (_) {}
    return jsonResponse(Object.assign({ ok: true, cached: false, ageSec: 0 }, data));
  } catch (e) {
    try { await reportWorkerError(env, "worker:admin-brevo-emails", e, {}, "warning"); } catch (_) {}
    return jsonResponse({ error: "Erreur interne : " + String(e && e.message || e).slice(0, 200) }, 500);
  }
}

// ============================================================
// GITHUB ACTIONS — SAUVEGARDE DE NUIT, TEST DE RESTAURATION, DÉPLOIEMENT DU WORKER (2026-10-15)
// GET /api/admin/github-actions[?refresh=1] — admin seulement. Jeton GitHub en LECTURE SEULE dans la variable
// secrète GITHUB_TOKEN_RO (jeton « fine-grained », dépôt Luxyra-fr/luxyra.fr, permission Actions : Read-only).
// 26/12/2026 (n° 47) : dépôt public, lecture sans jeton ; le jeton est facultatif (quota plus élevé). Jamais d'écriture.
// ============================================================
const LX_GH_REPO = "Luxyra-fr/luxyra.fr";
const LX_GH_WORKFLOWS = [
  { fichier: "sauvegarde-nuit.yml", nom: "Sauvegarde de nuit", attendu_h: 26 },
  { fichier: "test-restauration.yml", nom: "Test de restauration (mensuel)", attendu_h: 24 * 32 },
  { fichier: "deploy-worker.yml", nom: "Déploiement du worker", attendu_h: null }
];
let _lxGhCache = null;
async function handleAdminGithubActions(request, env, url) {
  try {
    const u = await lxAuthUser(request);
    if (!u || !lxIsAdminUser(u)) return jsonResponse({ error: "Accès réservé à l'administrateur" }, 403);
    // 2026-10-17 : dépôt PUBLIC -> lecture des exécutions sans jeton (API publique GitHub) ; jeton facultatif (quota plus élevé).
    const now = Date.now();
    if (_lxGhCache && (now - _lxGhCache.at) < (url.searchParams.get("refresh") === "1" ? 30000 : (env.GITHUB_TOKEN_RO ? 300000 : 900000))) {
      return jsonResponse(Object.assign({ ok: true, connecte: true, cached: true, ageSec: Math.round((now - _lxGhCache.at) / 1000) }, _lxGhCache.data));
    }
    const h = { ...(env.GITHUB_TOKEN_RO ? { Authorization: "Bearer " + env.GITHUB_TOKEN_RO } : {}), Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "luxyra-admin" };
    const workflows = await Promise.all(LX_GH_WORKFLOWS.map(async (w) => {
      try {
        const r = await fetch(`https://api.github.com/repos/${LX_GH_REPO}/actions/workflows/${w.fichier}/runs?per_page=10`, { headers: h, signal: AbortSignal.timeout(10000) });
        if (r.status === 401 || r.status === 403) return { fichier: w.fichier, nom: w.nom, erreur: env.GITHUB_TOKEN_RO ? "Jeton refusé par GitHub (" + r.status + ") : vérifier ses droits (Actions : lecture) et sa date d'expiration" : "Quota de lecture GitHub atteint (" + r.status + ") : réessayez dans quelques minutes" };
        if (r.status === 404) return { fichier: w.fichier, nom: w.nom, erreur: "Automatisme introuvable (fichier renommé ?) ou jeton sans accès au dépôt" };
        if (!r.ok) return { fichier: w.fichier, nom: w.nom, erreur: "GitHub " + r.status };
        const j = await r.json();
        const runs = (j.workflow_runs || []).map((x) => ({ id: x.id, statut: x.status, conclusion: x.conclusion, debut: x.run_started_at || x.created_at, maj: x.updated_at, declencheur: x.event, lien: x.html_url, branche: x.head_branch }));
        const fini = runs.find((x) => x.statut === "completed") || null;
        const succes = runs.find((x) => x.statut === "completed" && x.conclusion === "success") || null;
        const enRetard = !!(w.attendu_h && (!fini || (now - new Date(fini.debut).getTime()) > w.attendu_h * 3600000));
        return { fichier: w.fichier, nom: w.nom, dernier: runs[0] || null, dernier_termine: fini, dernier_succes: succes,
          ok: !!(fini && fini.conclusion === "success") && !enRetard, en_retard: enRetard, executions: runs.slice(0, 5) };
      } catch (e) { return { fichier: w.fichier, nom: w.nom, erreur: "GitHub injoignable : " + String(e && e.message || e).slice(0, 120) }; }
    }));
    // 26/12/2026 : une lecture refusée par GitHub (quota partagé sans jeton, panne) n'efface plus le dernier état connu :
    // l'automatisme garde son dernier relevé réussi, daté (releve_ancien), avec la raison de l'échec (erreur_lecture).
    // Un relevé en échec n'est gardé que 2 minutes (au lieu de 5 à 15), pour réessayer vite.
    const avant = (_lxGhCache && _lxGhCache.data && _lxGhCache.data.workflows) || [];
    let echecs = 0;
    const fusion = workflows.map((w) => {
      if (!w.erreur) return w;
      echecs++;
      const p = avant.find((x) => x.fichier === w.fichier && !x.erreur);
      return p ? Object.assign({}, p, { releve_ancien: p.releve_ancien || _lxGhCache.data.fetchedAt, erreur_lecture: w.erreur }) : w;
    });
    const data = { depot: LX_GH_REPO, workflows: fusion, fetchedAt: new Date(now).toISOString() };
    _lxGhCache = { at: echecs ? now - (env.GITHUB_TOKEN_RO ? 300000 : 900000) + 120000 : now, data };
    return jsonResponse(Object.assign({ ok: true, connecte: true, cached: false, ageSec: 0 }, data));
  } catch (e) {
    try { await reportWorkerError(env, "worker:admin-github", e, {}, "warning"); } catch (_) {}
    return jsonResponse({ error: "Erreur interne : " + String(e && e.message || e).slice(0, 200) }, 500);
  }
}

// 27/12/2026 : page « Déclaration URSSAF » du panneau — encaissements du compte Stripe de Luxyra, mois par mois. LECTURE SEULE.
// Source : les mouvements du solde (balance_transactions), seule liste où chaque paiement, remboursement (même partiel) et litige est une
// ligne datée. Montants bruts (« amount », avant frais) en centimes entiers ; mois à l'heure de Paris. Les comptes des établissements ne
// sont jamais lus ; un paiement de client passé par le compte de Luxyra puis reversé à un établissement (ancien circuit) est écarté et signalé.
const LX_URSSAF_PREMIERE = 2026, LX_URSSAF_DUREE = 5 * 60000;
const _lxUrssafCache = new Map(); // année -> { at, data }
// 28/12/2026 (lot 2, n° 7) : jamais plus de 40 appels à Stripe par demande. Un mois clos et sans rien en suspens ne change plus : gardé en
// mémoire (clé « AAAA-MM »). Trop de données pour une demande : « decouper », le panneau redemande mois par mois, puis par morceaux de mois.
const LX_URSSAF_APPELS = 40, _lxUrssafClos = new Map();
const LX_URSSAF_ENTREES = ["charge", "payment", "payment_unreconciled", "application_fee"];
const LX_URSSAF_SORTIES = ["refund", "payment_refund", "refund_failure", "payment_failure_refund", "payment_reversal", "application_fee_refund"];
// Mouvements qui ne sont ni une recette ni un remboursement : virements vers la banque, frais, reversements aux établissements, réserves
const LX_URSSAF_HORS = ["payout", "payout_cancel", "payout_failure", "payout_minimum_balance_hold", "payout_minimum_balance_release", "stripe_fee", "stripe_fx_fee", "tax_fee",
  "transfer", "transfer_cancel", "transfer_failure", "transfer_refund", "connect_collection_transfer", "reserve_transaction", "reserved_funds", "reserve_hold", "reserve_release",
  "payment_network_reserve_hold", "payment_network_reserve_release", "topup", "topup_reversal", "advance", "advance_funding", "balance_transfer_inbound", "balance_transfer_outbound", "fee_credit_funding"];
// Lecture Stripe avec délai global ; l'erreur levée ne porte que le type et le code (jamais le message de Stripe)
async function lxUrssafLire(env, chemin, limite) { // limite : { fin (délai global), reste (appels encore permis) }
  if (--limite.reste < 0) { const e = new Error("urssaf : trop de lectures pour une seule demande"); e.trop = true; throw e; }
  let minuteur;
  const trop = new Promise((_, non) => { minuteur = setTimeout(() => non(new Error("urssaf : délai dépassé")), Math.max(1, limite.fin - Date.now())); });
  let r; try { r = await Promise.race([stripeAPI(env, chemin, null, "GET"), trop]); } finally { clearTimeout(minuteur); }
  if (!r || r.error) { const e = new Error("urssaf : lecture Stripe refusée (" + [r?.error?.type, r?.error?.code, r?.error?.http_status].filter(Boolean).join(", ") + ")"); e.absent = r?.error?.code === "resource_missing"; throw e; }
  return r;
}
async function lxUrssafListe(env, chemin, limite) { // toutes les pages (le nombre d'appels est borné par « limite »)
  const out = []; let apres = null;
  for (;;) {
    const r = await lxUrssafLire(env, `${chemin}&limit=100${apres ? "&starting_after=" + encodeURIComponent(apres) : ""}`, limite);
    if (!Array.isArray(r.data)) throw new Error("urssaf : liste illisible");
    out.push(...r.data);
    if (!r.has_more) return out;
    if (!r.data.length) throw new Error("urssaf : liste illisible");
    apres = r.data[r.data.length - 1].id;
  }
}
function lxUrssafVide() { return { abonnements: 0, sms: 0, autres: 0, remboursements: 0, litiges: 0, total: 0, nb: 0, detail: [] }; }
function lxUrssafSuivant(k) { const [y, m] = k.split("-").map(Number); return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`; }
// Date retenue pour un paiement, en secondes. 28/12/2026 (lot 2, n° 11) : un prélèvement bancaire (SEPA) est daté par Stripe du jour où il est
// LANCÉ ; il compte le jour où il est réellement encaissé : date de paiement de la facture, sinon date où la somme est disponible.
function lxUrssafDate(t, c, facture) {
  if (!c || !/_debit$|^us_bank_account$/.test(String(c.payment_method_details?.type || ""))) return t.created;
  return Math.max(Number(facture?.status_transitions?.paid_at) || Number(t.available_on) || t.created, t.created);
}
// Mouvements CRÉÉS dans [debut, fin[, rangés par mois de création : { "AAAA-MM": { mois, ecartes, attente, … } }. « mois » contient les montants
// au mois où ils comptent (le plus souvent le même ; le suivant pour un prélèvement bancaire de fin de mois). Un mouvement n'est lu et compté
// qu'une fois : les morceaux s'additionnent sans double compte.
// 28/12/2026 (lot 2b) : pour un mois ou un morceau de mois (« etroit »), les factures et les sessions d'achat ne sont lues que sur la période (plus 3
// jours avant : une facture est émise peu avant son paiement) ; ce qui manque est cherché en remontant le temps, puis un par un. Avant, chaque
// morceau relisait 120 jours de factures : découper ne servait à rien au-delà de 1 000 abonnés environ.
async function lxUrssafTranche(env, debut, fin, cles, limite, etroit) {
  const id = (v) => (typeof v === "string" ? v : (v && v.id) || null);
  const bornes = cles.map(lxDebutMoisParis).concat(lxDebutMoisParis(lxUrssafSuivant(cles[cles.length - 1])));
  const qInv = `invoices?created[gte]=${debut - (etroit ? 3 : 120) * 86400}&created[lt]=${fin}`;
  const [solde, mvts, factures, sessions, salons] = await Promise.all([
    lxUrssafLire(env, "balance", limite),
    lxUrssafListe(env, `balance_transactions?created[gte]=${debut}&created[lt]=${fin}&expand[]=data.source`, limite),
    lxUrssafListe(env, qInv + "&expand[]=data.payments", limite).catch((e) => { if (e.trop) throw e; return lxUrssafListe(env, qInv, limite); }), // « payments » : versions récentes de Stripe
    lxUrssafListe(env, `checkout/sessions?status=complete&created[gte]=${debut - (etroit ? 3 : 31) * 86400}&created[lt]=${fin}`, limite),
    saSalonsLus(env),
  ]);
  // --- repères pour reconnaître un paiement
  const parClient = {}, parId = {}; (salons || []).forEach((s) => { parId[s.id] = s.nom; if (s.stripe_customer_id) parClient[s.stripe_customer_id] = s.nom; });
  const estAbo = (f) => !!(f && (f.subscription || f.parent?.subscription_details?.subscription || /^subscription/.test(String(f.billing_reason || ""))));
  const factDe = new Map(), factId = new Map();
  const indexer = (L) => L.forEach((f) => { factId.set(f.id, f); [f.payment_intent, f.charge].concat(...(f.payments?.data || []).map((p) => [p.payment?.payment_intent, p.payment?.charge])).forEach((k) => { if (id(k)) factDe.set(id(k), f); }); });
  indexer(factures);
  const smsDe = new Map(); sessions.forEach((x) => { if (x.metadata?.type === "sms_pack" && id(x.payment_intent)) smsDe.set(id(x.payment_intent), x); });
  // --- paiements concernés (un remboursement ou un litige renvoie à un paiement parfois plus ancien : relu un par un)
  const charges = new Map(), manquants = new Set();
  const refCharge = (t) => { const s = t.source; if (typeof s === "string") return /^(ch|py)_/.test(s) ? s : null; return s ? (s.object === "charge" ? s.id : id(s.charge)) : null; };
  mvts.forEach((t) => { if (t.source && t.source.object === "charge") charges.set(t.source.id, t.source); });
  mvts.forEach((t) => { if (!LX_URSSAF_HORS.includes(t.type)) { const c = refCharge(t); if (c && !charges.has(c)) manquants.add(c); } });
  let classementIncomplet = false;
  const parLots = async (liste, f) => { for (let i = 0; i < liste.length; i += 10) await Promise.all(liste.slice(i, i + 10).map(f)); };
  await parLots([...manquants], async (c) => { try { charges.set(c, await lxUrssafLire(env, `charges/${encodeURIComponent(c)}`, limite)); } catch (e) { if (!e.absent) throw e; } });
  // --- nature : SMS (métadonnées du paiement ou de la session d'achat), puis abonnement (facture liée à un abonnement), sinon « autre »
  const nature = new Map(), factureDe = new Map();
  const estSms = (c) => /^sms_(pack|recharge_auto)$/.test(String(c.metadata?.type || "")) || smsDe.has(id(c.payment_intent));
  if (etroit) { // paiements dont la facture est plus ancienne : pages précédentes, tant que c'est moins coûteux que de les chercher un par un
    const plancher = debut - 120 * 86400, des = (c) => (c.created && c.created < debut ? c.created - 3 * 86400 : plancher); // facture jamais loin avant son paiement, sauf prélèvement réessayé
    const sansFacture = () => [...charges.values()].filter((c) => !(c.created < plancher) && !estSms(c) && !factDe.has(c.id) && !factDe.has(id(c.payment_intent)) && !factId.has(id(c.invoice)) && (id(c.invoice) || (!("invoice" in c) && c.customer && !lxUrssafClient(c))));
    const q = `invoices?created[gte]=${Math.max(plancher, Math.min(debut, ...sansFacture().map(des)))}&created[lt]=${debut - 3 * 86400}`; let apres = null;
    for (let n = 0; n < sansFacture().length; n++) {
      const lire = (x) => lxUrssafLire(env, `${q}${x}&limit=100${apres ? "&starting_after=" + encodeURIComponent(apres) : ""}`, limite);
      const p = await lire("&expand[]=data.payments").catch((e) => { if (e.trop) throw e; return lire(""); });
      if (!Array.isArray(p.data)) throw new Error("urssaf : liste illisible");
      indexer(p.data); if (!p.has_more || !p.data.length) break;
      apres = p.data[p.data.length - 1].id;
    }
  }
  await parLots([...charges.values()], async (c) => {
    const pi = id(c.payment_intent); let n = "autre";
    if (estSms(c)) n = "sms";
    else {
      let f = factDe.get(c.id) || (pi && factDe.get(pi)) || null; const ref = id(c.invoice);
      if (!f && ref) f = factId.get(ref) || null;
      if (!f && (ref || (!("invoice" in c) && pi && c.customer && !lxUrssafClient(c)))) { // facture plus ancienne que la liste, ou lien absent de la réponse
        try {
          const lien = ref || id((await lxUrssafLire(env, `invoice_payments?payment[type]=payment_intent&payment[payment_intent]=${encodeURIComponent(pi)}&limit=1`, limite)).data?.[0]?.invoice);
          if (lien) f = factId.get(lien) || await lxUrssafLire(env, `invoices/${encodeURIComponent(lien)}`, limite);
        } catch (e) { if (e.trop) throw e; classementIncomplet = true; }
      }
      if (f) factureDe.set(c.id, f);
      if (estAbo(f)) n = "abonnement";
      else if (!f && /^Pack \d+ SMS — Luxyra$/.test(String(c.description || ""))) n = "sms"; // texte écrit par notre serveur à l'achat d'un pack
    }
    nature.set(c.id, n);
  });
  // --- mois par mois
  const maintenant = Date.now() / 1000, parts = {}, test = solde.livemode === false || mvts.some((t) => t.source?.livemode === false);
  cles.forEach((k) => { parts[k] = { mode: test ? "test" : "live", mois: {}, ecartes: { nb: 0, montant: 0 }, attente: { nb: 0, montant: 0 }, litiges_ouverts: {}, non_reconnus: [], classement_incomplet: classementIncomplet }; });
  for (const t of mvts) {
    if (LX_URSSAF_HORS.includes(t.type)) continue;
    const i = bornes.findIndex((b, k) => k < cles.length && t.created >= b && t.created < bornes[k + 1]), montant = Number(t.amount), P = parts[cles[i]] || parts[cles[0]];
    const ecartes = P.ecartes, attente = P.attente, ouverts = P.litiges_ouverts, inconnus = P.non_reconnus;
    const cat = String(t.reporting_category || ""), litige = t.type === "adjustment" && (t.source?.object === "dispute" || /^dispute/.test(cat));
    if (t.type === "adjustment" && !litige && cat === "fee") continue;
    const refCh = refCharge(t), c = refCh ? charges.get(refCh) : null;
    const entree = LX_URSSAF_ENTREES.includes(t.type), sortie = LX_URSSAF_SORTIES.includes(t.type) || (t.type === "adjustment" && cat === "refund_failure");
    if (i < 0 || !Number.isInteger(montant) || String(t.currency) !== "eur" || !(entree || sortie || litige) || (litige && !t.source?.status)) { inconnus.push({ mois: cles[i] || null, type: String(t.type || ""), montant: Number.isInteger(montant) ? montant : null, devise: String(t.currency || "") }); continue; }
    // lot 2, n° 8 : paiement d'origine introuvable : impossible de savoir s'il s'agissait d'un paiement de Luxyra -> « non reconnu », jamais déduit en silence
    if ((sortie || litige) && !c && !/^application_fee/.test(t.type)) { inconnus.push({ mois: cles[i], type: String(t.type), montant, devise: String(t.currency), origine_introuvable: true }); continue; }
    if (c && lxUrssafClient(c)) { if (entree) { ecartes.nb++; ecartes.montant += montant; } continue; } // argent d'un établissement
    if (c && c.status === "failed") continue; // paiement échoué : ni l'entrée provisoire, ni sa reprise
    const date = entree ? lxUrssafDate(t, c, c && factureDe.get(c.id)) : t.created;
    if (c && (c.status === "pending" || date > maintenant)) { if (entree) { attente.nb++; attente.montant += montant; } continue; }
    const cle = date === t.created ? cles[i] : lxParisAujourdhui(new Date(date * 1000)).slice(0, 7), m = P.mois[cle] || lxUrssafVide();
    let genre;
    if (litige) {
      if (t.source.status !== "lost") { // gagné : la reprise et le retour s'annulent ; en cours : signalé, pas encore déduit
        if (!/^(won|prevented|warning_closed|charge_refunded)$/.test(t.source.status) && montant < 0) ouverts[cles[i]] = (ouverts[cles[i]] || 0) - montant;
        continue;
      }
      genre = "litige"; m.litiges += montant;
    } else if (sortie) { genre = "remboursement"; m.remboursements += montant; }
    else { genre = (c && nature.get(c.id)) || "autre"; m[genre === "abonnement" ? "abonnements" : genre === "sms" ? "sms" : "autres"] += montant; }
    P.mois[cle] = m; m.total += montant; m.nb++;
    const pi = id(c?.payment_intent) || id(t.source?.payment_intent), sm = c?.metadata?.salon_id || smsDe.get(pi)?.metadata?.salon_id;
    m.detail.push({ le: new Date(date * 1000).toISOString(), genre, sur: genre === "remboursement" || genre === "litige" ? (c && nature.get(c.id)) || null : null, montant,
      qui: parClient[id(c?.customer)] || parId[sm] || c?.billing_details?.name || c?.billing_details?.email || c?.receipt_email || "", libelle: genre === "autre" ? String(c?.description || t.description || "").slice(0, 120) : "",
      paiement: [pi, c?.id].find((v) => /^(pi|ch|py)_[A-Za-z0-9_]+$/.test(String(v || ""))) || null });
  }
  // mois clos (terminé depuis 3 jours) et sans rien en suspens : il ne changera plus (liste des établissements illisible : relu, pour retrouver les noms)
  for (const k of cles) { const P = parts[k]; P.clos = Date.now() / 1000 > lxDebutMoisParis(lxUrssafSuivant(k)) + 3 * 86400 && !P.attente.nb && !Object.keys(P.litiges_ouverts).length && !P.non_reconnus.length && !P.classement_incomplet && P.mode === "live" && !!salons; }
  return parts;
}
// Additionne des relevés partiels ; « cles » : mois à présenter (les autres sont ignorés)
function lxUrssafReunir(annee, cles, parts) {
  const maintenant = Date.now() / 1000, mois = {}, R = { nb: 0, montant: 0 }, d = { mode: "live", annee, mois, incomplet: false, classement_incomplet: false, ecartes: { ...R }, attente: { ...R }, litiges_ouverts: {}, non_reconnus: [] };
  cles.forEach((k) => { if (lxDebutMoisParis(k) <= maintenant) mois[k] = lxUrssafVide(); });
  for (const k of Object.keys(parts)) {
    const P = parts[k], dedans = cles.includes(k);
    if (P.mode !== "live") d.mode = P.mode;
    if (P.classement_incomplet) d.classement_incomplet = true;
    for (const c of Object.keys(P.mois)) if (mois[c]) for (const n of Object.keys(mois[c])) mois[c][n] = n === "detail" ? mois[c].detail.concat(P.mois[c].detail) : mois[c][n] + P.mois[c][n];
    if (!dedans) continue; // décembre de l'année d'avant : lu seulement pour ses prélèvements encaissés en janvier
    for (const n of ["ecartes", "attente"]) { d[n].nb += P[n].nb; d[n].montant += P[n].montant; }
    Object.assign(d.litiges_ouverts, P.litiges_ouverts); d.non_reconnus.push(...P.non_reconnus);
  }
  for (const c of Object.keys(mois)) mois[c].detail.sort((x, y) => (x.le < y.le ? 1 : x.le > y.le ? -1 : 0));
  d.non_reconnus_nb = d.non_reconnus.length; d.non_reconnus = d.non_reconnus.slice(0, 50); d.releve_le = new Date().toISOString();
  return d;
}
// Mois de création à lire pour une année : ses mois déjà commencés, plus décembre de l'année d'avant (prélèvement lancé en décembre, encaissé en janvier)
function lxUrssafMoisALire(annee) {
  const cour = lxParisAujourdhui().slice(0, 7), l = annee > LX_URSSAF_PREMIERE ? [`${annee - 1}-12`] : [];
  for (let i = 1; i <= 12; i++) { const k = `${annee}-${String(i).padStart(2, "0")}`; if (k <= cour) l.push(k); }
  return l;
}
async function lxUrssafRelever(env, annee) {
  const cles = Array.from({ length: 12 }, (_, i) => `${annee}-${String(i + 1).padStart(2, "0")}`), aLire = lxUrssafMoisALire(annee), parts = {};
  aLire.forEach((k) => { if (_lxUrssafClos.has(k)) parts[k] = _lxUrssafClos.get(k); });
  const reste = aLire.filter((k) => !parts[k]);
  if (reste.length) { // du premier mois manquant au dernier, en une lecture (les mois clos sont presque toujours les premiers)
    const suite = aLire.slice(aLire.indexOf(reste[0])), limite = { fin: Date.now() + 25000, reste: LX_URSSAF_APPELS };
    const lus = await lxUrssafTranche(env, lxDebutMoisParis(suite[0]), lxDebutMoisParis(lxUrssafSuivant(suite[suite.length - 1])), suite, limite);
    for (const k of suite) { parts[k] = lus[k]; if (lus[k].clos) _lxUrssafClos.set(k, lus[k]); }
  }
  return lxUrssafReunir(annee, cles, parts);
}
// Un mois, ou un morceau de mois (k-ième sur n) : relevé partiel, additionné par le panneau
async function lxUrssafMorceau(env, mois, k, n) {
  if (_lxUrssafClos.has(mois)) return { part: _lxUrssafClos.get(mois), entier: true };
  const a = lxDebutMoisParis(mois), b = lxDebutMoisParis(lxUrssafSuivant(mois)), borne = (i) => a + Math.floor((b - a) * i / n);
  const p = (await lxUrssafTranche(env, borne(k), borne(k + 1), [mois], { fin: Date.now() + 25000, reste: LX_URSSAF_APPELS }, true))[mois];
  if (n === 1 && p.clos) _lxUrssafClos.set(mois, p);
  return { part: p, entier: n === 1 };
}
// Paiement d'un client d'établissement passé par le compte de Luxyra puis reversé (ancien circuit, avant les paiements directs)
function lxUrssafClient(c) { return !!(c.transfer_data?.destination || c.destination || c.transfer); }

async function handleAdminStripe(request, env) {
  try {
    const u = await lxAuthUser(request);
    if (!u || !lxIsAdminUser(u)) return jsonResponse({ error: "Accès réservé à l'administrateur" }, 403);
    const b = await readJsonBody(request);
    const op = String(b.op || "");
    const admin = String(u.email || "admin");

    // 26/12/2026 (n° 18) : revenu mensuel seul (lecture seule), pour « Aujourd'hui » et « Revenus »
    if (op === "revenu") {
      const [subsR, salonsR] = await Promise.all([saAbonnementsEnCours(env), saSalonsLus(env)]);
      const revenu = await lxRevenuCalculer(env, subsR, salonsR);
      return jsonResponse({ ok: !revenu.erreur, revenu, releve_le: new Date().toISOString() });
    }

    // 27/12/2026 : page « Déclaration URSSAF » (lecture seule, gardée 5 min en mémoire ; « actualiser » relit, au plus toutes les 10 s)
    if (op === "urssaf") {
      const annee = Number(b.annee), courante = Number(lxParisAujourdhui().slice(0, 4));
      if (!Number.isInteger(annee) || annee < LX_URSSAF_PREMIERE || annee > courante) return jsonResponse({ error: "Année non disponible" }, 400);
      const trop = () => jsonResponse({ error: "Les encaissements sont trop nombreux pour être lus en une fois. Rechargez la page.", decouper: true, a_lire: lxUrssafMoisALire(annee) }, 409);
      if (b.mois !== undefined) { // lot 2, n° 7 : un mois, ou un morceau de mois
        const mois = String(b.mois), n = b.morceaux === undefined ? 1 : Number(b.morceaux), k = b.morceau === undefined ? 0 : Number(b.morceau);
        if (!lxUrssafMoisALire(annee).includes(mois) || ![1, 2, 4, 8, 16, 32].includes(n) || !Number.isInteger(k) || k < 0 || k >= n) return jsonResponse({ error: "Mois non disponible" }, 400);
        try { return jsonResponse({ ok: true, annee, a_lire: lxUrssafMoisALire(annee), ...(await lxUrssafMorceau(env, mois, k, n)), releve_le: new Date().toISOString() }); }
        catch (e) {
          if (e.trop) return trop();
          try { await reportWorkerError(env, "admin:stripe-urssaf", e, { annee, mois }, "warning"); } catch (_) {}
          return jsonResponse({ error: "Les encaissements n'ont pas pu être lus chez Stripe. Réessayez dans quelques minutes." }, 502);
        }
      }
      const garde = _lxUrssafCache.get(annee);
      if (garde && Date.now() - garde.at < (b.actualiser === true ? 10000 : LX_URSSAF_DUREE)) return jsonResponse({ ok: true, ...garde.data });
      try {
        const data = await lxUrssafRelever(env, annee);
        if (!data.incomplet && !data.classement_incomplet) _lxUrssafCache.set(annee, { at: Date.now(), data }); else _lxUrssafCache.delete(annee);
        return jsonResponse({ ok: true, ...data });
      } catch (e) {
        if (e.trop) return trop();
        try { await reportWorkerError(env, "admin:stripe-urssaf", e, { annee }, "warning"); } catch (_) {}
        return jsonResponse({ error: "Les encaissements n'ont pas pu être lus chez Stripe. Réessayez dans quelques minutes." }, 502);
      }
    }

    if (op === "overview") {
      const [balance, subs, payouts, disputes, openInv, salons, whs, direct] = await Promise.all([
        stripeAPI(env, "balance", null, "GET"),
        saListe(env, "subscriptions?status=all&expand[]=data.discounts", SA_ABOS_MAX),
        stripeAPI(env, "payouts?limit=12", null, "GET"),
        stripeAPI(env, "disputes?limit=50", null, "GET"),
        stripeAPI(env, "invoices?status=open&limit=50", null, "GET"),
        saSalonsLus(env),
        stripeAPI(env, "webhook_endpoints?limit=50", null, "GET"),
        lxChargesDirectes(env),
      ]);
      const whConnect = (whs?.data || []).some((w) => w.status === "enabled" && String(w.url || "").includes("/api/stripe/webhook-connect"));
      let dernierConnect = null;
      try { const r0 = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/app_secrets?select=value&key=eq.stripe_webhook_connect_dernier`, { headers: _sbHeaders(env) }); const a0 = r0.ok ? await r0.json() : []; dernierConnect = (a0[0] && a0[0].value) || null; } catch (_) {}
      const parCust = {}; const parConnect = {};
      (salons || []).forEach((s) => { if (s.stripe_customer_id) parCust[s.stripe_customer_id] = s; if (s.stripe_connect_id) parConnect[s.stripe_connect_id] = s; });
      const t0 = lxDebutMoisParis(lxParisAujourdhui().slice(0, 7)); // 26/12/2026 (n° 50) : mois de Paris
      const compte = { essentiel: 0, pro: 0, pro_fondateur: 0, autre: 0 };
      let actifs = 0, impayes = 0, nouveaux = 0, departs = 0, finPeriode = 0;
      for (const s of subs) {
        if (s.created >= t0 && s.status !== "incomplete_expired") nouveaux++;
        if (s.canceled_at && s.canceled_at >= t0) departs++;
        if (!["active", "trialing", "past_due"].includes(s.status)) continue;
        actifs++;
        if (s.status === "past_due") impayes++;
        if (s.cancel_at_period_end) finPeriode++;
        const pid = s.items?.data?.[0]?.price?.id;
        compte[saPlanDuPrix(pid)]++;
      }
      // 28/12/2026 (lot 2) : liste coupée (abonnements terminés compris) : le revenu mensuel est calculé sur les seuls abonnements en cours
      const revenu = await lxRevenuCalculer(env, subs.incomplet ? await saAbonnementsEnCours(env) : subs, salons);
      const eur = (arr) => (arr || []).filter((x) => x.currency === "eur").reduce((a, x) => a + x.amount, 0);
      const litiges = (disputes?.data || []).filter((d) => ["needs_response", "warning_needs_response", "under_review", "warning_under_review"].includes(d.status)).map((d) => ({
        id: d.id, montant: saEur(d.amount), raison: d.reason, statut: d.status,
        echeance: d.evidence_details?.due_by ? new Date(d.evidence_details.due_by * 1000).toISOString() : null,
        cree: new Date(d.created * 1000).toISOString(), payment_intent: d.payment_intent,
      }));
      const factures = (openInv?.data || []).map((i) => ({
        id: i.id, numero: i.number, montant: saEur(i.amount_due), tentatives: i.attempt_count,
        prochaine: i.next_payment_attempt ? new Date(i.next_payment_attempt * 1000).toISOString() : null,
        salon: parCust[i.customer]?.nom || i.customer_email || i.customer, salon_id: parCust[i.customer]?.id || null,
        url: i.hosted_invoice_url,
      }));
      return jsonResponse({
        mode: balance?.livemode === false ? "test" : "live",
        paiements_clientes: { charges_directes: !!direct, webhook_connect: whConnect, dernier_evenement: dernierConnect,
          webhooks: (whs?.data || []).map((w) => ({ url: w.url, statut: w.status, evenements: (w.enabled_events || []).length, liste: (w.enabled_events || []).slice(0, 12) })) },
        solde: { disponible: saEur(eur(balance?.available)), en_attente: saEur(eur(balance?.pending)) },
        abonnements: { actifs, impayes, fin_de_periode: finPeriode, nouveaux_mois: nouveaux, departs_mois: departs, par_forfait: compte, mrr: revenu.total, incomplet: !!subs.incomplet }, revenu,
        virements: (payouts?.data || []).map((p) => ({ id: p.id, montant: saEur(p.amount), statut: p.status, arrivee: new Date(p.arrival_date * 1000).toISOString().slice(0, 10) })),
        litiges, factures_impayees: factures,
        salons_connect: (salons || []).filter((s) => s.stripe_connect_id).map((s) => ({ id: s.id, nom: s.nom, statut: s.stripe_connect_status })),
      });
    }

    // Ventes de packs SMS sur 12 mois (source : Stripe) — lecture seule (2026-10-09)
    if (op === "sms_revenus") {
      const debut = Math.floor(Date.now() / 1000) - 366 * 86400;
      const sessions = await saListe(env, `checkout/sessions?status=complete&created[gte]=${debut}`, 3000);
      const parMois = {}; let nb = 0, eur = 0, sms = 0;
      sessions.filter((x) => x.metadata && x.metadata.type === "sms_pack" && x.payment_status === "paid").forEach((x) => {
        const m = lxParisAujourdhui(new Date(x.created * 1000)).slice(0, 7);
        const e = (Number(x.amount_total) || 0) / 100, q = parseInt(x.metadata.sms_qty || "0", 10) || 0;
        parMois[m] = parMois[m] || { nb: 0, eur: 0, sms: 0 };
        parMois[m].nb++; parMois[m].eur = Math.round((parMois[m].eur + e) * 100) / 100; parMois[m].sms += q;
        nb++; eur += e; sms += q;
      });
      // + recharges automatiques (paiements hors session, pas de session Checkout)
      try {
        const q = encodeURIComponent(`metadata['type']:'sms_recharge_auto' AND status:'succeeded' AND created>${debut}`);
        const ra = await stripeAPI(env, `payment_intents/search?query=${q}&limit=100`, null, "GET");
        (ra && Array.isArray(ra.data) ? ra.data : []).forEach((x) => {
          const m = lxParisAujourdhui(new Date(x.created * 1000)).slice(0, 7);
          const e = (Number(x.amount_received || x.amount) || 0) / 100, qn = parseInt((x.metadata && x.metadata.sms_qty) || "0", 10) || 0;
          parMois[m] = parMois[m] || { nb: 0, eur: 0, sms: 0 };
          parMois[m].nb++; parMois[m].eur = Math.round((parMois[m].eur + e) * 100) / 100; parMois[m].sms += qn;
          nb++; eur += e; sms += qn;
        });
        if (ra && ra.has_more) sessions.incomplet = true;
      } catch (_) { sessions.incomplet = true; }
      return jsonResponse({ ok: true, incomplet: !!sessions.incomplet, par_mois: parMois, total: { nb, eur: Math.round(eur * 100) / 100, sms } });
    }

    // Export des factures Luxyra (abonnements) — lecture seule (2026-10-09)
    if (op === "factures") {
      const mois = String(b.mois || "").trim();
      let debut, fin;
      if (/^\d{4}-\d{2}$/.test(mois)) {
        const [y, m] = mois.split("-").map(Number);
        debut = lxDebutMoisParis(mois); fin = lxDebutMoisParis(m === 12 ? (y + 1) + "-01" : y + "-" + String(m + 1).padStart(2, "0")); // 26/12/2026 (n° 50) : mois de Paris
      } else if (!mois) {
        fin = Math.floor(Date.now() / 1000); debut = fin - 366 * 86400;
      } else return jsonResponse({ error: "Format attendu : AAAA-MM" }, 400);
      // 26/12/2026 (n° 17) : les remboursements faits par « Rembourser » n'ont pas d'avoir Stripe : ils sont lus sur les paiements liés
      // (depuis le début de la période jusqu'à aujourd'hui). « expand payments » : liaison facture -> paiement des versions récentes de Stripe.
      const _qInv = `invoices?created[gte]=${debut}&created[lt]=${fin}`;
      const [inv, salons, remb] = await Promise.all([
        saListe(env, _qInv + "&expand[]=data.payments", 1000).catch(() => saListe(env, _qInv, 1000)),
        saSalons(env),
        saListe(env, `refunds?created[gte]=${debut}`, 1000),
      ]);
      const _idDe = (v) => (typeof v === "string" ? v : (v && v.id) || null);
      const parPaiement = {};
      remb.forEach((x) => { if (x.status === "failed" || x.status === "canceled") return; const k = _idDe(x.payment_intent) || _idDe(x.charge); if (k) parPaiement[k] = (parPaiement[k] || 0) + (Number(x.amount) || 0); });
      // 27/12/2026 (m4) : part d'un avoir NON remboursée sur le paiement (versée au solde du client, ou réglée hors Stripe). Elle s'ajoute aux
      // remboursements ; la part remboursée y figure déjà. null = avoirs illisibles ou incohérents : « à vérifier ».
      const parRemb = {}; remb.forEach((x) => { parRemb[x.id] = Number(x.amount) || 0; });
      const horsRemb = {};
      for (const f of inv) {
        const attendu = Number(f.post_payment_credit_notes_amount) || 0; if (!attendu) continue;
        let l = null; try { l = await saListe(env, `credit_notes?invoice=${encodeURIComponent(f.id)}`, 100); } catch (_) {}
        let vu = 0, hors = 0;
        (l || []).forEach((c) => {
          if (c.status === "void") return;
          const base = c.post_payment_amount != null ? Number(c.post_payment_amount) || 0 : (c.type === "pre_payment" ? 0 : Number(c.amount) || 0);
          const ids = Array.isArray(c.refunds) && c.refunds.length ? c.refunds.map((x) => x.amount_refunded != null ? Number(x.amount_refunded) || 0 : parRemb[_idDe(x.refund)]) : (c.refund ? [parRemb[_idDe(c.refund)] ?? (typeof c.refund === "object" ? Number(c.refund.amount) : undefined)] : []);
          if (ids.some((v) => v == null || !isFinite(v))) { vu = NaN; return; }
          vu += base; hors += Math.max(0, base - ids.reduce((a, v) => a + v, 0));
        });
        horsRemb[f.id] = l && vu === attendu ? hors : null;
      }
      const _rembourse = (f) => {
        const cles = new Set();
        const pi = _idDe(f.payment_intent), ch = _idDe(f.charge); if (pi) cles.add(pi); if (ch) cles.add(ch);
        (f.payments?.data || []).forEach((p) => { const a = _idDe(p.payment?.payment_intent), c = _idDe(p.payment?.charge); if (a) cles.add(a); if (c) cles.add(c); });
        if (!cles.size && Number(f.amount_paid) > 0) return null; // paiement introuvable : « à vérifier », jamais un zéro inventé
        let t = 0; cles.forEach((k) => { t += parPaiement[k] || 0; });
        const avoir = Number(f.post_payment_credit_notes_amount) || 0; if (!avoir) return t;
        if (horsRemb[f.id] == null) return t ? null : avoir; // sans aucun remboursement, l'avoir est le seul montant rendu
        return t + horsRemb[f.id];
      };
      const parCust = {}; (salons || []).forEach((s) => { if (s.stripe_customer_id) parCust[s.stripe_customer_id] = s; });
      const e2 = (c) => Math.round((Number(c) || 0)) / 100;
      const factures = inv.filter((f) => f.status !== "draft").map((f) => {
        const lt = Array.isArray(f.total_taxes) ? f.total_taxes : (Array.isArray(f.total_tax_amounts) ? f.total_tax_amounts : null);
        const tva = lt ? lt.reduce((a, t) => a + (Number(t.amount) || 0), 0) : (Number(f.tax) || 0);
        const ttc = Number(f.total) || 0;
        return {
          date: lxParisAujourdhui(new Date((f.status_transitions?.finalized_at || f.created) * 1000)),
          numero: f.number || f.id,
          salon: parCust[f.customer]?.nom || f.customer_name || "",
          email: f.customer_email || "",
          statut: ({ paid: "payée", open: "à payer", void: "annulée", uncollectible: "irrécouvrable" })[f.status] || f.status,
          ht: e2(ttc - tva), tva: e2(tva), ttc: e2(ttc),
          paye: e2(f.amount_paid), rembourse: ((v) => (v === null ? null : e2(v)))(_rembourse(f)),
          pdf: f.invoice_pdf || f.hosted_invoice_url || "",
        };
      }).sort((x, y) => (x.date < y.date ? -1 : 1));
      await saLog(env, "STRIPE_EXPORT_FACTURES", null, `${mois || "12 derniers mois"} — ${factures.length} facture(s) par ${admin}`);
      return jsonResponse({ ok: true, factures, remboursements_incomplets: !!remb.incomplet, factures_incompletes: !!inv.incomplet });
    }

    // Les autres opérations portent sur UN salon
    if (!/^[0-9a-f-]{36}$/i.test(String(b.salon_id || ""))) return jsonResponse({ error: "salon_id requis" }, 400);
    const salon = await supabaseGet(env, b.salon_id);
    if (!salon) return jsonResponse({ error: "Salon introuvable" }, 404);
    const motif = b.motif ? String(b.motif).slice(0, 300) : "";

    if (op === "salon") {
      const res = { salon: { id: salon.id, nom: salon.nom, plan: salon.plan, status: salon.status, is_free: salon.is_free, is_founder: salon.is_founder } };
      if (salon.stripe_subscription_id) {
        const s = await stripeAPI(env, `subscriptions/${salon.stripe_subscription_id}?expand[]=discounts`, null, "GET");
        if (s && s.id) {
          const _remIll = await saRemisesCompleter(env, [s]);
          const remises = saRemises(s).map((d) => ({ nom: saCouponDe(d)?.name || "", pct: saCouponDe(d)?.percent_off || null, montant: saCouponDe(d)?.amount_off ? saEur(saCouponDe(d).amount_off) : null, fin: d.end ? new Date(d.end * 1000).toISOString().slice(0, 10) : null }));
          res.abonnement = {
            id: s.id, statut: s.status, forfait: saPlanDuPrix(s.items?.data?.[0]?.price?.id), mensuel: _remIll ? null : saEur(saMontantMensuel(s)), pause: saPauseDe(s),
            fin_periode: s.current_period_end ? new Date(s.current_period_end * 1000).toISOString().slice(0, 10) : (s.items?.data?.[0]?.current_period_end ? new Date(s.items.data[0].current_period_end * 1000).toISOString().slice(0, 10) : null),
            annule_fin_periode: !!s.cancel_at_period_end, essai_jusqu: s.trial_end ? new Date(s.trial_end * 1000).toISOString().slice(0, 10) : null, remises,
          };
        }
      }
      if (salon.stripe_customer_id) {
        const inv = await stripeAPI(env, `invoices?customer=${encodeURIComponent(salon.stripe_customer_id)}&limit=24`, null, "GET");
        res.factures = (inv?.data || []).map((i) => ({ id: i.id, numero: i.number, statut: i.status, du: saEur(i.amount_due), paye: saEur(i.amount_paid), date: new Date(i.created * 1000).toISOString().slice(0, 10), tentatives: i.attempt_count, url: i.hosted_invoice_url, pdf: i.invoice_pdf, payment_intent: typeof i.payment_intent === "string" ? i.payment_intent : (i.payments?.data?.[0]?.payment?.payment_intent || null) }));
      }
      if (salon.stripe_connect_id) {
        const a = await stripeAPI(env, `accounts/${salon.stripe_connect_id}`, null, "GET");
        if (a && a.id) {
          res.connect = { id: a.id, encaissements: !!a.charges_enabled, virements: !!a.payouts_enabled, dossier_envoye: !!a.details_submitted, blocage: a.requirements?.disabled_reason || null, a_fournir: a.requirements?.currently_due || [], en_retard: a.requirements?.past_due || [], plus_tard: a.requirements?.eventually_due || [] };
          const depuis = Math.floor(Date.now() / 1000) - 90 * 86400;
          // Paiements directs sur le compte du salon + anciens paiements « destination » sur la plateforme
          const [pisDirects, pisPlateforme] = await Promise.all([
            saListe(env, `payment_intents?created[gte]=${depuis}&expand[]=data.latest_charge`, 300, salon.stripe_connect_id).catch(() => []),
            saListe(env, `payment_intents?created[gte]=${depuis}&expand[]=data.latest_charge`, 300),
          ]);
          const pis = pisDirects.concat(pisPlateforme.filter((p) => p.transfer_data?.destination === salon.stripe_connect_id)).sort((x, y) => y.created - x.created);
          res.paiements_clientes = pis.slice(0, 60).map((p) => ({
            id: p.id, montant: saEur(p.amount), statut: p.status, type: p.metadata?.type || (p.capture_method === "manual" ? "empreinte" : ""), description: p.description || "",
            date: new Date(p.created * 1000).toISOString(), rembourse: saEur(p.latest_charge?.amount_refunded || 0),
          }));
        }
      }
      return jsonResponse(res);
    }

    const subId = salon.stripe_subscription_id;
    if (op === "coupon") {
      if (!subId) return jsonResponse({ error: "Ce salon n'a pas d'abonnement Stripe" }, 400);
      const pct = Number(b.pourcentage || 0), mt = Number(b.montant || 0);
      if (!(pct > 0 && pct <= 100) && !(mt > 0 && mt <= 100)) return jsonResponse({ error: "Remise invalide (1 à 100 %, ou 0,01 à 100 €)" }, 400);
      const duree = ["once", "repeating", "forever"].includes(b.duree) ? b.duree : "once";
      const params = { duration: duree, name: (`Geste Luxyra ${pct ? pct + " %" : mt + " €"}` + (motif ? " — " + motif : "")).slice(0, 40), "metadata[salon_id]": salon.id, "metadata[par]": admin };
      if (pct) params.percent_off = String(pct); else { params.amount_off = String(Math.round(mt * 100)); params.currency = "eur"; }
      if (duree === "repeating") params.duration_in_months = String(Math.max(1, Math.min(24, parseInt(b.mois) || 1)));
      const c = await stripeAPI(env, "coupons", params);
      if (!c?.id) return jsonResponse({ error: "Stripe : " + (c?.error?.message || "coupon refusé") }, 502);
      const s = await stripeAPI(env, `subscriptions/${subId}`, { "discounts[0][coupon]": c.id });
      if (!s?.id) return jsonResponse({ error: "Stripe : " + (s?.error?.message || "remise non appliquée") }, 502);
      await saLog(env, "STRIPE_REMISE", salon.id, `${params.name} (${duree}${params.duration_in_months ? " " + params.duration_in_months + " mois" : ""}) par ${admin}`);
      return jsonResponse({ ok: true });
    }
    if (op === "retirer_coupon") {
      if (!subId) return jsonResponse({ error: "Pas d'abonnement" }, 400);
      const s = await stripeAPI(env, `subscriptions/${subId}`, { discounts: "" });
      if (!s?.id) return jsonResponse({ error: "Stripe : " + (s?.error?.message || "échec") }, 502);
      await saLog(env, "STRIPE_REMISE_RETIREE", salon.id, `par ${admin}${motif ? " — " + motif : ""}`);
      return jsonResponse({ ok: true });
    }
    if (op === "changer_forfait") {
      if (!["pro", "essential"].includes(b.plan)) return jsonResponse({ error: "Forfait invalide" }, 400);
      const r = await handleSwitchPlan(new Request("https://interne/switch", { method: "POST", body: JSON.stringify({ salon_id: salon.id, plan: b.plan }) }), env);
      const d = await r.json().catch(() => ({}));
      if (r.status === 200) await saLog(env, "STRIPE_FORFAIT", salon.id, `${salon.plan} → ${b.plan} par ${admin}${motif ? " — " + motif : ""}`);
      return jsonResponse(d, r.status);
    }
    if (op === "annuler_fin_periode" || op === "reprendre") {
      if (!subId) return jsonResponse({ error: "Pas d'abonnement" }, 400);
      const s = await stripeAPI(env, `subscriptions/${subId}`, { cancel_at_period_end: op === "annuler_fin_periode" ? "true" : "false" });
      if (!s?.id) return jsonResponse({ error: "Stripe : " + (s?.error?.message || "échec") }, 502);
      await saLog(env, op === "reprendre" ? "STRIPE_REPRISE" : "STRIPE_ANNULATION_FIN_PERIODE", salon.id, `par ${admin}${motif ? " — " + motif : ""}`);
      return jsonResponse({ ok: true });
    }
    // 27/12/2026 (M3, M4) : état du prélèvement (pause) et factures déjà émises, non payées — lecture seule
    if (op === "etat_facturation") {
      if (!subId) return jsonResponse({ ok: true, sans_abonnement: true, pause: null, factures_ouvertes: [] });
      const s = await stripeAPI(env, `subscriptions/${encodeURIComponent(subId)}`, null, "GET");
      if (!s?.id) return jsonResponse({ error: "Stripe : " + (s?.error?.message || "abonnement illisible") }, 502);
      const inv = await stripeAPI(env, `invoices?subscription=${encodeURIComponent(subId)}&status=open&limit=20`, null, "GET");
      if (!inv || !Array.isArray(inv.data)) return jsonResponse({ error: "Stripe : factures en cours illisibles" }, 502);
      return jsonResponse({ ok: true, statut: s.status, pause: saPauseDe(s), factures_ouvertes: inv.data.filter((i) => i && i.id).map((i) => ({ id: i.id, numero: i.number || i.id, montant: saEur(i.amount_remaining != null ? i.amount_remaining : i.amount_due) })) });
    }
    // 27/12/2026 (M4) : annule des factures d'abonnement émises et non payées (définitif chez Stripe). Jamais un paiement en cours ou inconnu.
    if (op === "annuler_impayees") {
      const ids = (Array.isArray(b.factures) ? b.factures : []).map(String).filter((x) => /^in_[A-Za-z0-9_]+$/.test(x)).slice(0, 20);
      if (!subId || !ids.length) return jsonResponse({ error: "Aucune facture à annuler" }, 400);
      const annulees = [], echecs = [];
      for (const id of ids) {
        let f = await stripeAPI(env, `invoices/${id}?expand[]=payments`, null, "GET").catch(() => null);
        if (!f?.id) f = await stripeAPI(env, `invoices/${id}`, null, "GET").catch(() => null);
        const num = f?.number || id, _id = (v) => (typeof v === "string" ? v : (v && v.id) || null);
        const lien = _id(f?.subscription) || _id(f?.parent?.subscription_details?.subscription);
        let refus = !f?.id ? "facture illisible" : (lien !== subId || _id(f.customer) !== salon.stripe_customer_id) ? "facture d'un autre abonnement" : f.status !== "open" ? "facture qui n'est plus en attente de paiement" : "";
        if (!refus) {
          const pis = [...new Set([_id(f.payment_intent)].concat((f.payments?.data || []).map((p) => _id(p.payment?.payment_intent))).filter(Boolean))];
          if (!pis.length && Number(f.attempt_count) > 0) refus = "paiement non identifié, à vérifier dans Stripe";
          for (const pi of pis) {
            const x = await stripeAPI(env, `payment_intents/${encodeURIComponent(pi)}`, null, "GET").catch(() => null);
            if (!x?.id) refus = "paiement illisible"; else if (["processing", "succeeded", "requires_capture"].includes(x.status)) refus = "paiement en cours ou déjà reçu";
          }
        }
        if (!refus) {
          const v = await stripeAPI(env, `invoices/${id}/void`, {}, "POST", null, "lx-annuler-" + id).catch(() => null);
          if (v?.status !== "void") refus = v?.error?.message || "annulation non confirmée";
        }
        if (refus) echecs.push({ id, numero: num, raison: refus });
        else { annulees.push({ id, numero: num, montant: saEur(f.amount_remaining != null ? f.amount_remaining : f.amount_due) }); }
        await saLog(env, refus ? "STRIPE_FACTURE_NON_ANNULEE" : "STRIPE_FACTURE_ANNULEE", salon.id, `${num}${refus ? " : " + refus : ` (${saEur(f.amount_remaining != null ? f.amount_remaining : f.amount_due)} €)`} par ${admin}${motif ? " — " + motif : ""}`);
      }
      return jsonResponse({ ok: !echecs.length, annulees, echecs });
    }
    // Plan offert depuis l'admin : suspendre / reprendre la facturation Stripe (pas de facture pendant l'offre)
    // 27/12/2026 (m5) : la mise en pause rend l'état d'avant ; « restaurer_facturation » le remet à l'identique (mode et date de reprise)
    if (op === "pause_facturation" || op === "reprendre_facturation" || op === "restaurer_facturation") {
      if (!subId) return jsonResponse({ ok: true, sans_abonnement: true });
      let avant = null, params = { pause_collection: "" };
      const s0 = await stripeAPI(env, `subscriptions/${encodeURIComponent(subId)}`, null, "GET");
      if (!s0?.id) return jsonResponse({ error: "Stripe : " + (s0?.error?.message || "abonnement illisible") }, 502);
      if (s0.status === "canceled") return jsonResponse({ ok: true, sans_abonnement: true }); // terminé : plus rien à mettre en pause (un plan peut être offert)
      if (op === "pause_facturation") {
        avant = saPauseDe(s0);
        params = { "pause_collection[behavior]": "void", ...(b.jusqu_au && /^\d{4}-\d{2}-\d{2}$/.test(String(b.jusqu_au)) ? { "pause_collection[resumes_at]": String(Math.floor(new Date(b.jusqu_au + "T00:00:00Z").getTime() / 1000)) } : {}) };
      } else if (op === "restaurer_facturation" && b.avant) {
        const m = String(b.avant.mode || ""), rep = Number(b.avant.reprise) || 0;
        if (!["void", "keep_as_draft", "mark_uncollectible"].includes(m)) return jsonResponse({ error: "État précédent du prélèvement inconnu" }, 400);
        if (!rep || rep * 1000 > Date.now()) params = { "pause_collection[behavior]": m, ...(rep ? { "pause_collection[resumes_at]": String(rep) } : {}) };
      }
      const s = await stripeAPI(env, `subscriptions/${subId}`, params);
      if (!s?.id) return jsonResponse({ error: "Stripe : " + (s?.error?.message || "échec") }, 502);
      await saLog(env, { pause_facturation: "STRIPE_FACTURATION_SUSPENDUE", reprendre_facturation: "STRIPE_FACTURATION_REPRISE", restaurer_facturation: "STRIPE_FACTURATION_REMISE_COMME_AVANT" }[op], salon.id, `${b.jusqu_au ? "jusqu'au " + b.jusqu_au + " " : ""}par ${admin}${motif ? " — " + motif : ""}`);
      return jsonResponse({ ok: true, avant });
    }
    // 28/12/2026 (lot 2, n° 31) : plan offert ou retiré en UNE opération : prélèvement chez Stripe, puis fiche par admin_salon_maj AVEC la session de
    // l'administrateur (mêmes contrôles, même journal qu'avant). Fiche refusée -> prélèvement remis exactement comme avant.
    if (op === "plan_offert") {
      const offert = b.offert === true, plan = String(b.plan || ""), jusque = String(b.jusqu_au || "");
      if (offert && !["pro", "essential"].includes(plan)) return jsonResponse({ error: "Forfait invalide" }, 400);
      if (jusque && !/^\d{4}-\d{2}-\d{2}$/.test(jusque)) return jsonResponse({ error: "Date de fin invalide" }, 400);
      if (offert && jusque && !(Date.parse(jusque + "T00:00:00Z") > Date.now())) return jsonResponse({ error: "La date de fin de l'offre doit être à venir. Rien n'a été modifié." }, 400); // lot 2b : sinon prélèvement en pause sans reprise
      const pauseEn = (p) => (p ? { "pause_collection[behavior]": p.mode, ...(p.reprise && p.reprise * 1000 > Date.now() ? { "pause_collection[resumes_at]": String(p.reprise) } : {}) } : { pause_collection: "" });
      let avant = null, touche = false;
      if (subId) {
        const s0 = await stripeAPI(env, `subscriptions/${encodeURIComponent(subId)}`, null, "GET").catch(() => null);
        if (!s0?.id) return jsonResponse({ error: "L'abonnement n'a pas pu être lu chez Stripe. Rien n'a été modifié." }, 502);
        if (s0.status !== "canceled") {
          avant = saPauseDe(s0);
          const voulu = offert ? { mode: "void", reprise: jusque ? Math.floor(new Date(jusque + "T00:00:00Z").getTime() / 1000) : null } : null;
          const s1 = await stripeAPI(env, `subscriptions/${encodeURIComponent(subId)}`, pauseEn(voulu)).catch(() => null);
          if (!s1?.id) { // refus clair : rien n'a changé ; sans réponse : relu
            const s2 = s1?.error ? s0 : await stripeAPI(env, `subscriptions/${encodeURIComponent(subId)}`, null, "GET").catch(() => null);
            if (!s2?.id || JSON.stringify(saPauseDe(s2)) !== JSON.stringify(avant)) return jsonResponse({ error: "Stripe n'a pas confirmé la modification du prélèvement. La fiche n'a pas été modifiée : vérifiez le prélèvement avant de recommencer." }, 502);
            return jsonResponse({ error: "Stripe a refusé la modification du prélèvement. Rien n'a été modifié." }, 502);
          }
          touche = true;
        }
      }
      const patch = offert ? { is_free: true, free_until: jusque || null, plan, status: "active", trial_end: null } : { is_free: false, free_until: null };
      let refus = "", technique = "";
      try {
        const rr = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/rpc/admin_salon_maj`, { method: "POST", headers: { apikey: env.SUPABASE_ANON_KEY || CONFIG.SUPABASE_ANON_KEY, Authorization: request.headers.get("Authorization") || "", "Content-Type": "application/json" },
          body: JSON.stringify({ p_id: salon.id, p_patch: patch, p_action: offert ? "PLAN_OFFERT" : "PLAN_OFFERT_RETIRE", p_details: String(b.details || "").slice(0, 300) }) });
        const jr = await rr.json().catch(() => null);
        // refus rédigés par nos fonctions : affichés ; messages techniques de la base : journal seulement (lot 2b)
        if (!rr.ok || !jr) { refus = rr.status >= 500 || !jr ? "la base n'a pas répondu correctement" : (["P0001", "42501", "22023"].includes(jr.code) && jr.message && !/permission denied|violates|does not exist|invalid input|row-level/i.test(jr.message) ? String(jr.message).slice(0, 200) : "la base a refusé la modification"); if (jr && jr.message) technique = String(jr.message).slice(0, 200); }
      } catch (_) { refus = "la base n'a pas répondu"; }
      if (refus) { // la fiche fait foi : a-t-elle été écrite malgré l'absence de réponse ?
        const relue = await lxLireEtablissement(env, salon.id).catch(() => null);
        const faite = relue && !!relue.is_free === offert && String(relue.free_until || "").slice(0, 10) === (offert ? jusque : "") && (!offert || (relue.plan === plan && relue.status === "active")) && (!!salon.is_free !== offert || String(salon.free_until || "").slice(0, 10) !== jusque || (offert && salon.plan !== plan));
        if (!faite) {
          let remis = true;
          if (touche) { const s3 = await stripeAPI(env, `subscriptions/${encodeURIComponent(subId)}`, pauseEn(avant)).catch(() => null); remis = !!s3?.id; }
          await saLog(env, "PLAN_OFFERT_NON_ENREGISTRE", salon.id, `${offert ? "offre" : "retrait"} refusé : ${technique || refus}${touche ? (remis ? " ; prélèvement remis comme avant" : " ; PRÉLÈVEMENT NON REMIS COMME AVANT, à vérifier") : ""} par ${admin}`);
          return jsonResponse({ error: `Plan offert non enregistré : ${refus}.` + (touche ? (remis ? " Le prélèvement a été remis comme avant." : " Attention : le prélèvement n'a pas pu être remis comme avant, vérifiez-le sur la fiche.") : ""), prelevement_remis: remis }, 409);
        }
      }
      if (touche) await saLog(env, offert ? "STRIPE_FACTURATION_SUSPENDUE" : "STRIPE_FACTURATION_REPRISE", salon.id, `${offert && jusque ? "jusqu'au " + jusque + " " : ""}par ${admin} — plan offert`);
      return jsonResponse({ ok: true });
    }
    if (op === "relancer_facture") {
      const inv = await stripeAPI(env, `invoices/${encodeURIComponent(String(b.facture_id || ""))}`, null, "GET");
      if (!inv?.id || inv.customer !== salon.stripe_customer_id) return jsonResponse({ error: "Facture introuvable pour ce salon" }, 404);
      if (inv.status !== "open") return jsonResponse({ error: "Facture non due (" + inv.status + ")" }, 409);
      const p = await stripeAPI(env, `invoices/${inv.id}/pay`, {});
      await saLog(env, "STRIPE_RELANCE_FACTURE", salon.id, `${inv.number || inv.id} : ${p?.status || p?.error?.message || "?"} par ${admin}`);
      if (p?.status === "paid") return jsonResponse({ ok: true, statut: "paid" });
      return jsonResponse({ error: "Paiement refusé : " + (p?.error?.message || p?.status || "échec") }, 402);
    }
    if (op === "rembourser") {
      const _piId = encodeURIComponent(String(b.payment_intent || ""));
      // 1) paiement direct sur le compte du salon ? 2) sinon paiement sur la plateforme (abonnement ou ancien mode)
      let piCompte = null;
      let pi = salon.stripe_connect_id ? await stripeAPI(env, `payment_intents/${_piId}?expand[]=latest_charge`, null, "GET", salon.stripe_connect_id) : null;
      if (pi && pi.id) piCompte = salon.stripe_connect_id; else pi = await stripeAPI(env, `payment_intents/${_piId}?expand[]=latest_charge`, null, "GET");
      if (!pi?.id) return jsonResponse({ error: "Paiement introuvable" }, 404);
      const estAbo = !piCompte && salon.stripe_customer_id && pi.customer === salon.stripe_customer_id;
      const estClient = !!piCompte || (salon.stripe_connect_id && pi.transfer_data?.destination === salon.stripe_connect_id);
      if (!estAbo && !estClient) return jsonResponse({ error: "Ce paiement n'appartient pas à ce salon" }, 403);
      const reste = Number(pi.latest_charge?.amount || pi.amount_received || 0) - Number(pi.latest_charge?.amount_refunded || 0);
      const montant = b.montant ? Math.round(Number(b.montant) * 100) : reste;
      if (!(montant > 0) || montant > reste) return jsonResponse({ error: `Montant invalide (reste remboursable : ${saEur(reste)} €)` }, 400);
      // 01/11 (contre-audit S2c, 3) : l'interface envoie le « reste remboursable » qu'elle affichait ; s'il a changé entre-temps
      // (autre remboursement), on refuse au lieu d'en créer un second
      const _resteVu = (b.reste_vu != null && b.reste_vu !== "") ? Math.round(Number(b.reste_vu) * 100) : null;
      if (_resteVu !== null && _resteVu !== reste) return jsonResponse({ error: `Ce paiement a changé depuis l'affichage (reste remboursable : ${saEur(reste)} €) : rechargez avant de recommencer.` }, 409);
      if (!motif) return jsonResponse({ error: "Motif obligatoire" }, 400);
      const params = { payment_intent: pi.id, amount: String(montant), "metadata[par]": admin, "metadata[motif]": motif };
      if (estClient && !piCompte) params.reverse_transfer = "true";
      // 01/11 (contre-audit S2b M-1) : verrou (60 s) + relecture du déjà-remboursé juste avant l'envoi -> pas de double remboursement
      // sur deux clics de part et d'autre d'une limite de tranche
      globalThis.__lxAdmRbt = globalThis.__lxAdmRbt || new Map();
      const _vk = String(pi.id), _vt = globalThis.__lxAdmRbt.get(_vk);
      if (_vt && Date.now() - _vt < 60000) return jsonResponse({ error: "Un remboursement de ce paiement est déjà en cours : patientez une minute puis vérifiez." }, 409);
      globalThis.__lxAdmRbt.set(_vk, Date.now());
      const _pi2 = await stripeAPI(env, `payment_intents/${_piId}?expand[]=latest_charge`, null, "GET", piCompte);
      if (!_pi2 || !_pi2.id || Number(_pi2.latest_charge?.amount_refunded || 0) !== Number(pi.latest_charge?.amount_refunded || 0)) { globalThis.__lxAdmRbt.delete(_vk); return jsonResponse({ error: "Ce paiement vient d'être modifié (remboursement en cours ?) : rechargez avant de recommencer." }, 409); }
      const rf = await stripeAPI(env, "refunds", params, "POST", piCompte, lxIdemTranche(`lx_adm_rbt_${pi.id}_${_resteVu !== null ? _resteVu : reste}_${montant}`)); // 01/11 : idempotent (double clic), tranche 10 min, reste vu
      if (!rf?.id) { globalThis.__lxAdmRbt.delete(_vk); return jsonResponse({ error: "Stripe : " + (rf?.error?.message || "remboursement refusé") }, 502); }
      await saLog(env, "STRIPE_REMBOURSEMENT", salon.id, `${saEur(montant)} € sur ${pi.id} (${piCompte ? "paiement client sur le compte du salon" : estClient ? "paiement client (ancien mode), repris au salon" : "abonnement Luxyra"}) par ${admin} — ${motif}`);
      return jsonResponse({ ok: true, refund_id: rf.id, montant: saEur(montant) });
    }
    if (op === "lien_inscription") {
      if (!salon.stripe_connect_id) return jsonResponse({ error: "Ce salon n'a pas encore de compte Stripe" }, 400);
      const l = await stripeAPI(env, "account_links", { account: salon.stripe_connect_id, refresh_url: "https://luxyra.fr/app?connect=refresh", return_url: "https://luxyra.fr/app?connect=success", type: "account_onboarding" });
      if (!l?.url) return jsonResponse({ error: "Stripe : " + (l?.error?.message || "échec") }, 502);
      await saLog(env, "STRIPE_LIEN_INSCRIPTION", salon.id, `généré par ${admin}`);
      return jsonResponse({ ok: true, url: l.url, expire: new Date((l.expires_at || 0) * 1000).toISOString() });
    }
    return jsonResponse({ error: "Opération inconnue" }, 400);
  } catch (e) {
    console.error("admin stripe:", e);
    try { await reportWorkerError(env, "admin:stripe", e, null, "error"); } catch (_) {}
    return jsonResponse({ error: "Erreur : " + (e?.message || e) }, 500);
  }
}

// Contrôle quotidien (cron) : litiges ouverts + comptes Stripe des salons bloqués -> alerte admin.
async function runStripeSurveillanceJob(env) {
  const alertes = [];
  const salons = await saSalons(env);
  const parConnect = {}; (salons || []).forEach((s) => { if (s.stripe_connect_id) parConnect[s.stripe_connect_id] = s; });
  // 1) Litiges à traiter
  const d = await stripeAPI(env, "disputes?limit=50", null, "GET");
  for (const x of (d?.data || [])) {
    if (!["needs_response", "warning_needs_response"].includes(x.status)) continue;
    const ech = x.evidence_details?.due_by ? new Date(x.evidence_details.due_by * 1000).toLocaleDateString("fr-FR") : "?";
    alertes.push({ titre: "⚠️ Litige Stripe à traiter", corps: `${saEur(x.amount)} € — motif ${x.reason} — réponse avant le ${ech}` });
  }
  // 2) Comptes Connect : statut réel synchronisé + alerte si blocage
  for (const s of (salons || [])) {
    if (!s.stripe_connect_id) continue;
    const a = await stripeAPI(env, `accounts/${s.stripe_connect_id}`, null, "GET");
    if (!a?.id) continue;
    // même codification que handleConnectStatus (utilisée par l'app et le site)
    const ch = !!a.charges_enabled;
    const statut = lxConnectStatut(a); // 2026-10-14 audit : helper commun
    if (statut !== s.stripe_connect_status) { try { await supabaseUpdate(env, s.id, { stripe_connect_status: statut }); } catch (_) {} }
    // Litiges sur les paiements directs (compte du salon)
    try {
      const dl = await stripeAPI(env, "disputes?limit=20", null, "GET", s.stripe_connect_id);
      for (const x of (dl?.data || [])) {
        if (!["needs_response", "warning_needs_response"].includes(x.status)) continue;
        const ech = x.evidence_details?.due_by ? new Date(x.evidence_details.due_by * 1000).toLocaleDateString("fr-FR") : "?";
        alertes.push({ titre: "⚠️ Litige chez un salon", corps: `${s.nom} : ${saEur(x.amount)} € — motif ${x.reason} — réponse avant le ${ech} (dans son Stripe)` });
      }
    } catch (_) {}
    // 2026-10-09 : alerte UNIQUEMENT pour un compte qui encaissait déjà (actif) et qui est bloqué ou a des pièces
    // en retard. Une inscription Stripe commencée puis abandonnée (ex. salon en essai) n'est pas une panne :
    // elle reste visible dans la fiche salon, sans alerte. Une seule alerte par situation (pas de relance quotidienne).
    const encaissait = s.stripe_connect_status === "active" || ch;
    const probleme = encaissait && ((a.requirements?.past_due || []).length || (s.stripe_connect_status === "active" && statut !== "active"));
    const cleAl = "stripe_alerte_" + s.stripe_connect_id;
    if (probleme) {
      const sig = statut + "|" + (a.requirements?.disabled_reason || "") + "|" + (a.requirements?.past_due || []).slice().sort().join(",");
      let deja = null;
      try { const rr = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/app_secrets?select=value&key=eq.${encodeURIComponent(cleAl)}&limit=1`, { headers: _sbHeaders(env) }); const ra = rr.ok ? await rr.json() : []; deja = ra[0] ? ra[0].value : null; } catch (_) {}
      if (deja !== sig) {
        alertes.push({ titre: "🏦 Compte Stripe d'un salon à régulariser", corps: `${s.nom} : ${a.requirements?.disabled_reason || "pièces en retard"} (${(a.requirements?.past_due || []).length} élément(s))` });
        try { await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/app_secrets?on_conflict=key`, { method: "POST", headers: _sbHeaders(env, { Prefer: "resolution=merge-duplicates,return=minimal" }), body: JSON.stringify({ key: cleAl, value: sig, description: "Dernière alerte compte Stripe salon (anti-répétition)" }) }); } catch (_) {}
      }
    } else {
      try { await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/app_secrets?key=eq.${encodeURIComponent(cleAl)}`, { method: "DELETE", headers: _sbHeaders(env, { Prefer: "return=minimal" }) }); } catch (_) {}
    }
  }
  // 3) Filet charges directes : paiement réussi chez Stripe mais jamais validé chez nous (webhook perdu)
  try {
    const avant = new Date(Date.now() - 2 * 3600 * 1000).toISOString();
    const depuis = new Date(Date.now() - 7 * 86400 * 1000).toISOString();
    const rq = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/cartes_cadeaux?select=id,code,valeur,salon_id,stripe_account,stripe_session_id&payment_status=eq.pending&stripe_account=not.is.null&stripe_session_id=not.is.null&created_at=lt.${encodeURIComponent(avant)}&created_at=gt.${encodeURIComponent(depuis)}&limit=30`, { headers: _sbHeaders(env) });
    for (const bc of (rq.ok ? await rq.json() : [])) {
      const ss = await stripeAPI(env, `checkout/sessions/${encodeURIComponent(bc.stripe_session_id)}`, null, "GET", bc.stripe_account);
      // 28/12/2026 (7.0.16) : caisse en mode formation -> signalé une seule fois (filet : signalé ici s'il ne l'était pas), pas de notification chaque nuit
      if (ss && ss.payment_status === "paid") {
        const _sb = await lxLireEtablissement(env, bc.salon_id).catch(() => null);
        if (lxCaisseFormation(_sb)) { const _inf = { type: "bon_cadeau", objet: bc.id, compte: bc.stripe_account }; if (!(await lxPaiementRendu(env, _sb, ss, bc.stripe_account, _inf))) await lxPaiementATraiter(env, _sb, ss, _inf); continue; }
        const _rm = lxCommenceEnFormation(_sb, ss) ? await lxRemboursementsFaits(env, lxPiDe(ss), bc.stripe_account) : null; if (_rm && _rm.total > 0 && _rm.total >= (Number(ss.amount_total) || 0)) continue; // commencé en formation et déjà remboursé : plus rien à valider
      }
      if (ss && ss.payment_status === "paid") alertes.push({ titre: "🎁 Bon cadeau payé mais non validé", corps: `Bon ${bc.code} (${bc.valeur} €) payé chez Stripe mais resté « en attente » : webhook comptes connectés à vérifier.` });
    }
  } catch (_) {}
  for (const al of alertes) {
    try {
      await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/rpc/notify_admins`, { method: "POST", headers: _sbHeaders(env), body: JSON.stringify({ p_event_type: "payment_failed", p_title: al.titre, p_body: al.corps, p_url: "/admin.html#stripe", p_payload: {} }) });
    } catch (_) {}
  }
  return { alertes: alertes.length };
}

// ============================================================
// SIRET -> fiche entreprise officielle (2026-10-09)
// GET /api/siret?siret=14 chiffres — API publique « Recherche d'entreprises » (data.gouv, gratuite).
// Normalise : nom, enseigne, adresse, forme juridique (code Luxyra), NAF + métier suggéré, dirigeant,
// n° TVA intracom, état (active / fermée), date de création. Données « non diffusibles » respectées.
// ============================================================
function siretValideLuhn(s) {
  if (!/^\d{14}$/.test(s)) return false;
  let t = 0;
  for (let i = 0; i < 14; i++) { let d = Number(s[13 - i]); if (i % 2 === 1) { d *= 2; if (d > 9) d -= 9; } t += d; }
  return t % 10 === 0 || s.startsWith("356000000"); // La Poste : exception connue
}
function tvaIntraDepuisSiren(siren) { const n = Number(siren); if (!isFinite(n)) return null; const cle = (12 + 3 * (n % 97)) % 97; return "FR" + String(cle).padStart(2, "0") + siren; }
function formeLuxyra(code) {
  const c = String(code || "");
  if (c === "1000") return "micro"; // entrepreneur individuel (micro ou réel : à confirmer par le salon)
  if (c === "5498") return "eurl";
  if (c === "5720") return "sasu";
  if (c === "5710") return "sas";
  if (/^54/.test(c)) return "sarl";
  if (/^55|^56/.test(c)) return "sa";
  return c ? "autre" : "";
}
const FORMES_LIB = { "1000": "Entrepreneur individuel", "5498": "EURL", "5499": "SARL", "5710": "SAS", "5720": "SASU" };
function metierDepuisNaf(naf) {
  const n = String(naf || "").toUpperCase();
  if (n === "96.02A") return "coiffure";
  if (n === "96.02B") return "esthetique";
  if (n === "96.04Z") return "bien_etre";
  return null;
}
async function handleSiret(request, env) {
  try {
    const u = new URL(request.url);
    const siret = String(u.searchParams.get("siret") || "").replace(/\s+/g, "");
    if (!/^\d{14}$/.test(siret)) return jsonResponse({ ok: false, error: "Le SIRET doit faire 14 chiffres" }, 400);
    if (!siretValideLuhn(siret)) return jsonResponse({ ok: false, error: "Ce numéro SIRET n'est pas valide (erreur de saisie ?)" }, 400);
    const cache = caches.default;
    const cleCache = new Request(`https://cache.luxyra.internal/siret/${siret}`);
    const enCache = await cache.match(cleCache);
    if (enCache) return new Response(enCache.body, { status: 200, headers: { ...CORS_HEADERS, "Content-Type": "application/json" } });
    // 2026-10-09 : l'annuaire officiel est parfois lent ou indisponible : 1 nouvel essai, puis réponse
    // « indisponible » en 200 (ce n'est pas une panne Luxyra : plus d'alerte 5xx inutile).
    let r = null, d = null;
    for (let essai = 0; essai < 2 && !d; essai++) {
      try {
        r = await fetch(`https://recherche-entreprises.api.gouv.fr/search?q=${siret}&per_page=1&minimal=false`, { headers: { Accept: "application/json" } });
        if (r.ok) d = await r.json();
      } catch (_) {}
      if (!d && essai === 0) await new Promise((ok) => setTimeout(ok, 700));
    }
    if (!d) return jsonResponse({ ok: false, indisponible: true, error: "Service officiel momentanément indisponible, réessayez dans un instant ou remplissez à la main" }, 200);
    const e = (d.results || []).find((x) => String(x.siren) === siret.slice(0, 9)) || null;
    if (!e) return jsonResponse({ ok: false, error: "SIRET introuvable dans le répertoire officiel" }, 404);
    const etab = (e.matching_etablissements || []).find((x) => x.siret === siret) || (e.siege && e.siege.siret === siret ? e.siege : null) || e.siege || {};
    const nd = (v) => (v && !String(v).includes("NON-DIFFUSIBLE") ? v : "");
    const dir = (e.dirigeants || []).find((x) => x.type_dirigeant === "personne physique") || null;
    const enseigne = nd((etab.liste_enseignes || [])[0]) || nd(etab.nom_commercial);
    const res = {
      ok: true, siret, siren: e.siren,
      actif: etab.etat_administratif ? etab.etat_administratif === "A" : e.etat_administratif === "A",
      date_fermeture: etab.date_fermeture || e.date_fermeture || null,
      nom: nd(enseigne) || nd(e.nom_raison_sociale) || nd(e.nom_complet),
      raison_sociale: nd(e.nom_raison_sociale) || nd(e.nom_complet),
      enseigne,
      adresse: nd([etab.numero_voie, etab.indice_repetition, etab.type_voie, etab.libelle_voie].filter(Boolean).join(" "))
        || (/^\d{5}$/.test(String(etab.code_postal || "")) ? nd(String(etab.adresse || "").replace(new RegExp("\\s*" + etab.code_postal + "\\s+.*$"), "").trim()) : "") || "",
      complement: nd(etab.complement_adresse),
      cp: nd(etab.code_postal), ville: nd(etab.libelle_commune),
      latitude: nd(etab.latitude) ? Number(etab.latitude) : null, longitude: nd(etab.longitude) ? Number(etab.longitude) : null,
      forme_code: e.nature_juridique || null, forme: formeLuxyra(e.nature_juridique), forme_libelle: FORMES_LIB[e.nature_juridique] || (e.nature_juridique ? "Autre (" + e.nature_juridique + ")" : ""),
      entrepreneur_individuel: !!(e.complements && e.complements.est_entrepreneur_individuel),
      naf: etab.activite_principale || e.activite_principale || null, metier: metierDepuisNaf(etab.activite_principale || e.activite_principale),
      dirigeant_nom: dir ? nd(dir.nom) : "", dirigeant_prenom: dir ? nd(String(dir.prenoms || "").split(" ")[0]) : "",
      tva_intra: (e.tva && typeof e.tva === "object" && e.tva.numero) ? e.tva.numero : tvaIntraDepuisSiren(e.siren),
      date_creation: etab.date_creation || e.date_creation || null,
      non_diffusible: String(e.statut_diffusion || "") !== "O" || !nd(e.nom_complet),
      siege: !!etab.est_siege,
    };
    const corps = JSON.stringify(res);
    try { await cache.put(cleCache, new Response(corps, { headers: { "Content-Type": "application/json", "Cache-Control": "max-age=86400" } })); } catch (_) {}
    return new Response(corps, { status: 200, headers: { ...CORS_HEADERS, "Content-Type": "application/json" } });
  } catch (e) {
    console.error("[siret]", e?.message || e);
    return jsonResponse({ ok: false, indisponible: true, error: "Vérification impossible pour le moment, réessayez dans un instant" }, 200);
  }
}

// ============================================================
// RELANCES D'ESSAI AUTOMATIQUES (2026-10-09) — cron 08:00 UTC
// J+3 « besoin d'aide ? », J+7 « ce qu'il vous reste à configurer » (personnalisé), J-2 « fin d'essai ».
// Interrupteur : app_config.relances_essai_actives (false par défaut). Une seule fois par type et par salon
// (table salon_emails_auto) ; ouverture suivie par un pixel /api/e/o/<id>.gif.
// ============================================================
const ETAPES_LIB = {
  prestations: ["Créer vos prestations", "Paramètres → Services et forfaits"],
  horaires: ["Renseigner vos horaires", "Paramètres → Horaires"],
  equipe: ["Ajouter votre équipe", "Paramètres → Équipe"],
  clients: ["Importer ou créer vos clients", "tuile Clients (ou Paramètres → Migration depuis votre ancien logiciel)"],
  rdv: ["Placer un premier rendez-vous", "tuile Planning"],
  tickets: ["Faire un premier encaissement", "tuile Encaissement"],
  site: ["Mettre votre site en ligne (réservation 24/7)", "Paramètres → Site en ligne"],
};
function relMail(prenom, corpsHtml, idSuivi) {
  return lxMailLayout(`${corpsHtml}<p style="margin-top:24px">Alexandre<br><span style="color:#888;font-size:13px">Fondateur de Luxyra — répondez simplement à cet email</span></p>`, { idSuivi });
}
async function runRelancesEssaiJob(env) {
  const stats = { candidats: 0, envoyes: 0, ignores: 0, erreurs: 0, actif: false };
  try {
    const c = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/app_config?id=eq.1&select=config`, { headers: _sbHeaders(env) });
    const cfg = c.ok ? ((await c.json())[0] || {}).config || {} : {};
    if (cfg.relances_essai_actives !== true) return stats;
    stats.actif = true;
  } catch (_) { return stats; }
  const r = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/salons?select=id,nom,email,gerant_prenom,created_at,trial_end,is_free&status=eq.trial&is_free=eq.false`, { headers: _sbHeaders(env) });
  const salons = r.ok ? await r.json() : [];
  const suivi = await (await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/admin_suivi_salons?select=salon_id,etape`, { headers: _sbHeaders(env) })).json().catch(() => []);
  const etapeDe = {}; (Array.isArray(suivi) ? suivi : []).forEach((x) => { etapeDe[x.salon_id] = x.etape; });
  const now = Date.now();
  for (const s of salons) {
    if (!s.email) continue;
    if (["perdu", "client"].includes(etapeDe[s.id])) { stats.ignores++; continue; }
    const age = (now - new Date(s.created_at).getTime()) / 86400000;
    const reste = s.trial_end ? (new Date(s.trial_end).getTime() - now) / 86400000 : null;
    let type = null;
    if (reste !== null && reste > 0 && reste <= 2.5) type = "essai_fin";
    else if (age >= 7 && age < 12) type = "essai_j7";
    else if (age >= 3 && age < 6) type = "essai_j3";
    if (!type) continue;
    stats.candidats++;
    // Réservation (dédoublonnage) AVANT envoi : unique (salon_id, type)
    const ins = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/salon_emails_auto?on_conflict=salon_id,type`, { method: "POST", headers: _sbHeaders(env, { Prefer: "return=representation,resolution=ignore-duplicates" }), body: JSON.stringify({ salon_id: s.id, type }) });
    const rowA = ins.ok ? await ins.json() : [];
    const row = Array.isArray(rowA) ? rowA[0] : null;
    if (!row) { stats.ignores++; continue; } // déjà envoyé
    const prenom = s.gerant_prenom ? String(s.gerant_prenom).trim() : "";
    const bonjour = `<p>Bonjour${prenom ? " " + ccEsc(prenom) : ""},</p>`;
    let sujet, corps;
    if (type === "essai_j3") {
      sujet = `${s.nom} : comment se passent vos débuts sur Luxyra ?`;
      corps = bonjour + `<p>Cela fait quelques jours que vous testez Luxyra pour <b>${ccEsc(s.nom)}</b>. Je voulais simplement savoir si tout se passe bien.</p>
        <p>Si quelque chose vous bloque (prestations, planning, caisse, site), répondez à cet email ou écrivez-moi dans le chat de l'application (bouton support) : je vous aide personnellement, et rapidement.</p>
        <p>Astuce : vous pouvez importer vos clients et vos prestations depuis votre ancien logiciel (Paramètres → Migration).</p>`;
    } else if (type === "essai_j7") {
      let manque = [];
      try {
        const e = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/rpc/salon_demarrage_etapes`, { method: "POST", headers: _sbHeaders(env), body: JSON.stringify({ p_salon: s.id }) });
        const et = e.ok ? await e.json() : {};
        Object.keys(ETAPES_LIB).forEach((k) => { const v = et[k]; if (v === false || v === 0) manque.push(ETAPES_LIB[k]); });
      } catch (_) {}
      sujet = manque.length ? `${s.nom} : ${manque.length} étape${manque.length > 1 ? "s" : ""} pour profiter pleinement de Luxyra` : `${s.nom} : une semaine sur Luxyra`;
      corps = bonjour + (manque.length
        ? `<p>Vous êtes à mi-parcours de votre essai. Voici ce qu'il vous reste pour que Luxyra travaille vraiment pour vous :</p><ul>${manque.map((m) => `<li><b>${m[0]}</b> — ${m[1]}</li>`).join("")}</ul><p>Pendant l'essai, les fonctions Pro sont ouvertes (site, réservation en ligne) : c'est le moment de les essayer. Les paiements en ligne s'ouvrent à la mise en service de votre caisse, les SMS à l'abonnement Pro.</p>`
        : `<p>Bravo, votre salon est déjà bien configuré sur Luxyra ! Pendant l'essai, les fonctions Pro sont ouvertes : réservation en ligne 24/7, site vitrine. N'hésitez pas à les tester. Les paiements en ligne s'ouvrent à la mise en service de votre caisse, les SMS à l'abonnement Pro.</p>`)
        + `<p>Une question ? Répondez simplement à cet email.</p>`;
    } else {
      const fin = new Date(s.trial_end).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
      sujet = `${s.nom} : votre essai Luxyra se termine ${fin}`;
      corps = bonjour + `<p>Votre essai gratuit de Luxyra se termine <b>${fin}</b>. Pour continuer sans interruption et garder toutes vos données (clients, rendez-vous, caisse), choisissez votre forfait dans <b>Paramètres → S'abonner</b>.</p>
        <p>Les 100 premiers salons au forfait Pro bénéficient du tarif Fondateur (14,99 €/mois au lieu de 24,99 €), garanti tant que l'abonnement reste actif.</p>
        <p>Un doute, une question sur le choix du forfait ? Répondez à cet email, je vous conseille volontiers.</p>`;
    }
    try {
      const res = await brevoSendEmail(env, { to: s.email, toName: s.nom, senderName: "Alexandre de Luxyra", senderEmail: "contact@luxyra.fr", replyTo: "support@luxyra.fr", subject: sujet, htmlContent: relMail(prenom, corps, row.id) });
      if (res && (res.messageId || res.messageIds)) {
        stats.envoyes++;
        await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/salon_emails_auto?id=eq.${row.id}`, { method: "PATCH", headers: _sbHeaders(env, { Prefer: "return=minimal" }), body: JSON.stringify({ sujet }) });
      } else {
        stats.erreurs++;
        await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/salon_emails_auto?id=eq.${row.id}`, { method: "DELETE", headers: _sbHeaders(env) }); // réessai demain
      }
    } catch (e) { stats.erreurs++; await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/salon_emails_auto?id=eq.${row.id}`, { method: "DELETE", headers: _sbHeaders(env) }).catch(() => {}); }
  }
  return stats;
}
// 2026-10-10 : rappel UNIQUE de signature de l'attestation de conformité de la caisse (volet 2, modèle BOI-LETTRE-000242).
// Interrupteur app_config.relance_attestation_active (false par défaut). Un seul email par établissement et par version
// majeure (salon_emails_auto type « attestation_v<majeure> »), UNIQUEMENT pour un abonnement payé (status active), au moins
// 1 jour après le début de l'abonnement (abonne_depuis), s'il a déjà encaissé et n'a pas signé.
async function runAttestationRelanceJob(env) {
  const stats = { actif: false, candidats: 0, envoyes: 0, erreurs: 0 };
  try {
    const c = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/app_config?id=eq.1&select=config`, { headers: _sbHeaders(env) });
    const cfg = c.ok ? ((await c.json())[0] || {}).config || {} : {};
    if (cfg.relance_attestation_active !== true) return stats;
    stats.actif = true;
  } catch (_) { return stats; }
  const er = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/nf525_attestation_editeur?select=id,version_majeure&order=id.desc&limit=1`, { headers: _sbHeaders(env) });
  const ed = er.ok ? (await er.json())[0] : null;
  if (!ed) return stats;
  const type = "attestation_v" + ed.version_majeure;
  // Non concernés : franchise de TVA (art. 293 B, taux 0) et établissements hors de France
  const sr = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/salons?select=id,nom,email,gerant_prenom,abonne_depuis,config_json&status=eq.active&taux_tva=gt.0`, { headers: _sbHeaders(env) });
  const salons = sr.ok ? await sr.json() : [];
  const ar = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/nf525_attestations?select=salon_id&version_majeure=eq.${encodeURIComponent(ed.version_majeure)}`, { headers: _sbHeaders(env) });
  const signes = new Set((ar.ok ? await ar.json() : []).map((x) => x.salon_id));
  // 05/11/2026 (7.0.0) : établissements ayant déjà signé une version antérieure -> e-mail « mise à jour de version »
  const pr = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/nf525_attestations?select=salon_id,version_majeure&version_majeure=neq.${encodeURIComponent(ed.version_majeure)}`, { headers: _sbHeaders(env) });
  const anciens = new Map((pr.ok ? await pr.json() : []).map((x) => [x.salon_id, x.version_majeure]));
  const hier = Date.now() - 86400000;
  for (const s of salons) {
    if (!s.email || signes.has(s.id)) continue;
    try { let cj = s.config_json; if (typeof cj === "string") cj = JSON.parse(cj); if (cj && cj.pays && !/^\s*france\s*$/i.test(String(cj.pays))) continue; } catch (_) {}
    if (s.abonne_depuis && new Date(s.abonne_depuis).getTime() > hier) continue; // laisser 1 jour après le paiement
    const tr = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/tickets?select=date_ticket&salon_id=eq.${s.id}&order=date_ticket.asc&limit=1`, { headers: _sbHeaders(env) });
    const t = tr.ok ? (await tr.json())[0] : null;
    if (!t || !t.date_ticket) continue;
    stats.candidats++;
    const ins = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/salon_emails_auto?on_conflict=salon_id,type`, { method: "POST", headers: _sbHeaders(env, { Prefer: "return=representation,resolution=ignore-duplicates" }), body: JSON.stringify({ salon_id: s.id, type }) });
    const rowA = ins.ok ? await ins.json() : [];
    const row = Array.isArray(rowA) ? rowA[0] : null;
    if (!row) continue; // déjà envoyé une fois : jamais de second email
    const prenom = s.gerant_prenom ? String(s.gerant_prenom).trim() : "";
    const vAnc = anciens.get(s.id);
    const majV = vAnc != null;
    const sujet = majV ? `${s.nom} : mise à jour de votre attestation de caisse (version ${ed.version_majeure})` : `${s.nom} : votre attestation de conformité de caisse à signer`;
    const intro = majV
      ? `<p>Luxyra est passé en <b>version ${ccEsc(String(ed.version_majeure))}</b> : il s'agit d'une version majeure (renforcement des protections de la caisse). La loi demande une <b>nouvelle attestation</b> pour chaque version majeure. Votre attestation version ${ccEsc(String(vAnc))} reste archivée et consultable dans l'application ; il reste à signer la mise à jour pour <b>${ccEsc(s.nom)}</b>.</p>`
      : `<p>Merci pour votre confiance. Il reste une petite formalité légale pour que <b>${ccEsc(s.nom)}</b> soit parfaitement en règle : <b>signer l'attestation de conformité de votre caisse</b>.</p>`;
    const corps = `<p>Bonjour${prenom ? " " + ccEsc(prenom) : ""},</p>
      ${intro}
      <h3 style="font-family:Georgia,serif;font-weight:400;font-size:17px;color:#b8922e;margin:22px 0 6px">Pourquoi ?</h3>
      <p style="margin-top:0">Depuis 2018, tout professionnel assujetti à la TVA qui encaisse des particuliers doit utiliser une caisse sécurisée et pouvoir le <b>prouver en cas de contrôle fiscal</b> (article 286, I, 3° bis du code général des impôts). Sans justificatif, l'amende est de <b>7 500 € par caisse</b> (article 1770 duodecies du même code).</p>
      <p>Ce justificatif est l'<b>attestation individuelle</b>, établie selon le <b>modèle officiel de l'administration fiscale</b> (BOI-LETTRE-000242). Elle comporte deux volets :</p>
      <ul style="padding-left:20px;margin:6px 0 0">
        <li><b>Volet 1 — l'éditeur</b> : Luxyra atteste que le logiciel respecte les conditions d'inaltérabilité, de sécurisation, de conservation et d'archivage. <span style="color:#3a7d44">Déjà signé ✔</span></li>
        <li><b>Volet 2 — votre établissement</b> : vous indiquez depuis quand vous utilisez la caisse. <b>Sans lui, l'attestation n'a pas de valeur.</b></li>
      </ul>
      <h3 style="font-family:Georgia,serif;font-weight:400;font-size:17px;color:#b8922e;margin:22px 0 6px">Comment ? (1 minute)</h3>
      <ol style="padding-left:20px;margin:6px 0 0">
        <li>Ouvrez l'application Luxyra : le bandeau vert <b>« Attestation de conformité de votre caisse à signer »</b> s'affiche sur l'accueil (ou <b>Paramètres → Caisse → Conformité de la caisse → Mon attestation</b>).</li>
        <li>Vérifiez les informations, <b>déjà pré-remplies</b> (représentant légal, dates, ville).</li>
        <li>Saisissez votre mot de passe Luxyra, cochez la case et touchez <b>« Signer électroniquement »</b>. La signature électronique a la même valeur qu'une signature manuscrite (code civil, art. 1366-1367).</li>
        <li>Téléchargez le PDF et <b>conservez-le avec vos pièces comptables</b> pendant toute la durée d'utilisation puis 6 ans (art. L102 B du livre des procédures fiscales).</li>
      </ol>
      ${lxMailBouton("Ouvrir Luxyra et signer", "https://luxyra.fr/app")}
      <p style="font-size:13px;color:#666">Vous préférez le papier ? Le bouton « Imprimer pour signer à la main » est aussi proposé. Une question : répondez simplement à cet email.</p>
      <p style="font-size:12px;color:#999">Ceci est un rappel unique : vous ne recevrez pas d'autre email à ce sujet.</p>`;
    try {
      const res = await brevoSendEmail(env, { to: s.email, toName: s.nom, senderName: "Alexandre de Luxyra", senderEmail: "contact@luxyra.fr", replyTo: "support@luxyra.fr", subject: sujet, htmlContent: relMail(prenom, corps, row.id) });
      if (res && (res.messageId || res.messageIds)) {
        stats.envoyes++;
        await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/salon_emails_auto?id=eq.${row.id}`, { method: "PATCH", headers: _sbHeaders(env, { Prefer: "return=minimal" }), body: JSON.stringify({ sujet }) });
      } else {
        stats.erreurs++;
        await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/salon_emails_auto?id=eq.${row.id}`, { method: "DELETE", headers: _sbHeaders(env) });
      }
    } catch (e) { stats.erreurs++; await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/salon_emails_auto?id=eq.${row.id}`, { method: "DELETE", headers: _sbHeaders(env) }).catch(() => {}); }
  }
  return stats;
}
// GET /api/e/o/<uuid>.gif — ouverture d'un email automatique
const PIXEL_GIF = Uint8Array.from(atob("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7"), (c) => c.charCodeAt(0));
async function handlePixelOuverture(request, env, url) {
  const m = null; // 02/11/2026 : plus aucune ouverture enregistrée (pixel retiré des e-mails ; anciens e-mails : image renvoyée seule)
  if (m) {
    try { await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/salon_emails_auto?id=eq.${m[1]}&ouvert_le=is.null`, { method: "PATCH", headers: _sbHeaders(env, { Prefer: "return=minimal" }), body: JSON.stringify({ ouvert_le: new Date().toISOString() }) }); } catch (_) {}
  }
  return new Response(PIXEL_GIF, { status: 200, headers: { "Content-Type": "image/gif", "Cache-Control": "no-store, max-age=0" } });
}

// ============================================================
// FIX 2026-05-13 : Export NF525 (conservation 6 ans, audit fiscal)
// ============================================================
// Permet au salon de télécharger un archive JSON signé contenant :
// - Tous les tickets NF525 (table tickets, SHA-256 chaîné)
// - Toutes les clôtures Z (table clotures, SHA-256)
// - Vérification automatique de l'intégrité de la chaîne
// - Métadonnées salon (nom, SIRET, période)
// Format : JSON pur exploitable Excel/comptable
// Version du logiciel en service (aligner sur LX_VERSION d'app.html à chaque version)
const LX_VERSION_LOGICIEL = "7.0.0"; // 05/11/2026 : version majeure 7.0.0
async function handleExportNF525(request, env) {
  try {
    const { salon_id, date_from, date_to, jwt } = await request.json();
    if (!salon_id) return jsonResponse({ error: "salon_id requis" }, 400);

    // Auth simple : on accepte le service_role OU un JWT de propriétaire du salon
    // Ici on valide via Supabase REST avec service_role + filter salon_id
    const sbUrl = CONFIG.SUPABASE_URL;
    const sbKey = env.SUPABASE_SERVICE_KEY;
    if (!sbKey) return jsonResponse({ error: "Service unavailable" }, 503);

    // 1. Métadonnées salon
    const salonRes = await fetch(`${sbUrl}/rest/v1/salons?id=eq.${encodeURIComponent(salon_id)}&select=id,nom,siret,adresse,cp,ville`, {
      headers: { apikey: sbKey, Authorization: `Bearer ${sbKey}` }
    });
    const salonRows = await salonRes.json();
    if (!Array.isArray(salonRows) || !salonRows[0]) return jsonResponse({ error: "Salon introuvable" }, 404);
    const salon = salonRows[0];

    // 2026-10-31 : export COMPLET, sans plafond. Lecture par pages de 1000 lignes (limite de l'API) jusqu'à la dernière ;
    // une page en erreur = export refusé (jamais de fichier incomplet présenté comme complet).
    const lxToutLire = async (baseUrl) => {
      const out = []; const PAGE = 1000;
      for (let debut = 0; ; debut += PAGE) {
        const r = await fetch(`${baseUrl}&limit=${PAGE}&offset=${debut}`, { headers: { apikey: sbKey, Authorization: `Bearer ${sbKey}` } });
        if (!r.ok) throw new Error("lecture incomplète (" + r.status + ")");
        const rows = await r.json();
        if (!Array.isArray(rows)) throw new Error("réponse inattendue");
        out.push(...rows);
        if (rows.length < PAGE) break;
        if (debut > 5000000) throw new Error("volume anormal");
      }
      return out;
    };

    // 2. Tickets (filtre période si fournie)
    let tkUrl = `${sbUrl}/rest/v1/tickets?salon_id=eq.${encodeURIComponent(salon_id)}&order=num.asc,id.asc`;
    if (date_from) tkUrl += `&date_ticket=gte.${date_from}`;
    if (date_to) tkUrl += `&date_ticket=lte.${date_to}`;
    const tickets = await lxToutLire(tkUrl);

    // 3. Clôtures
    let clUrl = `${sbUrl}/rest/v1/clotures?salon_id=eq.${encodeURIComponent(salon_id)}&order=num.asc,id.asc`;
    if (date_from) clUrl += `&date_cloture=gte.${date_from}`;
    if (date_to) clUrl += `&date_cloture=lte.${date_to}`;
    const clotures = await lxToutLire(clUrl);

    // 4. Vérification intégrité chaîne
    let chainBreaks = 0;
    let lastHash = "";
    let numGaps = 0, prevNum = null;
    for (const tk of (tickets || [])) {
      if (tk.hash_prev && tk.hash_prev !== lastHash && lastHash !== "") chainBreaks++;
      lastHash = tk.hash || "";
      if (prevNum !== null && Number(tk.num) !== prevNum + 1) numGaps++;
      prevNum = Number(tk.num);
    }
    const nbTest = tickets.filter(t => t.mode_caisse === "test").length;
    // Version du logiciel : la plus récente inscrite dans les tickets exportés (raw_data.lxVersion), sinon la version en service.
    const lxVer = (v) => String(v || "").split(".").map(n => parseInt(n, 10) || 0);
    const lxVerSup = (a, b) => { const x = lxVer(a), y = lxVer(b); for (let i = 0; i < 3; i++) { if ((x[i]||0) !== (y[i]||0)) return (x[i]||0) > (y[i]||0); } return false; };
    let versionLogiciel = LX_VERSION_LOGICIEL;
    for (const t of tickets) { const v = t.raw_data && t.raw_data.lxVersion; if (v && /^\d+\.\d+\.\d+$/.test(v) && lxVerSup(v, versionLogiciel)) versionLogiciel = v; }

    // 05/11/2026 (audit NF525, BOI § 230) : notice explicative en français jointe à l'export
    let noticeFr = null;
    try {
      const nr = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/rpc/nf525_notice_archive_texte`, { method: "POST", headers: { "apikey": sbKey, "Authorization": "Bearer " + sbKey, "Content-Type": "application/json" }, body: "{}" });
      if (nr.ok) noticeFr = await nr.json();
    } catch (_eNo) {}
    // 05/11/2026 (contre-audit 6.8.8) : un export de contrôle ne part JAMAIS sans sa notice (BOI § 230) — nouvel essai, puis refus explicite.
    if (!noticeFr || String(noticeFr).length < 200) {
      try {
        const nr2 = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/rpc/nf525_notice_archive_texte`, { method: "POST", headers: { "apikey": sbKey, "Authorization": "Bearer " + sbKey, "Content-Type": "application/json" }, body: "{}" });
        if (nr2.ok) noticeFr = await nr2.json();
      } catch (_eNo2) {}
    }
    if (!noticeFr || String(noticeFr).length < 200) {
      return jsonResponse({ error: "Notice explicative indisponible : l'export de contrôle n'a pas été produit. Réessayez dans un instant.", code: "LX_NOTICE_INDISPONIBLE" }, 503);
    }
    // 05/11/2026 (7.0.0, contre-audit) : toutes les attestations signées de l'établissement (volets 1 et 2, toutes versions)
    let attestations = [];
    try {
      const hd = { apikey: sbKey, Authorization: `Bearer ${sbKey}` };
      const ra = await fetch(`${sbUrl}/rest/v1/nf525_attestations?salon_id=eq.${encodeURIComponent(salon_id)}&select=version_majeure,version_logiciel,representant,qualite,date_acquisition,date_debut_utilisation,ville_signature,texte,texte_sha256,methode,signe_le&order=signe_le.asc`, { headers: hd });
      const la = ra.ok ? await ra.json() : [];
      const re = await fetch(`${sbUrl}/rest/v1/nf525_attestation_editeur?select=version_majeure,mise_sur_marche,signataire,texte,texte_sha256,signe_le&order=version_majeure.asc`, { headers: hd });
      const le = re.ok ? await re.json() : [];
      attestations = (Array.isArray(la) ? la : []).map((a) => ({ version_majeure: a.version_majeure, volet2: a, volet1: (Array.isArray(le) ? le : []).find((e) => String(e.version_majeure) === String(a.version_majeure)) || null }));
    } catch (_eAtt) {}
    const exportData = {
      norme: "NF525",
      notice: noticeFr,
      attestations,
      version_logiciel: "Luxyra " + versionLogiciel,
      export_timestamp: new Date().toISOString(),
      salon: {
        id: salon.id,
        nom: salon.nom,
        siret: salon.siret,
        adresse: `${salon.adresse || ""}, ${salon.cp || ""} ${salon.ville || ""}`.trim()
      },
      periode: {
        date_from: date_from || (tickets[0]?.date_ticket || null),
        date_to: date_to || (tickets[tickets.length-1]?.date_ticket || null)
      },
      verification: {
        tickets_total: tickets.length,
        tickets_sha256: tickets.filter(t => t.hash_algo === "SHA-256").length,
        clotures_total: clotures.length,
        clotures_sha256: clotures.filter(c => c.hash_algo === "SHA-256").length,
        chaine_integre: chainBreaks === 0,
        chain_breaks: chainBreaks,
        numerotation_continue: numGaps === 0,
        numerotation_sauts: numGaps,
        export_complet: true,
        tickets_caisse_reelle: tickets.length - nbTest,
        tickets_mode_test: nbTest,
        note_mode_test: nbTest ? "Les tickets mode_caisse = \"test\" datent de la période d'essai : sans valeur fiscale. Ils restent dans l'export car ils font partie de la même chaîne d'empreintes." : undefined
      },
      tickets: tickets,
      clotures: clotures
    };

    // Réponse JSON téléchargeable
    return new Response(JSON.stringify(exportData, null, 2), {
      status: 200,
      headers: {
        ...CORS_HEADERS,
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="luxyra-nf525-${salon.siret || salon_id}-${new Date().toISOString().slice(0,10)}.json"`
      }
    });
  } catch (e) {
    console.error("export-nf525 error:", e);
    return jsonResponse({ error: "Export impossible : la lecture des tickets n'a pas pu aller jusqu'au bout. Réessayez dans un instant." }, 500);
  }
}

// ============================================================
// FIX 2026-05-12 : EMPREINTE bancaire Path A Connect
// ============================================================
// Après Stripe Checkout (capture_method=manual + transfer_data), le client
// est de retour sur site.html. Cet endpoint fetch la session pour obtenir
// le payment_intent_id et le stocker dans rdv_online.empreinte_payment_intent_id.
// Ensuite, les edge functions existantes rdv-empreinte-capture / rdv-empreinte-release
// peuvent capturer ou libérer le PI normalement (le destination charge est déjà
// configuré sur le PI, donc le transfert au salon se fait automatiquement à la capture).
async function handleEmpreinteFinalize(request, env) {
  try {
    const { session_id, rdv_id } = await readJsonBody(request);
    if (!session_id || !rdv_id) return jsonResponse({ error: "session_id et rdv_id requis" }, 400);

    // 1) Fetch Stripe session — source of truth (compte du salon d'abord : charges directes)
    let _comptesE = [];
    try {
      const _q = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/rdv_online?select=salon_id,stripe_account&id=eq.${encodeURIComponent(rdv_id)}&limit=1`, { headers: _sbHeaders(env) });
      const _qa = _q.ok ? await _q.json() : [];
      if (_qa && _qa[0]) { _comptesE.push(_qa[0].stripe_account); const _sl = await supabaseGet(env, _qa[0].salon_id); if (_sl) _comptesE.push(_sl.stripe_connect_id); }
    } catch (_) {}
    const { session, compte: _compteE } = await lxSessionOu(env, session_id, _comptesE);
    if (!session || session.error) return jsonResponse({ error: "Session Stripe introuvable" }, 404);
    // Pour empreinte (manual capture), payment_status="paid" = client a autorisé (PI en requires_capture)
    if (session.payment_status !== "paid") return jsonResponse({ error: "Autorisation non confirmée: " + session.payment_status }, 402);
    // SECURITE 2026-10-08 : la session doit porter CE rdv, etre une empreinte, et du meme salon.
    if (!session.metadata || String(session.metadata.rdv_id || "") !== String(rdv_id) || session.metadata.subtype !== "empreinte") {
      return jsonResponse({ error: "Session non liée à ce rendez-vous" }, 403);
    }
    const piId = session.payment_intent;
    if (!piId) return jsonResponse({ error: "PaymentIntent introuvable dans la session" }, 500);
    {
      // FIX 2026-10-08 : la colonne s'appelle payment_intent_id (empreinte_payment_intent_id n'existe pas :
      // la finalisation échouait -> empreinte jamais enregistrée, RDV resté en attente de paiement).
      const _r = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/rdv_online?select=id,salon_id,status,payment_intent_id&id=eq.${encodeURIComponent(rdv_id)}&limit=1`, { headers: _sbHeaders(env) });
      const _a = _r.ok ? await _r.json() : [];
      const _rdv = Array.isArray(_a) ? _a[0] : null;
      if (!_rdv) return jsonResponse({ error: "RDV introuvable" }, 404);
      if (String(session.metadata.salon_id || "") !== String(_rdv.salon_id)) return jsonResponse({ error: "Session non liée à ce salon" }, 403);
      if (_rdv.payment_intent_id) {
        if (String(_rdv.payment_intent_id) === String(piId)) return jsonResponse({ ok: true, payment_intent_id: piId, deja: true });
        if (!lxCaisseFormation(await lxLireEtablissement(env, _rdv.salon_id))) return jsonResponse({ error: "Empreinte déjà enregistrée pour ce rendez-vous" }, 409);
      }
      // 28/12/2026 (7.0.16) : prise en formation et annulée chez Stripe -> jamais enregistrée ; caisse en mode formation -> non enregistrée (donc jamais
      // prélevée) et signalée, quel que soit l'état du rendez-vous
      const _infE = { type: "empreinte", empreinte: true, objet: _rdv.id, compte: _compteE };
      const _rdE = await lxPaiementRendu(env, _rdv.salon_id, session, _compteE, _infE); if (_rdE) return _rdE;
      const _sfE = await lxLireEtablissement(env, _rdv.salon_id);
      if (lxCaisseFormation(_sfE)) return await lxPaiementATraiter(env, _sfE, session, _infE);
      if (_rdv.status && _rdv.status !== "pending_payment") return jsonResponse({ error: "Rendez-vous déjà traité" }, 409);
      var _empSalonId = _rdv.salon_id;
    }
    // Statut final = réglage du salon (confirmation automatique ou validation manuelle)
    let _empStatus = "confirmed";
    try {
      const _c = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/site_config?select=confirmation_auto&salon_id=eq.${encodeURIComponent(_empSalonId)}&limit=1`, { headers: _sbHeaders(env) });
      const _ca = _c.ok ? await _c.json() : [];
      if (Array.isArray(_ca) && _ca[0] && typeof _ca[0].confirmation_auto === "boolean") _empStatus = _ca[0].confirmation_auto ? "confirmed" : "pending";
    } catch (_) {}

    // 2) Update rdv_online avec le PI ID + statut empreinte
    const sbUrl = CONFIG.SUPABASE_URL;
    const upRes = await fetch(`${sbUrl}/rest/v1/rdv_online?id=eq.${encodeURIComponent(rdv_id)}`, {
      method: "PATCH",
      headers: { ..._sbHeaders(env), "Prefer": "return=minimal" },
      // "held" = valeur attendue par rdv-empreinte-capture / -release et par le cron (avant : "authorized")
      body: JSON.stringify({
        status: _empStatus,
        payment_intent_id: piId,
        stripe_account: _compteE || null,
        empreinte_status: "held",
        empreinte_held_at: new Date().toISOString(),
        empreinte_amount: (Number(session.amount_total) || 0) / 100 || undefined
      })
    });
    if (!upRes.ok) {
      const errTxt = await upRes.text();
      console.error("empreinte-finalize UPDATE failed:", errTxt);
      return jsonResponse({ error: "Update rdv_online échoué: " + errTxt }, 500);
    }
    return jsonResponse({ ok: true, payment_intent_id: piId });
  } catch (e) {
    console.error("empreinte-finalize error:", e);
    { try { await reportWorkerError(env, "worker:api", e, { route: 'Finalize error' }, "error"); } catch (_) {} return jsonResponse({ error: "Erreur interne, réessayez dans un instant." }, 500); }
  }
}

// ============================================================
// FIX 2026-05-12 : RDV SUR MESURE — Path A Connect
// ============================================================
// AVANT : proposal.html chargeait via Charges API (path B) → $$ chez Luxyra.
// Problème comptable : Luxyra encaissait pour le salon, virement manuel ensuite.
//
// MAINTENANT : Checkout Session avec transfer_data → 100% direct au salon.
//
// Flow :
// 1. POST /api/rdv-demande/connect-pay { token }
//    → Worker crée Checkout Session avec transfer_data[destination]=connect_id
//    → returns Stripe URL
// 2. Stripe redirige vers proposal.html?t=<token>&paid=success&session_id={CHECKOUT_SESSION_ID}
// 3. POST /api/rdv-demande/finalize { token, session_id }
//    → Worker vérifie Stripe payment_status="paid" + metadata.proposal_token
//    → INSERT rdv_online status=pending_payment, UPDATE confirmed (mirror regular flow)
//    → UPDATE rdv_demandes status=confirmed + rdv_online_id
// ============================================================

async function handleRdvDemandeConnectPay(request, env) {
  try {
    const { token, option_id, exec_retract } = await readJsonBody(request);
    if (!token) return jsonResponse({ error: "token requis" }, 400);
    // 2026-10-30 : proposition à plusieurs options -> acompte de l'OPTION choisie (montant relu en base)
    // 03/11/2026 (L221-25) : case « exécution avant la fin du délai de rétractation » cochée -> transmise au paiement
    if (option_id) return await lxSmConnectPay(env, String(token), String(option_id), exec_retract === true);

    // Récupère la demande via service_role
    const sbUrl = CONFIG.SUPABASE_URL;
    const dRes = await fetch(`${sbUrl}/rest/v1/rdv_demandes?proposal_token=eq.${encodeURIComponent(token)}&select=*&limit=1`, {
      headers: _sbHeaders(env)
    });
    const dRows = await dRes.json();
    if (!Array.isArray(dRows) || !dRows[0]) return jsonResponse({ error: "Proposition introuvable" }, 404);
    const demande = dRows[0];

    if (Number(demande.proposal_version) === 2) return jsonResponse({ error: "Le paiement de cette proposition n'est pas disponible depuis cette page. Aucun paiement n'a été effectué : rechargez la page dans quelques instants ou contactez l'établissement." }, 409); // 2026-10-30 (texte exact aussi pendant un retour arrière : ancienne page, 1 option)
    if (demande.status === "confirmed") return jsonResponse({ error: "Cette proposition est déjà confirmée." }, 409);
    if (demande.status === "pending") return jsonResponse({ error: "L'établissement prépare une nouvelle proposition : vous allez la recevoir. Aucun paiement n'a été effectué." }, 409); // 2026-10-14
    if (["refused", "cancelled_by_salon", "expired"].includes(demande.status)) {
      return jsonResponse({ error: "Cette proposition n'est plus active." }, 409);
    }
    // 28/12/2026 (7.0.16) : caisse en mode formation -> pas de paiement en ligne (avant toute écriture)
    const salon = await supabaseGet(env, demande.salon_id);
    if (lxCaisseFormation(salon)) return lxRefusPaiementFerme();
    if (demande.proposal_expires_at && new Date(demande.proposal_expires_at) < new Date()) {
      return jsonResponse({ error: "Cette proposition a expiré." }, 410);
    }
    if (demande.status !== "proposed") return jsonResponse({ error: "État inattendu: " + demande.status }, 409);

    // 2026-10-15 : réservation en ligne désactivée par l'établissement -> personne ne peut réserver en ligne
    try {
      const scR = await fetch(`${sbUrl}/rest/v1/site_config?salon_id=eq.${demande.salon_id}&select=site_actif,reservation_active&limit=1`, { headers: _sbHeaders(env) });
      const scRows = scR.ok ? await scR.json() : [];
      const sc = Array.isArray(scRows) ? scRows[0] : null;
      if (sc && (sc.site_actif === false || sc.reservation_active !== true)) {
        return jsonResponse({ error: "Cet établissement n'accepte pas de réservation en ligne pour le moment. Aucun paiement n'a été effectué." }, 409);
      }
    } catch (_) { /* vérification indisponible : la base refusera de toute façon les nouvelles demandes */ }

    const pd = demande.proposed_data || {};
    const acompte = Number(pd.acompte_montant) || 0;
    if (acompte <= 0) return jsonResponse({ error: "Aucun acompte à régler." }, 400);
    // 2026-10-10 : le créneau proposé est-il toujours libre ? (une proposition ne bloque pas le planning)
    try {
      const cr = await fetch(`${sbUrl}/rest/v1/rpc/lx_creneau_libre`, { method: "POST", headers: _sbHeaders(env), body: JSON.stringify({ p_salon: demande.salon_id, p_collab: pd.collaborateur_id ? Number(pd.collaborateur_id) : null, p_date: pd.date, p_heure: pd.heure, p_duree: Number(pd.duree_minutes) || 30 }) });
      if (cr.ok && (await cr.json()) === false) {
        await fetch(`${sbUrl}/rest/v1/rdv_demandes?id=eq.${demande.id}`, { method: "PATCH", headers: _sbHeaders(env, { Prefer: "return=minimal" }), body: JSON.stringify({ refuse_reason: "Créneau pris entre-temps (vérifié avant paiement)" }) });
        return jsonResponse({ error: "Ce créneau vient d'être pris entre-temps. Le salon a été prévenu et va vous proposer un autre horaire. Aucun paiement n'a été effectué.", creneau_pris: true }, 409);
      }
    } catch (_) { /* en cas d'erreur de vérification, on ne bloque pas */ }

    if (!salon?.stripe_connect_id) return jsonResponse({ error: "Le salon n'a pas configuré ses paiements en ligne" }, 400);

    // Vérifie que Connect peut encaisser
    const account = await stripeAPI(env, `accounts/${salon.stripe_connect_id}`, null, "GET");
    if (account?.error?.type === "upstream_non_json") { console.error("connect stripe accounts non-JSON:", account.error.http_status, account.error.raw); return jsonResponse({ error: "Service de paiement momentanément indisponible, merci de réessayer." }, 502); }
    if (!account?.charges_enabled) return jsonResponse({ error: "Le compte de paiement du salon n'est pas encore actif" }, 400);

    // Description (max 80 chars produit)
    const items = Array.isArray(pd.items) ? pd.items : [];
    const itemsLabel = items.map(it => it.nom).join(", ");
    const description = ("Acompte RDV " + (pd.date || "") + " " + (pd.heure || "") + " — " + itemsLabel).slice(0, 200);

    const customerEmail = demande.client_email || "";
    const customerName = ((demande.client_prenom || "") + " " + (demande.client_nom || "")).trim();

    const successUrl = `https://luxyra.fr/proposal.html?t=${encodeURIComponent(token)}&paid=success&session_id={CHECKOUT_SESSION_ID}`;
    const cancelUrl = `https://luxyra.fr/proposal.html?t=${encodeURIComponent(token)}&paid=cancel`;

    // Checkout Session avec transfer_data → 100% au salon, 0% à Luxyra
    const session = await stripeAPI(env, "checkout/sessions", lxBrandingSalon({
      mode: "payment",
      "line_items[0][price_data][currency]": "eur",
      "line_items[0][price_data][product_data][name]": description.slice(0, 80),
      "line_items[0][price_data][unit_amount]": String(Math.round(acompte * 100)),
      "line_items[0][quantity]": "1",
      customer_email: customerEmail,
      success_url: successUrl,
      cancel_url: cancelUrl,
      "metadata[type]": "rdv_demande_acompte",
      "metadata[salon_id]": demande.salon_id,
      "metadata[proposal_token]": token,
      "metadata[demande_id]": demande.id,
      "metadata[customer_name]": customerName,
      "payment_intent_data[description]": description,
      ...(await lxChargesDirectes(env) ? {} : { "payment_intent_data[transfer_data][destination]": salon.stripe_connect_id })
    }, salon), "POST", (await lxChargesDirectes(env)) ? salon.stripe_connect_id : null);

    if (!session?.url) { try { await reportWorkerError(env, "worker:api", new Error('Erreur Stripe'), { reponse: JSON.stringify(session).slice(0, 500) }, "error"); } catch (_) {} return jsonResponse({ error: "Paiement momentanément indisponible, merci de réessayer." }, 500); }
    return jsonResponse({ url: session.url, session_id: session.id });
  } catch (e) {
    console.error("connect-pay error:", e);
    { try { await reportWorkerError(env, "worker:api", e, { route: 'Connect-pay error' }, "error"); } catch (_) {} return jsonResponse({ error: "Erreur interne, réessayez dans un instant." }, 500); }
  }
}

async function handleRdvDemandeFinalize(request, env, opts) {
  try {
    const { token, session_id } = await readJsonBody(request);
    if (!token || !session_id) return jsonResponse({ error: "token et session_id requis" }, 400);

    // 1) Vérifie le paiement Stripe (single source of truth) — compte du salon d'abord
    let _comptesD = [];
    try {
      const _q = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/rdv_demandes?select=salon_id&proposal_token=eq.${encodeURIComponent(token)}&limit=1`, { headers: _sbHeaders(env) });
      const _qa = _q.ok ? await _q.json() : [];
      if (_qa && _qa[0]) { const _sl = await supabaseGet(env, _qa[0].salon_id); if (_sl) _comptesD.push(_sl.stripe_connect_id); }
    } catch (_) {}
    if (opts && opts.compte) _comptesD.unshift(opts.compte); // 2026-10-30 : webhook « comptes connectés » (lien remplacé par une nouvelle proposition)
    const { session, compte: _compteD } = await lxSessionOu(env, session_id, _comptesD);
    if (!session || session.error) return jsonResponse({ error: "Session Stripe introuvable" }, 404);
    if (session.payment_status !== "paid") return jsonResponse({ error: "Paiement non confirmé: " + session.payment_status }, 402);
    // Anti-tampering : le token doit matcher la metadata Stripe
    if (session.metadata?.proposal_token !== token) return jsonResponse({ error: "Token mismatch (anti-tampering)" }, 403);
    // 2026-10-30 : paiement de l'acompte d'une OPTION (proposition à plusieurs options) -> finalisation transactionnelle en base
    if (session.metadata?.option_id) return await lxSmFinaliser(env, String(token), session, _compteD);

    const sbUrl = CONFIG.SUPABASE_URL;

    // 2) Récupère la demande
    const dRes = await fetch(`${sbUrl}/rest/v1/rdv_demandes?proposal_token=eq.${encodeURIComponent(token)}&select=*&limit=1`, {
      headers: _sbHeaders(env)
    });
    const dRows = await dRes.json().catch(() => null);
    // 01/11 (contre-audit S2c, IMPORTANT 1) : panne de lecture de la base -> 503 (rejoué), JAMAIS de remboursement
    if (!dRes.ok || !Array.isArray(dRows)) return jsonResponse({ error: "Paiement reçu, confirmation en cours de finalisation.", paiement_recu: true, en_cours: true }, 503);
    if (dRows.length === 0) {
      // 01/11 (contre-audit S2b I-3) : lien remplacé / demande supprimée (ancien format, sans option) -> le paiement ne peut
      // servir à rien : remboursé automatiquement (s'il n'est pas déjà enregistré), sinon alerte critique
      const _vD = await lxSmDejaEnregistre(env, session.payment_intent ? String(session.payment_intent) : null);
      if (_vD.oui || _vD.erreur) return await lxSmDejaReponse(env, session, session.metadata || {}, _vD);
      const _okD = await lxSmRembourser(env, session, _compteD, "introuvable", null);
      return jsonResponse({ ok: false, rembourse: _okD, code: "introuvable", error: _okD ? "Cette proposition n'est plus valable : votre paiement a été remboursé." : "Ce paiement n'a pas pu être utilisé. L'établissement a été prévenu et va vous rembourser." }, 409);
    }
    const demande = dRows[0];

    // Idempotence : si déjà finalisé, renvoie success
    if (demande.status === "confirmed" && demande.rdv_online_id) {
      // 2026-10-14 audit : une AUTRE session payée pour une proposition déjà confirmée = double paiement
      if (demande.stripe_session_id && demande.stripe_session_id !== session.id) {
        try { await reportWorkerError(env, "worker:rdv-demande-finalize", new Error("Double paiement d'une proposition sur mesure (a rembourser)"), { demande_id: demande.id, session_confirmee: demande.stripe_session_id, session_en_trop: session.id, payment_intent: session.payment_intent || null }, "critical"); } catch (_) {}
      }
      return jsonResponse({ ok: true, already_confirmed: true, rdv_online_id: demande.rdv_online_id });
    }

    // 28/12/2026 (7.0.16) : caisse en mode formation -> rien n'est enregistré, alerte à l'administration
    // commencé en formation et déjà remboursé -> jamais enregistré
    {
      const _infD = { type: "rdv_demande_acompte", objet: demande.id, compte: _compteD };
      const _rdD = await lxPaiementRendu(env, demande.salon_id, session, _compteD, _infD, 200); if (_rdD) return _rdD;
      const _sfD = await lxLireEtablissement(env, demande.salon_id);
      if (lxCaisseFormation(_sfD)) return await lxPaiementATraiter(env, _sfD, session, _infD);
    }

    // 2026-10-14 audit : prise ATOMIQUE de la demande avant toute insertion (le retour navigateur et le
    // webhook Stripe arrivent souvent en même temps -> avant : deux rdv_online pour une proposition).
    const _staleIso = new Date(Date.now() - 3 * 60 * 1000).toISOString();
    const _claimAt = new Date().toISOString();
    const _claimRes = await fetch(`${sbUrl}/rest/v1/rdv_demandes?id=eq.${demande.id}&status=eq.proposed&or=(confirm_claim_at.is.null,confirm_claim_at.lt.${encodeURIComponent(_staleIso)})`, {
      method: "PATCH",
      headers: { ..._sbHeaders(env), "Prefer": "return=representation" },
      body: JSON.stringify({ confirm_claim_at: _claimAt, stripe_session_id: session.id })
    });
    const _claim = _claimRes.ok ? await _claimRes.json().catch(() => []) : [];
    if (!Array.isArray(_claim) || !_claim[0]) {
      const _re = await fetch(`${sbUrl}/rest/v1/rdv_demandes?id=eq.${demande.id}&select=status,rdv_online_id,stripe_session_id&limit=1`, { headers: _sbHeaders(env) });
      const _ra = _re.ok ? await _re.json() : [];
      const _d = (Array.isArray(_ra) && _ra[0]) || {};
      if (_d.status === "confirmed" && _d.rdv_online_id) {
        if (_d.stripe_session_id && _d.stripe_session_id !== session.id) {
          try { await reportWorkerError(env, "worker:rdv-demande-finalize", new Error("Double paiement d'une proposition sur mesure (a rembourser)"), { demande_id: demande.id, session_confirmee: _d.stripe_session_id, session_en_trop: session.id }, "critical"); } catch (_) {}
        }
        return jsonResponse({ ok: true, already_confirmed: true, rdv_online_id: _d.rdv_online_id });
      }
      if (_d.status === "proposed") return jsonResponse({ ok: true, en_cours: true }, 202);
      try { await reportWorkerError(env, "worker:rdv-demande-finalize", new Error("Acompte paye pour une proposition qui n'est plus active (a rembourser)"), { demande_id: demande.id, status: _d.status, session: session.id }, "critical"); } catch (_) {}
      return jsonResponse({ error: "Cette proposition n'est plus active. Votre paiement sera remboursé par l'établissement." }, 409);
    }
    const _libererClaim = async () => { try { await fetch(`${sbUrl}/rest/v1/rdv_demandes?id=eq.${demande.id}&status=eq.proposed`, { method: "PATCH", headers: { ..._sbHeaders(env), "Prefer": "return=minimal" }, body: JSON.stringify({ confirm_claim_at: null }) }); } catch (_) {} };

    const pd = demande.proposed_data || {};
    const items = Array.isArray(pd.items) ? pd.items : [];
    const itemNoms = items.map(it => it.nom).join(" + ") || "RDV sur mesure";
    const primaryServiceId = items[0]?.service_id || null;

    // 3) INSERT rdv_online (status pending_payment d'abord — mirror du flow booking normal)
    //    Le trigger v3 valide acompte_paye=true uniquement après UPDATE → on INSERT à false.
    const rdvData = {
      salon_id: demande.salon_id,
      client_nom: demande.client_nom || "",
      client_prenom: demande.client_prenom || "",
      client_tel: demande.client_tel || "",
      client_email: demande.client_email || "",
      client_online_id: null,
      client_luxyra_id: demande.client_luxyra_id || null,
      service_id: primaryServiceId,
      service_nom: itemNoms,
      service_prix: Number(pd.prix_total) || 0,
      items: items,
      collaborateur_id: pd.collaborateur_id || null,
      collaborateur_nom: pd.collaborateur_nom || null,
      date_rdv: pd.date,
      heure_rdv: pd.heure,
      duree_minutes: pd.duree_minutes || 30,
      acompte_montant: Number(pd.acompte_montant) || 0,
      acompte_paye: false,
      status: "pending_payment",
      message: pd.message_salon || "",
      lieu: "salon",
      payment_intent_id: session.payment_intent || null,
      stripe_account: _compteD || null
    };

    // 2026-10-14 audit : RDV déjà créé pour CE paiement (essai précédent interrompu avant la mise à jour
    // de la demande) -> on le réutilise au lieu d'en insérer un second. Lien = payment_intent_id
    // (index unique rdv_online_payment_intent_unique ; rdv_online n'a pas de colonne demande_id).
    const _rdvDuPaiement = async () => {
      if (!session.payment_intent) return null;
      const _ex = await fetch(`${sbUrl}/rest/v1/rdv_online?payment_intent_id=eq.${encodeURIComponent(session.payment_intent)}&salon_id=eq.${demande.salon_id}&select=id,status,acompte_paye&limit=1`, { headers: _sbHeaders(env) });
      if (!_ex.ok) throw new Error("Lecture rdv_online existant impossible (HTTP " + _ex.status + ")");
      const _exa = await _ex.json();
      return (Array.isArray(_exa) && _exa[0]) || null;
    };
    let rdvOnlineId = null;
    let _existant = null;
    try { _existant = await _rdvDuPaiement(); }
    catch (eEx) {
      await _libererClaim();
      return jsonResponse({ error: "Confirmation momentanément impossible, réessai automatique.", paiement_recu: true }, 503);
    }
    if (_existant) {
      rdvOnlineId = _existant.id;
    } else {
      const insertRes = await fetch(`${sbUrl}/rest/v1/rdv_online`, {
        method: "POST",
        headers: { ..._sbHeaders(env), "Prefer": "return=representation" },
        body: JSON.stringify(rdvData)
      });
      const insertBody = await insertRes.json().catch(() => null);
      if (!insertRes.ok || !Array.isArray(insertBody) || !insertBody[0]) {
        // Conflit sur l'index unique du paiement = un autre chemin vient de créer le RDV -> on le reprend
        let _apres = null;
        try { _apres = await _rdvDuPaiement(); } catch (_) {}
        if (_apres) rdvOnlineId = _apres.id;
        else {
          console.error("rdv_online INSERT failed:", insertRes.status, JSON.stringify(insertBody));
          await _libererClaim(); // aucun RDV créé : le webhook / la page pourront réessayer
          return jsonResponse({ error: "Enregistrement du rendez-vous impossible pour le moment. Votre paiement est bien reçu, l'établissement est prévenu.", paiement_recu: true }, 500);
        }
      } else {
        rdvOnlineId = insertBody[0].id;
      }
    }

    // 4) UPDATE pour passer en confirmed + acompte_paye=true (mirror flow regular)
    const updRes = await fetch(`${sbUrl}/rest/v1/rdv_online?id=eq.${rdvOnlineId}`, {
      method: "PATCH",
      headers: { ..._sbHeaders(env), "Prefer": "return=minimal" },
      body: JSON.stringify({ status: "confirmed", acompte_paye: true })
    });
    if (!updRes.ok) {
      console.error("rdv_online UPDATE confirmed failed:", await updRes.text());
      // On continue quand même — le RDV existe en pending_payment, le salon peut le valider
    }

    // 5) UPDATE rdv_demandes → confirmed + lien vers rdv_online
    // 2026-10-14 audit : conditionnel (toujours « proposed » ET toujours NOTRE verrou) et résultat vérifié.
    // Échec -> verrou CONSERVÉ (aucun autre chemin ne peut insérer pendant 3 min) + 5xx : Stripe réessaie le
    // webhook ; une fois le verrou expiré, le réessai reprend le RDV ci-dessus (même payment_intent).
    const demUpdRes = await fetch(`${sbUrl}/rest/v1/rdv_demandes?id=eq.${demande.id}&status=eq.proposed&confirm_claim_at=eq.${encodeURIComponent(_claimAt)}`, {
      method: "PATCH",
      headers: { ..._sbHeaders(env), "Prefer": "return=representation" },
      body: JSON.stringify({
        status: "confirmed",
        confirmed_at: new Date().toISOString(),
        rdv_online_id: rdvOnlineId
      })
    });
    const demUpdRows = demUpdRes.ok ? await demUpdRes.json().catch(() => null) : null;
    if (!Array.isArray(demUpdRows) || !demUpdRows[0]) {
      const _errTxt = demUpdRes.ok ? "0 ligne mise à jour" : await demUpdRes.text().catch(() => "HTTP " + demUpdRes.status);
      // Un autre chemin a pu confirmer entre-temps avec CE même RDV -> succès
      try {
        const _re2 = await fetch(`${sbUrl}/rest/v1/rdv_demandes?id=eq.${demande.id}&select=status,rdv_online_id&limit=1`, { headers: _sbHeaders(env) });
        const _r2 = _re2.ok ? await _re2.json() : [];
        if (Array.isArray(_r2) && _r2[0] && _r2[0].status === "confirmed" && _r2[0].rdv_online_id === rdvOnlineId) {
          return jsonResponse({ ok: true, already_confirmed: true, rdv_online_id: rdvOnlineId });
        }
      } catch (_) {}
      console.error("rdv_demandes UPDATE confirmed failed:", _errTxt);
      try { await reportWorkerError(env, "worker:rdv-demande-finalize", new Error("Demande sur mesure non passée en confirmée après création du RDV (réessai Stripe)"), { demande_id: demande.id, rdv_online_id: rdvOnlineId, session: session.id, detail: String(_errTxt).slice(0, 300) }, "error"); } catch (_) {}
      return jsonResponse({ error: "Paiement reçu, confirmation en cours de finalisation.", paiement_recu: true, en_cours: true }, 503);
    }

    return jsonResponse({ ok: true, rdv_online_id: rdvOnlineId });
  } catch (e) {
    console.error("finalize error:", e);
    { try { await reportWorkerError(env, "worker:api", e, { route: 'Finalize error' }, "error"); } catch (_) {} return jsonResponse({ error: "Erreur interne, réessayez dans un instant." }, 500); }
  }
}

// ============================================================
// RDV SUR MESURE v2 — 2026-10-30 (plan validé : 1 à 3 options par proposition)
// - connect-pay { token, option_id } : acompte de L'OPTION choisie, montant relu en base (lx_demande_paiement_preparer),
//   session Stripe Checkout sur le compte du salon, valable 31 min ; changer d'option EXPIRE la session précédente.
// - finalize / webhook « comptes connectés » (metadata.option_id) : lx_demande_paiement_finaliser (transaction : RDV
//   « pending_payment » puis « confirmed » + acompte_paye -> ticket scellé par les déclencheurs EXISTANTS ; idempotent par
//   session). Paiement en trop (autre option déjà payée / confirmée, proposition annulée ou expirée, montant insuffisant) :
//   REMBOURSÉ automatiquement (clé d'idempotence Stripe) + alerte critique.
// - /api/rdv-demande/notifier (appel interne x-lx-internal) : e-mails au client (nouvelle proposition, confirmation,
//   relance 24 h avant l'échéance, expiration), SMS court si pas d'e-mail, notification de l'espace client.
// - /api/rdv-demande/salon-action (propriétaire) : annuler / proposer un autre horaire, session de paiement en cours expirée.
// ============================================================
async function lxSmRpc(env, nom, args) {
  const r = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/rpc/${nom}`, { method: "POST", headers: _sbHeaders(env), body: JSON.stringify(args) });
  const t = await r.text();
  let j = null; try { j = JSON.parse(t); } catch (_) { j = null; }
  if (!r.ok) return { erreur: (j && j.message) || t || ("HTTP " + r.status), code: (j && (j.hint || j.code)) || "", http: r.status };
  return { data: j };
}
async function lxSmExpirerSession(env, sessionId, compte) {
  if (!sessionId) return null;
  try { return await stripeAPI(env, `checkout/sessions/${encodeURIComponent(sessionId)}/expire`, {}, "POST", compte || null); }
  catch (e) { return { error: { message: String((e && e.message) || e) } }; }
}
function lxSmRefusMetier(r) {
  const code = String((r && r.code) || "");
  if (/^LX_SM_/.test(code)) return jsonResponse({ error: r.erreur, code }, code === "LX_SM_INTROUVABLE" ? 404 : 409);
  return null;
}

async function lxSmConnectPay(env, token, optionId, execRetract) {
  try {
    if (!/^[0-9a-f-]{36}$/i.test(optionId)) return jsonResponse({ error: "Choisissez une option" }, 400);
    // 28/12/2026 (7.0.16) : caisse en mode formation -> pas de paiement en ligne (avant la préparation en base et tout appel à Stripe)
    const _dr = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/rdv_demandes?proposal_token=eq.${encodeURIComponent(token)}&select=salon_id&limit=1`, { headers: _sbHeaders(env) });
    const _da = _dr.ok ? await _dr.json() : null;
    if (!Array.isArray(_da)) return jsonResponse({ error: "Paiement momentanément indisponible, merci de réessayer." }, 503);
    if (_da[0] && lxCaisseFormation(await lxLireEtablissement(env, _da[0].salon_id))) return lxRefusPaiementFerme();
    const p = await lxSmRpc(env, "lx_demande_paiement_preparer", { p_token: token, p_option: optionId });
    if (p.erreur !== undefined) {
      const m = lxSmRefusMetier(p); if (m) return m;
      await reportWorkerError(env, "worker:rdv-demande-connect-pay", new Error(String(p.erreur).slice(0, 300)), { code: p.code }, "error");
      return jsonResponse({ error: "Paiement momentanément indisponible, merci de réessayer." }, 503);
    }
    const d = p.data || {};
    if (d.ok !== true) return jsonResponse({ error: d.error || "Paiement impossible", code: d.code || "", creneau_pris: !!d.creneau_pris }, 409);
    const salon = await supabaseGet(env, d.salon_id);
    if (!salon?.stripe_connect_id) return jsonResponse({ error: "L'établissement n'a pas configuré ses paiements en ligne" }, 400);
    const direct = await lxChargesDirectes(env);
    const compte = direct ? salon.stripe_connect_id : null;
    const account = await stripeAPI(env, `accounts/${salon.stripe_connect_id}`, null, "GET");
    if (account?.error?.type === "upstream_non_json") return jsonResponse({ error: "Service de paiement momentanément indisponible, merci de réessayer." }, 502);
    if (!account?.charges_enabled) return jsonResponse({ error: "Le compte de paiement de l'établissement n'est pas encore actif" }, 400);
    // changement d'option (ou nouvel essai) : la session encore ouverte est expirée chez Stripe -> un seul paiement possible
    if (d.session_precedente) await lxSmExpirerSession(env, d.session_precedente, compte);
    const expiresAt = Math.floor(Date.now() / 1000) + 31 * 60; // Stripe : 30 min minimum
    const params = {
      mode: "payment",
      "line_items[0][price_data][currency]": "eur",
      "line_items[0][price_data][product_data][name]": String(d.description || "Acompte").slice(0, 80),
      "line_items[0][price_data][unit_amount]": String(Number(d.montant_cents)),
      "line_items[0][quantity]": "1",
      success_url: `https://luxyra.fr/proposal.html?t=${encodeURIComponent(token)}&paid=success&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `https://luxyra.fr/proposal.html?t=${encodeURIComponent(token)}&paid=cancel`,
      expires_at: String(expiresAt),
      "metadata[type]": "rdv_demande_acompte",
      "metadata[salon_id]": d.salon_id,
      "metadata[proposal_token]": token,
      "metadata[demande_id]": d.demande_id,
      "metadata[option_id]": optionId,
      "metadata[option]": String(d.lettre || ""),
      ...(execRetract ? { "metadata[exec_retract]": "1" } : {}),
      "metadata[customer_name]": String(d.nom || "").slice(0, 120),
      "payment_intent_data[description]": String(d.description || "Acompte").slice(0, 200),
      "payment_intent_data[metadata][demande_id]": d.demande_id,
      "payment_intent_data[metadata][option_id]": optionId,
    };
    if (d.email) params.customer_email = String(d.email);
    if (!direct) params["payment_intent_data[transfer_data][destination]"] = salon.stripe_connect_id;
    const minute = Math.floor(Date.now() / 60000);
    const session = await stripeAPI(env, "checkout/sessions", lxBrandingSalon(params, salon), "POST", compte, `lx_sm_cs_${optionId}_${d.session_precedente || "0"}_${minute}${execRetract ? "_r" : ""}`);
    if (!session?.url || !session?.id) return jsonResponse({ error: "Erreur du service de paiement : " + String(session?.error?.message || "session non créée").slice(0, 200) }, 502);
    const e = await lxSmRpc(env, "lx_demande_paiement_enregistrer", { p_token: token, p_option: optionId, p_session: session.id, p_expires_at: new Date(expiresAt * 1000).toISOString() });
    if (e.erreur !== undefined || (e.data && e.data.ok === false)) {
      await lxSmExpirerSession(env, session.id, compte);
      return jsonResponse({ error: e.data && e.data.code === "expiree" ? "Cette proposition a expiré. Aucun paiement n'a été effectué : contactez l'établissement pour en recevoir une nouvelle." : "Cette proposition n'est plus active. Aucun paiement n'a été effectué." }, 409);
    }
    // course entre deux onglets : la session enregistrée juste avant la nôtre est expirée aussi
    if (e.data && e.data.session_precedente && e.data.session_precedente !== session.id) await lxSmExpirerSession(env, e.data.session_precedente, compte);
    return jsonResponse({ url: session.url, session_id: session.id, expires_at: new Date(expiresAt * 1000).toISOString() });
  } catch (err) {
    await reportWorkerError(env, "worker:rdv-demande-connect-pay", err, { option_id: optionId }, "error");
    return jsonResponse({ error: "Paiement momentanément indisponible, merci de réessayer." }, 500);
  }
}

// Remboursement automatique d'un acompte payé qui ne peut pas donner un RDV + ticket (idempotent : clé Stripe par session)
async function lxSmRembourser(env, session, compte, motif, paiementId) {
  const md = session.metadata || {};
  const pi = session.payment_intent ? String(session.payment_intent) : null;
  let rf = null;
  // 01/11 (contre-audit S2c, 6) : ancien mode (paiement sur le compte Luxyra avec transfert vers l'établissement) -> reverse_transfer,
  // comme les autres remboursements du worker : le transfert est repris à l'établissement au lieu d'être payé par Luxyra
  const _pR = { payment_intent: pi, "metadata[motif]": "lx_sur_mesure_paiement_en_trop", "metadata[demande_id]": String(md.demande_id || ""), "metadata[option_id]": String(md.option_id || "") };
  if (!compte) _pR.reverse_transfer = "true";
  if (pi) rf = await stripeAPI(env, "refunds", _pR, "POST", compte || null, "lx_sm_remb_" + session.id);
  const okR = !!(rf && rf.id && !rf.error && ["succeeded", "pending"].includes(String(rf.status)));
  if (paiementId) await lxSmRpc(env, "lx_demande_paiement_rembourse", { p_paiement: paiementId, p_refund_id: okR ? rf.id : null, p_ok: okR,
    p_detail: okR ? "Remboursé automatiquement (" + motif + ")" : "Remboursement automatique impossible : " + JSON.stringify((rf && rf.error) || rf || "sans payment_intent").slice(0, 300) });
  await reportWorkerError(env, "worker:rdv-demande-finalize",
    new Error(okR ? "Acompte sur mesure non utilisable (" + motif + ") : remboursé automatiquement" : "Acompte sur mesure non utilisable (" + motif + ") : REMBOURSEMENT IMPOSSIBLE, à faire dans Stripe"),
    { demande_id: md.demande_id, option_id: md.option_id, session: session.id, payment_intent: pi, motif, refund: okR ? rf.id : null, compte }, "critical");
  return okR;
}

// 2026-10-30 (contre-audit final, BLOQUANT) : avant tout remboursement « lien inconnu / fonction absente / refus de la base »,
// le paiement est-il DÉJÀ enregistré (RDV confirmé avec ce payment_intent, ex. rechargement de la page de retour Stripe après
// un retour arrière SQL) ? { oui: id } -> jamais de remboursement ; { erreur: true } -> 503 (Stripe rejoue) ; {} -> non.
async function lxSmDejaEnregistre(env, pi) {
  if (!pi) return {};
  try {
    const r = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/rdv_online?payment_intent_id=eq.${encodeURIComponent(pi)}&acompte_paye=is.true&select=id&limit=1`, { headers: _sbHeaders(env) });
    if (!r.ok) return { erreur: true };
    const a = await r.json();
    if (!Array.isArray(a)) return { erreur: true };
    return a[0] && a[0].id ? { oui: a[0].id } : {};
  } catch (_) { return { erreur: true }; }
}
async function lxSmPaiementConnu(env, sessionId) { // 28/12/2026 (7.0.16) ; lecture impossible -> exception (503)
  const r = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/rdv_demande_paiements?select=id&session_id=eq.${encodeURIComponent(sessionId)}&limit=1`, { headers: _sbHeaders(env) }), a = r.ok ? await r.json() : null;
  if (!Array.isArray(a)) throw lxARejouer("paiements du sur mesure illisibles");
  return a.length > 0;
}
async function lxSmDejaReponse(env, session, md, verif) {
  if (verif.oui) return jsonResponse({ ok: true, rdv_online_id: verif.oui, already_confirmed: true });
  await reportWorkerError(env, "worker:rdv-demande-finalize", new Error("Finalisation sur mesure : vérification du paiement déjà enregistré impossible (aucun remboursement, rejoué)"), { session: session.id, demande_id: md.demande_id }, "critical");
  return jsonResponse({ error: "Paiement reçu, confirmation en cours de finalisation.", paiement_recu: true, en_cours: true }, 503);
}

async function lxSmFinaliser(env, token, session, compte) {
  const md = session.metadata || {};
  const pi = session.payment_intent ? String(session.payment_intent) : null;
  // 28/12/2026 (7.0.16) : paiement commencé en formation -> rien n'est enregistré ni remboursé en silence (un paiement déjà enregistré suit la
  // voie normale : « déjà confirmé ») ; état illisible -> 503, l'appel sera rejoué
  try {
    const _sfM = /^[0-9a-f-]{36}$/i.test(String(md.salon_id || "")) ? await lxLireEtablissement(env, md.salon_id) : null;
    const _vM = lxCommenceEnFormation(_sfM, session) ? await lxSmDejaEnregistre(env, pi) : { oui: true }; // caisse réelle : rien de plus qu'avant
    if (_vM.erreur) return await lxSmDejaReponse(env, session, md, _vM);
    // paiement déjà connu de la base (enregistré, ou en trop et remboursé) : la fonction de la base répond « déjà traité », rien n'est créé
    if (!_vM.oui && !(await lxSmPaiementConnu(env, session.id))) {
      const _infM = { type: "rdv_demande_acompte", objet: md.demande_id, compte };
      const _rdM = await lxPaiementRendu(env, _sfM, session, compte, _infM, 200); if (_rdM) return _rdM;
      if (lxCaisseFormation(_sfM)) return await lxPaiementATraiter(env, _sfM, session, _infM);
    }
  } catch (_) { return jsonResponse({ error: "Paiement reçu, confirmation en cours de finalisation.", paiement_recu: true, en_cours: true }, 503); }
  const f = await lxSmRpc(env, "lx_demande_paiement_finaliser", { p_token: token, p_session: session.id, p_option: md.option_id, p_pi: pi, p_compte: compte || null, p_cents: Number(session.amount_total) || 0 });
  const msgOk = "Ce paiement n'a pas pu être utilisé (une autre option a déjà été retenue, ou la proposition n'est plus active) : il vous est remboursé automatiquement sous quelques jours.";
  const msgErr = "Votre rendez-vous n'a pas pu être enregistré : votre paiement vous est remboursé automatiquement sous quelques jours et l'établissement est prévenu.";
  if (f.erreur !== undefined) {
    // 2026-10-30 (contre-audit, BLOQUANT 1) : erreur DÉFINITIVE (fonction absente après un retour arrière, refus de la base) ->
    // remboursement automatique + alerte ; erreur passagère (5xx, réseau) -> 503, Stripe rejouera le webhook.
    if (f.http === 400 || f.http === 404) {
      const v = await lxSmDejaEnregistre(env, pi);
      if (v.oui || v.erreur) return await lxSmDejaReponse(env, session, md, v);
      const okR = await lxSmRembourser(env, session, compte, "erreur_base_" + f.http, null);
      return jsonResponse({ ok: false, rembourse: okR, code: "erreur", error: okR ? msgErr : "Votre rendez-vous n'a pas pu être enregistré. L'établissement a été prévenu et va vous rembourser." });
    }
    await reportWorkerError(env, "worker:rdv-demande-finalize", new Error("Finalisation sur mesure impossible : " + String(f.erreur).slice(0, 300)), { session: session.id, demande_id: md.demande_id, code: f.code }, "critical");
    return jsonResponse({ error: "Paiement reçu, confirmation en cours de finalisation.", paiement_recu: true, en_cours: true }, 503); // Stripe rejouera
  }
  const d = f.data || {};
  if (d.ok === true) {
    // 03/11/2026 (L221-25) : demande expresse cochée sur la proposition -> enregistrée sur le RDV (date posée par la base)
    if (md.exec_retract === "1" && d.rdv_online_id) {
      try { await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/rdv_online?id=eq.${encodeURIComponent(d.rdv_online_id)}&exec_avant_retractation=is.false`, { method: "PATCH", headers: _sbHeaders(env, { Prefer: "return=minimal" }), body: JSON.stringify({ exec_avant_retractation: true }) }); } catch (_) {}
    }
    if (!d.deja) { try { await lxSmNotifier(env, md.demande_id, "confirmation"); } catch (_) {} }
    return jsonResponse({ ok: true, rdv_online_id: d.rdv_online_id, already_confirmed: !!d.deja });
  }
  if (["doublon", "inactive", "montant", "erreur"].includes(String(d.code)) && d.paiement_id) {
    const msg = d.code === "erreur" ? msgErr : msgOk;
    if (d.deja && d.statut === "rembourse") return jsonResponse({ ok: false, rembourse: true, deja: true, code: d.code, error: msg });
    const okR = await lxSmRembourser(env, session, compte, d.code, d.paiement_id);
    return jsonResponse({ ok: false, rembourse: okR, code: d.code, error: okR ? msg : "Ce paiement n'a pas pu être utilisé. L'établissement a été prévenu et va vous rembourser." });
  }
  // lien inconnu (remplacé par une nouvelle proposition, demande supprimée) : aucune ligne de paiement possible -> remboursé
  if (d.code === "introuvable" || d.code === "parametres") {
    const v = await lxSmDejaEnregistre(env, pi);
    if (v.oui || v.erreur) return await lxSmDejaReponse(env, session, md, v);
    const okR = await lxSmRembourser(env, session, compte, d.code, null);
    return jsonResponse({ ok: false, rembourse: okR, code: d.code, error: okR ? msgOk : "Ce paiement n'a pas pu être utilisé. L'établissement a été prévenu et va vous rembourser." });
  }
  return jsonResponse({ error: "Confirmation impossible", code: d.code || "" }, 409);
}

// 2026-10-30 (contre-audit, a) : POST { token, session_id? } — public (le lien de la proposition fait foi). Expire chez Stripe la
// session de paiement ouverte de cette proposition (ou celle indiquée, si sa métadonnée porte bien ce lien), puis efface le
// « paiement en cours ». Si la session a en fait été PAYÉE, elle est finalisée tout de suite (RDV + ticket) : { paye: true }.
async function handleRdvDemandeLibererPaiement(request, env) {
  try {
    const { token, session_id } = await readJsonBody(request);
    if (!token || String(token).length < 16) return jsonResponse({ error: "Lien invalide" }, 400);
    const r = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/rdv_demandes?proposal_token=eq.${encodeURIComponent(token)}&select=id,salon_id,status,checkout_session_id,checkout_expires_at&limit=1`, { headers: _sbHeaders(env) });
    const a = r.ok ? await r.json() : [];
    const d = Array.isArray(a) ? a[0] : null;
    if (!d) return jsonResponse({ ok: true, rien: true });
    const sid = session_id ? String(session_id) : (d.checkout_session_id || null);
    if (!sid || !/^cs_[A-Za-z0-9_]+$/.test(sid)) return jsonResponse({ ok: true, rien: true });
    const salon = await supabaseGet(env, d.salon_id);
    const compte = (await lxChargesDirectes(env)) ? (salon && salon.stripe_connect_id) : null;
    let s = await stripeAPI(env, `checkout/sessions/${encodeURIComponent(sid)}`, null, "GET", compte);
    if (!s || s.error || !s.id) return jsonResponse({ ok: false, error: "Service de paiement momentanément indisponible." }, 503);
    if ((s.metadata || {}).proposal_token !== String(token)) return jsonResponse({ error: "Session d'une autre proposition" }, 403);
    if (s.status === "open") {
      const ex = await lxSmExpirerSession(env, sid, compte);
      if (ex && ex.status === "expired") s = ex;
      else s = (await stripeAPI(env, `checkout/sessions/${encodeURIComponent(sid)}`, null, "GET", compte)) || s;
    }
    if (s.payment_status === "paid") {
      const fin = await lxSmFinaliser(env, String(token), s, compte);
      const fj = await fin.json().catch(() => ({}));
      return jsonResponse({ ok: true, paye: true, confirme: fj.ok === true, rembourse: !!fj.rembourse, a_traiter: fj.a_traiter ? true : undefined, error: fj.error || null });
    }
    if (s.status === "expired" || s.status === "complete") {
      if (d.checkout_session_id === sid) await lxSmRpc(env, "lx_demande_paiement_effacer", { p_token: String(token), p_session: sid });
      return jsonResponse({ ok: true, expiree: true });
    }
    return jsonResponse({ ok: false, error: "La session de paiement n'a pas pu être fermée, réessayez dans un instant." }, 503);
  } catch (e) {
    await reportWorkerError(env, "worker:rdv-demande-liberer-paiement", e, {}, "error");
    return jsonResponse({ ok: false, error: "Erreur momentanée" }, 500);
  }
}

// ---------- e-mails / SMS / notification du client ----------
const LX_SM_JOURS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];
const LX_SM_MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
function lxSmDateFr(iso, majuscule) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || "")); if (!m) return "";
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  const t = LX_SM_JOURS[d.getUTCDay()] + " " + (+m[3]) + " " + LX_SM_MOIS[+m[2] - 1];
  return majuscule ? t.charAt(0).toUpperCase() + t.slice(1) : t;
}
function lxSmEcheanceFr(ts) {
  const d = new Date(ts); if (isNaN(d)) return "";
  const p = new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }).formatToParts(d);
  const g = (t) => (p.find((x) => x.type === t) || {}).value || "";
  return `${g("weekday")} ${g("day")} ${g("month")} à ${g("hour")}:${g("minute")}`;
}
function lxSmDuree(min) { min = Number(min) || 0; const h = Math.floor(min / 60), m = min % 60; return h ? (h + " h" + (m ? " " + String(m).padStart(2, "0") : "")) : (m + " min"); }
function lxSmLettre(r) { return String.fromCharCode(64 + (Number(r) || 1)); }
function lxSmCarteOption(o) {
  const acompte = Number(o.acompte_montant) || 0;
  const ligneAc = acompte > 0
    ? `<div style="color:#1d5fa8;font-weight:700;font-size:14px;margin-top:6px">Acompte de ${ccEur(acompte)} à régler ${o.lx_sur_place ? "sur place" : "en ligne"}</div>`
    : `<div style="color:#1e7d43;font-weight:700;font-size:14px;margin-top:6px">Sans acompte : confirmé tout de suite</div>`;
  // 2026-10-30 (contre-audit, g) : la note de l'établissement est affichée DANS la carte de son option (plus d'ambiguïté)
  const note = o.note && String(o.note).trim() ? `<div style="border-left:3px solid #c8a84e;padding:4px 12px;margin-top:8px;color:#444;font-style:italic;font-size:14px"><span style="font-style:normal;font-weight:700;color:#8a6a1a">Note pour l'option ${lxSmLettre(o.rang)} :</span> « ${ccEsc(o.note)} »</div>` : "";
  return `<div style="border:1px solid #e6dcc3;border-radius:12px;padding:16px 18px;margin:0 0 12px;background:#fbf9f4">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
    <td style="vertical-align:top"><div style="font-size:11px;letter-spacing:1px;color:#b8922e;font-weight:700">OPTION ${lxSmLettre(o.rang)}</div>
      <div style="font-family:Georgia,'Times New Roman',serif;font-size:19px;color:#1a1a1a;margin:2px 0 4px">${ccEsc(o.libelle)}</div>
      <div style="font-size:14px;color:#444">${ccEsc(lxSmDateFr(o.date_rdv, true))} à ${ccEsc(String(o.heure_rdv || "").slice(0, 5))} · ${lxSmDuree(o.duree_minutes)}${o.collaborateur_nom ? " avec " + ccEsc(o.collaborateur_nom) : ""}</div>${ligneAc}${note}</td>
    <td style="vertical-align:top;text-align:right;white-space:nowrap;font-size:19px;font-weight:700;color:#b8922e">${ccEur(o.prix_total)}</td>
  </tr></table></div>`;
}
function lxSmPiedSalon(salon) {
  const adr = [salon.adresse, [salon.cp, salon.ville].filter(Boolean).join(" ")].filter(Boolean).join(", ");
  const liens = [];
  if (salon.slug) liens.push(`<a href="https://luxyra.fr/${encodeURIComponent(salon.slug)}" style="color:#b8922e;font-weight:700;text-decoration:none">Réserver en ligne</a>`);
  liens.push(`<a href="https://luxyra.fr/compte" style="color:#b8922e;font-weight:700;text-decoration:none">Mon espace Luxyra</a>`);
  return `<div style="border-top:1px solid #eee;margin-top:18px;padding-top:14px;text-align:center;font-size:14px;color:#444">${adr ? `<div style="font-weight:600">${ccEsc(adr)}</div>` : ""}${salon.tel ? `<div>${ccEsc(salon.tel)}</div>` : ""}<div style="margin-top:6px">${liens.join(" · ")}</div></div>`;
}
// construit { sujet, html, texte, sms, notif } pour un type d'envoi
function lxSmMessage(type, d, opts, salon, rdv) {
  const prenom = String(d.client_prenom || "").trim();
  const nomSalon = String(salon.nom || "L'établissement");
  const url = `https://luxyra.fr/proposal.html?t=${encodeURIComponent(d.proposal_token || "")}`;
  const n = opts.length;
  const bonjour = `<p style="font-weight:700;margin:0 0 10px">Bonjour${prenom ? " " + ccEsc(prenom) : ""},</p>`;
  const demande = d.demande_text ? `« ${ccEsc(String(d.demande_text).slice(0, 140))}${String(d.demande_text).length > 140 ? "…" : ""} »` : "";
  const echeance = lxSmEcheanceFr(d.proposal_expires_at);
  const titreBadge = (t) => `<div style="text-align:center;margin:-6px 0 18px"><span style="display:inline-block;border:1px solid #c8a84e;background:#fbf6e8;color:#8a6a1a;border-radius:20px;padding:6px 16px;font-size:13px;font-weight:700">${t}</span></div>`;
  if (type === "proposition" || type === "relance") {
    const intro = type === "proposition"
      ? `<p style="margin:0 0 14px">Suite à votre demande ${demande}, nous vous proposons ${n > 1 ? n + " rendez-vous. Choisissez celui qui vous convient" : "un rendez-vous"} :</p>`
      : `<p style="margin:0 0 14px">Petit rappel : ${ccEsc(nomSalon)} vous a proposé ${n > 1 ? n + " rendez-vous" : "un rendez-vous"} suite à votre demande ${demande}. <b>Cette proposition expire le ${ccEsc(echeance)}.</b></p>`;
    const corps = titreBadge(type === "proposition" ? "Nouvelle proposition de rendez-vous" : "Votre proposition expire bientôt") + bonjour + intro + opts.map(lxSmCarteOption).join("")
      + lxMailBouton(n > 1 ? "Voir et choisir ma proposition" : "Voir et confirmer ma proposition", url)
      + `<p style="font-size:13px;color:#777;margin:0">Valable jusqu'au ${ccEsc(echeance)}. Le créneau n'est réservé qu'une fois votre choix validé (et l'acompte payé s'il y en a un). Vous pouvez aussi refuser depuis la page.</p>`
      + lxSmPiedSalon(salon);
    const lignes = opts.map((o) => `Option ${lxSmLettre(o.rang)} : ${o.libelle} — ${lxSmDateFr(o.date_rdv, true)} à ${String(o.heure_rdv).slice(0, 5)} (${lxSmDuree(o.duree_minutes)}) — ${ccEur(o.prix_total)}${Number(o.acompte_montant) > 0 ? " — acompte " + ccEur(o.acompte_montant) + (o.lx_sur_place ? " sur place" : " en ligne") : " — sans acompte"}${o.note && String(o.note).trim() ? "\n  Note pour l'option " + lxSmLettre(o.rang) + " : « " + String(o.note).trim() + " »" : ""}`).join("\n");
    return {
      sujet: type === "proposition" ? `Votre proposition de rendez-vous — ${nomSalon}` : `Rappel : votre proposition expire bientôt — ${nomSalon}`,
      html: lxMailLayout(corps, { salon: nomSalon }),
      texte: `Bonjour${prenom ? " " + prenom : ""},\n\n${type === "proposition" ? "Suite à votre demande, voici notre proposition" : "Votre proposition expire le " + echeance} :\n${lignes}\n\nVoir et choisir : ${url}\nValable jusqu'au ${echeance}.\n\n${nomSalon}`,
      sms: `${nomSalon.slice(0, 30)} : ${type === "proposition" ? (n > 1 ? n + " propositions de RDV" : "proposition de RDV") + " pour vous" : "votre proposition de RDV expire bientot"}. Choisir : ${url}`,
      notif: { titre: type === "proposition" ? "Nouvelle proposition de rendez-vous" : "Votre proposition expire bientôt", texte: `${nomSalon} : ${n > 1 ? n + " rendez-vous proposés" : "un rendez-vous proposé"}`, url },
    };
  }
  if (type === "expiree") {
    const corps = titreBadge("Proposition expirée") + bonjour
      + `<p>La proposition de rendez-vous de <b>${ccEsc(nomSalon)}</b> suite à votre demande ${demande} a expiré sans choix de votre part. Aucun créneau n'est réservé et rien ne vous a été débité.</p>`
      + `<p>Vous souhaitez toujours un rendez-vous ? Contactez l'établissement ou réservez en ligne.</p>` + lxSmPiedSalon(salon);
    return { sujet: `Proposition expirée — ${nomSalon}`, html: lxMailLayout(corps, { salon: nomSalon }),
      texte: `Bonjour${prenom ? " " + prenom : ""},\n\nLa proposition de rendez-vous de ${nomSalon} a expiré sans choix de votre part. Aucun créneau n'est réservé.\n\n${nomSalon}`,
      sms: null, notif: { titre: "Proposition expirée", texte: `La proposition de ${nomSalon} a expiré`, url: "https://luxyra.fr/compte" } };
  }
  // confirmation
  const o = opts.find((x) => x.id === d.option_choisie_id) || opts[0] || {};
  const acompte = Number(o.acompte_montant) || 0;
  const paye = !!(rdv && rdv.acompte_paye);
  // 02/11/2026 (conformité, art. L221-13 C. conso) : rappel de la demande expresse d'exécution avant la fin du délai de rétractation
  const retract = (rdv && rdv.exec_avant_retractation === true)
    ? "Vous avez demandé que la prestation soit réalisée avant la fin de votre délai de rétractation de 14 jours. "
      + (acompte > 0 ? "Si vous vous rétractez avant le rendez-vous, l’acompte vous est remboursé ; " : "Vous pouvez vous rétracter sans frais avant le rendez-vous ; ")
      + "une fois la prestation entièrement réalisée, vous ne pouvez plus vous rétracter."
    : "";
  const ligne = (k, v) => `<tr><td style="padding:6px 0;color:#777">${k}</td><td style="padding:6px 0;text-align:right;font-weight:600">${v}</td></tr>`;
  const recap = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:14px;border:1px solid #e6dcc3;border-radius:12px;padding:8px 16px;background:#fbf9f4">`
    + ligne("Quand", `${ccEsc(lxSmDateFr(o.date_rdv, true))} à ${ccEsc(String(o.heure_rdv || "").slice(0, 5))}`) + ligne("Durée", lxSmDuree(o.duree_minutes))
    + (o.collaborateur_nom ? ligne("Avec", ccEsc(o.collaborateur_nom)) : "") + ligne("Prestation", ccEsc(o.libelle || "")) + ligne("Total", ccEur(o.prix_total))
    + (acompte > 0 ? ligne(paye ? "Acompte payé" : "Acompte (à régler au salon)", ccEur(acompte)) + ligne("Reste au salon", ccEur((Number(o.prix_total) || 0) - (paye ? acompte : 0))) : "") + `</table>`;
  const maps = [salon.adresse, salon.cp, salon.ville].filter(Boolean).join(" ");
  const corps = titreBadge("Rendez-vous confirmé") + bonjour + `<p>Votre rendez-vous chez <b>${ccEsc(nomSalon)}</b> est confirmé.</p>` + recap
    + (maps ? lxMailBouton("Itinéraire", "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(maps)) : "")
    + (retract ? `<p style="font-size:13px;color:#555">${ccEsc(retract)}</p>` : "")
    + `<p style="font-size:13px;color:#777">Un empêchement ? Prévenez l'établissement au plus tôt. Vous retrouvez ce rendez-vous dans votre espace Luxyra.</p>` + lxSmPiedSalon(salon);
  return { sujet: `Rendez-vous confirmé — ${nomSalon}`, html: lxMailLayout(corps, { salon: nomSalon }),
    texte: `Bonjour${prenom ? " " + prenom : ""},\n\nVotre rendez-vous chez ${nomSalon} est confirmé : ${lxSmDateFr(o.date_rdv, true)} à ${String(o.heure_rdv || "").slice(0, 5)} (${lxSmDuree(o.duree_minutes)})${o.collaborateur_nom ? " avec " + o.collaborateur_nom : ""}.\nTotal ${ccEur(o.prix_total)}${acompte > 0 ? (paye ? " — acompte payé " : " — acompte à régler au salon ") + ccEur(acompte) : ""}.${retract ? "\n\n" + retract : ""}\n\n${nomSalon}`,
    sms: null, notif: { titre: "Rendez-vous confirmé", texte: `${nomSalon} : ${lxSmDateFr(o.date_rdv, true)} à ${String(o.heure_rdv || "").slice(0, 5)}`, url: "https://luxyra.fr/compte" } };
}

// 15/12/2026 (7.0.8) : e-mail « L'établissement vous a écrit » (fil d'échange d'une demande sur mesure).
// Appelé par la base (lx_prive.sm_fil_email_planifier / sm_fil_emails_en_attente : au plus un appel par demande et par
// tranche de 10 minutes). Contenu : les messages de l'établissement NON LUS par le client (3 derniers, texte échappé),
// bouton vers la page de suivi (jeton propre au fil). Rien si tout a déjà été lu. Anti-doublon : clé messaging_log
// « <salon>|sur_mesure_message|<demande>|<dernier message> ». Pas de SMS. Notification de l'espace client (+ push si
// l'application client est installée) par lx_notifier_client, comme les autres envois « sur mesure ».
function lxSmMessageMail(d, salon, msgs, url) {
  const prenom = String(d.client_prenom || "").trim();
  const nomSalon = String(salon.nom || "L'établissement");
  const derniers = msgs.slice(-3);
  const bloc = derniers.map((m) => {
    const t = String(m.texte || "").trim();
    const txt = t ? ccEsc(t.length > 600 ? t.slice(0, 600) + "…" : t).replace(/\n/g, "<br>") : "";
    return `<div style="border-left:3px solid #c8a84e;background:#fbf9f4;border-radius:8px;padding:10px 14px;margin:0 0 10px;color:#333;font-size:15px">${txt}${m.photo ? `<div style="color:#8a6a1a;font-size:13px;margin-top:${txt ? 6 : 0}px">Photo jointe : à voir sur la page de votre demande.</div>` : ""}</div>`;
  }).join("");
  const plus = msgs.length > derniers.length ? `<p style="font-size:13px;color:#777;margin:0 0 10px">${msgs.length - derniers.length} message(s) précédent(s) à lire sur la page de votre demande.</p>` : "";
  const demande = d.demande_text ? `« ${ccEsc(String(d.demande_text).slice(0, 140))}${String(d.demande_text).length > 140 ? "…" : ""} »` : "";
  const corps = `<div style="text-align:center;margin:-6px 0 18px"><span style="display:inline-block;border:1px solid #c8a84e;background:#fbf6e8;color:#8a6a1a;border-radius:20px;padding:6px 16px;font-size:13px;font-weight:700">${msgs.length > 1 ? "Nouveaux messages" : "Nouveau message"} sur votre demande</span></div>`
    + `<p style="font-weight:700;margin:0 0 10px">Bonjour${prenom ? " " + ccEsc(prenom) : ""},</p>`
    + `<p style="margin:0 0 14px"><b>${ccEsc(nomSalon)}</b> vous a écrit au sujet de votre demande ${demande} :</p>`
    + bloc + plus + lxMailBouton("Lire et répondre", url)
    + `<p style="font-size:13px;color:#777;margin:0">Répondez depuis la page de votre demande : votre réponse arrive directement dans l'application de l'établissement. Ne répondez pas à cet e-mail.</p>`
    + lxSmPiedSalon(salon);
  const texte = `Bonjour${prenom ? " " + prenom : ""},\n\n${nomSalon} vous a écrit au sujet de votre demande :\n\n`
    + derniers.map((m) => "« " + String(m.texte || "").trim().slice(0, 600) + (m.photo ? " [photo jointe]" : "") + " »").join("\n\n")
    + `\n\nLire et répondre : ${url}\n\n${nomSalon}`;
  return { sujet: `${nomSalon} vous a écrit au sujet de votre demande`, html: lxMailLayout(corps, { salon: nomSalon }), texte };
}
// 15/12/2026 (7.0.8) : e-mail « demande non retenue » (refus d'une demande en attente par l'établissement), TOUJOURS envoyé
// (décision du dirigeant). Messages de l'établissement non lus repris (3 derniers, texte échappé). Pas de SMS.
function lxSmRefusMail(d, salon, msgs, url) {
  const prenom = String(d.client_prenom || "").trim();
  const nomSalon = String(salon.nom || "L'établissement");
  const derniers = msgs.slice(-3);
  const demande = d.demande_text ? `« ${ccEsc(String(d.demande_text).slice(0, 140))}${String(d.demande_text).length > 140 ? "…" : ""} »` : "";
  const bloc = derniers.map((m) => {
    const t = String(m.texte || "").trim();
    const txt = t ? ccEsc(t.length > 600 ? t.slice(0, 600) + "…" : t).replace(/\n/g, "<br>") : "";
    return `<div style="border-left:3px solid #c8a84e;background:#fbf9f4;border-radius:8px;padding:10px 14px;margin:0 0 10px;color:#333;font-size:15px">${txt}${m.photo ? `<div style="color:#8a6a1a;font-size:13px;margin-top:${txt ? 6 : 0}px">Photo jointe : à voir sur la page de votre demande.</div>` : ""}</div>`;
  }).join("");
  const corps = `<div style="text-align:center;margin:-6px 0 18px"><span style="display:inline-block;border:1px solid #c8a84e;background:#fbf6e8;color:#8a6a1a;border-radius:20px;padding:6px 16px;font-size:13px;font-weight:700">Demande non retenue</span></div>`
    + `<p style="font-weight:700;margin:0 0 10px">Bonjour${prenom ? " " + ccEsc(prenom) : ""},</p>`
    + `<p style="margin:0 0 14px"><b>${ccEsc(nomSalon)}</b> ne peut pas donner suite à votre demande ${demande}. Aucun rendez-vous n'est réservé et rien ne vous a été débité.</p>`
    + (bloc ? `<p style="margin:0 0 8px">${derniers.length > 1 ? "Ses messages" : "Son message"} :</p>` + bloc : "")
    + (url ? lxMailBouton("Voir ma demande", url) : "")
    + `<p style="font-size:13px;color:#777;margin:0">Vous souhaitez un autre rendez-vous ? Réservez en ligne ou contactez l'établissement.</p>`
    + lxSmPiedSalon(salon);
  const texte = `Bonjour${prenom ? " " + prenom : ""},\n\n${nomSalon} ne peut pas donner suite à votre demande. Aucun rendez-vous n'est réservé et rien ne vous a été débité.`
    + (derniers.length ? "\n\n" + derniers.map((m) => "« " + String(m.texte || "").trim().slice(0, 600) + (m.photo ? " [photo jointe]" : "") + " »").join("\n\n") : "")
    + (url ? `\n\nVoir ma demande : ${url}` : "") + `\n\n${nomSalon}`;
  return { sujet: `Votre demande sur mesure — ${nomSalon}`, html: lxMailLayout(corps, { salon: nomSalon }), texte, sms: null,
    notif: { titre: "Demande non retenue", texte: `${nomSalon} ne peut pas donner suite à votre demande`, url: url || "https://luxyra.fr/compte" } };
}
async function lxSmNotifierMessage(env, demandeId) {
  const r = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/rdv_demandes?id=eq.${encodeURIComponent(demandeId)}&select=id,salon_id,client_prenom,client_nom,client_email,client_luxyra_id,demande_text&limit=1`, { headers: _sbHeaders(env) });
  const a = r.ok ? await r.json() : [];
  const d = Array.isArray(a) ? a[0] : null;
  if (!d) return { ok: false, erreur: "demande introuvable" };
  const f = await lxSmRpc(env, "lx_sm_fil_email_donnees", { p_demande: d.id });
  if (f.erreur !== undefined || !f.data || !f.data.ok) return { ok: false, erreur: "fil illisible", detail: f.erreur || null };
  const msgs = Array.isArray(f.data.messages) ? f.data.messages : [];
  if (!msgs.length) return { ok: true, ignore: "tout est lu" };
  const salon = (await supabaseGet(env, d.salon_id)) || {};
  const url = `https://luxyra.fr/proposal.html?f=${encodeURIComponent(f.data.jeton || "")}`;
  const m = lxSmMessageMail(d, salon, msgs, url);
  const dernier = msgs[msgs.length - 1].id;
  const res = { ok: true, type: "message", email: "absent", notif: false, messages: msgs.length };
  const email = String(d.client_email || "").trim();
  const _emRejete = !!(email && /@/.test(email) && await lxEmailClientRejete(env, email));
  if (_emRejete) res.email = "rejete";
  if (email && /@/.test(email) && !_emRejete) {
    const cle = `${d.salon_id}|sur_mesure_message|${d.id}|${dernier}`;
    const resa = await lxEmailReserver(env, { salonId: d.salon_id, to: email, toName: [d.client_prenom, d.client_nom].filter(Boolean).join(" "), subject: m.sujet, html: m.html, dedupKey: cle });
    if (resa.doublon) res.email = "deja";
    else {
      let envoi = null;
      try { envoi = await brevoSendEmail(env, { to: email, toName: [d.client_prenom, d.client_nom].filter(Boolean).join(" "), senderName: String(salon.nom || "Luxyra").slice(0, 70), subject: m.sujet, htmlContent: m.html, textContent: m.texte }); }
      catch (e) { envoi = { code: "exception", message: String((e && e.message) || e) }; }
      if (envoi && envoi.messageId) { res.email = "envoye"; try { await lxSmRpc(env, "lx_sm_fil_email_fait", { p_demande: d.id, p_dernier: dernier }); } catch (_) {} }
      else {
        res.email = "echec";
        if (resa.cle) { try { await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/messaging_log?dedup_key=eq.${encodeURIComponent(resa.cle)}`, { method: "DELETE", headers: _sbHeaders(env) }); } catch (_) {} }
        await reportWorkerError(env, "worker:rdv-demande-notifier", new Error("E-mail « message » refusé par Brevo"), { demande_id: d.id, reponse: JSON.stringify(envoi || {}).slice(0, 200) }, "warning");
      }
    }
  }
  if (d.client_luxyra_id) {
    const n = await lxSmRpc(env, "lx_notifier_client", { p_client: d.client_luxyra_id, p_type: "sur_mesure_message", p_titre: `${String(salon.nom || "L'établissement").slice(0, 60)} vous a écrit`, p_texte: String((msgs[msgs.length - 1].texte || "Photo")).slice(0, 140), p_url: url });
    res.notif = n.erreur === undefined;
  }
  return res;
}

async function lxSmNotifier(env, demandeId, type) {
  const r = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/rdv_demandes?id=eq.${encodeURIComponent(demandeId)}&select=*&limit=1`, { headers: _sbHeaders(env) });
  const a = r.ok ? await r.json() : [];
  const d = Array.isArray(a) ? a[0] : null;
  if (!d) return { ok: false, erreur: "demande introuvable" };
  const attendu = { proposition: "proposed", relance: "proposed", expiree: "expired", confirmation: "confirmed", refus: "cancelled_by_salon" }[type];
  if (d.status !== attendu) return { ok: true, ignore: "statut " + d.status };
  const ro = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/rdv_demande_options?demande_id=eq.${encodeURIComponent(d.id)}&envoi=eq.${Number(d.envoi) || 1}&select=*&order=rang.asc`, { headers: _sbHeaders(env) });
  const opts = ro.ok ? await ro.json() : [];
  const salon = (await supabaseGet(env, d.salon_id)) || {};
  // 28/12/2026 (7.0.16) : paiement en ligne pas encore ouvert -> l'e-mail ne demande pas de payer en ligne
  if (lxCaisseFormation(salon) && Array.isArray(opts)) opts.forEach((o) => { o.lx_sur_place = true; });
  let rdv = null;
  if (type === "confirmation" && d.rdv_online_id) {
    const rr = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/rdv_online?id=eq.${d.rdv_online_id}&select=acompte_paye,exec_avant_retractation&limit=1`, { headers: _sbHeaders(env) });
    const ra = rr.ok ? await rr.json() : []; rdv = ra[0] || null;
  }
  // 15/12/2026 (7.0.8, décision du dirigeant) : demande refusée par l'établissement -> e-mail TOUJOURS envoyé, avec les
  // messages de l'établissement non lus (le mot de refus en fait partie) ; fil absent (base non migrée) -> e-mail sans messages.
  let _refusDernier = null;
  let m;
  if (type === "refus") {
    let msgs = [], jeton = "";
    try { const f = await lxSmRpc(env, "lx_sm_fil_email_donnees", { p_demande: d.id }); if (f.erreur === undefined && f.data && f.data.ok) { msgs = Array.isArray(f.data.messages) ? f.data.messages : []; jeton = String(f.data.jeton || ""); } } catch (_) {}
    if (msgs.length) _refusDernier = msgs[msgs.length - 1].id;
    m = lxSmRefusMail(d, salon, msgs, jeton ? `https://luxyra.fr/proposal.html?f=${encodeURIComponent(jeton)}` : "");
  } else m = lxSmMessage(type, d, Array.isArray(opts) ? opts : [], salon, rdv);
  const res = { ok: true, type, email: "absent", sms: "non", notif: false };
  const email = String(d.client_email || "").trim();
  // 2026-10-30 : adresse marquée « rejetée » (faute de frappe) -> pas d'e-mail en vain, SMS à la place (ci-dessous)
  const _emRejete = !!(email && /@/.test(email) && await lxEmailClientRejete(env, email));
  if (_emRejete) res.email = "rejete";
  if (email && /@/.test(email) && !_emRejete) {
    const cle = `${d.salon_id}|sur_mesure_${type}|${d.id}|${Number(d.envoi) || 1}`;
    const resa = await lxEmailReserver(env, { salonId: d.salon_id, to: email, toName: [d.client_prenom, d.client_nom].filter(Boolean).join(" "), subject: m.sujet, html: m.html, dedupKey: cle });
    if (resa.doublon) res.email = "deja";
    else {
      let envoi = null;
      try { envoi = await brevoSendEmail(env, { to: email, toName: [d.client_prenom, d.client_nom].filter(Boolean).join(" "), senderName: String(salon.nom || "Luxyra").slice(0, 70), replyTo: salon.email || undefined, subject: m.sujet, htmlContent: m.html, textContent: m.texte }); }
      catch (e) { envoi = { code: "exception", message: String((e && e.message) || e) }; }
      if (envoi && envoi.messageId) { res.email = "envoye"; if (_refusDernier) { try { await lxSmRpc(env, "lx_sm_fil_email_fait", { p_demande: d.id, p_dernier: _refusDernier }); } catch (_) {} } }
      else {
        res.email = "echec";
        if (resa.cle) { try { await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/messaging_log?dedup_key=eq.${encodeURIComponent(resa.cle)}`, { method: "DELETE", headers: _sbHeaders(env) }); } catch (_) {} }
        await reportWorkerError(env, "worker:rdv-demande-notifier", new Error("E-mail « " + type + " » refusé par Brevo"), { demande_id: d.id, reponse: JSON.stringify(envoi || {}).slice(0, 200) }, "warning");
      }
    }
  }
  // pas d'e-mail utilisable : SMS court (proposition / relance), mêmes règles et crédits que les SMS de l'établissement
  if (res.email !== "envoye" && res.email !== "deja" && m.sms && d.client_tel) {
    // 30/10/2026 contre-audit m4 : anti-doublon du SMS (un nouvel essai du notifier ne renvoie pas le SMS, payé par l'établissement)
    const cleSms = `${d.salon_id}|sur_mesure_${type}|${d.id}|${Number(d.envoi) || 1}|sms`;
    let reserve = false;
    try {
      const rl = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/messaging_log`, { method: "POST", headers: _sbHeaders(env, { Prefer: "return=minimal" }),
        body: JSON.stringify({ salon_id: d.salon_id, type: "sms", recipient: String(d.client_tel).slice(0, 40), content: ("Sur mesure : " + type).slice(0, 300), via: "brevo", context: "luxyra_auto", dedup_key: cleSms }) });
      if (rl.ok) reserve = true;
      else { const t = await rl.text().catch(() => ""); if (rl.status === 409 || /23505|duplicate key/i.test(t)) res.sms = "deja"; }
    } catch (_) {}
    if (res.sms !== "deja") {
      try {
        const rq = new Request("https://luxyra.fr/interne", { method: "POST", headers: { "Content-Type": "application/json", "x-lx-internal": env.SUPABASE_SERVICE_KEY },
          body: JSON.stringify({ telephone: d.client_tel, message: m.sms, salonName: salon.nom || "", salon_id: d.salon_id }) });
        const rs = await handleSmsCustom(rq, env);
        res.sms = rs.status < 300 ? "envoye" : "echec_" + rs.status;
      } catch (e) { res.sms = "echec"; }
      // échec : la réservation est libérée pour permettre un nouvel essai
      if (reserve && res.sms !== "envoye") { try { await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/messaging_log?dedup_key=eq.${encodeURIComponent(cleSms)}`, { method: "DELETE", headers: _sbHeaders(env) }); } catch (_) {} }
    }
  }
  if (d.client_luxyra_id && m.notif) {
    const n = await lxSmRpc(env, "lx_notifier_client", { p_client: d.client_luxyra_id, p_type: "sur_mesure_" + type, p_titre: m.notif.titre, p_texte: m.notif.texte, p_url: m.notif.url });
    res.notif = n.erreur === undefined;
  }
  return res;
}

// ============================================================
// 03/11/2026 — E-MAIL DE CONFIRMATION AUTOMATIQUE (réservation en ligne)
// Appelé par la base (déclencheur différé lx_prive.rdv_online_email_confirmation_auto, en-tête x-lx-internal) quand une
// réservation en ligne devient « confirmée » SANS action de l'établissement : confirmation automatique à la réservation, ou
// après le paiement en ligne (pending_payment -> confirmed). L'acceptation manuelle (pending -> confirmed) envoie déjà son
// propre message depuis l'application, et le « sur mesure » a son e-mail de confirmation (lxSmNotifier) : exclus ici.
// - une seule fois par réservation (clé messaging_log `${salon}|confirmation_resa_auto|${id}`, index unique) ;
// - e-mail transactionnel : envoyé quel que soit l'accord pour les offres ; adresse marquée « rejetée » -> rien ;
// - rappel L221-13 si le client a demandé l'exécution avant la fin du délai de rétractation.
// ============================================================
function lxConfAutoMessage(r, salon, msgSalon) {
  const prenom = String(r.client_prenom || "").trim();
  const nomSalon = String(salon.nom || "L'établissement");
  const acompte = Number(r.acompte_montant) || 0;
  const paye = r.acompte_paye === true;
  const empreinte = ["held", "pending"].includes(String(r.empreinte_status || "")) && Number(r.empreinte_amount) > 0;
  const items = Array.isArray(r.items) ? r.items : [];
  const aPartir = items.some((x) => x && x.a_partir_de === true);
  const domicile = r.lieu === "domicile";
  const retract = r.exec_avant_retractation === true
    ? "Vous avez demandé que la prestation soit réalisée avant la fin de votre délai de rétractation de 14 jours. "
      + (acompte > 0 ? "Si vous vous rétractez avant le rendez-vous, l’acompte vous est remboursé ; " : "Vous pouvez vous rétracter sans frais avant le rendez-vous ; ")
      + "une fois la prestation entièrement réalisée, vous ne pouvez plus vous rétracter."
    : "";
  const titreBadge = (t) => `<div style="text-align:center;margin:-6px 0 18px"><span style="display:inline-block;border:1px solid #c8a84e;background:#fbf6e8;color:#8a6a1a;border-radius:20px;padding:6px 16px;font-size:13px;font-weight:700">${t}</span></div>`;
  const ligne = (k, v) => `<tr><td style="padding:6px 0;color:#777">${k}</td><td style="padding:6px 0;text-align:right;font-weight:600">${v}</td></tr>`;
  const quand = `${lxSmDateFr(r.date_rdv, true)} à ${String(r.heure_rdv || "").slice(0, 5)}`;
  const prix = Number(r.service_prix) || 0;
  const adrDom = [r.client_adresse, [r.client_adresse_cp, r.client_adresse_ville].filter(Boolean).join(" ")].filter(Boolean).join(", ");
  const recap = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:14px;border:1px solid #e6dcc3;border-radius:12px;padding:8px 16px;background:#fbf9f4">`
    + ligne("Quand", ccEsc(quand)) + (Number(r.duree_minutes) > 0 ? ligne("Durée", lxSmDuree(r.duree_minutes)) : "")
    + (r.collaborateur_nom ? ligne("Avec", ccEsc(r.collaborateur_nom)) : "") + ligne("Prestation", ccEsc(r.service_nom || ""))
    + (domicile ? ligne("Lieu", "À domicile" + (adrDom ? " — " + ccEsc(adrDom) : "")) : "")
    + (prix > 0 ? ligne(aPartir ? "Prix (à partir de)" : "Prix", ccEur(prix)) : "")
    + (acompte > 0 ? ligne(paye ? "Acompte payé" : "Acompte (à régler)", ccEur(acompte)) : "")
    + (empreinte ? ligne("Empreinte bancaire", "Pré-autorisation de " + ccEur(r.empreinte_amount) + " (non débitée)") : "")
    + `</table>`;
  const maps = domicile ? "" : [salon.adresse, salon.cp, salon.ville].filter(Boolean).join(" ");
  const msg = String(msgSalon || "").trim().slice(0, 600);
  const corps = titreBadge("Rendez-vous confirmé") + `<p style="font-weight:700;margin:0 0 10px">Bonjour${prenom ? " " + ccEsc(prenom) : ""},</p>`
    + `<p>Votre rendez-vous ${domicile ? "à domicile " : ""}avec <b>${ccEsc(nomSalon)}</b> est confirmé.</p>` + recap
    + (aPartir ? `<p style="font-size:13px;color:#555">Prix indiqué « à partir de » : le prix final est fixé à l’établissement selon la prestation réalisée.</p>` : "")
    + (msg ? `<div style="border-left:3px solid #c8a84e;padding:4px 12px;margin:14px 0;color:#444;font-style:italic;font-size:14px">${ccEsc(msg).replace(/\n/g, "<br>")}</div>` : "")
    + (maps ? lxMailBouton("Itinéraire", "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(maps)) : "")
    + (retract ? `<p style="font-size:13px;color:#555">${ccEsc(retract)}</p>` : "")
    + `<p style="font-size:13px;color:#777">Un empêchement ? Prévenez l’établissement au plus tôt.${(r.client_luxyra_id || r.client_online_id) ? " Vous retrouvez ce rendez-vous dans votre espace Luxyra." : ""}</p>` + lxSmPiedSalon(salon);
  return {
    sujet: `Rendez-vous confirmé — ${nomSalon}`,
    html: lxMailLayout(corps, { salon: nomSalon }),
    texte: `Bonjour${prenom ? " " + prenom : ""},\n\nVotre rendez-vous ${domicile ? "à domicile " : ""}avec ${nomSalon} est confirmé : ${quand}${Number(r.duree_minutes) > 0 ? " (" + lxSmDuree(r.duree_minutes) + ")" : ""}${r.collaborateur_nom ? " avec " + r.collaborateur_nom : ""}.\nPrestation : ${r.service_nom || ""}${prix > 0 ? " — " + (aPartir ? "à partir de " : "") + ccEur(prix) : ""}${acompte > 0 ? (paye ? " — acompte payé " : " — acompte à régler ") + ccEur(acompte) : ""}.${msg ? "\n\n" + msg : ""}${retract ? "\n\n" + retract : ""}\n\nUn empêchement ? Prévenez l’établissement au plus tôt.\n\n${nomSalon}`,
  };
}
async function lxConfAutoEnvoyer(env, rdvId, opts) {
  opts = opts || {};
  const sel = "id,salon_id,status,client_email,client_prenom,client_nom,date_rdv,heure_rdv,duree_minutes,service_nom,service_prix,items,collaborateur_nom,acompte_montant,acompte_paye,empreinte_status,empreinte_amount,lieu,client_adresse,client_adresse_cp,client_adresse_ville,exec_avant_retractation,payment_intent_id,message,client_luxyra_id,client_online_id";
  const lire = async () => {
    const rr = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/rdv_online?id=eq.${encodeURIComponent(rdvId)}&select=${sel}&limit=1`, { headers: _sbHeaders(env) });
    const a = rr.ok ? await rr.json() : [];
    return Array.isArray(a) ? a[0] || null : null;
  };
  let r = await lire();
  if (!r) return { ok: true, ignore: "introuvable" };
  // paiement Stripe : laisse le temps à un ancien parcours « sur mesure » (v1) de rattacher sa demande avant de décider
  if (r.payment_intent_id && !opts.sansAttente) { await new Promise((ok) => setTimeout(ok, 3000)); r = (await lire()) || r; }
  if (r.status !== "confirmed") return { ok: true, ignore: "statut " + r.status };
  // 03/11/2026 : domicile = toujours validé par le pro, dont l'e-mail d'acceptation (app : _lxMessageCliente +
  // lxTexteRetractConfirm) contient déjà le rappel L221-13. La base ne déclenche jamais cette confirmation pour un
  // domicile (insertion forcée en attente, déclencheur limité à « attente de paiement -> confirmé ») : garde-fou seul.
  if (String(r.lieu || "salon") === "domicile" && r.acompte_paye !== true) return { ok: true, ignore: "domicile sans paiement" };
  if (String(r.date_rdv || "") < lxParisAujourdhui()) return { ok: true, ignore: "rdv passé" };
  const email = String(r.client_email || "").trim();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { ok: true, ignore: "sans e-mail" };
  // « sur mesure » : e-mail de confirmation propre (lxSmNotifier) -> jamais deux confirmations
  if (/^RDV sur mesure \(proposition #/.test(String(r.message || ""))) return { ok: true, ignore: "sur mesure" };
  for (const q of [`rdv_demandes?rdv_online_id=eq.${r.id}&select=id&limit=1`, `rdv_demande_paiements?rdv_online_id=eq.${r.id}&select=id&limit=1`]) {
    const rq = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/${q}`, { headers: _sbHeaders(env) });
    if (!rq.ok) return { ok: false, erreur: "lecture " + q.split("?")[0] };
    const aq = await rq.json();
    if (Array.isArray(aq) && aq.length) return { ok: true, ignore: "sur mesure" };
  }
  if (await lxEmailClientRejete(env, email)) return { ok: true, ignore: "adresse rejetée" };
  const salon = await supabaseGet(env, r.salon_id);
  if (!salon || salon.ferme_le) return { ok: true, ignore: "établissement indisponible" };
  let msgSalon = "";
  try {
    const rs = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/site_config?salon_id=eq.${r.salon_id}&select=message_confirmation&limit=1`, { headers: _sbHeaders(env) });
    const as = rs.ok ? await rs.json() : [];
    msgSalon = (Array.isArray(as) && as[0] && as[0].message_confirmation) || "";
  } catch (_) {}
  const m = lxConfAutoMessage(r, salon, msgSalon);
  if (opts.apercu) return { ok: true, apercu: m };
  const toName = [r.client_prenom, r.client_nom].filter(Boolean).join(" ");
  const cle = `${r.salon_id}|confirmation_resa_auto|${r.id}`;
  const resa = await lxEmailReserver(env, { salonId: r.salon_id, to: email, toName, subject: m.sujet, html: m.html, dedupKey: cle });
  if (resa.doublon) return { ok: true, email: "deja" };
  if (!resa.cle) return { ok: false, erreur: "réservation anti-doublon impossible" }; // jamais d'envoi sans verrou (pas de doublon possible)
  let envoi = null;
  try { envoi = await brevoSendEmail(env, { to: email, toName, senderName: String(salon.nom || "Luxyra").slice(0, 70), replyTo: salon.email || undefined, subject: m.sujet, htmlContent: m.html, textContent: m.texte }); }
  catch (e) { envoi = { code: "exception", message: String((e && e.message) || e) }; }
  if (envoi && envoi.messageId) return { ok: true, email: "envoye" };
  // 03/11/2026 (contre-audit) : verrou libéré SEULEMENT sur un vrai refus de Brevo (réponse avec un code d'erreur).
  // Exception réseau / réponse illisible : l'e-mail a pu partir -> verrou gardé (pas de doublon par le rattrapage).
  if (!envoi || envoi.code === "exception" || !envoi.code) {
    await reportWorkerError(env, "worker:confirmation-auto", new Error("E-mail de confirmation automatique : réponse Brevo incertaine (verrou gardé)"), { rdv_online_id: r.id, reponse: JSON.stringify(envoi || {}).slice(0, 200) }, "warning");
    return { ok: false, email: "incertain" };
  }
  await lxEmailLiberer(env, resa.cle);
  await reportWorkerError(env, "worker:confirmation-auto", new Error("E-mail de confirmation automatique refusé par Brevo"), { rdv_online_id: r.id, reponse: JSON.stringify(envoi || {}).slice(0, 200) }, "warning");
  return { ok: false, email: "echec" };
}
// ============================================================
// 05/11/2026 — Sortie de franchise de TVA programmée : e-mail de rappel la veille au titulaire du compte.
// Appelé par la base (lx_prive.franchise_sorties_traiter, tâche horaire « franchise-sorties », en-tête x-lx-internal).
// Une seule fois par établissement et par date d'effet (clé messaging_log `${salon}|franchise_rappel|${date}`).
// Le taux est appliqué AUTOMATIQUEMENT par le serveur le jour J (00:05, heure de Paris) : l'e-mail est une information.
// ============================================================
function lxFranchiseRappelMessage(salon, d) {
  const taux = String(Number(d.taux) || 0).replace(".", ",");
  const quand = lxSmDateFr(d.date_effet, false);
  const corps = `<p style="font-weight:700;margin:0 0 10px">Bonjour,</p>`
    + `<p>Comme vous l’avez programmé${d.programme_le ? " le " + ccEsc(d.programme_le) : ""}, <b>${ccEsc(salon.nom || "votre établissement")}</b> sort de la franchise de TVA <b>demain, ${ccEsc(quand)}</b>.</p>`
    + `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:14px;border:1px solid #e6dcc3;border-radius:12px;padding:8px 16px;background:#fbf9f4">`
    + `<tr><td style="padding:6px 0;color:#777">Date d’effet</td><td style="padding:6px 0;text-align:right;font-weight:600">${ccEsc(quand)}</td></tr>`
    + `<tr><td style="padding:6px 0;color:#777">Taux de TVA appliqué</td><td style="padding:6px 0;text-align:right;font-weight:600">${ccEsc(taux)} %</td></tr></table>`
    + `<p><b>Vous n’avez rien à faire :</b> Luxyra appliquera automatiquement ce taux à minuit, sur tous vos postes. Vos tickets afficheront la TVA à partir de demain ; les tickets déjà encaissés restent tels quels (sans TVA, mention art. 293 B).</p>`
    + `<p>Pensez à revoir vos prix TTC si vous voulez garder la même marge, et à signer votre <b>attestation de conformité de la caisse</b> dans Réglages, qui vous sera proposée dans l’application.</p>`
    + `<p style="font-size:13px;color:#777">Une erreur de date ou de taux ? Vous pouvez encore annuler ou modifier cette sortie aujourd’hui : Réglages › Caisse › « Je sors de la franchise ». En cas de doute, demandez à votre comptable.</p>`
    + lxMailBouton("Ouvrir Luxyra", "https://luxyra.fr/app");
  return {
    sujet: `Demain : TVA à ${taux} % pour ${String(salon.nom || "votre établissement").slice(0, 60)}`,
    html: lxMailLayout(corps, { titre: "Sortie de franchise de TVA" }),
    texte: `Bonjour,\n\n${salon.nom || "Votre établissement"} sort de la franchise de TVA demain (${quand}). Luxyra appliquera automatiquement la TVA à ${taux} % à minuit, sur tous vos postes. Les tickets déjà encaissés ne changent pas.\nPensez à revoir vos prix TTC et à signer votre attestation de caisse dans Réglages.\nUne erreur ? Vous pouvez encore annuler ou modifier aujourd'hui (Réglages › Caisse).\n\nLuxyra`
  };
}
async function handleFranchiseRappel(request, env) {
  if (!(await lxIsInternal(request, env))) return jsonResponse({ error: "Accès refusé" }, 403);
  const d = await readJsonBody(request);
  if (!/^[0-9a-f-]{36}$/i.test(String(d.salon_id || "")) || !/^\d{4}-\d{2}-\d{2}$/.test(String(d.date_effet || ""))
      || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(d.to || "")) || !(Number(d.taux) > 0 && Number(d.taux) <= 30)) {
    return jsonResponse({ error: "Paramètres invalides" }, 400);
  }
  try {
    const salon = await supabaseGet(env, String(d.salon_id));
    if (!salon || salon.ferme_le) return jsonResponse({ ok: true, ignore: "établissement indisponible" });
    const m = lxFranchiseRappelMessage(salon, d);
    if (d.apercu === true) return jsonResponse({ ok: true, apercu: m });
    const to = String(d.to).trim();
    const cle = `${salon.id}|franchise_rappel|${d.date_effet}`;
    // 2026-11-05 (6.8.10) : le serveur ne marque le rappel « envoyé » qu'après cette confirmation (sinon nouvel essai, 3 au plus)
    const confirmer = async () => { try { await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/rpc/lx_franchise_rappel_confirme`, { method: "POST", headers: { ..._sbHeaders(env), "Content-Type": "application/json" }, body: JSON.stringify({ p_salon: salon.id, p_date: String(d.date_effet) }) }); } catch (_) {} };
    const resa = await lxEmailReserver(env, { salonId: salon.id, to, subject: m.sujet, html: m.html, dedupKey: cle });
    if (resa.doublon) { await confirmer(); return jsonResponse({ ok: true, email: "deja" }); }
    if (!resa.cle) return jsonResponse({ ok: false, erreur: "réservation anti-doublon impossible" }, 500);
    let envoi = null;
    try { envoi = await brevoSendEmail(env, { to, senderName: "Luxyra", subject: m.sujet, htmlContent: m.html, textContent: m.texte }); }
    catch (e) { envoi = { code: "exception", message: String((e && e.message) || e) }; }
    if (envoi && envoi.messageId) { await confirmer(); return jsonResponse({ ok: true, email: "envoye" }); }
    if (!envoi || envoi.code === "exception" || !envoi.code) {
      await reportWorkerError(env, "worker:franchise-rappel", new Error("Rappel de sortie de franchise : réponse Brevo incertaine (verrou gardé)"), { salon_id: salon.id }, "warning");
      return jsonResponse({ ok: false, email: "incertain" });
    }
    await lxEmailLiberer(env, resa.cle);
    await reportWorkerError(env, "worker:franchise-rappel", new Error("Rappel de sortie de franchise refusé par Brevo"), { salon_id: salon.id, reponse: JSON.stringify(envoi || {}).slice(0, 200) }, "warning");
    return jsonResponse({ ok: false, email: "echec" });
  } catch (e) {
    await reportWorkerError(env, "worker:franchise-rappel", e, { salon_id: d.salon_id }, "error");
    return jsonResponse({ ok: false, error: "Envoi impossible" }, 500);
  }
}
async function handleRdvOnlineConfirmationAuto(request, env) {
  if (!(await lxIsInternal(request, env))) return jsonResponse({ error: "Accès refusé" }, 403);
  const { rdv_online_id } = await readJsonBody(request);
  if (!/^[0-9a-f-]{36}$/i.test(String(rdv_online_id || ""))) return jsonResponse({ error: "Paramètres invalides" }, 400);
  try { return jsonResponse(await lxConfAutoEnvoyer(env, String(rdv_online_id))); }
  catch (e) { await reportWorkerError(env, "worker:confirmation-auto", e, { rdv_online_id }, "error"); return jsonResponse({ ok: false, error: "Envoi impossible" }, 500); }
}

async function handleRdvDemandeNotifier(request, env) {
  if (!(await lxIsInternal(request, env))) return jsonResponse({ error: "Accès refusé" }, 403);
  const { demande_id, type } = await readJsonBody(request);
  if (!/^[0-9a-f-]{36}$/i.test(String(demande_id || "")) || !["proposition", "confirmation", "relance", "expiree", "message", "refus"].includes(String(type))) return jsonResponse({ error: "Paramètres invalides" }, 400);
  // 15/12/2026 (7.0.8) : « message » = nouveau(x) message(s) de l'établissement dans le fil de la demande (e-mail regroupé par la base)
  if (String(type) === "message") {
    try { return jsonResponse(await lxSmNotifierMessage(env, String(demande_id))); }
    catch (e) { await reportWorkerError(env, "worker:rdv-demande-notifier", e, { demande_id, type }, "error"); return jsonResponse({ ok: false, error: "Envoi impossible" }, 500); }
  }
  try { return jsonResponse(await lxSmNotifier(env, String(demande_id), String(type))); }
  catch (e) { await reportWorkerError(env, "worker:rdv-demande-notifier", e, { demande_id, type }, "error"); return jsonResponse({ ok: false, error: "Envoi impossible" }, 500); }
}

// Annuler la proposition / proposer un autre horaire (propriétaire de l'établissement). Un paiement en cours est d'abord expiré
// chez Stripe ; s'il vient d'être PAYÉ, rien n'est annulé (le rendez-vous va apparaître).
async function handleRdvDemandeSalonAction(request, env) {
  const { demande_id, op } = await readJsonBody(request);
  if (!/^[0-9a-f-]{36}$/i.test(String(demande_id || "")) || !["annuler", "reproposer"].includes(String(op))) return jsonResponse({ error: "Paramètres invalides" }, 400);
  const r = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/rdv_demandes?id=eq.${encodeURIComponent(demande_id)}&select=id,salon_id,status,checkout_session_id,checkout_expires_at,confirm_claim_at&limit=1`, { headers: _sbHeaders(env) });
  const a = r.ok ? await r.json() : [];
  const d = Array.isArray(a) ? a[0] : null;
  if (!d) return jsonResponse({ error: "Demande introuvable" }, 404);
  const refus = await lxGuardSalon(request, env, d.salon_id); if (refus) return refus;
  if (d.status !== "proposed") return jsonResponse({ error: "Cette proposition n'est plus en attente : le client l'a peut-être déjà acceptée, refusée, ou elle a expiré.", status: d.status }, 409);
  if (d.confirm_claim_at && new Date(d.confirm_claim_at) > new Date(Date.now() - 3 * 60000)) return jsonResponse({ error: "Le client est en train de confirmer : réessayez dans quelques minutes." }, 409);
  if (d.checkout_session_id && d.checkout_expires_at && new Date(d.checkout_expires_at) > new Date()) {
    const salon = await supabaseGet(env, d.salon_id);
    const compte = (await lxChargesDirectes(env)) ? (salon && salon.stripe_connect_id) : null;
    const ex = await lxSmExpirerSession(env, d.checkout_session_id, compte);
    if (!ex || ex.error || ex.status !== "expired") {
      const s = await stripeAPI(env, `checkout/sessions/${encodeURIComponent(d.checkout_session_id)}`, null, "GET", compte);
      if (s && s.payment_status === "paid" && lxCaisseFormation(salon)) { // 7.0.16 : ce paiement ne donnera pas de rendez-vous
        const _inf = { type: "rdv_demande_acompte", objet: d.id, compte }, _rp = (await lxPaiementRendu(env, salon, s, compte, _inf)) || (await lxPaiementATraiter(env, salon, s, _inf)), _rj = await _rp.json();
        if (!_rj.rembourse) return jsonResponse({ error: "Le client a déjà payé l'acompte en ligne, mais votre caisse est en mode formation : ce paiement n'est pas enregistré et le rendez-vous n'est pas confirmé. " + (_rj.a_traiter ? "L'équipe Luxyra est prévenue et vous contactera." : "Réessayez dans quelques minutes ou contactez le support."), paye: true }, 409);
      } else
      if (s && (s.payment_status === "paid" || s.status === "complete")) return jsonResponse({ error: "Le client vient de payer l'acompte : le rendez-vous va apparaître dans votre planning.", paye: true }, 409);
    }
  }
  const patch = op === "annuler" ? { status: "cancelled_by_salon" } : { status: "pending", refuse_reason: null };
  const u = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/rdv_demandes?id=eq.${encodeURIComponent(d.id)}&status=eq.proposed`, { method: "PATCH", headers: _sbHeaders(env, { Prefer: "return=representation" }), body: JSON.stringify(patch) });
  const ua = u.ok ? await u.json().catch(() => []) : [];
  if (!Array.isArray(ua) || !ua.length) return jsonResponse({ error: "Cette proposition a changé entre-temps. La liste est actualisée." }, 409);
  return jsonResponse({ ok: true, status: ua[0].status });
}

// ============================================================
// HELPERS
// ============================================================
async function readJsonBody(request) {
  // Corps vide ou JSON invalide -> {} (au lieu d'un throw -> 500 + alerte monitoring)
  try { const _t = await request.text(); return _t ? JSON.parse(_t) : {}; }
  catch (_e) { return {}; }
}

// ============================================================
// CHARGES DIRECTES (2026-10-09, décision Alexandre)
// Les paiements des clients sont créés SUR le compte Stripe du salon : frais Stripe, litiges et
// remboursements chez le salon ; le compte Luxyra ne porte que les abonnements et les packs SMS.
// Interrupteur app_config.stripe_charges_directes (false tant que le webhook « comptes connectés »
// n'est pas branché). Les anciens paiements (stripe_account NULL) restent gérés sur la plateforme.
// ============================================================
let _lxDirectCache = { v: null, t: 0 };
async function lxChargesDirectes(env) {
  if (_lxDirectCache.v !== null && Date.now() - _lxDirectCache.t < 60000) return _lxDirectCache.v;
  let v = false;
  try {
    const r = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/app_config?id=eq.1&select=config`, { headers: _sbHeaders(env) });
    const a = r.ok ? await r.json() : [];
    v = !!(a && a[0] && a[0].config && a[0].config.stripe_charges_directes === true);
  } catch (_) {}
  _lxDirectCache = { v, t: Date.now() };
  return v;
}
// Lit une session Checkout où qu'elle soit : compte du salon d'abord, puis plateforme (anciens paiements).
async function lxSessionOu(env, sessionId, comptes) {
  const essais = [...new Set((comptes || []).filter(Boolean))].concat([null]);
  for (const c of essais) {
    const s = await stripeAPI(env, `checkout/sessions/${encodeURIComponent(sessionId)}`, null, "GET", c);
    if (s && s.id && !s.error) return { session: s, compte: c };
  }
  return { session: null, compte: null };
}
// ============================================================
// 28/12/2026 (7.0.16) — PAIEMENTS EN LIGNE FERMÉS TANT QUE LA CAISSE EST EN MODE FORMATION (salons.mode_caisse = 'test')
// Un encaissement en ligne réel reçu pendant la formation serait enregistré comme un essai, puis retiré à la mise en service.
// 1) CRÉATION d'un paiement pour le compte d'un établissement : refusée avant tout appel à Stripe et toute écriture en base.
// 2) FINALISATION d'un paiement déjà fait (page ouverte avant le blocage) : RIEN n'est enregistré, rien n'est annulé ni
//    remboursé en silence -> alerte « critique » à l'administration, une seule par paiement, avec de quoi le rembourser. Alerte
//    impossible à écrire -> 5xx : Stripe renvoie l'évènement. Suite prévue : REMBOURSER (le rendez-vous en attente est effacé la nuit).
// 3) Un paiement COMMENCÉ en formation puis remboursé n'est jamais enregistré, même caisse en service depuis (lxPaiementRendu).
// 4) Un paiement commencé en caisse réelle n'est pas concerné : mêmes enregistrements, mêmes réponses, aucun appel à Stripe en plus.
// Non concernés : abonnement Luxyra, packs SMS, remboursements, libération d'une empreinte.
// Les textes sont lus par les clients : jamais « formation », « essai » ni « test ».
// ============================================================
const LX_VENTE_FERMEE = "La vente en ligne n'est pas encore ouverte pour cet établissement.";
const LX_PAIEMENT_FERME = "Le paiement en ligne n'est pas encore ouvert pour cet établissement. Aucun paiement n'a été effectué.";
function lxCaisseFormation(salon) { return !!salon && String(salon.mode_caisse || "") === "test"; }
// Paiement COMMENCÉ pendant le mode formation ? (décision du dirigeant du 28/12/2026) Date de création de la session chez Stripe comparée à la
// date de mise en service (salons.mode_reel_depuis, posée par la base au passage en caisse réelle). Caisse encore en formation : oui.
// Caisse réelle sans date (ancien compte) ou date de session absente : non, la caisse réelle garde exactement son fonctionnement d'origine.
// Marge de 5 s en faveur de la caisse réelle : Stripe arrondit à la seconde inférieure et les deux horloges ne sont pas la même.
const LX_MARGE_FORMATION_MS = 5000;
function lxCommenceEnFormation(salon, session) {
  if (!salon) return false;
  if (lxCaisseFormation(salon)) return true;
  const reel = salon.mode_reel_depuis ? Date.parse(salon.mode_reel_depuis) : NaN, cree = Number(session && session.created) * 1000;
  return Number.isFinite(reel) && cree > 0 && cree + LX_MARGE_FORMATION_MS <= reel;
}
function lxConnectPret(salon) { return !!(salon && salon.stripe_connect_id && ["active", "enabled", "payouts_pending"].includes(String(salon.stripe_connect_status || ""))); }
function lxRefusPaiementFerme(texte) { return jsonResponse({ error: texte || LX_PAIEMENT_FERME, code: "paiement_en_ligne_ferme" }, 403); }
// Signalement VÉRIFIÉ d'un paiement à traiter à la main (contre-vérification, M1 et M2). Renvoie normalement une fois l'alerte en base ; sinon
// lève une erreur « à rejouer » (le webhook répond alors 5xx et Stripe renvoie l'évènement, au plus pendant 3 jours).
// Le message suffit pour rembourser : il commence par la référence Stripe (une ligne par paiement dans « À réparer », un e-mail par paiement).
// Une seule alerte par paiement : relue avant d'écrire, et garantie par l'index server_errors_paiement_a_traiter (script 1). Gravité
// « critical » exigée à la lecture : un visiteur peut signaler une erreur, jamais avec cette gravité (il ne peut donc pas masquer une alerte).
const LX_SRC_A_TRAITER = "worker:paiement-caisse-formation";
async function lxAlertePaiement(env, champ, valeur) {
  if (!valeur) return null;
  let a = null;
  try { const r = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/server_errors?select=id,context&severity=eq.critical&context->>${champ}=eq.${encodeURIComponent(valeur)}&context->>paiement_a_traiter=not.is.null&limit=1`, { headers: _sbHeaders(env) }); a = r.ok ? await r.json() : null; } catch (_) { a = null; }
  if (!Array.isArray(a)) throw lxARejouer("Alertes de paiement illisibles : état inconnu, rien n'est modifié");
  return a[0] || null;
}
function lxPiDe(session) { const p = session && session.payment_intent; return p ? String(p.id || p) : ""; }
async function lxSignalerPaiement(env, salon, session, infos) {
  const i = infos || {}, sid = String((session && session.id) || ""), pi = lxPiDe(session);
  if (await lxAlertePaiement(env, "paiement_a_traiter", sid)) return;
  const nature = { acompte: "acompte de réservation", empreinte: "empreinte de carte", click_collect: "commande" + (i.numero ? " n° " + i.numero : ""), rdv_demande_acompte: "acompte d'un rendez-vous sur mesure", bon_cadeau: "bon cadeau", carte_abo: "carte d'abonnement" }[i.type] || "paiement";
  const quand = new Date((Number(session && session.created) || Math.floor(Date.now() / 1000)) * 1000).toLocaleString("fr-FR", { timeZone: "Europe/Paris", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
  const montant = ((Number(session && session.amount_total) || 0) / 100).toFixed(2).replace(".", ",") + " €";
  const enForm = lxCaisseFormation(salon) ? "alors que sa caisse est en mode formation" : "alors que sa caisse était en mode formation";
  const message = (i.empreinte ? "Empreinte Stripe à annuler " : i.partiel ? "Paiement Stripe à vérifier " : "Paiement Stripe à rembourser ") + (pi || sid) + " : " + nature + ", " + montant + ", " + quand + ", établissement « " + String((salon && salon.nom) || "?").slice(0, 80) + " ». "
    + (i.partiel ? "Remboursé en partie dans Stripe avant d'être enregistré : rien n'est enregistré en caisse. Rembourser le reste dans le compte Stripe de l'établissement."
      : i.empreinte ? "Prise " + enForm + " : rien n'est enregistré, rien n'est débité. L'annuler dans le compte Stripe de l'établissement."
      : (lxCaisseFormation(salon) ? "Reçu " : "Commencé ") + enForm + " : rien n'est enregistré ni remboursé. Le rembourser dans le compte Stripe de l'établissement.")
    + " Coordonnées du client : dans Stripe, sur ce paiement. Prévenir le client et l'établissement.";
  let id = null;
  try {
    const r = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/rpc/report_server_error`, { method: "POST", headers: _sbHeaders(env), body: JSON.stringify({ p_source: LX_SRC_A_TRAITER, p_message: message, p_severity: "critical", p_stack: null, p_salon_id: (salon && salon.id) || null,
      p_context: { paiement_a_traiter: sid, session: sid, payment_intent: pi || null, type: i.type || null, objet: i.objet || null, compte: i.compte || null, montant: (Number(session && session.amount_total) || 0) / 100, salon_id: (salon && salon.id) || null, etablissement: (salon && salon.nom) || null } }) });
    id = r.ok ? await r.json() : null;
  } catch (_) { id = null; }
  // null : la base n'a rien écrit (panne, ou même alerte écrite au même instant par un autre appel) -> relue avant de conclure
  if (!(Number(id) > 0) && !(await lxAlertePaiement(env, "paiement_a_traiter", sid))) throw lxARejouer("Alerte du paiement " + (pi || sid) + " non enregistrée : évènement à renvoyer");
}
// Ce que lit le client. Vrai mot pour mot : le paiement est reçu, l'alerte est écrite (sinon LX_MSG_EN_COURS), et la suite est la procédure
// de MISE_EN_PRODUCTION.md (Luxyra joint l'établissement et le client ; remboursement si la vente n'est pas honorée).
const LX_MSG_EN_COURS = "Votre paiement a bien été reçu, mais son enregistrement n'est pas terminé. Ne payez pas une seconde fois. Si vous n'avez pas de confirmation d'ici demain, contactez l'établissement.";
const LX_MSG_REMBOURSE = "Ce paiement a été remboursé : rien n'est enregistré. Le remboursement apparaît sur votre compte sous quelques jours. Contactez l'établissement si besoin.";
function lxMsgATraiter(type) {
  if (type === "empreinte") return "Votre carte n'a pas été débitée, mais votre rendez-vous n'est pas confirmé. L'équipe Luxyra est prévenue : l'établissement ou Luxyra vous recontactera. Ne recommencez pas.";
  const [quoi, objet] = type === "bon_cadeau" ? ["votre bon cadeau n'a pas pu être émis", "votre achat"] : type === "carte_abo" ? ["votre carte d'abonnement n'est pas activée", "votre achat"]
    : type === "click_collect" ? ["votre commande n'est pas confirmée", "votre commande"] : ["votre rendez-vous n'est pas confirmé", "votre rendez-vous"];
  return `Votre paiement a bien été reçu, mais ${quoi}. L'équipe Luxyra est prévenue : l'établissement ou Luxyra vous recontactera. Si ${objet} ne peut pas être honoré${type === "click_collect" ? "e" : ""}, vous serez remboursé. Ne payez pas une seconde fois.`;
}
function lxReponseEnCours(infos) {
  const e = !!(infos && infos.empreinte);
  return jsonResponse({ ok: false, error: e ? "Votre carte n'a pas été débitée, mais l'enregistrement de votre rendez-vous n'est pas terminé. Ne recommencez pas. Si vous n'avez pas de confirmation d'ici demain, contactez l'établissement." : LX_MSG_EN_COURS, paiement_recu: !e, en_cours: true, code: "paiement_en_cours" }, 503);
}
// Paiement (ou empreinte) déjà fait chez Stripe et non enregistrable : alerte écrite -> 409 « à traiter » ; alerte impossible -> 503 (rejoué)
async function lxPaiementATraiter(env, salon, session, infos) {
  try { await lxSignalerPaiement(env, salon, session, infos); } catch (_) { return lxReponseEnCours(infos); }
  return jsonResponse({ ok: false, paiement_recu: !(infos && infos.empreinte), a_traiter: true, code: "paiement_a_traiter", error: lxMsgATraiter(infos && infos.type) }, 409);
}
// AVANT le premier enregistrement d'un paiement COMMENCÉ EN FORMATION (donc avant tout ticket) : l'argent est-il toujours là ? (contre-
// vérification, M3 : un paiement remboursé à la main, puis page de retour rechargée ou évènement renvoyé, devenait une recette). null =
// continuer ; sinon la réponse à rendre. État illisible -> 503, rien n'est décidé. Appelée seulement si le paiement n'est pas déjà enregistré.
// Paiement commencé en caisse réelle : null tout de suite, Stripe n'est pas interrogé (établissement illisible : exception, comme les appelants).
// « etab » : identifiant de l'établissement, ou sa ligne déjà lue.
async function lxPaiementRendu(env, etab, session, compte, infos, http) {
  const pi = lxPiDe(session); if (!pi) return null;
  const salon = etab && typeof etab === "object" ? etab : await lxLireEtablissement(env, etab);
  if (!lxCommenceEnFormation(salon, session)) return null;
  const rendu = () => jsonResponse({ ok: false, rembourse: true, code: "paiement_rembourse", error: infos && infos.empreinte ? "Cette autorisation de carte a été annulée : votre carte n'a pas été débitée et rien n'est enregistré. Contactez l'établissement si besoin." : LX_MSG_REMBOURSE }, http || 409);
  if (infos && infos.empreinte) {
    const p = await stripeAPI(env, `payment_intents/${encodeURIComponent(pi)}`, null, "GET", compte || null).catch(() => null);
    if (!p || p.error || !p.status) return lxReponseEnCours(infos);
    return p.status === "canceled" ? rendu() : null;
  }
  const f = await lxRemboursementsFaits(env, pi, compte || null);
  if (!f) return lxReponseEnCours();
  if (!(f.total > 0)) return null;
  if (f.total >= (Number(session.amount_total) || 0)) return rendu();
  return await lxPaiementATraiter(env, salon, session, Object.assign({}, infos, { partiel: true }));
}
// Webhook « comptes connectés » : bon cadeau et carte d'abonnement sont finalisés par une fonction de la base ; le contrôle est fait
// ici aussi, avant de la lui confier. Renvoie null (continuer) ou la réponse (« à traiter », « remboursé », 503). Base illisible -> exception (Stripe rejoue).
async function lxBonOuCarteATraiter(env, session, compte) {
  const md = (session && session.metadata) || {}, uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!uuid.test(String(md.salon_id || ""))) return null;
  const salon = await lxLireEtablissement(env, md.salon_id);
  if (!lxCommenceEnFormation(salon, session)) return null;
  const bon = md.type === "bon_cadeau", id = String((bon ? md.bc_id : (md.carte_abo_id || md.rdv_id)) || ""); let absent = false;
  if (uuid.test(id)) {
    const r = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/${bon ? "cartes_cadeaux?select=payment_status" : "cartes_abo_clients?select=status"}&id=eq.${id}&limit=1`, { headers: _sbHeaders(env) });
    if (!r.ok) throw new Error("lecture " + r.status);
    const x = (await r.json())[0];
    if (x && (bon ? x.payment_status === "paid" : x.status === "active")) return null; // déjà enregistré : la fonction répond « déjà fait »
    absent = !x; // retiré à la mise en service : à signaler avec de quoi rembourser
  }
  const infos = { type: md.type, objet: id, compte };
  const rendu = await lxPaiementRendu(env, salon, session, compte, infos); if (rendu) return rendu;
  return lxCaisseFormation(salon) || absent ? await lxPaiementATraiter(env, salon, session, infos) : null;
}

// Paramètres Checkout d'un paiement de client : direct (sur le compte du salon) ou ancien mode destination.
function lxParamsPaiementSalon(params, direct, connectId) {
  if (!direct) params["payment_intent_data[transfer_data][destination]"] = connectId;
  return params;
}

// 2026-10-13 : page de paiement d'un salon aux couleurs Luxyra, avec le nom et le logo du salon (logo Luxyra sinon)
function lxBrandingSalon(params, salon) {
  if (!params || !salon) return params;
  const logoOk = typeof salon.logo === "string" && (/^data:image\/(png|jpe?g|webp);base64,/.test(salon.logo) || /^https:\/\//.test(salon.logo));
  params["branding_settings[display_name]"] = String(salon.nom || "Luxyra").slice(0, 100);
  params["branding_settings[logo][type]"] = "url";
  params["branding_settings[logo][url]"] = logoOk ? `https://luxyra.fr/api/salon-logo/${salon.id}.png?v=${String(salon.logo).length}` : "https://luxyra.fr/luxyra-logo.png";
  params["branding_settings[button_color]"] = "#c8a84e";
  params["branding_settings[background_color]"] = "#0b0b0b";
  params["branding_settings[border_style]"] = "rounded";
  params["branding_settings[font_family]"] = "inter";
  return params;
}
async function handleSalonLogo(id, env) {
  try {
    if (!/^[0-9a-f-]{36}$/i.test(id)) return Response.redirect("https://luxyra.fr/luxyra-logo.png", 302);
    const r = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/salons_public?id=eq.${id}&select=logo`, { headers: _sbHeaders(env) });
    const d = r.ok ? await r.json() : [];
    const logo = d && d[0] ? String(d[0].logo || "") : "";
    const m = logo.match(/^data:(image\/(?:png|jpe?g|webp));base64,(.+)$/);
    if (m) {
      const bin = Uint8Array.from(atob(m[2]), (c) => c.charCodeAt(0));
      return new Response(bin, { headers: { "Content-Type": m[1], "Cache-Control": "public, max-age=86400" } });
    }
    if (/^https:\/\//.test(logo)) return Response.redirect(logo, 302);
  } catch (_) {}
  return Response.redirect("https://luxyra.fr/luxyra-logo.png", 302);
}

async function stripeAPI(env, endpoint, params, method = "POST", compte = null, idemKey = null) {
  const options = { method, headers: { Authorization: `Bearer ${env.STRIPE_SECRET_KEY}` } };
  // 2026-10-09 : appel « au nom » du compte Stripe d'un salon (charges directes)
  if (compte) options.headers["Stripe-Account"] = String(compte);
  // 2026-10-14 audit : clé d'idempotence Stripe (un même remboursement rejoué = le même objet, jamais deux)
  if (idemKey && method === "POST") options.headers["Idempotency-Key"] = String(idemKey).slice(0, 255);
  if (params && method === "POST") {
    options.headers["Content-Type"] = "application/x-www-form-urlencoded";
    options.body = new URLSearchParams(params).toString();
  }
  const _resp = await fetch(`https://api.stripe.com/v1/${endpoint}`, options);
  const _txt = await _resp.text();
  if (!_txt) return { error: { type: "upstream_non_json", message: "Réponse Stripe vide (HTTP " + _resp.status + ")", http_status: _resp.status, raw: "" } };
  let _res;
  try { _res = JSON.parse(_txt); }
  catch (_e) { return { error: { type: "upstream_non_json", message: "Réponse Stripe non-JSON (HTTP " + _resp.status + ")", http_status: _resp.status, raw: String(_txt).slice(0, 200) } }; }
  // 2026-10-13 : si Stripe refuse l'habillage (logo illisible…), on réessaie SANS habillage : un paiement ne doit jamais échouer pour une question de design
  if (_res && _res.error && params && method === "POST" && Object.keys(params).some((k) => k.startsWith("branding_settings["))) {
    const p2 = {}; Object.keys(params).forEach((k) => { if (!k.startsWith("branding_settings[")) p2[k] = params[k]; });
    console.warn("branding refusé, nouvel essai sans habillage:", _res.error.message);
    return await stripeAPI(env, endpoint, p2, method, compte);
  }
  // 01/11 (contre-audit S2c) : statut HTTP toujours joint à une erreur Stripe (429, 401, 5xx distinguables)
  if (_res && _res.error && typeof _res.error === "object" && _res.error.http_status == null) _res.error.http_status = _resp.status;
  return _res;
}

// 01/11/2026 (contre-audit S2 I-3) : clé d'idempotence avec tranche de 10 min — Stripe garde aussi la réponse d'ÉCHEC d'une clé
// pendant 24 h ; une tranche courte permet de réessayer après correction (ex. solde Connect réapprovisionné) sans double
// remboursement (les appelants vérifient en plus les remboursements déjà faits).
function lxIdemTranche(cle) { return String(cle) + "_t" + Math.floor(Date.now() / 6e5); }
// Remboursements déjà faits (non échoués) sur un paiement : { total (centimes), premier (id) } — null si lecture impossible
async function lxRemboursementsFaits(env, piId, compte, rdvId) {
  try {
    const ex = await stripeAPI(env, `refunds?payment_intent=${encodeURIComponent(piId)}&limit=100`, null, "GET", compte || null);
    if (!ex || !Array.isArray(ex.data)) return null;
    // 01/11 (contre-audit S2b I-1) : rdvId fourni -> seuls les remboursements faits par Luxyra pour CE RDV comptent
    // (un remboursement fait à la main dans Stripe ou par l'admin ne doit pas faire croire qu'un partiel est déjà fait)
    const ok = ex.data.filter((x) => x && x.id && !["failed", "canceled"].includes(String(x.status || ""))
      && (!rdvId || (x.metadata && String(x.metadata.rdv_id || "") === String(rdvId))));
    // Stripe liste du plus récent au plus ancien : « premier » = le remboursement le plus récent
    return { total: ok.reduce((a, x) => a + (Number(x.amount) || 0), 0), premier: ok[0] ? ok[0].id : null, statut: ok[0] ? ok[0].status : null, n: ok.length };
  } catch (_) { return null; }
}
// Erreur Stripe « à rejouer » (course entre deux appels ou panne passagère) : on ne doit rien enregistrer
function lxStripeErreurTransitoire(r) {
  const e = r && r.error; if (!e) return false;
  return e.code === "idempotency_key_in_use" || e.type === "api_error" || e.type === "upstream_non_json" || (Number(e.http_status) >= 500);
}

async function getOrCreateStripeCustomer(env, email, salonId) {
  try {
    const salon = await supabaseGet(env, salonId);
    if (salon?.stripe_customer_id) return salon.stripe_customer_id;
    if (!salon) return null;
    // 01/11/2026 (audit global serveur B1) : JAMAIS de recherche par l'e-mail envoyé par le navigateur (un établissement
    // pouvait se rattacher le client Stripe d'un autre). Seul un client portant metadata.salon_id = cet établissement est repris.
    const _sid = String(salonId || "");
    if (/^[0-9a-f-]{36}$/i.test(_sid)) {
      try {
        const found = await stripeAPI(env, `customers/search?query=${encodeURIComponent(`metadata['salon_id']:'${_sid}'`)}&limit=1`, null, "GET");
        const c0 = found?.data?.[0];
        if (c0 && c0.metadata && c0.metadata.salon_id === _sid && !c0.deleted) {
          try { await stripeAPI(env, `customers/${c0.id}`, { "preferred_locales[0]": "fr" }); } catch (_) {}
          await supabaseUpdate(env, salonId, { stripe_customer_id: c0.id });
          return c0.id;
        }
      } catch (_) {}
    }
    // e-mail pris en base (celui de l'établissement) ; celui de la requête n'est qu'un repli pour un compte sans e-mail enregistré
    const emailFact = String(salon.email || email || "").trim();
    const customer = await stripeAPI(env, "customers", { email: emailFact, "metadata[salon_id]": salonId, name: salon?.nom || emailFact, "preferred_locales[0]": "fr" }); // 31/10 : e-mails Stripe en français
    if (!customer?.id) return null;
    await supabaseUpdate(env, salonId, { stripe_customer_id: customer.id });
    return customer.id;
  } catch(e) { return null; }
}

// 2026-10-31 (contre-audit 4 B3 / 5 R1, R3) : annule un abonnement en double ; rembourse sa facture payée SEULEMENT s'il a
// été créé il y a moins de 24 h (deux paiements le même jour). Jamais pour un abonnement ancien (résilié puis réabonné).
// Pas de mécanisme d'avoir automatique sur factures_luxyra : l'alerte donne la facture à annuler par un avoir manuel.
async function lxAnnulerAbonnementDouble(env, salonId, sub, gardeId) {
  const subId = sub && sub.id;
  if (!subId) return;
  try {
    if (String(sub.status || "") !== "canceled") await stripeAPI(env, `subscriptions/${encodeURIComponent(subId)}`, null, "DELETE");
  } catch (e) { console.warn(`[abonnement double] annulation ${subId}:`, e?.message); }
  if (!(Number(sub.created) > 0 && (Date.now() / 1000 - Number(sub.created)) < 86400 && sub.latest_invoice)) return;
  try {
    const _inv = await stripeAPI(env, `invoices/${encodeURIComponent(String(sub.latest_invoice))}?expand[]=payments`, null, "GET");
    const _pay = _inv && _inv.payments && Array.isArray(_inv.payments.data) && _inv.payments.data[0] && _inv.payments.data[0].payment;
    const _pi = (_inv && _inv.payment_intent) || (_pay && _pay.payment_intent) || null;
    const _ch = (_inv && _inv.charge) || (_pay && _pay.charge) || null;
    if (_inv && !_inv.error && _inv.status === "paid" && Number(_inv.amount_paid) > 0 && (_pi || _ch)) {
      const meta = { reason: "duplicate", "metadata[salon_id]": salonId, "metadata[motif]": "abonnement_double" };
      const _ref = await stripeAPI(env, "refunds", _pi ? { payment_intent: String(_pi), ...meta } : { charge: String(_ch), ...meta }, "POST", null, "lx-abo-double-" + subId);
      // R3 : facture Luxyra correspondante (créée par invoice.paid) -> avoir à faire à la main
      let _num = "";
      try {
        const fr = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/factures_luxyra?select=numero&stripe_invoice_id=eq.${encodeURIComponent(String(_inv.id))}&limit=1`, { headers: _sbHeaders(env) });
        const fj = fr.ok ? await fr.json() : [];
        _num = Array.isArray(fj) && fj[0] && fj[0].numero ? String(fj[0].numero) : "";
      } catch (_) {}
      const _avoir = " — AVOIR À ÉTABLIR À LA MAIN pour la facture Luxyra " + (_num || "(pas encore créée : facture Stripe " + _inv.id + ")");
      if (_ref && _ref.error) await reportWorkerError(env, "worker:abonnement-double", new Error("Remboursement de l'abonnement en double refusé : " + (_ref.error.message || "?")), { salon_id: salonId, doublon: subId, garde: gardeId, facture_stripe: _inv.id }, "critical");
      else await reportWorkerError(env, "worker:abonnement-double", new Error("Abonnement en double annulé et remboursé (" + (Number(_inv.amount_paid) / 100).toFixed(2) + " €)" + _avoir), { salon_id: salonId, doublon: subId, garde: gardeId, facture_stripe: _inv.id, facture_luxyra: _num || null }, "error");
    }
  } catch (eR) { await reportWorkerError(env, "worker:abonnement-double", eR, { salon_id: salonId, doublon: subId }, "critical"); }
}
async function updateSalonPlan(env, salonId, plan, subscriptionId, customerId) {
  // ANTI-DOUBLE-FACTURATION : si le salon avait déjà une sub différente, l'une des deux est un doublon.
  // 2026-10-31 (contre-audit 5, R1) : on lit d'abord l'abonnement ARRIVANT chez Stripe. Un évènement rejoué ou arrivé
  // en retard (abonnement déjà annulé, ou plus ancien que l'abonnement en place encore vivant) ne remplace plus rien :
  // avant, il annulait et remboursait le BON abonnement et laissait le salon sur un abonnement mort.
  const VIVANTS = ["active", "trialing", "past_due", "unpaid", "incomplete"];
  const salon = await lxLireEtablissement(env, salonId); // 27/12/2026 (m1) : illisible -> rien n'est décidé, Stripe renvoie l'évènement
  let _nouveau = null;
  try { _nouveau = await stripeAPI(env, `subscriptions/${encodeURIComponent(subscriptionId)}`, null, "GET"); } catch (_) { _nouveau = null; }
  const _nouveauLu = !!(_nouveau && !_nouveau.error && _nouveau.id);
  // 28/12/2026 (lot 2) : compte sans accès payant en cours et abonnement illisible : impossible de distinguer une souscription d'un renvoi ancien
  // -> Stripe renvoie l'évènement (lot 2b : aussi pour un essai, un impayé ou une suspension, jamais ouverts sans preuve)
  if (!_nouveauLu && salon && salon.status !== "active" && !lxStripeAbsent(_nouveau)) throw lxARejouer(`Abonnement ${subscriptionId} illisible chez Stripe, compte non actif : rien n'est modifié`);
  if (lxStripeAbsent(_nouveau)) { // lot 2b : abonnement inconnu de Stripe : rien n'a pu être payé
    await reportWorkerError(env, "worker:stripe-activation", new Error("Souscription ignorée : l'abonnement " + subscriptionId + " n'existe pas chez Stripe"), { salon_id: salonId, subscription: subscriptionId }, "error");
    return false;
  }
  if (_nouveauLu && _nouveau.status === "incomplete") throw lxARejouer(`Abonnement ${subscriptionId} pas encore payé : rien n'est modifié`); // lot 2b
  if (_nouveauLu && (_nouveau.status === "canceled" || _nouveau.status === "incomplete_expired")) {
    await reportWorkerError(env, "worker:abonnement-double", new Error("Évènement de paiement ignoré : l'abonnement " + subscriptionId + " est déjà « " + _nouveau.status + " » (rejeu ou doublon déjà traité)"), { salon_id: salonId, subscription: subscriptionId }, "warning");
    return false;
  }
  // 28/12/2026 (lot 2) : page de paiement ouverte avant une fermeture définitive : l'établissement reste fermé
  if (salon && salon.ferme_le) {
    await reportWorkerError(env, "worker:stripe-activation", new Error("Abonnement payé par un établissement fermé définitivement : l'arrêter et le rembourser dans Stripe"), { salon_id: salonId, subscription: subscriptionId, plan }, "critical");
    return false;
  }
  try {
    if (salon && salon.stripe_subscription_id && salon.stripe_subscription_id !== subscriptionId) {
      let _ancien = null;
      try { _ancien = await stripeAPI(env, `subscriptions/${encodeURIComponent(salon.stripe_subscription_id)}`, null, "GET"); } catch (_) {}
      const _ancienLu = !!(_ancien && !_ancien.error && _ancien.id);
      if (!_nouveauLu) {
        // lecture impossible : on n'annule RIEN (risque d'annuler le bon) ; activation quand même, alerte pour vérification à la main
        await reportWorkerError(env, "worker:abonnement-double", new Error("Abonnement " + subscriptionId + " illisible chez Stripe : aucun abonnement annulé, vérifier à la main un possible double abonnement (ancien " + salon.stripe_subscription_id + ")"), { salon_id: salonId, ancien: salon.stripe_subscription_id, nouveau: subscriptionId }, "critical");
      } else if (_ancienLu && VIVANTS.includes(String(_ancien.status)) && Number(_nouveau.created) > 0 && Number(_nouveau.created) < Number(_ancien.created)) {
        // R1 : l'arrivant est PLUS ANCIEN que l'abonnement en place, toujours vivant -> c'est l'arrivant le doublon.
        console.log(`[updateSalonPlan] ${subscriptionId} plus ancien que ${salon.stripe_subscription_id} : traité comme doublon, salon inchangé`);
        await lxAnnulerAbonnementDouble(env, salonId, _nouveau, salon.stripe_subscription_id);
        return false;
      } else {
        console.log(`[updateSalonPlan] Annule l'ancienne sub ${salon.stripe_subscription_id} (remplacée par ${subscriptionId})`);
        await lxAnnulerAbonnementDouble(env, salonId, _ancienLu ? _ancien : { id: salon.stripe_subscription_id }, subscriptionId);
      }
    }
  } catch (e) {
    console.warn("[updateSalonPlan] Anti-double-facturation check failed:", e?.message);
  }
  // 2026-10-31 (contre-audit 4, B4) : l'activation est vérifiée — payé mais resté suspendu = alerte critique
  // 26/12/2026 (n° 6) : page de paiement ouverte AVANT une suspension décidée par l'administration : abonnement enregistré, compte
  // laissé suspendu, alerte pour décider (réactiver ou rembourser)
  const _suspendu = lxSuspenduParAdmin(salon);
  if (_suspendu && salon.stripe_subscription_id !== subscriptionId) await reportWorkerError(env, "worker:stripe-activation", new Error("Abonnement payé par un compte suspendu par l'administration : le réactiver ou le rembourser"), { salon_id: salonId, subscription: subscriptionId, plan }, "critical");
  // 28/12/2026 (lot 2b) : souscription renvoyée en retard alors que cet abonnement est en impayé : ni l'accès, ni la caisse, ni la date du premier échec ne bougent
  const _enRetard = !!(salon && salon.status !== "active" && _nouveauLu && ["past_due", "unpaid"].includes(String(_nouveau.status)));
  const _act = await supabaseUpdate(env, salonId, {
    plan,
    ...(_suspendu || _enRetard ? {} : { status: "active" }),
    stripe_subscription_id: subscriptionId,
    stripe_customer_id: customerId,
    ...(_enRetard ? {} : { past_due_since: null })
  }, true);
  if (_act && !_act.ok && _act.status >= 500) throw lxARejouer(`Abonnement payé, établissement ${salonId} non mis à jour (HTTP ${_act.status})`);
  if (!_act || !_act.ok || !_act.n) {
    await reportWorkerError(env, "worker:stripe-activation", new Error("Abonnement payé mais établissement NON activé (HTTP " + (_act && _act.status) + ") : " + String((_act && _act.texte) || "").slice(0, 300)), { salon_id: salonId, subscription: subscriptionId, plan }, "critical");
  }
  return true;
}
async function updateSalonStatus(env, salonId, status) { await supabaseUpdate(env, salonId, { status }); }

async function supabaseGet(env, salonId) {
  const data = await (await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/salons?id=eq.${salonId}&select=*&limit=1`, {
    headers: { apikey: env.SUPABASE_SERVICE_KEY, Authorization: `Bearer ${env.SUPABASE_SERVICE_KEY}` }
  })).json();
  return data?.[0] || null;
}
// 27/12/2026 (m1) : lecture SÛRE d'un établissement. Base en panne -> erreur « à rejouer » (supabaseGet rend null, comme « introuvable »).
function lxARejouer(message) { const e = new Error(message); e.lxRejouer = true; return e; }
async function lxLireEtablissement(env, salonId) {
  let r, j = null;
  try { r = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/salons?id=eq.${encodeURIComponent(salonId)}&select=*&limit=1`, { headers: _sbHeaders(env) }); j = r.ok ? await r.json() : null; } catch (_) { j = null; }
  if (!Array.isArray(j)) throw lxARejouer(`Établissement ${salonId} illisible (HTTP ${r ? r.status : "réseau"}) : état inconnu, rien n'est modifié`);
  return j[0] || null;
}
async function lxEcrireEtablissement(env, salonId, champs) {
  let r = null;
  try { r = await supabaseUpdate(env, salonId, champs); } catch (_) {}
  if (r && r.ok) return;
  if (!r || r.status >= 500 || r.status === 429) throw lxARejouer(`Établissement ${salonId} non mis à jour (HTTP ${r ? r.status : "réseau"})`);
  await reportWorkerError(env, "worker:stripe-webhook", new Error(`Établissement non mis à jour : refus de la base (HTTP ${r.status})`), { salon_id: salonId, champs: Object.keys(champs) }, "critical");
}
// 28/12/2026 (lot 2) : un paiement ou un échec arrivé après la résiliation ne doit pas rouvrir le compte ; un réabonnement volontaire a un
// abonnement vivant, il continue de le rouvrir.
function lxStripeAbsent(r) { return !!(r && r.error && (String(r.error.code || "") === "resource_missing" || Number(r.error.http_status) === 404)); }
// Abonnement lu chez Stripe : null s'il n'existe pas ; réponse illisible -> évènement à renvoyer, rien n'est décidé.
async function lxLireAbonnement(env, subId) {
  const s = await stripeAPI(env, `subscriptions/${encodeURIComponent(subId)}`, null, "GET").catch(() => null);
  if (s && s.id === subId) return s;
  if (lxStripeAbsent(s)) return null;
  throw lxARejouer(`Abonnement ${subId} illisible chez Stripe : rien n'est modifié`);
}
async function lxStatutFacture(env, factureId) {
  const f = await stripeAPI(env, `invoices/${encodeURIComponent(factureId)}`, null, "GET").catch(() => null);
  if (f && f.id === factureId) return String(f.status || "");
  if (lxStripeAbsent(f)) return "";
  throw lxARejouer(`Facture ${factureId} illisible chez Stripe : rien n'est modifié`);
}
// 28/12/2026 (lot 2b) : que vaut un paiement reçu ? « a_jour » : le compte est (ou redevient) actif ; « termine » : abonnement terminé, statut
// inchangé ; « reste_du » : facture ancienne payée alors que la plus récente est encore à régler, statut inchangé.
async function lxVerdictPaiement(env, salon, subId, factureId) {
  if (!salon) return "a_jour";
  if (salon.ferme_le) return "termine";
  const autre = !!(subId && salon.stripe_subscription_id && salon.stripe_subscription_id !== subId);
  if (salon.status === "active" && !autre) return "a_jour"; // renouvellement normal : aucune lecture en plus
  const id = subId || (salon.status === "cancelled" ? null : salon.stripe_subscription_id);
  const s = id ? await lxLireAbonnement(env, id) : null;
  // abonnement du compte introuvable chez Stripe (jamais vu en pratique) : un compte impayé ou suspendu qui vient de payer retrouve l'accès
  if (!s ? !(id && id === salon.stripe_subscription_id && ["past_due", "suspended"].includes(salon.status)) : ["canceled", "incomplete_expired"].includes(String(s.status))) return "termine";
  if (s && ["past_due", "unpaid"].includes(String(s.status))) {
    const derniere = s.latest_invoice && typeof s.latest_invoice === "object" ? s.latest_invoice.id : s.latest_invoice;
    // au moindre doute, celui qui a payé retrouve l'accès : seule une facture plus récente ET ouverte le retient
    if (derniere && derniere !== factureId && await lxStatutFacture(env, String(derniere)) === "open") return "reste_du";
  }
  return "a_jour";
}
// 28/12/2026 (lot 2b) : un avis d'échec ne compte que si un abonnement déjà payé est réellement en retard chez Stripe. Rend "" si le compte est
// impayé, sinon la raison (écrite au journal admin).
async function lxEchecSansEffet(env, salon, subId, factureId) {
  if (salon.status === "cancelled" || salon.ferme_le) return "compte résilié ou fermé";
  if (!subId) return "facture hors abonnement";
  if (salon.is_free && (!salon.free_until || String(salon.free_until).slice(0, 10) >= new Date().toISOString().slice(0, 10))) return "plan offert en cours";
  // essai, ou essai terminé et suspendu : aucun paiement n'a jamais été reçu, ni l'accès ni le mode de caisse ne changent
  if (salon.status === "trial" || (salon.status === "suspended" && !lxSuspenduParAdmin(salon) && !salon.past_due_since)) return "aucun abonnement en cours sur ce compte";
  const s = await lxLireAbonnement(env, subId), st = s ? String(s.status) : "";
  if (!["past_due", "unpaid"].includes(st)) {
    // Stripe dit l'abonnement à jour mais cette facture encore due : lecture faite trop tôt -> l'évènement est relu plus tard
    if (["active", "trialing"].includes(st) && factureId && await lxStatutFacture(env, String(factureId)) === "open") throw lxARejouer(`Abonnement ${subId} à jour chez Stripe mais facture ${factureId} encore due : état à relire, rien n'est modifié`);
    return ["active", "trialing"].includes(st) ? "avis en retard, abonnement à jour" : "abonnement terminé ou pas encore actif";
  }
  // abonnement différent de celui du compte : sans effet si celui du compte est à jour
  if (salon.stripe_subscription_id && salon.stripe_subscription_id !== subId) {
    const sien = await lxLireAbonnement(env, salon.stripe_subscription_id);
    if (!sien || ["active", "trialing"].includes(String(sien.status))) return "autre abonnement que celui du compte";
  }
  return "";
}
// 27/12/2026 (m2) : une seule trace par objet Stripe, même si l'évènement est renvoyé. Rend true si la trace vient d'être écrite.
// Garantie par la base (index unique action + cible, 3_suspension_retour_essai.sql) ; lecture préalable et mémoire en complément.
const _lxTracesStripe = new Set();
async function lxTraceStripeExiste(env, action, objet) {
  const cible = "evenement-stripe:" + objet;
  if (_lxTracesStripe.has(action + "|" + cible)) return true;
  let j = null;
  try { const r = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/admin_log?select=id&action=eq.${encodeURIComponent(action)}&cible=eq.${encodeURIComponent(cible)}&limit=1`, { headers: _sbHeaders(env) }); j = r.ok ? await r.json() : null; } catch (_) { j = null; }
  if (!Array.isArray(j)) throw lxARejouer("Journal admin illisible");
  return j.length > 0;
}
async function lxTraceStripeUneFois(env, action, salonId, details, objet) {
  if (await lxTraceStripeExiste(env, action, objet)) return false;
  const cible = "evenement-stripe:" + objet; let r = null;
  try { r = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/admin_log`, { method: "POST", headers: _sbHeaders(env, { Prefer: "return=minimal" }), body: JSON.stringify({ action, salon_id: salonId, details: String(details || "").slice(0, 1000), cible }) }); } catch (_) {}
  if (!r || (!r.ok && r.status !== 409)) throw lxARejouer("Journal admin : écriture impossible");
  if (_lxTracesStripe.size > 500) _lxTracesStripe.clear();
  _lxTracesStripe.add(action + "|" + cible);
  return r.ok; // 409 : trace déjà écrite par un traitement simultané
}
async function supabaseUpdate(env, salonId, fields, verifier) {
  const r = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/salons?id=eq.${salonId}`, {
    method: "PATCH",
    headers: { apikey: env.SUPABASE_SERVICE_KEY, Authorization: `Bearer ${env.SUPABASE_SERVICE_KEY}`, "Content-Type": "application/json", Prefer: verifier ? "return=representation" : "return=minimal" },
    body: JSON.stringify(fields),
  });
  if (!verifier) return { ok: r.ok, status: r.status };
  // 2026-10-31 (B4) : résultat vérifié (refus d'un déclencheur, ou aucune ligne modifiée)
  const t = await r.text().catch(() => "");
  let n = 0; try { const j = JSON.parse(t); n = Array.isArray(j) ? j.length : 0; } catch (_) {}
  return { ok: r.ok, status: r.status, n, texte: r.ok ? "" : t };
}
// Helper: patch site_config (factored from repeated code)
async function patchSiteConfig(env, salonId, fields) {
  await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/site_config?salon_id=eq.${salonId}`, {
    method: "PATCH",
    headers: { apikey: env.SUPABASE_SERVICE_KEY, Authorization: `Bearer ${env.SUPABASE_SERVICE_KEY}`, "Content-Type": "application/json", Prefer: "return=minimal" },
    body: JSON.stringify(fields),
  });
}

// 2026-10-17 audit réglages (#1) : site vitrine / réservation en ligne et changement de forfait.
// Coupure (passage en Essentiel, résiliation) : l'état choisi par le pro est mémorisé dans site_config.coupe_par_forfait
// (une seule fois : une 2e coupure n'écrase pas la mémoire), puis site et réservation sont coupés.
async function lxSiteCouperForfait(env, salonId) {
  let sc = null;
  try {
    const r = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/site_config?salon_id=eq.${encodeURIComponent(salonId)}&select=site_actif,reservation_active,coupe_par_forfait&limit=1`, { headers: _sbHeaders(env) });
    const a = r.ok ? await r.json() : []; sc = Array.isArray(a) ? a[0] || null : null;
  } catch (_) { sc = null; }
  const champs = { site_actif: false, reservation_active: false };
  if (sc && !(sc.coupe_par_forfait && typeof sc.coupe_par_forfait === "object") && (sc.site_actif === true || sc.reservation_active === true)) {
    champs.coupe_par_forfait = { site_actif: sc.site_actif === true, reservation_active: sc.reservation_active === true, le: new Date().toISOString() };
  }
  await patchSiteConfig(env, salonId, champs);
}
// Passage en Pro : rien si le salon était déjà Pro (renouvellement, prix Fondateur...). Sinon : état d'avant la coupure
// s'il est connu (et que le pro n'a rien changé depuis), sinon première activation seulement si tout est coupé.
async function lxSiteApresPassagePro(env, salonId, ancienPlan) {
  if (ancienPlan === "pro") return;
  let sc = null;
  try {
    const r = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/site_config?salon_id=eq.${encodeURIComponent(salonId)}&select=site_actif,reservation_active,coupe_par_forfait&limit=1`, { headers: _sbHeaders(env) });
    const a = r.ok ? await r.json() : []; sc = Array.isArray(a) ? a[0] || null : null;
  } catch (_) { sc = null; }
  if (!sc) return;
  const m = sc.coupe_par_forfait;
  if (m && typeof m === "object") {
    await patchSiteConfig(env, salonId, { site_actif: m.site_actif === true, reservation_active: m.reservation_active === true, coupe_par_forfait: null });
  } else if (sc.site_actif !== true && sc.reservation_active !== true) {
    await patchSiteConfig(env, salonId, { site_actif: true, reservation_active: true });
  }
}

// Helper: trigger billing email via edge function
async function callBillingEmail(env, salonId, kind, force = false) {
  const fnUrl = `${CONFIG.SUPABASE_URL}/functions/v1/salon-billing-email`;
  const cronSecret = env.AVIS_CRON_SECRET || "";
  if (!cronSecret) { console.warn("AVIS_CRON_SECRET not set in worker"); return; }
  const r = await fetch(fnUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-cron-secret": cronSecret },
    body: JSON.stringify({ salon_id: salonId, kind, force }),
  });
  if (!r.ok) console.warn("callBillingEmail", kind, "failed:", await r.text());
}

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json", ...CORS_HEADERS } });
}

// ============================================================
// BREVO API — EMAIL & SMS
// ============================================================
async function brevoSendEmail(env, { to, toName, senderEmail, senderName, subject, htmlContent, textContent, replyTo, attachment, headers, cc }) {
  const payload = {
    sender: { name: senderName || "Luxyra", email: senderEmail || "contact@luxyra.fr" },
    // 31/10/2026 : Brevo REFUSE un nom vide (« name is missing in to ») -> on n'envoie le nom que s'il existe.
    // (les e-mails sans prénom — code d'inscription, confirmation d'adresse — étaient refusés en silence depuis le 30/10)
    to: [String(toName || "").trim() ? { email: to, name: String(toName).trim() } : { email: to }], subject,
    htmlContent: htmlContent || "<p>" + (textContent || subject) + "</p>",
    textContent: textContent || subject || "Message de Luxyra",
  };
  if (replyTo) payload.replyTo = { email: replyTo };
  if (attachment) payload.attachment = attachment;
  if (Array.isArray(cc) && cc.length) payload.cc = cc; // 2026-10-27 : copie (envoi au comptable) — absent = comportement inchangé
  if (headers && typeof headers === "object") payload.headers = headers;  // 2026-10-17 audit réglages (#4) : List-Unsubscribe
  return await (await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST", headers: { "api-key": env.BREVO_API_KEY, "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify(payload),
  })).json();
}

// SMS 2026-10-09 : un seul caractère hors alphabet SMS standard (GSM-7) — ô, â, ê, î, û, ç, À, ’, …, emoji —
// fait passer TOUT le message en Unicode, limité à 70 caractères → 2 crédits Brevo au lieu de 1.
// On convertit donc chaque SMS juste avant l'envoi (é è ù à É Ç restent, ils font partie de l'alphabet SMS).
const LX_GSM7 = "@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !\"#¤%&'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà";
const LX_GSM7_EXT = "^{}\\[~]|€";
const LX_SMS_REMPL = { "À":"A","Â":"A","Á":"A","Ã":"A","â":"a","á":"a","ã":"a","Ê":"E","È":"E","Ë":"E","ê":"e","ë":"e","Î":"I","Ï":"I","Í":"I","Ì":"I","î":"i","ï":"i","í":"i","Ô":"O","Ó":"O","Ò":"O","Õ":"O","ô":"o","ó":"o","õ":"o","Û":"U","Ú":"U","Ù":"U","û":"u","ú":"u","ç":"c","ÿ":"y","Ÿ":"Y","œ":"oe","Œ":"OE","’":"'","‘":"'","‚":",","“":"\"","”":"\"","„":"\"","«":"\"","»":"\"","…":"...","–":"-","—":"-","•":"-","·":"-","\u00a0":" ","\u202f":" ","\u2009":" ","\t":" " };
function lxSmsGsm(txt) {
  let out = "";
  for (const c of String(txt == null ? "" : txt).normalize("NFC")) {
    if (LX_GSM7.indexOf(c) >= 0 || LX_GSM7_EXT.indexOf(c) >= 0) { out += c; continue; }
    if (LX_SMS_REMPL[c] !== undefined) { out += LX_SMS_REMPL[c]; continue; }
    const base = c.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    if (base && base.length === 1 && LX_GSM7.indexOf(base) >= 0) { out += base; continue; }
    // caractère sans équivalent (emoji, symbole) : supprimé
  }
  return out.replace(/ {2,}/g, " ").trim();
}

// Nombre de SMS facturés par Brevo pour un texte déjà converti : 1 jusqu'à 160 unités, puis tranches de 153
// (les caractères ^{}\\[~]|€ comptent double dans l'alphabet SMS).
function lxSmsSegments(txt) {
  let n = 0; for (const c of String(txt || "")) n += (LX_GSM7_EXT.indexOf(c) >= 0 ? 2 : 1);
  if (n === 0) return 1;
  return n <= 160 ? 1 : Math.ceil(n / 153);
}

// ============================================================
// 2026-10-17 SMS PUBLICITAIRES (campagnes, anniversaire, relance) — jamais les rappels / confirmations de RDV
//  - 2026-10-17 (décision du propriétaire) : PAS de mention Brevo « STOP au 36xxx ». Notre lien de désinscription
//    « \nStop SMS: luxyra.fr/s/<code> » (29 caractères, LX_SMS_MENTION_LONGUEUR) est ajouté à chaque SMS publicitaire :
//    par la file SQL (traiter_sms_differes) ou, pour un envoi depuis l'appareil avec contexte, par handleSmsCustom ;
//  - créneau : lundi au samedi, 8 h - 21 h 30 (Paris), jamais le dimanche ni un jour férié français
//    (21 h 30 = limite Brevo pour la France : au-delà, Brevo retient le SMS jusqu'au lendemain 8 h, même un dimanche) ;
//  - numéro ayant répondu STOP (table lx_sms_stop) : refusé, sans débit.
// Même règle en SQL : lx_prive.sms_pub_creneau_ok / lx_prive.est_jour_ferie_fr (docs/migrations_1017/sms_stop_creneaux.sql).
// ============================================================
const LX_SMS_PUB_CONTEXTES = new Set(["marketing", "anniversaire", "relance"]);
// 2026-10-17 (sms_libre_et_purge.sql) : contextes TRANSACTIONNELS réels (rappels, confirmations…) : jamais requalifiés.
// Même liste en SQL (lx_prive.sms_contexte_transactionnel) et dans app.html (LX_SMS_CTX_TRANSAC).
const LX_SMS_CTX_TRANSAC = new Set(["rappel_24h", "rappel_2h", "rappel", "confirmation_rdv", "confirmation_rdv_groupe",
  "validation_rdv", "carte_welcome", "carte_rappel_30j", "carte_rappel_7j", "test"]);
// Marqueurs publicitaires évidents (casse / accents ignorés) — même liste que lx_prive.sms_texte_publicitaire et
// lxSmsMarqueursPub (app.html). Un SMS libre (sans contexte, « libre_info », « luxyra_auto »…) envoyé par l'app qui
// en contient un est traité comme 'marketing' (mention Stop SMS, créneau, opposition, consentement).
const LX_SMS_PUB_MOTS = /[^a-z0-9](promos?|promotions?|promotionnel(le)?s?|offres?|reductions?|remises?|soldes?|code promo|gratuite?s?|cadeaux? offerts?|black friday|jeux?[ -]concours|parrainages?|profitez|nouveautes?|reservez vite|ventes? privees?|bons? plans?|prix casses?|happy hour)[^a-z0-9]/;
function lxSmsTextePub(txt) {
  const s = " " + String(txt || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/['’]/g, " ") + " ";
  return LX_SMS_PUB_MOTS.test(s) || /-\s?\d+\s?%/.test(s) || /\d+\s?%\s*(de\s+)?(reduction|remise|rabais)/.test(s);
}
// 2026-10-17 lien court : mention de désinscription des SMS publicitaires (le code fait toujours 6 caractères)
const LX_SMS_MENTION_PREFIXE = "\nStop SMS: luxyra.fr/s/";
const LX_SMS_MENTION_LONGUEUR = LX_SMS_MENTION_PREFIXE.length + 6; // = 29 (saut de ligne compris)
function lxPaques(an) {
  const a = an % 19, b = Math.floor(an / 100), c = an % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mois = Math.floor((h + l - 7 * m + 114) / 31), jour = ((h + l - 7 * m + 114) % 31) + 1;
  return Date.UTC(an, mois - 1, jour);
}
// an, mois (1-12), jour -> jour férié légal (1er janv, lundi de Pâques, 1er mai, 8 mai, Ascension, lundi de Pentecôte,
// 14 juillet, 15 août, 1er nov, 11 nov, 25 déc)
function lxJourFerieFr(an, mois, jour) {
  const md = String(mois).padStart(2, "0") + "-" + String(jour).padStart(2, "0");
  if (["01-01", "05-01", "05-08", "07-14", "08-15", "11-01", "11-11", "12-25"].indexOf(md) >= 0) return true;
  const ecart = Math.round((Date.UTC(an, mois - 1, jour) - lxPaques(an)) / 86400000);
  return ecart === 1 || ecart === 39 || ecart === 50;
}
function lxSmsPubCreneauOk(date) {
  try {
    const p = {};
    new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(date || new Date()).forEach((x) => { p[x.type] = x.value; });
    const an = Number(p.year), mois = Number(p.month), jour = Number(p.day), mn = Number(p.hour) * 60 + Number(p.minute);
    const dow = new Date(Date.UTC(an, mois - 1, jour)).getUTCDay(); // 0 = dimanche
    if (dow === 0 || lxJourFerieFr(an, mois, jour)) return false;
    return mn >= 8 * 60 && mn < 21 * 60 + 30;
  } catch (_) { return false; }
}
async function lxSmsPubBloque(env, tel) {
  try {
    const r = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/rpc/lx_sms_pub_bloque`, { method: "POST", headers: _sbHeaders(env), body: JSON.stringify({ p_tel: String(tel || "") }) });
    // 2026-10-17 soir : le blocage Brevo étant levé après un STOP (pour garder les rappels), lx_sms_stop est
    // désormais NOTRE SEULE protection : base injoignable -> SMS publicitaire REFUSÉ (jamais d'envoi « à l'aveugle »).
    if (!r.ok) return true;
    return (await r.json()) === true;
  } catch (_) { return true; }
}
// ============================================================
// 2026-10-17 soir — STOP : l'opposition reste chez NOUS, les rappels de RDV continuent
// Constat réel : après un STOP, Brevo met le numéro dans la blocklist « SMS transactionnels » du compte UNIQUE
// Luxyra (help.brevo.com 209458705 : un contact qui se désinscrit en répondant à vos SMS transactionnels ne reçoit
// plus AUCUN SMS transactionnel) -> le rappel suivant (message 6058006860145686) a reçu l'accusé « bl »
// (Blacklisted) et n'est jamais parti. Un STOP sur une promo d'un salon couperait les rappels de tous les salons.
// Règle Luxyra :
//  - le STOP vise la prospection : le numéro reste dans lx_sms_stop, tout SMS publicitaire (campagne, anniversaire,
//    relance) vers lui est refusé, de tous les salons (lxSmsPubBloque, refus si la base ne répond pas) ;
//  - les SMS transactionnels (rappel, confirmation, modification, annulation) ne sont pas de la prospection : on lève
//    le blocage Brevo (PUT /v3/contacts/{SMS}?identifierType=phone_id {"smsBlacklisted":false}, seul déblocage SMS
//    documenté par Brevo) ; si Brevo bloque malgré tout un rappel (« bl »), remboursement + alerte admin avec la
//    marche à suivre (Brevo > Paramètres > SMS transactionnels > Contacts bloqués : aucune API documentée) ;
//  - solution de fond : BREVO_API_KEY_MARKETING (compte / sous-compte Brevo dédié aux SMS publicitaires) -> les STOP
//    ne touchent plus le compte des rappels (brevoSendSms choisit la clé selon le type).
// Le STOP Brevo reste donc respecté pour ce qu'il vise : aucun SMS publicitaire n'est plus jamais envoyé à ce numéro
// tant qu'il ne répond pas START (ou ne demande pas sa réinscription au support).
// ============================================================
function lxBrevoClesSms(env) {
  const l = [];
  if (env.BREVO_API_KEY) l.push({ cle: env.BREVO_API_KEY, compte: "principal" });
  if (env.BREVO_API_KEY_MARKETING && env.BREVO_API_KEY_MARKETING !== env.BREVO_API_KEY) l.push({ cle: env.BREVO_API_KEY_MARKETING, compte: "marketing" });
  return l;
}
// Numéro au format international attendu par Brevo (+33XXXXXXXXX pour la France)
function lxTelInternational(tel) {
  const d = String(tel || "").replace(/\D/g, "");
  if (/^0[1-9]\d{8}$/.test(d)) return "+33" + d.slice(1);
  if (/^0033\d{9}$/.test(d)) return "+" + d.slice(2);
  if (/^00\d{8,}$/.test(d)) return "+" + d.slice(2);
  return d.length >= 8 ? "+" + d : null;
}
// Même règle que public.normalize_phone (clé de lx_sms_stop)
function lxTelNorm(tel) {
  let v = String(tel || "").replace(/\D/g, "");
  if (v.length === 11 && /^33/.test(v)) v = "0" + v.slice(2);
  if (v.length === 13 && /^0033/.test(v)) v = "0" + v.slice(4);
  return v.length < 8 ? "" : v;
}
// Lève le blocage SMS du numéro sur le compte Brevo des rappels (clé principale). Ne touche PAS à lx_sms_stop.
// Résultat : { ok, etat: 'debloque' | 'deja_libre' | 'aucun_contact' | 'erreur', detail }
async function lxBrevoSmsDebloquer(env, tel) {
  const intl = lxTelInternational(tel);
  if (!intl) return { ok: false, etat: "erreur", detail: "numéro invalide" };
  if (!env.BREVO_API_KEY) return { ok: false, etat: "erreur", detail: "BREVO_API_KEY absente" };
  const h = { "api-key": env.BREVO_API_KEY, "Content-Type": "application/json", Accept: "application/json" };
  const url = `https://api.brevo.com/v3/contacts/${encodeURIComponent(intl)}?identifierType=phone_id`;
  try {
    const rg = await fetch(url, { headers: h, signal: AbortSignal.timeout(10000) });
    if (rg.status === 404) {
      // Pas de fiche contact : le blocage ne peut être que dans « SMS transactionnels > Contacts bloqués » (sans API)
      return { ok: false, etat: "aucun_contact", detail: "aucune fiche contact Brevo pour ce numéro : vérifier Brevo > Paramètres > SMS transactionnels > Contacts bloqués" };
    }
    const jg = rg.ok ? await rg.json().catch(() => ({})) : null;
    if (!rg.ok) return { ok: false, etat: "erreur", detail: "lecture contact Brevo HTTP " + rg.status };
    if (jg && jg.smsBlacklisted === false) return { ok: true, etat: "deja_libre", detail: "contact Brevo non blocklisté (smsBlacklisted=false)" };
    const rp = await fetch(url, { method: "PUT", headers: h, body: JSON.stringify({ smsBlacklisted: false }), signal: AbortSignal.timeout(10000) });
    if (rp.ok || rp.status === 204) return { ok: true, etat: "debloque", detail: "smsBlacklisted true -> false (contact " + (jg && jg.id) + ")" };
    const t = await rp.text().catch(() => "");
    return { ok: false, etat: "erreur", detail: "déblocage Brevo HTTP " + rp.status + (t ? " : " + t.slice(0, 120) : "") };
  } catch (e) {
    return { ok: false, etat: "erreur", detail: "Brevo injoignable : " + String(e && e.message || e).slice(0, 100) };
  }
}
// Débloque chez Brevo + trace (lx_sms_stop.brevo_*, audit_log des salons concernés, admin_log) + alerte si échec
async function lxBrevoSmsDebloquerTrace(env, tel, alerter) {
  const res = await lxBrevoSmsDebloquer(env, tel);
  try {
    await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/rpc/lx_sms_stop_brevo_resultat`, { method: "POST", headers: _sbHeaders(env),
      body: JSON.stringify({ p_tel: String(tel || ""), p_ok: !!res.ok, p_resultat: res.etat + " : " + res.detail }) });
  } catch (_) {}
  if (!res.ok && alerter !== false) {
    try {
      await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/rpc/notify_admins`, { method: "POST", headers: _sbHeaders(env), body: JSON.stringify({
        p_event_type: "payment_failed", p_title: "📱 SMS — rappels à débloquer chez Brevo",
        p_body: "Le numéro ..." + String(tel || "").replace(/\D/g, "").slice(-4) + " a répondu STOP à un SMS publicitaire. Blocage Brevo non levé automatiquement (" + res.etat + "). "
          + "Ses rappels de RDV risquent de ne pas partir : Brevo > Paramètres > SMS transactionnels > Contacts bloqués > débloquer ce numéro. L'opposition aux SMS publicitaires reste active chez Luxyra.",
        p_url: "/admin.html#sms", p_payload: { etat: res.etat } }) });
    } catch (_) {}
  }
  return res;
}
// Enregistre un STOP / START reçu de Brevo (accusé, webhook ou rattrapage). salonId : information seulement.
// evenementLe : date de l'événement Brevo (un STOP antérieur à une réinscription est ignoré par la base).
// STOP -> opposition gardée chez nous + levée du blocage Brevo (une fois par numéro) pour garder les rappels.
async function lxSmsStopEnregistrer(env, tel, action, source, salonId, details, evenementLe) {
  let res = null;
  try {
    const corps = { p_tel: String(tel || ""), p_action: action, p_source: source || null, p_salon: (/^[0-9a-f-]{36}$/i.test(String(salonId || "")) ? salonId : null), p_details: details ? String(details).slice(0, 300) : null };
    // ts_event des webhooks = secondes Unix ; API d'événements = ISO UTC
    const d = !evenementLe ? null : (typeof evenementLe === "number" || /^\d{9,11}$/.test(String(evenementLe)))
      ? new Date(Number(evenementLe) * 1000)
      : new Date(String(evenementLe).replace(" ", "T") + (/[zZ]|[+-]\d\d:?\d\d$/.test(String(evenementLe)) ? "" : "Z"));
    if (d && !isNaN(d.getTime())) corps.p_evenement_le = d.toISOString();
    const r = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/rpc/lx_sms_stop_enregistrer`, { method: "POST", headers: _sbHeaders(env), body: JSON.stringify(corps) });
    res = r.ok ? await r.json() : null;
  } catch (_) { res = null; }
  if (action === "stop" && res && res.ok && res.brevo_a_debloquer) {
    try { res.brevo = await lxBrevoSmsDebloquerTrace(env, tel); } catch (_) {}
  }
  return res;
}
// Événement Brevo -> 'stop' | 'start' | null. Brevo traite lui-même STOP/START (blocklist du compte) ; on recopie
// l'opposition dans lx_sms_stop (notre filtre des SMS publicitaires) puis on lève le blocage Brevo (rappels).
function lxSmsStopAction(ev, reponse) {
  const e = String(ev || "").toLowerCase().replace(/[\s_-]/g, "");
  if (e === "unsubscribe" || e === "unsubscribed" || e === "unsubscription") return "stop";
  if (e === "subscribe" || e === "subscribed") return "start";
  if (e === "replied" || e === "reply" || e === "replies") {
    const t = String(reponse || "").trim().toUpperCase();
    if (/^(STOP|STOPALL|ARRET|ARRÊT|UNSUBSCRIBE|UNSUB|END|QUIT|CANCEL)\b/.test(t)) return "stop";
    if (/^(START|YES)\b/.test(t)) return "start";
  }
  return null;
}
function lxSalonDuTag(tag) {
  const l = Array.isArray(tag) ? tag : [tag];
  for (const t of l) { const m = /^salon_([0-9a-f-]{36})$/i.exec(String(t || "")); if (m) return m[1]; }
  return null;
}
// POST /api/brevo/sms-stop?k=<BREVO_SMS_WEBHOOK_KEY> — webhook GLOBAL Brevo (Transactionnel > Webhooks SMS :
// Replied, Unsubscribe, Subscribe). Complète les accusés par message (/api/brevo/sms-event) et le rattrapage quotidien.
async function handleBrevoSmsStopWebhook(request, env) {
  try {
    const u = new URL(request.url);
    if (!env.BREVO_SMS_WEBHOOK_KEY || u.searchParams.get("k") !== env.BREVO_SMS_WEBHOOK_KEY) return jsonResponse({ error: "refusé" }, 403);
    let b = {}; try { b = await request.json(); } catch (_) {}
    const evs = Array.isArray(b) ? b : [b];
    let n = 0;
    for (const x of evs.slice(0, 50)) {
      const action = lxSmsStopAction(x && (x.msg_status || x.event || x.description), x && x.reply);
      if (action && x.to) { await lxSmsStopEnregistrer(env, x.to, action, "brevo_webhook", lxSalonDuTag(x.tag), x.reply ? "Réponse : " + String(x.reply).slice(0, 60) : (x.msg_status || ""), x.ts_event || null); n++; }
    }
    return jsonResponse({ ok: true, traites: n });
  } catch (e) {
    return jsonResponse({ ok: false }, 200); // jamais de nouvel essai en boucle côté Brevo
  }
}
// Rattrapage quotidien (cron 08:00 UTC) : désinscriptions et réponses STOP/START des 2 derniers jours lues dans
// l'API d'événements SMS de Brevo — fonctionne même si aucun webhook n'est configuré chez Brevo.
// 2026-10-17 soir : lit aussi le compte Brevo « marketing » (BREVO_API_KEY_MARKETING) s'il est configuré ; date de
// l'événement transmise (un STOP antérieur à une réinscription n'est pas recréé).
async function lxSmsStopRattrapage(env) {
  const cles = lxBrevoClesSms(env);
  if (!cles.length) return { ok: false, erreur: "BREVO_API_KEY absente" };
  const res = { stop: 0, start: 0, lus: 0 };
  for (const k of cles) {
    for (const evt of ["unsubscription", "replies"]) {
      for (let page = 0; page < 10; page++) {
        const r = await fetch(`https://api.brevo.com/v3/transactionalSMS/statistics/events?days=2&event=${evt}&limit=100&offset=${page * 100}&sort=asc`,
          { headers: { "api-key": k.cle, Accept: "application/json" } });
        if (!r.ok) break;
        const j = await r.json().catch(() => ({}));
        const L = Array.isArray(j.events) ? j.events : [];
        for (const x of L) {
          res.lus++;
          const action = lxSmsStopAction(x.event, x.reply);
          if (action && x.phoneNumber) { await lxSmsStopEnregistrer(env, x.phoneNumber, action, "brevo_rattrapage", lxSalonDuTag(x.tag), x.reply ? "Réponse : " + String(x.reply).slice(0, 60) : x.event, x.date || null); res[action]++; }
        }
        if (L.length < 100) break;
      }
    }
  }
  return res;
}

// POST /api/admin/sms-stop — admin (support@luxyra.fr + aal2) ou appel serveur (x-lx-internal = clé service).
//  {op:"etat", telephone}                : diagnostic lecture seule (lx_sms_stop, contact Brevo, événements 7 j)
//  {op:"reinscrire", telephone, motif}   : demande du client -> retrait de lx_sms_stop (SMS publicitaires de nouveau
//                                          possibles) + levée du blocage Brevo ; traces audit_log / admin_log
//  {op:"debloquer_brevo", telephone}     : numéro en lx_sms_stop : lève le blocage Brevo (rappels), opposition gardée
//  {op:"debloquer_brevo_tous", forcer}   : idem pour tous les numéros de lx_sms_stop pas encore débloqués (200 max)
// 2026-10-31 (audit sécurité admin M3) : chaque connexion admin réussie (mot de passe + double authentification) est
// journalisée (admin_log CONNEXION_ADMIN : IP, pays, appareil) et signalée par notification + e-mail à contact@luxyra.fr.
// Appelé par admin.html juste après la validation du code TOTP. Aucune donnée sensible (ni jeton, ni mot de passe).
// 2026-10-31 (lot B) : rapports de violation de la CSP stricte de l'administration (report-uri / Reporting API).
// Sans authentification (le navigateur les envoie seul) : taille plafonnée, débit limité (par IP et global), rien n'est renvoyé.
async function handleCspRapport(request, env) {
  try {
    const ip = String(request.headers.get("cf-connecting-ip") || "?").slice(0, 64);
    if (!checkRateLimit("csp_ip:" + ip, 5) || !checkRateLimit("csp_global", 30)) return new Response(null, { status: 204 });
    const txt = (await request.text()).slice(0, 8000);
    let j = null; try { j = JSON.parse(txt); } catch (_) { return new Response(null, { status: 204 }); }
    const items = Array.isArray(j) ? j.slice(0, 5).map((x) => (x && x.body) || {}) : [ (j && j["csp-report"]) || (j && j.body) || {} ];
    for (const r of items) {
      const dir = String(r["effective-directive"] || r.effectiveDirective || r["violated-directive"] || "").slice(0, 80);
      const bloque = String(r["blocked-uri"] || r.blockedURL || "").slice(0, 200);
      let page = String(r["document-uri"] || r.documentURL || ""); try { page = new URL(page).pathname; } catch (_) { page = page.slice(0, 120); }
      const extrait = String(r["script-sample"] || r.sample || "").slice(0, 120);
      if (!dir) continue;
      if (/^(chrome|moz|safari(-web)?)-extension/i.test(bloque)) continue; // extensions du navigateur : pas Luxyra
      await reportWorkerError(env, "csp_admin", new Error("CSP admin : " + dir + " bloqué (" + (bloque || "inline") + ") sur " + page + (extrait ? " — " + extrait : "")),
        { directive: dir, bloque, page, ua: String(request.headers.get("user-agent") || "").slice(0, 160) }, "warning");
    }
  } catch (_) {}
  return new Response(null, { status: 204 });
}
async function handleAdminConnexion(request, env) {
  try {
    const u = await lxAuthUser(request);
    if (!u || !lxIsAdminUser(u)) return jsonResponse({ error: "Accès réservé à l'administrateur" }, 403);
    if (!checkRateLimit("admin_connexion:" + u.id, 10)) return jsonResponse({ ok: true, limite: true });
    const ip = String(request.headers.get("cf-connecting-ip") || "").slice(0, 64);
    const pays = String((request.cf && request.cf.country) || "").slice(0, 4);
    const ville = String((request.cf && request.cf.city) || "").slice(0, 60);
    const ua = String(request.headers.get("user-agent") || "").slice(0, 200);
    const appareil = /Android/i.test(ua) ? "Android" : /iPhone|iPad/i.test(ua) ? "iPhone/iPad" : /Windows/i.test(ua) ? "Windows" : /Mac OS/i.test(ua) ? "Mac" : /Linux/i.test(ua) ? "Linux" : "autre";
    const nav = /Edg\//.test(ua) ? "Edge" : /Chrome\//.test(ua) ? "Chrome" : /Firefox\//.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : "autre";
    const quand = new Date().toLocaleString("fr-FR", { timeZone: "Europe/Paris" });
    const lieu = [ville, pays].filter(Boolean).join(", ") || "inconnu";
    const det = `Connexion admin réussie (mot de passe + double authentification) — ${appareil} / ${nav} — IP ${ip || "?"} (${lieu}) — ${quand}`;
    try {
      await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/admin_log`, { method: "POST", headers: _sbHeaders(env, { Prefer: "return=minimal" }),
        body: JSON.stringify({ admin_user_id: u.id, salon_id: null, action: "CONNEXION_ADMIN", details: det.slice(0, 900) }) });
    } catch (_) {}
    try {
      await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/rpc/notify_admins`, { method: "POST", headers: _sbHeaders(env),
        body: JSON.stringify({ p_event_type: "chat", p_title: "🔐 Connexion à l'admin", p_body: `${appareil} / ${nav} — ${lieu}`.slice(0, 150), p_url: "https://admin.luxyra.fr/" }) });
    } catch (_) {}
    try {
      const esc = (t) => String(t || "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
      const html = lxMailLayout(`<p style="font-size:15px">Une connexion à l'administration Luxyra vient d'avoir lieu.</p>
<table style="font-size:14px;border-collapse:collapse"><tr><td style="padding:4px 12px 4px 0;color:#888">Quand</td><td>${esc(quand)}</td></tr>
<tr><td style="padding:4px 12px 4px 0;color:#888">Appareil</td><td>${esc(appareil + " / " + nav)}</td></tr>
<tr><td style="padding:4px 12px 4px 0;color:#888">Lieu approximatif</td><td>${esc(lieu)}</td></tr>
<tr><td style="padding:4px 12px 4px 0;color:#888">Adresse IP</td><td>${esc(ip || "?")}</td></tr></table>
<p style="font-size:14px;margin-top:16px"><b>Ce n'est pas vous ?</b> Ouvrez admin.luxyra.fr, touchez « Se déconnecter de tous les appareils », puis changez le mot de passe du compte admin.</p>`, { titre: "Connexion à l'administration" });
      await brevoSendEmail(env, { to: "contact@luxyra.fr", toName: "Alexandre", senderName: "Luxyra sécurité", senderEmail: "contact@luxyra.fr", subject: "Connexion à l'administration Luxyra — " + appareil + " (" + lieu + ")", htmlContent: html, textContent: det });
    } catch (_) {}
    return jsonResponse({ ok: true });
  } catch (e) {
    await reportWorkerError(env, "worker:admin-connexion", e, {}, "warning");
    return jsonResponse({ ok: false }, 500);
  }
}
async function handleAdminSmsStop(request, env) {
  try {
    let qui = "x-lx-internal";
    if (!(await lxIsInternal(request, env))) {
      const u = await lxAuthUser(request);
      if (!u || !lxIsAdminUser(u)) return jsonResponse({ error: "Accès réservé à l'administrateur" }, 403);
      qui = u.email;
    }
    let b = {}; try { b = await request.json(); } catch (_) {}
    const op = String(b.op || "");
    const tel = String(b.telephone || "").trim();
    const fin4 = tel.replace(/\D/g, "").slice(-4);
    if (op === "etat") {
      const intl = lxTelInternational(tel);
      if (!intl) return jsonResponse({ ok: false, error: "telephone invalide" }, 400);
      const out = { ok: true, telephone: "..." + fin4, comptes: [] };
      try {
        const r = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/lx_sms_stop?select=stop_le,source,details,brevo_debloque_le,brevo_resultat&telephone_norm=eq.${encodeURIComponent(lxTelNorm(tel))}`, { headers: _sbHeaders(env) });
        out.lx_sms_stop = r.ok ? ((await r.json())[0] || null) : "?";
      } catch (_) { out.lx_sms_stop = "?"; }
      for (const k of lxBrevoClesSms(env)) {
        const c = { compte: k.compte };
        try {
          const rc = await fetch(`https://api.brevo.com/v3/contacts/${encodeURIComponent(intl)}?identifierType=phone_id`, { headers: { "api-key": k.cle, Accept: "application/json" }, signal: AbortSignal.timeout(10000) });
          const jc = rc.ok ? await rc.json().catch(() => ({})) : null;
          c.contact = rc.status === 404 ? "aucun" : (jc ? { id: jc.id, smsBlacklisted: jc.smsBlacklisted } : "HTTP " + rc.status);
        } catch (e) { c.contact = "erreur"; }
        try {
          const re = await fetch(`https://api.brevo.com/v3/transactionalSMS/statistics/events?days=7&limit=50&sort=desc&phoneNumber=${encodeURIComponent(intl.slice(1))}`, { headers: { "api-key": k.cle, Accept: "application/json" }, signal: AbortSignal.timeout(10000) });
          const je = re.ok ? await re.json().catch(() => ({})) : null;
          c.evenements = je && Array.isArray(je.events) ? je.events.map((x) => ({ date: x.date, messageId: x.messageId, event: x.event, reason: x.reason, reply: x.reply })) : "HTTP " + re.status;
        } catch (e) { c.evenements = "erreur"; }
        out.comptes.push(c);
      }
      return jsonResponse(out);
    }
    if (op === "reinscrire") {
      if (!lxTelInternational(tel)) return jsonResponse({ ok: false, error: "telephone invalide" }, 400);
      const brevo = await lxBrevoSmsDebloquer(env, tel);
      const motif = String(b.motif || "Demande du client").slice(0, 160);
      const r = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/rpc/lx_sms_stop_enregistrer`, { method: "POST", headers: _sbHeaders(env),
        body: JSON.stringify({ p_tel: tel, p_action: "start", p_source: "admin_reinscription", p_salon: null,
          p_details: `Réinscription par ${qui} — ${motif} — Brevo : ${brevo.etat} (${brevo.detail})`.slice(0, 300) }) });
      const base = r.ok ? await r.json() : { ok: false, http: r.status };
      return jsonResponse({ ok: !!(base && base.ok), telephone: "..." + fin4, base, brevo,
        note: brevo.ok ? "Numéro réinscrit : SMS publicitaires et rappels possibles." : "Réinscrit chez Luxyra. Blocage Brevo à vérifier à la main : Brevo > Paramètres > SMS transactionnels > Contacts bloqués." });
    }
    if (op === "debloquer_brevo") {
      if (!lxTelInternational(tel)) return jsonResponse({ ok: false, error: "telephone invalide" }, 400);
      const brevo = await lxBrevoSmsDebloquerTrace(env, tel, false);
      return jsonResponse({ ok: brevo.ok, telephone: "..." + fin4, brevo, note: "Opposition aux SMS publicitaires conservée (lx_sms_stop)." });
    }
    if (op === "debloquer_brevo_tous") {
      const filtre = b.forcer ? "" : "&brevo_debloque_le=is.null";
      const r = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/lx_sms_stop?select=telephone_norm${filtre}&order=stop_le.asc&limit=200`, { headers: _sbHeaders(env) });
      const L = r.ok ? await r.json() : [];
      const res = { ok: true, traites: 0, debloques: 0, deja_libres: 0, sans_contact: 0, erreurs: 0, details: [] };
      for (const x of L) {
        const d = await lxBrevoSmsDebloquerTrace(env, x.telephone_norm, false);
        res.traites++;
        if (d.etat === "debloque") res.debloques++; else if (d.etat === "deja_libre") res.deja_libres++; else if (d.etat === "aucun_contact") res.sans_contact++; else res.erreurs++;
        res.details.push({ telephone: "..." + String(x.telephone_norm).slice(-4), etat: d.etat });
      }
      if (res.sans_contact || res.erreurs) res.note = "Numéros non débloqués automatiquement : Brevo > Paramètres > SMS transactionnels > Contacts bloqués (déblocage manuel, numéro par numéro).";
      return jsonResponse(res);
    }
    return jsonResponse({ ok: false, error: "op inconnue (etat, reinscrire, debloquer_brevo, debloquer_brevo_tous)" }, 400);
  } catch (e) {
    return jsonResponse({ ok: false, error: String(e && e.message || e).slice(0, 200) }, 500);
  }
}

// 2026-10-10 : nouvel endpoint Brevo `/v3/transactionalSMS/send` (l'ancien `/sms` est déprécié) avec accusés de
// réception (webUrl) et un tag par salon. Repli automatique sur l'ancien endpoint si le nouveau est indisponible
// (5xx / 404) : un rappel ne doit jamais être perdu à cause du changement.
function lxSmsExpediteur(v) {
  const x = String(v || "").replace(/ß/g, "ss").replace(/[Ææ]/g, m => m === "Æ" ? "AE" : "ae").replace(/[Œœ]/g, m => m === "Œ" ? "OE" : "oe").replace(/[Øø]/g, m => m === "Ø" ? "O" : "o").replace(/[Łł]/g, m => m === "Ł" ? "L" : "l").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/\s/g, " ").replace(/[^A-Za-z0-9 ]+/g, "").replace(/\s+/g, " ").trim().slice(0, 11).trim();
  return /[A-Za-z]/.test(x) ? x : "Luxyra";
}
async function brevoSendSms(env, { to, content, sender, tag, webUrl, marketing }) {
  content = lxSmsGsm(content);
  // 01/11/2026 : expéditeur conforme Brevo (lettres/chiffres/espaces, 11 caractères max, sans accent) :
  // « O'R STUDIO » était refusé (« Invalid sender name. Special characters are not allowed ») -> « OR STUDIO ».
  sender = lxSmsExpediteur(sender);
  // 2026-10-17 : SMS publicitaire -> type marketing. Plus de mention Brevo « STOP au [STOP_CODE] » (décision du 17/10) :
  // le lien « Stop SMS: luxyra.fr/s/<code> » est déjà dans le contenu (file SQL ou handleSmsCustom).
  const typeSms = marketing ? "marketing" : "transactional";
  // 2026-10-17 soir : compte Brevo dédié aux SMS publicitaires si configuré -> un STOP n'atteint jamais le compte des rappels
  const cleApi = (marketing && env.BREVO_API_KEY_MARKETING) ? env.BREVO_API_KEY_MARKETING : env.BREVO_API_KEY;
  const headers = { "api-key": cleApi, "Content-Type": "application/json", Accept: "application/json" };
  const destinataire = String(to || "").replace(/^\+/, "").replace(/\D/g, "");
  const corps = { type: typeSms, sender: sender || "Luxyra", recipient: destinataire, content };
  if (tag) corps.tag = tag;
  if (webUrl) corps.webUrl = webUrl;
  let r = null, j = null;
  try {
    r = await fetch("https://api.brevo.com/v3/transactionalSMS/send", { method: "POST", headers, body: JSON.stringify(corps) });
    j = await r.json().catch(() => ({}));
    if (r.ok && j && j.messageId) return Object.assign({ endpoint: "send" }, j);
    if (r.status >= 400 && r.status < 500 && r.status !== 404) return Object.assign({ endpoint: "send", httpStatus: r.status }, j || {});
  } catch (_) {}
  // Repli : ancien endpoint (format de numéro d'origine)
  const corpsAncien = { type: typeSms, sender: sender || "Luxyra", recipient: to, content };
  if (tag) corpsAncien.tag = tag;
  if (webUrl) corpsAncien.webUrl = webUrl;
  const r2 = await fetch("https://api.brevo.com/v3/transactionalSMS/sms", { method: "POST", headers, body: JSON.stringify(corpsAncien) });
  const j2 = await r2.json().catch(() => ({}));
  return Object.assign({ endpoint: "sms", httpStatus: r2.status }, j2 || {});
}
// 2026-10-10 : rapprochement quotidien Luxyra <-> Brevo (veille, heure de Paris) + solde SMS du compte Brevo Luxyra
async function runSmsRapprochementJob(env) {
  const hier = new Date(Date.now() - 86400000);
  const jour = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit" }).format(hier);
  // décalage hiver/été : on prend l'offset réel de Paris ce jour-là
  const off = (() => { try { const p = new Intl.DateTimeFormat("en-US", { timeZone: "Europe/Paris", timeZoneName: "shortOffset" }).formatToParts(hier).find((x) => x.type === "timeZoneName"); const m = /GMT([+-]\d+)/.exec(p ? p.value : ""); return m ? Number(m[1]) : 2; } catch (_) { return 2; } })();
  const d0 = new Date(Date.parse(jour + "T00:00:00Z") - off * 3600000), d1 = new Date(d0.getTime() + 86400000);
  const q = `${CONFIG.SUPABASE_URL}/rest/v1/sms_envois?select=statut,nb_sms,rembourse,message_id&cree_le=gte.${encodeURIComponent(d0.toISOString())}&cree_le=lt.${encodeURIComponent(d1.toISOString())}&limit=5000`;
  const rr = await fetch(q, { headers: _sbHeaders(env) });
  const L = rr.ok ? await rr.json() : [];
  const acceptes = L.filter((x) => x.message_id).length;
  const echecs = L.filter((x) => x.statut === "echec").length, rembourses = L.filter((x) => x.rembourse).length;
  // 2026-10-17 soir : somme des comptes Brevo SMS (principal + marketing éventuel)
  let brevo = null;
  for (const k of lxBrevoClesSms(env)) {
    try {
      const rb = await fetch(`https://api.brevo.com/v3/transactionalSMS/statistics/reports?startDate=${jour}&endDate=${jour}`, { headers: { "api-key": k.cle, Accept: "application/json" } });
      const jb = rb.ok ? await rb.json() : null;
      const repB = jb && Array.isArray(jb.reports) ? (jb.reports.find((x) => x.date === jour) || jb.reports[0] || null) : null;
      if (repB) brevo = (brevo || 0) + Number(repB.requests || 0);
      else if (k.compte === "principal") { brevo = null; break; } // pas de comparaison sans le compte principal
    } catch (_) { if (k.compte === "principal") { brevo = null; break; } }
  }
  const alertes = [];
  // Pas de comparaison pour une journée antérieure au début du suivi (sinon fausse alerte le 1er jour)
  let suiviComplet = false;
  try { const rm = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/sms_envois?select=cree_le&order=cree_le.asc&limit=1`, { headers: _sbHeaders(env) }); const am = rm.ok ? await rm.json() : []; suiviComplet = !!(am[0] && new Date(am[0].cree_le) <= d0); } catch (_) {}
  if (suiviComplet && brevo !== null && brevo !== acceptes) alertes.push(`Écart SMS du ${jour} : Brevo ${brevo} envoi(s), Luxyra ${acceptes}.`);
  // Solde SMS du compte Brevo de Luxyra (si épuisé, plus AUCUN salon ne reçoit ses rappels)
  let soldeBrevo = null;
  try {
    const ra = await fetch("https://api.brevo.com/v3/account", { headers: { "api-key": env.BREVO_API_KEY, Accept: "application/json" } });
    const ja = ra.ok ? await ra.json() : null;
    const planSms = ja && Array.isArray(ja.plan) ? ja.plan.find((x) => String(x.type || "").toLowerCase() === "sms") : null;
    if (planSms && planSms.credits != null) soldeBrevo = Number(planSms.credits);
  } catch (_) {}
  const seuil = 200;
  let dejaSolde = null;
  try { const rs = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/app_secrets?select=value&key=eq.brevo_sms_alerte_solde&limit=1`, { headers: _sbHeaders(env) }); const as = rs.ok ? await rs.json() : []; dejaSolde = as[0] ? as[0].value : null; } catch (_) {}
  if (soldeBrevo !== null && soldeBrevo < seuil && !dejaSolde) {
    alertes.push(`Solde SMS du compte Brevo Luxyra bas : ${soldeBrevo} crédit(s). À recharger chez Brevo, sinon plus aucun salon ne reçoit ses SMS.`);
    try { await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/app_secrets?on_conflict=key`, { method: "POST", headers: _sbHeaders(env, { Prefer: "resolution=merge-duplicates,return=minimal" }), body: JSON.stringify({ key: "brevo_sms_alerte_solde", value: String(soldeBrevo), description: "Alerte solde SMS Brevo envoyée (une fois, effacée quand le solde remonte)" }) }); } catch (_) {}
  } else if (soldeBrevo !== null && soldeBrevo >= seuil && dejaSolde) {
    try { await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/app_secrets?key=eq.brevo_sms_alerte_solde`, { method: "DELETE", headers: _sbHeaders(env, { Prefer: "return=minimal" }) }); } catch (_) {}
  }
  // Compte Brevo marketing (s'il existe) : alerte une fois par jour si son solde est bas (sinon plus de campagnes)
  if (env.BREVO_API_KEY_MARKETING && env.BREVO_API_KEY_MARKETING !== env.BREVO_API_KEY) {
    try {
      const rm = await fetch("https://api.brevo.com/v3/account", { headers: { "api-key": env.BREVO_API_KEY_MARKETING, Accept: "application/json" } });
      const jm = rm.ok ? await rm.json() : null;
      const pm = jm && Array.isArray(jm.plan) ? jm.plan.find((x) => String(x.type || "").toLowerCase() === "sms") : null;
      if (pm && pm.credits != null && Number(pm.credits) < seuil) alertes.push(`Solde SMS du compte Brevo MARKETING bas : ${Number(pm.credits)} crédit(s). Les rappels ne sont pas concernés ; les campagnes SMS échoueront sans recharge.`);
    } catch (_) {}
  }
  for (const a of alertes) {
    try { await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/rpc/notify_admins`, { method: "POST", headers: _sbHeaders(env), body: JSON.stringify({ p_event_type: "payment_failed", p_title: "📱 SMS — à vérifier", p_body: a, p_url: "/admin.html#sms", p_payload: {} }) }); } catch (_) {}
  }
  const res = { jour, luxyra: acceptes, brevo, echecs, rembourses, soldeBrevo, alertes: alertes.length };
  try { await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/app_secrets?on_conflict=key`, { method: "POST", headers: _sbHeaders(env, { Prefer: "resolution=merge-duplicates,return=minimal" }), body: JSON.stringify({ key: "sms_rapprochement_dernier", value: JSON.stringify(res), description: "Dernier rapprochement SMS Luxyra/Brevo (cron 08:00 UTC)" }) }); } catch (_) {}
  return res;
}

async function lxSigneRef(env, ref) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(String(env.SUPABASE_SERVICE_KEY || "lx")), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode("sms-event:" + ref));
  return Array.from(new Uint8Array(sig)).slice(0, 16).map((b) => b.toString(16).padStart(2, "0")).join("");
}

// POST /api/brevo/sms-event?r=<id sms_envois>&s=<signature> — accusés de réception Brevo (livré, échec…)
// Un SMS définitivement non distribué (numéro invalide, refusé, bloqué) est remboursé au salon, une seule fois.
async function handleBrevoSmsEvent(request, env) {
  try {
    const u = new URL(request.url);
    const ref = String(u.searchParams.get("r") || "");
    if (!/^[0-9a-f-]{36}$/i.test(ref) || u.searchParams.get("s") !== await lxSigneRef(env, ref)) return jsonResponse({ error: "refusé" }, 403);
    let b = {}; try { b = await request.json(); } catch (_) {}
    const ev = String(b.event || b.msg_status || b.status || b.type || "").toLowerCase().replace(/[\s_-]/g, "");
    const raison = String(b.reason || b.description || b.error || "").slice(0, 200);
    // 2026-10-17 soir : « bl » = événement Blacklisted des webhooks SMS Brevo (numéro en blocklist : SMS jamais parti),
    // « skip » = SMS ignoré par Brevo -> échec définitif, crédit rendu au salon.
    const echec = ["hardbounce", "rejected", "blocked", "skipped", "skip", "bl", "blacklisted", "error", "invalid", "undelivered", "failed", "expired"].includes(ev);
    const statut = ev === "delivered" ? "livre" : (echec ? "echec" : (ev === "softbounce" ? "en_attente" : null));
    const rq = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/sms_envois?select=evenements,statut,salon_id&id=eq.${encodeURIComponent(ref)}&limit=1`, { headers: _sbHeaders(env) });
    const ra = rq.ok ? await rq.json() : [];
    if (!ra[0]) return jsonResponse({ ok: true, inconnu: true });
    // 2026-10-17 : réponse STOP / START (ou désinscription) à ce SMS -> opposition aux SMS publicitaires (table lx_sms_stop)
    const _stopAct = lxSmsStopAction(ev, b.reply);
    if (_stopAct && b.to) {
      await lxSmsStopEnregistrer(env, b.to, _stopAct, "brevo_accuse", ra[0].salon_id, b.reply ? "Réponse : " + String(b.reply).slice(0, 60) : ev);
      return jsonResponse({ ok: true, stop: _stopAct }); // ne change pas le statut de livraison du SMS
    }
    const evts = Array.isArray(ra[0].evenements) ? ra[0].evenements.slice(-19) : [];
    evts.push({ e: ev || "?", r: raison || undefined, t: new Date().toISOString() });
    const patch = { evenements: evts, dernier_evenement: ev || null, maj_le: new Date().toISOString() };
    if (statut && ra[0].statut !== "livre") patch.statut = statut; // « livré » reste définitif
    await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/sms_envois?id=eq.${encodeURIComponent(ref)}`, { method: "PATCH", headers: _sbHeaders(env, { Prefer: "return=minimal" }), body: JSON.stringify(patch) });
    if (echec && ra[0].statut !== "livre") {
      await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/rpc/sms_envoi_rembourser`, { method: "POST", headers: _sbHeaders(env), body: JSON.stringify({ p_id: ref, p_motif: "SMS non distribué (" + ev + (raison ? " : " + raison : "") + ") — crédit rendu" }) });
    }
    // 2026-10-17 soir : rappel / confirmation bloqué par la blocklist Brevo alors que le numéro a seulement refusé la
    // publicité (lx_sms_stop) -> nouvelle tentative de déblocage + alerte admin si elle échoue
    if ((ev === "bl" || ev === "blacklisted") && b.to && String(b.type || "transactional").toLowerCase() !== "marketing") {
      try {
        const rs = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/rpc/lx_sms_pub_bloque`, { method: "POST", headers: _sbHeaders(env), body: JSON.stringify({ p_tel: String(b.to) }) });
        if (rs.ok && (await rs.json()) === true) await lxBrevoSmsDebloquerTrace(env, b.to);
      } catch (_) {}
    }
    return jsonResponse({ ok: true });
  } catch (e) {
    return jsonResponse({ ok: false }, 200); // jamais de nouvel essai en boucle côté Brevo
  }
}

// ============================================================
// 2026-10-15 MULTI-APPAREILS : ANTI-DOUBLON DES E-MAILS (/api/email/custom, /api/email/ticket)
// ------------------------------------------------------------
// Le 13/10, deux appareils du même salon ont envoyé le même rappel à la même cliente à 1 s d'intervalle.
// Désormais, AVANT d'appeler Brevo, le worker RÉSERVE une ligne messaging_log avec une clé dedup_key
// (index unique uniq_messaging_log_dedup) : le second envoi reçoit un conflit (409) et ne part pas.
//  - clé d'ÉVÉNEMENT fournie par l'app (dedupKey, ex. « <salon>|rappel_24h_email|<adresse>|<jour> ») : valable
//    sans limite de temps, acceptée seulement si elle commence par l'identifiant du salon de l'appelant ;
//  - sinon clé de CONTENU : empreinte (destinataire + objet + texte) par tranche de 10 min, la tranche
//    précédente étant aussi vérifiée -> un e-mail identique ne part pas deux fois en moins de 10 minutes.
// Échec d'envoi Brevo -> la réservation est supprimée (un nouvel essai reste possible).
// Appels serveur (x-lx-internal, rappels du cron) : déjà réservés par la fonction SQL -> rien ici.
// Réservation impossible (base injoignable) : l'e-mail part quand même (jamais zéro), sans clé.
// ============================================================
const LX_EMAIL_FENETRE_MS = 10 * 60 * 1000;
const LX_EMAIL_CONTEXTES = new Set(["luxyra_auto", "rappel_24h", "anniversaire", "relance", "carte_rappel_30j", "carte_rappel_7j", "ticket", "marketing", "bon_ecarte"]); // 2026-10-31 (-2) : + bon_ecarte (e-carte envoyée depuis la caisse, transactionnel) // 2026-10-17 : + marketing (campagnes)
// 2026-10-17 audit réglages (#4) : e-mails de prospection -> lien de désinscription obligatoire (fiche du salon)
const LX_EMAIL_CONTEXTES_MARKETING = new Set(["marketing", "anniversaire", "relance"]);
async function lxLienDesinscription(env, salonId, email, canal) {
  try {
    if (!salonId || !email) return "";
    const r = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/rpc/lx_lien_desinscription`, { method: "POST", headers: _sbHeaders(env),
      body: JSON.stringify({ p_salon: salonId, p_email: String(email).trim(), p_canal: canal || "email" }) });
    if (!r.ok) return "";
    const code = await r.json();
    // 2026-10-17 lien court : code de 6 caractères -> luxyra.fr/s/<code> ; ancien code de 10 -> luxyra.fr/stop/<code>
    if (typeof code === "string" && /^[a-z0-9]{6}$/.test(code)) return `https://luxyra.fr/s/${code}`;
    return (typeof code === "string" && /^[0-9a-f]{10}$/.test(code)) ? `https://luxyra.fr/stop/${code}` : "";
  } catch (_) { return ""; }
}
function lxAjouterPiedDesinscription(html, lien) {
  const pied = `<div style="text-align:center;font-size:11px;color:#999;padding:14px 10px;font-family:Arial,sans-serif">Vous ne souhaitez plus recevoir ces e-mails ? <a href="${lien}" style="color:#999;text-decoration:underline">Se désinscrire</a></div>`;
  const h = String(html || "");
  return /<\/body>/i.test(h) ? h.replace(/<\/body>/i, pied + "</body>") : h + pied;
}
// ============================================================
// 7.0.15 — IMAGES DES E-MAILS DE CAMPAGNE (appels venant du navigateur, contextes publicitaires et essai)
// Seules images acceptées : celles de Luxyra (logo, réseaux sociaux), le logo de CET établissement, et UNE image déposée dans le
// stockage Luxyra « campagnes-images », dossier de CET établissement. Tout le reste (image externe, traceur, autre établissement,
// image cachée dans un style, une balise ou un commentaire) fait refuser l'e-mail AVANT toute réservation et tout décompte.
// Lecture stricte : seules les balises du gabarit sont admises ; un doute = refus. Le texte du client est déjà échappé par la caisse.
// ============================================================
const LX_CAMP_IMG_SEAU = "campagnes-images";
const LX_CAMP_BALISES = new Set(["html", "head", "meta", "body", "table", "tbody", "tr", "td", "div", "span", "p", "br", "b", "strong", "i", "em", "u", "a", "img"]);
const LX_CAMP_LOGO_STYLE = "height:64px;border-radius:14px;margin-bottom:10px;display:inline-block";
// Styles : liste blanche de ce que le gabarit de la caisse écrit réellement (lxEmailSalon et ses parties). Propriété inconnue, fonction
// autre que rgba() et linear-gradient(), entité HTML, échappement, guillemet ou commentaire = refus. Un style ne peut donc rien charger.
const LX_CAMP_STYLES = new Set(["background", "border", "border-bottom", "border-radius", "color", "display", "font-family", "font-size", "font-weight", "height", "letter-spacing", "line-height", "margin", "margin-bottom", "margin-right", "max-width", "outline", "padding", "text-align", "text-decoration", "text-transform", "vertical-align", "width"]);
function lxCampStyleOk(v) {
  if (!/^[A-Za-z0-9 #%.,:;()-]*$/.test(v)) return false;
  for (const d of v.split(";")) {
    if (!d.trim()) continue;
    const m = /^\s*([a-z-]+)\s*:([^:]*)$/.exec(d); if (!m || !LX_CAMP_STYLES.has(m[1])) return false;
    for (const f of m[2].matchAll(/([A-Za-z0-9-]*)\s*\(/g)) if (f[1] !== "rgba" && f[1] !== "linear-gradient") return false;
  }
  return true;
}
// salonId null : seule la forme du nom est vérifiée (effacement de nuit). Le contrôle d'un e-mail exige toujours un établissement.
function lxCampImgNomOk(nom, salonId) { // <établissement>/<AAAAMMJJ>-<uuid>.jpg
  const m = /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\/\d{8}-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$/.exec(String(nom));
  return !!m && (salonId == null || m[1] === String(salonId).toLowerCase());
}
function lxBalisesLire(h) { // -> [{nom, attrs:[[nom, valeur]], debut, fin}] ou null (HTML ambigu)
  const out = []; let i = 0; const n = h.length, blanc = (c) => c === " " || c === "\n" || c === "\r" || c === "\t" || c === "\f";
  while ((i = h.indexOf("<", i)) >= 0) {
    const debut = i, c = h[i + 1] || "";
    if (c === "!") { if (debut === 0 && /^<!DOCTYPE html>/i.test(h)) { i = 15; continue; } return null; } // commentaire, CDATA… : refusé
    if (c === "?") return null;
    const ferme = c === "/"; let j = i + (ferme ? 2 : 1);
    if (!/[a-z]/i.test(h[j] || "")) { if (ferme) return null; i++; continue; } // « < » isolé : simple texte
    let k = j; while (k < n && !blanc(h[k]) && h[k] !== "/" && h[k] !== ">") k++;
    const nom = h.slice(j, k).toLowerCase(), attrs = []; j = k;
    for (;;) {
      while (j < n && (blanc(h[j]) || h[j] === "/")) j++;
      if (j >= n) return null;
      if (h[j] === ">") break;
      k = j; if (h[k] === "=") return null;
      while (k < n && !blanc(h[k]) && h[k] !== "/" && h[k] !== ">" && h[k] !== "=") k++;
      const an = h.slice(j, k).toLowerCase(); let v = ""; j = k;
      while (j < n && blanc(h[j])) j++;
      if (h[j] === "=") {
        j++; while (j < n && blanc(h[j])) j++;
        const q = h[j]; if (q !== '"' && q !== "'") return null; // valeur sans guillemets : jamais produite par la caisse
        k = h.indexOf(q, j + 1); if (k < 0) return null; v = h.slice(j + 1, k); j = k + 1;
      }
      attrs.push([an, v]);
    }
    out.push({ nom, ferme, attrs, debut, fin: j + 1 }); i = j + 1;
  }
  return out;
}
// -> { ok:true, html } | { ok:false, motif }. logoEnregistre : fonction async -> logo de la fiche (lue seulement si nécessaire).
async function lxCampImagesControler(html, salonId, logoEnregistre) {
  const h = String(html || ""), non = (motif) => ({ ok: false, motif });
  const balises = lxBalisesLire(h); if (!balises) return non("html");
  const base = `${CONFIG.SUPABASE_URL}/storage/v1/object/public/${LX_CAMP_IMG_SEAU}/`; let images = 0, logos = 0, remplace = null;
  for (const b of balises) {
    if (!LX_CAMP_BALISES.has(b.nom)) return non("balise " + b.nom.slice(0, 20));
    if (b.ferme) continue;
    const vus = new Set(); let src = null, style = "";
    for (const [a, v] of b.attrs) {
      if (vus.has(a)) return non("attribut répété"); vus.add(a);
      if (/^on/.test(a) || ["srcset", "background", "poster", "data", "lowsrc", "dynsrc", "xlink:href", "ping", "http-equiv", "srcdoc"].includes(a)) return non("attribut " + a.slice(0, 20));
      if (a === "src") { if (b.nom !== "img") return non("src hors image"); src = v; }
      if (a === "style") { style = v; if (!lxCampStyleOk(v)) return non("style"); }
    }
    if (b.nom !== "img") continue;
    if (src == null) return non("image sans adresse");
    const s = src.replace(/&amp;/g, "&");
    if (s === "https://luxyra.fr/email/luxyra-logo-128.png" || /^https:\/\/luxyra\.fr\/icons\/social\/(facebook|instagram|tiktok)\.png$/.test(s)) continue;
    if (salonId && new RegExp(`^https:\\/\\/luxyra\\.fr\\/api\\/salon-logo\\/${salonId}\\.png\\?v=\\d{1,9}$`).test(s)) continue;
    if (s.startsWith(base)) { if (!salonId || !lxCampImgNomOk(s.slice(base.length), salonId)) return non("autre établissement ou adresse incorrecte"); if (++images > 1) return non("plusieurs images"); continue; }
    // logo saisi par son adresse (Paramètres) : admis s'il est celui de la fiche ; sinon (appareil pas à jour), remplacé par celui de la fiche
    if (style === LX_CAMP_LOGO_STYLE && ++logos === 1) {
      const l = String((await logoEnregistre()) || "").trim();
      const dec = src.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");
      if (l && dec === l) continue;
      const bon = /^data:image\/(png|jpe?g|webp);base64,/i.test(l) ? `https://luxyra.fr/api/salon-logo/${salonId}.png?v=${l.length}` : (/^https?:\/\//i.test(l) ? l : "");
      remplace = { b, src, bon }; continue;
    }
    return non("adresse extérieure");
  }
  if (!remplace) return { ok: true, html: h };
  const t = h.slice(remplace.b.debut, remplace.b.fin), e = (x) => x.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  return { ok: true, html: h.slice(0, remplace.b.debut) + (remplace.bon ? t.split(remplace.src).join(e(remplace.bon)) : "") + h.slice(remplace.b.fin) };
}
async function lxSha256Hex(t) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(String(t)));
  return Array.from(new Uint8Array(b)).map((x) => x.toString(16).padStart(2, "0")).join("");
}
function lxEmailTexteNormalise(html) {
  return String(html || "").replace(/<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]*>/g, " ").replace(/&nbsp;|&#160;/g, " ").replace(/\s+/g, " ").trim().slice(0, 50000);
}
// Salon de l'appelant connecté : celui demandé s'il en est propriétaire, sinon son établissement ouvert.
async function lxEmailSalonAppelant(env, acces, salonIdDemande) {
  try {
    if (!acces || !acces.user || !acces.user.id) return null;
    if (salonIdDemande && await lxOwnsSalon(env, acces.user.id, salonIdDemande)) return String(salonIdDemande);
    if (lxIsAdminUser(acces.user)) return null;
    const r = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/salons?select=id&user_id=eq.${encodeURIComponent(acces.user.id)}&ferme_le=is.null&order=created_at.desc&limit=1`, { headers: _sbHeaders(env) });
    const a = r.ok ? await r.json() : [];
    return (Array.isArray(a) && a[0] && a[0].id) ? String(a[0].id) : null;
  } catch (e) { return null; }
}
// -> { doublon:true } | { cle, journalise:true } | { cle:null } (pas de réservation : envoi quand même)
async function lxEmailReserver(env, o) {
  try {
    if (!o || !o.salonId || !o.to) return { cle: null };
    const to = String(o.to).trim().toLowerCase();
    let contexte = LX_EMAIL_CONTEXTES.has(String(o.context || "")) ? String(o.context) : "luxyra_auto";
    let cle = null, precedente = null;
    const dk = (typeof o.dedupKey === "string") ? o.dedupKey.trim() : "";
    if (dk && dk.length <= 300 && dk.indexOf(o.salonId + "|") === 0) cle = dk;
    // « rappel_24h » sert aussi de verrou au rappel serveur : n'est accepté qu'avec la clé exacte du rappel
    if (contexte === "rappel_24h" && !(cle && new RegExp("^" + o.salonId + "\\|rappel_24h_email\\|" + to.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\|\\d{4}-\\d{2}-\\d{2}$").test(cle))) contexte = "luxyra_auto";
    if (!cle) {
      const h = (await lxSha256Hex(to + "\n" + String(o.subject || "") + "\n" + lxEmailTexteNormalise(o.html))).slice(0, 40);
      const tranche = Math.floor(Date.now() / LX_EMAIL_FENETRE_MS);
      cle = `${o.salonId}|email|${h}|${tranche}`; precedente = `${o.salonId}|email|${h}|${tranche - 1}`;
    }
    if (precedente) {
      const depuis = new Date(Date.now() - LX_EMAIL_FENETRE_MS).toISOString();
      const rp = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/messaging_log?select=id&dedup_key=eq.${encodeURIComponent(precedente)}&created_at=gte.${encodeURIComponent(depuis)}&limit=1`, { headers: _sbHeaders(env) });
      if (rp.ok) { const ap = await rp.json(); if (Array.isArray(ap) && ap.length) return { doublon: true }; }
    }
    const r = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/messaging_log`, {
      method: "POST", headers: _sbHeaders(env, { Prefer: "return=minimal" }),
      body: JSON.stringify({ salon_id: o.salonId, type: "email", recipient: to, content: String(o.subject || "").slice(0, 300), via: "brevo",
                             context: contexte, client_nom: o.toName ? String(o.toName).slice(0, 120) : null, dedup_key: cle })
    });
    if (r.status === 409) return { doublon: true };
    if (r.ok) return { cle, journalise: true };
    const t = await r.text().catch(() => "");
    if (/23505|duplicate key/i.test(t)) return { doublon: true };
    console.warn("[email anti-doublon] réservation impossible:", r.status, t.slice(0, 200));
    return { cle: null };
  } catch (e) { console.warn("[email anti-doublon]", e && e.message); return { cle: null }; }
}
async function lxEmailLiberer(env, cle) {
  if (!cle) return;
  try { await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/messaging_log?dedup_key=eq.${encodeURIComponent(cle)}`, { method: "DELETE", headers: _sbHeaders(env, { Prefer: "return=minimal" }) }); } catch (e) {}
}

// ============================================================
// EMAIL: TICKET — FIX W4: "conforme NF525" pas "certifié"
// ============================================================
async function handleEmailTicket(request, env) {
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  if (!checkRateLimit("email_ticket:" + ip, 30)) return jsonResponse({ error: "Trop de requêtes. Réessayez dans 1 minute." }, 429);
  const body = await request.json();
  let { clientEmail, clientName, salonName, salonEmail, ticketNum, ticketHtml, clientId } = body;
  // SECURITE 2026-10-08 : salon connecte / appel serveur, OU client connecte (uniquement vers SA propre adresse)
  const _acces = await lxGuardConnecte(request, env);
  if (!_acces.ok) {
    const _cl = body.session_token ? await verifyClientSession(body.session_token, env) : null;
    if (!_cl || !_cl.email) return jsonResponse({ error: "Authentification requise" }, 401);
    // 2026-10-14 : envoi seulement vers une adresse VÉRIFIÉE (sinon le formulaire servait à écrire à n'importe qui)
    if (!lxEmailVerifie(_cl)) return jsonResponse({ error: "Confirmez d'abord votre adresse email (lien envoyé à l'inscription)." }, 403);
    clientEmail = _cl.email; clientId = null; salonEmail = null;
  }
  if (!clientEmail || !ticketNum) return jsonResponse({ error: "clientEmail et ticketNum requis" }, 400);
  if (!ticketHtml) return jsonResponse({ error: "ticketHtml requis" }, 400);
  // 01/11/2026 (audit global serveur I3) : destinataire unique valide, n° de ticket simple, noms nettoyés ; pour un établissement,
  // nom et adresse de réponse lus en base et plafond quotidien persistant (300/jour, réglable email_ticket_max_jour).
  if (typeof clientEmail !== "string" || !/^[^\s@<>,;]{1,64}@[^\s@<>,;]{1,190}\.[A-Za-z0-9-]{2,63}$/.test(clientEmail.trim())) return jsonResponse({ error: "Adresse e-mail invalide" }, 400);
  clientEmail = clientEmail.trim();
  ticketNum = String(ticketNum).replace(/[^A-Za-z0-9 _.\/-]/g, "").slice(0, 40);
  if (!ticketNum) return jsonResponse({ error: "ticketNum invalide" }, 400);
  const _np = (v, n) => String(v || "").replace(/[\u0000-\u001f<>"&]/g, "").replace(/\s+/g, " ").trim().slice(0, n);
  clientName = _np(clientName, 80); salonName = _np(salonName, 70);
  let _quotaTk = null;
  if (_acces.ok && !_acces.internal && _acces.user && !lxIsAdminUser(_acces.user)) {
    const _sidT = await lxEmailSalonAppelant(env, _acces, body.salon_id);
    if (!_sidT) return jsonResponse({ error: "Envoi réservé à l'établissement." }, 403);
    try { const _st = await supabaseGet(env, _sidT); if (_st) { salonName = _np(_st.nom || salonName, 70); salonEmail = /^[^\s@<>]+@[^\s@<>]+\.[A-Za-z0-9-]{2,63}$/.test(String(_st.email || "")) ? String(_st.email) : null; } } catch (_) {}
    const _qT = await lxQuotaJour(env, _sidT, "email_ticket", await lxConfigNombre(env, "email_ticket_max_jour", 300));
    if (_qT === false) return jsonResponse({ success: false, error: "Limite du jour atteinte pour l'envoi des tickets par e-mail.", code: "quota_jour" }, 429);
    if (_qT === true) _quotaTk = _sidT; // compteur indisponible (null) : ticket transactionnel envoyé quand même (alerte levée)
  } else if (!_acces.ok) { salonName = _np(salonName, 70); }
  // FIX 2026-05-14 : lien désinscription RGPD obligatoire si clientId fourni
  let unsubLink = "";
  if (clientId) {
    try { unsubLink = await buildUnsubscribeUrl(clientId, "email", env); } catch (e) { unsubLink = ""; }
  }
  const unsubBlock = unsubLink ? `<div style="margin-top:10px"><a href="${unsubLink}" style="color:#bbb;font-size:10px;text-decoration:underline">Se désinscrire des emails</a></div>` : "";
  const emailHtml = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>body{font-family:'Helvetica Neue',Arial,sans-serif;background:#f5f5f5;margin:0;padding:20px}.wrapper{max-width:500px;margin:0 auto}.header{background:#0b0b0b;padding:24px;text-align:center;color:#fff;border-radius:12px 12px 0 0;border-bottom:3px solid #c8a84e}.header h1{margin:0;font-size:20px;color:#d4a843;letter-spacing:1px}.header p{margin:4px 0 0;font-size:13px;color:rgba(255,255,255,.7)}.ticket-container{background:#fff;padding:24px;border-left:1px solid #e0e0e0;border-right:1px solid #e0e0e0;font-family:'Courier New',monospace;font-size:12px;line-height:1.5;color:#000}.ticket-container table{width:100%;border-collapse:collapse}.footer{text-align:center;padding:16px;font-size:11px;color:#999;border:1px solid #e0e0e0;border-top:none;border-radius:0 0 12px 12px;background:#fff}</style></head><body><div class="wrapper"><div class="header"><h1>${salonName||"Votre salon"}</h1><p>Votre ticket de caisse N°${ticketNum}</p></div><div class="ticket-container">${ticketHtml}</div><div class="footer"><img src="https://luxyra.fr/email/luxyra-logo-128.png" width="28" height="28" alt="Luxyra" style="display:block;margin:0 auto 6px;border-radius:6px">Envoyé via <strong>Luxyra</strong> — Logiciel de caisse sécurisé, attestation de conformité de l'éditeur<br>Art. 286-I-3° bis du CGI<br><em style="font-size:10px;color:#bbb">Facture sur demande auprès de l'établissement.</em>${unsubBlock}</div></div></body></html>`;
  // 2026-10-15 : anti-doublon (même ticket au même client en moins de 10 min, deux appareils / double appui)
  const _salonRes = _acces.ok ? await lxEmailSalonAppelant(env, _acces, body.salon_id) : null;
  const _res = _salonRes ? await lxEmailReserver(env, { salonId: _salonRes, to: clientEmail, toName: clientName, context: "ticket",
    subject: `Votre ticket N°${ticketNum} — ${salonName || ""}`, html: ticketHtml }) : { cle: null };
  if (_res.doublon) return jsonResponse({ success: true, deduplique: true, journalise: true });
  const encoder = new TextEncoder();
  const fullHtml = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Ticket ${salonName} N°${ticketNum}</title><style>*{margin:0;padding:0;box-sizing:border-box}body{font-family:'Courier New',monospace;padding:15px;max-width:340px;margin:0 auto;font-size:12px;line-height:1.5;color:#000;background:#fff}table{width:100%;border-collapse:collapse}@media print{body{padding:5px}}</style></head><body>${ticketHtml}</body></html>`;
  const bytes = encoder.encode(fullHtml);
  let b64 = ""; for (let i = 0; i < bytes.length; i++) b64 += String.fromCharCode(bytes[i]); b64 = btoa(b64);
  let result;
  try {
    result = await brevoSendEmail(env, {
      to: clientEmail, toName: clientName, senderName: salonName || "Luxyra", senderEmail: "contact@luxyra.fr",
      replyTo: salonEmail, subject: `Votre ticket N°${ticketNum} — ${salonName || ""}`,
      htmlContent: emailHtml, textContent: `Bonjour, voici votre ticket N°${ticketNum} de ${salonName || "votre salon"}.`,
      attachment: [{ name: `Ticket-${ticketNum}-${(salonName||"Luxyra").replace(/[^a-zA-Z0-9]/g,"_")}.html`, content: b64 }]
    });
  } catch (e) { await lxEmailLiberer(env, _res.cle); if (_quotaTk) await lxQuotaRendre(env, _quotaTk, "email_ticket"); throw e; }
  // 2026-10-15 : un refus de Brevo n'est plus annoncé comme un succès ; la réservation est libérée
  if (!result || (!result.messageId && (result.code || result.message))) {
    await lxEmailLiberer(env, _res.cle); if (_quotaTk) await lxQuotaRendre(env, _quotaTk, "email_ticket");
    try { await reportWorkerError(env, "worker:email-ticket", new Error("envoi refusé par Brevo"), { code: (result && result.code) || null }, "warning"); } catch (_) {}
    return jsonResponse({ success: false, error: "Le ticket n'a pas pu être envoyé (adresse refusée ou service indisponible)." });
  }
  return jsonResponse({ success: true, messageId: result.messageId, journalise: !!_res.journalise });
}

async function handleEmailWelcome(request, env) {
  // SECURITE 2026-10-08 : route sans appelant connu -> reservee aux appels serveur.
  if (!(await lxIsInternal(request, env))) return jsonResponse({ error: "Route desactivee" }, 410);
  const body = await request.json();
  const { email, nom, prenom, nomSalon, plan, identifiant, motDePasse } = body;
  if (!email) return jsonResponse({ error: "email requis" }, 400);
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>body{font-family:'Helvetica Neue',Arial,sans-serif;background:#f5f5f5;margin:0;padding:20px}.card{max-width:520px;margin:0 auto;background:#fff;border-radius:12px;overflow:hidden;box-shadow:0 2px 12px rgba(0,0,0,.08)}.header{background:#0b0b0b;padding:26px 30px 22px;text-align:center;color:#fff;border-bottom:3px solid #c8a84e}.header h1{margin:0;font-size:24px;color:#d4a843}.body{padding:30px}.creds{background:#f8f6f0;border:1px solid #e8e0d0;border-radius:10px;padding:20px;margin:20px 0;text-align:center}.creds .label{font-size:12px;color:#999;text-transform:uppercase;letter-spacing:1px;margin-bottom:4px}.creds .value{font-size:16px;font-weight:700;color:#1a1a2e;margin-bottom:12px}.btn{display:inline-block;padding:14px 40px;background:linear-gradient(135deg,#d4a843,#b8960f);color:#fff;text-decoration:none;border-radius:10px;font-weight:700;font-size:15px}.footer{text-align:center;padding:16px;font-size:11px;color:#999;border-top:1px solid #f0f0f0}</style></head><body><div class="card"><div class="header"><img src="https://luxyra.fr/email/luxyra-logo-128.png" width="64" height="64" alt="Luxyra" style="display:block;margin:0 auto 10px;border-radius:12px"><h1>Bienvenue sur Luxyra !</h1><p style="color:rgba(255,255,255,.7);margin-top:8px">Votre essai gratuit de 14 jours commence maintenant</p></div><div class="body"><p>Bonjour ${prenom||""} ${nom||""},</p><p>Votre établissement <strong>${nomSalon||""}</strong> est prêt.</p><div class="creds"><div class="label">Email de connexion</div><div class="value">${identifiant||email}</div><div class="label">Mot de passe</div><div class="value">${motDePasse||"(celui que vous avez choisi)"}</div></div><div style="text-align:center;margin:24px 0"><a href="https://luxyra.fr/app" class="btn">Accéder à mon salon →</a></div><p style="font-size:13px;color:#666">Votre formule d'essai <strong>${plan||"Essentiel"}</strong> est active pendant 14 jours.</p></div><div class="footer">Luxyra — Alexandre JENSEN, entrepreneur individuel — SIRET 910 928 464 00023<br>29 rue de l'Abbé Alexandre Pax, 57200 Sarreguemines — luxyra.fr — contact@luxyra.fr</div></div></body></html>`;
  const result = await brevoSendEmail(env, { to: email, toName: `${prenom||""} ${nom||""}`.trim(), senderName: "Luxyra", senderEmail: "contact@luxyra.fr", subject: "Bienvenue sur Luxyra — Vos identifiants", htmlContent: html, textContent: "", replyTo: null, attachment: null });
  return jsonResponse({ success: true, messageId: result.messageId, result });
}

// ============================================================
// 2026-10-30 — E-MAIL CLIENT REJETÉ (adresse mal saisie)
// Appel interne (x-lx-internal) de lx-brevo-webhook. L'URL du webhook étant publique, on ne croit pas l'appel
// sur parole : le rejet est VÉRIFIÉ dans le journal des événements Brevo (hardBounces / invalid, 30 jours) avant
// de marquer le compte Luxyra (clients_luxyra.email_rejete_at). Effets : bandeau « adresse incorrecte » dans
// l'espace client (correction possible tant que l'adresse n'est pas confirmée) ; RDV sur mesure : SMS au lieu de l'e-mail.
// Le marquage est effacé par lx-profile quand l'adresse change ou est confirmée.
// ============================================================
async function lxBrevoRejetVerifie(env, email) {
  const r = await fetch(`https://api.brevo.com/v3/smtp/statistics/events?email=${encodeURIComponent(email)}&days=30&limit=50&sort=desc`, { headers: { "api-key": env.BREVO_API_KEY, Accept: "application/json" } });
  if (!r.ok) return { ok: false, http: r.status };
  const j = await r.json().catch(() => ({}));
  const ev = (Array.isArray(j && j.events) ? j.events : []).find((x) => x && String(x.email || "").toLowerCase() === email && (x.event === "hardBounces" || x.event === "invalid"));
  return { ok: true, rejet: !!ev, motif: ev ? (ev.event === "invalid" ? "Adresse invalide" : "Rejet définitif") + (ev.reason ? " — " + String(ev.reason).slice(0, 150) : "") : "" };
}
async function handleEmailRejetSignale(request, env) {
  if (!(await lxIsInternal(request, env))) return jsonResponse({ error: "Accès refusé" }, 403);
  let body = null; try { body = await request.json(); } catch (_) { body = null; }
  const emails = [...new Set((Array.isArray(body && body.emails) ? body.emails : []).map((e) => String(e || "").toLowerCase().trim()).filter((e) => e.length <= 200 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)))].slice(0, 20);
  const out = [];
  for (const email of emails) {
    try {
      // seulement les comptes clients Luxyra existants et pas encore marqués (évite un appel Brevo inutile)
      const q = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/clients_luxyra?select=id&email=eq.${encodeURIComponent(email)}&email_rejete_at=is.null&limit=1`, { headers: _sbHeaders(env) });
      const rows = q.ok ? await q.json() : [];
      if (!Array.isArray(rows) || !rows.length) { out.push({ statut: "ignore" }); continue; }
      const v = await lxBrevoRejetVerifie(env, email);
      if (!v.ok) { out.push({ statut: "brevo_" + v.http }); continue; }
      if (!v.rejet) { out.push({ statut: "non_confirme" }); continue; }
      const u = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/clients_luxyra?id=eq.${encodeURIComponent(rows[0].id)}&email=eq.${encodeURIComponent(email)}&email_rejete_at=is.null`, { method: "PATCH", headers: { ..._sbHeaders(env), "Content-Type": "application/json", Prefer: "return=minimal" }, body: JSON.stringify({ email_rejete_at: new Date().toISOString(), email_rejet_motif: v.motif.slice(0, 200) }) });
      out.push({ statut: u.ok ? "marque" : "echec_" + u.status });
    } catch (e) { out.push({ statut: "erreur" }); }
  }
  return jsonResponse({ ok: true, resultats: out });
}
// 2026-10-30 : adresse d'un client marquée « rejetée » (pour ne pas lui écrire en vain : SMS à la place quand c'est prévu)
async function lxEmailClientRejete(env, email) {
  const e = String(email || "").toLowerCase().trim();
  if (!e) return false;
  try {
    const r = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/clients_luxyra?select=id&email=eq.${encodeURIComponent(e)}&email_rejete_at=not.is.null&limit=1`, { headers: _sbHeaders(env) });
    const d = r.ok ? await r.json() : [];
    return Array.isArray(d) && d.length > 0;
  } catch (_) { return false; }
}

async function handleEmailCustom(request, env) {
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  // 2026-10-14 audit : les envois serveur (rappels e-mail en cron, x-lx-internal) partent tous de la meme IP :
  // la limite par IP ne s'applique qu'aux appels navigateur (sinon un lot de rappels serait coupe a 20/min).
  const _interneEm = await lxIsInternal(request, env);
  if (!_interneEm && !checkRateLimit("email_custom:" + ip, 20)) return jsonResponse({ error: "Trop de requêtes. Réessayez dans 1 minute." }, 429);
  // SECURITE 2026-10-08 : plus d'envoi anonyme depuis contact@luxyra.fr (appel serveur ou utilisateur connecte).
  const _acces = await lxGuardConnecte(request, env);
  if (!_acces.ok) {
    // Cas de l'inscription (session parfois absente) : seulement vers l'equipe Luxyra, ou vers l'email
    // d'un salon cree il y a moins de 30 minutes (email de bienvenue).
    let _permis = false;
    try {
      const _b = await lxBodyCopie(request);
      const _to = String((_b && _b.to) || "").toLowerCase().trim();
      if (_to === "contact@luxyra.fr" || _to === "support@luxyra.fr") _permis = checkRateLimit("email_custom_equipe:" + ip, 5);
      else if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(_to)) {
        const _depuis = new Date(Date.now() - 30 * 60 * 1000).toISOString();
        const _r = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/salons?select=id&email=eq.${encodeURIComponent(_to)}&created_at=gte.${encodeURIComponent(_depuis)}&limit=1`, { headers: _sbHeaders(env) });
        const _a = _r.ok ? await _r.json() : [];
        _permis = Array.isArray(_a) && _a.length > 0 && checkRateLimit("email_custom_bienvenue:" + _to, 2);
      }
    } catch (_e) { _permis = false; }
    if (!_permis) return jsonResponse({ error: "Authentification requise" }, 401);
  }
  if (_acces.user && !checkRateLimit("email_custom_u:" + _acces.user.id, 30)) return jsonResponse({ error: "Trop de requêtes. Réessayez dans 1 minute." }, 429);
  const _corps = await request.json();
  let { to, toName, salonName, salonEmail, subject, htmlContent, textContent } = _corps;
  const _essai = _corps.context === "essai_campagne"; // 7.0.15 : essai d'une campagne, à l'adresse de l'établissement seulement
  if (!to || !subject) return jsonResponse({ error: "to et subject requis" }, 400);
  // 01/11/2026 (audit global serveur I3) : un seul destinataire valide ; depuis le navigateur, un destinataire LIBRE n'est permis
  // qu'au propriétaire d'un établissement actif (nom d'expéditeur et adresse de réponse lus en base) ; sinon seulement l'équipe
  // Luxyra ou sa propre adresse. Noms nettoyés (pas de balise, pas de saut de ligne).
  if (typeof to !== "string" || !/^[^\s@<>,;]{1,64}@[^\s@<>,;]{1,190}\.[A-Za-z0-9-]{2,63}$/.test(to.trim())) return jsonResponse({ error: "Adresse du destinataire invalide" }, 400);
  to = to.trim();
  const _nomPropre = (v, n) => String(v || "").replace(/[\u0000-\u001f<>"]/g, "").replace(/\s+/g, " ").trim().slice(0, n);
  toName = _nomPropre(toName, 80); salonName = _nomPropre(salonName, 70); subject = String(subject).replace(/[\r\n]+/g, " ").slice(0, 200);
  if (_acces.ok && !_acces.internal && _acces.user && !lxIsAdminUser(_acces.user)) {
    const _toL = to.toLowerCase();
    const _equipeOuSoi = !_essai && (_toL === "contact@luxyra.fr" || _toL === "support@luxyra.fr" || (_acces.user.email && _toL === String(_acces.user.email).toLowerCase()));
    const _sid = await lxEmailSalonAppelant(env, _acces, _corps.salon_id);
    let _sal = null;
    if (_sid) { try { _sal = await supabaseGet(env, _sid); } catch (_) { _sal = null; } }
    const _actif = _sal && !_sal.ferme_le && !["suspended", "cancelled"].includes(String(_sal.status || ""));
    if (!_equipeOuSoi && !_actif) return jsonResponse({ error: "Envoi réservé à un établissement actif." }, 403);
    if (_actif && !_equipeOuSoi) {
      salonName = _nomPropre(_sal.nom || "Luxyra", 70);
      salonEmail = /^[^\s@<>]+@[^\s@<>]+\.[A-Za-z0-9-]{2,63}$/.test(String(_sal.email || "")) ? String(_sal.email) : undefined;
    } else if (!_equipeOuSoi) { salonName = "Luxyra"; salonEmail = undefined; }
    if (salonEmail && !/^[^\s@<>]+@[^\s@<>]+\.[A-Za-z0-9-]{2,63}$/.test(String(salonEmail))) salonEmail = undefined;
    if (_essai) { // le destinataire n'est jamais celui demandé : c'est l'adresse enregistrée de l'établissement
      if (!salonEmail) return jsonResponse({ success: false, code: "sans_adresse", error: "Indiquez l'adresse e-mail de votre établissement dans Paramètres." }, 400);
      if (!checkRateLimit("email_essai:" + _sid, 5)) return jsonResponse({ success: false, code: "essais", error: "Trop d'essais à la suite. Réessayez dans une minute." }, 400);
      to = salonEmail; toName = salonName;
    }
  } else if (_essai) return jsonResponse({ success: false, error: "Essai réservé à l'établissement." }, 403);
  // 7.0.15 : images d'une campagne (ou d'un essai) venant du navigateur -> seulement Luxyra et CET établissement
  if (_acces.ok && !_acces.internal && (_essai || LX_EMAIL_CONTEXTES_MARKETING.has(String(_corps.context || "")) || String(htmlContent || "").includes(LX_CAMP_IMG_SEAU))) {
    const _sidI = await lxEmailSalonAppelant(env, _acces, _corps.salon_id);
    const _ctl = await lxCampImagesControler(htmlContent, _sidI, async () => { try { const x = _sidI ? await supabaseGet(env, _sidI) : null; return x && x.logo; } catch (_) { return null; } });
    if (!_ctl.ok) {
      try { await reportWorkerError(env, "worker:email-image", new Error("image de campagne refusée : " + _ctl.motif), { salon: String(_sidI || "").slice(0, 8) }, "warning"); } catch (_) {}
      return jsonResponse({ success: false, code: "image_refusee", error: "E-mail refusé : seule une image ajoutée depuis Luxyra par cet établissement est acceptée." }, 400);
    }
    if (htmlContent) htmlContent = _ctl.html;
  }
  // 02/11/2026 (conformité) : e-mail publicitaire (campagne, anniversaire, relance) envoyé depuis l'app -> refusé si la fiche de ce
  // destinataire a refusé les e-mails ou les OFFRES par e-mail (compte en ligne relié). Les rappels / confirmations ne sont pas concernés.
  if (_acces.ok && !_acces.internal && LX_EMAIL_CONTEXTES_MARKETING.has(String(_corps.context || ""))) {
    const _sidC = await lxEmailSalonAppelant(env, _acces, _corps.salon_id);
    if (_sidC) {
      try {
        const _rq = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/clients?select=id&salon_id=eq.${_sidC}&email=ilike.${encodeURIComponent(to.replace(/[%_*]/g, ""))}&fusionne_dans=is.null&or=(email_ok.is.false,email_marketing_ok.is.false)&limit=1`, { headers: _sbHeaders(env) });
        const _jq = _rq.ok ? await _rq.json() : [];
        if (Array.isArray(_jq) && _jq.length) return jsonResponse({ success: false, code: "sans_consentement", error: "Ce client n'accepte pas les offres par e-mail." }, 409);
      } catch (_) {}
    }
  }
  // 2026-10-15 : anti-doublon multi-appareils (voir lxEmailReserver). Appels serveur : déjà réservés en base.
  let _res = { cle: null };
  if (_acces.ok && !_acces.internal && !_essai) { // 7.0.15 : un essai n'est ni réservé ni inscrit dans le journal des messages
    const _salonRes = await lxEmailSalonAppelant(env, _acces, _corps.salon_id);
    if (_salonRes) _res = await lxEmailReserver(env, { salonId: _salonRes, to, toName, subject, html: htmlContent || textContent || "", context: _corps.context, dedupKey: _corps.dedupKey });
    if (_res.doublon) return jsonResponse({ success: true, deduplique: true, journalise: true });
  }
  // 2026-10-31 (-3, contre-audit bons v2 R1 ; bons v3 R3a) : plafond QUOTIDIEN PERSISTANT par établissement (ou par compte
  // sans établissement) pour les envois depuis le navigateur — protège la réputation de l'expéditeur Brevo. Décompté APRÈS
  // la validation (to/subject) et APRÈS l'anti-doublon ; rendu si Brevo refuse l'envoi. Usage réel relevé : 5 e-mails/jour au
  // plus par établissement ; plus grosse base clients avec e-mail : 75. Réglable : app_config.config.email_custom_max_jour
  // (défaut 500). Compteur indisponible : envoi autorisé (rappels de RDV jamais bloqués), alerte server_errors (1/h).
  let _quotaId = null;
  if (_acces.ok && !_acces.internal && _acces.user && !lxIsAdminUser(_acces.user)) {
    const _idQuota = (await lxEmailSalonAppelant(env, _acces, _corps.salon_id)) || _acces.user.id;
    const _maxJ = await lxConfigNombre(env, "email_custom_max_jour", 500);
    const _q = await lxQuotaJour(env, _idQuota, "email_custom", _maxJ);
    if (_q === false) {
      await lxEmailLiberer(env, _res.cle);
      try { await reportWorkerError(env, "worker:email-quota", new Error(`plafond quotidien atteint (${_maxJ})`), { salon: String(_idQuota).slice(0, 8) }, "warning"); } catch (_) {}
      return jsonResponse({ success: false, error: `Limite du jour atteinte (${_maxJ} e-mails). Réessayez demain ou contactez Luxyra.`, code: "quota_jour" }, 429);
    }
    if (_q === true) _quotaId = _idQuota;
    // 01/11 (contre-audit S2 I-4) : compteur indisponible -> les e-mails TRANSACTIONNELS (confirmation, rappel, ticket…) partent
    // quand même (alerte déjà levée par lxQuotaJour, 1/h) ; seuls les envois marketing / de masse attendent le compteur.
    else if (_q !== false && LX_EMAIL_CONTEXTES_MARKETING.has(String(_corps.context || ""))) return jsonResponse({ success: false, error: "Envoi momentanément indisponible : réessayez dans quelques minutes.", code: "quota_indisponible" }, 503);
  }
  // 2026-10-17 audit réglages (#4) : campagnes / anniversaires / relances -> lien « Se désinscrire » + en-tête List-Unsubscribe.
  // Lien fourni par le serveur (appel interne, déjà présent dans le HTML) ou calculé ici pour la fiche du salon de l'appelant.
  let _html = htmlContent || "", _texte = textContent || "", _entetes = null;
  if (LX_EMAIL_CONTEXTES_MARKETING.has(String(_corps.context || ""))) {
    let _lien = (_acces.internal && typeof _corps.unsubscribeUrl === "string" && /^https:\/\/luxyra\.fr\/(stop\/[0-9a-f]{10}|s\/[a-z0-9]{6})$/.test(_corps.unsubscribeUrl)) ? _corps.unsubscribeUrl : "";
    if (!_lien) {
      const _sl = _acces.internal ? (/^[0-9a-f-]{36}$/i.test(String(_corps.salon_id || "")) ? String(_corps.salon_id) : null) : await lxEmailSalonAppelant(env, _acces, _corps.salon_id);
      if (_sl) _lien = await lxLienDesinscription(env, _sl, to, "email");
    }
    if (_lien) {
      if (!/luxyra\.fr\/stop\/[0-9a-f]{10}|luxyra\.fr\/s\/[a-z0-9]{6}|\/api\/unsubscribe\?/.test(_html)) _html = lxAjouterPiedDesinscription(_html, _lien);  // 2026-10-17 : liens courts /s/ reconnus (pas de 2e pied)
      if (_texte && _texte.indexOf(_lien) < 0) _texte += "\n\nSe désinscrire : " + _lien;
      _entetes = { "List-Unsubscribe": `<${_lien}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" };
    }
  }
  // 7.0.15 : l'essai montre le même pied que la campagne, mais son lien est inactif (l'établissement ne peut pas se désinscrire lui-même)
  if (_essai) _html = lxAjouterPiedDesinscription(_html, "#").replace('<a href="#" style="color:#999;text-decoration:underline">Se désinscrire</a>', '<span style="color:#999;text-decoration:underline">Se désinscrire</span>');
  let result;
  try {
    result = await brevoSendEmail(env, { to, toName, senderName: salonName || "Luxyra", senderEmail: "contact@luxyra.fr", replyTo: salonEmail, subject, htmlContent: _html, textContent: _texte, attachment: null, headers: _entetes });
  } catch (e) { await lxEmailLiberer(env, _res.cle); if (_quotaId) await lxQuotaRendre(env, _quotaId, "email_custom"); throw e; }
  if (result.code || result.message) { await lxEmailLiberer(env, _res.cle); if (_quotaId) await lxQuotaRendre(env, _quotaId, "email_custom"); try { await reportWorkerError(env, "worker:email-custom", new Error("envoi refusé par Brevo"), { code: result.code || null, message: String(result.message || "").slice(0, 200) }, "warning"); } catch (_) {} return jsonResponse({ success: false, error: _acces.internal ? (result.message || result.code) : "L'e-mail n'a pas pu être envoyé (adresse refusée ou service indisponible)." }); }
  if (_essai) return jsonResponse({ success: true, messageId: result.messageId, destinataire: to });
  return jsonResponse({ success: true, messageId: result.messageId, journalise: !!_res.journalise });
}

// FIX W6: .trim() on SMS sender to avoid trailing space ("Excellence " → "Excellence")
// === Helper: gate SMS (vérifie plan Pro + crédits > 0 + décrémente atomiquement) ===
// Retourne { ok: true } si autorisé et crédits décrémentés, sinon { ok: false, status, error }
// Race-safe : utilise la RPC Postgres decrement_sms_credit (UPDATE WHERE > 0 RETURNING).
// → impossible de descendre sous 0 même avec des envois parallèles en burst.
async function gateSmsAndDecrementCredit(env, salonId, nbSms = 1) {
  if (!salonId) return { ok: false, status: 400, error: "salon_id requis" };
  const salon = await supabaseGet(env, salonId);
  if (!salon) return { ok: false, status: 404, error: "Salon introuvable" };
  // Plan Pro requis
  if (salon.plan !== "pro") return { ok: false, status: 403, error: "Plan Pro requis pour envoyer des SMS" };
  // 2026-10-09 : envoi suspendu par l'admin
  if (salon.sms_bloque === true) return { ok: false, status: 403, error: "Envoi de SMS suspendu pour ce salon — contactez le support Luxyra" };
  // Compte actif (pas suspended/cancelled)
  if (salon.status === "suspended" || salon.status === "cancelled") {
    return { ok: false, status: 403, error: "Compte suspendu — régularisez votre abonnement" };
  }
  // Décrément ATOMIQUE via RPC (race-safe — UPDATE WHERE sms_credits > 0)
  // Si 0 lignes mises à jour (crédits déjà à 0), renvoie {ok:false, remaining:0} sans rien modifier.
  try {
    const rpcRes = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/rpc/decrement_sms_credits`, {
      method: "POST",
      headers: {
        "apikey": env.SUPABASE_SERVICE_KEY,
        "Authorization": `Bearer ${env.SUPABASE_SERVICE_KEY}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ p_salon_id: salonId, p_nb: nbSms })
    });
    if (!rpcRes.ok) {
      console.error("decrement_sms_credit RPC HTTP error:", rpcRes.status);
      return { ok: false, status: 500, error: "Erreur décrément crédit SMS (rpc)" };
    }
    const rpcData = await rpcRes.json();
    if (!rpcData || rpcData.ok !== true) {
      const reste = Number(rpcData && rpcData.remaining || 0);
      return { ok: false, status: 402, soldeZero: reste <= 0, error: nbSms > 1 && reste > 0
        ? `Ce message compte ${nbSms} SMS (plus de 160 caractères) et il ne reste que ${reste} crédit(s) — raccourcissez-le ou rechargez via Paramètres > SMS`
        : "Plus de crédits SMS — rechargez via Paramètres > SMS" };
    }
    return { ok: true, remainingCredits: Number(rpcData.remaining || 0), nbSms };
  } catch (e) {
    console.error("decrement_sms_credit RPC error:", e?.message || e);
    return { ok: false, status: 500, error: "Erreur décrément crédit SMS" };
  }
}

// === Helper : alerte email quand un SMS automatique est bloqué (crédits 0) ===
// Rate-limité à 1 email/24h par salon via salons.last_sms_credit_alert_at.
// Ne block pas la réponse — fire & forget (waitUntil-style).
// 2026-10-09 : crédit atomique (packs, remboursements) + historique sms_mouvements
// ============================================================
// PARRAINAGE ENTRE SALONS (2026-10-10)
// Au 1er paiement réel d'un filleul, le parrain reçoit un crédit Stripe égal à UN mois de son abonnement
// (déduit automatiquement de sa prochaine facture, qui le mentionne). Parrain sans abonnement payant :
// récompense « en attente », appliquée dès son abonnement. Garde-fous : un filleul = une récompense,
// pas soi-même (même SIRET ou même client Stripe refusé), 12 mois offerts maximum par an et par parrain.
// ============================================================
async function lxSbGet(env, chemin) { const r = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/${chemin}`, { headers: _sbHeaders(env) }); return r.ok ? await r.json() : []; }
async function lxSbPatch(env, chemin, corps) { await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/${chemin}`, { method: "PATCH", headers: _sbHeaders(env, { Prefer: "return=minimal" }), body: JSON.stringify(corps) }); }
async function lxParrainageCrediter(env, parrain, par, filleulNom) {
  // abonnement payant actif requis pour créditer
  if (!parrain || !parrain.stripe_customer_id || !parrain.stripe_subscription_id || parrain.is_free) return { ok: false, attente: true };
  const sub = await stripeAPI(env, `subscriptions/${encodeURIComponent(parrain.stripe_subscription_id)}`, null, "GET");
  if (!sub || !["active", "trialing", "past_due"].includes(sub.status)) return { ok: false, attente: true };
  const it = sub.items && sub.items.data && sub.items.data[0];
  const cents = Number(it && it.price && it.price.unit_amount || 0) * Number(it && it.quantity || 1);
  if (!(cents > 0)) return { ok: false, attente: true };
  // plafond annuel
  const an = new Date(Date.now() - 365 * 86400000).toISOString();
  const deja = await lxSbGet(env, `parrainages?select=id&parrain_id=eq.${parrain.id}&statut=eq.recompense&recompense_le=gte.${encodeURIComponent(an)}`);
  if (Array.isArray(deja) && deja.length >= 12) return { ok: false, refus: "plafond de 12 mois offerts par an atteint" };
  const bt = await stripeAPI(env, `customers/${encodeURIComponent(parrain.stripe_customer_id)}/balance_transactions`, {
    amount: String(-cents), currency: "eur",
    description: `Parrainage : 1 mois offert (filleul ${String(filleulNom || "").slice(0, 60)})`,
    "metadata[type]": "parrainage", "metadata[parrainage_id]": par.id,
  });
  if (!bt || !bt.id) return { ok: false, erreur: (bt && bt.error && bt.error.message) || "crédit Stripe refusé" };
  return { ok: true, montant: cents / 100, ref: bt.id };
}
async function lxParrainageMailParrain(env, parrain, filleulNom, montant) {
  try {
    if (!parrain || !parrain.email) return;
    await brevoSendEmail(env, { to: parrain.email, toName: parrain.nom || "", senderEmail: "contact@luxyra.fr", senderName: "Luxyra",
      subject: "🎁 Votre parrainage : 1 mois offert !",
      htmlContent: lxMailLayout(`<p>Bonjour,</p><p><b>${String(filleulNom || "L’établissement que vous avez parrainé").replace(/</g, "&lt;")}</b> vient de souscrire son abonnement Luxyra. Comme promis, <b>votre prochain mois est offert</b>${montant ? ` (${String(montant.toFixed(2)).replace(".", ",")} € déduits de votre prochaine facture)` : ""}.</p><p>Continuez à partager votre code : chaque nouvel établissement abonné vous offre un mois de plus (jusqu'à 12 par an).</p>`, { titre: "Merci pour votre parrainage !" }),
      textContent: `Merci pour votre parrainage ! ${filleulNom || "L’établissement parrainé"} vient de s'abonner : votre prochain mois Luxyra est offert.`, replyTo: null, attachment: null });
  } catch (_) {}
}
async function lxParrainageRecompenser(env, filleulId) {
  const ps = await lxSbGet(env, `parrainages?select=*&filleul_id=eq.${filleulId}&statut=eq.inscrit&limit=1`);
  const par = ps[0]; if (!par) return;
  const [filleul, parrain] = [await supabaseGet(env, filleulId), await supabaseGet(env, par.parrain_id)];
  if (!filleul || !parrain) return;
  // garde-fous anti-abus
  const memeSiret = filleul.siret && parrain.siret && String(filleul.siret).slice(0, 9) === String(parrain.siret).slice(0, 9);
  const memeClient = filleul.stripe_customer_id && filleul.stripe_customer_id === parrain.stripe_customer_id;
  if (memeSiret || memeClient || filleul.id === parrain.id) {
    await lxSbPatch(env, `parrainages?id=eq.${par.id}`, { statut: "refuse", motif: memeSiret ? "même entreprise (SIREN identique)" : "même client" });
    return;
  }
  // verrou : passe de « inscrit » à « en cours » une seule fois (deux webhooks simultanés)
  const vr = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/parrainages?id=eq.${par.id}&statut=eq.inscrit`, { method: "PATCH", headers: _sbHeaders(env, { Prefer: "return=representation" }), body: JSON.stringify({ statut: "en_cours" }) });
  const va = vr.ok ? await vr.json() : []; if (!va.length) return;
  const r = await lxParrainageCrediter(env, parrain, par, filleul.nom);
  if (r.ok) {
    await lxSbPatch(env, `parrainages?id=eq.${par.id}`, { statut: "recompense", montant: r.montant, stripe_ref: r.ref, recompense_le: new Date().toISOString(), motif: null });
    await lxParrainageMailParrain(env, parrain, filleul.nom, r.montant);
  } else if (r.attente) {
    await lxSbPatch(env, `parrainages?id=eq.${par.id}`, { statut: "en_attente", motif: "appliqué dès que le parrain a un abonnement payant" });
  } else {
    await lxSbPatch(env, `parrainages?id=eq.${par.id}`, { statut: r.refus ? "refuse" : "en_attente", motif: r.refus || r.erreur || "à reprendre" });
  }
  try { await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/rpc/notify_admins`, { method: "POST", headers: _sbHeaders(env), body: JSON.stringify({ p_event_type: "payment_failed", p_title: "🎁 Parrainage", p_body: `${parrain.nom} ← ${filleul.nom} : ${r.ok ? "1 mois offert (" + r.montant + " €)" : (r.attente ? "en attente (parrain sans abonnement payant)" : (r.refus || r.erreur))}`, p_url: "/admin.html", p_payload: {} }) }); } catch (_) {}
}
async function lxParrainageAppliquerEnAttente(env, parrainId) {
  const ps = await lxSbGet(env, `parrainages?select=*&parrain_id=eq.${parrainId}&statut=eq.en_attente&order=cree_le.asc&limit=12`);
  if (!ps.length) return;
  const parrain = await supabaseGet(env, parrainId);
  for (const par of ps) {
    const vr = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/parrainages?id=eq.${par.id}&statut=eq.en_attente`, { method: "PATCH", headers: _sbHeaders(env, { Prefer: "return=representation" }), body: JSON.stringify({ statut: "en_cours" }) });
    const va = vr.ok ? await vr.json() : []; if (!va.length) continue;
    const filleul = await supabaseGet(env, par.filleul_id);
    const r = await lxParrainageCrediter(env, parrain, par, filleul && filleul.nom);
    if (r.ok) {
      await lxSbPatch(env, `parrainages?id=eq.${par.id}`, { statut: "recompense", montant: r.montant, stripe_ref: r.ref, recompense_le: new Date().toISOString(), motif: null });
      await lxParrainageMailParrain(env, parrain, filleul && filleul.nom, r.montant);
    } else {
      await lxSbPatch(env, `parrainages?id=eq.${par.id}`, { statut: r.refus ? "refuse" : "en_attente", motif: r.refus || r.erreur || par.motif });
      if (r.attente) break;
    }
  }
}

// 2026-10-10 : facture Luxyra pour un achat de SMS (pack ou recharge automatique) — une par paiement Stripe
async function lxFactureSms(env, salonId, qty, montantEur, piId, auto) {
  try {
    let tvaPct = 0;
    try { const r = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/app_config?id=eq.1&select=config`, { headers: _sbHeaders(env) }); const a = r.ok ? await r.json() : []; if (a[0] && a[0].config && a[0].config.luxyra_tva_pct != null) tvaPct = Number(a[0].config.luxyra_tva_pct); } catch (_) {}
    const ttc = Math.round(Number(montantEur) * 100) / 100, ht = Math.round(ttc / (1 + tvaPct / 100) * 100) / 100;
    const corps = { salon_id: salonId, numero: null, type: auto ? "sms_recharge_auto" : "sms_pack", description: `Pack ${qty} SMS${auto ? " (recharge automatique)" : ""}`,
      plan: null, montant_brut: ttc, remise: 0, montant_ht: ht, taux_tva: tvaPct, montant_tva: Math.round((ttc - ht) * 100) / 100, montant_ttc: ttc,
      stripe_payment_intent: piId || null, mode_paiement: "carte", status: "paid", date_paiement: new Date().toISOString() };
    const r = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/factures_luxyra`, { method: "POST", headers: _sbHeaders(env, { Prefer: "return=representation" }), body: JSON.stringify(corps) });
    if (!r.ok && r.status !== 409) console.error("facture SMS:", r.status, (await r.text()).slice(0, 200));
    else if (r.ok) { // 31/10 : identité figée + facture FR envoyée à l'établissement
      try { const _a = await r.json(); const _f = Array.isArray(_a) ? _a[0] : null; if (_f && _f.id) { await lxFactMeta(env, _f, null); await lxFactureLuxyraEnvoyer(env, _f.id); } } catch (e2) { console.error("facture SMS e-mail:", e2?.message || e2); }
    }
  } catch (e) { console.error("facture SMS:", e?.message || e); }
}
async function lxCrediterSms(env, salonId, nb, type, montant, motif, auteur) {
  try {
    const r = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/rpc/crediter_sms`, { method: "POST", headers: _sbHeaders(env), body: JSON.stringify({ p_salon_id: salonId, p_nb: nb, p_type: type, p_montant: montant, p_motif: motif, p_auteur: auteur }) });
    return r.ok ? await r.json() : { ok: false };
  } catch (e) { console.error("crediter_sms:", e?.message || e); return { ok: false }; }
}
// Envoi Brevo + contrôle du résultat : si Brevo refuse, les crédits débités sont rendus automatiquement.
// Si Brevo facture plus de SMS que prévu (cas rare), la différence est débitée si le solde le permet.
async function lxEnvoyerSmsFacture(env, salonId, gate, phone, contenu, sender, opts) {
  const _marketing = !!(opts && opts.marketing); // 2026-10-17 : SMS publicitaire (type marketing ; lien Stop SMS déjà dans le texte)
  // 01/11/2026 (audit global serveur I4) : expéditeur LU EN BASE (réglage « Nom expéditeur SMS » de l'établissement, sinon son nom),
  // jamais celui envoyé par le navigateur (un établissement pouvait signer « AMELI »). Nettoyé ensuite par lxSmsExpediteur.
  try {
    const _salS = await supabaseGet(env, salonId);
    if (_salS) {
      // 01/11 (contre-audit S2, B-1) : config_json est souvent stocké en CHAÎNE JSON -> l'analyser avant de lire sms_config
      let _cjS = _salS.config_json; if (typeof _cjS === "string") { try { _cjS = JSON.parse(_cjS); } catch (_) { _cjS = null; } }
      const _cfgS = _cjS && _cjS.sms_config && _cjS.sms_config.smsSender;
      sender = (typeof _cfgS === "string" && _cfgS.trim()) ? _cfgS : (_salS.nom || "Luxyra");
    }
  } catch (_) {}
  let result = null;
  let remaining = gate.remainingCredits, debites = gate.nbSms || 1;
  // 2026-10-10 : chaque envoi est suivi (sms_envois) -> accusés de réception, remboursement, rapprochement Brevo
  let ref = null;
  try {
    const ri = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/sms_envois`, { method: "POST", headers: _sbHeaders(env, { Prefer: "return=representation" }), body: JSON.stringify({ salon_id: salonId, nb_sms: debites }) });
    const ra = ri.ok ? await ri.json() : []; ref = ra[0] ? ra[0].id : null;
  } catch (_) {}
  const webUrl = ref ? `https://luxyra.fr/api/brevo/sms-event?r=${ref}&s=${await lxSigneRef(env, ref)}` : null;
  try { result = await brevoSendSms(env, { to: phone, content: contenu, sender, tag: "salon_" + salonId, webUrl, marketing: _marketing }); } catch (e) { result = { code: "exception", message: String(e?.message || e) }; }
  const ok = !!(result && (result.messageId || result.reference));
  if (ref) { try { await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/sms_envois?id=eq.${ref}`, { method: "PATCH", headers: _sbHeaders(env, { Prefer: "return=minimal" }), body: JSON.stringify({ message_id: result && result.messageId ? String(result.messageId) : null, statut: ok ? "envoye" : "echec", endpoint: result && result.endpoint || null, dernier_evenement: ok ? "accepted" : String(result?.code || "erreur").slice(0, 60), maj_le: new Date().toISOString() }) }); } catch (_) {} }
  if (!ok) {
    const motif = "SMS non envoyé par Brevo (" + String(result?.code || "erreur") + " : " + String(result?.message || "").slice(0, 150) + ") — crédit rendu";
    let rb = null;
    if (ref) { try { const rr = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/rpc/sms_envoi_rembourser`, { method: "POST", headers: _sbHeaders(env), body: JSON.stringify({ p_id: ref, p_motif: motif }) }); rb = rr.ok ? await rr.json() : null; } catch (_) {} }
    else rb = await lxCrediterSms(env, salonId, debites, "remboursement_echec", null, motif, "automatique");
    if (rb && rb.ok) remaining = rb.solde;
    return { ok: false, result, remaining, debites: 0, error: "SMS non envoyé (" + String(result?.message || "refus de l'opérateur") + ") — le crédit a été rendu" };
  }
  // Ancien endpoint (repli) : Brevo indique le nombre de SMS facturés ; s'il est supérieur, on débite la différence
  const facture = Number(result.smsCount || 0);
  if (facture > debites && facture <= 10) {
    const extra = await gateSmsAndDecrementCredit(env, salonId, facture - debites).catch(() => null);
    if (extra && extra.ok) {
      remaining = extra.remainingCredits; debites = facture;
      if (ref) { try { await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/sms_envois?id=eq.${ref}`, { method: "PATCH", headers: _sbHeaders(env, { Prefer: "return=minimal" }), body: JSON.stringify({ nb_sms: facture }) }); } catch (_) {} }
    }
  }
  // Recharge automatique (option du salon) quand le solde passe sous son seuil
  // (attendu : une promesse non attendue peut être coupée par Cloudflare après la réponse -> paiement sans crédit)
  try { const ra = await lxRechargeAutoSiBesoin(env, salonId, remaining); if (ra && ra.fait && typeof ra.solde === "number") remaining = ra.solde; } catch (e) { console.error("recharge auto:", e?.message || e); }
  // Alerte au gérant quand le solde passe sous 10 : une seule fois, jusqu'à la prochaine recharge
  if (remaining <= 10 && remaining > 0) {
    try { await notifySalonCreditBas(env, salonId, remaining); } catch (_) {}
  }
  return { ok: true, result, remaining, debites };
}
// ============================================================
// RECHARGE SMS AUTOMATIQUE (2026-10-10) — option du salon (Paramètres → SMS)
// Sous le seuil choisi : achat du pack choisi sur la carte enregistrée de l'abonnement Luxyra (paiement hors
// session). Verrou 10 min (pas de double débit), crédit atomique + historique, idempotent par PaymentIntent.
// Carte refusée / authentification demandée : option désactivée + UN email au gérant (pas de tentatives répétées).
// ============================================================
async function lxPrixPackSms(env, qty) {
  const def = { 100: 1099, 250: 2399, 500: 4499, 1000: 8299 };
  let cents = def[qty] || null;
  try {
    const r = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/app_config?id=eq.1&select=config`, { headers: _sbHeaders(env) });
    const a = r.ok ? await r.json() : [];
    const c = a[0] && a[0].config || {};
    if (c["sms_pack_" + qty + "_eur"] != null) cents = Math.round(Number(c["sms_pack_" + qty + "_eur"]) * 100);
  } catch (_) {}
  return cents;
}
async function lxCarteAbonnement(env, salon) {
  if (!salon || !salon.stripe_customer_id) return null;
  const cu = await stripeAPI(env, `customers/${encodeURIComponent(salon.stripe_customer_id)}?expand[]=invoice_settings.default_payment_method`, null, "GET");
  let pm = cu && cu.invoice_settings && cu.invoice_settings.default_payment_method;
  if (!pm && salon.stripe_subscription_id) {
    const sub = await stripeAPI(env, `subscriptions/${encodeURIComponent(salon.stripe_subscription_id)}?expand[]=default_payment_method`, null, "GET");
    pm = sub && sub.default_payment_method;
  }
  if (!pm) {
    const l = await stripeAPI(env, `payment_methods?customer=${encodeURIComponent(salon.stripe_customer_id)}&type=card&limit=1`, null, "GET");
    pm = l && Array.isArray(l.data) ? l.data[0] : null;
  }
  if (!pm || typeof pm !== "object" || !pm.id) return null;
  return { id: pm.id, marque: pm.card && pm.card.brand || "carte", fin: pm.card && pm.card.last4 || "", exp: pm.card ? (String(pm.card.exp_month).padStart(2, "0") + "/" + String(pm.card.exp_year).slice(-2)) : "" };
}
async function lxRechargeAutoSiBesoin(env, salonId, solde) {
  const salon = await supabaseGet(env, salonId);
  if (!salon || salon.sms_recharge_auto !== true || salon.plan !== "pro" || salon.sms_bloque === true) return { fait: false };
  if (salon.status === "suspended" || salon.status === "cancelled") return { fait: false };
  if (Number(solde) >= Number(salon.sms_recharge_seuil || 20)) return { fait: false };
  // verrou atomique (10 min)
  const vr = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/rpc/sms_recharge_verrou`, { method: "POST", headers: _sbHeaders(env), body: JSON.stringify({ p_salon: salonId }) });
  if (!vr.ok || (await vr.json()) !== true) return { fait: false, verrou: true };
  const qty = [100, 250, 500, 1000].includes(Number(salon.sms_recharge_pack)) ? Number(salon.sms_recharge_pack) : 100;
  const cents = await lxPrixPackSms(env, qty);
  const carte = await lxCarteAbonnement(env, salon);
  const echouer = async (motif) => {
    await supabaseUpdate(env, salonId, { sms_recharge_auto: false, sms_recharge_echec: String(motif).slice(0, 300) });
    try {
      if (salon.email) await brevoSendEmail(env, { to: salon.email, toName: salon.nom || "", senderEmail: "contact@luxyra.fr", senderName: "Luxyra",
        subject: `📱 Recharge SMS automatique impossible — ${salon.nom || "votre salon"}`,
        htmlContent: lxMailLayout(`<p>Bonjour,</p><p>Le solde SMS de <b>${salon.nom || "votre salon"}</b> est passé sous votre seuil, mais la recharge automatique de ${qty} SMS n'a pas pu être payée : <b>${String(motif).replace(/</g, "&lt;")}</b>.</p><p>La recharge automatique a été <b>désactivée</b> pour éviter de nouvelles tentatives. Vous pouvez acheter un pack et la réactiver dans l'application (Paramètres → SMS), après avoir mis à jour votre carte si besoin.</p><p style="text-align:center;margin:22px 0"><a href="https://luxyra.fr/app#sms" style="background:#c8a84e;color:#000;padding:12px 22px;border-radius:8px;text-decoration:none;font-weight:700">Ouvrir Luxyra</a></p>`, { titre: `Recharge SMS automatique impossible` }),
        textContent: `La recharge SMS automatique de ${qty} SMS n'a pas pu être payée (${motif}). Elle a été désactivée. Rechargez dans l'application : https://luxyra.fr/app#sms`, replyTo: null, attachment: null });
    } catch (_) {}
    try { await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/rpc/notify_admins`, { method: "POST", headers: _sbHeaders(env), body: JSON.stringify({ p_event_type: "payment_failed", p_title: "📱 Recharge SMS auto refusée", p_body: `${salon.nom} : ${motif}`, p_url: "/admin.html#sms", p_payload: {} }) }); } catch (_) {}
    return { fait: false, echec: motif };
  };
  if (!cents) return await echouer("tarif du pack introuvable");
  if (!carte) return await echouer("aucune carte enregistrée sur l'abonnement");
  const pi = await stripeAPI(env, "payment_intents", {
    amount: String(cents), currency: "eur", customer: salon.stripe_customer_id, payment_method: carte.id,
    off_session: "true", confirm: "true",
    description: `Recharge automatique ${qty} SMS — Luxyra (${salon.nom || ""})`,
    receipt_email: salon.email || "",
    "metadata[type]": "sms_recharge_auto", "metadata[salon_id]": salonId, "metadata[sms_qty]": String(qty),
  });
  if (!pi || pi.status !== "succeeded") {
    const motif = (pi && pi.error && (pi.error.decline_code || pi.error.code || pi.error.message)) || (pi && pi.status) || "paiement refusé";
    return await echouer(motif === "authentication_required" ? "la banque demande une validation (3D Secure)" : motif);
  }
  // idempotent : un même paiement ne crédite qu'une fois
  try {
    const d = await (await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/sms_mouvements?select=id&salon_id=eq.${encodeURIComponent(salonId)}&motif=ilike.*${encodeURIComponent(pi.id)}*&limit=1`, { headers: _sbHeaders(env) })).json();
    if (Array.isArray(d) && d.length) return { fait: true, deja: true };
  } catch (_) {}
  const cr = await lxCrediterSms(env, salonId, qty, "achat_pack", cents / 100, `Recharge automatique ${qty} SMS (Stripe ${pi.id})`, "automatique");
  if (!cr || !cr.ok) await reportWorkerError(env, "worker:sms-recharge-auto", new Error("crédit après paiement échoué"), { salonId, pi: pi.id, qty }, "critical");
  await supabaseUpdate(env, salonId, { sms_recharge_echec: null });
  await lxFactureSms(env, salonId, qty, cents / 100, pi.id, true);
  return { fait: true, qty, montant: cents / 100, solde: cr && cr.solde };
}
// POST /api/sms/recharge-auto {salon_id, op:"etat"|"regler", actif, seuil, pack} — route salon (propriétaire)
async function handleSmsRechargeAuto(request, env) {
  try {
    const b = await readJsonBody(request);
    const salon = await supabaseGet(env, b.salon_id);
    if (!salon) return jsonResponse({ error: "Salon introuvable" }, 404);
    if (b.op === "regler") {
      const actif = b.actif === true, seuil = Math.max(5, Math.min(500, parseInt(b.seuil, 10) || 20));
      const pack = [100, 250, 500, 1000].includes(Number(b.pack)) ? Number(b.pack) : 100;
      if (actif) {
        if (salon.plan !== "pro") return jsonResponse({ error: "Disponible avec l'abonnement Pro" }, 403);
        if (!await lxCarteAbonnement(env, salon)) return jsonResponse({ error: "Aucune carte enregistrée sur votre abonnement : la recharge automatique n'est pas possible." }, 400);
      }
      await supabaseUpdate(env, salon.id, { sms_recharge_auto: actif, sms_recharge_seuil: seuil, sms_recharge_pack: pack, sms_recharge_echec: actif ? null : salon.sms_recharge_echec });
      let recharge = null;
      if (actif && Number(salon.sms_credits || 0) < seuil) recharge = await lxRechargeAutoSiBesoin(env, salon.id, Number(salon.sms_credits || 0));
      return jsonResponse({ ok: true, actif, seuil, pack, recharge });
    }
    const carte = salon.plan === "pro" ? await lxCarteAbonnement(env, salon) : null;
    const prix = {}; for (const q of [100, 250, 500, 1000]) prix[q] = (await lxPrixPackSms(env, q)) / 100;
    return jsonResponse({ ok: true, actif: salon.sms_recharge_auto === true, seuil: salon.sms_recharge_seuil || 20, pack: salon.sms_recharge_pack || 100, echec: salon.sms_recharge_echec || null, carte: carte ? { marque: carte.marque, fin: carte.fin, exp: carte.exp } : null, prix });
  } catch (e) {
    return jsonResponse({ error: "Erreur recharge automatique : " + (e?.message || e) }, 500);
  }
}

// ============================================================
// 2026-10-27 — ENVOI AUTOMATIQUE AU COMPTABLE (option A) — POST /api/compta/envoi  (route salon : LX_ROUTES_SALON)
// LECTURE SEULE côté caisse : lit clotures_mensuelles / clotures / salons, n'écrit que dans compta_envoi_config et
// compta_envois (docs/migrations_1027/envoi_comptable.sql). Aucune table, fonction ou déclencheur fiscal n'est touché.
// Ops : statut {mois} | regler {actif,cabinet,email,docs,copie} | ecart {mois,ca_app,ca_cloture} |
//       envoyer {mois, type:"auto"|"test", fichiers:[{nom,b64}], notes:[], controle:{ca_ttc}}
// Sécurité :
//  - propriétaire du salon (JWT) vérifié en amont par lxGuardSalon (ou appel serveur x-lx-internal / admin) ; la
//    permission « Exporter des données » d'un profil PIN est contrôlée dans l'app (les profils PIN partagent le compte) ;
//  - DESTINATAIRE lu ici dans la configuration enregistrée, jamais pris dans le corps de la requête (pas de relais ouvert) ;
//  - 1 envoi réel par salon et par mois (index unique compta_envois_un_par_mois, ligne « reserve » posée AVANT Brevo) ;
//    3 envois de test par 24 h ; pièces jointes : 4 au plus (FEC, pack Excel, rapport, + pack ZIP en option ; 2026-10-27 -2),
//    noms imposés (motifs ci-dessous), 8 Mo au total ;
//  - envoi réel seulement si la caisse est en mode réel ET le mois clôturé (ligne clotures_mensuelles) ; chiffres de
//    l'e-mail = ceux de la clôture mensuelle scellée (jamais ceux envoyés par l'app) ; contrôle CA app = CA clôture.
// ============================================================
const LX_EC_MAX_OCTETS = 8 * 1024 * 1024;
const LX_EC_TESTS_JOUR = 3;
const LX_EC_RE_EMAIL = /^[^@\s<>"',;:()\[\]\\]+@[^@\s<>"',;:()\[\]\\]+\.[A-Za-z]{2,}$/;
const LX_EC_MOIS_NOMS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
function lxEcMoisParis(decal) {
  const o = {}; new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit" }).formatToParts(new Date()).forEach((p) => { o[p.type] = p.value; });
  const d = new Date(Date.UTC(Number(o.year), Number(o.month) - 1 + (decal || 0), 1));
  return d.getUTCFullYear() + "-" + String(d.getUTCMonth() + 1).padStart(2, "0");
}
function lxEcMoisOk(m) { return typeof m === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(m); }
function lxEcMoisLib(m, maj) { const p = String(m).split("-"); const n = LX_EC_MOIS_NOMS[Number(p[1]) - 1] || p[1]; return (maj ? n.charAt(0).toUpperCase() + n.slice(1) : n) + " " + p[0]; }
function lxEcFinMois(m) { const y = Number(m.slice(0, 4)), mo = Number(m.slice(5, 7)); const d = new Date(Date.UTC(y, mo, 0)); return d.toISOString().slice(0, 10); }
async function lxEcGet(env, path) {
  const r = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/${path}`, { headers: _sbHeaders(env) });
  if (!r.ok) throw new Error("lecture " + path.split("?")[0] + " : " + r.status);
  return await r.json();
}
async function lxEcConfig(env, salonId) {
  const a = await lxEcGet(env, `compta_envoi_config?salon_id=eq.${encodeURIComponent(salonId)}&select=*&limit=1`);
  return Array.isArray(a) && a[0] ? a[0] : null;
}
function lxEcConfigPublic(c) {
  if (!c) return null;
  return { actif: c.actif === true, cabinet: c.cabinet || "", email: c.email || "", copie: c.copie !== false,
    // 2026-10-27 (-2) : FEC + pack Excel + rapport par défaut ; pack ZIP en option (décoché par défaut)
    docs: { fec: c.doc_fec !== false, excel: c.doc_excel !== false, rapport: c.doc_rapport !== false, pack: c.doc_pack === true }, maj_le: c.maj_le || null };
}
// 2026-10-28 (-5, Luxyra 6.8.3) : VENTES REPORTÉES du mois, lues au JOURNAL (clé service) : tickets enregistrés dans le mois dont
// la date réelle de vente (scellée : items[0].lxRep ; copie raw_data.dateVente) est antérieure (journée close lors de la
// transmission, paiement en ligne reçu après la Z), et tickets enregistrés après le mois dont la vente est du mois. Signalées
// dans l'e-mail : la TVA est exigible à la date réelle (régularisation sur la période d'origine si elle est déjà déclarée).
async function lxEcVentesReportees(env, salonId, mois) {
  try {
    const d1 = mois + "-01", fin = new Date(Date.UTC(Number(mois.slice(0, 4)), Number(mois.slice(5, 7)), 0)).toISOString().slice(0, 10);
    const sel = "num,date_ticket,total_ttc,total_tva,tk:raw_data->>tkNum,dv:raw_data->>dateVente,rep:items->0->lxRep";
    const sid = encodeURIComponent(salonId);
    const a = await lxEcGet(env, `tickets?salon_id=eq.${sid}&date_ticket=gte.${d1}&date_ticket=lte.${fin}&status=neq.cancelled&or=(raw_data->>reportJourClos.eq.true,items->0->lxRep.not.is.null)&select=${sel}&order=date_ticket&limit=200`);
    const b = await lxEcGet(env, `tickets?salon_id=eq.${sid}&date_ticket=gt.${fin}&status=neq.cancelled&items->0->lxRep->>dateVente=gte.${d1}&items->0->lxRep->>dateVente=lte.${fin}&select=${sel}&order=date_ticket&limit=200`);
    const out = [];
    (Array.isArray(a) ? a : []).concat(Array.isArray(b) ? b : []).forEach((t) => {
      const dv = String((t.rep && t.rep.dateVente) || t.dv || "").slice(0, 10), de = String(t.date_ticket || "").slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dv) || !(dv < de)) return;
      out.push({ tk: t.tk || t.num, dateVente: dv, dateEnr: de, ttc: Number(t.total_ttc) || 0, tva: Number(t.total_tva) || 0, periode: dv.slice(0, 7), change: dv.slice(0, 7) !== de.slice(0, 7) });
    });
    return out;
  } catch (_) { return []; }
}
// 2026-10-28 (Luxyra 6.8.5, règle TVA unique) : TVA du mois = somme, par taux, des HT / TVA ENREGISTRÉS sur les tickets (comme le
// FEC, le rapport, l'Excel et la Z depuis 6.8.5) + rapprochement avec les clôtures Z SCELLÉES (écart d'arrondi des Z antérieures).
// Lecture seule : public.lx_tva_periode_controle (docs/migrations_1028_tva/tva_unique.sql). Fonction absente / erreur -> null (e-mail
// d'avant : chiffres de la clôture mensuelle).
async function lxEcTvaMois(env, salonId, mois) {
  try {
    const r = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/rpc/lx_tva_periode_controle`, { method: "POST", headers: _sbHeaders(env), body: JSON.stringify({ p_salon: salonId, p_du: mois + "-01", p_au: lxEcFinMois(mois) }) });
    if (!r.ok) return null;
    const j = await r.json();
    return j && typeof j === "object" && !Array.isArray(j) && Array.isArray(j.par_taux) ? j : null;
  } catch (_) { return null; }
}
async function lxEcCloture(env, salonId, mois) {
  const a = await lxEcGet(env, `clotures_mensuelles?salon_id=eq.${encodeURIComponent(salonId)}&annee=eq.${Number(mois.slice(0, 4))}&mois=eq.${Number(mois.slice(5, 7))}&select=*&limit=1`);
  return Array.isArray(a) && a[0] ? a[0] : null;
}
// Activité du mois : au moins une clôture journalière (une clôture mensuelle n'existe que s'il y en a)
async function lxEcActivite(env, salonId, mois) {
  const a = await lxEcGet(env, `clotures?salon_id=eq.${encodeURIComponent(salonId)}&date_cloture=gte.${mois}-01&date_cloture=lte.${lxEcFinMois(mois)}&select=id&limit=1`);
  return Array.isArray(a) && a.length > 0;
}
async function lxEcJournal(env, salonId, limite) {
  const a = await lxEcGet(env, `compta_envois?salon_id=eq.${encodeURIComponent(salonId)}&select=id,mois,type,statut,destinataire,copie_a,cree_le,envoye_le,erreur,taille_totale,fichiers&order=cree_le.desc&limit=${limite || 12}`);
  return Array.isArray(a) ? a : [];
}
async function lxEcJournalAjouter(env, ligne) {
  const r = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/compta_envois`, { method: "POST", headers: _sbHeaders(env, { Prefer: "return=representation" }), body: JSON.stringify(ligne) });
  if (r.status === 409) return { conflit: true };
  if (!r.ok) throw new Error("journal : " + r.status + " " + (await r.text()).slice(0, 200));
  const a = await r.json(); return { ligne: Array.isArray(a) ? a[0] : a };
}
async function lxEcJournalMaj(env, id, patch) {
  await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/compta_envois?id=eq.${encodeURIComponent(id)}`, { method: "PATCH", headers: _sbHeaders(env, { Prefer: "return=minimal" }), body: JSON.stringify(patch) });
}
function lxEcEur(n) {
  const v = Math.round((Number(n) || 0) * 100) / 100;
  const s = Math.abs(v).toFixed(2).split("."); s[0] = s[0].replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  return (v < 0 ? "-" : "") + s[0] + "," + s[1] + " €";
}
function lxEcTaux(t) { return String(Math.round(Number(t) * 100) / 100).replace(".", ",") + " %"; }
// Noms imposés : ceux que produisent les exports de l'app pour CE mois (tout autre nom est refusé)
function lxEcNomAutorise(nom, mois, siret, finMois) {
  const n = String(nom || "");
  if (!/^[A-Za-z0-9._-]{5,80}$/.test(n)) return false;
  if (n === `Luxyra_compta_${mois}.zip`) return "application/zip";
  if (n === `Excel_comptable_${mois}.xlsx`) return "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
  if (n === `Rapport_comptable_${mois}.pdf`) return "application/pdf"; // 2026-10-27 (-3) : vrai PDF (l'ancienne page .html n'est plus acceptée)
  const siren = String(siret || "").replace(/\s/g, "").slice(0, 9);
  // 2026-10-27 (-3, audit FEC) : nom de l'art. A. 47 A-1 du LPF = SIREN + « FEC » + date de CLÔTURE DE L'EXERCICE ; extrait
  // mensuel = suffixe de période (BOI-CF-IOR-60-40-20 § 370 : « 123456789FEC20131231_01 »). Avant : fin du mois.
  if (/^\d{9}$/.test(siren) && n === `${siren}FEC${lxEcFinExercice(mois, finMois).replace(/-/g, "")}_${mois.replace("-", "")}.txt`) return "text/plain";
  return false;
}
// Date de clôture de l'exercice qui contient le mois (salons.exercice_fin_mois, 12 par défaut ; micro forcé à 12 en base)
function lxEcFinExercice(mois, finMois) {
  const f = Number(finMois) >= 1 && Number(finMois) <= 12 ? Number(finMois) : 12;
  const y = Number(mois.slice(0, 4)), mo = Number(mois.slice(5, 7));
  const an = mo <= f ? y : y + 1;
  return new Date(Date.UTC(an, f, 0)).toISOString().slice(0, 10);
}
// Signature des premiers octets : PDF « %PDF- », xlsx / zip « PK\x03\x04 » ; FEC = texte (aucun octet nul).
function lxEcSignatureOk(nom, oct) {
  const deb = (k) => Array.from(oct.subarray(0, k.length)).every((x, i) => x === k.charCodeAt(i));
  if (/\.pdf$/.test(nom)) return oct.length > 8 && deb("%PDF-");
  if (/\.(xlsx|zip)$/.test(nom)) return oct.length > 4 && deb("PK\x03\x04");
  if (/\.txt$/.test(nom)) return oct.indexOf(0) < 0;
  return false;
}
function lxEcB64Octets(b64) {
  const s = String(b64 || "");
  if (!s || s.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(s)) return null;
  try { const bin = atob(s); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; } catch (e) { return null; }
}
async function lxEcSha256(u8) {
  const b = await crypto.subtle.digest("SHA-256", u8);
  return Array.from(new Uint8Array(b)).map((x) => x.toString(16).padStart(2, "0")).join("");
}
function lxEcCorpsMail(salon, cfg, mois, zm, fichiers, notes, opts) {
  const nom = ccEsc(salon.nom || "votre établissement");
  const lib = lxEcMoisLib(mois, false);
  const franchise = Number(salon.taux_tva) === 0;
  const tx = Number(salon.taux_tva), txP = salon.taux_tva_produits != null && salon.taux_tva_produits !== "" ? Number(salon.taux_tva_produits) : tx;
  let h = "";
  if (opts.test) h += `<div style="background:#fff7e6;border:1px solid #f0c36d;border-radius:10px;padding:10px 14px;font-size:13px;margin-bottom:14px"><b>Envoi de test</b> demandé par l'établissement pour vérifier l'adresse${zm ? "" : " (aucun document : aucun mois n'est encore clôturé)"}.${opts.modeTest ? " <b>Caisse en mode test : données de test, sans valeur fiscale.</b>" : ""}</div>`;
  h += `<p style="margin:0 0 12px">Bonjour${cfg.cabinet ? " " + ccEsc(cfg.cabinet) : ""},</p>`;
  if (zm) {
    h += `<p style="margin:0 0 14px">Voici les documents comptables de <b>${nom}</b>${salon.siret ? ` (SIRET ${ccEsc(String(salon.siret).replace(/\s/g, ""))})` : ""} pour <b>${lib}</b>. Le mois est clôturé dans la caisse : les montants sont définitifs.</p>`;
    const L = [];
    // 2026-10-28 (Luxyra 6.7.0) : total_ca de la clôture mensuelle = total des tickets ; les ventes de bons cadeaux à usage multiple
    // (hors chiffre d'affaires, sans TVA — CGI art. 256 ter) sont détaillées dans raw_data.hors_ca_bum (docs/migrations_1027/bons_cadeaux_tva.sql).
    let _zr = zm.raw_data; if (typeof _zr === "string") { try { _zr = JSON.parse(_zr); } catch (e) { _zr = null; } }
    const _hcBum = _zr && Number(_zr.hors_ca_bum) ? Math.round(Number(_zr.hors_ca_bum) * 100) / 100 : 0;
    if (_hcBum) {
      L.push([franchise ? "Chiffre d'affaires (TVA non applicable)" : "Chiffre d'affaires TTC", `<b>${lxEcEur(Math.round((Number(zm.total_ca) - _hcBum) * 100) / 100)}</b>`]);
      L.push(["Bons cadeaux à usage multiple vendus (hors chiffre d'affaires, sans TVA)", lxEcEur(_hcBum)]);
      L.push(["Total des tickets du mois", lxEcEur(zm.total_ca)]);
    } else
    L.push([franchise ? "Chiffre d'affaires (TVA non applicable)" : "Chiffre d'affaires TTC", `<b>${lxEcEur(zm.total_ca)}</b>`]);
    if (franchise) L.push(["TVA", "Non applicable, art. 293 B du CGI"]);
    else {
      // 2026-10-28 (6.8.5, règle TVA unique) : HT et TVA = somme des tickets enregistrés, une ligne par taux (= FEC, rapport, Excel) ;
      // écart d'arrondi avec les Z scellées signalé (Z antérieures à 6.8.5). Sans ces données : chiffres de la clôture mensuelle.
      const tv = opts.tva && opts.tva.concordance_ca ? opts.tva : null;
      if (tv) {
        const hcT = Math.round((Number(tv.hc) || 0) * 100) / 100;
        L.push([hcT ? "Chiffre d'affaires HT" : "dont HT", lxEcEur(Math.round((Number(tv.ht) - hcT) * 100) / 100)]);
        tv.par_taux.filter((x) => Number(x.taux) > 0).forEach((x) => L.push([`TVA collectée (${lxEcTaux(x.taux)})` + (tv.par_taux.filter((y) => Number(y.taux) > 0).length > 1 ? ` — base HT ${lxEcEur(x.ht)}` : ""), lxEcEur(x.tva)]));
        if (tv.par_taux.filter((x) => Number(x.taux) > 0).length > 1) L.push(["TVA collectée (total)", lxEcEur(tv.tva)]);
        // écart signé « Z − tickets » (TVA des Z scellées moins TVA des tickets) : positif = les Z anciennes comptaient plus de TVA
        const _sg = (v) => { const n = Math.round((Number(v) || 0) * 100) / 100; return (n > 0 ? "+" : "") + lxEcEur(n); };
        if (Math.abs(Number(tv.ecart_ht) || 0) >= 0.005 || Math.abs(Number(tv.ecart_tva) || 0) >= 0.005) L.push([`Écart d'arrondi des clôtures Z scellées avant la version 6.8.5 : Z − tickets = TVA des Z ${lxEcEur(tv.z_tva)} − TVA des tickets ${lxEcEur(tv.tva)} (HT : ${lxEcEur(tv.z_ht)} − ${lxEcEur(tv.ht)} = ${_sg(tv.ecart_ht)}). Information seulement : la TVA à déclarer est celle des tickets ci-dessus`, `Z − tickets = ${_sg(tv.ecart_tva)}`]);
      } else {
      L.push([_hcBum ? "Chiffre d'affaires HT" : "dont HT", lxEcEur(Math.round((Number(zm.total_ht) - _hcBum) * 100) / 100)]); // 2026-10-28 : hors bons à usage multiple (HT = TTC, sans TVA)
      L.push([txP !== tx ? `TVA collectée (prestations ${lxEcTaux(tx)} · produits ${lxEcTaux(txP)})` : `TVA collectée (${lxEcTaux(tx)})`, lxEcEur(zm.total_tva)]);
      }
    }
    const LIB = { cb: "Carte bancaire", esp: "Espèces", chq: "Chèque", vir: "Virement", enligne: "Payé en ligne", bon: "Bons cadeaux / avoirs", aut: "Autres" };
    let det = zm.detail_paiements; if (typeof det === "string") { try { det = JSON.parse(det); } catch (e) { det = null; } }
    if (det && typeof det === "object") {
      Object.keys(LIB).concat(Object.keys(det).filter((k) => !LIB[k])).forEach((k) => { const v = Number(det[k]) || 0; if (Math.abs(v) >= 0.005) L.push([ccEsc(LIB[k] || k), lxEcEur(v)]); });
    }
    L.push(["Tickets · annulations", `${Number(zm.nb_tickets) || 0} · ${Number(zm.nb_annulations) || 0}`]);
    h += `<table style="width:100%;border-collapse:collapse;font-size:13.5px;margin:6px 0 16px">${L.map((r, i) => `<tr><td style="padding:7px 0;${i < L.length - 1 ? "border-bottom:1px solid #eee" : ""}">${r[0]}</td><td style="text-align:right;${i < L.length - 1 ? "border-bottom:1px solid #eee" : ""}">${r[1]}</td></tr>`).join("")}</table>`;
    h += `<div style="font-size:11px;color:#8a8a8a;margin:-8px 0 14px">Chiffres de la clôture mensuelle de la caisse${zm.hash ? ` (empreinte ${ccEsc(String(zm.hash).slice(0, 16))}…)` : ""}${opts.tva && opts.tva.concordance_ca && !franchise ? " ; HT et TVA : somme des montants enregistrés sur chaque ticket, par taux" : ""}.</div>`;
  } else {
    h += `<p style="margin:0 0 14px">Cet e-mail confirme que l'envoi automatique des documents comptables de <b>${nom}</b> vers cette adresse est bien configuré.</p>`;
  }
  if (fichiers.length) {
    // 2026-10-27 (-3) : le rapport du mois est un vrai fichier PDF
    const ico = (n) => (/\.zip$/.test(n) ? "📦" : /\.xlsx$/.test(n) ? "📊" : "📄");
    const quoi = (n) => (/\.zip$/.test(n) ? " — pack ZIP (fichiers CSV séparés)" : /\.xlsx$/.test(n) ? " — pack Excel du mois (synthèse, journal, TVA ou URSSAF, écritures, annulations…)" : /FEC/.test(n) ? " — FEC (fichier des écritures comptables)" : " — rapport du mois (PDF)");
    const ordre = (n) => (/FEC/.test(n) ? 0 : /\.xlsx$/.test(n) ? 1 : /\.pdf$/.test(n) ? 2 : 3);
    fichiers = fichiers.slice().sort((a, b) => ordre(a.nom) - ordre(b.nom));
    h += `<div style="background:#faf6ec;border:1px solid #e6dcc3;border-radius:12px;padding:14px 16px;font-size:13.5px"><b style="color:#9a7b2c">Pièces jointes</b><br>${fichiers.map((f) => `${ico(f.nom)} ${ccEsc(f.nom)}${quoi(f.nom)}`).join("<br>")}</div>`;
  }
  const N = [];
  if ((notes || []).includes("fec_siret")) N.push("FEC non joint : le SIRET de l'établissement n'est pas renseigné dans Luxyra.");
  if ((notes || []).includes("fec_vide")) N.push("FEC non joint : aucun ticket sur la période.");
  if ((notes || []).includes("test_sans_documents_ecart")) N.push("Documents non joints à ce test : les données de l'appareil ne correspondaient pas à la clôture du mois.");
  if (N.length) h += `<p style="margin:12px 0 0;font-size:12.5px;color:#666">${N.map(ccEsc).join("<br>")}</p>`;
  // 2026-10-29 (contre-audit lot 4, réserve) : TVA sur les frais Stripe — information, aucune écriture générée par Luxyra
  if (zm) h += `<p style="margin:12px 0 0;font-size:12px;color:#666">Paiements en ligne (Stripe) : les frais Stripe (compte 627, versements relevés au journal de banque) sont facturés par Stripe Payments Europe Ltd (Irlande), sans TVA française. Selon leur nature, exonération (services de paiement, CGI art. 261 C) ou TVA due par l'établissement en autoliquidation (CGI art. 283-2) : à vérifier sur les factures mensuelles de Stripe. Luxyra ne génère aucune écriture de TVA sur ces frais.</p>`;
  // 2026-10-28 (-5, Luxyra 6.8.3) : ventes reportées (date réelle de vente ≠ date d'enregistrement au journal)
  const VR = Array.isArray(opts.reportees) ? opts.reportees : [];
  if (VR.length) {
    const fr = (d) => String(d || "").slice(0, 10).split("-").reverse().join("/");
    h += `<div style="background:#fff3f0;border:1px solid #f5b5a6;border-radius:12px;padding:12px 14px;font-size:13px;margin-top:14px"><b>Ventes reportées (${VR.length})</b> — enregistrées au journal de caisse (et dans les clôtures et le FEC) à leur date d'enregistrement, leur date réelle de vente étant antérieure (journée déjà clôturée lors de leur transmission, ou paiement en ligne reçu après la clôture) :<br>${VR.slice(0, 20).map((x) => `Ticket n°${ccEsc(String(x.tk))} : vente du ${fr(x.dateVente)}, enregistrée le ${fr(x.dateEnr)}, ${lxEcEur(x.ttc)} TTC dont ${lxEcEur(x.tva)} de TVA — période d'origine ${ccEsc(x.periode)}${x.change ? " <b>(changement de période)</b>" : ""}`).join("<br>")}${VR.length > 20 ? "<br>…" : ""}<br><span style="color:#666">La TVA est exigible à la date réelle de la vente (CGI art. 269-2-c pour une prestation, 269-2-a pour un bien). Si la période d'origine est déjà déclarée : régularisation selon le BOI-TVA-DECLA-20-20-20-10 § 240-250. La liste figure aussi dans le rapport, l'Excel (onglet « 10 — Ventes reportées ») et le pack ZIP.</span></div>`;
  }
  if (fichiers.some((f) => /FEC/.test(f.nom))) h += `<p style="margin:16px 0 6px;font-size:13.5px">Le FEC s'importe directement dans votre logiciel (Pennylane, Cegid, EBP, ACD…).</p>`;
  h += `<p style="margin:12px 0 0;font-size:13.5px">Pour toute question sur ces chiffres, répondez à cet e-mail : la réponse arrive à l'établissement.</p>`;
  h += `<p style="margin:12px 0 0;font-size:11.5px;color:#888">Ces documents contiennent des données personnelles (noms des clients dans le journal de caisse) transmises par l'établissement à son expert-comptable pour la tenue de sa comptabilité : merci de les conserver de façon sécurisée.</p>`;
  return h;
}
async function handleComptaEnvoi(request, env) {
  try {
    const len = Number(request.headers.get("content-length") || 0);
    if (len > 12 * 1024 * 1024) return jsonResponse({ ok: false, error: "Pièces jointes trop volumineuses" }, 413);
    const b = await readJsonBody(request);
    const salonId = String(b.salon_id || "");
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(salonId)) return jsonResponse({ ok: false, error: "Établissement invalide" }, 400);
    const salon = await supabaseGet(env, salonId);
    if (!salon) return jsonResponse({ ok: false, error: "Établissement introuvable" }, 404);
    const u = await lxAuthUser(request); // déjà vérifié par lxGuardSalon ; ici seulement pour tracer l'auteur
    const auteur = u && u.email ? String(u.email).slice(0, 200) : "serveur";
    const op = String(b.op || "statut");
    const moisCourant = lxEcMoisParis(0);

    if (op === "regler") {
      const actif = b.actif === true;
      const email = String(b.email || "").trim().toLowerCase();
      const cabinet = String(b.cabinet || "").replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, 120);
      const docs = b.docs || {};
      if (email && (email.length > 254 || !LX_EC_RE_EMAIL.test(email))) return jsonResponse({ ok: false, error: "Adresse e-mail du comptable invalide" }, 400);
      if (actif && !email) return jsonResponse({ ok: false, error: "E-mail du comptable obligatoire pour activer l'envoi" }, 400);
      const ligne = { salon_id: salonId, actif, cabinet: cabinet || null, email: email || null, doc_pack: docs.pack === true, doc_fec: docs.fec !== false, doc_excel: docs.excel !== false, doc_rapport: docs.rapport !== false, copie: b.copie !== false, maj_le: new Date().toISOString(), maj_par: auteur };
      if (actif && !ligne.doc_pack && !ligne.doc_fec && !ligne.doc_excel && !ligne.doc_rapport) return jsonResponse({ ok: false, error: "Cochez au moins un document" }, 400);
      const r = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/compta_envoi_config?on_conflict=salon_id`, { method: "POST", headers: _sbHeaders(env, { Prefer: "resolution=merge-duplicates,return=representation" }), body: JSON.stringify(ligne) });
      if (!r.ok) return jsonResponse({ ok: false, error: "Enregistrement impossible (" + r.status + ")" }, 500);
      const a = await r.json();
      return jsonResponse({ ok: true, config: lxEcConfigPublic(Array.isArray(a) ? a[0] : a) });
    }

    const mois = lxEcMoisOk(b.mois) ? b.mois : lxEcMoisParis(-1);
    if (mois >= moisCourant) return jsonResponse({ ok: false, error: "Mois non terminé" }, 400);
    const cfg = await lxEcConfig(env, salonId);
    const modeCaisse = salon.mode_caisse === "reel" ? "reel" : "test";

    if (op === "statut") {
      const [zm, journal] = await Promise.all([lxEcCloture(env, salonId, mois), lxEcJournal(env, salonId, 12)]);
      const activite = zm ? true : await lxEcActivite(env, salonId, mois);
      const auto = journal.filter((j) => j.type === "auto" && j.mois === mois);
      const deja = auto.some((j) => j.statut === "envoye" || (j.statut === "reserve" && Date.now() - Date.parse(j.cree_le) < 15 * 60 * 1000));
      const ecartRecent = auto.some((j) => j.statut === "ecart" && Date.now() - Date.parse(j.cree_le) < 24 * 3600 * 1000);
      let raison = "a_faire";
      if (!cfg || cfg.actif !== true || !cfg.email) raison = "inactif";
      else if (modeCaisse !== "reel") raison = "mode_test";
      else if (deja) raison = "deja";
      else if (!zm) raison = activite ? "non_cloture" : "sans_activite";
      else if (ecartRecent) raison = "ecart";
      // dernier mois clôturé (pour l'envoi de test)
      let dernier = null;
      try { const d = await lxEcGet(env, `clotures_mensuelles?salon_id=eq.${encodeURIComponent(salonId)}&select=annee,mois,total_ca&order=annee.desc,mois.desc&limit=1`); if (d && d[0]) dernier = d[0]; } catch (_) {}
      const depuis = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
      const tests = (await lxEcGet(env, `compta_envois?salon_id=eq.${encodeURIComponent(salonId)}&type=eq.test&cree_le=gte.${encodeURIComponent(depuis)}&select=id`)).length;
      return jsonResponse({ ok: true, mois, config: lxEcConfigPublic(cfg), salon_email: salon.email || "", mode_caisse: modeCaisse,
        cloture: zm ? { total_ca: Number(zm.total_ca), total_ht: Number(zm.total_ht), total_tva: Number(zm.total_tva), nb_tickets: zm.nb_tickets, nb_annulations: zm.nb_annulations, hash: zm.hash || null } : null,
        activite, deja, raison, afaire: raison === "a_faire",
        dernier_mois_cloture: dernier ? `${dernier.annee}-${String(dernier.mois).padStart(2, "0")}` : null, dernier_cloture_ca: dernier ? Number(dernier.total_ca) : null,
        tests_restants: Math.max(0, LX_EC_TESTS_JOUR - tests), journal });
    }

    if (op === "ecart") {
      // trace (une par 24 h) : le mois chargé dans l'app ne correspond pas à la clôture mensuelle -> rien n'est envoyé
      if (!cfg || !cfg.actif) return jsonResponse({ ok: true });
      const journal = await lxEcJournal(env, salonId, 30);
      if (journal.some((j) => j.type === "auto" && j.mois === mois && j.statut === "ecart" && Date.now() - Date.parse(j.cree_le) < 24 * 3600 * 1000)) return jsonResponse({ ok: true, deja: true });
      await lxEcJournalAjouter(env, { salon_id: salonId, mois, type: "auto", statut: "ecart", destinataire: cfg.email, cabinet: cfg.cabinet, mode_caisse: modeCaisse, declenche_par: auteur,
        erreur: `CA chargé dans l'app ${Number(b.ca_app) || 0} € / clôture ${Number(b.ca_cloture) || 0} €`.slice(0, 300) });
      try { await reportWorkerError(env, "worker:compta_envoi", `Écart envoi comptable ${salonId} ${mois} : app ${b.ca_app} / clôture ${b.ca_cloture}`, { salon_id: salonId, mois }, "warning"); } catch (_) {}
      return jsonResponse({ ok: true });
    }

    if (op !== "envoyer") return jsonResponse({ ok: false, error: "Opération inconnue" }, 400);
    const type = b.type === "test" ? "test" : "auto";
    if (!cfg || !cfg.email || !LX_EC_RE_EMAIL.test(cfg.email)) return jsonResponse({ ok: false, error: "Aucun e-mail de comptable enregistré" }, 400);
    if (type === "auto") {
      if (cfg.actif !== true) return jsonResponse({ ok: false, error: "Envoi automatique désactivé" }, 409);
      if (modeCaisse !== "reel") return jsonResponse({ ok: false, code: "mode_test", error: "Caisse en mode test : pas d'envoi automatique" }, 409);
    }
    const zm = await lxEcCloture(env, salonId, mois);
    const entrants = Array.isArray(b.fichiers) ? b.fichiers : [];
    if (type === "auto" && !zm) return jsonResponse({ ok: false, code: "non_cloture", error: "Mois non clôturé : rien n'est envoyé" }, 409);
    if (entrants.length && !zm) return jsonResponse({ ok: false, code: "non_cloture", error: "Documents refusés : mois non clôturé" }, 409);
    if (type === "auto" && !entrants.length) return jsonResponse({ ok: false, error: "Aucun document" }, 400);
    // Contrôle : CA du mois chargé dans l'app = CA de la clôture mensuelle (sinon : données incomplètes, rien ne part)
    if (zm && entrants.length) {
      const caApp = Number(b.controle && b.controle.ca_ttc);
      if (!isFinite(caApp) || Math.abs(caApp - Number(zm.total_ca)) > 0.05) return jsonResponse({ ok: false, code: "ecart", error: "Les données ne correspondent pas à la clôture du mois" }, 409);
    }
    if (entrants.length > 4) return jsonResponse({ ok: false, error: "Trop de pièces jointes" }, 400);
    const pj = [], fichiers = [], vus = new Set(); let total = 0;
    for (const f of entrants) {
      const nom = String((f && f.nom) || "");
      if (!lxEcNomAutorise(nom, mois, salon.siret, salon.exercice_fin_mois) || vus.has(nom)) return jsonResponse({ ok: false, error: "Nom de fichier refusé : " + nom.replace(/[^A-Za-z0-9._-]/g, "_").slice(0, 80) }, 400);
      vus.add(nom);
      const oct = lxEcB64Octets(f.b64);
      if (!oct || !oct.length) return jsonResponse({ ok: false, error: "Fichier illisible : " + nom }, 400);
      total += oct.length;
      if (total > LX_EC_MAX_OCTETS) return jsonResponse({ ok: false, error: "Pièces jointes trop volumineuses (8 Mo au maximum)" }, 413);
      // 2026-10-27 (-3) : contenu conforme au type annoncé par le nom (signature des premiers octets)
      if (!lxEcSignatureOk(nom, oct)) return jsonResponse({ ok: false, error: "Contenu du fichier non conforme : " + nom }, 400);
      fichiers.push({ nom, taille: oct.length, sha256: await lxEcSha256(oct) });
      pj.push({ name: nom, content: String(f.b64) });
    }
    if (type === "test") {
      const depuis = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
      const n = (await lxEcGet(env, `compta_envois?salon_id=eq.${encodeURIComponent(salonId)}&type=eq.test&cree_le=gte.${encodeURIComponent(depuis)}&select=id`)).length;
      if (n >= LX_EC_TESTS_JOUR) return jsonResponse({ ok: false, error: `${LX_EC_TESTS_JOUR} envois de test par jour au maximum` }, 429);
    } else {
      // réservation interrompue (> 15 min sans résultat) : libérée
      await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/compta_envois?salon_id=eq.${encodeURIComponent(salonId)}&mois=eq.${mois}&type=eq.auto&statut=eq.reserve&cree_le=lt.${encodeURIComponent(new Date(Date.now() - 15 * 60 * 1000).toISOString())}`, { method: "PATCH", headers: _sbHeaders(env, { Prefer: "return=minimal" }), body: JSON.stringify({ statut: "echec", erreur: "envoi interrompu" }) });
    }
    const copieA = cfg.copie !== false && salon.email && String(salon.email).toLowerCase() !== String(cfg.email).toLowerCase() && LX_EC_RE_EMAIL.test(String(salon.email)) ? String(salon.email) : null;
    const chiffres = zm ? { total_ca: zm.total_ca, total_ht: zm.total_ht, total_tva: zm.total_tva, nb_tickets: zm.nb_tickets, nb_annulations: zm.nb_annulations, detail_paiements: zm.detail_paiements, hash: zm.hash || null, tva_regle: (zm.raw_data && zm.raw_data.tva && zm.raw_data.tva.regle) || null } : null;
    // Réservation AVANT l'envoi : un 2e appareil (ou un 2e onglet) prend le conflit de l'index unique -> déjà envoyé
    const res = await lxEcJournalAjouter(env, { salon_id: salonId, mois, type, statut: "reserve", destinataire: cfg.email, copie_a: copieA, cabinet: cfg.cabinet || null,
      fichiers, taille_totale: total, chiffres, mode_caisse: modeCaisse, declenche_par: auteur });
    if (res.conflit) return jsonResponse({ ok: true, deja: true, envoye: false });
    const ligne = res.ligne;
    const modeTest = modeCaisse !== "reel";
    const sujet = `${type === "test" ? "[Test] " : ""}${modeTest ? "[Données de test] " : ""}Documents comptables — ${String(salon.nom || "Établissement").replace(/[\r\n]/g, " ").slice(0, 80)} — ${lxEcMoisLib(mois, true)}`;
    const reportees = zm ? await lxEcVentesReportees(env, salonId, mois) : []; // 2026-10-28 (-5)
    const tvaMois = zm ? await lxEcTvaMois(env, salonId, mois) : null; // 2026-10-28 (6.8.5)
    const corps = lxEcCorpsMail(salon, cfg, mois, zm, fichiers, b.notes, { test: type === "test", modeTest, reportees, tva: tvaMois });
    const html = lxMailLayout(corps, { titre: zm ? `Documents comptables de ${lxEcMoisLib(mois, false)}` : "Envoi au comptable configuré", salon: salon.nom || "" });
    let out = null, erreur = null;
    try {
      out = await brevoSendEmail(env, { to: cfg.email, toName: cfg.cabinet || "", senderName: String(salon.nom || "Luxyra").slice(0, 70), replyTo: LX_EC_RE_EMAIL.test(String(salon.email || "")) ? salon.email : undefined,
        subject: sujet, htmlContent: html, textContent: lxEmailTexteNormalise(corps).slice(0, 5000), attachment: pj.length ? pj : undefined, cc: copieA ? [{ email: copieA, name: salon.nom || "" }] : undefined });
      if (!out || !out.messageId) erreur = String((out && (out.message || out.code)) || "refus du service d'envoi").slice(0, 300);
    } catch (e) { erreur = String((e && e.message) || e).slice(0, 300); }
    if (erreur) {
      await lxEcJournalMaj(env, ligne.id, { statut: "echec", erreur });
      try { await reportWorkerError(env, "worker:compta_envoi", `Envoi comptable non abouti ${salonId} ${mois} : ${erreur}`, { salon_id: salonId, mois, type }, "warning"); } catch (_) {}
      return jsonResponse({ ok: false, error: "Envoi non abouti : " + erreur }, 502);
    }
    await lxEcJournalMaj(env, ligne.id, { statut: "envoye", envoye_le: new Date().toISOString(), message_id: String(out.messageId).slice(0, 200) });
    return jsonResponse({ ok: true, envoye: true, destinataire: cfg.email, copie_a: copieA, fichiers });
  } catch (e) {
    return jsonResponse({ ok: false, error: "Erreur envoi comptable : " + String((e && e.message) || e).slice(0, 200) }, 500);
  }
}

async function notifySalonCreditBas(env, salonId, reste) {
  try {
    const salon = await supabaseGet(env, salonId);
    if (!salon || !salon.email) return;
    // UNE seule fois par épisode : le marqueur n'est remis à zéro que par une recharge au-dessus de 10 (trg_sms_alertes_reset)
    if (salon.sms_alerte_basse_le) return;
    const salonName = salon.nom || "votre salon";
    const subject = `📱 Plus que ${reste} SMS — ${salonName}`;
    const html = lxMailLayout(`<p>Bonjour,</p>
        <p>Le solde SMS de <strong>${ccEsc(salonName)}</strong> est presque épuisé : il reste <strong>${reste} SMS</strong>. Quand il arrivera à 0, les rappels de rendez-vous seront mis en attente jusqu'à la recharge.</p>
        ${lxMailBouton("📱 Recharger mes SMS", "https://luxyra.fr/app#sms")}
        <p style="font-size:12px;color:#888">Astuce : activez la recharge automatique (Paramètres → SMS) pour ne jamais tomber à zéro. Ce message ne vous sera envoyé qu'une fois.</p>`, { titre: `Plus que ${reste} SMS` });
    const textContent = `Plus que ${reste} SMS pour ${salonName}. Quand le solde arrivera à 0, les rappels seront mis en attente jusqu'à la recharge.\n\nRecharger : https://luxyra.fr/app#sms\n\nLuxyra.`;
    await brevoSendEmail(env, { to: salon.email, toName: salonName, senderEmail: "contact@luxyra.fr", senderName: "Luxyra", subject, htmlContent: html, textContent, replyTo: null, attachment: null });
    await supabaseUpdate(env, salonId, { sms_alerte_basse_le: new Date().toISOString() });
  } catch (e) { console.error("notifySalonCreditBas:", e?.message || e); }
}

async function notifySalonCreditExhausted(env, salonId) {
  try {
    const salon = await supabaseGet(env, salonId);
    if (!salon || !salon.email) return;
    // 2026-10-09 : UNE seule fois par épisode (plus de relance quotidienne) ; remis à zéro par une recharge (trg_sms_alertes_reset)
    if (salon.last_sms_credit_alert_at) return;
    const salonName = salon.nom || "votre salon";
    const subject = `⚠️ Crédits SMS épuisés — ${salonName}`;
    const html = lxMailLayout(`<p>Bonjour,</p>
        <p>Le compte SMS de <strong>${ccEsc(salonName)}</strong> est arrivé à 0. Vos rappels de rendez-vous automatiques, SMS d'anniversaire et notifications fidélité <strong style="color:#c0392b">ne sont plus envoyés</strong>.</p>
        <p>Pour rétablir les envois immédiatement, rechargez un pack SMS depuis votre application :</p>
        ${lxMailBouton("📱 Recharger mes SMS", "https://luxyra.fr/app#sms")}
        <p style="font-size:12px;color:#888">Ce message ne vous sera pas renvoyé. Les emails continuent d'être envoyés normalement (ils ne consomment pas de crédits SMS).</p>`, { titre: "Vos crédits SMS sont épuisés" });
    const textContent = `Vos crédits SMS sont épuisés.\n\nLe compte SMS de ${salonName} est à 0. Vos rappels RDV automatiques, SMS anniversaire et notifications fidélité ne sont plus envoyés.\n\nPour recharger : https://luxyra.fr/app#sms\n\nLuxyra.`;
    await brevoSendEmail(env, {
      to: salon.email, toName: salonName,
      senderEmail: "contact@luxyra.fr", senderName: "Luxyra",
      subject, htmlContent: html, textContent, replyTo: null, attachment: null
    });
    // Update timestamp pour rate-limit
    await supabaseUpdate(env, salonId, { last_sms_credit_alert_at: new Date().toISOString() });
    console.log("notifySalonCreditExhausted: email envoyé à", salon.email);
  } catch (e) {
    console.error("notifySalonCreditExhausted error:", e?.message || e);
  }
}

async function handleSmsRappel(request, env) {
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  if (!checkRateLimit("sms:" + ip, 15)) return jsonResponse({ error: "Trop de requêtes SMS. Réessayez dans 1 minute." }, 429);
  const { telephone, clientPrenom, salonName, date, heure, prestation, salon_id } = await request.json();
  if (!telephone) return jsonResponse({ error: "telephone requis" }, 400);
  const contenuRappel = lxSmsGsm(`${salonName||"Votre salon"} : Rappel RDV le ${date} à ${heure}${prestation?" ("+prestation+")":""}. Pour modifier/annuler, contactez-nous. A bientôt !`);
  // === Gate Pro + crédits + décrément (nombre réel de SMS facturés par Brevo) ===
  const gate = await gateSmsAndDecrementCredit(env, salon_id, lxSmsSegments(contenuRappel));
  if (!gate.ok) {
    // Si le blocage est dû à des crédits 0 (status 402) → alerte email auto au salon
    // (rate-limité 24h dans la fonction). Fire & forget — ne bloque pas la réponse.
    if (gate.status === 402 && salon_id) { try { await lxRechargeAutoSiBesoin(env, salon_id, 0); } catch (_) {} }
    if (gate.status === 402 && salon_id && gate.soldeZero) {
      try { await notifySalonCreditExhausted(env, salon_id); } catch (e) { console.warn("alert email failed:", e?.message); }
    }
    return jsonResponse({ error: gate.error }, gate.status);
  }
  let phone = telephone.replace(/[\s.\-]/g, ""); if (phone.startsWith("0")) phone = "+33" + phone.slice(1);
  const env1 = await lxEnvoyerSmsFacture(env, salon_id, gate, phone, contenuRappel, (salonName||"Luxyra") /* 01/11 : nettoyage + 11 car. dans lxSmsExpediteur */);
  if (!env1.ok) return jsonResponse({ success: false, error: env1.error, result: env1.result, remainingCredits: env1.remaining, smsDebites: 0 }, 502);
  return jsonResponse({ success: true, result: env1.result, remainingCredits: env1.remaining, smsDebites: env1.debites });
}

async function handleSmsCustom(request, env) {
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  // 2026-10-14 audit : les envois du SERVEUR (file sms_differes, rappels 24h / 2h, anniversaires/relances : pg_net,
  // toujours la même adresse IP) ne sont plus limités à 15/minute — la file les envoie déjà par lots de 25 et
  // chaque envoi reste soumis au contrôle Pro + crédits. La limite par IP reste pour les appels depuis un appareil.
  const _interne = await lxIsInternal(request, env);
  if (!_interne && !checkRateLimit("sms:" + ip, 15)) return jsonResponse({ error: "Trop de requêtes SMS. Réessayez dans 1 minute." }, 429);
  const { telephone, message, salonName, salon_id, context } = await request.json();
  if (!telephone || !message) return jsonResponse({ error: "telephone et message requis" }, 400);
  let contenu = lxSmsGsm(message);
  if (!contenu) return jsonResponse({ error: "Message vide" }, 400);
  // 2026-10-17 : SMS publicitaire (contexte marketing / anniversaire / relance envoyé par l'app)
  // -> créneau légal, numéro ayant répondu STOP refusé (sans débit), lien « Stop SMS: luxyra.fr/s/<code> » ajouté
  //    (29 caractères, compté dans le coût). Sans lien possible (client absent du fichier) : refusé, sans débit.
  // Sans contexte (anciennes versions, rappels, confirmations) : comportement inchangé (transactionnel).
  // 2026-10-17 (sms_libre_et_purge.sql) : SMS LIBRE venant de l'app (pas un appel interne : les rappels / confirmations
  //   du serveur et la file sms_differes arrivent sans contexte avec x-lx-internal et ne sont JAMAIS requalifiés ;
  //   contextes transactionnels LX_SMS_CTX_TRANSAC exclus) : texte publicitaire repéré -> traité comme 'marketing'.
  let _ctx = String(context || "");
  let _requalifie = false;
  if (!_interne && !LX_SMS_PUB_CONTEXTES.has(_ctx) && !LX_SMS_CTX_TRANSAC.has(_ctx) && lxSmsTextePub(contenu)) {
    _ctx = "marketing"; _requalifie = true;
  }
  const _pub = LX_SMS_PUB_CONTEXTES.has(_ctx);
  if (_pub) {
    if (!lxSmsPubCreneauOk(new Date())) return jsonResponse({ success: false, code: "hors_creneau", requalifie: _requalifie, error: "SMS publicitaires autorisés du lundi au samedi de 8 h à 21 h 30, hors dimanche et jours fériés" }, 409);
    if (await lxSmsPubBloque(env, telephone)) return jsonResponse({ success: false, code: "stop", requalifie: _requalifie, error: "Ce client a répondu STOP aux SMS publicitaires" }, 409);
    // 2026-10-17 : publicité envoyée depuis l'app -> consentement SMS de la fiche exigé (comme la file et le mode téléphone)
    if (!_interne && _ctx === "marketing" && /^[0-9a-f-]{36}$/i.test(String(salon_id || ""))) {
      const _n = lxTelNorm(telephone);
      if (_n) {
        try {
          const rq = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/clients?select=id&salon_id=eq.${salon_id}&telephone_norm=eq.${_n}&or=(sms_ok.is.false,sms_marketing_ok.is.false)&fusionne_dans=is.null&rgpd_anonymise_le=is.null&limit=1`, { headers: _sbHeaders(env) });
          const jq = rq.ok ? await rq.json() : [];
          if (Array.isArray(jq) && jq.length) return jsonResponse({ success: false, code: "sans_consentement", requalifie: _requalifie, error: "SMS publicitaire non envoyé : ce client a refusé les offres par SMS ou les SMS (fiche client › RGPD). Ses rappels de rendez-vous restent envoyés s'il accepte les SMS." }, 409);
        } catch (_) {}
      }
    }
  }
  if (_pub && !/luxyra\.fr\/(s|stop)\//i.test(contenu)) {
    let _code = null;
    try {
      const rc = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/rpc/lx_code_desinscription_sms`, { method: "POST", headers: _sbHeaders(env), body: JSON.stringify({ p_salon: salon_id || null, p_tel: String(telephone) }) });
      const jc = rc.ok ? await rc.json() : null;
      if (typeof jc === "string" && /^[a-z0-9]{6}$/.test(jc)) _code = jc;
    } catch (_) {}
    if (!_code) return jsonResponse({ success: false, code: "sans_lien", error: "SMS publicitaire non envoyé : lien de désinscription impossible (client absent du fichier du salon)" }, 409);
    contenu = contenu + LX_SMS_MENTION_PREFIXE + _code;
  }
  const _nbFactures = lxSmsSegments(contenu);
  // === Gate Pro + crédits + décrément (nombre réel de SMS facturés par Brevo) ===
  const gate = await gateSmsAndDecrementCredit(env, salon_id, _nbFactures);
  if (!gate.ok) {
    if (gate.status === 402 && salon_id) { try { await lxRechargeAutoSiBesoin(env, salon_id, 0); } catch (_) {} }
    return jsonResponse({ error: gate.error }, gate.status);
  }
  let phone = telephone.replace(/[\s.\-]/g, ""); if (phone.startsWith("0")) phone = "+33" + phone.slice(1);
  const env1 = await lxEnvoyerSmsFacture(env, salon_id, gate, phone, contenu, (salonName||"Luxyra") /* 01/11 : nettoyage + 11 car. dans lxSmsExpediteur */, { marketing: _pub });
  if (!env1.ok) return jsonResponse({ success: false, error: env1.error, result: env1.result, remainingCredits: env1.remaining, smsDebites: 0 }, 502);
  return jsonResponse({ success: true, result: env1.result, remainingCredits: env1.remaining, smsDebites: env1.debites, publicitaire: _pub, requalifie: _requalifie });
}

async function handleClientTickets(request, env) {
  try {
    const _body = await request.json().catch(() => ({}));
    // SECURITE 2026-10-08 : l'email vient de la SESSION du client, jamais du corps de la requete.
    const _sess = await verifyClientSession(_body.session_token, env);
    if (!_sess || !_sess.lx_id) return jsonResponse({ error: "session_token invalide ou expiré", tickets: [] }, 401);
    // 2026-10-14 SECURITE : fiches rattachées par client_luxyra_id ; par email seulement si l'email est vérifié
    const email = lxEmailVerifie(_sess);
    const sbKey = env.SUPABASE_SERVICE_KEY;
    if (!sbKey) return jsonResponse({ error: "configuration_error", tickets: [] });
    const headers = { "apikey": sbKey, "Authorization": "Bearer " + sbKey, "Content-Type": "application/json" };
    const _filtreFiches = email
      ? `or=(client_luxyra_id.eq.${encodeURIComponent(_sess.lx_id)},email.eq.%22${encodeURIComponent(email)}%22)`
      : `client_luxyra_id=eq.${encodeURIComponent(_sess.lx_id)}`;
    const clients = await (await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/clients?select=id,salon_id,nom,prenom&${_filtreFiches}&limit=20`, { headers })).json();
    if (!Array.isArray(clients) || !clients.length) return jsonResponse({ tickets: [] });
    let allTickets = [];
    for (const cl of clients) {
      try {
        const appts = await (await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/appointments?select=id,salon_id,date_rdv,heure,prix,status,mode_paiement,ticket_num,items,ticket_html&client_id=eq.${cl.id}&status=eq.done&order=date_rdv.desc&limit=30`, { headers })).json();
        if (!Array.isArray(appts)) continue;
        let salonNom = "";
        try { const s = await (await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/salons?select=nom&id=eq.${cl.salon_id}&limit=1`, { headers })).json(); if (s?.[0]) salonNom = s[0].nom; } catch(e) {}
        // 2026-11-05 (6.8.10, audit D3) : n° LÉGAL du journal (tickets.num), celui imprimé sur le ticket depuis la 6.8.8 ; le n° de l'appareil
        // (appointments.ticket_num) n'est plus présenté comme « Ticket N° » ; historique importé (sans ticket au journal) = « réf. historique ».
        const _numLegal = {};
        try {
          const _ids = appts.map(a => a.id).filter(x => /^[0-9a-f-]{36}$/i.test(String(x)));
          if (_ids.length) {
            const tk = await (await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/tickets?select=num,rid:raw_data->>id&salon_id=eq.${cl.salon_id}&raw_data->>id=in.(${_ids.join(",")})`, { headers })).json();
            if (Array.isArray(tk)) tk.forEach(t => { if (t && t.rid && t.num != null) _numLegal[t.rid] = t.num; });
          }
        } catch(eNl) {}
        for (const a of appts) {
          let itemName = "Prestation";
          if (a.items?.length) { const names = a.items.filter(it => !it.isSep && it.name).map(it => it.name); if (names.length) itemName = names.join(", "); }
          allTickets.push({ id: a.id, salon_id: cl.salon_id, salon_nom: salonNom, date_rdv: a.date_rdv, heure_rdv: a.heure, service_nom: itemName, service_prix: a.prix || 0, status: "done", items: a.items || [], ticket_num: a.ticket_num, num_legal: (_numLegal[a.id] != null ? _numLegal[a.id] : null), _fromPOS: true, ticket_html: a.ticket_html || null });
        }
      } catch(e2) {}
    }
    allTickets.sort((a, b) => (a.date_rdv || "") > (b.date_rdv || "") ? -1 : 1);
    return jsonResponse({ tickets: allTickets });
  } catch(err) { return jsonResponse({ error: err.message, tickets: [] }); }
}

// ============================================================
// CLIENT ESPACE (compte.html) — endpoints sécurisés
// ============================================================
// Chaque endpoint :
//   1. Lit `session_token` du body
//   2. Vérifie le JWT via verifyClientSession (HS256, secret partagé edge functions)
//   3. Si OK → utilise SUPABASE_SERVICE_KEY pour bypass RLS, filtré sur lx_id/email
//   4. Si KO → 401
// Permet ensuite de DROP les policies anon USING(true) qui leakaient toutes
// les données client à n'importe quel détenteur de l'anon key (publique).

// 2026-10-14 audit : identifiants d'un client connecté pour lire cartes / fidélité.
// - lxId : id du compte Luxyra (toujours) ;
// - clientIds : fiches de salon liées au compte (clients.client_luxyra_id) ;
// - emailVerifie : l'email ne sert de repli QUE s'il a été vérifié (clients_luxyra.email_verified).
function _lxPgrstVal(v) { return '"' + String(v || "").replace(/["\\]/g, "") + '"'; }
async function _lxIdsClientSession(env, session) {
  const out = { lxId: session && session.lx_id ? String(session.lx_id) : "", email: String((session && session.email) || "").toLowerCase().trim(), emailVerifie: false, clientIds: [] };
  if (!/^[0-9a-f-]{36}$/i.test(out.lxId)) { out.lxId = ""; return out; }
  try {
    if (session && typeof session.email_verified === "boolean") out.emailVerifie = session.email_verified;
    else {
      const r = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/clients_luxyra?select=email_verified&id=eq.${out.lxId}&limit=1`, { headers: _sbHeaders(env) });
      const d = await r.json();
      out.emailVerifie = !!(Array.isArray(d) && d[0] && d[0].email_verified === true);
    }
  } catch (_) { out.emailVerifie = false; }
  if (!out.email) out.emailVerifie = false;
  try {
    const r = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/clients?select=id&client_luxyra_id=eq.${out.lxId}&limit=50`, { headers: _sbHeaders(env) });
    const d = await r.json();
    if (Array.isArray(d)) out.clientIds = d.map(x => x.id).filter(x => /^[0-9a-f-]{36}$/i.test(String(x)));
  } catch (_) {}
  return out;
}

// GET cartes d'abonnement du client (cross-salons par défaut, filtrable par salon_id)
async function handleClientCartes(request, env) {
  try {
    const body = await request.json().catch(() => null);
    if (!body) return jsonResponse({ error: "body invalide" }, 400);
    const session = await verifyClientSession(body.session_token, env);
    if (!session) return jsonResponse({ error: "session_token invalide ou expiré" }, 401);
    // 2026-10-14 audit : l'app enregistre les cartes avec client_luxyra_id = id du compte Luxyra
    // (repli : email) et client_id = fiche du salon. On cherche donc par compte + fiches liées,
    // l'email n'est plus qu'un repli quand il est vérifié.
    const _ids = await _lxIdsClientSession(env, session);
    if (!_ids.lxId) return jsonResponse({ error: "session invalide" }, 401);
    // Filtre optionnel salon_id (utilisé par site.html quand on est sur la page d'un seul salon)
    const salonId = body.salon_id ? String(body.salon_id) : null;
    const onlyActive = body.only_active === true;
    const _or = [`client_luxyra_id.eq.${_ids.lxId}`];
    if (_ids.clientIds.length) _or.push(`client_id.in.(${_ids.clientIds.join(",")})`);
    if (_ids.emailVerifie) _or.push(`client_luxyra_id.eq.${_lxPgrstVal(_ids.email)}`);
    let url = `${CONFIG.SUPABASE_URL}/rest/v1/cartes_abo_clients?select=*&or=(${encodeURIComponent(_or.join(","))})`;
    if (salonId) url += `&salon_id=eq.${encodeURIComponent(salonId)}`;
    if (onlyActive) url += `&status=eq.active`;
    url += `&order=created_at.desc`;
    const cartesRes = await fetch(url, { headers: _sbHeaders(env) });
    if (!cartesRes.ok) return jsonResponse({ error: "Lecture cartes échouée" }, 500);
    const cartes = await cartesRes.json();
    if (!Array.isArray(cartes) || !cartes.length) return jsonResponse({ cartes: [] });
    // Enrich salon_nom (1 fetch par salon unique)
    const salonIds = [...new Set(cartes.map(c => c.salon_id).filter(Boolean))];
    const salonNames = {};
    for (const sid of salonIds) {
      try {
        const r = await fetch(
          `${CONFIG.SUPABASE_URL}/rest/v1/salons?select=nom&id=eq.${sid}&limit=1`,
          { headers: _sbHeaders(env) }
        );
        const data = await r.json();
        if (Array.isArray(data) && data[0]) salonNames[sid] = data[0].nom;
      } catch (e) {}
    }
    cartes.forEach(c => { c.salon_nom = salonNames[c.salon_id] || ""; });
    return jsonResponse({ cartes });
  } catch (e) {
    console.error("handleClientCartes:", e);
    return jsonResponse({ error: e.message || "erreur" }, 500);
  }
}

// GET fidelité du client (cross-salons par défaut, filtrable par salon_id) + enrich seuils/remises
async function handleClientFidelite(request, env) {
  try {
    const body = await request.json().catch(() => null);
    if (!body) return jsonResponse({ error: "body invalide" }, 400);
    const session = await verifyClientSession(body.session_token, env);
    if (!session) return jsonResponse({ error: "session_token invalide ou expiré" }, 401);
    // 2026-10-14 audit : l'app écrit fidelite_client.client_luxyra_id = id du compte Luxyra
    // (repli : email). On lit d'abord par id de compte, l'email seulement s'il est vérifié.
    const _ids = await _lxIdsClientSession(env, session);
    const email = _ids.emailVerifie ? _ids.email : "";
    const lxId = _ids.lxId;
    const salonId = body.salon_id ? String(body.salon_id) : null;
    function _buildUrl(idVal) {
      let u = `${CONFIG.SUPABASE_URL}/rest/v1/fidelite_client?select=*&client_luxyra_id=eq.${encodeURIComponent(idVal)}`;
      if (salonId) u += `&salon_id=eq.${encodeURIComponent(salonId)}`;
      u += `&order=derniere_visite.desc`;
      return u;
    }
    let fidelite = [];
    if (lxId) {
      try {
        const r1 = await fetch(_buildUrl(lxId), { headers: _sbHeaders(env) });
        const d1 = await r1.json();
        if (Array.isArray(d1)) fidelite = d1;
      } catch (e) {}
    }
    // repli email (vérifié) : seulement pour les établissements pas déjà trouvés par l'id
    if (email) {
      try {
        const r2 = await fetch(_buildUrl(email), { headers: _sbHeaders(env) });
        const d2 = await r2.json();
        if (Array.isArray(d2)) {
          const _vus = new Set(fidelite.map(f => f.salon_id));
          d2.forEach(f => { if (!_vus.has(f.salon_id)) fidelite.push(f); });
        }
      } catch (e) {}
    }
    // Enrich avec fidconf à jour de chaque salon
    for (const f of fidelite) {
      if (!f.salon_id) continue;
      try {
        const sr = await fetch(
          `${CONFIG.SUPABASE_URL}/rest/v1/salons?select=nom,config_json&id=eq.${f.salon_id}&limit=1`,
          { headers: _sbHeaders(env) }
        );
        const sd = await sr.json();
        if (Array.isArray(sd) && sd[0]) {
          if (!f.salon_nom) f.salon_nom = sd[0].nom;
          let cfg = {};
          try {
            cfg = typeof sd[0].config_json === "string" ? JSON.parse(sd[0].config_json) : (sd[0].config_json || {});
          } catch (e) {}
          if (cfg.fidconf) {
            f.seuil_fidelite = cfg.fidconf.seuil || f.seuil_fidelite || 10;
            f.remise_fidelite = cfg.fidconf.remise || f.remise_fidelite || 10;
            f.remise_type = cfg.fidconf.type || f.remise_type || "amount";
          }
        }
      } catch (e) {}
    }
    return jsonResponse({ fidelite });
  } catch (e) {
    console.error("handleClientFidelite:", e);
    return jsonResponse({ error: e.message || "erreur" }, 500);
  }
}

// GET RDV en ligne du client (cross-salons par défaut, filtrable par salon_id)
// 2026-10-13 : alertes « une place s'est libérée » (liste d'attente par prestation)
function lxPlageDe(heure) { const h = parseInt(String(heure || "0").slice(0, 2), 10); return h < 12 ? "matin" : h < 17 ? "apres_midi" : "soir"; }
async function handleClientAlertes(request, env) {
  try {
    const body = await request.json().catch(() => null);
    if (!body) return jsonResponse({ error: "body invalide" }, 400);
    const session = await verifyClientSession(body.session_token, env);
    if (!session) return jsonResponse({ error: "Connectez-vous pour créer une alerte" }, 401);
    const lx = session.lx_id, H = _sbHeaders(env), base = `${CONFIG.SUPABASE_URL}/rest/v1`;
    const op = String(body.op || "list");
    const today = lxParisAujourdhui(); // 2026-10-14 : date de Paris (avant : UTC+2 fixe, faux en hiver)
    if (op === "create") {
      const sid = String(body.salon_id || "");
      if (!/^[0-9a-f-]{36}$/i.test(sid)) return jsonResponse({ error: "établissement invalide" }, 400);
      const svcId = parseInt(body.service_id, 10);
      if (!svcId) return jsonResponse({ error: "Choisissez la prestation" }, 400);
      const sv = await (await fetch(`${base}/services?id=eq.${svcId}&salon_id=eq.${sid}&actif=eq.true&select=id,nom,phases`, { headers: H })).json();
      if (!Array.isArray(sv) || !sv[0]) return jsonResponse({ error: "Prestation introuvable" }, 400);
      const duree = Math.max(5, (Array.isArray(sv[0].phases) ? sv[0].phases : []).reduce((t, p) => t + (Number(p && p.d) || 0), 0) || 30);
      const d1 = /^\d{4}-\d{2}-\d{2}$/.test(body.date_debut || "") ? body.date_debut : today;
      let d2 = /^\d{4}-\d{2}-\d{2}$/.test(body.date_fin || "") ? body.date_fin : d1;
      if (d1 < today) return jsonResponse({ error: "Date passée" }, 400);
      const maxFin = new Date(new Date(d1 + "T12:00:00Z").getTime() + 31 * 864e5).toISOString().slice(0, 10);
      if (d2 < d1) d2 = d1; if (d2 > maxFin) d2 = maxFin;
      const plage = ["tous", "matin", "apres_midi", "soir"].includes(body.plage) ? body.plage : "tous";
      const act = await (await fetch(`${base}/creneau_alertes?client_luxyra_id=eq.${lx}&actif=eq.true&date_fin=gte.${today}&select=id`, { headers: H })).json();
      if (Array.isArray(act) && act.length >= 3) return jsonResponse({ error: "Vous avez déjà 3 alertes actives : supprimez-en une dans Mes RDV." }, 400);
      const r = await fetch(`${base}/creneau_alertes`, { method: "POST", headers: { ...H, "Content-Type": "application/json", Prefer: "return=minimal" }, body: JSON.stringify({ salon_id: sid, client_luxyra_id: lx, service_id: svcId, service_nom: sv[0].nom || "", duree_minutes: duree, date_debut: d1, date_fin: d2, plage }) });
      if (!r.ok) return jsonResponse({ error: "Création impossible" }, 400);
    } else if (op === "delete") {
      const id = String(body.id || "");
      if (/^[0-9a-f-]{36}$/i.test(id)) await fetch(`${base}/creneau_alertes?id=eq.${id}&client_luxyra_id=eq.${lx}`, { method: "PATCH", headers: { ...H, "Content-Type": "application/json" }, body: JSON.stringify({ actif: false }) });
    }
    const rows = await (await fetch(`${base}/creneau_alertes?client_luxyra_id=eq.${lx}&actif=eq.true&date_fin=gte.${today}&select=id,salon_id,service_nom,date_debut,date_fin,plage,salons(nom,slug)&order=created_at.desc`, { headers: H })).json();
    return jsonResponse({ ok: true, alertes: (Array.isArray(rows) ? rows : []).map((x) => ({ id: x.id, salon_id: x.salon_id, salon_nom: x.salons ? x.salons.nom : "", salon_slug: x.salons ? x.salons.slug : "", service_nom: x.service_nom, date_debut: x.date_debut, date_fin: x.date_fin, plage: x.plage })) });
  } catch (e) { return jsonResponse({ error: "Erreur alertes" }, 500); }
}
// Appelé par la base (déclencheur) quand un rendez-vous est annulé ou déplacé
async function handleCreneauLibere(request, env) {
  try {
    // Authentification : identifiant à usage unique d'une ligne de la file creneau_liberes (créée par la base)
    const b = await request.json().catch(() => ({}));
    const qid = String(b.id || "");
    if (!/^[0-9a-f-]{36}$/i.test(qid)) return jsonResponse({ error: "forbidden" }, 403);
    const H = _sbHeaders(env), base = `${CONFIG.SUPABASE_URL}/rest/v1`;
    const qr = await (await fetch(`${base}/creneau_liberes?id=eq.${qid}&traite_at=is.null&select=salon_id,date_rdv,heure,duree,created_at`, { headers: H })).json();
    if (!Array.isArray(qr) || !qr[0] || (Date.now() - new Date(qr[0].created_at).getTime()) > 3600e3) return jsonResponse({ error: "forbidden" }, 403);
    await fetch(`${base}/creneau_liberes?id=eq.${qid}`, { method: "PATCH", headers: { ...H, "Content-Type": "application/json" }, body: JSON.stringify({ traite_at: new Date().toISOString() }) });
    const sid = qr[0].salon_id, date = String(qr[0].date_rdv), heure = String(qr[0].heure || "").slice(0, 5), duree = Math.max(30, parseInt(qr[0].duree, 10) || 30);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(heure)) return jsonResponse({ error: "params" }, 400);
    const plage = lxPlageDe(heure);
    const cutoff = new Date(Date.now() - 30 * 60e3).toISOString();
    const al = await (await fetch(`${base}/creneau_alertes?salon_id=eq.${sid}&actif=eq.true&date_debut=lte.${date}&date_fin=gte.${date}&duree_minutes=lte.${duree}&plage=in.(tous,${plage})&or=(derniere_alerte_at.is.null,derniere_alerte_at.lt.${encodeURIComponent(cutoff)})&select=id,client_luxyra_id,service_id,service_nom&limit=50`, { headers: H })).json();
    if (!Array.isArray(al) || !al.length) return jsonResponse({ ok: true, envoyes: 0 });
    const sal = await (await fetch(`${base}/salons_public?id=eq.${sid}&select=nom,slug`, { headers: H })).json();
    const salon = Array.isArray(sal) && sal[0] ? sal[0] : null;
    if (!salon || !salon.slug) return jsonResponse({ ok: true, envoyes: 0 });
    const jour = new Date(date + "T12:00:00Z").toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/Paris" });
    let n = 0;
    for (const a of al) {
      const cl = await (await fetch(`${base}/clients_luxyra?id=eq.${a.client_luxyra_id}&select=email,prenom`, { headers: H })).json();
      const c = Array.isArray(cl) && cl[0] ? cl[0] : null;
      if (!c || !c.email) continue;
      const lien = `https://luxyra.fr/${encodeURIComponent(salon.slug)}/reserver?d=${date}&h=${encodeURIComponent(heure)}${a.service_id ? "&book=" + a.service_id : ""}`;
      const esc = (t) => String(t || "").replace(/[&<>"]/g, (x) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[x]));
      const corps = `<p style="font-size:15px;color:#333;line-height:1.6">Bonjour ${esc(c.prenom || "")},</p>
<p style="font-size:15px;color:#333;line-height:1.6">Bonne nouvelle : une place vient de se libérer chez <b>${esc(salon.nom)}</b> le <b>${esc(jour)} à ${esc(heure)}</b>${a.service_nom ? ` pour « ${esc(a.service_nom)} »` : ""}.</p>
<p style="font-size:14px;color:#666;line-height:1.6">Les autres personnes en attente ont reçu le même message : la place revient à la première qui réserve.</p>
${lxMailBouton("Réserver cette place", lien)}
<p style="font-size:12px;color:#999;line-height:1.5">Vous recevez ce message car vous avez demandé à être prévenu(e). Gérer ou arrêter vos alertes : <a href="https://luxyra.fr/compte.html?tab=rdv" style="color:#a88a3e">Mes RDV</a>.</p>`;
      // 2026-10-13 : aussi dans l'appli (cloche + notification sur le téléphone si activée)
      await fetch(`${base}/rpc/lx_notifier_client`, { method: "POST", headers: { ...H, "Content-Type": "application/json" }, body: JSON.stringify({ p_client: a.client_luxyra_id, p_type: "place_liberee", p_titre: `🔔 Une place s'est libérée chez ${salon.nom}`, p_texte: `Le ${jour} à ${heure}${a.service_nom ? " pour « " + a.service_nom + " »" : ""}. La place revient à la première personne qui réserve.`, p_url: lien }) }).catch(() => {});
      try {
        await brevoSendEmail(env, { to: c.email, subject: `Une place s'est libérée chez ${salon.nom}`, htmlContent: lxMailLayout(corps, { titre: "Une place s'est libérée" }), textContent: `Une place s'est libérée chez ${salon.nom} le ${jour} à ${heure}. Réserver : ${lien}` });
        n++;
        await fetch(`${base}/creneau_alertes?id=eq.${a.id}`, { method: "PATCH", headers: { ...H, "Content-Type": "application/json" }, body: JSON.stringify({ derniere_alerte_at: new Date().toISOString() }) });
        await fetch(`${base}/rpc/lx_alerte_incrementer`, { method: "POST", headers: { ...H, "Content-Type": "application/json" }, body: JSON.stringify({ p_id: a.id }) }).catch(() => {});
      } catch (_) {}
    }
    await fetch(`${base}/creneau_liberes?id=eq.${qid}`, { method: "PATCH", headers: { ...H, "Content-Type": "application/json" }, body: JSON.stringify({ envoyes: n }) }).catch(() => {});
    return jsonResponse({ ok: true, envoyes: n });
  } catch (e) { return jsonResponse({ error: "Erreur" }, 500); }
}
// 2026-10-13 : notifications d'un compte client (cloche de l'appli + notifications du téléphone)
async function handleClientNotifs(request, env) {
  try {
    const body = await request.json().catch(() => null);
    if (!body) return jsonResponse({ error: "body invalide" }, 400);
    const session = await verifyClientSession(body.session_token, env);
    if (!session) return jsonResponse({ error: "Connectez-vous" }, 401);
    const lx = encodeURIComponent(session.lx_id), H = _sbHeaders(env), base = `${CONFIG.SUPABASE_URL}/rest/v1`;
    const op = String(body.op || "list");
    const J = { ...H, "Content-Type": "application/json" };
    if (op === "subscribe" || op === "unsubscribe") {
      const sub = body.subscription || {};
      const ep = String(sub.endpoint || "");
      if (!/^https:\/\/[^\s]{10,900}$/.test(ep)) return jsonResponse({ error: "abonnement invalide" }, 400);
      if (op === "unsubscribe") {
        await fetch(`${base}/client_push_subscriptions?client_luxyra_id=eq.${lx}&endpoint=eq.${encodeURIComponent(ep)}`, { method: "DELETE", headers: H });
        return jsonResponse({ ok: true });
      }
      const k = sub.keys || {};
      if (!k.p256dh || !k.auth || String(k.p256dh).length > 200 || String(k.auth).length > 100) return jsonResponse({ error: "clés invalides" }, 400);
      // 2026-10-14 : un navigateur = un seul compte. On retire cet abonnement des AUTRES comptes (appareil partagé :
      // sinon le compte précédent continuait à recevoir ses notifications sur ce navigateur).
      await fetch(`${base}/client_push_subscriptions?endpoint=eq.${encodeURIComponent(ep)}&client_luxyra_id=neq.${lx}`, { method: "DELETE", headers: H }).catch(() => {});
      const r = await fetch(`${base}/client_push_subscriptions?on_conflict=endpoint,client_luxyra_id`, { method: "POST", headers: { ...J, Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify({ client_luxyra_id: session.lx_id, endpoint: ep, p256dh: String(k.p256dh), auth: String(k.auth), last_used_at: new Date().toISOString() }) });
      if (!r.ok) return jsonResponse({ error: "Activation impossible" }, 400);
      return jsonResponse({ ok: true });
    }
    if (op === "read_all") {
      await fetch(`${base}/client_notifications?client_luxyra_id=eq.${lx}&lu=eq.false`, { method: "PATCH", headers: J, body: JSON.stringify({ lu: true }) });
    } else if (op === "read") {
      const id = parseInt(body.id, 10);
      if (id) await fetch(`${base}/client_notifications?client_luxyra_id=eq.${lx}&id=eq.${id}`, { method: "PATCH", headers: J, body: JSON.stringify({ lu: true }) });
    }
    if (op === "count") {
      const c = await fetch(`${base}/client_notifications?client_luxyra_id=eq.${lx}&lu=eq.false&select=id`, { headers: { ...H, Prefer: "count=exact", Range: "0-0" } });
      const cr = c.headers.get("content-range") || "";
      return jsonResponse({ ok: true, non_lues: parseInt(cr.split("/")[1], 10) || 0 });
    }
    const rows = await (await fetch(`${base}/client_notifications?client_luxyra_id=eq.${lx}&select=id,type,titre,texte,url,lu,created_at&order=created_at.desc&limit=50`, { headers: H })).json();
    const list = Array.isArray(rows) ? rows : [];
    return jsonResponse({ ok: true, notifications: list, non_lues: list.filter((x) => !x.lu).length });
  } catch (e) { return jsonResponse({ error: "Erreur notifications" }, 500); }
}
// 2026-10-13 : salons favoris d'un compte client (liste / ajout-retrait)
async function handleClientFavoris(request, env) {
  try {
    const body = await request.json().catch(() => null);
    if (!body) return jsonResponse({ error: "body invalide" }, 400);
    const session = await verifyClientSession(body.session_token, env);
    if (!session) return jsonResponse({ error: "Connectez-vous pour gérer vos favoris" }, 401);
    const lx = encodeURIComponent(session.lx_id);
    const H = _sbHeaders(env);
    const op = String(body.op || "list");
    if (op === "toggle") {
      const sid = String(body.salon_id || "");
      if (!/^[0-9a-f-]{36}$/i.test(sid)) return jsonResponse({ error: "salon invalide" }, 400);
      const ex = await (await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/client_favoris?client_luxyra_id=eq.${lx}&salon_id=eq.${sid}&select=salon_id`, { headers: H })).json();
      if (Array.isArray(ex) && ex.length) {
        await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/client_favoris?client_luxyra_id=eq.${lx}&salon_id=eq.${sid}`, { method: "DELETE", headers: H });
      } else {
        const r = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/client_favoris`, { method: "POST", headers: { ...H, "Content-Type": "application/json", Prefer: "return=minimal" }, body: JSON.stringify({ client_luxyra_id: session.lx_id, salon_id: sid }) });
        if (!r.ok) return jsonResponse({ error: "Ajout impossible" }, 400);
      }
    }
    const rows = await (await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/client_favoris?client_luxyra_id=eq.${lx}&select=salon_id,created_at&order=created_at.desc&limit=100`, { headers: H })).json();
    const ids = (Array.isArray(rows) ? rows : []).map((x) => x.salon_id);
    let salons = [];
    if (ids.length) {
      const sp = await (await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/salons_public?id=in.(${ids.join(",")})&select=id,nom,slug,ville,metier,note_moyenne,nb_avis`, { headers: H })).json();
      const byId = {}; (Array.isArray(sp) ? sp : []).forEach((x) => { byId[x.id] = x; });
      salons = ids.map((id) => byId[id]).filter(Boolean);
    }
    return jsonResponse({ ok: true, favoris: salons });
  } catch (e) {
    return jsonResponse({ error: "Erreur favoris" }, 500);
  }
}
// 04/11/2026 (contre-audit final) : champs de rdv_online visibles par le client dans son espace (liste blanche)
const LX_RDV_CLIENT_CHAMPS = ["id", "salon_id", "salon_nom", "salon_slug", "salon_adresse", "date_rdv", "heure_rdv", "duree_minutes", "status",
  "service_id", "service_nom", "service_prix", "items", "collaborateur_id", "collaborateur_nom", "message", "lieu",
  "client_nom", "client_prenom", "client_tel", "client_email", "client_luxyra_id", "client_adresse", "client_adresse_cp", "client_adresse_ville", "adresse_complement",
  "frais_deplacement_montant", "distance_km", "remise_carte_montant", "carte_abo_id",
  "acompte_montant", "acompte_modele", "acompte_paye", "acompte_paye_at", "acompte_rembourse", "acompte_rembourse_montant", "refunded_at", "ticket_num", "acompte_tk_num",
  "empreinte_amount", "empreinte_status", "empreinte_held_at", "empreinte_released_at", "empreinte_captured_at", "empreinte_captured_amount", "stripe_last4", "stripe_brand",
  "created_at", "confirmed_at", "cancelled_at", "cancelled_by", "cancel_reason",
  "modification_demandee", "modification_date", "modification_heure", "modification_message", "modification_status",
  "salon_modified_at", "salon_modified_fields", "salon_modified_acknowledged_by_client", "salon_modified_acknowledged_at",
  "exec_avant_retractation", "exec_avant_retractation_at"];
async function handleClientRdvs(request, env) {
  try {
    const body = await request.json().catch(() => null);
    if (!body) return jsonResponse({ error: "body invalide" }, 400);
    const session = await verifyClientSession(body.session_token, env);
    if (!session) return jsonResponse({ error: "session_token invalide ou expiré" }, 401);
    const lxId = session.lx_id;
    const email = lxEmailVerifie(session); // 2026-10-14 : par email seulement si vérifié
    const salonId = body.salon_id ? String(body.salon_id) : null;
    // 2 fetches : par luxyra_id (uuid) puis par email (text, si vérifié). Dedupe sur id.
    const seen = new Set();
    // Dédup LOGIQUE : un même créneau peut exister dans rdv_online ET appointments
    // (résa en ligne miroitée au planning). id différents → on déduplique sur salon+date+heure.
    const seenSlot = new Set();
    const _slotKey = (sid, d, h) => String(sid || "") + "|" + String(d || "") + "|" + String(h || "").slice(0, 5);
    const rdvs = [];
    async function _fetch(filter) {
      try {
        let u = `${CONFIG.SUPABASE_URL}/rest/v1/rdv_online?select=*,salons(nom,slug,adresse,cp,ville,mode_activite)&${filter}`;
        if (salonId) u += `&salon_id=eq.${encodeURIComponent(salonId)}`;
        u += `&order=date_rdv.desc&limit=50`;
        const r = await fetch(u, { headers: _sbHeaders(env) });
        const data = await r.json();
        if (!Array.isArray(data)) return;
        for (const d of data) {
          if (seen.has(d.id)) continue;
          seen.add(d.id);
          d.salon_nom = d.salons ? d.salons.nom : "";
          // 2026-10-13 : pour « Reprendre ce RDV », l'agenda et l'itinéraire (adresse masquée pour le domicile)
          if (d.salons) { d.salon_slug = d.salons.slug || ""; if (String(d.salons.mode_activite || "") !== "domicile") d.salon_adresse = [d.salons.adresse, d.salons.cp, d.salons.ville].filter(Boolean).join(" "); }
          delete d.salons;
          // 04/11/2026 (contre-audit 0fe5d2a, I-2, puis contre-audit final) : LISTE BLANCHE des champs renvoyés à l'espace client
          // (jamais de données internes de l'établissement, de jetons de paiement, d'identifiants Stripe ni de réservations de tickets).
          const _o = {};
          for (const k of LX_RDV_CLIENT_CHAMPS) if (d[k] !== undefined) _o[k] = d[k];
          seenSlot.add(_slotKey(_o.salon_id, _o.date_rdv, _o.heure_rdv));
          rdvs.push(_o);
        }
      } catch (e) {}
    }
    if (lxId) await _fetch(`client_luxyra_id=eq.${encodeURIComponent(lxId)}`);
    if (email) await _fetch(`client_email=eq.${encodeURIComponent(email)}`);
    // FIX liaison : inclure les RDV pris EN SALON (table appointments) des fiches reliees au compte Luxyra
    try {
      let _clientIds = [];
      if (lxId) {
        const _cr = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/clients?client_luxyra_id=eq.${encodeURIComponent(lxId)}&select=id,salon_id`, { headers: _sbHeaders(env) });
        const _cls = await _cr.json();
        if (Array.isArray(_cls)) _clientIds = _cls.map((c) => c.id).filter(Boolean);
      }
      if (_clientIds.length) {
        const _today = lxParisAujourdhui(); // 2026-10-14 : date de Paris
        const _inList = _clientIds.map((id) => encodeURIComponent(id)).join(",");
        let _au = `${CONFIG.SUPABASE_URL}/rest/v1/appointments?select=id,salon_id,client_id,date_rdv,heure,prix,status,items,collab_name,cancelled&client_id=in.(${_inList})&date_rdv=gte.${_today}&cancelled=eq.false&status=neq.done&order=date_rdv.desc&limit=50`;
        if (salonId) _au += `&salon_id=eq.${encodeURIComponent(salonId)}`;
        const _ar = await fetch(_au, { headers: _sbHeaders(env) });
        const _appts = await _ar.json();
        if (Array.isArray(_appts) && _appts.length) {
          const _sids = [...new Set(_appts.map((a) => a.salon_id).filter(Boolean))];
          const _snames = {};
          for (const _sid of _sids) {
            try {
              const _sr = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/salons?select=nom,slug,adresse,cp,ville,mode_activite&id=eq.${_sid}&limit=1`, { headers: _sbHeaders(env) });
              const _sd = await _sr.json();
              if (Array.isArray(_sd) && _sd[0]) { _snames[_sid] = _sd[0].nom; _snames["slug:" + _sid] = _sd[0].slug || ""; if (String(_sd[0].mode_activite || "") !== "domicile") _snames["adr:" + _sid] = [_sd[0].adresse, _sd[0].cp, _sd[0].ville].filter(Boolean).join(" "); }
            } catch (e) {}
          }
          for (const a of _appts) {
            const _k = _slotKey(a.salon_id, a.date_rdv, a.heure);
            if (seen.has(a.id) || seenSlot.has(_k)) continue;
            seen.add(a.id);
            seenSlot.add(_k);
            let _itemName = "Prestation";
            if (a.items && a.items.length) {
              const _ns = a.items.filter((it) => !it.isSep && it.name).map((it) => it.name);
              if (_ns.length) _itemName = _ns.join(", ");
            }
            rdvs.push({
              id: a.id, salon_id: a.salon_id, salon_nom: _snames[a.salon_id] || "", salon_slug: _snames["slug:" + a.salon_id] || "", salon_adresse: _snames["adr:" + a.salon_id] || "",
              date_rdv: a.date_rdv, heure_rdv: a.heure, service_nom: _itemName,
              service_prix: a.prix || 0, status: "confirmed", items: a.items || [],
              collaborateur_nom: a.collab_name || null, _salon_rdv: true
            });
          }
        }
      }
    } catch (e) {}
    rdvs.sort((a, b) => (a.date_rdv || "") > (b.date_rdv || "") ? -1 : 1);
    // Quick Win #3 (2026-05-06) : enrichir chaque RDV avec la politique d'annulation
    // du salon (politique_annulation_h en heures + remboursement_annulation bool).
    // Permet à compte.html (espace client multi-salons) de bloquer les annulations
    // hors délai sans avoir à fetcher chaque salon séparément.
    try {
      const distinctSalons = Array.from(new Set(rdvs.map(r => r.salon_id).filter(Boolean)));
      if (distinctSalons.length > 0) {
        const inList = distinctSalons.map(id => encodeURIComponent(id)).join(",");
        const cu = `${CONFIG.SUPABASE_URL}/rest/v1/site_config?select=salon_id,politique_annulation,remboursement_annulation&salon_id=in.(${inList})`;
        const cr = await fetch(cu, { headers: _sbHeaders(env) });
        const cd = await cr.json();
        const policyMap = {};
        if (Array.isArray(cd)) {
          for (const c of cd) {
            // Convertit "24h"/"48h"/"72h"/"jamais" en nombre d'heures (-1 = jamais annulable, 0 = aucun délai)
            const h = lxPolitiqueHeures(c.politique_annulation); // 2026-10-14 : même règle que le contrôle serveur
            policyMap[c.salon_id] = {
              hours: h,
              remboursement: c.remboursement_annulation !== false
            };
          }
        }
        for (const r of rdvs) {
          const p = policyMap[r.salon_id];
          if (p) {
            r.politique_annulation_h = p.hours;
            r.remboursement_annulation = p.remboursement;
          } else {
            // Salon sans config (ou archive) : défaut 48h pour rester safe
            r.politique_annulation_h = 48;
            r.remboursement_annulation = true;
          }
        }
      }
    } catch (e) { /* fail silencieux : le client retombera sur 48h par défaut */ }
    return jsonResponse({ rdvs });
  } catch (e) {
    console.error("handleClientRdvs:", e);
    return jsonResponse({ error: e.message || "erreur" }, 500);
  }
}

// ============================================================
// FIX 2026-05-23 : ACOMPTE — finalize post-Checkout (stocke le PI)
// ------------------------------------------------------------
// Le flux acompte (capture immédiate) ne stockait pas le payment_intent
// dans rdv_online → impossible de rembourser automatiquement plus tard.
// Cet endpoint (appelé au retour payment=success) récupère le PI depuis
// la session Stripe et l'écrit dans rdv_online.payment_intent_id.
// ============================================================
// 2026-10-10 : page publique de paiement de l'acompte d'un RDV accepté par le professionnel (lien envoyé par SMS/email).
// Accès par jeton aléatoire uniquement ; ne renvoie que le strict nécessaire à l'affichage.
async function handleRdvAcompteInfo(request, env) {
  try {
    const b = await readJsonBody(request);
    const t = String(b.t || "");
    if (!/^[A-Za-z0-9]{10,40}$/.test(t)) return jsonResponse({ error: "Lien invalide" }, 400);
    if (!checkRateLimit("acompte_info:" + (request.headers.get("CF-Connecting-IP") || "?"), 30)) return jsonResponse({ error: "Trop de requêtes" }, 429);
    const r = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/rdv_online?select=id,salon_id,status,service_nom,date_rdv,heure_rdv,acompte_montant,acompte_paye,client_email,client_prenom,lieu&acompte_token=eq.${encodeURIComponent(t)}&limit=1`, { headers: _sbHeaders(env) });
    const a = r.ok ? await r.json() : [];
    const rdv = Array.isArray(a) ? a[0] : null;
    if (!rdv) return jsonResponse({ error: "Lien invalide ou expiré" }, 404);
    const salon = await supabaseGet(env, rdv.salon_id);
    const connectOk = lxConnectPret(salon) && !lxCaisseFormation(salon); // 28/12/2026 (7.0.16) : pas de paiement en ligne avant la mise en service de la caisse
    // 03/11/2026 (audit D) : politique d'annulation rappelée AVANT le paiement (CGU art. 5.1)
    let politique = null;
    try {
      const pr = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/site_config?select=politique_annulation,remboursement_annulation,remboursement_partiel_pct&salon_id=eq.${encodeURIComponent(rdv.salon_id)}&limit=1`, { headers: _sbHeaders(env) });
      const prs = pr.ok ? await pr.json() : [];
      if (Array.isArray(prs) && prs[0]) politique = { heures: lxPolitiqueHeures(prs[0].politique_annulation), rembourse: prs[0].remboursement_annulation !== false, pct: Math.max(0, Math.min(100, parseInt(prs[0].remboursement_partiel_pct, 10) || 0)) };
    } catch (_) {}
    return jsonResponse({ ok: true, politique, rdv_id: rdv.id, salon_id: rdv.salon_id, salon_nom: salon ? salon.nom : "", salon_logo: salon ? (salon.logo || "") : "",
      prestation: rdv.service_nom || "", date: rdv.date_rdv, heure: rdv.heure_rdv ? String(rdv.heure_rdv).slice(0, 5) : "",
      montant: Number(rdv.acompte_montant) || 0, paye: rdv.acompte_paye === true, annule: rdv.status === "cancelled" || rdv.status === "refused" || rdv.status === "done",
      email: rdv.client_email || "", prenom: rdv.client_prenom || "", domicile: rdv.lieu === "domicile", paiement_en_ligne: connectOk });
  } catch (e) { return jsonResponse({ error: "Erreur" }, 500); }
}
// 2026-10-14 (NF525 acompte en ligne) : l'enregistrement du paiement (acompte_paye=true, PATCH ci-dessous ou rejoué par le webhook
// Connect) déclenche côté base le trigger trg_rdv_online_acompte_modele -> rdv_online.acompte_modele='ticket' (nouveau modèle) ;
// acompte_paye_at est posé par trigger (= date de règlement). L'application PRO crée ensuite le ticket scellé « Acompte en ligne »
// (lxAcomptesEnLigneSync). Le worker n'écrit volontairement AUCUNE de ces nouvelles colonnes : il reste fonctionnel même si le
// script SQL n'est pas encore appliqué, et un acompte payé avant la mise en service garde acompte_modele NULL (ancien modèle).
async function handleAcompteFinalize(request, env, opts) {
  try {
    const body = await request.json().catch(() => null);
    if (!body) return jsonResponse({ error: "body invalide" }, 400);
    const { session_id, rdv_id } = body;
    if (!session_id || !rdv_id) return jsonResponse({ error: "session_id et rdv_id requis" }, 400);
    let wantStatus = (body.status === "pending" || body.status === "confirmed") ? body.status : "confirmed";
    // 2026-10-09 : la session peut être sur le compte Stripe du salon (charges directes)
    let _comptesA = [];
    try {
      const _q = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/rdv_online?select=salon_id,stripe_account&id=eq.${encodeURIComponent(rdv_id)}&limit=1`, { headers: _sbHeaders(env) });
      const _qa = _q.ok ? await _q.json() : [];
      if (_qa && _qa[0]) { _comptesA.push(_qa[0].stripe_account); const _sl = await supabaseGet(env, _qa[0].salon_id); if (_sl) _comptesA.push(_sl.stripe_connect_id); }
    } catch (_) {}
    const { session, compte: _compteA } = await lxSessionOu(env, session_id, _comptesA);
    if (!session || session.error) return jsonResponse({ error: "Session Stripe introuvable" }, 404);
    // SECURITE 2026-10-08 : la session doit porter CE rdv (acompte), du meme salon, du bon montant, payee une seule fois.
    if (!session.metadata || String(session.metadata.rdv_id || "") !== String(rdv_id) || session.metadata.subtype === "empreinte" || (session.metadata.type && session.metadata.type !== "acompte")) {
      return jsonResponse({ error: "Session non liée à ce rendez-vous" }, 403);
    }
    if (session.payment_status !== "paid") return jsonResponse({ error: "Paiement non confirmé: " + session.payment_status }, 402);
    const piId = session.payment_intent || null;
    {
      const _r = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/rdv_online?select=id,salon_id,status,acompte_paye,acompte_montant,payment_intent_id,refund_id,refund_error&id=eq.${encodeURIComponent(rdv_id)}&limit=1`, { headers: _sbHeaders(env) });
      const _a = _r.ok ? await _r.json() : [];
      const _rdv = Array.isArray(_a) ? _a[0] : null;
      if (!_rdv) return jsonResponse({ error: "RDV introuvable" }, 404);
      if (String(session.metadata.salon_id || "") !== String(_rdv.salon_id)) return jsonResponse({ error: "Session non liée à ce salon" }, 403);
      if (_rdv.acompte_paye === true) {
        if (piId && String(_rdv.payment_intent_id || "") === String(piId)) return jsonResponse({ ok: true, payment_intent_id: piId, deja: true });
        // 7.0.16 : second paiement du même rendez-vous, caisse en mode formation -> signalé (avant : aucune trace)
        const _sfB = await lxLireEtablissement(env, _rdv.salon_id);
        if (lxCaisseFormation(_sfB)) { const _infB = { type: "acompte", objet: _rdv.id, compte: _compteA }; return (await lxPaiementRendu(env, _sfB, session, _compteA, _infB)) || (await lxPaiementATraiter(env, _sfB, session, _infB)); }
        return jsonResponse({ error: "Acompte déjà enregistré pour ce rendez-vous" }, 409);
      }
      // 2026-10-14 audit : le montant payé doit être EXACTEMENT l'acompte enregistré (avant : seul un montant inférieur était
      // refusé, un trop-perçu était accepté et encaissé). Écart -> paiement remboursé en totalité, alerte critique, acompte non enregistré.
      const _attendu = Math.round((Number(_rdv.acompte_montant) || 0) * 100);
      if (!(_attendu > 0) || typeof session.amount_total !== "number" || session.amount_total !== _attendu) {
        // 2026-10-14 audit : page de retour + webhook Connect arrivent tous deux ici -> UN seul remboursement et
        // UNE seule alerte. Déjà fait si : marqueur posé sur le RDV pour CE paiement, ou remboursement existant
        // chez Stripe pour ce payment_intent. Le remboursement porte en plus une clé d'idempotence Stripe.
        const _cpt = _compteA || null;
        const _marq = "montant_incoherent " + String(piId || "");
        if (piId && _rdv.refund_id && String(_rdv.refund_error || "").indexOf(_marq) >= 0) {
          return jsonResponse({ error: "Montant payé incohérent avec l'acompte : le paiement est remboursé.", rembourse: true, deja: true }, 409);
        }
        let _rbt = null, _dejaRbt = false;
        try {
          if (piId) {
            // 01/11 (contre-audit S2c, 5) : « déjà remboursé » seulement si la TOTALITÉ du paiement l'est
            const _fdI = await lxRemboursementsFaits(env, piId, _cpt, null);
            if (_fdI === null) return jsonResponse({ error: "Paiement reçu, vérification en cours.", paiement_recu: true, en_cours: true }, 503);
            if (_fdI.premier && _fdI.total >= session.amount_total) { _rbt = _fdI.premier; _dejaRbt = true; }
            else {
              const _idem = "lx_acompte_incoherent_" + piId;
              const _rf = _cpt
                ? await stripeAPI(env, "refunds", { payment_intent: piId, "metadata[rdv_id]": String(rdv_id), "metadata[motif]": "montant_incoherent" }, "POST", _cpt, _idem)
                : await stripeAPI(env, "refunds", { payment_intent: piId, reverse_transfer: "true", "metadata[rdv_id]": String(rdv_id), "metadata[motif]": "montant_incoherent" }, "POST", null, _idem);
              _rbt = (_rf && _rf.id) ? _rf.id : ((_rf && _rf.error && (_rf.error.message || _rf.error.code)) || "échec");
            }
          }
        } catch (_eRf) { _rbt = "exception " + (_eRf && _eRf.message); }
        const _rembOk = !!(_rbt && String(_rbt).startsWith("re_"));
        if (_rembOk) {
          // Trace sur le RDV (refund_id + marqueur du paiement). PAS de refunded_at / acompte_rembourse : l'acompte
          // n'a jamais été enregistré, l'application ne doit pas afficher « acompte remboursé ».
          try { await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/rdv_online?id=eq.${encodeURIComponent(rdv_id)}&acompte_paye=not.is.true`, { method: "PATCH", headers: _sbHeaders(env, { "Prefer": "return=minimal" }), body: JSON.stringify({ refund_id: _rbt, refund_error: (_marq + " : paiement remboursé en totalité (" + _rbt + ")").slice(0, 500) }) }); } catch (_) {}
        }
        if (!_dejaRbt) await reportWorkerError(env, "worker:acompte-finalize", new Error("Montant paye different de l'acompte : paiement rembourse"), { rdv_id, paye: session.amount_total, attendu: _attendu, payment_intent: piId, remboursement: _rbt }, "critical");
        if (!_rembOk) { const _sfC = await lxLireEtablissement(env, _rdv.salon_id); if (lxCaisseFormation(_sfC)) return await lxPaiementATraiter(env, _sfC, session, { type: "acompte", objet: _rdv.id, compte: _compteA }); } // 7.0.16
        return jsonResponse({ error: "Montant payé incohérent avec l'acompte : le paiement est remboursé.", rembourse: _rembOk }, 409);
      }
      // Statut decide par le salon (confirmation automatique ou non), pas par la page.
      try {
        const _c = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/site_config?select=confirmation_auto&salon_id=eq.${encodeURIComponent(_rdv.salon_id)}&limit=1`, { headers: _sbHeaders(env) });
        const _ca = _c.ok ? await _c.json() : [];
        if (Array.isArray(_ca) && _ca[0] && typeof _ca[0].confirmation_auto === "boolean") wantStatus = _ca[0].confirmation_auto ? "confirmed" : "pending";
      } catch (_e) {}
      // 2026-10-10 : acompte réglé APRÈS acceptation par le professionnel -> le RDV reste confirmé
      if (_rdv.status === "confirmed") wantStatus = "confirmed";
      // 2026-10-11 : RDV annulé / refusé / terminé entre-temps -> on n'y touche pas (paiement à rembourser)
      if (["cancelled", "refused", "done"].includes(String(_rdv.status || ""))) {
        // 01/11/2026 (audit global I6) : remboursement TOTAL immédiat (même schéma que le montant incohérent ci-dessus : l'acompte
        // n'est pas enregistré, donc aucun ticket « Acompte en ligne » ; idempotent par payment_intent ; page + webhook = 1 seul).
        const _cptI = _compteA || null;
        let _rbtI = null, _transI = false;
        try {
          if (piId) {
            // 01/11 (contre-audit S2b M-2) : déjà remboursé seulement si le TOTAL remboursé couvre tout le paiement
            const _exI = await lxRemboursementsFaits(env, piId, _cptI);
            if (_exI === null) { _transI = true; }
            else if (_exI.premier && _exI.total >= (Number(session.amount_total) || 0)) _rbtI = _exI.premier;
            else {
              const _rfI = _cptI
                ? await stripeAPI(env, "refunds", { payment_intent: piId, "metadata[rdv_id]": String(rdv_id), "metadata[motif]": "rdv_inactif" }, "POST", _cptI, lxIdemTranche("lx_acompte_inactif_" + piId))
                : await stripeAPI(env, "refunds", { payment_intent: piId, reverse_transfer: "true", "metadata[rdv_id]": String(rdv_id), "metadata[motif]": "rdv_inactif" }, "POST", null, lxIdemTranche("lx_acompte_inactif_" + piId));
              _rbtI = (_rfI && _rfI.id) ? _rfI.id : null;
              if (!_rbtI) {
                // 01/11 (contre-audit S2 I-2) : page + webhook simultanés -> l'autre appel a peut-être déjà remboursé : relire
                _transI = lxStripeErreurTransitoire(_rfI);
                await new Promise((ok) => setTimeout(ok, 1000));
                const _re = await lxRemboursementsFaits(env, piId, _cptI);
                if (_re && _re.premier && _re.total >= (Number(session.amount_total) || 0)) _rbtI = _re.premier;
              }
            }
          }
        } catch (_eI) { _rbtI = null; _transI = true; }
        // erreur passagère (clé en cours d'utilisation, panne Stripe) : RIEN n'est enregistré, l'appel sera rejoué (Stripe / page)
        if (!_rbtI && _transI) {
          // 01/11 (contre-audit S2b M-3) : encore en échec plus de 24 h après le paiement -> alerte CRITIQUE (Stripe arrête de rejouer à 3 jours)
          // 01/11 (contre-audit S2c, 7) : repli sur la date de la session Stripe (appel depuis la page / ancien mode)
          const _pSec = (opts && Number(opts.payeSec) > 0) ? Number(opts.payeSec) : (Number(session && session.created) > 0 ? Number(session.created) : 0);
          const _ageI = _pSec > 0 ? (Date.now() / 1000 - _pSec) : 0;
          if (_ageI > 86400) { try { await reportWorkerError(env, "worker:acompte-finalize", new Error("Acompte payé sur un RDV " + _rdv.status + " : remboursement automatique toujours impossible après 24 h — à rembourser dans Stripe"), { rdv_id, payment_intent: piId }, "critical"); } catch (_) {} }
          return jsonResponse({ error: "Vérification du paiement en cours, réessayez dans un instant.", en_cours: true }, 503);
        }
        if (_rbtI) {
          try { await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/rdv_online?id=eq.${encodeURIComponent(rdv_id)}&acompte_paye=not.is.true`, { method: "PATCH", headers: _sbHeaders(env, { "Prefer": "return=minimal" }), body: JSON.stringify({ refund_id: _rbtI, refund_error: "rdv_inactif " + String(piId || ""), stripe_account: _cptI }) }); } catch (_) {}
          // 01/11 (contre-audit S2) : RDV « terminé » (encaissé en caisse) ou absent -> alerte CRITIQUE : l'établissement doit vérifier
          // qu'il n'a pas déduit cet acompte à la main en caisse (sinon il perd ce montant)
          await reportWorkerError(env, "worker:acompte-finalize", new Error("Acompte payé sur un RDV " + _rdv.status + " : remboursé automatiquement" + (String(_rdv.status) === "done" ? " — RDV déjà encaissé : vérifier la caisse" : "")), { rdv_id, payment_intent: piId, remboursement: _rbtI }, String(_rdv.status) === "done" ? "critical" : "warning");
          return jsonResponse({ error: "Ce rendez-vous n'est plus actif : votre paiement a été remboursé.", rembourse: true }, 409);
        }
        // 28/12/2026 (7.0.16) : caisse en mode formation -> jamais enregistré, même dans ce cas (alerte ci-dessous)
        { const _sfI = await lxLireEtablissement(env, _rdv.salon_id); if (lxCaisseFormation(_sfI)) return await lxPaiementATraiter(env, _sfI, session, { type: "acompte", objet: _rdv.id, compte: _compteA }); }
        // remboursement impossible -> ancien comportement (acompte enregistré + alerte critique pour remboursement manuel)
        await reportWorkerError(env, "worker:acompte-finalize", new Error("Acompte payé sur un RDV " + _rdv.status + " : à rembourser (remboursement automatique impossible)"), { rdv_id, payment_intent: piId }, "critical");
        const _p = { acompte_paye: true, stripe_account: _compteA || null }; if (piId) { _p.payment_intent_id = piId; _p.stripe_payment_id = piId; }
        await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/rdv_online?id=eq.${encodeURIComponent(rdv_id)}`, { method: "PATCH", headers: _sbHeaders(env, { "Prefer": "return=minimal" }), body: JSON.stringify(_p) });
        return jsonResponse({ error: "Ce rendez-vous n'est plus actif : le paiement sera remboursé", a_rembourser: true }, 409);
      }
    }
    // 28/12/2026 (7.0.16) : caisse en mode formation -> rien n'est enregistré, alerte à l'administration
    // commencé en formation et déjà remboursé (à la main dans Stripe) -> jamais enregistré, donc aucun ticket, même caisse en service depuis
    {
      const _infA = { type: "acompte", objet: rdv_id, compte: _compteA };
      const _rdA = await lxPaiementRendu(env, session.metadata.salon_id, session, _compteA, _infA); if (_rdA) return _rdA;
      const _sfA = await lxLireEtablissement(env, session.metadata.salon_id);
      if (lxCaisseFormation(_sfA)) return await lxPaiementATraiter(env, _sfA, session, _infA);
    }
    const patch = { acompte_paye: true, status: wantStatus, stripe_account: _compteA || null };
    if (piId) { patch.payment_intent_id = piId; patch.stripe_payment_id = piId; }
    // 2026-10-28 (-3) : reprise de secours par le webhook (page fermée avant le retour) -> date de règlement = date de
    // l'évènement Stripe (acompte_paye_at n'est posé à now() par la base que s'il est vide). Jamais lue du corps public.
    if (opts && Number(opts.payeSec) > 0) patch.acompte_paye_at = new Date(Number(opts.payeSec) * 1000).toISOString();
    const upRes = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/rdv_online?id=eq.${encodeURIComponent(rdv_id)}`, {
      method: "PATCH", headers: _sbHeaders(env, { "Prefer": "return=minimal" }), body: JSON.stringify(patch)
    });
    if (!upRes.ok) { const t = await upRes.text(); return jsonResponse({ error: "Update rdv_online échoué: " + t }, 500); }
    return jsonResponse({ ok: true, payment_intent_id: piId });
  } catch (e) {
    { try { await reportWorkerError(env, "worker:api", e, { route: 'acompte-finalize error' }, "error"); } catch (_) {} return jsonResponse({ error: "Erreur interne, réessayez dans un instant." }, 500); }
  }
}

// ============================================================
// FIX 2026-05-23 : REMBOURSEMENT ACOMPTE AUTOMATIQUE
// ------------------------------------------------------------
// Rembourse l'acompte payé via Stripe Connect (destination charge).
// reverse_transfer:true → l'argent est repris sur le solde du salon puis
// remboursé au client. Idempotent (ne rembourse jamais 2x).
// Politique : site_config.politique_annulation (délai) + remboursement_annulation.
// ============================================================
// 2026-10-14 : lecture UNIQUE de la politique d'annulation (même règle que compte.html / site.html).
// -1 = « jamais » (annulation en ligne désactivée), 0 = aucun délai, sinon heures (« N h » ou « N j » -> N*24).
function lxPolitiqueHeures(raw) {
  const s = String(raw == null || raw === "" ? "48h" : raw).trim().toLowerCase();
  if (s === "jamais" || s === "non" || s === "no" || s === "never") return -1;
  if (s === "0" || s === "0h" || s === "aucun" || s === "aucun délai" || s === "aucun delai") return 0;
  const m = s.match(/(\d+)/);
  if (!m) return 48;
  const n = parseInt(m[1], 10);
  if (/\d\s*(j|jour|jours|d|day|days)\b/.test(s)) return n * 24;
  return n;
}
// 2026-10-14 : heure « murale » de Paris (date YYYY-MM-DD + HH:MM[:SS]) -> vrai instant UTC (gère l'heure d'été).
// Avant : new Date(`${date}T${heure}`) dans le worker = heure UTC -> 1 à 2 h d'écart sur les délais.
function lxParisVersDate(dateStr, heureStr) {
  const dm = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(dateStr || ""));
  if (!dm) return new Date(NaN);
  const hm = /^(\d{1,2}):(\d{2})(?::(\d{2}))?/.exec(String(heureStr || "00:00"));
  const y = +dm[1], mo = +dm[2], d = +dm[3], h = hm ? +hm[1] : 0, mi = hm ? +hm[2] : 0, se = hm && hm[3] ? +hm[3] : 0;
  const mur = Date.UTC(y, mo - 1, d, h, mi, se);
  const decalage = (t) => {
    try {
      const p = {};
      for (const x of new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Paris", hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }).formatToParts(new Date(t))) p[x.type] = x.value;
      return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute, +p.second) - t;
    } catch (_) { return 3600000; }
  };
  let t = mur - decalage(mur);
  t = mur - decalage(t); // 2e passe : changement d'heure entre les deux estimations
  return new Date(t);
}
// 2026-10-14 : date du jour à Paris (YYYY-MM-DD).
// 26/12/2026 (n° 50) : début d'un mois (AAAA-MM) à l'heure de Paris, en secondes
function lxDebutMoisParis(mois) { return Math.floor(lxParisVersDate(mois + "-01", "00:00").getTime() / 1000); }
function lxParisAujourdhui(d) {
  try { return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit" }).format(d || new Date()); }
  catch (_) { return (d || new Date()).toISOString().slice(0, 10); }
}
// 2026-10-14 : contrôle serveur du délai d'annulation par le client (miroir de compte.html canCancel).
// Retourne null si l'annulation est permise, sinon le message d'erreur (409).
// 03/11/2026 (audit D I1) : droit de rétractation (art. L221-18 et s., CGU art. 8) — réservation faite il y a moins de
// 14 jours (calendaires) et prestation pas encore commencée -> annulation toujours possible et acompte remboursé en totalité.
function lxDansRetractation(rdv, quand) {
  try {
    if (!rdv || !rdv.created_at) return false;
    const t = quand ? new Date(quand).getTime() : Date.now();
    const cree = new Date(rdv.created_at).getTime();
    if (!isFinite(cree) || !(t - cree >= 0 && t - cree < 14 * 24 * 3600 * 1000)) return false;
    if (!rdv.date_rdv) return true;
    const debut = lxParisVersDate(rdv.date_rdv, rdv.heure_rdv || "00:00").getTime();
    return isFinite(debut) && t < debut;
  } catch (_) { return false; }
}
async function lxControleAnnulationClient(env, rdv) {
  if (lxDansRetractation(rdv)) return null; // 03/11/2026 (audit D I1) : rétractation -> annulation toujours permise
  let policyHours = 48;
  try {
    const r = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/site_config?select=politique_annulation&salon_id=eq.${encodeURIComponent(rdv.salon_id)}&limit=1`, { headers: _sbHeaders(env) });
    const rows = r.ok ? await r.json() : [];
    policyHours = lxPolitiqueHeures(Array.isArray(rows) && rows[0] ? rows[0].politique_annulation : null);
  } catch (_) {}
  if (policyHours === -1) return "Ce rendez-vous ne peut pas être annulé en ligne : contactez l'établissement.";
  if (policyHours === 0) return null;
  if (!rdv.date_rdv) return null;
  const debut = lxParisVersDate(rdv.date_rdv, rdv.heure_rdv || "09:00");
  const hoursBefore = (debut.getTime() - Date.now()) / 3600000;
  if (isFinite(hoursBefore) && hoursBefore < policyHours) return `Ce rendez-vous ne peut plus être annulé en ligne (moins de ${policyHours}h avant) : contactez l'établissement.`;
  return null;
}
async function attemptAcompteRefund(env, rdv) {
  try {
    if (!rdv) return { refunded: false, error: "rdv manquant" };
    if (rdv.acompte_rembourse === true) return { refunded: false, skipped: "déjà remboursé" };
    if (rdv.acompte_paye !== true) return { refunded: false, skipped: "acompte non payé" };
    const montant = Number(rdv.acompte_montant) || 0;
    if (montant <= 0) return { refunded: false, skipped: "montant nul" };
    // 2026-10-14 audit : un RDV REFUSÉ par l'établissement (ou refusé pendant le paiement) dont l'acompte a été payé est
    // remboursé comme une annulation par l'établissement (toujours en totalité, sans politique d'annulation).
    const _refuse = rdv.status === "refused";
    if (rdv.status !== "cancelled" && !_refuse) return { refunded: false, skipped: "non annulé" };

    // 2026-10-10 : client absent (choix du salon dans le planning) -> acompte conservé.
    if (rdv.retenue_at || rdv.retenue_tk_num) return { refunded: false, skipped: "acompte déjà conservé (enregistré en caisse)" };
    if (rdv.cancelled_by === "no_show") return { refunded: false, skipped: "client absent : acompte conservé", conserve: true };
    // 2026-10-10 : annulation PAR LE SALON (à partir de cette version) -> acompte TOUJOURS remboursé ; la politique
    // d'annulation et son délai ne s'appliquent qu'aux annulations du client (et aux annulations antérieures).
    const _parSalon = _refuse || (rdv.cancelled_by === "salon" && rdv.cancelled_at && String(rdv.cancelled_at) >= "2026-10-10T21:30:00");
    // 03/11/2026 (audit D I1) : annulation par le client pendant son délai de rétractation -> remboursement intégral
    const _retract = !_parSalon && rdv.cancelled_by === "client" && lxDansRetractation(rdv, rdv.cancelled_at || null);
    if (!_parSalon && !_retract) {
      // 1) Politique d'annulation du salon (site_config — SINGULIER)
      let policyHours = 48, remboursementOn = true, pctPartiel = 0;
      try {
        const cfgRes = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/site_config?select=politique_annulation,remboursement_annulation,remboursement_partiel_pct&salon_id=eq.${encodeURIComponent(rdv.salon_id)}&limit=1`, { headers: _sbHeaders(env) });
        if (cfgRes.ok) {
          const rows = await cfgRes.json();
          if (Array.isArray(rows) && rows[0]) {
            remboursementOn = rows[0].remboursement_annulation !== false;
            pctPartiel = Math.max(0, Math.min(100, parseInt(rows[0].remboursement_partiel_pct, 10) || 0));
            // 2026-10-14 : « jamais » = -1 (avant : lu comme 48h)
            policyHours = lxPolitiqueHeures(rows[0].politique_annulation);
          }
        }
      } catch (_) {}
      // 2026-10-13 : remboursement partiel automatique (pourcentage choisi par l'établissement) quand l'acompte serait conservé
      const _partiel = async (raison) => {
        const deja = Number(rdv.acompte_rembourse_montant) || 0;
        const cents = Math.floor(Math.round(montant * 100) * pctPartiel / 100) - Math.round(deja * 100);
        if (!(pctPartiel > 0) || !(cents > 0)) return { refunded: false, skipped: raison, conserve: true };
        const rf = await lxRembourserAcompteStripe(env, rdv, cents);
        if (!rf.ok) return { refunded: false, error: rf.error, payment_intent: rf.payment_intent };
        if (Math.round(deja * 100) + cents >= Math.round(montant * 100)) return { refunded: true, refund_id: rf.refund_id, payment_intent: rf.payment_intent, status: rf.status };
        return { refunded: true, partial: true, montant_rembourse: Math.round(deja * 100 + cents) / 100, refund_id: rf.refund_id, payment_intent: rf.payment_intent, status: rf.status, conserve: true };
      };
      if (!remboursementOn) return await _partiel("remboursement désactivé par le salon");

      // 2026-10-14 : annulation en ligne interdite par l'établissement -> acompte non remboursé automatiquement
      // (règle -1 réservée aux annulations par le CLIENT ; anciens cas salon/système : ancienne lecture 48 h)
      if (policyHours === -1 && rdv.cancelled_by === "client") return await _partiel("annulation en ligne désactivée par l'établissement");
      if (policyHours === -1) policyHours = 48;
      // 2) Délai : annulation au moins policyHours avant le RDV
      try {
        if (rdv.date_rdv && rdv.heure_rdv) {
          const rdvStart = lxParisVersDate(rdv.date_rdv, rdv.heure_rdv); // 2026-10-14 : heure de Paris
          const cancelTime = rdv.cancelled_at ? new Date(rdv.cancelled_at) : new Date();
          const hoursBefore = (rdvStart.getTime() - cancelTime.getTime()) / 3600000;
          if (isFinite(hoursBefore) && hoursBefore < policyHours) {
            return await _partiel(`hors délai (${Math.round(hoursBefore)}h < ${policyHours}h)`);
          }
        }
      } catch (_) {}
    }

    // 3) Remboursement du reste (déduction faite d'un éventuel remboursement partiel déjà fait)
    const _deja = Math.round((Number(rdv.acompte_rembourse_montant) || 0) * 100);
    if (_deja > 0) {
      const rf = await lxRembourserAcompteStripe(env, rdv, Math.round(montant * 100) - _deja);
      if (!rf.ok) return { refunded: false, error: rf.error, payment_intent: rf.payment_intent };
      return { refunded: true, refund_id: rf.refund_id, payment_intent: rf.payment_intent, status: rf.status };
    }
    // 2026-10-09 : paiement direct sur le compte du salon -> remboursement sur ce compte, sans reverse_transfer
    if (rdv.stripe_account && rdv.payment_intent_id) {
      // 01/11 (contre-audit S2 I-3) : déjà remboursé chez Stripe (reprise après un échec d'écriture en base) -> on le reprend
      const _fdT = await lxRemboursementsFaits(env, rdv.payment_intent_id, rdv.stripe_account);
      if (_fdT && _fdT.premier && _fdT.total >= Math.round(montant * 100)) return { refunded: true, refund_id: _fdT.premier, payment_intent: rdv.payment_intent_id, status: _fdT.statut };
      const rfd = await stripeAPI(env, "refunds", { payment_intent: rdv.payment_intent_id, "metadata[rdv_id]": String(rdv.id || ""), "metadata[salon_id]": String(rdv.salon_id || "") }, "POST", rdv.stripe_account, lxIdemTranche(`lx_rbt_total_${String(rdv.id || "")}_${rdv.payment_intent_id}`));
      if (!rfd || rfd.error || !rfd.id) return { refunded: false, error: (rfd && rfd.error && rfd.error.message) || "échec refund Stripe", payment_intent: rdv.payment_intent_id };
      return { refunded: true, refund_id: rfd.id, payment_intent: rdv.payment_intent_id, status: rfd.status };
    }
    let piId = rdv.payment_intent_id || null;
    if (!piId && rdv.stripe_payment_id && String(rdv.stripe_payment_id).startsWith("pi_")) piId = rdv.stripe_payment_id;
    if (!piId) piId = await findAcompteChargePI(env, rdv, montant);
    if (!piId) return { refunded: false, error: "payment_intent introuvable (aucune correspondance unique côté Stripe)" };

    // 4) Remboursement Stripe (destination charge → reverse_transfer)
    const _fdD = await lxRemboursementsFaits(env, piId, null);
    if (_fdD && _fdD.premier && _fdD.total >= Math.round(montant * 100)) return { refunded: true, refund_id: _fdD.premier, payment_intent: piId, status: _fdD.statut };
    const refund = await stripeAPI(env, "refunds", {
      payment_intent: piId,
      reverse_transfer: "true",
      "metadata[rdv_id]": String(rdv.id || ""),
      "metadata[salon_id]": String(rdv.salon_id || "")
    }, "POST", null, lxIdemTranche(`lx_rbt_total_${String(rdv.id || "")}_${piId}`));
    if (!refund || refund.error || !refund.id) {
      const e = refund && refund.error;
      const msg = (e && (e.message || e)) || "échec refund Stripe";
      return { refunded: false, error: typeof msg === "string" ? msg : JSON.stringify(msg), payment_intent: piId };
    }
    return { refunded: true, refund_id: refund.id, payment_intent: piId, status: refund.status };
  } catch (e) {
    return { refunded: false, error: e.message || "exception refund" };
  }
}

// 2026-10-13 : l'établissement rembourse TOUT ou PARTIE d'un acompte payé en ligne (au cas par cas : % ou montant).
// Route salon (propriétaire vérifié par LX_ROUTES_SALON). ANCIEN MODÈLE (acompte_modele NULL) : la partie conservée est
// enregistrée en caisse par l'application (ticket scellé « Acompte conservé », montant = acompte - remboursé) ; interdit si ce
// ticket existe déjà (passer par un avoir). NOUVEAU MODÈLE 2026-10-14 (acompte_modele='ticket') : la recette est déjà scellée
// (ticket d'acompte au paiement) ; chaque entrée ajoutée à `remboursements` ({at, montant, refund_id, par}) devient UN ticket
// négatif « Remboursement acompte en ligne » créé par l'application (clé = refund_id, posée une seule fois : champ tk) ;
// retenue_tk_num / retenue_claim_at ne sont jamais posés pour ces acomptes (la règle 409 ci-dessous ne les concerne pas).
// INVARIANT : toute entrée de `remboursements` porte at + montant + refund_id (clé de ticketage) — ne pas en ajouter sans refund_id.
async function handleAcompteRembourser(request, env) {
  try {
    const b = await request.json().catch(() => ({}));
    const sid = String(b.salon_id || ""), rid = String(b.rdv_id || "");
    if (!/^[0-9a-f-]{36}$/i.test(sid) || !/^[0-9a-f-]{36}$/i.test(rid)) return jsonResponse({ error: "paramètres invalides" }, 400);
    const H = _sbHeaders(env), base = `${CONFIG.SUPABASE_URL}/rest/v1`;
    const sel0 = "id,salon_id,status,cancelled_by,acompte_paye,acompte_montant,acompte_rembourse,acompte_rembourse_montant,retenue_at,retenue_tk_num,retenue_claim_at,payment_intent_id,stripe_payment_id,stripe_account,created_at,client_email,client_luxyra_id,date_rdv,heure_rdv,refund_attempted_at,remboursements";
    // 2026-10-14 (2e revue) : acompte_modele lu si la colonne existe (script SQL appliqué) ; sinon relecture sans (ancien modèle partout)
    let rows = await (await fetch(`${base}/rdv_online?id=eq.${rid}&salon_id=eq.${sid}&select=${sel0},acompte_modele`, { headers: H })).json();
    if (!Array.isArray(rows)) rows = await (await fetch(`${base}/rdv_online?id=eq.${rid}&salon_id=eq.${sid}&select=${sel0}`, { headers: H })).json();
    const rdv = Array.isArray(rows) && rows[0];
    if (!rdv) return jsonResponse({ error: "Rendez-vous introuvable" }, 404);
    const acompte = Math.round((Number(rdv.acompte_montant) || 0) * 100);
    const deja = Math.round((Number(rdv.acompte_rembourse_montant) || 0) * 100);
    if (rdv.acompte_paye !== true || !(acompte > 0)) return jsonResponse({ error: "Aucun acompte payé en ligne sur ce rendez-vous" }, 400);
    if (rdv.acompte_rembourse === true || deja >= acompte) return jsonResponse({ error: "L'acompte est déjà entièrement remboursé" }, 400);
    if (rdv.retenue_tk_num || rdv.retenue_claim_at) return jsonResponse({ error: "La partie conservée est déjà enregistrée en caisse : un remboursement passe maintenant par un avoir en caisse." }, 409);
    const noShow = b.no_show === true;
    // 2026-10-14 (2e revue) : TROP-PERÇU (nouveau modèle uniquement) — l'acompte scellé dépasse le total du ticket final : la caisse
    // rembourse la différence AVANT d'encaisser. RDV encore à venir / en cours (pending / confirmed : ni annulé, ni encaissé) ;
    // statut et retenue_at inchangés ; l'entrée remboursements porte par:"trop_percu" (ticket négatif créé par l'application).
    const tropPercu = b.trop_percu === true;
    if (tropPercu) {
      if (rdv.acompte_modele !== "ticket") return jsonResponse({ error: "Trop-perçu : réservé aux acomptes enregistrés en caisse dès le paiement (nouveau modèle)." }, 400);
      if (!["confirmed", "pending"].includes(rdv.status)) return jsonResponse({ error: "Trop-perçu : le rendez-vous doit être à venir (ni annulé, ni encaissé)." }, 400);
    } else {
      if (!(rdv.status === "cancelled" || (noShow && ["confirmed", "pending"].includes(rdv.status)))) return jsonResponse({ error: "Rendez-vous non annulé" }, 400);
      // annulé par l'établissement (ou dans les délais) : l'acompte est remboursé EN ENTIER automatiquement, pas de partiel
      if (rdv.status === "cancelled" && (rdv.cancelled_by === "salon" || !rdv.retenue_at)) return jsonResponse({ error: "Cet acompte est remboursé en entier automatiquement (annulation par l'établissement ou dans les délais)." }, 400);
    }
    const cents = Math.round(Number(b.montant) * 100);
    if (!(cents > 0) || cents > acompte - deja) return jsonResponse({ error: `Montant invalide (maximum ${((acompte - deja) / 100).toFixed(2).replace(".", ",")} €)` }, 400);
    // verrou anti double-clic : une seule demande à la fois pour ce rendez-vous
    const lock = await fetch(`${base}/rdv_online?id=eq.${rid}&acompte_rembourse_montant=eq.${deja / 100}&retenue_claim_at=is.null&retenue_tk_num=is.null&or=(refund_attempted_at.is.null,refund_attempted_at.lt.${encodeURIComponent(new Date(Date.now() - 60e3).toISOString())})`, {
      method: "PATCH", headers: { ...H, "Content-Type": "application/json", Prefer: "return=representation" }, body: JSON.stringify({ refund_attempted_at: new Date().toISOString() }) });
    const lk = await lock.json().catch(() => []);
    if (!Array.isArray(lk) || !lk.length) return jsonResponse({ error: "Un remboursement est déjà en cours pour ce rendez-vous" }, 409);
    const rf = await lxRembourserAcompteStripe(env, rdv, cents);
    if (!rf.ok) {
      await fetch(`${base}/rdv_online?id=eq.${rid}`, { method: "PATCH", headers: { ...H, "Content-Type": "application/json" }, body: JSON.stringify({ refund_error: String(rf.error || "").slice(0, 500) }) });
      return jsonResponse({ error: "Stripe : " + (rf.error || "remboursement refusé") }, 502);
    }
    const nowIso = new Date().toISOString(), total = deja + cents, complet = total >= acompte;
    const patch = { acompte_rembourse_montant: total / 100, refund_id: rf.refund_id, refunded_at: nowIso, refund_error: null,
      remboursements: (Array.isArray(rdv.remboursements) ? rdv.remboursements : []).concat([{ at: nowIso, montant: cents / 100, refund_id: rf.refund_id, par: tropPercu ? "trop_percu" : "etablissement" }]) };
    if (rf.payment_intent && !rdv.payment_intent_id) patch.payment_intent_id = rf.payment_intent;
    if (tropPercu) {
      // trop-perçu : ni statut, ni retenue_at (le RDV reste à encaisser ; la part conservée = total du ticket est déduite au ticket final)
      if (complet) patch.acompte_rembourse = true;
    } else {
      if (complet) patch.acompte_rembourse = true; else if (!rdv.retenue_at) patch.retenue_at = nowIso;
      if (noShow && rdv.status !== "cancelled") Object.assign(patch, { status: "cancelled", cancelled_by: "no_show", cancel_reason: "Client absent (no-show)", cancelled_at: nowIso });
    }
    const _fin = await fetch(`${base}/rdv_online?id=eq.${rid}`, { method: "PATCH", headers: { ...H, "Content-Type": "application/json" }, body: JSON.stringify(patch) });
    if (!_fin.ok) {
      try { await reportWorkerError(env, "acompte:remboursement_partiel", new Error("Remboursement Stripe fait mais base non mise à jour : " + (await _fin.text()).slice(0, 300)), { rdv_id: rid, refund_id: rf.refund_id, cents }, "critical"); } catch (_) {}
      return jsonResponse({ error: "Remboursement effectué chez Stripe (" + rf.refund_id + ") mais non enregistré : ne recommencez pas, prévenez le support." }, 500);
    }
    if (rdv.client_luxyra_id) {
      const eur = (cents / 100).toFixed(2).replace(".", ",");
      await fetch(`${base}/rpc/lx_notifier_client`, { method: "POST", headers: { ...H, "Content-Type": "application/json" }, body: JSON.stringify({ p_client: rdv.client_luxyra_id, p_type: "remboursement", p_titre: "💶 Remboursement de " + eur + " €", p_texte: "L'établissement vous rembourse " + eur + " € sur l'acompte de votre rendez-vous du " + String(rdv.date_rdv).split("-").reverse().join("/") + ". Délai bancaire de quelques jours.", p_url: "https://luxyra.fr/compte.html?tab=rdv" }) }).catch(() => {});
    }
    return jsonResponse({ ok: true, rembourse: total / 100, conserve: (acompte - total) / 100, complet });
  } catch (e) { return jsonResponse({ error: "Erreur remboursement" }, 500); }
}
// 2026-10-13 : remboursement Stripe d'une partie (ou du reste) d'un acompte de RDV. cents = montant en centimes.
async function lxRembourserAcompteStripe(env, rdv, cents) {
  try {
    cents = Math.round(Number(cents) || 0);
    if (!(cents > 0)) return { ok: false, error: "montant nul" };
    const meta = { "metadata[rdv_id]": String(rdv.id || ""), "metadata[salon_id]": String(rdv.salon_id || "") };
    // 01/11/2026 (audit global I5) : clé d'idempotence = RDV + déjà remboursé (en base) + montant -> un second clic ou une reprise
    // après un échec d'écriture en base renvoie le MÊME remboursement, jamais un deuxième.
    const _dejaBase = Math.round((Number(rdv.acompte_rembourse_montant) || 0) * 100);
    const _idemR = lxIdemTranche(`lx_rbt_${String(rdv.id || "")}_${_dejaBase}_${cents}`);
    // 01/11 (contre-audit S2 I-3) : Stripe a déjà remboursé PLUS que ce que la base connaît (écriture en base échouée après le
    // remboursement) -> on reprend ce remboursement au lieu d'en créer un second (la tranche de 10 min ne protège plus au-delà)
    const _piPre = rdv.payment_intent_id || ((rdv.stripe_payment_id && String(rdv.stripe_payment_id).startsWith("pi_")) ? rdv.stripe_payment_id : null);
    if (_piPre) {
      const _fdP = await lxRemboursementsFaits(env, _piPre, (rdv.stripe_account && rdv.payment_intent_id) ? rdv.stripe_account : null, rdv.id);
      // 01/11 (contre-audit S2b I-2) : relecture impossible -> on ne crée rien (sinon double remboursement possible après une tranche)
      if (_fdP === null) return { ok: false, error: "Vérification Stripe impossible, réessayez dans un instant", payment_intent: _piPre };
      // 01/11 (contre-audit S2c, 4) : reprise SEULEMENT si l'écart Stripe/base est exactement ce montant ; un autre écart = incohérence
      if (_fdP.premier && _fdP.total - _dejaBase === cents) return { ok: true, refund_id: _fdP.premier, payment_intent: _piPre, status: _fdP.statut, repris: true };
      if (_fdP.total > _dejaBase) {
        try { await reportWorkerError(env, "worker:acompte-remboursement", new Error("Remboursements Stripe non enregistrés en base : écart différent du montant demandé, rien de créé"), { rdv_id: rdv.id, stripe_cents: _fdP.total, base_cents: _dejaBase, demande_cents: cents }, "critical"); } catch (_) {}
        return { ok: false, error: "Un remboursement Stripe n'est pas encore enregistré : vérifiez l'acompte avant d'en refaire un", payment_intent: _piPre };
      }
    }
    if (rdv.stripe_account && rdv.payment_intent_id) {
      const rf = await stripeAPI(env, "refunds", { payment_intent: rdv.payment_intent_id, amount: String(cents), ...meta }, "POST", rdv.stripe_account, _idemR);
      if (!rf || rf.error || !rf.id) return { ok: false, error: (rf && rf.error && rf.error.message) || "échec refund Stripe", payment_intent: rdv.payment_intent_id };
      return { ok: true, refund_id: rf.id, payment_intent: rdv.payment_intent_id, status: rf.status };
    }
    let piId = rdv.payment_intent_id || null;
    if (!piId && rdv.stripe_payment_id && String(rdv.stripe_payment_id).startsWith("pi_")) piId = rdv.stripe_payment_id;
    if (!piId) piId = await findAcompteChargePI(env, rdv, Number(rdv.acompte_montant) || 0);
    if (!piId) return { ok: false, error: "payment_intent introuvable" };
    const rf = await stripeAPI(env, "refunds", { payment_intent: piId, amount: String(cents), reverse_transfer: "true", ...meta }, "POST", null, _idemR);
    if (!rf || rf.error || !rf.id) return { ok: false, error: (rf && rf.error && (rf.error.message || rf.error)) || "échec refund Stripe", payment_intent: piId };
    return { ok: true, refund_id: rf.id, payment_intent: piId, status: rf.status };
  } catch (e) { return { ok: false, error: e.message || "exception refund" }; }
}

// Recherche un charge Stripe correspondant à l'acompte (cas legacy : PI non
// stocké). Match strict montant + devise + destination Connect + email +
// fenêtre temporelle. Retourne le PI seulement si UNE seule correspondance.
async function findAcompteChargePI(env, rdv, montant) {
  try {
    const salon = await supabaseGet(env, rdv.salon_id);
    const dest = salon?.stripe_connect_id || null;
    if (!dest) return null;
    const amountCents = Math.round(montant * 100);
    const base = rdv.created_at ? Math.floor(new Date(rdv.created_at).getTime() / 1000) : Math.floor(Date.now() / 1000);
    const gte = base - 1800;       // 30 min avant la création du RDV
    const lte = base + 6 * 3600;   // 6 h après
    const email = String(rdv.client_email || "").trim().toLowerCase();
    // 2026-10-14 : sans email client, aucune correspondance sûre -> on ne rembourse jamais « au hasard »
    if (!email) return null;
    const list = await stripeAPI(env, `charges?limit=100&created[gte]=${gte}&created[lte]=${lte}`, null, "GET");
    if (!list || !Array.isArray(list.data)) return null;
    const matches = list.data.filter(c =>
      c && c.paid === true && c.refunded === false && c.status === "succeeded" &&
      c.currency === "eur" && c.amount === amountCents &&
      ((c.transfer_data && c.transfer_data.destination === dest) || c.destination === dest) &&
      (
        (c.billing_details && c.billing_details.email && c.billing_details.email.trim().toLowerCase() === email) ||
        (c.receipt_email && c.receipt_email.trim().toLowerCase() === email)
      )
    );
    if (matches.length === 1 && matches[0].payment_intent) return matches[0].payment_intent;
    return null;
  } catch (_) { return null; }
}

// Tente le remboursement et enregistre le résultat dans rdv_online (idempotent).
// 2026-10-08 : annulation par le client d'un RDV garanti par empreinte.
// Dans le délai de la politique d'annulation -> empreinte libérée tout de suite (sinon les fonds
// restaient bloqués jusqu'à 7 jours). Hors délai -> on la laisse : le salon décide (bouton
// « Capturer » ou « Libérer » dans le planning), sinon Stripe la libère seul après 7 jours.
async function releaseEmpreinteOnCancel(env, rdv) {
  if (!rdv || rdv.empreinte_status !== "held" || !rdv.payment_intent_id) return { skipped: "pas d'empreinte active" };
  // 03/11/2026 (audit D I1) : rétractation du client -> l'empreinte est toujours libérée
  const _retractE = rdv.cancelled_by === "client" && lxDansRetractation(rdv, rdv.cancelled_at || null);
  let policyHours = 48;
  try {
    const cfgRes = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/site_config?select=politique_annulation&salon_id=eq.${encodeURIComponent(rdv.salon_id)}&limit=1`, { headers: _sbHeaders(env) });
    const rows = cfgRes.ok ? await cfgRes.json() : [];
    policyHours = lxPolitiqueHeures(rows && rows[0] ? rows[0].politique_annulation : null); // 2026-10-14 : helper unique
  } catch (_) {}
  // 2026-10-14 : « jamais » -> pas de libération automatique, l'établissement décide
  if (policyHours === -1 && !_retractE) return { skipped: "annulation en ligne désactivée : décision du salon" };
  const rdvStart = lxParisVersDate(rdv.date_rdv, rdv.heure_rdv); // 2026-10-14 : heure de Paris
  const hoursBefore = (rdvStart.getTime() - Date.now()) / 3600000;
  if (!_retractE && isFinite(hoursBefore) && hoursBefore < policyHours) return { skipped: `hors délai (${Math.round(hoursBefore)}h < ${policyHours}h) : décision du salon` };
  const _hE = { Authorization: `Bearer ${env.STRIPE_SECRET_KEY}`, "Content-Type": "application/x-www-form-urlencoded" };
  if (rdv.stripe_account) _hE["Stripe-Account"] = rdv.stripe_account;  // charge directe sur le compte du salon
  const res = await fetch(`https://api.stripe.com/v1/payment_intents/${encodeURIComponent(rdv.payment_intent_id)}/cancel`, {
    method: "POST", headers: _hE, body: "cancellation_reason=requested_by_customer"
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok && !/canceled/i.test(String(data?.error?.message || ""))) {
    try { await reportWorkerError(env, "empreinte:release_on_cancel", new Error(data?.error?.message || ("HTTP " + res.status)), { rdv_id: rdv.id }, "error"); } catch (_) {}
    return { error: data?.error?.message || "échec libération" };
  }
  await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/rdv_online?id=eq.${encodeURIComponent(rdv.id)}`, {
    method: "PATCH", headers: _sbHeaders(env, { "Prefer": "return=minimal" }),
    body: JSON.stringify({ empreinte_status: "released", empreinte_released_at: new Date().toISOString(), empreinte_capture_reason: "annulation_dans_les_delais" })
  });
  return { released: true };
}

// 2026-10-14 (NF525 acompte en ligne) : chaque entrée ajoutée à `remboursements` (partiel « politique » ou total « automatique ») est
// ticketée en caisse par l'application pour les acomptes du nouveau modèle (ticket négatif par entrée, clé = refund_id).
async function refundAndRecord(env, rdv) {
  const r = await attemptAcompteRefund(env, rdv);
  const nowIso = new Date().toISOString();
  const patch = { refund_attempted_at: nowIso };
  const _hist = Array.isArray(rdv.remboursements) ? rdv.remboursements : [];
  const _deja = Number(rdv.acompte_rembourse_montant) || 0;
  if (r.refunded && r.partial) {
    // 2026-10-13 : remboursement PARTIEL -> le reste est conservé (ticket scellé pour la partie conservée)
    patch.remboursements = _hist.concat([{ at: nowIso, montant: Math.round((r.montant_rembourse - _deja) * 100) / 100, refund_id: r.refund_id, par: "politique" }]);
    patch.acompte_rembourse_montant = r.montant_rembourse;
    patch.refund_id = r.refund_id;
    patch.refunded_at = nowIso;
    patch.refund_error = null;
    if (!rdv.retenue_at) patch.retenue_at = nowIso;
    if (r.payment_intent && !rdv.payment_intent_id) patch.payment_intent_id = r.payment_intent;
  } else if (r.refunded) {
    patch.remboursements = _hist.concat([{ at: nowIso, montant: Math.round(((Number(rdv.acompte_montant) || 0) - _deja) * 100) / 100, refund_id: r.refund_id, par: (rdv.cancelled_by === "client" && lxDansRetractation(rdv, rdv.cancelled_at || null)) ? "retractation" : "automatique" }]);
    patch.acompte_rembourse = true;
    patch.acompte_rembourse_montant = Number(rdv.acompte_montant) || 0;
    patch.refund_id = r.refund_id;
    patch.refunded_at = nowIso;
    patch.refund_error = null;
    if (r.payment_intent && !rdv.payment_intent_id) patch.payment_intent_id = r.payment_intent;
  } else if (r.error) {
    patch.refund_error = String(r.error).slice(0, 500);
  } else if (r.skipped) {
    patch.refund_error = "skip: " + r.skipped;
    // 2026-10-11 : décision DÉFINITIVE « acompte conservé » -> l'app l'enregistre en caisse (ticket scellé)
    // et le cron ne reviendra plus dessus.
    if (r.conserve && !rdv.retenue_at) patch.retenue_at = nowIso;
  }
  try {
    const _p = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/rdv_online?id=eq.${encodeURIComponent(rdv.id)}`, {
      method: "PATCH", headers: _sbHeaders(env, { "Prefer": "return=minimal" }), body: JSON.stringify(patch)
    });
    if (!_p.ok && r.refunded) { try { await reportWorkerError(env, "refund:enregistrement", new Error("Remboursement fait mais base non mise à jour : " + (await _p.text()).slice(0, 300)), { rdv_id: rdv.id, refund_id: r.refund_id }, "critical"); } catch (_) {} }
  } catch (_) {}
  if (r.error) {
    try { await reportWorkerError(env, "refund:acompte", new Error(r.error), { rdv_id: rdv.id, salon_id: rdv.salon_id }, "error"); } catch (_) {}
  }
  return r;
}

// Cron : rembourse les RDV annulés avec acompte payé non remboursés (filet de
// sécurité + rattrapage des annulations passées). Idempotent.
async function runRefundReconcileJob(env) {
  const since = new Date(Date.now() - 30 * 24 * 3600 * 1000).toISOString();
  const sel = "id,salon_id,status,acompte_paye,acompte_montant,acompte_rembourse,payment_intent_id,stripe_payment_id,stripe_account,date_rdv,heure_rdv,created_at,cancelled_at,cancelled_by,client_email,refund_error,retenue_at,acompte_rembourse_montant,remboursements";
  // 2026-10-14 audit : + RDV REFUSÉS (par l'établissement, ou pendant le paiement) dont l'acompte a été payé : avant, seuls les
  // RDV « cancelled » étaient remboursés -> un acompte payé sur un RDV refusé recevait son ticket scellé mais jamais de
  // remboursement. Un refusé n'a pas de cancelled_at : fenêtre sur la date de paiement (ou de création).
  const _or = `(and(status.eq.cancelled,cancelled_at.gte.${since}),and(status.eq.refused,or(acompte_paye_at.gte.${since},created_at.gte.${since})))`;
  const q = `${CONFIG.SUPABASE_URL}/rest/v1/rdv_online?select=${sel}&or=${encodeURIComponent(_or)}&acompte_paye=eq.true&acompte_rembourse=eq.false&acompte_montant=gt.0&retenue_at=is.null&limit=50`;
  const res = await fetch(q, { headers: _sbHeaders(env) });
  if (!res.ok) return { ok: false, error: await res.text() };
  const rows = await res.json();
  let refunded = 0, skipped = 0, failed = 0;
  for (const rdv of (Array.isArray(rows) ? rows : [])) {
    const r = await refundAndRecord(env, rdv);
    if (r.refunded) refunded++; else if (r.error) failed++; else skipped++;
  }
  return { ok: true, scanned: Array.isArray(rows) ? rows.length : 0, refunded, skipped, failed };
}

// PATCH d'un RDV (modification, ack, annulation contrôlées par session)
async function handleClientRdvUpdate(request, env) {
  try {
    const body = await request.json().catch(() => null);
    if (!body) return jsonResponse({ error: "body invalide" }, 400);
    const session = await verifyClientSession(body.session_token, env);
    if (!session) return jsonResponse({ error: "session_token invalide ou expiré" }, 401);
    const rdvId = body.rdv_id;
    if (!rdvId) return jsonResponse({ error: "rdv_id requis" }, 400);
    // Vérif ownership : le RDV doit appartenir au client (lx_id ou email)
    const ownRes = await fetch(
      `${CONFIG.SUPABASE_URL}/rest/v1/rdv_online?select=id,client_luxyra_id,client_email,salon_id,status,acompte_paye,acompte_montant,acompte_rembourse,acompte_rembourse_montant,remboursements,retenue_at,retenue_tk_num,cancelled_by,payment_intent_id,stripe_payment_id,stripe_account,date_rdv,heure_rdv,created_at,empreinte_status&id=eq.${encodeURIComponent(rdvId)}&limit=1`,
      { headers: _sbHeaders(env) }
    );
    const own = await ownRes.json();
    if (!Array.isArray(own) || !own[0]) return jsonResponse({ error: "RDV introuvable" }, 404);
    // 2026-10-14 SECURITE : rattachement par email seulement si l'email du compte est vérifié
    const owns = (own[0].client_luxyra_id && String(own[0].client_luxyra_id) === session.lx_id) ||
                 (!!lxEmailVerifie(session) && own[0].client_email && String(own[0].client_email).toLowerCase() === session.email);
    if (!owns) return jsonResponse({ error: "RDV non rattaché à votre compte" }, 403);
    // Whitelist des champs PATCHables côté client
    const ALLOWED = [
      "modification_demandee", "modification_date", "modification_heure",
      "modification_message", "modification_status",
      "salon_modified_acknowledged_by_client", "salon_modified_acknowledged_at",
      "status", "cancel_reason", "cancelled_at", "cancelled_by"
    ];
    const patch = {};
    for (const k of ALLOWED) if (k in body) patch[k] = body[k];
    // SECURITE 2026-10-08 : le client ne peut que ANNULER (statut), avec une date d'annulation serveur.
    if ("status" in patch && patch.status !== "cancelled") delete patch.status;
    delete patch.cancelled_at; delete patch.cancelled_by;
    if (patch.status === "cancelled") { patch.cancelled_at = new Date().toISOString(); patch.cancelled_by = "client"; }
    if (Object.keys(patch).length === 0) return jsonResponse({ error: "rien à patcher" }, 400);
    // 2026-10-14 SECURITE : demande de modification contrôlée (le client ne peut pas « accepter » sa propre demande).
    const _modif = ["modification_demandee", "modification_date", "modification_heure", "modification_message", "modification_status"].some((k) => k in patch);
    if (_modif) {
      if ("modification_status" in patch && patch.modification_status !== "pending") return jsonResponse({ error: "Statut de modification invalide" }, 400);
      if ("modification_demandee" in patch) patch.modification_demandee = patch.modification_demandee === true;
      if ("modification_date" in patch) {
        const _d = String(patch.modification_date || "");
        if (!/^\d{4}-\d{2}-\d{2}$/.test(_d) || isNaN(Date.parse(_d + "T12:00:00Z")) || new Date(_d + "T12:00:00Z").toISOString().slice(0, 10) !== _d) return jsonResponse({ error: "Date invalide" }, 400);
        if (_d < lxParisAujourdhui()) return jsonResponse({ error: "La date choisie est déjà passée" }, 400);
      }
      if ("modification_heure" in patch) {
        const _h = String(patch.modification_heure || "");
        if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(_h)) return jsonResponse({ error: "Heure invalide (format HH:MM)" }, 400);
      }
      if ("modification_message" in patch && patch.modification_message != null) patch.modification_message = String(patch.modification_message).slice(0, 500);
    }
    // 2026-10-14 SECURITE : annulation par le client = même règle que l'espace client (délai de la politique d'annulation)
    if (patch.status === "cancelled" && ["pending", "confirmed"].includes(String(own[0].status || ""))) {
      const _refus = await lxControleAnnulationClient(env, own[0]);
      if (_refus) return jsonResponse({ error: _refus }, 409);
    }
    // 2026-10-13 SECURITE : une annulation ne vaut que pour un rendez-vous encore actif (sinon un RDV déjà annulé
    // -- client absent, acompte conservé et enregistré en caisse -- pouvait être « ré-annulé » et l'acompte remboursé).
    // 2026-10-14 : idem pour une demande de modification.
    const _filtreActif = (patch.status === "cancelled" || _modif) ? "&status=in.(pending,confirmed)" : "";
    const upd = await fetch(
      `${CONFIG.SUPABASE_URL}/rest/v1/rdv_online?id=eq.${encodeURIComponent(rdvId)}${_filtreActif}`,
      { method: "PATCH", headers: _sbHeaders(env, { "Prefer": "return=representation" }), body: JSON.stringify(patch) }
    );
    if (!upd.ok) {
      const t = await upd.text();
      return jsonResponse({ error: "update échoué: " + t }, 500);
    }
    const _updRows = await upd.json().catch(() => []);
    if (patch.status === "cancelled" && (!Array.isArray(_updRows) || !_updRows.length)) return jsonResponse({ error: "Ce rendez-vous n'est plus annulable (déjà annulé ou terminé)." }, 409);
    if (_modif && (!Array.isArray(_updRows) || !_updRows.length)) return jsonResponse({ error: "Ce rendez-vous ne peut plus être modifié (annulé, terminé ou paiement en attente)." }, 409); // 2026-10-14
    // FIX 2026-05-23 : remboursement automatique de l'acompte à l'annulation client
    let refundResult = null;
    if (patch.status === "cancelled") {
      try {
        const rdvForRefund = Object.assign({}, own[0], patch);
        refundResult = await refundAndRecord(env, rdvForRefund);
      } catch (e) {
        console.error("refund on cancel error:", e);
      }
      try { await releaseEmpreinteOnCancel(env, Object.assign({}, own[0], patch)); } catch (e) { console.error("empreinte on cancel:", e); }
    }
    return jsonResponse({ success: true, refund: refundResult });
  } catch (e) {
    console.error("handleClientRdvUpdate:", e);
    return jsonResponse({ error: e.message || "erreur" }, 500);
  }
}

// Anonymisation RGPD (suppression compte) — anonymise rdv_online + delete fidelite_client
// Utilisé par doDeleteAccount() côté compte.html
async function handleClientAnonymize(request, env) {
  try {
    const body = await request.json().catch(() => null);
    if (!body) return jsonResponse({ error: "body invalide" }, 400);
    const session = await verifyClientSession(body.session_token, env);
    if (!session) return jsonResponse({ error: "session_token invalide ou expiré" }, 401);
    // 2026-10-14 SECURITE : mot de passe obligatoire (vérifié par lx-profile, tentatives limitées)
    try {
      const pr = await fetch(`${CONFIG.SUPABASE_URL}/functions/v1/lx-profile`, { method: "POST", headers: { "Content-Type": "application/json", apikey: env.SUPABASE_SERVICE_KEY, Authorization: "Bearer " + env.SUPABASE_SERVICE_KEY }, body: JSON.stringify({ session_token: body.session_token, action: "check_password", password: String(body.password || "") }) });
      if (!pr.ok) { const pj = await pr.json().catch(() => ({})); return jsonResponse({ error: pj.error || "Mot de passe incorrect" }, pr.status === 429 ? 429 : 401); }
    } catch (_) { return jsonResponse({ error: "Vérification du mot de passe impossible, réessayez." }, 503); }
    const lxId = session.lx_id;
    // Fiches et réservations rattachées par email : seulement si l'email est vérifié (sinon un compte créé avec
    // l'adresse d'une autre personne pouvait anonymiser SES fiches chez les établissements).
    const email = lxEmailVerifie(session);
    const errors = [];
    // 0) 2026-10-14 audit : les rendez-vous À VENIR sont annulés (avant : ils restaient au planning de
    // l'établissement, anonymes, sans moyen de joindre le client). Acompte remboursé selon la politique
    // d'annulation de l'établissement (même traitement qu'une annulation par le client), empreinte libérée.
    let annules = 0;
    try {
      const _or = [lxId ? `client_luxyra_id.eq.${encodeURIComponent(lxId)}` : null, email ? `client_email.eq.${encodeURIComponent(email)}` : null].filter(Boolean).join(",");
      const _jour = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" });
      if (_or) {
        const lr = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/rdv_online?select=*&or=(${_or})&status=in.(pending,pending_payment,confirmed)&date_rdv=gte.${_jour}&limit=200`, { headers: _sbHeaders(env) });
        const aVenir = lr.ok ? await lr.json() : [];
        for (const r0 of (Array.isArray(aVenir) ? aVenir : [])) {
          try {
            const debut = lxParisVersDate(r0.date_rdv, r0.heure_rdv || "23:59");
            if (isFinite(debut.getTime()) && debut.getTime() < Date.now()) continue; // déjà passé aujourd'hui
            const pr = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/rdv_online?id=eq.${encodeURIComponent(r0.id)}&status=in.(pending,pending_payment,confirmed)`, {
              method: "PATCH", headers: _sbHeaders(env, { Prefer: "return=representation" }),
              body: JSON.stringify({ status: "cancelled", cancelled_at: new Date().toISOString(), cancelled_by: "client", cancel_reason: "Annulé suite à suppression du compte" })
            });
            const pa = pr.ok ? await pr.json() : [];
            const row = Array.isArray(pa) ? pa[0] : null;
            if (!row) continue;
            annules++;
            try { await refundAndRecord(env, row); } catch (e) { errors.push("remboursement " + r0.id + ": " + (e.message || e)); }
            try { await releaseEmpreinteOnCancel(env, row); } catch (e) { errors.push("empreinte " + r0.id + ": " + (e.message || e)); }
          } catch (e) { errors.push("annulation " + r0.id + ": " + (e.message || e)); }
        }
      }
    } catch (e) { errors.push("rdv a venir: " + (e.message || e)); }
    // Adresse du domicile et coordonnées effacées avec l'identité (comme purge_compte_client_inactif)
    const _anonRdv = { client_luxyra_id: null, client_nom: "Anonyme", client_prenom: "", client_tel: "", client_email: "", client_adresse: null, client_adresse_cp: null, client_adresse_ville: null, adresse_complement: null, client_lat: null, client_lng: null };
    // 1) Anonymise rdv_online par lx_id
    if (lxId) {
      try {
        const r = await fetch(
          `${CONFIG.SUPABASE_URL}/rest/v1/rdv_online?client_luxyra_id=eq.${encodeURIComponent(lxId)}`,
          { method: "PATCH", headers: _sbHeaders(env, { "Prefer": "return=minimal" }),
            body: JSON.stringify(_anonRdv) }
        );
        if (!r.ok) errors.push("rdv_online by id: " + await r.text());
      } catch (e) { errors.push("rdv_online by id: " + e.message); }
    }
    // 2) Anonymise rdv_online par email (au cas où certains anciens RDV n'ont que l'email)
    if (email) {
      try {
        const r = await fetch(
          `${CONFIG.SUPABASE_URL}/rest/v1/rdv_online?client_email=eq.${encodeURIComponent(email)}`,
          { method: "PATCH", headers: _sbHeaders(env, { "Prefer": "return=minimal" }),
            body: JSON.stringify(_anonRdv) }
        );
        if (!r.ok) errors.push("rdv_online by email: " + await r.text());
      } catch (e) { errors.push("rdv_online by email: " + e.message); }
    }
    // 3) Anonymise clients (toutes les fiches salon liées à cet email)
    if (email) {
      try {
        const r = await fetch(
          `${CONFIG.SUPABASE_URL}/rest/v1/clients?email=eq.${encodeURIComponent(email)}`,
          { method: "PATCH", headers: _sbHeaders(env, { "Prefer": "return=minimal" }),
            body: JSON.stringify({ nom: "ANONYME", prenom: "", telephone: "", email: "", adresse: "", cp: "", ville: "", date_naissance: null, notes: "", actif: false }) }
        );
        if (!r.ok) errors.push("clients: " + await r.text());
      } catch (e) { errors.push("clients: " + e.message); }
    }
    // 4) Delete fidelite_client par email (le PK est l'email côté luxyra)
    if (email) {
      try {
        const r = await fetch(
          `${CONFIG.SUPABASE_URL}/rest/v1/fidelite_client?client_luxyra_id=eq.${encodeURIComponent(email)}`,
          { method: "DELETE", headers: _sbHeaders(env, { "Prefer": "return=minimal" }) }
        );
        if (!r.ok) errors.push("fidelite by email: " + await r.text());
      } catch (e) { errors.push("fidelite by email: " + e.message); }
    }
    // 5) Delete fidelite_client par lx_id (legacy/safety)
    if (lxId) {
      try {
        const r = await fetch(
          `${CONFIG.SUPABASE_URL}/rest/v1/fidelite_client?client_luxyra_id=eq.${encodeURIComponent(lxId)}`,
          { method: "DELETE", headers: _sbHeaders(env, { "Prefer": "return=minimal" }) }
        );
        if (!r.ok) errors.push("fidelite by id: " + await r.text());
      } catch (e) { errors.push("fidelite by id: " + e.message); }
    }
    // 6) Delete client_salon links
    if (lxId) {
      try {
        const r = await fetch(
          `${CONFIG.SUPABASE_URL}/rest/v1/client_salon?client_id=eq.${encodeURIComponent(lxId)}`,
          { method: "DELETE", headers: _sbHeaders(env, { "Prefer": "return=minimal" }) }
        );
        if (!r.ok) errors.push("client_salon: " + await r.text());
      } catch (e) { errors.push("client_salon: " + e.message); }
    }
    return jsonResponse({ success: true, rdv_annules: annules, partial_errors: errors.length ? errors : null });
  } catch (e) {
    console.error("handleClientAnonymize:", e);
    return jsonResponse({ error: e.message || "erreur" }, 500);
  }
}

// ============================================================
// RDV CANCEL (bypasses RLS for client cancellation)
// ============================================================
async function handleRdvCancel(request, env) {
  try {
    const { rdv_id, reason, session_token } = await request.json();
    if (!rdv_id || !/^[0-9a-f-]{36}$/i.test(String(rdv_id))) return jsonResponse({ error: "rdv_id requis" }, 400);
    const sbKey = env.SUPABASE_SERVICE_KEY;
    if (!sbKey) return jsonResponse({ error: "config_error" }, 500);
    // SECURITE 2026-10-08 : seule le client proprietaire du RDV (session) peut l'annuler ici.
    const session = await verifyClientSession(session_token, env);
    if (!session) return jsonResponse({ error: "Connectez-vous pour annuler ce rendez-vous" }, 401);
    const ownRes = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/rdv_online?select=id,client_luxyra_id,client_email,salon_id,status,acompte_paye,acompte_montant,acompte_rembourse,acompte_rembourse_montant,remboursements,retenue_at,retenue_tk_num,cancelled_by,payment_intent_id,stripe_payment_id,stripe_account,date_rdv,heure_rdv,created_at,empreinte_status&id=eq.${encodeURIComponent(rdv_id)}&limit=1`, { headers: _sbHeaders(env) });
    const own = await ownRes.json();
    if (!Array.isArray(own) || !own[0]) return jsonResponse({ error: "RDV introuvable" }, 404);
    // 2026-10-14 SECURITE : rattachement par email seulement si l'email du compte est vérifié
    const owns = (own[0].client_luxyra_id && String(own[0].client_luxyra_id) === session.lx_id) ||
                 (!!lxEmailVerifie(session) && own[0].client_email && String(own[0].client_email).toLowerCase() === session.email);
    if (!owns) return jsonResponse({ error: "RDV non rattaché à votre compte" }, 403);
    // 2026-10-14 SECURITE : délai de la politique d'annulation vérifié côté serveur (avant : seulement dans l'interface)
    if (["pending", "confirmed"].includes(String(own[0].status || ""))) {
      const _refus = await lxControleAnnulationClient(env, own[0]);
      if (_refus) return jsonResponse({ error: _refus }, 409);
    }
    const _retractation = lxDansRetractation(own[0]); // 03/11/2026 (audit D I1)
    const patch = { status: "cancelled", cancel_reason: ((_retractation ? "[Rétractation] " : "") + String(reason || "")).slice(0, 500), cancelled_at: new Date().toISOString(), cancelled_by: "client" };
    // 2026-10-13 SECURITE : seulement un rendez-vous encore actif (voir handleClientRdvUpdate)
    const res = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/rdv_online?id=eq.${encodeURIComponent(rdv_id)}&status=in.(pending,confirmed)`, {
      method: "PATCH",
      headers: { apikey: sbKey, Authorization: `Bearer ${sbKey}`, "Content-Type": "application/json", Prefer: "return=representation" },
      body: JSON.stringify(patch)
    });
    if (!res.ok) return jsonResponse({ error: "Update failed", status: res.status }, 500);
    const _rows = await res.json().catch(() => []);
    if (!Array.isArray(_rows) || !_rows.length) return jsonResponse({ error: "Ce rendez-vous n'est plus annulable (déjà annulé ou terminé)." }, 409);
    let refund = null;
    try { refund = await refundAndRecord(env, Object.assign({}, own[0], patch)); } catch (e) { console.error("refund on cancel:", e); }
    let empreinte = null;
    try { empreinte = await releaseEmpreinteOnCancel(env, Object.assign({}, own[0], patch)); } catch (e) { console.error("empreinte on cancel:", e); }
    return jsonResponse({ success: true, refund, empreinte, retractation: _retractation });
  } catch (err) { return jsonResponse({ error: "Erreur serveur" }, 500); }
}

// ============================================================
// 2026-10-14 SECURITE (audit) — nouveaux points d'entrée
// ============================================================
// Empreinte d'adresse IP (jamais l'IP en clair) : HMAC-SHA256 avec la clé service comme sel secret.
async function lxIpHash(request, env) {
  const ip = String(request.headers.get("CF-Connecting-IP") || request.headers.get("x-forwarded-for") || "").split(",")[0].trim();
  if (!ip) return null;
  try {
    const key = await crypto.subtle.importKey("raw", new TextEncoder().encode("lx-ip|" + String(env.SUPABASE_SERVICE_KEY || "")), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
    const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(ip));
    return Array.from(new Uint8Array(sig)).slice(0, 16).map((b) => b.toString(16).padStart(2, "0")).join("");
  } catch (e) { return null; }
}
// 2026-10-15 : lxSha256Hex est défini plus haut (doublon issu de la fusion supprimé : il bloquait le déploiement)
async function lxRpcService(env, fn, args) {
  const r = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/rpc/${fn}`, { method: "POST", headers: { ..._sbHeaders(env), "Content-Type": "application/json" }, body: JSON.stringify(args || {}) });
  const t = await r.text();
  let d = null; try { d = t ? JSON.parse(t) : null; } catch (_) { d = t; }
  return { ok: r.ok, status: r.status, data: d };
}

// POST /api/client/salons {session_token, op:"list"|"lier", salon_id?}
// Remplace les accès anonymes à client_salon (points de fidélité affichés dans compte.html, lien créé par site.html).
async function handleClientSalons(request, env) {
  try {
    const body = await request.json().catch(() => null);
    if (!body) return jsonResponse({ error: "body invalide" }, 400);
    const session = await verifyClientSession(body.session_token, env);
    if (!session) return jsonResponse({ error: "session_token invalide ou expiré" }, 401);
    const H = _sbHeaders(env), base = `${CONFIG.SUPABASE_URL}/rest/v1`, lx = encodeURIComponent(session.lx_id);
    if (String(body.op || "list") === "lier") {
      const sid = String(body.salon_id || "");
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(sid)) return jsonResponse({ error: "établissement invalide" }, 400);
      const sp = await (await fetch(`${base}/salons_public?id=eq.${sid}&select=id`, { headers: H })).json();
      if (!Array.isArray(sp) || !sp[0]) return jsonResponse({ error: "établissement introuvable" }, 404);
      const cl = await (await fetch(`${base}/clients_luxyra?id=eq.${lx}&select=sms_ok,email_ok`, { headers: H })).json();
      const c = Array.isArray(cl) && cl[0] ? cl[0] : {};
      // Colonnes minimales uniquement (jamais de points, notes, visites, CA…) ; rien n'est écrasé si le lien existe.
      await fetch(`${base}/client_salon?on_conflict=client_id,salon_id`, { method: "POST", headers: { ...H, "Content-Type": "application/json", Prefer: "resolution=ignore-duplicates,return=minimal" }, body: JSON.stringify({ client_id: session.lx_id, salon_id: sid, sms_ok: c.sms_ok === true, email_ok: c.email_ok === true }) });
      return jsonResponse({ ok: true });
    }
    const rows = await (await fetch(`${base}/client_salon?client_id=eq.${lx}&select=salon_id,fidelite_points&limit=200`, { headers: H })).json();
    const list = Array.isArray(rows) ? rows : [];
    const ids = [...new Set(list.map((x) => x.salon_id).filter(Boolean))];
    const byId = {};
    if (ids.length) {
      const sp = await (await fetch(`${base}/salons_public?id=in.(${ids.join(",")})&select=id,nom,ville`, { headers: H })).json();
      (Array.isArray(sp) ? sp : []).forEach((x) => { byId[x.id] = x; });
    }
    return jsonResponse({ ok: true, salons: list.map((x) => ({ salon_id: x.salon_id, fidelite_points: x.fidelite_points || 0, salons: { nom: (byId[x.salon_id] || {}).nom || "", ville: (byId[x.salon_id] || {}).ville || "" } })) });
  } catch (e) { return jsonResponse({ error: "Erreur" }, 500); }
}

// POST /api/rdv/abandon {rdv_id, token}
// Supprime une réservation en attente de paiement abandonnée par le visiteur (retour « annuler » de Stripe, échec
// de création du paiement). Le navigateur prouve qu'il a créé la ligne avec le secret dont seule l'empreinte
// (abandon_hash) a été enregistrée à l'insertion. Jamais une réservation payée, confirmée ou de plus de 35 min.
async function handleRdvAbandon(request, env) {
  try {
    const ipk = (await lxIpHash(request, env)) || "?";
    if (!checkRateLimit("rdv_abandon:" + ipk, 20)) return jsonResponse({ error: "Trop de requêtes" }, 429);
    const b = await request.json().catch(() => ({}));
    const id = String(b.rdv_id || ""), tok = String(b.token || "");
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id) || !/^[0-9a-f]{64}$/.test(tok)) return jsonResponse({ error: "paramètres invalides" }, 400);
    const h = await lxSha256Hex(tok);
    const depuis = new Date(Date.now() - 35 * 60 * 1000).toISOString();
    const q = `id=eq.${id}&abandon_hash=eq.${h}&status=eq.pending_payment&acompte_paye=is.false&payment_intent_id=is.null&stripe_payment_id=is.null&created_at=gte.${encodeURIComponent(depuis)}`;
    const r = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/rdv_online?${q}`, { method: "DELETE", headers: { ..._sbHeaders(env), Prefer: "return=representation" } });
    const rows = r.ok ? await r.json().catch(() => []) : [];
    return jsonResponse({ ok: true, supprime: Array.isArray(rows) && rows.length > 0 });
  } catch (e) { return jsonResponse({ error: "Erreur" }, 500); }
}

// POST /api/inscription/email-check {email} — remplace l'appel anonyme à lx_email_deja_inscrit (limité par IP)
async function handleInscriptionEmailCheck(request, env) {
  const ipk = (await lxIpHash(request, env)) || "?";
  if (!checkRateLimit("email_check:" + ipk, 10)) return jsonResponse({ error: "Trop de vérifications, réessayez dans une minute." }, 429);
  const b = await request.json().catch(() => ({}));
  const email = String(b.email || "").trim().toLowerCase().slice(0, 200);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return jsonResponse({ error: "Email invalide" }, 400);
  const r = await lxRpcService(env, "lx_email_deja_inscrit", { p_email: email });
  if (!r.ok) return jsonResponse({ error: "indisponible" }, 503);
  return jsonResponse({ existe: r.data === true });
}

// POST /api/annuaire/signaler {siret} — « établissement fermé » : signalement EN ATTENTE (masqué seulement après
// 3 signalements d'adresses IP différentes, ou validation par l'admin ; jamais un établissement Luxyra).
async function handleAnnuaireSignaler(request, env) {
  const ipk = await lxIpHash(request, env);
  if (!ipk) return jsonResponse({ ok: false }, 400);
  if (!checkRateLimit("ann_sig:" + ipk, 5)) return jsonResponse({ ok: false, error: "Trop de signalements" }, 429);
  const b = await request.json().catch(() => ({}));
  const siret = String(b.siret || "").replace(/\D/g, "");
  if (siret.length !== 14) return jsonResponse({ ok: false }, 400);
  const r = await lxRpcService(env, "annuaire_signaler", { p_siret: siret, p_ip_hash: ipk });
  return jsonResponse(r.ok && r.data ? r.data : { ok: false }, r.ok ? 200 : 503);
}

// POST /api/annuaire/retrait {siret, email, motif} — demande de retrait confirmée par email.
// Établissement lié à Luxyra : le lien part à l'adresse du GÉRANT (jamais à l'adresse saisie).
async function handleAnnuaireRetrait(request, env) {
  const ipk = await lxIpHash(request, env);
  if (!ipk) return jsonResponse({ ok: false, err: "Requête invalide" }, 400);
  if (!checkRateLimit("ann_ret:" + ipk, 3)) return jsonResponse({ ok: false, err: "Trop de demandes, réessayez plus tard." }, 429);
  const b = await request.json().catch(() => ({}));
  const siret = String(b.siret || "").replace(/\D/g, "");
  const email = String(b.email || "").trim().toLowerCase().slice(0, 120);
  if (siret.length !== 14) return jsonResponse({ ok: false, err: "Le SIRET doit contenir 14 chiffres." }, 400);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return jsonResponse({ ok: false, err: "Indiquez une adresse email valide : un lien de confirmation y sera envoyé." }, 400);
  const r = await lxRpcService(env, "annuaire_retrait_demander", { p_siret: siret, p_email: email, p_motif: String(b.motif || "").slice(0, 300) || null, p_ip_hash: ipk });
  if (!r.ok || !r.data) return jsonResponse({ ok: false, err: "Service indisponible, réessayez." }, 503);
  const d = r.data;
  if (!d.ok) return jsonResponse({ ok: false, err: d.err || "Demande impossible." }, 400);
  if (d.token && d.email_dest) {
    const lien = `https://luxyra.fr/annuaire-retrait-confirmer?t=${d.token}`;
    const nom = String(d.nom || "").replace(/[&<>"]/g, (x) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[x]));
    const corps = `<p style="font-size:15px;color:#333;line-height:1.6">Une demande de retrait de l'annuaire Luxyra a été faite pour <b>${nom}</b> (SIRET ${siret}).</p>
<p style="font-size:15px;color:#333;line-height:1.6">${d.salon_lie ? "Cet établissement utilise Luxyra : ce message est envoyé à l'adresse du compte gérant. Confirmez seulement si vous êtes à l'origine de la demande." : "Confirmez la demande : elle sera ensuite vérifiée par notre équipe (sous 72 h)."}</p>
${lxMailBouton("Confirmer le retrait", lien)}
<p style="font-size:12px;color:#999;line-height:1.5">Lien valable 48 heures. Si vous n'êtes pas à l'origine de cette demande, ignorez cet email : rien ne sera modifié.</p>`;
    try { await brevoSendEmail(env, { to: d.email_dest, subject: "Confirmez le retrait de l'annuaire Luxyra", htmlContent: lxMailLayout(corps, { titre: "Retrait de l'annuaire" }), textContent: `Confirmer le retrait de ${d.nom || siret} de l'annuaire Luxyra (lien valable 48 h) : ${lien}` }); } catch (_) {}
  }
  // Réponse identique que l'établissement soit lié ou non (pas de divulgation de l'adresse du gérant)
  return jsonResponse({ ok: true, message: d.salon_lie ? "Un email de confirmation a été envoyé à l'adresse du gérant de l'établissement." : "Un email de confirmation vient de vous être envoyé." });
}

// ============================================================
// CLIENT INVITES — magic link pour créer un compte
// ============================================================
// 1) handleClientInvite : génère token + envoie email
// 2) handleClientInviteVerify : valide token, signup auth, lie le client

async function handleClientInvite(request, env) {
  try {
    const { salon_id, client_id, email, client_nom, client_prenom, salon_nom, operator_name } = await request.json();
    if (!salon_id || !client_id || !email) return jsonResponse({ error: "salon_id, client_id, email requis" }, 400);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return jsonResponse({ error: "Email invalide" }, 400);
    // SECURITE 2026-10-08 : la fiche doit appartenir au salon et l'email etre celui de la fiche.
    if (!/^[0-9a-f-]{36}$/i.test(String(client_id))) return jsonResponse({ error: "client_id invalide" }, 400);
    const _clRes = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/clients?select=id,email,nom,prenom&id=eq.${encodeURIComponent(client_id)}&salon_id=eq.${encodeURIComponent(salon_id)}&limit=1`, { headers: _sbHeaders(env) });
    const _cl = _clRes.ok ? await _clRes.json() : [];
    if (!Array.isArray(_cl) || !_cl[0]) return jsonResponse({ error: "Fiche client introuvable pour ce salon" }, 403);
    if (String(_cl[0].email || "").toLowerCase().trim() !== String(email).toLowerCase().trim()) return jsonResponse({ error: "L'email ne correspond pas à la fiche client" }, 403);
    // 01/11/2026 (audit global serveur I3) : noms lus en base (fiche + établissement) et échappés ; plafond quotidien persistant.
    const _salI = await supabaseGet(env, salon_id).catch(() => null);
    const _qI = await lxQuotaJour(env, salon_id, "client_invite", await lxConfigNombre(env, "client_invite_max_jour", 100));
    if (_qI === false) return jsonResponse({ error: "Limite du jour atteinte pour les invitations." }, 429);
    const _quotaI = _qI === true; // compteur indisponible : invitation envoyée quand même (alerte levée par lxQuotaJour)

    // Insert l'invitation (token UUID auto via DEFAULT gen_random_uuid())
    const insertRes = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/client_invites`, {
      method: "POST",
      headers: {
        "apikey": env.SUPABASE_SERVICE_KEY,
        "Authorization": `Bearer ${env.SUPABASE_SERVICE_KEY}`,
        "Content-Type": "application/json",
        "Prefer": "return=representation"
      },
      body: JSON.stringify({ salon_id, client_id, email: email.toLowerCase().trim(), invited_by_operator: operator_name || null })
    });
    if (!insertRes.ok) {
      const t = await insertRes.text();
      console.error("client_invites insert failed:", insertRes.status, t);
      if (_quotaI) await lxQuotaRendre(env, salon_id, "client_invite"); // 01/11 : unité rendue, l'invitation n'existe pas
      return jsonResponse({ error: "Erreur création invitation" }, 500);
    }
    const inserted = await insertRes.json();
    const token = inserted[0]?.token;
    if (!token) { if (_quotaI) await lxQuotaRendre(env, salon_id, "client_invite"); return jsonResponse({ error: "Token non généré" }, 500); }

    const inviteUrl = `https://luxyra.fr/compte?invite=${token}`;
    const _e = (v) => String(v == null ? "" : v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    const prenom = _e(String(_cl[0].prenom || "").slice(0, 60));
    const nomComplet = `${prenom} ${_e(String(_cl[0].nom || "").slice(0, 60))}`.trim() || "vous";
    const salonName = _e(String((_salI && _salI.nom) || "votre établissement").slice(0, 70));
    const _brut = (v) => String(v == null ? "" : v).replace(/[\u0000-\u001f<>"]/g, "").trim();
    const prenomT = _brut(String(_cl[0].prenom || "").slice(0, 60)), salonT = _brut(String((_salI && _salI.nom) || "votre établissement").slice(0, 70));
    const nomT = `${prenomT} ${_brut(String(_cl[0].nom || "").slice(0, 60))}`.trim();

    // Email Brevo — design premium Luxyra noir + or
    const html = `<div style="font-family:-apple-system,BlinkMacSystemFont,Segoe UI,sans-serif;max-width:560px;margin:0 auto;padding:0;color:#1a1a1a;background:#fff">
      <div style="background:#0b0b0b;padding:26px 28px 20px;text-align:center;border-bottom:3px solid #c8a84e">
        <img src="https://luxyra.fr/email/luxyra-logo-128.png" width="64" height="64" alt="Luxyra" style="display:block;margin:0 auto 10px;border-radius:12px">
        <div style="color:#d4a843;font-family:Georgia,serif;font-size:26px;font-weight:300;letter-spacing:6px;margin:0">LUXYRA</div>
        <div style="color:#9a9a9a;font-size:11px;letter-spacing:3px;text-transform:uppercase;margin-top:6px">Espace client</div>
      </div>
      <div style="padding:32px 28px">
        <h2 style="margin:0 0 16px;color:#1a1a1a;font-family:Georgia,serif;font-weight:600">Bonjour ${prenom||"!"}</h2>
        <p style="font-size:14px;line-height:1.7;color:#333;margin:0 0 12px">
          <strong>${salonName}</strong> a créé votre fiche client et vous invite à activer votre compte Luxyra.
        </p>
        <p style="font-size:14px;line-height:1.7;color:#333;margin:0 0 24px">
          En quelques clics, accédez à votre <strong>historique de RDV</strong>, vos <strong>factures</strong>, vos <strong>points de fidélité</strong> et vos <strong>cartes d'abonnement</strong>.
        </p>
        <div style="text-align:center;margin:28px 0">
          <a href="${inviteUrl}" style="display:inline-block;padding:16px 36px;background:linear-gradient(135deg,#d4a843,#b8960f);color:#0a0a0a;font-weight:800;text-decoration:none;border-radius:12px;font-size:14px;letter-spacing:.5px;text-transform:uppercase;box-shadow:0 4px 16px rgba(212,168,67,.3)">Créer mon compte</a>
        </div>
        <p style="font-size:12px;line-height:1.6;color:#666;margin:24px 0 0">Ce lien est valide 14 jours et vous permettra de définir votre mot de passe en toute sécurité.</p>
        <hr style="border:none;border-top:1px solid #eee;margin:24px 0">
        <p style="font-size:11px;color:#999;line-height:1.6;margin:0">
          Vous recevez cet email car le salon ${salonName} a créé votre fiche client avec votre adresse email. Si vous n'êtes pas concerné, ignorez ce message — aucun compte ne sera créé sans votre action.
        </p>
        <p style="font-size:11px;color:#999;text-align:center;margin:18px 0 0">Luxyra · contact@luxyra.fr</p>
      </div>
    </div>`;
    const textContent = `Bonjour ${prenomT},\n\n${salonT} a créé votre fiche client et vous invite à activer votre compte Luxyra.\n\nAccédez à votre historique RDV, factures, points fidélité, cartes d'abonnement :\n${inviteUrl}\n\nCe lien est valide 14 jours.\n\nLuxyra.`;
    await brevoSendEmail(env, {
      to: email, toName: nomT,
      senderEmail: "contact@luxyra.fr", senderName: salonT,
      replyTo: null,
      subject: `Activez votre compte client — ${salonT}`,
      htmlContent: html, textContent, attachment: null
    });

    return jsonResponse({ ok: true });
  } catch (e) {
    console.error("handleClientInvite error:", e);
    return jsonResponse({ error: e.message || "Erreur serveur" }, 500);
  }
}

// 2026-10-14 audit : l'invitation crée désormais le COMPTE CLIENT Luxyra (clients_luxyra, par lx-signup — même
// chemin que l'inscription) et relie la fiche du salon (clients.client_luxyra_id). Avant : un utilisateur
// Supabase Auth (comptes des PROS) était créé, le client ne pouvait pas se connecter à son espace.
async function handleClientInviteVerify(request, env) {
  try {
    const { token, password } = await readJsonBody(request);
    if (!token) return jsonResponse({ error: "token requis" }, 400);
    if (!password || String(password).length < 8) return jsonResponse({ error: "Mot de passe : 8 caractères minimum" }, 400);

    // Charge l'invitation
    const inviteRes = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/client_invites?token=eq.${encodeURIComponent(token)}&select=*`, { headers: _sbHeaders(env) });
    const invites = inviteRes.ok ? await inviteRes.json() : [];
    if (!Array.isArray(invites) || !invites.length) return jsonResponse({ error: "Invitation introuvable ou expirée" }, 404);
    const invite = invites[0];
    if (invite.used_at) return jsonResponse({ error: "Cette invitation a déjà été utilisée. Connectez-vous avec votre mot de passe." }, 410);
    if (new Date(invite.expires_at) < new Date()) return jsonResponse({ error: "Cette invitation a expiré. Demandez-en une nouvelle au salon." }, 410);
    const email = String(invite.email || "").toLowerCase().trim();

    // Fiche du salon (pour le nom / prénom / téléphone / adresse du compte)
    let fiche = {};
    try {
      const fr = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/clients?id=eq.${encodeURIComponent(invite.client_id)}&salon_id=eq.${encodeURIComponent(invite.salon_id)}&select=id,nom,prenom,telephone,adresse,cp,ville,client_luxyra_id&limit=1`, { headers: _sbHeaders(env) });
      const fj = fr.ok ? await fr.json() : [];
      if (Array.isArray(fj) && fj[0]) fiche = fj[0];
    } catch (_) {}
    const lier = async (lxId) => {
      // Lien fiche salon <-> compte client (seulement si la fiche n'est pas déjà liée à un AUTRE compte)
      await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/clients?id=eq.${encodeURIComponent(invite.client_id)}&salon_id=eq.${encodeURIComponent(invite.salon_id)}&or=(client_luxyra_id.is.null,client_luxyra_id.eq.${encodeURIComponent(lxId)})`, {
        method: "PATCH", headers: _sbHeaders(env, { Prefer: "return=minimal" }), body: JSON.stringify({ client_luxyra_id: lxId })
      });
      try {
        await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/client_salon?on_conflict=client_id,salon_id`, {
          method: "POST", headers: _sbHeaders(env, { Prefer: "resolution=ignore-duplicates,return=minimal" }),
          body: JSON.stringify({ client_id: lxId, salon_id: invite.salon_id, premiere_visite: new Date().toISOString().slice(0, 10) })
        });
      } catch (_) {}
      await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/client_invites?token=eq.${encodeURIComponent(token)}&used_at=is.null`, {
        method: "PATCH", headers: _sbHeaders(env, { Prefer: "return=minimal" }), body: JSON.stringify({ used_at: new Date().toISOString() })
      });
    };

    // Compte client déjà existant -> jamais de changement de mot de passe ici ; la fiche est reliée
    // (le lien reçu par e-mail prouve que la personne contrôle cette adresse).
    const ex = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/clients_luxyra?select=id,email_verified&email=eq.${encodeURIComponent(email)}&limit=1`, { headers: _sbHeaders(env) });
    const exa = ex.ok ? await ex.json() : [];
    if (Array.isArray(exa) && exa[0]) {
      // 30/10/2026 contre-audit M2 : jamais de rattachement à un compte dont l'adresse n'est pas confirmée
      // (quelqu'un d'autre a pu saisir cette adresse sur son propre compte).
      if (exa[0].email_verified !== true) return jsonResponse({ error: "Un compte non confirmé utilise déjà cette adresse e-mail. Écrivez à contact@luxyra.fr : nous vérifierons et relierons votre fiche.", compte_non_confirme: true }, 409);
      await lier(exa[0].id);
      return jsonResponse({ error: "Un compte client existe déjà avec cet e-mail : votre fiche y est maintenant reliée. Connectez-vous, ou utilisez « Mot de passe oublié ».", compte_existant: true, email }, 409);
    }

    // Création du compte client par lx-signup (mêmes contrôles : 8 caractères, mot de passe divulgué, PBKDF2)
    const su = await fetch(`${CONFIG.SUPABASE_URL}/functions/v1/lx-signup`, {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: env.SUPABASE_SERVICE_KEY, Authorization: "Bearer " + env.SUPABASE_SERVICE_KEY },
      body: JSON.stringify({ email, password: String(password), nom: String(fiche.nom || "").trim() || "Client", prenom: String(fiche.prenom || "").trim() || "-", telephone: fiche.telephone || null, adresse: fiche.adresse || null, cp: fiche.cp || null, ville: fiche.ville || null })
    });
    const sd = await su.json().catch(() => ({}));
    if (!su.ok || !sd || !sd.user || !sd.session_token) {
      if (su.status >= 500) console.error("invite lx-signup:", su.status, JSON.stringify(sd).slice(0, 300));
      return jsonResponse({ error: (sd && sd.error) || "Création du compte impossible" }, su.status >= 400 && su.status < 500 ? su.status : 500);
    }
    // L'invitation reçue par e-mail vaut vérification de l'adresse (comme le lien « mot de passe oublié »)
    // 30/10/2026 (contre-audit 2) : écriture conditionnelle — seulement si le compte porte TOUJOURS l'adresse invitée et
    // n'est pas encore confirmé ; sinon (adresse changée entre-temps) ni confirmation ni rattachement de la fiche.
    let confirme = false;
    try {
      const pr = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/clients_luxyra?id=eq.${encodeURIComponent(sd.user.id)}&email=eq.${encodeURIComponent(email)}&email_verified=eq.false`, { method: "PATCH", headers: _sbHeaders(env, { Prefer: "return=representation" }), body: JSON.stringify({ email_verified: true, verification_code: null, verification_email: null, verification_expires_at: null }) });
      const pj = pr.ok ? await pr.json().catch(() => []) : [];
      confirme = Array.isArray(pj) && pj.length === 1;
    } catch (_) {}
    if (!confirme) return jsonResponse({ error: "Votre compte a été créé, mais l'adresse n'a pas pu être confirmée. Connectez-vous puis confirmez votre adresse depuis votre compte.", compte_cree: true, email }, 409);
    sd.user.email_verified = true;
    await lier(sd.user.id);
    return jsonResponse({ ok: true, email, user: sd.user, session_token: sd.session_token });
  } catch (e) {
    console.error("handleClientInviteVerify error:", e);
    return jsonResponse({ error: e.message || "Erreur serveur" }, 500);
  }
}

// ============================================================
// SALON AVAILABILITY (bypasses RLS for booking site)
// Returns appointments + rdv_online for a salon using service key
// ============================================================
// 02/11/2026 : étapes d'une réservation en ligne (copie de lx_prive.rdv_online_phases) ; null = bloc plein (prudence) :
// domicile, durée modifiée (somme des étapes différente de la durée), prestation inconnue ou sans pause.
function lxRdvOnlinePhases(svcPh, serviceId, items, salonEdit, duree, lieu) {
  try {
    const dur = Number(duree);
    if (!svcPh || !(dur > 0) || (lieu || "salon") === "domicile") return null;
    const entier = (v) => { if (v === null || v === undefined || v === "") return null; const n = Number(v); return Number.isInteger(n) ? n : null; }; // 02/11 : null/vide -> null (comme lx_int_sur côté base ; Number(null) = 0)
    let src = [];
    if (salonEdit && typeof salonEdit === "object" && Array.isArray(salonEdit.phases) && salonEdit.phases.length) {
      src = salonEdit.phases;
    } else if (Array.isArray(items) && items.length) {
      const its = items.map((it, i) => ({ it, i })).sort((a, b) => {
        const oa = entier(a.it && a.it.ordre), ob = entier(b.it && b.it.ordre);
        if (oa === null && ob === null) return a.i - b.i; if (oa === null) return 1; if (ob === null) return -1;
        return oa - ob || a.i - b.i;
      });
      for (const { it } of its) {
        const sid = entier(it && it.service_id) ?? entier(it && it.sId);
        if (sid === null || !svcPh.has(sid)) return null;
        const sp = svcPh.get(sid);
        if (Array.isArray(sp) && sp.length) src = src.concat(sp);
        else { const d = entier(it.duree); if (!(d > 0)) return null; src.push({ t: "w", d }); }
      }
    } else if (serviceId != null) {
      const sp = svcPh.get(Number(serviceId));
      if (!Array.isArray(sp) || !sp.length) return null;
      src = sp;
    } else return null;
    let somme = 0, pause = false; const out = [];
    for (const e of src) {
      const d = entier(e && e.d);
      if (!(d > 0)) return null;
      const t = e.t === "p" ? "p" : "w";
      if (t === "p") pause = true;
      somme += d; out.push({ t, d });
    }
    return (pause && somme === dur) ? out : null;
  } catch (_e) { return null; }
}

// 04/11/2026 : prestations d'une réservation = service principal + lignes (sId / service_id) — même règle que lx_prive.resa_sids
function lxResaSids(serviceId, items) {
  const out = new Set();
  const ent = (v) => { if (v === null || v === undefined || v === "") return null; const n = Number(v); return Number.isInteger(n) ? n : null; };
  const s0 = ent(serviceId); if (s0 !== null) out.add(s0);
  if (Array.isArray(items)) for (const it of items) { if (it && typeof it === "object") { const s = ent(it.sId != null ? it.sId : it.service_id); if (s !== null) out.add(s); } }
  return [...out].sort((a, b) => a - b);
}
async function handleSalonAvailability(request, env) {
  try {
    const { salon_id, date_from, date_to } = await request.json();
    if (!salon_id || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(salon_id))) return jsonResponse({ error: "salon_id requis" }, 400);
    if ((date_from && !/^\d{4}-\d{2}-\d{2}$/.test(String(date_from))) || (date_to && !/^\d{4}-\d{2}-\d{2}$/.test(String(date_to)))) return jsonResponse({ error: "dates invalides" }, 400);
    const sbKey = env.SUPABASE_SERVICE_KEY;
    if (!sbKey) return jsonResponse({ error: "config_error" }, 500);
    const headers = { "apikey": sbKey, "Authorization": "Bearer " + sbKey, "Content-Type": "application/json" };
    // 01/11/2026 (audit global I7) : route publique -> débit limité et fenêtre bornée (veille .. +366 j = délai de réservation
    // maximal réglable dans l'app) ; plus de lecture de l'historique ni de période illimitée.
    if (!checkRateLimit("availability:" + (request.headers.get("cf-connecting-ip") || "?"), 40)) return jsonResponse({ error: "Trop de requêtes. Réessayez dans 1 minute.", code: "rate_limited", garder_donnees: true }, 429); // 01/11 : code explicite (le site garde ses créneaux précédents)
    const _auj = lxParisAujourdhui();
    const _min = new Date(new Date(_auj + "T12:00:00Z").getTime() - 86400000).toISOString().slice(0, 10);
    const _max = new Date(new Date(_auj + "T12:00:00Z").getTime() + 366 * 86400000).toISOString().slice(0, 10);
    let from = date_from || _auj; // 2026-10-14 : date de Paris
    let to = date_to || new Date(Date.now() + 31 * 86400000).toISOString().slice(0, 10);
    if (from < _min) from = _min; if (to > _max) to = _max;
    if (to < from) return jsonResponse({ appointments: [], rdv_online: [] });
    // 1. App appointments (RLS-protected table - needs service key)
    const apRes = await fetch(
      `${CONFIG.SUPABASE_URL}/rest/v1/appointments?select=date_rdv,heure,collab_id,service_id,status,a_phases,cancelled,from_caisse,items&salon_id=eq.${salon_id}&date_rdv=gte.${from}&date_rdv=lte.${to}&status=neq.canc`,
      { headers }
    );
    const appointmentsBrut = await apRes.json();
    // 2026-10-08 : une vente directe sans prestation (produit, bon cadeau, carte…) n'occupe pas
    // de créneau (avant : comptée 30 min côté site). On n'expose pas non plus le contenu des tickets.
    const _sansDuree = (a) => a && a.from_caisse === true && !(Array.isArray(a.a_phases) && a.a_phases.length) && !a.service_id
      && !(Array.isArray(a.items) && a.items.some((it) => it && (it.sId || it.isForfait)));
    const appointments = Array.isArray(appointmentsBrut)
      ? appointmentsBrut.filter((a) => !_sansDuree(a)).map(({ from_caisse, items, ...r }) => (r.collab_id == null ? { ...r, sids: lxResaSids(r.service_id, items) } : r))
      : appointmentsBrut;
    // 2. Online RDV (may also be RLS-protected)
    // FIX 2026-05-12 : on récupère aussi created_at pour permettre au client de
    // filtrer les pending_payment stales (paiement abandonné depuis > 35 min — 2026-10-14, avant 15 min).
    const roRes = await fetch(
      `${CONFIG.SUPABASE_URL}/rest/v1/rdv_online?select=date_rdv,heure_rdv,collaborateur_id,duree_minutes,status,created_at,service_id,items,salon_edit,lieu&salon_id=eq.${salon_id}&date_rdv=gte.${from}&date_rdv=lte.${to}&status=not.in.(cancelled,cancelled_by_client,refused)`, // 03/11/2026 (audit D) : mêmes statuts exclus que la base
      { headers }
    );
    const rdvOnlineLu = await roRes.json();
    // 02/11/2026 : forfait réservé en ligne -> on renvoie ses étapes (a_phases) pour que ses pauses restent libres,
    // même règle que la base (lx_prive.rdv_online_phases). Les prestations, items et modifications ne sont pas exposés.
    let rdvOnlineBrut = rdvOnlineLu;
    if (Array.isArray(rdvOnlineLu)) {
      let _svcPh = null;
      if (rdvOnlineLu.some((r) => r && (r.service_id != null || (Array.isArray(r.items) && r.items.length)))) {
        try {
          const svRes = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/services?select=id,phases&salon_id=eq.${salon_id}`, { headers });
          const svs = await svRes.json();
          if (Array.isArray(svs)) { _svcPh = new Map(); svs.forEach((s) => _svcPh.set(Number(s.id), s.phases)); }
        } catch (_eSv) { _svcPh = null; }
      }
      rdvOnlineBrut = rdvOnlineLu.map(({ service_id, items, salon_edit, lieu, ...r }) => {
        const ph = lxRdvOnlinePhases(_svcPh, service_id, items, salon_edit, r.duree_minutes, lieu);
        // 04/11/2026 : prestations (identifiants seuls) des réservations sans collaborateur, pour l'affectation aux habilités (même règle que la base)
        const r2 = r.collaborateur_id == null ? { ...r, sids: lxResaSids(service_id, items) } : r;
        return ph ? { ...r2, a_phases: ph } : r2;
      });
    }
    // 2026-10-14 : un paiement en cours (pending_payment) bloque le créneau 35 min (session Stripe = 31 min,
    // même délai que le déclencheur de la base). Au-delà : paiement abandonné, créneau libre.
    const _limPP = Date.now() - 35 * 60 * 1000;
    const rdvOnline = Array.isArray(rdvOnlineBrut)
      ? rdvOnlineBrut.filter((r) => !(r && r.status === "pending_payment" && r.created_at && new Date(r.created_at).getTime() < _limPP))
      : rdvOnlineBrut;
    return jsonResponse({
      appointments: Array.isArray(appointments) ? appointments : [],
      rdv_online: Array.isArray(rdvOnline) ? rdvOnline : []
    });
  } catch (err) {
    return jsonResponse({ error: err.message, appointments: [], rdv_online: [] });
  }
}

// ============================================================
// EXISTING ROUTER — FIX W3: corrected clean routes
// FIX W7: Added /suppression-donnees
// NEW SLUG: rewrite /<slug> → /site.html avec window.__SALON_SLUG injecté
// ============================================================
// ============================================================================
// SEO SSR SALON — FIX 2026-07-13
// ----------------------------------------------------------------------------
// POURQUOI : la page salon (/<slug> et /<slug>/reserver) est rendue 100% en JS.
// Le HTML brut renvoye ne contenait QUE "Chargement..." => Google indexait une
// page vide et le salon ne ressortait pas sur son propre nom.
//
// L'ancien bloc SSR (2026-05-14) etait MORT depuis le 1er jour, pour 2 raisons :
//   1. il selectionnait `horaires_salon` sur la vue `salons_public` — colonne qui
//      N'EXISTE PAS dessus (elle est sur `site_config`) => PostgREST repondait
//      HTTP 400 => `salonRes.ok` faux => TOUT le bloc etait saute, toujours.
//   2. il lisait les horaires au format {lundi:{ouvert,creneaux:[{debut,fin}]}}
//      alors que le format REEL est {"0":null,"1":{"o":"14:00","c":"18:00"}}.
//
// CE QUI CHANGE :
//   - Les donnees sont lues aux bons endroits (salons_public + site_config + services).
//   - Le SEO est injecte pour TOUT LE MONDE (plus de sniffing d'user-agent : servir
//     un contenu different a Googlebot = risque de cloaking).
//   - Le texte indexable est du VRAI HTML visible (plus de <noscript>, que Google
//     ecarte du DOM rendu qu'il indexe), pose dans #lx-seo-ssr, SOUS le loader
//     plein ecran => 1er paint humain inchange, et le JS l'efface au boot.
//
// GARDE-FOU ABSOLU : tout est en try/catch + timeout court. La moindre erreur
// (Supabase down, salon inconnu, JSON casse) => on renvoie la page EXACTEMENT
// comme aujourd'hui. Jamais de 500, jamais de page blanche.
//
// Cle utilisee : la cle ANON (publique, deja dans le repo). C'est volontaire :
// la RLS garantit alors qu'on ne peut lire QUE ce qu'un visiteur pourrait deja
// lire depuis son navigateur => impossible de fuiter user_id/plan/stripe/sms.
// ============================================================================

const LX_SEO_TIMEOUT_MS = 2000;

const LX_METIER = {
  coiffure:  { schema: "HairSalon",   label: "Salon de coiffure",    noun: "Coiffeur" },
  barbier:   { schema: "BarberShop",  label: "Barbier",              noun: "Barbier" },
  esthetique:{ schema: "BeautySalon", label: "Institut de beauté",   noun: "Institut de beauté" },
  ongles:    { schema: "NailSalon",   label: "Onglerie",             noun: "Onglerie" },
  bien_etre: { schema: "DaySpa",      label: "Spa & bien-être",      noun: "Spa & bien-être" },
  regard:    { schema: "BeautySalon",  label: "Cils & sourcils",      noun: "Studio regard" },
  maquillage:{ schema: "BeautySalon",  label: "Maquillage",           noun: "Studio maquillage" },
  tatouage:  { schema: "TattooParlor", label: "Tatouage & piercing",  noun: "Studio de tatouage" },
  spa:       { schema: "DaySpa",       label: "Spa & massages",       noun: "Spa & massages" },
};
const LX_SEO_FALLBACK_METIER = { schema: "LocalBusiness", label: "Salon", noun: "Salon" };

// 0 = dimanche (cle = getDay() cote app)
const LX_SEO_DOW_SCHEMA = ["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];
const LX_SEO_DOW_FR = ["Dimanche","Lundi","Mardi","Mercredi","Jeudi","Vendredi","Samedi"];

function lxEsc(v) {
  return String(v == null ? "" : v)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

// Empeche toute evasion de <script type="application/ld+json">
function lxJsonLd(obj) {
  return JSON.stringify(obj)
    .replace(/</g, "\\u003c").replace(/>/g, "\\u003e").replace(/&/g, "\\u0026");
}

// Une image de carte sociale / schema.org doit etre une URL http(s).
// Les logos salon sont souvent des data:URI base64 (50 Ko) => inutilisables.
function lxSeoImage(v) {
  const s = String(v || "");
  return /^https?:\/\//i.test(s) ? s : "";
}

async function lxSeoFetch(path) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), LX_SEO_TIMEOUT_MS);
  try {
    const r = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/${path}`, {
      headers: {
        apikey: CONFIG.SUPABASE_ANON_KEY,
        Authorization: `Bearer ${CONFIG.SUPABASE_ANON_KEY}`,
      },
      // Petit cache edge : les changements d'un salon remontent en <=5 min,
      // et le HTML lui-meme n'est jamais mis en cache long (no-store).
      cf: { cacheTtl: 300, cacheEverything: true },
      signal: ctl.signal,
    });
    if (!r.ok) return null;
    return await r.json();
  } catch (_) {
    return null;
  } finally {
    clearTimeout(t);
  }
}

// ============================================================================
// ANNUAIRE PUBLIC « Métier à Ville » (2026-10-13, comme Planity) — v2 : design Luxyra, logo,
// et lien gérant orienté « activer la réservation » (le retrait reste possible, discrètement).
// /coiffeur/<ville>, /institut-de-beaute/<ville>, /spa-massage/<ville> (+ /coiffeur = villes)
// /annuaire-gerant?siret=… (page gérant), /annuaire-retrait (opposition, RPC annuaire_retirer)
// Établissements Luxyra en tête avec « Réserver » ; les autres viennent de la base publique Sirene
// (enseignes seulement, aucun nom de personne, aucune note inventée, aucun faux bouton de réservation).
// ============================================================================
const LX_ANN_LOGO = "data:image/webp;base64,UklGRigDAABXRUJQVlA4IBwDAACQDwCdASowADAAPlEij0WjoaETnASQOAUEsYBXJ605F9ePOejDbec73pwG84/6hxHu6q1dzC/+R9wHs1+hv+V/efgG/Vr/Z9eT9t/Yt/XlTKjrpPnVbcfCR8tAOR6dRsfqF3udzZAdGylkMu2pczclBrwDhuRUDlbkjXhfxbiQjs9IdEwgAP78pX/Fh/xQon4sa1CAyc1/ohBG4jmXYWWfjbcyo11jsoAEsbKeULzwh4FPpVJacD7br1LCiiTDp6xN56OfIpUJgCP+FWVUJOptF9MFJb8tE/3ifo4Ng0+lY/VlDL4D/TB2T4CbrArX9vFDoA8SUi/m517TEcmWSSbht5H+dTrB2o0es+G2o659GdTCDQNyr9Hh8vrb3Y6Cc6zsBIJZMqmmOLAm9+SJtf95P9+xYORz7ZuF8tvS94dtKJwJGMeX8OQXzRL0KFHATmXJUqnLKsq/v1Zf1kmomC9u7aTBJ/4O7vOnFN6wS2rvppGtBvfLZ/FtS03eYzgPGzOItPGsadUwy7fTb/FZEnSeVSH1zzIXIEq/8+S7Ccq2dHZ69n6L9OXHDU5ajWGModmSmmOJLh/aBVTZvjrBUfHG4B0cxIHE16Jy/o5+f+wQRxjDHFxSihTQKV4cl4Vb322dDJx61utw0XwrKdyfqVuW7nGFAECCSOFIpzrlhBKChYG2Vd9wgu58MRtO2nPzXO1PkMGAe+QaaBL1S71cD0zDIE3yhpFNwL+TMswCh6JWdmOur6ca76M1MH1a76WXsgpuEc7lPJi3+mziL0Dv52LSajdG/5teMdG2pP/5GsX1GyLUZK9NnA2iIGNVArxMbvXQ15D/UVozmLf0GPQ5ICgwSw5Iv76FLCxKVsgS8ARQG8E3hqqMSb7XYCoHuYkTlowqF0qTthXyq89GJ++pf7hud/OAcFnN3z5dNSSvK8XkfJdwyJKp9Pcsug48wzT+NiKadVrEIS2eKfhxhdS8bzoWPR96Ff4lh9zxrh2Q8iLrcjwyaE+NrgC+wprpy9eV3uy1L7nH2heVxDPHLS4Qou4afIINoUvdBbv7wAAA";
const LX_ANN_METIERS = {
  "coiffeur": { titre: "Coiffeur", pluriel: "Coiffeurs", luxyra: ["coiffure", "barbier"], metierLx: "coiffure", logiciel: "/logiciel-coiffure", schema: "HairSalon", phrase: "salons de coiffure et barbiers", icone: "✂️", presta: "une coupe, une couleur ou un brushing" },
  "institut-de-beaute": { titre: "Institut de beauté", pluriel: "Instituts de beauté", luxyra: ["esthetique", "ongles", "regard", "maquillage"], metierLx: "esthetique", logiciel: "/logiciel-institut-beaute", schema: "BeautySalon", phrase: "instituts de beauté, onglerie, cils et sourcils", icone: "💆", presta: "un soin du visage, une épilation ou une pose d'ongles" },
  "spa-massage": { titre: "Spa & massage", pluriel: "Spas & massages", luxyra: ["spa", "bien_etre"], metierLx: "spa", logiciel: "/logiciel-spa-massage", schema: "DaySpa", phrase: "spas, massages et bien-être", icone: "🌿", presta: "un massage ou un soin bien-être" },
  // Sous-métiers (même source Sirene, filtrée par l'enseigne) — 2026-10-13
  "onglerie": { source: "institut-de-beaute", motif: "ongl|nail|manucur|vernis", titre: "Onglerie", pluriel: "Ongleries", luxyra: ["ongles"], metierLx: "ongles", logiciel: "/logiciel-onglerie", schema: "NailSalon", phrase: "ongleries, prothésistes ongulaires et manucures", icone: "💅", presta: "une pose de gel, un semi-permanent ou une manucure" },
  "extension-de-cils": { source: "institut-de-beaute", motif: "cil|lash|regard|sourcil|brow", titre: "Extension de cils", pluriel: "Extensions de cils & sourcils", luxyra: ["regard"], metierLx: "regard", logiciel: "/logiciel-cils-sourcils", schema: "BeautySalon", phrase: "studios d'extensions de cils, rehaussement et sourcils", icone: "👁️", presta: "une pose de cils, un rehaussement ou des sourcils" },
  "barbier": { source: "coiffeur", motif: "barb", titre: "Barbier", pluriel: "Barbiers", luxyra: ["barbier"], metierLx: "barbier", logiciel: "/logiciel-barbier", schema: "BarberShop", phrase: "barbiers et barbershops", icone: "💈", presta: "une coupe homme ou une taille de barbe" },
};
function lxAnnSlug(s) { return String(s || "").replace(/œ/gi, "oe").replace(/æ/gi, "ae").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/['’]/g, "-").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, ""); }
function lxAnnInit(n) { const m = String(n || "?").trim().match(/[A-Za-zÀ-ÿ0-9]/); return (m ? m[0] : "?").toUpperCase(); }
// 14/12/2026 : typographie de l'annuaire (données brutes Sirene, en capitales et sans accents).
// Petits mots en minuscules (« Rue du Marché »), accents rétablis sur les mots courants des noms de voies (adresses seulement),
// espace autour d'un tiret isolé, sigles sans voyelle en capitales dans les enseignes (« JM Coiffure »). Aucune donnée modifiée en base.
const LX_ANN_PETITS = /(\s)(Du|De|Des|La|Le|Les|Et|Au|Aux|En|Sur|Sous|À)(?=\s)/g;
const LX_ANN_ACCENTS = { marechal: "Maréchal", general: "Général", generaux: "Généraux", eglise: "Église", republique: "République", liberation: "Libération", president: "Président", marche: "Marché", foret: "Forêt", moliere: "Molière", poincare: "Poincaré", faienceries: "Faïenceries", faiencerie: "Faïencerie", ecole: "École", ecoles: "Écoles", hotel: "Hôtel", chateau: "Château", abbe: "Abbé", etang: "Étang", hopital: "Hôpital", lycee: "Lycée", college: "Collège", egalite: "Égalité", liberte: "Liberté", fraternite: "Fraternité", resistance: "Résistance", deportes: "Déportés", armee: "Armée", cite: "Cité", theatre: "Théâtre", chene: "Chêne", chenes: "Chênes", pecheurs: "Pêcheurs", fevrier: "Février", aout: "Août", decembre: "Décembre", prefecture: "Préfecture", cathedrale: "Cathédrale", universite: "Université", verrerie: "Verrerie", pre: "Pré", pres: "Prés", evêche: "Évêché", eveche: "Évêché", zone: "Zone", allee: "Allée", allees: "Allées", carriere: "Carrière", carrieres: "Carrières", riviere: "Rivière", fontaine: "Fontaine", vallee: "Vallée", scierie: "Scierie", acacias: "Acacias", cimetiere: "Cimetière", frere: "Frère", freres: "Frères", pere: "Père", mere: "Mère", leon: "Léon", emile: "Émile", etienne: "Étienne", edouard: "Édouard", eugene: "Eugène", helene: "Hélène", rene: "René", andre: "André", francois: "François", jerome: "Jérôme", clemenceau: "Clemenceau", pasteur: "Pasteur", gambetta: "Gambetta", kleber: "Kléber", jaures: "Jaurès", peri: "Péri", zola: "Zola" };
function lxAnnPetits(s) { return s.replace(LX_ANN_PETITS, (_m, e, w) => e + w.toLowerCase()).replace(/(\s)(D|L)(['’])/g, (_m, e, w, q) => e + w.toLowerCase() + q).replace(/\s+-(?=\S)|(?<=\S)-\s+/g, " - ").replace(/\s{2,}/g, " "); }
function lxAnnAdr(a) {
  const s = String(a || "").toLowerCase().replace(/(^|[\s\-'’])([a-zà-ÿ])/g, (_m, p, c) => p + c.toUpperCase());
  return lxAnnPetits(s).replace(/[A-Za-zÀ-ÿ]+/g, (w) => LX_ANN_ACCENTS[w.toLowerCase()] || w);
}
// nom de prestation saisi tout en capitales -> « Coupe brushing court » (affichage seulement)
function lxAnnPrest(n) { let s = String(n || "").trim().replace(/\s{2,}/g, " ").slice(0, 40); if (s.length > 3 && s === s.toUpperCase()) s = s.charAt(0) + s.slice(1).toLowerCase(); return s; }
function lxAnnPrix(p) { const n = Number(p) || 0; return (Number.isInteger(n) ? String(n) : n.toFixed(2).replace(".", ",")) + " €"; }
function lxAnnNom(n) {
  const s = lxAnnPetits(String(n || "").trim());
  return s.replace(/(^|\s)([A-Za-z]{2,3})(?=\s|$)/g, (m, e, w) => (/[aeiouyAEIOUY]/.test(w) ? m : e + w.toUpperCase()));
}
async function lxAnnRpc(fn, args) {
  try {
    const r = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/rpc/${fn}`, {
      method: "POST",
      headers: { apikey: CONFIG.SUPABASE_ANON_KEY, Authorization: `Bearer ${CONFIG.SUPABASE_ANON_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify(args),
    });
    return r.ok ? await r.json() : null;
  } catch (_) { return null; }
}
function lxAnnPage({ title, desc, canonical, robots, ld, body }) {
  return `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${lxEsc(title)}</title><meta name="description" content="${lxEsc(desc)}">
${canonical ? `<link rel="canonical" href="${lxEsc(canonical)}">` : ""}<meta name="robots" content="${robots || "index,follow,max-snippet:-1,max-image-preview:large"}">
<meta property="og:type" content="website"><meta property="og:title" content="${lxEsc(title)}"><meta property="og:description" content="${lxEsc(desc)}"><meta property="og:site_name" content="Luxyra"><meta property="og:locale" content="fr_FR"><meta property="og:image" content="https://luxyra.fr/luxyra-logo.png">
${canonical ? `<meta property="og:url" content="${lxEsc(canonical)}">` : ""}<meta name="theme-color" content="#060609"><link rel="icon" href="/icon-192.png"><link rel="apple-touch-icon" href="/icon-192.png">
<link rel="stylesheet" href="https://luxyra.fr/fonts/luxyra-fonts.css">
${ld ? `<script type="application/ld+json">${lxJsonLd(ld)}</script>` : ""}
<style>
:root{--bg:#060609;--bg2:#0c0c12;--bg3:#14141e;--gold:#d4a843;--gold2:#b8960f;--gold-l:#e6c266;--text:#e8e4dc;--text2:#9a9590;--text3:#5c5854;--border:rgba(212,168,67,.14);--f1:'DM Sans',system-ui,-apple-system,'Segoe UI',sans-serif;--f2:'Cormorant Garamond',Georgia,serif}
*{margin:0;padding:0;box-sizing:border-box}body{background:var(--bg);color:var(--text);font-family:var(--f1);line-height:1.6}
a{color:var(--gold);text-decoration:none}a:hover{text-decoration:underline}
.nav{position:sticky;top:0;z-index:20;display:flex;align-items:center;justify-content:space-between;padding:12px 20px;background:rgba(6,6,9,.88);backdrop-filter:blur(12px);border-bottom:1px solid var(--border)}
.logo{display:flex;align-items:center;gap:10px;font-family:var(--f2);font-size:24px;font-weight:700;color:var(--gold);letter-spacing:1px;text-decoration:none!important}.logo img{width:34px;height:34px;border-radius:9px}
.nav .lk{display:flex;gap:18px;align-items:center;font-size:14px}.nav .lk a{color:var(--text2)}.nav .lk a.pro{color:#0a0a0a;background:linear-gradient(135deg,var(--gold),var(--gold2));padding:8px 16px;border-radius:30px;font-weight:700}
.hero{background:radial-gradient(1000px 380px at 50% -120px,rgba(212,168,67,.16),transparent 70%),linear-gradient(180deg,#0b0b12,var(--bg));border-bottom:1px solid var(--border)}
.wrap{max-width:1040px;margin:0 auto;padding:0 20px}.hero .wrap{padding-top:26px;padding-bottom:30px}
.fil{font-size:12.5px;color:var(--text3);margin-bottom:14px}.fil a{color:var(--text2)}
h1{font-family:var(--f2);font-weight:700;font-size:clamp(34px,5.4vw,54px);line-height:1.05;color:#fff;letter-spacing:-.5px}h1 em{font-style:normal;color:var(--gold)}
.sous{color:var(--text2);font-size:16px;margin-top:10px;max-width:640px}
.chips{display:flex;flex-wrap:wrap;gap:8px;margin-top:18px}.chip{font-size:12.5px;border:1px solid var(--border);background:rgba(255,255,255,.03);color:var(--text);padding:6px 12px;border-radius:30px}.chip b{color:var(--gold)}
h2{font-family:var(--f2);font-weight:700;font-size:28px;color:#fff;margin:38px 0 14px}h2 small{font-family:var(--f1);font-size:13px;color:var(--text3);font-weight:400;margin-left:8px}
.carte{display:flex;gap:16px;align-items:center;background:linear-gradient(180deg,rgba(20,20,30,.9),rgba(14,14,20,.9));border:1px solid rgba(255,255,255,.06);border-radius:18px;padding:18px;margin:12px 0}
.carte.lx{border:1px solid rgba(212,168,67,.45);box-shadow:0 10px 40px -18px rgba(212,168,67,.35)}
.av{flex:0 0 54px;height:54px;border-radius:14px;display:flex;align-items:center;justify-content:center;font-family:var(--f2);font-size:26px;font-weight:700;background:rgba(255,255,255,.05);color:var(--text2)}
.lx .av{background:linear-gradient(135deg,var(--gold),var(--gold2));color:#0a0a0a}
.ct{flex:1;min-width:0}.nm{font-size:17px;font-weight:700;color:#fff}.nm a{color:#fff}.ad{font-size:13.5px;color:var(--text2)}
.tags{display:flex;flex-wrap:wrap;gap:6px;margin-top:7px}.tag{font-size:11.5px;padding:3px 9px;border-radius:20px;background:rgba(212,168,67,.1);color:var(--gold-l)}.tag.g{background:rgba(255,255,255,.05);color:var(--text3)}
.stars{color:var(--gold);font-size:13px;margin-left:4px}
.carte.lx{position:relative;border:1.5px solid var(--gold);box-shadow:0 0 0 4px rgba(200,168,78,.10);margin-top:18px}
.lxb{position:absolute;top:-11px;left:18px;background:linear-gradient(135deg,var(--gold),var(--gold2));color:#0a0a0a;font-weight:800;font-size:11.5px;letter-spacing:.04em;padding:4px 12px;border-radius:20px}
.pr{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}.pr span{border:1px solid rgba(255,255,255,.14);border-radius:10px;padding:6px 10px;font-size:12.5px}.pr b{color:var(--gold)}
.act{display:flex;flex-direction:column;gap:8px;align-items:flex-end}
.btn{display:inline-block;background:linear-gradient(135deg,var(--gold),var(--gold2));color:#0a0a0a!important;font-weight:800;padding:11px 22px;border-radius:30px;font-size:14px;white-space:nowrap;text-decoration:none!important}
.btn2{font-size:12.5px;color:var(--text2)}
.claim{font-size:12.5px;color:var(--gold-l);white-space:nowrap}
.atouts{display:grid;grid-template-columns:repeat(3,1fr);gap:14px}.at{background:var(--bg2);border:1px solid var(--border);border-radius:16px;padding:18px}.at b{display:block;color:#fff;margin:6px 0 4px}.at span{font-size:13.5px;color:var(--text2)}.at i{font-style:normal;font-size:22px}
.faq details{background:var(--bg2);border:1px solid rgba(255,255,255,.06);border-radius:14px;padding:14px 16px;margin:8px 0}.faq summary{cursor:pointer;color:#fff;font-weight:600}.faq p{color:var(--text2);font-size:14.5px;margin-top:8px}
.bande{margin:40px 0 10px;padding:26px;border-radius:20px;background:linear-gradient(135deg,rgba(212,168,67,.16),rgba(212,168,67,.04));border:1px solid rgba(212,168,67,.35);display:flex;gap:18px;align-items:center;justify-content:space-between;flex-wrap:wrap}
.bande b{font-family:var(--f2);font-size:24px;color:#fff;display:block}.bande span{color:var(--text2);font-size:14px}
.villes{columns:3;column-gap:22px;font-size:14px}.villes a{display:block;color:var(--text);padding:4px 0}.villes span{color:var(--text3);font-size:12px}
.src{font-size:11.5px;color:var(--text3);margin:30px 0 0;line-height:1.6}
footer{border-top:1px solid var(--border);margin-top:40px;padding:26px 20px;text-align:center;font-size:12.5px;color:var(--text3)}footer a{color:var(--text2);margin:0 6px}
@media(max-width:720px){.nav .lk a:not(.pro){display:none}.carte{flex-wrap:wrap}.act{width:100%;flex-direction:column;align-items:stretch;gap:10px}.act .claim{white-space:normal;display:block;text-align:center;padding:10px 12px;border:1px solid rgba(212,168,67,.4);border-radius:12px}.act .btn{text-align:center}.act .btn2{text-align:center;white-space:normal}.atouts{grid-template-columns:1fr}.villes{columns:2}}
</style></head><body>
<div class="nav"><a class="logo" href="/"><img src="${LX_ANN_LOGO}" width="34" height="34" alt="Luxyra"> Luxyra</a><div class="lk"><a href="/recherche">Trouver un pro</a><a href="/coiffeur">Coiffeurs</a><a href="/institut-de-beaute">Instituts</a><a href="/onglerie">Ongles</a><a href="/extension-de-cils">Cils</a><a class="pro" href="/pro">Je suis un pro</a></div></div>
${body}
<footer><a class="logo" href="/" style="justify-content:center;font-size:20px;margin-bottom:10px"><img src="${LX_ANN_LOGO}" width="28" height="28" alt="Luxyra"> Luxyra</a>
<div><a href="/recherche">Trouver un pro</a>·<a href="/pro">Espace pro</a>·<a href="/tarifs">Tarifs</a>·<a href="/mentions-legales">Mentions légales</a>·<a href="/politique-confidentialite">Confidentialité</a></div>
<div style="margin-top:8px">© Luxyra — réservation en ligne et caisse pour les professionnels de la beauté et du bien-être</div></footer>
</body></html>`;
}
function lxAnnReponse(html, status) {
  return new Response(html, { status: status || 200, headers: { "Content-Type": "text/html;charset=UTF-8", "Cache-Control": "public, max-age=600" } });
}
function lxAnnEtoiles(n) { const v = Math.round(Number(n) || 0); return "★★★★★".slice(0, v) + "☆☆☆☆☆".slice(0, 5 - v); }

// 2026-10-14 audit : engagements affichés pour UN établissement, d'après ses réglages réels
// (site_config.confirmation_auto, politique_annulation lue par lxPolitiqueHeures ; domicile = toujours validé par le pro).
function lxAnnEngagements(cfg, salon) {
  cfg = cfg || {};
  const domicile = String((salon && salon.mode_activite) || "") === "domicile";
  const immediate = cfg.confirmation_auto === true && !domicile;
  const h = lxPolitiqueHeures(cfg.politique_annulation);
  const tags = [immediate ? "Confirmation immédiate" : "Confirmation par l'établissement"];
  if (h === 0) tags.push("Annulation en ligne");
  else if (h > 0) tags.push(`Annulation en ligne jusqu'à ${h >= 24 && h % 24 === 0 ? (h / 24) + (h / 24 > 1 ? " jours" : " jour") : h + " h"} avant`);
  const phrase = immediate ? "Confirmation immédiate par e-mail." : "Votre demande est confirmée par l'établissement ; vous êtes prévenu par e-mail.";
  return { immediate, tags, phrase };
}
async function lxAnnuairePage(metierSlug, villeSlug) {
  const M = LX_ANN_METIERS[metierSlug];
  if (!M) return null;
  // ---- Liste des villes ----
  if (!villeSlug) {
    const villes = (await lxAnnRpc("annuaire_villes2", { p_source: M.source || metierSlug, p_motif: M.motif || null, p_lx: M.luxyra })) || [];
    const parDep = {};
    for (const v of villes) { (parDep[v.departement] = parDep[v.departement] || []).push(v); }
    let body = `<section class="hero"><div class="wrap"><div class="fil"><a href="/">Accueil</a> › ${lxEsc(M.pluriel)}</div><h1>${lxEsc(M.pluriel)} <em>près de chez vous</em></h1><p class="sous">Trouvez des ${lxEsc(M.phrase)} dans votre ville et réservez en ligne, 24 h/24, chez les établissements Luxyra.</p></div></section><div class="wrap">`;
    for (const dep of Object.keys(parDep).sort()) {
      body += `<h2>Département ${lxEsc(dep)}</h2><div class="villes">` + parDep[dep].map((v) => `<a href="/${metierSlug}/${lxEsc(v.ville_slug)}">${lxEsc(M.titre)} à ${lxEsc(v.ville)} <span>(${v.n})</span></a>`).join("") + `</div>`;
    }
    if (!villes.length) body += `<p class="sous" style="margin-top:30px">La liste est en cours de préparation.</p>`;
    body += `</div>`;
    return lxAnnReponse(lxAnnPage({ title: `${M.pluriel} : trouvez un professionnel et réservez en ligne | Luxyra`, desc: `${M.pluriel} par ville : adresses, avis et réservation en ligne 24 h/24 chez les établissements Luxyra.`, canonical: `https://luxyra.fr/${metierSlug}`, robots: villes.length ? null : "noindex,follow", body }), villes.length ? 200 : 404);
  }
  // ---- Page d'une ville ----
  const etabs = (await lxAnnRpc("annuaire_ville2", { p_source: M.source || metierSlug, p_ville_slug: villeSlug, p_motif: M.motif || null })) || [];
  const lx = [];
  try {
    const rows = await lxSeoFetch(`salons_public?or=(metier.in.(${M.luxyra.join(",")}),metiers_autres.ov.{${M.luxyra.join(",")}})&select=id,nom,slug,adresse,cp,ville,note_moyenne,nb_avis,mode_activite,sous_titre&limit=500`); // 2026-10-13 : métiers secondaires inclus
    // 2026-10-13 : site désactivé par l'établissement -> absent de l'annuaire
    let off = new Set();
    try { off = new Set(((await lxSeoFetch(`site_config_public?site_actif=eq.false&select=salon_id&limit=1000`)) || []).map((x) => x.salon_id)); } catch (_) {}
    for (const s of (rows || [])) if (s.slug && !off.has(s.id) && lxAnnSlug(s.ville) === villeSlug) lx.push(s);
    // 2026-10-14 audit : réglages réels de chaque établissement (confirmation automatique, annulation en ligne)
    if (lx.length) {
      try {
        const cf = (await lxSeoFetch(`site_config_public?salon_id=in.(${lx.map((x) => x.id).join(",")})&select=salon_id,confirmation_auto,politique_annulation&limit=500`)) || [];
        const parId = {}; for (const c of cf) parId[c.salon_id] = c;
        for (const x of lx) x._cfg = parId[x.id] || {};
      } catch (_) {}
      // 14/12/2026 : 3 premières prestations visibles sur le site de l'établissement (son propre ordre), avec leur tarif
      try {
        const sv = (await lxSeoFetch(`services?salon_id=in.(${lx.map((x) => x.id).join(",")})&or=(actif.is.null,actif.eq.true)&select=salon_id,nom,prix,ordre,show_site,prix_sur_devis,prix_a_partir_de&order=ordre.asc.nullslast,id.asc&limit=1000`)) || [];
        const parS = {};
        for (const v of sv) {
          if (v.show_site === false || v.prix_sur_devis === true || !(Number(v.prix) > 0) || !String(v.nom || "").trim()) continue;
          (parS[v.salon_id] = parS[v.salon_id] || []).length < 3 && parS[v.salon_id].push(v);
        }
        for (const x of lx) x._prest = parS[x.id] || [];
      } catch (_) {}
    }
  } catch (_) {}
  const lxIds = new Set(lx.map((s) => s.id));
  const autres = etabs.filter((e) => !e.salon_id || !lxIds.has(e.salon_id));
  const total = lx.length + autres.length;
  const villeNom = (etabs[0] && etabs[0].ville) || (lx[0] && lx[0].ville) || villeSlug.replace(/-/g, " ");
  const dep = (etabs[0] && etabs[0].departement) || (lx[0] && String(lx[0].cp || "").slice(0, 2)) || "";
  if (!total) {
    return lxAnnReponse(lxAnnPage({ title: `${M.titre} à ${villeNom} | Luxyra`, desc: "", robots: "noindex,follow", body: `<section class="hero"><div class="wrap"><h1>${lxEsc(M.titre)} à <em>${lxEsc(villeNom)}</em></h1><p class="sous">Aucun établissement trouvé pour cette ville. <a href="/${metierSlug}">Voir toutes les villes</a>.</p></div></section>` }), 404);
  }
  const canonical = `https://luxyra.fr/${metierSlug}/${villeSlug}`;
  let body = `<section class="hero"><div class="wrap"><div class="fil"><a href="/">Accueil</a> › <a href="/${metierSlug}">${lxEsc(M.pluriel)}</a> › ${lxEsc(villeNom)}</div>`;
  body += `<h1>${lxEsc(M.titre)} à <em>${lxEsc(villeNom)}</em></h1>`;
  body += `<p class="sous">Comparez les ${lxEsc(M.phrase)} de ${lxEsc(villeNom)}${lx.length ? " et prenez rendez-vous en ligne en quelques secondes" : ""}.</p>`;
  body += `<div class="chips"><span class="chip"><b>${total}</b> établissement${total > 1 ? "s" : ""}</span>${lx.length ? `<span class="chip"><b>${lx.length}</b> réservable${lx.length > 1 ? "s" : ""} en ligne</span>${lx.every((x) => lxAnnEngagements(x._cfg, x).immediate) ? `<span class="chip">Confirmation immédiate</span>` : ""}<span class="chip">Sans frais pour vous</span>` : ""}</div></div></section><div class="wrap">`;
  if (lx.length) {
    body += `<h2>Réserver en ligne <small>disponibles 24 h/24</small></h2>`;
    for (const s of lx) {
      const note = Number(s.note_moyenne) > 0 && Number(s.nb_avis) > 0 ? `<span class="stars">${lxAnnEtoiles(s.note_moyenne)}</span> <span style="font-size:12.5px;color:var(--text2)">${Number(s.note_moyenne).toFixed(1).replace(".", ",")} · ${s.nb_avis} avis</span>` : "";
      const adr = String(s.mode_activite || "") === "domicile" ? `À domicile · ${lxEsc(s.ville || villeNom)}` : lxEsc(lxAnnAdr([s.adresse, s.cp, s.ville].filter(Boolean).join(" ")));
      body += `<div class="carte lx"><div class="lxb">✓ RÉSERVATION EN LIGNE</div><div class="av">${lxEsc(lxAnnInit(s.nom))}</div><div class="ct"><div class="nm"><a href="/${lxEsc(s.slug)}">${lxEsc(s.nom)}</a> ${note}</div><div class="ad">${adr}</div><div class="tags"><span class="tag">Réservation 24 h/24</span>${lxAnnEngagements(s._cfg, s).tags.map((t) => `<span class="tag">${lxEsc(t)}</span>`).join("")}</div>${(s._prest && s._prest.length) ? `<div class="pr">${s._prest.map((v) => `<span>${lxEsc(lxAnnPrest(v.nom))} <b>${v.prix_a_partir_de ? "à partir de " : ""}${lxEsc(lxAnnPrix(v.prix))}</b></span>`).join("")}</div>` : ""}</div><div class="act"><a class="btn" href="/${lxEsc(s.slug)}/reserver">Réserver</a><a class="btn2" href="/${lxEsc(s.slug)}">Voir le salon</a></div></div>`;
    }
  }
  if (autres.length) {
    body += `<h2>${lxEsc(lx.length ? "Autres établissements" : M.pluriel)} à ${lxEsc(villeNom)}</h2>`;
    for (const e of autres) {
      const q = `siret=${encodeURIComponent(e.siret)}`;
      body += `<div class="carte"><div class="av">${lxEsc(lxAnnInit(e.nom))}</div><div class="ct"><div class="nm">${lxEsc(lxAnnNom(e.nom))}</div><div class="ad">${lxEsc(lxAnnAdr([e.adresse, e.cp, e.ville].filter(Boolean).join(" ")))}</div><div class="tags"><span class="tag g">Réservation en ligne pas encore disponible</span></div></div><div class="act"><a class="claim" href="/annuaire-gerant?${q}" rel="nofollow">C'est votre établissement ? Activez la réservation →</a><a href="#" class="btn2" style="font-size:11.5px;color:var(--text3)" onclick="lxFerme(this,'${lxEsc(e.siret)}');return false;" rel="nofollow">Établissement fermé ? Le signaler</a></div></div>`;
    }
  }
  body += `<h2>Pourquoi réserver avec Luxyra</h2><div class="atouts"><div class="at"><i>⏱</i><b>En quelques secondes</b><span>Choisissez la prestation et l'horaire, 24 h/24, même quand le salon est fermé.</span></div><div class="at"><i>🔔</i><b>Confirmation par e-mail</b><span>Vous êtes prévenu dès que le rendez-vous est confirmé (tout de suite ou après validation par l'établissement, selon ses réglages), et un rappel arrive avant le rendez-vous si l'établissement l'a activé.</span></div><div class="at"><i>📱</i><b>Tout au même endroit</b><span>Retrouvez vos rendez-vous depuis votre espace ou l'application, et annulez-les en ligne quand l'établissement le permet.</span></div></div>`;
  const faq = [
    [`Comment prendre rendez-vous chez un ${M.titre.toLowerCase()} à ${villeNom} ?`, lx.length ? `Choisissez un établissement marqué « Luxyra » ci-dessus et cliquez sur « Réserver » : vous voyez les disponibilités en temps réel et recevez la confirmation par e-mail (immédiate ou après validation par l'établissement, selon ses réglages).` : `Les établissements listés ci-dessus ne proposent pas encore la réservation en ligne sur Luxyra : contactez-les directement. Dès qu'un établissement l'active, un bouton « Réserver » apparaît sur cette page.`],
    [`Combien d'établissements à ${villeNom} ?`, `${total} établissement${total > 1 ? "s" : ""} ${total > 1 ? "sont référencés" : "est référencé"} à ${villeNom}, dont ${lx.length} réservable${lx.length > 1 ? "s" : ""} en ligne.`],
    [`La réservation en ligne est-elle payante ?`, `Non, réserver sur Luxyra est gratuit pour vous. Certains établissements demandent un acompte, indiqué clairement avant la confirmation.`],
  ];
  body += `<h2>Questions fréquentes</h2><div class="faq">` + faq.map(([q, r]) => `<details><summary>${lxEsc(q)}</summary><p>${lxEsc(r)}</p></details>`).join("") + `</div>`;
  body += `<div class="bande"><div><b>Vous êtes ${M.titre === "Coiffeur" ? "coiffeur" : "professionnel"} à ${lxEsc(villeNom)} ?</b><span>Apparaissez en tête de cette page avec un bouton « Réserver ». Réservation en ligne sans commission, rappels SMS, caisse conforme. Essai gratuit 14 jours.</span></div><a class="btn" href="${M.logiciel}">Découvrir Luxyra</a></div>`;
  try {
    const villes = ((await lxAnnRpc("annuaire_villes2", { p_source: M.source || metierSlug, p_motif: M.motif || null, p_lx: M.luxyra })) || []).filter((v) => v.departement === dep && v.ville_slug !== villeSlug).slice(0, 30);
    if (villes.length) body += `<h2>${lxEsc(M.pluriel)} dans les villes proches</h2><div class="villes">` + villes.map((v) => `<a href="/${metierSlug}/${lxEsc(v.ville_slug)}">${lxEsc(M.titre)} à ${lxEsc(v.ville)} <span>(${v.n})</span></a>`).join("") + `</div>`;
  } catch (_) {}
  body += `<script>async function lxFerme(el,siret){if(!confirm("Cet établissement est fermé ? Votre signalement sera vérifié avant tout retrait.")) return false;try{var r=await fetch('/api/annuaire/signaler',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({siret:siret})});var d=await r.json();if(d&&d.ok){el.textContent=d.masque?"Merci, c’est noté : retiré de la liste.":"Merci, c’est noté : nous allons vérifier.";el.onclick=function(){return false;};var c=el.closest('.carte');if(d.masque&&c)c.style.opacity='.35';}}catch(e){}return false;}</script>`;
  body += `<p class="src">Liste établie à partir des établissements inscrits sur Luxyra et de la base publique des entreprises (Sirene, INSEE — données ouvertes), mise à jour chaque mois. Seuls les établissements en activité, à diffusion publique et disposant d'une enseigne sont affichés.</p></div>`;
  const items = [...lx.map((s) => ({ "@type": M.schema, name: s.nom, url: `https://luxyra.fr/${s.slug}`, address: { "@type": "PostalAddress", streetAddress: String(s.mode_activite || "") === "domicile" ? "" : (s.adresse || ""), postalCode: s.cp || "", addressLocality: s.ville || villeNom, addressCountry: "FR" } })),
    ...autres.map((e) => ({ "@type": M.schema, name: e.nom, address: { "@type": "PostalAddress", streetAddress: e.adresse || "", postalCode: e.cp || "", addressLocality: e.ville, addressCountry: "FR" } }))];
  const ld = { "@context": "https://schema.org", "@graph": [
    { "@type": "BreadcrumbList", itemListElement: [ { "@type": "ListItem", position: 1, name: "Accueil", item: "https://luxyra.fr/" }, { "@type": "ListItem", position: 2, name: M.pluriel, item: `https://luxyra.fr/${metierSlug}` }, { "@type": "ListItem", position: 3, name: villeNom, item: canonical } ] },
    { "@type": "ItemList", name: `${M.titre} à ${villeNom}`, numberOfItems: items.length, itemListElement: items.slice(0, 100).map((it, i) => ({ "@type": "ListItem", position: i + 1, item: it })) },
    { "@type": "FAQPage", mainEntity: faq.map(([q, r]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: r } })) } ] };
  const title = `${M.titre} à ${villeNom}${lx.length ? " : réserver en ligne" : ""} (${total} adresse${total > 1 ? "s" : ""}) | Luxyra`;
  const desc = `${M.titre} à ${villeNom}${dep ? " (" + dep + ")" : ""} : ${total} établissement${total > 1 ? "s" : ""}${lx.length ? `, dont ${lx.length} réservable${lx.length > 1 ? "s" : ""} en ligne 24 h/24 avec confirmation immédiate` : ""}. Adresses et prise de rendez-vous sur Luxyra.`;
  return lxAnnReponse(lxAnnPage({ title, desc, canonical, ld, body }));
}

// Page « C'est votre établissement ? » : d'abord activer la réservation ; le retrait reste possible en bas.
async function lxAnnuaireGerantPage(url) {
  const siret = String(url.searchParams.get("siret") || "").replace(/\D/g, "").slice(0, 14);
  const f = siret.length === 14 ? (((await lxAnnRpc("annuaire_fiche", { p_siret: siret })) || [])[0] || null) : null;
  const M = (f && LX_ANN_METIERS[f.metier]) || LX_ANN_METIERS["coiffeur"];
  const nom = f ? f.nom : "votre établissement";
  const insc = `/inscription?siret=${encodeURIComponent(siret)}${f ? `&nom=${encodeURIComponent(f.nom)}&metier=${M.metierLx}` : ""}`;
  let body = `<section class="hero"><div class="wrap">${f ? `<div class="fil"><a href="/${f.metier}/${lxEsc(f.ville_slug)}">← ${lxEsc(M.titre)} à ${lxEsc(f.ville)}</a></div>` : ""}`;
  body += `<h1>Activez la réservation en ligne pour <em>${lxEsc(nom)}</em></h1>`;
  body += `<p class="sous">Vos clients vous cherchent sur Google et sur Luxyra. Avec Luxyra, ils réservent en ligne 24 h/24 et votre établissement passe en tête de la page${f ? ` « ${lxEsc(M.titre)} à ${lxEsc(f.ville)} »` : ""}, avec un bouton « Réserver ».</p>`;
  body += `<div style="display:flex;gap:12px;flex-wrap:wrap;margin-top:22px"><a class="btn" rel="nofollow" href="${insc}">Essayer gratuitement 14 jours</a><a class="btn" style="background:transparent;color:var(--gold)!important;border:1px solid rgba(212,168,67,.5)" href="/demo">Voir la démo</a></div>`;
  body += `<div class="chips"><span class="chip">Sans carte bancaire</span><span class="chip">Sans commission sur vos réservations</span><span class="chip">Dès <b>14,99 €</b>/mois</span><span class="chip">Sans engagement</span></div></div></section><div class="wrap">`;
  body += `<h2>Tout ce qu'il faut à votre établissement</h2><div class="atouts">
<div class="at"><i>📅</i><b>Réservation en ligne</b><span>Vos clients réservent 24 h/24 sur votre page, sur Google et dans l'application Luxyra. Acompte ou empreinte bancaire possibles.</span></div>
<div class="at"><i>🔔</i><b>Moins de rendez-vous oubliés</b><span>Confirmation immédiate et rappels automatiques par SMS et e-mail.</span></div>
<div class="at"><i>🧾</i><b>Caisse conforme</b><span>Caisse conforme à la loi anti-fraude TVA, clôtures, fidélité, bons cadeaux, statistiques.</span></div>
<div class="at"><i>⭐</i><b>Avis clients</b><span>Une invitation à laisser un avis après chaque rendez-vous, affichée sur votre page.</span></div>
<div class="at"><i>🌐</i><b>Votre site inclus</b><span>Une page à votre nom, prête pour Google, avec vos prestations, horaires et photos.</span></div>
<div class="at"><i>🤝</i><b>On vous aide</b><span>Migration gratuite de vos données et assistance en français. Écrivez-nous : <a href="mailto:contact@luxyra.fr">contact@luxyra.fr</a>.</span></div></div>`;
  body += `<div class="bande"><div><b>Prêt en quelques minutes</b><span>Créez votre espace, ajoutez vos prestations et vos horaires : la réservation est en ligne immédiatement.</span></div><a class="btn" rel="nofollow" href="${insc}">Commencer gratuitement</a></div>`;
  body += `<p class="src" style="margin-top:40px">Votre établissement apparaît dans l'annuaire Luxyra à partir de la base publique des entreprises (Sirene). Vous ne souhaitez pas y figurer ? <a rel="nofollow" href="/annuaire-retrait${siret ? "?siret=" + siret : ""}" rel="nofollow" style="color:var(--text2);text-decoration:underline">Retirer cet établissement de l'annuaire</a>.</p></div>`;
  return lxAnnReponse(lxAnnPage({ title: `Activer la réservation en ligne pour ${nom} | Luxyra`, desc: `Activez la réservation en ligne pour ${nom} : réservation 24 h/24, rappels SMS, caisse conforme, sans commission. Essai gratuit 14 jours.`, robots: "noindex,follow", body }));
}

function lxAnnuaireRetraitPage(url) {
  const siret = String(url.searchParams.get("siret") || "").replace(/\D/g, "").slice(0, 14);
  const body = `<section class="hero"><div class="wrap"><h1>Retirer un établissement <em>de l'annuaire</em></h1>
<p class="sous">Les pages « Coiffeur à … », « Institut de beauté à … » présentent les établissements en activité d'après la base publique des entreprises (Sirene). Vous êtes le gérant et ne souhaitez pas apparaître ? Indiquez le SIRET de l'établissement (14 chiffres) et votre email : vous recevrez un lien de confirmation, puis la demande est vérifiée par notre équipe (sous 72 h).</p></div></section>
<div class="wrap"><div class="carte" style="display:block;margin-top:26px"><label style="font-size:13px;color:var(--text2)">SIRET de l'établissement</label><br><input id="s" inputmode="numeric" maxlength="14" value="${lxEsc(siret)}" style="width:100%;max-width:340px;padding:11px;border-radius:10px;border:1px solid #2a2a35;background:#0b0b10;color:#fff;font-size:16px;margin:6px 0 12px"><br>
<label style="font-size:13px;color:var(--text2)">E-mail (obligatoire, pour confirmer la demande)</label><br><input id="e" type="email" maxlength="120" style="width:100%;max-width:340px;padding:11px;border-radius:10px;border:1px solid #2a2a35;background:#0b0b10;color:#fff;font-size:15px;margin:6px 0 14px"><br>
<button class="btn" style="border:none;cursor:pointer" onclick="lxRet()">Retirer cet établissement</button><div id="m" style="margin-top:12px;font-size:14px"></div></div>
<p class="sous" style="margin-top:18px">Vous préférez que vos clients puissent réserver en ligne ? <a rel="nofollow" href="/annuaire-gerant${siret ? "?siret=" + siret : ""}">Activez la réservation gratuitement</a>.</p></div>
<script>async function lxRet(){var s=document.getElementById('s').value.replace(/\\D/g,''),m=document.getElementById('m');if(s.length!==14){m.textContent='Le SIRET doit contenir 14 chiffres.';m.style.color='#f87171';return;}
try{var r=await fetch('/api/annuaire/retrait',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({siret:s,email:document.getElementById('e').value||''})});var d=await r.json();
if(d&&d.ok){m.textContent='✅ '+(d.message||'Un email de confirmation a été envoyé.');m.style.color='#7fc97f';}else{m.textContent=(d&&d.err)||'Erreur, réessayez.';m.style.color='#f87171';}}catch(e){m.textContent='Erreur réseau, réessayez.';m.style.color='#f87171';}}</script>`;
  return lxAnnReponse(lxAnnPage({ title: "Retirer un établissement de l'annuaire | Luxyra", desc: "Demander le retrait d'un établissement des pages annuaire de Luxyra.", robots: "noindex,follow", body }));
}

// 2026-10-14 : lien reçu par email -> confirmation de la demande de retrait (RPC service annuaire_retrait_confirmer)
async function lxAnnuaireRetraitConfirmerPage(url, env) {
  const t = String(url.searchParams.get("t") || "");
  let msg = "Lien invalide ou expiré.";
  if (/^[0-9a-f]{64}$/.test(t)) {
    try {
      const r = await lxRpcService(env, "annuaire_retrait_confirmer", { p_token: t });
      if (r.ok && r.data && r.data.ok) msg = r.data.masque ? "✅ C'est confirmé : l'établissement n'apparaît plus dans l'annuaire (mise à jour des pages sous quelques minutes)." : "✅ Demande confirmée : elle sera vérifiée par notre équipe sous 72 h.";
      else if (r.ok && r.data && r.data.err) msg = r.data.err;
    } catch (_) { msg = "Service indisponible, réessayez."; }
  }
  const body = `<section class="hero"><div class="wrap"><h1>Retrait <em>de l'annuaire</em></h1><p class="sous">${lxEsc(msg)}</p></div></section>`;
  return lxAnnReponse(lxAnnPage({ title: "Retrait de l'annuaire | Luxyra", desc: "Confirmation de retrait de l'annuaire Luxyra.", robots: "noindex,nofollow", body }));
}

// Renvoie { head, body } ou null. NE JETTE JAMAIS.
async function lxBuildSalonSeo(slug, reserverIntent) {
  try {
    const rows = await lxSeoFetch(
      `salons_public?slug=eq.${encodeURIComponent(slug)}` +
      `&select=id,nom,sous_titre,metier,mode_activite,adresse,cp,ville,tel,email,logo,site_web,latitude,longitude,note_moyenne,nb_avis&limit=1`
    );
    if (!Array.isArray(rows)) return null;          // erreur / délai : page normale, rien de plus
    if (!rows[0]) {                                  // 2026-10-12 : adresse inconnue ou établissement fermé
      // ancienne adresse d'un salon renommé -> redirection permanente vers la nouvelle
      const al = await lxSeoFetch(`salon_slug_aliases?slug=eq.${encodeURIComponent(slug)}&select=salon_id&limit=1`);
      if (Array.isArray(al) && al[0] && al[0].salon_id) {
        const cur = await lxSeoFetch(`salons_public?id=eq.${encodeURIComponent(al[0].salon_id)}&select=slug&limit=1`);
        if (Array.isArray(cur) && cur[0] && cur[0].slug && cur[0].slug !== slug) return { notFound: true, redirect: cur[0].slug };
      }
      return { notFound: true };
    }
    const s = rows[0];

    const [cfgRows, svcRows] = await Promise.all([
      lxSeoFetch(
        `site_config_public?salon_id=eq.${encodeURIComponent(s.id)}` + /* 01/11 : lecture publique par la vue (S3) */
        `&select=horaires_salon,description_salon,slogan,site_actif,reservation_active,photo_hero,confirmation_auto,politique_annulation&limit=1`
      ),
      lxSeoFetch(
        `services?salon_id=eq.${encodeURIComponent(s.id)}&actif=eq.true&show_site=eq.true` +
        // 2026-10-15 : select=* -> prix_sur_devis / prix_a_partir_de lus s'ils existent (aucune erreur avant le SQL apartir.sql)
        `&select=*&order=ordre.asc.nullslast,nom.asc&limit=60`
      ),
    ]);
    const cfg = (Array.isArray(cfgRows) && cfgRows[0]) ? cfgRows[0] : {};

    // Site explicitement desactive par le salon => on n'indexe rien.
    if (cfg.site_actif === false) return { notFound: true };

    const services = Array.isArray(svcRows) ? svcRows : [];
    const m = LX_METIER[s.metier] || LX_SEO_FALLBACK_METIER;

    const nom = s.nom || "Salon";
    const sousTitre = s.sous_titre || "";
    const ville = s.ville || "";
    const cp = s.cp || "";
    // 2026-10-10 : pro 100 % à domicile -> adresse personnelle et position exacte jamais publiées
    const _domicileSeul = String(s.mode_activite || "").toLowerCase() === "domicile";
    const adresse = _domicileSeul ? "" : (s.adresse || "");
    const canonical = `https://luxyra.fr/${slug}`;
    const image =
      lxSeoImage(cfg.photo_hero) ||
      lxSeoImage(s.logo) ||
      "https://luxyra.fr/luxyra-logo.png";

    // ---- Titre (unique par salon, metier + ville = la requete locale visee) ----
    const lieu = ville ? ` à ${ville}` : "";
    // 14/12/2026 : titre de 60 caractères au plus (au-delà, Google le coupe) — la fin est raccourcie, jamais le nom ni la ville
    const lxTitreCourt = (liste) => liste.find((t) => t.length <= 60) || liste[liste.length - 1];
    const title = reserverIntent
      ? lxTitreCourt([`Réserver chez ${nom} — ${m.noun}${lieu} | Prendre rendez-vous`, `Réserver chez ${nom} — ${m.noun}${lieu}`, `Réserver chez ${nom}${lieu}`])
      : lxTitreCourt([`${nom} — ${m.noun}${lieu} | Réserver en ligne`, `${nom} — ${m.noun}${lieu} | Réserver`, `${nom} — ${m.noun}${lieu}`]);

    // ---- Description (~150 car., naturelle) ----
    let desc = `${nom}${sousTitre ? ", " + sousTitre : ""}, ${m.noun.toLowerCase()}${lieu}${cp ? " (" + cp + ")" : ""}. `
             + `Réservez votre rendez-vous en ligne 24h/24, confirmation immédiate.`;
    if (desc.length > 160) desc = desc.slice(0, 157).replace(/\s+\S*$/, "") + "…";

    // ---- Horaires : format REEL {"0":null,"1":{"o":"09:00","c":"18:00"}} ----
    const ohSchema = [];
    const ohRows = [];
    try {
      const h = cfg.horaires_salon;
      if (h && typeof h === "object") {
        for (let d = 0; d < 7; d++) {
          const v = h[String(d)] != null ? h[String(d)] : h[d];
          if (v && v.o && v.c) {
            ohSchema.push({
              "@type": "OpeningHoursSpecification",
              dayOfWeek: `https://schema.org/${LX_SEO_DOW_SCHEMA[d]}`,
              opens: String(v.o),
              closes: String(v.c),
            });
            ohRows.push(`<li>${LX_SEO_DOW_FR[d]} : ${lxEsc(v.o)} – ${lxEsc(v.c)}</li>`);
          } else {
            ohRows.push(`<li>${LX_SEO_DOW_FR[d]} : Fermé</li>`);
          }
        }
      }
    } catch (_) {}

    // ---- Prestations ----
    const offers = [];
    const svcRowsHtml = [];
    let minP = Infinity, maxP = -Infinity;
    for (const sv of services) {
      if (!sv || !sv.nom || sv.prix == null) continue;
      const prix = Number(sv.prix);
      if (!isFinite(prix)) continue;
      // 2026-10-15 : « sur devis » = aucun prix publié ; « à partir de » = prix minimum (priceSpecification.minPrice)
      const devis = sv.prix_sur_devis === true;
      const apartir = !devis && sv.prix_a_partir_de === true;
      if (!devis) {
        if (prix < minP) minP = prix;
        if (prix > maxP) maxP = prix;
      }
      let dureeMin = 0;
      if (Array.isArray(sv.phases)) {
        for (const p of sv.phases) { if (p && typeof p.d === "number") dureeMin += p.d; }
      }
      const item = {
        "@type": "Service",
        name: String(sv.nom),
        serviceType: sv.categorie || m.label,
        provider: { "@type": m.schema, name: nom },
      };
      if (dureeMin > 0) item.estimatedDuration = `PT${dureeMin}M`;
      const offer = {
        "@type": "Offer",
        itemOffered: item,
        availability: "https://schema.org/InStock",
        url: `${canonical}#reserver`,
      };
      if (devis) {
        offer.description = "Prix sur devis";
      } else if (apartir) {
        offer.priceCurrency = "EUR";
        offer.priceSpecification = { "@type": "PriceSpecification", minPrice: prix.toFixed(2), priceCurrency: "EUR" };
        offer.description = `À partir de ${prix.toFixed(2).replace(".", ",")} €`;
      } else {
        offer.price = prix.toFixed(2);
        offer.priceCurrency = "EUR";
      }
      offers.push(offer);
      const prixTxt = devis ? "Sur devis" : `${apartir ? "à partir de " : ""}${prix.toFixed(2).replace(".", ",")} €`;
      svcRowsHtml.push(
        `<li>${lxEsc(sv.nom)}${sv.categorie ? ` <em>(${lxEsc(sv.categorie)})</em>` : ""} — ${prixTxt}${dureeMin > 0 ? ` · ${dureeMin} min` : ""}</li>`
      );
    }
    const priceRange = (isFinite(minP) && isFinite(maxP))
      ? `${Math.round(minP)}€ - ${Math.round(maxP)}€`
      : "€€";

    // ---- JSON-LD ----
    const ld = {
      "@context": "https://schema.org",
      "@type": m.schema,
      "@id": canonical,
      name: nom,
      url: canonical,
      image: image,
      priceRange: priceRange,
      currenciesAccepted: "EUR",
    };
    if (sousTitre) ld.alternateName = nom + " " + sousTitre;
    if (cfg.description_salon) ld.description = String(cfg.description_salon).slice(0, 900);
    else if (cfg.slogan) ld.description = String(cfg.slogan);
    if (adresse || ville || cp) {
      ld.address = {
        "@type": "PostalAddress",
        streetAddress: adresse,
        postalCode: cp,
        addressLocality: ville,
        addressCountry: "FR",
      };
    }
    if (s.tel) ld.telephone = String(s.tel);
    if (s.email) ld.email = String(s.email);
    if (s.site_web) ld.sameAs = [String(s.site_web)];
    if (!_domicileSeul && s.latitude != null && s.longitude != null) {
      const la = Number(s.latitude), lo = Number(s.longitude);
      if (isFinite(la) && isFinite(lo)) ld.geo = { "@type": "GeoCoordinates", latitude: la, longitude: lo };
    }
    if (Number(s.note_moyenne) > 0 && Number(s.nb_avis) > 0) {
      ld.aggregateRating = {
        "@type": "AggregateRating",
        ratingValue: Number(s.note_moyenne),
        reviewCount: Number(s.nb_avis),
      };
    }
    if (ohSchema.length) ld.openingHoursSpecification = ohSchema;
    if (cfg.reservation_active !== false) {
      ld.potentialAction = {
        "@type": "ReserveAction",
        name: "Prendre rendez-vous",
        target: {
          "@type": "EntryPoint",
          urlTemplate: `${canonical}/reserver`,
          inLanguage: "fr-FR",
          actionPlatform: [
            "https://schema.org/DesktopWebPlatform",
            "https://schema.org/MobileWebPlatform",
          ],
        },
        result: { "@type": "Reservation", name: `Rendez-vous chez ${nom}` },
      };
    }
    if (offers.length) {
      // hasOfferCatalog seulement : dupliquer les 45 offres dans makesOffer
      // doublait le poids du <head> sans rien apporter a Google.
      ld.hasOfferCatalog = {
        "@type": "OfferCatalog",
        name: `Prestations ${ville ? "à " + ville : nom}`,
        itemListElement: offers,
      };
    }

    // ---- <head> ----
    const head =
      `<meta name="lx-ssr" content="1">\n` +
      `<title>${lxEsc(title)}</title>\n` +
      `<meta name="description" content="${lxEsc(desc)}">\n` +
      `<link rel="canonical" href="${lxEsc(canonical)}">\n` +
      `<meta name="robots" content="index,follow,max-image-preview:large,max-snippet:-1">\n` +
      `<meta property="og:type" content="business.business">\n` +
      `<meta property="og:site_name" content="Luxyra">\n` +
      `<meta property="og:locale" content="fr_FR">\n` +
      `<meta property="og:url" content="${lxEsc(canonical)}">\n` +
      `<meta property="og:title" content="${lxEsc(title)}">\n` +
      `<meta property="og:description" content="${lxEsc(desc)}">\n` +
      `<meta property="og:image" content="${lxEsc(image)}">\n` +
      `<meta name="twitter:card" content="summary_large_image">\n` +
      `<meta name="twitter:title" content="${lxEsc(title)}">\n` +
      `<meta name="twitter:description" content="${lxEsc(desc)}">\n` +
      `<meta name="twitter:image" content="${lxEsc(image)}">\n` +
      `<script id="ssr-ld-localbusiness" type="application/ld+json">${lxJsonLd(ld)}</script>\n`;

    // ---- Texte indexable (vrai HTML visible, efface par le JS au boot) ----
    let body = `<section id="lx-seo-content" style="max-width:920px;margin:0 auto;padding:40px 20px 60px;font-family:Georgia,'Times New Roman',serif;line-height:1.65;color:#d8d8dc">`;
    body += `<h1 style="font-size:28px;color:#c8a84e;margin:0 0 6px">${lxEsc(nom)} — ${lxEsc(m.noun)}${ville ? " à " + lxEsc(ville) : ""}</h1>`;
    if (sousTitre) body += `<p style="margin:0 0 18px;font-style:italic;color:#a9a9b2">${lxEsc(sousTitre)}</p>`;
    // 14/12/2026 : phrases complètes en français (mots du titre repris dans le texte, langue reconnue par les moteurs)
    const _nbP = svcRowsHtml.length;
    body += `<p>Bienvenue chez ${lxEsc(nom)}, ${lxEsc(m.noun.toLowerCase())}${ville ? " à " + lxEsc(ville) : ""}${cp ? " (" + lxEsc(cp) + ")" : ""}. Sur cette page, vous trouvez ${_nbP ? "les prestations proposées avec leurs tarifs et leurs durées, " : ""}${ohSchema.length ? "les horaires d'ouverture, " : ""}${adresse ? "l'adresse de l'établissement, " : ""}et vous pouvez réserver votre rendez-vous en ligne à tout moment.</p>`;
    if (cfg.slogan) body += `<p style="margin:0 0 18px;color:#a9a9b2">${lxEsc(cfg.slogan)}</p>`;
    if (cfg.description_salon) body += `<p>${lxEsc(cfg.description_salon)}</p>`;
    if (adresse || ville) {
      body += `<h2 style="font-size:20px;color:#c8a84e;margin:26px 0 8px">Adresse</h2>`;
      body += `<address style="font-style:normal">${adresse ? lxEsc(adresse) + ", " : ""}${cp ? lxEsc(cp) + " " : ""}${lxEsc(ville)}${ville ? ", " : ""}France</address>`;
      if (adresse && ville) body += `<p><a href="https://www.google.com/maps/dir/?api=1&amp;destination=${encodeURIComponent([adresse, cp, ville].filter(Boolean).join(" "))}" rel="noopener nofollow" style="color:#c8a84e">Voir l'itinéraire vers ${lxEsc(nom)}</a></p>`;
    }
    if (s.tel) {
      body += `<p><strong>Téléphone :</strong> <a href="tel:${lxEsc(String(s.tel).replace(/\s+/g, ""))}" style="color:#c8a84e">${lxEsc(s.tel)}</a></p>`;
    }
    if (ohSchema.length) {
      body += `<h2 style="font-size:20px;color:#c8a84e;margin:26px 0 8px">Horaires d'ouverture</h2>`;
      body += `<ul style="list-style:none;padding:0;margin:0">${ohRows.join("")}</ul>`;
    }
    if (svcRowsHtml.length) {
      body += `<h2 style="font-size:20px;color:#c8a84e;margin:26px 0 8px">Prestations et tarifs${ville ? " à " + lxEsc(ville) : ""}</h2>`;
      body += `<p>${lxEsc(nom)} vous propose ${_nbP} prestation${_nbP > 1 ? "s" : ""}${ville ? " à " + lxEsc(ville) : ""}${isFinite(minP) ? `, à partir de ${minP.toFixed(2).replace(".", ",")} €` : ""}. Chaque prestation peut être réservée en ligne.</p>`;
      body += `<ul style="padding-left:20px;margin:0">${svcRowsHtml.join("")}</ul>`;
    }
    body += `<h2 style="font-size:20px;color:#c8a84e;margin:26px 0 8px">Réservation en ligne</h2>`;
    // 2026-10-14 audit : promesses tirées des réglages de l'établissement (avant : « Confirmation immédiate » pour tous)
    body += `<p>Prenez rendez-vous chez <strong>${lxEsc(nom)}</strong>${ville ? " à " + lxEsc(ville) : ""} en ligne, 24h/24 et 7j/7. ${lxAnnEngagements(cfg, s).phrase}</p>`;
    body += `<p><a href="${lxEsc(canonical)}/reserver" style="display:inline-block;padding:14px 28px;background:#c8a84e;color:#0a0a0a;text-decoration:none;font-weight:700;border-radius:8px">Prendre rendez-vous</a></p>`;
    // 14/12/2026 : liens internes (annuaire de la ville, recherche, accueil)
    {
      const _prio = ["barbier", "onglerie", "extension-de-cils", "coiffeur", "institut-de-beaute", "spa-massage"];
      const _ann = _prio.find((k) => LX_ANN_METIERS[k] && LX_ANN_METIERS[k].luxyra.indexOf(s.metier) >= 0);
      const _vs = ville ? lxAnnSlug(ville) : "";
      const _liens = [];
      if (_ann && _vs) _liens.push(`<a href="/${_ann}/${_vs}" style="color:#c8a84e">${lxEsc(LX_ANN_METIERS[_ann].pluriel)} à ${lxEsc(ville)}</a>`);
      if (_ann) _liens.push(`<a href="/${_ann}" style="color:#c8a84e">${lxEsc(LX_ANN_METIERS[_ann].pluriel)} par ville</a>`);
      _liens.push(`<a href="/recherche" style="color:#c8a84e">Trouver un établissement près de chez vous</a>`);
      _liens.push(`<a href="/" style="color:#c8a84e">Réservation beauté en ligne</a>`);
      body += `<h2 style="font-size:20px;color:#c8a84e;margin:26px 0 8px">À découvrir également</h2><p>${_liens.join(" · ")}</p>`;
    }
    body += `<p style="font-size:12px;color:#7a7a84;margin-top:32px">Propulsé par <a href="https://luxyra.fr" style="color:#7a7a84">Luxyra</a> — caisse et réservation en ligne pour salons.</p>`;
    body += `</section>`;

    return { head, body };
  } catch (_) {
    return null; // Toute erreur => page servie telle qu'aujourd'hui.
  }
}

async function handleExistingRoutes(request, url, env) {
  const host = url.hostname;

  // ============================================================
  // SITEMAP DYNAMIQUE : proxy /sitemap.xml depuis l'edge function Supabase
  // (auto-update à chaque nouveau salon, pas besoin de toucher au repo)
  // ============================================================
  // 2026-10-15 (sitemap v18) : /sitemap.xml = INDEX de sitemaps ; enfants /sitemap-pages.xml,
  // /sitemap-salons.xml, /sitemap-annuaire-<métier>.xml (edge function « sitemap », ?part=…).
  // Erreur / délai -> 503 + Retry-After (Google garde la version précédente) : plus jamais de
  // « sitemap minimal » en 200 qui ferait croire à Google que le site n'a qu'une URL.
  {
    const _sm = url.pathname === "/sitemap.xml" ? "index"
      : (url.pathname.match(/^\/sitemap-(pages|salons|annuaire-[a-z0-9-]{2,40})\.xml$/) || [])[1];
    if (_sm) {
      const _indispo = () => new Response("Sitemap temporairement indisponible", {
        status: 503,
        headers: { "Content-Type": "text/plain; charset=utf-8", "Retry-After": "600", "Cache-Control": "no-store" },
      });
      try {
        const ctl = new AbortController();
        const t = setTimeout(() => ctl.abort(), 25000);
        let r;
        try {
          r = await fetch(`${CONFIG.SUPABASE_URL}/functions/v1/sitemap?part=${encodeURIComponent(_sm)}`, {
            // Cache edge 1 h pour les réponses 200 seulement (une erreur n'est jamais mise en cache)
            cf: { cacheTtlByStatus: { "200-299": 3600, "404": 600, "500-599": 0 }, cacheEverything: true },
            signal: ctl.signal,
          });
        } finally { clearTimeout(t); }
        if (r.status === 404) return new Response("Not found", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=600" } });
        if (!r.ok) return _indispo();
        const xml = await r.text();
        if (!/<(urlset|sitemapindex)[\s>]/.test(xml)) return _indispo();
        return new Response(xml, {
          status: 200,
          headers: {
            "Content-Type": "application/xml; charset=utf-8",
            "Cache-Control": "public, max-age=3600, s-maxage=3600",
            "X-Robots-Tag": "noindex",
          },
        });
      } catch (e) {
        return _indispo();
      }
    }
  }

  // ============================================================
  // ROBOTS.TXT servi en dur (sans pollution Cloudflare bot protection)
  // ============================================================
  if (url.pathname === "/robots.txt") {
    const txt = `# robots.txt — Luxyra
# https://luxyra.fr

User-agent: *
Allow: /
Disallow: /app
Disallow: /app.html
Disallow: /admin
Disallow: /admin.html
Disallow: /compte
Disallow: /compte.html
Disallow: /proposal
Disallow: /proposal.html
Disallow: /reset-password
Disallow: /reset-password.html
Disallow: /clear
Disallow: /clear.html
# 2026-10-12 : adresses techniques (API) et modèle brut des pages salons, jamais à indexer
Disallow: /api/
Disallow: /rest/
Disallow: /site.html
# 2026-10-26 : pages utilitaires de l'annuaire et liens de désinscription (sans intérêt dans Google, exploration économisée)
Disallow: /annuaire-gerant
Disallow: /annuaire-retrait
Disallow: /inscription?
Disallow: /s/
Disallow: /stop/

# Index de sitemaps (pages, établissements, annuaire par métier)
Sitemap: https://luxyra.fr/sitemap.xml
`;
    return new Response(txt, {
      status: 200,
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "public, max-age=3600, s-maxage=3600",
      },
    });
  }

  // Page de purge cache PWA — servie INLINE par le worker (bulletproof : independant
  // de GitHub Pages, toujours 200 + no-cache). Repond a /clear ET /clear.html.
  if (url.pathname === "/clear" || url.pathname === "/clear.html") {
    const clearHtml = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Luxyra - Mise a jour</title><style>body{font-family:system-ui,Arial,sans-serif;background:#0e0e12;color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;height:100vh;margin:0;text-align:center;padding:20px}h1{color:#c8a84e;font-weight:800;font-size:22px}#s{opacity:.75;font-size:14px;margin-top:10px}</style></head><body><h1>Mise a jour en cours...</h1><div id="s">Nettoyage du cache...</div><script>(async function(){var s=document.getElementById("s");try{if(navigator.serviceWorker){var regs=await navigator.serviceWorker.getRegistrations();for(var i=0;i<regs.length;i++){await regs[i].unregister();}}if(window.caches){var keys=await caches.keys();for(var j=0;j<keys.length;j++){await caches.delete(keys[j]);}}}catch(e){}try{var _ks=[];for(var z=0;z<localStorage.length;z++){var kk=localStorage.key(z);if(kk&&(kk.indexOf("_cp_")===0||kk.indexOf("_lx_")===0||kk==="caisseOpenDate"))_ks.push(kk);}for(var y=0;y<_ks.length;y++){try{localStorage.removeItem(_ks[y]);}catch(e){}}}catch(e){}s.textContent="Termine, redirection...";location.href="/app.html?_c="+Date.now();})();<\/script></body></html>`;
    return new Response(clearHtml, {
      status: 200,
      headers: { "Content-Type": "text/html;charset=UTF-8", "Cache-Control": "no-cache, no-store, must-revalidate", "Pragma": "no-cache" }
    });
  }

  if (host !== "luxyra.fr" && host !== "www.luxyra.fr" && host !== "admin.luxyra.fr" && host !== "vue.luxyra.fr" && host.endsWith(".luxyra.fr")) { // 31/10 : admin.luxyra.fr = administration, pas un site d'établissement
    const subdomain = host.replace(".luxyra.fr", "");
    if (url.pathname !== "/" && url.pathname !== "/index.html" && url.pathname !== "/site.html") {
      return Response.redirect(`https://luxyra.fr${url.pathname}${url.search}`, 302);
    }
    const res = await fetch(`https://luxyra-fr.github.io/luxyra.fr/site.html`, { cf: { cacheTtlByStatus: { "200-299": 120, "404": 0, "500-599": 0 }, cacheEverything: true } }) /* 03/11/2026 (audit D) : cache court 2 min */;
    let html = await res.text();
    html = html.replace("</head>", `<script>window.__SALON_SUBDOMAIN="${subdomain}";</script></head>`);
    return new Response(html, { headers: { "Content-Type": "text/html;charset=UTF-8", "Cache-Control": "no-cache, no-store, must-revalidate" } });
  }

  // Routes propres connues (pas besoin de .html dans l'URL)
  const cleanRoutes = {
    "/app": "/app.html",
    "/admin": "/admin.html",
    "/compte": "/compte.html",
    "/inscription": "/inscription.html",
    "/pro": "/pro.html",
    "/recherche": "/recherche.html",
    "/proposal": "/proposal.html",
    "/cgv": "/cgv.html",
    "/cgu": "/cgu.html", // 02/11/2026 : conditions générales d'utilisation (clients des établissements)
    "/mentions": "/mentions-legales.html",
    "/mentions-legales": "/mentions-legales.html",
    "/confidentialite": "/politique-confidentialite.html",
    "/politique-confidentialite": "/politique-confidentialite.html",
    "/suppression-donnees": "/suppression-donnees.html",
    "/dpa": "/dpa.html",
    "/reset-password": "/reset-password.html",
    "/tarifs": "/tarifs.html",
    "/sans-commission": "/sans-commission.html",
    "/a-propos": "/a-propos.html",
    "/about": "/a-propos.html",
    "/securite-rgpd": "/securite-rgpd.html",
    "/securite": "/securite-rgpd.html",
    "/rgpd": "/securite-rgpd.html",
    "/blog": "/blog/index.html",
    "/blog/": "/blog/index.html",
    "/blog/comment-choisir-logiciel-caisse-coiffeur": "/blog/comment-choisir-logiciel-caisse-coiffeur.html",
    "/blog/nf525-explique-ce-que-tout-salon-doit-savoir": "/blog/nf525-explique-ce-que-tout-salon-doit-savoir.html",
    "/blog/reservation-en-ligne-sans-commission": "/blog/reservation-en-ligne-sans-commission.html",
    "/aide": "/aide.html",
    "/migration": "/migration.html",
    // 2026-10-11 : pages métier, démo libre, nouveaux articles
    "/logiciel-coiffure": "/logiciel-coiffure.html",
    "/logiciel-barbier": "/logiciel-barbier.html",
    "/logiciel-institut-beaute": "/logiciel-institut-beaute.html",
    "/logiciel-onglerie": "/logiciel-onglerie.html",
    "/logiciel-cils-sourcils": "/logiciel-cils-sourcils.html",
    "/logiciel-maquilleuse": "/logiciel-maquilleuse.html",
    "/logiciel-tatouage-piercing": "/logiciel-tatouage-piercing.html",
    "/logiciel-spa-massage": "/logiciel-spa-massage.html",
    "/logiciel-bien-etre": "/logiciel-bien-etre.html",
    "/demo": "/demo.html",
    "/verif-nf525": "/verif-nf525.html",
    "/blog/acompte-arrhes-empreinte-bancaire": "/blog/acompte-arrhes-empreinte-bancaire.html",
    "/blog/micro-entreprise-ou-societe-caisse-et-comptabilite": "/blog/micro-entreprise-ou-societe-caisse-et-comptabilite.html",
    "/blog/prestations-a-domicile-frais-de-deplacement": "/blog/prestations-a-domicile-frais-de-deplacement.html",
  };

  // 2026-10-13 : annuaire public « Métier à Ville » (comme Planity) + page de retrait
  {
    const _ann = url.pathname.match(/^\/(coiffeur|institut-de-beaute|spa-massage|onglerie|extension-de-cils|barbier)(?:\/([a-z0-9-]{2,80}))?\/?$/);
    if (_ann) { const _r = await lxAnnuairePage(_ann[1], _ann[2] || null); if (_r) return _r; }
    if (url.pathname === "/annuaire-retrait") return lxAnnuaireRetraitPage(url);
    if (url.pathname === "/annuaire-retrait-confirmer") return await lxAnnuaireRetraitConfirmerPage(url, env);
    if (url.pathname === "/annuaire-gerant") return await lxAnnuaireGerantPage(url);
  }
  let path = url.pathname;
  if (cleanRoutes[path]) path = cleanRoutes[path];
  // 2026-10-11 : guides illustrés du centre d'aide (/aide/<guide> → /aide/<guide>.html)
  else if (/^\/aide\/[a-z0-9-]+\/?$/.test(path)) path = path.replace(/\/$/, "") + ".html";

  // ============================================================
  // SLUG ROUTING : rewrite /<slug> → /site.html
  // (Si l'URL n'a pas matché une route système ci-dessus,
  //  on regarde si elle ressemble à un slug salon)
  // ============================================================
  if (path === url.pathname) {
    // Aucune route système n'a matché — peut-être un slug ?
    let segmentForSlug = path.replace(/^\/+|\/+$/g, "");
    const RESERVED_FOR_SLUG = new Set([
      "", "app", "admin", "compte", "inscription", "pro", "recherche",
      "proposal", "cgv", "cgu", "mentions", "mentions-legales",
      "confidentialite", "politique-confidentialite",
      "suppression-donnees", "dpa", "reset-password",
      "site", "index", "home", "verif-nf525", "tarifs", "sans-commission", "a-propos", "about", "securite-rgpd", "securite", "rgpd", "blog", "aide", "migration",
      "preview-email-confirmation", "clear",
      "sw.js", "manifest.json", "manifest-app.json", "manifest-admin.json",
      "icon-192.png", "icon-512.png", "luxyra-logo.png", "favicon.ico",
      "lx-client.js", "luxyra-supabase.js", "supabase.min.js",
      "robots.txt", "sitemap.xml", "coiffeur", "institut-de-beaute", "spa-massage", "onglerie", "extension-de-cils", "barbier", "annuaire-retrait", "annuaire-gerant", "annuaire-retrait-confirmer"
    ]);
    const isOneSegment = segmentForSlug && !segmentForSlug.includes("/");
    const hasExtension = /\.[a-z0-9]+$/i.test(segmentForSlug);
    const looksLikeSlug = isOneSegment
      && !hasExtension
      && /^[a-z0-9][a-z0-9-]{1,79}$/i.test(segmentForSlug)
      && !RESERVED_FOR_SLUG.has(segmentForSlug);

    // FIX 2026-05-15 : /<slug>/bons-cadeaux → sert bons-cadeaux.html avec __SALON_SLUG injecté
    // FIX 2026-05-15 (soir) : /<slug>/reserver → sert site.html avec hash forcé sur réservation (Google Business)
    let _reserverIntent = false;
    if (!looksLikeSlug && segmentForSlug && segmentForSlug.includes("/")) {
      const parts = segmentForSlug.split("/");
      const maybeSlug = parts[0];
      const subPath = parts.slice(1).join("/");
      const slugOK = /^[a-z0-9][a-z0-9-]{1,79}$/i.test(maybeSlug) && !RESERVED_FOR_SLUG.has(maybeSlug);
      if (slugOK && (subPath === "bons-cadeaux" || subPath === "bons-cadeaux/" || subPath === "bons-cadeaux/success")) {
        const isSuccess = subPath === "bons-cadeaux/success";
        const fname = isSuccess ? "bons-cadeaux-success.html" : "bons-cadeaux.html";
        const ghUrl = `https://luxyra-fr.github.io/luxyra.fr/${fname}`;
        const res = await fetch(ghUrl, { cf: { cacheTtlByStatus: { "200-299": 120, "404": 0, "500-599": 0 }, cacheEverything: true } }); // 03/11/2026 : cache court
        if (res.ok) {
          let html = await res.text();
          const safeSlug = maybeSlug.replace(/[^a-z0-9-]/g, "");
          html = html.replace("</head>", `<script>window.__SALON_SLUG=${JSON.stringify(safeSlug)};</script></head>`);
          return new Response(html, {
            headers: { "Content-Type": "text/html;charset=UTF-8", "Cache-Control": "no-cache, no-store, must-revalidate" }
          });
        }
      }
      // NEW : route dédiée /<slug>/reserver pour Google Business Profile
      // Google ne suit pas les fragments d'URL (#reserver) lors de la validation
      // du "Lien pour les rendez-vous". Cette route propre sert la page salon
      // avec un signal explicite pour ouvrir directement le formulaire de RDV.
      if (slugOK && (subPath === "reserver" || subPath === "reserver/" || subPath === "reservation" || subPath === "reservation/" || subPath === "booking" || subPath === "rdv")) {
        // On laisse le routing slug en bas reprendre la main avec ce signal
        segmentForSlug = maybeSlug;
        _reserverIntent = true;
        // Re-évalue looksLikeSlug avec le nouveau segment
      }
    }
    // Re-test looksLikeSlug si on a stripped le sous-path /reserver
    const looksLikeSlugFinal = (looksLikeSlug || _reserverIntent)
      && segmentForSlug
      && !segmentForSlug.includes("/")
      && /^[a-z0-9][a-z0-9-]{1,79}$/i.test(segmentForSlug)
      && !RESERVED_FOR_SLUG.has(segmentForSlug);

    if (looksLikeSlugFinal) {
      // Sert site.html avec __SALON_SLUG injecte (URL visible inchangee)
      const res = await fetch(`https://luxyra-fr.github.io/luxyra.fr/site.html`, { cf: { cacheTtlByStatus: { "200-299": 120, "404": 0, "500-599": 0 }, cacheEverything: true } }) /* 03/11/2026 (audit D) : cache court 2 min */;
      let html = await res.text();
      const safeSlug = segmentForSlug.replace(/[^a-z0-9-]/g, "");
      // FIX 2026-05-15 : si on arrive via /<slug>/reserver, injecte un flag JS
      // qui sera lu cote client pour ouvrir directement le formulaire de RDV
      // (equivalent au hash #reserver mais survit au crawl Google qui ignore les fragments)
      const reserverFlag = _reserverIntent ? `window.__OPEN_RESERVATION=true;` : "";
      html = html.replace("</head>", `<script>window.__SALON_SLUG=${JSON.stringify(safeSlug)};${reserverFlag}</script></head>`);

      // ==================================================================
      // SSR SEO (FIX 2026-07-13) — cf. lxBuildSalonSeo() plus haut.
      // Injecte pour TOUT LE MONDE (pas de sniffing d'user-agent = pas de
      // cloaking). Si quoi que ce soit echoue -> `seo` vaut null et la page
      // part EXACTEMENT comme aujourd'hui (aucune 500, aucune page blanche).
      // ==================================================================
      let _lxSlugIntrouvable = false;
      try {
        const seo = await lxBuildSalonSeo(safeSlug, _reserverIntent);
        if (seo && seo.head) {
          // Remplace le <title> statique de site.html, puis pose les meta.
          // NB : remplacements par FONCTION et pas par chaine — une chaine de
          // remplacement interprete les motifs $& / $1 / $$, donc un salon dont le
          // nom contiendrait un "$" corromprait le HTML injecte.
          html = html
            .replace(/<title>[\s\S]*?<\/title>/i, "")
            .replace("</head>", () => seo.head + "</head>");
          // Texte indexable : remplit l'ancre vide #lx-seo-ssr (dans #root, SOUS
          // le loader plein ecran). Le JS l'efface au boot via root.innerHTML.
          // Si l'ancre n'existe pas (vieux site.html en cache) -> on ne pose que
          // les meta, sans rien casser.
          if (seo.body && html.indexOf('<div id="lx-seo-ssr"></div>') !== -1) {
            html = html.replace(
              '<div id="lx-seo-ssr"></div>',
              () => `<div id="lx-seo-ssr">${seo.body}</div>`
            );
          }
        }
        // 2026-10-12 : adresse inconnue / établissement fermé / site désactivé -> « page introuvable » pour
        // Google (statut 404 + noindex) : avant, n'importe quelle adresse (ex. /100) répondait 200 et
        // finissait indexée comme une page vide. Le visiteur voit toujours le message de site.html.
        if (seo && seo.redirect && /^[a-z0-9][a-z0-9-]{1,79}$/i.test(seo.redirect)) {
          return Response.redirect(`https://luxyra.fr/${seo.redirect}${_reserverIntent ? "/reserver" : ""}`, 301);
        }
        if (seo && seo.notFound) _lxSlugIntrouvable = true;
      } catch (_) {
        // Silence total : la page normale est servie, le JS client fera le rendu.
      }
      if (_lxSlugIntrouvable) html = html.replace("</head>", () => '<meta name="robots" content="noindex,follow">\n</head>');

      return new Response(html, {
        status: _lxSlugIntrouvable ? 404 : 200,
        headers: {
          "Content-Type": "text/html;charset=UTF-8",
          "Cache-Control": "no-cache, no-store, must-revalidate"
        }
      });
    }
  }

  const originRes = await fetch(`https://luxyra-fr.github.io/luxyra.fr${path}`, {
    headers: { ...Object.fromEntries(request.headers), "Cache-Control": "no-cache, no-store", "Pragma": "no-cache" },
    cf: { cacheTtl: 0, cacheEverything: false }
  });
  const newHeaders = new Headers(originRes.headers);
  if (path.endsWith(".html")) {
    newHeaders.set("Cache-Control", "no-cache, no-store, must-revalidate");
    newHeaders.set("Pragma", "no-cache");
  } else if (path.endsWith(".js")) {
    // 15/12/2026 : scripts gardés par le navigateur mais TOUJOURS revalidés avant usage (« no-cache » = demande
    // conditionnelle à chaque chargement ; jamais de code périmé, la caisse reste toujours à jour). Seuls deux scripts du
    // site public, appelés avec un numéro de version (?v=…), peuvent être gardés sans revalidation : leur adresse change
    // à chaque modification.
    if (LX_JS_VERSIONNES.has(path) && /(^|[?&])v=[\w.-]+/.test(url.search || "")) {
      newHeaders.set("Cache-Control", "public, max-age=2592000, immutable");
    } else {
      newHeaders.set("Cache-Control", "no-cache");
    }
    newHeaders.delete("Pragma");
  }
  return new Response(originRes.body, { status: originRes.status, headers: newHeaders });
}

// ============================================================
// NEW SMS-NATIVE: Generate link token for QR code
// Called by Luxyra frontend when user clicks "Lier un téléphone"
// ============================================================
async function handleSmsGenerateLinkToken(request, env) {
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  if (!checkRateLimit("sms_link:" + ip, 10)) return jsonResponse({ error: "Trop de requêtes. Réessayez dans 1 minute." }, 429);

  try {
    const { salon_id } = await request.json();
    if (!salon_id) return jsonResponse({ error: "salon_id requis" }, 400);

    // Check secret is configured
    if (!env.LUXYRA_LINK_SECRET) {
      console.error("LUXYRA_LINK_SECRET not set in worker env");
      return jsonResponse({ error: "Configuration serveur incomplète" }, 500);
    }

    // Verify salon exists and is Pro
    const salon = await supabaseGet(env, salon_id);
    if (!salon) return jsonResponse({ error: "Salon introuvable" }, 404);
    if (salon.plan !== "pro") return jsonResponse({ error: "Mode SMS natif réservé au plan Pro" }, 403);

    // Generate UUID v4 token
    const token = generateUuidV4();

    // Sign it with HMAC-SHA-256: signature = hmac(salon_id + "." + token, secret)
    const signature = await hmacSignHex(salon_id + "." + token, env.LUXYRA_LINK_SECRET);

    // Signed token format: "salon_id.token.signature"
    const signedToken = salon_id + "." + token + "." + signature;

    // Store raw token in DB with 5min expiry
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000).toISOString();
    const insertRes = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/sms_link_tokens`, {
      method: "POST",
      headers: {
        apikey: env.SUPABASE_SERVICE_KEY,
        Authorization: `Bearer ${env.SUPABASE_SERVICE_KEY}`,
        "Content-Type": "application/json",
        "Prefer": "return=minimal"
      },
      body: JSON.stringify({ token: token, salon_id: salon_id, expires_at: expiresAt })
    });

    if (!insertRes.ok) {
      const errText = await insertRes.text();
      console.error("sms_link_tokens insert failed:", insertRes.status, errText);
      return jsonResponse({ error: "Impossible de générer le token" }, 500);
    }

    // QR code URL (the Android app will parse this)
    const qrUrl = `luxyra://sms-setup?token=${encodeURIComponent(signedToken)}&server=luxyra.fr`;

    return jsonResponse({
      success: true,
      signed_token: signedToken,
      qr_url: qrUrl,
      expires_at: expiresAt,
      expires_in_seconds: 300
    });
  } catch (e) {
    console.error("generate-link-token error:", e);
    { try { await reportWorkerError(env, "worker:api", e, { route: 'Erreur serveur' }, "error"); } catch (_) {} return jsonResponse({ error: "Erreur interne, réessayez dans un instant." }, 500); }
  }
}

// ============================================================
// NEW SMS-NATIVE: Link device (called by Android companion app)
// Receives signed token, validates, returns Supabase credentials
// ============================================================
async function handleSmsLinkDevice(request, env) {
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  if (!checkRateLimit("sms_link_device:" + ip, 10)) return jsonResponse({ error: "Trop de requêtes. Réessayez dans 1 minute." }, 429);

  try {
    const { signed_token, device_name, device_model } = await request.json();
    if (!signed_token) return jsonResponse({ error: "signed_token requis" }, 400);

    if (!env.LUXYRA_LINK_SECRET) {
      console.error("LUXYRA_LINK_SECRET not set");
      return jsonResponse({ error: "Configuration serveur incomplète" }, 500);
    }

    // Parse signed token: "salon_id.token.signature"
    const parts = signed_token.split(".");
    if (parts.length !== 3) {
      return jsonResponse({ error: "Token mal formé" }, 400);
    }
    const [salon_id, token, providedSignature] = parts;

    // Verify signature (constant-time)
    const expectedSignature = await hmacSignHex(salon_id + "." + token, env.LUXYRA_LINK_SECRET);
    if (!constantTimeEquals(providedSignature, expectedSignature)) {
      console.warn("sms link: invalid signature from IP", ip);
      return jsonResponse({ error: "Token invalide" }, 401);
    }

    // Check token exists, not used, not expired
    const sbKey = env.SUPABASE_SERVICE_KEY;
    const headers = { apikey: sbKey, Authorization: `Bearer ${sbKey}`, "Content-Type": "application/json" };
    const tokenRes = await fetch(
      `${CONFIG.SUPABASE_URL}/rest/v1/sms_link_tokens?token=eq.${encodeURIComponent(token)}&salon_id=eq.${salon_id}&select=*&limit=1`,
      { headers }
    );
    const tokenRows = await tokenRes.json();
    if (!Array.isArray(tokenRows) || tokenRows.length === 0) {
      return jsonResponse({ error: "Token introuvable" }, 404);
    }
    const tokenRow = tokenRows[0];

    if (tokenRow.used_at) {
      return jsonResponse({ error: "Token déjà utilisé" }, 403);
    }
    if (new Date(tokenRow.expires_at) < new Date()) {
      return jsonResponse({ error: "Token expiré (5 min max)" }, 403);
    }

    // Generate unique device_id for this phone
    const deviceId = "dev_" + generateUuidV4();

    // Mark token as used
    await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/sms_link_tokens?id=eq.${tokenRow.id}`, {
      method: "PATCH",
      headers: { ...headers, "Prefer": "return=minimal" },
      body: JSON.stringify({
        used_at: new Date().toISOString(),
        used_by_ip: ip,
        device_id: deviceId
      })
    });

    // Update salon: set sms_native_device_id + linked_at
    // (do NOT change sms_mode here — user activates it explicitly from settings)
    await supabaseUpdate(env, salon_id, {
      sms_native_device_id: deviceId,
      sms_native_linked_at: new Date().toISOString()
    });

    // Get salon info for the app
    const salon = await supabaseGet(env, salon_id);
    if (!salon) return jsonResponse({ error: "Salon introuvable" }, 404);

    // Return connection info to Android app
    return jsonResponse({
      success: true,
      device_id: deviceId,
      salon_id: salon_id,
      salon_nom: salon.nom || "Salon",
      supabase_url: CONFIG.SUPABASE_URL,
      supabase_anon_key: env.SUPABASE_ANON_KEY || "",
      linked_at: new Date().toISOString()
    });
  } catch (e) {
    console.error("link-device error:", e);
    { try { await reportWorkerError(env, "worker:api", e, { route: 'Erreur serveur' }, "error"); } catch (_) {} return jsonResponse({ error: "Erreur interne, réessayez dans un instant." }, 500); }
  }
}

// ============================================================
// JOB DE RÉTENTION DES DONNÉES (cron quotidien)
// ============================================================
// Conformité légale : CGI art. L102 B / art. 286-I-3° bis → conservation 6 ans
// minimum des documents comptables. Au-delà, RGPD impose une durée justifiée :
// on supprime donc à 6 ans + 1 jour, après préavis de 30 jours.
//
// Phases :
//   1. PRÉAVIS : salons cancelled depuis 5 ans 11 mois → email "il vous reste
//      30 jours pour télécharger vos archives". On stocke retention_warned_at
//      pour ne pas re-envoyer le mail tous les jours.
//   2. PURGE : salons cancelled depuis > 6 ans (+ délai préavis) → suppression
//      définitive (cascade Postgres FKs supprime appointments, tickets,
//      clotures, clients, etc.). Les factures Luxyra sont conservées séparément
//      pour notre propre comptabilité (table factures_luxyra).
//
// Sécurité :
//   - Ne touche QUE les salons avec status='cancelled' AND cancelled_at IS NOT NULL
//   - Délai purge réel = 6 ans + 1 mois (le mois de préavis)
//   - Logs détaillés pour audit
//   - Endpoint /api/admin/retention-purge pour run manuel (auth via bearer token)
// ============================================================
// PURGE CARTES ABO PENDING ORPHELINES
// ============================================================
// Supprime les cartes_abo_clients en status='pending' créées il y a plus
// de 24 h. Une vraie vente passe en "active" en quelques secondes (au
// paiement effectif). Au-delà de 24 h, c'est une vente abandonnée :
// double-clic, paiement annulé, salon qui change d'avis. Sans purge, ces
// rows polluent la fiche client et peuvent générer des appels fantômes.
// FIX 2026-05-12 : purge des RDV en attente de paiement Stripe abandonnés.
// Pattern : client crée RDV → status='pending_payment' → redirect Stripe → abandon
// → RDV reste en pending_payment, ignoré côté UI mais pollue la DB.
// On supprime ceux > 1 heure (assez pour qu'un paiement normal soit finalisé).
// Critères de sécurité :
//   - status='pending_payment' STRICT
//   - created_at < now - 1h
//   - payment_intent_id IS NULL (vraiment jamais validé côté Stripe)
async function runPendingPaymentRdvPurgeJob(env) {
  const sbKey = env.SUPABASE_SERVICE_KEY;
  if (!sbKey) {
    console.warn("[purge-pending-rdv] SUPABASE_SERVICE_KEY missing — abort");
    return { skipped: "no_service_key" };
  }
  const cutoffIso = new Date(Date.now() - 60 * 60 * 1000).toISOString(); // 1h
  const url = `${CONFIG.SUPABASE_URL}/rest/v1/rdv_online`
    + `?status=eq.pending_payment`
    + `&payment_intent_id=is.null`
    + `&created_at=lt.${encodeURIComponent(cutoffIso)}`;
  try {
    const r = await fetch(url, {
      method: "DELETE",
      headers: {
        apikey: sbKey,
        Authorization: `Bearer ${sbKey}`,
        Prefer: "return=representation"
      }
    });
    if (!r.ok) {
      const txt = await r.text().catch(() => "");
      console.error(`[purge-pending-rdv] DELETE failed: ${r.status} ${txt.slice(0, 200)}`);
      return { ok: false, status: r.status };
    }
    const deleted = await r.json().catch(() => []);
    const count = Array.isArray(deleted) ? deleted.length : 0;
    if (count > 0) {
      console.log(`[purge-pending-rdv] deleted ${count} pending_payment RDV(s) older than 1h`);
    }
    return { ok: true, deleted: count, cutoff: cutoffIso };
  } catch (e) {
    console.error("[purge-pending-rdv] exception:", e?.message || e);
    return { ok: false, error: String(e?.message || e) };
  }
}

async function runPendingCartesAboPurgeJob(env) {
  const sbKey = env.SUPABASE_SERVICE_KEY;
  if (!sbKey) {
    console.warn("[purge-pending-cartes] SUPABASE_SERVICE_KEY missing — abort");
    return { skipped: "no_service_key" };
  }
  const cutoffIso = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  // Supabase REST DELETE avec filter created_at lt cutoff + status pending
  // Prefer:return=representation pour récupérer ce qui a été supprimé.
  const url = `${CONFIG.SUPABASE_URL}/rest/v1/cartes_abo_clients`
    + `?status=eq.pending`
    + `&created_at=lt.${encodeURIComponent(cutoffIso)}`;
  try {
    const r = await fetch(url, {
      method: "DELETE",
      headers: {
        apikey: sbKey,
        Authorization: `Bearer ${sbKey}`,
        Prefer: "return=representation"
      }
    });
    if (!r.ok) {
      const txt = await r.text().catch(() => "");
      console.error(`[purge-pending-cartes] DELETE failed: ${r.status} ${txt.slice(0, 200)}`);
      return { ok: false, status: r.status };
    }
    const deleted = await r.json().catch(() => []);
    const count = Array.isArray(deleted) ? deleted.length : 0;
    if (count > 0) {
      console.log(`[purge-pending-cartes] deleted ${count} pending carte(s) older than 24h`);
    }
    return { ok: true, deleted: count, cutoff: cutoffIso };
  } catch (e) {
    console.error("[purge-pending-cartes] exception:", e?.message || e);
    return { ok: false, error: String(e?.message || e) };
  }
}

// ============================================================
// RGPD J+60 (2026-10-10) — 60 jours après la fin du service (résiliation, essai non transformé, impayé non
// régularisé) : suppression des données personnelles non fiscales (fiches clients, photos, réservations et
// commandes en ligne anonymisées). Préavis par email à J-7. Tickets, clôtures, journal NF525 : conservés 6 ans.
// ============================================================
// ============================================================
// COMPTES CLIENTS INACTIFS (2026-10-12) — recommandation CNIL : 3 ans sans activité (connexion, réservation,
// demande, commande, avis). E-mail de préavis 30 jours avant ; une connexion annule tout. Puis suppression
// du compte (purge_compte_client_inactif) : les établissements gardent l'historique sans l'identité.
// ============================================================
async function runComptesClientsInactifs(env) {
  const out = { prevenus: 0, supprimes: 0, erreurs: 0 };
  const rc = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/rpc/comptes_inactifs_candidats`, { method: "POST", headers: _sbHeaders(env), body: "{}" });
  const c = rc.ok ? await rc.json() : null;
  if (!c) return { erreur: "candidats illisibles" };
  const le = new Date(Date.now() + 30 * 86400000).toLocaleDateString("fr-FR", { timeZone: "Europe/Paris", day: "numeric", month: "long", year: "numeric" });
  for (const x of (c.a_prevenir || [])) {
    try {
      if (x.email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x.email)) {
        const prenom = String(x.prenom || "").replace(/</g, "&lt;");
        await brevoSendEmail(env, { to: x.email, toName: x.prenom || "", senderEmail: "contact@luxyra.fr", senderName: "Luxyra",
          subject: `Votre compte Luxyra sera supprimé le ${le}`,
          htmlContent: lxMailLayout(`<p>Bonjour${prenom ? " " + prenom : ""},</p><p>Vous n'avez pas utilisé votre compte Luxyra depuis <b>3 ans</b>. Pour protéger vos données, nous supprimons les comptes inactifs : <b>votre compte sera supprimé le ${le}</b> (historique de rendez-vous, factures et photos consultables dans votre espace).</p><p><b>Vous souhaitez le garder ?</b> Il suffit de vous connecter une fois avant cette date.</p><p style="text-align:center;margin:22px 0"><a href="https://luxyra.fr/compte" style="background:#c8a84e;color:#000;padding:12px 22px;border-radius:8px;text-decoration:none;font-weight:700">Me connecter</a></p><p style="font-size:13px;color:#666">Sans action de votre part, le compte sera supprimé. Les établissements que vous avez fréquentés conservent leurs propres documents (factures, tickets) comme la loi l'exige.</p>`, { titre: "Votre compte va être supprimé" }),
          textContent: `Votre compte Luxyra est inactif depuis 3 ans et sera supprimé le ${le}. Pour le garder, connectez-vous une fois avant cette date : https://luxyra.fr/compte`, replyTo: null, attachment: null });
      }
      await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/clients_luxyra?id=eq.${x.id}`, { method: "PATCH", headers: _sbHeaders(env, { "Prefer": "return=minimal" }), body: JSON.stringify({ inactivite_preavis_le: new Date().toISOString() }) });
      out.prevenus++;
    } catch (e) { out.erreurs++; console.error("compte inactif préavis", x.id, e?.message || e); }
  }
  for (const x of (c.a_supprimer || [])) {
    try {
      const rp = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/rpc/purge_compte_client_inactif`, { method: "POST", headers: _sbHeaders(env), body: JSON.stringify({ p_id: x.id }) });
      const r = rp.ok ? await rp.json() : null;
      if (r && r.ok) out.supprimes++; else out.erreurs++;
    } catch (e) { out.erreurs++; console.error("compte inactif purge", x.id, e?.message || e); }
  }
  if (out.supprimes) { try { await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/rpc/notify_admins`, { method: "POST", headers: _sbHeaders(env), body: JSON.stringify({ p_event_type: "payment_failed", p_title: "🧹 Comptes clients inactifs", p_body: `${out.supprimes} compte(s) client inactif(s) depuis 3 ans supprimé(s).`, p_url: "/admin.html", p_payload: {} }) }); } catch (_) {} }
  return out;
}

async function runRgpdPurgeJ60(env) {
  const out = { prevenus: 0, purges: 0, erreurs: 0 };
  const rc = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/rpc/rgpd_purge_candidats`, { method: "POST", headers: _sbHeaders(env), body: "{}" });
  const c = rc.ok ? await rc.json() : null;
  if (!c) return { erreur: "candidats illisibles" };
  for (const s of (c.a_prevenir || [])) {
    try {
      const fin = new Date(s.fin); const le = new Date(fin.getTime() + 60 * 86400000).toLocaleDateString("fr-FR", { timeZone: "Europe/Paris" });
      if (s.email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.email)) {
        await brevoSendEmail(env, { to: s.email, toName: s.nom || "", senderEmail: "contact@luxyra.fr", senderName: "Luxyra",
          subject: `Vos données Luxyra seront supprimées le ${le}`,
          htmlContent: lxMailLayout(`<p>Bonjour,</p><p>Votre service Luxyra pour <b>${String(s.nom || "votre établissement").replace(/</g, "&lt;")}</b> n'est plus actif. Conformément à nos conditions et au RGPD, <b>les données personnelles de vos clients</b> (fiches, notes, photos, rendez-vous, réservations en ligne) <b>seront supprimées le ${le}</b>.</p><p>D'ici là, vous pouvez vous reconnecter pour <b>exporter vos données</b> ou <b>réactiver votre abonnement</b> : tout sera conservé à l'identique.</p><p>Vos documents de caisse (tickets, clôtures, journal) restent conservés 6 ans, comme l'exige la loi, et consultables en mode archives.</p><p style="text-align:center;margin:22px 0"><a href="https://luxyra.fr/app" style="background:#c8a84e;color:#000;padding:12px 22px;border-radius:8px;text-decoration:none;font-weight:700">Me connecter</a></p>`, { titre: `Suppression prochaine de vos données` }),
          textContent: `Les données personnelles de vos clients (fiches, notes, photos, rendez-vous) seront supprimées le ${le}. Reconnectez-vous d'ici là pour exporter vos données ou réactiver votre abonnement : https://luxyra.fr/app . Vos documents de caisse restent conservés 6 ans.`, replyTo: null, attachment: null });
      }
      await supabaseUpdate(env, s.id, { rgpd_preavis_le: new Date().toISOString() });
      out.prevenus++;
    } catch (e) { out.erreurs++; console.error("rgpd préavis", s.id, e?.message || e); }
  }
  for (const s of (c.a_purger || [])) {
    try {
      const rp = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/rpc/rgpd_purge_salon`, { method: "POST", headers: _sbHeaders(env), body: JSON.stringify({ p_salon: s.id }) });
      const r = rp.ok ? await rp.json() : null;
      if (!r || !r.ok) { out.erreurs++; continue; }
      // photos des clients (stockage) : dossier client-photos/<salon_id>/
      try {
        const lst = await fetch(`${CONFIG.SUPABASE_URL}/storage/v1/object/list/client-photos`, { method: "POST", headers: _sbHeaders(env), body: JSON.stringify({ prefix: s.id, limit: 1000 }) });
        const items = lst.ok ? await lst.json() : [];
        const chemins = [];
        for (const it of (items || [])) {
          if (it.id) chemins.push(`${s.id}/${it.name}`);
          else { // sous-dossier (un niveau)
            const l2 = await fetch(`${CONFIG.SUPABASE_URL}/storage/v1/object/list/client-photos`, { method: "POST", headers: _sbHeaders(env), body: JSON.stringify({ prefix: `${s.id}/${it.name}`, limit: 1000 }) });
            for (const x of (l2.ok ? await l2.json() : [])) if (x.id) chemins.push(`${s.id}/${it.name}/${x.name}`);
          }
        }
        if (chemins.length) await fetch(`${CONFIG.SUPABASE_URL}/storage/v1/object/client-photos`, { method: "DELETE", headers: _sbHeaders(env), body: JSON.stringify({ prefixes: chemins }) });
        r.photos = chemins.length;
      } catch (_) {}
      // 7.0.15 : images des e-mails de campagne de cet établissement
      try { const ci = await _lxStorageLister(env, LX_CAMP_IMG_SEAU, s.id); if (ci.length) await fetch(`${CONFIG.SUPABASE_URL}/storage/v1/object/${LX_CAMP_IMG_SEAU}`, { method: "DELETE", headers: _sbHeaders(env), body: JSON.stringify({ prefixes: ci }) }); } catch (_) {}
      out.purges++;
      try { await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/rpc/notify_admins`, { method: "POST", headers: _sbHeaders(env), body: JSON.stringify({ p_event_type: "payment_failed", p_title: "🧹 RGPD J+60", p_body: `${s.nom} : ${r.clients} fiche(s) client(s) supprimée(s)${r.photos ? ", " + r.photos + " photo(s)" : ""}. Données de caisse conservées.`, p_url: "/admin.html", p_payload: {} }) }); } catch (_) {}
    } catch (e) { out.erreurs++; console.error("rgpd purge", s.id, e?.message || e); }
  }
  return out;
}

// 03/11/2026 (audit RGPD panel I3 + I7) : fichiers à supprimer chaque nuit.
//  - support-pieces/<salon>/… : 1 an après la fin du service (messages supprimés en base par lx_prive.rgpd_conservation_quotidienne) ;
//  - pièces d'identité du gérant (salon-documents) : dès que l'identité est VÉRIFIÉE (03/11 contre-audit I1 : plus « ou fin du service »). Le Kbis est conservé.
//    Les chemins ne sont effacés en base (lx_justificatifs_id_effaces, tracé au journal admin) qu'après suppression réussie des fichiers.
async function _lxStorageLister(env, bucket, prefixe) {
  const chemins = [];
  const lst = await fetch(`${CONFIG.SUPABASE_URL}/storage/v1/object/list/${bucket}`, { method: "POST", headers: _sbHeaders(env), body: JSON.stringify({ prefix: prefixe, limit: 1000 }) });
  for (const it of (lst.ok ? await lst.json() : [])) {
    if (it.id) chemins.push(`${prefixe}/${it.name}`);
    else {
      const l2 = await fetch(`${CONFIG.SUPABASE_URL}/storage/v1/object/list/${bucket}`, { method: "POST", headers: _sbHeaders(env), body: JSON.stringify({ prefix: `${prefixe}/${it.name}`, limit: 1000 }) });
      for (const x of (l2.ok ? await l2.json() : [])) if (x.id) chemins.push(`${prefixe}/${it.name}/${x.name}`);
    }
  }
  return chemins;
}
async function runRgpdFichiers(env) {
  const out = { support_salons: 0, support_fichiers: 0, identite_salons: 0, identite_fichiers: 0, fil_photos: 0, erreurs: 0 };
  // 7.0.15 : images des e-mails de campagne déposées il y a plus de 12 mois (liste fournie par la base ; 1 000 au plus par nuit)
  try {
    const r = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/rpc/lx_campagne_images_a_supprimer`, { method: "POST", headers: _sbHeaders(env), body: "{}" });
    const ch = (r.ok ? (await r.json()) || [] : []).filter((x) => lxCampImgNomOk(x, null)); // fonction absente (migration non appliquée) : rien à faire
    if (ch.length) {
      const d = await fetch(`${CONFIG.SUPABASE_URL}/storage/v1/object/${LX_CAMP_IMG_SEAU}`, { method: "DELETE", headers: _sbHeaders(env), body: JSON.stringify({ prefixes: ch }) });
      if (d.ok) out.campagne_images = ch.length; else out.erreurs++;
    }
  } catch (_) { out.erreurs++; }
  // 15/12/2026 (7.0.8) : photos du fil des demandes sur mesure dont le message a été supprimé (purge, anonymisation)
  try {
    const r = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/rpc/lx_sm_fil_fichiers_a_supprimer`, { method: "POST", headers: _sbHeaders(env), body: "{}" });
    const ch = (r.ok ? (await r.json()) || [] : []).filter((x) => /^[0-9a-f-]{36}\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.(jpg|png|webp)$/i.test(String(x)));
    if (ch.length) {
      const d = await fetch(`${CONFIG.SUPABASE_URL}/storage/v1/object/demande-photos`, { method: "DELETE", headers: _sbHeaders(env), body: JSON.stringify({ prefixes: ch }) });
      if (d.ok) { await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/rpc/lx_sm_fil_fichiers_supprimes`, { method: "POST", headers: _sbHeaders(env), body: JSON.stringify({ p_chemins: ch }) }); out.fil_photos = ch.length; }
      else out.erreurs++;
    }
  } catch (_) { out.erreurs++; }
  try {
    const r = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/rpc/lx_rgpd_support_fichiers_a_purger`, { method: "POST", headers: _sbHeaders(env), body: "{}" });
    for (const id of (r.ok ? (await r.json()) || [] : [])) {
      if (!/^[0-9a-f-]{36}$/i.test(String(id))) continue;
      try {
        const chemins = await _lxStorageLister(env, "support-pieces", String(id));
        if (chemins.length) {
          const d = await fetch(`${CONFIG.SUPABASE_URL}/storage/v1/object/support-pieces`, { method: "DELETE", headers: _sbHeaders(env), body: JSON.stringify({ prefixes: chemins }) });
          if (!d.ok) { out.erreurs++; continue; }
          out.support_salons++; out.support_fichiers += chemins.length;
        }
      } catch (_) { out.erreurs++; }
    }
  } catch (_) { out.erreurs++; }
  try {
    const r = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/rpc/lx_justificatifs_id_a_supprimer`, { method: "POST", headers: _sbHeaders(env), body: "{}" });
    for (const x of (r.ok ? (await r.json()) || [] : [])) {
      const sid = String((x && x.salon_id) || "");
      if (!/^[0-9a-f-]{36}$/i.test(sid)) continue;
      const chemins = [];
      for (const u of ((x && x.chemins) || [])) {
        const t = String(u || ""), i = t.indexOf("/salon-documents/");
        const chemin = decodeURIComponent((i >= 0 ? t.slice(i + 17) : t).split("?")[0]);
        // sécurité : uniquement un fichier d'identité de CET établissement (jamais le Kbis)
        if (chemin.startsWith(`documents/${sid}/`) && /\/id(_verso)?_[^/]+$/.test(chemin)) chemins.push(chemin);
      }
      // chemin inattendu : on ne touche à rien (le fichier ne doit jamais devenir orphelin)
      if (chemins.length !== ((x && x.chemins) || []).length) { out.erreurs++; continue; }
      try {
        if (chemins.length) {
          const d = await fetch(`${CONFIG.SUPABASE_URL}/storage/v1/object/salon-documents`, { method: "DELETE", headers: _sbHeaders(env), body: JSON.stringify({ prefixes: chemins }) });
          if (!d.ok) { out.erreurs++; continue; }
          // 03/11 (contre-audit M3) : le stockage répond 200 même si rien n'est effacé -> on relit le dossier et on ne
          // touche à la base que si AUCUN des fichiers visés n'existe encore (un fichier déjà absent compte comme effacé).
          const lv = await fetch(`${CONFIG.SUPABASE_URL}/storage/v1/object/list/salon-documents`, { method: "POST", headers: _sbHeaders(env), body: JSON.stringify({ prefix: `documents/${sid}`, limit: 1000 }) });
          if (!lv.ok) { out.erreurs++; continue; } // relecture impossible : on ne touche pas à la base, nouvel essai la nuit suivante
          const restants = ((await lv.json()) || []).map((it) => `documents/${sid}/${it.name}`);
          if (chemins.some((c) => restants.includes(c))) { out.erreurs++; continue; }
        }
        const e = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/rpc/lx_justificatifs_id_effaces`, { method: "POST", headers: _sbHeaders(env), body: JSON.stringify({ p_salon: sid }) });
        if (!e.ok) { out.erreurs++; continue; }
        out.identite_salons++; out.identite_fichiers += chemins.length;
      } catch (_) { out.erreurs++; }
    }
  } catch (_) { out.erreurs++; }
  // 03/11/2026 : Kbis supprimé 5 ans après la fin du contrat (prescription commerciale). Mêmes garde-fous que pour l'identité :
  // chemin strictement « documents/<salon>/kbis_… », relecture du dossier, référence effacée en base seulement après suppression.
  try {
    const r = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/rpc/lx_justificatifs_kbis_a_supprimer`, { method: "POST", headers: _sbHeaders(env), body: "{}" });
    for (const x of (r.ok ? (await r.json()) || [] : [])) {
      const sid = String((x && x.salon_id) || "");
      if (!/^[0-9a-f-]{36}$/i.test(sid)) continue;
      const chemins = [];
      for (const u of ((x && x.chemins) || [])) {
        const t = String(u || ""), i = t.indexOf("/salon-documents/");
        const chemin = decodeURIComponent((i >= 0 ? t.slice(i + 17) : t).split("?")[0]);
        if (chemin.startsWith(`documents/${sid}/`) && /\/kbis_[^/]+$/.test(chemin)) chemins.push(chemin);
      }
      if (chemins.length !== ((x && x.chemins) || []).length) { out.erreurs++; continue; }
      try {
        if (chemins.length) {
          const d = await fetch(`${CONFIG.SUPABASE_URL}/storage/v1/object/salon-documents`, { method: "DELETE", headers: _sbHeaders(env), body: JSON.stringify({ prefixes: chemins }) });
          if (!d.ok) { out.erreurs++; continue; }
          const lv = await fetch(`${CONFIG.SUPABASE_URL}/storage/v1/object/list/salon-documents`, { method: "POST", headers: _sbHeaders(env), body: JSON.stringify({ prefix: `documents/${sid}`, limit: 1000 }) });
          if (!lv.ok) { out.erreurs++; continue; }
          const restants = ((await lv.json()) || []).map((it) => `documents/${sid}/${it.name}`);
          if (chemins.some((c) => restants.includes(c))) { out.erreurs++; continue; }
        }
        const e = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/rpc/lx_justificatifs_kbis_efface`, { method: "POST", headers: _sbHeaders(env), body: JSON.stringify({ p_salon: sid }) });
        if (!e.ok) { out.erreurs++; continue; }
        out.kbis_salons = (out.kbis_salons || 0) + 1;
      } catch (_) { out.erreurs++; }
    }
  } catch (_) { out.erreurs++; }
  if (out.erreurs) { try { await reportWorkerError(env, "cron:rgpd-fichiers", new Error(`${out.erreurs} erreur(s) de suppression de fichiers RGPD`), null, "warning"); } catch (_) {} }
  return out;
}

async function runRetentionPurgeJob(env) {
  const sbKey = env.SUPABASE_SERVICE_KEY;
  if (!sbKey) {
    console.warn("[retention] SUPABASE_SERVICE_KEY missing — abort");
    return { skipped: "no_service_key" };
  }
  try { console.log("[rgpd J+60]", JSON.stringify(await runRgpdPurgeJ60(env))); } catch (e) { console.error("[rgpd J+60]", e?.message || e); }
  try { console.log("[comptes inactifs 3 ans]", JSON.stringify(await runComptesClientsInactifs(env))); } catch (e) { console.error("[comptes inactifs]", e?.message || e); }
  try { console.log("[rgpd fichiers]", JSON.stringify(await runRgpdFichiers(env))); } catch (e) { console.error("[rgpd fichiers]", e?.message || e); }
  const now = new Date();
  // Bornes : on calcule "now - X années" en ms. ATTENTION aux années bissextiles
  // → on utilise setFullYear sur un Date pour rester précis.
  const dateMinusYears = (n) => {
    const d = new Date(now); d.setFullYear(d.getFullYear() - n); return d.toISOString();
  };
  const fiveYrsElevenMonths = (() => {
    const d = new Date(now); d.setFullYear(d.getFullYear() - 6); d.setMonth(d.getMonth() + 1); return d.toISOString();
  })();
  const sixYears = dateMinusYears(6);

  const stats = { warned: 0, purged: 0, errors: 0, details: [] };

  // === PHASES 1 & 2 — CONSERVATION 6 ANS (2026-10-12) ===
  // Fin de conservation = 6 ans après la DERNIÈRE opération de caisse ou la fin du service (la plus tardive),
  // calculée en base (lx_prive.salon_fin_conservation). Préavis e-mail 30 jours avant, puis suppression complète
  // par purge_salon_6ans (vérifie elle-même délai + préavis, trace dans salons_purges / admin_log).
  // (Avant : simple DELETE sur salons, qui échouait sur les garde-fous NF525.)
  try {
    const rc = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/rpc/retention_6ans_candidats`, { method: "POST", headers: _sbHeaders(env), body: "{}" });
    const c = rc.ok ? await rc.json() : null;
    if (!c) { stats.errors++; console.warn(`[retention] candidats illisibles: ${rc.status}`); }
    for (const salon of ((c && c.a_prevenir) || [])) {
      try {
        if (salon.email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(salon.email)) await sendRetentionWarningEmail(env, salon);
        await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/salons?id=eq.${salon.id}`, {
          method: "PATCH",
          headers: { apikey: sbKey, Authorization: `Bearer ${sbKey}`, "Content-Type": "application/json", Prefer: "return=minimal" },
          body: JSON.stringify({ retention_warned_at: new Date().toISOString() })
        });
        stats.warned++;
        stats.details.push({ phase: "warned", id: salon.id, nom: salon.nom });
      } catch (e) { stats.errors++; console.error(`[retention] préavis ${salon.id}:`, e?.message || e); }
    }
    for (const salon of ((c && c.a_supprimer) || [])) {
      try {
        const rp = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/rpc/purge_salon_6ans`, { method: "POST", headers: _sbHeaders(env), body: JSON.stringify({ p_salon: salon.id }) });
        const r = rp.ok ? await rp.json() : null;
        if (!r || !r.ok) { stats.errors++; console.error(`[retention] purge ${salon.id} refusée:`, r && r.err); continue; }
        // Fichiers : justificatifs + photos clients du salon
        // 03/11 (audit RGPD panel I3) : pièces jointes du support supprimées aussi
        for (const [bucket, prefixe] of [["salon-documents", `documents/${salon.id}`], ["client-photos", salon.id], ["support-pieces", salon.id], ["demande-photos", salon.id], [LX_CAMP_IMG_SEAU, salon.id]]) { // 15/12/2026 : + photos du fil sur mesure
          try {
            const chemins = [];
            const lst = await fetch(`${CONFIG.SUPABASE_URL}/storage/v1/object/list/${bucket}`, { method: "POST", headers: _sbHeaders(env), body: JSON.stringify({ prefix: prefixe, limit: 1000 }) });
            for (const it of (lst.ok ? await lst.json() : [])) {
              if (it.id) chemins.push(`${prefixe}/${it.name}`);
              else {
                const l2 = await fetch(`${CONFIG.SUPABASE_URL}/storage/v1/object/list/${bucket}`, { method: "POST", headers: _sbHeaders(env), body: JSON.stringify({ prefix: `${prefixe}/${it.name}`, limit: 1000 }) });
                for (const x of (l2.ok ? await l2.json() : [])) if (x.id) chemins.push(`${prefixe}/${it.name}/${x.name}`);
              }
            }
            if (chemins.length) await fetch(`${CONFIG.SUPABASE_URL}/storage/v1/object/${bucket}`, { method: "DELETE", headers: _sbHeaders(env), body: JSON.stringify({ prefixes: chemins }) });
          } catch (_) {}
        }
        // Compte de connexion du gérant : supprimé seulement s'il n'a aucun autre établissement et n'est pas un compte Luxyra
        try {
          if (r.user_id && Number(r.autres_salons) === 0) {
            const adm = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/admin_users?select=user_id&user_id=eq.${r.user_id}`, { headers: _sbHeaders(env) });
            const estAdmin = adm.ok ? ((await adm.json()) || []).length > 0 : true;
            if (!estAdmin) await fetch(`${CONFIG.SUPABASE_URL}/auth/v1/admin/users/${r.user_id}`, { method: "DELETE", headers: { apikey: sbKey, Authorization: `Bearer ${sbKey}` } });
          }
        } catch (_) {}
        stats.purged++;
        stats.details.push({ phase: "purged", id: salon.id, nom: salon.nom, lignes: r.lignes });
        try { await sendRetentionPurgedAdminEmail(env, { id: salon.id, nom: salon.nom, cancelled_at: salon.fin }); } catch (_e) {}
      } catch (e) { stats.errors++; console.error(`[retention] purge ${salon.id}:`, e?.message || e); }
    }
  } catch (e) {
    console.error("[retention] 6 ans exception:", e?.message || e);
    stats.errors++;
  }

  // === PHASE 3 — PURGE DEVIS > 10 ANS ===
  // Code de commerce art L123-22 : conservation min 10 ans des documents
  // commerciaux (devis, bons de commande...). Au-delà : purge auto pour
  // ne pas accumuler indéfiniment et plomber la DB des salons actifs.
  // Pas de préavis nécessaire (pas une obligation NF525/fiscale, juste UX).
  try {
    const tenYears = (() => { const d = new Date(now); d.setFullYear(d.getFullYear() - 10); return d.toISOString(); })();
    const delDevisRes = await fetch(
      `${CONFIG.SUPABASE_URL}/rest/v1/devis?created_at=lte.${encodeURIComponent(tenYears)}`,
      { method: "DELETE", headers: { apikey: sbKey, Authorization: `Bearer ${sbKey}`, Prefer: "return=representation" } }
    );
    if (delDevisRes.ok) {
      const deleted = await delDevisRes.json().catch(() => []);
      stats.devisPurged = Array.isArray(deleted) ? deleted.length : 0;
      if (stats.devisPurged > 0) {
        console.log(`[retention] phase 3 (devis 10 ans) : ${stats.devisPurged} devis purgés`);
        stats.details.push({ phase: "devis_purged_10y", count: stats.devisPurged });
      }
    } else {
      console.warn(`[retention] phase 3 (devis) failed: ${delDevisRes.status}`);
      stats.errors++;
    }
  } catch (e) {
    console.error("[retention] phase 3 (devis) exception:", e?.message || e);
    stats.errors++;
  }

  return stats;
}

// Email préavis 30 jours avant suppression (2026-10-12 : mise en page Luxyra commune, lxMailLayout)
async function sendRetentionWarningEmail(env, salon) {
  if (!env.BREVO_API_KEY) { console.warn("[retention] BREVO_API_KEY missing — skip email"); return; }
  // date calculée en base (6 ans après la dernière opération de caisse ou la fin du service)
  let purgeDate;
  if (salon.fin) purgeDate = new Date(salon.fin);
  else { purgeDate = new Date(salon.cancelled_at); purgeDate.setFullYear(purgeDate.getFullYear() + 6); }
  const purgeFmt = purgeDate.toLocaleDateString("fr-FR", { timeZone: "Europe/Paris", day: "numeric", month: "long", year: "numeric" });
  const nom = String(salon.nom || "votre établissement").replace(/</g, "&lt;");
  const corps = `<p>Bonjour,</p>
<p>Le service Luxyra de <b>${nom}</b> a pris fin il y a près de 6 ans. Comme la loi l'impose (art. L102 B du Livre des procédures fiscales), nous avons conservé vos documents de caisse pendant toute cette durée.</p>
<div style="background:#fbf6e9;border-left:4px solid #c8a84e;padding:14px 16px;margin:18px 0;border-radius:6px"><b>Vos données seront supprimées définitivement le ${purgeFmt}</b> (dans environ 30 jours) : tickets, clôtures, journal, factures et toutes les autres données de l'établissement.</div>
<p>Pour garder une copie, connectez-vous d'ici là en mode archives (lecture seule) et téléchargez vos documents : tickets, FEC pour votre expert-comptable, archive fiscale signée.</p>
${lxMailBouton("Accéder à mes archives", "https://luxyra.fr/app")}
<p style="font-size:13px;color:#666">Une fois connecté, choisissez « Accéder à mes archives comptables ». Après le ${purgeFmt}, plus aucune récupération ne sera possible.</p>`;
  try {
    await brevoSendEmail(env, { to: salon.email, toName: salon.nom || "", senderEmail: "contact@luxyra.fr", senderName: "Luxyra",
      subject: `Vos données Luxyra seront supprimées le ${purgeFmt}`,
      htmlContent: lxMailLayout(corps, { titre: "Suppression prochaine de vos archives" }),
      textContent: `Le service Luxyra de ${salon.nom || "votre établissement"} a pris fin il y a près de 6 ans. Vos documents de caisse et toutes les données de l'établissement seront supprimés définitivement le ${purgeFmt}. Pour garder une copie, connectez-vous en mode archives d'ici là : https://luxyra.fr/app`,
      replyTo: null, attachment: null });
  } catch (e) {
    console.error(`[retention] sendRetentionWarningEmail exception:`, e?.message || e);
  }
}

// Notif admin Luxyra après purge (pour audit interne)
async function sendRetentionPurgedAdminEmail(env, salon) {
  if (!env.BREVO_API_KEY) return;
  const adminEmail = env.LUXYRA_ADMIN_EMAIL || "contact@luxyra.fr";
  const html = `<p>Salon résilié purgé automatiquement (rétention 6 ans atteinte) :</p>
<ul>
<li><strong>ID</strong> : ${salon.id}</li>
<li><strong>Nom</strong> : ${salon.nom || "(sans nom)"}</li>
<li><strong>Email</strong> : ${salon.email || "(non renseigné)"}</li>
<li><strong>Résilié le</strong> : ${salon.cancelled_at}</li>
<li><strong>Préavis envoyé le</strong> : ${salon.retention_warned_at}</li>
<li><strong>Purgé le</strong> : ${new Date().toISOString()}</li>
</ul>`;
  try {
    await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: { "api-key": env.BREVO_API_KEY, "Content-Type": "application/json" },
      body: JSON.stringify({
        sender: { name: "Luxyra Cron", email: "contact@luxyra.fr" },
        to: [{ email: adminEmail, name: "Admin Luxyra" }],
        subject: `[Audit] Salon ${salon.nom || salon.id} purgé (rétention 6 ans)`,
        htmlContent: html
      })
    });
  } catch (e) {
    console.error("[retention] admin notif failed:", e?.message || e);
  }
}

// ============================================================
// INTEGRITY CHECK JOB (cron quotidien) — audit auto tous salons
// Appelle public.check_data_integrity(salon_id) en READ-ONLY pour chaque
// salon actif, agrège les anomalies, et envoie un email à support@luxyra.fr
// UNIQUEMENT si au moins une anomalie CRITICAL ou WARNING est trouvée.
// Inbox vide = tout va bien.
// ============================================================
async function runIntegrityCheckJob(env) {
  const supabaseUrl = env.SUPABASE_URL || "https://kxdgjtvrkwugbifgppai.supabase.co";
  const supabaseKey = env.SUPABASE_SERVICE_KEY;
  if (!supabaseKey) {
    console.error("[integrity] SUPABASE_SERVICE_KEY manquant — skip");
    return { status: "skipped", reason: "no_service_key" };
  }

  // 1) Lister les salons actifs
  const salonsResp = await fetch(
    `${supabaseUrl}/rest/v1/salons?select=id,nom,siret,email,gerant_prenom,gerant_nom&status=neq.cancelled&user_id=not.is.null`,
    { headers: { apikey: supabaseKey, Authorization: `Bearer ${supabaseKey}` } }
  );
  if (!salonsResp.ok) {
    const t = await salonsResp.text();
    throw new Error(`Liste salons failed: ${salonsResp.status} ${t.slice(0, 200)}`);
  }
  const salons = await salonsResp.json();

  let allAnomalies = [];      // anomalies cumulées tous salons
  let salonsChecked = 0;
  let salonsWithIssues = 0;
  let totalCritical = 0;
  let totalWarning = 0;

  // 2) Pour chaque salon, RPC check_data_integrity
  for (const salon of salons) {
    salonsChecked++;
    try {
      const rpcResp = await fetch(`${supabaseUrl}/rest/v1/rpc/check_data_integrity`, {
        method: "POST",
        headers: {
          apikey: supabaseKey,
          Authorization: `Bearer ${supabaseKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ p_salon_id: salon.id }),
      });
      if (!rpcResp.ok) {
        console.error(`[integrity] RPC failed pour salon ${salon.nom}: ${rpcResp.status}`);
        continue;
      }
      const anomalies = await rpcResp.json();
      if (Array.isArray(anomalies) && anomalies.length > 0) {
        salonsWithIssues++;
        anomalies.forEach((a) => {
          if (a.severity === "CRITICAL") totalCritical++;
          else if (a.severity === "WARNING") totalWarning++;
          allAnomalies.push({ ...a, salon_id: salon.id, salon_nom: salon.nom, salon_email: salon.email });
        });
      }
    } catch (e) {
      console.error(`[integrity] erreur salon ${salon.nom}:`, e?.message || e);
    }
  }

  console.log(`[integrity] ${salonsChecked} salons checkés, ${salonsWithIssues} avec anomalies (${totalCritical} CRITICAL, ${totalWarning} WARNING)`);

  // 3) Envoi email à support@luxyra.fr SI au moins 1 anomalie CRITICAL ou WARNING
  if (totalCritical === 0 && totalWarning === 0) {
    return { status: "ok", salons_checked: salonsChecked, anomalies: 0 };
  }

  const date = new Date().toISOString().slice(0, 10);
  const sev = totalCritical > 0 ? "🚨 CRITICAL" : "⚠️ WARNING";
  const subject = `[Luxyra] ${sev} — Audit intégrité ${date} (${salonsWithIssues}/${salonsChecked} salons)`;

  // HTML email pro
  let html = `
    <div style="font-family:system-ui,Arial,sans-serif;max-width:700px;margin:0 auto;color:#1a1a1a">
      <div style="background:#0a0a0a;color:#c8a84e;padding:24px 30px;text-align:center">
        <h1 style="margin:0;font-family:Georgia,serif;font-size:24px;letter-spacing:3px">LUXYRA</h1>
        <div style="font-size:11px;letter-spacing:2px;margin-top:4px">RAPPORT D'AUDIT INTÉGRITÉ QUOTIDIEN</div>
      </div>
      <div style="padding:24px 30px;background:#fff">
        <h2 style="color:${totalCritical > 0 ? "#c43838" : "#d4a437"};margin:0 0 8px">${sev} — ${date}</h2>
        <p style="color:#555;font-size:14px;line-height:1.6">
          Audit automatique exécuté sur <strong>${salonsChecked}</strong> salon(s) actif(s).
          <strong>${salonsWithIssues}</strong> salon(s) avec anomalies détectées.<br>
          <strong style="color:#c43838">${totalCritical}</strong> anomalies CRITICAL.
          <strong style="color:#d4a437">${totalWarning}</strong> anomalies WARNING.
        </p>
  `;

  // Grouper par salon
  const bySalon = {};
  allAnomalies.forEach((a) => {
    if (!bySalon[a.salon_id]) bySalon[a.salon_id] = { nom: a.salon_nom, email: a.salon_email, items: [] };
    bySalon[a.salon_id].items.push(a);
  });

  for (const salonId of Object.keys(bySalon)) {
    const s = bySalon[salonId];
    html += `
      <div style="margin-top:24px;padding:18px;border-left:4px solid #c8a84e;background:#faf8f3">
        <div style="font-weight:700;font-size:16px;color:#1a1a1a">${escapeHtml(s.nom)}</div>
        <div style="font-size:11px;color:#888;margin-bottom:12px">${escapeHtml(s.email || "")} · ${s.items.length} anomalie(s)</div>
        <table style="width:100%;border-collapse:collapse;font-size:13px">
          <thead>
            <tr style="background:#f0ebe0">
              <th style="padding:8px;text-align:left;border-bottom:1px solid #ddd">Sév.</th>
              <th style="padding:8px;text-align:left;border-bottom:1px solid #ddd">Cat.</th>
              <th style="padding:8px;text-align:left;border-bottom:1px solid #ddd">Règle</th>
              <th style="padding:8px;text-align:left;border-bottom:1px solid #ddd">Détail</th>
            </tr>
          </thead>
          <tbody>`;
    s.items.forEach((a) => {
      const sevColor = a.severity === "CRITICAL" ? "#c43838" : a.severity === "WARNING" ? "#d4a437" : "#888";
      html += `
        <tr style="border-bottom:1px solid #eee">
          <td style="padding:8px;color:${sevColor};font-weight:700">${a.severity}</td>
          <td style="padding:8px;color:#666">${a.category}</td>
          <td style="padding:8px;font-family:monospace;font-size:11px;color:#444">${a.rule}</td>
          <td style="padding:8px;color:#1a1a1a">${escapeHtml(a.detail || "")}</td>
        </tr>`;
    });
    html += `</tbody></table></div>`;
  }

  html += `
        <p style="font-size:11px;color:#999;margin-top:30px;padding-top:16px;border-top:1px solid #eee;line-height:1.5">
          Audit automatique généré par <strong>public.check_data_integrity()</strong> sur la base Luxyra.
          Action en lecture seule, aucune donnée modifiée. Pour investiguer une anomalie : se connecter
          au panneau admin Luxyra ou à Supabase SQL Editor.<br>
          Si tout est OK demain, vous ne recevrez aucun email — c'est normal.
        </p>
      </div>
    </div>`;

  // Plain text fallback
  let text = `[Luxyra] Audit intégrité ${date}\n\n${salonsChecked} salons checkés, ${salonsWithIssues} avec anomalies\n${totalCritical} CRITICAL, ${totalWarning} WARNING\n\n`;
  for (const salonId of Object.keys(bySalon)) {
    const s = bySalon[salonId];
    text += `--- ${s.nom} (${s.items.length} anomalies) ---\n`;
    s.items.forEach((a) => {
      text += `  [${a.severity}] ${a.rule}: ${a.detail}\n`;
    });
    text += "\n";
  }

  try {
    await brevoSendEmail(env, {
      to: "support@luxyra.fr",
      toName: "Support Luxyra",
      senderEmail: "contact@luxyra.fr",
      senderName: "Luxyra Audit",
      subject,
      htmlContent: html,
      textContent: text,
    });
    console.log("[integrity] email envoyé à support@luxyra.fr");
  } catch (e) {
    console.error("[integrity] envoi email échoué:", e?.message || e);
  }

  return { status: "alert_sent", salons_checked: salonsChecked, salons_with_issues: salonsWithIssues, critical: totalCritical, warning: totalWarning };
}

// Helper : escape HTML basique pour les emails
function escapeHtml(s) {
  return String(s || "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

// ============================================================
// UNSUBSCRIBE — Désabonnement RGPD 1-clic via lien email
// Token HMAC : base64url(clientId|channel|ts).signature
// Pas de login requis. Met sms_ok ou email_ok à false directement.
// ============================================================
async function generateUnsubscribeToken(clientId, channel, env) {
  // channel : "email" ou "sms" ou "all"
  const ts = Math.floor(Date.now() / 1000);
  const payload = `${clientId}|${channel}|${ts}`;
  const secret = env.STRIPE_WEBHOOK_SECRET || env.SUPABASE_SERVICE_KEY || "luxyra_fallback";
  const sig = await hmacSignHex(payload, secret);
  // base64url-safe
  const b64 = btoa(payload).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
  return `${b64}.${sig.slice(0, 24)}`;
}

function buildUnsubscribeUrl(clientId, channel, env) {
  // Asynchrone réellement, mais on retourne une Promise<string>
  return generateUnsubscribeToken(clientId, channel, env).then(token =>
    `https://luxyra.fr/api/unsubscribe?token=${encodeURIComponent(token)}`
  );
}

async function handleUnsubscribe(request, env) {
  const url = new URL(request.url);
  const token = url.searchParams.get("token");
  if (!token) return htmlResponse(unsubscribePage("error", "Lien invalide ou expiré."), 400);

  // Vérifie token
  const parts = token.split(".");
  if (parts.length !== 2) return htmlResponse(unsubscribePage("error", "Lien malformé."), 400);
  let payload;
  try {
    const b64 = parts[0].replace(/-/g, '+').replace(/_/g, '/');
    payload = atob(b64 + "===".slice(0, (4 - b64.length % 4) % 4));
  } catch (e) {
    return htmlResponse(unsubscribePage("error", "Lien corrompu."), 400);
  }
  const secret = env.STRIPE_WEBHOOK_SECRET || env.SUPABASE_SERVICE_KEY || "luxyra_fallback";
  const expectedSig = (await hmacSignHex(payload, secret)).slice(0, 24);
  if (!constantTimeEquals(expectedSig, parts[1])) {
    return htmlResponse(unsubscribePage("error", "Signature invalide."), 403);
  }

  const [clientId, channel, ts] = payload.split("|");
  if (!clientId || !channel) return htmlResponse(unsubscribePage("error", "Données manquantes."), 400);
  // 2026-10-17 audit réglages (#4) : un simple affichage (GET : antivirus / aperçu des messageries qui ouvrent les liens)
  // ne désinscrit plus personne : page de confirmation, la désinscription se fait au clic (POST, ou « un clic » RFC 8058).
  if (request.method === "GET") return htmlResponse(lxPageConfirmerDesinscription(url.pathname + url.search, channel === "sms" ? "des SMS" : channel === "all" ? "de toutes les communications" : "des e-mails", ""));

  // Update DB : passer sms_ok/email_ok à false selon le canal
  const sbKey = env.SUPABASE_SERVICE_KEY;
  if (!sbKey) return htmlResponse(unsubscribePage("error", "Configuration serveur incorrecte."), 500);
  const supabaseUrl = env.SUPABASE_URL || "https://kxdgjtvrkwugbifgppai.supabase.co";

  const updates = {};
  if (channel === "email" || channel === "all") updates.email_ok = false;
  if (channel === "sms" || channel === "all") updates.sms_ok = false;
  if (Object.keys(updates).length === 0) {
    return htmlResponse(unsubscribePage("error", "Canal inconnu."), 400);
  }

  const resp = await fetch(`${supabaseUrl}/rest/v1/clients?id=eq.${clientId}`, {
    method: "PATCH",
    headers: {
      apikey: sbKey,
      Authorization: "Bearer " + sbKey,
      "Content-Type": "application/json",
      Prefer: "return=representation",
    },
    body: JSON.stringify(updates),
  });
  if (!resp.ok) {
    const t = await resp.text();
    console.error("[unsubscribe] DB error:", resp.status, t);
    return htmlResponse(unsubscribePage("error", "Erreur serveur. Veuillez réessayer ou contacter support@luxyra.fr"), 500);
  }
  const data = await resp.json();
  if (!Array.isArray(data) || data.length === 0) {
    return htmlResponse(unsubscribePage("error", "Client introuvable."), 404);
  }

  // Trace audit
  try {
    const c = data[0];
    await fetch(`${supabaseUrl}/rest/v1/audit_log`, {
      method: "POST",
      headers: { apikey: sbKey, Authorization: "Bearer " + sbKey, "Content-Type": "application/json" },
      body: JSON.stringify({
        salon_id: c.salon_id,
        action: "RGPD_UNSUBSCRIBE",
        details: `Client ${c.prenom||""} ${c.nom||""} (${c.email||c.telephone||"?"}) désabonné canal "${channel}" via lien email`,
        timestamp_action: new Date().toISOString(),
        operator_name: "Auto (lien email RGPD)",
      }),
    });
  } catch (e) { console.warn("[unsubscribe] audit log fail:", e?.message); }

  return htmlResponse(unsubscribePage("ok", channel === "email" ? "Vous êtes désabonné des emails." : channel === "sms" ? "Vous êtes désabonné des SMS." : "Vous êtes désabonné de toutes les communications."));
}

// ============================================================
// 2026-10-17 — PAGE DE DÉSINSCRIPTION LUXYRA (luxyra.fr/s/<code>, luxyra.fr/stop/<code>, /api/unsubscribe)
// Même identité que le site (fond noir, or #c8a84e, Playfair Display + DM Sans auto-hébergées, logo).
// États : confirmer (motif obligatoire ; « Autre » -> précision 5 à 300 caractères), succes, deja, reinscrit,
//         invalide, erreur, impossible (réinscription refusée), trop (limite de requêtes).
// Ce que fait réellement la base (docs/migrations_1017/desinscription_motifs.sql) :
//   SMS    -> opposition GLOBALE du numéro aux SMS publicitaires (tous les établissements Luxyra), rappels gardés ;
//   e-mail -> e-mails d'offres de CET établissement seulement (fiche client du salon), e-mails de RDV gardés.
// ============================================================
const LX_DESINSCR_MOTIFS = [
  ["trop_de_messages", "Trop de messages"],
  ["offres_sans_interet", "Les offres ne m’intéressent pas"],
  ["ne_vient_plus", "Je ne viens plus dans cet établissement"],
  ["jamais_inscrit", "Je ne me suis jamais inscrit(e)"],
  ["autre_moyen", "Je préfère être contacté(e) autrement (e-mail, téléphone…)"],
  ["autre", "Autre"],
];
const LX_DESINSCR_MOTIFS_OK = new Set(LX_DESINSCR_MOTIFS.map((m) => m[0]));

// Texte « ce qui s'arrête » selon le canal (HTML ; le nom du salon est échappé ici)
function lxDesinscrPortee(canal, salon) {
  const s = salon ? `<strong>${escapeHtml(salon)}</strong>` : "cet établissement";
  if (canal === "sms") return `Vous ne recevrez plus de SMS publicitaires (offres, anniversaire, relances) de ${s}, ni des autres établissements qui utilisent Luxyra : l’arrêt s’applique à votre numéro de téléphone.`;
  if (canal === "all") return `Vous ne recevrez plus d’e-mails d’offres de ${s}, ni de SMS publicitaires d’aucun établissement utilisant Luxyra (l’arrêt des SMS s’applique à votre numéro).`;
  return `Vous ne recevrez plus les e-mails d’offres et d’actualités de ${s}. Les autres établissements ne sont pas concernés.`;
}
function lxDesinscrRdv(canal) {
  return canal === "sms"
    ? "Les SMS de confirmation et de rappel de vos rendez-vous continuent."
    : canal === "all" ? "Les confirmations et rappels de vos rendez-vous (SMS et e-mail) continuent."
    : "Les e-mails de confirmation et de rappel de vos rendez-vous continuent.";
}

// o : { etat, action, canal, salon, annulable, motif, texte, erreur, champ, message, nonce }
function lxPageDesinscription(o) {
  o = o || {};
  const etat = o.etat || "erreur", canal = o.canal || "email", nonce = o.nonce || "";
  const icones = {
    confirmer: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16v12H4z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="m4 7 8 6 8-6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>',
    succes: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="m8 12.5 2.7 2.7L16.2 9.6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    info: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M12 11v5M12 7.6v.4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
    alerte: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5 21 19H3z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M12 10v4.2M12 16.6v.4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
  };
  const formReinscrire = (o.annulable && o.action)
    ? `<form method="POST" action="${escapeHtml(o.action)}" class="reins"><input type="hidden" name="action" value="reinscrire">
<button type="submit" class="btn btn-ghost">Je me suis trompé(e) : me réinscrire</button>
<p class="petit">Possible pendant 48 h après la désinscription.</p></form>` : "";
  const changerAvis = `<p class="petit">Pour recevoir à nouveau les offres plus tard, adressez-vous à l’établissement ou écrivez à <a href="mailto:support@luxyra.fr">support@luxyra.fr</a>${canal === "sms" || canal === "all" ? " (ou répondez START à un SMS publicitaire reçu)" : ""}.</p>`;
  let ton = "or", icone = icones.info, titre = "", corps = "";

  if (etat === "confirmer") {
    icone = icones.confirmer;
    titre = canal === "sms" ? "Ne plus recevoir de SMS publicitaires ?" : canal === "all" ? "Ne plus recevoir d’offres ?" : "Ne plus recevoir d’e-mails d’offres ?";
    const err = o.erreur ? `<div class="err" role="alert" id="lxErr">${escapeHtml(o.erreur)}</div>` : `<div class="err" role="alert" id="lxErr" hidden></div>`;
    const radios = LX_DESINSCR_MOTIFS.map(([v, l], i) =>
      `<label class="opt"><input type="radio" name="motif" value="${v}" required${o.motif === v ? " checked" : ""}${i === 0 && o.champ === "motif" ? ' aria-invalid="true"' : ""}><span>${escapeHtml(l)}</span></label>`).join("");
    const autre = o.motif === "autre";
    corps = `<p class="lead">${lxDesinscrPortee(canal, o.salon)}</p>
<p class="ok-rdv">${icones.succes}<span>${lxDesinscrRdv(canal)}</span></p>
<form method="POST" action="${escapeHtml(o.action || "")}" id="lxForm" novalidate>
<input type="hidden" name="action" value="desinscrire">
<fieldset><legend>Pourquoi vous désinscrivez-vous ? <span class="req">(obligatoire)</span></legend>
<p class="petit" id="lxAide">Votre réponse est anonyme : elle sert seulement à améliorer les envois.</p>
<div class="opts" role="radiogroup" aria-describedby="lxAide">${radios}</div>
<div class="autre" id="lxAutre"${autre ? "" : " data-cache"}>
<label for="lxTexte">Précisez votre motif <span class="req">(obligatoire pour « Autre », 5 à 300 caractères)</span></label>
<textarea id="lxTexte" name="texte" rows="3" minlength="5" maxlength="300" aria-describedby="lxCpt"${o.champ === "texte" ? ' aria-invalid="true"' : ""}>${escapeHtml(o.texte || "")}</textarea>
<div class="cpt" id="lxCpt" aria-live="polite">${(o.texte || "").length} / 300</div></div>
</fieldset>
${err}
<button type="submit" class="btn btn-or">Confirmer la désinscription</button>
</form>
<p class="petit centre">Rien n’est modifié tant que vous n’avez pas confirmé.</p>`;
  } else if (etat === "confirmer_simple") {
    // ancienne route /api/unsubscribe (jeton signé) : confirmation sans motif
    icone = icones.confirmer;
    titre = canal === "sms" ? "Ne plus recevoir de SMS ?" : canal === "all" ? "Ne plus recevoir de messages ?" : "Ne plus recevoir d’e-mails ?";
    corps = `<p class="lead">${o.phrase ? escapeHtml(o.phrase) : ""}${o.phrase ? "" : "Confirmez votre désinscription"}${!o.phrase && o.salon ? " de <strong>" + escapeHtml(o.salon) + "</strong>" : ""}${o.phrase ? "" : "."}</p>
<form method="POST" action="${escapeHtml(o.action || "")}"><input type="hidden" name="confirmer" value="1">
<button type="submit" class="btn btn-or">Confirmer la désinscription</button></form>
<p class="petit centre">Rien n’est modifié tant que vous n’avez pas confirmé.</p>`;
  } else if (etat === "succes_simple") {
    ton = "vert"; icone = icones.succes;
    titre = "Vous êtes désinscrit(e)";
    corps = `<p class="lead">${escapeHtml(o.message || "Votre désinscription est enregistrée.")}</p>${changerAvis}`;
  } else if (etat === "succes" || etat === "deja") {
    ton = "vert"; icone = icones.succes;
    titre = etat === "succes" ? "Vous êtes désinscrit(e)" : "Vous êtes déjà désinscrit(e)";
    corps = `<p class="lead">${lxDesinscrPortee(canal, o.salon)}</p>
<p class="ok-rdv">${icones.succes}<span>${lxDesinscrRdv(canal)}</span></p>
${etat === "succes" && o.merci ? '<p class="petit centre">Merci pour votre réponse.</p>' : ""}
${formReinscrire || changerAvis}`;
  } else if (etat === "reinscrit") {
    ton = "vert"; icone = icones.succes;
    titre = "C’est noté : vous êtes réinscrit(e)";
    corps = `<p class="lead">${canal === "sms"
      ? `Vous pourrez de nouveau recevoir les SMS d’offres${o.salon ? " de <strong>" + escapeHtml(o.salon) + "</strong>" : ""} et des établissements Luxyra dont vous êtes client(e).`
      : `Vous pourrez de nouveau recevoir les e-mails d’offres${o.salon ? " de <strong>" + escapeHtml(o.salon) + "</strong>" : ""}.`}</p>
<p class="petit centre">Chaque message publicitaire contient un lien pour vous désinscrire à nouveau.</p>`;
  } else if (etat === "invalide") {
    ton = "rouge"; icone = icones.alerte;
    titre = "Ce lien n’est pas valide";
    corps = `<p class="lead">${escapeHtml(o.message || "Le lien est incomplet, mal recopié ou n’existe plus.")}</p>
<p class="petit">Vérifiez qu’il est identique à celui du message reçu (luxyra.fr/s/ suivi de 6 caractères). Pour vous désinscrire autrement : répondez STOP à un SMS publicitaire, contactez l’établissement ou écrivez à <a href="mailto:support@luxyra.fr">support@luxyra.fr</a>.</p>`;
  } else if (etat === "impossible") {
    ton = "rouge"; icone = icones.alerte;
    titre = "Réinscription impossible ici";
    corps = `<p class="lead">${escapeHtml(o.message || "La réinscription par ce lien n’est plus possible.")}</p>
<p class="petit">Votre désinscription reste enregistrée. ${lxDesinscrRdv(canal)}</p>`;
  } else if (etat === "trop") {
    ton = "rouge"; icone = icones.alerte;
    titre = "Trop de demandes";
    corps = `<p class="lead">Merci de patienter une minute, puis de recharger la page.</p>`;
  } else {
    ton = "rouge"; icone = icones.alerte;
    titre = "Un souci technique est survenu";
    corps = `<p class="lead">${escapeHtml(o.message || "Votre demande n’a pas pu être enregistrée.")}</p>
<p class="petit">Réessayez dans quelques instants. Si le problème continue, écrivez à <a href="mailto:support@luxyra.fr">support@luxyra.fr</a> : nous ferons la désinscription pour vous.</p>`;
  }

  const script = etat === "confirmer" ? `<script nonce="${nonce}">(function(){
var f=document.getElementById("lxForm"),bloc=document.getElementById("lxAutre"),t=document.getElementById("lxTexte"),c=document.getElementById("lxCpt"),e=document.getElementById("lxErr");
function choix(){var r=f.querySelector('input[name="motif"]:checked');return r?r.value:"";}
function maj(){var a=choix()==="autre";if(a){bloc.removeAttribute("data-cache");t.required=true;}else{bloc.setAttribute("data-cache","");t.required=false;}}
function erreur(m,el){e.textContent=m;e.hidden=false;if(el){el.setAttribute("aria-invalid","true");el.focus();}}
f.addEventListener("change",function(ev){if(ev.target.name==="motif"){maj();e.hidden=true;if(choix()==="autre")t.focus();}});
t.addEventListener("input",function(){c.textContent=t.value.length+" / 300";t.removeAttribute("aria-invalid");});
f.addEventListener("submit",function(ev){var m=choix(),v=t.value.replace(/\\s+/g," ").trim();
if(!m){ev.preventDefault();erreur("Choisissez un motif pour confirmer.",f.querySelector('input[name="motif"]'));return;}
if(m==="autre"&&(v.length<5||v.length>300)){ev.preventDefault();erreur("Précisez votre motif : 5 à 300 caractères.",t);return;}
var b=f.querySelector("button[type=submit]");b.disabled=true;b.textContent="Enregistrement…";});
maj();})();</script>` : "";

  return `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="robots" content="noindex,nofollow"><meta name="referrer" content="no-referrer"><meta name="theme-color" content="#050508">
<title>${escapeHtml(titre)} — Luxyra</title>
<link rel="icon" href="/icon-192.png"><link rel="stylesheet" href="/fonts/luxyra-fonts.css">
<style>
:root{--bg:#050508;--card:#0f0f17;--bd:rgba(200,168,78,.22);--bd2:rgba(255,255,255,.1);--or:#c8a84e;--or2:#e6c266;--txt:#f5f2ea;--txt2:#b4afa6;--txt3:#8a857d;--vert:#4ade80;--rouge:#f87171;--f1:'DM Sans',system-ui,-apple-system,'Segoe UI',Roboto,Arial,sans-serif;--f2:'Playfair Display',Georgia,serif}
*{box-sizing:border-box}html{-webkit-text-size-adjust:100%}
body{margin:0;min-height:100vh;min-height:100dvh;background:var(--bg) radial-gradient(ellipse 80% 50% at 50% -10%,rgba(200,168,78,.13),transparent 70%) no-repeat;color:var(--txt);font-family:var(--f1);line-height:1.6;display:flex;flex-direction:column;align-items:center;padding:28px 16px calc(28px + env(safe-area-inset-bottom));-webkit-font-smoothing:antialiased}
.marque{display:flex;flex-direction:column;align-items:center;gap:8px;margin:4px 0 22px;text-decoration:none}
.marque img{width:68px;height:68px;border-radius:16px;box-shadow:0 8px 30px rgba(200,168,78,.18)}
main{width:100%;max-width:520px;background:linear-gradient(180deg,rgba(200,168,78,.06),rgba(255,255,255,.01) 140px),var(--card);border:1px solid var(--bd);border-radius:20px;padding:28px 22px 24px;box-shadow:0 20px 60px rgba(0,0,0,.55)}
.ico{width:52px;height:52px;margin:0 auto 14px;border-radius:50%;display:flex;align-items:center;justify-content:center;border:1px solid currentColor;background:rgba(255,255,255,.02)}
.ico svg{width:26px;height:26px}.t-or .ico{color:var(--or)}.t-vert .ico{color:var(--vert)}.t-rouge .ico{color:var(--rouge)}
h1{font-family:var(--f2);font-weight:700;font-size:clamp(22px,5.6vw,27px);line-height:1.25;text-align:center;margin:0 0 12px;color:var(--txt)}
.t-or h1{color:var(--or2)}
.lead{font-size:15.5px;color:var(--txt);text-align:center;margin:0 0 14px}.lead strong{color:var(--or2)}
.ok-rdv{display:flex;gap:10px;align-items:flex-start;background:rgba(74,222,128,.07);border:1px solid rgba(74,222,128,.25);border-radius:12px;padding:11px 13px;font-size:14px;color:#d9f7e3;margin:0 0 18px}
.ok-rdv svg{width:20px;height:20px;flex:none;color:var(--vert);margin-top:1px}
fieldset{border:0;padding:0;margin:0 0 6px}legend{font-weight:700;font-size:15px;margin-bottom:2px;padding:0}
.req{font-weight:400;color:var(--txt3);font-size:13px}
.opts{display:grid;gap:8px;margin-top:10px}
.opt{display:flex;align-items:center;gap:12px;min-height:48px;padding:11px 14px;border:1px solid var(--bd2);border-radius:12px;cursor:pointer;background:rgba(255,255,255,.02);transition:border-color .15s,background .15s;font-size:14.5px}
.opt:hover{border-color:rgba(200,168,78,.45)}
.opt input{width:20px;height:20px;margin:0;flex:none;accent-color:var(--or);cursor:pointer}
.opt:has(input:checked){border-color:var(--or);background:rgba(200,168,78,.09)}
.opt input:focus-visible{outline:2px solid var(--or2);outline-offset:3px}
.autre{margin-top:12px}.autre[data-cache]{display:none}
.autre label{display:block;font-size:14px;font-weight:600;margin-bottom:6px}
textarea{width:100%;min-height:92px;resize:vertical;background:rgba(255,255,255,.04);border:1px solid var(--bd2);border-radius:12px;color:var(--txt);font:inherit;font-size:15px;padding:11px 13px}
textarea:focus{outline:none;border-color:var(--or);box-shadow:0 0 0 3px rgba(200,168,78,.2)}
[aria-invalid="true"]{border-color:var(--rouge)!important}
.cpt{text-align:right;font-size:12px;color:var(--txt3);margin-top:4px}
.err{margin:12px 0 0;padding:10px 13px;border-radius:12px;background:rgba(248,113,113,.09);border:1px solid rgba(248,113,113,.35);color:#fecaca;font-size:14px}
.btn{display:block;width:100%;min-height:50px;margin-top:16px;border-radius:14px;font:inherit;font-weight:700;font-size:15.5px;cursor:pointer;transition:transform .1s,background .15s,border-color .15s}
.btn:active{transform:scale(.99)}.btn:focus-visible{outline:2px solid var(--or2);outline-offset:3px}
.btn-or{background:var(--or);color:#0a0a0a;border:0}.btn-or:hover{background:#d4b45e}.btn-or:disabled{opacity:.65;cursor:wait}
.btn-ghost{background:transparent;color:var(--or2);border:1px solid var(--bd)}.btn-ghost:hover{border-color:var(--or)}
.reins{margin-top:6px}
.petit{font-size:13px;color:var(--txt2);margin:10px 0 0}.centre{text-align:center}
a{color:var(--or2)}a:hover{color:var(--or)}
footer{max-width:520px;width:100%;margin-top:20px;text-align:center;font-size:12.5px;color:var(--txt3);line-height:1.7}
footer a{color:var(--txt2);text-decoration:none;border-bottom:1px solid rgba(200,168,78,.3)}
footer .compte{display:inline-block;margin-bottom:8px;padding:10px 16px;border:1px solid var(--bd);border-radius:999px;color:var(--or2);border-bottom:1px solid var(--bd)}
@media (min-width:560px){body{padding-top:56px}main{padding:36px 36px 30px}}
@media (prefers-reduced-motion:reduce){*{transition:none!important}}
</style></head>
<body>
<a class="marque" href="https://luxyra.fr/" aria-label="Luxyra — accueil"><img src="/luxyra-logo.png" alt="Luxyra" width="68" height="68"></a>
<main class="t-${ton}" aria-labelledby="lxTitre">
<div class="ico">${icone}</div>
<h1 id="lxTitre">${escapeHtml(titre)}</h1>
${corps}
</main>
<footer>
<a class="compte" href="https://luxyra.fr/compte">Mon espace client Luxyra</a><br>
Vos rendez-vous, vos établissements et les préférences de votre compte : <a href="https://luxyra.fr/compte">luxyra.fr/compte</a><br>
Une question ? <a href="mailto:support@luxyra.fr">support@luxyra.fr</a> · <a href="https://luxyra.fr/politique-confidentialite">Confidentialité</a>
</footer>
${script}
</body></html>`;
}

function lxReponseDesinscription(o, status) {
  const nonce = (crypto.randomUUID ? crypto.randomUUID() : String(Date.now())).replace(/-/g, "");
  return new Response(lxPageDesinscription(Object.assign({}, o, { nonce })), {
    status: status || 200,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex, nofollow",
      "Referrer-Policy": "no-referrer",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": `default-src 'none'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data:; script-src 'nonce-${nonce}'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'`,
    },
  });
}

// Compatibilité : ancienne route /api/unsubscribe (jeton signé) — même apparence, sans motif
function lxPageConfirmerDesinscription(action, quoi, salon) {
  const canal = /SMS/.test(quoi) ? "sms" : /toutes/.test(quoi) ? "all" : "email";
  return lxPageDesinscription({ etat: "confirmer_simple", action, canal, salon });
}
function unsubscribePage(status, message) {
  if (status === "ok") return lxPageDesinscription({ etat: "succes_simple", message });
  if (/serveur|configuration|réessayer|Réessayez/i.test(message || "")) return lxPageDesinscription({ etat: "erreur", message });
  if (/Trop de demandes/i.test(message || "")) return lxPageDesinscription({ etat: "trop" });
  return lxPageDesinscription({ etat: "invalide", message });
}

// ============================================================
// ADMIN LOT 4 (29/12/2026) — MESSAGES COMMERCIAUX DE LUXYRA AUX ÉTABLISSEMENTS
// POST /api/admin/email-etablissement (administrateur seulement, comme /api/admin/stripe) :
//   {op:"etat"} -> {ok, pret:true, desinscrits:[id…]} ; {salon_id, subject, htmlContent, textContent} -> envoi à l'adresse de la fiche.
// Un envoi n'a lieu que si TOUT est réuni : établissement ouvert, non désinscrit, lien de désinscription posé dans le corps et dans l'en-tête
// List-Unsubscribe. Au moindre doute, rien ne part. Page : luxyra.fr/stop/etab/<32 caractères> (même page que les autres désinscriptions).
// Base : docs/admin_lot4/serveur/1_desinscription_etablissements.sql
// ============================================================
const LX_ETAB_LIEN = "{{LIEN_DESINSCRIPTION}}";
async function lxRpcEtab(env, nom, corps) {
  const r = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/rpc/${nom}`, { method: "POST", headers: _sbHeaders(env), body: JSON.stringify(corps || {}) });
  if (!r.ok) throw new Error(`${nom} : HTTP ${r.status}`);
  return await r.json();
}
async function handleAdminEmailEtablissement(request, env) {
  const u = await lxAuthUser(request);
  if (!u || !lxIsAdminUser(u)) return jsonResponse({ success: false, error: "Accès réservé à l'administrateur" }, 403);
  let b; try { b = await readJsonBody(request); } catch (_) { return jsonResponse({ success: false, error: "Demande illisible" }, 400); }
  if (String((b && b.op) || "") === "etat") {
    try { const l = await lxRpcEtab(env, "lx_etab_com_desinscrits"); if (!Array.isArray(l)) throw new Error("liste illisible"); return jsonResponse({ ok: true, pret: true, desinscrits: l }); }
    catch (e) { console.warn("[email-etablissement] état", e?.message); return jsonResponse({ ok: false, pret: false, error: "Désinscriptions illisibles" }, 503); }
  }
  const id = String((b && b.salon_id) || ""), sujet = String((b && b.subject) || "").replace(/[\r\n]+/g, " ").trim().slice(0, 200), html = String((b && b.htmlContent) || ""), texte = String((b && b.textContent) || "");
  if (!/^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(id) || !sujet) return jsonResponse({ success: false, error: "Établissement et objet requis" }, 400);
  if (!html.includes(`href="${LX_ETAB_LIEN}"`) || !texte.includes(LX_ETAB_LIEN)) return jsonResponse({ success: false, code: "sans_lien", error: "Message commercial sans lien de désinscription : non envoyé." }, 400);
  if (!checkRateLimit("email_etab:" + u.id, 20)) return jsonResponse({ success: false, error: "Trop de requêtes. Réessayez dans 1 minute." }, 429);
  let salon, code;
  try { salon = await lxLireEtablissement(env, id); code = await lxRpcEtab(env, "lx_etab_com_lien", { p_salon: id }); }
  catch (e) { console.warn("[email-etablissement]", e?.message); return jsonResponse({ success: false, error: "Désinscription non vérifiable : non envoyé." }, 503); }
  if (!salon || salon.ferme_le) return jsonResponse({ success: false, error: "Établissement introuvable ou fermé." }, 404);
  const to = String(salon.email || "").trim();
  if (!/^[^\s@<>,;]{1,64}@[^\s@<>,;]{1,190}\.[A-Za-z0-9-]{2,63}$/.test(to)) return jsonResponse({ success: false, error: "Pas d'adresse e-mail valable." }, 400);
  if (code && code.desinscrit === true) return jsonResponse({ success: false, code: "desinscrit", error: "Établissement désinscrit des messages commerciaux." }, 409);
  if (!code || !/^[0-9a-f]{32}$/.test(String(code.code || ""))) return jsonResponse({ success: false, error: "Lien de désinscription impossible : non envoyé." }, 503);
  // Anti-doublon (contre-vérification m5) : le même message au même établissement n'est accepté qu'une fois par 24 heures.
  // Réponse d'envoi perdue : la réservation est gardée (on ne sait pas), un nouvel essai est refusé plutôt que doublé.
  const empreinte = (await lxSha256Hex(sujet + "\n" + texte)).slice(0, 40);
  let libre; try { libre = await lxRpcEtab(env, "lx_etab_com_reserver", { p_salon: id, p_empreinte: empreinte }); }
  catch (e) { console.warn("[email-etablissement] doublon", e?.message); return jsonResponse({ success: false, error: "Contrôle des doublons impossible : non envoyé." }, 503); }
  if (libre !== true) return jsonResponse({ success: false, code: "doublon", error: "Même message déjà envoyé à cet établissement depuis moins de 24 heures." }, 409);
  const liberer = async () => { try { await lxRpcEtab(env, "lx_etab_com_liberer", { p_salon: id, p_empreinte: empreinte }); } catch (_) {} };
  const lien = `https://luxyra.fr/stop/etab/${code.code}`;
  let r; try {
    r = await brevoSendEmail(env, { to, toName: String(salon.nom || "").replace(/[<>"\r\n]/g, "").slice(0, 80), senderName: "Luxyra", senderEmail: "contact@luxyra.fr", replyTo: "support@luxyra.fr", subject: sujet, htmlContent: html.split(LX_ETAB_LIEN).join(lien), textContent: texte.split(LX_ETAB_LIEN).join(lien), attachment: null, headers: { "List-Unsubscribe": `<${lien}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" } });
  } catch (e) { return jsonResponse({ success: false, error: "Réponse du service d'envoi non reçue, à vérifier." }, 502); }
  if (!r || !r.messageId) { await liberer(); return jsonResponse({ success: false, error: "L'e-mail n'a pas pu être envoyé (adresse refusée ou service indisponible)." }); }
  return jsonResponse({ success: true, messageId: r.messageId });
}
async function lxPageStopEtab(request, env, code) {
  const ip = request.headers.get("CF-Connecting-IP") || "unknown", action = `/stop/etab/${code}`;
  if (!checkRateLimit("stopetab:" + ip, 30)) return lxReponseDesinscription({ etat: "trop" }, 429);
  const fait = "C’est noté : vous ne recevrez plus nos offres ni nos nouveautés. Les messages nécessaires à votre abonnement (factures, sécurité, support) continuent.";
  try {
    if (request.method === "GET") {
      const i = await lxRpcEtab(env, "lx_etab_com_info", { p_code: code });
      if (!i || i.ok !== true) return lxReponseDesinscription({ etat: "invalide" }, 404);
      if (i.deja === true) return lxReponseDesinscription({ etat: "succes_simple", message: fait });
      return lxReponseDesinscription({ etat: "confirmer_simple", action, canal: "email", phrase: `Vous ne recevrez plus les offres et les nouveautés de Luxyra pour ${i.salon || "votre établissement"}. Les messages nécessaires à votre abonnement (factures, sécurité, support) continuent.` });
    }
    const d = await lxRpcEtab(env, "lx_etab_com_desinscrire", { p_code: code }); // bouton de la page, ou « un clic » des messageries (RFC 8058)
    return d && d.ok === true ? lxReponseDesinscription({ etat: "succes_simple", message: fait }) : lxReponseDesinscription({ etat: "invalide" }, 404);
  } catch (e) { console.warn("[stop-etab]", e?.message); return lxReponseDesinscription({ etat: "erreur" }, 500); }
}

// GET /stop/<code> ou /s/<code> : confirmation ; POST : désinscription (formulaire avec motif, ou « un clic » des
// messageries RFC 8058), ou réinscription (action=reinscrire, 48 h, même code).
async function lxPageStop(request, env, code, base) {
  const action = `${base || "/stop/"}${code}`;
  const rpc = async (fn, args) => {
    const r = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/rpc/${fn}`, { method: "POST", headers: _sbHeaders(env), body: JSON.stringify(args) });
    return r.ok ? await r.json() : null;
  };
  try {
    const ip = request.headers.get("CF-Connecting-IP") || "unknown";
    if (request.method === "GET") {
      // 2026-10-17 lien court : 6 caractères -> limite de consultation par adresse IP (pas d'essais en masse)
      if (!checkRateLimit("stopget:" + ip, 30)) return lxReponseDesinscription({ etat: "trop" }, 429);
      const info = await rpc("lx_desinscription_info", { p_code: code });
      if (!info || info.ok !== true) return lxReponseDesinscription({ etat: "invalide" }, 404);
      if (info.deja === true) return lxReponseDesinscription({ etat: "deja", action, canal: info.canal, salon: info.salon || "", annulable: info.annulable === true });
      return lxReponseDesinscription({ etat: "confirmer", action, canal: info.canal, salon: info.salon || "" });
    }
    if (!checkRateLimit("stop:" + ip, 20)) return lxReponseDesinscription({ etat: "trop" }, 429);
    let form = null;
    try { form = await request.formData(); } catch (_) { form = null; }
    const champ = (k) => (form && typeof form.get(k) === "string") ? form.get(k) : "";
    // « Se désabonner » en un clic des messageries (List-Unsubscribe-Post) : pas de page, pas de motif
    if (champ("List-Unsubscribe") === "One-Click") {
      const res = await rpc("lx_desinscrire_code", { p_code: code, p_source: "un_clic" });
      if (!res || res.ok !== true) return lxReponseDesinscription({ etat: "invalide" }, 404);
      return lxReponseDesinscription({ etat: res.deja ? "deja" : "succes", action, canal: res.canal, salon: res.salon || "", annulable: res.annulable === true });
    }
    if (champ("action") === "reinscrire") {
      const res = await rpc("lx_annuler_desinscription", { p_code: code });
      if (!res) return lxReponseDesinscription({ etat: "erreur" }, 500);
      if (res.ok !== true) {
        if (/invalide/i.test(res.erreur || "")) return lxReponseDesinscription({ etat: "invalide" }, 404);
        const info = await rpc("lx_desinscription_info", { p_code: code });
        return lxReponseDesinscription({ etat: "impossible", message: res.erreur, canal: (info && info.canal) || "email" }, 409);
      }
      if (res.deja) return lxReponseDesinscription({ etat: "confirmer", action, canal: res.canal, salon: res.salon || "" });
      return lxReponseDesinscription({ etat: "reinscrit", canal: res.canal, salon: res.salon || "" });
    }
    // Formulaire de la page : motif obligatoire, précision obligatoire pour « Autre » (contrôle navigateur ET ici ET base)
    const motif = champ("motif");
    const texte = champ("texte").replace(/[\u0000-\u001f\u007f<>]/g, " ").replace(/\s+/g, " ").trim();
    let erreur = "", errChamp = "";
    if (!LX_DESINSCR_MOTIFS_OK.has(motif)) { erreur = "Choisissez un motif pour confirmer votre désinscription."; errChamp = "motif"; }
    else if (motif === "autre" && (texte.length < 5 || texte.length > 300)) { erreur = "Précisez votre motif : 5 à 300 caractères."; errChamp = "texte"; }
    if (!erreur) {
      const res = await rpc("lx_desinscrire_code", { p_code: code, p_motif: motif, p_texte: motif === "autre" ? texte : null, p_source: "page" });
      if (!res) return lxReponseDesinscription({ etat: "erreur" }, 500);
      if (res.ok === true && !res.deja) return lxReponseDesinscription({ etat: "succes", action, canal: res.canal, salon: res.salon || "", annulable: res.annulable === true, merci: true });
      if (res.ok === true) {
        const i2 = await rpc("lx_desinscription_info", { p_code: code });
        return lxReponseDesinscription({ etat: "deja", action, canal: res.canal, salon: res.salon || "", annulable: !!(i2 && i2.annulable === true) });
      }
      if (!res.champ) return lxReponseDesinscription({ etat: "invalide" }, 404);
      erreur = res.erreur || "Vérifiez votre réponse."; errChamp = res.champ;
    }
    const info = await rpc("lx_desinscription_info", { p_code: code });
    if (!info || info.ok !== true) return lxReponseDesinscription({ etat: "invalide" }, 404);
    return lxReponseDesinscription({ etat: "confirmer", action, canal: info.canal, salon: info.salon || "", motif, texte: champ("texte").slice(0, 300), erreur, champ: errChamp }, 400);
  } catch (e) {
    console.error("[stop]", e?.message || e);
    return lxReponseDesinscription({ etat: "erreur" }, 500);
  }
}

function htmlResponse(html, status) {
  return new Response(html, { status: status || 200, headers: { "Content-Type": "text/html; charset=utf-8" } });
}

// ============================================================
// STRIPE FEES — transparence frais bancaires temps réel
// Pull les balance_transactions du Stripe Connect du salon, agrège, renvoie.
// READ-ONLY. Aucune modif Stripe. Aucune modif DB. Authentifié JWT Supabase.
// ============================================================
async function handleStripeFees(request, env) {
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  if (!checkRateLimit("stripe_fees:" + ip, 30)) return jsonResponse({ error: "Trop de requêtes." }, 429);

  // Auth : JWT Supabase du user
  const authHeader = request.headers.get("Authorization") || "";
  if (!authHeader.startsWith("Bearer ")) return jsonResponse({ error: "auth_required" }, 401);
  const userToken = authHeader.slice(7);

  const supabaseUrl = env.SUPABASE_URL || "https://kxdgjtvrkwugbifgppai.supabase.co";
  const sbKey = env.SUPABASE_SERVICE_KEY;
  if (!sbKey) return jsonResponse({ error: "configuration_error" }, 500);

  // Vérifier le token via Supabase /auth/v1/user
  const userResp = await fetch(`${supabaseUrl}/auth/v1/user`, {
    headers: { apikey: sbKey, Authorization: "Bearer " + userToken }
  });
  if (!userResp.ok) return jsonResponse({ error: "auth_invalid" }, 401);
  const userData = await userResp.json();
  const userId = userData?.id;
  if (!userId) return jsonResponse({ error: "auth_invalid" }, 401);

  // Body
  let body = {};
  try { body = await request.json(); } catch (e) { body = {}; }
  const salonId = body.salon_id;
  if (!salonId) return jsonResponse({ error: "salon_id requis" }, 400);

  // Vérifier ownership salon
  const adminHeaders = { apikey: sbKey, Authorization: "Bearer " + sbKey };
  const salonResp = await fetch(
    `${supabaseUrl}/rest/v1/salons?id=eq.${salonId}&select=id,user_id,stripe_connect_id,stripe_connect_status,nom`,
    { headers: adminHeaders }
  );
  if (!salonResp.ok) return jsonResponse({ error: "salon_fetch_failed" }, 500);
  const salons = await salonResp.json();
  if (!Array.isArray(salons) || !salons[0]) return jsonResponse({ error: "salon_not_found" }, 404);
  const salon = salons[0];
  if (salon.user_id !== userId) return jsonResponse({ error: "forbidden" }, 403);

  const stripeAccountId = salon.stripe_connect_id;
  if (!stripeAccountId) {
    return jsonResponse({
      success: true,
      stripe_connect_active: false,
      message: "Stripe Connect non configuré pour ce salon. Les frais bancaires des encaissements physiques se font via votre TPE bancaire (non géré par Luxyra).",
      items: [], totals: { gross: 0, fees: 0, net: 0, count: 0, effective_rate_pct: 0 }
    });
  }

  // Période : par défaut le mois en cours
  const now = new Date();
  const y = parseInt(body.year) || now.getUTCFullYear();
  const m = parseInt(body.month) || (now.getUTCMonth() + 1);
  const startMs = Date.UTC(y, m - 1, 1, 0, 0, 0);
  const endMs = Date.UTC(y, m, 0, 23, 59, 59);
  const start = Math.floor(startMs / 1000);
  const end = Math.floor(endMs / 1000);

  // Pull balance_transactions du compte Stripe Connect du salon
  const stripeKey = env.STRIPE_SECRET_KEY;
  if (!stripeKey) return jsonResponse({ error: "stripe_not_configured" }, 500);

  let allTx = [];
  let hasMore = true;
  let starting_after = null;
  let pageCount = 0;
  while (hasMore && allTx.length < 1000 && pageCount < 10) {
    pageCount++;
    let stripeUrl = `https://api.stripe.com/v1/balance_transactions?type=charge&created[gte]=${start}&created[lte]=${end}&limit=100`;
    if (starting_after) stripeUrl += `&starting_after=${starting_after}`;
    const stripeResp = await fetch(stripeUrl, {
      headers: {
        Authorization: "Bearer " + stripeKey,
        "Stripe-Account": stripeAccountId
      }
    });
    if (!stripeResp.ok) {
      const errText = await stripeResp.text();
      console.error("[stripe_fees] error:", stripeResp.status, errText.slice(0, 300));
      return jsonResponse({
        error: "stripe_api_error",
        status: stripeResp.status,
        detail: errText.slice(0, 200)
      }, 502);
    }
    const stripeData = await stripeResp.json();
    if (stripeData.data && stripeData.data.length) {
      allTx = allTx.concat(stripeData.data);
      starting_after = stripeData.data[stripeData.data.length - 1].id;
      hasMore = !!stripeData.has_more;
    } else {
      hasMore = false;
    }
  }

  // Agréger
  let totalGrossCents = 0, totalFeesCents = 0, totalNetCents = 0;
  const items = allTx.map(t => {
    totalGrossCents += t.amount;
    totalFeesCents += t.fee;
    totalNetCents += t.net;
    return {
      id: t.id,
      created: t.created,
      created_iso: new Date(t.created * 1000).toISOString(),
      amount: t.amount / 100,
      fee: t.fee / 100,
      net: t.net / 100,
      currency: t.currency,
      description: t.description || ""
    };
  });

  const effectiveRate = totalGrossCents > 0 ? (totalFeesCents / totalGrossCents) * 100 : 0;

  return jsonResponse({
    success: true,
    stripe_connect_active: true,
    salon: { id: salon.id, nom: salon.nom, stripe_connect_status: salon.stripe_connect_status },
    period: { year: y, month: m, start, end },
    items,
    totals: {
      gross: Math.round(totalGrossCents) / 100,
      fees: Math.round(totalFeesCents) / 100,
      net: Math.round(totalNetCents) / 100,
      count: items.length,
      effective_rate_pct: Math.round(effectiveRate * 100) / 100
    }
  });
}
// EOF
