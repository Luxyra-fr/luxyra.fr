// Panneau d'administration Luxyra — code déplacé depuis admin.html le 31/10/2026 (lot B, CSP script-src 'self').

// ===== DATES À L'HEURE DE PARIS (31/10/2026, lot D) =====
// Formateur UNIQUE : toutes les dates / heures affichées par l'administration sont à l'heure de Paris, quel que soit
// le fuseau de l'appareil (ordinateur en voyage, téléphone mal réglé). Les appels toLocale…String('fr-FR', …) sans
// fuseau reçoivent automatiquement timeZone 'Europe/Paris' (les nombres ne sont pas concernés).
var LX_FUSEAU = "Europe/Paris";
(function(){
  ["toLocaleString","toLocaleDateString","toLocaleTimeString"].forEach(function(m){
    var orig = Date.prototype[m];
    Date.prototype[m] = function(loc, opt){
      var o = Object.assign({}, opt || {});
      if (!o.timeZone) o.timeZone = LX_FUSEAU;
      try { return orig.call(this, loc || "fr-FR", o); } catch (e) { return orig.call(this, loc, opt); }
    };
  });
})();
function lxFmtParis(d, avecHeure){ if(!d) return "—"; try{ var x=new Date(d); if(isNaN(x)) return String(d); return avecHeure ? x.toLocaleDateString("fr-FR")+" à "+x.toLocaleTimeString("fr-FR",{hour:"2-digit",minute:"2-digit"}) : x.toLocaleDateString("fr-FR"); }catch(e){ return String(d); } }

// ===== PRÉSENTATION COMMUNE (28/12/2026, lot 3) =====
// Un seul jeu de fonctions pour tout ce qui s'affiche : nombres, montants (fmtM), dates (fmtD, lxFmtParis), pluriels, icônes.
function lxNb(n, dec){ if(n===null||n===undefined||n===""||isNaN(Number(n))) return "—"; dec=dec||0; return Number(n).toLocaleString("fr-FR",{minimumFractionDigits:0,maximumFractionDigits:dec}); }
function lxPct(n, dec){ var x=lxNb(n,dec); return x==="—"?x:x+"\u00a0%"; }
// Horaire d'une tâche (« 17 2 * * * », heure universelle) -> heure de Paris du jour
function lxHoraire(h){ var m=/^(\d{1,2}) (\d{1,2}) \* \* \*$/.exec(String(h||"").trim()); if(!m) return /^[\d\s*\/,-]+$/.test(String(h||""))?"—":lxPhrase(h||"—"); var d=new Date(); d.setUTCHours(Number(m[2]),Number(m[1]),0,0); var _hp=d.toLocaleTimeString("fr-FR",{hour:"2-digit",minute:"2-digit",timeZone:"Europe/Paris"}), _hh=Number(_hp.slice(0,2)); return (_hh>=6&&_hh<22?"chaque jour à ":"chaque nuit à ")+_hp; }
var LX_TACHES_LIB={"annuaire-import":"Mise à jour de l’annuaire","annuaire-relance-mensuelle":"Relance mensuelle de l’annuaire","archivage_annuel_auto":"Archive annuelle de la caisse","audience-controle":"Contrôle des mesures de visites","audience-nuit":"Mesure des visites","auto-expire-all-daily":"Fin des essais, bons et offres arrivés à terme","avis-invite-email-daily":"Invitations à donner un avis","business-anomaly-check":"Détection d’activité anormale","cloture_annuelle_auto":"Clôture annuelle de la caisse","cloture_exercice_auto":"Clôture d’exercice de la caisse","cloture_mensuelle_auto":"Clôture mensuelle de la caisse","cloture_z_auto_nuit":"Clôture journalière de la caisse","confirmation-auto-rattrapage":"Confirmation automatique des rendez-vous","desinscriptions-purge":"Nettoyage des désinscriptions","detect_z_manquant_daily":"Recherche des clôtures manquantes","detection-rdv-hors-horaires":"Rendez-vous pris hors horaires","devis_expire_overdue_nuit":"Fin de validité des devis","empreinte-auto-capture-hourly":"Encaissement des empreintes bancaires dues","expire-cartes-abo-daily":"Fin de validité des cartes d’abonnement","fiscal-integrity-check-daily":"Contrôle d’intégrité de la caisse","franchise-sorties":"Sorties de franchise de TVA","integrity-audit-daily":"Contrôle de cohérence des données","js-error-digest-daily":"Résumé quotidien des erreurs","lx_admin_log_retention":"Conservation du journal des actions","lx_archives_editeur_purge_6ans":"Suppression des archives de plus de 6 ans","lx_qr_jetons_menage":"Nettoyage des liens de QR code","lx_signup_code_menage":"Nettoyage des codes d’inscription","lx_vue_jetons_menage":"Nettoyage des autorisations de consultation","monitoring-auto-cleanup":"Nettoyage des relevés de surveillance","monitoring-heartbeat":"Signal de bon fonctionnement","mrr-snapshot-monthly":"Relevé du revenu mensuel","nf525_inventory_snapshot_daily":"Inventaire quotidien de la caisse","nf525-ancrage-quotidien":"Empreinte quotidienne de la caisse","nf525-controle-complet-nuit":"Contrôle complet de la caisse","nf525-sign-2min":"Signature des tickets de caisse","nf525-sign-filet-horaire":"Signature des tickets (rattrapage horaire)","nf525-tests-protections-nuit":"Essais des protections de la caisse","nf525-tests-nuit":"Contrôles de nuit de la caisse","nf525-verif-quotidienne":"Vérification des signatures de la caisse","pg-net-scan-failures":"Contrôle des envois automatiques en échec","public-booking-error-check":"Contrôle de la réservation en ligne","purge-cron-history":"Nettoyage de l’historique des tâches","quota-check-daily":"Contrôle de l’espace utilisé","rappels-24h-serveur":"Rappels de rendez-vous par SMS (24 h avant)","rappels-2h-serveur":"Rappels de rendez-vous par SMS (2 h avant)","rappels-admin-salons":"Rappels de suivi des établissements","rappels-email-24h-serveur":"Rappels de rendez-vous par e-mail (24 h avant)","rdv-sur-mesure-echeances":"Échéances des demandes sur mesure","rdv-sur-mesure-fil-emails":"E-mails des demandes sur mesure","recettes-en-ligne-rattrapage":"Enregistrement en caisse des paiements en ligne","rgpd-conservation-quotidienne":"Conservation des données (RGPD)","lx-retention-purge":"Conservation des données","salon-billing-emails-daily":"E-mails de facturation aux établissements","salon-onboarding-emails-daily":"E-mails de démarrage aux établissements","scores-sante-salons":"Calcul de la santé des établissements","slow-query-check-daily":"Contrôle des lenteurs de la base","sms-anniv-relance-serveur":"SMS d’anniversaire et de relance","sms-differes-file":"Envoi des SMS programmés","sms-queue-pub-garde":"Contrôle des SMS de campagne","stats-requetes-remise-a-zero":"Remise à zéro des mesures de lenteur","support-relances-email":"E-mails de relance du support","synthetic-monitoring-10min":"Essai automatique du site","synthetic-monitoring-cleanup":"Nettoyage des essais automatiques du site"};
var LX_CODES={JS_ERROR:"Erreur de page",JS_CONSOLE_ERROR:"Message du navigateur",DB_ERROR:"Erreur de la base",SERVER_ERROR:"Erreur d’un service"};
function lxCodeLib(c){ c=String(c||""); if(!c) return "—"; if(LX_CODES[c]) return LX_CODES[c]; return /_/.test(c)||/^[A-Z]+$/.test(c)?lxTacheLib(c.toLowerCase()):c; }
// « 2026-12-26 09:12:00 » (déjà à l'heure de Paris) -> « 26/12/2026 à 09:12 »
function lxQuand(t){ var m=/^(\d{4})-(\d\d)-(\d\d)[ T](\d\d:\d\d)/.exec(String(t||"")); return m?m[3]+"/"+m[2]+"/"+m[1]+" à "+m[4]:String(t||"—"); }
function lxTacheLib(n){ return LX_TACHES_LIB[n]||(function(x){ return x.charAt(0).toUpperCase()+x.slice(1); })(String(n||"—").replace(/[-_]+/g," ").replace(/\bsalons\b/g,"établissements").replace(/\bsalon\b/g,"établissement").replace(/\bmrr\b/g,"revenu mensuel").replace(/\bbackup\b/g,"sauvegarde").replace(/\bcron\b/g,"tâche").replace(/\bbot\b/g,"assistant").replace(/\bpush\b/g,"notifications").replace(/\bemails?\b/g,"e-mails").replace(/\bcache\b/g,"mémoire").replace(/\breset\b/g,"remise à zéro")); }
// lxMot(2,"clôture") -> « clôtures » ; lxPl(2,"clôture") -> « 2 clôtures » ; pluriel particulier en 3e argument
function lxMot(n, un, plusieurs){ return Math.abs(Number(n)||0)>=2?(plusieurs||un.split(" ").map(function(m){ return /[sxz]$|^(non|sur|en|de|du|à|sans|par|et|dans|équipe|gravité)$/i.test(m)?m:m+"s"; }).join(" ")):un; }
function lxPl(n, un, plusieurs){ return (n===null||n===undefined||n===""||isNaN(Number(n)))?"—\u00a0"+lxMot(2,un,plusieurs):lxNb(n)+"\u00a0"+lxMot(n,un,plusieurs); }
// Phrases toutes faites renvoyées par la base (« 1 problème(s) grave(s) », « salon ») : accordées et mises dans nos mots à l'affichage seulement
function lxPhrase(t){
  var n=0; t=String(t==null?"":t).replace(/(\d[\d\s\u00a0\u202f]*)|([\wÀ-ÿ’'-]+)\((s|x|es|e|nt|aux|ve|le|ne|se)\)/g,function(m,nb,mot,suf){
    if(nb!==undefined){ n=Number(nb.replace(/\D/g,"")); return m; }
    if(Math.abs(n)<2) return mot; return suf==="aux"?(/el$/i.test(mot)?mot.replace(/el$/i,"eaux"):mot.replace(/al$/i,"aux")):mot+suf; });
  return t.replace(/Fonction serveur/g,"Traitement automatique").replace(/\bRPC\s+/g,"Fonction ").replace(/\bTriggers?\b/g,"Protections").replace(/\btriggers?\b/g,"protections").replace(/\b(le|du) serveur\b/g,"$1 service").replace(/\bserveurs?\b/g,"service").replace(/\bworker\b/gi,"routage du site").replace(/\bPrévenir Claude\b/g,"Prévenez Claude").replace(/\bprévenir Claude\b/g,"prévenez Claude").replace(/\bSalons\b/g,"Établissements").replace(/\bsalons\b/g,"établissements").replace(/\b([Ll])e salon\b/g,"$1’établissement").replace(/\b([Dd])u salon\b/g,"$1e l’établissement").replace(/\bau salon\b/g,"à l’établissement").replace(/\bce salon\b/g,"cet établissement").replace(/\b(par|un|1) salon\b/g,"$1 établissement").replace(/\ble bot\b/g,"l’assistant").replace(/\bdu bot\b/g,"de l’assistant").replace(/\bEmails?\b/g,"E-mail").replace(/\bemails\b/g,"e-mails").replace(/\bemail\b/g,"e-mail");
}
function lxMois(ym){ var m=/^(\d{4})-(\d{2})/.exec(String(ym||"")); return m?m[2]+"/"+m[1]:String(ym||"—"); } // « 2026-12 » -> « 12/2026 »
function lxJour(d){ var m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(String(d||"")); return m?m[3]+"/"+m[2]+"/"+m[1]:fmtD(d); }
// Icônes au trait (reprises de la maquette validée) : lxIc("mail")
var LX_ICONES={

recherche:'<circle class="f" cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',jour:'<rect class="f" x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M8 3v4M16 3v4m-7 8 2 2 4-4"/>',
audience:'<circle class="f" cx="9" cy="8" r="3.5"/><path d="M3 20c0-4 2.500-6 6-6s6 2 6 6M16 5a3.500 3.500 0 0 1 0 6.500M18 14.500c2 .8 3 2.700 3 5.500"/>',maison:'<path class="f" d="M4 10 5.500 4h13L20 10a2.700 2.700 0 0 1-5.300 0 2.700 2.700 0 0 1-5.400 0A2.700 2.700 0 0 1 4 10z"/><path d="M5.500 13v7h13v-7M10 20v-4h4v4"/>',
euro:'<circle class="f" cx="12" cy="12" r="8.500"/><path d="M15.500 8.500a4.500 4.500 0 1 0 0 7M7 11h6M7 13.500h5"/>',bulle:'<path class="f" d="M4 5h16v11h-9l-4.500 4v-4H4z"/><path d="M8 9h8M8 12h5"/>',
mega:'<path class="f" d="M4 10v4h4l9 5V5l-9 5z"/><path d="M8 14l1.500 6H12M20 10v4"/>',bouclier:'<path class="f" d="M12 3l7.500 3v5.500c0 4.500-3 7.700-7.500 9.500-4.500-1.800-7.500-5-7.500-9.500V6z"/><path d="m8.500 12 2.500 2.500 4.500-5"/>',
barres:'<path class="f" d="M5 13h3.500v7H5zM10.300 9h3.500v11h-3.500zM15.600 5H19v15h-3.400z"/><path d="M3 20h18"/>',reglage:'<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle class="f" cx="15" cy="7" r="2.200"/><circle class="f" cx="9" cy="17" r="2.200"/>',
telecharger:'<path d="M12 4v11m-4.500-4 4.500 4.500 4.500-4.500"/><path class="f" d="M4 17v3h16v-3"/>',mail:'<rect class="f" x="3.500" y="5.500" width="17" height="13" rx="2"/><path d="m4 7 8 6 8-6"/>',
tel:'<path class="f" d="M6 3.500h3l1.500 4.500-2 1.500a11 11 0 0 0 6 6l1.500-2 4.500 1.500v3a2 2 0 0 1-2.200 2A16.500 16.500 0 0 1 4 5.700 2 2 0 0 1 6 3.500z"/>',fiche:'<rect class="f" x="4.500" y="3.500" width="15" height="17" rx="2"/><path d="M8.500 8h7M8.500 12h7M8.500 16h4"/>',
oeil:'<path class="f" d="M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12z"/><circle cx="12" cy="12" r="2.800"/>',fermer:'<path d="M6 6l12 12M18 6 6 18"/>',gauche:'<path d="M14.500 5 8 12l6.500 7"/>',bas:'<path d="m6 9 6 6 6-6"/>',
points:'<circle class="f" cx="5" cy="12" r="1.500"/><circle class="f" cx="12" cy="12" r="1.500"/><circle class="f" cx="19" cy="12" r="1.500"/>',sms:'<rect class="f" x="6.500" y="2.500" width="11" height="19" rx="2.500"/><path d="M10.500 18.500h3"/>',
horloge:'<circle class="f" cx="12" cy="12" r="8.500"/><path d="M12 7v5l3.500 2"/>',etape:'<path class="f" d="M5 4h12l-2.500 4L17 12H5z"/><path d="M5 3v18"/>',etiquette:'<path class="f" d="M4 4h8l8 8-8 8-8-8z"/><circle cx="8.500" cy="8.500" r="1.200"/>',
carte:'<rect class="f" x="3" y="5.500" width="18" height="13" rx="2"/><path d="M3 10h18M7 15h3"/>',lieu:'<path class="f" d="M12 21s-6.500-6-6.500-11a6.500 6.500 0 0 1 13 0C18.500 15 12 21 12 21z"/><circle cx="12" cy="10" r="2.300"/>',cle:'<circle class="f" cx="8" cy="15" r="4"/><path d="m11 12 8.500-8.500M16 7l3 3"/>',
cadeau:'<path class="f" d="M4.500 11h15v9h-15z"/><path d="M3.500 7.500h17V11h-17zM12 7.500V20M12 7.500C9 7.500 7.500 3.500 10 3.500s2 4 2 4 0-4 2.200-4 .8 4-2.200 4"/>',trombone:'<path d="m19.500 11-8 8a5 5 0 0 1-7-7l8.500-8.500a3.300 3.300 0 0 1 4.700 4.700L9.500 16.500a1.700 1.700 0 0 1-2.400-2.400l7-7"/>',
plume:'<path class="f" d="m4 20 1-5L16 4l4 4L9 19z"/><path d="m13.500 6.500 4 4"/>',grand:'<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',petit:'<path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/>',copier:'<rect class="f" x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V4H4v12h4"/>',
menu:'<path d="M4 7h16M4 12h16M4 17h16"/>',cadenas:'<rect class="f" x="5" y="10.500" width="14" height="10" rx="2"/><path d="M8 10.500V8a4 4 0 0 1 8 0v2.500"/>',alerte:'<path class="f" d="M12 4 2.800 19.500h18.400z"/><path d="M12 10v4.500M12 17v.1"/>',
assistant:'<rect class="f" x="4.500" y="8" width="15" height="11" rx="3"/><path d="M12 8V4.500M9 13v1M15 13v1"/>',sortie:'<path class="f" d="M13 4H5v16h8z"/><path d="M10 12h10m-3.500-3.500L20 12l-3.500 3.500"/>',relire:'<path d="M19.500 12a7.500 7.500 0 1 1-2.200-5.300L20 9.500M20 4.500v5h-5"/>',valide:'<circle class="f" cx="12" cy="12" r="8.500"/><path d="m8 12 3 3 5-6"/>',site:'<circle class="f" cx="12" cy="12" r="8.500"/><path d="M3.500 12h17M12 3.500c5 5 5 12 0 17M12 3.500c-5 5-5 12 0 17"/>'};
LX_ICONES.affichage='<circle cx="12" cy="12" r="8.5"/><path class="f" d="M12 3.500a8.500 8.500 0 0 1 0 17z"/>'; LX_ICONES.corbeille='<path class="f" d="M6 8h12l-1 12H7z"/><path d="M4 8h16M9.5 8V4.5h5V8M10 12v5M14 12v5"/>'; LX_ICONES.interdit='<circle class="f" cx="12" cy="12" r="8.5"/><path d="m6.500 6.500 11 11"/>'; LX_ICONES.outil='<path class="f" d="M14.500 5.500a4.500 4.500 0 0 0-5.700 5.700L4 16v4h4l4.800-4.800a4.500 4.500 0 0 0 5.700-5.700L15.500 12.500l-2.500-1-1-2.500z"/>'; LX_ICONES.livre='<path class="f" d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z"/><path d="M9 8h6M9 12h6"/>';
function lxIc(n){ return LX_ICONES[n]?'<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">'+LX_ICONES[n]+'</svg>':''; }
// En-tête commun à toutes les fenêtres : titre et croix (l'action de fermeture passe par la liste blanche)
function lxFenTitre(titre, fermer){ return '<div class="lx-fen-t"><h2>'+saEsc(titre)+'</h2>'+(fermer?'<button type="button" class="btn ic" aria-label="Fermer" title="Fermer" data-lx-click="'+fermer+'">'+lxIc("fermer")+'</button>':'')+'</div>'; }
// Bouton d'action d'une ligne de tableau : icône sur ordinateur, icône et mot au téléphone. act : attribut data-lx-click complet.
function lxTd(act, ic, mot, aide, danger){ return '<button type="button" class="td-btn'+(danger?' danger':'')+'" data-lx-click="'+act+'" title="'+(aide||mot)+'" aria-label="'+(aide||mot)+'">'+lxIc(ic)+'<span>'+mot+'</span></button>'; }
function lxVide(t){ return '<div class="card" style="text-align:center;padding:40px 18px">'+t+'</div>'; }
// Tableaux : le titre de colonne est recopié sur chaque case ; au téléphone, chaque ligne devient une carte avec ses libellés.
function lxTabler(t){
  if(!t||t.id==="ursTable"||!t.rows.length) return;
  var tete=t.rows[0], th=[].slice.call(tete.cells), avec=th.length>0&&th.every(function(c){ return c.tagName==="TH"; });
  t.classList.add("lx-tab"); if(avec) tete.classList.add("lx-tab-tete");
  for(var i=avec?1:0;i<t.rows.length;i++){ var cs=t.rows[i].cells; for(var j=0;j<cs.length;j++){
    var c=cs[j]; if(c.tagName!=="TD"||c.colSpan>1) continue; var l=avec&&th[j]?th[j].textContent.trim():"";
    if(l&&!c.hasAttribute("data-l")&&!c.classList.contains("c2")) c.setAttribute("data-l",l); if(!l&&c.querySelector("button,select,a,.td-actions")&&!c.classList.contains("c1")) c.classList.add("lx-large"); } }
}
// Après chaque affichage : tableaux préparés, rubrique active ramenée à l'écran (n° 34 et 75)
function lxApresAffichage(z){
  if(!z||z.nodeType!==1) return; var t=z.closest("table"); if(t) lxTabler(t); z.querySelectorAll("table").forEach(lxTabler);
  var L=[].slice.call(z.querySelectorAll(".lx-onglets")); if(z.matches(".lx-onglets")) L.push(z);
  L.forEach(lxOngletVisible);
}
function lxOngletVisible(o){
  o.querySelectorAll("button").forEach(function(b){ b.setAttribute("aria-pressed",b.matches(".active,.primary")?"true":"false"); });
  var a=o.querySelector("button.active,button.primary,button[aria-selected=true]"); if(a) o.scrollLeft=a.offsetLeft-o.offsetLeft-(o.clientWidth-a.offsetWidth)/2;
}
new MutationObserver(function(L){ L.forEach(function(m){ m.addedNodes.forEach(lxApresAffichage); }); }).observe(document.documentElement,{childList:true,subtree:true});

var SUPABASE_URL="https://kxdgjtvrkwugbifgppai.supabase.co";
var SUPABASE_KEY="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imt4ZGdqdHZya3d1Z2JpZmdwcGFpIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzMwNDE2NTgsImV4cCI6MjA4ODYxNzY1OH0.J3jVuoHSWA0wXyaWxiRzILEWVNr8hbbgVYg73UEDTuI";
var _sb=null,_uid=null,_online=false;
var SALONS=[],ALERTS=[],DEMANDES=[],INSCRIPTIONS=[],MIGRATIONS=[];

// ===== JOURNAL ADMIN (2026-10-15) =====
// UN SEUL helper pour toutes les actions d'écriture de l'admin : lxJournal(action, {salon, cible, details, avant, apres}).
// Écrit dans admin_log via la RPC admin_journal (is_admin + 2FA côté serveur ; l'auteur — compte et e-mail — est
// rempli par la base, jamais par le navigateur). En plus, la base trace automatiquement avant / après toute
// écriture de l'admin sur les tables gérées ici (AUTO_MODIF_… — docs/migrations_1015/admin_structure.sql).
async function lxJournal(action, o){
  o = o || {};
  if(!_sb || !_online) return null;
  var det = o.details==null ? "" : (typeof o.details==="string" ? o.details : JSON.stringify(o.details));
  try{
    var r = await _sb.rpc("admin_journal", { p_action:String(action||"ACTION"), p_salon:o.salon||null, p_cible:o.cible||null, p_details:det.slice(0,4000), p_avant:o.avant==null?null:o.avant, p_apres:o.apres==null?null:o.apres });
    if(!r.error){ lxTdbPerime(); return r.data; } // 26/12/2026 (revue, n° 22) : toute action notée au journal recalcule tableau et pastilles
    console.warn("[journal]", r.error.message);
  }catch(e){ console.warn("[journal]", e&&e.message); }
  // 2026-10-31 : plus d'insertion directe (journal écrit uniquement par le serveur, inaltérable)
  return null;
}
window.lxJournal = lxJournal;
// Ancien point d'entrée (écrivait dans admin_audit_log, illisible depuis le panneau) : redirigé vers le journal unique.
async function logAdminAction(action, target_type, target_id, details){
  return lxJournal(action, { cible:(target_type||"")+(target_id?":"+target_id:""), details:details||"" });
}
window.logAdminAction = logAdminAction;
// ===== PUSH NOTIFICATIONS (Phase 3) =====
var VAPID_PUBLIC_KEY="BAg80uDJxWmu1ltDdXbiQbAFEUXn4v5bfNRVbvT1jRh07y29Opxqksn8MeomA-3K-AhVwzxqVXM_UetPDpy2vaI";
function _b64ToU8(b){b=(b+"=".repeat((4-b.length%4)%4)).replace(/-/g,"+").replace(/_/g,"/");var r=atob(b),a=new Uint8Array(r.length);for(var i=0;i<r.length;i++)a[i]=r.charCodeAt(i);return a;}
async function lxPushSupported(){return "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;}
async function lxPushEnable(){
  if(window._lxPushEnCours) return false; // 31/10 : un double appui créait 2 abonnements en concurrence (lignes 57 et 58)
  window._lxPushEnCours=true;
  try{ return await _lxPushEnable(); } finally { window._lxPushEnCours=false; }
}
async function _lxPushEnable(){
  try{
    if(!await lxPushSupported()){(await lxAlert("Les notifications ne sont pas disponibles sur ce navigateur. Sur iPhone : ajoutez d’abord le panneau à l’écran d’accueil et ouvrez-la depuis l'icône."));return false;}
    if(typeof toast==="function") toast("Activation des notifications…");
    if(Notification.permission==="denied"){(await lxAlert("Les notifications sont bloquées pour luxyra.fr sur ce téléphone.\n\nDans les réglages du téléphone, ouvrez Applications, Luxyra Admin (ou Chrome), Notifications, puis choisissez Autoriser, puis réessayez."));return false;}
    var perm=await Notification.requestPermission();
    if(perm!=="granted"){(await lxAlert("Notifications non autorisées. Réessayez et choisissez « Autoriser »."));return false;}
    // 2026-10-08 : attente de l'activation du service worker SANS risque de blocage (avant : si l'activation
    // arrivait avant l'ecoute, l'attente ne se terminait jamais -> le bouton « ne faisait rien »).
    var reg=await navigator.serviceWorker.register("/admin/sw-admin.js",{scope:"/admin/"});
    var _t0=Date.now(); while(!reg.active && Date.now()-_t0<10000){ await new Promise(function(r){setTimeout(r,250);}); }
    if(!reg.active){(await lxAlert("Le service de notifications ne démarre pas. Fermez complètement l'appli et réessayez."));return false;}
    var sub=await reg.pushManager.getSubscription();
    if(!sub){sub=await Promise.race([reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:_b64ToU8(VAPID_PUBLIC_KEY)}), new Promise(function(_,rej){setTimeout(function(){rej(new Error("délai dépassé"));},15000);})]);}
    var j=sub.toJSON();
    // 2026-10-08 : colonnes REELLES de la table + target_type "admin" (exige par la securite de la table).
    // Avant : colonnes inexistantes (events_chat, device_label...) et pas de target_type -> l'enregistrement
    // echouait en silence et AUCUN appareil admin n'etait abonne (aucune notification recue).
    var row={target_type:"admin",admin_user_id:_uid,endpoint:sub.endpoint,p256dh:j.keys.p256dh,auth:j.keys.auth,
      events_admin_reply:true,events_new_signup:true,events_critical:true,events_payment_failed:true,events_migration:true,
      last_used_at:new Date().toISOString()};
    var _up=await _sb.from("push_subscriptions").upsert(row,{onConflict:"endpoint"});
    if(_up&&_up.error){ (await lxAlert("Enregistrement de l'appareil impossible : "+_up.error.message)); return false; }
    window._lxAdminPushOk=true; window._lxAdminPushEndpoint=sub.endpoint;
    try{ localStorage.removeItem("lx_admin_push_off"); }catch(_){}
    try{ await lxJournal("PUSH_APPAREIL_AJOUTE",{cible:"push_subscriptions",details:(navigator.userAgent||"").slice(0,120)}); }catch(_){}
    (await lxAlert("Notifications activées sur cet appareil."));
    if(typeof render==="function")render();
    return true;
  }catch(e){console.error("lxPushEnable",e);(await lxAlert("Les notifications n’ont pas pu être activées : "+e.message));return false;}
}
// 31/10/2026 : RÉPARATION AUTOMATIQUE. Constat en prod : l'abonnement du téléphone était bien enregistré (journal
// PUSH_APPAREIL_AJOUTE, envoi réussi à 09:25) puis le service de push l'a déclaré « expiré » (HTTP 410) quelques heures
// plus tard ; send-push le supprimait alors, et rien ne le recréait -> plus aucune notification, bandeau « Activer » à
// nouveau. Désormais, à chaque ouverture de l'admin : si la permission est accordée, on vérifie que l'abonnement de CET
// appareil existe ET figure en base ; sinon on le recrée et on l'enregistre, sans fenêtre ni message.
async function lxPushAutoRepare(){
  try{
    if(!_sb||!_online||!_uid||!await lxPushSupported()) return;
    if(Notification.permission!=="granted") return;
    try{ if(localStorage.getItem("lx_admin_push_off")==="1") return; }catch(_){}
    var reg=await navigator.serviceWorker.getRegistration("/admin/");
    if(!reg){ reg=await navigator.serviceWorker.register("/admin/sw-admin.js",{scope:"/admin/"}); }
    var _t0=Date.now(); while(!reg.active && Date.now()-_t0<8000){ await new Promise(function(r){setTimeout(r,250);}); }
    if(!reg.active) return;
    var sub=await reg.pushManager.getSubscription();
    var enBase=false;
    if(sub){ var q=await _sb.from("push_subscriptions").select("id").eq("endpoint",sub.endpoint).eq("target_type","admin").maybeSingle(); enBase=!!(q&&q.data); }
    if(sub&&enBase){ window._lxAdminPushOk=true; window._lxAdminPushEndpoint=sub.endpoint; return; }
    if(!sub) sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:_b64ToU8(VAPID_PUBLIC_KEY)});
    var j=sub.toJSON();
    var up=await _sb.from("push_subscriptions").upsert({target_type:"admin",admin_user_id:_uid,endpoint:sub.endpoint,p256dh:j.keys.p256dh,auth:j.keys.auth,
      events_admin_reply:true,events_new_signup:true,events_critical:true,events_payment_failed:true,events_migration:true,last_used_at:new Date().toISOString()},{onConflict:"endpoint"});
    if(up&&up.error){ console.warn("[push] réparation impossible",up.error.message); return; }
    window._lxAdminPushOk=true; window._lxAdminPushEndpoint=sub.endpoint;
    try{ await lxJournal("PUSH_APPAREIL_REPARE",{cible:"push_subscriptions",details:(navigator.userAgent||"").slice(0,120)}); }catch(_){}
    if(typeof lxRenderPushDevices==="function") lxRenderPushDevices();
  }catch(e){ console.warn("[push] réparation",e&&e.message); }
}
window.lxPushAutoRepare=lxPushAutoRepare;
try{ if("serviceWorker" in navigator) navigator.serviceWorker.addEventListener("message",function(ev){ if(ev&&ev.data&&ev.data.type==="lx-push-renouvele"){ setTimeout(lxPushAutoRepare,300); } }); }catch(_){}
async function lxPushDisable(id){
  try{
    if(id){
      if(!(await lxConfirm("Retirer cet appareil ? Il ne recevra plus vos notifications."))) return;
      var _rp=await _sb.from("push_subscriptions").delete().eq("id",id).select("id");
      if(_rp.error||!_rp.data||!_rp.data.length){ (await lxAlert("Appareil non retiré : "+((_rp.error&&_rp.error.message)||"aucune ligne"))); return; }
      await lxJournal("PUSH_APPAREIL_RETIRE",{cible:"push_subscriptions:"+id});
    }
    else{
      var reg=await navigator.serviceWorker.getRegistration("/admin/"); // 2026-10-12 : celui des notifications admin (jamais celui de la caisse)
      var sub=reg&&await reg.pushManager.getSubscription();
      try{ localStorage.setItem("lx_admin_push_off","1"); }catch(_){} // 31/10 : choix explicite -> pas de réparation automatique
      if(sub){await _sb.from("push_subscriptions").delete().eq("endpoint",sub.endpoint);await sub.unsubscribe();}
    }
    if(typeof render==="function")render();
  }catch(e){console.error(e);}
}
// 2026-10-07 : les fonctions serveur exigent la session de l'admin (plus la cle publique).
async function lxAdminJeton(){
  try{ var s=await _sb.auth.getSession(); return (s&&s.data&&s.data.session&&s.data.session.access_token)||SUPABASE_KEY; }catch(e){ return SUPABASE_KEY; }
}
async function lxPushToggleEvent(id,field,val){
  var u={};u[field]=val; var r=await _sb.from("push_subscriptions").update(u).eq("id",id).select("id");
  if(r.error||!(r.data||[]).length) (await lxAlert("Ce réglage de notification n’a pas été enregistré. Réessayez.",{titre:"Notification non enregistrée"}));
}
async function lxPushTest(){
  try{
    var _jt=await lxAdminJeton();
    var r=await fetch((window.SUPABASE_URL||"https://kxdgjtvrkwugbifgppai.supabase.co")+"/functions/v1/send-push",{
      method:"POST",headers:{"Content-Type":"application/json","Authorization":"Bearer "+_jt,"apikey":SUPABASE_KEY},
      body:JSON.stringify({event_type:"chat",title:"🔔 Test Luxyra",body:"Notification push fonctionnelle ✓",url:"https://admin.luxyra.fr/",target_user_id:_uid})});
    var j=await r.json();
    var msg="Notification de test envoyée à "+lxPl(j.sent||0,"appareil")+(j.failed?" · "+j.failed+" en échec":"")+(j.cleaned?" · "+lxPl(j.cleaned,"abonnement expiré retiré"):"")+".";
    msg+= window._lxAdminPushEndpoint ? "\n\nCet appareil est inscrit : la notification « 🔔 Test Luxyra » doit apparaître dans quelques secondes. Si rien n'apparaît, voir la marche à suivre dans l'aide (autorisations Android / économie de batterie)."
                                      : "\n\nCet appareil n'est PAS inscrit : touchez « Activer cet appareil ».";
    (await lxAlert(msg));
    if(j.cleaned && typeof lxPushAutoRepare==="function"){ setTimeout(lxPushAutoRepare,500); }
  }catch(e){(await lxAlert("L’essai n’a pas abouti : "+e.message));}
}
async function lxPushListDevices(){
  var r=await _sb.from("push_subscriptions").select("*").eq("admin_user_id",_uid).order("created_at",{ascending:false});
  return r.data||[];
}
async function lxRenderPushDevices(){
  var box=document.getElementById("pushDevicesBox");if(!box)return;
  var devs=await lxPushListDevices();
  var _ep=window._lxAdminPushEndpoint||null;
  try{ if(!_ep && await lxPushSupported()){ var _rg=await navigator.serviceWorker.getRegistration("/admin/"); var _sb2=_rg&&await _rg.pushManager.getSubscription(); _ep=_sb2?_sb2.endpoint:null; } }catch(_){}
  var _ceDev=_ep?devs.filter(function(d){return d.endpoint===_ep;})[0]:null;
  var _etat='<div style="padding:8px 10px;margin-bottom:8px;font-size:12px;'+(_ceDev?'background:var(--green-bg);color:var(--green)">Cet appareil est inscrit depuis le '+lxFmtParis(_ceDev.created_at,true)+(_ceDev.last_used_at?' · dernière notification envoyée le '+lxFmtParis(_ceDev.last_used_at,true):''):'background:var(--red-bg);color:var(--red)">Cet appareil n’est pas inscrit (ou son abonnement a expiré) : touchez « Activer cet appareil ».')+'</div>';
  if(!devs.length){box.innerHTML=_etat+'<div style="padding:10px;color:var(--text3)">Aucun appareil enregistré. Cliquez sur <b>Activer cet appareil</b> ci-dessous.</div>';return;}
  var EV=[["events_admin_reply","Messages du support"],["events_new_signup","Inscriptions"],["events_critical","Erreurs / alertes"],["events_payment_failed","Paiements"],["events_migration","Migrations"]];
  var h="";
  devs.forEach(function(d){
    var last=d.last_used_at?new Date(d.last_used_at).toLocaleDateString("fr-FR"):"jamais";
    h+='<div style="padding:10px;border:1px solid var(--border);margin-bottom:8px">'
      +'<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">'
      +'<div style="font-weight:700">'+lxPushNomAppareil(d)+(_ep&&d.endpoint===_ep?' <span style="font-size:12px;color:var(--green)">· cet appareil</span>':'')+'</div>'
      +'<button class="tb-btn danger" data-lx-click="lxPushDisable(\''+saJs(d.id)+'\')">Retirer</button>'
      +'</div>'
      +'<div style="font-size:12px;color:var(--text3);margin-bottom:8px">Enregistré le '+(d.created_at?new Date(d.created_at).toLocaleDateString("fr-FR"):"?")+' · dernière activité : '+last+'</div>'
      +'<div style="display:flex;gap:6px;flex-wrap:wrap">';
    EV.forEach(function(ev){
      var on=!!d[ev[0]];
      h+='<label style="display:flex;align-items:center;gap:4px;font-size:12px;padding:4px 8px;background:'+(on?'var(--gold-bg2)':'var(--bg3)')+';cursor:pointer">'
        +'<input type="checkbox" '+(on?"checked":"")+' data-lx-change="lxPushToggleEtRendre(\''+saJs(d.id)+'\',\''+saJs(ev[0])+'\',this.checked)"> '+ev[1]+'</label>';
    });
    h+='</div></div>';
  });
  box.innerHTML=_etat+h;
}
// Nom lisible d'un appareil d'après son service de push (aucune donnée de l'appareil n'est stockée en plus)
function lxPushNomAppareil(d){
  var e=String(d.endpoint||"");
  var t=/fcm\.googleapis\.com/.test(e)?"Chrome / Android":(/notify\.windows\.com/.test(e)?"Windows (Edge)":(/push\.apple\.com/.test(e)?"Apple (Safari / iPhone)":(/mozilla/.test(e)?"Firefox":"Appareil")));
  return saEsc(t)+' <span style="font-size:12px;color:var(--text3);font-family:var(--mono)">#'+saEsc(d.id)+'</span>';
}
var curPage="tableau";window._currentTab="tableau";
// Tarifs par défaut, écrasés au load par loadPlansFromConfig() qui lit app_config
var PLANS=[{id:"essential",nom:"Essentiel",prix:14.99,couleur:"var(--barre-bleue)"},{id:"pro",nom:"Pro",prix:24.99,couleur:"var(--barre)"}];
// 28/12/2026 (lot 2, n° 66) : le coût d'achat des SMS est gardé dans une table fermée (app_config est lisible par tous). Fonction absente de la base :
// valeur de app_config, comme avant.
var LX_CFG_PRIVEES=["sms_cost_brevo_eur"];
window._cfgPrivee=null; // null = pas encore en place dans la base
async function lxConfigPriveeLire(){ try{ var r=await lxLireBorne(_sb.rpc("admin_config_privee_lire")); window._cfgPrivee=(!r.error&&r.data&&typeof r.data==="object"&&!Array.isArray(r.data))?r.data:null; }catch(e){ window._cfgPrivee=null; } return window._cfgPrivee; }
// Écrit des réglages : {error} ou {data:{avant}}. Les réglages réservés vont dans la table fermée ; ils sont écrits en premier (refus = rien d'autre n'est écrit)
async function lxConfigMaj(cles,auteur){
  var pub=Object.assign({},cles), avant={};
  if(window._cfgPrivee) for(var i=0;i<LX_CFG_PRIVEES.length;i++){ var k=LX_CFG_PRIVEES[i]; if(!(k in pub)) continue; var v=pub[k]; delete pub[k];
    if(String(window._cfgPrivee[k]==null?"":window._cfgPrivee[k])===String(v==null?"":v)) continue;
    var rp=await _sb.rpc("admin_config_privee_maj",{p_cle:k,p_valeur:v}); if(rp.error) return rp; Object.assign(avant,(rp.data&&rp.data.avant)||{}); window._cfgPrivee[k]=v; }
  if(!Object.keys(pub).length) return {error:null,data:{avant:avant}};
  var r=await _sb.rpc("admin_config_maj",auteur?{p_cles:pub,p_auteur:auteur}:{p_cles:pub}); if(!r.error&&r.data) r.data.avant=Object.assign(avant,r.data.avant||{}); return r;
}
async function loadPlansFromConfig(){
  try{
    if(typeof _sb==="undefined"||!_sb)return;
    var L=await Promise.all([lxLireBorne(_sb.from("app_config").select("config").eq("id",1).maybeSingle()),lxConfigPriveeLire()]), r=L[0];
    window._LECT.reglages=!!r.error;
    if(r.data&&r.data.config){
      var c=Object.assign({},r.data.config,L[1]||{});
      // Stocke tout l'app_config en global pour que toutes les pages puissent l'utiliser
      window._appConfig = c;
      if(c.plan_essential_eur!=null) PLANS[0].prix=Number(c.plan_essential_eur);
      if(c.plan_pro_eur!=null) PLANS[1].prix=Number(c.plan_pro_eur);
    }
  }catch(e){console.warn("[PLANS] load failed",e);}
}
var colors=["#c9a227","#7d3c98","#2980b9","#27ae60","#e74c3c","#f39c12","#1abc9c","#e67e22"];

function fmtM(n){try{return new Intl.NumberFormat("fr-FR",{style:"currency",currency:"EUR"}).format(Number(n)||0);}catch(e){return(Number(n)||0).toLocaleString("fr-FR",{minimumFractionDigits:2,maximumFractionDigits:2})+"\u00a0€";}} // lot A E6 : format monétaire français
function fmtD(d){if(!d)return"—";try{return new Date(d).toLocaleDateString("fr-FR");}catch(e){return d;}}
// 2026-10-15 : avatar = logo de l'établissement s'il existe, sinon les initiales
function saAvatar(s){ return s&&s.logo ? '<img src="'+saEsc(s.logo)+'" alt="" loading="lazy" style="width:100%;height:100%;object-fit:cover;border-radius:inherit;background:#fff">' : ini(s&&s.nom); }
function ini(n){return saEsc((n||"?").split(" ").map(function(w){return w[0];}).join("").slice(0,2).toUpperCase());}
function gPlan(id){return PLANS.find(function(p){return p.id===id;})||PLANS[0];}
// 2026-10-10 : justificatifs (Kbis, pièce d'identité) en stockage PRIVÉ : ouverture par lien temporaire (5 min)
async function lxOuvrirDoc(u){
  try{
    var s=String(u||""), i=s.indexOf("/salon-documents/"), path=i>=0?decodeURIComponent(s.slice(i+17).split("?")[0]):s;
    var w=window.open("about:blank","_blank");
    // 03/11 (audit RGPD panel I7) : chaque ouverture d'un justificatif est notée au journal admin
    try{ var _sid=(path.split("/")[1]||""); await _sb.rpc("admin_journal",{p_action:"OUVERTURE_JUSTIFICATIF",p_salon:(/^[0-9a-f-]{36}$/i.test(_sid)?_sid:null),p_cible:"salon-documents",p_details:"Justificatif consulté : "+(path.split("/").pop()||"")}); }catch(eJ){}
    var r=await _sb.storage.from("salon-documents").createSignedUrl(path,300);
    if(r.error||!r.data||!r.data.signedUrl){ if(w) w.close(); (await lxAlert("Document inaccessible : "+((r.error&&r.error.message)||"erreur"))); return; }
    if(w) w.location.href=r.data.signedUrl; else window.location.href=r.data.signedUrl;
  }catch(e){ (await lxAlert("Document inaccessible : "+(e&&e.message||e))); }
}
function gSalon(id){return SALONS.find(function(s){return s.id===id;});}
function planB(p){var pl=gPlan(p);return '<span class="badge badge-'+(p==="pro"?"gold":"blue")+'">'+saEsc(pl.nom)+'</span>';}
function statusB(s){var m={active:{c:"green",l:"Actif"},trial:{c:"orange",l:"Essai"},past_due:{c:"red",l:"Impayé"},suspended:{c:"red",l:"Suspendu"},cancelled:{c:"red",l:"Résilié"},ferme:{c:"red",l:"Fermé"}};var x=m[s]||{c:"blue",l:s};return '<span class="badge badge-'+x.c+'">'+saEsc(x.l)+'</span>';}
function verifB(v){var m={pending_review:{c:"orange",l:"À vérifier"},pending:{c:"gold",l:"En attente de justificatifs"},verified:{c:"green",l:"Vérifié"},rejected:{c:"red",l:"Rejeté"},incomplete:{c:"blue",l:"Incomplet"}};var x=m[v]||m.pending;return '<span class="badge badge-'+x.c+'">'+saEsc(x.l)+'</span>';}
// 26/12/2026 (revue, n° 55) : UN seul calcul des jours restants avant une échéance (0 ou moins = échue), pour la liste, la fiche et les essais
function lxJoursRestants(d){ if(!d) return null; var t=new Date(d).getTime(); if(isNaN(t)) return null; return Math.ceil((t-Date.now())/864e5)||0; }

// ===== DOUBLE AUTHENTIFICATION (2026-10-10) =====
// Code à 6 chiffres d'une application d'authentification (Google Authenticator, Microsoft Authenticator…).
// Une fois activée, la base EXIGE ce second facteur pour tout droit administrateur (is_admin() vérifie « aal2 »).
// 2026-10-31 (lot A, E2) : fenêtres accessibles — role=dialog, aria-modal, titre relié, focus initial, Tab gardé dans la fenêtre, focus rendu à la fermeture
var _lxDlgPile=[];
function lxDlgOuvert(cont, boite){
  try{
    if(!cont) return; boite=boite||cont.firstElementChild||cont;
    boite.setAttribute('role','dialog'); boite.setAttribute('aria-modal','true');
    var t=boite.querySelector('h1,h2,h3'); if(t){ if(!t.id) t.id='lxDlgT'+Date.now()+Math.floor(Math.random()*1000); boite.setAttribute('aria-labelledby',t.id); }
    if(!_lxDlgPile.some(function(x){return x.cont===cont;})) _lxDlgPile.push({cont:cont, avant:document.activeElement});
    var foc=function(){ return Array.prototype.filter.call(boite.querySelectorAll('button,[href],input,select,textarea,[tabindex]:not([tabindex="-1"])'),function(x){ return !x.disabled && x.offsetParent!==null; }); };
    setTimeout(function(){ var f=foc(); if(boite.contains(document.activeElement)&&document.activeElement!==boite) return; var cible=boite.querySelector('[autofocus]')||boite.querySelector('input:not([type=hidden]):not([type=checkbox]),textarea,select')||f[0]; if(cible) try{ cible.focus(); }catch(e){} else { boite.setAttribute('tabindex','-1'); boite.focus(); } },30);
    cont._lxFoc=foc; if(!cont._lxTrap){ cont._lxTrap=1; cont.addEventListener('keydown',function(e){ if(e.key!=='Tab') return; var f=(cont._lxFoc||foc)(); if(!f.length) return; var a=f[0], z=f[f.length-1]; if(e.shiftKey&&document.activeElement===a){ e.preventDefault(); z.focus(); } else if(!e.shiftKey&&document.activeElement===z){ e.preventDefault(); a.focus(); } }); }
  }catch(e){}
}
function lxDlgFerme(cont){
  for(var i=_lxDlgPile.length-1;i>=0;i--){ if(!cont||_lxDlgPile[i].cont===cont){ var av=_lxDlgPile[i].avant; _lxDlgPile.splice(i,1); try{ if(av&&av.focus&&document.contains(av)) av.focus(); }catch(e){} break; } }
}
function lxMfaModale(html){ var m=document.getElementById("lxMfa"); if(!m){ m=document.createElement("div"); m.id="lxMfa"; m.className="mbg"; m.style.zIndex="100000"; document.body.appendChild(m); } m.innerHTML='<div class="mbox" style="max-width:420px">'+html+'</div>'; lxDlgOuvert(m); return m; }
function lxMfaFermer(){ var m=document.getElementById("lxMfa"); if(m){ m.remove(); lxDlgFerme(m); } }
// 2026-10-14 : les droits admin côté base exigent la double authentification (is_admin() = aal2).
// Vérification après la connexion : sans droits effectifs, on le dit clairement au lieu d'afficher des listes vides.
async function saVerifAdmin(){
  try{
    var r=await lxBorner(_sb.rpc("is_admin"),20000,{error:{message:"délai dépassé",sansReponse:true}});
    if(r && r.data===true) return true;
    if(r && r.error && (r.error.sansReponse||/failed to fetch|network|load failed/i.test(String(r.error.message||"")))){ lxEcranPanne(); return false; } // 28/12/2026 (lot 2b) : base muette : dit, session gardée, aucun accès ouvert
    // 2026-10-31 : sans double authentification, aucun droit admin -> écran d'activation (plus de panneau vide)
    if(window._lxMfaActive===false){ lxEcranActivationMfa(); return false; }
    // 2026-10-31 audit final F5 : session de plus de 12 h refusée par le serveur -> message clair, ce navigateur seulement
    var _rs=null; try{ _rs=(await lxLireBorne(_sb.rpc("admin_session_restante"))).data; }catch(_e){}
    try{ localStorage.removeItem("lx_admin_derniere_act"); }catch(_e){}
    try{ await _sb.auth.signOut({scope:"local"}); }catch(_e){}
    showLogin();
    if(_rs && Number(_rs.secondes)===0) showErr("Votre session de 12 heures est terminée : reconnectez-vous (mot de passe et code).");
    else showErr("Droits administrateur inactifs : validez la double authentification puis reconnectez-vous.");
    return false;
  }catch(e){
    // 2026-10-14 audit : échec de vérification = accès refusé (plus d'ouverture de l'admin « par défaut »)
    showLogin(); showErr("Vérification des droits administrateur impossible ("+((e&&e.message)||"erreur")+"). Réessayez.");
    return false;
  }
}
// 2026-10-14 audit : la double authentification échoue FERMÉE. Toute erreur (lecture du niveau, liste des
// facteurs, exception, réseau) = accès refusé + message ; l'admin n'est jamais affiché par défaut.
function _lxMfaEchec(msg){
  msg=lxPanne(msg);
  try{ lxMfaFermer(); }catch(_e){}
  try{ showLogin(); showErr("Double authentification : "+msg+". Accès refusé, réessayez."); }catch(_e){}
  return false;
}
async function lxMfaGate(){
  try{
    var a=await _sb.auth.mfa.getAuthenticatorAssuranceLevel();
    if(a.error||!a.data) return _lxMfaEchec("vérification impossible"+(a.error&&a.error.message?" ("+a.error.message+")":""));
    if(a.data.currentLevel==="aal2"){ window._lxMfaActive=true; return true; }
    if(a.data.nextLevel!=="aal2"){ window._lxMfaActive=false; return true; } // pas encore activée : bandeau d'invitation
    var f=await lxBorner(_sb.auth.mfa.listFactors(),20000,{error:{message:"pas de réponse à temps"}});
    if(!f || f.error) return _lxMfaEchec("lecture des facteurs impossible"+(f&&f.error&&f.error.message?" ("+f.error.message+")":""));
    var tot=(f.data&&f.data.totp||[]).filter(function(x){return x.status==="verified";})[0];
    if(!tot) return _lxMfaEchec("aucun facteur vérifié trouvé alors qu’il est exigé");
    return await new Promise(function(ok){
      lxMfaModale('<div class="lx-fen-t"><h2>Double authentification</h2></div><div style="font-size:14px;color:var(--text2);margin-bottom:12px">Saisissez le code à 6 chiffres de votre application d’authentification.</div><input id="lxMfaCode" inputmode="numeric" maxlength="6" autocomplete="one-time-code" style="width:100%;text-align:center"><div id="lxMfaErr" style="color:var(--red);font-size:12px;min-height:18px;margin-top:6px"></div><button id="lxMfaOk" class="tb-btn primary" style="width:100%;margin-top:6px">Valider</button><button id="lxMfaOut" class="tb-btn" style="width:100%;margin-top:6px">Se déconnecter</button>');
      var inp=document.getElementById("lxMfaCode"); inp.focus();
      async function valider(){ var code=inp.value.replace(/\D/g,""); if(code.length!==6){ document.getElementById("lxMfaErr").textContent="6 chiffres attendus"; return; }
        var r;
        try{ r=await _sb.auth.mfa.challengeAndVerify({factorId:tot.id, code:code}); }
        catch(eV){ document.getElementById("lxMfaErr").textContent="Vérification impossible (connexion ?), réessayez"; return; }
        if(!r || r.error){ document.getElementById("lxMfaErr").textContent="Code incorrect"; inp.value=""; inp.focus(); return; }
        window._lxMfaActive=true; lxMfaFermer(); ok(true); }
      document.getElementById("lxMfaOk").onclick=valider;
      inp.onkeydown=function(e){ if(e.key==="Enter") valider(); };
      document.getElementById("lxMfaOut").onclick=async function(){ try{ await _sb.auth.signOut({scope:"local"}); }catch(_e){} lxMfaFermer(); ok(false); showLogin(); };
    });
  }catch(e){ return _lxMfaEchec("erreur inattendue ("+((e&&e.message)||e)+")"); }
}
function lxEcranActivationMfa(){
  try{ document.querySelector(".sidebar").style.display="none"; document.querySelector(".burger").style.display="none"; }catch(_e){}
  var el=document.getElementById("mainContent"); if(!el) return; el.style.marginLeft="0";
  el.innerHTML='<div style="min-height:100vh;display:flex;align-items:center;justify-content:center;padding:16px"><div class="mbox" style="max-width:420px">'+
    '<div class="lx-fen-t"><h2>Activez la double authentification</h2></div>'+
    '<div style="font-size:14px;color:var(--text2);line-height:1.5;margin-bottom:16px">L’administration ne s’ouvre qu’avec un code à 6 chiffres en plus du mot de passe. Tant qu’elle n’est pas activée, aucun droit administrateur n’est donné.</div>'+
    '<button class="tb-btn primary" style="width:100%" data-lx-click="lxMfaActiver()">Activer maintenant</button>'+
    '<button class="tb-btn" style="width:100%;margin-top:8px" data-lx-click="doAdminLogout()">Se déconnecter</button></div></div>';
}
async function lxMfaActiver(){
  var en=await _sb.auth.mfa.enroll({factorType:"totp", friendlyName:"Luxyra admin "+lxJourParis()});
  if(en.error){ (await lxAlert("Activation impossible : "+en.error.message)); return; }
  var t=en.data.totp||{};
  lxMfaModale('<div class="lx-fen-t"><h2>Activer la double authentification</h2></div><div style="font-size:14px;color:var(--text2);margin-bottom:10px">1. Scannez ce QR code avec Google Authenticator, Microsoft Authenticator ou une application équivalente.</div><div style="background:#fff;padding:10px;display:inline-block"><img src="'+t.qr_code+'" style="width:190px;height:190px"></div><div style="font-size:12px;color:var(--text3);margin:8px 0;word-break:break-all">Clé manuelle : '+saEsc(t.secret||"")+'</div><div style="font-size:14px;color:var(--text2);margin:6px 0">2. Saisissez le code affiché :</div><input id="lxMfaCode" inputmode="numeric" maxlength="6" style="width:100%;text-align:center"><div id="lxMfaErr" style="color:var(--red);font-size:12px;min-height:18px;margin-top:6px"></div><button id="lxMfaOk" class="tb-btn primary" style="width:100%">Activer</button><button class="tb-btn" style="width:100%;margin-top:6px" data-lx-click="lxMfaFermer()">Plus tard</button>');
  document.getElementById("lxMfaOk").onclick=async function(){
    var code=document.getElementById("lxMfaCode").value.replace(/\D/g,"");
    var r=await _sb.auth.mfa.challengeAndVerify({factorId:en.data.id, code:code});
    if(r.error){ document.getElementById("lxMfaErr").textContent="Code incorrect, réessayez"; return; }
    window._lxMfaActive=true; lxMfaFermer(); (await lxAlert("Double authentification activée. Elle sera demandée à chaque connexion au panneau."));
    var b=document.getElementById("lxMfaBandeau"); if(b) b.remove();
    if(!_online){ try{ await _sb.auth.signOut({scope:"local"}); }catch(_e){} showLogin(); showErr("Double authentification activée : reconnectez-vous (mot de passe + code)."); }
  };
}
setInterval(function(){ try{ if(_online && window._lxMfaActive===false && !document.getElementById("lxMfaBandeau")){ var b=document.createElement("div"); b.id="lxMfaBandeau"; b.style.cssText="position:fixed;bottom:14px;right:14px;z-index:150;background:var(--bg3);border:1px solid var(--red);color:var(--text);padding:10px 14px;max-width:320px"; b.innerHTML='<button class="tb-btn" aria-label="Replier" title="Replier" style="float:right" data-lx-click="lxMfaBandeauReplier(this)">'+lxIc("fermer")+'</button><div class="lxMfaCorps"><b>Sécurisez le panneau</b> : activez la double authentification. <button class="tb-btn primary" style="margin-top:6px;width:100%" data-lx-click="lxMfaActiver()">Activer maintenant</button></div>'; document.body.appendChild(b); } }catch(e){} }, 3000);
// ===== ATTESTATION NF525 — VOLET 1 ÉDITEUR (2026-10-10) =====
// Modèle officiel BOI-LETTRE-000242 : l'éditeur signe le volet 1 une fois par version majeure (texte dans lx-nf525-attestation.js).
// Signature électronique : session admin protégée par double authentification (aal2) + horodatage + SHA-256, table inaltérable.
window._lxAttEdVerifie=false;
async function lxAttEdVerifier(){
  if(window._lxAttEdVerifie||!_sb||!_online||!window.LX_ATT) return; window._lxAttEdVerifie=true;
  try{ var r=await _sb.from("nf525_attestation_editeur").select("id").eq("version_majeure",LX_ATT.versionMajeure).maybeSingle();
    if(r.error||r.data) return;
    // 31/10 (nuit) : bandeau repliable. « × » -> petit bouton « 📄 Attestation » (mémorisé) ; place réservée en bas de page
    // (padding) pour ne plus masquer la fin des fiches et cartes ; toujours SOUS les fenêtres et la fiche (z-index 150).
    var b=document.createElement("div"); b.id="lxAttEdBandeau"; b.className="lx-bandeau-bas";
    b.innerHTML='<div class="lx-bd-plein"><button class="lx-bd-fermer" type="button" aria-label="Réduire" title="Réduire" data-lx-click="lxBandeauReplier(true)">×</button><b>Attestation de conformité (caisse) version '+saEsc(LX_ATT.versionMajeure)+'</b> : le volet éditeur est à signer pour que les établissements puissent signer le leur. <button class="tb-btn primary" style="margin-top:6px;width:100%" data-lx-click="lxAttEdOuvrir()">Lire et signer</button></div>'+
      '<button class="lx-bd-mini" type="button" data-lx-click="lxBandeauReplier(false)" title="Attestation à signer">Attestation à signer</button>';
    document.body.appendChild(b);
    var _rep=false; try{ _rep=localStorage.getItem("lx_att_bandeau_replie")==="1"; }catch(_e){}
    lxBandeauReplier(_rep, true);
  }catch(e){ window._lxAttEdVerifie=false; }
}
function lxBandeauReplier(replie, init){
  var b=document.getElementById("lxAttEdBandeau"); if(!b) return;
  b.classList.toggle("replie", !!replie);
  document.body.classList.toggle("lx-bd-ouvert", !replie); document.body.classList.toggle("lx-bd-replie", !!replie);
  if(!init){ try{ localStorage.setItem("lx_att_bandeau_replie", replie?"1":"0"); }catch(_e){} }
}
function lxAttEdOuvrir(){
  var txt=lxAtt.volet1(new Date());
  var _m=lxMfaModale('<h2 style="font:600 20px/1.25 var(--titre);margin:0 0 6px">Attestation de conformité de la caisse, volet 1 (éditeur)</h2><div style="font-size:12px;color:var(--text2);margin-bottom:8px">Modèle officiel BOI-LETTRE-000242. Version '+saEsc(LX_ATT.versionMajeure)+' (logiciel '+saEsc(LX_ATT.versionLogiciel)+'). Une fois signé, ce texte ne peut plus être modifié.</div>'+
    '<div style="text-align:left;max-height:50vh;overflow:auto;font-size:14px;line-height:1.55;background:var(--bg3);padding:12px">'+saEsc(txt).split("\n\n").map(function(x){return '<p style="margin:0 0 10px">'+x+'</p>';}).join('')+'</div>'+
    '<input id="lxAttEdNom" value="'+saEsc(LX_ATT.editeur.representant)+'" style="width:100%;margin-top:10px">'+
    '<label style="min-height:44px;display:flex;gap:8px;text-align:left;font-size:12px;margin-top:8px"><input type="checkbox" id="lxAttEdOk"> Je suis le représentant légal de l’éditeur et je signe électroniquement ce volet 1.</label>'+
    '<div id="lxAttEdErr" style="color:var(--red);font-size:12px;min-height:18px;margin-top:6px"></div>'+
    '<button id="lxAttEdBtn" class="tb-btn primary" style="width:100%">Signer le volet 1</button><button class="tb-btn" style="width:100%;margin-top:6px" data-lx-click="lxMfaFermer()">Plus tard</button>');
  try{ _m.firstChild.style.maxWidth="640px"; }catch(e){}
  document.getElementById("lxAttEdBtn").onclick=async function(){
    var nom=document.getElementById("lxAttEdNom").value.trim(), e=document.getElementById("lxAttEdErr");
    if(!nom||!document.getElementById("lxAttEdOk").checked){ e.textContent="Nom et case à cocher obligatoires"; return; }
    this.disabled=true;
    var r=await _sb.rpc("nf525_signer_editeur",{p_version:LX_ATT.versionMajeure,p_mise_sur_marche:LX_ATT.miseSurMarche,p_signataire:nom,p_texte:txt,p_user_agent:navigator.userAgent});
    if(r.error){ e.textContent=lxPanne(r.error.message); this.disabled=false; return; }
    lxMfaFermer(); var b=document.getElementById("lxAttEdBandeau"); if(b) b.remove(); document.body.classList.remove("lx-bd-ouvert","lx-bd-replie");
    (await lxAlert("Volet 1 signé. Les établissements peuvent maintenant signer leur volet 2 dans l’application (Paramètres, Caisse, Conformité de la caisse, Mon attestation)."));
  };
}
setInterval(function(){ try{ if(_online && window._lxMfaActive!==undefined) lxAttEdVerifier(); }catch(e){} }, 4000);
// Suivi des attestations des établissements (volet 2) + rappel email unique (interrupteur app_config.relance_attestation_active)
async function lxAttListeCharger(){
  var el=document.getElementById("lxAttListe"); if(!el||!window.LX_ATT) return;
  var a=await _sb.from("nf525_attestations").select("salon_id,representant,signe_le").eq("version_majeure",LX_ATT.versionMajeure);
  var mails=await _sb.from("salon_emails_auto").select("salon_id,envoye_le,ouvert_le").eq("type","attestation_v"+LX_ATT.versionMajeure);
  var sig={}; (a.data||[]).forEach(function(x){sig[x.salon_id]=x;});
  // 2026-11-05 (7.0.0) : dernière attestation signée d'une version antérieure (affichée tant que la version courante n'est pas signée)
  var ant=await _sb.from("nf525_attestations").select("salon_id,version_majeure,signe_le").neq("version_majeure",LX_ATT.versionMajeure).order("signe_le",{ascending:false});
  var prev={}; (ant.data||[]).forEach(function(x){ if(!prev[x.salon_id]) prev[x.salon_id]=x; });
  var tv=await saToutLire(function(a,b){ return _sb.from("salons").select("id,taux_tva,config_json").order("id").range(a,b); }); var nonC={}; (tv.data||[]).forEach(function(x){ var p=null; try{ var cj=typeof x.config_json==="string"?JSON.parse(x.config_json):x.config_json; p=cj&&cj.pays; }catch(e){} if(Number(x.taux_tva)<=0) nonC[x.id]="franchise de TVA"; else if(p&&!/^\s*france\s*$/i.test(p)) nonC[x.id]="hors de France"; });
  var em={}; (mails.data||[]).forEach(function(x){em[x.salon_id]=x;});
  var L=(SALONS||[]).filter(function(s){return s.status==="active"||s.status==="trial"||s.isFree;});
  var cfg=window._appConfig||{}, on=cfg.relance_attestation_active===true;
  var h='<div class="card"><div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap"><h3 style="margin:0">Attestations des établissements (volet 2) — version '+saEsc(LX_ATT.versionMajeure)+'</h3>'+
    '<button class="tb-btn'+(on?'':' primary')+'" data-lx-click="lxAttRelanceBasculer('+(!on)+')">'+(on?'Couper l’e-mail de rappel':'Activer l’e-mail de rappel (un seul envoi)')+'</button></div>'+
    '<div style="font-size:12px;color:var(--text3);margin:6px 0 10px">Uniquement pour les abonnements payés (pas en essai) : bandeau sur l’accueil de l’application + un seul e-mail, 1 jour après le paiement, s’il n’a pas signé. '+(on?'<b style="color:var(--green)">Activé</b>':'<b style="color:var(--orange)">Désactivé</b>')+'</div>';
  L.forEach(function(s){ var x=sig[s.id], m=em[s.id];
    h+='<div style="display:flex;justify-content:space-between;gap:8px;padding:6px 0;border-top:1px solid var(--border);font-size:14px"><span>'+saEsc(s.nom)+'</span><span>'+(x?'<span style="color:var(--green)">signée le '+new Date(x.signe_le).toLocaleDateString("fr-FR")+' ('+saEsc(x.representant)+')</span>':(nonC[s.id]?'<span style="color:var(--text3)">non concerné ('+saEsc(nonC[s.id])+')</span>':'<span style="color:var(--orange)">à signer</span>'+(prev[s.id]?' <span style="color:var(--text3)">(v'+saEsc(prev[s.id].version_majeure)+' signée le '+new Date(prev[s.id].signe_le).toLocaleDateString("fr-FR")+' — mise à jour en cours)</span>':''))+(m?' · <span style="color:var(--text3)">rappel envoyé le '+new Date(m.envoye_le).toLocaleDateString("fr-FR")+(m.ouvert_le?' (ouvert)':'')+'</span>':''))+'</span></div>'; });
  el.innerHTML=h+'</div>';
}
async function lxAttRelanceBasculer(on){
  if(!(await lxConfirm(on?"Activer l’e-mail de rappel ? Chaque établissement abonné (pas en essai) qui a déjà encaissé et n’a pas signé recevra un seul e-mail, demain matin.":"Couper l’e-mail de rappel ?"))) return;
  // 2026-10-31 (I7) : écriture atomique côté serveur, seules ces clés changent
  var _patch={relance_attestation_active:on};
  var r=await _sb.rpc("admin_config_maj",{p_cles:_patch,p_auteur:"admin (attestation)"});
  var merged=Object.assign({},window._appConfig||{},_patch);
  var cur={data:{config:Object.assign({},(r.data&&r.data.avant)||{})}};
  if(r.error){ (await lxAlert(""+r.error.message)); return; } window._appConfig=merged;
  try{ await lxJournal(on?"RELANCE_ATTESTATION_ON":"RELANCE_ATTESTATION_OFF",{cible:"app_config:relance_attestation_active",avant:{relance_attestation_active:!on},apres:{relance_attestation_active:on}}); }catch(e){}
  lxAttListeCharger();
}
async function lxAttEdVoir(){
  var r=await _sb.from("nf525_attestation_editeur").select("*").eq("version_majeure",LX_ATT.versionMajeure).maybeSingle();
  if(!r.data){ (await lxAlert("Volet 1 de la version "+LX_ATT.versionMajeure+" pas encore signé.")); return; }
  var n=await _sb.from("nf525_attestations").select("id",{count:"exact",head:true}).eq("version_majeure",LX_ATT.versionMajeure);
  lxAtt.imprimer(r.data,null,{representant:"…",qualite:"représentant légal",etablissement:"(établissement)",siret:"",dateAcquisition:null,dateDebut:null,ville:"…",dateSignature:null});
  if(typeof n.count==="number") setTimeout(function(){ lxAlert("Volet 1 signé le "+lxAtt.hFr(r.data.signe_le)+". Établissements ayant signé leur volet 2 : "+n.count+"."); },300);
}

// ===== AUTH =====
// 26/12/2026 (revue, n° 48) : témoin RÉEL de la liaison : chaque échange avec la base dit s'il a abouti
var _lxLiaison=true;
function lxLiaisonPoser(ok){ _lxLiaison=!!ok; var st=document.getElementById("onlineStatus"); if(!st) return; var bon=_lxLiaison&&navigator.onLine!==false; st.textContent=bon?"En ligne":"Hors connexion"; st.style.color=bon?"":"var(--menu-alerte)"; }
function lxFetchTemoin(u,o){ return fetch(u,o).then(function(r){ lxLiaisonPoser(true); if(r.status===401||r.status===403) setTimeout(lxSessionVerifier,0); return r; },function(e){ if(!(e&&e.name==="AbortError")) lxLiaisonPoser(false); throw e; }); }
// 28/12/2026 (lot 2, n° 24 et 25) : UNE seule façon d'interroger nos adresses /api/… : délai maximal, réponse toujours rendue (jamais d'exception).
// « reseau » : aucune réponse reçue ; pour une écriture, le résultat est alors INCONNU (elle a pu aboutir).
async function lxDemander(u,o,ms){
  var ab=typeof AbortController==="function"?new AbortController():null, min=null, trop=new Promise(function(ok){ min=setTimeout(function(){ ok("trop"); if(ab) try{ ab.abort(); }catch(e){} },ms||45000); });
  try{
    var r=await Promise.race([fetch(u,Object.assign({},o||{},ab?{signal:ab.signal}:{})),trop]);
    if(r==="trop") return {error:"Pas de réponse à temps. Réessayez dans un instant.",reseau:true};
    var d=await Promise.race([r.json().catch(function(){ return null; }),trop]);
    if(d==="trop") return {error:"Pas de réponse à temps. Réessayez dans un instant.",reseau:true};
    if(!d||typeof d!=="object") d={error:"Réponse illisible ("+r.status+")",reseau:r.status>=500||r.ok};
    if(!r.ok&&!d.error) d.error="Erreur "+r.status;
    if(r.status===401||r.status===403) lxSessionVerifier();
    return d;
  }catch(e){ return {error:"Pas de réponse : vérifiez votre connexion, puis réessayez.",reseau:true}; }
  finally{ clearTimeout(min); }
}
// 28/12/2026 (lot 2, n° 27) : une lecture en échec se dit, avec « Réessayer » ; jamais « rien à afficher »
function lxErreurLecture(quoi,clic,raison){ if(raison) console.warn("[lecture] "+quoi,raison&&raison.message||raison);
  return '<div class="card" role="alert" style="border-left:4px solid var(--orange);font-size:14px"><b>Lecture impossible</b> : '+saEsc(quoi)+'. Cette liste n’est peut-être pas vide. <button type="button" class="tb-btn" data-lx-click="'+clic+'">Réessayer</button></div>'; }
// 28/12/2026 (lot 2, n° 60) : une lecture tardive ne redessine la page que si elle est toujours affichée, sans saisie ni fenêtre en cours
function lxRendreSi(tab,sub){ if(window._currentTab!==tab||(window._currentSub||null)!==(sub||null)) return false; var a=document.activeElement; if((a&&/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName))||lxCoucheDessus()||document.getElementById("detailOverlay").classList.contains("open")) return false; render(); return true; }
// Listes lues à la connexion : erreur gardée pour l'écran ; « Réessayer » relit et redessine
window._LECT={};
function lxListeErreur(k,quoi){ return window._LECT[k]?lxErreurLecture(quoi,"lxListesReessayer()"):""; }
async function lxListesReessayer(){
  var d=document.getElementById("lxLectures"); if(d) d.innerHTML='<div role="status" style="font-size:14px">Nouvelle lecture en cours…</div>';
  await Promise.all([lxListesRelire(),loadPlansFromConfig(),window._LECT.raccourcis?loadShortcuts():null]); lxLecturesDire();
  // jamais redessiner par-dessus une saisie en cours, des réglages non enregistrés ou une fiche ouverte
  var saisie=[].some.call(document.querySelectorAll("#mainContent textarea"),function(x){ return x.value!==x.defaultValue; });
  if(!saisie&&!window._lxReglagesModifie&&!document.getElementById("detailOverlay").classList.contains("open")&&!lxCoucheDessus()) render(); else if(window._currentTab==="tableau") lxTdbRendu(); }
// Texte d'un échec d'ÉCRITURE : sans réponse, on ne dit jamais « non fait »
function lxEchecTexte(d,ou){ return d.reseau?"Résultat inconnu : la réponse n’est pas arrivée. Vérifiez "+(ou||"dans Stripe")+" avant de recommencer.":""+d.error; }
// Promesse bornée : rend « repli » si la réponse n'arrive pas
// 28/12/2026 (lot 2b) : lecture de la base sans réponse après 12 s : rendue comme une erreur, jamais attendue sans fin
function lxLireBorne(p){ return lxBorner(p,12000,{data:null,error:{message:"pas de réponse à temps"}}); }
function lxBorner(p,ms,repli){ var m; return Promise.race([Promise.resolve(p),new Promise(function(ok){ m=setTimeout(function(){ ok(repli); },ms); })]).finally(function(){ clearTimeout(m); }); }
// 28/12/2026 (lot 2, n° 26) : session expirée ou révoquée, détectée ICI pour toutes les pages : la base refuse (401 ou 403) -> on lui demande
// ce qu'il reste de la session ; terminée -> retour à la connexion avec un message clair. Une coupure de réseau ne déconnecte jamais.
var _lxSessT=0, _lxSessFin=false;
async function lxSessionVerifier(){
  if(!_online||!_sb||_lxSessFin||Date.now()-_lxSessT<10000) return; _lxSessT=Date.now();
  try{
    var s=await _sb.auth.getSession(); if(s&&!s.error&&s.data&&!s.data.session) return lxSessionFinie();
    var r=await _sb.rpc("admin_session_restante");
    if(r.error){ if(r.status===401||/^PGRST30[0-3]$/.test(String(r.error.code||""))||/jwt (expired|invalid)|invalid jwt/i.test(String(r.error.message||""))) lxSessionFinie(); return; }
    if(r.data&&Number(r.data.secondes)<=0) lxSessionFinie();
  }catch(e){}
}
function lxSessionFinie(){ if(_lxSessFin) return; _lxSessFin=true; return doAdminLogout("Session terminée : reconnectez-vous (mot de passe + code)."); }
window.addEventListener("online",function(){ lxLiaisonPoser(_lxLiaison); if(_online) loadDemandes(); });
window.addEventListener("offline",function(){ lxLiaisonPoser(_lxLiaison); });
async function checkSession(){
  try{
    _sb=supabase.createClient(SUPABASE_URL,SUPABASE_KEY,{auth:{storageKey:"sb-luxyra-admin-auth"},global:{fetch:lxFetchTemoin}});
    var s=await lxBorner(_sb.auth.getSession(),20000,{data:{session:null},error:{message:"délai dépassé"}});
    // 01/11 (audit B3) : 30 min sans activité, MÊME si l'onglet / Chrome a été fermé entre-temps -> nouvelle connexion complète
    if(s.data.session){
      var _der=0; try{ _der=Number(localStorage.getItem("lx_admin_derniere_act"))||0; }catch(_e){}
      if(!_der || Date.now()-_der>30*60*1000){
        try{ await _sb.auth.signOut({scope:"local"}); }catch(_e){}
        try{ localStorage.removeItem("lx_admin_derniere_act"); }catch(_e){}
        showLogin(); if(_der) showErr("Session fermée après 30 minutes sans activité : reconnectez-vous (mot de passe + code).");
        return;
      }
    }
    if(s.data.session){
      _uid=s.data.session.user.id;
      var c=await lxBorner(_sb.from("admin_users").select("*").eq("user_id",_uid).maybeSingle(),20000,{error:{message:"délai dépassé"}});
      // 28/12/2026 (lot 2, n° 28) : base ou réseau en panne : le dire, garder la session, proposer de réessayer (avant : connexion nue, sans explication)
      if(c.error&&!c.data){
        if(c.status===401||/^PGRST30[0-3]$/.test(String(c.error.code||""))||/jwt/i.test(String(c.error.message||""))){ try{ await _sb.auth.signOut({scope:"local"}); }catch(_e){} showLogin(); showErr("Session terminée : reconnectez-vous (mot de passe + code)."); return; }
        lxEcranPanne(); return;
      }
      if(c.data && !(await lxMfaGate())) return;
      if(c.data && !(await saVerifAdmin())) return;
      if(c.data){_online=true;try{ localStorage.setItem("lx_admin_derniere_act", String(Date.now())); }catch(_e){}_lxEcranChargement();await lxChargerPanneau();document.querySelector(".sidebar").style.display="flex";bootRoute();return;}
    } else if(s.error&&!(Number(s.error.status)>=400&&Number(s.error.status)<500)){ lxEcranPanne(); return; }
  }catch(e){ console.error("[démarrage]",e); lxEcranPanne(); return; }
  showLogin();
}
// 28/12/2026 (lot 2, n° 32) : lectures de départ menées ENSEMBLE (avant : l'une après l'autre), et chiffres d'« Aujourd'hui » demandés sans attendre
// 28/12/2026 (lot 2b, n° 24 et 28) : chaque lecture a son délai maximal ; « Aujourd'hui » s'ouvre sans attendre les listes (dites « en cours »), les autres
// pages les attendent ; une lecture en échec est dite dans un bandeau, avec « Réessayer ».
async function lxChargerPanneau(){
  var rapide=lxPageDepart()[0]==="tableau"; if(rapide) window._TDBavance={t:Date.now(),p:lxTdbRpc("admin_tableau_simple")};
  window._listesLect=true; loadDemandes(); loadInscriptions(); loadMigrations();
  window._convLect=loadChatConvs();
  var tout=lxBorner(Promise.all([loadPlansFromConfig(),loadData(),asChargerSuivi(),loadShortcuts(),window._convLect].map(function(x){ return Promise.resolve(x).catch(function(e){ console.warn("[démarrage]",e&&e.message); }); })),40000).then(function(){
    window._listesLect=false; window._listesT=Date.now(); subscribeChatRealtime();
    if(rapide&&_online){ if(window._TDBerr){ window._TDBs=lxTdbLocal(); lxTdbComposer(); } lxMenuRendu(); if(!lxRendreSi("tableau",null)) lxTdbRendu(); }
    lxLecturesDire();
  });
  if(!rapide) await tout;
}
// Bandeau des lectures en échec (le reste du panneau reste utilisable)
var LX_LECTURES={salons:"établissements",suivi:"suivi des établissements",conversations:"conversations",reglages:"réglages",raccourcis:"raccourcis",demandes:"demandes d’essai",inscriptions:"inscriptions",migrations:"demandes de migration"};
function lxLecturesDire(){
  var L=_online?Object.keys(LX_LECTURES).filter(function(k){ return window._LECT[k]; }):[], d=document.getElementById("lxLectures"); if(d) d.remove(); if(!L.length) return;
  d=document.createElement("div"); d.id="lxLectures"; d.setAttribute("role","alert"); d.style.cssText="position:fixed;left:50%;transform:translateX(-50%);bottom:16px;z-index:10030;width:min(520px,calc(100vw - 24px));box-sizing:border-box;background:var(--bg2);border:1px solid var(--orange);padding:12px 16px;display:flex;gap:10px;align-items:center;flex-wrap:wrap;box-shadow:0 8px 30px var(--ombre)";
  d.innerHTML='<div style="flex:1 1 240px;font-size:14px"><b>Lecture impossible</b> : '+saEsc(L.map(function(k){ return LX_LECTURES[k]; }).join(", "))+'. Les pages concernées peuvent être incomplètes.</div><button type="button" class="tb-btn primary" data-lx-click="lxListesReessayer()">Réessayer</button><button type="button" class="tb-btn" data-lx-click="lxRetirerId(\'lxLectures\')">Fermer</button>'; document.body.appendChild(d);
}
function lxEcranPanne(){
  document.querySelector(".sidebar").style.display="none"; document.querySelector(".burger").style.display="none";
  var el=document.getElementById("mainContent"); el.style.marginLeft="0"; var hors=navigator.onLine===false;
  el.innerHTML='<div style="min-height:100vh;display:flex;align-items:center;justify-content:center;padding:16px"><div class="card" role="alert" style="max-width:420px;width:100%;text-align:center"><div style="font-weight:800;font-size:16px;margin-bottom:8px">'+(hors?'Pas de connexion internet':'Service momentanément indisponible')+'</div><div style="font-size:14px;color:var(--text2);line-height:1.6;margin-bottom:16px">'+(hors?'Vérifiez votre connexion, puis réessayez.':'Le panneau n’a pas pu lire vos informations. Votre mot de passe n’est pas en cause et vous restez connecté.')+'</div><button type="button" class="tb-btn primary" data-lx-click="lxRecharger()">Réessayer</button></div></div>';
}
function lxRecharger(){ location.reload(); }

function showLogin(){
  document.querySelector(".sidebar").style.display="none";
  document.querySelector(".burger").style.display="none";
  var el=document.getElementById("mainContent");
  el.style.marginLeft="0";
  el.innerHTML='<div style="min-height:90vh;display:flex;align-items:center;justify-content:center"><div class="mbox" style="max-width:400px;box-shadow:none"><div class="lx-logo" style="margin-bottom:4px"><img alt="" width="34" height="34" src="data:image/webp;base64,UklGRhgCAABXRUJQVlA4IAwCAAAQCwCdASokACQAPlEejEQjoaEXGgcwOAUEsoBdkKW+OipLeayvQDF/GnqC/qt6OXsA8gAilR9y4k0ztkYBaN40eX9tRRVPHHZrv74q+ES2IeBAJF9S3Gj5mNY5rfZj+lFQAP6cP35812/b2vytDtHN3phe+Dr55A7jdRSFj5pudQy0fFfW9F9QTZgJSJhvSCz+bhKMxMNDywJcWxTdx/NGjd2yf2qDcd6MASAUgAvKbwJ8JTyu5FdWsuhh5z/2dPDyz/C000IRTE/hvTigX5/WlLmoAdjSvwoab3rf++69pzdW1rmueZ6vMN0NLTGqSozYi+fY5ZCl34BlXDIV7kRcQV1a4Dr5yoPonf8uv6HmZdvsUvRLzxW2t/v0FHEKNfMgoCOhOH6XICVU6ELMExB9NbeGiWgpNKaKYqHQ6XUYTjQKVSOZqUiZTmjecezauCP2yfDzZBtz2r9bHAHvr5QWuxtm8ImTlYT75qXF62y3XU3zn5ApjBrOasGx9eiPczU/+e4tv6g0iv6KSTwXbHlLFonQcp+n5KTPj81BtWsSOgAw4l1avJfkOfTTjdxCp5mDx8raLn2RSTspnftWvKK5MQVtrj2LlWI2NSLYhAIvOZKidTwJrMaimAlfnMuKUL59Fk4focbA8mm59eecO8ILQDn7fzjX2yUf08/wH5LIKQzb6hW9jtl8oAAAAA==">Luxyra</div><h1 style="font:600 20px var(--titre);margin:14px 0">Administration</h1><div id="loginErr" style="display:none;background:var(--red-bg);color:var(--red);padding:10px;font-size:14px;margin-bottom:12px"></div><form id="lxLoginForm" data-lx-submit="event.preventDefault();doLogin();return false" autocomplete="on"><div style="margin-bottom:12px"><label for="aEmail" style="font-size:12px;color:var(--text2);display:block;margin-bottom:4px">E-mail</label><input id="aEmail" name="username" type="email" autocomplete="username" inputmode="email" autocapitalize="none" spellcheck="false" style="width:100%" placeholder="adresse e-mail"></div><div style="margin-bottom:20px"><label for="aPass" style="font-size:12px;color:var(--text2);display:block;margin-bottom:4px">Mot de passe</label><input id="aPass" name="password" type="password" autocomplete="current-password" style="width:100%" placeholder="••••••••"></div><button class="tb-btn primary" type="submit" style="width:100%">Se connecter</button></form></div></div>';
  try{ var _ms=sessionStorage.getItem("lx_admin_sortie"); if(_ms){ sessionStorage.removeItem("lx_admin_sortie"); showErr(_ms); } }catch(_e){}
}

async function doLogin(){
  // 2026-10-12 : anti double connexion. Après le code de double authentification, l'écran de connexion
  // restait affiché pendant le chargement : un 2e clic / Entrée relançait une connexion complète
  // (2e session + code demandé une 2e fois).
  if(window._lxLoginEnCours || _online) return;
  window._lxLoginEnCours=true;
  try{ await _lxDoLogin(); } finally { window._lxLoginEnCours=false; }
}
function _lxEcranChargement(){
  var el=document.getElementById("mainContent"); if(!el) return;
  el.innerHTML='<div style="min-height:100vh;display:flex;align-items:center;justify-content:center;flex-direction:column;gap:12px;color:var(--text2)"><div style="font-weight:700;color:var(--gold)">Connexion réussie</div><div style="font-size:14px">Chargement du panneau…</div><div id="lxChargLong" role="status"></div></div>';
  setTimeout(function(){ var z=document.getElementById("lxChargLong"); if(z) z.innerHTML='<div class="card" style="max-width:380px;text-align:center;font-size:14px;line-height:1.6">Le chargement prend plus de temps que d’habitude. Vous pouvez attendre encore un peu ou réessayer.<div style="margin-top:12px"><button type="button" class="tb-btn primary" data-lx-click="lxRecharger()">Réessayer</button></div></div>'; },6000);
}
async function _lxDoLogin(){
  var email=document.getElementById("aEmail").value.trim();
  var pass=document.getElementById("aPass").value;
  if(!email||!pass){showErr("E-mail et mot de passe requis");return;}
  var r=await _sb.auth.signInWithPassword({email:email,password:pass});
  if(r.error){showErr(lxErreurConnexion(r.error));return;}
  _uid=r.data.user.id;
  var c=await lxLireBorne(_sb.from("admin_users").select("*").eq("user_id",_uid).maybeSingle());
  if(c.error&&!c.data){ showErr("Service momentanément indisponible : votre mot de passe est bon, réessayez dans un instant."); try{await _sb.auth.signOut({scope:"local"});}catch(_e){} return; }
  if(!c.data){showErr("E-mail ou mot de passe incorrect.");try{await _sb.auth.signOut({scope:"local"});}catch(_e){}return;}
  if(!(await lxMfaGate())) return;
  if(!(await saVerifAdmin())) return;
  _online=true;
  try{ localStorage.setItem("lx_admin_derniere_act", String(Date.now())); }catch(_e){} // 01/11 audit B3
  if(window._lxMfaActive) lxSignalerConnexionAdmin(); // 31/10 audit M3
  _lxEcranChargement();
  document.querySelector(".sidebar").style.display="flex";
  document.querySelector(".burger").style.display="";
  document.getElementById("mainContent").style.marginLeft="";
  await lxChargerPanneau();bootRoute();
}
// 2026-10-31 : messages de connexion en français (plus d'erreur Supabase brute en anglais)
// 29/12/2026 : messages de panne en français. Les messages bruts de la base, du réseau ou de Stripe (en anglais) sont remplacés par une phrase claire
// à l'AFFICHAGE seulement (fenêtres d'alerte, bandeaux, encarts d'erreur) ; le message d'origine reste dans la console et dans les tests du code.
var LX_PANNES=[
  [/canceling statement due to statement timeout/gi,"la base a mis trop de temps à répondre, réessayez dans un instant"],
  [/(?:TypeError: )?Failed to fetch|NetworkError when attempting to fetch resource\.?|Load failed|Network request failed/gi,"connexion impossible, vérifiez votre accès à internet"],
  [/JWT expired|invalid JWT|jwt malformed|JWSError[^)]*/gi,"votre session a expiré, reconnectez-vous"],
  [/permission denied for \w+ [\w."]+|new row violates row-level security policy(?: for table "[^"]*")?|insufficient[_ ]privilege/gi,"action non autorisée avec ce compte"],
  [/duplicate key value violates unique constraint "[^"]*"/gi,"cet élément existe déjà"],
  [/(?:insert or )?update or delete on table "[^"]*" violates foreign key constraint "[^"]*"(?: on table "[^"]*")?|insert or update on table "[^"]*" violates foreign key constraint "[^"]*"/gi,"cet élément est lié à d’autres données"],
  [/null value in column "[^"]*"(?: of relation "[^"]*")? violates not-null constraint/gi,"une information obligatoire manque"],
  [/new row for relation "[^"]*" violates check constraint "[^"]*"/gi,"une valeur saisie n’est pas acceptée"],
  [/invalid input syntax for type [\w ]+: "[^"]*"/gi,"une valeur saisie n’a pas le bon format"],
  [/value too long for type [\w ]+(?:\(\d+\))?/gi,"un texte saisi est trop long"],
  [/Could not find the function \S+(?:\([^)]*\))? in the schema cache|function [\w.]+\([^)]*\) does not exist|relation "[^"]*" does not exist|column "?[\w.]+"? does not exist/gi,"fonction momentanément indisponible"],
  [/JSON object requested, multiple \(or no\) rows returned|Cannot coerce the result to a single JSON object/gi,"élément introuvable"],
  [/(?:email )?rate limit exceeded|Too Many Requests/gi,"trop de demandes, patientez un instant"],
  [/Internal Server Error|Bad Gateway|Service Unavailable|Gateway Time-?out|upstream request timeout/gi,"le service ne répond pas pour le moment"],
  [/The operation was aborted\.?|signal is aborted without reason|The user aborted a request\.?|timeout exceeded|request timed out|timed out/gi,"pas de réponse à temps"],
  [/No such (?:customer|subscription|invoice|payment_intent|price|coupon)(?::? '?[\w]+'?)?/gi,"élément introuvable chez Stripe"],
  [/Object not found/gi,"fichier introuvable"],[/\b(?:resource|record|row) not found\b/gi,"élément introuvable"],
  [/User not found/gi,"compte introuvable"],[/User already registered/gi,"ce compte existe déjà"],
  [/Password should be at least (\d+) characters\.?/gi,"le mot de passe doit compter au moins $1 caractères"],
  [/New password should be different from the old password\.?/gi,"le nouveau mot de passe doit être différent de l’ancien"],
  [/Invalid TOTP code entered/gi,"code incorrect"],[/Invalid login credentials/gi,"e-mail ou mot de passe incorrect"],
  [/\bUnauthorized\b|\bForbidden\b/g,"accès refusé"],[/\bNot Found\b/g,"introuvable"]
];
function lxPanne(t){
  t=String(t==null?"":t); if(!t) return t; var brut=t;
  LX_PANNES.forEach(function(x){ t=t.replace(x[0],x[1]); });
  // reste en anglais non reconnu : phrase générale, le détail d'origine est gardé entre parenthèses pour pouvoir le transmettre
  var i=t.lastIndexOf(" : "), tete=i>=0?t.slice(0,i+3):"", queue=i>=0?t.slice(i+3):t;
  if(!/[àâçéèêëîïôûùœ’]/i.test(queue)&&/\b(?:the|is not|are not|does not|do not|cannot|can not|could not|failed|invalid|unexpected|violates|undefined|must be|not allowed|missing|required|error)\b/i.test(queue))
    t=tete+(tete?"erreur inattendue":"Une erreur inattendue est survenue")+" (détail technique : "+queue.replace(/\s+/g," ").slice(0,160)+")";
  if(t!==brut){ try{ console.warn("[panne]",brut); }catch(_e){} if(!tete&&t===t.toLowerCase()) t=t.charAt(0).toUpperCase()+t.slice(1); else if(i<0) t=t.charAt(0).toUpperCase()+t.slice(1); }
  return t;
}
function lxErreurConnexion(e){
  var m=String((e&&e.message)||e||""), st=Number(e&&e.status)||0;
  if(/invalid login credentials|invalid_credentials|invalid email or password/i.test(m)) return "E-mail ou mot de passe incorrect.";
  if(/email not confirmed/i.test(m)) return "Adresse e-mail pas encore confirmée.";
  if(st===429||/rate limit|too many/i.test(m)) return "Trop de tentatives : patientez quelques minutes avant de réessayer.";
  if(/fetch|network|failed to fetch|load failed/i.test(m)) return "Connexion impossible : vérifiez votre accès à internet, puis réessayez.";
  if(/user.*(banned|disabled)/i.test(m)) return "Ce compte est désactivé.";
  return "Connexion impossible. Réessayez dans un instant.";
}
function showErr(m){var e=document.getElementById("loginErr");if(e){e.style.display="block";e.textContent=lxPanne(m);}}
// 26/12/2026 (revue, n° 12) : sortie complète : fiche et fenêtres fermées, mémoire vidée, page rechargée. Aucune donnée d'un
// établissement ne reste à l'écran ni en mémoire. Le message est affiché sur l'écran de connexion après le rechargement.
function lxSortie(message){
  _online=false; _uid=null; SALONS=[]; INSCRIPTIONS=[]; DEMANDES=[]; MIGRATIONS=[]; window.CHAT_CONVS=[]; CHAT_MSGS=[]; CHAT_NOTES=[]; window._TDB=null; window._TDBs=null; window._TDBc={}; window._LOGOS={}; window._lxReglagesModifie=false; chatDirectFermer();
  try{ localStorage.removeItem("lx_admin_derniere_act"); localStorage.removeItem("sb-luxyra-admin-auth"); }catch(_e){}
  try{ closeDetail(true); closeMod(); document.getElementById("detailPanel").innerHTML=""; }catch(_e){}
  try{ document.querySelectorAll('body > div').forEach(function(d){ if(d.id==="mainContent"||d.id==="detailOverlay"||d.classList.contains("sidebar")) return; if(getComputedStyle(d).position==="fixed") d.remove(); }); }catch(_e){}
  showLogin(); if(message) showErr(message);
  try{ if(message) sessionStorage.setItem("lx_admin_sortie", String(message)); }catch(_e){} // relu par showLogin après le rechargement
  location.reload();
}
async function doAdminLogout(message){ try{ await _sb.auth.signOut({scope:"local"}); }catch(_e){} // 31/10 : ce navigateur seulement (« tous les appareils » = bouton dédié)
  lxSortie(message); }
// 2026-10-31 (audit sécurité M2) : « Se déconnecter de tous les appareils » (révoque toutes les sessions admin, y compris
// d'anciennes sessions restées sur un autre navigateur) + déconnexion automatique après 30 min sans activité.
async function doAdminLogoutPartout(){
  if(!(await lxConfirm("Se déconnecter de TOUS les appareils (ordinateurs, téléphones) ? Il faudra se reconnecter partout avec le code."))) return;
  try{ await lxJournal("DECONNEXION_TOUS_APPAREILS",{details:"demande de fermeture de toutes les sessions admin"}); }catch(_e){}
  // 26/12/2026 (revue, n° 11) : la bibliothèque renvoie l'erreur au lieu de la lever ; le succès n'est annoncé que s'il est confirmé
  for(;;){
    var err=null; try{ var ro=await _sb.auth.signOut({scope:"global"}); err=ro&&ro.error; }catch(e){ err=e; }
    if(!err) break;
    if(!(await lxConfirm("La déconnexion n’a pas abouti : les autres appareils sont toujours connectés.\n\n"+lxErreurConnexion(err)+"\n\nRéessayer ?",{titre:"Appareils toujours connectés",ok:"Réessayer",danger:true}))) return;
  }
  lxSortie("Déconnecté de tous les appareils.");
}
(function(){
  var DELAI=30*60*1000, derniere=Date.now(), _ecrit=0;
  function act(){ derniere=Date.now(); if(_online && derniere-_ecrit>15000){ _ecrit=derniere; try{ localStorage.setItem("lx_admin_derniere_act", String(derniere)); }catch(_e){} } }
  ["mousemove","mousedown","keydown","touchstart","scroll","wheel"].forEach(function(ev){ try{ window.addEventListener(ev,act,{passive:true,capture:true}); }catch(_e){} });
  document.addEventListener("visibilitychange",function(){ if(document.visibilityState==="visible") verif(); });
  async function verif(){ try{ var _ls=0; try{ _ls=Number(localStorage.getItem("lx_admin_derniere_act"))||0; }catch(_e){} if(_ls>derniere) derniere=_ls; // activité d'un autre onglet
    if(_online && Date.now()-derniere>DELAI){ await doAdminLogout("Déconnexion automatique après 30 minutes sans activité."); } }catch(_e){} }
  setInterval(verif,60*1000);
  // 2026-10-31 audit final F5 : durée maximale de session (12 h) contrôlée par le serveur ; prévenir 10 min avant, puis fermer
  var _prev12=false;
  async function verif12(){ try{ if(!_online||!_sb) return; var r=await _sb.rpc("admin_session_restante"); var d=r&&r.data; if(!d) return;
    var sec=Number(d.secondes);
    if(sec<=0){ await doAdminLogout("Votre session de 12 heures est terminée : reconnectez-vous (mot de passe et code)."); return; }
    if(sec>600) _prev12=false; // 2026-10-31 : réarmé après reconnexion
    if(sec<=600 && !_prev12){ _prev12=true; try{ toast("Votre session se termine dans "+Math.max(1,Math.round(sec/60))+" min (durée maximale 12 h) : enregistrez ce que vous faites."); }catch(_e){} }
  }catch(_e){} }
  setInterval(verif12,5*60*1000);
  document.addEventListener("visibilitychange",function(){ if(document.visibilityState==="visible") verif12(); });
})();
// 2026-10-31 (audit sécurité M3) : connexion réussie (mot de passe + double authentification) -> journal + alerte
async function lxSignalerConnexionAdmin(){
  try{ var s=await _sb.auth.getSession(); var t=s&&s.data&&s.data.session&&s.data.session.access_token; if(!t) return;
    await fetch("/api/admin/connexion",{method:"POST",headers:{"Authorization":"Bearer "+t,"Content-Type":"application/json"},body:"{}"}); }catch(_e){}
}

// ===== LOAD =====
var LX_COL_SALONS="id,nom,ville,email,tel,siret,siren,tva_intra,gerant_nom,gerant_prenom,adresse,cp,forme_juridique,verification_status,documents_kbis,documents_id,documents_id_verso,documents_id_supprime_le,documents_kbis_supprime_le,documents_locked,verified_at,notes_admin,user_id,stripe_customer_id,stripe_subscription_id,mode_caisse,stripe_connect_id,stripe_connect_status,plan,status,metier,metiers_autres,mode_activite,zone_deplacement_km,taux_tva,subdomain,code_parrainage,parrain_id,created_at,last_login,updated_at,trial_end,sms_credits,sms_last_reset,sms_monthly_free,welcome_sms_bonus_given,is_free,free_until,custom_price_amount,is_founder,cancelled_at,past_due_since,ferme_le,ferme_motif,ferme_par,contrat_signature,contrat_accepted_at,conditions_particulieres,contrat_historique,cfg_metier:config_json->>metier,cfg_mediateur:config_json->>mediateur,cfg_siret_controle:config_json->siret_controle";
window._LOGOS={};
function lxLogoSur(v){ return /^(data:image\/(png|jpe?g|webp|gif);base64,|https:\/\/)/i.test(String(v||""))?String(v):""; }
// Logos : lus après l'affichage, par paquets de 20, une seule fois par établissement et par session
async function lxLogosLire(){
  if(window._logosEnCours) return; window._logosEnCours=true;
  try{
    var ids=SALONS.filter(function(s){ return !(s.id in window._LOGOS); }).map(function(s){ return s.id; }), neuf=false;
    for(var i=0;i<ids.length;i+=20){
      var lot=ids.slice(i,i+20), r=await _sb.from("salons").select("id,logo").in("id",lot); if(r.error) return;
      lot.forEach(function(id){ window._LOGOS[id]=null; }); (r.data||[]).forEach(function(x){ window._LOGOS[x.id]=x.logo||null; if(x.logo) neuf=true; });
    }
    if(neuf){ SALONS.forEach(function(s){ s.logo=lxLogoSur(window._LOGOS[s.id]); }); if(window._currentTab==="salons"&&window._currentSub==="liste") asRafraichir(); }
  }catch(e){} finally{ window._logosEnCours=false; }
}
async function loadData(){
  if(!_sb||!_online)return;
  try{
    // 2026-10-14 : lecture par pages de 1000 (la base plafonne une réponse à 1000 lignes)
    // 28/12/2026 (lot 2, n° 32) : seulement les colonnes affichées ; logos lus à part (une fois), réglages jamais lus en entier.
    // Une colonne absente de la base -> ancienne lecture complète (le panneau reste utilisable).
    var lire=function(cols){ return saToutLire(function(a,b){ return _sb.from("salons").select(cols).order("created_at",{ascending:true}).order("id").range(a,b); }); };
    var pcat=lxLireBorne(_sb.rpc("admin_salons_categories")).catch(function(e){ return {error:e}; }), pcpt=lxLireBorne(_sb.rpc("admin_salons_compteurs")).catch(function(e){ return {error:e}; }), pcab=lxLireBorne(_sb.rpc("admin_cartes_abo_stats",{p_salon:null})).catch(function(){ return null; });
    var r=await lire(LX_COL_SALONS); if(r.error&&r.error.code!=="57014"&&!/fetch|network|jwt|timeout|à temps/i.test(String(r.error.message||""))) r=await lire("*");
    if(r.error) r.data=null; // lecture partielle : la liste précédente est gardée plutôt qu'une liste coupée
    window._LECT.salons=!(r.data&&!r.error); window._SALONS_OK=!!(r.data&&!r.error); // 26/12/2026 : la liste a été lue en entier (sert au tableau de bord)
    if(r.data){
      SALONS=r.data.map(function(s,i){
        var cfg={};try{cfg=(s.config_json&&typeof s.config_json==="object")?s.config_json:JSON.parse(s.config_json||"{}");}catch(e){}
        if(!cfg||typeof cfg!=="object") cfg={};
        if(s.cfg_metier!=null) cfg.metier=s.cfg_metier; if(s.cfg_mediateur!=null) cfg.mediateur=s.cfg_mediateur; if(s.cfg_siret_controle!=null) cfg.siret_controle=s.cfg_siret_controle;
        if("logo" in s) window._LOGOS[s.id]=s.logo;
        return{id:s.id,nom:s.nom||"Sans nom",ville:s.ville||"",email:s.email||"",tel:s.tel||"",
          siret:s.siret||"",siren:s.siren||"",tva:s.tva_intra||"",
          gerantNom:s.gerant_nom||"",gerantPrenom:s.gerant_prenom||"",
          adresse:s.adresse||"",cp:s.cp||"",formeJur:s.forme_juridique||"",
          verif:s.verification_status||"pending",
          docKbis:s.documents_kbis||"",docId:s.documents_id||"",docIdVerso:s.documents_id_verso||"",docIdSupprimeLe:s.documents_id_supprime_le||"",docKbisSupprimeLe:s.documents_kbis_supprime_le||"",
          documents_locked:!!s.documents_locked,
          verifiedAt:s.verified_at,notesAdmin:s.notes_admin||"",
          userId:s.user_id||"",
          stripeCust:s.stripe_customer_id||"",stripeSub:s.stripe_subscription_id||"",modeCaisse:s.mode_caisse||"",
          connectId:s.stripe_connect_id||"",connectStatus:s.stripe_connect_status||"not_started",
          plan:s.plan||"essential",status:s.status||"active",metier:cfg.metier||s.metier||"coiffure",metiersAutres:Array.isArray(s.metiers_autres)?s.metiers_autres:[],modeActivite:s.mode_activite||"salon",zoneKm:s.zone_deplacement_km,tauxTva:s.taux_tva,
          subdomain:s.subdomain||"",clients:0,collabs:0,ca:0,
          codeParr:s.code_parrainage||"", parrainId:s.parrain_id||null,
          siretAlerte:(cfg.siret_controle&&cfg.siret_controle.coherent===false)?String(cfg.siret_controle.detail||"SIRET à vérifier"):(!s.siret?"SIRET manquant (en cours d'immatriculation)":""),
          created:s.created_at,lastLogin:s.last_login||s.updated_at,
          trialEnd:s.trial_end,color:colors[i%colors.length],logo:lxLogoSur(window._LOGOS[s.id]),
          smsCredits:s.sms_credits||0,smsLastReset:s.sms_last_reset,smsMonthlyFree:s.sms_monthly_free||30,welcomeSmsBonusGiven:s.welcome_sms_bonus_given===true,
          isFree:s.is_free||false,freeUntil:s.free_until,customPrice:s.custom_price_amount,
          created_at:s.created_at,is_free:s.is_free||false,isFounder:s.is_founder===true,cancelledAt:s.cancelled_at,pastDueSince:s.past_due_since||null,fermeLe:s.ferme_le||null,fermeMotif:s.ferme_motif||"",fermePar:s.ferme_par||"",
          contratSignature:s.contrat_signature||"",contratAcceptedAt:s.contrat_accepted_at||"",
          mediateur:String(cfg.mediateur||"").trim(), // 03/11/2026 (audit D I6) : médiateur de la consommation (obligatoire pour vendre aux particuliers)
          conditionsParticulieres:s.conditions_particulieres||"",contratHistorique:Array.isArray(s.contrat_historique)?s.contrat_historique:[]}; // 03/11/2026 : signature du contrat dans l'appli
      });
      // 2026-10-31 (lot A, F5) : catégorie (payant / offert / essai / test / résilié / fermé) calculée PAR LE SERVEUR ; repli local si indisponible
      try{ var rcat=await pcat; if(rcat&&!rcat.error&&rcat.data){ var mcat={}; rcat.data.forEach(function(x){ mcat[x.id]=x.categorie; }); SALONS.forEach(function(sx){ if(mcat[sx.id]) sx.categorieServeur=mcat[sx.id]; }); } }catch(eCat){}
      // 2026-10-15 : compteurs clients / collaborateurs de TOUS les salons en UNE requête (RPC admin_salons_compteurs)
      // au lieu de 2 requêtes par salon. Repli : admin_salon_health (une requête aussi).
      try{
        var rc=await pcpt, mc={};
        if(rc.error){ rc=await lxLireBorne(_sb.rpc("admin_salon_health")); (rc.data||[]).forEach(function(x){ mc[x.salon_id]={c:x.clients,k:x.collaborateurs}; }); }
        else (rc.data||[]).forEach(function(x){ mc[x.salon_id]={c:x.clients,k:x.collaborateurs}; });
        SALONS.forEach(function(sx){ var v=mc[sx.id]; if(v){ sx.clients=Number(v.c)||0; sx.collabs=Number(v.k)||0; } });
      }catch(eC){ console.warn("[compteurs salons]",eC&&eC.message); }
    }
    if(typeof lxMenuRendu==="function") lxMenuRendu();
    lxLogosLire();
    // Load cartes abo global stats
    try{
      // 03/11 (audit RGPD panel I1) : statistiques agrégées par la base, sans lecture directe des cartes des clients
      var cac=await pcab; var cd=(cac&&cac.data)||{};
      window.ADMIN_CARTES_STATS={total:Number(cd.total)||0,eco:Number(cd.eco)||0,ca:Number(cd.ca)||0};
    }catch(e){window.ADMIN_CARTES_STATS={total:0,eco:0,ca:0};}
    if(window._listesT) lxTdbPerime(); // 26/12/2026 (revue, n° 22) : après une action
  }catch(e){console.error(e);}
}

async function loadDemandes(){
  if(!_sb||!_online)return;
  try{
    var r=await lxLireBorne(_sb.from("demandes_essai").select("*").order("created_at",{ascending:false}));
    window._LECT.demandes=!!r.error; if(r.data)DEMANDES=r.data;
    var b=document.getElementById("badgeDemandes");
    var n=DEMANDES.filter(function(d){return d.status==="new";}).length;
    if(b)b.textContent=n>0?n:"";
  }catch(e){}
}

async function loadInscriptions(){
  if(!_sb||!_online)return;
  try{
    var r=await lxLireBorne(_sb.from("inscriptions_log").select("*").order("created_at",{ascending:false}));
    window._LECT.inscriptions=!!r.error; if(r.data)INSCRIPTIONS=r.data;
    var b=document.getElementById("badgeInscrip");
    // Show badge for inscriptions in last 7 days
    var recent=INSCRIPTIONS.filter(function(i){return(new Date()-new Date(i.created_at))<7*86400000;}).length;
    if(b)b.textContent=recent>0?recent:"";
  }catch(e){console.log("inscriptions_log not found:",e);}
}

async function loadMigrations(){
  if(!_sb||!_online)return;
  try{
    var r=await lxLireBorne(_sb.from("migration_requests").select("*").order("created_at",{ascending:false}));
    window._LECT.migrations=!!r.error; if(r.data)MIGRATIONS=r.data;
    var b=document.getElementById("badgeMigrations");
    // Badge : nombre de demandes "new" + "contacted" + "in_progress" (= demandes actives)
    var active=MIGRATIONS.filter(function(m){return m.status==="new"||m.status==="contacted"||m.status==="in_progress";}).length;
    if(b)b.textContent=active>0?active:"";
  }catch(e){console.log("migration_requests not found:",e);}
}

// ===== NAV (2026-10-15 : 7 rubriques, audit docs/admin-audit-1015.md) =====
// Clés internes (URL ?tab=&sub=) : la rubrique « Support » garde la clé historique « communication »
// (le chat — CHAT_*, rChat… — teste _currentTab==='communication' && _currentSub==='chat' ; il n'est pas modifié ici).
// La rubrique « Communication » (SMS, e-mails) a la clé « diffusion ».
var LX_MENU=[
  {id:'tableau',icon:'jour',label:'Aujourd’hui',subs:[]},
  {id:'audience',icon:'audience',label:'Audience & clients',subs:[]},
  {id:'salons',icon:'maison',label:'Établissements',subs:[
    {id:'liste',label:'Liste & fiches'},{id:'inscriptions',label:'Inscriptions',badge:'inscriptions'},
    {id:'demandes',label:'Demandes d’essai',badge:'demandes'},{id:'migrations',label:'Migrations',badge:'migrations'},
    {id:'fermetures',label:'Fermetures & archives'}]},
  {id:'revenus',icon:'euro',label:'Revenus & abonnements',subs:[
    {id:'mrr',label:'Revenu mensuel & historique'},{id:'stripe',label:'Stripe'},{id:'impayes',label:'Essais & impayés',badge:'impayes',badge2:'essais'},
    {id:'bons',label:'Bons cadeaux'},{id:'parrainage',label:'Parrainage'},{id:'sms',label:'Revenus SMS'},{id:'urssaf',label:'Déclaration URSSAF'}]},
  {id:'communication',icon:'bulle',label:'Support',subs:[
    {id:'chat',label:'Boîte de réception',badge:'chat'},{id:'bot',label:'Base de l’assistant'}]},
  {id:'diffusion',icon:'mega',label:'Communication',subs:[
    {id:'sms',label:'SMS (Brevo)'},{id:'email',label:'Modèles & relances e-mail'},{id:'emailstats',label:'Statistiques d’envoi'},{id:'desinscriptions',label:'Désinscriptions'}]},
  {id:'qualite',icon:'bouclier',label:'Qualité & conformité',subs:[
    {id:'areparer',label:'À réparer',badge:'areparer'},{id:'monitoring',label:'Surveillance technique',avance:true},{id:'nf525',label:'NF525 & attestations'},
    {id:'clotures',label:'Clôtures Z'},{id:'sauvegardes',label:'Sauvegardes & tâches de nuit'},{id:'rgpd',label:'RGPD & purges'},
    {id:'journal',label:'Journal des actions'},{id:'claude',label:'Demandes à Claude',badge:'claude'}]},
  {id:'croissance',icon:'barres',label:'Croissance & réglages',subs:[
    {id:'annuaire',label:'Annuaire & référencement'},{id:'analytics',label:'Chiffres clés'},{id:'cohortes',label:'Cohortes'},
    {id:'reglages',label:'Réglages & notifications'},{id:'legal',label:'Légal'},{id:'systeme',label:'Système & intégrations',avance:true},{id:'liens',label:'Liens externes'}]}
];
// 2026-10-31 (I10) : pages techniques visibles dans le menu seulement en « mode avancé » (toujours accessibles
// par la recherche Ctrl+K, les alertes et les liens directs).
function lxModeAvance(){ try{ return localStorage.getItem('lx_mode_avance')==='1'; }catch(e){ return false; } }
function lxModeAvanceBasculer(){ try{ localStorage.setItem('lx_mode_avance', lxModeAvance()?'0':'1'); }catch(e){} toast(lxModeAvance()?'Mode avancé activé : pages techniques visibles.':'Mode avancé désactivé.'); lxMenuRendu(); if(typeof render==='function') render(); }
// 28/12/2026 : affichage sombre (par défaut) ou clair, mémorisé sur cet appareil ; posé avant le premier affichage par admin-affichage.js
function lxAffichageClair(){ return document.documentElement.getAttribute('data-affichage')==='clair'; }
function lxAffichageBasculer(){ if(typeof window.lxAffichagePoser!=='function'){ if(typeof toast==='function') toast('Le changement d’affichage est indisponible pour le moment. Rechargez la page.'); return; } window.lxAffichagePoser(lxAffichageClair()?'sombre':'clair', true); lxMenuRendu(); }
window.addEventListener('storage', function(e){ if(e.key!=='lx_admin_affichage'||!_online||typeof window.lxAffichagePoser!=='function') return; window.lxAffichagePoser(e.newValue, false); lxMenuRendu(); }); // même choix dans les autres fenêtres ouvertes
function lxSubsVisibles(sec, sub){ var av=lxModeAvance(); return sec.subs.filter(function(x){ return !x.avance || av || x.id===sub; }); }
var DEFAULT_SUB={tableau:null,audience:null,salons:'liste',revenus:'mrr',communication:'chat',diffusion:'sms',qualite:'areparer',croissance:'reglages'};
// Anciennes adresses (favoris, raccourcis enregistrés, liens des notifications push) -> nouvelles pages
var LEGACY_NAV={
  'cockpit':['tableau',null],'dashboard':['tableau',null],'alerts':['tableau',null],
  'inscriptions':['salons','inscriptions'],'demandes':['salons','demandes'],
  'finances':['revenus','mrr'],'revenue':['revenus','mrr'],'nf525':['qualite','nf525'],'sms':['diffusion','sms'],
  'systeme':['croissance','systeme'],'settings':['croissance','reglages'],'monitoring':['qualite','monitoring'],'claude':['qualite','claude'],
  'stripe':['revenus','stripe'],
  'salons/annuaire':['croissance','annuaire'],
  'finance':['revenus','mrr'],'finance/revenus':['revenus','mrr'],'finance/stripe':['revenus','stripe'],'finance/clotures':['qualite','clotures'],'finance/nf525':['qualite','nf525'],
  'communication/sms':['diffusion','sms'],'communication/email':['diffusion','email'],
  'analytics':['croissance','analytics'],'analytics/kpis':['croissance','analytics'],'analytics/cohorts':['croissance','cohortes'],'analytics/funnel':['audience',null],'croissance/funnel':['audience',null], /* 26/12/2026 (revue, n° 20) : un seul entonnoir, mesuré, dans Audience */
  'parametres':['croissance','reglages'],'parametres/admin':['croissance','reglages'],'parametres/legal':['croissance','legal'],'parametres/system':['croissance','systeme']
};
function lxNavResoudre(tab, sub){
  tab=String(tab||'tableau'); sub=(sub===undefined||sub===null||sub==='')?null:String(sub);
  var m=LEGACY_NAV[tab+'/'+sub]||(sub===null?LEGACY_NAV[tab]:null)||(!LX_MENU.some(function(x){return x.id===tab;})?LEGACY_NAV[tab]:null);
  if(m){ tab=m[0]; sub=(m[1]!==null&&m[1]!==undefined)?m[1]:sub; }
  var sec=LX_MENU.find(function(x){return x.id===tab;});
  if(!sec){ tab='tableau'; sec=LX_MENU[0]; sub=null; }
  if(sec.subs.length){ if(!sec.subs.some(function(x){return x.id===sub;})) sub=DEFAULT_SUB[tab]; } else sub=null;
  return [tab, sub];
}
// 2026-10-31 (lot A, E8) : garde « modifications non enregistrées » sur Réglages
window._lxReglagesModifie=false;
document.addEventListener('input',function(e){ var t=e.target; if(!(t&&t.id&&t.id.indexOf('ac_')===0&&t.closest&&t.closest('#appConfigEditBox'))) return; /* lot B : seulement les vrais champs de réglage, et seulement s'ils diffèrent de la valeur chargée */ window._lxReglagesModifie=Array.prototype.some.call(document.querySelectorAll('#appConfigEditBox [id^="ac_"]'),function(x){ return x.type==='checkbox'?x.checked!==x.defaultChecked:x.value!==x.defaultValue; }); },true);
window.addEventListener('beforeunload',function(e){ if(window._lxReglagesModifie){ e.preventDefault(); e.returnValue=''; } });
function nav(tab, sub, _fromPop){
  if(window._lxReglagesModifie && !(tab==='croissance'&&(sub||'reglages')==='reglages')){
    lxConfirm("Des réglages modifiés n'ont pas été enregistrés.\n\nQuitter la page sans enregistrer ?",{titre:"Modifications non enregistrées",ok:"Quitter sans enregistrer",danger:true}).then(function(ok){ if(ok){ window._lxReglagesModifie=false; nav(tab,sub,_fromPop); } else if(_fromPop){ try{ history.pushState({tab:'croissance',sub:'reglages'},'','?tab=croissance&sub=reglages'); }catch(e){} } });
    return;
  }
  var r=lxNavResoudre(tab, sub); tab=r[0]; sub=r[1];
  window._currentTab=tab; window._currentSub=sub; curPage=sub||tab;
  if(!_fromPop){
    try{ history.pushState({tab:tab,sub:sub}, '', '?tab='+encodeURIComponent(tab)+(sub?'&sub='+encodeURIComponent(sub):'')); }catch(e){}
  }
  if(window.innerWidth<=900){ lxSidebarEtat(false); }
  // 01/11 (audit B2/I9) : changer de page ferme la fiche et les fenêtres, et remonte en haut
  try{ if(document.getElementById("detailOverlay").classList.contains("open")) closeDetail(true); closeMod(); }catch(_){}
  render();
  try{ window.scrollTo(0,0); var _mc=document.getElementById("mainContent"); if(_mc) _mc.scrollTop=0; }catch(_){}
}
window.addEventListener('popstate', function(e){
  // 01/11 (audit B2) : bouton « retour » d'Android = fermer la fiche ouverte (et rien d'autre)
  if(window._lxSkipPop){ window._lxSkipPop=false; return; }
  var _ov=document.getElementById("detailOverlay");
  if(_ov && _ov.classList.contains("open")){ closeDetail(true); return; }
  var s=e.state||{};
  var p=new URLSearchParams(location.search);
  nav(s.tab||p.get('tab')||'tableau', s.sub||p.get('sub')||null, true);
});
function bootRoute(){
  setTimeout(function(){ try{ lxPushAutoRepare(); }catch(_){} }, 2500); // 31/10 : abonnement push de cet appareil recréé s'il a expiré
  var r=lxPageDepart();
  nav(r[0], r[1], true);
  try{history.replaceState({tab:r[0],sub:r[1]}, '', '?tab='+encodeURIComponent(r[0])+(r[1]?'&sub='+encodeURIComponent(r[1]):''));}catch(e){}
}
// Page demandée par l'adresse
function lxPageDepart(){
  var p=new URLSearchParams(location.search);
  var t=p.get('tab'), s=p.get('sub')||null;
  // anciens liens des notifications : /admin.html#stripe, #sms
  if(!t && location.hash){ var hsh=location.hash.slice(1).toLowerCase(); if(LEGACY_NAV[hsh]){ t=LEGACY_NAV[hsh][0]; s=LEGACY_NAV[hsh][1]; } }
  return lxNavResoudre(t||'tableau', s);
}
// Pastilles : valeurs CALCULÉES à partir des données chargées (plus d'identifiants absents du menu)
function lxBadges(){
  var D=DEMANDES||[], M=MIGRATIONS||[], I=INSCRIPTIONS||[], now=Date.now();
  var tdb=window._TDB||null;
  // 2026-10-31 : même règle « compte test » que le serveur pour les essais (nom Démo ou offre gratuite ; un essai est toujours en caisse test)
  var essais7=(SALONS||[]).filter(function(s){ if(s.status!=='trial'||!s.trialEnd||s.fermeLe||lxEstTestEssai(s)) return false; var d=(new Date(s.trialEnd)-now)/864e5; return d>=0&&d<7; }).length;
  var impayes=(SALONS||[]).filter(function(s){ return s.status==='past_due'&&!s.fermeLe; }).length;
  var arG=(window._lxAR&&window._lxAR.items)?window._lxAR.items.filter(function(x){return x.niveau==='grave';}).length:(tdb&&tdb.a_reparer?Number(tdb.a_reparer.graves)||0:0);
  var alertes=tdb&&tdb.alertes?tdb.alertes.filter(function(a){return a.niveau!=='info';}).length:0;
  return {
    tableau:alertes,
    salons:(SALONS||[]).filter(function(x){return !x.fermeLe;}).length,
    inscriptions:I.filter(function(i){return (now-new Date(i.created_at))<7*864e5;}).length,
    demandes:D.filter(function(d){return d.status==='new';}).length,
    migrations:M.filter(function(m){return m.status==='new'||m.status==='contacted'||m.status==='in_progress';}).length,
    impayes:impayes,
    essais:essais7,
    chat:window.ADMIN_UNREAD_CHAT||0,
    areparer:arG,
    claude:window._lxCdNb||0
  };
}
// identifiants historiques conservés (les chargeurs existants les mettent à jour directement)
var LX_BADGE_IDS={tableau:'badgeAlerts',salons:'badgeSalons',inscriptions:'badgeInscrip',demandes:'badgeDemandes',migrations:'badgeMigrations',chat:'badgeChat',claude:'badgeClaude',areparer:'badgeMonitoring',impayes:'badgeImpayes'};
function lxMenuRendu(){
  var el=document.getElementById('sbNav'); if(!el) return;
  var B=lxBadges(), tab=window._currentTab||'tableau', sub=window._currentSub||null;
  var bdg=function(k,cls){ // cls : classe de couleur de la pastille
     var v=B[k]||0; return '<span class="sb-badge'+(cls?' '+cls:'')+'"'+(LX_BADGE_IDS[k]?' id="'+LX_BADGE_IDS[k]+'"':'')+'>'+(v>0?saEsc(v):'')+'</span>'; };
  // 28/12/2026 (disposition C) : outils sur la première ligne de la bande, rubriques sur la seconde, sous-pages de la rubrique ouverte dans la colonne de gauche
  var bande=document.getElementById('lxSidebar'), foc=document.activeElement, focA=foc&&bande&&bande.contains(foc)?foc.getAttribute('data-lx-click'):null, h='', avecSubs=false;
  LX_MENU.forEach(function(sec){
    var act=(sec.id===tab);
    var badgeSec='';
    if(sec.id==='tableau') badgeSec=bdg('tableau');
    else if(sec.id==='salons') badgeSec='<span class="sb-badge n" id="badgeSalons">'+(B.salons||'')+'</span>';
    else if(sec.id==='communication') badgeSec=act?'':bdg('chat');
    else if(sec.id==='qualite') badgeSec=act?'':((B.areparer?'<span class="sb-badge">'+saEsc(B.areparer)+'</span>':'')+bdg('claude','n'));
    else if(sec.id==='revenus') badgeSec=act?'':((B.impayes?'<span class="sb-badge" title="Impayés">'+saEsc(B.impayes)+'</span>':'')+(B.essais?'<span class="sb-badge o" title="Essais qui finissent sous 7 jours">'+saEsc(B.essais)+'</span>':''));
    h+='<button type="button" class="sb-item'+(act?' active':'')+'"'+(act?' aria-current="page"':'')+' data-tab="'+sec.id+'" data-lx-click="nav(\''+saJs(sec.id)+'\')">'+lxIc(sec.icon)+'<span>'+saEsc(sec.label)+'</span>'+badgeSec+'</button>';
    if(act && sec.subs.length){
      avecSubs=true; h+='<div class="sb-subs" role="group" aria-label="Pages de la rubrique '+saEsc(sec.label)+'"><b class="sb-subs-t" aria-hidden="true">'+saEsc(sec.label)+'</b>';
      lxSubsVisibles(sec, sub).forEach(function(x){
        h+='<button type="button" class="sb-sub'+(x.id===sub?' active':'')+'"'+(x.id===sub?' aria-current="page"':'')+' data-lx-click="nav(\''+saJs(sec.id)+'\',\''+saJs(x.id)+'\')">'+'<span>'+saEsc(x.label)+'</span>'+(x.badge?bdg(x.badge):'')+(x.badge2&&(B[x.badge2]||0)>0?bdg(x.badge2,'o'):'')+'</button>';
      });
      h+='</div>';
    }
  });
  var o='<button type="button" class="sb-item" data-lx-click="lxRechercheOuvrir()" title="Rechercher (Ctrl+K ou /)">'+lxIc('recherche')+'<span>Rechercher</span><span class="lx-kbd">Ctrl K</span></button>'
    +'<button type="button" class="sb-item" data-lx-click="lxModeAvanceBasculer()" aria-pressed="'+(lxModeAvance()?'true':'false')+'" title="Afficher ou masquer les pages techniques">'+lxIc('reglage')+'<span>Mode avancé : '+(lxModeAvance()?'activé':'désactivé')+'</span></button>';
  o+='<button type="button" class="sb-item" data-lx-click="lxAffichageBasculer()" aria-pressed="'+(lxAffichageClair()?'true':'false')+'" aria-label="Affichage : '+(lxAffichageClair()?'clair, passer en sombre':'sombre, passer en clair')+'" title="Passer en affichage '+(lxAffichageClair()?'sombre':'clair')+'">'+lxIc('affichage')+'<span>Affichage : '+(lxAffichageClair()?'clair':'sombre')+'</span></button>';
  var ot=document.getElementById('sbOutils'); if(ot&&ot.innerHTML!==o) ot.innerHTML=o;
  var col=el.querySelector('.sb-subs'), haut=col?col.scrollTop:0; el.innerHTML=h; lxVersionPied(); if(bande) bande.classList.toggle('avec',avecSubs);
  if(focA){ var fb=[].slice.call(bande.querySelectorAll('[data-lx-click]')).filter(function(x){ return x.getAttribute('data-lx-click')===focA; })[0]; if(fb&&document.activeElement!==fb) try{ fb.focus({preventScroll:true}); }catch(_e){} } // la place au clavier est gardée
  try{ col=el.querySelector('.sb-subs'); var a=col&&col.querySelector('.sb-sub.active'); if(a){ col.scrollTop=haut; if(a.offsetTop<col.scrollTop||a.offsetTop+a.offsetHeight>col.scrollTop+col.clientHeight) col.scrollTop=a.offsetTop-col.clientHeight/2; } }catch(e){} // n° 75 : la sous-page ouverte reste visible
}
// Index de la recherche Ctrl+K : toutes les pages du menu (+ mots-clés)
var LX_PAGES_MOTS={'tableau':'accueil cockpit chiffres alertes kpi','audience':'audience visites visiteurs statistiques pages comptes clients recherches villes prospects entonnoir funnel conversion','salons/liste':'salons liste fiche établissement','salons/fermetures':'fermés archives fermeture',
  'revenus/bons':'bons cadeaux cartes cadeaux encours passif e-carte','revenus/mrr':'mrr revenu arr arpu churn historique croissance','revenus/stripe':'stripe abonnements factures remises remboursement','revenus/impayes':'impayés essais fin d essai paiement échoué past due',
  'revenus/parrainage':'parrainage filleul parrain récompense','revenus/sms':'revenus sms packs marge','revenus/urssaf':'urssaf déclaration micro-entreprise chiffre d affaires plafond tva seuil encaissements','communication/chat':'chat support messages non lus','communication/bot':'bot base connaissances kb',
  'diffusion/sms':'sms brevo crédits','diffusion/email':'email modèles relances','diffusion/emailstats':'brevo statistiques e-mails rejets ouvertures','diffusion/desinscriptions':'désinscriptions désabonnement stop sms motifs opt-out',
  'qualite/areparer':'à réparer erreurs problèmes','qualite/monitoring':'monitoring erreurs cron quotas','qualite/nf525':'nf525 attestation conformité caisse','qualite/clotures':'clôtures z',
  'qualite/sauvegardes':'sauvegarde backup github restauration tâches de nuit cron','qualite/rgpd':'rgpd purge suppression 6 ans comptes inactifs export','qualite/journal':'journal admin log audit','qualite/claude':'claude demandes',
  'croissance/annuaire':'annuaire seo signalements','croissance/analytics':'analytics kpis','croissance/cohortes':'cohortes rétention',
  'croissance/reglages':'réglages paramètres constantes notifications push appareils','croissance/legal':'légal cgv mentions','croissance/systeme':'système intégrations santé','croissance/liens':'liens play console search console cloudflare supabase github'};
function lxPagesIndex(){
  var L=[];
  LX_MENU.forEach(function(sec){
    if(!sec.subs.length) L.push({tab:sec.id,sub:null,label:sec.label,chemin:sec.label,mots:LX_PAGES_MOTS[sec.id]||''});
    sec.subs.forEach(function(x){ L.push({tab:sec.id,sub:x.id,label:x.label,chemin:sec.label+' › '+x.label,mots:LX_PAGES_MOTS[sec.id+'/'+x.id]||''}); });
  });
  return L;
}

function render(){
  var r=lxNavResoudre(window._currentTab||'tableau', window._currentSub||null);
  var tab=r[0], sub=r[1]; window._currentTab=tab; window._currentSub=sub;
  var h="";
  var sec=LX_MENU.find(function(x){return x.id===tab;})||LX_MENU[0];
  // Sous-pages en haut de page (utile sur téléphone, le menu étant replié)
  function subBar(){
    if(!sec.subs.length) return '';
    var B=lxBadges();
    var x='<label class="lx-ongsel lx-pages"><span>Page</span><select data-lx-change="lxPageChoisie(this)">';
    lxSubsVisibles(sec, sub).forEach(function(it){
      var n=(it.badge?(B[it.badge]||0):0)+(it.badge2?(B[it.badge2]||0):0);
      x+='<option value="'+saEsc(it.id)+'"'+(sub===it.id?' selected':'')+'>'+saEsc(it.label)+(n>0?' ('+saEsc(n)+')':'')+'</option>';
    });
    return x+'</select></label>';
  }
  if(tab==='tableau'){ h=rTableau(); }
  else if(tab==='audience'){ h=rAudience(); }
  else {
    h=subBar(); var _lxSbLen=h.length;
    if(tab==='salons'){
      if(sub==='inscriptions') h+=rInscriptions();
      else if(sub==='demandes') h+=rDemandes();
      else if(sub==='migrations') h+=rMigrations();
      else if(sub==='fermetures') h+=rFermetures();
      else h+=rSalons();
    }
    else if(tab==='revenus'){
      if(sub==='stripe') h+=rStripe();
      else if(sub==='impayes') h+=rEssaisImpayes();
      else if(sub==='bons') h+=rBonsCadeaux();
      else if(sub==='parrainage') h+=rParrainage();
      else if(sub==='sms') h+=rRevenusSms();
      else if(sub==='urssaf') h+=rUrssaf();
      else h+=rRevenue();
    }
    else if(tab==='communication'){
      if(sub==='bot') h+=rBotKb();
      else { h+=lxChatFiltreBandeau(); h+=rChat(); }
    }
    else if(tab==='diffusion'){
      if(sub==='email') h+=rEmail();
      else if(sub==='emailstats') h+=rEmailStats();
      else if(sub==='desinscriptions') h+=rDesinscriptions();
      else h+=rSMS();
    }
    else if(tab==='qualite'){
      if(sub==='monitoring') h+=rMonitoring();
      else if(sub==='nf525') h+=rNF525();
      else if(sub==='clotures') h+=rClotures();
      else if(sub==='sauvegardes') h+=rSauvegardes();
      else if(sub==='rgpd') h+=rRgpd();
      else if(sub==='journal') h+=rJournal();
      else if(sub==='claude') h+=rClaude();
      else h+=rAReparer();
    }
    else if(tab==='croissance'){
      if(sub==='annuaire') h+=rAnnuaire();
      else if(sub==='analytics') h+=rAnalytics('kpis');
      else if(sub==='cohortes') h+=rAnalytics('cohorts');
      else if(sub==='legal') h+=rLegalPage();
      else if(sub==='systeme') h+=rSystemPage();
      else if(sub==='liens') h+=rLiens();
      else h+=rSettings();
    }
  }
  // 2026-10-31 (lot A, E3) : le titre de chaque page = son libellé dans le menu (28/12/2026, n° 54 : la première sous-page aussi)
  if(tab!=='tableau' && typeof _lxSbLen==='number' && sec && sec.subs.length){
    var _it=sec.subs.filter(function(x){return x.id===sub;})[0]||sec.subs[0];
    var _lib=_it.label;
    var _pg=h.slice(_lxSbLen), _tb='<div class="topbar"><h1>';
    var _i=_pg.indexOf(_tb);
    if(_i>=0 && _i<400){ var _d=_i+_tb.length, _f=_pg.indexOf('<',_d); if(_f>_d) _pg=_pg.slice(0,_d)+saEsc(_lib)+' '+_pg.slice(_f); }
    else _pg='<div class="topbar"><h1>'+saEsc(_lib)+'</h1></div>'+_pg;
    h=h.slice(0,_lxSbLen)+_pg;
  }
  var mc=document.getElementById("mainContent");if(mc)mc.innerHTML=h;
  lxMenuRendu();
  lxLiaisonPoser(_lxLiaison);
}

// ===== DASHBOARD =====
// ===== COCKPIT HELPERS =====
// Compte de test (exclu des chiffres) : « Salon Démo » / « Luxyra Démo », caisse en mode test hors essai, offre gratuite sur caisse de test. Offert = caisse réelle + offre en cours (actif, 0 €).
// Même règle que lx_prive.salon_categorie_admin() côté serveur (admin_tableau_de_bord, compute_current_mrr, bons cadeaux).
function lxEstTestEssai(s){ // compte test pour un essai : nom Démo ou offre gratuite en cours (pas le mode de caisse)
  if(!s) return true;
  if(/^\s*(salon|luxyra)\s+d[eé]mo/i.test(s.nom||'')) return true;
  return !!(s.isFree && (!s.freeUntil || new Date(s.freeUntil)>new Date()));
}
// 2026-10-31 : règle unique selon le statut (un essai est en caisse test par nature) — même règle que admin_tableau_de_bord
// 2026-10-31 : catégorie admin unique, miroir de lx_prive.salon_categorie_admin (serveur) :
// ferme | test | essai | resilie | offert (caisse réelle + abonnement offert en cours : actif, 0 €, jamais test) | payant | autre
function lxOffreEnCours(s){ return !!(s&&s.isFree && (!s.freeUntil || new Date(s.freeUntil)>new Date())); }
function lxCategorie(s){
  if(!s) return 'test';
  if(s.categorieServeur) return s.categorieServeur; // lot A F5 : règle serveur unique (salon_categorie_admin)
  if(s.fermeLe) return 'ferme';
  if(/^\s*(salon|luxyra)\s+d[eé]mo/i.test(s.nom||'')) return 'test';
  if(s.status==='trial') return lxOffreEnCours(s)?'test':'essai';
  if(s.status==='cancelled') return 'resilie';
  if(lxOffreEnCours(s)) return s.modeCaisse==='reel'?'offert':'test';
  if(s.modeCaisse==='test') return 'test';
  if(s.stripeSub && (s.status==='active'||s.status==='past_due')) return 'payant';
  return 'autre';
}
function lxEstOffert(s){ return lxCategorie(s)==='offert'; }
function lxEstTestStatut(s){ return lxCategorie(s)==='test'; }
function lxEstTest(s){ return lxCategorie(s)==='test'; }
// Revenu mensuel d'un établissement : uniquement un abonnement Stripe EN COURS (actif ou impayé), hors test,
// au vrai montant : prix personnalisé (remise) > tarif Fondateur > tarif du plan. Un plan offert compte 0.
function mrrOf(s){
  if(!s||!s.stripeSub) return 0;
  if(s.status!=='active'&&s.status!=='past_due') return 0;
  if(s.fermeLe) return 0;
  if(lxCategorie(s)!=='payant') return 0; // offerts et tests : 0 €
  if(s.customPrice!=null&&s.customPrice!=='') return Number(s.customPrice)||0;
  if(s.plan==='pro'&&s.isFounder){ var c=window._appConfig||{}; return Number(c.plan_pro_founder_eur!=null?c.plan_pro_founder_eur:14.99); }
  return gPlan(s.plan).prix||0;
}
// 26/12/2026 (revue, n° 18) : revenu mensuel = abonnements facturables en cours, remises déduites, calculé par le serveur sur les
// abonnements Stripe. Une seule valeur pour les trois écrans. (mrrOf / mrrTotal restent le tarif de la fiche, avant remise.)
window._REVENU=null; // {t, d} ou {t, err}
window._PAUSES=null; // prélèvements en pause relevés chez Stripe (27/12/2026, M3)
function lxRevenuPoser(d,err){ if(d&&Array.isArray(d.pauses)) window._PAUSES=d.pauses; if(d&&d.erreur){ err=d.erreur; d=null; } window._REVENU=d?{t:Date.now(),d:d}:{t:Date.now(),err:err||'indisponible'}; }
async function lxRevenuCharger(relire){
  if(!relire&&window._REVENU&&window._REVENU.d&&Date.now()-window._REVENU.t<5*60000) return;
  if(window._REVENUload) return window._REVENUload;
  window._REVENUload=(async function(){ try{ var d=await saApi({op:"revenu"},30000); lxRevenuPoser(d&&d.revenu,d&&d.error); }catch(e){ lxRevenuPoser(null,'service injoignable'); } window._REVENUload=null; })();
  return window._REVENUload;
}
function lxRevenu(){ var r=window._REVENU; if(r&&r.d) return {ok:true,total:Number(r.d.total)||0,avant_remise:Number(r.d.avant_remise)||0,abonnements:Number(r.d.abonnements)||0,impayes:Number(r.d.impayes)||0,mois_offerts:Number(r.d.mois_offerts)||0,en_pause:Number(r.d.en_pause)||0,par:r.d.par_etablissement||{}}; return {ok:false,charge:!r,message:r?'Relevé des abonnements indisponible : chiffre non affiché plutôt que faux'+(/illisible|abonnements chez Stripe/.test(r.err||'')?' ('+r.err+')':''):'Lecture des abonnements en cours'}; }
function mrrTotal(){var t=0;SALONS.forEach(function(s){t+=mrrOf(s);});return t;}
// Historique MRR RÉEL — alimenté par la table mrr_snapshots (cron mensuel), pas de fabrication.
// window._mrrHist est rempli par loadMrrHistory() qui lit get_mrr_history().
window._mrrHist=null; // null = pas encore chargé ; objet {'2026-05':valeur,...} sinon
function mrr12(){
  var MM=['Janv.','Févr.','Mars','Avr.','Mai','Juin','Juil.','Août','Sept.','Oct.','Nov.','Déc.'];
  var out=[],now=new Date();
  var hist=window._mrrHist||{};
  for(var i=11;i>=0;i--){
    var d=new Date(now.getFullYear(),now.getMonth()-i,1);
    var key=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0');
    var has=Object.prototype.hasOwnProperty.call(hist,key);
    // value:null => mois sans mesure réelle (pas de snapshot) → affiché "pas de données", jamais inventé
    out.push({label:MM[d.getMonth()],value:has?Number(hist[key]):null,nodata:!has});
  }
  return out;
}
// Charge l'historique réel et redessine le graphe du cockpit.
async function loadMrrHistory(){
  if(!_sb||!_online)return;
  try{
    var r=await _sb.rpc('get_mrr_history',{p_months:12});
    var map={};
    (r.data||[]).forEach(function(row){
      var k=String(row.snapshot_month).slice(0,7); // 'YYYY-MM'
      map[k]=row.mrr_total;
    });
    window._mrrHist=map;
  }catch(e){console.warn('mrr history',e);window._mrrHist={};}
  var el=document.getElementById('lxMrrChart');
  if(el)el.innerHTML=svgMRR(mrr12());
  var g=document.getElementById('lxCroissance'); if(g) g.innerHTML=lxCroissanceReelle();
}
// SVG MRR 12 mois — noir/doré, sans Chart.js
function svgMRR(data){
  var tel=window.innerWidth<700, W=tel?Math.max(260,window.innerWidth-80):Math.max(500,Math.min(1200,window.innerWidth-(window.innerWidth>900?330:80))),H=tel?180:240,P=tel?24:32,n=data.length; // dessin à la taille réelle : textes jamais réduits
  var uneSurDeux=function(i){ return !tel||(n-1-i)%3===0; };
  // max calculé uniquement sur les mois mesurés (value non null)
  var measured=data.filter(function(d){return d.value!=null;}).map(function(d){return d.value;});
  var max=measured.length?Math.max.apply(null,measured):0;max=max||1;
  var bw=(W-P*2)/n*0.7,gap=(W-P*2)/n*0.3;
  var bars='',labels='',values='';
  var anyData=measured.length>0;
  data.forEach(function(d,i){
    var x=P+i*((W-P*2)/n)+gap/2;
    if(d.value==null){
      // Mois sans mesure réelle : repère gris pointillé au sol, AUCUNE barre inventée.
      var yb=H-P;
      bars+='<line x1="'+x+'" y1="'+yb+'" x2="'+(x+bw)+'" y2="'+yb+'" stroke="var(--text3)" stroke-width="2" stroke-dasharray="3,3" opacity="0.5"><title>'+d.label+' : pas de données (avant mise en place du suivi)</title></line>';
      if(uneSurDeux(i)) labels+='<text x="'+(x+bw/2)+'" y="'+(H-12)+'" text-anchor="middle" fill="var(--text3)" font-size="12" font-family="var(--mono)">'+d.label+'</text>';
      return;
    }
    var bh=(d.value/max)*(H-P*2);
    var y=H-P-bh;
    if(d.value>0){
      bars+='<rect x="'+x+'" y="'+y+'" width="'+bw+'" height="'+bh+'" fill="url(#gold-grad)"><title>'+d.label+' : '+fmtM(d.value)+'</title></rect>';
      if(!tel||(W-P*2)/n>30) values+='<text x="'+(x+bw/2)+'" y="'+(y-4)+'" text-anchor="middle" fill="var(--gold)" font-size="12" font-family="var(--mono)" font-weight="700">'+Math.round(d.value)+'</text>';
    }else{
      // Mesuré à 0 € (réel) : trait plein au sol pour le distinguer du "pas de données".
      var y0=H-P;
      bars+='<line x1="'+x+'" y1="'+y0+'" x2="'+(x+bw)+'" y2="'+y0+'" stroke="var(--barre)" stroke-width="2" opacity="0.7"><title>'+d.label+': '+fmtM(0)+' (mesuré)</title></line>';
    }
    if(uneSurDeux(i)) labels+='<text x="'+(x+bw/2)+'" y="'+(H-12)+'" text-anchor="middle" fill="var(--text3)" font-size="12" font-family="var(--mono)">'+d.label+'</text>';
  });
  var legend='<div style="font-size:12px;color:var(--text3);margin-top:8px;line-height:1.6">'+(anyData?'Barre dorée : revenu mesuré · trait doré : 0 € mesuré · ':'')+'pointillé gris : pas de données (mois antérieurs au suivi mensuel, démarré en mai 2026).</div>';
  return '<svg viewBox="0 0 '+W+' '+H+'" style="width:100%;height:auto;display:block"><defs><linearGradient id="gold-grad" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="var(--barre)"/><stop offset="1" stop-color="var(--barre2)"/></linearGradient></defs>'+bars+labels+values+'</svg>'+legend;
}
// Raccourcis
window.ADMIN_SHORTCUTS=[];
async function loadShortcuts(){
  if(!_sb||!_uid)return;
  try{
    var r=await lxLireBorne(_sb.from('admin_shortcuts').select('*').eq('admin_user_id',_uid).order('position',{ascending:true}));
    window._LECT.raccourcis=!!r.error; if(r.error) return; // lecture en échec : surtout ne pas recréer les raccourcis de départ
    if(r.data&&r.data.length){window.ADMIN_SHORTCUTS=r.data;return;}
    // Seed initial
    var seed=[
      {label:'Lien d’inscription',icon:'✉️',action_url:'#new-salon',position:0},
      {label:'Demandes en attente',icon:'📋',action_url:'?tab=salons&sub=inscriptions&filter=pending',position:1},
      {label:'Essais expirant <7j',icon:'⏰',action_url:'?tab=salons&sub=liste&filter=trial-expiring',position:2},
      {label:'Support non lu',icon:'💬',action_url:'?tab=communication&sub=chat&filter=unread',position:3},
      {label:'Z du jour',icon:'📊',action_url:'?tab=finance&sub=clotures&date=today',position:4}
    ];
    var rows=seed.map(function(x){return Object.assign({admin_user_id:_uid},x);});
    var ins=await lxLireBorne(_sb.from('admin_shortcuts').insert(rows).select());
    window.ADMIN_SHORTCUTS=ins.data||rows;
  }catch(e){console.warn('shortcuts',e);window.ADMIN_SHORTCUTS=[];}
}
// === DRAG & DROP / REORDER raccourcis Cockpit ===
window.LX_SC_DRAG_IDX=null;
function lxScDrag(e,idx){window.LX_SC_DRAG_IDX=idx;e.dataTransfer.effectAllowed='move';try{e.dataTransfer.setData('text/plain',String(idx));}catch(_){}var el=(e.target&&e.target.closest&&e.target.closest('.lx-sc-card'))||e.currentTarget||e.target;el.style.opacity='0.4';}
function lxScDragEnd(){var els=document.querySelectorAll('.lx-sc-card');els.forEach(function(el){el.style.opacity='';el.style.borderColor='';});window.LX_SC_DRAG_IDX=null;}
function lxScDrop(e,toIdx){e.preventDefault();var fromIdx=window.LX_SC_DRAG_IDX;if(fromIdx===null||fromIdx===toIdx){lxScDragEnd();return;}var arr=window.ADMIN_SHORTCUTS||[];if(fromIdx<0||fromIdx>=arr.length||toIdx<0||toIdx>=arr.length){lxScDragEnd();return;}var moved=arr.splice(fromIdx,1)[0];arr.splice(toIdx,0,moved);window.ADMIN_SHORTCUTS=arr;lxScDragEnd();render();lxScSave();}
function lxScMove(idx,delta){var arr=window.ADMIN_SHORTCUTS||[];var ni=idx+delta;if(ni<0||ni>=arr.length)return;var tmp=arr[idx];arr[idx]=arr[ni];arr[ni]=tmp;window.ADMIN_SHORTCUTS=arr;render();lxScSave();}
async function lxScSave(){if(!_sb)return;var arr=window.ADMIN_SHORTCUTS||[];try{await Promise.all(arr.map(function(sc,i){return _sb.from('admin_shortcuts').update({position:i}).eq('id',sc.id);}));if(typeof toast==='function')toast('Ordre enregistré','success');}catch(e){console.warn('lxScSave',e);if(typeof toast==='function')toast('Erreur enregistrement ordre','error');}}
function shortcutClick(url){
  if(url==='#new-salon'){addModal();return;}
  // Parse query string et appelle nav()
  var q=url.replace(/^\?/,''),p={};
  q.split('&').forEach(function(kv){var a=kv.split('=');p[a[0]]=decodeURIComponent(a[1]||'');});
  // 2026-10-09 : les filtres des raccourcis sont appliqués
  if(p.filter==='trial-expiring'){ window._AF=Object.assign(asFiltresVides(), {statut:'trial',essai:'7'}); }
  // 2026-10-31 (I11) : « Demandes en attente » ouvre les demandes d'essai à traiter (avant : la liste filtrée sur un statut inexistant)
  if(p.filter==='pending'){ nav('salons','demandes'); return; }
  if(p.filter==='unpaid'){ window._AF=Object.assign(asFiltresVides(), {statut:'past_due'}); }
  // 2026-10-15 : « non lus » filtre vraiment la boîte de réception (avant : variable _chatFiltre lue par personne)
  if(p.filter==='unread'){ window._chatNonLus=true; }
  window._clotPer=(p.date==='today')?'jour':'tout';
  nav(p.tab||'tableau',p.sub||null);
}

// ===== TABLEAU DE BORD (2026-10-15) =====
// Tableau de bord : alertes du jour, 4 cartes clés, essais non convertis, puis le reste (repliable). Calcul serveur en UN appel (RPC admin_tableau_de_bord v2, règle « abonnement Stripe en cours, hors test »).
// Crédits Brevo et sauvegarde GitHub : routes admin du worker (mises en cache côté serveur).
window._TDB=null; window._TDBt=0; window._TDBerr=null; window._TDBbrevo=null; window._TDBgh=null;
function lxAller(page, extra){
  var p=String(page||'tableau').split('/');
  if(extra==='nonlus') window._chatNonLus=true;
  nav(p[0], p[1]||null);
}
// Repli si la RPC n'est pas encore installée : mêmes chiffres calculés dans le navigateur (partiels)
function lxTdbLocal(){
  var now=Date.now();
  var e7=SALONS.filter(function(s){ if(s.status!=='trial'||!s.trialEnd||s.fermeLe||lxEstTestEssai(s)) return false; var d=(new Date(s.trialEnd)-now)/864e5; return d>=0&&d<7; })
    .map(function(s){ return {id:s.id,nom:s.nom,fin:s.trialEnd,jours:Math.max(0,lxJoursRestants(s.trialEnd))}; });
  var imp=SALONS.filter(function(s){return s.status==='past_due'&&!s.fermeLe;}).map(function(s){return {id:s.id,nom:s.nom,stripe_customer:s.stripeCust};});
  var nc=SALONS.filter(function(s){ return !s.fermeLe&&s.trialEnd&&!s.stripeSub&&s.status!=='active'&&s.status!=='past_due'&&!/^\s*(salon|luxyra)\s+d[eé]mo/i.test(s.nom||'')&&!(s.isFree&&(!s.freeUntil||new Date(s.freeUntil)>new Date())); var t=new Date(s.trialEnd).getTime(); return t<now&&t>now-90*864e5; })
    .map(function(s){ return {id:s.id,nom:s.nom,fin:s.trialEnd,statut:s.status,depuis_jours:Math.floor((now-new Date(s.trialEnd))/864e5)}; });
  return {local:true, mrr:{total:mrrTotal(),variation:null}, essais_non_convertis:nc, abonnes:{payants:SALONS.filter(function(s){return mrrOf(s)>0;}).length, essais:SALONS.filter(function(s){return s.status==='trial'&&!s.fermeLe&&!lxEstTestEssai(s);}).length,
      actifs:SALONS.filter(function(s){return s.status==='active'&&['payant','offert','autre'].indexOf(lxCategorie(s))>=0;}).length, tests:SALONS.filter(function(s){return lxCategorie(s)==='test';}).length, offerts:SALONS.filter(lxEstOffert).length},
    essais_7j:e7, impayes:imp, support:{non_lus:window.ADMIN_UNREAD_CHAT||0,plus_ancien:null}, bot:null, a_reparer:null, nf525:null, nuit:null, alertes:[], compteurs:{}};
}
// 26/12/2026 (revue, n° 2, 16, 22, 23) : la base d'abord (chiffres affichés dès qu'elle a répondu), puis chaque service extérieur
// complète son bloc à son arrivée : un bloc lent ou en erreur n'empêche plus les autres.
// force : true = bouton « Actualiser » (relit aussi les listes et les services) ; 'fond' = après une action (tableau et pastilles).
// 28/12/2026 (lot 2) : les chiffres simples d'abord (admin_tableau_simple), puis les trois contrôles longs, chacun à part (fonctions existantes) :
// chacun a son propre délai, complète la page à son arrivée, et reste dit « en cours » ou « lecture impossible » tant qu'il n'est pas là.
// Fonction absente de la base (publication avant la base) -> ancien calcul en un appel (admin_tableau_de_bord), même résultat.
var LX_CONTROLES={
  a_reparer:{rpc:'admin_a_reparer',arg:{p_heures:72},lib:'points à réparer',resume:function(d){ var L=d||[]; return {graves:L.filter(function(x){ return x.niveau==='grave'; }).length,total:L.length,erreur:null}; }},
  nf525:{rpc:'admin_nf525_etat',lib:'conformité de la caisse',resume:function(d){ d=d||{}; var n=function(L){ return (L||[]).filter(function(x){ return x.verdict!=='ok'; }).length; }; return {verdict:d.verdict,icone:d.icone,problemes:n(d.global)+n(d.salons),genere_le:d.genere_le}; }},
  nuit:{rpc:'admin_taches_nuit',lib:'tâches de nuit',resume:function(d){ return d||{}; }}
};
window._TDBs=null; window._TDBc={}; // chiffres simples ; contrôles : nom -> {d, t, err, lecture, tour}
async function lxTdbRpc(nom,arg){
  // Deux nouveaux essais si la base dépasse son propre délai (le premier calcul après une pause est plus long). Sans réponse : 12 s au plus par essai.
  var r=null;
  for(var essai=0;essai<3;essai++){
    try{ r=await lxBorner(_sb.rpc(nom,arg),12000,{error:{message:'pas de réponse à temps'}}); }catch(e){ r={error:{message:String(e&&e.message||e)}}; }
    if(!r.error||!(r.error.code==='57014'||/statement timeout/i.test(r.error.message||''))) break;
  }
  return r;
}
function lxTdbRaison(e){ var m=String(e&&e.message||e||''); return /timeout|délai|temps/i.test(m)?'pas de réponse à temps':(/fetch|network|load failed/i.test(m)?'pas de connexion':'réponse en erreur'); }
function lxTdbComposer(){
  var d=Object.assign({},window._TDBs||{}), C=window._TDBc, al=[], ar=(C.a_reparer||{}).d, nf=(C.nf525||{}).d, nu=(C.nuit||{}).d, L=(d.alertes||[]);
  var g=function(n){ return L.filter(function(x){ return x.niveau===n; }); };
  if(ar&&ar.graves>0) al.push({niveau:'grave',texte:ar.graves+(ar.graves>1?' problèmes graves':' problème grave')+' à réparer',page:'qualite/areparer'});
  if(nf&&nf.verdict==='ko') al.push({niveau:'grave',texte:'NF525 : au moins un contrôle en échec',page:'qualite/nf525'});
  al=al.concat(g('grave'));
  if(nu&&nu.ok===false) al.push({niveau:'attention',texte:'Une tâche de nuit a échoué ou n\'a pas tourné',page:'qualite/sauvegardes'});
  al=al.concat(g('attention'));
  if(nf&&nf.verdict==='attention') al.push({niveau:'attention',texte:'NF525 : points à surveiller',page:'qualite/nf525'});
  d.alertes=al.concat(L.filter(function(x){ return x.niveau!=='grave'&&x.niveau!=='attention'; }));
  ['a_reparer','nf525','nuit'].forEach(function(n){ var c=C[n]||{}; d[n]=c.d||(c.err?{erreur:c.err}:null); });
  window._TDB=d;
}
function lxTdbControles(noms){
  return Promise.all((noms||Object.keys(LX_CONTROLES)).map(function(n){
    var K=LX_CONTROLES[n], c=window._TDBc[n]=window._TDBc[n]||{}, tour=c.tour=(c.tour||0)+1; c.lecture=true;
    return lxTdbRpc(K.rpc,K.arg).then(function(r){
      if(c.tour!==tour||window._TDBc[n]!==c) return; // une lecture plus récente est partie : celle-ci ne compte plus
      c.lecture=false;
      if(r.error){ c.d=null; c.err=lxTdbRaison(r.error); } else { c.d=K.resume(r.data); c.t=Date.now(); c.err=null; }
      lxTdbComposer(); lxTdbRendu(); lxMenuRendu();
    });
  }));
}
async function lxTdbCharger(force){
  if(!_sb||!_online) return;
  if(!force && window._TDB && (Date.now()-window._TDBt)<60000){ lxTdbRendu(); return; }
  if(window._TDBload){ if(force) window._TDBencore=(window._TDBencore===true||force===true)?true:force; return; }
  window._TDBload=true;
  try{
    if(force===true) await lxBorner(lxListesRelire(),20000); else if(force==='fond') await lxBorner(loadChatConvs(),12000);
    var av=window._TDBavance; window._TDBavance=null; av=av&&Date.now()-av.t<60000?av.p:null; window._TDBsupLect=true; // chiffres demandés au démarrage : utilisés dans la minute, sinon relus
    var sup=lxBorner(lxSupportEtat(),20000,null).then(function(x){ window._TDBsup=x; window._TDBsupLect=false; });
    var res=await (av&&!force?av:lxTdbRpc('admin_tableau_simple')), entier=false;
    if(res.error?/^(PGRST202|42883)$/.test(String(res.error.code||'')):!res.data){ res=await lxTdbRpc('admin_tableau_de_bord'); entier=!res.error; }
    if(res.error){ window._TDBerr=lxTdbRaison(res.error); window._TDBs=lxTdbLocal(); }
    else { window._TDBerr=null; window._TDBs=res.data||{}; }
    if(entier){ ['a_reparer','nf525','nuit'].forEach(function(n){ var x=window._TDBs[n]||{}, c=window._TDBc[n]=window._TDBc[n]||{}; c.tour=(c.tour||0)+1; c.lecture=false; c.t=Date.now(); c.err=x.erreur?lxTdbRaison({message:x.erreur}):null; c.d=x.erreur?null:x; });
      window._TDBs.alertes=(window._TDBs.alertes||[]).filter(function(x){ return !/^qualite\/(areparer|nf525|sauvegardes)$/.test(x.page||''); }); }
    else lxTdbControles();
    window._TDBt=Date.now(); lxTdbComposer(); lxTdbRendu(); lxMenuRendu();
    await sup;
  }catch(e){ console.warn('[tableau]',e&&e.message); if(!window._TDBs){ window._TDBerr=lxTdbRaison(e); window._TDBs=lxTdbLocal(); window._TDBt=Date.now(); lxTdbComposer(); } window._TDBsupLect=false; }
  finally{ window._TDBload=false; }
  lxTdbRendu(); lxMenuRendu();
  if(force!=='fond') lxTdbServices(force===true);
  if(force===true||!window._SALON_HEALTH) lxLoadSalonHealth().then(lxTdbRendu); // n° 16 : encaissé et santé, sans passer par Établissements
  if(window._TDBencore){ var f=window._TDBencore; window._TDBencore=null; lxTdbCharger(f); }
}
async function lxTdbServices(relire){
  var tok=await lxAdminJeton();
  var lire=function(u){ return lxDemander(u+(relire?"?refresh=1":""),{headers:{"Authorization":"Bearer "+tok}},15000); };
  lire("/api/admin/brevo").then(function(j){ window._TDBbrevo=j; window._brevoDernier=j; lxTdbRendu(); });
  lire("/api/admin/github-actions").then(function(j){ window._TDBgh=lxGhDernierConnu(j); lxTdbRendu(); });
  lxRevenuCharger(relire).then(lxTdbRendu);
  lxUrsRappelCharger(relire).catch(function(e){ console.warn('[urssaf] rappel',e&&e.message); });
}
// 26/12/2026 (revue, n° 22) : après une action, le tableau et les pastilles sont recalculés par le serveur (source unique).
function lxTdbPerime(){
  if(!_online||window._listesEnCours) return;
  window._TDBt=0; clearTimeout(window._TDBminuteur); window._TDBminuteur=setTimeout(function(){ lxTdbCharger('fond'); },400);
}
// 26/12/2026 (revue, n° 23) : listes lues à la connexion, relues par « Actualiser » et au retour sur l'onglet (au plus toutes les 5 min)
async function lxListesRelire(){
  if(window._listesEnCours) return; window._listesEnCours=true;
  try{ await Promise.all([loadData(),asChargerSuivi(),loadDemandes(),loadInscriptions(),loadMigrations(),loadChatConvs()]); window._listesT=Date.now(); }
  finally{ window._listesEnCours=false; }
  lxMenuRendu();
}
document.addEventListener('visibilitychange',function(){
  if(document.visibilityState!=='visible'||!_online||!window._listesT||Date.now()-window._listesT<5*60000) return;
  lxListesRelire().then(function(){
    var p=window._currentTab+'/'+(window._currentSub||''), a=document.activeElement, saisie=a&&/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName);
    if(p==='salons/liste') asRafraichir();
    else if(['salons/inscriptions','salons/demandes','salons/migrations','salons/fermetures','revenus/impayes'].indexOf(p)>=0&&!saisie&&!lxCoucheDessus()) render();
    window._TDBt=0; lxTdbCharger(false);
  });
});
// Conversations non résolues : lesquelles attendent une réponse, lesquelles peuvent être classées (n° 5 et 21).
// Jugé sur les messages eux-mêmes : le statut « En attente du pro » peut être posé à la main, sans réponse.
async function lxSupportEtat(){
  try{
    if(window._convLect){ await window._convLect; window._convLect=null; }
    if(window._LECT.conversations&&!(window.CHAT_CONVS||[]).length) return null; // liste non lue : « non vérifiée », jamais « aucune conversation »
    var L=(window.CHAT_CONVS||[]).filter(function(c){ return c.status!=='resolved'; }), der={}, bot={};
    for(var i=0;i<L.length;i+=50){
      var ids=L.slice(i,i+50).map(function(c){return c.id;});
      var r=await saToutLire(function(a,b){ return _sb.from('support_messages').select('id,conversation_id,sender,created_at').in('conversation_id',ids).order('created_at',{ascending:false}).order('id',{ascending:false}).range(a,b); });
      if(r.error) throw new Error(r.error.message);
      (r.data||[]).forEach(function(m){ var o=m.sender==='bot'?bot:der; if(!o[m.conversation_id]) o[m.conversation_id]=m; });
    }
    var att=[], cl=[], j3=Date.now()-3*864e5;
    L.forEach(function(c){
      var d=der[c.id], b=bot[c.id]; if(!d) return;
      if(d.sender!=='admin'){ if(c.bot_active===false||c.escalade_bot||!b||new Date(b.created_at)<new Date(d.created_at)) att.push(c.id); }
      else if(!(c.unread_count_admin>0)&&new Date(d.created_at).getTime()<j3) cl.push(c.id);
    });
    return {attente:att, classer:cl};
  }catch(e){ console.warn('[support] état',e&&e.message); return null; }
}
function _tdbCarte(o){
  // o: {label, valeur, sous, couleur, page, extra, icone, liste}
  var click=o.page?' type="button" data-lx-click="lxAller(\''+saJs(o.page)+'\''+(o.extra?',\''+saJs(o.extra)+'\'':'')+')" style="cursor:pointer"':'';
  var bal=o.page?'button':'div'; // lot B : carte cliquable = vrai bouton (clavier, lecteur d'écran)
  return '<'+bal+' class="kpi"'+click+(o.page?' title="Ouvrir : '+saEsc(o.label)+'"':'')+'>'+
    '<div class="kpi-label">'+saEsc(o.label)+'</div>'+
    '<div class="kpi-value" style="color:'+(o.couleur||'var(--text)')+'">'+o.valeur+'</div>'+
    (o.sous?'<div class="kpi-sub">'+o.sous+'</div>':'')+
    (o.liste&&o.liste.length?'<div style="font-size:12px;color:var(--text2);margin-top:6px;line-height:1.5">'+o.liste.slice(0,4).map(function(x){return '• '+x;}).join('<br>')+(o.liste.length>4?'<br>… +'+(o.liste.length-4):'')+'</div>':'')+
    '</'+bal+'>';
}
function lxTdbRendu(){
  var el=document.getElementById('tdbZone'); if(!el) return;
  var d=window._TDB;
  if(!d){ el.innerHTML='<div class="card" style="text-align:center;color:var(--text3)">Chargement du tableau de bord…</div>'; return; }
  var nom=function(id){ var s=gSalon(id); return s?s.nom:'?'; };
  var h='';
  // 2026-10-31 (lot A, F6) : sans calcul serveur ni liste des établissements, AUCUN chiffre : « — » et Réessayer
  // 26/12/2026 (revue, n° 2) : si la liste a été lue, ce qu'elle permet de compter est affiché, le reste est dit « non vérifié »
  if(window._TDBerr && window._SALONS_OK) h+='<div class="card" role="alert" style="border-color:var(--orange)"><div style="font-weight:700;margin-bottom:6px">Tableau de bord incomplet</div><div style="font-size:12px;color:var(--text2);margin-bottom:10px">Le calcul n\'a pas abouti ('+saEsc(window._TDBerr)+'). Seuls les points lus dans la liste des établissements sont affichés.</div><button class="tb-btn primary" data-lx-click="lxTdbRessayer()">Réessayer</button></div>';
  else if(window._TDBerr){ el.innerHTML='<div class="card" style="border-color:var(--orange)"><div style="font-weight:700;margin-bottom:6px">Tableau de bord indisponible pour le moment</div><div style="font-size:12px;color:var(--text2);margin-bottom:10px">Le calcul n\'a pas abouti ('+saEsc(window._TDBerr)+'). Les chiffres ne sont pas affichés plutôt que d\'être faux.</div><div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:10px">'+['Revenu mensuel','Payants','Essais','Impayés'].map(function(t){return '<div class="kpi" style="min-width:120px"><div class="kpi-label">'+t+'</div><div class="kpi-value">—</div></div>';}).join('')+'</div><button class="tb-btn primary" data-lx-click="lxTdbRessayer()">Réessayer</button></div>'; return; }

  // Données partagées
  var LIB_BLOCS={revenu:'revenu au tarif',abonnes:'nombre d’établissements',releve:'relevé mensuel',essais:'essais qui finissent',essais_termines:'essais terminés',impayes:'impayés',assistance:'assistance',compteurs:'demandes, migrations et rappels'}, blocs=(d.blocs_en_erreur||[]).map(function(x){ return LIB_BLOCS[x.bloc]||x.bloc; });
  // lot 2 : contrôles pas encore arrivés (aucune valeur) ou en échec : dits, jamais comptés comme « en ordre »
  var CT=window._TDBc, noms=Object.keys(LX_CONTROLES), cours=noms.filter(function(n){ var c=CT[n]; return !c||(!c.d&&!c.err); }), supC=!!window._TDBsupLect&&!window._TDBsup;
  noms.forEach(function(n){ if(CT[n]&&CT[n].err) blocs.push(LX_CONTROLES[n].lib+' ('+CT[n].err+')'); });
  var attend=cours.map(function(n){ return LX_CONTROLES[n].lib; }).concat(supC?['assistance']:[],window._listesLect?['établissements']:[]);
  if(blocs.length) h+='<div class="card" role="alert" style="border-color:var(--orange)"><b>Lecture impossible</b> : '+saEsc(blocs.join(', '))+'. Le reste du tableau est à jour. <button class="tb-btn" data-lx-click="lxTdbRessayer()">Réessayer</button></div>';
  var m=d.mrr||{}, v=m.variation, ab=d.abonnes||{}, e7=d.essais_7j||[], nc=d.essais_non_convertis||[], imp=d.impayes||[];
  var su=d.support||{}, pa=su.plus_ancien, bo=d.bot, ar=d.a_reparer, nf=d.nf525;
  var gh=window._TDBgh||{}, nuit=d.nuit||{};
  var sv=null; if(gh.connecte && gh.workflows) sv=gh.workflows.find(function(w){return w.fichier==='sauvegarde-nuit.yml';});
  var bv=window._TDBbrevo||{}, C=brevoCfg();
  var cr=bv.smsCredits, smsFr=cr!=null?Math.floor(cr/C.ratio):null;

  // 1) ALERTES DU JOUR (en premier) : serveur + points calculés ici
  var A=(d.alertes||[]).slice(), se=window._TDBsup||null;
  if(se||supC) A=A.filter(function(x){ return x.page!=='communication/chat'; }); // l'assistance a sa propre ligne, en conversations (n° 21)
  var auj=lxJourParis();
  var nouveaux=window._listesLect||window._LECT.suivi?[]:SALONS.filter(function(s){ return asSuivi(s.id).etape==='nouveau' && !s.fermeLe && !lxEstTestStatut(s) && (Date.now()-new Date(s.created).getTime())<30*864e5; });
  if(nouveaux.length) A.push({niveau:'info',texte:lxPl(nouveaux.length,'nouvel établissement','nouveaux établissements')+' à accueillir (étape « Nouveau »)',page:'salons/liste',af:{etape:'nouveau'}});
  if(window._SALON_HEALTH){ var sf=SALONS.filter(function(s){var hh=_salonHealthOf(s.id);return hh&&hh.score!=null&&hh.score<40&&mrrOf(s)>0&&(Date.now()-new Date(s.created).getTime())>14*864e5;}); if(sf.length) A.push({niveau:'attention',texte:lxPl(sf.length,'client')+' avec une santé faible (moins de 40 sur 100) : '+sf.map(function(x){return x.nom;}).join(', '),page:'salons/liste',af:{tri:'sante'}}); }
  if(d.local){ var rp=SALONS.filter(function(s){var su2=asSuivi(s.id);return su2.rappel_le&&su2.rappel_le<=auj;}); if(rp.length) A.push({niveau:'info',texte:lxPl(rp.length,'rappel prévu'),page:'salons/liste',af:{rappel:'1',tri:'rappel'}}); }
  if(smsFr!=null && smsFr<C.seuil) A.push({niveau:'attention',texte:'Crédits SMS : environ '+lxPl(smsFr,'envoi restant'),page:'diffusion/sms'});
  if(sv && !sv.erreur && !sv.ok) A.push({niveau:'grave',texte:'Sauvegarde de nuit en échec ou en retard',page:'qualite/sauvegardes'});
  var ord={grave:0,attention:1,info:2}; A.sort(function(a,b){return ((a.niveau in ord)?ord[a.niveau]:2)-((b.niveau in ord)?ord[b.niveau]:2);});
  var col={grave:'var(--red)',attention:'var(--orange)',info:'var(--blue)'}, lib={grave:'GRAVE',attention:'À VOIR',info:'INFO'};
  window._TDBalertes=A;
  // ===== 14/12/2026 : page « Aujourd'hui » (proposition 1 validée) : À traiter (chaque point avec son action), En ordre, Chiffres =====
  var nAtt=se?se.attente.length:null;
  var _pt={grave:'var(--red)',attention:'var(--orange)',info:'var(--text3)'};
  var _ligne=function(coul,titre,sous,bouton,clic,plein){
    return '<div style="display:flex;gap:14px;align-items:center;padding:14px 4px;border-top:1px solid var(--border)">'+
      '<span style="width:8px;height:8px;border-radius:50%;flex:none;background:'+coul+'"></span>'+
      '<div style="flex:1;min-width:0"><div style="font-size:14px;font-weight:600">'+titre+'</div>'+(sous?'<div style="font-size:12px;color:var(--text2)">'+sous+'</div>':'')+'</div>'+
      (bouton?'<button type="button" class="tb-btn'+(plein?' primary':'')+'" data-lx-click="'+clic+'">'+bouton+'</button>':'')+'</div>';
  };
  var T=[];
  A.forEach(function(x,i){ T.push(_ligne(_pt[x.niveau]||_pt.info, saEsc(lxPhrase(x.texte)), '', 'Ouvrir', 'lxAlerteOuvrir('+saNum(i)+')', x.niveau==='grave')); });
  var stLib={trial:'essai',suspended:'compte suspendu',cancelled:'résilié',expired:'expiré'};
  if(nAtt){ var _nomsA=se.attente.map(function(id){ var s=gSalon((chatConv(id)||{}).salon_id); return s?s.nom:null; }).filter(function(x,k,t){ return x&&t.indexOf(x)===k; });
    T.unshift(_ligne('var(--orange)', nAtt+' conversation'+(nAtt>1?'s attendent':' attend')+' votre réponse', saEsc(_nomsA.slice(0,3).join(', ')+(_nomsA.length>3?' et '+(_nomsA.length-3)+' de plus':'')), 'Répondre', 'lxSupportOuvrir(\'ouverts\')', true)); }
  lxPausesSansOffre().forEach(function(x){
    T.push(_ligne('var(--orange)', saEsc(x.s.nom)+'\u00a0: accès ouvert, prélèvement en pause', 'Aucun plan offert en cours : son abonnement n’est pas facturé'+(x.p.reprise_le?' jusqu’au '+fmtD(x.p.reprise_le):'')+'.', 'Ouvrir la fiche', 'lxFicheAbonnement(\''+saJs(x.s.id)+'\')'));
  });
  try{ lxUrsRappels().forEach(function(x){ T.push(_ligne('var(--orange)', saEsc(x.titre), saEsc(x.sous), 'Ouvrir', 'lxAller(\'revenus/urssaf\')')); }); }catch(eU){ console.warn('[urssaf] rappel',eU&&eU.message); }
  // 26/12/2026 (revue, n° 44) : tous les essais terminés comptent dans le total ; au-delà de 8, « Voir les autres »
  var ncV=nc.filter(function(x){ return (asSuivi(x.id)||{}).etape!=='perdu'; }), ncC=(window._tdbNcTous||ncV.length<=8)?0:ncV.length-8; // classé « Perdu » dans le suivi : plus à traiter
  ncV.slice(0,ncC?8:ncV.length).forEach(function(x){
    var su3=asSuivi(x.id)||{};
    T.push(_ligne('var(--orange)', saEsc(x.nom)+'\u00a0: essai terminé sans abonnement', saEsc(stLib[x.statut]||x.statut||'')+' · terminé il y a '+lxPl(x.depuis_jours,'jour')+(su3.rappel_le?' · rappel prévu le '+fmtD(su3.rappel_le):''), 'Ouvrir la fiche', 'openD(\''+saJs(x.id)+'\')'));
  });
  var nT=T.length+ncC;
  if(ncC) T.push(_ligne('var(--orange)', ncC+' autre'+(ncC>1?'s essais terminés':' essai terminé')+' sans abonnement', '', ncC>1?'Voir les '+ncC+' autres':'Voir l’autre', 'lxTdbNcTous()'));
  // 26/12/2026 (revue, n° 5) : seulement les conversations dont le dernier message vient de Luxyra, sans suite depuis 3 jours
  var cl=se?se.classer.length:0;
  if(cl>0){ nT++; T.push(_ligne('var(--text3)', cl+' échange'+(cl>1?'s ont':' a')+' reçu '+(cl>1?'leur':'sa')+' réponse', 'Sans suite depuis 3 jours : '+(cl>1?'ils peuvent être classés':'il peut être classé')+'.', 'Voir', 'lxSupportOuvrir(\'attente\')')); }
  h+='<div style="font-size:14px;color:var(--text2);margin:-4px 0 16px" role="status">'+(nT?nT+' point'+(nT>1?'s demandent':' demande')+' votre attention.'+(attend.length?' Contrôles en cours : '+saEsc(attend.join(', '))+'.':''):attend.length?'Rien de relevé pour l’instant. Contrôles en cours : '+saEsc(attend.join(', '))+'.':(window._TDBerr||blocs.length?'Aucun point relevé, mais tout n’a pas pu être lu.':'Rien ne demande votre attention aujourd\'hui.'))+'</div>';
  h+='<div class="card"><h3>À traiter <span>'+lxNb(nT)+'</span></h3>'+
     (T.length?T.join(''):'<div style="padding:14px 4px;color:'+(window._TDBerr||blocs.length||attend.length?'var(--text2)':'var(--green)')+';font-weight:600;border-top:1px solid var(--border)">'+(attend.length?'Contrôles en cours…':window._TDBerr||blocs.length?'Aucun point relevé dans ce qui a pu être lu.':'Tout est traité.')+'</div>')+
     '<div style="font-size:12px;color:var(--text3);margin-top:8px">Calculé le '+(d.genere_le?saEsc(lxFmtParis(d.genere_le,true)):'—')+'.'+lxTdbAge()+'</div></div>';

  // Contrôles : quatre points permanents, chacun avec son état (un défaut apparaît aussi dans « À traiter »)
  var _etat=function(ok,titre,sous,page){
    var c=ok===true?'var(--green)':(ok===false?'var(--orange)':'var(--text3)');
    return '<button type="button" class="kpi" data-lx-click="lxAller(\''+saJs(page)+'\')" style="flex-direction:row;gap:10px;align-items:center" title="Ouvrir : '+saEsc(titre)+'">'+
      '<span style="width:8px;height:8px;border-radius:50%;flex:none;background:'+c+'"></span><span><span style="display:block;font-size:14px;font-weight:600;color:var(--text)">'+saEsc(titre)+'</span><span style="font-size:12px;color:var(--text2)">'+sous+'</span></span></button>';
  };
  var nfOk=nf&&nf.verdict?nf.verdict==='ok':null;
  var svOk=(sv&&!sv.erreur)?!!sv.ok:(nuit.ok===true?true:(nuit.ok===false?false:null));
  h+='<h2 class="lx-t2">Contrôles</h2><div class="kpi-row">';
  h+=_etat(nfOk,'Conformité de la caisse',nfOk===true?'Contrôles de la nuit conformes':(nfOk===false?lxPl((nf&&nf.problemes)||'','point')+' à voir':cours.indexOf('nf525')>=0?'Lecture en cours':'non vérifiée'),'qualite/nf525');
  h+=_etat(svOk,'Sauvegardes',(sv&&sv.dernier_termine)?'Dernière : '+saEsc(lxFmtParis(sv.dernier_termine.debut,true)):(svOk===true?'Tâches de nuit conformes':(svOk===false?'à vérifier':cours.indexOf('nuit')>=0?'Lecture en cours':'non vérifiées')),'qualite/sauvegardes');
  var impLu=d.impayes!=null;
  h+=_etat(impLu?imp.length===0:null,'Paiements',!impLu?'non vérifiés':(imp.length?imp.length+' impayé'+(imp.length>1?'s':''):'Aucun impayé'),'revenus/impayes');
  h+=_etat(nAtt===null?null:nAtt===0,'Assistance',nAtt===null?(supC?'Lecture en cours':'non vérifiée'):(nAtt?nAtt+' conversation'+(nAtt>1?'s':'')+' en attente':'Aucune conversation en attente'),'communication/chat');
  h+='</div>';

  // Chiffres
  var i7=(d.inscrits_7j!=null?d.inscrits_7j:SALONS.filter(function(s){return !/^\s*(salon|luxyra)\s+d[eé]mo/i.test(s.nom||'')&&(Date.now()-new Date(s.created).getTime())<7*864e5;}).length);
  var ca30=null, ca30Inc=false; if(window._SALON_HEALTH&&window._SALONS_OK){ ca30=0; SALONS.forEach(function(s){ if(lxCategorie(s)==='test') return; var hh=_salonHealthOf(s.id); if(!hh) return; if(hh.ca_30d_reel===undefined) ca30Inc=true; else ca30+=Number(hh.ca_30d_reel)||0; }); if(ca30Inc) ca30=null; } // 26/12/2026 (revue, n° 15) : caisse réelle seulement
  h+='<h2 class="lx-t2">Chiffres</h2><div class="kpi-row">';
  var rv=lxRevenu(); // 26/12/2026 (revue, n° 18) : même chiffre sur « Aujourd'hui », « Revenus » et « Stripe »
  h+=_tdbCarte({label:'Revenu mensuel',valeur:rv.ok?fmtM(rv.total):'—',couleur:'var(--gold)',page:'revenus/mrr',
    sous:rv.ok?saEsc(rv.abonnements)+' abonnement'+(rv.abonnements>1?'s facturés':' facturé')+', remises déduites'+(rv.avant_remise!==rv.total?' · '+fmtM(rv.avant_remise)+' avant remise':'')+(ab.offerts?' · '+saEsc(ab.offerts)+' offert'+(ab.offerts>1?'s':''):''):saEsc(rv.message)});
  h+=_tdbCarte({label:'Établissements actifs',valeur:saEsc(ab.actifs!=null?ab.actifs:(ab.payants!=null?ab.payants:'—')),page:'salons/liste',
    sous:lxPl(i7,'inscription')+' sur 7 jours'+(ab.tests?' · comptes de test exclus':'')});
  h+=_tdbCarte({label:'Encaissé par vos clients sur 30 jours',valeur:ca30==null?'—':fmtM(ca30),page:'qualite/clotures',sous:'caisse réelle, essais et tests exclus'});
  h+=_tdbCarte({label:'Essais',valeur:saEsc(ab.essais!=null?ab.essais:'—'),couleur:e7.length?'var(--orange)':'var(--text)',page:'revenus/impayes',
    sous:lxPl(e7.length,'se termine','se terminent')+' sous 7 jours'});
  h+='</div>';

  // 4) LE RESTE, REPLIABLE
  var r='<div class="kpi-row">';
  r+=_tdbCarte({label:'Essais finissant sous 7 jours',valeur:saEsc(e7.length),couleur:e7.length?'var(--orange)':'var(--text2)',page:'revenus/impayes',
    liste:e7.map(function(x){return saEsc(x.nom)+' : '+lxPl(x.jours,'jour');})});
  r+=_tdbCarte({label:'Paiements échoués et impayés',valeur:saEsc(imp.length),couleur:imp.length?'var(--red)':'var(--green)',page:'revenus/impayes',
    liste:imp.map(function(x){return saEsc(x.nom)+(x.depuis?' depuis le '+fmtD(x.depuis):'');})});
  r+=_tdbCarte({label:'Questions transmises par l’assistant',valeur:bo?saEsc(bo.sans_reponse||0):'?',couleur:bo&&bo.sans_reponse?'var(--orange)':'var(--text2)',page:'communication/chat',
    sous:bo?'sans réponse de l’équipe · '+lxNb(bo.total_30j||0)+' sur 30 jours':'données indisponibles'});
  r+=_tdbCarte({label:'« À réparer » graves',valeur:ar&&ar.graves!=null?saEsc(ar.graves):'—',couleur:ar&&ar.graves?'var(--red)':(ar&&ar.graves===0?'var(--green)':'var(--text2)'),page:'qualite/areparer',
    sous:ar&&ar.total!=null?lxPl(ar.total,'point')+' au total sur 72 heures':(ar&&ar.erreur?'lecture impossible : '+saEsc(ar.erreur):'lecture en cours')});
  var nfLib={ok:'Conforme',attention:'À surveiller',ko:'Problème'};
  r+=_tdbCarte({label:'État NF525',valeur:nf&&nf.verdict?saEsc(nfLib[nf.verdict]||nf.verdict):'—',petit:true,couleur:!(nf&&nf.verdict)?'var(--text2)':nf.verdict==='ok'?'var(--green)':(nf.verdict==='attention'?'var(--orange)':'var(--red)'),page:'qualite/nf525',
    sous:nf&&nf.problemes!=null?lxPl(nf.problemes,'contrôle non conforme','contrôles non conformes'):(nf&&nf.erreur?'lecture impossible : '+saEsc(nf.erreur):'lecture en cours')});
  var svVal, svSous, svCol;
  if(sv && !sv.erreur){ svVal=sv.ok?'Réussie':'Échec'; svCol=sv.ok?'var(--green)':'var(--red)'; svSous=sv.dernier_termine?'dernière : '+saEsc(lxFmtParis(sv.dernier_termine.debut,true))+(sv.en_retard?' (en retard)':''):'aucune exécution'; }
  else if(sv && sv.erreur){ svVal='?'; svCol='var(--orange)'; svSous=saEsc(sv.erreur); }
  else { svVal=gh.error?'Indisponible':'Lecture en cours'; svCol='var(--text3)'; svSous='tâches de nuit : '+(nuit.ok===true?'<span style="color:var(--green)">réussies</span>':(nuit.ok===false?'<span style="color:var(--orange)">à vérifier</span>':'?')); }
  r+=_tdbCarte({label:'Sauvegarde de nuit',valeur:svVal,petit:true,couleur:svCol,page:'qualite/sauvegardes',sous:svSous});
  r+=_tdbCarte({label:'Crédits Brevo',valeur:bv.error?'?':(cr==null?'?':lxNb(cr)),couleur:smsFr!=null&&smsFr<C.seuil?'var(--red)':'var(--text)',page:'diffusion/sms',
    sous:bv.error?saEsc(bv.error):(smsFr!=null?'environ '+lxNb(smsFr)+' SMS vers la France':'—')});
  r+='</div>';
  var ouvert=false; try{ ouvert=localStorage.getItem('lx_tdb_plus')==='1'; }catch(e){}
  h+='<details class="card lx-replie"'+(ouvert?' open':'')+' data-lx-toggle="lxTdbPlusMemo(this.open)"><summary style="font-weight:600">Détail des indicateurs</summary><div style="margin-top:10px">'+r+'</div></details>';
  el.innerHTML=h;
}
// Heure des contrôles affichés, quand elle diffère de celle des chiffres ; une relecture en cours est dite
function lxTdbAge(){
  var T=Object.keys(LX_CONTROLES).map(function(n){ return window._TDBc[n]||{}; }).filter(function(c){ return c.d; }); if(!T.length) return '';
  var t=Math.min.apply(null,T.map(function(c){ return c.t; }));
  return ' Contrôles relevés à '+new Date(t).toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'})+(T.some(function(c){ return c.lecture; })?', relecture en cours':'')+'.';
}
// 27/12/2026 (M3) : établissements qui ont l'accès alors que leur prélèvement est en pause, sans plan offert en cours
function lxPausesSansOffre(){ return (window._PAUSES||[]).map(function(p){ return {p:p,s:gSalon(p.salon_id)}; }).filter(function(x){ return x.s&&!x.s.fermeLe&&["active","past_due","trial"].indexOf(x.s.status)>=0&&!lxOffreEnCours(x.s); }); }
function lxFicheAbonnement(id){ window._asOngletCourant="abonnement"; openD(id); }
function lxTdbNcTous(){ window._tdbNcTous=true; lxTdbRendu(); }
function lxSupportOuvrir(f){ if(!CHAT_FILTRES.some(function(x){return x[0]===f;})) return; window.CHAT_VUE='boite'; window.CHAT_FILTER=f; CHAT_RECH=null; nav('communication','chat'); }
function lxAlerteOuvrir(i){
  var a=(window._TDBalertes||[])[i]; if(!a) return;
  if(String(a.page||'').indexOf('salons/liste')===0) window._AF=Object.assign(asFiltresVides(),a.af||{});
  lxAller(a.page, /support non lu/i.test(a.texte)?'nonlus':null);
}
function rTableau(){
  var now=new Date();
  var h='<div class="topbar"><h1>Aujourd’hui <span>Ce qui demande votre attention, puis les chiffres</span></h1><div class="lx-li"><span class="lx-mini">'+fmtD(now.toISOString())+'</span><button class="tb-btn" data-lx-click="lxTdbCharger(true)">'+lxIc('relire')+'Actualiser</button></div></div>';
  // Invitation à abonner CET appareil aux notifications push (abonnement réel vérifié, service /admin/)
  if(window._lxAdminPushOk===undefined && !window._lxAdminPushChk && ("serviceWorker" in navigator) && ("PushManager" in window)){
    window._lxAdminPushChk=true;
    navigator.serviceWorker.getRegistration('/admin/').then(function(r){ return r ? r.pushManager.getSubscription() : null; })
      .then(function(sub){ window._lxAdminPushOk=!!sub; if(!sub) lxRendreSi('tableau',null); })
      .catch(function(){ window._lxAdminPushOk=true; });
  }
  if(("Notification" in window) && Notification.permission!=="denied" && (Notification.permission==="default" || window._lxAdminPushOk===false) && !window._lxAdminPushLater){
    h+='<div id="pushBanner" class="card" style="border-color:var(--gold);display:flex;align-items:center;gap:12px;flex-wrap:wrap">'
      +'<div style="flex:1;min-width:200px"><div style="font-weight:700;color:var(--gold)">Cet appareil ne reçoit pas vos notifications</div>'
      +'<div style="font-size:12px;color:var(--text2)">Messages du support, inscriptions, paiements, erreurs graves : vous êtes prévenu même quand le panneau est fermé.</div></div>'
      +'<button class="tb-btn primary" data-lx-click="lxPushEnable()">Activer</button>'
      +'<button class="tb-btn" data-lx-click="lxPushPlusTard()">Plus tard</button>'
      +'</div>';
  }
  h+='<div id="tdbZone"></div>';
  setTimeout(function(){ lxTdbRendu(); lxTdbCharger(false); },20);
  // Raccourcis personnels (admin_shortcuts) — conservés
  var lxIsTouch=('ontouchstart' in window)||navigator.maxTouchPoints>0;
  h+='<div class="card" style="margin-top:16px"><h3>Raccourcis <span>'+(lxIsTouch?'flèches pour changer l’ordre':'glissez-déposez pour changer l’ordre')+'</span></h3><div id="lxScGrid" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px;margin-top:8px">';
  (window.ADMIN_SHORTCUTS||[]).forEach(function(sc,idx){
    h+='<div class="lx-sc-card" data-idx="'+idx+'" '+(lxIsTouch?'':'draggable="true" data-lx-dragstart="lxScDrag(event,'+saNum(idx)+')" data-lx-dragover="event.preventDefault();lxScSurvol(this,1)" data-lx-dragleave="lxScSurvol(this,0)" data-lx-drop="lxScDrop(event,'+saNum(idx)+')" data-lx-dragend="lxScDragEnd()"')+' style="position:relative;border:2px solid transparent;transition:border-color .15s">';
    h+='<button type="button" class="tb-btn" style="width:100%;justify-content:flex-start;text-align:left;cursor:'+(lxIsTouch?'pointer':'grab')+'" data-lx-click="lxRaccourci('+saNum(idx)+')">'+lxRaccIcone(sc.icon)+'<span>'+saEsc(lxPhrase(sc.label||'').replace(/\s*<\s?7\s?j\b/,' sous 7 jours').replace(/^Nouveau salon$/i,'Nouvel établissement').replace(/\bsalon\b/g,'établissement'))+'</span></button>';
    if(lxIsTouch){
      h+='<div style="display:flex;gap:4px;margin-top:4px">';
      if(idx>0)h+='<button type="button" class="tb-btn" style="flex:1;padding:0" aria-label="Monter ce raccourci" title="Monter" data-lx-click="event.stopPropagation();lxScMove('+saNum(idx)+',-1)">▲</button>';
      if(idx<(window.ADMIN_SHORTCUTS||[]).length-1)h+='<button type="button" class="tb-btn" style="flex:1;padding:0" aria-label="Descendre ce raccourci" title="Descendre" data-lx-click="event.stopPropagation();lxScMove('+saNum(idx)+',1)">▼</button>';
      h+='</div>';
    }
    h+='</div>';
  });
  h+='</div></div>';
  return h;
}

// ===== FILTRE « NON LUS » DE LA BOÎTE DE RÉCEPTION (2026-10-15) =====
// Posé par le raccourci « Support non lu » et la carte du tableau de bord. Le chat lui-même (CHAT_*, rChat,
// loadChatConvs…) n'est pas modifié : on restreint seulement la liste qu'il affiche aux conversations qui avaient
// des messages non lus au moment du clic (liste figée, pour ne pas perdre la conversation qu'on vient d'ouvrir).
function lxChatFiltreBandeau(){ if(window._chatNonLus){ window._chatNonLus=false; window.CHAT_FILTER='nonlus'; window.CHAT_VUE='boite'; } return ''; }

// ===== LIVRAISON 2 — PAGES =====

// Communication / Chat support
// ============================================================
// 2026-10-15 : BOÎTE DE SUPPORT RENFORCÉE (docs/migrations_1015/support_chat.sql)
// - liste unique filtrable (non lus, escaladés par le bot, ouverts, en attente du pro, résolus, tous) + recherche serveur
// - fil : messages + notes internes (support_notes, jamais visibles du pro) + pièces jointes (stockage privé, liens signés)
// - contexte du salon (forfait, essai, abonnement, activité, santé, vraies erreurs, liens fiche / Stripe)
// - réponses types insérées avec « / » ({prenom}, {salon}), statut, « Réactiver le bot »
// - saisie en cours / lu en direct : Realtime privé « support:<conversation> » (aucune écriture en base)
// - raccourcis : j / k (conversation suivante / précédente), r (répondre), e (résoudre), / (réponses types), Ctrl+Entrée (envoyer)
// - onglets internes : Boîte, Réponses types, Revue du bot, Statistiques
// Tout texte venant de la base passe par saEsc ; valeurs dans onclick par saJs.
// ============================================================
window.CHAT_CONVS=[];window.CHAT_ACTIVE=null;window.CHAT_SUB=null;window.CHAT_FILTER=window.CHAT_FILTER||'ouverts';
window.CHAT_VUE=window.CHAT_VUE||'boite';
var CHAT_MSGS=[], CHAT_NOTES=[], CHAT_DRAFT={}, CHAT_NOTE_MODE=false, CHAT_FICHIERS=[], CHAT_RT=null, CHAT_RT_CONV=null,
    CHAT_PRO_ECRIT=0, CHAT_PRO_LU=null, CHAT_PRO_PRESENT=false, CHAT_TYPING_ENVOYE=0, CHAT_CTX={}, CHAT_URLS={}, CHAT_RT_TYPES=null,
    CHAT_STATS=null, CHAT_RECH=null, CHAT_MOBILE_CTX=false, CHAT_URL_CONV_LU=false, CHAT_AC={liste:[],i:0,ouvert:false};
var CHAT_TYPES_OK={"image/png":"png","image/jpeg":"jpg","image/webp":"webp","application/pdf":"pdf"};
var CHAT_FILTRES=[['nonlus','Non lus'],['escalades','Transmis par l’assistant'],['ouverts','Ouverts'],['attente','En attente de l’établissement'],['resolus','Résolus'],['tous','Tous']];

async function loadChatConvs(){
  if(!_sb||!_online)return;
  try{
    var r=await saToutLire(function(x,y){ return _sb.from('support_conversations').select('*').order('last_message_at',{ascending:false}).order('id').range(x,y); }); // lot A F3 : toutes les conversations
    window._LECT.conversations=!!r.error; if(r.error) throw r.error;
    window.CHAT_CONVS=r.data||[];
    chatCompterNonLus();
    // Lien direct (e-mail de secours) : ?tab=communication&sub=chat&conv=<id>
    if(!CHAT_URL_CONV_LU){ CHAT_URL_CONV_LU=true; try{ var cq=new URLSearchParams(location.search).get('conv'); if(cq&&/^[0-9a-f-]{36}$/i.test(cq)){ var cc=window.CHAT_CONVS.find(function(c){return c.id===cq;}); if(cc){ window.CHAT_ACTIVE=cc.id; window.CHAT_ACTIVE_SALON=cc.salon_id; window.CHAT_FILTER='tous'; } } }catch(_e){} }
  }catch(e){ console.warn('[chat] conversations',e&&e.message); }
}
function chatEstPage(){ return window._currentTab==='communication'&&window._currentSub==='chat'; }
function chatConv(id){ return (window.CHAT_CONVS||[]).find(function(c){return c.id===id;}); }
function chatNomSalon(sid){ var s=gSalon(sid); return s?s.nom:'Établissement '+String(sid||'').slice(0,8); }
function chatFiltrer(convs,f){
  return convs.filter(function(c){
    if(f==='nonlus') return (c.unread_count_admin||0)>0;
    if(f==='escalades') return c.escalade_bot&&c.status==='open';
    if(f==='ouverts') return c.status==='open';
    if(f==='attente') return c.status==='waiting';
    if(f==='resolus') return c.status==='resolved';
    return true;
  });
}
function chatListeVisible(){
  var q=(window.CHAT_SALON_SEARCH||'').toLowerCase().trim();
  var l=chatFiltrer(window.CHAT_CONVS||[],window.CHAT_FILTER);
  if(q) l=l.filter(function(c){ return chatNomSalon(c.salon_id).toLowerCase().indexOf(q)!==-1||String(c.subject||'').toLowerCase().indexOf(q)!==-1; });
  return l;
}
function chatStatutBadge(c){
  if(!c) return '';
  var m={open:['Ouvert','orange'],waiting:['En attente de l’établissement','blue'],resolved:['Résolu','gris']}[c.status]||[c.status,'gris'];
  return '<span class="badge badge-'+m[1]+'">'+saEsc(m[0])+'</span>';
}
function chatDuree(min){ if(min==null||isNaN(min)) return '—'; min=Number(min); if(min<60) return Math.round(min)+'\u00a0min'; if(min<1440) return lxNb(Math.round(min/6)/10,1)+'\u00a0h'; var _j=Math.round(min/144)/10; return lxNb(_j,1)+'\u00a0'+(_j>=2?'jours':'jour'); }
function chatDepuis(d){ if(!d) return '—'; return chatDuree((Date.now()-new Date(d).getTime())/60000); }

function rChat(){
  var vue=window.CHAT_VUE||'boite';
  var h='<div class="topbar"><h1>Boîte de réception</h1></div><div class="lx-onglets" id="chatVues" role="group" aria-label="Vues du support">';
  [['boite','Boîte'],['types','Réponses types'],['revue','Revue de l’assistant'],['stats','Statistiques']].forEach(function(t){
    h+='<button type="button" class="'+(vue===t[0]?'active':'')+'" data-lx-click="chatVue(\''+saJs(t[0])+'\')">'+t[1]+'</button>';
  });
  h+='</div>';
  if(vue==='types') return h+chatRTypesPage();
  if(vue==='revue') return h+chatRevuePage();
  if(vue==='stats') return h+chatStatsPage();
  return h+chatBoite();
}
function chatVue(v){ window.CHAT_VUE=v; render(); }

function chatBoite(){
  var convs=window.CHAT_CONVS||[], f=window.CHAT_FILTER;
  var h='<div id="chatStats" style="margin-bottom:10px">'+chatStatsMini()+'</div>';
  h+='<div class="lx-puces" role="group" aria-label="Filtres des conversations">';
  CHAT_FILTRES.forEach(function(kv){
    var n=chatFiltrer(convs,kv[0]).length;
    h+='<button type="button" aria-pressed="'+(f===kv[0])+'" class="'+(f===kv[0]?'active':'')+'" data-lx-click="lxChatFiltre(\''+saJs(kv[0])+'\')">'+kv[1]+(kv[0]!=='tous'&&kv[0]!=='resolus'&&n?' <b>'+n+'</b>':'')+'</button>';
  });
  h+='<button type="button" class="btn ic" title="Actualiser" aria-label="Actualiser les conversations" data-lx-click="lxChatRecharger()">'+lxIc('relire')+'</button></div>';
  h+='<div class="chatRech"><div class="search-box">'+lxIc('recherche')+'<input type="text" id="chatSearchSalon" aria-label="Filtrer par établissement ou sujet" placeholder="Filtrer par établissement ou sujet…" value="'+saEsc(window.CHAT_SALON_SEARCH||'')+'" data-lx-input="lxChatSalonRech(this.value)"></div>';
  h+='<div class="search-box">'+lxIc('recherche')+'<input type="text" id="chatSearchMsg" aria-label="Rechercher dans les messages" placeholder="Rechercher dans les messages (Entrée)…" value="'+saEsc(CHAT_RECH?CHAT_RECH.q:'')+'" data-lx-keydown="lxChatRechEntree(event,this)"></div></div>';
  h+='<div class="chatG'+(CHAT_MOBILE_CTX?' ctx':'')+(window.CHAT_ACTIVE?' conv':'')+'" id="chatG">';
  h+='<div class="chatListCol" id="chatList">'+chatListeHtml()+'</div>';
  h+='<div class="chatThreadCol" id="chatThreadCol">'+chatThreadColHtml()+'</div>';
  h+='<div class="chatCtxCol" id="chatCtx">'+chatCtxHtml()+'</div>';
  h+='</div>';
  h+='<div id="chatKbdAide" class="lx-mini"><span class="chatKbd">j</span> <span class="chatKbd">k</span> conversation suivante ou précédente · <span class="chatKbd">r</span> répondre · <span class="chatKbd">e</span> résoudre · <span class="chatKbd">/</span> réponses types · <span class="chatKbd">Ctrl</span> + <span class="chatKbd">Entrée</span> envoyer · <span class="chatKbd">Échap</span> quitter le champ</div>';
  setTimeout(function(){ chatApresRendu(); },30);
  return h;
}
function chatApresRendu(){
  chatInstallerClavier();
  if(!CHAT_STATS) chatChargerStats(false);
  if(window.CHAT_ACTIVE){
    loadChatThread();
    chatChargerCtx(window.CHAT_ACTIVE_SALON);
    chatRejoindreCanal(window.CHAT_ACTIVE);
    var i=document.getElementById('chatInput');
    if(i){ i.value=CHAT_DRAFT[window.CHAT_ACTIVE]||''; chatAjusterHauteur(i); }
  } else chatQuitterCanal();
}
function chatStatsMini(){
  var s=CHAT_STATS;
  if(!s) return '<div style="font-size:12px;color:var(--text3)">Statistiques…</div>';
  function c(t,v,col){ return '<div class="kpi"><div class="kpi-label">'+t+'</div><div style="font-size:16px;font-weight:600'+(col?';color:'+col:'')+'">'+v+'</div></div>'; }
  var sem=(s.par_semaine||[]); var der=sem.length?sem[sem.length-1].n:0;
  return '<div class="kpi-row" style="grid-template-columns:repeat(auto-fit,minmax(150px,1fr))">'
    +c('À traiter',lxNb(s.ouvertes||0)+' <span class="lx-mini">+ '+lxNb(s.en_attente_pro||0)+' en attente</span>',(s.ouvertes?'var(--orange)':null))
    +c('Non lus',saEsc(s.non_lus||0),(s.non_lus?'var(--red)':null))
    +c('Plus ancienne attente',s.plus_ancienne_attente?saEsc(chatDepuis(s.plus_ancienne_attente)):'—',(s.plus_ancienne_attente&&(Date.now()-new Date(s.plus_ancienne_attente))>4*3600e3?'var(--red)':null))
    +c('Première réponse (médiane)',saEsc(chatDuree(s.premiere_reponse_min_med)))
    +c('Résolution (médiane)',s.resolution_h_med==null?'—':saEsc(chatDuree(s.resolution_h_med*60)))
    +c('Cette semaine',lxPl(der,'conversation'))
    +'</div>';
}
async function chatChargerStats(rendre){
  try{ var r=await _sb.rpc('admin_support_stats',{p_jours:30}); if(!r.error) CHAT_STATS=r.data; }catch(e){}
  var el=document.getElementById('chatStats'); if(el) el.innerHTML=chatStatsMini();
  if(rendre&&chatEstPage()&&window.CHAT_VUE==='stats') render();
}

function chatListeHtml(){
  if(CHAT_RECH){
    var h='<div style="padding:8px 12px;border-bottom:1px solid var(--border);display:flex;justify-content:space-between;align-items:center;gap:6px"><b>Résultats pour « '+saEsc(CHAT_RECH.q)+' »</b><button type="button" class="tb-btn ic" title="Effacer la recherche" aria-label="Effacer la recherche" data-lx-click="lxChatRechEffacer()">'+lxIc('fermer')+'</button></div>';
    if(CHAT_RECH.charge) return h+'<div style="padding:16px;color:var(--text3);font-size:12px">Recherche…</div>';
    if(CHAT_RECH.err) return h+'<div style="padding:16px;color:var(--red);font-size:12px">'+saEsc(CHAT_RECH.err)+'</div>';
    if(!CHAT_RECH.res.length) return h+'<div style="padding:16px;color:var(--text3);font-size:12px">Aucun message trouvé.</div>';
    CHAT_RECH.res.forEach(function(x){
      h+='<button type="button" class="chatIt'+(window.CHAT_ACTIVE===x.conversation_id?' act':'')+'" data-lx-click="openChatConv(\''+saJs(x.conversation_id)+'\',\''+saJs(x.salon_id)+'\')"><span style="display:flex;justify-content:space-between;gap:6px"><b>'+saEsc(chatNomSalon(x.salon_id))+'</b><span class="lx-mini">'+saEsc(fmtD(x.le))+'</span></span><span class="lx-mini">'+(x.source==='note'?'Note interne : ':x.source==='bot'?'Assistant : ':x.source==='admin'?'Vous : ':'')+saEsc(x.extrait)+'</span></button>';
    });
    return h;
  }
  var l=chatListeVisible();
  if(!l.length) return '<div style="padding:24px;text-align:center;color:var(--text3);font-size:14px">Aucune conversation</div>';
  return l.map(function(c){
    var u=c.unread_count_admin||0;
    return '<button type="button" class="chatIt'+(window.CHAT_ACTIVE===c.id?' act':'')+'"'+(window.CHAT_ACTIVE===c.id?' aria-current="true"':'')+' data-conv="'+saEsc(c.id)+'" data-lx-click="openChatConv(\''+saJs(c.id)+'\',\''+saJs(c.salon_id)+'\')">'
      +'<span style="display:flex;gap:6px"><b style="flex:1;min-width:0;overflow-wrap:anywhere">'+saEsc(chatNomSalon(c.salon_id))+'</b>'+(u?'<span class="sb-badge" title="Messages non lus">'+saEsc(u)+'</span>':'')+'</span>'
      +'<span style="color:var(--text2)">'+saEsc(c.subject||'Conversation')+'</span>'
      +'<span style="display:flex;gap:6px;align-items:center;margin-top:5px;flex-wrap:wrap">'+chatStatutBadge(c)+(c.escalade_bot&&c.status!=='resolved'?'<span class="badge badge-red" title="L’assistant a transmis la conversation à l’équipe">Transmis</span>':'')+(c.bot_active?'<span class="badge badge-blue">Assistant actif</span>':'')+'<span class="lx-mini" style="margin-left:auto">il y a '+saEsc(chatDepuis(c.last_message_at||c.created_at))+'</span></span>'
      +'</button>';
  }).join('');
}
function chatRenderListe(){ var el=document.getElementById('chatList'); if(el) el.innerHTML=chatListeHtml(); }
async function chatRechercher(q){
  q=String(q||'').trim();
  if(q.length<2){ CHAT_RECH=null; chatRenderListe(); return; }
  CHAT_RECH={q:q,res:[],charge:true}; chatRenderListe();
  try{ var r=await _sb.rpc('admin_support_recherche',{p_q:q}); if(r.error) CHAT_RECH.err=lxPanne(r.error.message); else CHAT_RECH.res=r.data||[]; }
  catch(e){ CHAT_RECH.err=lxPanne(e.message); }
  CHAT_RECH.charge=false; chatRenderListe();
}

function chatThreadColHtml(){
  if(!window.CHAT_ACTIVE) return '<div style="flex:1;display:flex;align-items:center;justify-content:center;color:var(--text3);font-size:14px;padding:20px;text-align:center">Sélectionnez une conversation<br><span class="lx-hide-mobile" style="font-size:12px">(ou <span class="chatKbd">j</span> pour ouvrir la première)</span></div>';
  var c=chatConv(window.CHAT_ACTIVE)||{};
  var h='<div id="chatHead">'+chatHeadHtml(c)+'</div>';
  h+='<div id="chatThread"><div class="lx-mini">Chargement…</div></div>';
  h+='<div id="chatTyping" style="min-height:16px;padding:0 14px;font-size:12px;color:var(--gold)"></div>';
  var _vide=!((CHAT_DRAFT[window.CHAT_ACTIVE]||"").trim());
  h+='<div class="chatSaisie'+(CHAT_NOTE_MODE?' note':'')+'">';
  h+='<div class="lx-onglets" role="group" aria-label="Type de message"><button type="button" id="chatModeRep" class="'+(CHAT_NOTE_MODE?'':'active')+'" data-lx-click="chatMode(false)">Réponse</button><button type="button" id="chatModeNote" class="'+(CHAT_NOTE_MODE?'active':'')+'" data-lx-click="chatMode(true)">'+lxIc('cadenas')+'Note interne</button><span class="lx-mini lx-hide-mobile" style="margin:auto 0 auto auto">'+(CHAT_NOTE_MODE?'Visible uniquement par l’équipe Luxyra':'« / » pour une réponse type')+'</span></div>';
  h+='<div id="chatFichiers" style="display:flex;gap:6px;flex-wrap:wrap"></div>';
  h+='<div id="chatIaProp"></div>'; // 02/11/2026 : proposition « Corriger » / « Améliorer »
  h+='<div style="position:relative"><div id="chatAc" style="display:none"></div><textarea id="chatInput" rows="2" maxlength="4000" aria-label="'+(CHAT_NOTE_MODE?'Note interne':'Votre réponse')+'" placeholder="'+(CHAT_NOTE_MODE?'Visible uniquement par l’équipe Luxyra…':'Votre réponse…')+'" data-lx-input="chatSurSaisie(this)" data-lx-keydown="chatTouchesSaisie(event)" data-lx-paste="chatColler(event)"></textarea></div>';
  h+='<div class="chatBas"><label class="tb-btn ic" title="Joindre une image ou un PDF (5 Mo maximum)">'+lxIc('trombone')+'<input type="file" id="chatFile" aria-label="Joindre une image ou un PDF (5 Mo maximum)" accept="image/png,image/jpeg,image/webp,application/pdf" multiple data-lx-change="lxChatFichiers(this)"></label>';
  h+='<button type="button" class="tb-btn chat-ia lx-hide-mobile" id="chatIaCorr" '+(_vide?'disabled ':'')+'title="Corriger les fautes (orthographe, accents, ponctuation) sans reformuler" data-lx-click="chatIa(\'corriger\')">'+lxIc('plume')+'Corriger</button><button type="button" class="tb-btn chat-ia lx-hide-mobile" id="chatIaAmel" '+(_vide?'disabled ':'')+'title="Même sens, phrase plus claire et plus professionnelle" data-lx-click="chatIa(\'ameliorer\')">'+lxIc('plume')+'Améliorer</button>';
  h+='<button type="button" class="tb-btn chatTel" style="flex:1" data-lx-click="lxChatRedaction()">'+lxIc('plume')+'Aide à la rédaction</button>';
  h+='<button type="button" class="tb-btn primary" id="chatSendBtn" data-lx-click="sendChatMsg()">Envoyer</button></div></div>';
  return h;
}
var CHAT_STATUTS=[['open','Ouvert'],['waiting','En attente de l’établissement'],['resolved','Résolu']];
function chatStatutOptions(c){ return CHAT_STATUTS.map(function(o){ return '<option value="'+o[0]+'"'+(c.status===o[0]?' selected':'')+'>'+o[1]+'</option>'; }).join(''); }
function chatHeadHtml(c){
  var h='<div class="chatHd"><button type="button" class="tb-btn ic chatTel" title="Revenir aux conversations" aria-label="Revenir aux conversations" data-lx-click="lxChatFermer()">'+lxIc('gauche')+'</button>';
  h+='<div class="n"><h3>'+saEsc(chatNomSalon(c.salon_id))+'</h3><div class="lx-mini">'+saEsc(c.subject||'Conversation')+'</div>'+(CHAT_PRO_PRESENT?'<div class="lx-mini ok">Présent dans la conversation</div>':'')+'</div>';
  h+='<button type="button" class="tb-btn ic chatTel" title="Statut, assistant et établissement" aria-label="Statut, assistant et établissement" aria-haspopup="dialog" data-lx-click="lxChatOptions()">'+lxIc('points')+'</button>';
  h+='<div class="lx-li lx-hide-mobile"><select id="chatStatut" aria-label="Statut de la conversation" data-lx-change="chatChangerStatut(this.value)">'+chatStatutOptions(c)+'</select>';
  if(c.bot_active===false) h+='<button type="button" class="tb-btn" title="L’assistant répondra de nouveau aux prochains messages de l’établissement" data-lx-click="chatReactiverBot()">'+lxIc('assistant')+'Réactiver l’assistant</button>';
  else h+='<span class="badge badge-blue">Assistant actif</span>';
  if(c.status!=='resolved') h+='<button type="button" class="tb-btn" title="Marquer comme résolue (touche e)" data-lx-click="resolveChatConv()">'+lxIc('valide')+'Résolu</button>';
  h+='<button type="button" class="tb-btn chatCtxBtn" data-lx-click="lxChatCtx(2)">Établissement</button></div></div>';
  if(c.escalade_bot&&c.status!=='resolved') h+='<div class="lx-mini at" style="margin-top:6px">Transmis à l’équipe'+(c.escalade_le?' le '+saEsc(lxFmtParis(c.escalade_le,true)):'')+saEsc({bot:', l’assistant n’avait pas la réponse',demande_pro:', à la demande de l’établissement',erreur_bot:', après une erreur de l’assistant',piece_jointe:', après l’envoi d’une image (l’assistant ne lit pas les images)'}[c.escalade_motif]||'')+'</div>';
  return h;
}
// Téléphone (28/12/2026, n° 33) : les commandes de la conversation et l'aide à la rédaction sont dans deux fenêtres.
function lxChatOptions(){
  var c=chatConv(window.CHAT_ACTIVE); if(!c) return;
  var h='<label class="lx-ch" style="margin-bottom:10px">Statut<select data-lx-change="lxChatOption(\'statut\',this.value)">'+chatStatutOptions(c)+'</select></label>';
  var o=function(v,ic,t){ return '<button type="button" class="lx-opt" data-lx-click="lxChatOption(\''+v+'\')">'+lxIc(ic)+t+'</button>'; };
  if(c.status!=='resolved') h+=o('resoudre','valide','Marquer comme résolue');
  h+=c.bot_active===false?o('assistant','assistant','Réactiver l’assistant automatique'):'<div class="lx-opt" style="cursor:default">'+lxIc('assistant')+'Assistant automatique actif</div>';
  h+=o('etablissement','fiche','Voir les informations de l’établissement');
  _lxAdminOpenModal(_lxAdminShellHtml({title:'Conversation',body:h}));
}
function lxChatRedaction(){
  var t=document.getElementById('chatInput'), vide=!(t&&t.value.trim())||!!CHAT_IA.enCours;
  var o=function(v,ic,x,d){ return '<button type="button" class="lx-opt" '+(d?'disabled style="opacity:.6" ':'')+'data-lx-click="lxChatOption(\''+v+'\')">'+lxIc(ic)+x+'</button>'; };
  _lxAdminOpenModal(_lxAdminShellHtml({title:'Aide à la rédaction',body:(vide?'<p class="lx-mini">Écrivez d’abord votre message pour le corriger ou l’améliorer.</p>':'')+o('corriger','plume','Corriger les fautes, sans reformuler',vide)+o('ameliorer','plume','Améliorer la phrase, même sens',vide)+(CHAT_NOTE_MODE?'':o('types','fiche','Insérer une réponse type'))}));
}
function lxChatOption(v,x){
  _lxAdminCloseModal();
  if(v==='statut') return chatChangerStatut(x);
  if(v==='resoudre') return resolveChatConv();
  if(v==='assistant') return chatReactiverBot();
  if(v==='etablissement') return lxChatCtx(1);
  if(v==='corriger'||v==='ameliorer') return chatIa(v);
  if(v==='types') return chatOuvrirTypes();
}
function chatOuvrirTypes(){ var t=document.getElementById('chatInput'); if(!t) return; t.focus(); t.value=(t.value&&!/\s$/.test(t.value)?t.value+' ':t.value)+'/'; t.setSelectionRange(t.value.length,t.value.length); chatSurSaisie(t); }
function chatRenderHead(){ var el=document.getElementById('chatHead'); var c=chatConv(window.CHAT_ACTIVE); if(el&&c) el.innerHTML=chatHeadHtml(c); }
function chatMode(note){ CHAT_NOTE_MODE=!!note; var i=document.getElementById('chatInput'); if(i) CHAT_DRAFT[window.CHAT_ACTIVE]=i.value; var col=document.getElementById('chatThreadCol'); if(col){ col.innerHTML=chatThreadColHtml(); loadChatThread(); var j=document.getElementById('chatInput'); if(j){ j.value=CHAT_DRAFT[window.CHAT_ACTIVE]||''; j.focus(); } chatRenderFichiers(); } }

async function chatMajConv(patch){
  var id=window.CHAT_ACTIVE; if(!id) return false;
  var r=await _sb.from('support_conversations').update(patch).eq('id',id).select('*');
  if(r.error||!r.data||!r.data.length){ (await lxAlert('Conversation non modifiée : '+((r.error&&r.error.message)||'aucune ligne (droits ? double authentification ?)'))); return false; }
  // 03/11/2026 (audit E M3) : changement de conversation tracé (identifiants et champs seulement, jamais le contenu)
  try{ lxJournal("SUPPORT_CONVERSATION_MAJ",{salon:r.data[0].salon_id||null,cible:"support_conversations:"+id,details:"Champs : "+Object.keys(patch).join(", ")}); }catch(_){}
  var k=(window.CHAT_CONVS||[]).findIndex(function(c){return c.id===id;}); if(k>=0) window.CHAT_CONVS[k]=r.data[0];
  return true;
}
async function chatChangerStatut(st){
  var patch={status:st};
  if(st==='resolved'){ patch.resolved_at=new Date().toISOString(); patch.resolved_by='admin'; } else { patch.resolved_at=null; patch.resolved_by=null; }
  if(await chatMajConv(patch)){ chatRenderHead(); chatRenderListe(); chatChargerStats(false); }
  else chatRenderHead();
}
async function resolveChatConv(){ if(!window.CHAT_ACTIVE) return; await chatChangerStatut('resolved'); }
async function chatReactiverBot(){
  var c=chatConv(window.CHAT_ACTIVE); if(!c) return;
  if(!(await lxConfirm('L’assistant automatique répondra de nouveau aux prochains messages de cet établissement dans cette conversation.',{titre:'Réactiver l’assistant',ok:'Réactiver'}))) return;
  if(await chatMajConv({bot_active:true,escalade_bot:false,escalade_motif:null,escalade_le:null})){
    saJournal(c.salon_id,'SUPPORT_BOT_REACTIVE','Conversation '+c.id);
    chatRenderHead(); chatRenderListe();
  }
}
async function openChatConv(convId,salonId){
  if(window.CHAT_ACTIVE){ var i0=document.getElementById('chatInput'); if(i0) CHAT_DRAFT[window.CHAT_ACTIVE]=i0.value; }
  if(window.CHAT_ACTIVE!==convId){ CHAT_FICHIERS=[]; CHAT_PRO_LU=null; CHAT_PRO_ECRIT=0; CHAT_PRO_PRESENT=false; }
  if(window.CHAT_ACTIVE!==convId) window.CHAT_LIMITE=null;
  window.CHAT_ACTIVE=convId; window.CHAT_ACTIVE_SALON=salonId;
  if(!chatConv(convId)) await loadChatConvs();
  var g=document.getElementById('chatG');
  if(g&&chatEstPage()&&window.CHAT_VUE==='boite'){
    var col=document.getElementById('chatThreadCol'); if(col) col.innerHTML=chatThreadColHtml();
    var ctx=document.getElementById('chatCtx'); if(ctx) ctx.innerHTML=chatCtxHtml();
    chatRenderListe();
    if(window.innerWidth<=900) render(); else chatApresRendu();
  } else { window.CHAT_VUE='boite'; if(chatEstPage()) render(); else nav('communication','chat'); }
}
// 26/12/2026 (revue, n° 3) : seuls les messages RÉELLEMENT affichés passent « lu » (par leur identifiant) ; le compteur de la
// conversation = ce qui reste non lu dans la base (un message arrivé entre-temps ou plus ancien que l'affichage reste non lu).
async function lxMarquerLus(convId, affiches){
  var ids=(affiches||[]).filter(function(m){ return m.sender!=='admin'&&!m.read_by_admin; }).map(function(m){ return m.id; });
  for(var i=0;i<ids.length;i+=100){ var r=await _sb.from('support_messages').update({read_by_admin:true}).in('id',ids.slice(i,i+100)); if(r&&r.error) throw new Error(r.error.message); }
  var n=await _sb.from('support_messages').select('id',{count:'exact',head:true}).eq('conversation_id',convId).eq('sender','client').eq('read_by_admin',false);
  if(n.error||n.count==null) throw new Error((n.error&&n.error.message)||'compte des non lus impossible');
  var u=await _sb.from('support_conversations').update({unread_count_admin:n.count}).eq('id',convId); if(u&&u.error) throw new Error(u.error.message);
  (affiches||[]).forEach(function(m){ if(ids.indexOf(m.id)>=0) m.read_by_admin=true; });
  var c=chatConv(convId); if(c) c.unread_count_admin=n.count;
  var unread=0;(window.CHAT_CONVS||[]).forEach(function(x){if(x.status!=='resolved')unread+=(x.unread_count_admin||0);});
  window.ADMIN_UNREAD_CHAT=unread; var b=document.getElementById('badgeChat'); if(b) b.textContent=unread||'';
  return n.count;
}
async function chatMarquerLu(convId){
  try{ await lxMarquerLus(convId, CHAT_MSGS); }catch(e){ console.warn('[chat] lu',e&&e.message); return; }
  chatRenderListe();
  chatDiffuser('lu',{at:new Date().toISOString()});
}
async function loadChatThread(){
  var conv=window.CHAT_ACTIVE; if(!conv) return;
  var el=document.getElementById('chatThread'); if(!el) return;
  try{
    var r=await Promise.all([
      // 2026-10-31 (lot A, F2) : les PLUS RÉCENTS d'abord (avant : les 500 plus anciens, les nouveaux étaient coupés)
      _sb.from('support_messages').select('*',{count:'exact'}).eq('conversation_id',conv).order('created_at',{ascending:false}).limit(window.CHAT_LIMITE||300),
      _sb.from('support_notes').select('*').eq('conversation_id',conv).order('created_at',{ascending:false}).limit(window.CHAT_LIMITE||300)
    ]);
    if(conv!==window.CHAT_ACTIVE) return;
    if(r[0].error) throw r[0].error;
    CHAT_MSGS=(r[0].data||[]).slice().reverse(); CHAT_NOTES=((r[1]&&!r[1].error&&r[1].data)||[]).slice().reverse();
    window.CHAT_MSGS_TOTAL=(r[0].count==null?CHAT_MSGS.length:r[0].count);
    chatRenderThread();
    var _cv=chatConv(conv); if((CHAT_MSGS.some(function(m){return m.sender!=='admin'&&!m.read_by_admin;})||(_cv&&_cv.unread_count_admin>0))&&document.visibilityState!=='hidden'){ // 07/11 : compteur resté à 1 alors que tout était lu
      chatMarquerLu(conv);
    }
  }catch(e){ el.innerHTML='<div style="color:var(--red);font-size:12px">Erreur chargement : '+saEsc(lxPanne(e&&e.message||e))+'</div>'; }
}
function chatRenderThread(){
  var el=document.getElementById('chatThread'); if(!el) return;
  var bas=(el.scrollHeight-el.scrollTop-el.clientHeight)<80;
  var items=CHAT_MSGS.map(function(m){return {t:'m',d:m.created_at,m:m};}).concat(CHAT_NOTES.map(function(n){return {t:'n',d:n.created_at,m:n};}));
  items.sort(function(a,b){return new Date(a.d)-new Date(b.d);});
  var luPro=CHAT_PRO_LU?new Date(CHAT_PRO_LU).getTime():0;
  var jour='';
  el.innerHTML=items.length?items.map(function(it){
    var m=it.m, dt=new Date(it.d), j=dt.toLocaleDateString('fr-FR',{weekday:'long',day:'2-digit',month:'2-digit',year:'numeric'});
    var sep=''; if(j!==jour){ jour=j; sep='<div style="align-self:center;font-size:12px;color:var(--text3);margin:6px 0">'+saEsc(j)+'</div>'; }
    var hh=dt.toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'});
    if(it.t==='n') return sep+'<div class="chatBul nt"><em>Note interne, invisible pour l’établissement</em><div style="white-space:pre-line">'+saEsc(m.contenu||'')+'</div><time>'+hh+'</time></div>';
    var mine=(m.sender==='admin'), bot=(m.sender==='bot');
    var lu=mine&&(m.read_by_client||(luPro&&luPro>=dt.getTime()));
    var ticks=mine?' · '+(lu?'Lu':'Envoyé'):'';
    var auteur=mine?'':(bot?'<em>Assistant automatique'+(m.bot_avis===-1?' · jugé pas utile':m.bot_avis===1?' · jugé utile':'')+'</em>':'<em>Établissement</em>');
    var txt=saEsc(m.message||''); if(bot) txt=txt.replace(/\*\*([^*\n]{1,120})\*\*/g,'<strong>$1</strong>');
    return sep+'<div class="chatBul'+(mine?' moi':(bot?' as':''))+'">'+auteur+(txt?'<div style="white-space:pre-line">'+txt+'</div>':'')+chatPiecesHtml(m.pieces)+'<time>'+hh+ticks+'</time></div>';
  }).join(''):'<div style="color:var(--text3);font-size:12px">Aucun message.</div>';
  if((window.CHAT_MSGS_TOTAL||0)>CHAT_MSGS.length) el.insertAdjacentHTML('afterbegin','<div style="text-align:center;margin:6px 0"><button class="tb-btn" data-lx-click="lxChatPlus()">'+lxPl(window.CHAT_MSGS_TOTAL-CHAT_MSGS.length,'message plus ancien','messages plus anciens')+'</button></div>');
  chatSignerPieces(el);
  if(bas||!el.dataset.vu){ el.scrollTop=el.scrollHeight; el.dataset.vu='1'; }
}
// ---- Pièces jointes (stockage privé « support-pieces », liens signés 10 min) ----
function chatPiecesHtml(p){
  if(!Array.isArray(p)||!p.length) return '';
  return '<div>'+p.map(function(x){
    var ch=String(x&&x.chemin||''); if(!/^[0-9a-f-]{36}\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.(png|jpe?g|webp|pdf)$/i.test(ch)) return '';
    var nom=saEsc(x.nom||'pièce jointe'), taille=x.taille?' · '+Math.max(1,Math.round(x.taille/1024))+' Ko':'';
    if(x.type==='application/pdf') return '<button type="button" class="chatPj" data-pj="'+saEsc(ch)+'" data-lx-click="chatOuvrirPiece(this.dataset.pj)">'+lxIc('fiche')+nom+saEsc(taille)+'</button>';
    return '<button type="button" class="chatPj" title="'+nom+'" aria-label="Ouvrir l’image '+nom+'" data-pj="'+saEsc(ch)+'" data-lx-click="chatOuvrirPiece(this.dataset.pj)"><img alt="" data-pj="'+saEsc(ch)+'" src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7"></button>';
  }).join('')+'</div>';
}
async function chatUrlsSignees(chemins){
  var maint=Date.now(), manque=chemins.filter(function(c){ var u=CHAT_URLS[c]; return !u||u.exp<maint+60000; });
  if(manque.length){
    try{
      var r=await _sb.storage.from('support-pieces').createSignedUrls(manque,600);
      (r.data||[]).forEach(function(x){ if(x&&x.signedUrl&&x.path) CHAT_URLS[x.path]={url:x.signedUrl,exp:maint+600000}; });
    }catch(e){ console.warn('[chat] liens signés',e&&e.message); }
  }
  var o={}; chemins.forEach(function(c){ if(CHAT_URLS[c]) o[c]=CHAT_URLS[c].url; }); return o;
}
async function chatSignerPieces(root){
  var imgs=root.querySelectorAll('img[data-pj]'); if(!imgs.length) return;
  var ch=[]; imgs.forEach(function(i){ ch.push(i.dataset.pj); });
  var u=await chatUrlsSignees(ch);
  imgs.forEach(function(i){ var x=u[i.dataset.pj]; if(x&&/^https:\/\//.test(x)) i.src=x; else i.alt='Image indisponible'; });
}
async function chatOuvrirPiece(ch){
  var w=window.open('about:blank','_blank');
  var u=(await chatUrlsSignees([ch]))[ch];
  if(!u||!/^https:\/\//.test(u)){ if(w) w.close(); (await lxAlert('Pièce jointe inaccessible')); return; }
  if(w){ try{ w.opener=null; }catch(_e){} w.location.href=u; } else location.href=u;
}
// Contrôle du fichier : type annoncé ET signature réelle (PNG, JPEG, WebP, PDF) ; jamais HTML / SVG.
async function chatTypeReel(f){
  try{
    var b=new Uint8Array(await f.slice(0,12).arrayBuffer());
    if(b[0]===0x89&&b[1]===0x50&&b[2]===0x4E&&b[3]===0x47) return 'image/png';
    if(b[0]===0xFF&&b[1]===0xD8&&b[2]===0xFF) return 'image/jpeg';
    if(b[0]===0x52&&b[1]===0x49&&b[2]===0x46&&b[3]===0x46&&b[8]===0x57&&b[9]===0x45&&b[10]===0x42&&b[11]===0x50) return 'image/webp';
    if(b[0]===0x25&&b[1]===0x50&&b[2]===0x44&&b[3]===0x46) return 'application/pdf';
  }catch(e){}
  return null;
}
async function chatAjouterFichiers(files){
  var l=Array.prototype.slice.call(files||[]);
  for(var k=0;k<l.length;k++){
    var f=l[k];
    if(CHAT_FICHIERS.length>=5){ (await lxAlert('5 pièces jointes maximum par message')); break; }
    if(f.size>5*1024*1024){ (await lxAlert('« '+f.name+' » dépasse 5 Mo')); continue; }
    var t=await chatTypeReel(f);
    if(!t||!CHAT_TYPES_OK[t]){ (await lxAlert('« '+f.name+' » : seules les images (PNG, JPEG, WebP) et les PDF sont acceptés')); continue; }
    CHAT_FICHIERS.push({f:f,type:t,nom:String(f.name||('capture.'+CHAT_TYPES_OK[t])).slice(0,120)});
  }
  chatRenderFichiers();
}
function chatColler(ev){
  var it=ev.clipboardData&&ev.clipboardData.items; if(!it) return;
  var fs=[]; for(var k=0;k<it.length;k++){ if(it[k].kind==='file'){ var f=it[k].getAsFile(); if(f) fs.push(f); } }
  if(fs.length){ ev.preventDefault(); chatAjouterFichiers(fs); }
}
function chatRenderFichiers(){
  var el=document.getElementById('chatFichiers'); if(!el) return;
  el.innerHTML=CHAT_FICHIERS.map(function(x,i){ return '<span style="font-size:12px;background:var(--bg3);border:1px solid var(--border);padding:3px 8px;margin-bottom:6px">'+(x.type==='application/pdf'?'':'')+saEsc(x.nom)+' <button type="button" class="lx-lien" data-lx-click="lxChatRetirerFichier('+saNum(i)+')">Retirer</button></span>'; }).join('');
}
function chatUuid(){ if(window.crypto&&crypto.randomUUID) return crypto.randomUUID(); var b=crypto.getRandomValues(new Uint8Array(16)); b[6]=(b[6]&15)|64; b[8]=(b[8]&63)|128; var h=Array.prototype.map.call(b,function(x){return ('0'+x.toString(16)).slice(-2);}).join(''); return h.slice(0,8)+'-'+h.slice(8,12)+'-'+h.slice(12,16)+'-'+h.slice(16,20)+'-'+h.slice(20); }
async function chatTeleverser(salonId,convId){
  var out=[];
  for(var k=0;k<CHAT_FICHIERS.length;k++){
    var x=CHAT_FICHIERS[k], ch=salonId+'/'+convId+'/'+chatUuid()+'.'+CHAT_TYPES_OK[x.type];
    var r=await _sb.storage.from('support-pieces').upload(ch,x.f,{contentType:x.type,upsert:false,cacheControl:'3600'});
    if(r.error){
      // 03/11/2026 (audit E M4) : on retire les fichiers déjà envoyés de ce lot (sinon fichiers orphelins sans message)
      try{ if(out.length) await _sb.storage.from('support-pieces').remove(out.map(function(o){return o.chemin;})); }catch(_){}
      throw new Error('« '+x.nom+' » non envoyé : '+r.error.message);
    }
    out.push({chemin:ch,nom:x.nom,type:x.type,taille:x.f.size});
  }
  return out;
}

// ===== 02/11/2026 : « ✨ Corriger » / « ✍️ Améliorer » la réponse (edge lx-texte-support, admin seulement) =====
// Rien n'est envoyé au client sans clic sur « Utiliser et envoyer » (ou « Envoyer »).
var CHAT_IA = { mode: null, original: "", propose: "" };
function chatIaEtat(){
  var t=document.getElementById('chatInput'), vide=!(t&&t.value.trim());
  ['chatIaCorr','chatIaAmel'].forEach(function(id){ var b=document.getElementById(id); if(b){ b.disabled=vide||!!CHAT_IA.enCours; b.style.opacity=b.disabled?'.45':'1'; } });
}
function chatIaDiffHtml(a,b){
  // différence mot à mot (plus longue sous-suite commune) : retiré = rouge barré, ajouté = vert
  var A=String(a).split(/(\s+)/), B=String(b).split(/(\s+)/), n=A.length, m=B.length;
  if(n*m>250000) return '<span style="color:var(--green)">'+saEsc(b).replace(/\n/g,'<br>')+'</span>';
  var L=[]; for(var i=0;i<=n;i++){ L.push(new Array(m+1).fill(0)); }
  for(var i2=n-1;i2>=0;i2--) for(var j2=m-1;j2>=0;j2--) L[i2][j2]=(A[i2]===B[j2])?L[i2+1][j2+1]+1:Math.max(L[i2+1][j2],L[i2][j2+1]);
  var h='', i3=0, j3=0, nb=0;
  var del=function(x){ if(/^\s+$/.test(x)) return ''; nb++; return '<del style="color:var(--red)">'+saEsc(x)+'</del>'; };
  var ins=function(x){ if(/^\s+$/.test(x)) return saEsc(x).replace(/\n/g,'<br>'); return '<ins style="color:var(--green);text-decoration:none;border-bottom:1px dotted var(--green)">'+saEsc(x)+'</ins>'; };
  while(i3<n&&j3<m){
    if(A[i3]===B[j3]){ h+=saEsc(A[i3]).replace(/\n/g,'<br>'); i3++; j3++; }
    else if(L[i3+1][j3]>=L[i3][j3+1]){ h+=del(A[i3]); i3++; }
    else { h+=ins(B[j3]); j3++; }
  }
  while(i3<n){ h+=del(A[i3]); i3++; } while(j3<m){ h+=ins(B[j3]); j3++; }
  CHAT_IA.nbCorr=nb; return h;
}
async function chatIa(mode){
  var t=document.getElementById('chatInput'), zone=document.getElementById('chatIaProp');
  if(!t||!zone) return; var txt=t.value.trim();
  if(!txt){ chatIaEtat(); return; }
  if(CHAT_IA.enCours) return;
  CHAT_IA={ mode:mode, original:txt, propose:"", enCours:true }; chatIaEtat();
  zone.innerHTML='<div style="margin:6px 0;padding:10px;border:1px solid var(--gold2);font-size:12px;color:var(--gold)">'+(mode==='corriger'?'Correction en cours…':'Amélioration en cours…')+'</div>';
  try{
    var jt=await lxAdminJeton();
    var r=await fetch((window.SUPABASE_URL||"https://kxdgjtvrkwugbifgppai.supabase.co")+"/functions/v1/lx-texte-support",{method:"POST",headers:{"Content-Type":"application/json","Authorization":"Bearer "+jt,"apikey":SUPABASE_KEY},body:JSON.stringify({mode:mode,texte:txt})});
    var j=await r.json().catch(function(){return {};});
    if(!r.ok||!j.texte) throw new Error(j.error||("Service momentanément indisponible"));
    CHAT_IA.propose=String(j.texte);
    chatIaAfficher();
  }catch(e){
    zone.innerHTML='<div style="margin:6px 0;padding:10px;border:1px solid var(--red);font-size:12px;color:var(--red)">'+saEsc(lxPanne(e.message||'Erreur'))+' — votre message n\'a pas été modifié.</div>';
  }finally{ CHAT_IA.enCours=false; chatIaEtat(); }
}
function chatIaAfficher(){
  var zone=document.getElementById('chatIaProp'); if(!zone) return;
  var same=CHAT_IA.propose.trim()===CHAT_IA.original.trim();
  var rendu=(CHAT_IA.mode==='corriger')?chatIaDiffHtml(CHAT_IA.original,CHAT_IA.propose):saEsc(CHAT_IA.propose).replace(/\n/g,'<br>');
  var titre=(CHAT_IA.mode==='corriger')?(same?'Aucune faute trouvée':'Proposition corrigée : '+lxPl(CHAT_IA.nbCorr||0,'correction')):'Proposition améliorée';
  var h='<div style="margin:6px 0;padding:10px;border:1.5px solid var(--gold);background:var(--gold-bg)">';
  h+='<div style="font-size:12px;color:var(--gold);font-weight:800;margin-bottom:6px">'+titre+'</div>';
  h+='<div style="font-size:14px;line-height:1.5;margin-bottom:8px">'+rendu+'</div>';
  h+='<textarea id="chatIaTexte" rows="3" maxlength="4000" style="width:100%" title="Vous pouvez retoucher le texte avant de l\'envoyer">'+saEsc(CHAT_IA.propose)+'</textarea>';
  h+='<div style="display:flex;gap:6px;margin-top:6px;flex-wrap:wrap"><button class="tb-btn" data-lx-click="chatIaGarder()">Garder la mienne</button><button class="tb-btn" data-lx-click="chatIaReprendre()">Remplacer sans envoyer</button><button class="tb-btn primary" data-lx-click="chatIaUtiliser()">Utiliser et envoyer</button></div>';
  h+='</div>';
  zone.innerHTML=h;
  var _col=document.getElementById('chatThreadCol'); if(_col) _col.scrollTop=_col.scrollHeight; // la proposition et « Envoyer » restent à l'écran
}
function chatIaGarder(){ var z=document.getElementById('chatIaProp'); if(z) z.innerHTML=''; CHAT_IA={mode:null,original:"",propose:""}; var t=document.getElementById('chatInput'); if(t) t.focus(); chatIaEtat(); }
function chatIaReprendre(){
  var t=document.getElementById('chatInput'), p=document.getElementById('chatIaTexte'); if(!t||!p) return;
  t.value=p.value; CHAT_DRAFT[window.CHAT_ACTIVE]=t.value; try{ chatAjusterHauteur(t); }catch(_){}
  chatIaGarder();
}
async function chatIaUtiliser(){
  var t=document.getElementById('chatInput'), p=document.getElementById('chatIaTexte'); if(!t||!p) return;
  var v=p.value.trim(); if(!v) return;
  t.value=v; CHAT_DRAFT[window.CHAT_ACTIVE]=v;
  var z=document.getElementById('chatIaProp'); if(z) z.innerHTML=''; CHAT_IA={mode:null,original:"",propose:""};
  await sendChatMsg();
}

async function sendChatMsg(){
  var i=document.getElementById('chatInput'), conv=window.CHAT_ACTIVE, c=chatConv(conv);
  if(!i||!conv||!c) return;
  var msg=i.value.trim();
  if(!msg&&!CHAT_FICHIERS.length) return;
  if(window._lxEnvoiSupport) return; window._lxEnvoiSupport=true; // 26/12/2026 (revue, n° 13) : un seul envoi à la fois, souris ou clavier
  var btn=document.getElementById('chatSendBtn'); if(btn) btn.disabled=true;
  try{
    if(CHAT_NOTE_MODE){
      if(!msg) return;
      var rn=await _sb.from('support_notes').insert({conversation_id:conv,salon_id:c.salon_id,contenu:msg}).select('*');
      if(rn.error||!rn.data||!rn.data.length){ (await lxAlert('Note non enregistrée : '+((rn.error&&rn.error.message)||'droits ?'))); return; }
      if(window.CHAT_ACTIVE===conv&&!CHAT_NOTES.some(function(x){return x.id===rn.data[0].id;})) CHAT_NOTES.push(rn.data[0]);
      try{ lxJournal("SUPPORT_NOTE",{salon:c.salon_id,cible:"support_conversations:"+conv,details:"Note interne ajoutée"}); }catch(_){}
    }else{
      var pieces=CHAT_FICHIERS.length?await chatTeleverser(c.salon_id,conv):[];
      var _lxNettoyer=async function(){ try{ if(pieces.length) await _sb.storage.from('support-pieces').remove(pieces.map(function(p){return p.chemin;})); }catch(_){} };
      // une réponse humaine coupe le bot ; le statut passe à « en attente du pro » (déclencheur fn_touch_support_conv)
      var rI=await _sb.from('support_messages').insert({salon_id:c.salon_id,conversation_id:conv,sender:'admin',message:msg,pieces:pieces,read_by_admin:true,read_by_client:false}).select('*');
      if(rI.error||!rI.data||!rI.data.length){ await _lxNettoyer(); (await lxAlert('Message non envoyé : '+((rI.error&&rI.error.message)||'aucune ligne'))); return; }
      // 27/12/2026 (m11) : conversation changée pendant l'envoi : la réponse n'est pas ajoutée à celle qui est affichée
      if(window.CHAT_ACTIVE===conv){ if(!CHAT_MSGS.some(function(x){return x.id===rI.data[0].id;})) CHAT_MSGS.push(rI.data[0]); CHAT_FICHIERS=[]; chatRenderFichiers(); }
      try{ lxJournal("SUPPORT_REPONSE",{salon:c.salon_id,cible:"support_conversations:"+conv,details:"Réponse envoyée"+(pieces.length?" ("+pieces.length+" pièce(s) jointe(s))":"")}); }catch(_){}
      if(c.bot_active!==false){ var rU=await _sb.from('support_conversations').update({bot_active:false}).eq('id',conv); if(rU&&rU.error) console.warn('[chat] maj conversation',rU.error); }
    }
    CHAT_DRAFT[conv]='';
    if(window.CHAT_ACTIVE===conv){ i=document.getElementById('chatInput')||i; if(i.value.trim()===msg) i.value=''; chatAjusterHauteur(i); try{ chatIaEtat(); }catch(_){} chatRenderThread(); }
    loadChatConvs().then(function(){ chatRenderHead(); chatRenderListe(); });
  }catch(e){ (await lxAlert('Erreur envoi : '+(e&&e.message||e))); }
  finally{ window._lxEnvoiSupport=false; if(btn) btn.disabled=false; }
}
// ---- Saisie : réponses types (« / »), variables, raccourcis, indicateur de saisie ----
function chatAjusterHauteur(t){ if(!t) return; t.style.height='auto'; t.style.height=Math.min(180,t.scrollHeight+2)+'px'; }
function chatSurSaisie(t){
  CHAT_DRAFT[window.CHAT_ACTIVE]=t.value; chatAjusterHauteur(t);
  chatIaEtat();
  if(!CHAT_NOTE_MODE&&Date.now()-CHAT_TYPING_ENVOYE>2500){ CHAT_TYPING_ENVOYE=Date.now(); chatDiffuser('typing',{}); }
  var avant=t.value.slice(0,t.selectionStart), m=avant.match(/(^|\s)\/([a-z0-9_-]*)$/i);
  if(m&&!CHAT_NOTE_MODE) chatAcOuvrir(m[2]); else chatAcFermer();
}
async function chatChargerRTypes(force){
  if(CHAT_RT_TYPES&&!force) return CHAT_RT_TYPES;
  var r=await _sb.from('support_reponses_types').select('*').order('ordre',{ascending:true}).order('titre',{ascending:true});
  if(r.error){ console.warn("[réponses types]",r.error.message); return Object.assign([],{erreur:true}); } // pas gardé en mémoire : relu à la prochaine demande
  CHAT_RT_TYPES=r.data||[]; return CHAT_RT_TYPES;
}
async function chatAcOuvrir(q){
  var l=(await chatChargerRTypes()).filter(function(x){ return x.actif!==false&&(!q||x.raccourci.indexOf(q.toLowerCase())===0||String(x.titre).toLowerCase().indexOf(q.toLowerCase())!==-1); }).slice(0,8);
  var el=document.getElementById('chatAc'); if(!el) return;
  CHAT_AC={liste:l,i:0,ouvert:l.length>0};
  if(!l.length){ el.style.display='none'; return; }
  el.innerHTML=l.map(function(x,k){ return '<div class="'+(k===0?'sel':'')+'" data-lx-mousedown="event.preventDefault();chatAcChoisir('+saNum(k)+')"><b>/'+saEsc(x.raccourci)+'</b> · '+saEsc(x.titre)+'<div style="color:var(--text3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">'+saEsc(String(x.contenu).slice(0,120))+'</div></div>'; }).join('');
  el.style.display='block';
}
function chatAcFermer(){ CHAT_AC.ouvert=false; var el=document.getElementById('chatAc'); if(el) el.style.display='none'; }
function chatVariables(txt){
  var c=chatConv(window.CHAT_ACTIVE)||{}, s=gSalon(c.salon_id)||{};
  return String(txt||'').replace(/\{prenom\}/g,s.gerantPrenom||'').replace(/\{salon\}/g,s.nom||'').replace(/ {2,}/g,' ').replace(/ ,/g,',');
}
function chatAcChoisir(k){
  var x=CHAT_AC.liste[k], t=document.getElementById('chatInput'); if(!x||!t) return;
  var pos=t.selectionStart, avant=t.value.slice(0,pos).replace(/\/[a-z0-9_-]*$/i,''), apres=t.value.slice(pos);
  var ins=chatVariables(x.contenu);
  t.value=avant+ins+apres; var p=(avant+ins).length; t.setSelectionRange(p,p); t.focus();
  CHAT_DRAFT[window.CHAT_ACTIVE]=t.value; chatAjusterHauteur(t); chatAcFermer();
}
function chatTouchesSaisie(e){
  if(CHAT_AC.ouvert){
    var el=document.getElementById('chatAc');
    if(e.key==='ArrowDown'||e.key==='ArrowUp'){ e.preventDefault(); CHAT_AC.i=(CHAT_AC.i+(e.key==='ArrowDown'?1:-1)+CHAT_AC.liste.length)%CHAT_AC.liste.length; if(el) Array.prototype.forEach.call(el.children,function(d,k){ d.classList.toggle('sel',k===CHAT_AC.i); }); return; }
    if(e.key==='Enter'||e.key==='Tab'){ e.preventDefault(); chatAcChoisir(CHAT_AC.i); return; }
    if(e.key==='Escape'){ e.preventDefault(); chatAcFermer(); return; }
  }
  if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)){ e.preventDefault(); sendChatMsg(); return; }
  if(e.key==='Escape'){ e.target.blur(); }
}
function chatInstallerClavier(){
  if(window._chatClavierOk) return; window._chatClavierOk=true;
  document.addEventListener('keydown',function(e){
    if(!chatEstPage()||window.CHAT_VUE!=='boite') return;
    if(e.ctrlKey||e.metaKey||e.altKey) return;
    var a=document.activeElement; if(a&&/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) return;
    if(lxCoucheDessus()) return;
    var k=e.key;
    if(k==='j'||k==='k'){
      e.preventDefault();
      var l=chatListeVisible(); if(!l.length) return;
      var i=l.findIndex(function(c){return c.id===window.CHAT_ACTIVE;});
      i=(i<0)?0:Math.max(0,Math.min(l.length-1,i+(k==='j'?1:-1)));
      openChatConv(l[i].id,l[i].salon_id);
      setTimeout(function(){ var it=document.querySelector('.chatIt.act'); if(it&&it.scrollIntoView) it.scrollIntoView({block:'nearest'}); },60);
    } else if(k==='r'&&window.CHAT_ACTIVE){ e.preventDefault(); if(CHAT_NOTE_MODE) chatMode(false); var t=document.getElementById('chatInput'); if(t) t.focus(); }
    else if(k==='e'&&window.CHAT_ACTIVE){ e.preventDefault(); resolveChatConv(); }
    else if(k==='/'&&window.CHAT_ACTIVE){ e.preventDefault(); chatOuvrirTypes(); }
  });
}
// ---- Realtime privé (saisie en cours / lu / présence) : aucune écriture en base ----
async function chatRejoindreCanal(conv){
  if(!_sb||!conv) return;
  if(CHAT_RT&&CHAT_RT_CONV===conv) return;
  chatQuitterCanal();
  try{
    if(_sb.realtime&&typeof _sb.realtime.setAuth==='function') await _sb.realtime.setAuth();
    CHAT_RT_CONV=conv;
    CHAT_RT=_sb.channel('support:'+conv,{config:{private:true,broadcast:{self:false},presence:{key:'admin'}}})
      .on('broadcast',{event:'typing'},function(p){ if(!p||!p.payload||p.payload.qui!=='pro') return; CHAT_PRO_ECRIT=Date.now(); chatAfficherSaisie(); setTimeout(chatAfficherSaisie,4200); })
      .on('broadcast',{event:'lu'},function(p){ if(!p||!p.payload||p.payload.qui!=='pro') return; CHAT_PRO_LU=p.payload.at||new Date().toISOString(); chatRenderThread(); })
      .on('presence',{event:'sync'},function(){ try{ var st=CHAT_RT.presenceState(); var v=!!(st&&st.pro&&st.pro.length); if(v!==CHAT_PRO_PRESENT){ CHAT_PRO_PRESENT=v; chatRenderHead(); } }catch(_e){} })
      .subscribe(function(s){ if(s==='SUBSCRIBED'){ try{ CHAT_RT.track({qui:'admin'}); }catch(_e){} chatDiffuser('lu',{at:new Date().toISOString()}); } });
  }catch(e){ console.warn('[chat] canal',e&&e.message); }
}
function chatQuitterCanal(){ if(CHAT_RT){ try{ _sb.removeChannel(CHAT_RT); }catch(e){} } CHAT_RT=null; CHAT_RT_CONV=null; CHAT_PRO_PRESENT=false; }
function chatDiffuser(ev,payload){ try{ if(CHAT_RT) CHAT_RT.send({type:'broadcast',event:ev,payload:Object.assign({qui:'admin'},payload||{})}); }catch(e){} }
function chatAfficherSaisie(){ var el=document.getElementById('chatTyping'); if(el) el.textContent=(Date.now()-CHAT_PRO_ECRIT<4000)?'L’établissement écrit…':''; }

// ---- Contexte du salon ----
function chatCtxHtml(){
  var sid=window.CHAT_ACTIVE_SALON;
  if(!window.CHAT_ACTIVE||!sid) return '<div style="color:var(--text3)">Le contexte de l’établissement s’affiche ici.</div>';
  var d=CHAT_CTX[sid]&&CHAT_CTX[sid].d;
  var s=gSalon(sid)||{};
  var h='<div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:8px"><h3 style="font:600 16px var(--titre);color:var(--gold)">'+saEsc(s.nom||chatNomSalon(sid))+'</h3><button type="button" class="tb-btn ic chatCtxBtn" title="Fermer" aria-label="Fermer les informations de l’établissement" data-lx-click="lxChatCtx(0)">'+lxIc('fermer')+'</button></div>';
  h+='<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px"><button class="tb-btn" data-lx-click="openD(\''+saJs(sid)+'\')">'+lxIc('fiche')+'Fiche</button>';
  var cust=(d&&d.salon&&d.salon.stripe_customer_id)||s.stripeCust;
  if(cust&&/^cus_[A-Za-z0-9]+$/.test(cust)) h+='<a class="tb-btn" style="font-size:12px;text-decoration:none" target="_blank" rel="noopener" href="https://dashboard.stripe.com/customers/'+encodeURIComponent(cust)+'">'+lxIc('euro')+'Stripe</a>';
  h+='</div>';
  if(!d) return h+'<div style="color:var(--text3)">Chargement…</div>';
  if(d.error) return h+'<div style="color:var(--red)">'+saEsc(d.error)+'</div>';
  var x=d.salon||{};
  function l(k,v){ return '<div class="dp-field"><span class="k">'+k+'</span><span class="v">'+v+'</span></div>'; }
  h+=l('Forfait',planB(x.plan||'essential')+(x.is_free?' <span class="badge badge-green">offert</span>':''));
  h+=l('Statut',statusB(x.status||'active')+(x.ferme_le?' <span class="badge badge-red">fermé</span>':''));
  if(x.trial_end){ var jr=Math.ceil((new Date(x.trial_end)-Date.now())/864e5); h+=l('Fin d’essai',saEsc(fmtD(x.trial_end))+(x.status==='trial'?' <b style="color:'+(jr<=3?'var(--red)':'var(--text)')+'">('+(jr>=0?lxPl(jr,'jour restant'):'dépassée')+')</b>':'')); }
  h+=l('Abonnement',x.stripe_subscription_id?(x.cancelled_at?'<span style="color:var(--red)">résilié le '+saEsc(fmtD(x.cancelled_at))+'</span>':'<span style="color:var(--green)">Actif</span>'):(x.is_free?'Offert':'—'));
  if(x.free_until) h+=l('Offert jusqu’au',saEsc(fmtD(x.free_until)));
  h+=l('Caisse',x.mode_caisse==='reel'?'Réelle':'Mode test');
  h+=l('Dernière activité',saEsc(d.derniere_activite?'Il y a '+chatDepuis(d.derniere_activite):'—'));
  h+=l('Dernier ticket',saEsc(d.dernier_ticket?fmtD(d.dernier_ticket):'—'));
  if(d.score!=null){ var dl=(d.score_7j!=null)?d.score-d.score_7j:null; h+=l('Santé',' <b style="color:'+(d.score<40?'var(--red)':d.score<70?'var(--orange)':'var(--green)')+'">'+saEsc(d.score)+' sur 100</b>'+(dl!=null&&dl!==0?' <span style="color:'+(dl<0?'var(--red)':'var(--green)')+'">'+(dl>0?'+':'')+saEsc(dl)+' en 7 jours</span>':'')); }
  h+=l('Inscrit le',saEsc(fmtD(x.created_at)));
  h+=l('Conversations',saEsc(d.conversations||0));
  var er=(d.erreurs||[]).concat((d.journal||[]).map(function(j){ return {source:'journal',niveau:j.action,message:j.details,le:j.le}; }));
  er.sort(function(a,b){ return new Date(b.le)-new Date(a.le); });
  h+='<div style="margin-top:10px;font-weight:700">Erreurs récentes sur 14 jours</div>';
  if(!er.length) h+='<div style="color:var(--green);margin-top:4px">Aucune vraie erreur</div>';
  er.slice(0,10).forEach(function(e){
    h+='<div style="margin-top:6px;padding:6px 8px;background:var(--bg3);border-left:3px solid '+(e.niveau==='critical'?'var(--red)':'var(--orange)')+'"><div style="font-size:12px;color:var(--text3)">'+saEsc(lxFmtParis(e.le,true))+' · '+(e.source==='journal'?'Journal · '+saEsc(lxActionLib(e.niveau)):saEsc({critical:'grave',error:'erreur',warning:'à surveiller',info:'information'}[e.niveau]||e.niveau))+'</div><div style="word-break:break-word">'+saEsc(String(e.message||'').slice(0,240))+'</div></div>';
  });
  return h;
}
async function chatChargerCtx(sid){
  if(!sid) return;
  var c=CHAT_CTX[sid];
  if(!c||Date.now()-c.t>60000){
    try{ var r=await _sb.rpc('admin_support_contexte',{p_salon:sid}); CHAT_CTX[sid]={t:Date.now(),d:r.error?{error:lxPanne(r.error.message)}:(r.data&&r.data.ok===false?{error:r.data.error}:r.data)}; }
    catch(e){ CHAT_CTX[sid]={t:Date.now(),d:{error:lxPanne(e.message)}}; }
  }
  if(sid===window.CHAT_ACTIVE_SALON){ var el=document.getElementById('chatCtx'); if(el) el.innerHTML=chatCtxHtml(); }
}

// ---- Onglet « Réponses types » (support_reponses_types, admin uniquement) ----
function chatRTypesPage(){
  setTimeout(chatRTypesCharger,30);
  return '<div class="card"><h3>Réponses types</h3><div style="font-size:12px;color:var(--text2);margin-bottom:10px;line-height:1.5">Dans la réponse, tapez <b>/</b> puis le raccourci (par exemple <code>/capture</code>) et Entrée. À l’insertion, <code>{prenom}</code> est remplacé par le prénom du gérant et <code>{salon}</code> par le nom de l’établissement.</div><div style="margin-bottom:10px"><button class="tb-btn" data-lx-click="chatRTypesEditer(null)">+ Nouvelle réponse type</button></div><div id="chatRtBox" style="font-size:14px;color:var(--text3)">Chargement…</div></div>';
}
async function chatRTypesCharger(){
  var box=document.getElementById('chatRtBox'); if(!box) return;
  var l=await chatChargerRTypes(true);
  if(l.erreur){ box.innerHTML=lxErreurLecture("réponses types","chatRTypesCharger()"); return; }
  if(!l.length){ box.innerHTML='<i>Aucune réponse type.</i>'; return; }
  box.innerHTML='<table><tr><th>Raccourci</th><th>Réponse</th><th>Ordre</th><th></th></tr>'+l.map(function(x,i){
    return '<tr><td class="lx-code">/'+saEsc(x.raccourci)+'</td><td><b>'+saEsc(x.titre)+'</b>'+(x.actif===false?' <span class="badge badge-gris">Inactive</span>':'')+'<small class="lx-mini">'+saEsc(String(x.contenu).slice(0,200))+'</small></td><td>'+saEsc(x.ordre)+'</td><td><div class="td-actions"><button type="button" class="tb-btn" data-lx-click="chatRTypesEditer('+saNum(i)+')">Modifier</button><button type="button" class="tb-btn danger" data-lx-click="chatRTypesSupprimer('+saNum(i)+')">Supprimer</button></div></td></tr>';
  }).join('')+'</table>';
}
function chatRTypesEditer(i){
  var x=(i===null||i===undefined)?null:(CHAT_RT_TYPES||[])[i];
  var old=document.getElementById('chatRtModal'); if(old) old.remove();
  var m=document.createElement('div'); m.id='chatRtModal';
  m.className="mbg"; m.style.zIndex="9999";
  var st='width:100%;margin:4px 0 10px';
  m.innerHTML='<div class="mbox large">'
    +lxFenTitre(x?'Modifier la réponse type':'Nouvelle réponse type',"lxRetirerId('chatRtModal')")
    +'<label style="font-size:12px;color:var(--text2)">Titre</label><input id="rtTitre" maxlength="120" style="'+st+'">'
    +'<div style="display:flex;gap:10px"><div style="flex:1"><label style="font-size:12px;color:var(--text2)">Raccourci (lettres, chiffres, tirets)</label><input id="rtRacc" maxlength="30" style="'+st+'"></div><div style="width:100px"><label style="font-size:12px;color:var(--text2)">Ordre</label><input id="rtOrdre" type="number" style="'+st+'"></div></div>'
    +'<label style="display:inline-flex;gap:8px;align-items:center;min-height:44px"><input id="rtActif" type="checkbox"> Active</label>'
    +'<div style="margin-top:10px"><label style="font-size:12px;color:var(--text2)">Contenu ({prenom}, {salon})</label><textarea id="rtContenu" rows="8" maxlength="4000" style="'+st+'"></textarea></div>'
    +'<div id="rtErr" style="color:var(--red);font-size:12px;min-height:16px;margin-bottom:8px"></div>'
    +'<div style="display:flex;gap:8px;justify-content:flex-end"><button class="tb-btn" data-lx-click="lxRetirerId(\'chatRtModal\')">Annuler</button><button class="tb-btn primary" id="rtOk">Enregistrer</button></div></div>';
  document.body.appendChild(m);
  document.getElementById('rtTitre').value=x?x.titre:'';
  document.getElementById('rtRacc').value=x?x.raccourci:'';
  document.getElementById('rtOrdre').value=x?x.ordre:100;
  document.getElementById('rtActif').checked=x?x.actif!==false:true;
  document.getElementById('rtContenu').value=x?x.contenu:'';
  document.getElementById('rtOk').onclick=function(){ chatRTypesEnregistrer(x?x.id:null); };
}
async function chatRTypesEnregistrer(id){
  var err=document.getElementById('rtErr');
  var row={titre:document.getElementById('rtTitre').value.trim(),raccourci:document.getElementById('rtRacc').value.trim().toLowerCase(),ordre:parseInt(document.getElementById('rtOrdre').value,10)||100,actif:document.getElementById('rtActif').checked,contenu:document.getElementById('rtContenu').value.trim(),maj_le:new Date().toISOString()};
  if(!/^[a-z0-9_-]{1,30}$/.test(row.raccourci)){ err.textContent='Raccourci non valable : lettres sans accent, chiffres et tirets, 30 caractères au maximum'; return; }
  if(!row.titre||!row.contenu){ err.textContent='Titre et contenu obligatoires'; return; }
  var r=id?await _sb.from('support_reponses_types').update(row).eq('id',id).select('id'):await _sb.from('support_reponses_types').insert(row).select('id');
  if(r.error||!r.data||!r.data.length){ err.textContent=lxPanne('Non enregistré : '+((r.error&&r.error.message)||'aucune ligne (droits ? double authentification ?)')); return; }
  await saJournal(null,id?'SUPPORT_REPONSE_TYPE_MODIFIEE':'SUPPORT_REPONSE_TYPE_AJOUTEE','/'+row.raccourci);
  document.getElementById('chatRtModal').remove(); chatRTypesCharger();
}
async function chatRTypesSupprimer(i){
  var x=(CHAT_RT_TYPES||[])[i]; if(!x||!(await lxConfirm('Supprimer la réponse type « /'+x.raccourci+' » ?'))) return;
  var r=await _sb.from('support_reponses_types').delete().eq('id',x.id).select('id');
  if(r.error||!r.data||!r.data.length){ (await lxAlert('Non supprimée : '+((r.error&&r.error.message)||'aucune ligne'))); return; }
  await saJournal(null,'SUPPORT_REPONSE_TYPE_SUPPRIMEE','/'+x.raccourci); chatRTypesCharger();
}

// ---- Onglet « Revue du bot » : passages de main, 👎, questions sans réponse -> base du bot (éditeur kbEditer) ----
var CHAT_REVUE=null;
function chatRevuePage(){
  setTimeout(chatRevueCharger,30);
  return '<div id="chatRevueBox" class="card">Chargement…</div>';
}
async function chatRevueCharger(){
  var box=document.getElementById('chatRevueBox'); if(!box) return;
  var r=await _sb.rpc('admin_support_bot_revue',{p_jours:30});
  if(r.error){ box.innerHTML='<div style="color:var(--red)">Erreur : '+saEsc(lxPanne(r.error.message))+'</div>'; return; }
  CHAT_REVUE=r.data||{};
  function bloc(titre,cle,aide){
    var l=CHAT_REVUE[cle]||[];
    var h='<h3 style="margin:14px 0 4px">'+titre+' <span style="color:var(--text3);font-weight:400">('+l.length+')</span></h3><div style="font-size:12px;color:var(--text3);margin-bottom:6px">'+aide+'</div>';
    if(!l.length) return h+'<div style="color:var(--green);font-size:12px">Rien à revoir.</div>';
    l.forEach(function(x,i){
      h+='<div style="padding:8px 10px;margin-bottom:6px;border:1px solid var(--border);background:var(--bg3);color:var(--text)"><div style="font-size:12px;color:var(--text3)">'+saEsc(x.salon||'')+' · '+saEsc(lxFmtParis(x.le,true))+(x.motif?' · '+saEsc({bot:'l’assistant n’avait pas la réponse',demande_pro:'à la demande de l’établissement',erreur_bot:'erreur de l’assistant',piece_jointe:'image envoyée'}[x.motif]||x.motif):'')+'</div>'
        +'<div style="margin-top:3px;white-space:pre-line"><b>Question :</b> '+saEsc(x.question||'—')+'</div>'
        +(x.reponse?'<div style="margin-top:3px;white-space:pre-line;color:var(--text2)"><b>Assistant :</b> '+saEsc(String(x.reponse).slice(0,400))+'</div>':'')
        +'<div style="display:flex;gap:6px;margin-top:6px;flex-wrap:wrap"><button class="tb-btn" data-lx-click="chatRevueAjouterKb(\''+saJs(cle)+'\','+saNum(i)+')">Ajouter à la base de l’assistant</button><button class="tb-btn" data-lx-click="lxChatOuvrirBoite(\''+saJs(x.conversation_id)+'\',\''+saJs(x.salon_id)+'\')">Ouvrir la conversation</button></div></div>';
    });
    return h;
  }
  box.style.color='var(--text)';
  box.innerHTML='<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap"><div style="font-size:12px;color:var(--text2)">30 derniers jours · '+lxPl(CHAT_REVUE.avis_positifs||0,'réponse jugée utile','réponses jugées utiles')+'</div><button class="tb-btn" data-lx-click="chatRevueCharger()">'+lxIc('relire')+'Actualiser</button></div>'
    +bloc('Conversations transmises à l’équipe','escalades','L’assistant n’avait pas la réponse, ou l’établissement a demandé un interlocuteur, ou a envoyé une image.')
    +bloc('Réponses jugées inutiles','avis_negatifs','L’établissement a jugé la réponse de l’assistant inutile.')
    +bloc('Questions restées sans réponse','sans_reponse','Message de l’établissement sans aucune réponse, de l’assistant ou de l’équipe, depuis plus de 30 minutes.');
}
function chatRevueAjouterKb(cle,i){
  var x=(CHAT_REVUE&&CHAT_REVUE[cle]||[])[i]; if(!x) return;
  if(typeof kbEditer!=='function'){ lxAlert('La base de l’assistant n’est pas disponible'); return; }
  kbEditer(null);
  var q=String(x.question||'').replace(/\s+/g,' ').trim();
  var d=new Date(), cleKb='faq_'+d.getFullYear()+('0'+(d.getMonth()+1)).slice(-2)+('0'+d.getDate()).slice(-2)+'_'+Math.random().toString(36).slice(2,6);
  var e1=document.getElementById('kbCle'); if(e1) e1.value=cleKb;
  var e2=document.getElementById('kbTitre'); if(e2) e2.value=q.slice(0,120);
  var e3=document.getElementById('kbOrdre'); if(e3) e3.value=950;
  var e4=document.getElementById('kbContenu'); if(e4) e4.value='Question fréquente : « '+q.slice(0,300)+' »\nRéponse (faits VÉRIFIÉS dans l’application, libellés exacts entre « ») : ';
  if(e4){ e4.focus(); e4.setSelectionRange(e4.value.length,e4.value.length); }
}

// ---- Onglet « Statistiques » ----
function chatStatsPage(){
  setTimeout(function(){ chatChargerStats(true); },30);
  var s=CHAT_STATS;
  if(!s) return '<div class="card" style="color:var(--text3)">Chargement…</div>';
  var sem=s.par_semaine||[], max=Math.max.apply(null,[1].concat(sem.map(function(x){return x.n;})));
  var h='<div class="card"><h3>Support, 30 derniers jours</h3><div style="display:flex;gap:10px;flex-wrap:wrap;margin:10px 0">'
    +saCarte('Première réponse de l’équipe',saEsc(chatDuree(s.premiere_reponse_min_med)),'médiane · moyenne '+saEsc(chatDuree(s.premiere_reponse_min_moy)))
    +saCarte('Résolution',s.resolution_h_med==null?'—':saEsc(chatDuree(s.resolution_h_med*60)),'médiane · moyenne '+(s.resolution_h_moy==null?'—':saEsc(chatDuree(s.resolution_h_moy*60))))
    +saCarte('Conversations',saEsc(s.conversations||0),lxPl(s.escaladees||0,'transmise')+' à l’équipe · '+lxPl(s.traitees_par_bot_seul||0,'réglée')+' par l’assistant seul')
    +saCarte('File d’attente',saEsc(s.ouvertes||0),lxNb(s.en_attente_pro||0)+' en attente de l’établissement · '+lxPl(s.non_lus||0,'non lu'),(s.ouvertes?'var(--orange)':null))
    +saCarte('Plus ancienne attente',s.plus_ancienne_attente?saEsc(chatDepuis(s.plus_ancienne_attente)):'—','message de l’établissement sans réponse de l’équipe')
    +'</div><div style="font-weight:700;margin:14px 0 6px">Conversations par semaine, sur 8 semaines</div><div style="display:flex;gap:8px;align-items:flex-end;height:120px">';
  sem.forEach(function(x){ h+='<div style="flex:1;text-align:center;font-size:12px;color:var(--text3)"><div style="font-size:12px;color:var(--text)">'+saEsc(x.n)+'</div><div style="background:var(--barre);height:'+Math.round(90*x.n/max)+'px"></div><div>'+saEsc(lxJour(x.semaine).slice(0,5))+'</div></div>'; });
  if(!sem.length) h+='<div style="color:var(--text3)">Aucune conversation.</div>';
  return h+'</div></div>';
}

// 28/12/2026 (lot 2, n° 61) : le direct est fermé à la déconnexion et rouvert à la connexion ; après une coupure, les conversations sont relues
function chatDirectFermer(){ try{ if(window.CHAT_SUB&&_sb) _sb.removeChannel(window.CHAT_SUB); }catch(e){} window.CHAT_SUB=null; }
// n° 32 : un message reçu ne relit que SA conversation, plus toute la liste
async function chatRelireConv(id){
  if(!id) return loadChatConvs();
  var r=await _sb.from('support_conversations').select('*').eq('id',id).maybeSingle(); if(r.error||!r.data) return loadChatConvs();
  window.CHAT_CONVS=[r.data].concat((window.CHAT_CONVS||[]).filter(function(c){ return c.id!==id; })).sort(function(a,b){ return new Date(b.last_message_at||0)-new Date(a.last_message_at||0); });
  chatCompterNonLus();
}
function chatCompterNonLus(){ var n=0; (window.CHAT_CONVS||[]).forEach(function(c){ if(c.status!=='resolved') n+=(c.unread_count_admin||0); }); window.ADMIN_UNREAD_CHAT=n; var b=document.getElementById('badgeChat'); if(b) b.textContent=n||""; }
function subscribeChatRealtime(){
  if(!_sb||window.CHAT_SUB)return;
  try{
    window.CHAT_SUB=_sb.channel('admin-chat')
      .on('postgres_changes',{event:'INSERT',schema:'public',table:'support_messages'},function(p){
        var m=p.new||{};
        chatRelireConv(m.conversation_id).then(function(){
          if(!chatEstPage()||window.CHAT_VUE!=='boite') return;
          if(window.CHAT_ACTIVE&&m.conversation_id===window.CHAT_ACTIVE){ if(m.sender==='client') CHAT_PRO_ECRIT=0; chatAfficherSaisie(); loadChatThread(); chatRenderHead(); }
          chatRenderListe();
          if(window._chatStatsT) clearTimeout(window._chatStatsT); window._chatStatsT=setTimeout(function(){ chatChargerStats(false); },1500);
        });
      })
      .on('postgres_changes',{event:'UPDATE',schema:'public',table:'support_messages'},function(p){
        if(chatEstPage()&&window.CHAT_ACTIVE&&p.new&&p.new.conversation_id===window.CHAT_ACTIVE){
          var k=CHAT_MSGS.findIndex(function(m){return m.id===p.new.id;}); if(k>=0){ CHAT_MSGS[k]=Object.assign(CHAT_MSGS[k],p.new); chatRenderThread(); }
        }
      })
      .on('postgres_changes',{event:'UPDATE',schema:'public',table:'support_conversations'},function(p){
        var n=p.new; if(!n) return;
        var k=(window.CHAT_CONVS||[]).findIndex(function(c){return c.id===n.id;}); if(k>=0) window.CHAT_CONVS[k]=Object.assign(window.CHAT_CONVS[k],n);
        if(chatEstPage()&&window.CHAT_VUE==='boite'){ chatRenderListe(); if(n.id===window.CHAT_ACTIVE) chatRenderHead(); }
      })
      .subscribe(function(etat){
        if(etat==='CHANNEL_ERROR'||etat==='TIMED_OUT'||etat==='CLOSED') window._chatCoupe=true;
        else if(etat==='SUBSCRIBED'&&window._chatCoupe){ window._chatCoupe=false; loadChatConvs().then(function(){ if(chatEstPage()&&window.CHAT_VUE==='boite'){ chatRenderListe(); if(window.CHAT_ACTIVE) loadChatThread(); } }); }
      });
  }catch(e){}
}

// Communication / Email — fonctions d'envoi réellement déployées
// ============================================================
// EMAILS (2026-10-09) : relances d'essai automatiques, modèles, historique
// ============================================================
window._emailOnglet = window._emailOnglet || "relances";
var EM_TYPES = {essai_j3:"3e jour : besoin d’aide ?",essai_j7:"7e jour : ce qu’il reste à configurer",essai_fin:"2 jours avant la fin de l’essai"};
function rEmail(){
  var t=window._emailOnglet;
  var h='<div class="topbar"><h1>Modèles <span>Relances, modèles, historique</span></h1></div>';
  h+='<div class="lx-onglets" role="group" aria-label="Vues de la page">'+[["relances","Relances d'essai"],["modeles","Modèles"],["historique","Historique"]].map(function(o){return '<button type="button" class="'+(t===o[0]?'active':'')+'" data-lx-click="lxPoserRendre(\'_emailOnglet\',\''+saJs(o[0])+'\')">'+o[1]+'</button>';}).join("")+'</div>';
  setTimeout(emCharger,0);
  return h+'<div id="emZone" style="color:var(--text2)">Chargement…</div>';
}
async function emCharger(){
  var el=document.getElementById("emZone"); if(!el) return; var t=window._emailOnglet;
  if(t==="modeles"){ var r=await _sb.from("admin_email_modeles").select("*").order("nom"); if(r.error){ el.innerHTML=lxErreurLecture("modèles d’e-mail","emCharger()",r.error); return; } window._EM_MODELES=r.data||[]; el.innerHTML=emVueModeles(); return; }
  var a=await saToutLire(function(x,y){ return _sb.from("salon_emails_auto").select("*").order("envoye_le",{ascending:false}).order("id").range(x,y); }); // lot A F3 : tout l'historique (statistiques exactes)
  if(a.error){ el.innerHTML=lxErreurLecture("relances envoyées","emCharger()",a.error); return; }
  var auto=a.data||[];
  if(t==="historique"){
    var n=await saToutLire(function(x,y){ return _sb.from("admin_notes_salons").select("*").eq("type","email").order("cree_le",{ascending:false}).order("id").range(x,y); });
    if(n.error){ el.innerHTML=lxErreurLecture("historique des e-mails","emCharger()",n.error); return; }
    var L=auto.map(function(x){return {d:x.envoye_le,salon:x.salon_id,txt:""+(EM_TYPES[x.type]||x.type)+(x.sujet?" — "+x.sujet:""),ouvert:x.ouvert_le};}).concat((n.data||[]).map(function(x){return {d:x.cree_le,salon:x.salon_id,txt:""+x.note,ouvert:null};})).sort(function(p,q){return new Date(q.d)-new Date(p.d);});
    el.innerHTML='<div class="card">'+(L.length?L.map(function(x){var s=gSalon(x.salon);return '<div style="display:flex;justify-content:space-between;gap:8px;padding:6px 0;border-top:1px solid var(--border);font-size:14px"><span><span style="color:var(--text3)">'+lxFmtParis(x.d,true)+'</span> <button type="button" class="lx-lien nom" data-lx-click="openD(\''+saJs(x.salon)+'\')">'+saEsc(s?s.nom:"?")+'</button> '+saEsc(x.txt)+'</span><span style="font-size:12px">'+(x.ouvert?'<span style="color:var(--green)">ouvert '+new Date(x.ouvert).toLocaleDateString("fr-FR")+'</span>':'')+'</span></div>';}).join(""):'<i>Aucun e-mail envoyé pour l’instant</i>')+'</div>';
    return;
  }
  // relances
  var cfg=window._appConfig||{}, on=cfg.relances_essai_actives===true;
  var h='<div class="card" style="margin-bottom:14px;border-left:4px solid '+(on?'var(--green)':'var(--orange)')+'"><div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap"><div><div style="font-weight:800">Relances automatiques pendant l\'essai : '+(on?'<span style="color:var(--green)">activées</span>':'<span style="color:var(--orange)">désactivées</span>')+'</div><div style="font-size:12px;color:var(--text2);margin-top:4px">Chaque matin vers 10 h, un e-mail signé Alexandre part aux établissements en essai : le 3e jour (besoin d’aide ?), le 7e jour (les étapes qui leur manquent), puis 2 jours avant la fin (choisir son forfait). Une seule fois par étape. Les établissements à l\'étape « Client » ou « Perdu » du suivi ne reçoivent rien.</div></div><button class="tb-btn'+(on?'':' primary')+'" data-lx-click="emBasculer('+(!on)+')">'+(on?'Désactiver':'Activer les relances')+'</button></div></div>';
  h+='<div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:14px">';
  Object.keys(EM_TYPES).forEach(function(k){
    var L=auto.filter(function(x){return x.type===k;}), ouv=L.filter(function(x){return x.ouvert_le;}).length;
    var conv=L.filter(function(x){var s=gSalon(x.salon_id);return s&&(s.stripeSub||s.status==="active")&&!s.isFree;}).length;
    h+=saCarte(EM_TYPES[k],lxPl(L.length,"envoyé"),(L.length?Math.round(ouv*100/L.length):0)+" % ouverts · "+lxPl(conv,"devenu client"));
  });
  h+='</div><div class="card"><h3>Derniers envois</h3>'+(auto.length?auto.slice(0,50).map(function(x){var s=gSalon(x.salon_id);return '<div style="display:flex;justify-content:space-between;padding:5px 0;border-top:1px solid var(--border);font-size:14px"><span><span style="color:var(--text3)">'+new Date(x.envoye_le).toLocaleDateString("fr-FR")+'</span> <button type="button" class="lx-lien nom" data-lx-click="openD(\''+saJs(x.salon_id)+'\')">'+saEsc(s?s.nom:"?")+'</button> — '+saEsc(EM_TYPES[x.type]||x.type)+'</span><span style="font-size:12px">'+(x.ouvert_le?'<span style="color:var(--green)">ouvert</span>':'<span style="color:var(--text3)">non ouvert</span>')+'</span></div>';}).join(""):'<i style="font-size:14px">Aucune relance envoyée pour l\'instant</i>')+'</div>';
  h+='<div style="font-size:12px;color:var(--text3);margin-top:8px">« Ouvert » est mesuré par une image invisible : certaines messageries la bloquent, le vrai taux est donc un peu plus élevé.</div>';
  el.innerHTML=h;
}
async function emBasculer(on){
  if(!(await lxConfirm(on?"Activer les relances automatiques ? Les établissements en essai concernés recevront le prochain e-mail demain matin.":"Désactiver les relances automatiques ?"))) return;
  // 2026-10-31 (I7) : écriture atomique côté serveur, seules ces clés changent
  var _patch={relances_essai_actives:on};
  var r=await _sb.rpc("admin_config_maj",{p_cles:_patch,p_auteur:"admin (relances)"});
  var merged=Object.assign({},window._appConfig||{},_patch);
  var cur={data:{config:Object.assign({},(r.data&&r.data.avant)||{})}};
  if(r.error){ (await lxAlert(""+r.error.message)); return; } window._appConfig=merged;
  try{ await lxJournal(on?"RELANCES_ESSAI_ON":"RELANCES_ESSAI_OFF",{cible:"app_config:relances_essai_actives",avant:{relances_essai_actives:!on},apres:{relances_essai_actives:on}}); }catch(e){}
  emCharger();
}
function emVueModeles(){
  var L=window._EM_MODELES||[];
  var h='<div style="margin-bottom:10px"><button class="tb-btn primary" data-lx-click="emEditer(null)">+ Nouveau modèle</button> <span style="font-size:12px;color:var(--text3)">{nom} est remplacé par le nom de l’établissement, {prenom} par le prénom du gérant, dans « Envoyer un e-mail » (fiche ou sélection). L’e-mail part à la charte Luxyra : logo, objet en titre, signature « Alexandre » ajoutée. Mise en forme, une par ligne : « - » liste · « ! » encadré · « @ » pastille sous le titre · [Texte du bouton](https://…) pour un bouton, repris dans les deux champs « Texte du bouton » et « Adresse du lien » · **gras**.</span></div>';
  L.forEach(function(m){ h+='<div class="card" style="margin-bottom:10px"><div style="display:flex;justify-content:space-between;gap:8px"><b>'+saEsc(m.nom)+'</b><span><button class="dp-btn" data-lx-click="emEditer('+saNum(m.id)+')">Modifier</button> <button class="dp-btn danger" data-lx-click="emSupprimer('+saNum(m.id)+')">🗑</button></span></div><div style="font-size:12px;color:var(--text2);margin-top:4px">Objet : '+saEsc(m.sujet)+'</div><div style="font-size:12px;color:var(--text3);white-space:pre-line;margin-top:4px;max-height:90px;overflow:hidden">'+saEsc(m.corps)+'</div></div>'; });
  return h||'<i>Aucun modèle</i>';
}
function emEditer(id){
  var m=(window._EM_MODELES||[]).find(function(x){return x.id===id;})||{nom:"",sujet:"",corps:""};
  var h='<div class="mbg" style="z-index:9999" data-lx-click="lxFermerSiFond(event,this)"><div class="mbox large">';
  h+=lxFenTitre(id?'Modifier le modèle':'Nouveau modèle',"lxRetirerProche(this,'.mbg')");
  h+='<input id="emNom" aria-label="Nom du modèle" placeholder="Nom du modèle" value="'+saEsc(m.nom)+'" style="width:100%;margin-bottom:8px">';
  h+='<input id="emSujet" aria-label="Objet" placeholder="Objet" value="'+saEsc(m.sujet)+'" style="width:100%;margin-bottom:8px">';
  h+='<textarea id="emCorps" aria-label="Texte " rows="10" placeholder="Texte ({nom}, {prenom})" style="width:100%">'+saEsc(m.corps)+'</textarea>';
  h+='<div style="display:flex;gap:8px;justify-content:flex-end;margin-top:10px"><button class="dp-btn" data-lx-click="lxRetirerProche(this,\'.mbg\')">Annuler</button><button class="tb-btn primary" data-lx-click="emSauver('+(id||'null')+')">Enregistrer</button></div></div></div>';
  var d=document.createElement("div"); d.innerHTML=h; document.body.appendChild(d.firstChild);
}
async function emSauver(id){
  var row={nom:document.getElementById("emNom").value.trim(),sujet:document.getElementById("emSujet").value.trim(),corps:document.getElementById("emCorps").value,maj_le:new Date().toISOString()};
  if(!row.nom||!row.sujet||!row.corps.trim()){ (await lxAlert("Nom, objet et texte sont obligatoires")); return; }
  var r=id?await _sb.from("admin_email_modeles").update(row).eq("id",id):await _sb.from("admin_email_modeles").insert(row);
  if(r.error){ (await lxAlert(""+r.error.message)); return; }
  await lxJournal(id?"EMAIL_MODELE_MODIFIE":"EMAIL_MODELE_AJOUTE",{cible:"admin_email_modeles:"+(id||"nouveau"),details:row.nom});
  var m=document.querySelector(".mbg"); if(m) m.remove(); emCharger();
}
async function emSupprimer(id){ if(!(await lxConfirm("Supprimer ce modèle ?"))) return; var r=await _sb.from("admin_email_modeles").delete().eq("id",id).select("id"); if(r.error||!r.data||!r.data.length){ (await lxAlert("Modèle non supprimé : "+((r.error&&r.error.message)||"aucune ligne (droits ?)"))); return; } await lxJournal("EMAIL_MODELE_SUPPRIME",{cible:"admin_email_modeles:"+id}); emCharger(); }

// === Étapes de démarrage (fiche + liste) ===
var DEMARRAGE = [["prestations","Prestations"],["horaires","Horaires"],["equipe","Équipe"],["clients","Clients"],["rdv","Premier rendez-vous"],["tickets","1er encaissement"],["clotures","1re clôture Z"],["site","Site en ligne"],["stripe","Paiements en ligne"],["logo","Logo"]];
async function asChargerDemarrage(){ try{ var r=await _sb.rpc("admin_salons_demarrage"); var m={}; (r.data||[]).forEach(function(x){m[x.salon_id]=x.etapes;}); window._DEMARRAGE=m; }catch(e){} }
function asDemarrageScore(id){ var e=(window._DEMARRAGE||{})[id]; if(!e) return null; var ok=0; DEMARRAGE.slice(0,7).forEach(function(d){ var v=e[d[0]]; if(v===true||Number(v)>0) ok++; }); return ok; }
function asBlocDemarrage(s){
  var e=(window._DEMARRAGE||{})[s.id];
  if(!e){ setTimeout(function(){ asChargerDemarrage().then(function(){ if(window._DEMARRAGE&&window._DEMARRAGE[s.id]&&window._curSalonId===s.id) openD(s.id); }); },10); return '<div class="dp-section"><div class="dp-label">'+lxIc('valide')+'Démarrage</div><div style="font-size:12px;color:var(--text2)">Chargement…</div></div>'; }
  var h='<div class="dp-section"><div class="dp-label">'+lxIc('valide')+'Démarrage : '+lxPl(asDemarrageScore(s.id),'étape')+' sur 7</div><div style="display:flex;flex-wrap:wrap;gap:6px">';
  DEMARRAGE.forEach(function(d,i){ var v=e[d[0]]; var ok=(v===true||Number(v)>0); h+='<span class="badge badge-'+(ok?'green':(i<7?'orange':'gris'))+'">'+(ok?'Fait · ':'À faire · ')+saEsc(d[1])+(typeof v==="number"&&v>0?' ('+lxNb(v)+')':'')+'</span>'; });
  h+='</div><div id="asEmAuto-'+s.id+'" style="font-size:12px;color:var(--text2);margin-top:8px"></div></div>';
  setTimeout(async function(){ var el=document.getElementById("asEmAuto-"+s.id); if(!el) return; var r=await _sb.from("salon_emails_auto").select("*").eq("salon_id",s.id).order("envoye_le"); el.innerHTML=(r.data||[]).length?'Relances reçues : '+(r.data||[]).map(function(x){return saEsc(EM_TYPES[x.type]||x.type)+' le '+new Date(x.envoye_le).toLocaleDateString("fr-FR")+(x.ouvert_le?' (ouvert)':' (non ouvert)');}).join(' · '):''; },20);
  return h;
}


// ============================================================================
// MONITORING JS_ERROR (panel admin — alternative au SQL editor Supabase)
// ============================================================================
// Affiche les erreurs JavaScript captées par window.onerror dans audit_log.
// Permet à l'admin de surveiller en temps réel ce qui plante sur les tablettes
// des salons sans devoir aller dans Supabase SQL editor.
// Auto-refresh toutes les 30 secondes.
// ============================================================================
window._monitoringRefreshTimer = null;

// ===== BOÎTE « DEMANDES À CLAUDE » (2026-10-12) =====
// Alexandre écrit depuis son téléphone ; la tâche automatique (toutes les 2 h, 6h-19h, PC allumé)
// ou une session PC traite la file, répond ici et demande l'accord avant tout ce qui est sensible.
function rClaude(){
  var h='<div class="topbar"><h1>Demandes à Claude <span>Signaler un problème ou demander une amélioration</span></h1></div><div style="max-width:820px"><div class="card"><h3>Nouvelle demande</h3>';
  h+='<textarea id="lxCdTexte" rows="4" aria-label="Votre demande" placeholder="Ex. : « Delphine dit que son ticket ne s’imprime pas », « Il manque un bouton… », « Une erreur ce matin »…" style="width:100%"></textarea>';
  h+='<div class="cl-b"><label><input type="checkbox" id="lxCdUrg"> Urgent</label><button type="button" class="btn gold" data-lx-click="lxCdEnvoyer()">Envoyer la demande</button></div>';
  h+='<div class="lx-mini">Votre demande est traitée à la prochaine séance de travail. Si c’est urgent, écrivez directement à Claude depuis votre téléphone. Rien ne touche à la caisse, aux données des établissements, aux e-mails, aux SMS ou aux paiements sans votre accord ici.</div></div>';
  h+='<div id="lxCdListe" style="color:var(--text3)">Chargement…</div></div>';
  setTimeout(lxCdCharger,30);
  return h;
}
async function lxCdCharger(){
  var box=document.getElementById('lxCdListe'); if(!box) return;
  var lim=window._lxCdLimite||15;
  var r=await saToutLire(function(a,b){ return _sb.from('claude_demandes').select('*').order('cree_le',{ascending:false}).order('id').range(a,b); }); // lot B : toutes les demandes (plus de plafond silencieux)
  if(r.error){ box.innerHTML='<div style="color:var(--red)">Erreur : '+_esc(lxPanne(r.error.message))+'</div>'; return; }
  var L=r.data||[]; try{ localStorage.setItem('lx_cd_vu', new Date().toISOString()); }catch(_){} lxCdBadge(L);
  if(!L.length){ box.innerHTML='<div style="padding:20px;text-align:center">Aucune demande pour l\'instant.</div>'; return; }
  window._lxCdOuvert=window._lxCdOuvert||{};
  var lib={nouvelle:['En attente','var(--text2)'],en_cours:['En cours','var(--blue)'],attente_ok:['Attend votre accord','var(--orange)'],faite:['Fait','var(--green)'],refusee:['Refusée ou non réalisable','var(--red)'],annulee:['Annulée','var(--text2)']};
  var f=function(d){ return d? lxFmtParis(d,true) : ''; };
  var actives=L.filter(function(d){return ['nouvelle','en_cours','attente_ok'].indexOf(d.statut)>=0;});
  actives.sort(function(a,b){ return (b.statut==='attente_ok')-(a.statut==='attente_ok'); }); // ce qui attend votre accord d'abord
  var finies=L.filter(function(d){return ['nouvelle','en_cours','attente_ok'].indexOf(d.statut)<0;});
  var carte=function(d,plie){ // mêmes informations qu'avant ; « traité par » reste au survol du nom
    var st=lib[d.statut]||[d.statut,'var(--text2)'], etat='<span class="cl-s" style="color:'+st[1]+'">'+saEsc(st[0])+'</span>';
    if(plie) return '<div class="cl-c cl-p" style="border-left-color:'+st[1]+'"><button type="button" class="lx-bloc-btn" data-lx-click="lxCdOuvrir('+saNum(d.id)+',true)">'+etat+'<span class="cl-x">'+_esc(d.texte)+'</span><span class="lx-mini">'+f(d.cree_le)+'</span></button></div>';
    var h='<div class="cl-c" style="border-left-color:'+st[1]+'"><div class="cl-h">'+etat+(d.urgence==='urgente'?'<span style="font-size:12px;color:var(--red);font-weight:700">Urgent</span>':'')+'<span class="lx-mini" style="margin-left:auto">N° '+saNum(d.id)+' · '+f(d.cree_le)+'</span></div><div class="cl-m">'+_esc(d.texte)+'</div>';
    if(d.reponse) h+='<div class="cl-r"><b style="color:var(--gold)"'+(d.traite_par?' title="Traité par : '+_esc(d.traite_par)+'"':'')+'>Claude</b> <span class="lx-mini">'+f(d.repondu_le)+'</span><div class="cl-m">'+_esc(d.reponse)+'</div></div>';
    if(d.statut==='attente_ok' && d.accord===null){
      if(d.proposition) h+='<div class="cl-pr"><b>Ce que Claude propose</b><div class="cl-m">'+_esc(d.proposition)+'</div></div>';
      h+='<input id="lxCdCom'+saNum(d.id)+'" aria-label="Commentaire" placeholder="Commentaire (facultatif)" style="width:100%;margin-top:8px"><div class="cl-d"><button type="button" class="btn gold" data-lx-click="lxCdAccord('+saNum(d.id)+',true)">Donner mon accord</button><button type="button" class="btn" data-lx-click="lxCdAccord('+saNum(d.id)+',false)">Refuser</button></div>';
    } else if(d.accord!==null && d.accord!==undefined) h+='<div class="lx-mini" style="margin-top:6px">Votre réponse : '+(d.accord?'accord donné':'refus')+' · '+f(d.accord_le)+(d.commentaire_accord?' · '+_esc(d.commentaire_accord):'')+'</div>';
    if(d.statut==='nouvelle') h+='<div style="margin-top:8px"><button type="button" class="btn" data-lx-click="lxCdAnnuler('+saNum(d.id)+')">Annuler la demande</button></div>';
    if(window._lxCdOuvert[d.id]) h+='<div style="text-align:right"><button type="button" class="lx-lien" data-lx-click="lxCdOuvrir('+saNum(d.id)+',false)">Replier</button></div>';
    return h+'</div>';
  };
  var h='';
  if(actives.length){ h+='<div class="cl-g">En cours ('+actives.length+')</div>'; actives.forEach(function(d){ h+=carte(d,false); }); }
  if(finies.length){
    h+='<div class="cl-g">Terminées ('+finies.length+') <span class="lx-mini">Ouvrez une ligne pour la lire.</span></div>';
    var vu=lxCdVu();
    finies.slice(0,lim).forEach(function(d,i){
      var recente = i===0 && d.repondu_le && (Date.now()-new Date(d.repondu_le).getTime() < 86400000);
      h+=carte(d, !(window._lxCdOuvert[d.id] || recente));
    });
    if(finies.length>lim) h+='<button type="button" class="btn" style="width:100%;margin-top:4px" data-lx-click="lxCdPlus('+(lim+15)+')">Voir les plus anciennes ('+(finies.length-lim)+')</button>';
  }
  box.innerHTML=h;
}
function lxCdVu(){ try{ return localStorage.getItem('lx_cd_vu')||''; }catch(_){ return ''; } }
function lxCdBadge(L){ try{ var vu=lxCdVu(); var n=(L||[]).filter(function(d){return (d.statut==='attente_ok'&&d.accord===null) || (d.repondu_le && (!vu || new Date(d.repondu_le)>new Date(vu)) && window._currentSub!=='claude');}).length; window._lxCdNb=n; var b=document.getElementById('badgeClaude'); if(b){ b.textContent=n?String(n):''; b.style.display=n?'':'none'; } }catch(_){} }
async function lxCdEnvoyer(){
  var t=(document.getElementById('lxCdTexte').value||'').trim(); if(t.length<3){ (await lxAlert('Écrivez votre demande.')); return; }
  var u=document.getElementById('lxCdUrg').checked?'urgente':'normale';
  var r=await _sb.from('claude_demandes').insert({texte:t,urgence:u,source:'admin'});
  if(r.error){ (await lxAlert('Envoi impossible : '+r.error.message)); return; }
  lxJournal('CLAUDE_DEMANDE',{cible:'claude_demandes',details:t.slice(0,300)});
  document.getElementById('lxCdTexte').value=''; document.getElementById('lxCdUrg').checked=false;
  if(typeof toast==='function') toast('Demande envoyée'); lxCdCharger();
}
async function lxCdAccord(id,ok){
  var c=document.getElementById('lxCdCom'+id); var com=c?c.value.trim():'';
  if(!ok && !(await lxConfirm('Refuser cette proposition ?'))) return;
  var r=await _sb.from('claude_demandes').update({accord:ok,accord_le:new Date().toISOString(),commentaire_accord:com||null,statut:ok?'en_cours':'refusee'}).eq('id',id).eq('statut','attente_ok');
  if(r.error){ (await lxAlert('Erreur : '+r.error.message)); return; }
  lxJournal(ok?'CLAUDE_ACCORD':'CLAUDE_REFUS',{cible:'claude_demandes:'+id,details:com||''});
  lxCdCharger();
}
async function lxCdAnnuler(id){
  if(!(await lxConfirm('Annuler cette demande ?'))) return;
  var r=await _sb.from('claude_demandes').update({statut:'annulee'}).eq('id',id).eq('statut','nouvelle').select('id');
  if(r.error||!(r.data||[]).length){ (await lxAlert(r.error?'La demande n’a pas pu être annulée. Réessayez.':'Cette demande est déjà en cours : elle ne peut plus être annulée.')); lxCdCharger(); return; }
  lxJournal('CLAUDE_ANNULEE',{cible:'claude_demandes:'+id}); lxCdCharger();
}
window._lxCdTick=function(){ try{ if(_online && _sb && document.visibilityState!=='hidden'){ _sb.from('claude_demandes').select('id,statut,accord,repondu_le').order('repondu_le',{ascending:false,nullsFirst:false}).limit(30).then(function(r){ if(!r.error) lxCdBadge(r.data); }); } }catch(_){} };
setInterval(window._lxCdTick, 120000); // lot 2, n° 62 : page visible seulement, toutes les 2 minutes
document.addEventListener('visibilitychange', function(){ if(!document.hidden) window._lxCdTick(); });
function rMonitoring(){
  // 2026-10-31 (I6) : plus de notifications « locales » ici (doublon du push). Les alertes arrivent par les
  // notifications PUSH (Croissance & réglages › Réglages & notifications).
  var h='<div class="topbar"><h1>Surveillance technique <span>Ce qui fonctionne et ce qui demande votre attention</span></h1><div style="display:flex;gap:6px;flex-wrap:wrap"><button class="tb-btn" data-lx-click="rMonitoringRefresh()">'+lxIc('relire')+'Actualiser</button><button class="tb-btn" data-lx-click="nav(\'croissance\',\'reglages\')">Notifications</button></div></div>';
  // 2026-10-15 : « À réparer » et NF525 ont chacun UNE page (Qualité & conformité) ; l'état des intégrations est
  // dans Croissance & réglages › Système (plus de doublons ici).
  h+='<div class="lx-mini">Voir aussi : <button type="button" class="lx-lien" data-lx-click="nav(\'qualite\',\'areparer\')">À réparer</button> · <button type="button" class="lx-lien" data-lx-click="nav(\'qualite\',\'nf525\')">NF525</button> · <button type="button" class="lx-lien" data-lx-click="nav(\'croissance\',\'systeme\')">État des services</button></div>';
  h+='<div id="monitoringContent" style="padding:12px 0"><div style="text-align:center;color:var(--text3);padding:40px">Chargement…</div></div>';
  setTimeout(rMonitoringRefresh, 50);
  // FIX 2026-05-18 : auto-open drilldown si ?open_signature=... dans l'URL
  // → permet d'ouvrir un lien depuis un mail d'alerte sur le téléphone
  setTimeout(function(){
    try {
      var qs = new URLSearchParams(window.location.search);
      var sig = qs.get('open_signature') || qs.get('sig');
      if(sig && typeof window.lxShowErrorDetail === 'function'){
        window.lxShowErrorDetail(sig);
        // Clean URL pour ne pas re-ouvrir sur reload
        var newUrl = window.location.pathname + (qs.get('tab') ? '?tab=monitoring' : '');
        window.history.replaceState({}, '', newUrl);
      }
    } catch(_) {}
  }, 800);
  // 2026-10-31 (I10) : rafraîchi toutes les 60 s, seulement si l'onglet est visible et la page ouverte
  if(window._monitoringRefreshTimer) clearInterval(window._monitoringRefreshTimer);
  window._monitoringRefreshTimer = setInterval(function(){
    if(window._currentSub !== 'monitoring'){
      clearInterval(window._monitoringRefreshTimer);
      window._monitoringRefreshTimer = null;
      return;
    }
    if(document.visibilityState !== 'visible') return;
    rMonitoringRefresh();
  }, 60000);
  return h;
}

// Notifications de l'admin (2026-10-31, I6) : UNIQUEMENT les notifications PUSH (appareils de push_subscriptions,
// service /admin/sw-admin.js, envoyées par send-push / notify_admins). Les anciennes notifications « locales »
// (sondage des erreurs toutes les 15 s + /admin-sw.js) sont retirées : doublon, et elles ne marchaient qu'admin ouverte.
// Si l'utilisateur vient du SW (clic sur notif), on navigue vers monitoring
if (typeof navigator !== 'undefined' && navigator.serviceWorker) {
  navigator.serviceWorker.addEventListener('message', function(event){
    // 2026-10-12 : clic sur une notification -> aller directement à la page indiquée (?tab=…)
    if (event.data && event.data.type === 'lx-notif-click' && typeof nav === 'function') {
      try { var _u = new URL(event.data.url || '', location.origin); var _t = _u.searchParams.get('tab'); if (_t) { nav(_t, _u.searchParams.get('sub') || null); return; } } catch (_) {}
    }
    if (event.data && event.data.type === 'navigate' && typeof nav === 'function') {
      nav('qualite', 'monitoring'); // 2026-10-15 : go() n'existait plus
    }
  });
  try {
    navigator.serviceWorker.getRegistration('/admin/').then(function(r){ if(r) r.update(); }).catch(function(){});
    // Nettoyage : retire l'ancien service des notifications locales (/admin-sw.js), jamais celui de la caisse ni du push
    if(navigator.serviceWorker.getRegistrations) navigator.serviceWorker.getRegistrations().then(function(L){
      (L||[]).forEach(function(r){ try{ var w=r.active||r.waiting||r.installing; if(w && /\/admin-sw\.js$/.test(w.scriptURL)) r.unregister(); }catch(_){} });
    }).catch(function(){});
  } catch(_) {}
}

async function rMonitoringRefresh(){
  var container = document.getElementById('monitoringContent');
  if(!container) return;
  try{ lxARCharger(true); }catch(_e){}
  try {
    var [summary, recent, publicErrs, serverErrs, cronHealth, grouped, anomalies, quotas, slowQueries, topEndpoints, fixQueue] = await Promise.all([
      _sb.rpc('admin_js_errors_summary'),
      _sb.rpc('admin_js_errors_recent', {p_limit: 100, p_salon_id: null}),
      _sb.from('js_errors_public').select('id, source, type, message, page, salon_slug, reported_at')
         .order('reported_at', { ascending: false }).limit(50),
      _sb.from('server_errors').select('id, source, severity, message, http_path, http_status, salon_id, reported_at')
         .order('reported_at', { ascending: false }).limit(50),
      _sb.rpc('admin_cron_health'),
      _sb.rpc('admin_errors_grouped', {p_hours: window._lxGroupHours || 24}),
      _sb.rpc('check_business_anomalies'),
      _sb.rpc('check_quotas'),
      _sb.rpc('admin_slow_queries', {p_min_ms: 200, p_limit: 15}),
      _sb.rpc('admin_top_failing_endpoints', {p_hours: 24, p_limit: 5}),
      _sb.from('claude_fix_requests').select('id, signature, sample_message, salon_nom, requested_at, status, claude_notes, classification')
        .in('status', ['pending','in_progress']).order('requested_at', { ascending: false }).limit(20)
    ]);
    if(summary.error) throw new Error('résumé : '+summary.error.message);
    if(recent.error) throw new Error('problèmes récents : '+recent.error.message);
    var rowsS = summary.data || [];
    var rowsR = recent.data || [];
    var rowsP = publicErrs.error ? [] : (publicErrs.data || []);
    var rowsServer = serverErrs.error ? [] : (serverErrs.data || []);
    var rowsCron = cronHealth.error ? [] : (cronHealth.data || []);
    var rowsGrouped = grouped.error ? [] : (grouped.data || []);
    var rowsAnomalies = anomalies.error ? [] : (anomalies.data || []);
    var rowsQuotas = quotas.error ? [] : (quotas.data || []);
    var rowsSlowQ = slowQueries.error ? [] : (slowQueries.data || []);
    var rowsTopEp = (topEndpoints && !topEndpoints.error) ? (topEndpoints.data || []) : [];
    var rowsFixQueue = (fixQueue && !fixQueue.error) ? (fixQueue.data || []) : [];
    // 26/12/2026 (revue, n° 14) : une lecture en échec est dite, jamais présentée comme « aucune erreur »
    var lus = [[publicErrs,'pages publiques'],[serverErrs,'problèmes des services'],[cronHealth,'tâches automatiques'],[grouped,'problèmes regroupés'],[anomalies,'activité inhabituelle'],[quotas,'ressources surveillées'],[slowQueries,'lenteurs'],[topEndpoints,'adresses touchées'],[fixQueue,'demandes de correction']];
    var echecs = {}; lus.forEach(function(x){ if(!x[0] || x[0].error) echecs[x[1]] = 1; });
    if(!document.body.contains(container)) return;
    // l'actualisation automatique garde ouverts les volets ouverts, et la place au clavier
    var ouverts = {}, act = document.activeElement, foc = act && container.contains(act) ? [act.tagName, act.getAttribute('data-lx-click') || (act.parentNode.getAttribute && act.parentNode.getAttribute('data-k'))] : null;
    container.querySelectorAll('details[open][data-k]').forEach(function(x){ ouverts[x.getAttribute('data-k')] = 1; });
    container.innerHTML = _renderMonitoringHTML(rowsS, rowsR, rowsP, rowsServer, rowsCron, rowsGrouped, rowsAnomalies, rowsQuotas, rowsSlowQ, rowsTopEp, rowsFixQueue, echecs);
    container.querySelectorAll('details[data-k]').forEach(function(x){ if(ouverts[x.getAttribute('data-k')]) x.open = true; });
    if(foc && foc[1]){ var cible = [].slice.call(container.querySelectorAll(foc[0])).filter(function(x){ return (x.getAttribute('data-lx-click') || (x.parentNode.getAttribute && x.parentNode.getAttribute('data-k'))) === foc[1]; })[0]; if(cible) cible.focus({preventScroll:true}); }
  } catch(e){
    container.innerHTML = '<div style="padding:30px;background:var(--red-bg);border:1px solid var(--red);color:var(--red)">'
      + '<div style="font-weight:800;margin-bottom:8px;font-size:16px">Lecture impossible</div>'
      + '<div style="font-size:14px">'+saEsc(lxPanne(e.message||e))+'</div>'
      + '</div>';
  }
}
// Change la période de la vue groupée (24h / 7j / 30j)
window.lxSetGroupedPeriod = function(hours){
  window._lxGroupHours = hours;
  rMonitoringRefresh();
};

// Snooze une signature pour N jours (callback bouton ligne groupée)
window.lxSnoozeSignature = async function(signature, days){
  if(!signature) return;
  days = days || 7;
  if(!(await lxConfirm('Ignorer ce problème pendant '+days+' jours ?'))) return;
  try {
    var r = await _sb.rpc('snooze_error_signature', { p_signature: signature, p_days: days, p_reason: 'Manual via panel' });
    if(r.error) throw new Error(r.error.message);
    lxJournal('ERREUR_IGNOREE',{cible:'signature:'+signature,details:days+' jours'});
    rMonitoringRefresh();
  } catch(e){ (await lxAlert('Problème non ignoré : '+(e.message||e))); }
};

// === Détail d'un problème ===
window.lxShowErrorDetail = async function(signature){
  if(!signature) return;
  var modal = document.getElementById('lxErrorDetailModal');
  if(!modal){ modal=document.createElement('div'); modal.id='lxErrorDetailModal'; modal.className='mbg'; modal.style.zIndex='9999'; modal.onclick=function(e){ if(e.target===modal) lxCloseErrorDetail(); }; document.body.appendChild(modal); }
  var tour=window._suTour=(window._suTour||0)+1, sig=saJs(signature); // 31/10 audit C1 : échappement JS + HTML complet (signature contrôlable par un tiers via report_server_error)
  var brut='<details class="su-t2"><summary class="lx-mini">Référence technique du problème</summary><div class="lx-code">'+saEsc(signature)+'@@</div></details>';
  modal.style.display='flex';
  modal.innerHTML='<div class="mbox" style="max-width:920px"><div class="lx-fen-t"><h2 id="lxErrorDetailTitre">Détail du problème</h2><button type="button" class="tb-btn" data-lx-click="lxCloseErrorDetail()">Fermer</button></div><div id="lxErrorDetailBody">Chargement…</div></div>';
  lxDlgOuvert(modal);
  var poser=function(h){ var b=document.getElementById('lxErrorDetailBody'); if(b&&tour===window._suTour) b.innerHTML=h; };
  try {
    var r=await _sb.rpc('admin_error_signature_detail',{ p_signature: signature, p_hours: 168 }); if(r.error) throw new Error(r.error.message);
    var rows=r.data||[]; if(!rows.length){ poser('<div style="padding:30px 0;text-align:center">Ce problème n’est pas apparu sur 7 jours.</div>'+brut.replace('@@','')); return; }
    var S={}, P={}, O={}; rows.forEach(function(o){ if(o.salon_nom) S[o.salon_nom]=(S[o.salon_nom]||0)+1; if(o.page) P[o.page]=1; if(o.operator_name) O[o.operator_name]=1; });
    var E=_lxExpliquerErreur(rows[0].message,'',rows[0].occurred_at), cls=null, coul={grave:'red',surveiller:'orange',info:'text2'}[E.niveau];
    try{ var c=await _sb.rpc('classify_error',{ p_msg: rows[0].message||'' }); if(!c.error) cls=c.data||null; }catch(_){}
    if(tour!==window._suTour) return; document.getElementById('lxErrorDetailTitre').textContent=E.titre;
    var b=function(cl,act,t){ return '<button type="button" class="tb-btn'+cl+'" data-lx-click="'+act+'">'+t+'</button>'; }, k=function(l,v){ return '<div class="kpi"><div class="kpi-label">'+l+'</div><div class="kpi-value">'+v+'</div></div>'; };
    var h='<div class="cl-c" style="border-left-color:var(--'+coul+')">'+saEsc(E.explication)+(cls&&cls.fix_proposal?'<div class="cl-r"><b>Correction proposée</b><br>'+saEsc(cls.fix_proposal)+'</div>':'')
      +(cls&&cls.actionable===false?'<div class="lx-mini" style="margin-top:8px">Ce problème ne demande sans doute aucune action : il est normal ou ne dépend pas de vous.</div>':'')
      +'<div class="cl-d">'+b(' primary','lxRequestClaudeFix(\''+sig+'\')','Demander à Claude de corriger')+b('','lxMarkResolvedManual(\''+sig+'\')','Marquer comme résolu')
      +(cls&&cls.actionable===false?b('','lxSnoozeSignature(\''+sig+'\', 30)','Ignorer 30 jours'):'')+(cls&&cls.autofix_safe&&cls.kind==='postgrest_cache'?b('','lxAutoFixPgrst()','Rafraîchir après une mise à jour'):'')+'</div></div>';
    var LS=Object.keys(S).sort(function(x,y){ return S[y]-S[x]; }), LO=Object.keys(O);
    h+='<div class="kpi-row">'+k('Répétitions sur 7 jours',lxNb(rows.length))+k('Établissements touchés',lxNb(LS.length))+(Object.keys(P).length?k('Pages concernées',lxNb(Object.keys(P).length)):'')+(LO.length?k(lxMot(LO.length,'Utilisateur'),saEsc(LO.join(', '))):'')+'</div>';
    if(LS.length) h+='<div class="lx-mini">'+lxMot(LS.length,'Établissement concerné')+' : '+LS.map(function(n){ return saEsc(n)+' ('+lxNb(S[n])+' fois)'; }).join(', ')+'</div>';
    h+='<div class="lx-t2">Dernières fois</div>'+rows.map(function(o,i){ return '<div class="cl-c" style="border-left-color:var(--border2)"><div class="cl-h"><b>'+saEsc(lxFmtParis(o.occurred_at,true))+'</b><span class="lx-mini">'+saEsc([o.salon_nom||'—',o.operator_name,suAppareil(o.ua),o.page?'page '+o.page:''].filter(Boolean).join(' · '))+'</span>'+(o.severity?suGravite(o.severity):'')+'</div>'
      +suTech('d|'+i,[['Message',o.message],['Adresse',o.url],['Appel',o.http_path?o.http_path+(o.http_status?' ('+o.http_status+')':''):''],['Appareil',o.ua]],o.stack).replace('Détail à transmettre','Détail technique à transmettre')+'</div>'; }).join('');
    poser(h+brut.replace('@@',cls?saEsc([cls.kind,cls.human_title,cls.human_explain].filter(Boolean).map(function(x){ return '\n'+x; }).join('')).replace(/\n/g,'<br>'):''));
  } catch(e){ poser('<div style="color:var(--red);padding:30px 0;text-align:center">'+saEsc(lxPanne('Lecture impossible : '+(e.message||e)))+'</div>'); }
};
window.lxCloseErrorDetail = function(){ var modal=document.getElementById('lxErrorDetailModal'); if(modal){ window._suTour=(window._suTour||0)+1; modal.remove(); lxDlgFerme(modal); } };

// === Actions sur un problème ===
window.lxRequestClaudeFix = async function(signature){
  if(!signature) return;
  var note = (await lxSaisie('Note pour Claude (facultative) : décrivez ce que vous voyez, le contexte et ce que vous attendiez.'));
  // null = annulé, '' = pas de note mais quand même envoyer
  if(note === null) return;
  try {
    var r = await _sb.rpc('admin_request_claude_fix', { p_signature: signature, p_user_notes: note || null });
    if(r.error) throw new Error(r.error.message);
    var msg = r.data && r.data.was_existing
      ? 'Demande existante mise à jour (n° '+r.data.id+'). Elle sera traitée à la prochaine séance de travail.'
      : 'Demande envoyée à Claude (n° '+r.data.id+'). Elle sera traitée à la prochaine séance de travail.';
    (await lxAlert(msg));
  } catch(e){ (await lxAlert('Erreur : '+(e.message||e))); }
};

window.lxAutoFixPgrst = async function(){
  if(!(await lxConfirm('Rafraîchir après une mise à jour ?\n\nCette action est sans danger. Elle sert après une mise à jour, si une page signale un élément introuvable.'))) return;
  try {
    var r = await _sb.rpc('admin_autofix_postgrest_reload');
    if(r.error) throw new Error(r.error.message);
    lxJournal('POSTGREST_RECHARGE',{cible:'postgrest'});
    (await lxAlert('C’est fait. Patientez 10 secondes, puis actualisez la page.'));
  } catch(e){ (await lxAlert('Erreur : '+(e.message||e))); }
};

window.lxMarkResolvedManual = async function(signature){
  if(!signature) return;
  if(!(await lxConfirm('Marquer ce problème comme résolu ?\n\nIl disparaîtra de la liste. S’il revient, il sera signalé « Réapparu ».'))) return;
  try {
    var r = await _sb.rpc('mark_error_resolved', { p_signature_hash: signature, p_commit_sha: null, p_notes: 'Marqué manuel depuis panel' });
    if(r.error) throw new Error(r.error.message);
    lxJournal('ERREUR_RESOLUE',{cible:'signature:'+signature});
    (await lxAlert('Problème marqué comme résolu. La ligne disparaîtra à la prochaine actualisation.'));
    lxCloseErrorDetail();
    if(typeof rMonitoringRefresh==='function') rMonitoringRefresh();
  } catch(e){ (await lxAlert('Erreur : '+(e.message||e))); }
};

// 2026-10-15 : « 🔧 À réparer » (RPC admin_a_reparer, regroupement côté serveur de TOUTES les sources de vrais
// problèmes, sans le bruit) + « 🧾 NF525 » (RPC admin_nf525_etat, verdicts global et par établissement).
// « Marquer comme traité » -> admin_acquitter : le point disparaît jusqu'à ce qu'il se reproduise APRÈS l'acquittement.
// 2026-10-15 : affiché sur les pages Qualité › À réparer (#lxARPage) et Qualité › NF525 (#lxNfPage).
window._lxAR = window._lxAR || { t:0, items:null, nf:null, errAR:null, errNF:null, loading:null, ouverts:{} };
async function lxARCharger(force){
  var c = window._lxAR;
  if(!_sb) return;
  if(force || !c.items || (Date.now() - c.t) > 60000){
    if(!c.loading){
      c.loading = (async function(){
        try{
          var r = await Promise.all([ _sb.rpc('admin_a_reparer', { p_heures: 72 }), _sb.rpc('admin_nf525_etat'),
            _sb.from('clotures_annotations').select('num,salon_id,cloture_num,cloture_date,motif,wrong_total_ca,wrong_nb_tickets,correct_total_ca,correct_nb_tickets,correct_detail_paiements,created_at,hash,jet_id,salons(nom)').order('created_at', { ascending: false }).limit(50) ]);
          c.annot = (r[2] && !r[2].error) ? (r[2].data || []) : null; // 2026-10-16 : annotations correctives des Z
          c.errAR = r[0].error ? lxPanne(r[0].error.message || 'Erreur') : null; if(!r[0].error) c.items = r[0].data || [];
          c.errNF = r[1].error ? lxPanne(r[1].error.message || 'Erreur') : null; if(!r[1].error) c.nf = r[1].data || null;
          c.t = Date.now();
        }catch(e){ c.errAR = c.errNF = lxPanne(String((e && e.message) || e)); }
        c.loading = null;
      })();
    }
    lxARRendu();
    await c.loading;
  }
  lxARRendu();
}
// 2026-10-15 : UNE page « À réparer » (#lxARPage) et UNE page NF525 (#lxNfPage), source unique admin_nf525_etat
function lxARRendu(){
  var a = document.getElementById('lxARPage'), n = document.getElementById('lxNfPage');
  if(a) a.innerHTML = _lxARHtml();
  if(n) n.innerHTML = _lxNfHtml();
  if(typeof lxMenuRendu === 'function') lxMenuRendu();
}
function rAReparer(){
  setTimeout(function(){ lxARCharger(false); }, 20);
  return '<div class="topbar"><h1>À réparer <span>Tous les vrais problèmes, sans le bruit</span></h1></div><div id="lxARPage"></div>';
}
function _lxARDate(t){ try{ return t ? lxFmtParis(t,true) : '—'; }catch(_){ return '—'; } }
function _lxARHtml(){
  var c = window._lxAR, items = c.items;
  var nbG = items ? items.filter(function(x){ return x.niveau === 'grave'; }).length : 0;
  var bord = !items ? 'var(--border)' : (nbG ? 'var(--red)' : (items.length ? 'var(--orange)' : 'var(--green)'));
  var h = '<div class="card" style="border-left:4px solid ' + bord + '">';
  h += '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:10px">';
  h += '<h3 style="margin:0">À réparer' + (items && items.length ? ' <span style="color:var(--text3);font-weight:500">(' + items.length + (nbG ? ' dont ' + nbG + ' grave' + (nbG > 1 ? 's' : '') : '') + ')</span>' : '') + '</h3>';
  h += '<button class="tb-btn" data-lx-click="lxARCharger(true)">'+lxIc('relire')+'Vérifier</button></div>';
  if(c.errAR){
    h += '<div style="color:var(--red);font-size:14px">Vérification impossible : ' + saEsc(c.errAR) + '</div>';
  }else if(!items){
    h += '<div style="color:var(--text3);font-size:14px">Vérification en cours…</div>';
  }else if(!items.length){
    h += '<div style="padding:12px;text-align:center;color:var(--green);font-weight:700;font-size:14px">Rien à réparer (vérifié sur 72 h)</div>';
  }else{
    items.forEach(function(it, i){
      var grave = it.niveau === 'grave', col = grave ? 'var(--red)' : 'var(--orange)';
      var sig = /^[0-9a-f]{32}$/.test(String(it.signature || '')) ? it.signature : '';
      var sal = (it.salons || []).filter(Boolean);
      var ouvert = !!c.ouverts[String(it.signature || 'i' + i)];
      h += '<div style="padding:10px 0;border-top:1px solid var(--border)">';
      h += '<div style="display:flex;gap:8px;align-items:flex-start;flex-wrap:wrap">';
      h += '<span style="font-size:12px;font-weight:800;padding:2px 7px;background:var(--bg3);color:' + col + ';white-space:nowrap">' + (grave ? 'Grave' : 'À réparer') + '</span>';
      h += '<span style="font-weight:700;font-size:14px;flex:1;min-width:180px;word-break:break-word">' + saEsc(lxPhrase(it.titre)) + (it.nombre > 1 ? ' <span style="color:var(--text3);font-weight:400">×' + saEsc(it.nombre) + '</span>' : '') + '</span>';
      h += '<span style="font-size:12px;color:var(--text3)">' + saEsc(lxPhrase(it.categorie)) + '</span></div>';
      h += '<div style="font-size:12px;color:var(--text2);margin-top:4px;line-height:1.45;word-break:break-word">' + saEsc(lxPhrase(it.explication)) + '</div>';
      h += '<div style="font-size:12px;margin-top:4px;word-break:break-word"><b>À faire :</b> ' + saEsc(lxPhrase(it.action)) + '</div>';
      h += '<div style="font-size:12px;color:var(--text3);margin-top:4px">' + (it.nombre > 1 ? 'Première fois : ' + _lxARDate(it.premiere) + ' · ' : '') + 'Dernière fois : ' + _lxARDate(it.derniere) + (sal.length ? ' · ' + saEsc(sal.join(', ')) : '') + '</div>';
      h += '<div style="display:flex;gap:6px;margin-top:6px;flex-wrap:wrap">';
      h += '<button class="tb-btn" data-lx-click="lxARDetail(' + i + ')">' + (ouvert ? 'Masquer le détail' : 'Voir le détail') + '</button>';
      if(sig) h += '<button class="tb-btn" data-lx-click="lxARTraiter(' + i + ')">Marquer comme traité</button>';
      h += '</div>';
      if(ouvert) h += '<pre style="margin-top:6px;padding:8px;background:var(--bg3);font-size:12px;white-space:pre-wrap;word-break:break-all;max-height:220px;overflow:auto">' + saEsc(it.exemple || '(pas de détail technique)') + '</pre>';
      h += '</div>';
    });
  }
  h += '<div style="font-size:12px;color:var(--text3);margin-top:8px">Les messages normaux (SMS refusés faute d’accord du client, avertissements affichés, coupures de réseau, lenteurs…) ne sont pas listés ici.</div>';
  return h + '</div>';
}
window.lxARDetail = function(i){
  var c = window._lxAR, it = c.items && c.items[i]; if(!it) return;
  var sig = String(it.signature || 'i' + i); c.ouverts[sig] = !c.ouverts[sig]; lxARRendu();
};
window.lxARTraiter = async function(i){
  var c = window._lxAR, it = c.items && c.items[i]; if(!it) return;
  if(!/^[0-9a-f]{32}$/.test(String(it.signature || ''))) return;
  if(!(await lxConfirm('Marquer comme traité ?\n\n« ' + it.titre + ' »\n\nIl disparaîtra de la liste, et reviendra seulement si le problème se reproduit.'))) return;
  try{
    var r = await _sb.rpc('admin_acquitter', { p_signature: it.signature, p_titre: String(it.titre || '').slice(0, 200) });
    if(r.error) throw new Error(r.error.message);
    try{ logAdminAction('A_REPARER_TRAITE', 'monitoring', it.signature, { titre: it.titre, categorie: it.categorie, nombre: it.nombre }); }catch(_){}
    c.items = c.items.filter(function(x){ return x.signature !== it.signature; });
    try{ window._TDBc.a_reparer=Object.assign(window._TDBc.a_reparer||{},{d:LX_CONTROLES.a_reparer.resume(c.items),t:Date.now(),err:null}); if(window._TDBs) lxTdbComposer(); }catch(_){}
    lxARRendu();
    try{ lxMenuRendu(); }catch(_){}
  }catch(e){ (await lxAlert('Non enregistré : ' + ((e && e.message) || e))); }
};
function _lxNfHtml(){
  var c = window._lxAR, nf = c.nf;
  var col = function(v){ return v === 'ok' ? 'var(--green)' : (v === 'attention' ? 'var(--orange)' : 'var(--red)'); };
  var lib = function(v){ return v === 'ok' ? 'Conforme' : (v === 'attention' ? 'À surveiller' : 'Problème'); };
  var ligne = function(l){
    return '<div style="display:flex;gap:8px;padding:5px 0;font-size:12px;line-height:1.45"><span style="flex:0 0 auto;font-weight:600;color:' + col(l.verdict) + '">' + lib(l.verdict) + '</span>'
      + '<span style="word-break:break-word"><b>' + saEsc(lxPhrase(l.libelle)) + '</b> : ' + saEsc(lxPhrase(l.explication)) + '</span></div>';
  };
  var h = '<div class="card" style="border-left:4px solid ' + (nf ? col(nf.verdict) : 'var(--border)') + '">';
  h += '<h3 style="margin:0 0 10px">NF525' + (nf ? ' <span style="font-size:14px;color:' + col(nf.verdict) + '">' + lib(nf.verdict) + '</span>' : '') + '</h3>';
  if(c.errNF){ return h + '<div style="color:var(--red);font-size:14px">État NF525 indisponible : ' + saEsc(c.errNF) + '</div></div>'; }
  if(!nf){ return h + '<div style="color:var(--text3);font-size:14px">Vérification en cours…</div></div>'; }
  h += '<div style="font-size:12px;font-weight:700;color:var(--text2);margin-bottom:2px">Contrôles généraux</div>';
  (nf.global || []).forEach(function(l){ h += ligne(l); });
  // 29/12/2026 (lot 4, n° 64) : par pages ; au-delà d'une page, les établissements à contrôler passent d'abord (un problème n'est jamais caché en page 2)
  var _S = (nf.salons || []).slice(), _B = lxPgBornes('nf', _S.length, ''), _ko = function(s){ return (s.lignes || []).some(function(l){ return l.verdict !== 'ok'; }) ? 0 : 1; };
  if(_B.n > 1) _S = _S.map(function(s, i){ return [_ko(s), i, s]; }).sort(function(a, b){ return a[0] - b[0] || a[1] - b[1]; }).map(function(x){ return x[2]; });
  h += '<div id="pgT-nf"></div>';
  _S.slice(_B.a, _B.b).forEach(function(s){
    var lignes = s.lignes || [], ko = lignes.filter(function(l){ return l.verdict !== 'ok'; }), ok = lignes.filter(function(l){ return l.verdict === 'ok'; });
    h += '<div style="margin-top:10px;padding-top:8px;border-top:1px solid var(--border)">';
    h += '<div style="font-weight:700;font-size:14px">' + saEsc(s.nom) + ' <span style="font-weight:400;font-size:12px;color:var(--text3)">· caisse ' + (s.mode_caisse === 'reel' ? 'réelle' : 'en mode test') + (s.ferme ? ' · fermé' : '') + '</span></div>';
    ko.forEach(function(l){ h += ligne(l); });
    if(ok.length) h += '<details style="margin-top:2px"><summary style="cursor:pointer;font-size:12px;color:var(--text3)">' + (ko.length ? lxPl(ok.length,'autre contrôle conforme') : lxPl(ok.length,'contrôle conforme')) + '</summary>' + ok.map(ligne).join('') + '</details>';
    h += '</div>';
  });
  h += '<div data-pg-zone="nf">' + lxPager('nf', _S.length, 'établissements') + '</div>';
  // 2026-10-16 (incident Z n°128) : annotations correctives signées (Z jamais modifiée, montants exacts = journal des tickets)
  if(c.annot && c.annot.length){
    h += '<div style="margin-top:10px;padding-top:8px;border-top:1px solid var(--border)"><div style="font-weight:700;font-size:14px">Annotations correctives de clôtures Z</div>';
    c.annot.forEach(function(a){
      h += '<div style="font-size:12px;line-height:1.45;padding:5px 0">' + saEsc((a.salons && a.salons.nom) || '') + ' — annotation n°' + saEsc(a.num) + ' du ' + _lxARDate(a.created_at) + ' : <b>Z n°' + saEsc(a.cloture_num) + ' du ' + saEsc(lxJour(a.cloture_date)) + '</b> clôturée ' + lxPl(a.wrong_nb_tickets,'ticket')+' / ' + fmtM(a.wrong_total_ca) + ' → exact ' + lxPl(a.correct_nb_tickets,'ticket')+' / ' + Number(a.correct_total_ca).toFixed(2) + ' € (journal des tickets). ' + saEsc(a.motif) + '<br><span style="font-family:var(--code);font-size:12px;color:var(--text3);word-break:break-all">Empreinte ' + saEsc(a.hash) + ' · JET 900</span></div>';
    });
    h += '</div>';
  }
  h += '<div style="font-size:12px;color:var(--text3);margin-top:8px">Vérifié le ' + _lxARDate(nf.genere_le) + ' (lecture seule : les tests de nuit ne sont pas relancés ici, leur dernier résultat est affiché).</div>';
  return h + '</div>';
}

// 2026-10-12 : résumé « en clair » des erreurs des dernières 24 h (lisible sur téléphone).
// Chaque message technique est traduit : gravité, explication simple, action à faire.
function _lxExpliquerErreur(msg, source, t){
  var m=String(msg||''); var src=String(source||'');
  var R=function(n,t,e,a){return {niveau:n,titre:t,explication:e,action:a||''};};
  if(/NF525_TEST_NUIT_KO/.test(m)){
    if((m.match(/ACCEPTE/g)||[]).length===1 && /journal audit: suppression ACCEPTEE/.test(m) && t && new Date(t).getTime()<Date.parse('2026-10-12T20:00:00Z'))
      return R('info','Test de nuit de la caisse : fausse alerte (corrigée le 12/10)','Le test visait une ligne technique du journal (erreur d\'affichage), effaçable par conception. Aucune donnée de caisse n\'a été touchée.','Rien à faire.');
    return R('grave','Test de nuit : une protection de la caisse ne répond pas','Chaque nuit, Luxyra essaie de modifier ou supprimer des données de caisse ; tout doit être refusé. Ici, une tentative est passée (elle a été annulée aussitôt).','Prévenez Claude immédiatement.');
  }
  if(/NF525_SIGNATURE_KO|signature.*(invalide|KO)/i.test(m)) return R('grave','Contrôle des signatures de caisse en échec','Le contrôle automatique a trouvé un enregistrement de caisse dont la signature ne correspond plus.','Prévenez Claude immédiatement.');
  if(/^Slow query|slow_query/i.test(m)||src==='slow_query') return R('info','Opération un peu lente','Une opération de la base a pris plus d\'une seconde en moyenne. Sans effet visible tant que l’application reste fluide.','Rien à faire.');
  if(/Map container is already initialized/i.test(m)) return R('info','Carte de la page de l’établissement affichée deux fois','Erreur d\'affichage sans conséquence pour le client (corrigée le 12/10).','Rien à faire.');
  if(/ticket encaiss[eé] inalt[eé]rable/i.test(m)) return R('info','Tentative de modifier un ticket déjà encaissé','La caisse a refusé, comme prévu par la loi : un ticket encaissé ne se modifie pas, on fait un avoir.','Rien à faire.');
  if(/ferm[eé]\/absent ce jour/i.test(m)) return R('info','Message affiché : jour fermé ou collaborateur absent','Simple avertissement montré à l\'utilisateur.','Rien à faire.');
  if(/Aucun administrateur configur/i.test(m)) return R('surveiller','Aucun administrateur défini dans l\'établissement','Certaines actions (annulation, remise…) demandent un code administrateur.','Vérifier l\'équipe de l\'établissement concerné.');
  if(/Acc[eè]s refus[eé]/i.test(m)) return R('info','Action refusée faute de droits','Un utilisateur a tenté une action réservée au titulaire du compte.','Rien à faire.');
  if(/Failed to fetch|NetworkError|Load failed|network|ERR_INTERNET|timeout/i.test(m)) return R('info','Coupure de réseau chez l\'utilisateur','Le téléphone ou l\'ordinateur a perdu la connexion un instant.','Rien à faire si cela reste rare.');
  // 2026-10-15 : messages normaux montrés à l'utilisateur (pas des pannes) -> « sans gravité », masqués du résumé
  if(/refus[ée]?\s*\(RGPD\)|a refus[ée] (les )?sms|sans (accord|consentement)|n'a pas (donné son accord|consenti)/i.test(m)) return R('info','SMS non envoyé : le client n\'a pas donné son accord','Fonctionnement normal : Luxyra bloque les SMS aux clients qui n\'ont pas accepté d\'en recevoir (RGPD).','Rien à faire.');
  // 2026-10-15 : page publique pas chargée chez un visiteur (le message cite « Stripe=undefined » : ce n'est PAS un paiement)
  if(/SITE JS NON DEMARRE|boot_failed/i.test(m)) return R('surveiller','Page de réservation pas chargée chez un visiteur','Le site ne s\'est pas complètement chargé sur l\'appareil d\'un visiteur (connexion lente, page quittée ou mise à jour en cours). Aucun paiement n\'est concerné.','Rien à faire si c\'est isolé ; prévenez Claude si cela se répète.');
  // 06/11/2026 : contrôle quotidien « établissement Pro sans Stripe Connect » = information (pas une panne) ; image « data: » = espace réservé, pas une panne
  if(/stripe_connect_inactive|sans Stripe Connect actif/i.test(m)) return R('info','Établissement Pro sans compte Stripe connecté','Les réservations en ligne fonctionnent ; seuls les acomptes / empreintes en ligne seraient indisponibles. Signalé seulement si l\'établissement a activé un acompte ou une empreinte.','Rien à faire, sauf si l\'établissement veut encaisser des acomptes en ligne.');
  if(/Resource load failed: <img> data:/i.test(m)) return R('info','Image d\'attente d\'une pièce jointe (corrigé le 06/11)','Petite image intégrée affichée avant la photo réelle d\'une pièce jointe du support. Sans effet pour l\'utilisateur.','Rien à faire.');
  if(/stripe/i.test(m)) return R('grave','Problème avec les paiements en ligne (Stripe)','Un paiement, un acompte ou un abonnement a pu échouer.','Regardez le détail ou prévenez Claude.');
  if(/permission denied|row-level security|RLS/i.test(m)) return R('surveiller','Accès aux données refusé','Une page a tenté de lire ou d\'écrire une donnée sans autorisation.','Prévenez Claude si cela se répète.');
  if(/does not exist|column|relation|function .* not exist|PGRST/i.test(m)) return R('grave','Élément manquant dans la base','Une fonction de l\'appli appelle un élément qui n\'existe pas : une fonctionnalité peut être en panne.','Prévenez Claude.');
  if(/email|brevo|smtp/i.test(m)) return R('surveiller','Un e-mail n’est peut-être pas parti','L’envoi d’un e-mail (confirmation, rappel…) a échoué.','Prévenez Claude si cela se répète.');
  if(/sms/i.test(m)) return R('surveiller','Un SMS n’est peut-être pas parti','L’envoi d’un SMS a échoué.','Prévenez Claude si cela se répète.');
  if(/^\s*\{?.{0,12}\[ALERT\]/.test(m) && !/TypeError|ReferenceError|is not a function/i.test(m)) return R('info','Message affiché à un utilisateur','Simple avertissement montré dans l\'appli (pas une panne).','Rien à faire.');
  if(/TypeError|ReferenceError|is not a function|undefined|null/i.test(m)) return R('surveiller','Un bouton n’a pas répondu','Un bouton ou un écran a rencontré un problème.','Prévenez Claude si cela se répète ou si quelqu\'un s\'en plaint.');
  return R('surveiller','Un problème technique','Ce message n’est pas encore traduit. Le texte d’origine est plus bas, dans « Pour le dépannage ».','Prévenez Claude si cela se répète.');
}
function _lxMonitoringEnClair(serverErrs, publicErrs, recent, incomplet){
  var since=Date.now()-86400000, items=[];
  var nomSalon=function(id,slug){ try{ var s=(typeof SALONS!=='undefined'&&SALONS)?SALONS.find(function(x){return (id&&x.id===id)||(slug&&x.slug===slug);}):null; return s?(s.nom||s.name||''):''; }catch(_){return '';} };
  (serverErrs||[]).forEach(function(e){ if(e&&e.reported_at&&new Date(e.reported_at).getTime()>=since) items.push({msg:e.message,src:e.source,salon:nomSalon(e.salon_id),t:e.reported_at}); });
  (publicErrs||[]).forEach(function(e){ if(e&&e.reported_at&&new Date(e.reported_at).getTime()>=since) items.push({msg:e.message,src:'site public',salon:nomSalon(null,e.salon_slug)||e.salon_slug||'',t:e.reported_at}); });
  (recent||[]).forEach(function(e){ var t=e.occurred_at||e.created_at||e.timestamp_action||e.reported_at; if(t&&new Date(t).getTime()>=since) items.push({msg:e.message||e.msg||e.details,src:'appli',salon:e.salon_nom||'',t:t}); });
  var groups={};
  items.forEach(function(it){ var x=_lxExpliquerErreur(it.msg,it.src,it.t); var k=x.niveau+'|'+x.titre; if(!groups[k]) groups[k]={x:x,n:0,salons:{},last:it.t}; var g=groups[k]; g.n++; if(it.salon) g.salons[it.salon]=1; if(new Date(it.t)>new Date(g.last)) g.last=it.t; });
  var ordre={grave:0,surveiller:1,info:2}, arr=Object.keys(groups).map(function(k){return groups[k];}).sort(function(a,b){return ordre[a.x.niveau]-ordre[b.x.niveau]||b.n-a.n;});
  var nbG=arr.filter(function(g){return g.x.niveau==='grave';}).length, nbS=arr.filter(function(g){return g.x.niveau==='surveiller';}).length;
  var etat = nbG? ['var(--red)','À traiter maintenant'] : nbS? ['var(--orange)','À surveiller'] : incomplet? ['var(--orange)','État inconnu : une partie des problèmes n’a pas pu être lue'] : ['var(--green)','Tout va bien'];
  var h='<div class="su-e" style="border-left-color:'+etat[0]+'"><div class="su-t" style="color:'+etat[0]+'">'+etat[1]+'</div>';
  var _info=arr.filter(function(g){return g.x.niveau==='info';}); arr=arr.filter(function(g){return g.x.niveau!=='info';});
  // 2026-10-15 : seuls les points utiles (grave / à surveiller) sont listés ; le « sans gravité » est replié
  h+='<details class="su-i" data-k="info"><summary class="lx-mini">Dernières 24 heures'+(arr.length||_info.length?'':(incomplet?' : lecture impossible, réessayez.':' : aucun problème.'))+(_info.length?'. '+lxPl(_info.reduce(function(n,g){return n+g.n;},0),'message sans gravité masqué','messages sans gravité masqués')+' <span class="lx-lien"></span>':'.')+'</summary>'+_info.map(function(g){return '<div class="lx-mini">'+_esc(g.x.titre)+(g.n>1?' ('+lxNb(g.n)+' fois)':'')+'</div>';}).join('')+'</details>';
  if(!_info.length) h=h.replace('<details class="su-i" data-k="info"><summary class="lx-mini">','<div class="lx-mini" style="margin-bottom:8px">').replace('</summary></details>','</div>');
  arr.forEach(function(g){
    var hh=new Date(g.last).toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'}), sal=Object.keys(g.salons);
    h+='<div class="su-l"><div><span class="badge badge-'+(g.x.niveau==='grave'?'red">Grave':'orange">À surveiller')+'</span> <b>'+_esc(g.x.titre)+'</b>'+(g.n>1?' <span class="lx-mini">'+lxNb(g.n)+' fois</span>':'')+'</div><div>'+_esc(g.x.explication)+'</div><div class="lx-mini">Dernière fois à '+hh+(sal.length?' · '+_esc(sal.join(', ')):'')+(g.x.action?' · <b>'+_esc(g.x.action)+'</b>':'')+'</div></div>';
  });
  return h+'</div>';
}
// 29/12/2026 (lot 4, n° 85) : l'essentiel en haut, en phrases claires ; tout le détail technique est gardé, replié dans « Pour le dépannage ».
function suTitre(msg,src,t){ return _lxExpliquerErreur(msg,src,t).titre; }
// Détail technique replié : L = [[nom, valeur], …] ; k garde le volet ouvert pendant l'actualisation automatique
function suTech(k,L,trace){ L=L.filter(function(x){ return x[1]!==null&&x[1]!==undefined&&String(x[1])!==''; }); if(!L.length&&!trace) return ''; return '<details class="su-t2" data-k="'+saEsc(k)+'"><summary class="lx-mini">Détail à transmettre</summary><div class="lx-code">'+L.map(function(x){ return '<div><b>'+saEsc(x[0])+' :</b> '+saEsc(x[1])+'</div>'; }).join('')+(trace?'<pre>'+saEsc(trace)+'</pre>':'')+'</div></details>'; }
function suTab(T,L){ return '<div class="table-wrap"><table><tr>'+T.map(function(t){ return '<th>'+t+'</th>'; }).join('')+'</tr>'+L.map(function(r){ return '<tr>'+r.map(function(c){ return '<td>'+c+'</td>'; }).join('')+'</tr>'; }).join('')+'</table></div>'; }
function suAppareil(u){ u=String(u||''); return !u?'':/iPhone/.test(u)?'iPhone':/iPad/.test(u)?'iPad':/Android/.test(u)?'Android':/Windows/.test(u)?'Windows':/Macintosh/.test(u)?'Mac':'Autre'; }
function suSec(ms){ return ms===null||ms===undefined||isNaN(Number(ms))?'—':lxNb(Number(ms)/1000,2)+'\u00a0s'; }
var SU_GRAVITE={critical:['Grave','red'],error:['Erreur','orange'],warning:['À surveiller','orange'],info:['Information','gris']};
function suGravite(v){ var g=SU_GRAVITE[v]||[v||'—','gris']; return '<span class="badge badge-'+g[1]+'">'+saEsc(g[0])+'</span>'; }
function _renderMonitoringHTML(summary, recent, publicErrs, serverErrs, cronHealth, grouped, anomalies, quotas, slowQueries, topEndpoints, fixQueue, echecs){
  echecs=echecs||{}; var illisibles=Object.keys(echecs), h='', esc=saEsc, quand=function(d){ return d?esc(lxFmtParis(d,true)):'—'; }, mini=function(t){ return '<div class="lx-mini su-n">'+t+'</div>'; };
  // Compteurs : problèmes de l'application et des services
  var t1=0, t24=0, t7=0; summary.forEach(function(s){ t1+=Number(s.nb_erreurs_1h)||0; t24+=Number(s.nb_erreurs_24h)||0; t7+=Number(s.nb_erreurs_7j)||0; });
  serverErrs.forEach(function(e){ if(!e||!e.reported_at) return; var a=Date.now()-new Date(e.reported_at).getTime(); if(a<=36e5) t1++; if(a<=864e5) t24++; if(a<=6048e5) t7++; });
  try{ h+=_lxMonitoringEnClair(serverErrs,publicErrs,recent,!!(echecs['pages publiques']||echecs['problèmes des services'])); }catch(_e){}
  if(illisibles.length) h+='<div role="alert" class="lx-info"><b>Lecture impossible</b> : '+esc(illisibles.join(', '))+'. Les chiffres ci-dessous sont incomplets.</div>';
  var k=function(l,v,c){ return '<div class="kpi"><div class="kpi-label">'+l+'</div><div class="kpi-value" style="color:var(--'+c+')">'+lxNb(v)+'</div></div>'; };
  h+='<div class="kpi-row">'+k('Dernière heure',t1,t1?'red':'text2')+k('Dernières 24 heures',t24,t24?'orange':'text2')+k('7 derniers jours',t7,'purple')+k('Établissements concernés',summary.length,summary.length?'orange':'text2')+'</div>';
  if(!summary.length&&!recent.length&&!t7&&!illisibles.length) h+='<div class="lx-info ok"><b>Aucun problème relevé sur 7 jours</b><div class="lx-mini">La surveillance est active sur chaque appareil des établissements.</div></div>';

  // Problèmes relevés (regroupés)
  var per=window._lxGroupHours||24;
  h+='<div class="su-h"><div class="lx-t2">Problèmes relevés</div><div class="lx-li">'+[[24,'24 heures'],[168,'7 jours'],[720,'30 jours']].map(function(p){ return '<button type="button" class="tb-btn'+(per===p[0]?' primary':'')+'" aria-pressed="'+(per===p[0])+'" data-lx-click="lxSetGroupedPeriod('+p[0]+')">'+p[1]+'</button>'; }).join('')+'</div></div>';
  if(echecs['problèmes regroupés']) h+=mini('Lecture impossible pour le moment : état inconnu.');
  else if(!grouped.length) h+=mini('Aucun problème sur cette période.');
  else h+=suTab(['Ce qui se passe','Où','Répétitions','Établissements','Première fois','Dernière fois',''],grouped.map(function(g){
      var sig=saJs(g.signature||''), ou=g.source_type==='audit_log'?'Application':(g.source_type==='server_errors'?'Services':'Pages ouvertes au public');
      return ['<button type="button" class="lx-lien" title="Voir le détail et demander la correction" data-lx-click="lxShowErrorDetail(\''+sig+'\')">'+esc(suTitre(g.msg,g.source_type,g.last_seen))+'</button>'+(g.severity_max==='critical'?' '+suGravite('critical'):'')+(g.reopened?' <span class="badge badge-red" title="Ce problème avait été marqué comme résolu, mais il est réapparu.">Réapparu</span>':'')+suTech('g|'+g.signature,[['Type',lxCodeLib(g.category)],['Message',g.msg]]),
        ou,esc(g.nb_occurrences),esc(g.salons_count||0),quand(g.first_seen),quand(g.last_seen),'<button type="button" class="tb-btn" data-lx-click="lxSnoozeSignature(\''+sig+'\', 7)">Ignorer 7 jours</button>']; }))
    +mini('Ouvrez une ligne pour voir le détail et demander la correction. Les problèmes résolus sont masqués, sauf s’ils réapparaissent.');

  if(summary.length) h+='<div class="lx-t2">Par établissement, sur 7 jours</div>'+suTab(['Établissement','1 heure','24 heures','7 jours','Problème le plus fréquent','Dernière fois'],summary.map(function(s){
    return ['<b>'+esc(s.salon_nom)+'</b> <span class="badge badge-gris">'+esc({pro:'Pro',essential:'Essentiel'}[s.salon_plan]||s.salon_plan||'')+'</span>','<span style="color:var(--'+(s.nb_erreurs_1h>0?'red':'text3')+')">'+esc(s.nb_erreurs_1h)+'</span>','<span style="color:var(--'+(s.nb_erreurs_24h>0?'orange':'text3')+')">'+esc(s.nb_erreurs_24h)+'</span>',esc(s.nb_erreurs_7j),s.message_le_plus_frequent?esc(suTitre(s.message_le_plus_frequent,'appli'))+suTech('s|'+s.salon_nom,[['Message',s.message_le_plus_frequent]]):'—',esc(lxQuand(s.derniere_erreur_paris))]; }));

  if(fixQueue.length) h+='<div class="lx-t2">Demandes envoyées à Claude ('+fixQueue.length+')</div>'+fixQueue.map(function(f){ var c=f.status==='in_progress', d=f.sample_message||f.signature;
    return '<div class="cl-c" style="border-left-color:var(--'+(c?'orange':'gold')+')"><div class="cl-h"><span class="badge badge-'+(c?'orange':'gold')+'">'+(c?'En cours':'En attente')+'</span><b>'+esc(f.sample_message?suTitre(f.sample_message,''):(f.classification&&f.classification.human_title)||'Problème technique')+'</b></div><div class="lx-mini">'+esc(f.salon_nom||'—')+' · demandé le '+quand(f.requested_at)+'. Traitée à la prochaine séance de travail.</div>'+(f.claude_notes?'<div style="margin-top:6px">'+esc(f.claude_notes)+'</div>':'')+suTech('f|'+f.id,[['Nature',f.classification&&f.classification.human_title],['Message',d]])+'</div>'; }).join('');

  // ===== Pour le dépannage : replié, rien n'est retiré =====
  var sec=function(cle,titre,n,un,des,corps,note,ko){ return '<details class="su-d" data-k="'+cle+'"><summary><b>'+titre+'</b><span class="lx-mini'+(ko?' at':'')+'">'+(ko?'lecture impossible, état inconnu':n?lxPl(n,un,des):'rien à signaler')+'</span>'+lxIc('bas')+'</summary>'+(ko?mini('Lecture impossible pour le moment : état inconnu.'):n?corps():'')+(note?mini(note):'')+'</details>'; };
  h+='<div class="lx-t2">Pour le dépannage</div><div class="lx-mini" style="margin-bottom:8px">Ces détails servent à Claude pour corriger. Vous n’avez rien à y faire.</div><div class="su-ds">';
  var nR=Math.min(recent.length,30), nP=Math.min(publicErrs.length,20), nS=Math.min(serverErrs.length,20), sur=function(a,b,t){ return a<b?'Les '+a+' plus récents sur '+b+(t?'. ':'.')+(t||''):t||''; };
  h+=sec('recents','Derniers problèmes, un par un',recent.length,'problème','',function(){ return suTab(['Établissement','Utilisateur','Appareil','Ce qui se passe','Quand'],recent.slice(0,30).map(function(r,i){
      return [esc(r.salon_nom||'—'),esc(r.operator_name||'—'),esc(suAppareil(r.user_agent)||'—'),esc(suTitre(r.msg,'appli'))+suTech('r|'+(r.quand_paris||i)+'|'+(r.salon_nom||''),[['Type',lxCodeLib(r.action_type)],['Message',r.msg],['Fichier',r.file?String(r.file).split('/').pop().split('?')[0]+(r.line?', ligne '+r.line:''):''],['Adresse',r.url]],r.stack),esc(lxQuand(r.quand_paris))]; })); },sur(nR,recent.length));
  var LIB={index:'Accueil',tarifs:'Tarifs',pro:'Page Pro',inscription:'Inscription',compte:'Compte client',bons_cadeaux:'Bons cadeaux',recherche:'Recherche',site_salon:'Page d’un établissement',other:'Autre'};
  h+=sec('publics','Pages ouvertes au public',publicErrs.length,'problème','',function(){ return suTab(['Page','Ce qui se passe','Adresse','Quand'],publicErrs.slice(0,20).map(function(p){
      return [esc(LIB[p.source]||p.source),esc(suTitre(p.message,'site public',p.reported_at))+suTech('p|'+p.id,[['Nature',p.type],['Message',p.message]]),esc(p.page||'—')+(p.salon_slug?' <span style="color:var(--gold)">'+esc(p.salon_slug)+'</span>':''),quand(p.reported_at)]; })); },sur(nP,publicErrs.length,'Accueil, tarifs, inscription, compte, bons cadeaux et recherche.'),echecs['pages publiques']);
  var nG=serverErrs.filter(function(s){ return s.severity==='critical'; }).length;
  h+=sec('services','Services',serverErrs.length,'problème','',function(){ return suTab(['Gravité','Service','Ce qui se passe','Adresse','Quand'],serverErrs.slice(0,20).map(function(s){
      var src=String(s.source||''), nom=lxTacheLib(src.replace(/^edge_fn:/,'').replace(/^worker\b:?/i,'').replace(/^cron:/,'')||'accès au site');
      return [suGravite(s.severity),esc((/^worker/i.test(src)?'Accès au site : ':/^cron:/.test(src)?'Tâche : ':/^edge_fn:/.test(src)?'Traitement : ':'')+nom),esc(suTitre(s.message,s.source,s.reported_at))+suTech('v|'+s.id,[['Origine',s.source],['Message',s.message]]),esc(s.http_path||'—')+(s.http_status?' <span style="color:var(--red)">'+esc(s.http_status)+'</span>':''),quand(s.reported_at)]; })); },(nG?lxPl(nG,'problème grave','problèmes graves')+'. ':'')+sur(nS,serverErrs.length,'Accès au site, traitements et tâches automatiques. Un problème grave déclenche un e-mail d’alerte.'),echecs['problèmes des services']);
  h+=sec('adresses','Adresses les plus touchées sur 24 heures',topEndpoints.length,'adresse','',function(){ return suTab(['Adresse','Problèmes','Réponse','Gravité','Exemple','Dernière fois'],topEndpoints.map(function(e){ return [esc(e.http_path||'—'),esc(e.nb_errors),esc(e.last_status||'—'),suGravite(e.worst_severity),e.sample_msg?esc(suTitre(e.sample_msg,''))+suTech('a|'+e.http_path,[['Message',e.sample_msg]]):'—',quand(e.last_seen)]; })); },'',echecs['adresses touchées']);
  h+=sec('activite','Activité inhabituelle',anomalies.length,'point','',function(){ return suTab(['Établissement','Ce qui change','Attendu','Constaté','Proportion'],anomalies.map(function(a,i){ return [esc(a.salon_nom||'—'),esc(lxPhrase(a.message||lxTacheLib(a.anomaly_kind)))+suTech('i|'+i+(a.salon_nom||''),[['Nature',a.anomaly_kind]]),esc(a.expected_today||0),esc(a.actual_today||0),a.ratio!=null?lxPct(Math.round(a.ratio*100)):'—']; })); },'L’activité du jour est comparée à la moyenne de 14 jours : un silence inhabituel est aussi un signe.',echecs['activité inhabituelle']);
  h+=sec('limites','Limites et ressources',quotas.length,'point','',function(){ return suTab(['Ressource','Utilisation','Limite','Part utilisée','Gravité'],quotas.map(function(q){ return [esc(lxTacheLib(q.resource))+(q.message?'<div class="lx-mini">'+esc(lxPhrase(q.message))+'</div>':''),esc(q.usage_label||'—'),esc(q.threshold_label||'—'),q.usage_pct!=null?lxPct(q.usage_pct,1):'—',suGravite(q.severity)]; })); },'',echecs['ressources surveillées']);
  h+=sec('lenteurs','Lenteurs',slowQueries.length,'opération','',function(){ return suTab(['Opération','Nombre de fois','Durée moyenne','Durée la plus longue','Durée totale','Part du temps'],slowQueries.map(function(q,i){ var x=String(q.query_short||''), t=(/\b(?:from|into|update)\s+"?(?:public"?\.)?"?([a-z_0-9]+)/i.exec(x)||[])[1], v=/^\s*insert/i.test(x)?'Ajout : ':/^\s*update/i.test(x)?'Modification : ':/^\s*(select|with)/i.test(x)?'Lecture : ':'';
      return [esc(v&&t?v+(LX_TABLES[t]||lxTacheLib(t)).toLowerCase():'Opération n° '+(i+1))+suTech('l|'+x.slice(0,60),[['Texte',x]]),lxNb(q.calls||0),'<b style="color:var(--'+(q.mean_ms>1000?'red':'orange')+')">'+suSec(q.mean_ms||0)+'</b>',suSec(q.max_ms||0),suSec(q.total_ms||0),lxPct(q.pct_total||0,1)]; })); },'Opérations dont la durée moyenne atteint 0,2 seconde. Vous êtes alerté si une opération dépasse 1 seconde en moyenne. Dernière colonne : part du temps total de la base.',echecs['lenteurs']);
  h+=sec('taches','Tâches automatiques sur 7 jours',cronHealth.length,'tâche','',function(){ return suTab(['Tâche','Horaire','Réussites','Échecs','Dernière réussite','Dernier échec'],cronHealth.map(function(c){ var ko=Number(c.ko_7j||0), ok=Number(c.ok_7j||0);
      return ['<b>'+esc(lxTacheLib(c.jobname))+'</b>',esc(lxHoraire(c.schedule)),'<span style="color:var(--'+(ok?'green':'text3')+')">'+ok+'</span>','<span style="color:var(--'+(ko?'red':'text3')+')">'+ko+'</span>',quand(c.dernier_succes),quand(c.dernier_echec)+(c.dernier_msg_echec?suTech('c|'+c.jobname,[['Message',c.dernier_msg_echec]]):'')]; })); },'Tout échec d’une tâche apparaît aussi dans « Services ».',echecs['tâches automatiques']);
  return h+'</div><div class="lx-mini" style="text-align:center;margin-top:24px">Page actualisée toutes les 60 secondes. Dernière mise à jour à '+new Date().toLocaleTimeString('fr-FR')+'.</div>';
}
function _esc(s){ return saEsc(s); } // 31/10 audit : échappement unique (apostrophe comprise)

// Analytics
function rAnalytics(sub){
  var totalC=0,totalCollabs=0;SALONS.forEach(function(s){totalC+=s.clients||0;totalCollabs+=s.collabs||0;});
  // 2026-10-31 : seuls les abonnements PAYANTS (mrrOf > 0) comptent par forfait ; offerts et tests à part
  // 31/10 : même règle que le tableau de bord : offerts (caisse réelle) et comptes de test comptés à part
  var byPlan={essential:0,pro:0},nOff=0,nTest=0;SALONS.forEach(function(s){ if(s.fermeLe) return; if(mrrOf(s)>0) byPlan[s.plan]=(byPlan[s.plan]||0)+1; var _c=lxCategorie(s); if(_c==='test') nTest++; else if(_c==='offert') nOff++; });
  var byMetier={};SALONS.forEach(function(s){if(s.fermeLe)return;byMetier[s.metier]=(byMetier[s.metier]||0)+1;});
  var h='<div class="topbar"><h1>'+({cohorts:'Cohortes'}[sub]||'Chiffres clés')+' <span>'+({cohorts:'Rétention des établissements'}[sub]||'Vue d’ensemble')+'</span></h1></div>';
  if(sub==='cohorts'){return rAnalyticsCohorts(h);}
  h+='<div class="kpi-row">';
  h+='<div class="kpi"><div class="kpi-label">Total clients</div><div class="kpi-value" style="color:var(--blue)">'+lxNb(totalC)+'</div><div class="kpi-sub">Tous établissements confondus</div></div>';
  h+='<div class="kpi"><div class="kpi-label">Total collaborateurs</div><div class="kpi-value" style="color:var(--gold)">'+totalCollabs+'</div></div>';
  h+='<div class="kpi"><div class="kpi-label">Essentiel payants</div><div class="kpi-value" style="color:var(--green)">'+(byPlan.essential||0)+'</div><div class="kpi-sub">abonnement Stripe en cours</div></div>';
  h+='<div class="kpi"><div class="kpi-label">Pro payants</div><div class="kpi-value" style="color:var(--purple)">'+(byPlan.pro||0)+'</div><div class="kpi-sub">offerts : '+nOff+' · comptes de test : '+nTest+'</div></div>';
  h+='</div>';
  h+='<div class="card"><h3>Répartition par métier</h3>';
  Object.keys(byMetier).forEach(function(k){
    var pct=Math.round((byMetier[k]/Math.max(1,SALONS.filter(function(x){return !x.fermeLe;}).length))*100);
    h+='<div style="margin:10px 0"><div style="display:flex;justify-content:space-between;font-size:14px;margin-bottom:4px"><span>'+saEsc(lxMetier(k))+'</span><span style="color:var(--gold)">'+lxNb(byMetier[k])+' ('+lxPct(pct)+')</span></div><div style="height:8px;background:var(--bg3);overflow:hidden"><div style="height:100%;width:'+pct+'%;background:var(--barre)"></div></div></div>';
  });
  h+='</div>';
  return h;
}

// === COHORTES ===
function lxAnaCacheGet(k){var c=window.LX_ANA_CACHE||{};var x=c[k];if(!x)return null;if(Date.now()-x.t>300000)return null;return x.v;}
function lxAnaCacheSet(k,v){if(!window.LX_ANA_CACHE)window.LX_ANA_CACHE={};window.LX_ANA_CACHE[k]={t:Date.now(),v:v};}
function lxAnaCacheClear(){window.LX_ANA_CACHE={};render();}

// 26/12/2026 (revue, n° 19) : cohortes calculées par le serveur sur les relevés mensuels ; « — » quand la période n'est pas atteinte
// ou qu'aucun relevé n'existe ; le total ne porte que sur les mois mesurés.
function rAnalyticsCohorts(h){
  setTimeout(lxCohortesCharger,20);
  return h+'<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:12px"><div style="font-size:12px;color:var(--text3)">Part des établissements inscrits chaque mois qui payaient ensuite (12 derniers mois d’inscription)</div><button class="tb-btn" data-lx-click="lxAnaCacheClear()">Actualiser</button></div><div id="lxCohortes">'+lxCohortesHtml(lxAnaCacheGet('cohorts'))+'</div>';
}
async function lxCohortesCharger(){
  if(!document.getElementById('lxCohortes')||lxAnaCacheGet('cohorts')) return;
  var o; try{ var r=await _sb.rpc('admin_cohortes'); o=r.error?{err:lxPanne(r.error.message)}:{lignes:r.data||[]}; }catch(e){ o={err:lxPanne(String(e&&e.message||e))}; }
  if(!o.err) lxAnaCacheSet('cohorts',o);
  var z=document.getElementById('lxCohortes'); if(z) z.innerHTML=lxCohortesHtml(o);
}
function lxCohortesHtml(o){
  if(!o) return '<div class="card" style="color:var(--text3)">Chargement…</div>';
  if(o.err) return '<div class="card" style="border-color:var(--orange)"><b>Lecture impossible</b> : '+saEsc(o.err)+' <button class="tb-btn" data-lx-click="lxAnaCacheClear()">Réessayer</button></div>';
  var rows=o.lignes; if(!rows.length) return '<div class="card" style="text-align:center;padding:40px;color:var(--text3)">Aucune inscription à analyser.</div>';
  function heat(p){if(p>=70)return 'background:var(--gold2);color:var(--sur-or)';if(p>=40)return 'background:var(--gold-bg2)';if(p>=15)return 'background:var(--gold-bg)';return 'background:var(--bg3);color:var(--text3)';}
  var th=function(t,a){ return '<th style="text-align:'+a+';padding:10px 8px;color:var(--text3);font-weight:600">'+t+'</th>'; };
  var h='<div class="card" style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:14px"><thead><tr style="border-bottom:1px solid var(--border)">'+th('Mois','left')+th('Inscrits','right')+th('1 mois','center')+th('3 mois','center')+th('6 mois','center')+'</tr></thead><tbody>';
  var T={n:0,m1:[0,0],m3:[0,0],m6:[0,0]};
  rows.forEach(function(r){
    var n=Number(r.inscrits)||0; T.n+=n;
    h+='<tr style="border-bottom:1px solid var(--border)"><td style="padding:10px 8px;font-weight:600">'+saEsc(new Date(r.mois+'-15T12:00:00Z').toLocaleDateString('fr-FR',{month:'short',year:'numeric'}))+'</td><td style="text-align:right;padding:10px 8px;font-family:var(--mono);color:var(--gold)">'+n+'</td>';
    ['m1','m3','m6'].forEach(function(k){
      if(r[k]===null||r[k]===undefined||!n){ h+='<td style="text-align:center;padding:8px;color:var(--text3)">—</td>'; return; }
      T[k][0]+=Number(r[k]); T[k][1]+=n; var p=Math.round(Number(r[k])*100/n);
      h+='<td style="text-align:center;padding:8px"><div title="'+saEsc(r[k])+' sur '+n+'" style="display:inline-block;padding:6px 12px;font-family:var(--mono);font-size:12px;white-space:nowrap;'+heat(p)+'">'+p+' %</div></td>';
    });
    h+='</tr>';
  });
  h+='<tr style="border-top:2px solid var(--gold);background:var(--bg3)"><td style="padding:12px 8px;font-weight:800;color:var(--gold)">TOTAL</td><td style="text-align:right;padding:12px 8px;font-family:var(--mono);font-weight:800;color:var(--gold)">'+T.n+'</td>'+['m1','m3','m6'].map(function(k){ return '<td style="text-align:center;padding:12px 8px;font-family:var(--mono);font-weight:800;color:var(--gold)">'+(T[k][1]?Math.round(T[k][0]*100/T[k][1])+' %':'—')+'</td>'; }).join('')+'</tr></tbody></table></div>';
  return h+'<div style="font-size:12px;color:var(--text3);margin-top:8px;padding:0 4px">Compté sur les relevés faits le 1er de chaque mois : « 1 mois » = abonné payant à la fin du mois suivant l’inscription. Un tiret : période pas encore atteinte, ou mois sans relevé (avant mai 2026). Le total ne porte que sur les mois mesurés. Comptes de test exclus.</div>';
}

// ===== PAGES NUMÉROTÉES (29/12/2026, lot 4, n° 64) : un seul mécanisme pour toutes les longues listes =====
// lxPgBornes(liste, total, filtres) : tranche à afficher ; un changement de filtre ramène à la page 1. lxPager : la barre de pages.
window._PG={};
function lxPgEtat(k){ return window._PG[k]||(window._PG[k]={p:1,par:window.innerWidth<=900?10:25,cle:null}); }
function lxPgBornes(k,total,cle){ var E=lxPgEtat(k); if(E.cle!==null&&E.cle!==cle) E.p=1; E.cle=cle; var n=Math.max(1,Math.ceil(total/E.par)); E.p=Math.min(Math.max(1,E.p),n); return {a:(E.p-1)*E.par,b:E.p*E.par,n:n}; }
function lxPager(k,total,quoi){
  if(!(total>10)) return ''; // une seule page, même au plus petit réglage
  var E=lxPgEtat(k), n=Math.max(1,Math.ceil(total/E.par)), tel=window.innerWidth<=900, L=[], a=(E.p-1)*E.par, nom=quoi.charAt(0).toUpperCase()+quoi.slice(1);
  for(var i=1;i<=n;i++) if(i===1||i===n||Math.abs(i-E.p)<=(tel?0:1)||(!tel&&E.p<3&&i<4)) L.push(i);
  var b=function(p,txt,aide,off,ici){ return '<button type="button" class="tb-btn ic'+(ici?' primary':'')+'" data-lx-click="lxPgAller(\''+saJs(k)+'\','+Number(p)+')"'+(aide?' aria-label="'+aide+'" title="'+aide+'"':'')+(ici?' aria-current="page"':'')+(off?' disabled':'')+'>'+txt+'</button>'; };
  return '<div class="pg" role="navigation" aria-label="Pages : '+saEsc(quoi)+'"><span class="lx-mini">'+saEsc(nom)+' '+lxNb(a+1)+' à '+lxNb(Math.min(a+E.par,total))+' sur '+lxNb(total)+'</span><div class="pg-n">'+b(E.p-1,lxIc('gauche'),'Page précédente',E.p===1)
    +L.map(function(i,j){ return (j&&i-L[j-1]>1?'<span class="pg-e">…</span>':'')+b(i,lxNb(i),'',false,i===E.p); }).join('')+b(E.p+1,'<span class="pg-d">'+lxIc('gauche')+'</span>','Page suivante',E.p===n)
    +'</div><label class="pg-p lx-mini">Lignes par page <select data-lx-change="lxPgPar(\''+saJs(k)+'\',this.value)">'+[10,25,50,100].map(function(x){ return '<option value="'+x+'"'+(x===E.par?' selected':'')+'>'+x+'</option>'; }).join('')+'</select></label></div>';
}
function lxPgRendre(k,cible){
  var f={clot:clotMaj,liste:asRafraichir,insc:inscMaj,nf:lxARRendu}[k]; if(!f) return;
  return Promise.resolve(f()).then(function(){ // la place au clavier est gardée, et le haut de la liste revient à l'écran
    var t=document.getElementById('pgT-'+k), b=document.querySelector('[data-pg-zone="'+k+'"] '+cible); if(b) try{ b.focus({preventScroll:true}); }catch(e){}
    if(t&&t.getBoundingClientRect().top<(window.innerWidth<=900?61:112)) t.scrollIntoView({block:'start'}); });
}
function lxPgAller(k,p){ lxPgEtat(k).p=Math.max(1,Number(p)||1); return lxPgRendre(k,'[aria-current=page]'); }
function lxPgPar(k,v){ var E=lxPgEtat(k), a=(E.p-1)*E.par; E.par=[10,25,50,100].indexOf(Number(v))>=0?Number(v):25; E.p=Math.floor(a/E.par)+1; return lxPgRendre(k,'select'); }

// ===== CLÔTURES Z : consultation seulement (29/12/2026, lot 4 : pages, période, écarts seulement) =====
// La liste est lue PAGE PAR PAGE avec les filtres appliqués par la base. Les totaux suivent les mêmes filtres : sans période ni écart, ils
// viennent de admin_clotures_totaux (calcul de la base) ; sinon, toutes les lignes concernées sont lues (colonnes utiles seulement) et
// additionnées. Une lecture en échec donne « — », jamais un total partiel.
var CLOT_PERIODES=[['tout','Toutes les dates'],['jour','Aujourd’hui'],['7j','7 derniers jours'],['mois','Ce mois-ci'],['prec','Mois dernier'],['dates','Dates précises…']];
function lxJourPlus(j,n){ var d=new Date(j+'T12:00:00Z'); d.setUTCDate(d.getUTCDate()+n); return d.toISOString().slice(0,10); }
function clotBornes(){
  var p=window._clotPer||'tout', j=lxJourParis(), m=j.slice(0,8)+'01', ok=function(x){ return /^\d{4}-\d{2}-\d{2}$/.test(x||'')?x:null; };
  if(p==='jour') return [j,j]; if(p==='7j') return [lxJourPlus(j,-6),j]; if(p==='mois') return [m,j];
  if(p==='prec'){ var f=lxJourPlus(m,-1); return [f.slice(0,8)+'01',f]; }
  return p==='dates'?[ok(window._clotDu),ok(window._clotAu)]:[null,null];
}
// clôture ancienne sans mode : déduit de l'établissement (caisse en test, Salon ou Luxyra Démo), même règle que admin_clotures_totaux
function clotSalonTest(sa){ return !!(sa&&(sa.modeCaisse==='test'||/^\s*(salon|luxyra)\s+d[eé]mo/i.test(sa.nom||''))); }
function clotEstTest(z){ return z.mode_caisse?z.mode_caisse==='test':clotSalonTest(gSalon(z.salon_id)); }
function clotFiltrer(q,mode){
  var B=clotBornes(); if(window._clotSalon) q=q.eq('salon_id',window._clotSalon); if(B[0]) q=q.gte('date_cloture',B[0]); if(B[1]) q=q.lt('date_cloture',lxJourPlus(B[1],1)); if(window._clotEc) q=q.neq('ecart_caisse',0);
  if(mode&&mode!=='all'){ var T=SALONS.filter(clotSalonTest).map(function(s){ return s.id; }).join(','), t=mode==='test';
    q=q.or('mode_caisse.eq.'+mode+(T?',and(mode_caisse.is.null,salon_id.'+(t?'':'not.')+'in.('+T+'))':(t?'':',mode_caisse.is.null'))); }
  return q;
}
function clotCle(){ var B=clotBornes(); return [window._clotMode||'reel',window._clotSalon||'',B[0]||'',B[1]||'',window._clotEc?1:0].join('|'); }
function clotActifs(){ return (window._clotSalon?1:0)+((window._clotPer||'tout')!=='tout'?1:0)+(window._clotEc?1:0); }
async function clotTotaux(){
  if(!clotBornes().some(Boolean)&&!window._clotEc){
    if(!window.Z_TOUT){ var t=await lxLireBorne(_sb.rpc('admin_clotures_totaux',{p_salon:null,p_jour:null})); if(t.error||!t.data||!Array.isArray(t.data.lignes)){ console.warn('[clôtures] totaux',t.error&&t.error.message); return null; } window.Z_TOUT=t.data.lignes; }
    return window.Z_TOUT.filter(function(x){ return !window._clotSalon||x.salon_id===window._clotSalon; });
  }
  var r=await saToutLire(function(a,b){ return clotFiltrer(_sb.from('clotures').select('id,salon_id,date_cloture,total_ca,ecart_caisse,mode_caisse'),null).order('id').range(a,b); });
  if(r.error){ console.warn('[clôtures] totaux',r.error.message); return null; }
  var G={}, auj=lxJourParis();
  (r.data||[]).forEach(function(z){ var t=clotEstTest(z), o=G[z.salon_id+t]||(G[z.salon_id+t]={salon_id:z.salon_id,test:t,nb:0,cts:0,derniere:null,ecarts:0,jour:0}); o.nb++; o.cts+=Math.round((Number(z.total_ca)||0)*100); if(Number(z.ecart_caisse)) o.ecarts++; if(String(z.date_cloture).slice(0,10)===auj) o.jour++; if(!o.derniere||String(z.date_cloture)>String(o.derniere)) o.derniere=z.date_cloture; });
  return Object.keys(G).map(function(k){ G[k].ca=G[k].cts/100; return G[k]; });
}
async function loadClotures(){
  var cle=clotCle(), n=window._clotTour=(window._clotTour||0)+1, E=lxPgEtat('clot'); if(E.cle!==null&&E.cle!==cle) E.p=1; E.cle=cle;
  var lire=function(){ var a=(E.p-1)*E.par; return lxLireBorne(clotFiltrer(_sb.from('clotures').select('id,salon_id,date_cloture,num,total_ca,total_ht,nb_tickets,nb_annulations,ecart_caisse,hash,mode_caisse',{count:'exact'}),window._clotMode||'reel').order('date_cloture',{ascending:false}).order('num',{ascending:false}).order('id').range(a,a+E.par-1)); };
  var R={cle:cle,p:E.p,par:E.par,lignes:[],total:0,err:null,tot:null};
  try{
    var x=await Promise.all([lire(),clotTotaux().catch(function(){ return null; })]), r=x[0]; R.tot=x[1];
    if(r.error&&E.p>1){ E.p=R.p=1; r=await lire(); } // page devenue trop lointaine
    if(r.error) throw r.error; R.lignes=r.data||[]; R.total=r.count==null?R.lignes.length:r.count;
  }catch(e){ R.err=(e&&e.message)||String(e); }
  if(n!==window._clotTour) return false; window.Z_PAGE=R; return true; // une lecture plus récente est en cours : celle-ci est ignorée
}
function lxClotRelire(){ window.Z_PAGE=null; window.Z_TOUT=null; return clotMaj(); }
function clotAJour(){ var Z=window.Z_PAGE, E=lxPgEtat('clot'); return !!(Z&&Z.cle===clotCle()&&Z.p===E.p&&Z.par===E.par); }
// Met à jour les résultats sans toucher aux filtres : une saisie de date n'est jamais interrompue
async function clotMaj(){
  var z=document.getElementById('clotRes'); if(!z) return;
  if(!clotAJour()){ if(E0(z)) z.setAttribute('aria-busy','true'); else z.innerHTML='<div style="padding:20px;color:var(--text3)">Chargement…</div>'; if(!(await loadClotures())) return; }
  if(!(z=document.getElementById('clotRes'))) return; z.removeAttribute('aria-busy'); z.innerHTML=clotResultats(); clotEntete();
  function E0(x){ return !!x.querySelector('.kpi-row'); }
}
function clotDuMode(m){ var T=(window.Z_PAGE||{}).tot; return !T?null:T.filter(function(x){ return m==='all'||(m==='test')===!!x.test; }); }
function clotSomme(L,k){ return L?L.reduce(function(a,x){ return a+(Number(x[k])||0); },0):null; }
function clotEntete(){
  var Z=window.Z_PAGE||{}, m=window._clotMode||'reel', n=clotActifs(), t=document.getElementById('clotTitre'), p=document.getElementById('clotPuces'), b=document.getElementById('clotNbF'), e=document.getElementById('clotRaz'), s=document.getElementById('clotSal'), per=document.getElementById('clotPer');
  if(t) t.textContent=Z.err||Z.total==null?'':lxPl(Z.total,'clôture')+' '+lxMot(Z.total,{reel:'réelle',test:'de test',all:'au total'}[m],{reel:'réelles',test:'de test',all:'au total'}[m])+(n?', selon vos filtres':'');
  if(p) p.innerHTML=[['reel','Réelles ('+lxNb(clotSomme(clotDuMode('reel'),'nb'))+')'],['test','Test ('+lxNb(clotSomme(clotDuMode('test'),'nb'))+')'],['all','Toutes']].map(function(x){ return '<button type="button" class="tb-btn'+(m===x[0]?' primary':'')+'" aria-pressed="'+(m===x[0])+'" data-lx-click="lxClotMode(\''+x[0]+'\')">'+x[1]+'</button>'; }).join('')
    +'<button type="button" class="tb-btn'+(window._clotPer==='jour'?' primary':'')+'" aria-pressed="'+(window._clotPer==='jour')+'" data-lx-click="lxClotJour()">Aujourd’hui seulement</button><button type="button" class="tb-btn" data-lx-click="lxClotRelire()">'+lxIc('relire')+'Actualiser</button>';
  if(b){ b.textContent=lxPl(n,'filtre actif'); b.hidden=!n; } if(e) e.hidden=!n; var tt=document.getElementById('pgT-clot'); if(tt) tt.textContent=n?'Clôtures correspondant aux filtres':'Toutes les clôtures'; if(s&&s.value!==(window._clotSalon||'')) s.value=window._clotSalon||''; if(per) per.value=window._clotPer||'tout';
  ['clotDuL','clotAuL'].forEach(function(i){ var x=document.getElementById(i); if(x) x.hidden=window._clotPer!=='dates'; }); var ec=document.getElementById('clotEc'); if(ec) ec.checked=!!window._clotEc;
}
function rClotures(){
  setTimeout(function(){ clotEntete(); clotMaj(); },0);
  return '<div class="topbar"><h1>Clôtures Z <span id="clotTitre"></span></h1></div><div class="lx-puces" id="clotPuces"></div>'
    +'<details class="lx-filtres"'+(window.innerWidth>900||clotActifs()?' open':'')+'><summary>'+lxIc('reglage')+'Filtres <span class="badge badge-gold" id="clotNbF" hidden></span>'+lxIc('bas')+'</summary><div class="z-f">'
    +'<label class="lx-ch">Établissement<select id="clotSal" data-lx-change="lxClotSalon(this.value)"><option value="">Tous les établissements</option>'+SALONS.map(function(x){ return '<option value="'+saEsc(x.id)+'"'+(window._clotSalon===x.id?' selected':'')+'>'+saEsc(x.nom)+'</option>'; }).join('')+'</select></label>'
    +'<label class="lx-ch">Période<select id="clotPer" data-lx-change="lxClotPeriode(this.value)">'+CLOT_PERIODES.map(function(p){ return '<option value="'+p[0]+'"'+((window._clotPer||'tout')===p[0]?' selected':'')+'>'+p[1]+'</option>'; }).join('')+'</select></label>'
    +'<label class="lx-ch" id="clotDuL" hidden>Du<input type="date" value="'+saEsc(window._clotDu||'')+'" data-lx-change="lxClotDate(\'du\',this.value)"></label><label class="lx-ch" id="clotAuL" hidden>Au<input type="date" value="'+saEsc(window._clotAu||'')+'" data-lx-change="lxClotDate(\'au\',this.value)"></label>'
    +'<label class="z-ec"><input type="checkbox" id="clotEc"'+(window._clotEc?' checked':'')+' data-lx-change="lxClotEcarts(this.checked)"> Écarts de caisse seulement</label><button type="button" class="lx-lien" id="clotRaz" style="min-height:44px" data-lx-click="lxClotEffacer()" hidden>Effacer les filtres</button></div></details>'
    +'<div id="clotRes" data-pg-zone="clot">'+(clotAJour()?clotResultats():'<div style="padding:20px;color:var(--text3)">Chargement…</div>')+'</div>';
}
function clotResultats(){
  var Z=window.Z_PAGE, B=clotBornes(), m=window._clotMode||'reel'; if(Z.err) return lxErreurLecture('clôtures','lxClotRelire()',Z.err);
  var T=clotDuMode(m), ec=clotSomme(T,'ecarts'), k=function(l,v,c,s){ return '<div class="kpi"><div class="kpi-label">'+l+'</div><div class="kpi-value" style="color:var(--'+c+')">'+v+'</div>'+(s||'')+'</div>'; };
  var h='<div class="kpi-row">'+k('Clôtures d’aujourd’hui',lxNb(clotSomme(T,'jour')),'gold')+k('Clôtures',lxNb(clotSomme(T,'nb')),'blue')
    +k('Chiffre d’affaires cumulé ('+{reel:'caisse réelle',test:'caisse de test',all:'réelle et test'}[m]+')',T?fmtM(clotSomme(T,'ca')):'—','gold',T?'':'<div class="kpi-sub">total non calculé</div>')+k('Écarts de caisse',lxNb(ec),!T?'text2':ec?'red':'green')+'</div>';
  if(B[0]&&B[1]&&B[0]>B[1]) return h+lxVide('La date de début est après la date de fin.');
  if(!Z.lignes.length) return h+lxVide(clotActifs()?'Aucune clôture ne correspond à ces filtres.':'Aucune clôture Z trouvée.');
  if(T){ var P={}; T.forEach(function(z){ var o=P[z.salon_id]||(P[z.salon_id]={n:0,ca:0,der:null,ec:0}); o.n+=Number(z.nb)||0; o.ca+=Number(z.ca)||0; if(!o.der||String(z.derniere)>String(o.der)) o.der=z.derniere; o.ec+=Number(z.ecarts)||0; });
    h+='<div class="card"><h3>Par établissement</h3><div style="overflow-x:auto"><table><tr><th>Établissement</th><th>Clôtures</th><th>Chiffre d’affaires TTC</th><th>Dernière</th><th>Écarts</th></tr>'
      +Object.keys(P).sort(function(a,b){ return P[b].ca-P[a].ca; }).map(function(i){ var o=P[i], sa=gSalon(i); return '<tr><td><button type="button" class="lx-lien nom" title="Voir les clôtures de cet établissement" data-lx-click="lxClotSalon(\''+saJs(i)+'\')">'+saEsc(sa?sa.nom:'?')+'</button></td><td>'+lxNb(o.n)+'</td><td style="color:var(--gold)">'+fmtM(o.ca)+'</td><td>'+fmtD(o.der)+'</td><td style="color:var(--'+(o.ec?'red':'text3')+')">'+(o.ec||'—')+'</td></tr>'; }).join('')+'</table></div></div>'; }
  h+='<div class="lx-t2" id="pgT-clot">'+(clotActifs()?'Clôtures correspondant aux filtres':'Toutes les clôtures')+'</div><div class="table-wrap"><table><tr><th>Date</th><th>N°</th><th>Établissement</th><th>Caisse</th><th>Chiffre d’affaires TTC</th><th>Dont HT</th><th>Tickets</th><th>Annulations</th><th>Écart de caisse</th><th>Empreinte</th></tr><tbody>';
  Z.lignes.forEach(function(z){ var sa=gSalon(z.salon_id), e=Number(z.ecart_caisse||0);
    h+='<tr><td>'+fmtD(z.date_cloture)+'</td><td>'+saEsc(z.num||'?')+'</td><td>'+saEsc(sa?sa.nom:'?')+'</td><td>'+(clotEstTest(z)?'<span class="badge badge-orange">test</span>':'<span class="badge badge-green">réelle</span>')+(z.mode_caisse?'':'<div class="lx-mini">déduit</div>')+'</td>'
      +'<td style="color:var(--gold)">'+fmtM(z.total_ca||0)+'</td><td style="color:var(--text3)">'+fmtM(z.total_ht||0)+'</td><td>'+saEsc(z.nb_tickets||0)+'</td><td>'+saEsc(z.nb_annulations||0)+'</td>'
      +'<td style="color:var(--'+(e?'red':'text3')+')">'+(e?fmtM(e):'—')+'</td><td style="font-family:var(--code);font-size:12px;color:var(--text2)">'+(z.hash?saEsc(String(z.hash).slice(0,12))+'…':'—')+'</td></tr>'; });
  return h+'</tbody></table></div>'+lxPager('clot',Z.total,'clôtures');
}
function lxClotMode(m){ window._clotMode=m; clotEntete(); return clotMaj(); }
function lxClotSalon(v){ window._clotSalon=v||null; clotEntete(); return clotMaj(); }
function lxClotPeriode(v){ window._clotPer=CLOT_PERIODES.some(function(p){ return p[0]===v; })?v:'tout'; clotEntete(); return clotMaj(); }
function lxClotDate(k,v){ window[k==='du'?'_clotDu':'_clotAu']=v||null; clotEntete(); return clotMaj(); }
function lxClotEcarts(v){ window._clotEc=!!v; clotEntete(); return clotMaj(); }
function lxClotJour(){ return lxClotPeriode(window._clotPer==='jour'?'tout':'jour'); }
function lxClotEffacer(){ window._clotSalon=null; window._clotPer='tout'; window._clotDu=window._clotAu=null; window._clotEc=false; document.querySelectorAll('#clotDuL input,#clotAuL input').forEach(function(x){ x.value=''; }); clotEntete(); return clotMaj(); }

// Paramètres / Légal & Système
function rLegalPage(){
  var h='<div class="topbar"><h1>Légal <span>Documents & conformité</span></h1></div>';
  h+='<div class="card"><h3>Documents légaux publiés</h3>';
  h+='<div style="font-size:12px;color:var(--text3);margin-bottom:10px">Pages réellement en ligne. Leur texte ne se modifie pas depuis ce panneau.</div>';
  h+='<div style="display:grid;gap:8px">';
  // Liens vers les pages RÉELLEMENT publiées (vérifiées présentes dans le repo + footer site).
  var docs=[
    {nom:'Mentions légales',url:'https://luxyra.fr/mentions-legales'},
    {nom:'CGV / CGU',url:'https://luxyra.fr/cgv'},
    {nom:'Politique de confidentialité',url:'https://luxyra.fr/politique-confidentialite'},
    {nom:'DPA (sous-traitance RGPD)',url:'https://luxyra.fr/dpa'},
    {nom:'Suppression des données',url:'https://luxyra.fr/suppression-donnees'},
    // 2026-10-31 : liste complétée (pages présentes dans le dépôt et liées depuis le site)
    {nom:'Sécurité & RGPD',url:'https://luxyra.fr/securite-rgpd.html'},
    {nom:'Attestation de conformité de l’éditeur (caisse)',url:'https://luxyra.fr/nf525-attestation-generale.html'},
    {nom:'Vérifier un ticket / une archive de caisse',url:'https://luxyra.fr/verif-nf525.html'},
    {nom:'Tarifs publics',url:'https://luxyra.fr/tarifs'},
    {nom:'À propos (éditeur)',url:'https://luxyra.fr/a-propos.html'}
  ];
  docs.forEach(function(d){
    h+='<div style="display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-top:1px solid var(--border)"><span style="font-size:14px">'+saEsc(d.nom)+'</span><a href="'+d.url+'" target="_blank" rel="noopener" class="tb-btn" style="text-decoration:none">Voir la page</a></div>';
  });
  h+='</div></div>';
  // Conformité : ne plus afficher de coches vertes codées en dur. Renvoyer vers la page vérifiée.
  h+='<div class="card" style="margin-top:16px"><h3>Conformité</h3>';
  h+='<div style="font-size:14px;color:var(--text2);line-height:1.8">L\'état de conformité <strong>NF525 et RGPD</strong> n\'est pas affiché ici en statique : il est calculé en temps réel (protections de la caisse, archivage, accès…) sur la page dédiée.</div>';
  h+='<button class="tb-btn" style="margin-top:12px" data-lx-click="nav(\'qualite\',\'nf525\')">État NF525 vérifié</button> <button class="tb-btn" style="margin-top:12px" data-lx-click="nav(\'qualite\',\'rgpd\')">RGPD & purges</button>';
  h+='<div style="font-size:12px;color:var(--text3);margin-top:12px;line-height:1.6">Rappel : Luxyra fonctionne avec une <strong>attestation individuelle de l’éditeur</strong>, prévue à l’article 286, I, 3° bis du Code général des impôts. Aucune certification par un organisme n’a été demandée.</div>';
  h+='</div>';
  return h;
}
function rSystemPage(){
  var h='<div class="topbar"><h1>Système <span>État des services</span></h1><button type="button" class="tb-btn" data-lx-click="loadSystemHealth()">'+lxIc('relire')+'Actualiser</button></div>';
  h+='<div id="systemHealthBox"><div style="padding:30px;text-align:center;color:var(--text3)">Chargement…</div></div>';
  setTimeout(loadSystemHealth, 50);
  return h;
}

async function loadSystemHealth(){
  var box = document.getElementById('systemHealthBox');
  if(!box) return;
  // Récupère les vraies infos depuis la RPC admin_integrations_health (qu'on a fixée ce soir)
  // + Realtime chat (variable côté frontend)
  try {
    var r = await _sb.rpc('admin_integrations_health');
    if(r.error) throw new Error(r.error.message);
    var rows = r.data || [];
    var byService = {};
    rows.forEach(function(x){ byService[x.service] = x; });

    // Récupère le mode Stripe RÉEL depuis le détail du synthetic_check (pas un fallback hardcodé)
    var _stripeMode = '?';
    try {
      var lastSynth = await _sb.from('monitoring_synthetic_log')
        .select('details').eq('source','synthetic_check')
        .order('reported_at',{ascending:false}).limit(1).maybeSingle();
      if(lastSynth.data && Array.isArray(lastSynth.data.details)){
        var stripeStep = lastSynth.data.details.find(function(s){return s && s.source_label==='stripe_api';});
        if(stripeStep && stripeStep.mode){
          _stripeMode = String(stripeStep.mode).toUpperCase();
        }
      }
    } catch(_) {}

    // Mapping pour affichage en français
    var serviceLabels = {
      supabase_db: { name:'Base de données', sub: (SUPABASE_URL||'').replace('https://','').slice(0,30) },
      stripe_api: { name:'Stripe', sub: 'Paiements (mode ' + _stripeMode + ')' },
      brevo_api: { name:'Brevo', sub:'Service joignable (les envois ne sont pas vérifiés en temps réel)' },
      cloudflare_worker: { name:'Routage du site', sub:'Adresse luxyra.fr' }
    };

    function statusBadge(st){
      if(st === 'ok') return { color:'var(--green)', icon:'✓', label:'En ordre' };
      if(st === 'stale') return { color:'var(--orange)', icon:'⏱', label:'Périmé' };
      if(st === 'down') return { color:'var(--red)', icon:'✕', label:'En panne' };
      return { color:'var(--text3)', icon:'?', label:'Pas de données' };
    }

    var html = '<div class="kpi-row">';
    ['supabase_db','stripe_api','brevo_api','cloudflare_worker'].forEach(function(key){
      var data = byService[key] || { status:'no_data' };
      var lbl = serviceLabels[key] || { name:key, sub:'' };
      var b = statusBadge(data.status);
      var lastCheckTxt = '';
      if(data.last_check_at){
        var diffSec = Math.floor((Date.now() - new Date(data.last_check_at).getTime()) / 1000);
        if(diffSec < 60) lastCheckTxt = 'vérifié il y a '+diffSec+' sec';
        else if(diffSec < 3600) lastCheckTxt = 'vérifié il y a '+Math.floor(diffSec/60)+' min';
        else if(diffSec < 86400) lastCheckTxt = 'vérifié il y a '+Math.floor(diffSec/3600)+' h';
        else lastCheckTxt = 'vérifié il y a '+lxPl(Math.floor(diffSec/86400),'jour');
      }
      html += '<div class="kpi"><div class="kpi-label">'+lbl.name+'</div>';
      html += '<div class="kpi-value" style="color:'+b.color+'">'+b.label+'</div>';
      html += '<div class="kpi-sub">'+saEsc(lxPhrase(String(lbl.sub||'').replace(/\b[a-z0-9.-]*supabase\.[a-z]*/g,'').trim()||'Adresse de la base'))+(lastCheckTxt?'<br><span style="font-size:12px;color:var(--text3)">'+lastCheckTxt+'</span>':'')+'</div></div>';
    });
    // Realtime chat (frontend uniquement)
    var chatOn = !!window.CHAT_SUB;
    html += '<div class="kpi"><div class="kpi-label">Messagerie en direct</div>';
    html += '<div class="kpi-value" style="color:'+(chatOn?'var(--green)':'var(--text3)')+';font-size:20px">'+(chatOn?'Active':'Inactive')+'</div>';
    html += '<div class="kpi-sub">Liaison permanente avec la base</div></div>';
    html += '</div>';

    html += '<div style="margin-top:14px;padding:10px 14px;background:var(--gold-bg);border:1px solid var(--gold2);font-size:12px;color:var(--text3)">';
    html += 'État vérifié automatiquement toutes les 30 minutes. ';
    html += 'Touchez « Actualiser » pour relire l’état actuel.';
    html += '</div>';

    box.innerHTML = html;
  } catch(e){
    box.innerHTML = '<div style="padding:20px;background:var(--red-bg);border:1px solid var(--red);color:var(--red)">Erreur chargement : '+saEsc(lxPanne(e.message||e))+'</div>';
  }
}

// ===== ÉTABLISSEMENTS =====
// ============================================================
// GESTION PRO DES SALONS (2026-10-09) : filtres, tri, export, suivi commercial, actions groupées
// ============================================================
window._AF = window._AF || asFiltresVides();
window._ASEL = window._ASEL || {};
window._SUIVI = window._SUIVI || {};
var ETAPES = {nouveau:"Nouveau",essai:"En essai",a_relancer:"À relancer",client:"Client",fidele:"Fidèle",a_risque:"À risque",perdu:"Perdu"};
async function asChargerSuivi(){
  try{ var r=await lxLireBorne(_sb.from("admin_suivi_salons").select("*")); window._LECT.suivi=!!r.error; if(r.error) return; var m={}; (r.data||[]).forEach(function(x){m[x.salon_id]=x;}); window._SUIVI=m; }catch(e){}
}
function asSuivi(id){ var sx=(typeof gSalon==="function")?gSalon(id):null; var su=window._SUIVI[id]||{etape:"nouveau",etiquettes:[],rappel_le:null,rappel_note:""};
  if(sx&&sx.fermeLe) return Object.assign({},su,{etape:"perdu",rappel_le:null}); // 2026-10-12 : fermé = hors suivi
  return su; }
function asJoursEssai(s){ return s.status==="trial"?lxJoursRestants(s.trialEnd):null; }
// 26/12/2026 (revue, n° 42) : une alerte ou un raccourci part de filtres vides, puis pose les siens
function asFiltresVides(){ return {q:"",statut:"all",forfait:"all",etape:"all",etiquette:"",metier:"all",essai:"",inactif:"",tri:"created_desc"}; }
function asFiltrer(){
  var F=window._AF, q=(F.q||"").toLowerCase();
  var L=SALONS.filter(function(s){
    if(q && (s.nom+" "+s.ville+" "+s.email+" "+s.siret+" "+s.gerantNom+" "+s.gerantPrenom+" "+s.tel).toLowerCase().indexOf(q)<0) return false;
    if(F.statut==="ferme"){ if(!s.fermeLe) return false; } else if(s.fermeLe) return false; // 2026-10-12 : fermés à part
    if(F.statut==="pending"){ if(s.verif==="verified") return false; }
    else if(F.statut==="risk"){ if(!_salonRisk(s).risk) return false; }
    else if(F.statut!=="all" && F.statut!=="ferme" && s.status!==F.statut) return false;
    if(F.forfait==="offert"){ if(!lxEstOffert(s)) return false; } else if(F.forfait==="test"){ if(!lxEstTest(s)) return false; } else if(F.forfait!=="all" && (s.plan!==F.forfait || s.isFree)) return false;
    var su=asSuivi(s.id);
    if(F.etape!=="all" && su.etape!==F.etape) return false;
    if(F.etiquette && (su.etiquettes||[]).indexOf(F.etiquette)<0) return false;
    if(F.metier!=="all" && s.metier!==F.metier && (s.metiersAutres||[]).indexOf(F.metier)<0) return false;
    if(F.essai){ var j=asJoursEssai(s); if(j===null||j<=0||j>Number(F.essai)) return false; } // 26/12/2026 (revue, n° 43) : essais déjà finis exclus
    if(F.inactif){ var rk=_salonRisk(s); var hh=_salonHealthOf(s.id); var jours=hh&&hh.last_ticket?Math.floor((Date.now()-new Date(hh.last_ticket+"T12:00:00"))/86400000):9999; if(jours<Number(F.inactif)) return false; }
    if(F.rappel==="1"){ if(!su.rappel_le) return false; }
    return true;
  });
  var t=F.tri, hh=function(s){return _salonHealthOf(s.id)||{};};
  L.sort(function(a,b){
    if(t==="nom") return a.nom.localeCompare(b.nom);
    if(t==="created_asc") return new Date(a.created)-new Date(b.created);
    if(t==="ca") return (hh(b).ca_30d||0)-(hh(a).ca_30d||0);
    if(t==="essai") return (asJoursEssai(a)==null?9999:asJoursEssai(a))-(asJoursEssai(b)==null?9999:asJoursEssai(b));
    if(t==="rappel") return String(asSuivi(a.id).rappel_le||"9999").localeCompare(String(asSuivi(b.id).rappel_le||"9999"));
    if(t==="sante") return ((hh(a).score==null)?999:hh(a).score)-((hh(b).score==null)?999:hh(b).score);
    return new Date(b.created)-new Date(a.created);
  });
  return L;
}
function asToutesEtiquettes(){ var t={}; Object.keys(window._SUIVI).forEach(function(k){ (window._SUIVI[k].etiquettes||[]).forEach(function(e){t[e]=1;}); }); return Object.keys(t).sort(); }
function asSel(id,v){ if(v) window._ASEL[id]=1; else delete window._ASEL[id]; asMajBarre(); }
function asSelTout(v){ asFiltrer().forEach(function(s){ if(v) window._ASEL[s.id]=1; else delete window._ASEL[s.id]; }); asRafraichir(); }
function asSelection(){ return SALONS.filter(function(s){return window._ASEL[s.id];}); }
function asMajBarre(){ var n=asSelection().length, b=document.getElementById("asBarre"); if(!b) return; b.style.display=n?"flex":"none"; var c=document.getElementById("asNb"); if(c) c.textContent=lxPl(n,"établissement sélectionné")+(n>lxPgEtat("liste").par?", toutes pages comprises":""); document.querySelectorAll('[data-lx-change="asSelTout(this.checked)"]').forEach(function(x){ x.checked=n>0&&asFiltrer().every(function(s){ return window._ASEL[s.id]; }); }); }
function asCompteTexte(n){ return lxPl(n,"établissement")+" sur "+lxNb(SALONS.filter(function(x){return !x.fermeLe;}).length); }
function asSet(k,v){ window._AF[k]=v; asRafraichir(); }
function asPage(L){ return lxPgBornes("liste",L.length,JSON.stringify(window._AF||{})); }
function asRafraichir(){ var tb=document.getElementById("sTbody"); var L=asFiltrer(), B=asPage(L), pg=document.getElementById("asPages"); if(tb) tb.innerHTML=asLignes(L.slice(B.a,B.b)); if(pg) pg.innerHTML=lxPager("liste",L.length,"établissements"); var c=document.getElementById("asCompte"); if(c) c.textContent=asCompteTexte(L.length); asMajBarre(); }
var LX_FILTRES_NOMS={statut:'Statut',forfait:'Forfait',etape:'Étape',etiquette:'Étiquette',metier:'Métier',essai:'Fin d’essai',inactif:'Activité',rappel:'Rappels',tri:'Tri'};
function asSelect(k,opts){ var v=window._AF[k]; return '<select aria-label="'+saEsc(LX_FILTRES_NOMS[k]||k)+'" data-lx-change="asSet(\''+saJs(k)+'\',this.value)">'+opts.map(function(o){return '<option value="'+saEsc(o[0])+'"'+(String(v)===String(o[0])?' selected':'')+'>'+saEsc(o[1])+'</option>';}).join("")+'</select>'; }
function rSalons(){
  setTimeout(function(){ asChargerSuivi().then(asRafraichir); lxLoadSalonHealth(); asChargerDemarrage().then(asRafraichir); },30);
  var h='<div class="topbar"><h1>Liste &amp; fiches <span id="asCompte">'+asCompteTexte(SALONS.filter(function(x){return !x.fermeLe;}).length)+'</span></h1><div class="lx-li"><button class="tb-btn" data-lx-click="asExport(false)">'+lxIc("telecharger")+'Exporter la liste</button><button class="tb-btn primary" data-lx-click="addModal()">'+lxIc("mail")+'Envoyer un lien d’inscription</button></div></div>';
  h+=lxListeErreur("salons","liste des établissements"+(SALONS.length?" (dernière liste lue affichée ci-dessous)":""));
  h+='<div class="search-box">'+lxIc("recherche")+'<input id="sSearch" aria-label="Rechercher un établissement" value="'+saEsc(window._AF.q)+'" placeholder="'+(window.innerWidth<900?'Nom, ville, SIRET, téléphone…':'Nom, ville, adresse e-mail, SIRET, gérant, téléphone…')+'" data-lx-input="lxAsRech(this.value)"></div>';
  // 2026-10-31 (I9) : filtres repliés sur téléphone (ouverts sur ordinateur), avec le nombre de filtres actifs
  var _af=window._AF||{}, _nbF=["statut","forfait","etape","metier"].filter(function(k){return _af[k]&&_af[k]!=="all";}).length+["etiquette","essai","inactif","rappel"].filter(function(k){return !!_af[k];}).length;
  h+='<details class="lx-filtres"'+((window.innerWidth>=900||window._asFiltresOuverts)?' open':'')+' data-lx-toggle="lxAsFiltres(this.open)"><summary>'+lxIc('reglage')+'Filtres et tri'+(_nbF?' <span class="badge badge-gold">'+lxPl(_nbF,'filtre actif')+'</span>':'')+lxIc('bas')+'</summary>';
  h+='<div class="lx-fgr">';
  h+=asSelect("statut",[["all","Tous les statuts"],["active","Actifs"],["trial","Essai"],["past_due","Impayés"],["suspended","Suspendus"],["cancelled","Résiliés"],["ferme","Fermés"],["pending","Non vérifiés"],["risk","Inactifs depuis 7 jours ou plus"]]);
  h+=asSelect("forfait",[["all","Tous les forfaits"],["essential","Essentiel"],["pro","Pro"],["offert","Offerts"],["test","Comptes de test"]]);
  h+=asSelect("etape",[["all","Toutes les étapes"]].concat(Object.keys(ETAPES).map(function(k){return [k,ETAPES[k]];})));
  h+=asSelect("etiquette",[["","Toutes les étiquettes"]].concat(asToutesEtiquettes().map(function(e){return [e,""+e];})));
  h+=asSelect("metier",[["all","Tous les métiers"],["coiffure","Coiffure"],["barbier","Barbier"],["esthetique","Esthétique"],["ongles","Ongles"],["regard","Cils & sourcils"],["maquillage","Maquillage"],["tatouage","Tatouage & piercing"],["spa","Spa & massages"],["bien_etre","Bien-être"]]);
  h+=asSelect("essai",[["","Fin d'essai : toutes"],["3","Fin d'essai sous 3 jours"],["7","Fin d'essai sous 7 jours"]]);
  h+=asSelect("inactif",[["","Activité : toutes"],["7","Sans ticket depuis 7 jours"],["30","Sans ticket depuis 30 jours"]]);
  h+=asSelect("rappel",[["","Rappels : tous"],["1","Avec rappel"]]);
  h+=asSelect("tri",[["created_desc","Tri : plus récents"],["created_asc","Plus anciens"],["nom","Nom de A à Z"],["ca","Chiffre d'affaires sur 30 jours"],["essai","Fin d'essai proche"],["rappel","Prochain rappel"],["sante","Santé la plus faible"]]);
  h+='</div></details>';
  h+='<label class="lx-toutsel"><span class="lx-coche"><input type="checkbox" data-lx-change="asSelTout(this.checked)"></span>Tout sélectionner</label>';
  h+='<div id="asBarre" class="lx-sel" style="display:none"><b id="asNb"></b>';
  h+=[["asGroupe(\'email\')","mail","Envoyer un e-mail"],["asGroupe(\'sms\')","sms","Ajouter des SMS"],["asGroupe(\'essai\')","horloge","Prolonger l’essai"],["asGroupe(\'etape\')","etape","Changer l’étape"],["asGroupe(\'etiquette\')","etiquette","Ajouter une étiquette"],["asExport(true)","telecharger","Exporter"],["lxAsSelVider()","fermer","Désélectionner"]].map(function(x){ return '<button class="tb-btn" data-lx-click="'+x[0]+'">'+lxIc(x[1])+x[2]+'</button>'; }).join('')+'</div>';
  var _L=asFiltrer(), _B=asPage(_L);
  h+='<div class="table-wrap" id="pgT-liste"><table class="lx-cartes"><tr><th><label class="lx-coche" style="margin:-10px 0"><input type="checkbox" aria-label="Tout sélectionner" data-lx-change="asSelTout(this.checked)"></label></th><th>Établissement</th><th>Forfait</th><th>Statut</th><th>Étape et rappel</th><th>Santé</th><th>Clients et démarrage</th><th>Activité</th><th></th></tr><tbody id="sTbody">'+asLignes(_L.slice(_B.a,_B.b))+'</tbody></table></div><div id="asPages" data-pg-zone="liste">'+lxPager("liste",_L.length,"établissements")+'</div>';
  return h;
}
function lxMetier(m){ return LX_AUD_METIERS[m]||String(m||'—'); }
function asLignes(L){
  var h="";
  L.forEach(function(s){
    var su=asSuivi(s.id), j=asJoursEssai(s), hh=_salonHealthOf(s.id)||{}, d=asDemarrageScore(s.id), nb=hh.clients!=null?hh.clients:s.clients;
    var et=(s.siretAlerte?'<span class="badge badge-orange" title="'+saEsc(s.siretAlerte)+'">SIRET à vérifier</span>':'')+(su.etiquettes||[]).map(function(e){ return '<span class="badge">'+saEsc(e)+'</span>'; }).join('');
    h+='<tr><td class="c1"><label class="lx-coche"><input type="checkbox" aria-label="Sélectionner '+saEsc(s.nom)+'" '+(window._ASEL[s.id]?'checked':'')+' data-lx-change="asSel(\''+saJs(s.id)+'\',this.checked)"></label></td>';
    h+='<td class="c2 lx-large"><div class="td-salon"><div class="td-avatar">'+saAvatar(s)+'</div><div><button type="button" class="lx-lien nom" data-lx-click="openD(\''+saJs(s.id)+'\')">'+saEsc(s.nom)+'</button><div class="td-city">'+saEsc([lxMetier(s.metier),s.ville,saModeCourt(s).replace(/^[EÀM]/,function(c){ return c.toLowerCase(); })].filter(Boolean).join(' · '))+'</div>'+(et?'<div class="lx-li" style="gap:5px;margin-top:4px">'+et+'</div>':'')+'</div></div></td>';
    h+='<td>'+planB(s.plan)+(lxEstOffert(s)?'<small class="lx-mini">Offert</small>':(lxEstTest(s)?'<small class="lx-mini">Compte de test</small>':''))+'</td>';
    h+='<td>'+statusB(s.fermeLe?"ferme":s.status)+(j!==null?'<small class="lx-mini'+(j<=3?' da':'')+'">'+(j>0?lxPl(j,'jour restant'):'Essai terminé')+'</small>':'')+'<small class="lx-mini">Inscrit le '+fmtD(s.created)+'</small></td>';
    h+='<td>'+saEsc(ETAPES[su.etape]||su.etape)+(su.rappel_le?'<small class="lx-mini'+(su.rappel_le<=lxJourParis()?' da':'')+'"><b>Rappel le '+fmtD(su.rappel_le)+'</b></small>':'<small class="lx-mini">Aucun rappel</small>')+'</td>';
    h+='<td data-l="Santé sur 100">'+asScoreBadge(s.id)+'</td>';
    h+='<td>'+lxPl(nb,'client')+(d==null?'<small class="lx-mini">Démarrage : lecture…</small>':'<small class="lx-mini '+(d>=6?'ok':d>=3?'at':'da')+'">Démarrage '+d+' sur 7</small>')+'</td>'+_salonActivityCell(s);
    h+='<td class="c9 lx-large"><div class="td-actions" style="flex-wrap:nowrap"><button class="td-btn" data-lx-click="openD(\''+saJs(s.id)+'\')" title="Fiche" aria-label="Fiche : '+saEsc(s.nom)+'">'+lxIc('fiche')+'<span>Fiche</span></button><button class="td-btn" data-lx-click="lxOuvrirLien(\'mailto:'+saJs(s.email)+'\')" title="E-mail" aria-label="E-mail : '+saEsc(s.nom)+'">'+lxIc('mail')+'<span>E-mail</span></button>'+(s.tel?'<button class="td-btn" data-lx-click="lxOuvrirLien(\'tel:'+saJs(s.tel)+'\')" title="Appeler" aria-label="Appeler : '+saEsc(s.nom)+'">'+lxIc('tel')+'<span>Appeler</span></button>':'')+'</div></td></tr>';
  });
  return h||'<tr><td colspan="9" style="text-align:center;padding:40px">Aucun établissement ne correspond.</td></tr>';
}
function asExport(selection){
  var L=selection?asSelection():asFiltrer();
  var cols=["Nom","Ville","CP","Adresse","E-mail","Téléphone","SIRET","Forme","Gérant","Forfait","Offert","Statut","Fin essai","Étape","Étiquettes","Rappel","Clients","Collaborateurs","Tickets 30 j","CA 30 j","Dernier ticket","Crédits SMS","Créé le"];
  var q=lxCsv;
  var rows=[cols.map(q).join(";")];
  L.forEach(function(s){ var su=asSuivi(s.id), hh=_salonHealthOf(s.id)||{};
    rows.push([s.nom,s.ville,s.cp,s.adresse,s.email,s.tel,s.siret,s.formeJur,(s.gerantPrenom+" "+s.gerantNom).trim(),s.plan,s.isFree?"oui":"",s.status,s.trialEnd?lxJourParis(s.trialEnd):"",ETAPES[su.etape]||su.etape,(su.etiquettes||[]).join(", "),su.rappel_le||"",s.clients,s.collabs,hh.tickets_30d||0,String(hh.ca_30d||0).replace(".",","),hh.last_ticket||"",s.smsCredits,s.created?lxJourParis(s.created):""].map(q).join(";")); });
  var blob=new Blob(["﻿"+rows.join("\r\n")],{type:"text/csv;charset=utf-8"});
  var a=document.createElement("a"); a.href=URL.createObjectURL(blob); a.download="luxyra-salons-"+lxJourParis()+".csv"; a.click();
  // 03/11 (audit RGPD panel, mineur) : export des coordonnées des établissements noté au journal admin
  // 28/12/2026 (lot 2, n° 70) : résultat attendu ; un export non noté est dit
  lxJournal("EXPORT_CSV_ETABLISSEMENTS",{cible:"salons",details:L.length+" établissement(s) exporté(s)"+(selection?" (sélection)":"")}).then(function(j){ if(j===null||j===undefined) toast("Fichier créé, mais l’export n’a pas pu être noté au journal.","error"); });
}
// 26/12/2026 (revue, n° 65) : cellule d'un fichier CSV. Une valeur qui commence par = + - @ (ou tabulation, retour) serait exécutée comme
// une formule par le tableur : elle est précédée d'une apostrophe. Les nombres (« -12,50 ») restent des nombres.
function lxCsv(v){ v=(v==null?"":String(v)); if(/^\s*[=+\-@\t\r]/.test(v)&&!/^-?\d+([.,]\d+)?$/.test(v)) v="'"+v; return '"'+v.replace(/"/g,'""')+'"'; }
// 26/12/2026 : e-mails aux établissements dans le style Luxyra (même gabarit que lxMailLayout du worker : en-tête noir et or, logo,
// mentions de l'expéditeur). Le texte se saisit comme avant ; quatre mises en forme facultatives, une par ligne :
//   « - » liste à puces · « ! » encadré · « @ » pastille sous le titre · « [Texte du bouton](https://…) » bouton. **gras** partout.
// Tout le texte saisi est échappé ; aucune balise n'est acceptée.
function saMailGras(t){ return saEsc(t).replace(/\*\*([^*]+)\*\*/g,"<b>$1</b>"); }
// lien (message commercial seulement) : adresse de désinscription, ajoutée au pied
function saMailLuxyra(sujet, texte, lien){
  var L=String(texte==null?"":texte).replace(/\r/g,"").split("\n"), corps="", pastilles="", para=[], puces=[];
  while(L.length&&!L[L.length-1].trim()) L.pop();
  if(L.length&&/^alexandre\.?$/i.test(L[L.length-1].trim())) L.pop(); // la signature est ajoutée par le gabarit
  var vider=function(){
    if(para.length){ corps+='<p style="margin:0 0 14px">'+para.map(saMailGras).join("<br>")+'</p>'; para=[]; }
    if(puces.length){ corps+='<ul style="margin:0 0 14px;padding-left:20px">'+puces.map(function(x){return '<li style="margin-bottom:6px">'+saMailGras(x)+'</li>';}).join("")+'</ul>'; puces=[]; }
  };
  L.forEach(function(l){
    var t=l.trim(), m;
    if(!t){ vider(); return; }
    if(/^-\s+/.test(t)){ if(para.length){ corps+='<p style="margin:0 0 14px">'+para.map(saMailGras).join("<br>")+'</p>'; para=[]; } puces.push(t.replace(/^-\s+/,"")); return; }
    if(puces.length) vider();
    if(/^@\s+/.test(t)){ pastilles+='<div style="margin:0 0 18px"><span style="display:inline-block;padding:5px 12px;border:1px solid #c8a84e;border-radius:30px;color:#8a6d1f;font-size:13px;font-weight:700">'+saEsc(t.replace(/^@\s+/,""))+'</span></div>'; return; }
    if(/^!\s+/.test(t)){ vider(); corps+='<div style="margin:0 0 16px;padding:12px 16px;border-left:3px solid #c8a84e;background:#faf6ea;border-radius:0 8px 8px 0">'+saMailGras(t.replace(/^!\s+/,""))+'</div>'; return; }
    if((m=t.match(/^\[([^\]]{1,80})\]\((https:\/\/[^\s()<>"']{1,300})\)$/))){ vider(); corps+='<p style="text-align:center;margin:22px 0"><a href="'+saEsc(m[2])+'" style="display:inline-block;background:#c8a84e;color:#111;text-decoration:none;font-weight:700;padding:13px 26px;border-radius:30px">'+saEsc(m[1])+'</a></p>'; return; }
    para.push(t);
  });
  vider();
  corps+='<p style="margin:24px 0 0">Alexandre<br><span style="color:#888;font-size:13px">Fondateur de Luxyra</span></p>';
  return '<div style="background:#f4f1ea;padding:24px 10px;margin:0">'
    +'<div style="max-width:580px;margin:0 auto;background:#ffffff;border-radius:14px;overflow:hidden;border:1px solid #e6dcc3;font-family:-apple-system,\'Segoe UI\',Arial,sans-serif;color:#1a1a1a;font-size:15px;line-height:1.6">'
    +'<div style="background:#0b0b0b;padding:26px 20px 20px;text-align:center;border-bottom:3px solid #c8a84e">'
    +'<img src="https://luxyra.fr/email/luxyra-logo-128.png" width="64" height="64" alt="Luxyra" style="display:block;margin:0 auto 10px;border-radius:12px">'
    +'<div style="color:#d4a843;font-family:Georgia,\'Times New Roman\',serif;font-size:22px;letter-spacing:6px">LUXYRA</div>'
    +'<div style="color:#8c8270;font-size:11px;letter-spacing:1px;margin-top:4px">GESTION &amp; CAISSE POUR LES PROFESSIONNELS DE LA BEAUTÉ ET DU BIEN-ÊTRE</div></div>'
    +'<div style="padding:28px 26px 8px"><h1 style="margin:0 0 16px;font-family:Georgia,\'Times New Roman\',serif;font-size:22px;font-weight:400;color:#1a1a1a;line-height:1.3">'+saEsc(sujet)+'</h1>'+pastilles+corps+'</div>'
    +'<div style="padding:16px 26px 22px;font-size:11px;color:#8a8a8a;border-top:1px solid #eee;margin-top:18px;line-height:1.5">Luxyra — Alexandre JENSEN, entrepreneur individuel — SIRET 910 928 464 00023<br>29 rue de l\'Abbé Alexandre Pax, 57200 Sarreguemines — <a href="mailto:contact@luxyra.fr" style="color:#b8922e">contact@luxyra.fr</a> — <a href="https://luxyra.fr" style="color:#b8922e">luxyra.fr</a>'+(lien?'<div style="margin-top:8px;font-size:12px;color:#666">Vous recevez ce message car vous utilisez Luxyra. <a href="'+saEsc(lien)+'" style="color:#6b4f0e;text-decoration:underline">Ne plus recevoir nos messages commerciaux</a></div>':'')+'</div>'
    +'</div></div>';
}
// version texte du même e-mail (messageries sans mise en forme)
function saMailTexte(texte, lien){
  var L=String(texte==null?"":texte).replace(/\r/g,"").split("\n");
  while(L.length&&!L[L.length-1].trim()) L.pop();
  if(L.length&&/^alexandre\.?$/i.test(L[L.length-1].trim())) L.pop();
  return L.map(function(l){ var t=l.trim(); return t.replace(/^[@!]\s+/,"").replace(/^\[([^\]]{1,80})\]\((https:\/\/[^\s()<>"']{1,300})\)$/,"$1 : $2").replace(/\*\*([^*]+)\*\*/g,"$1"); }).join("\n")+"\n\nAlexandre\nFondateur de Luxyra"+(lien&&lien!=="#"?"\n\nVous recevez ce message car vous utilisez Luxyra. Ne plus recevoir nos messages commerciaux : "+lien:"");
}
// 26/12/2026 (revue, n° 9) : un envoi, avec nouvel essai quand le serveur demande d'attendre (20 envois par minute et par adresse).
// Seul un refus « trop de requêtes » est réessayé : après une coupure, l'e-mail a pu partir, on ne le renvoie pas.
async function emEnvoyerUn(charge,route){
  for(var k=0;;k++){
    var r; try{ r=await fetch(route||"/api/email/custom",{method:"POST",headers:{"Content-Type":"application/json","Authorization":"Bearer "+(await lxAdminJeton())},body:JSON.stringify(charge)}); }catch(e){ return {ok:false,raison:"réponse non reçue, à vérifier"}; }
    var j=await r.json().catch(function(){return null;});
    if(r.ok&&j&&j.success===true) return {ok:true,doublon:!!j.deduplique}; // 27/12/2026 (M2) : le serveur répond 200 avec success:false quand l'envoi est refusé
    if(r.status!==429||k>=4) return {ok:false,raison:String((j&&j.error)||(r.ok?"envoi non confirmé, à vérifier":"erreur "+r.status)).slice(0,120)};
    await new Promise(function(f){ setTimeout(f,21000); });
  }
}
// 28/12/2026 (lot 2, n° 30) : avancement visible, un seul traitement groupé à la fois, arrêt possible, compte rendu et journal même partiels
window._GRP=null; // {titre, fait, total, arret, centre}
function asGroupeAvance(fait){ // G.centre : fenêtre au milieu de l'écran (e-mails) ; sinon encart en bas
  var G=window._GRP, el=document.getElementById("lxGrp"); if(!G){ if(el) el.remove(); return; } G.fait=fait;
  if(!el){ el=document.createElement("div"); el.id="lxGrp"; el.setAttribute("role","status"); if(G.centre){ el.className="mbg"; el.style.zIndex="10040"; } else el.style.cssText="position:fixed;left:50%;transform:translateX(-50%);bottom:16px;z-index:10040;width:min(440px,calc(100vw - 24px));box-sizing:border-box;background:var(--bg2);border:1px solid var(--gold);padding:14px 16px;box-shadow:0 8px 30px var(--ombre)"; document.body.appendChild(el); }
  var pc=Math.round(fait*100/Math.max(1,G.total)), t=saEsc(G.titre)+' : '+saNum(fait)+' sur '+saNum(G.total), stop='<button type="button" class="tb-btn" data-lx-click="asGroupeArreter()"'+(G.arret?' disabled':'')+'>'+(G.arret?'Arrêt en cours…':'Arrêter')+'</button>';
  var h=(G.centre?'<div class="lx-fen-t"><h2>'+t+'</h2>'+stop+'</div>':'<div style="display:flex;justify-content:space-between;gap:10px;align-items:center"><b style="font-size:14px">'+t+'</b>'+stop+'</div>')+'<div role="progressbar" aria-label="'+saEsc(G.titre)+'" aria-valuemin="0" aria-valuemax="'+saNum(G.total)+'" aria-valuenow="'+saNum(fait)+'" style="height:8px;background:var(--bg4);overflow:hidden;margin:8px 0 6px"><i style="display:block;height:100%;width:'+pc+'%;background:var(--barre)"></i></div><div style="font-size:12px;color:var(--text2)">Gardez cette page ouverte jusqu’à la fin.</div>';
  el.innerHTML=G.centre?'<div class="mbox">'+h+'</div>':h;
}
function asGroupeArreter(){ if(window._GRP){ window._GRP.arret=true; asGroupeAvance(window._GRP.fait); } }
window.addEventListener("beforeunload",function(e){ if(window._GRP){ e.preventDefault(); e.returnValue=""; } });
async function asGroupeBilan(n,ko){ if(ko.length) (await lxAlert((n-ko.length)+" sur "+n+" enregistrés.\n\nNon enregistrés : "+ko.slice(0,30).join(", ")+(ko.length>30?"…":""),{titre:"Suivi enregistré en partie"})); }
// ===== E-MAIL À UN OU PLUSIEURS ÉTABLISSEMENTS (29/12/2026, lot 4, n° 39 et 83) : une seule fenêtre =====
// Destinataires, message modifiable et aperçu réel ensemble. Message d'information : route /api/email/custom, comme avant.
// Message commercial : route /api/admin/email-etablissement, SEULE capable de poser le vrai lien de désinscription et de refuser un établissement
// désinscrit. Tant qu'elle n'est pas en service, le choix « commercial » est bloqué : aucun message commercial ne peut partir sans lien.
var MG=null, MG_LIEN='{{LIEN_DESINSCRIPTION}}', MG_ROUTE='/api/admin/email-etablissement';
var MG_GROUPES=[['sel','Ma sélection'],['actifs','Tous les actifs'],['payant','Abonnés payants seulement'],['offert','Offerts'],['essai','En essai']];
function mgBase(g){ return g==='sel'?MG.sel.map(gSalon).filter(Boolean):SALONS.filter(function(s){ var c=lxCategorie(s); return !s.fermeLe&&(g==='actifs'?c==='payant'||c==='offert':c===g); }); }
function mgListe(){ var b=mgBase(MG.g).map(function(s){ return s.id; }).concat(MG.plus); return SALONS.filter(function(s){ return b.indexOf(s.id)>=0&&!MG.ote[s.id]; }); }
function mgAdresse(s){ return /^[^\s@<>,;]{1,64}@[^\s@<>,;]{1,190}\.[A-Za-z0-9-]{2,63}$/.test(String(s.email||'').trim()); }
function mgExclu(s){ return !mgAdresse(s)?'sans':MG.com&&MG.desins[s.id]?'desins':''; }
function mgOk(){ return mgListe().filter(function(s){ return !mgExclu(s); }); }
// {nom} et {prenom} ; sans prénom : « Bonjour {prenom}, » devient « Bonjour, », et « {prenom}, votre… » devient « Votre… »
function mgPerso(t,s){
  var p=String(s.gerantPrenom||'').trim(), n=String(s.nom||''); t=String(t==null?'':t);
  t=p?t.replace(/\{prenom\}/g,function(){ return p; }):t.replace(/^([ \t]*(?:[-!@][ \t]+)?)\{prenom\}[ \t]*,?[ \t]*(\S?)/gm,function(m,a,c){ return a+c.toUpperCase(); }).replace(/[ \t]*\{prenom\}/g,'');
  return t.replace(/\{nom\}/g,function(){ return n; });
}
function mgBouton(){ var t=MG.bt.trim(), u=MG.bu.trim(); return t&&u?{t:t.replace(/\[/g,'(').replace(/\]/g,')').slice(0,80),u:u}:null; }
// Texte complet au format des modèles : la signature, ajoutée par le gabarit, est retirée ; le bouton vient après le message
function mgTexte(s){ var L=mgPerso(MG.corps,s).replace(/\r/g,'').split('\n'), b=mgBouton(); while(L.length&&!L[L.length-1].trim()) L.pop(); if(L.length&&/^alexandre\.?$/i.test(L[L.length-1].trim())) L.pop(); return L.join('\n')+(b?'\n\n['+b.t+']('+b.u+')':''); }
function mgProbleme(){
  var t=MG.bt.trim(), u=MG.bu.trim();
  if(!mgOk().length) return 'Choisissez au moins un destinataire.'; if(!MG.sujet.trim()) return 'Écrivez l’objet de l’e-mail.'; if(!MG.corps.trim()) return 'Écrivez le message.';
  if(t&&!u) return 'Indiquez l’adresse du lien, ou effacez le texte du bouton.'; if(u&&!t) return 'Indiquez le texte du bouton, ou effacez l’adresse du lien.';
  if(u&&!/^https:\/\/[^\s()<>"']{1,300}$/.test(u)) return 'L’adresse du lien doit commencer par https:// et ne contenir ni espace ni parenthèse.';
  return '';
}
async function mgOuvrir(ids){
  if(window._GRP){ await lxAlert("Un traitement est déjà en cours ("+window._GRP.titre+"). Attendez la fin ou arrêtez-le.",{titre:"Déjà en cours"}); return; }
  if(document.getElementById('lxMg')) return;
  MG={g:'sel',sel:(ids||asSelection().map(function(s){ return s.id; })).slice(),plus:[],ote:{},modeles:null,mod:'',sujet:'',corps:'',bt:'',bu:'',com:false,comChoisi:false,pret:null,desins:{},ap:null,sale:false,occupe:false,moi:''};
  var d=document.createElement('div'); d.id='lxMg'; d.className='mbg'; d.style.zIndex='9990';
  d.innerHTML='<div class="mbox em" data-vue="ecrire"><div class="em-h"><div class="lx-fen-t" style="margin:0"><h2>Envoyer un e-mail</h2><button type="button" class="btn ic" aria-label="Fermer" title="Fermer" data-lx-click="mgFermer()">'+lxIc('fermer')+'</button></div></div>'
    +'<div class="em-corps"><div class="lx-onglets em-vues" role="group" aria-label="Partie affichée"><button type="button" class="active" data-v="ecrire" data-lx-click="mgVue(\'ecrire\')">Rédaction</button><button type="button" data-v="ap" data-lx-click="mgVue(\'ap\')">Aperçu</button></div>'
    +'<div class="em-g"><div class="em-r"><div class="em-t">Destinataires</div><div id="mgDest"></div><div class="em-t">Message</div>'
    +'<label class="lx-ch">Partir d’un modèle<select id="mgMod" data-lx-change="mgModele(this.value)"><option value="">Message libre</option></select></label><div id="mgModErr"></div>'
    +'<label class="lx-ch">Objet de l’e-mail<input id="mgSujet" maxlength="200" data-lx-input="mgSaisie(\'sujet\',this.value)"></label>'
    +'<label class="lx-ch">Message, modifiable avant l’envoi<textarea id="mgCorps" rows="11" data-lx-input="mgSaisie(\'corps\',this.value)"></textarea></label>'
    +'<div class="em-ins"><span class="lx-mini">Insérer :</span><button type="button" class="lx-lien" data-lx-click="mgInserer(\'{prenom}\')">prénom du gérant</button><button type="button" class="lx-lien" data-lx-click="mgInserer(\'{nom}\')">nom de l’établissement</button></div>'
    +'<div class="em-2"><label class="lx-ch">Texte du bouton (facultatif)<input id="mgBt" maxlength="80" data-lx-input="mgSaisie(\'bt\',this.value)"></label><label class="lx-ch">Adresse du lien<input id="mgBu" type="url" inputmode="url" placeholder="https://luxyra.fr/…" maxlength="300" data-lx-input="mgSaisie(\'bu\',this.value)"></label></div>'
    +'<details class="em-aide"><summary>Aide à la mise en forme</summary><div class="lx-mini">Au début d’une ligne : « - » pour une liste, « ! » pour un encadré, « @ » pour une pastille sous le titre. Un mot entre **deux étoiles** est en gras. Le bouton est placé après le message, puis la signature « Alexandre, fondateur de Luxyra » est ajoutée.</div></details>'
    +'<div id="mgCom"></div></div>'
    +'<div class="em-v"><div class="em-at"><b>Aperçu</b><label class="lx-mini">Tel que le recevra <select id="mgAp" data-lx-change="mgApercuDe(this.value)"></select></label></div><div class="em-ap" id="mgVueMail"></div><div class="lx-mini em-pr" id="mgNote"></div></div></div></div>'
    +'<div class="em-p"><div class="em-rec" id="mgRecap" role="status"></div><div class="em-b"><button type="button" class="dp-btn" data-lx-click="mgFermer()">Annuler</button><button type="button" class="dp-btn" id="mgEssai" data-lx-click="mgEssai()">'+lxIc('mail')+'M’envoyer un essai</button><button type="button" class="tb-btn primary" id="mgEnv" data-lx-click="mgEnvoyer()"></button></div></div></div>';
  document.body.appendChild(d); mgDest(); mgCommercial(); mgMaj(); lxDlgOuvert(d); mgEtat(); mgModeles();
  try{ var s=await _sb.auth.getSession(); if(MG) MG.moi=(s&&s.data&&s.data.session&&s.data.session.user&&s.data.session.user.email)||''; }catch(e){}
}
async function mgFermer(){
  if(!MG||MG.occupe) return; if(MG.sale&&!(await lxConfirm("Fermer sans envoyer ? Votre message ne sera pas gardé.",{titre:"Fermer la fenêtre",ok:"Fermer sans envoyer"}))) return; mgRetirer(); }
function mgRetirer(){ var d=document.getElementById('lxMg'); if(d){ d.remove(); lxDlgFerme(d); } MG=null; }
function mgVue(v){ var b=document.querySelector('#lxMg .mbox'); if(!b) return; b.setAttribute('data-vue',v); b.querySelectorAll('.em-vues button').forEach(function(x){ x.classList.toggle('active',x.getAttribute('data-v')===v); }); lxOngletVisible(b.querySelector('.em-vues')); b.querySelector('.em-corps').scrollTop=0; }
async function mgModeles(){
  var r=await lxLireBorne(_sb.from("admin_email_modeles").select("*").order("nom")); if(!MG) return; MG.modeles=r.data||[]; var e=document.getElementById('mgMod'), z=document.getElementById('mgModErr'); if(!e) return;
  if(r.error){ console.warn('[modèles]',r.error.message); z.innerHTML='<div class="lx-mini at">Vos modèles n’ont pas pu être lus. Vous pouvez écrire librement. <button type="button" class="lx-lien" data-lx-click="mgModeles()">Réessayer</button></div>'; return; }
  z.innerHTML=''; e.innerHTML='<option value="">Message libre</option>'+MG.modeles.map(function(m){ return '<option value="'+saNum(m.id)+'">'+saEsc(m.nom)+'</option>'; }).join(''); e.value=MG.mod;
}
async function mgModele(v){
  if(MG.sale&&(MG.corps.trim()||MG.sujet.trim())&&!(await lxConfirm("Remplacer votre message par "+(v?"ce modèle":"un message vide")+" ?",{titre:"Changer de modèle",ok:"Remplacer"}))){ var e=document.getElementById('mgMod'); if(e) e.value=MG.mod; return; }
  if(!MG) return; var m=(MG.modeles||[]).filter(function(x){ return String(x.id)===String(v); })[0]||{sujet:'',corps:''}, L=String(m.corps||'').replace(/\r/g,'').split('\n'), b=null;
  for(var i=L.length-1;i>=0&&!b;i--){ b=/^\s*\[([^\]]{1,80})\]\((https:\/\/[^\s()<>"']{1,300})\)\s*$/.exec(L[i]); if(b) L.splice(i,1); } // le bouton du modèle va dans ses deux champs
  MG.mod=v; MG.sujet=m.sujet||''; MG.corps=L.join('\n').replace(/\n{3,}/g,'\n\n').replace(/\s+$/,''); MG.bt=b?b[1]:''; MG.bu=b?b[2]:''; MG.sale=false;
  [['mgMod','mod'],['mgSujet','sujet'],['mgCorps','corps'],['mgBt','bt'],['mgBu','bu']].forEach(function(x){ var e=document.getElementById(x[0]); if(e) e.value=MG[x[1]]; }); mgMaj();
}
function mgSaisie(k,v){ if(!MG||['sujet','corps','bt','bu'].indexOf(k)<0) return; MG[k]=v; MG.sale=true; mgMaj(); }
function mgInserer(t){ var e=document.getElementById('mgCorps'), a=e.selectionStart, z=e.selectionEnd; e.value=e.value.slice(0,a)+t+e.value.slice(z); e.focus(); e.selectionStart=e.selectionEnd=a+t.length; mgSaisie('corps',e.value); }
function mgGroupe(g){ MG.g=g; MG.ote={}; MG.plus=[]; mgDest(); mgMaj(); }
function mgOter(id){ MG.ote[id]=1; MG.plus=MG.plus.filter(function(x){ return x!==id; }); mgDest(); mgMaj(); var e=document.getElementById('mgGrp'); if(e) e.focus(); }
function mgAjouter(id){ if(!id) return; delete MG.ote[id]; if(MG.plus.indexOf(id)<0) MG.plus.push(id); mgDest(); mgMaj(); }
function mgApercuDe(id){ MG.ap=id; mgMaj(); }
function mgDest(){
  var z=document.getElementById('mgDest'); if(!z) return; var L=mgListe(), hors=SALONS.filter(function(s){ return !s.fermeLe&&L.indexOf(s)<0; });
  z.innerHTML='<label class="lx-ch">À qui ?<select id="mgGrp" data-lx-change="mgGroupe(this.value)">'+MG_GROUPES.map(function(g){ return '<option value="'+g[0]+'"'+(MG.g===g[0]?' selected':'')+'>'+g[1]+' ('+lxNb(mgBase(g[0]).length)+')</option>'; }).join('')+'</select></label>'
    +'<div class="em-l">'+(L.map(function(s){ var x=mgExclu(s); return '<div class="em-d"><span><b>'+saEsc(s.nom)+'</b><span class="lx-mini'+(x?' at':'')+'">'+(x==='sans'?(String(s.email||'').trim()?'Adresse e-mail non valable : ne recevra rien':'Pas d’adresse e-mail : ne recevra rien'):x==='desins'?'Désinscrit des messages commerciaux : ne recevra rien':String(s.gerantPrenom||'').trim()?saEsc((s.gerantPrenom+' '+(s.gerantNom||'')).trim()):'Prénom non renseigné')+'</span></span><button type="button" class="btn ic" data-lx-click="mgOter(\''+saJs(s.id)+'\')" aria-label="Retirer '+saEsc(s.nom)+'" title="Retirer">'+lxIc('fermer')+'</button></div>'; }).join('')||'<div class="lx-mini" style="padding:10px 0">Aucun destinataire pour le moment.</div>')+'</div>'
    +(hors.length?'<label class="lx-ch" style="margin-top:8px">Ajouter un établissement<select data-lx-change="mgAjouter(this.value)"><option value="">Choisir…</option>'+hors.map(function(s){ return '<option value="'+saEsc(s.id)+'">'+saEsc(s.nom)+'</option>'; }).join('')+'</select></label>':'');
}
function mgCommercial(){
  var z=document.getElementById('mgCom'); if(!z) return; var ok=MG.pret===true;
  z.innerHTML='<label class="em-com'+(ok?'':' off')+'"><input type="checkbox"'+(MG.com?' checked':'')+(ok?'':' disabled')+' data-lx-change="mgChoixCom(this.checked)"><span><b>Message commercial</b><span class="lx-mini">Ajoute en bas de l’e-mail un lien de désinscription, obligatoire pour une offre ou une nouveauté.</span></span></label>'
    +(MG.pret===null?'<div class="lx-mini" style="margin-top:6px">Vérification du service de désinscription…</div>':ok?'':'<div class="lx-mini at" style="margin-top:6px">'+(MG.pret==='coupure'?'Le service de désinscription n’a pas répondu. <button type="button" class="lx-lien" data-lx-click="mgEtat()">Réessayer</button> ':'Le service de désinscription n’est pas encore en service. ')+'D’ici là, n’envoyez que des messages d’information : ni offre, ni nouveauté.</div>');
}
function mgChoixCom(v){ MG.com=!!v; MG.comChoisi=true; mgDest(); mgMaj(); }
async function mgEtat(){
  var tok=await lxAdminJeton(), d=await lxDemander(MG_ROUTE,{method:"POST",headers:{"Content-Type":"application/json","Authorization":"Bearer "+tok},body:JSON.stringify({op:"etat"})},15000); if(!MG) return false;
  MG.pret=d.ok===true&&d.pret===true&&Array.isArray(d.desinscrits)?true:(d.reseau?'coupure':false); MG.desins={}; if(MG.pret===true) d.desinscrits.forEach(function(x){ MG.desins[x]=1; });
  if(MG.pret!==true) MG.com=false; else if(!MG.comChoisi) MG.com=true; // le choix le plus sûr par défaut
  mgCommercial(); mgDest(); mgMaj(); return MG.pret===true;
}
function mgCourrier(s,essai){ var t=mgTexte(s), l=MG.com?(essai?'#':MG_LIEN):''; return {sujet:mgPerso(MG.sujet,s).replace(/\s+/g,' ').trim(),html:saMailLuxyra(mgPerso(MG.sujet,s).trim(),t,l),texte:saMailTexte(t,l)}; }
function mgMaj(){
  if(!MG||!document.getElementById('lxMg')) return; var L=mgOk(), tous=mgListe(), sans=tous.filter(function(s){ return mgExclu(s)==='sans'; }).length, des=tous.filter(function(s){ return mgExclu(s)==='desins'; }).length, pb=mgProbleme();
  if(!L.some(function(s){ return s.id===MG.ap; })) MG.ap=L.length?L[0].id:null; var s=MG.ap?gSalon(MG.ap):null, a=document.getElementById('mgAp');
  a.innerHTML=L.map(function(x){ return '<option value="'+saEsc(x.id)+'"'+(x.id===MG.ap?' selected':'')+'>'+saEsc(x.nom)+'</option>'; }).join('')||'<option value="">Aucun destinataire</option>'; a.disabled=!L.length;
  var v=document.getElementById('mgVueMail'); v.innerHTML=mgCourrier(s||{nom:'{nom}',gerantPrenom:'{prenom}'},true).html; v.querySelectorAll('a').forEach(function(x){ x.removeAttribute('href'); x.setAttribute('role','link'); x.setAttribute('aria-disabled','true'); }); // l'aperçu ne navigue pas
  if(!MG.sujet.trim()){ var t=v.querySelector('h1'); if(t) t.innerHTML='<span style="color:#666">Sans objet</span>'; }
  document.getElementById('mgNote').textContent=s&&!String(s.gerantPrenom||'').trim()&&/\{prenom\}/.test(MG.corps+MG.sujet)?'Prénom non renseigné : la formule devient « Bonjour, » sans espace en trop.':'';
  document.getElementById('mgRecap').innerHTML='<b>'+lxPl(L.length,'destinataire')+'</b>'+(sans?'<span class="lx-mini at">'+lxPl(sans,'établissement')+' sans adresse e-mail, non '+lxMot(sans,'compté')+'</span>':'')+(des?'<span class="lx-mini at">'+lxPl(des,'établissement désinscrit','établissements désinscrits')+', non '+lxMot(des,'compté')+'</span>':'')
    +'<span class="lx-mini">'+(MG.com?'Message commercial, avec lien de désinscription':'Message d’information, sans lien de désinscription')+'</span>'+(pb&&(MG.sale||MG.mod)?'<span class="lx-mini at">'+saEsc(pb)+'</span>':'');
  var e=document.getElementById('mgEnv'); e.textContent=L.length?'Envoyer à '+lxPl(L.length,'établissement'):'Envoyer'; e.disabled=!!pb||MG.occupe; document.getElementById('mgEssai').disabled=!s||!!pb||MG.occupe;
}
async function mgEssai(){
  if(!MG||MG.occupe||mgProbleme()) return; var M=MG, s=gSalon(M.ap); if(!s) return;
  if(!M.moi){ await lxAlert("Votre adresse n’a pas pu être lue. Déconnectez-vous, reconnectez-vous, puis réessayez.",{titre:"Essai non envoyé"}); return; }
  M.occupe=true; mgMaj(); var c=mgCourrier(s,true), r=await emEnvoyerUn({to:M.moi,toName:"Essai Luxyra",salonName:"Luxyra",salonEmail:"support@luxyra.fr",subject:"[Essai] "+c.sujet,htmlContent:c.html,textContent:c.texte}); M.occupe=false; if(MG===M) mgMaj();
  if(r.ok) toast(r.doublon?"Un essai identique vient déjà de partir à "+M.moi+".":"E-mail d’essai envoyé à "+M.moi+", tel que le recevra « "+s.nom+" ».","success"); else await lxAlert("L’essai n’est pas parti : "+r.raison+".",{titre:"Essai non envoyé"});
}
async function mgEnvoyer(){
  if(!MG||MG.occupe||window._GRP) return; var M=MG, pb=mgProbleme(); if(pb) return;
  M.occupe=true; mgMaj();
  try{
    if(M.com&&!(await mgEtat())){ await lxAlert("Le service de désinscription ne répond pas : rien n’a été envoyé.",{titre:"Message commercial non envoyé"}); return; } // désinscriptions relues juste avant l'envoi
    if((pb=mgProbleme())){ await lxAlert(pb); return; }
    var L=mgOk(), tous=mgListe(), sans=tous.filter(function(s){ return mgExclu(s)==='sans'; }), des=tous.filter(function(s){ return mgExclu(s)==='desins'; }), sujet=M.sujet.trim(), nomsDe=function(X){ return X.slice(0,12).map(function(s){ return s.nom||s.id; }).join(', ')+(X.length>12?' et '+lxPl(X.length-12,'autre'):''); };
    if(!(await lxConfirm("Destinataires ("+lxNb(L.length)+") : "+nomsDe(L)+(sans.length?"\nSans adresse e-mail, non "+lxMot(sans.length,'compté')+" : "+nomsDe(sans):"")+(des.length?"\nDésinscrits, non "+lxMot(des.length,'compté')+" : "+nomsDe(des):"")+"\n\nObjet : "+sujet+"\n"+(M.com?"Message commercial, avec lien de désinscription":"Message d’information, sans lien de désinscription"),{titre:"Envoyer cet e-mail ?",ok:"Envoyer à "+lxPl(L.length,"établissement")}))) return;
    await mgLancer(M,L,sujet,sans,des);
  } finally { if(MG===M){ M.occupe=false; mgMaj(); } }
}
async function mgLancer(M,L,sujet,sans,des){
  var ok=0, ko=0, koN=[], okN=[], okI=[], koI=[];
  // 29/12/2026 (contre-vérification, M1) : type et contenu figés avant le premier envoi ; la fenêtre ne peut plus être modifiée pendant l'envoi
  var com=!!M.com, C=L.map(function(s){ return mgCourrier(s,false); }), dlg=document.getElementById('lxMg'); if(dlg) dlg.inert=true;
  window._GRP={titre:"Envoi des e-mails",fait:0,total:L.length,centre:true}; asGroupeAvance(0);
  try{
    // trace dès le départ : si la page est fermée en cours d'envoi, la liste des destinataires prévus reste au journal (n° 30 et 70)
    await lxJournal("EMAIL_GROUPE_DEBUT",{cible:"salons:"+L.length,details:{sujet:sujet,type:com?"commercial":"information"},apres:{destinataires:L.map(function(x){return x.id;})}});
    for(var i=0;i<L.length&&!window._GRP.arret;i++){ var s=L[i], c=C[i], env; asGroupeAvance(i);
      env=com?await emEnvoyerUn({salon_id:s.id,subject:c.sujet,htmlContent:c.html,textContent:c.texte},MG_ROUTE):await emEnvoyerUn({to:s.email.trim(),toName:s.nom,salonName:"Luxyra",salonEmail:"support@luxyra.fr",subject:c.sujet,htmlContent:c.html,textContent:c.texte});
      if(env.ok){ ok++; okI.push(s.id); okN.push(s.nom||s.id); } else { ko++; koI.push(s.id); koN.push((s.nom||s.id)+" ("+env.raison+")"); }
      // 26/12/2026 (revue, n° 10) : l'historique ne dit « e-mail » que si l'envoi a été accepté
      try{ await _sb.from("admin_notes_salons").insert({salon_id:s.id,type:env.ok?"email":"autre",note:(env.ok?"Email groupé : ":"E-mail NON envoyé ("+env.raison+") : ")+c.sujet,auteur:"admin"}); }catch(e){}
      if(i<L.length-1&&!window._GRP.arret) await new Promise(function(r){setTimeout(r,3200);}); // 19 envois par minute au plus
    }
  } finally { window._GRP=null; asGroupeAvance(0); if(dlg) dlg.inert=false; }
  var nonT=L.slice(ok+ko); // arrêté avant la fin
  await lxJournal("EMAIL_GROUPE",{cible:"salons:"+L.length,details:{sujet:sujet,type:com?"commercial":"information",envoyes:ok,echecs:ko,arretes:nonT.length,sans_adresse:sans.length,desinscrits:des.length,salons:okN.slice(0,50),non_envoyes:koN.slice(0,30)},apres:{envoyes:okI,non_envoyes:koI.concat(nonT.map(function(x){return x.id;}))}}); // 27/12/2026 (M2) : « salons » = réellement envoyés
  if(ok&&MG===M) mgRetirer(); // rien n'est parti : la fenêtre et le message restent
  await lxAlert(lxPl(ok,"e-mail envoyé","e-mails envoyés")+"."+(ko?"\n\nNon "+lxMot(ko,"envoyé")+" ("+ko+") : "+koN.slice(0,30).join(", ").replace(/ par le serveur/g,"")+(koN.length>30?"…":"")+".":"")+(nonT.length?"\n\nEnvoi arrêté : "+lxPl(nonT.length,"établissement non traité","établissements non traités")+" : "+nonT.slice(0,30).map(function(x){return x.nom||x.id;}).join(", ")+(nonT.length>30?"…":"")+".":"")+(ok?"\n\nL’envoi est noté au journal et dans le suivi de chaque établissement.":""),{titre:nonT.length?"Envoi arrêté":ok?"Envoi terminé":"Aucun e-mail envoyé"});
}
async function asGroupe(action){
  if(window._GRP){ (await lxAlert("Un traitement est déjà en cours ("+window._GRP.titre+"). Attendez la fin ou arrêtez-le.",{titre:"Déjà en cours"})); return; }
  try{ return await _asGroupe(action); } finally{ window._GRP=null; asGroupeAvance(0); }
}
async function _asGroupe(action){
  if(action==="email") return mgOuvrir(null);
  var L=asSelection(); if(!L.length) return;
  if(action==="sms"){
    var n=await lxChoix("Combien de SMS ajouter à chacun des "+lxPl(L.length,"établissement")+" ?",[[20,"20 SMS"],[50,"50 SMS"],[100,"100 SMS"],[250,"250 SMS"],[500,"500 SMS"]],{titre:"Offrir des SMS"}); if(!(n>0&&n<=5000)) return;
    var motif=(await lxSaisie("Motif (gardé dans l'historique) :","Geste commercial")); if(motif===null) return;
    // 31/10 (lot D) : les échecs ne sont plus passés sous silence
    window._GRP={titre:"Ajout des SMS",fait:0,total:L.length}; asGroupeAvance(0);
    var okS=0, koS=[]; for(var k=0;k<L.length&&!window._GRP.arret;k++){ asGroupeAvance(k); var _v=null; try{ _v=await smsMouvement(L[k].id,n,motif,true); }catch(_e){ _v=null; } if(_v===null||_v===undefined||_v===false) koS.push(L[k].nom||L[k].id); else okS++; }
    var nonS=L.slice(okS+koS.length); window._GRP=null; asGroupeAvance(0);
    (await lxAlert("+"+n+" SMS ajoutés à "+lxPl(okS,"établissement")+(koS.length?"\n\nNon ajoutés ("+koS.length+") : "+koS.slice(0,30).join(", ")+(koS.length>30?"…":""):"")+(nonS.length?"\n\nArrêté avant la fin, rien ajouté à : "+nonS.slice(0,30).map(function(x){return x.nom||x.id;}).join(", ")+(nonS.length>30?"…":""):""))); if(typeof loadData==="function") loadData(); return;
  }
  if(action==="essai"){
    var jours=await lxChoix("Prolonger l'essai de combien de jours ? (établissements en essai uniquement)",[[3,"3 jours"],[7,"7 jours"],[14,"14 jours"],[30,"30 jours"]],{titre:"Prolonger l’essai"}); if(!(jours>0&&jours<=90)) return;
    var nb=0, koE=[], horsEssai=0; for(var m=0;m<L.length;m++){ var x=L[m]; if(x.status!=="trial"){ horsEssai++; continue; } var d=new Date(Math.max(Date.now(), new Date(x.trialEnd||Date.now()).getTime())); d.setDate(d.getDate()+jours);
      var _rg=await _sb.rpc("admin_salon_maj",{p_id:x.id,p_patch:{trial_end:d.toISOString()},p_action:"TRIAL_EXTEND",p_details:"+"+jours+" j (action groupée)"}); if(_rg.error||!_rg.data){ koE.push((x.nom||x.id)+(_rg.error?" ("+String(_rg.error.message||"").slice(0,60)+")":"")); continue; } nb++;
      try{ await _sb.from("admin_notes_salons").insert({salon_id:x.id,type:"autre",note:"Essai prolongé de "+jours+" j (jusqu'au "+d.toLocaleDateString("fr-FR")+")",auteur:"admin"}); }catch(e){} }
    (await lxAlert("Essai prolongé pour "+lxPl(nb,"établissement")+(horsEssai?"\n("+lxPl(horsEssai,"établissement hors essai, non concerné","établissements hors essai, non concernés")+")":"")+(koE.length?"\n\nÉchec ("+koE.length+") : "+koE.slice(0,20).join(" ; "):""))); if(typeof loadData==="function") loadData(); return;
  }
  if(action==="etape"){
    var e=await lxChoix("Nouvelle étape pour "+lxPl(L.length,"établissement")+" :",Object.keys(ETAPES).map(function(k){return [k,ETAPES[k]];}),{titre:"Étape de suivi"}); if(!e) return;
    var koP=[]; for(var p=0;p<L.length;p++) if(!(await asSauverSuivi(L[p].id,{etape:e},true))) koP.push(L[p].nom||L[p].id);
    asRafraichir(); await asGroupeBilan(L.length,koP); return;
  }
  if(action==="etiquette"){
    var et=((await lxSaisie("Étiquette à ajouter (ex. VIP, Metz, Ambassadeur) :",""))||"").trim(); if(!et) return;
    var koW=[]; for(var w=0;w<L.length;w++){ var su=asSuivi(L[w].id); var arr=(su.etiquettes||[]).slice(); if(arr.indexOf(et)<0) arr.push(et); if(!(await asSauverSuivi(L[w].id,{etiquettes:arr},true))) koW.push(L[w].nom||L[w].id); }
    asRafraichir(); await asGroupeBilan(L.length,koW); return;
  }
}
async function asSauverSuivi(id,patch,silencieux){ // 28/12/2026 (lot 2, n° 29) : rend true si enregistré, false sinon ; chaque appelant le vérifie
  var cur=asSuivi(id); var row=Object.assign({salon_id:id,etape:cur.etape||"nouveau",etiquettes:cur.etiquettes||[],rappel_le:cur.rappel_le||null,rappel_note:cur.rappel_note||null},patch,{maj_le:new Date().toISOString(),maj_par:"admin"});
  var r=await _sb.from("admin_suivi_salons").upsert(row,{onConflict:"salon_id"}).select().single();
  if(r.error||!r.data){ console.warn("[suivi]",r.error&&r.error.message); if(!silencieux) (await lxAlert("Rien n’a été enregistré : "+(r.error&&/fetch|network/i.test(r.error.message||"")?"pas de connexion.":"la base a refusé la modification.")+" Réessayez.",{titre:"Suivi non enregistré"})); return false; }
  window._SUIVI[id]=r.data; lxTdbPerime(); return true;
}

// --- Fiche : onglet Suivi commercial ---
function asOngletSuivi(s){
  var su=asSuivi(s.id);
  var h=asBlocDemarrage(s)+'<div class="dp-section"><div class="dp-label">'+lxIc('etape')+'Suivi commercial</div>';
  h+='<div class="dp-field"><span class="k">Étape</span><span class="v"><select data-lx-change="lxSuiviEtape(\''+saJs(s.id)+'\',this.value)">'+Object.keys(ETAPES).map(function(k){return '<option value="'+k+'"'+(su.etape===k?' selected':'')+'>'+ETAPES[k]+'</option>';}).join("")+'</select></span></div>';
  h+='<div class="dp-field"><span class="k">Étiquettes</span><span class="v">'+(su.etiquettes||[]).map(function(e){return '<button type="button" class="lx-lien" title="Retirer cette étiquette" aria-label="Retirer l’étiquette '+saEsc(e)+'" data-lx-click="asRetirerEtiquette(\''+saJs(s.id)+'\','+(su.etiquettes||[]).indexOf(e)+')">'+saEsc(e)+' '+lxIc('fermer')+'</button>';}).join(" ")+' <button class="dp-btn" data-lx-click="asAjouterEtiquette(\''+saJs(s.id)+'\')">'+lxIc('etiquette')+'Ajouter une étiquette</button></span></div>';
  h+='<div class="dp-field"><span class="k">Rappel le</span><span class="v"><input type="date" id="asRappel-'+s.id+'" value="'+saEsc(su.rappel_le||"")+'"></span></div>';
  h+='<input id="asRappelNote-'+s.id+'" value="'+saEsc(su.rappel_note||"")+'" aria-label="Objet du rappel" placeholder="Objet du rappel (ex. : proposer le forfait Pro)" style="width:100%">';
  h+='<div style="display:flex;gap:6px;margin-top:6px"><button class="dp-btn" data-lx-click="asSauverRappel(\''+saJs(s.id)+'\')">Enregistrer le rappel</button>'+(su.rappel_le?'<button class="dp-btn" data-lx-click="lxSuiviRappelEffacer(\''+saJs(s.id)+'\')">Rappel fait</button>':'')+'</div>';
  h+='<div style="font-size:12px;color:var(--text3);margin-top:4px">Le jour du rappel, vous recevez une notification à 9 h.</div></div>';
  h+='<div class="dp-section"><div class="dp-label">'+lxIc('bulle')+'Historique des échanges</div>';
  h+='<div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:6px"><select aria-label="Type d’échange" id="asNoteType-'+s.id+'"><option value="note">Note</option><option value="appel">Appel</option><option value="email">E-mail</option><option value="rdv">Rendez-vous</option></select><input id="asNote-'+s.id+'" aria-label="Ce qui a été dit ou fait" placeholder="Ce qui a été dit ou fait…" style="flex:1 1 160px;min-width:0"><button class="dp-btn" data-lx-click="asAjouterNote(\''+saJs(s.id)+'\')">Ajouter</button></div>';
  h+='<div id="asNotes-'+s.id+'" style="font-size:12px;color:var(--text2)">Chargement…</div></div>';
  setTimeout(function(){ asChargerNotes(s.id); },20);
  return h;
}
async function asChargerNotes(id){
  var el=document.getElementById("asNotes-"+id); if(!el) return;
  var r=await _sb.from("admin_notes_salons").select("*").eq("salon_id",id).order("cree_le",{ascending:false}).limit(100);
  if(r.error){ el.innerHTML=lxErreurLecture("échanges notés","asChargerNotes('"+saJs(id)+"')",r.error); return; }
  var ic={note:"Note",appel:"Appel",email:"E-mail",rdv:"Rendez-vous",autre:"Suivi"};
  el.innerHTML=(r.data||[]).length?(r.data||[]).map(function(n){return '<div style="padding:6px 0;border-top:1px solid var(--border)"><span style="color:var(--text3)">'+lxFmtParis(n.cree_le,true)+'</span> '+'· '+(ic[n.type]||"Suivi")+'<br>'+saEsc(n.note)+'</div>';}).join(""):'<i>Aucun échange noté</i>';
}
async function asAjouterNote(id){
  var i=document.getElementById("asNote-"+id), t=document.getElementById("asNoteType-"+id); var v=(i&&i.value||"").trim(); if(!v) return;
  var r=await _sb.from("admin_notes_salons").insert({salon_id:id,type:t?t.value:"note",note:v,auteur:"admin"}); if(r.error){(await lxAlert(""+r.error.message));return;}
  i.value=""; asChargerNotes(id);
}
async function asSauverRappel(id){
  var d=document.getElementById("asRappel-"+id).value||null, n=document.getElementById("asRappelNote-"+id).value||null;
  if(!(await asSauverSuivi(id,{rappel_le:d,rappel_note:n}))) return; (await lxAlert(d?"Rappel enregistré pour le "+new Date(d).toLocaleDateString("fr-FR"):"Rappel retiré"));
}
async function asAjouterEtiquette(id){ var e=((await lxSaisie("Étiquette :",""))||"").trim(); if(!e) return; var arr=(asSuivi(id).etiquettes||[]).slice(); if(arr.indexOf(e)<0) arr.push(e); if(await asSauverSuivi(id,{etiquettes:arr})) openD(id); }
async function asRetirerEtiquette(id,e){ var _l=asSuivi(id).etiquettes||[]; if(typeof e==="number") e=_l[e]; var arr=_l.filter(function(x){return x!==e;}); if(await asSauverSuivi(id,{etiquettes:arr})) openD(id); }

// --- Fiche : onglet Activité & journal ---
function asOngletActivite(s){
  var hh=_salonHealthOf(s.id);
  var h='<div class="dp-section"><div class="dp-label">'+lxIc('barres')+'Activité</div>';
  if(!hh){ setTimeout(function(){ lxLoadSalonHealth().then(function(){ if(_salonHealthOf(s.id) && window._curSalonId===s.id && window._asOngletCourant==="activite") openD(s.id); }); },10); h+='<div style="font-size:12px;color:var(--text2)">Chargement…</div>'; hh={}; }
  if(hh.score!=null) h+='<div class="dp-field"><span class="k">Score de santé</span><span class="v" style="font-size:16px">'+asScoreBadge(s.id,' sur 100')+'</span></div><p class="lx-mini" style="margin-bottom:8px">Activité récente (40), nombre de tickets (25), évolution sur un mois (20), rendez-vous à venir (15). Vous êtes prévenu sur votre téléphone si le score perd 25 points en 7 jours.</p>';
  [["Tickets du mois précédent",lxNb(hh.tickets_prec_30d||0)],["Dernier ticket",hh.last_ticket?fmtD(hh.last_ticket):"Jamais"],["Dernière clôture de caisse",hh.last_cloture?fmtD(hh.last_cloture):"—"],["Chiffre d’affaires du mois",fmtM(hh.ca_mois||0)],["Chiffre d’affaires sur 30 jours",fmtM(hh.ca_30d||0)+" ("+lxPl(hh.tickets_30d||0,"ticket")+")"],["Chiffre d’affaires depuis l’inscription",fmtM(hh.ca_total||0)+" ("+lxPl(hh.tickets_total||0,"ticket")+")"],["Clients",lxNb(hh.clients!=null?hh.clients:s.clients)],["Collaborateurs actifs",lxNb(hh.collaborateurs!=null?hh.collaborateurs:s.collabs)],["Rendez-vous à venir",lxNb(hh.rdv_a_venir||0)],["Réservations en ligne sur 30 jours",lxNb(hh.rdv_en_ligne_30d||0)],["Crédits SMS",lxNb(s.smsCredits)]].forEach(function(f){ h+='<div class="dp-field"><span class="k">'+f[0]+'</span><span class="v">'+f[1]+'</span></div>'; });
  h+='</div><div class="dp-section"><div class="dp-label">'+lxIc('horloge')+'Journal des actions sur cet établissement</div><div id="asJournal-'+s.id+'" style="font-size:12px;color:var(--text2)">Chargement…</div></div>';
  setTimeout(function(){ asChargerJournal(s.id); },20);
  return h;
}
async function asChargerJournal(id){ var el=document.getElementById("asJournal-"+id); if(!el) return; var r=await _sb.from("admin_log").select("*").eq("salon_id",id).order("timestamp_action",{ascending:false}).limit(60);
    if(r.error){ el.innerHTML=lxErreurLecture("journal de cet établissement","asChargerJournal('"+saJs(id)+"')",r.error); return; }
    el.innerHTML=(r.data||[]).length?(r.data||[]).map(function(x){return '<div style="padding:5px 0;border-top:1px solid var(--border)"><span style="color:var(--text3)">'+lxFmtParis(x.timestamp_action,true)+'</span> <b>'+saEsc(lxActionLib(x.action))+'</b> '+saEsc(lxDetailLib(x.details||"",x.action))+'</div>';}).join(""):'<i>Aucune action enregistrée</i>'; }
function asOnglet(t){ document.querySelectorAll("#detailPanel .dpTab").forEach(function(d){ d.style.display=(d.getAttribute("data-t")===t)?"":"none"; }); document.querySelectorAll("#detailPanel .dpTabBtn").forEach(function(b){ b.classList.toggle("active",b.getAttribute("data-t")===t); }); var _o=document.querySelector("#detailPanel .lx-onglets"); if(_o) lxOngletVisible(_o); var _l=document.getElementById("dpRubrique"); if(_l) _l.value=t; window._asOngletCourant=t; if(t==="abonnement") gcCharger(window._curSalonId);
  var _d=document.querySelector('#detailPanel .dpTab[data-t="'+t+'"]'), _f={suivi:asOngletSuivi,activite:asOngletActivite,support:asOngletSupport}[t], _s=gSalon(window._curSalonId);
  if(_d&&_f&&_s&&!_d.firstChild) _d.innerHTML=_f(_s); }

// === Score de santé (2026-10-09) ===
function asScoreBadge(id, suite){ var hh=_salonHealthOf(id); if(!hh||hh.score==null) return '…'; var v=hh.score, c=v>=70?'var(--green)':v>=40?'var(--orange)':'var(--red)'; var d=(hh.score_7j!=null)?v-hh.score_7j:null; return '<b style="color:'+c+'">'+v+(suite||'')+'</b>'+(d===null?'':'<small class="lx-mini"> '+(d?(d>0?'+':'−')+Math.abs(d)+' en 7 jours':'stable')+'</small>'); }
function _salonHealthOf(id){ return (window._SALON_HEALTH||{})[id]||null; }
function _salonRisk(s){
  if(!(s.status==='active'||s.status==='trial')) return {risk:false};
  var hh=_salonHealthOf(s.id);
  if(!hh) return {risk:false, pending:true};
  if(!hh.last_ticket) return {risk:true, days:null};
  var days=Math.floor((Date.now()-new Date(hh.last_ticket+'T12:00:00').getTime())/86400000);
  return {risk: days>=7, days:days};
}
function _salonActivityCell(s){
  var hh=_salonHealthOf(s.id);
  var live=(s.status==='active'||s.status==='trial');
  if(!hh){ return '<td class="lx-mini">'+(live?'…':'—')+'</td>'; }
  var rk=_salonRisk(s);
  var col=rk.risk?'var(--red)':((rk.days!=null&&rk.days<=2)?'var(--green)':'var(--text2)');
  var nj=hh.last_ticket?Math.max(0,Math.floor((Date.now()-new Date(hh.last_ticket+'T12:00:00').getTime())/86400000)):null; // aussi pour un compte suspendu ou impayé (affichait « undefinedj »)
  var main=hh.last_ticket?(nj===0?'Aujourd’hui':(nj===1?'Hier':'Il y a '+lxPl(nj,'jour'))):'Jamais';
  return '<td><b style="color:'+col+'">'+main+'</b><small class="lx-mini">'+lxPl(hh.tickets_30d||0,'ticket')+', '+fmtM(hh.ca_30d||0)+' en 30 jours</small></td>';
}
async function lxLoadSalonHealth(){
  try{
    var r=await _sb.rpc('admin_salon_health');
    if(r.error) throw new Error(r.error.message);
    var map={}; (r.data||[]).forEach(function(x){ map[x.salon_id]=x; });
    window._SALON_HEALTH=map;
    if(typeof asRafraichir==="function") asRafraichir();
  }catch(e){ console.warn('[salon health]', e&&e.message); }
}
// 2026-10-31 (I11) : buildRows / setF / filterS supprimés (ancienne liste, remplacée par asLignes / asRafraichir).

// ===== DETAIL =====
function openD(id){
  var s=gSalon(id);if(!s)return;
  window._curSalonId=id;
  // 28/12/2026 (lot 3, n° 76) : en-tête posé AU-DESSUS des chiffres, dans le fil de la page ; menu « Actions » affiché une seule fois
  var _hh=_salonHealthOf(s.id)||{}, _nbCl=_hh.clients!=null?_hh.clients:s.clients, _nbCo=_hh.collaborateurs!=null?_hh.collaborateurs:s.collabs, _plein=window.innerWidth>=900&&window._dpReduit!==true;
  var h='<div class="dp-tete"><button type="button" class="dp-btn ic" data-lx-click="closeDetail()" title="Fermer la fiche et revenir à la page" aria-label="Fermer la fiche">'+lxIc('gauche')+'</button><div class="td-avatar">'+saAvatar(s)+'</div>'
    +'<div style="flex:1;min-width:0"><h2>'+saEsc(s.nom)+'</h2><div class="lx-mini">'+saEsc(s.ville||"")+'</div></div>'
    +'<div class="lx-li ax">'+asMenuActions(s)+'<button type="button" class="dp-btn lx-hide-mobile" data-lx-click="toggleDrawerFull()" id="dpExpandBtn">'+lxPleinEcranTxt(_plein)+'</button></div></div>';
  h+='<div class="dp-stats"><div class="dp-stat"><div class="n">'+lxNb(_nbCl)+'</div><div class="l">'+lxMot(_nbCl,'Client')+'</div></div><div class="dp-stat"><div class="n">'+lxNb(_nbCo)+'</div><div class="l">'+lxMot(_nbCo,'Collaborateur')+'</div></div><div class="dp-stat"><div class="n">'+verifB(s.verif).replace(/<span class="badge badge-(\w+)">/,'<span style="color:var(--$1)">')+'</div><div class="l">Vérification</div></div></div>';
  // 27/12/2026 (M3) : prélèvement en pause, visible sur tous les onglets tant que la pause existe
  if(s.stripeSub&&!s.fermeLe){ h+='<div id="lxPrel-'+s.id+'"></div>'; setTimeout(function(){ lxPrelevementCharger(s.id); },20); }
  // 2026-10-09 : fiche à onglets
  var _ot=window._asOngletCourant||"identite";
  var _rub=[["identite","Identité","fiche"],["abonnement","Abonnement","carte"],["suivi","Suivi","etape"],["activite","Activité","barres"],["support","Support","bulle"],["technique","Technique et SMS","reglage"]];
  h+='<label class="lx-ongsel"><span>Rubrique de la fiche</span><select id="dpRubrique" data-lx-change="asOnglet(this.value)">'+_rub.map(function(t){ return '<option value="'+t[0]+'"'+(_ot===t[0]?' selected':'')+'>'+t[1]+'</option>'; }).join("")+'</select></label>';
  h+='<div class="dp-corps"><div class="lx-onglets vert" role="group" aria-label="Rubriques de la fiche">'+_rub.map(function(t){return '<button type="button" class="dpTabBtn'+(_ot===t[0]?' active':'')+'" data-t="'+t[0]+'" data-lx-click="asOnglet(\''+saJs(t[0])+'\')">'+lxIc(t[2])+t[1]+'</button>';}).join("")+'</div>';
  h+='<div class="dp-colonnes">';
  h+='<div class="dpTab" data-t="identite"'+(_ot==="identite"?'':' style="display:none"')+'>';

  // VERIFICATION
  if(s.verif!=="verified"){
    h+='<div class="dp-section"><div class="lx-info"><b>Vérification requise</b></div>';
    h+='<div class="lx-li"><button class="dp-btn success" data-lx-click="verifSalon(&#39;'+s.id+'&#39;,&#39;verified&#39;)">Valider</button><button class="dp-btn" data-lx-click="verifSalon(&#39;'+s.id+'&#39;,&#39;incomplete&#39;)">Incomplet</button><button class="dp-btn danger" data-lx-click="verifSalon(&#39;'+s.id+'&#39;,&#39;rejected&#39;)">Rejeter</button></div></div>';
  } else {
    h+='<div class="dp-section"><div class="lx-info ok"><b style="color:var(--green)">Documents vérifiés</b></div>';
    h+='<div class="lx-li"><button class="dp-btn" data-lx-click="verifSalon(&#39;'+s.id+'&#39;,&#39;pending&#39;)">Annuler la vérification</button><button class="dp-btn danger" data-lx-click="verifSalon(&#39;'+s.id+'&#39;,&#39;rejected&#39;)">Rejeter</button></div></div>';
  }

  // INFO LEGALES
  h+='<div class="dp-section"><div class="dp-label">'+lxIc('fiche')+'Informations légales</div>';
  (function(){ var par=s.parrainId?gSalon(s.parrainId):null, fil=SALONS.filter(function(x){return x.parrainId===s.id;}), l=function(f){ return '<button type="button" class="lx-lien" data-lx-click="openD(\''+saJs(f.id)+'\')">'+saEsc(f.nom)+'</button>'; };
    [["Code de parrainage",saEsc(s.codeParr||"—")],["Parrainé par",par?l(par):"—"],["A parrainé",fil.length?fil.map(l).join("<br>"):"—"]].forEach(function(f){ h+='<div class="dp-field"><span class="k">'+f[0]+'</span><span class="v">'+f[1]+'</span></div>'; }); })();
  if(s.siretAlerte) h+='<div class="lx-info">'+saEsc(s.siretAlerte)+'</div>';
  if(!s.mediateur && !s.fermeLe) h+='<div class="lx-info">Médiateur de la consommation non renseigné : obligatoire pour un établissement qui vend aux particuliers (affiché dans les mentions de sa page de réservation). À compléter par l’établissement dans Paramètres › Infos établissement.</div>';
  [["Gérant",s.gerantPrenom+" "+s.gerantNom],["Forme juridique",lxFormeLib(s.formeJur)],["SIRET",s.siret],["SIREN",s.siren],["TVA intracommunautaire",s.tva]].forEach(function(f){
    h+='<div class="dp-field"><span class="k">'+f[0]+'</span><span class="v">'+(f[1]&&f[1].trim()?saEsc(f[1]):'<span style="color:var(--text3)">—</span>')+'</span></div>';
  });
  h+='<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px"><button class="dp-btn" data-lx-click="editLegal(&#39;'+s.id+'&#39;)">Modifier les informations légales</button>'+(s.siret?'<button class="dp-btn" data-lx-click="lxVerifierSiret(&#39;'+s.id+'&#39;)">Vérifier le SIRET au répertoire officiel</button>':'')+'</div><div id="siretCheck-'+s.id+'"></div></div>';

  // COORDONNEES
  h+='<div class="dp-section"><div class="dp-label">'+lxIc('lieu')+'Coordonnées</div>';
  h+='<div class="dp-field"><span class="k">Adresse</span><span class="v">'+saEsc(s.adresse||"—")+'</span></div>';
  h+='<div class="dp-field"><span class="k">Code postal et ville</span><span class="v">'+saEsc((s.cp?s.cp+" ":"")+(s.ville||""))+'</span></div>';
  h+='<div class="dp-field"><span class="k">Adresse e-mail</span><span class="v">'+saEsc(s.email)+'</span></div>';
  h+='<div class="dp-field"><span class="k">Téléphone</span><span class="v">'+saEsc(s.tel||"—")+'</span></div>';
  h+='<div class="dp-field"><span class="k">Métier</span><span class="v">'+saEsc(lxMetier(s.metier))+'</span></div>';
  if(s.metiersAutres&&s.metiersAutres.length) h+='<div class="dp-field"><span class="k">Autres activités</span><span class="v">'+saEsc(s.metiersAutres.map(lxMetier).join(", "))+'</span></div>';
  h+='<div class="dp-field"><span class="k">Exercice</span><span class="v">'+saModeLib(s)+'</span></div>';
  h+='<div class="dp-field"><span class="k">TVA</span><span class="v">'+(s.tauxTva===null||s.tauxTva===undefined||s.tauxTva===""?'—':(Number(s.tauxTva)<=0?'Franchise (art. 293 B) — non concerné par l’attestation de caisse':'Assujetti ('+Number(s.tauxTva)+' %)'))+'</span></div>';
  h+='<div class="dp-field"><span class="k">Adresse de son site</span><span class="v">'+(s.subdomain&&/^[a-z0-9-]{1,63}$/i.test(s.subdomain)?'<a href="https://'+saEsc(s.subdomain)+'.luxyra.fr" target="_blank" rel="noopener" class="lx-lien">'+saEsc(s.subdomain)+'.luxyra.fr</a>':(s.subdomain?saEsc(s.subdomain):'—'))+'</span></div></div>';

  // DOCUMENTS
  h+='<div class="dp-section"><div class="dp-label">'+lxIc('cadenas')+'Documents</div>';
  h+='<div class="dp-field"><span class="k">Kbis ou avis INSEE</span><span class="v">'+(s.docKbis?'<button type="button" class="lx-lien" data-lx-click="lxOuvrirDoc(\''+saJs(s.docKbis)+'\')">Reçu, voir ou télécharger</button>':(s.docKbisSupprimeLe?'<span style="color:var(--text2)">Kbis supprimé (5 ans après la fin, le '+saEsc(fmtD(s.docKbisSupprimeLe))+')</span>':'<span style="color:var(--orange)">En attente</span>'))+'</span></div>';
  h+='<div class="dp-field"><span class="k">Pièce d’identité, recto</span><span class="v">'+(s.docId?'<button type="button" class="lx-lien" data-lx-click="lxOuvrirDoc(\''+saJs(s.docId)+'\')">Reçu, voir</button>':(s.docIdSupprimeLe?'<span style="color:var(--text2)">Supprimée après vérification ('+saEsc(fmtD(s.docIdSupprimeLe))+')</span>':'<span style="color:var(--orange)">En attente</span>'))+'</span></div>';
  h+='<div class="dp-field"><span class="k">Pièce d’identité, verso</span><span class="v">'+(s.docIdVerso?'<button type="button" class="lx-lien" data-lx-click="lxOuvrirDoc(\''+saJs(s.docIdVerso)+'\')">Reçu, voir</button>':'<span style="color:var(--text3)">Non fournie</span>')+'</span></div>';
  h+='<div class="dp-field"><span class="k">Vérification</span><span class="v" style="color:'+(s.verif==="verified"?"var(--green)":s.verif==="pending_review"?"var(--gold)":"var(--orange)")+'"><strong>'+(s.verif==="verified"?"Vérifié":s.verif==="pending_review"?"À vérifier":"En attente des documents")+'</strong></span></div>';
  // Verrouillage des documents
  h+='<div class="dp-field"><span class="k">Verrouillage</span><span class="v">';
  if(s.documents_locked){
    h+='<span style="color:var(--green);font-weight:700">Verrouillé</span>';
    h+='<button type="button" class="lx-lien" style="margin-left:8px" data-lx-click="toggleDocLock(&#39;'+s.id+'&#39;,false)" style="margin-left:8px">Déverrouiller</button>';
  }else{
    h+='<span style="color:var(--orange)">Modifiable par l’établissement</span>';
    if(s.docKbis||s.docId){
      h+='<button type="button" class="lx-lien" style="margin-left:8px" data-lx-click="toggleDocLock(&#39;'+s.id+'&#39;,true)" style="margin-left:8px">Verrouiller</button>';
    }
  }
  h+='</span></div>';
  if(s.docKbis&&s.docId&&s.verif!=="verified"){
    h+='<button class="dp-btn success" style="width:100%;margin-top:8px" data-lx-click="verifSalon(&#39;'+s.id+'&#39;,&#39;verified&#39;)">Valider les documents</button>';
  }
  if(s.docKbis||s.docId){
    h+='<button class="dp-btn" style="width:100%;margin-top:6px" data-lx-click="resetDocs(&#39;'+s.id+'&#39;)">Réinitialiser tous les documents</button>';
  }
  // Contrat signature
  // 03/11/2026 : état de la signature (inscription ou appli) + conditions particulières (admin seulement)
  var _sgC=null; try{ _sgC=typeof s.contratSignature==="string"&&s.contratSignature?JSON.parse(s.contratSignature):(s.contratSignature||null); }catch(_eSg){ _sgC=null; }
  var _etatC=_sgC&&(_sgC.contrat_hash||_sgC.date)?('Contrat version '+saEsc(_sgC.contrat_version||"?")+' signé le '+(_sgC.date?saEsc(new Date(_sgC.date).toLocaleDateString("fr-FR")):"—")+' par '+saEsc(_sgC.signataire||"—")+(_sgC.qualite?' ('+saEsc(_sgC.qualite)+')':'')+(_sgC.mode==="appli"?' · dans l’application':' · à l’inscription')):'Contrat non signé';
  h+='<div class="dp-field" style="margin-top:8px"><span class="k">Contrat</span><span class="v" style="font-size:12px">'+_etatC+(s.contratHistorique&&s.contratHistorique.length?' · '+lxPl(s.contratHistorique.length,'signature précédente'):'')+'<br><button class="dp-btn" style="margin-top:4px" data-lx-click="showSalonContrat(&#39;'+s.id+'&#39;)">Voir la signature</button> <button class="dp-btn" style="margin-top:4px" data-lx-click="admConditionsParticulieres(&#39;'+s.id+'&#39;)">Conditions particulières</button></span></div>';
  if(s.conditionsParticulieres) h+='<div style="font-size:12px;color:var(--text2);background:var(--bg3);border:1px solid var(--border);padding:8px;margin-top:6px;white-space:pre-wrap"><b>Conditions particulières :</b> '+saEsc(s.conditionsParticulieres)+'</div>';
  h+='</div>';

  h+='</div><div class="dpTab" data-t="abonnement"'+(_ot==="abonnement"?'':' style="display:none"')+'>';
  h+=gcBloc(s); if(_ot==="abonnement") setTimeout(function(){ gcCharger(s.id); },20); // gestes commerciaux réunis (lot 4)
  // STRIPE CONNECT
  h+='<div class="dp-section"><div class="dp-label">'+lxIc('euro')+'Paiements en ligne</div>';
  var cSt=s.connectStatus||"not_started";
  var cStMap={active:{c:"var(--green)",l:"Actif",bg:"var(--green-bg)"},pending_verification:{c:"var(--gold)",l:"En vérification",bg:"var(--gold-bg)"},incomplete:{c:"var(--orange)",l:"Incomplet",bg:"var(--orange-bg)"},not_started:{c:"var(--text3)",l:"— Non configuré",bg:"var(--bg3)"},pending:{c:"var(--orange)",l:"En cours",bg:"var(--orange-bg)"}};
  var cs=cStMap[cSt]||cStMap.not_started;
  h+='<div class="dp-field"><span class="k">Statut</span><span class="v" style="color:'+cs.c+';font-weight:700">'+cs.l+'</span></div>';
  if(s.connectId)h+='<div class="dp-field"><span class="k">Compte Stripe</span><span class="v"><a href="https://dashboard.stripe.com/connect/accounts/'+encodeURIComponent(s.connectId)+'" target="_blank" rel="noopener noreferrer" class="lx-lien">'+saEsc(s.connectId)+'</a></span></div>';
  h+='<div class="dp-field"><span class="k">Commission Luxyra</span><span class="v" style="color:var(--green);font-weight:700">0\u00a0%</span></div>';
  h+='</div>';

  // ABONNEMENT + STRIPE
  h+='<div class="dp-section"><div class="dp-label">'+lxIc('carte')+'Abonnement</div>';
  h+='<div class="dp-field"><span class="k">Forfait</span><span class="v">'+planB(s.plan)+'</span></div>';
  h+='<div class="dp-field"><span class="k">Statut</span><span class="v">'+statusB(s.fermeLe?"ferme":s.status)+'</span></div>';
  if(s.fermeLe) h+='<div class="dp-field"><span class="k">Fermé le</span><span class="v">'+new Date(s.fermeLe).toLocaleDateString("fr-FR")+' — '+saEsc(s.fermeMotif||"")+'<div style="font-size:12px;color:var(--text3)">Caisse, clôtures, signatures et journal conservés 6 ans (jusqu\'au '+(function(){var d=new Date(s.fermeLe);d.setFullYear(d.getFullYear()+6);return d.toLocaleDateString("fr-FR");})()+'). Le gérant garde l\'accès en lecture seule (Mode archives).</div></span></div>';
  h+='<div class="dp-field"><span class="k">Inscrit le</span><span class="v">'+fmtD(s.created)+'</span></div>';
  if(s.trialEnd&&!s.stripeSub&&!lxOffreEnCours(s)){ var days=lxJoursRestants(s.trialEnd); h+='<div class="dp-field"><span class="k">Fin de l’essai</span><span class="v" style="color:'+(days<=3?"var(--red)":"var(--orange)")+'">'+fmtD(s.trialEnd)+(days>0?' ('+lxPl(days,'jour restant')+')':' (terminé'+(days<0?' depuis '+lxPl(-days,'jour'):'')+')')+'</span></div>'; } // masqué pour un abonné ou un plan offert
  // 2026-10-15 : liens Stripe (client, abonnement) — 2026-10-31 : portail client retiré (lecture seule)
  if(s.stripeCust)h+='<div class="dp-field" style="align-items:flex-start"><span class="k">Stripe</span><span class="v" style="display:flex;gap:4px;flex-wrap:wrap;justify-content:flex-end">'+lxStripeLiens(s)+'</span></div>';
  h+='</div>';

  h+=saBlocSalon(s);

  h+='</div><div class="dpTab" data-t="suivi"'+(_ot==="suivi"?'':' style="display:none"')+'>'+(_ot==="suivi"?asOngletSuivi(s):'')+'</div>';
  h+='<div class="dpTab" data-t="activite"'+(_ot==="activite"?'':' style="display:none"')+'>'+(_ot==="activite"?asOngletActivite(s):'')+'</div>';
  h+='<div class="dpTab" data-t="support"'+(_ot==="support"?'':' style="display:none"')+'>'+(_ot==="support"?asOngletSupport(s):'')+'</div>'; // 26/12/2026 (n° 3) : Suivi, Activité et Support ne sont lus qu'à l'ouverture de leur onglet
  h+='<div class="dpTab" data-t="technique"'+(_ot==="technique"?'':' style="display:none"')+'>';
  // TECHNIQUE
  h+='<div class="dp-section"><div class="dp-label">'+lxIc('cle')+'Technique</div>';
  // 2026-10-31 : identifiants complets et copiables
  h+='<div class="dp-field"><span class="k">Identifiant établissement</span><span class="v" style="font-size:12px;font-family:var(--code)">'+saEsc(s.id)+' <button class="td-btn" title="Copier" aria-label="Copier l’identifiant" data-lx-click="lxCopier(\''+saJs(s.id)+'\')">'+lxIc('copier')+'</button></span></div>';
  h+='<div class="dp-field"><span class="k">Identifiant de connexion</span><span class="v" style="font-size:12px;font-family:var(--code)">'+(s.userId?saEsc(s.userId)+' <button class="td-btn" title="Copier" aria-label="Copier l’identifiant de connexion" data-lx-click="lxCopier(\''+saJs(s.userId)+'\')">'+lxIc('copier')+'</button>':'—')+'</span></div>';
  h+='<button class="dp-btn" style="margin-top:6px" data-lx-click="editUserId(&#39;'+s.id+'&#39;)">Changer l’identifiant de connexion</button></div>';

  // SMS CREDITS
  h+='<div class="dp-section"><div class="dp-label">'+lxIc('sms')+'Crédits SMS</div>';
  h+='<div class="dp-field"><span class="k">Solde actuel</span><span class="v" style="font-size:20px;font-weight:900;color:var(--accent)">'+lxNb(s.smsCredits||0)+' SMS</span></div>';
  h+='<div class="dp-field"><span class="k">Bonus de bienvenue</span><span class="v">'+(s.plan==="pro"?(s.welcomeSmsBonusGiven?"150 SMS déjà crédités":"150 SMS au premier paiement du forfait Pro"):"— (Essentiel)")+'</span></div>';
  h+='<div class="dp-field"><span class="k">Dernière remise à zéro</span><span class="v">'+fmtD(s.smsLastReset)+'</span></div>';
  h+='<div style="display:flex;gap:6px;margin-top:8px;flex-wrap:wrap">';
  h+='<button class="dp-btn success" data-lx-click="addSmsCredits(&#39;'+s.id+'&#39;,30)">+30 SMS</button>';
  h+='<button class="dp-btn success" data-lx-click="addSmsCredits(&#39;'+s.id+'&#39;,100)">+100 SMS</button>';
  h+='<button class="dp-btn success" data-lx-click="addSmsCredits(&#39;'+s.id+'&#39;,250)">+250 SMS</button>';
  h+='<button class="dp-btn success" data-lx-click="addSmsCredits(&#39;'+s.id+'&#39;,500)">+500 SMS</button>';
  h+='<button class="dp-btn" data-lx-click="addSmsCreditsCustom(&#39;'+s.id+'&#39;)">Autre quantité</button>';
  h+='<button class="dp-btn" data-lx-click="resetSmsCredits(&#39;'+s.id+'&#39;)">Remettre à 0</button>';
  h+='</div></div>';

  // CARTES D'ABONNEMENT
  h+='<div class="dp-section"><div class="dp-label">'+lxIc('carte')+'Cartes d’abonnement</div>';
  h+='<div id="dpCartes_'+s.id+'" style="font-size:12px;color:var(--text3)">Chargement…</div></div>';
  // Async load cartes for this salon
  (async function(sId){
    try{
      // 03/11 (audit RGPD panel I1) : liste sans nom de client (données de l'établissement, dont Luxyra n'est que sous-traitant)
      var cr0=await _sb.rpc("admin_cartes_abo_stats",{p_salon:sId}); var cr={data:(cr0&&cr0.data&&cr0.data.liste)||[]};
      var el=document.getElementById("dpCartes_"+sId);if(!el)return;
      if(!cr.data||!cr.data.length){el.innerHTML='<div style="color:var(--text3);font-size:12px">Aucune carte vendue</div>';return;}
      var actives=cr.data.filter(function(c){return c.status==="active";});
      var totalCA=0;var totalEco=0;cr.data.forEach(function(c){totalCA+=Number(c.tarif)||0;totalEco+=Number(c.economies_totales)||0;});
      var h2='<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px;margin-bottom:8px">';
      h2+='<div style="text-align:center;padding:6px;background:var(--bg3);"><div style="font-size:20px;font-weight:800;color:var(--gold)">'+actives.length+'</div><div style="font-size:12px;color:var(--text3)">Actives</div></div>';
      h2+='<div style="text-align:center;padding:6px;background:var(--bg3);"><div style="font-size:20px;font-weight:800">'+fmtM(totalCA)+'</div><div style="font-size:12px;color:var(--text3)">Vendues</div></div>';
      h2+='<div style="text-align:center;padding:6px;background:var(--bg3);"><div style="font-size:20px;font-weight:800;color:var(--green)">'+fmtM(totalEco)+'</div><div style="font-size:12px;color:var(--text3)">Économie des clients</div></div>';
      h2+='</div>';
      actives.forEach(function(c){
        h2+='<div style="display:flex;justify-content:space-between;font-size:12px;padding:4px 0;border-bottom:1px solid var(--border)">';
        h2+='<span><strong>'+saEsc(c.carte_nom)+'</strong></span>';
        h2+='<span style="color:var(--text3)">expire le '+saEsc(lxJour(c.date_expiration))+'</span></div>';
      });
      el.innerHTML=h2;
    }catch(e){var el2=document.getElementById("dpCartes_"+sId);if(el2)el2.innerHTML='<div style="color:var(--text3);font-size:12px">Lecture impossible</div>';}
  })(s.id);

  h+='</div>';
  // NOTES
  h+='<div class="dp-section"><div class="dp-label">'+lxIc('plume')+'Notes internes</div>';
  h+='<textarea id="dpNotes" aria-label="Notes internes" rows="3" style="width:100%;resize:vertical">'+saEsc(s.notesAdmin||"")+'</textarea>';
  h+='<button class="dp-btn" style="margin-top:6px" data-lx-click="saveNotes(&#39;'+s.id+'&#39;)">Enregistrer les notes</button></div>';

  h+=asZoneSensible(s)+'</div></div>'; // lot A E4 : actions irréversibles à part, en bas de fiche
  document.getElementById("detailPanel").innerHTML=h;
  var _ov=document.getElementById("detailOverlay");
  if(window.innerWidth>=900 && window._dpReduit!==true) _ov.classList.add("fullscreen");
  var _dejaOuvert=_ov.classList.contains("open");
  _ov.classList.add("open");
  // 01/11 (audit B2) : une entrée d'historique par fiche ouverte -> le bouton retour d'Android la ferme
  try{ if(!_dejaOuvert && !(history.state && history.state.fiche)){ var _st=Object.assign({}, history.state||{}, {fiche:id}); history.pushState(_st, '', location.href); } }catch(_){}
}
function closeDetail(_fromPop){
  var ov=document.getElementById("detailOverlay");
  if(!ov)return;
  var _etaitOuvert=ov.classList.contains("open");
  ov.classList.remove("open");
  ov.classList.remove("fullscreen");
  window._curSalonId=null;
  // 01/11 (audit B2) : retire l'entrée d'historique posée à l'ouverture (sans re-naviguer)
  try{ if(_etaitOuvert && !_fromPop && history.state && history.state.fiche){ window._lxSkipPop=true; history.back(); } }catch(_){}
}
function lxPleinEcranTxt(plein){ return lxIc(plein?'petit':'grand')+(plein?'Réduire':'Plein écran'); } // n° 88 : icône et mot changent
function toggleDrawerFull(){
  var ov=document.getElementById("detailOverlay");
  if(!ov)return;
  ov.classList.toggle("fullscreen");
  window._dpReduit=!ov.classList.contains("fullscreen");
  var btn=document.getElementById("dpExpandBtn");
  if(btn)btn.innerHTML=lxPleinEcranTxt(ov.classList.contains("fullscreen"));
}
// 26/12/2026 (revue, n° 58) : Échap ferme SEULEMENT la couche du dessus (fenêtre, recherche, puis fiche), partout.
function lxCoucheDessus(){
  var L=[].slice.call(document.querySelectorAll('#lxMfa,#lxAdminModal,#lxRech,#lxErrorDetailModal,#kbModal,#chatRtModal,#lxModalArea .mbg,body > .mbg,[data-lx-click^="lxFermerSiFond"],#detailOverlay.open'));
  L=L.filter(function(x){ return getComputedStyle(x).display!=='none'; }).map(function(x,i){ return {x:x,z:Number(getComputedStyle(x).zIndex)||0,i:i}; });
  L.sort(function(a,b){ return a.z-b.z||a.i-b.i; }); return L.length?L[L.length-1].x:null;
}
document.addEventListener('keydown',function(e){
  if(e.key!=='Escape') return;
  var x=lxCoucheDessus(); if(!x) return;
  e.preventDefault(); e.stopImmediatePropagation();
  if(x.id==='lxMfa') return; // connexion et signature de l'attestation : boutons de la fenêtre seulement, comme avant
  if(x.id==='lxGrp') return; // envoi en cours : bouton « Arrêter » seulement
  if(x.id==='lxMg') return mgFermer();
  if(x.id==='lxRech') return lxRechFermer();
  if(x.id==='lxAdminModal') _lxAdminCloseModal();
  else if(x.id==='detailOverlay') closeDetail();
  else if(x.id==='lxErrorDetailModal') lxCloseErrorDetail();
  else if(x.closest('#lxModalArea')) closeMod();
  else x.remove();
},true);

// 03/11/2026 (audit E I2) : deleteSalonCascade / confirmDeleteSalon retirées : la suppression d’un établissement
// ne se fait plus depuis le navigateur (droit d’exécution de admin_delete_salon_cascade retiré à « authenticated »).

// 2026-10-12 : FERMETURE DÉFINITIVE (remplace la suppression dès qu'il y a un historique de caisse).
// Serveur : admin_fermer_salon -> retire la page publique + la recherche, annule les RDV en ligne à venir,
// anonymise les clients, désactive l'équipe ; GARDE tickets/clôtures/signatures/JET/archives 6 ans.
// Le gérant garde le Mode archives (lecture seule + exports). Trace : audit « ARRET_CAISSE » (JET 40).
async function lxFermerSalon(id){
  var s=gSalon(id); if(!s||!_online) return;
  if(s.fermeLe){ (await lxAlert("Déjà fermé le "+new Date(s.fermeLe).toLocaleDateString("fr-FR"))); return; }
  if(!(await lxConfirm("Fermer définitivement « "+s.nom+" » ?\n\n• Page publique et présence dans la recherche retirées\n• Réservations en ligne à venir annulées (sans message aux clients)\n• Fiches clients anonymisées\n• Accès de l'équipe coupés ; le gérant garde l'accès en lecture seule (Mode archives)\n\nConservés 6 ans : tickets, clôtures, signatures, journal, archives, factures.\n\nAction irréversible. Continuer ?",{titre:"Fermer définitivement",ok:"Fermer définitivement",danger:true}))) return;
  var motif=(await lxSaisie("Motif de la fermeture (obligatoire) :\nex. « cessation d'activité », « compte de démonstration »"));
  if(!motif||motif.trim().length<3){ (await lxAlert("Motif obligatoire : fermeture annulée.")); return; }
  var word=(await lxSaisie("Pour confirmer, tapez exactement le nom de l'établissement :\n\n"+s.nom));
  if(word!==s.nom){ (await lxAlert("Nom incorrect, fermeture annulée.")); return; }
  // 29/12/2026 (lot 4, n° 72) : sans réponse de la base, on ne sait pas : jamais « rien n'a été modifié »
  var r; try{ r=await lxBorner(_sb.rpc("admin_fermer_salon",{p_salon:id,p_motif:motif.trim(),p_operateur:null}),45000,{error:{message:"sans réponse après 45 secondes"}}); }catch(e){ r={error:{message:String(e&&e.message||e)}}; }
  if(r.error&&!r.error.code||!r.error&&!r.data){ console.warn("[fermeture]",r.error&&r.error.message); closeDetail(); await lxAlert("Résultat inconnu : la réponse n’est pas arrivée. L’établissement a peut-être été fermé.\n\nVérifiez votre connexion, rouvrez la fiche de « "+s.nom+" » et regardez son statut avant de recommencer.",{titre:"Fermeture à vérifier"}); await loadData(); render(); return; }
  if(r.error){ (await lxAlert(""+r.error.message+"\n\nRien n'a été modifié.")); return; }
  var d=r.data||{};
  if(!d.ok){ (await lxAlert(""+(d.err||"Fermeture refusée")+"\n\nRien n'a été modifié.")); return; }
  (await lxAlert("« "+s.nom+" » est fermé définitivement.\n\n"+lxPl(d.clientes_anonymisees||0,"fiche client anonymisée")+"\n"+lxPl(d.rdv_annules||0,"réservation à venir annulée","réservations à venir annulées")+"\n"+lxPl(d.operateurs_desactives||0,"accès équipe coupé","accès équipe coupés")+"\n\nDonnées de caisse conservées 6 ans."));
  await loadData(); render(); openD(id);
}


// 26/12/2026 (revue, n° 6 et 41) : suspendre dit ce qui arrive à l'abonnement et propose de mettre le prélèvement en pause.
async function lxSuspendre(id){
  var s=gSalon(id); if(!s||!_online) return;
  var pause=false, suites=["L’établissement n’aura plus accès à l’application."], etat=null, ouvertes=[], oc={titre:"Suspendre le compte",ok:"Suspendre",danger:true};
  if(s.stripeSub){
    etat=await lxPrelevementEtat(id); ouvertes=etat.factures_ouvertes||[];
    var ch=await lxChoix("« "+s.nom+" » a un abonnement en cours. Que faire du prélèvement pendant la suspension ?",[["pause","Suspendre et mettre le prélèvement en pause (conseillé)"],["non","Suspendre seulement : le prélèvement continue"]],{titre:"Suspendre le compte"});
    if(ch===null) return; pause=(ch==="pause");
    suites.push(pause?"Le prélèvement est mis en pause : les prochaines factures de l’abonnement sont annulées jusqu’à la réactivation, pas reportées.":"Le prélèvement de l’abonnement continue : l’établissement paiera sans avoir accès à l’application.");
    // 27/12/2026 (M4) : la pause ne concerne pas une facture déjà émise, que Stripe continue de présenter
    var liste=ouvertes.map(function(f){ return f.numero+" ("+saE(f.montant)+")"; }).join(", "), plu=ouvertes.length>1;
    if(ouvertes.length){
      suites.push((plu?"Factures déjà émises et impayées : ":"Facture déjà émise et impayée : ")+liste+". "+(pause?"La pause ne "+(plu?"les":"la")+" concerne pas : ":"")+"Stripe continue d’essayer de "+(plu?"les":"la")+" prélever.");
      oc.option="Annuler aussi "+(plu?"les factures impayées":"la facture impayée")+" en cours : "+liste+". Définitif, la somme ne sera plus réclamée.";
    } else if(pause) suites.push(etat.error?"Les factures en cours n’ont pas pu être lues. Une facture déjà émise et impayée n’est pas concernée par la pause : Stripe continue d’essayer de la prélever.":"Aucune facture impayée en cours.");
    suites.push("Un paiement reçu ne rouvre pas le compte : seule la réactivation depuis cette fiche le fait.");
  }
  if(s.status==="trial"&&s.modeCaisse==="test") suites.push("Sa caisse de test passera en caisse réelle, sans retour possible, même si l’essai est rouvert ensuite.");
  if(!(await lxConfirm("Suspendre le compte de « "+s.nom+" » ?\n\n"+suites.join("\n\n"),oc))) return;
  var p=null;
  if(pause){ p=await saApi({op:"pause_facturation",salon_id:id,jusqu_au:"",motif:"suspension du compte (admin)"}).catch(function(e){ return {error:"service injoignable ("+(e&&e.message||e)+")"}; }); if(p.error){ (await lxAlert("Compte non suspendu : la mise en pause du prélèvement n’est pas confirmée.\n\n"+p.error)); lxPrelevementCharger(id); return; } }
  try{ await saMaj("salons",{status:"suspended"},id,["status"],"SUSPEND",s.stripeSub?(pause?"prélèvement mis en pause":"prélèvement maintenu"):""); }
  catch(e){
    var suite="";
    if(pause){ // 27/12/2026 (m5) : remis exactement comme avant (une pause déjà en place reste en place, avec sa date)
      var ra=await saApi({op:"restaurer_facturation",salon_id:id,avant:p.avant||null,motif:"suspension non enregistrée (admin)"}).catch(function(er){ return {error:"service injoignable ("+(er&&er.message||er)+")"}; });
      suite=ra.error?"\n\nLe prélèvement n’a pas pu être remis comme avant ("+ra.error+"). Vérifiez-le sur la fiche.":p.avant?"\n\nLe prélèvement était déjà en pause"+(p.avant.reprise_le?" jusqu’au "+fmtD(p.avant.reprise_le):"")+" : cette pause est rétablie.":"\n\nLe prélèvement a été remis comme avant : il continue.";
    }
    (await lxAlert("Compte non suspendu : "+(e&&e.message||e)+suite)); lxPrelevementCharger(id); return;
  }
  var fact="";
  if(oc.coche&&ouvertes.length){
    var an=await saApi({op:"annuler_impayees",salon_id:id,factures:ouvertes.map(function(f){return f.id;}),motif:"suspension du compte (admin)"}).catch(function(e){ return {error:"service injoignable ("+(e&&e.message||e)+")"}; });
    if(an.error) fact="\n\nFacture impayée NON annulée : "+an.error;
    else fact=((an.annulees||[]).length?"\n\nFacture annulée : "+an.annulees.map(function(f){return f.numero;}).join(", ")+".":"")+((an.echecs||[]).length?"\n\nFacture NON annulée : "+an.echecs.map(function(f){return f.numero+" ("+f.raison+")";}).join(", ")+".":"");
  }
  (await lxAlert("Compte suspendu."+(s.stripeSub?(pause?" Prélèvement en pause.":" Le prélèvement continue."):"")+fact));
  await loadData(); render(); openD(id);
}
// 27/12/2026 (M3, M4) : état du prélèvement relu chez Stripe : {pause, factures_ouvertes, statut} ou {error}
function lxPrelevementEtat(id){ return saApi({op:"etat_facturation",salon_id:id}).catch(function(e){ return {error:"service injoignable ("+(e&&e.message||e)+")"}; }); }
async function lxPrelevementCharger(id){
  var d=await lxPrelevementEtat(id), el=document.getElementById("lxPrel-"+id), s=gSalon(id); if(!el||!s) return;
  var bloc=function(titre,texte,bouton){ return '<div class="dp-section" role="status" style="background:var(--orange-bg);padding:12px"><div style="font-weight:700;color:var(--orange)">'+titre+'</div><div style="font-size:12px;color:var(--text2);margin-top:4px">'+texte+'</div>'+(bouton||'')+'</div>'; };
  if(d.error){ el.innerHTML=bloc("État du prélèvement non lu",saEsc(d.error),'<button class="dp-btn" style="margin-top:8px" data-lx-click="lxPrelevementCharger(\''+saJs(id)+'\')">Réessayer</button>'); return; }
  if(d.statut==="canceled"){ el.innerHTML=bloc("Abonnement résilié","Il n’y a plus de prélèvement chez Stripe."); return; }
  if(!d.pause){ el.innerHTML=""; return; }
  var offre=lxOffreEnCours(s), fin=d.pause.reprise_le?" Reprise automatique le "+fmtD(d.pause.reprise_le)+".":"";
  el.innerHTML=bloc("Prélèvement en pause",
    (offre?"Plan offert en cours"+(s.freeUntil?" jusqu’au "+fmtD(s.freeUntil):"")+" : l’abonnement n’est pas facturé.":s.status==="suspended"?"Compte suspendu : l’abonnement n’est pas facturé.":"Cet établissement a l’accès, mais son abonnement n’est pas facturé.")+fin,
    offre?"":'<button class="dp-btn success" style="margin-top:8px" data-lx-click="lxPrelevementReprendre(\''+saJs(id)+'\')">Reprendre le prélèvement</button>');
}
async function lxPrelevementReprendre(id){
  var s=gSalon(id); if(!s||!_online) return;
  if(!(await lxConfirm("Reprendre le prélèvement de l’abonnement de « "+s.nom+" » ?\n\nLes prochaines factures seront émises et prélevées normalement. Celles de la période de pause ne sont pas rattrapées."+(s.status==="suspended"?"\n\nLe compte est suspendu : l’établissement paiera sans avoir accès à l’application.":""),{titre:"Reprendre le prélèvement",ok:"Reprendre"}))) return;
  var d=await saApi({op:"reprendre_facturation",salon_id:id,motif:"bouton « Reprendre le prélèvement » de la fiche"}).catch(function(e){ return {error:"service injoignable ("+(e&&e.message||e)+")"}; });
  (await lxAlert(d.error?"Le prélèvement n’a pas repris : "+d.error:"Prélèvement repris."));
  lxPrelevementCharger(id); lxRevenuCharger(true).then(lxTdbRendu);
}
// Remet la facturation dans son état normal : en pause jusqu'à la fin d'un plan offert en cours, sinon active.
function lxFacturationReprendre(s){
  return saApi(lxOffreEnCours(s)?{op:"pause_facturation",salon_id:s.id,jusqu_au:s.freeUntil?String(s.freeUntil).slice(0,10):"",motif:"réactivation du compte, plan offert en cours (admin)"}:{op:"reprendre_facturation",salon_id:s.id,motif:"réactivation du compte (admin)"}).catch(function(e){ return {error:"service injoignable ("+(e&&e.message||e)+")"}; });
}
function lxPlusDe90j(d){ return new Date(d).getTime()>Date.now()+90*864e5-60000; } // 27/12/2026 (m7) : au-delà, la base demande un accord explicite
// 26/12/2026 (revue, n° 7) : réactiver ne donne plus un compte gratuit sans limite à un ancien essai sans abonnement.
async function lxReactiver(id){
  var s=gSalon(id); if(!s||!_online) return;
  var patch={status:"active"}, note="", fin=null;
  if(s.stripeSub){
    // 27/12/2026 (M1) : abonnement terminé chez Stripe : réactiver donnerait un accès gratuit sans limite
    var ep=await lxPrelevementEtat(id);
    if(ep.statut==="canceled"&&!lxOffreEnCours(s)){ (await lxAlert("L’abonnement de « "+s.nom+" » est résilié chez Stripe : le réactiver donnerait un accès gratuit sans limite.\n\nPour lui rendre l’accès, offrez un forfait avec une durée (rubrique Abonnement). Il pourra ensuite se réabonner.")); lxFicheAbonnement(id); return; }
    if(!(await lxConfirm("Réactiver le compte de « "+s.nom+" » ?\n\nL’accès à l’application est rendu. "+(lxOffreEnCours(s)?"Son plan offert reste en place"+(s.freeUntil?" jusqu’au "+fmtD(s.freeUntil):"")+" : pas de prélèvement d’ici là.":"Si le prélèvement de l’abonnement était en pause, il reprend."),{titre:"Réactiver le compte",ok:"Réactiver"}))) return;
  } else if(lxOffreEnCours(s)){
    if(!(await lxConfirm("Réactiver le compte de « "+s.nom+" » ?\n\nPlan offert "+(s.freeUntil?"jusqu’au "+fmtD(s.freeUntil):"sans limite de durée")+", sans abonnement.",{titre:"Réactiver le compte",ok:"Réactiver"}))) return;
  } else {
    var ch=[]; if(s.trialEnd&&new Date(s.trialEnd)>new Date()) ch.push(["reste","Reprendre l’essai jusqu’au "+fmtD(s.trialEnd)]);
    ch.push([7,"Rouvrir l’essai pour 7 jours"],[14,"Rouvrir l’essai pour 14 jours"],[30,"Rouvrir l’essai pour 30 jours"],["offert","Offrir un forfait (durée à choisir dans la rubrique Abonnement)"]);
    var v=await lxChoix("« "+s.nom+" » n’a pas d’abonnement"+(s.trialEnd&&new Date(s.trialEnd)<new Date()?" et son essai est terminé depuis le "+fmtD(s.trialEnd):"")+".\n\nComment lui rendre l’accès ?",ch,{titre:"Réactiver le compte"});
    if(v===null) return;
    if(v==="offert"){ window._asOngletCourant="abonnement"; openD(id); var cx=document.getElementById("dpFree"); if(cx){ cx.checked=true; cx.scrollIntoView({block:"center"}); } toast("Choisissez le forfait et la durée, puis enregistrez."); return; }
    fin=v==="reste"?new Date(s.trialEnd):new Date(Date.now()+Number(v)*864e5);
    if(!(await lxConfirm("Rouvrir l’essai de « "+s.nom+" » jusqu’au "+fin.toLocaleDateString("fr-FR")+" ?\n\nL’accès est rendu jusqu’à cette date. Ensuite, un abonnement sera nécessaire."+(lxPlusDe90j(fin)?"\n\nCette date est à plus de 90 jours.":"")+(s.modeCaisse==="reel"?"\n\nSa caisse est une caisse réelle et le reste : elle ne redevient pas une caisse de test.":""),{titre:"Réactiver le compte",ok:"Rouvrir l’essai"}))) return;
    patch={status:"trial",trial_end:fin.toISOString()}; note="essai rouvert jusqu’au "+fin.toLocaleDateString("fr-FR"); if(lxPlusDe90j(fin)) patch.confirmer_essai_long=true;
  }
  try{ await saMaj("salons",patch,id,["status"],"REACTIVATE",note); }catch(e){ (await lxAlert("Compte non réactivé : "+(e&&e.message||e))); return; }
  var suite="";
  if(s.stripeSub){ var rf=await lxFacturationReprendre(s); if(rf.error) suite="\n\nAttention : la reprise du prélèvement n’est pas confirmée ("+rf.error+"). S’il est resté en pause, la fiche et la page « Aujourd’hui » le signalent, avec le bouton « Reprendre le prélèvement »."; lxRevenuCharger(true).then(lxTdbRendu); }
  (await lxAlert((fin?"Essai rouvert jusqu’au "+fin.toLocaleDateString("fr-FR")+".":"Compte réactivé.")+suite));
  await loadData(); render(); openD(id);
}

async function actS(id,act){
  var s=gSalon(id);if(!s||!_online)return;
  try{
  if(act==="extend"){ return asAction(id,"essai7"); } // 2026-10-31 : une seule règle (max(aujourd'hui, fin d'essai) + 7 j) avec confirmation
  else if(act==="plan"&&s.stripeSub){ // 2026-10-09 : abonné Stripe -> le changement passe par Stripe (prix + prorata), sinon la facture ne suivait pas
    var np2=s.plan==="essential"?"pro":"essential"; if(!(await lxConfirm("Changer le forfait de "+s.nom+" en "+np2.toUpperCase()+" ? Stripe facturera la différence au prorata."))) return;
    var d2=await saApi({op:"changer_forfait",salon_id:id,plan:np2,motif:"bouton forfait admin"}); (await lxAlert(d2.error?lxEchecTexte(d2):"Forfait changé (Stripe + application)")); if(typeof loadData==="function") loadData(); return;
  }
  else if(act==="plan"){var np=s.plan==="essential"?"pro":"essential";if(!(await lxConfirm("Changer le plan de "+s.nom+" en "+np.toUpperCase()+" ?")))return;await saMaj("salons",{plan:np},id,["plan"],"PLAN_CHANGE",(s.plan||"")+" -> "+np);(await lxAlert("Plan changé en "+np));}
  else if(act==="reset"){var _rr=await _sb.auth.resetPasswordForEmail(s.email);if(_rr&&_rr.error){(await lxAlert("Envoi impossible : "+_rr.error.message));return;}await saJournal(id,"RESET_PASSWORD_LINK","Lien envoyé à l’adresse du compte de l’établissement");(await lxAlert("Lien de réinitialisation envoyé à "+s.email));return;}
  else if(act==="delete"){ (await lxAlert("La suppression d’un établissement n’est plus possible depuis le panneau.\n\nFermez-le (zone sensible) : la purge automatique supprime ensuite ses données selon les durées légales.")); return; }
  }catch(eA){ (await lxAlert("Action non appliquée : "+(eA&&eA.message||eA))); return; }
  await loadData();render();if(act!=="delete")openD(id);
}

// ===== LIEN D'INSCRIPTION (2026-10-31, I4) =====
// Remplace « + Nouvel établissement » (création d'un compte avec mot de passe envoyé en clair par e-mail).
// L'établissement s'inscrit lui-même sur inscription.html (pré-remplie) : il choisit son mot de passe,
// accepte les CGV et vérifie son e-mail. Aucun mot de passe ne transite par l'admin.
var LX_METIERS=[["coiffure","Coiffure"],["barbier","Barbier"],["esthetique","Esthétique"],["ongles","Ongles"],["regard","Cils & sourcils"],["maquillage","Maquillage"],["tatouage","Tatouage & piercing"],["spa","Spa & massages"],["bien_etre","Bien-être"]]; // lot 2 : mêmes neuf métiers et mêmes libellés que la page d'inscription
function addModal(pre){
  pre=pre||{};
  var inp='width:100%';
  var h='<div class="mbg" data-lx-click="closeMod()"><div class="mbox" data-lx-click="event.stopPropagation()">';
  h+=lxFenTitre('Envoyer un lien d’inscription','closeMod()');
  h+='<div style="font-size:12px;color:var(--text2);line-height:1.6;margin-bottom:14px">L’établissement s’inscrit lui-même : il choisit son mot de passe, accepte les CGV et vérifie son e-mail. Les champs ci-dessous pré-remplissent la page d’inscription (tous facultatifs).</div>';
  h+='<div style="margin-bottom:12px"><label style="font-size:12px;color:var(--text2);display:block;margin-bottom:4px">Nom de l’établissement</label><input id="liNom" data-lx-input="lxLienMaj()" value="'+saEsc(pre.nom||'')+'" style="'+inp+'"></div>';
  h+='<div style="margin-bottom:12px"><label style="font-size:12px;color:var(--text2);display:block;margin-bottom:4px">E-mail du gérant</label><input id="liEmail" type="email" data-lx-input="lxLienMaj()" value="'+saEsc(pre.email||'')+'" style="'+inp+'"></div>';
  h+='<div style="margin-bottom:12px"><label style="font-size:12px;color:var(--text2);display:block;margin-bottom:4px">SIRET (14 chiffres)</label><input id="liSiret" inputmode="numeric" data-lx-input="lxLienMaj()" value="'+saEsc(pre.siret||'')+'" style="'+inp+'"></div>';
  h+='<div style="margin-bottom:12px"><label style="font-size:12px;color:var(--text2);display:block;margin-bottom:4px">Métier</label><select id="liMetier" data-lx-change="lxLienMaj()" style="'+inp+'">'+LX_METIERS.map(function(m){return '<option value="'+m[0]+'"'+(pre.metier===m[0]?' selected':'')+'>'+m[1]+'</option>';}).join('')+'</select></div>';
  h+='<div style="margin-bottom:12px"><label style="font-size:12px;color:var(--text2);display:block;margin-bottom:4px">Lien à envoyer</label><input id="liLien" readonly data-lx-click="lxSelectionner(this)" style="'+inp+';font-family:var(--mono);font-size:12px"></div>';
  h+='<div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn gold" style="flex:1" data-lx-click="lxLienCopier()">Copier le lien</button><button class="btn" style="flex:1" data-lx-click="lxLienMail()">Préparer l’e-mail</button></div>';
  h+='<div style="margin-top:10px;font-size:12px;color:var(--text3)">« Préparer l’e-mail » ouvre votre messagerie avec le message pré-rempli : rien n’est envoyé sans votre clic.</div>';
  h+='</div></div>';
  lxOpenModal(h);
  lxLienMaj();
}
function lxLienUrl(){
  var g=function(id){ var e=document.getElementById(id); return e?String(e.value||'').trim():''; };
  var q=[], nom=g('liNom').slice(0,80), si=g('liSiret').replace(/\D/g,''), me=g('liMetier'), em=g('liEmail');
  if(nom) q.push('nom='+encodeURIComponent(nom));
  if(si.length===14) q.push('siret='+si);
  if(me) q.push('metier='+encodeURIComponent(me));
  if(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) q.push('email='+encodeURIComponent(em));
  return 'https://luxyra.fr/inscription.html'+(q.length?'?'+q.join('&'):'');
}
function lxLienMaj(){ var l=document.getElementById('liLien'); if(l) l.value=lxLienUrl(); }
async function lxLienCopier(){
  var u=lxLienUrl();
  try{ await navigator.clipboard.writeText(u); toast('Lien copié.'); }
  catch(e){ var l=document.getElementById('liLien'); if(l){ l.focus(); l.select(); } toast('Sélectionnez le lien et copiez-le.'); }
  try{ await lxJournal('LIEN_INSCRIPTION',{cible:'inscription',details:(document.getElementById('liNom')||{}).value||''}); }catch(_){}
}
function lxLienMail(){
  var em=(document.getElementById('liEmail')||{}).value||'', nom=(document.getElementById('liNom')||{}).value||'';
  var corps="Bonjour,\n\nVoici le lien pour créer l’espace Luxyra"+(nom?" de "+nom:"")+" : "+lxLienUrl()+"\n\nVous choisirez votre mot de passe vous-même. L’essai est gratuit pendant 14 jours, sans carte bancaire.\n\nÀ bientôt,\nAlexandre — Luxyra\nhttps://luxyra.fr";
  window.open('mailto:'+encodeURIComponent(em)+'?subject='+encodeURIComponent('Votre inscription à Luxyra')+'&body='+encodeURIComponent(corps));
  try{ lxJournal('LIEN_INSCRIPTION',{cible:'inscription',details:nom}); }catch(_){}
}

// 01/11 (audit B1) : fenêtres dans un conteneur à part (#lxModalArea) — avant, elles remplaçaient #detailOverlay et
// détruisaient #detailPanel : plus aucune fiche ne s'ouvrait jusqu'au rechargement.
function lxOpenModal(h){ var a=document.getElementById("lxModalArea"); if(!a){ a=document.createElement("div"); a.id="lxModalArea"; document.body.appendChild(a); } a.innerHTML=h; lxDlgOuvert(a, a.querySelector('.mbox')||a.firstElementChild); }
function closeMod(){ var a=document.getElementById("lxModalArea"); if(a){ a.innerHTML=""; lxDlgFerme(a); } }

// ===== INSCRIPTIONS =====
function lxInscRech(v){ window._inscQ=v; inscMaj(); }
function inscMaj(){ var z=document.getElementById("inscRes"); if(z) z.innerHTML=inscTableau(); }
function inscTableau(){
  var q=lxSansAccent((window._inscQ||"").trim()), L=INSCRIPTIONS.filter(function(i){ return !q||lxSansAccent([i.nom_salon,i.gerant,i.email,i.telephone,i.ville,lxMetier(i.metier)].join(" ")).indexOf(q)>=0; });
  if(!L.length) return '<div style="padding:30px 0;text-align:center">Aucune inscription ne correspond à cette recherche.</div>';
  var B=lxPgBornes("insc",L.length,q);
  var h='<div style="overflow-x:auto"><table><tr><th>Date</th><th>Établissement</th><th>Gérant</th><th>E-mail</th><th>Téléphone</th><th>Ville</th><th>Métier</th><th>Forme juridique</th><th>Contrat</th></tr>';
  L.slice(B.a,B.b).forEach(function(ins){
    var dt=ins.created_at?lxFmtParis(ins.created_at,true):"—";
    h+='<tr>';
    h+='<td style="font-size:12px;min-width:86px">'+dt+'</td>';
    h+='<td style="font-weight:700">'+saEsc(ins.nom_salon||"—")+'</td>';
    h+='<td>'+saEsc(ins.gerant||"—")+'</td>';
    h+='<td><a class="lx-lien" href="mailto:'+saEsc(ins.email||"")+'">'+saEsc(ins.email||"—")+'</a></td>';
    h+='<td>'+saEsc(ins.telephone||"—")+'</td>';
    h+='<td>'+saEsc(ins.ville||"—")+'</td>';
    h+='<td>'+saEsc(lxMetier(ins.metier))+'</td>';
    h+='<td>'+saEsc(lxFormeLib(ins.forme_juridique)||"—")+'</td>';
    h+='<td>';
    // 2026-10-15 : même source que la fiche du salon -> si le journal n'a pas l'empreinte, on prend la signature enregistrée sur le salon
    if(!ins.contrat_hash && ins.salon_id && typeof SALONS!=="undefined"){ try{ var _sS=SALONS.find(function(x){return x.id===ins.salon_id;}); var _sg=_sS&&(typeof _sS.contratSignature==="string"?JSON.parse(_sS.contratSignature):_sS.contratSignature); if(_sg&&_sg.contrat_hash){ ins.contrat_hash=_sg.contrat_hash; } }catch(_eSg){} }
    if(ins.contrat_hash){
      h+='<button type="button" class="lx-lien" style="color:var(--green)" data-a="'+saEsc(JSON.stringify([ins.contrat_hash||"",ins.gerant||"",ins.nom_salon||"",ins.email||"",ins.created_at||""]))+'" data-lx-click="lxContratHash(this)" title="Voir l’empreinte du contrat signé">Signé</button>';
    }else{
      h+='<span style="color:var(--orange);font-size:12px">Non signé</span>';
    }
    h+='</td></tr>';
  });
  return h+'</table></div>'+lxPager("insc",L.length,"inscriptions");
}
function rInscriptions(){
  var h='<div class="topbar"><h1>Inscriptions <span>'+lxPl(INSCRIPTIONS.length,'compte créé')+'</span></h1></div>'+lxListeErreur("inscriptions","inscriptions");
  if(!INSCRIPTIONS.length)return window._LECT.inscriptions?h:h+lxVide('Aucune inscription. Les nouvelles inscriptions apparaîtront ici automatiquement.');
  h+='<div class="search-box">'+lxIc("recherche")+'<input id="inscQ" aria-label="Rechercher une inscription" value="'+saEsc(window._inscQ||"")+'" placeholder="'+(window.innerWidth<900?'Nom, ville, gérant…':'Établissement, gérant, adresse e-mail, ville, téléphone…')+'" data-lx-input="lxInscRech(this.value)"></div>';
  h+='<div class="table-wrap"><div class="table-header" id="pgT-insc"><div class="table-title">Enregistrées automatiquement à la création du compte</div></div><div id="inscRes" data-pg-zone="insc">'+inscTableau()+'</div></div>';

  // Documents r\u00e9capitulatif
  var docsNeeded=SALONS.filter(function(s){return s.status==="active"&&s.stripeSub&&(!s.docKbis||(!s.docId&&!s.docIdSupprimeLe));}); // 03/11 (RGPD I4)
  var docsPending=SALONS.filter(function(s){return s.verif==="pending_review"&&!s.fermeLe;});
  if(docsNeeded.length||docsPending.length){
    h+='<div class="card"><h3>Documents à contrôler</h3>';
    if(docsPending.length){
      h+='<div style="font-size:14px;color:var(--gold);font-weight:700;margin-bottom:8px">'+docsPending.length+' en attente de vérification</div>';
      docsPending.forEach(function(s){
        h+='<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;padding:10px 0;border-top:1px solid var(--border)">';
        h+='<div><strong>'+saEsc(s.nom)+'</strong> <span style="font-size:12px;color:var(--text3)">'+saEsc(s.ville)+'</span></div>';
        h+='<div style="display:flex;gap:6px">';
        if(s.docKbis)h+='<button type="button" class="tb-btn" data-lx-click="lxOuvrirDoc(\''+saJs(s.docKbis)+'\')">Kbis</button>';
        if(s.docId)h+='<button type="button" class="tb-btn" data-lx-click="lxOuvrirDoc(\''+saJs(s.docId)+'\')">Pièce d’identité</button>';
        h+='<button type="button" class="tb-btn primary" data-lx-click="verifSalon(&#39;'+s.id+'&#39;,&#39;verified&#39;)">Valider</button>';
        h+='</div></div>';
      });
    }
    if(docsNeeded.length){
      h+='<div style="font-size:14px;color:var(--orange);font-weight:700;margin:12px 0 8px">'+lxPl(docsNeeded.length,'abonné')+' sans documents</div>';
      docsNeeded.forEach(function(s){
        h+='<div style="display:flex;align-items:center;justify-content:space-between;padding:8px 0;border-bottom:1px solid var(--border);font-size:14px">';
        h+='<span><strong>'+saEsc(s.nom)+'</strong> · '+saEsc(s.email)+'</span>';
        h+='<span style="color:var(--orange);font-size:12px">'+[s.docKbis?'':'Kbis',(s.docId||s.docIdSupprimeLe)?'':'pièce d’identité'].filter(Boolean).join(' et ')+' à recevoir'+'</span>';
        h+='</div>';
      });
    }
    h+='</div>';
  }
  return h;
}

function showContratHash(hash,gerant,salon,email,date){
  var d=date?lxFmtParis(date,true):"—";
  lxAlert("Signataire : "+gerant+"\nÉtablissement : "+salon+"\nE-mail : "+email+"\nDate : "+d+"\n\nEmpreinte du contrat :\n"+hash,{titre:"Preuve de signature du contrat"});
}

// 03/11/2026 : conditions particulières du contrat (admin seulement, tracé dans le journal admin). Une modification
// redemande la signature à l'établissement (bandeau dans l'appli), car elles font partie du texte signé.
async function admConditionsParticulieres(salonId){
  var s=SALONS.find(function(x){return x.id===salonId;}); if(!s){ lxAlert("Établissement introuvable"); return; }
  var v=await lxSaisie("Conditions particulières du contrat de « "+(s.nom||"")+" ».\nElles s’ajoutent au contrat et font partie du texte signé : après une modification, l’établissement devra signer à nouveau (bandeau dans son application).\nLaisser vide pour les retirer.", s.conditionsParticulieres||"", {multiligne:true, titre:"Conditions particulières"});
  if(v===null) return; v=String(v).trim().slice(0,2000);
  if(v===String(s.conditionsParticulieres||"").trim()) return;
  var r=await _sb.rpc("admin_salon_maj",{p_id:salonId,p_patch:{conditions_particulieres:v||null},p_action:"CONDITIONS_PARTICULIERES",p_details:v?"Conditions particulières modifiées":"Conditions particulières retirées"});
  if(r.error){ lxAlert(""+r.error.message); return; }
  s.conditionsParticulieres=v; toast("Conditions particulières enregistrées","success"); try{ openD(salonId); }catch(_e){}
}
function showSalonContrat(salonId){
  var s=SALONS.find(function(x){return x.id===salonId;});
  if(!s){lxAlert("Établissement non trouvé");return;}
  var sig=null;
  try{sig=typeof s.contratSignature==="string"?JSON.parse(s.contratSignature):s.contratSignature;}catch(e){}
  if(!sig){lxAlert("Aucune signature de contrat enregistrée pour cet établissement."+(s.conditionsParticulieres?"\n\nConditions particulières en attente de signature :\n"+s.conditionsParticulieres:""));return;}
  var h='<div class="mbg" style="z-index:9999" data-lx-click="lxFermerSiFond(event,this)">';
  h+='<div class="mbox">'+lxFenTitre('Preuve de signature du contrat',"lxRetirerProche(this,'.mbg')");
  h+='<div style="background:var(--bg3);border:1px solid var(--border);padding:16px;margin-bottom:16px">';
  h+='<div class="dp-field"><span class="k">Signataire</span><strong class="v">'+saEsc(sig.signataire||"—")+'</strong></div>';
  h+='<div class="dp-field"><span class="k">Établissement</span><strong class="v">'+saEsc(sig.etablissement||"—")+'</strong></div>';
  h+='<div class="dp-field"><span class="k">E-mail</span><strong class="v">'+saEsc(sig.email||"—")+'</strong></div>';
  h+='<div class="dp-field"><span class="k">Date de signature</span><strong class="v">'+(sig.date?lxFmtParis(sig.date,true):"—")+'</strong></div>';
  h+='<div class="dp-field"><span class="k">CGV acceptées</span><strong class="v" style="color:var(--green)">'+(sig.cgv_accepted?"Oui":"Non")+'</strong></div>';
  h+='<div class="dp-field"><span class="k">Confidentialité</span><strong class="v" style="color:var(--green)">'+(sig.confidentialite_accepted?"Oui":"Non")+'</strong></div>';
  // 03/11/2026 : version, qualité, mode de signature, conditions particulières, historique
  h+='<div class="dp-field"><span class="k">Version</span><strong class="v">'+saEsc(sig.contrat_version||"—")+(sig.mode==="appli"?' (signée dans l’application)':' (inscription)')+'</strong></div>';
  if(sig.qualite) h+='<div class="dp-field"><span class="k">Qualité</span><strong class="v">'+saEsc(sig.qualite)+'</strong></div>';
  if(sig.conditions_particulieres) h+='<div style="padding:6px 0;border-top:1px solid var(--border);font-size:12px"><span style="color:var(--text3)">Conditions particulières signées :</span><br>'+saEsc(sig.conditions_particulieres)+'</div>';
  h+='</div>';
  if(s.contratHistorique&&s.contratHistorique.length){
    h+='<div style="background:var(--bg3);border:1px solid var(--border);padding:12px;margin-bottom:16px;font-size:12px"><div style="color:var(--text3);margin-bottom:6px">Signatures précédentes (conservées)</div>';
    s.contratHistorique.slice().reverse().forEach(function(x){ var o=x; try{ if(typeof o==="string") o=JSON.parse(o); }catch(_eH){} if(Array.isArray(o)){ var _o2=null; o.forEach(function(y){ var z=y; try{ if(typeof z==="string") z=JSON.parse(z); }catch(_e3){} if(z&&typeof z==="object"&&!Array.isArray(z)) _o2=Object.assign(_o2||{},z); }); o=_o2; }
      if(!o||typeof o!=="object") return; h+='<div style="padding:4px 0;border-top:1px solid var(--border)">Version '+saEsc(o.contrat_version||"?")+' — '+(o.date?saEsc(lxFmtParis(o.date,true)):"—")+' — '+saEsc(o.signataire||"—")+(o.remplacee_le?' · remplacée le '+saEsc(new Date(o.remplacee_le).toLocaleDateString("fr-FR")):'')+'</div>'; });
    h+='</div>';
  }
  h+='<div style="background:var(--bg3);border:1px solid var(--border);padding:12px;margin-bottom:16px">';
  h+='<div style="font-size:12px;color:var(--text3);margin-bottom:4px">Empreinte du contrat</div>';
  h+='<div style="font-size:12px;font-family:var(--code);color:var(--gold);word-break:break-all">'+saEsc(sig.contrat_hash||"—")+'</div>';
  h+='</div>';
  if(s.contratAcceptedAt){
    h+='<div style="font-size:12px;color:var(--text3);margin-bottom:16px">Contrat accepté le : <strong>'+lxFmtParis(s.contratAcceptedAt,true)+'</strong></div>';
  }
  h+='<button class="tb-btn" data-lx-click="lxRetirerProche(this,\'.mbg\')" style="width:100%">Fermer</button>';
  h+='</div></div>';
  var el=document.createElement("div");el.innerHTML=h;
  document.body.appendChild(el.firstChild);
}

// ===== DEMANDES =====
function rDemandes(){
  var h='<div class="topbar"><h1>Demandes d’essai <span>'+lxPl(DEMANDES.length,'demande')+'</span></h1></div>'+lxListeErreur("demandes","demandes d’essai");
  if(!DEMANDES.length)return window._LECT.demandes?h:h+lxVide('Aucune demande. Les demandes du formulaire luxyra.fr apparaîtront ici.');
  h+='<div class="table-wrap"><div class="table-header"><div class="table-title">Depuis le site vitrine</div></div><div style="overflow-x:auto"><table><tr><th>Date</th><th>Établissement</th><th>Contact</th><th>E-mail</th><th>Téléphone</th><th>Ville</th><th>Métier</th><th>Forfait</th><th>Statut</th><th></th></tr>';
  DEMANDES.forEach(function(d){
    var dt=d.created_at?lxFmtParis(d.created_at,true):"—";
    var stC=d.status==="new"?"gold":d.status==="contacted"?"blue":"green";
    var stL=d.status==="new"?"Nouveau":d.status==="contacted"?"Contacté":"Traité";
    h+='<tr'+(d.status==="new"?' style="font-weight:600"':'')+'><td style="font-size:12px;min-width:86px">'+dt+'</td>';
    h+='<td>'+saEsc(d.nom_salon||d.nom_etablissement||"—")+'</td><td>'+saEsc(d.nom_contact||"—")+'</td>';
    h+='<td><a class="lx-lien" href="mailto:'+saEsc(d.email||"")+'">'+saEsc(d.email||"—")+'</a></td>';
    h+='<td>'+saEsc(d.telephone||"—")+'</td><td>'+saEsc(d.ville||"—")+'</td><td>'+saEsc(lxMetier(d.metier))+'</td><td>'+saEsc(SA_FORFAIT[d.plan]||d.plan||"—")+'</td>';
    h+='<td><span class="badge badge-'+stC+'">'+saEsc(stL)+'</span></td>';
    h+='<td><div class="td-actions">';
    if(d.status==="new")h+=lxTd('updDem(&#39;'+d.id+'&#39;,&#39;contacted&#39;)','tel','Contacté','Marquer comme contacté');
    if(d.status!=="done")h+=lxTd('updDem(&#39;'+d.id+'&#39;,&#39;done&#39;)','valide','Traité','Marquer comme traité');
    h+=lxTd('createFromDem(&#39;'+d.id+'&#39;)','mail','Lien','Envoyer un lien d’inscription');
    h+=lxTd('delDem(&#39;'+d.id+'&#39;)','corbeille','Supprimer','Supprimer cette demande',true);
    h+='</div></td></tr>';
  });
  h+='</table></div></div>';return h;
}

async function updDem(id,st){
  var _dm=DEMANDES.find(function(x){return x.id===id;})||{};
  var _ru=await _sb.from("demandes_essai").update({status:st}).eq("id",id).select("id");
  if(_ru.error||!_ru.data||!_ru.data.length){ (await lxAlert("Statut non modifié : "+((_ru.error&&_ru.error.message)||"aucune ligne (droits ?)"))); return; }
  await lxJournal("DEMANDE_ESSAI_STATUT",{cible:"demandes_essai:"+id,details:_dm.nom_salon||_dm.nom_etablissement||"",avant:{status:_dm.status},apres:{status:st}});
  var labels={contacted:"Marqué comme contacté",done:"Marqué comme traité"};
  (await lxAlert(labels[st]||"Statut mis à jour"));
  await loadDemandes();render();
}

// ===== MIGRATIONS =====
function escHtml(s){ return saEsc(s); } // 31/10 audit : échappement unique (apostrophe comprise)

// === Helpers modales premium (remplacent alert() et confirm() natifs) ===
// 2026-10-31 (I8) : fermer la fenêtre (fond, Échap) résout la promesse en attente avec « annulé » (avant : promesse jamais résolue)
function _lxAdminCloseModal(){var el=document.getElementById("lxAdminModal");if(el){el.remove();lxDlgFerme(el);}var f=window._lxDlgAnnule;window._lxDlgAnnule=null;if(typeof f==="function")f();}
function _lxAdminOpenModal(html){
  _lxAdminCloseModal();
  var wrap=document.createElement("div");
  wrap.id="lxAdminModal";
  wrap.className="mbg"; wrap.style.zIndex="99999";
  wrap.onclick=function(e){if(e.target===wrap)_lxAdminCloseModal();};
  wrap.innerHTML=html;
  document.body.appendChild(wrap);
  lxDlgOuvert(wrap, wrap.firstElementChild);
}
function lxFenFermer(){ _lxAdminCloseModal(); } // croix de la fenêtre = Annuler
function _lxAdminShellHtml(opts){ // opts : title, body, footer, maxWidth — un seul style de fenêtre (28/12/2026, n° 38)
  return '<div class="mbox"'+(opts.maxWidth?' style="max-width:'+opts.maxWidth+'"':'')+' data-lx-click="event.stopPropagation()">'+lxFenTitre(opts.title||"","lxFenFermer()")+(opts.body||"")+(opts.footer?'<div class="lx-fen-b">'+opts.footer+'</div>':'')+'</div>';
}
// lxAdminAlert : Promise-based, 1 bouton OK
function lxAdminAlert(message, opts){
  opts = opts || {}; message = lxPanne(message);
  return new Promise(function(resolve){
    var btnId = "lxAdminAlertOk_"+Date.now();
    var body = '<div class="lx-fen-m">'+(opts.html?message:escHtml(message))+'</div>';
    var footer = '<button type="button" class="tb-btn primary" id="'+btnId+'">OK</button>';
    _lxAdminOpenModal(_lxAdminShellHtml({title:opts.title||"Information",body:body,footer:footer}));
    setTimeout(function(){
      var b=document.getElementById(btnId);
      if(b){ b.onclick=function(){window._lxDlgAnnule=null;_lxAdminCloseModal();resolve(true);}; try{b.focus();}catch(_){} }
    },10);
    window._lxDlgAnnule=function(){resolve(true);};
  });
}
// lxAdminConfirm : Promise-based, 2 boutons (Annuler / Confirmer)
function lxAdminConfirm(message, opts){
  opts = opts || {};
  return new Promise(function(resolve){
    var okId = "lxAdminConfOk_"+Date.now();
    var noId = "lxAdminConfNo_"+Date.now();
    var body = '<div class="lx-fen-m">'+(opts.html?message:escHtml(message))+'</div>';
    var footer = '<button type="button" class="tb-btn" id="'+noId+'">Annuler</button><button type="button" class="tb-btn '+(opts.danger?'danger':'primary')+'" id="'+okId+'">'+(opts.okLabel||"Confirmer")+'</button>';
    // 27/12/2026 (M4) : option facultative, décochée ; lue dans opts.coche après « Confirmer »
    if(opts.option) body+='<label class="lx-info" style="display:flex;gap:10px;margin:12px 0 0;cursor:pointer"><input type="checkbox" id="'+okId+'_c"><span>'+escHtml(opts.option)+'</span></label>';
    _lxAdminOpenModal(_lxAdminShellHtml({title:opts.title||"Action",body:body,footer:footer}));
    setTimeout(function(){
      var ok=document.getElementById(okId), no=document.getElementById(noId);
      if(ok)ok.onclick=function(){var c=document.getElementById(okId+"_c");opts.coche=!!(c&&c.checked);window._lxDlgAnnule=null;_lxAdminCloseModal();resolve(true);};
      if(no)no.onclick=function(){window._lxDlgAnnule=null;_lxAdminCloseModal();resolve(false);};
    },10);
    window._lxDlgAnnule=function(){resolve(false);};
  });
}
window.lxAdminAlert = lxAdminAlert;
window.lxAdminConfirm = lxAdminConfirm;

// ===== Dialogues Luxyra (2026-10-31, I8) : remplacent alert / confirm / prompt du navigateur =====
// lxAlert(msg[, {titre}])            -> Promise<true>
// lxConfirm(msg[, {ok, titre, danger}]) -> Promise<boolean>   (fond / Échap = false)
// lxChoix(msg, [[valeur, libellé], …][, {titre}]) -> Promise<valeur|null>   (remplace les prompt() numériques)
function lxAlert(msg, o){ o=o||{}; return lxAdminAlert(String(msg==null?'':msg),{title:o.titre||'Information'}); }
function lxConfirm(msg, o){ o=o||{}; var p={title:o.titre||'Confirmation',okLabel:o.ok||'Confirmer',danger:!!o.danger,option:o.option}; return lxAdminConfirm(String(msg==null?'':msg),p).then(function(v){ o.coche=!!(v&&p.coche); return v; }); }
function lxChoix(msg, choix, o){
  o=o||{};
  return new Promise(function(resolve){
    var id='lxCh_'+Date.now();
    var body='<div class="lx-fen-m">'+saEsc(msg||'')+'</div><div id="'+id+'" style="margin-top:12px">'
      +(choix||[]).map(function(c,i){ return '<button type="button" class="lx-opt" data-i="'+i+'">'+(c[2]?lxIc(c[2]):'')+saEsc(c[1])+'</button>'; }).join('')
      +'<div class="lx-fen-b"><button type="button" class="tb-btn" data-i="-1">Annuler</button></div></div>';
    _lxAdminOpenModal(_lxAdminShellHtml({title:o.titre||'Choix',body:body}));
    window._lxDlgAnnule=function(){resolve(null);};
    setTimeout(function(){
      var z=document.getElementById(id); if(!z) return;
      z.onclick=function(e){ var b=e.target.closest('button'); if(!b) return; var i=Number(b.getAttribute('data-i')); window._lxDlgAnnule=null; _lxAdminCloseModal(); resolve(i>=0&&choix[i]?choix[i][0]:null); };
    },10);
  });
}
// lxSaisie(msg[, valeurParDéfaut[, {titre, ok}]]) -> Promise<texte|null>   (remplace prompt ; Annuler / fond / Échap = null)
function lxSaisie(msg, defaut, o){
  o=o||{};
  return new Promise(function(resolve){
    var id='lxSa_'+Date.now();
    var multi=o.multiligne;
    var champ=multi?'<textarea id="'+id+'_v" rows="5" aria-label="'+saEsc(o.titre||'Votre réponse')+'" style="width:100%;resize:vertical">'+saEsc(defaut==null?'':defaut)+'</textarea>'
      :'<input id="'+id+'_v" aria-label="'+saEsc(o.titre||'Votre réponse')+'" value="'+saEsc(defaut==null?'':defaut)+'" style="width:100%">';
    var body='<div class="lx-fen-m" style="margin-bottom:12px">'+saEsc(msg||'')+'</div>'+champ;
    var footer='<button type="button" class="tb-btn" id="'+id+'_n">Annuler</button><button type="button" class="tb-btn primary" id="'+id+'_o">'+saEsc(o.ok||'Valider')+'</button>';
    _lxAdminOpenModal(_lxAdminShellHtml({title:o.titre||'Saisie',body:body,footer:footer}));
    window._lxDlgAnnule=function(){resolve(null);};
    setTimeout(function(){
      var v=document.getElementById(id+'_v'), ok=document.getElementById(id+'_o'), no=document.getElementById(id+'_n');
      var fin=function(x){ window._lxDlgAnnule=null; _lxAdminCloseModal(); resolve(x); };
      if(ok) ok.onclick=function(){ fin(v?v.value:''); };
      if(no) no.onclick=function(){ fin(null); };
      if(v){ try{ v.focus(); if(v.select) v.select(); }catch(_){} if(!multi) v.onkeydown=function(e){ if(e.key==='Enter'){ e.preventDefault(); fin(v.value); } }; }
    },10);
  });
}
async function lxCopier(t){ try{ await navigator.clipboard.writeText(String(t)); toast('Copié.','success'); }catch(e){ await lxSaisie('Copiez le texte ci-dessous :', String(t), {titre:'Copier'}); } }
// toast(msg[, 'success'|'error'|'info']) : message bref en bas d'écran, sans bloquer
function toast(msg, type){
  try{ if(type==='error') msg=lxPanne(msg);
    var z=document.getElementById('lxToasts');
    if(!z){ z=document.createElement('div'); z.id='lxToasts'; z.setAttribute('role','status'); z.setAttribute('aria-live','polite'); document.body.appendChild(z); }
    var t=document.createElement('div'); t.className='lx-toast'+(type==='error'?' err':(type==='success'?' ok':''));
    t.textContent=String(msg==null?'':msg); z.appendChild(t);
    setTimeout(function(){ t.style.opacity='0'; setTimeout(function(){ if(t.parentNode) t.parentNode.removeChild(t); },300); }, type==='error'?6000:3200);
  }catch(_){}
}

function rMigrations(){
  var h='<div class="topbar"><h1>Migrations <span>'+lxPl(MIGRATIONS.length,'demande')+'</span></h1>';
  h+='</div>'+lxListeErreur("migrations","demandes de migration");
  if(!MIGRATIONS.length)return window._LECT.migrations?h:h+lxVide('Aucune demande de migration. Les demandes du formulaire public et de l’application (Paramètres, Migration) apparaîtront ici.');

  // Stats compactes
  var counts={new:0,contacted:0,in_progress:0,completed:0,cancelled:0};
  MIGRATIONS.forEach(function(m){if(counts[m.status]!==undefined)counts[m.status]++;});
  h+='<div class="kpi-row">'+[["Nouvelles",counts.new,"gold"],["Contactées",counts.contacted,"blue"],["En cours",counts.in_progress,"orange"],["Terminées",counts.completed,"green"]].map(function(x){ return '<div class="kpi"><div class="kpi-label">'+x[0]+'</div><div class="kpi-value" style="color:var(--'+x[2]+')">'+lxNb(x[1])+'</div></div>'; }).join('')+'</div>';

  // Labels lisibles
  var SOURCE_LABELS={"caisse-salon":"Logiciel de caisse","reservation-online":"Plateforme de réservation","planning":"Agenda","excel":"Excel ou CSV","papier":"Papier","autre":"Autre"};
  var STATUS_LABELS={"new":"Nouvelle","contacted":"Contactée","in_progress":"En cours","completed":"Terminée","cancelled":"Annulée"};
  var STATUS_COLORS={"new":"gold","contacted":"blue","in_progress":"orange","completed":"green","cancelled":"red"};
  var SCOPE_META={clients:"Fiches clients",fiches_tech:"Fiches techniques",photos:"Photos clients",rdvs:"Historique des rendez-vous",archives:"Anciennes factures",fidelite:"Programme de fidélité",abos:"Cartes d’abonnement"};
  function renderScopeIcons(scope){ // éléments à reprendre, écrits en mots (les icônes grisées n'étaient pas lisibles)
    if(!scope || typeof scope!=="object") return '—';
    var L=Object.keys(SCOPE_META).filter(function(k){ return !!scope[k]; }).map(function(k){ return SCOPE_META[k]; });
    return L.length?L.join(', '):'Rien de coché';
  }

  h+='<div class="table-wrap"><div class="table-header"><div class="table-title">Toutes les demandes</div></div><div style="overflow-x:auto"><table>';
  h+='<tr><th>Date</th><th>Établissement</th><th>Source</th><th>Contact</th><th>Volume</th><th>À reprendre</th><th>Origine</th><th>Statut</th><th></th></tr>';
  MIGRATIONS.forEach(function(m){
    var dt=m.created_at?lxFmtParis(m.created_at,true):"—";
    var sourceLbl=(SOURCE_LABELS[m.source_type]||saEsc(m.source_type||"—"));
    if(m.source_software_name)sourceLbl+=' <span style="font-size:12px;color:var(--text3)">('+escHtml(m.source_software_name)+')</span>';
    var stC=STATUS_COLORS[m.status]||"gris";
    var stL=STATUS_LABELS[m.status]||m.status;
    var origin=m.salon_id?'<span title="Établissement inscrit, identifiant '+saEsc(m.salon_id)+'">Application</span>':'Formulaire public';
    h+='<tr'+(m.status==="new"?' style="font-weight:600"':'')+'>';
    h+='<td style="font-size:12px;min-width:86px">'+dt+'</td>';
    h+='<td><div style="font-weight:600">'+escHtml(m.salon_name)+'</div></td>';
    h+='<td style="font-size:14px">'+sourceLbl+'</td>';
    h+='<td style="font-size:12px"><a class="lx-lien" href="mailto:'+escHtml(m.email)+'">'+escHtml(m.email)+'</a><br><a class="lx-lien" href="tel:'+escHtml(m.phone)+'">'+escHtml(m.phone)+'</a></td>';
    h+='<td style="font-size:12px">'+escHtml(m.client_count_range||"—")+'</td>';
    h+='<td>'+renderScopeIcons(m.data_scope)+'</td>';
    h+='<td>'+origin+'</td>';
    h+='<td><span class="badge badge-'+stC+'">'+saEsc(stL)+'</span></td>';
    h+='<td><div class="td-actions">';
    if(m.message)h+=lxTd('showMigrationMessage(&#39;'+m.id+'&#39;)','bulle','Message','Voir le message');
    if(m.status==="new")h+=lxTd('updMig(&#39;'+m.id+'&#39;,&#39;contacted&#39;)','tel','Contactée','Marquer comme contactée');
    if(m.status==="new"||m.status==="contacted")h+=lxTd('updMig(&#39;'+m.id+'&#39;,&#39;in_progress&#39;)','outil','Démarrer','Démarrer la migration');
    if(m.status!=="completed")h+=lxTd('updMig(&#39;'+m.id+'&#39;,&#39;completed&#39;)','valide','Terminer','Marquer comme terminée (retire « Migration » du menu de l’établissement)');
    if(m.status!=="cancelled"&&m.status!=="completed")h+=lxTd('updMig(&#39;'+m.id+'&#39;,&#39;cancelled&#39;)','interdit','Annuler','Annuler la demande');
    h+=lxTd('delMig(&#39;'+m.id+'&#39;)','corbeille','Supprimer','Supprimer cette demande',true);
    h+='</div></td></tr>';
  });
  h+='</table></div></div>';
  return h;
}

function showMigrationMessage(id){
  var m=MIGRATIONS.find(function(x){return x.id===id;});if(!m)return;
  var msgHtml=m.message?escHtml(m.message):'Aucun message rédigé par le client'; // 31/10 contre-audit : plus de balises réactivées
  var html='<div class="lx-info" style="background:var(--bg3);margin:0">'+msgHtml+'</div><div class="lx-mini" style="margin-top:10px">'+escHtml(m.salon_name)+'</div>';
  lxAdminAlert(html,{html:true,title:"Précisions"});
}

// Statut de migration dans config_json de l'établissement. 2026-10-31 (I12) : écriture côté serveur
// (RPC admin_salon_cfg_migration) qui ne touche QUE les clés migration* — plus de relecture/réécriture
// de toute la configuration depuis le navigateur (risque d'écraser un réglage fait au même moment dans l'app).
async function _migSyncSalonConfig(salonId, newStatus){
  // newStatus : "requested" | "completed" | null (= retire les champs migration*)
  if(!salonId) return {ok:true};
  try{
    var r=await _sb.rpc("admin_salon_cfg_migration",{p_salon_id:salonId,p_statut:newStatus});
    if(r.error) return {ok:false,err:r.error.message};
    return r.data||{ok:true};
  }catch(e){ return {ok:false,err:e.message}; }
}

async function updMig(id,st){
  var m=MIGRATIONS.find(function(x){return x.id===id;});
  if(!m){await lxAdminAlert("Demande introuvable",{title:"Erreur"});return;}

  var confirmCfg={
    contacted:{title:"Contact effectué",okLabel:"Marquer contacté",msg:"Marquer cette demande comme contactée ?\n\nCette information sert à votre suivi : l’établissement n’est pas prévenu."},
    in_progress:{title:"Démarrer la migration",okLabel:"Démarrer",msg:"Démarrer la migration pour\n"+m.salon_name+" ?\n\nL’établissement continue de voir « Migration en cours » dans son application."},
    completed:{title:"Terminer la migration",okLabel:"Terminer",msg:"Marquer la migration comme terminée ?\n\n« Migration » disparaît du menu Paramètres de l’application de l’établissement, qui le verra à sa prochaine ouverture."},
    cancelled:{title:"Annuler la demande",okLabel:"Annuler la demande",danger:true,msg:"Annuler cette demande ?\n\nLe statut est retiré de l’application de l’établissement, qui pourra refaire une demande."},
  };
  var c = confirmCfg[st];
  if(c){
    var ok = await lxAdminConfirm(c.msg,{title:c.title,okLabel:c.okLabel,danger:c.danger});
    if(!ok)return;
  }

  try {
    var u1=await _sb.from("migration_requests").update({status:st,status_updated_at:new Date().toISOString()}).eq("id",id);
    if(u1.error){await lxAdminAlert("La demande n’a pas été modifiée : "+u1.error.message,{title:"Échec"});return;}
    lxJournal("MIGRATION_STATUT",{salon:m.salon_id||null,cible:"migration_requests:"+id,details:m.salon_name||"",avant:{status:m.status},apres:{status:st}});

    // Synchro config_json salon : completed → "completed" ; cancelled → null
    if(m.salon_id && (st==="completed"||st==="cancelled")){
      var newCfgStatus = st==="completed" ? "completed" : null;
      var sync = await _migSyncSalonConfig(m.salon_id, newCfgStatus);
      if(!sync.ok){
        await lxAdminAlert("Le statut est modifié ici, mais pas dans l’application de l’établissement : "+sync.err,{title:"Modification partielle"});
        await loadMigrations();render();
        return;
      }
    }

    var labels={
      contacted:{t:"Contact noté",b:"La demande est marquée comme contactée."},
      in_progress:{t:"Migration démarrée",b:"L’établissement voit « Migration en cours » dans son application."},
      completed:{t:"Migration terminée",b:"« Migration » disparaît du menu Paramètres de l’application de l’établissement."},
      cancelled:{t:"Demande annulée",b:"L’établissement peut refaire une nouvelle demande quand il le souhaite."},
    };
    var lbl=labels[st];
    if(lbl) await lxAdminAlert(lbl.b,{title:lbl.t});
    await loadMigrations();render();
  } catch(e){
    await lxAdminAlert("Erreur : "+e.message,{title:"Échec"});
  }
}

async function lxTestMigrationPush(){
  try {
    var _jt=await lxAdminJeton();
    var r = await fetch((window.SUPABASE_URL||"https://kxdgjtvrkwugbifgppai.supabase.co")+"/functions/v1/send-push",{
      method:"POST",
      headers:{
        "Content-Type":"application/json",
        "Authorization":"Bearer "+_jt,
        "apikey":SUPABASE_KEY
      },
      body:JSON.stringify({
        event_type:"migration",
        title:"Essai : notification de migration",
        body:"Les notifications de migration arrivent bien sur cet appareil.",
        url:"https://admin.luxyra.fr/?tab=salons&sub=migrations",
        target_user_id:_uid
      })
    });
    var j = await r.json();
    if(j.sent>0){
      await lxAdminAlert(""+j.sent+" notification"+(j.sent>1?"s":"")+" envoyée"+(j.sent>1?"s":"")+" à "+(j.sent>1?"vos appareils":"votre appareil")+".\n\nSi rien ne s'affiche dans les prochaines secondes :\n• Vérifiez que les notifications de luxyra.fr sont autorisées sur le téléphone\n• Vérifiez que « Migrations » est coché pour cet appareil dans les notifications\n• Vérifiez que le téléphone n'est pas en mode « Ne pas déranger »",{title:"Notification envoyée"});
    } else if(j.failed>0){
      await lxAdminAlert("Aucune notification reçue. "+j.failed+" appareil"+(j.failed>1?"s ont":" a")+" échoué (sans doute expiré).\n\nOuvrez Croissance & réglages, puis Réglages & notifications, pour réactiver vos appareils.",{title:"Échec d'envoi"});
    } else {
      await lxAdminAlert("Aucun appareil n’est inscrit aux notifications de migration.\n\nActivez-les dans Croissance & réglages, puis Réglages & notifications.",{title:"Aucun appareil"});
    }
  } catch(e){
    await lxAdminAlert("Erreur lors du test : "+e.message,{title:"Échec"});
  }
}
window.lxTestMigrationPush = lxTestMigrationPush;

async function delMig(id){
  var m=MIGRATIONS.find(function(x){return x.id===id;});
  if(!m){await lxAdminAlert("Demande introuvable",{title:"Erreur"});return;}

  var msg = "Supprimer définitivement la demande de\n"+m.salon_name+" ?\n\nCette action est irréversible : la demande disparaît de l’historique.";
  if(m.salon_id) msg += "\n\nLe statut « Migration en cours » sera aussi retiré de l’application de l’établissement, s’il y est.";
  var ok = await lxAdminConfirm(msg,{title:"Suppression définitive",okLabel:"Supprimer",danger:true});
  if(!ok)return;

  try {
    // Cleanup config_json du salon AVANT suppression (si liée à un salon)
    if(m.salon_id){
      var sync = await _migSyncSalonConfig(m.salon_id, null);
      if(!sync.ok){
        var keepGoing = await lxAdminConfirm("L’application de l’établissement n’a pas été mise à jour : "+sync.err+"\n\nSupprimer quand même la demande ?",{title:"Mise à jour impossible",okLabel:"Supprimer quand même",danger:true});
        if(!keepGoing)return;
      }
    }
    var d=await _sb.from("migration_requests").delete().eq("id",id);
    if(d.error){await lxAdminAlert("La demande n’a pas été supprimée : "+d.error.message,{title:"Échec"});return;}
    lxJournal("MIGRATION_SUPPRIMEE",{salon:m.salon_id||null,cible:"migration_requests:"+id,avant:{salon_name:m.salon_name,status:m.status}});
    await loadMigrations();render();
    await lxAdminAlert("La demande a été supprimée définitivement.",{title:"Suppression effectuée"});
  } catch(e){
    await lxAdminAlert("Erreur : "+e.message,{title:"Échec"});
  }
}

async function delDem(id){
  if(!(await lxConfirm("Supprimer cette demande ?")))return;
  var _dd=DEMANDES.find(function(x){return x.id===id;})||{};
  var _rd=await _sb.from("demandes_essai").delete().eq("id",id).select("id");
  if(_rd.error||!_rd.data||!_rd.data.length){ (await lxAlert("Demande non supprimée : "+((_rd.error&&_rd.error.message)||"aucune ligne (droits ?)"))); return; }
  await lxJournal("DEMANDE_ESSAI_SUPPRIMEE",{cible:"demandes_essai:"+id,avant:{etablissement:_dd.nom_salon||_dd.nom_etablissement||"",email:_dd.email||"",status:_dd.status}});
  await loadDemandes();render();
}

function createFromDem(id){
  var d=DEMANDES.find(function(x){return x.id===id;});if(!d)return;
  addModal({nom:d.nom_salon||d.nom_etablissement||"",email:d.email||"",metier:d.metier||""});
}

// 2026-10-31 (I11) : rAlerts() supprimée (page remplacée par « Alertes du jour » du tableau de bord).

// ===== REVENUS =====
// 26/12/2026 (revue, n° 18) : revenu mensuel facturable, remises déduites (même source que « Aujourd'hui » et « Stripe »)
function lxRevenuBloc(){
  var R=lxRevenu();
  if(!R.ok) return '<div class="card" style="border-left:4px solid '+(R.charge?'var(--border)':'var(--orange)')+'"><b>Revenu mensuel</b> : '+saEsc(R.message)+'.'+(R.charge?'':' <button class="tb-btn" data-lx-click="lxRevenuRelire()">Réessayer</button>')+'</div>';
  var h='<div class="kpi-row">';
  h+='<div class="kpi"><div class="kpi-label">Revenu mensuel</div><div class="kpi-value" style="color:var(--gold)">'+fmtM(R.total)+'</div><div class="kpi-sub">'+saEsc(R.abonnements)+' abonnement'+(R.abonnements>1?'s facturés':' facturé')+', remises déduites'+(R.impayes?' · dont '+fmtM(R.impayes)+' impayés':'')+'<br>Tarif avant remise : '+fmtM(R.avant_remise)+'</div></div>';
  h+='<div class="kpi"><div class="kpi-label">Projection sur 12 mois</div><div class="kpi-value" style="color:var(--green)">'+fmtM(R.total*12)+'</div><div class="kpi-sub">revenu mensuel × 12</div></div>';
  h+='<div class="kpi"><div class="kpi-label">Revenu moyen par abonnement</div><div class="kpi-value">'+fmtM(R.abonnements?Math.round(R.total/R.abonnements*100)/100:0)+'</div><div class="kpi-sub">non comptés : '+saEsc(R.mois_offerts)+' en mois offerts, '+saEsc(R.en_pause)+' en pause</div></div></div>';
  h+='<div class="chart-card"><div class="chart-title">Revenu mensuel par formule</div>';
  var reste=R.total;
  PLANS.forEach(function(p){
    var rev=0; SALONS.forEach(function(s){ if(s.plan===p.id) rev+=Number(R.par[s.id])||0; }); rev=Math.round(rev*100)/100; reste-=rev;
    var pct=R.total>0?Math.round(rev/R.total*100):0;
    h+='<div class="chart-bar-row"><div class="chart-bar-label">'+saEsc(p.nom)+' ('+fmtM(p.prix)+')</div><div class="chart-bar-track"><div class="chart-bar-fill" style="width:'+pct+'%;background:'+p.couleur+'"></div></div><div class="chart-bar-val">'+fmtM(rev)+', '+lxPct(pct)+'</div></div>';
  });
  if(reste>0.05) h+='<div style="font-size:12px;color:var(--text2);margin-top:6px">Abonnements sans établissement reconnu : '+fmtM(reste)+'</div>';
  return h+'</div>';
}
function lxRevenuRendu(){ var z=document.getElementById('lxRevenuZone'); if(z) z.innerHTML=lxRevenuBloc(); }
function lxRevenuRelire(){ return lxRevenuCharger(true).then(lxRevenuRendu); }
function rRevenue(){
  var h='<div class="topbar"><h1>Revenus <span>Analyse financière</span></h1></div><div id="lxRevenuZone">'+lxRevenuBloc()+'</div>';
  setTimeout(function(){ lxRevenuCharger(false).then(lxRevenuRendu); },20);
  // 2026-10-15 : historique RÉEL du revenu mensuel (déplacé du cockpit : une seule vue MRR)
  h+='<div class="chart-card"><div class="chart-title">Revenu mensuel — 12 derniers mois <span style="font-size:12px;color:var(--text3);font-weight:400">relevé le 1er de chaque mois, au tarif avant remise</span></div><div id="lxMrrChart">'+svgMRR(mrr12())+'</div></div>';
  setTimeout(loadMrrHistory, 60);
  // 2026-10-15 : la « simulation de croissance » (+5 comptes Pro / mois, chiffre inventé) est remplacée par la
  // croissance RÉELLE : inscriptions et passages au payant par mois, et tendance mesurée du revenu.
  h+='<div class="chart-card"><div class="chart-title">Croissance réelle <span style="font-size:12px;color:var(--text3);font-weight:400">6 derniers mois, données mesurées</span></div><div id="lxCroissance">'+lxCroissanceReelle()+'</div></div>';
  h+='<div class="chart-card"><div class="chart-title">Départs & mouvements du revenu mensuel <span style="font-size:12px;color:var(--text3);font-weight:400">(mois sur mois, données réelles mesurées)</span></div><div id="lxMrrMovements"><div style="color:var(--text3);font-size:14px">Chargement…</div></div></div>';
  setTimeout(lxLoadMrrMovements,60);
  return h;
}

// Croissance réelle (2026-10-15) : inscriptions par mois (date de création), établissements payants aujourd'hui
// par mois d'inscription, et tendance du revenu mesurée sur les relevés mensuels (aucune hypothèse inventée).
function lxCroissanceReelle(){
  var auj=lxMoisParis().split('-'), mois=[]; // 26/12/2026 (revue, n° 50) : mois de Paris
  for(var i=5;i>=0;i--){ var d=new Date(Number(auj[0]),Number(auj[1])-1-i,1); mois.push({k:d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0'),l:d.toLocaleDateString('fr-FR',{month:'short',year:'2-digit'}),ins:0,pay:0}); }
  var idx={}; mois.forEach(function(m,i){ idx[m.k]=i; });
  (SALONS||[]).forEach(function(s){ if(!s.created) return; var k=lxMoisParis(s.created); if(idx[k]===undefined) return; mois[idx[k]].ins++; if(mrrOf(s)>0) mois[idx[k]].pay++; });
  var max=Math.max(1,Math.max.apply(null,mois.map(function(m){return m.ins;})));
  var h='';
  mois.forEach(function(m){ h+='<div class="chart-bar-row"><div class="chart-bar-label">'+saEsc(m.l)+'</div><div class="chart-bar-track"><div class="chart-bar-fill" style="width:'+Math.max(m.ins?6:0,Math.round(m.ins*100/max))+'%;background:linear-gradient(90deg,var(--barre),var(--barre-verte))"></div></div><div class="chart-bar-val">'+lxPl(m.ins,'inscrit')+', '+lxPl(m.pay,'payant')+'</div></div>'; });
  var hist=window._mrrHist||{}, ks=Object.keys(hist).sort(), vals=ks.map(function(k){return Number(hist[k])||0;});
  var nz=vals.filter(function(v){return v>0;}).length;
  if(ks.length>=3 && nz>=2){
    var n=Math.min(6,vals.length), pente=(vals[vals.length-1]-vals[vals.length-n])/(n-1);
    h+='<div style="font-size:12px;color:var(--text2);margin-top:10px">Tendance mesurée du revenu : <b style="color:'+(pente>=0?'var(--green)':'var(--red)')+'">'+(pente>=0?'+':'')+fmtM(Math.round(pente*100)/100)+' / mois</b> en moyenne sur '+n+' relevés. Au même rythme : '+fmtM(Math.max(0,vals[vals.length-1]+pente*6))+' dans 6 mois (projection de la tendance réelle, pas une promesse).</div>';
  } else {
    h+='<div style="font-size:12px;color:var(--text3);margin-top:10px">Pas encore de projection : il faut au moins 2 relevés mensuels avec un revenu (aujourd\'hui : '+saEsc(nz)+'). La tendance s\'affichera automatiquement.</div>';
  }
  h+='<div style="font-size:12px;color:var(--text3);margin-top:4px">« Payants » : établissements inscrits ce mois-là qui paient aujourd’hui.</div>';
  return h;
}
// ===== CHURN & MOUVEMENTS DE MRR (axe 3) =====
// Lit les 2 derniers snapshots mensuels (mrr_snapshots.breakdown = MRR par salon)
// et decompose la variation : nouveau / expansion / contraction / churn + taux de churn.
function _ymLabel(d){ if(!d) return '?'; var p=String(d).slice(0,7).split('-'); var mo=["janv.","févr.","mars","avr.","mai","juin","juil.","août","sept.","oct.","nov.","déc."]; return (mo[(+p[1]||1)-1]||'')+' '+p[0]; }
async function lxLoadMrrMovements(){
  var box=document.getElementById('lxMrrMovements'); if(!box) return;
  try{
    // 03/11/2026 (audit E I1) : lecture par la fonction admin (la table mrr_snapshots reste fermée)
    var r=await _sb.rpc('admin_mrr_mouvements');
    if(r.error) throw new Error(r.error.message);
    var snaps=Array.isArray(r.data)?r.data:[];
    if(snaps.length<2){ box.innerHTML='<div style="color:var(--text3);font-size:14px">Disponible dès 2 mois mesurés (le suivi mensuel a démarré en mai 2026). Le 2e point sera relevé le 1er du mois prochain.</div>'; return; }
    var cur=snaps[0], prev=snaps[1];
    var bCur=(cur.breakdown&&typeof cur.breakdown==='object')?cur.breakdown:{};
    var bPrev=(prev.breakdown&&typeof prev.breakdown==='object')?prev.breakdown:{};
    var ids={}; Object.keys(bCur).forEach(function(k){ids[k]=1;}); Object.keys(bPrev).forEach(function(k){ids[k]=1;});
    var mNew=0,mExp=0,mContr=0,mChurn=0,nNew=0,nChurn=0,payStart=0;
    Object.keys(ids).forEach(function(id){
      var p=Number(bPrev[id])||0, c=Number(bCur[id])||0;
      if(p>0) payStart++;
      if(p===0&&c>0){mNew+=c;nNew++;}
      else if(p>0&&c===0){mChurn+=p;nChurn++;}
      else if(c>p){mExp+=(c-p);}
      else if(c<p){mContr+=(p-c);}
    });
    var net=mNew+mExp-mContr-mChurn;
    var churnRate=payStart>0?Math.round(nChurn/payStart*1000)/10:0;
    if(payStart===0 && mNew===0){ box.innerHTML='<div style="color:var(--text3);font-size:14px">Aucun établissement payant sur la période — rien à décomposer. Ce bloc s\'activera dès les premiers abonnements payants.</div>'; return; }
    function row(lbl,val,col){ return '<div class="chart-bar-row"><div class="chart-bar-label">'+lbl+'</div><div class="chart-bar-val" style="color:'+col+';font-family:var(--mono)">'+(val>=0?'+':'')+fmtM(val)+'</div></div>'; }
    var html='<div style="font-size:12px;color:var(--text3);margin-bottom:10px">'+_ymLabel(prev.snapshot_month)+' → '+_ymLabel(cur.snapshot_month)+'</div>';
    html+=row('Nouveau',mNew,'var(--green)');
    html+=row('Hausse de forfait',mExp,'var(--green)');
    html+=row('Baisse de forfait',-mContr,'var(--orange)');
    html+=row('Départs',-mChurn,'var(--red)');
    html+='<div style="border-top:1px solid var(--border);margin-top:8px;padding-top:8px">'+row('= Variation nette',net,net>=0?'var(--gold)':'var(--red)')+'</div>';
    html+='<div style="font-size:12px;color:var(--text2);margin-top:12px">Taux de départ : <strong style="color:'+(churnRate>5?'var(--red)':'var(--green)')+'">'+lxPct(churnRate,1)+'</strong> <span style="color:var(--text3)">('+nChurn+' / '+payStart+' établissements payants en début de période)</span></div>';
    box.innerHTML=html;
  }catch(e){ box.innerHTML='<div style="color:var(--red);font-size:14px">Erreur : '+saEsc(lxPanne(String((e&&e.message))||e))+'</div>'; }
}

// ===== PACKS SMS =====
// ============================================================
// SMS — GESTION PRO (2026-10-09) : tableau de bord, par salon, réglages
// ============================================================
window._smsOnglet = window._smsOnglet || "dash";
var SMS_CTX = {rappel_24h:"Rappels 24 h",rappel_2h:"Rappels 2 h",confirmation_rdv:"Confirmations de rendez-vous",confirmation_rdv_groupe:"Confirmations (groupe)",campagne:"Campagnes",marketing:"Campagnes",custom:"Messages manuels",anniversaire:"Anniversaires",autre:"Autres"};
function rSMS(){
  var t=window._smsOnglet;
  var h='<div class="lx-onglets" role="group" aria-label="Vues de la page">'+[["dash","Tableau de bord"],["salons","Par établissement"],["reglages","Réglages & packs"]].map(function(o){return '<button type="button" class="'+(t===o[0]?'active':'')+'" data-lx-click="lxPoserRendre(\'_smsOnglet\',\''+saJs(o[0])+'\')">'+o[1]+'</button>';}).join("")+'</div>';
  if(t==="reglages") return h+smsFormReglages()+rSMSReglages();
  setTimeout(smsCharger,0);
  return h+'<div id="smsZone" style="color:var(--text2)">Chargement…</div>';
}
async function smsCharger(){
  var el=document.getElementById("smsZone"); if(!el) return;
  var r=await _sb.rpc("admin_sms_stats"); if(r.error){ el.innerHTML='<div style="color:var(--red)">'+saEsc(lxPanne(r.error.message))+'</div>'; return; }
  var _d=r.data||{}; window._SMSST=_d; el.innerHTML=(window._smsOnglet==="salons")?smsVueSalons(_d):smsVueDash(_d);
}
function smsCfg(){ var c=window._appConfig||{}; return {cout:c.sms_cost_brevo_eur!=null&&c.sms_cost_brevo_eur!==''?Number(c.sms_cost_brevo_eur):null, seuil:Number(c.sms_seuil_alerte!=null?c.sms_seuil_alerte:20)}; }
function smsVueDash(d){
  var C=smsCfg(), mois=(d.par_mois||[]), ceMois=mois.length?mois[mois.length-1]:{brevo:0,natif:0};
  var moisCour=lxMoisParis(); if(ceMois.mois!==moisCour) ceMois={brevo:0,natif:0};
  // 2026-10-09 : nombre RÉEL de SMS facturés par Brevo (un message long compte 2 ou 3) quand il est connu
  var cm=d.conso_mois||{}, depuisM=d.conso_depuis?String(d.conso_depuis).slice(0,7):null;
  var smsFactures=(depuisM && depuisM<moisCour) ? (Number(cm.sms)||0) : Math.max(Number(cm.sms)||0, ceMois.brevo); // mois du démarrage du comptage exact : estimation prudente
  var cout=C.cout!=null?smsFactures*C.cout:null, packs=d.packs_mois||{};
  var bas=(d.salons||[]).filter(function(s){return (s.plan==="pro") && s.credits<C.seuil;});
  var h='<div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:14px">';
  h+=saCarte("SMS facturés ce mois",smsFactures,lxPl(ceMois.brevo,"message")+" · + "+ceMois.natif+" via téléphone (gratuits)"+(Number(cm.rembourses)?" · "+lxPl(cm.rembourses,"rendu")+" après échec":""));
  h+=saCarte("Coût Brevo du mois",cout!=null?saE(cout):"?",C.cout!=null?"à "+C.cout.toLocaleString("fr-FR")+" € / SMS":"coût unitaire à renseigner (Réglages)");
  h+=saCarte("Packs vendus ce mois",saE(packs.eur||0),lxPl(packs.nb||0,"pack")+" · "+(packs.sms||0)+" SMS","var(--gold)");
  h+=saCarte("Marge brute du mois",cout!=null?saE((packs.eur||0)-cout):"?","packs vendus − coût Brevo",cout!=null&&((packs.eur||0)-cout)<0?"var(--red)":"var(--green)");
  h+=saCarte("Établissements Pro sous "+C.seuil+" SMS",bas.length,bas.map(function(s){return saEsc(s.nom)+" ("+saEsc(s.credits)+")";}).join(", ")||"aucun",bas.length?"var(--orange)":null);
  h+='</div>';
  // 2026-10-15 : crédits restants du compte Brevo Luxyra face aux crédits vendus aux établissements
  h+='<div class="card" style="margin-bottom:14px"><h3>Crédits Brevo</h3><div id="brevoCredits" style="font-size:14px;color:var(--text2)">Chargement…</div></div>';
  setTimeout(function(){ brevoCharger(false); },10);
  // 2026-10-10 : distribution des SMS (accusés de réception Brevo) + rapprochement quotidien Luxyra/Brevo
  var lv=d.livraison_30j||{}, rap=null; try{ rap=d.rapprochement?JSON.parse(d.rapprochement):null; }catch(e){}
  h+='<div class="card" style="margin-bottom:14px"><h3>Distribution (30 derniers jours)</h3><div style="display:flex;gap:14px;flex-wrap:wrap;font-size:14px;margin-top:6px">'
    +'<span>Livrés : <b>'+saEsc(lv.livre||0)+'</b></span><span>Envoyés (accusé en attente) : <b>'+((lv.envoye||0)+(lv.en_attente||0))+'</b></span><span style="color:'+((lv.echec||0)?'var(--red)':'inherit')+'">Non distribués : <b>'+saEsc(lv.echec||0)+'</b></span><span>Crédits rendus aux établissements : <b>'+saEsc(d.rembourses_30j||0)+'</b></span></div>';
  if(rap) h+='<div style="font-size:12px;color:var(--text2);margin-top:8px">Contrôle du '+saEsc(lxJour(rap.jour))+' : Luxyra '+lxPl(rap.luxyra,'envoi')+' · Brevo '+(rap.brevo==null?'?':saEsc(rap.brevo))+(rap.brevo!=null&&rap.brevo!==rap.luxyra?' <b style="color:var(--orange)">écart</b>':' ✓')+(rap.soldeBrevo!=null?' · solde du compte Brevo Luxyra : <b style="color:'+(rap.soldeBrevo<200?'var(--red)':'inherit')+'">'+saEsc(rap.soldeBrevo)+'</b> crédits':'')+'</div>';
  else h+='<div style="font-size:12px;color:var(--text3);margin-top:8px">Le contrôle Luxyra ↔ Brevo tourne chaque matin vers 10 h (premier résultat demain).</div>';
  h+='</div>';
  // Revenus SMS sur 12 mois : ventes de packs (Stripe) face au coût Brevo
  h+='<div class="card" style="margin-bottom:14px"><h3>Revenus SMS (12 mois)</h3><div id="smsRevenus" style="font-size:14px;color:var(--text2)">Chargement des ventes Stripe…</div></div>';
  setTimeout(function(){ smsChargerRevenus(d); },20);
  // 30 derniers jours (barres)
  var jours={}; (d.par_jour||[]).forEach(function(x){jours[x.jour]=x;});
  var max=1, L=[]; for(var i=29;i>=0;i--){ var dt=lxJourParis(Date.now()-i*86400000); var v=jours[dt]||{brevo:0,natif:0}; L.push([dt,v]); max=Math.max(max,v.brevo+v.natif); }
  h+='<div class="card" style="margin-bottom:14px"><h3>30 derniers jours</h3><div style="display:flex;align-items:flex-end;gap:3px;height:120px;margin-top:10px">';
  L.forEach(function(p){ var v=p[1], hb=Math.round(v.brevo/max*110), hn=Math.round(v.natif/max*110); h+='<div title="'+new Date(p[0]).toLocaleDateString("fr-FR")+' : '+v.brevo+' Brevo, '+v.natif+' téléphone" style="flex:1;display:flex;flex-direction:column;justify-content:flex-end"><div style="height:'+hn+'px;background:var(--barre-bleue)"></div><div style="height:'+hb+'px;background:var(--barre);"></div></div>'; });
  h+='</div><div style="font-size:12px;color:var(--text3);margin-top:6px"><span style="color:var(--barre)">■</span> Brevo (payants) &nbsp; <span style="color:var(--barre-bleue)">■</span> téléphone de l’établissement (gratuits)</div></div>';
  // Par type ce mois
  var ctx=d.par_contexte_mois||{}; var kk=Object.keys(ctx).sort(function(a,b){return ctx[b]-ctx[a];});
  h+='<div class="card" style="margin-bottom:14px"><h3>Par type ce mois</h3>'+(kk.length?kk.map(function(k){return '<div style="display:flex;justify-content:space-between;padding:4px 0;border-top:1px solid var(--border);font-size:14px"><span>'+saEsc(SMS_CTX[k]||k)+'</span><b>'+saEsc(ctx[k])+'</b></div>';}).join(""):'<div style="font-size:12px;color:var(--text3)">Aucun SMS ce mois</div>')+'</div>';
  // 12 mois
  h+='<div class="card"><h3>12 derniers mois</h3>'+(mois.length?mois.slice().reverse().map(function(m){return '<div style="display:flex;justify-content:space-between;padding:4px 0;border-top:1px solid var(--border);font-size:14px"><span>'+saEsc(lxMois(m.mois))+'</span><span>'+lxNb(m.brevo)+' Brevo'+(m.natif?' · '+saEsc(m.natif)+' téléphone':'')+(C.cout!=null?' · coût '+saE(m.brevo*C.cout):'')+'</span></div>';}).join(""):'<div style="font-size:12px;color:var(--text3)">—</div>')+'</div>';
  return h;
}
async function smsChargerRevenus(d){
  var el=document.getElementById("smsRevenus"); if(!el) return;
  var C=smsCfg(), r=await saApi({op:"sms_revenus"});
  if(r.error){ el.innerHTML='<span style="color:var(--red)">'+saEsc(r.error)+'</span>'; return; }
  var part=r.incomplet?'<div style="font-size:14px;color:var(--orange);margin-bottom:8px">Ventes trop nombreuses : une partie seulement a été lue. Les montants ci-dessous sont trop bas.</div>':'';
  var pm=r.par_mois||{}, cpm=d.conso_par_mois||{}, envois={}; (d.par_mois||[]).forEach(function(m){ envois[m.mois]=m.brevo; });
  var depuis=d.conso_depuis?String(d.conso_depuis).slice(0,7):null;
  var mois=[]; for(var i=11;i>=0;i--){ var dt=new Date(); dt.setDate(1); dt.setMonth(dt.getMonth()-i); mois.push(lxMoisParis(dt)); }
  var T={eur:0,sms:0,cout:0,nb:0};
  var h=part+'<div style="overflow-x:auto"><table><tr><th>Mois</th><th>Packs vendus</th><th>Encaissé</th><th>SMS facturés Brevo</th><th>Coût Brevo</th><th>Marge</th></tr>';
  mois.slice().reverse().forEach(function(m){
    var p=pm[m]||{nb:0,eur:0,sms:0};
    var reel=(depuis && m>=depuis && cpm[m]!=null), nbs=reel?Number(cpm[m]):(Number(envois[m])||0);
    if(reel && m===depuis) nbs=Math.max(nbs, Number(envois[m])||0);
    var cout=C.cout!=null?nbs*C.cout:null, marge=cout!=null?p.eur-cout:null;
    T.eur+=p.eur; T.nb+=p.nb; T.sms+=nbs; if(cout!=null) T.cout+=cout;
    h+='<tr><td>'+lxMois(m)+'</td><td>'+(p.nb?saEsc(p.nb)+' ('+saEsc(p.sms)+' SMS)':'—')+'</td><td>'+saE(p.eur)+'</td><td>'+(reel?'':'<span title="avant le 09/10/2026 : nombre de messages, un message long a pu compter double" style="color:var(--text2)">environ</span> ')+lxNb(nbs)+'</td><td>'+(cout!=null?saE(cout):'?')+'</td><td style="font-weight:800;color:'+(marge==null?'inherit':marge<0?'var(--red)':'var(--green)')+'">'+(marge!=null?saE(marge):'?')+'</td></tr>';
  });
  var mT=C.cout!=null?T.eur-T.cout:null;
  h+='<tr style="font-weight:900"><td>Total</td><td>'+T.nb+'</td><td>'+saE(T.eur)+'</td><td>'+T.sms+'</td><td>'+(C.cout!=null?saE(T.cout):'?')+'</td><td style="color:'+(mT==null?'inherit':mT<0?'var(--red)':'var(--green)')+'">'+(mT!=null?saE(mT):'?')+'</td></tr></table></div>';
  h+='<div style="font-size:12px;color:var(--text3);margin-top:6px">Encaissé = montant payé par les établissements pour les packs (Stripe). Coût = SMS facturés × '+(C.cout!=null?C.cout.toLocaleString("fr-FR")+' €':'coût unitaire à renseigner dans Réglages')+'. Les 30 SMS inclus chaque mois dans le forfait Pro sont comptés dans le coût mais payés par l\'abonnement, d’où une marge des packs parfois négative. « Environ » : mois antérieurs au comptage exact.</div>';
  el.innerHTML=h;
}
// ===== CRÉDITS BREVO (2026-10-15) =====
// Lecture via le worker GET /api/admin/brevo (admin + 2FA, cache 5 min). Le ratio crédits Brevo / SMS France
// est un RÉGLAGE (app_config.config.brevo_credits_par_sms_fr, 4,5 par défaut), pas une valeur garantie.
function brevoCfg(){
  var c=window._appConfig||{};
  var r=Number(c.brevo_credits_par_sms_fr); if(!(isFinite(r)&&r>0)) r=4.5;
  var s=Number(c.brevo_seuil_sms_fr); if(!(isFinite(s)&&s>=0)) s=200;
  return {ratio:r, seuil:Math.round(s)};
}
async function brevoCharger(forcer){
  var el=document.getElementById("brevoCredits"); if(!el) return;
  if(forcer) el.innerHTML='<span style="color:var(--text3)">Actualisation…</span>';
  var d;
  try{
    var tok=await lxAdminJeton();
    d=await lxDemander("/api/admin/brevo"+(forcer?"?refresh=1":""),{method:"GET",headers:{"Authorization":"Bearer "+tok}},20000);
  }catch(e){ d={error:"Service momentanément indisponible"}; }
  window._brevoDernier=d; brevoRendu();
}
function brevoRendu(){
  var el=document.getElementById("brevoCredits"); if(!el) return;
  var d=window._brevoDernier||{}, C=brevoCfg(), h='';
  var btn='<button class="dp-btn" data-lx-click="brevoCharger(true)">Actualiser</button>';
  if(d.error){
    el.innerHTML='<div style="color:var(--red)">'+saEsc(d.error)+'</div><div style="margin-top:8px">'+btn+'</div>'+brevoFormRatio(C);
    return;
  }
  var nf=function(n){ return (Number(n)||0).toLocaleString("fr-FR"); };
  var credits=d.smsCredits, smsFr=credits!=null?Math.floor(credits/C.ratio):null;
  // Crédits SMS vendus aux établissements = solde total encore dû (salons.sms_credits)
  var vendus=0, nbSal=0; (SALONS||[]).forEach(function(s){ var v=Number(s.smsCredits)||0; if(v>0){ vendus+=v; nbSal++; } });
  var bas=smsFr!=null&&smsFr<C.seuil, manque=smsFr!=null&&smsFr<vendus;
  h+='<div style="display:flex;gap:10px;flex-wrap:wrap;margin:6px 0 10px">';
  h+=saCarte("Crédits SMS Brevo",credits==null?"?":saEsc(nf(credits)),credits==null?"aucun plan « sms » renvoyé par Brevo":"solde du compte Brevo Luxyra");
  h+=saCarte("SMS possibles vers la France",smsFr==null?"?":"environ "+saEsc(nf(smsFr)),"crédits divisés par "+saEsc(C.ratio.toLocaleString("fr-FR"))+" (estimation)",smsFr==null?null:bas?"var(--red)":"var(--green)");
  h+=saCarte("Crédits vendus aux établissements",saEsc(nf(vendus)),lxPl(nbSal,"établissement")+" avec un solde > 0","var(--gold)");
  h+=saCarte("Crédits Brevo disponibles − vendus",smsFr==null?"?":saEsc((smsFr-vendus>=0?"+":"")+nf(smsFr-vendus))+" SMS",manque?"recharge Brevo à prévoir":"couverture suffisante",smsFr==null?null:manque?"var(--red)":"var(--green)");
  h+='</div>';
  if(bas||manque){
    h+='<div style="background:var(--red-bg);border:1px solid var(--red);color:var(--red);padding:8px 10px;margin-bottom:10px;font-weight:700">'
      +(bas?'Moins de '+saEsc(nf(C.seuil))+' SMS France restants chez Brevo. ':'')
      +(manque?'Les établissements détiennent plus de crédits ('+saEsc(nf(vendus))+') que le compte Brevo ne peut en envoyer (environ '+saEsc(nf(smsFr))+'). ':'')
      +'Recharger le compte Brevo.</div>';
  }
  var T={free:"Gratuit",payAsYouGo:"Crédits e-mail à la consommation",subscription:"Abonnement e-mail",reseller:"Revendeur"};
  var ep=d.emailPlans||[];
  h+='<div style="font-size:12px;margin-bottom:6px"><b>Abonnement e-mail :</b> '+(ep.length?ep.map(function(p){
    return saEsc(T[p.type]||p.type)+' : <b>'+(p.credits==null?'?':saEsc(nf(p.credits)))+'</b>'+(p.creditsType?' <span style="color:var(--text3)">('+saEsc({sendLimit:'envois par jour',payAsYouGo:'à la consommation'}[p.creditsType]||p.creditsType)+')</span>':'')+(p.endDate?' <span style="color:var(--text3)">jusqu\'au '+saEsc(saD(p.endDate))+'</span>':'');
  }).join(' · '):'<span style="color:var(--text3)">aucun abonnement e-mail indiqué</span>')+'</div>';
  var a=d.account||{};
  h+='<div style="font-size:12px;color:var(--text3)">Compte Brevo : '+saEsc(a.companyName||"—")+' · '+saEsc(a.email||"—")
    +' · relevé '+(d.fetchedAt?saEsc(new Date(d.fetchedAt).toLocaleString("fr-FR",{day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit",second:"2-digit"})):'?')
    +(d.cached?' (relevé il y a '+saEsc(d.ageSec)+' s)':'')+(d.stale?' <b style="color:var(--orange)">'+saEsc(d.warning||"valeurs anciennes")+'</b>':'')+' &nbsp;'+btn+'</div>';
  h+=brevoFormRatio(C);
  el.innerHTML=h;
}
function brevoFormRatio(C){
  var st='width:110px;padding:6px;border:1px solid var(--border);background:var(--bg3);color:var(--text)';
  return '<div style="display:flex;gap:12px;flex-wrap:wrap;align-items:flex-end;margin-top:12px;padding-top:10px;border-top:1px solid var(--border)">'
    +'<div><label style="font-size:12px;color:var(--text2);display:block;margin-bottom:3px">Crédits Brevo par SMS France</label><input id="brevoRatio" type="number" step="0.01" min="0.01" value="'+saEsc(C.ratio)+'" style="'+st+'"></div>'
    +'<div><label style="font-size:12px;color:var(--text2);display:block;margin-bottom:3px">Alerte sous (SMS France)</label><input id="brevoSeuil" type="number" step="1" min="0" value="'+saEsc(C.seuil)+'" style="'+st+'"></div>'
    +'<button class="dp-btn" data-lx-click="brevoSauverReglages()">Enregistrer</button>'
    +'<div style="font-size:12px;color:var(--orange);flex-basis:100%">Ratio à vérifier dans votre compte Brevo (tarif SMS France en crédits). Le nombre de SMS affiché n\'est qu\'une estimation.</div></div>';
}
async function brevoSauverReglages(){
  var r1=Number(String((document.getElementById("brevoRatio")||{}).value||"").trim().replace(",","."));
  var s1=Number(String((document.getElementById("brevoSeuil")||{}).value||"").trim().replace(",","."));
  if(!(isFinite(r1)&&r1>0&&r1<=100)){ (await lxAlert("Le nombre de crédits par SMS doit être compris entre 0 et 100.")); return; }
  if(!(isFinite(s1)&&s1>=0)){ (await lxAlert("Le seuil d’alerte n’est pas valable.")); return; }
  var patch={brevo_credits_par_sms_fr:r1, brevo_seuil_sms_fr:Math.round(s1)};
  if(!(await lxConfirm("Enregistrer : "+r1.toLocaleString("fr-FR")+" crédits Brevo par SMS France, alerte sous "+patch.brevo_seuil_sms_fr+" SMS ?"))) return;
  // 2026-10-31 (I7) : écriture atomique côté serveur, seules ces clés changent
  var _patch=patch;
  var r=await _sb.rpc("admin_config_maj",{p_cles:_patch,p_auteur:"admin (crédits Brevo)"});
  var merged=Object.assign({},window._appConfig||{},_patch);
  var cur={data:{config:Object.assign({},(r.data&&r.data.avant)||{})}};
  if(r.error){ (await lxAlert(""+r.error.message)); return; }
  window._appConfig=merged; try{ await lxJournal("BREVO_RATIO_SMS",{cible:"app_config",avant:{brevo_credits_par_sms_fr:cur.data.config.brevo_credits_par_sms_fr,brevo_seuil_sms_fr:cur.data.config.brevo_seuil_sms_fr},apres:patch}); }catch(e){}
  brevoRendu();
}
function smsVueSalons(d){
  var C=smsCfg();
  var h='<div class="table-wrap"><div style="overflow-x:auto"><table><tr><th>Établissement</th><th>Solde</th><th>Ce mois</th><th>Sur 30 jours</th><th>Dernier envoi</th><th>En attente</th><th>Mode</th><th>État</th><th></th></tr>';
  (d.salons||[]).forEach(function(s){
    var bas=s.plan==="pro"&&s.credits<C.seuil;
    h+='<tr><td><b>'+saEsc(s.nom)+'</b><div style="font-size:12px;color:var(--text3)">'+saEsc(SA_FORFAIT[s.plan]||s.plan)+' · '+statusB(s.status).replace(/<[^>]+>/g,'').toLowerCase()+'</div></td>';
    h+='<td style="font-weight:800;color:'+(s.credits<=0?'var(--red)':bas?'var(--orange)':'var(--green)')+'">'+saEsc(s.credits)+'</td><td>'+saEsc(s.envoyes_mois)+'</td><td>'+saEsc(s.envoyes_30j)+'</td>';
    h+='<td style="font-size:12px">'+(s.dernier_envoi?lxFmtParis(s.dernier_envoi,true):"—")+'</td>';
    h+='<td>'+(s.en_attente?'<span title="SMS non envoyés faute de crédits" style="color:var(--orange)">'+saEsc(s.en_attente)+'</span>':'0')+'</td><td style="font-size:12px">'+(s.mode==="native"?"téléphone":"Brevo")+'</td>';
    h+='<td>'+(s.bloque?'<span style="color:var(--red);font-weight:700">Bloqué</span>':'<span style="color:var(--green)">Actif</span>')+'</td>';
    h+='<td><div class="td-actions"><button class="dp-btn" data-lx-click="smsAjuster(\''+saJs(s.id)+'\',1)">+ SMS</button><button class="dp-btn" data-lx-click="smsAjuster(\''+saJs(s.id)+'\',-1)">− SMS</button><button class="dp-btn" data-lx-click="smsHistorique(\''+saJs(s.id)+'\')">Historique</button><button class="dp-btn'+(s.bloque?'':' danger')+'" data-lx-click="smsBloquer(\''+saJs(s.id)+'\','+(!s.bloque)+')">'+(s.bloque?'Débloquer':'Bloquer')+'</button></div></td></tr>';
  });
  return h+'</table></div></div><div style="font-size:12px;color:var(--text3);margin-top:8px">« En attente » : rappels non envoyés faute de crédits, ils partent dès la recharge s\'ils sont encore utiles. « Bloqué » : plus aucun SMS payant envoyé pour cet établissement.</div>';
}
async function smsMouvement(id,delta,motif,silencieux){
  var r=await _sb.rpc("admin_sms_ajuster",{p_salon:id,p_delta:delta,p_motif:motif||""});
  if(r.error){ if(!silencieux) (await lxAlert(""+r.error.message)); return null; }
  return r.data;
}
async function smsAjuster(id,signe){
  var n=await lxChoix(signe>0?"Combien de SMS ajouter ?":"Combien de SMS retirer ?",[[10,"10 SMS"],[20,"20 SMS"],[50,"50 SMS"],[100,"100 SMS"],[250,"250 SMS"],["autre","Autre nombre…"]],{titre:"Crédits SMS"}); if(n==="autre") n=parseInt((await lxSaisie("Nombre de SMS :","")),10); if(!(n>0)) return;
  var m=(await lxSaisie("Motif (gardé dans l'historique) :",signe>0?"Geste commercial":"Correction")); if(m===null) return;
  var v=await smsMouvement(id,signe*n,m); if(v!==null){ (await lxAlert("Nouveau solde : "+v+" SMS")); smsCharger(); if(typeof loadData==="function") loadData(); }
}
async function smsBloquer(id,b){
  var m=(await lxSaisie(b?"Bloquer l'envoi de SMS payants pour cet établissement. Motif :":"Débloquer l'envoi. Motif :","")); if(m===null) return;
  var r=await _sb.rpc("admin_sms_bloquer",{p_salon:id,p_bloque:b,p_motif:m}); if(r.error){ (await lxAlert(""+r.error.message)); return; } smsCharger();
}
async function smsHistorique(id,nom){
  if(nom==null){ var _sx=gSalon(id); nom=_sx?_sx.nom:""; }
  var r=await _sb.from("sms_mouvements").select("*").eq("salon_id",id).order("cree_le",{ascending:false}).limit(100);
  if(r.error){ (await lxAlert("L’historique des crédits SMS n’a pas pu être lu. Réessayez dans un instant.")); return; }
  var T={achat_pack:"Achat pack",bonus:"Bonus",ajout_admin:"Ajout manuel",retrait_admin:"Retrait manuel"};
  var L=(r.data||[]).map(function(x){return lxFmtParis(x.cree_le,true)+"  "+(T[x.type]||x.type)+"  "+(x.delta>0?"+":"")+x.delta+" → solde "+(x.solde_apres==null?"?":x.solde_apres)+(x.montant_eur?"  ("+Number(x.montant_eur).toFixed(2)+" €)":"")+(x.motif?"  — "+x.motif:"");});
  (await lxAlert("Historique des crédits SMS — "+nom+"\n\n"+(L.length?L.join("\n"):"Aucun mouvement enregistré (historique tenu depuis le 09/10/2026).")));
}
function smsFormReglages(){
  var c=window._appConfig||{};
  var champs=[["sms_pack_100_eur","Prix pack 100 SMS (€)"],["sms_pack_250_eur","Prix pack 250 SMS (€)"],["sms_pack_500_eur","Prix pack 500 SMS (€)"],["sms_pack_1000_eur","Prix pack 1 000 SMS (€)"],["sms_bonus_first_pay","SMS offerts au premier paiement Pro"],["sms_price_ttc","Prix unitaire de référence (€)"],["sms_cost_brevo_eur","Coût réel Brevo par SMS (€)"],["sms_seuil_alerte","Seuil « solde bas » (SMS)"]];
  var h='<div class="card" style="margin-bottom:14px"><h3>Réglages SMS</h3><div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:10px">';
  champs.forEach(function(f){ var v=c[f[0]]; if(f[0]==="sms_seuil_alerte"&&v==null) v=20; h+='<div><label style="font-size:12px;color:var(--text2);display:block;margin-bottom:3px">'+f[1]+'</label><input id="smsC_'+f[0]+'" type="number" step="0.001" value="'+saEsc(v)+'" style="width:100%"></div>'; });
  h+='</div><button class="tb-btn primary" style="margin-top:12px" data-lx-click="smsSauverReglages()">Enregistrer les réglages</button><div style="font-size:12px;color:var(--text3);margin-top:6px">Les nouveaux prix s\'appliquent immédiatement dans l’application des établissements, sur le site et au paiement.</div></div>';
  return h;
}
async function smsSauverReglages(){
  var keys=["sms_pack_100_eur","sms_pack_250_eur","sms_pack_500_eur","sms_pack_1000_eur","sms_bonus_first_pay","sms_price_ttc","sms_cost_brevo_eur","sms_seuil_alerte"];
  var patch={}, err=null;
  keys.forEach(function(k){ var el=document.getElementById("smsC_"+k); if(!el) return; var v=el.value.trim(); if(v===""){ if(k==="sms_cost_brevo_eur") patch[k]=null; return; } var n=Number(v.replace(",",".")); if(!isFinite(n)||n<0){ err=k; return; } patch[k]=(k==="sms_bonus_first_pay"||k==="sms_seuil_alerte")?Math.round(n):n; });
  if(err){ (await lxAlert("La valeur de « "+lxReglageLib(err)+" » n’est pas valable.")); return; }
  if(!(await lxConfirm("Enregistrer ces réglages SMS ?"))) return;
  // 2026-10-31 (I7) : écriture atomique côté serveur, seules ces clés changent
  var _patch=patch;
  var r=await lxConfigMaj(_patch,"admin (réglages SMS)");
  var merged=Object.assign({},window._appConfig||{},_patch);
  var cur={data:{config:Object.assign({},(r.data&&r.data.avant)||{})}};
  if(r.error){ (await lxAlert(""+r.error.message)); return; }
  window._appConfig=merged; try{ await lxJournal("SMS_REGLAGES",{cible:"app_config",apres:patch}); }catch(e){}
  (await lxAlert("Réglages enregistrés")); render();
}

function rSMSReglages(){
  var cfg = window._appConfig || {};
  // Prix unitaire de RÉFÉRENCE facturé au salon (vente), PAS le coût d'achat.
  var smsPriceSell = Number(cfg.sms_price_ttc != null ? cfg.sms_price_ttc : 0.065);
  // Coût d'achat RÉEL chez Brevo par SMS. Non récupérable automatiquement (dépend du
  // palier Brevo + pays destinataire) → doit être saisi à la main par Alex. null = inconnu.
  var brevoCost = (cfg.sms_cost_brevo_eur != null && cfg.sms_cost_brevo_eur !== '') ? Number(cfg.sms_cost_brevo_eur) : null;
  var bonus = Number(cfg.sms_bonus_first_pay != null ? cfg.sms_bonus_first_pay : 150);
  var pack100Price = Number(cfg.sms_pack_100_eur != null ? cfg.sms_pack_100_eur : 10.99);
  var pack250Price = Number(cfg.sms_pack_250_eur != null ? cfg.sms_pack_250_eur : 23.99);
  var pack500Price = Number(cfg.sms_pack_500_eur != null ? cfg.sms_pack_500_eur : 44.99);
  var pack1000Price = Number(cfg.sms_pack_1000_eur != null ? cfg.sms_pack_1000_eur : 82.99);
  var pack1000On = cfg.sms_pack_1000_enabled === true;
  function fmt3(n){return (n||0).toLocaleString('fr-FR',{minimumFractionDigits:3,maximumFractionDigits:3})+'\u00a0€';}

  var h='<div class="topbar"><h1>Packs SMS <span>Gestion des crédits</span></h1></div>';
  // KPI coût Brevo : vrai chiffre si renseigné, sinon "non renseigné" (jaune) — on n'invente pas.
  var coutKpi = brevoCost!=null
    ? '<div class="kpi-value">'+fmt3(brevoCost)+'</div><div class="kpi-sub">Saisi manuellement (factures Brevo)</div>'
    : '<div class="kpi-value" style="color:var(--orange)">non renseigné</div><div class="kpi-sub">À saisir : Croissance & réglages › Réglages & notifications › Avancé</div>';
  h+='<div class="kpi-row"><div class="kpi"><div class="kpi-label">Coût d\'achat / SMS (Brevo)</div>'+coutKpi+'</div>';
  h+='<div class="kpi"><div class="kpi-label">Prix unitaire facturé</div><div class="kpi-value">'+fmt3(smsPriceSell)+'</div><div class="kpi-sub">Référence hors pack</div></div>';
  h+='<div class="kpi"><div class="kpi-label">'+bonus+' SMS offerts</div><div class="kpi-value" style="color:var(--green)">Premier paiement Pro</div><div class="kpi-sub">Une seule fois, sur un paiement réel</div></div></div>';
  // Taux de charges réels (depuis app_config) pour calculer la marge NETTE.
  var urssaf = Number(cfg.urssaf_services_pct != null ? cfg.urssaf_services_pct : 21.2)/100; // revente SMS = prestation de services
  var cfp = 0.002; // contribution formation pro (prestations BIC)
  var sfp = Number(cfg.stripe_fee_pct != null ? cfg.stripe_fee_pct : 1.5)/100;
  var sff = Number(cfg.stripe_fee_fixed != null ? cfg.stripe_fee_fixed : 0.25);
  var chargeRate = urssaf + cfp; // sur le CA encaissé
  // Net = prix - coût Brevo - frais Stripe - (URSSAF+CFP sur CA)
  function netPack(q,p){ if(brevoCost==null)return null; return p - q*brevoCost - (p*sfp+sff) - p*chargeRate; }

  h+='<div class="card"><h3>Packs disponibles <span style="font-size:12px;color:var(--text3);font-weight:400">marge nette, après Brevo, Stripe et URSSAF à '+lxPct(urssaf*100,1)+'</span></h3>';
  var packsList=[{q:100,p:pack100Price},{q:250,p:pack250Price},{q:500,p:pack500Price},{q:1000,p:pack1000Price,gated:true}];
  packsList.forEach(function(x){
    var net=netPack(x.q,x.p), col, txt;
    if(net==null){ col='var(--orange)'; txt='Marge inconnue : coût Brevo non renseigné'; }
    else{
      var pc=Math.round(net/x.p*100);
      col = net<0 ? 'var(--red)' : (pc<15 ? 'var(--orange)' : 'var(--green)');
      txt = 'Net '+fmtM(net)+' ('+lxPct(pc)+') · coût Brevo '+fmtM(x.q*brevoCost);
    }
    var badge = x.gated ? (pack1000On?' <span class="badge badge-green" style="font-size:12px">actif</span>':' <span style="font-size:12px;color:var(--orange)">désactivé</span>') : '';
    h+='<div class="sf-row"><div><div class="sf-label">'+lxNb(x.q)+' SMS'+badge+'</div><div class="sf-desc" style="color:'+col+'">'+fmtM(x.p)+' · '+txt+'</div></div><div style="font-family:var(--mono);color:var(--gold);font-weight:700">'+fmtM(x.p)+'</div></div>';
  });
  h+='<div style="margin-top:10px;font-size:12px;color:var(--text3)">Marge nette : prix encaissé − coût Brevo − frais Stripe ('+lxPct(sfp*100,2)+' + '+fmtM(sff)+') − charges sociales ('+lxPct(urssaf*100,1)+' URSSAF + 0,2\u00a0% formation). Tarifs et coût Brevo modifiables dans Croissance & réglages, Réglages & notifications, Réglages avancés.</div>';
  h+='<div style="margin-top:14px;padding:12px;border:1px solid var(--border);background:var(--bg3)">';
  h+='<div style="font-size:14px;font-weight:600;margin-bottom:4px">Pack 1 000 SMS : '+(pack1000On?'<span style="color:var(--green)">activé pour les établissements</span>':'<span style="color:var(--orange)">désactivé</span>')+'</div>';
  h+='<div style="font-size:12px;color:var(--text3);margin-bottom:8px">Propose (ou retire) le pack de 1 000 SMS dans l’application des établissements.</div>';
  h+='<button class="tb-btn" data-lx-click="lxToggle1000('+(pack1000On?'false':'true')+')">'+(pack1000On?'Désactiver le Pack 1000':'Activer le Pack 1000')+'</button>';
  h+='</div></div>';

  // === SIMULATEUR DE PRIX ===
  h+='<div class="card"><h3>Simulateur de prix pack</h3>';
  if(brevoCost==null){
    h+='<div style="color:var(--orange);font-size:14px">Renseignez d\'abord le coût d\'achat Brevo (Croissance & réglages › Réglages & notifications › Réglages avancés) pour simuler.</div>';
  }else{
    h+='<div style="font-size:12px;color:var(--text3);margin-bottom:12px">Entre une quantité et une marge nette cible : le prix de vente conseillé se calcule (charges incluses).</div>';
    h+='<div style="display:flex;gap:14px;flex-wrap:wrap;align-items:flex-end">';
    h+='<div><label style="font-size:12px;color:var(--text2);display:block;margin-bottom:3px">Quantité SMS</label><input id="simQ" type="number" value="100" step="10" data-lx-input="lxSmsSimul()" style="width:110px;font-weight:700"></div>';
    h+='<div><label style="font-size:12px;color:var(--text2);display:block;margin-bottom:3px">Marge nette cible (%)</label><input id="simM" type="number" value="30" step="5" data-lx-input="lxSmsSimul()" style="width:110px;font-weight:700"></div>';
    h+='<div style="flex:1;min-width:200px"><div style="font-size:12px;color:var(--text2);margin-bottom:3px">Prix de vente conseillé</div><div id="simOut" style="font-size:20px;font-weight:800;color:var(--gold);font-family:var(--mono)">—</div></div>';
    h+='</div>';
    h+='<div id="simDetail" style="margin-top:12px;font-size:12px;color:var(--text3);line-height:1.7"></div>';
    // Données passées au simulateur (set direct, car un <script> injecté via innerHTML ne s'exécute pas)
    window._smsSim={cost:brevoCost,sfp:sfp,sff:sff,charge:chargeRate};
  }
  h+='</div>';

  h+='<div class="card"><h3>Envoi des SMS</h3><div style="font-size:14px;color:var(--text2);line-height:1.8"><div>Fournisseur : Brevo</div><div>Rappels automatiques : 24 h et 2 h avant le rendez-vous (s’ils sont activés par l’établissement)</div><div>Campagnes : anniversaires, inactifs, promotions</div></div></div>';
  if(brevoCost!=null) setTimeout(function(){ if(typeof lxSmsSimul==='function') lxSmsSimul(); },60);
  return h;
}
// Simulateur de prix pack SMS : prix = (coût Brevo total + frais fixe Stripe) / (1 - stripe% - charges% - marge cible%)
function lxSmsSimul(){
  var s=window._smsSim; if(!s)return;
  var q=Number((document.getElementById('simQ')||{}).value)||0;
  var m=Number((document.getElementById('simM')||{}).value)||0;
  var out=document.getElementById('simOut'), det=document.getElementById('simDetail');
  if(!out)return;
  var denom = 1 - s.sfp - s.charge - m/100;
  if(q<=0 || denom<=0){ out.textContent='—'; if(det)det.innerHTML = denom<=0 ? '<span style="color:var(--red)">Marge cible trop élevée : impossible avec ces charges (maximum environ '+lxPct(Math.floor((1-s.sfp-s.charge)*100))+').</span>' : ''; return; }
  var price = (q*s.cost + s.sff) / denom;
  var brevo=q*s.cost, stripe=price*s.sfp+s.sff, charges=price*s.charge, net=price-brevo-stripe-charges;
  out.textContent = price.toLocaleString('fr-FR',{minimumFractionDigits:2,maximumFractionDigits:2})+'\u00a0€';
  if(det) det.innerHTML='Sur '+q+' SMS à ce prix : coût Brevo '+brevo.toLocaleString('fr-FR',{minimumFractionDigits:2,maximumFractionDigits:2})+'\u00a0€ · Stripe '+stripe.toLocaleString('fr-FR',{minimumFractionDigits:2,maximumFractionDigits:2})+'\u00a0€ · charges '+charges.toLocaleString('fr-FR',{minimumFractionDigits:2,maximumFractionDigits:2})+'\u00a0€ → <strong style="color:var(--green)">net '+net.toLocaleString('fr-FR',{minimumFractionDigits:2,maximumFractionDigits:2})+'\u00a0€</strong>.';
}
// Active/désactive le Pack 1000 côté salon (flag sms_pack_1000_enabled). Fusion pour ne rien écraser.
async function lxToggle1000(on){
  if(on && !(await lxConfirm("Activer le Pack 1 000 SMS pour les établissements ?",{ok:"Activer"}))) return;
  try{
    var r = await _sb.rpc('admin_config_maj',{p_cles:{sms_pack_1000_enabled: !!on}});
    if(r.error){ await lxAlert('Erreur, rien n\'a été modifié : '+r.error.message); return; }
    window._appConfig = Object.assign({}, window._appConfig||{}, {sms_pack_1000_enabled: !!on});
    try{ await lxJournal('TOGGLE_PACK_1000',{cible:'app_config:sms_pack_1000_enabled',avant:(r.data&&r.data.avant)||{},apres:{sms_pack_1000_enabled:!!on}}); }catch(_){}
    toast(on?'Pack 1000 activé.':'Pack 1000 désactivé.');
    if(typeof render==='function') render();
  }catch(e){ await lxAlert('Erreur : '+(e&&e.message||e)); }
}

// ===== PARAMÈTRES =====
function rSettings(){
  var h='<div class="topbar"><h1>Paramètres <span>Configuration Luxyra</span></h1></div><div class="settings-grid">';
  h+='<div class="settings-card"><h3>Plans & tarifs</h3>';
  PLANS.forEach(function(p){h+='<div class="sf-row"><div class="sf-label">'+saEsc(p.nom)+'</div><div style="font-family:var(--mono);font-weight:700;color:var(--gold)">'+saEsc(fmtM(Number(String(p.prix).replace(',','.'))))+' par mois</div></div>';});
  h+='<div style="margin-top:10px;font-size:12px;color:var(--text3)">Les prix se configurent dans Stripe.</div></div>';
  // FIX 2026-05-19 : valeurs depuis app_config (au lieu d'être codées en dur)
  var _cfg = window._appConfig || {};
  var _trialDays = _cfg.trial_days != null ? _cfg.trial_days : 14;
  var _trialCb = _cfg.trial_card_required === true ? '<span style="color:var(--green)">Oui</span>' : '<span style="color:var(--red)">Non</span>';
  var _siret = _cfg.luxyra_siret_editeur || '910 928 464 00023';
  var _forme = _cfg.luxyra_forme_juridique || 'Micro-entrepreneur';
  h+='<div class="settings-card"><h3>Essai gratuit</h3><div class="sf-row"><div class="sf-label">Durée</div><div style="font-weight:700">'+saEsc(_trialDays)+' jours</div></div><div class="sf-row"><div class="sf-label">Carte bancaire demandée</div><div>'+_trialCb+'</div></div></div>';
  h+='<div class="settings-card"><h3>Éditeur</h3><div class="sf-row"><div class="sf-label">Éditeur</div><div>Luxyra ('+saEsc(_forme)+')</div></div><div class="sf-row"><div class="sf-label">SIRET</div><div style="font-family:var(--mono);font-size:12px">'+saEsc(_siret)+'</div></div><div class="sf-row"><div class="sf-label">E-mail du support</div><div>support@luxyra.fr</div></div><div class="sf-row"><div class="sf-label">Version en ligne</div><div id="appVersionLive" style="font-family:var(--mono);font-size:12px;color:var(--text3)">lecture…</div></div></div>';
  // Lit le VRAI dernier commit déployé via l'API GitHub publique (pas une valeur en dur)
  setTimeout(loadAppVersionLive, 100);
  // 2026-10-15 : état RÉEL des notifications (la carte précédente affirmait « Web Push abandonné, ntfy.sh » alors que
  // le push admin fonctionne : send-push / notify_admins vers les appareils de push_subscriptions, 2 enregistrés).
  h+='<div class="settings-card" style="grid-column:1/-1"><h3>Vos notifications</h3>'
    +'<div style="font-size:12px;color:var(--text2);line-height:1.6;margin-bottom:10px">'
    +'Chaque appareil enregistré ci-dessous est prévenu même quand le panneau est fermé : messages au support, inscriptions, paiements, migrations et alertes. Choisissez pour chacun les types reçus. '
    +'Un appareil non enregistré ne reçoit rien.</div>'
    +'<div id="pushDevicesBox" style="font-size:14px;color:var(--text3)">Chargement des appareils…</div>'
    +'<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px"><button class="tb-btn primary" data-lx-click="lxPushEnable()">Activer cet appareil</button><button class="tb-btn" data-lx-click="lxPushTest()">Envoyer une notification de test</button><button class="tb-btn" data-lx-click="lxTestMigrationPush()">Tester la notification de migration</button><button class="tb-btn" data-lx-click="lxPushDisable()">Désactiver cet appareil</button></div>'
    +'</div>';
  // === NEW : Constantes business éditables ===
  // 2026-10-31 (I10) : constantes repliées (« Avancé »), ouvertes d'office en mode avancé
  h+='<details class="settings-card lx-replie" style="grid-column:1/-1"'+(lxModeAvance()?' open':'')+'><summary style="cursor:pointer;min-height:40px;display:flex;align-items:center;gap:8px"><h3 style="margin:0">Réglages avancés</h3><span style="font-size:12px;color:var(--text3)">tarifs, frais Stripe, SMS, seuils, identité de l’éditeur</span></summary>';
  h+='<div id="appConfigEditBox" style="font-size:14px;color:var(--text3);margin-top:10px">Chargement…</div>';
  h+='</details>';
  h+='</div>';
  setTimeout(lxRenderPushDevices,50);
  setTimeout(loadAppConfigEditor,100);
  return h;
}

// Lit le vrai dernier commit déployé via l'API GitHub publique.
// Reflète le code RÉELLEMENT en ligne (GitHub Pages déploie depuis main).
async function loadAppVersionLive(){
  var el = document.getElementById('appVersionLive');
  if(!el) return;
  try {
    var r = await fetch('https://api.github.com/repos/Luxyra-fr/luxyra.fr/commits/main', {
      headers: { 'Accept': 'application/vnd.github+json' },
      signal: AbortSignal.timeout(5000)
    });
    if(!r.ok) throw new Error('HTTP '+r.status);
    var j = await r.json();
    var sha = (j.sha || '').slice(0,9);
    var date = j.commit && j.commit.committer && j.commit.committer.date
      ? lxFmtParis(j.commit.committer.date,true)
      : '?';
    var msg = (j.commit && j.commit.message ? j.commit.message : '').split('\n')[0].slice(0,50);
    el.innerHTML = '<span style="color:var(--text)">'+saEsc(sha)+'</span> · '+saEsc(date)
      + '<div style="font-size:12px;color:var(--text3);margin-top:2px">'+saEsc(msg)+'</div>';
    el.title = 'Dernière version mise en ligne';
  } catch(e){
    // Honnête : si on ne peut pas joindre GitHub, on le dit (pas de fausse version)
    el.innerHTML = '<span style="color:var(--orange)">version non lue</span> <span style="font-size:12px;color:var(--text3)"></span>';
  }
}

// === Édition des constantes globales (singleton app_config) ===
async function loadAppConfigEditor(){ window._lxReglagesModifie=false;
  var box = document.getElementById("appConfigEditBox");
  if(!box) return;
  try{
    var r = await _sb.from("app_config").select("config, updated_at, updated_by").eq("id", 1).maybeSingle();
    if(r.error){ box.innerHTML = '<div style="color:var(--red)">Erreur : '+saEsc(lxPanne(r.error.message))+'</div>'; return; }
    var cfg = Object.assign({},(r.data && r.data.config) || {}, (await lxConfigPriveeLire())||{}); window._appCfgEditeur = cfg; window._appConfig = Object.assign({}, window._appConfig||{}, cfg);
    var updatedAt = r.data && r.data.updated_at ? lxFmtParis(r.data.updated_at,true) : "?";
    var updatedBy = r.data && r.data.updated_by || "?";
    var fields = [
      {section:"Frais Stripe"},
      {key:"stripe_fee_pct", label:"Carte européenne (%)", val:cfg.stripe_fee_pct, step:0.1, hint:"Tarif habituel de Stripe en France : 1,5"},
      {key:"stripe_fee_fixed", label:"Frais fixe par transaction (€)", val:cfg.stripe_fee_fixed, step:0.01, hint:"Tarif habituel : 0,25"},
      {key:"stripe_fee_uk_pct", label:"Carte britannique (%)", val:cfg.stripe_fee_uk_pct, step:0.1},
      {key:"stripe_fee_intl_pct", label:"Carte hors Europe (%)", val:cfg.stripe_fee_intl_pct, step:0.1},
      {key:"stripe_fee_sepa_pct", label:"Prélèvement SEPA (%)", val:cfg.stripe_fee_sepa_pct, step:0.1},
      {key:"stripe_fee_sepa_max", label:"Plafond des frais SEPA (€)", val:cfg.stripe_fee_sepa_max, step:0.5},
      {section:"SMS"},
      {key:"sms_bonus_first_pay", label:"SMS offerts au premier paiement Pro", val:cfg.sms_bonus_first_pay, step:1, hint:"Actuellement : 150"},
      {key:"sms_price_ttc", label:"Prix unitaire SMS facturé (€ TTC)", val:cfg.sms_price_ttc, step:0.001, hint:"Prix de vente de référence, hors pack. Habituel : 0,065"},
      {key:"sms_cost_brevo_eur", label:"Coût d’achat réel d’un SMS chez Brevo (€ TTC)", val:cfg.sms_cost_brevo_eur, step:0.001, hint:"Ce que Brevo vous facture. Exemple : 6 € les 500 SMS, soit 0,012. Sert à calculer la marge des packs."},
      {key:"sms_pack_100_eur", label:"Pack 100 SMS (€ TTC)", val:cfg.sms_pack_100_eur, step:0.01, hint:"Affiché dans l’application et facturé par Stripe"},
      {key:"sms_pack_250_eur", label:"Pack 250 SMS (€ TTC)", val:cfg.sms_pack_250_eur, step:0.01, hint:"Pack intermédiaire, non affiché aux établissements"},
      {key:"sms_pack_500_eur", label:"Pack 500 SMS (€ TTC)", val:cfg.sms_pack_500_eur, step:0.01, hint:"Affiché dans l’application et facturé par Stripe"},
      {key:"sms_pack_1000_eur", label:"Pack 1 000 SMS (€ TTC)", val:cfg.sms_pack_1000_eur, step:0.01, hint:"Visible par les établissements seulement s’il est activé (page SMS, Réglages et packs)."},
      {section:"URSSAF (micro-entrepreneur)"},
      {key:"urssaf_services_pct", label:"Cotisations URSSAF, services (%)", val:cfg.urssaf_services_pct, step:0.1},
      {key:"urssaf_ventes_pct", label:"Cotisations URSSAF, ventes (%)", val:cfg.urssaf_ventes_pct, step:0.1},
      {section:"Seuils micro-entrepreneur"},
      {key:"micro_seuil_ca_services", label:"Plafond de chiffre d’affaires, services (€)", val:cfg.micro_seuil_ca_services, step:100},
      {key:"micro_seuil_ca_ventes", label:"Plafond de chiffre d’affaires, ventes (€)", val:cfg.micro_seuil_ca_ventes, step:100},
      {key:"micro_seuil_tva_services", label:"Franchise de TVA, services (€)", val:cfg.micro_seuil_tva_services, step:100},
      {key:"micro_seuil_tva_ventes", label:"Franchise de TVA, ventes (€)", val:cfg.micro_seuil_tva_ventes, step:100},
      {section:"Tarifs Luxyra (affichage seulement)"},
      {key:"plan_essential_eur", label:"Prix abonnement Essentiel (€ HT par mois)", val:cfg.plan_essential_eur, step:0.01, hint:"Affichage seulement. Pour Stripe, voir la marche à suivre ci-dessous"},
      {key:"plan_pro_eur", label:"Prix abonnement Pro (€ HT par mois)", val:cfg.plan_pro_eur, step:0.01, hint:"Affichage seulement. Pour Stripe, voir la marche à suivre ci-dessous"},
      {key:"plan_pro_founder_eur", label:"Prix Pro Fondateur (€ HT par mois)", val:cfg.plan_pro_founder_eur, step:0.01, hint:"Sert au calcul du revenu mensuel (tableau de bord). Laissé vide : 14,99 €. La facturation reste celle de Stripe"},
      {section:"Identité de l’éditeur"},
      {key:"luxyra_tva_pct", label:"Taux de TVA de Luxyra (%)", val:cfg.luxyra_tva_pct, step:0.5, hint:"0 : franchise de TVA, article 293 B (actuel). 20 : société assujettie. Les factures et l’affichage suivent."},
      {key:"luxyra_forme_juridique", label:"Forme juridique de l’éditeur", val:cfg.luxyra_forme_juridique, type:"text", hint:"Ex. Entreprise individuelle (micro-entrepreneur) — SAS au capital de 1 000 €"},
      {key:"luxyra_siret_editeur", label:"SIRET ou SIREN de l’éditeur", val:cfg.luxyra_siret_editeur, type:"text", hint:"Sans espaces. Exemple : 91092846400023"},
      {key:"luxyra_adresse", label:"Adresse de l'éditeur (factures)", val:cfg.luxyra_adresse, type:"text", hint:"Obligatoire sur les factures. Ex. 12 rue X, 57200 Sarreguemines"},
      {key:"luxyra_tva_intra", label:"N° TVA intracommunautaire", val:cfg.luxyra_tva_intra, type:"text", hint:"Vide en franchise. Ex. FR12345678901 en SAS"},
      {key:"luxyra_capital_social", label:"Capital social", val:cfg.luxyra_capital_social, type:"text", hint:"Vide en EI. Ex. 1 000 € en SAS"}
    ];
    var html = '<div style="font-size:12px;color:var(--text3);margin-bottom:14px">Dernière modification : '+saEsc(updatedAt)+' par '+saEsc(updatedBy)+'</div>';
    fields.forEach(function(f){
      if(f.section){
        html += '<div style="font-size:12px;font-weight:700;color:var(--gold);margin:14px 0 6px;padding-bottom:4px;border-bottom:1px solid var(--gold2)">'+f.section+'</div>';
        return;
      }
      html += '<div style="display:flex;align-items:center;gap:10px;padding:6px 0">';
      html += '<label style="flex:1;font-size:12px;color:var(--text2)">'+f.label;
      if(f.hint) html += '<div style="font-size:12px;color:var(--text3);margin-top:1px">'+f.hint+'</div>';
      html += '</label>';
      if(f.type === "text"){
        var safeVal = saEsc(f.val);
        html += '<input id="ac_'+f.key+'" type="text" value="'+safeVal+'" style="width:240px">';
      } else {
        html += '<input id="ac_'+f.key+'" type="number" step="'+(f.step||0.01)+'" value="'+saEsc(f.val)+'" style="width:120px;text-align:right;font-weight:700">';
      }
      html += '</div>';
    });
    html += '<div style="margin-top:16px;display:flex;gap:8px;align-items:center">';
    html += '<button class="btn gold" data-lx-click="saveAppConfig()">Enregistrer les réglages</button>';
    html += '<button class="btn ghost" data-lx-click="loadAppConfigEditor()">Annuler</button>';
    html += '<div style="margin-left:auto;font-size:12px;color:var(--text3)">Ces changements se voient dans l’application des établissements, sur le site public et dans les exports comptables</div>';
    html += '</div>';

    // === BANDEAU IMPORTANT : changement de prix abonnement ===
    html += '<div style="margin-top:20px;padding:16px;background:var(--red-bg);border:1.5px solid var(--red);">';
    html += '<div style="font-weight:800;color:var(--red);font-size:14px;margin-bottom:8px">Changer le prix d\'un abonnement Luxyra ?</div>';
    html += '<div style="font-size:12px;color:var(--text2);line-height:1.7">';
    html += 'Modifier ici le prix du forfait Essentiel ou Pro change <strong>seulement l’affichage</strong> (page des tarifs, e-mails, factures Luxyra). ';
    html += 'La <strong>facturation Stripe</strong> garde l’ancien prix tant que vous ne l’avez pas changé dans Stripe.';
    html += '<br><br><strong>Pour changer vraiment un prix d’abonnement :</strong>';
    html += '<ol style="margin:8px 0 0 18px;padding:0;line-height:1.6">';
    html += '<li>Ouvrez <a href="https://dashboard.stripe.com/products" target="_blank" rel="noopener noreferrer" class="lx-lien">la page des produits Stripe</a></li>';
    html += '<li>Choisissez le produit (Luxyra Essentiel ou Luxyra Pro)</li>';
    html += '<li>Dans la partie des prix, ajoutez un nouveau prix</li>';
    html += '<li>Copiez l’identifiant du nouveau prix</li>';
    html += '<li>Transmettez cet identifiant à la personne qui gère le site</li>';
    html += '<li>La personne qui gère le site met la modification en ligne</li>';
    html += '<li>Modifiez enfin le prix affiché ici</li>';
    html += '</ol>';
    html += '<div style="margin-top:8px;font-size:12px;color:var(--text3)">Les abonnements en cours gardent leur ancien tarif. Pour les changer, il faut modifier chaque abonnement dans Stripe.</div>';
    html += '</div></div>';
    box.innerHTML = html;
  }catch(e){
    box.innerHTML = '<div style="color:var(--red)">Erreur : '+saEsc(lxPanne(e.message))+'</div>';
  }
}

// n° 80 : nom lisible de chaque réglage (messages et confirmations)
var LX_REGLAGES={stripe_fee_pct:"Frais Stripe, carte européenne (%)",stripe_fee_fixed:"Frais Stripe fixes par transaction (€)",stripe_fee_uk_pct:"Frais Stripe, carte britannique (%)",stripe_fee_intl_pct:"Frais Stripe, carte hors Europe (%)",stripe_fee_sepa_pct:"Frais Stripe, prélèvement SEPA (%)",stripe_fee_sepa_max:"Plafond des frais SEPA (€)",sms_bonus_first_pay:"SMS offerts au premier paiement Pro",sms_price_ttc:"Prix unitaire d’un SMS (€ TTC)",sms_cost_brevo_eur:"Coût réel d’un SMS chez Brevo (€)",sms_pack_100_eur:"Prix du pack de 100 SMS (€)",sms_pack_250_eur:"Prix du pack de 250 SMS (€)",sms_pack_500_eur:"Prix du pack de 500 SMS (€)",sms_pack_1000_eur:"Prix du pack de 1 000 SMS (€)",sms_seuil_alerte:"Seuil « solde bas » (SMS)",urssaf_services_pct:"Taux URSSAF des services (%)",urssaf_ventes_pct:"Taux URSSAF des ventes (%)",micro_seuil_ca_services:"Plafond micro-entreprise, services (€)",micro_seuil_ca_ventes:"Plafond micro-entreprise, ventes (€)",micro_seuil_tva_services:"Seuil de franchise de TVA, services (€)",micro_seuil_tva_ventes:"Seuil de franchise de TVA, ventes (€)",plan_essential_eur:"Prix affiché du forfait Essentiel (€ HT par mois)",plan_pro_eur:"Prix affiché du forfait Pro (€ HT par mois)",plan_pro_founder_eur:"Prix du forfait Pro Fondateur (€ HT par mois)",luxyra_tva_pct:"Taux de TVA de Luxyra (%)",luxyra_forme_juridique:"Forme juridique de l’éditeur",luxyra_siret_editeur:"SIRET ou SIREN de l’éditeur",luxyra_adresse:"Adresse de l’éditeur",luxyra_tva_intra:"N° de TVA intracommunautaire",luxyra_capital_social:"Capital social"};
function lxReglageLib(k){ return LX_REGLAGES[k]||lxChampLib(k); }
async function saveAppConfig(){
  // Champs numériques (validés positifs)
  var numKeys = ["stripe_fee_pct","stripe_fee_fixed","stripe_fee_uk_pct","stripe_fee_intl_pct","stripe_fee_sepa_pct","stripe_fee_sepa_max","sms_bonus_first_pay","sms_price_ttc","sms_cost_brevo_eur","sms_pack_100_eur","sms_pack_250_eur","sms_pack_500_eur","sms_pack_1000_eur","urssaf_services_pct","urssaf_ventes_pct","micro_seuil_ca_services","micro_seuil_ca_ventes","micro_seuil_tva_services","micro_seuil_tva_ventes","plan_essential_eur","plan_pro_eur","plan_pro_founder_eur","luxyra_tva_pct"];
  // Champs texte (forme juridique, SIRET, n° TVA intra, capital social)
  var textKeys = ["luxyra_forme_juridique","luxyra_siret_editeur","luxyra_adresse","luxyra_tva_intra","luxyra_capital_social"];
  // 2026-10-31 (I7) : un champ VIDE = valeur inchangée (on n'envoie que les champs remplis).
  // Écriture ATOMIQUE côté serveur (RPC admin_config_maj : seules ces clés changent, le reste est conservé).
  var newConfig = {}, cur = window._appCfgEditeur || window._appConfig || {};
  for(var i=0;i<numKeys.length;i++){
    var el = document.getElementById("ac_"+numKeys[i]);
    if(!el) continue;
    var raw = String(el.value||"").trim().replace(",",".");
    if(raw==="") continue;
    var v = parseFloat(raw);
    if(isNaN(v)){ await lxAlert("La valeur de « "+lxReglageLib(numKeys[i])+" » n’est pas valable."); el.focus(); return; }
    if(v < 0){ await lxAlert("La valeur de « "+lxReglageLib(numKeys[i])+" » ne peut pas être négative."); el.focus(); return; }
    if(String(cur[numKeys[i]])!==String(v)) newConfig[numKeys[i]] = v;
  }
  for(var j=0;j<textKeys.length;j++){
    var elt = document.getElementById("ac_"+textKeys[j]);
    if(!elt) continue;
    var tv=(elt.value||"").trim();
    if(tv==="" && (cur[textKeys[j]]==null || cur[textKeys[j]]==="")) continue;
    if(tv===""){
      // Vider un champ texte doit être explicite (ex. n° de TVA intra en franchise)
      if(!(await lxConfirm("Le champ « "+lxReglageLib(textKeys[j])+" » est vide.\n\nVoulez-vous vraiment effacer la valeur actuelle (« "+cur[textKeys[j]]+" ») ?\n\n« Annuler » garde la valeur actuelle.",{ok:"Effacer la valeur",danger:true}))) continue;
    }
    if(String(cur[textKeys[j]]==null?"":cur[textKeys[j]])!==tv) newConfig[textKeys[j]] = tv;
  }
  var nb=Object.keys(newConfig).length;
  if(!nb){ window._lxReglagesModifie=false; toast("Aucune modification à enregistrer."); return; }
  if(!(await lxConfirm("Enregistrer "+lxPl(nb,"modification")+" ?\n\n"+Object.keys(newConfig).map(function(k){var f=function(v){ return v==null||v===""?"(vide)":typeof v==="number"?lxNb(v,3):String(v); }; return "• "+lxReglageLib(k)+" : "+f(cur[k])+" devient "+f(newConfig[k]);}).join("\n")+"\n\nElles s'appliquent tout de suite : application des établissements, site public, e-mails, exports comptables.",{ok:"Enregistrer"}))) return;
  try{
    var r = await lxConfigMaj(newConfig);
    if(r.error){ await lxAlert("Enregistrement refusé, rien n'a été modifié : "+r.error.message); return; }
    window._appConfig = Object.assign({}, cur, newConfig); window._lxReglagesModifie=false;
    await lxJournal("EDIT_APP_CONFIG",{cible:"app_config",avant:(r.data&&r.data.avant)||{},apres:newConfig});
    toast("Configuration enregistrée ("+lxPl(nb,"modification")+").");
    loadAppConfigEditor();
  }catch(e){ await lxAlert("Enregistrement impossible, rien n'a été modifié : "+(e&&e.message||e)); }
}

// ===== NF525 (2026-10-15 : UNE seule page, source de vérité = RPC admin_nf525_etat) =====
// Remplace les 3 affichages d'avant (cockpit, monitoring, Finance › NF525 basé sur verify_nf525_status — ce dernier
// est appelé À L'INTÉRIEUR de admin_nf525_etat, ses contrôles RGPD sont repris dans la page RGPD & purges).
function rNF525(){
  var h='<div class="topbar"><h1>NF525 et attestations <span>Conformité de la caisse, global et par établissement</span></h1><div style="display:flex;gap:6px;flex-wrap:wrap"><button class="tb-btn" data-lx-click="lxARCharger(true)">'+lxIc('relire')+'Vérifier</button><button class="tb-btn" data-lx-click="nav(\'qualite\',\'clotures\')">Clôtures Z</button></div></div>';
  h+='<div id="lxNfPage"></div>';
  h+='<div class="card"><h3>Attestations</h3><div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px"><button class="tb-btn" data-lx-click="lxAttEdVoir()">Attestation éditeur signée (volet 1)</button><a class="tb-btn" style="text-decoration:none" href="/nf525-attestation-generale.html" target="_blank" rel="noopener">Attestation publique</a></div><div id="lxAttListe"></div></div>';
  h+='<div class="card"><h3>Export NF525 par établissement</h3><div style="font-size:12px;color:var(--text2);margin-bottom:8px">Fichier JSON (tickets, clôtures, contrôle du chaînage), pour un contrôle fiscal ou l’archivage.</div>'+
    (SALONS||[]).map(function(x){ return '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:6px 0;border-top:1px solid var(--border);font-size:14px"><span>'+saEsc(x.nom)+(x.fermeLe?' <span class="badge badge-red" style="font-size:12px">fermé</span>':'')+'</span><button class="dp-btn" data-lx-click="lxExportNf525(\''+saJs(x.id)+'\')">Exporter</button></div>'; }).join('')+'</div>';
  setTimeout(function(){ lxARCharger(false); lxAttListeCharger(); }, 30);
  return h;
}
// Export NF525 d'un établissement (worker /api/admin/export-nf525, route réservée au propriétaire ou à l'admin 2FA)
async function lxExportNf525(id){
  var s=gSalon(id); if(!s) return;
  if(!(await lxConfirm("Exporter les données de caisse NF525 de « "+s.nom+" » (fichier JSON) ?"))) return;
  // 03/11/2026 (audit E M1) : motif obligatoire, enregistré par le serveur dans le journal admin
  var motif=String((await lxSaisie("Motif de l’export (obligatoire, inscrit au journal) :\nex. « demande de l’établissement — contrôle fiscal »"))||"").trim();
  if(motif.length<5){ (await lxAlert("Motif obligatoire (5 caractères minimum) : export annulé.")); return; }
  try{
    var tok=await lxAdminJeton();
    var r=await fetch("/api/admin/export-nf525",{method:"POST",headers:{"Content-Type":"application/json","Authorization":"Bearer "+tok},body:JSON.stringify({salon_id:id,motif:motif})});
    if(!r.ok){ var j=await r.json().catch(function(){return {};}); (await lxAlert("Export impossible : "+(j.error||("erreur "+r.status)))); return; }
    var blob=await r.blob(); var a=document.createElement("a"); a.href=URL.createObjectURL(blob);
    a.download="luxyra-nf525-"+(s.siret||id)+"-"+lxJourParis()+".json"; a.click();
    // journalisé côté serveur (EXPORT_NF525 avec le motif)
  }catch(e){ (await lxAlert("Export impossible : "+(e&&e.message||e))); }
}

// ============================================================
// NOUVELLES PAGES (2026-10-15, audit docs/admin-audit-1015.md)
// ============================================================
function _lxDt(d,h){ if(!d) return '—'; try{ var x=new Date(d); if(isNaN(x)) return saEsc(d); return h?x.toLocaleString('fr-FR',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'}):x.toLocaleDateString('fr-FR'); }catch(e){ return saEsc(d); } }
function _lxTable(cols, rows, vide){
  if(!rows.length) return '<div style="padding:14px;color:var(--text3);font-size:14px">'+(vide||'Rien à afficher.')+'</div>';
  return '<div style="overflow-x:auto"><table><tr>'+cols.map(function(c){return '<th>'+c+'</th>';}).join('')+'</tr>'+rows.map(function(r){return '<tr>'+r.map(function(c){return '<td>'+c+'</td>';}).join('')+'</tr>';}).join('')+'</table></div>';
}

// --- Stripe : fiche client et abonnement dans le tableau de bord Stripe ---
// 2026-10-31 contre-audit : plus de « portail client » depuis l'admin (il permettait de résilier ou de changer la carte
// de l'établissement) ; la route /api/stripe/portal est refusée à l'admin côté serveur.
function lxStripeLiens(s){
  if(!s||!s.stripeCust) return '';
  var cus=encodeURIComponent(s.stripeCust), sub=s.stripeSub?encodeURIComponent(s.stripeSub):'';
  return '<a class="dp-btn" style="text-decoration:none;font-size:12px" href="https://dashboard.stripe.com/customers/'+cus+'" target="_blank" rel="noopener">Client Stripe</a>'+
    (sub?' <a class="dp-btn" style="text-decoration:none;font-size:12px" href="https://dashboard.stripe.com/subscriptions/'+sub+'" target="_blank" rel="noopener">Abonnement</a>':'')+
    '';
}

// --- Établissements › Fermetures & archives ---
function rFermetures(){
  var L=(SALONS||[]).filter(function(s){return !!s.fermeLe;}).sort(function(a,b){return new Date(b.fermeLe)-new Date(a.fermeLe);});
  var h='<div class="topbar"><h1>Fermetures <span>'+lxPl(L.length,'établissement fermé')+'</span></h1></div>';
  h+='<div class="card" style="font-size:12px;color:var(--text2);line-height:1.6">Un établissement fermé garde sa caisse, ses clôtures, ses signatures et son journal <b>6 ans</b> ; le gérant conserve l\'accès en lecture seule (Mode archives). Suppression automatique ensuite (voir <button type="button" class="lx-lien" data-lx-click="nav(\'qualite\',\'rgpd\')">RGPD & purges</button>).</div>';
  var rows=L.map(function(s){ var fin=new Date(s.fermeLe); fin.setFullYear(fin.getFullYear()+6);
    return ['<button type="button" class="lx-lien nom" data-lx-click="openD(\''+saJs(s.id)+'\')">'+saEsc(s.nom)+'</button><div style="font-size:12px;color:var(--text3)">'+saEsc(s.ville)+'</div>', _lxDt(s.fermeLe), saEsc(s.fermeMotif||'—'), saEsc(s.fermePar||'—'), fin.toLocaleDateString('fr-FR'),
      '<div class="td-actions" style="flex-wrap:wrap"><button class="dp-btn" data-lx-click="openD(\''+saJs(s.id)+'\')">Fiche</button><button class="dp-btn" data-lx-click="asVoirApp(\''+saJs(s.id)+'\')">Archives (lecture seule)</button><button class="dp-btn" data-lx-click="lxExportNf525(\''+saJs(s.id)+'\')">Export NF525</button></div>']; });
  h+='<div class="table-wrap">'+_lxTable(['Établissement','Fermé le','Motif','Par','Conservé jusqu\'au','Archives'],rows,'Aucun établissement fermé.')+'</div>';
  return h;
}

// --- Revenus › Essais & impayés ---
function rEssaisImpayes(){
  var now=Date.now();
  var essais=(SALONS||[]).filter(function(s){return s.status==='trial'&&!s.fermeLe;}).sort(function(a,b){return new Date(a.trialEnd||0)-new Date(b.trialEnd||0);});
  var imp=(SALONS||[]).filter(function(s){return s.status==='past_due'&&!s.fermeLe;});
  var h='<div class="topbar"><h1>Essais & impayés</h1><button class="tb-btn" data-lx-click="nav(\'revenus\',\'stripe\')">Factures impayées dans Stripe</button></div>';
  h+='<div class="card"><h3>Paiements échoués et impayés ('+imp.length+')</h3>'+_lxTable(['Établissement','Forfait','Depuis','Stripe','Actions'],imp.map(function(s){
    return ['<button type="button" class="lx-lien nom" data-lx-click="openD(\''+saJs(s.id)+'\')">'+saEsc(s.nom)+'</button><div style="font-size:12px;color:var(--text3)">'+saEsc(s.email)+'</div>', planB(s.plan), s.pastDueSince?_lxDt(s.pastDueSince):'—', lxStripeLiens(s)||'<span style="color:var(--text3)">pas de client Stripe</span>',
      '<button class="dp-btn" data-lx-click="openD(\''+saJs(s.id)+'\')">Fiche</button>'+(s.email?' <a class="dp-btn" style="font-size:12px;text-decoration:none" title="Écrire un e-mail" aria-label="Écrire un e-mail" href="mailto:'+saEsc(s.email)+'">'+lxIc('mail')+'</a>':'')]; }),'Aucun impayé.')+
    '<div style="font-size:12px;color:var(--text3);margin-top:6px">Relance d\'une facture et détail des échecs : page Stripe (bouton en haut).</div></div>';
  h+='<div class="card"><h3>Essais en cours ('+essais.length+')</h3>'+_lxTable(['Établissement','Fin d\'essai','Reste','Démarrage','Actions'],essais.map(function(s){
    var j=lxJoursRestants(s.trialEnd); var d=asDemarrageScore(s.id);
    return ['<button type="button" class="lx-lien nom" data-lx-click="openD(\''+saJs(s.id)+'\')">'+saEsc(s.nom)+'</button><div style="font-size:12px;color:var(--text3)">'+saEsc(s.ville)+'</div>', _lxDt(s.trialEnd),
      j==null?'—':'<b style="color:'+(j<=3?'var(--red)':(j<=7?'var(--orange)':'var(--text2)'))+'">'+(j>0?lxPl(j,'jour'):'terminé')+'</b>', d==null?'…':d+' sur 7',
      '<div class="td-actions" style="flex-wrap:wrap"><button class="dp-btn" data-lx-click="asAction(\''+saJs(s.id)+'\',\'essai7\')">+7 jours</button><button class="dp-btn" data-lx-click="asAction(\''+saJs(s.id)+'\',\'essai14\')">+14 jours</button><button class="dp-btn" data-lx-click="openD(\''+saJs(s.id)+'\')">Fiche</button>'+(s.stripeCust?lxStripeLiens(s):'')+'</div>']; }),'Aucun essai en cours.')+'</div>';
  if(!window._DEMARRAGE) setTimeout(function(){ asChargerDemarrage().then(function(){ if(window._DEMARRAGE) lxRendreSi('revenus','impayes'); }); },30);
  return h;
}

// --- Revenus › Parrainage ---
var PARR_STATUTS={inscrit:'Inscrit',en_cours:'En cours',en_attente:'En attente (parrain sans abonnement payant)',recompense:'Récompensé',refuse:'Refusé'};
// --- Revenus › Bons cadeaux (lecture seule : encours par établissement) — 2026-10-31 ---
function rBonsCadeaux(){
  setTimeout(lxBonsCharger,20);
  return '<div class="topbar"><h1>Bons cadeaux <span>Consultation seulement : l’encours est une dette de l’établissement envers ses clients</span></h1><button class="tb-btn" data-lx-click="lxBonsCharger()">'+lxIc('relire')+'Actualiser</button></div><div id="bonsZone"><div class="card" style="color:var(--text3)">Chargement…</div></div>';
}
async function lxBonsCharger(){
  var el=document.getElementById('bonsZone'); if(!el) return;
  var r=await _sb.rpc('admin_bons_cadeaux_etat');
  if(r.error){ el.innerHTML='<div class="card" style="color:var(--red)">'+saEsc(lxPanne(r.error.message))+'</div>'; return; }
  var d=r.data||{}, T=d.total_reels||{}, L=d.etablissements||[];
  var h='<div class="kpi-row">'+
    '<div class="kpi"><div class="kpi-label">Bons émis (établissements réels)</div><div class="kpi-value">'+saEsc(T.emis||0)+'</div></div>'+
    '<div class="kpi"><div class="kpi-label">Encours à honorer</div><div class="kpi-value" style="color:var(--gold)">'+fmtM(Number(T.encours)||0)+'</div></div>'+
    '<div class="kpi"><div class="kpi-label">Déjà utilisé</div><div class="kpi-value" style="color:var(--green)">'+fmtM(Number(T.utilise)||0)+'</div></div>'+
    '<div class="kpi"><div class="kpi-label">Expirés avec un reste</div><div class="kpi-value" style="color:'+((T.expires||0)>0?'var(--orange)':'var(--text2)')+'">'+saEsc(T.expires||0)+'</div></div></div>';
  h+='<div class="card"><h3>Par établissement</h3>'+_lxTable(['Établissement','Émis','Valeur émise','Utilisé','Encours','Expirés (reste)','Vendus en ligne'],L.map(function(x){
    var s=gSalon(x.salon_id), nom=s?'<button type="button" class="lx-lien" data-lx-click="openD(\''+saJs(s.id)+'\')">'+saEsc(x.nom||s.nom)+'</button>':saEsc(x.nom||'?');
    return [nom+(x.test?' <span class="badge" style="font-size:12px">test</span>':''), saEsc(x.emis), fmtM(Number(x.valeur_emise)||0), fmtM(Number(x.utilise)||0),
      '<b style="color:var(--gold)">'+fmtM(Number(x.encours)||0)+'</b>', saEsc(x.expires)+(Number(x.restant_expire)>0?' ('+fmtM(Number(x.restant_expire))+')':''), saEsc(x.en_ligne)];
  }),'Aucun bon cadeau émis pour l’instant.')+'<div style="font-size:12px;color:var(--text3);margin-top:6px">Bons payés uniquement (les paiements en ligne non aboutis sont exclus). Rien ne peut être modifié ici : les bons se gèrent dans la caisse de l’établissement.</div></div>';
  el.innerHTML=h;
}
function rParrainage(){
  setTimeout(lxParrCharger,20);
  return '<div class="topbar"><h1>Parrainage <span>Tous les parrainages entre établissements</span></h1></div><div id="parrZone"><div class="card" style="color:var(--text3)">Chargement…</div></div>';
}
async function lxParrCharger(){
  var el=document.getElementById('parrZone'); if(!el) return;
  var r=await saToutLire(function(x,y){ return _sb.from('parrainages').select('*').order('cree_le',{ascending:false}).order('id').range(x,y); }); // lot A F3 : totaux exacts
  if(r.error){ el.innerHTML='<div class="card" style="color:var(--red)">'+saEsc(lxPanne(r.error.message))+'</div>'; return; }
  var L=r.data||[], tot=0, nbR=0, nbA=0;
  L.forEach(function(p){ if(p.statut==='recompense'){ nbR++; tot+=Number(p.montant)||0; } if(p.statut==='en_attente'||p.statut==='en_cours'||p.statut==='inscrit') nbA++; });
  var codes=(SALONS||[]).filter(function(s){return s.codeParr&&!s.fermeLe;}).length;
  var h='<div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:14px">'+saCarte('Parrainages',L.length,'au total')+saCarte('Récompensés',nbR,saE(tot)+' offerts (crédit Stripe)','var(--green)')+saCarte('En cours ou en attente',nbA,'récompense à venir','var(--orange)')+saCarte('Codes actifs',codes,'établissements ouverts avec un code')+'</div>';
  var nom=function(id){ var s=gSalon(id); return s?'<button type="button" class="lx-lien" data-lx-click="openD(\''+saJs(s.id)+'\')">'+saEsc(s.nom)+'</button>':'<span style="color:var(--text3)">'+saEsc(String(id||'?').slice(0,8))+'</span>'; };
  h+='<div class="card">'+_lxTable(['Créé le','Parrain','Filleul','Statut','Récompense','Référence Stripe','Motif'],L.map(function(p){
    var par=gSalon(p.parrain_id), ref=String(p.stripe_ref||'');
    var lien=ref?(par&&par.stripeCust?'<a href="https://dashboard.stripe.com/customers/'+encodeURIComponent(par.stripeCust)+'" target="_blank" rel="noopener" class="lx-lien">'+saEsc(ref)+'</a>':'<span style="font-family:var(--mono);font-size:12px">'+saEsc(ref)+'</span>'):'—';
    return [_lxDt(p.cree_le), nom(p.parrain_id), nom(p.filleul_id), saEsc(PARR_STATUTS[p.statut]||p.statut), p.montant!=null?saE(p.montant)+(p.recompense_le?'<div style="font-size:12px;color:var(--text3)">le '+_lxDt(p.recompense_le)+'</div>':''):'—', lien, saEsc(p.motif||'')]; }),'Aucun parrainage pour l\'instant.')+'</div>';
  el.innerHTML=h;
}

// --- Revenus › Revenus SMS (12 mois : packs vendus face au coût Brevo) ---
function rRevenusSms(){
  setTimeout(async function(){ var el=document.getElementById('smsRevenus'); if(!el) return; var r=await _sb.rpc("admin_sms_stats"); if(r.error){ el.innerHTML='<span style="color:var(--red)">'+saEsc(lxPanne(r.error.message))+'</span>'; return; } smsChargerRevenus(r.data||{}); },20);
  return '<div class="topbar"><h1>Revenus SMS <span>Packs vendus face au coût Brevo</span></h1><button class="tb-btn" data-lx-click="nav(\'diffusion\',\'sms\')">Gestion des SMS</button></div><div class="card"><div id="smsRevenus" style="font-size:14px;color:var(--text2)">Chargement des ventes Stripe…</div></div>';
}

// ============================================================
// REVENUS › DÉCLARATION URSSAF (27/12/2026) — Luxyra seulement ; la page donne le chiffre, elle ne déclare rien.
// Encaissements : /api/admin/stripe op « urssaf » (centimes entiers). Suivi « déclaré le » : base (admin_urssaf_lire / admin_urssaf_marquer).
// ============================================================
// [urssaf:calculs] règles de calcul, sans accès à la page (essayées seules au banc : test_calcul.mjs)
// SEUL endroit où sont écrits les montants officiels (prestations de services). À revérifier chaque début d'année : une année absente
// s'affiche « montant de l'année non renseigné ».
var LX_URSSAF={
  debut:'2026-03-24', // immatriculation de l'entreprise : plafond proratisé cette année-là
  suivi:'2026-11', // premier mois suivi par cette page : les mois d'avant ne sont ni « à déclarer » ni « en retard », seulement à noter si on le souhaite
  verifie_le:'27/12/2026',
  annees:{ 2026:{plafond:83600, tva:37500, tva_tolerance:41250} }
};
var LX_URS_MOIS=['janvier','février','mars','avril','mai','juin','juillet','août','septembre','octobre','novembre','décembre'];
function lxUrsIso(d){ return d.toISOString().slice(0,10); }
function lxUrsMoisPlus(m,n){ var p=m.split('-').map(Number); return lxUrsIso(new Date(Date.UTC(p[0],p[1]-1+n,1))).slice(0,7); }
function lxUrsNom(m,an){ var p=m.split('-'); return LX_URS_MOIS[Number(p[1])-1]+(an?' '+p[0]:''); }
function lxUrsDe(m,an){ var n=lxUrsNom(m,an); return (/^[aeiouéèê]/.test(n)?'d’':'de ')+n; }
function lxUrsJour(iso,court){ var p=String(iso).slice(0,10).split('-'); return p[2]+'/'+p[1]+(court?'':'/'+p[0]); }
// À l'euro le plus proche, 0,50 vers le haut ; une déclaration ne peut pas être négative
function lxUrsArrondi(c){ return Math.max(0,Math.floor((c+50)/100)); }
// Dernier jour du mois suivant, SANS report : l'URSSAF ne reporte pas toujours une échéance tombant un week-end (31/10/2026 maintenu un samedi)
function lxUrsLimite(m){ var p=m.split('-').map(Number); return lxUrsIso(new Date(Date.UTC(p[0],p[1]+1,0))); }
function lxUrsSeuils(a){
  var s=LX_URSSAF.annees[a]; if(!s) return null;
  var duree=(Date.UTC(a+1,0,1)-Date.UTC(a,0,1))/864e5, jours=null, plafond=s.plafond;
  if(Number(LX_URSSAF.debut.slice(0,4))===a){ jours=(Date.UTC(a+1,0,1)-Date.parse(LX_URSSAF.debut+'T00:00:00Z'))/864e5; plafond=Math.round(s.plafond*jours/duree); }
  var pr=function(v){ return jours?Math.round(v*jours/duree):v; }; // l'année de création, les seuils de TVA sont eux aussi ramenés aux jours d'activité
  return {plafond:plafond, plein:s.plafond, jours:jours, duree:duree, tva:pr(s.tva), tolerance:pr(s.tva_tolerance), tva_plein:s.tva};
}
// État d'un mois : en cours, déclaré, à déclarer, en retard (dates AAAA-MM-JJ, heure de Paris)
function lxUrsEtat(m,auj,decl){ if(decl) return 'declare'; if(m>=auj.slice(0,7)) return 'encours'; if(m<LX_URSSAF.suivi) return 'ancien'; return auj>lxUrsLimite(m)?'retard':'adeclarer'; }
// 28/12/2026 (lot 2, n° 7) : additionne les relevés partiels d'une année (mois -> liste de morceaux) : même résultat qu'une lecture en une fois
function lxUrsVide(){ return {abonnements:0,sms:0,autres:0,remboursements:0,litiges:0,total:0,nb:0,detail:[]}; }
function lxUrsReunir(a,cles,parts,releve){
  var d={mode:'live',annee:a,mois:{},incomplet:false,classement_incomplet:false,ecartes:{nb:0,montant:0},attente:{nb:0,montant:0},litiges_ouverts:{},non_reconnus:[],releve_le:releve};
  cles.forEach(function(k){ if(k.slice(0,4)===String(a)) d.mois[k]=lxUrsVide(); });
  Object.keys(parts).forEach(function(k){ parts[k].forEach(function(P){
    if(P.mode!=='live') d.mode=P.mode; if(P.classement_incomplet) d.classement_incomplet=true;
    Object.keys(P.mois).forEach(function(c){ var x=d.mois[c]; if(!x) return; for(var n in x) x[n]=n==='detail'?x.detail.concat(P.mois[c].detail):x[n]+P.mois[c][n]; });
    if(!d.mois[k]) return; // décembre d'avant : lu seulement pour ses prélèvements encaissés en janvier
    ['ecartes','attente'].forEach(function(n){ d[n].nb+=P[n].nb; d[n].montant+=P[n].montant; });
    for(var o in P.litiges_ouverts) d.litiges_ouverts[o]=(d.litiges_ouverts[o]||0)+P.litiges_ouverts[o];
    d.non_reconnus=d.non_reconnus.concat(P.non_reconnus);
  }); });
  Object.keys(d.mois).forEach(function(c){ d.mois[c].detail.sort(function(x,y){ return x.le<y.le?1:x.le>y.le?-1:0; }); });
  d.non_reconnus_nb=d.non_reconnus.length; d.non_reconnus=d.non_reconnus.slice(0,50); return d;
}
// Relevé d'une année : en une demande ; si les encaissements sont trop nombreux, mois par mois, puis par morceaux de mois.
// demander(b) -> réponse ; clos : mémoire des mois qui ne changeront plus ; avance(fait, total)
async function lxUrsReleve(a,forcer,demander,clos,avance){
  var d=await demander({annee:a,actualiser:!!forcer}); if(!d||!d.decouper) return d;
  var liste=d.a_lire, parts={}, n0=1; if(!Array.isArray(liste)) return {error:'Réponse inattendue.'};
  for(var i=0;i<liste.length;i++){
    var m=liste[i]; if(avance) avance(i,liste.length);
    if(clos[m]){ parts[m]=clos[m]; continue; }
    var L=null;
    for(var n=n0;n<=32&&!L;n*=2){
      L=[]; for(var k=0;k<n;k++){
        var p=await demander({annee:a,mois:m,morceau:k,morceaux:n});
        if(p&&p.decouper){ L=null; break; }
        if(!p||p.error||!p.part) return {error:(p&&p.error)||'Réponse inattendue.'};
        if(p.entier){ L=[p.part]; break; } // mois entier déjà gardé ailleurs : il remplace les morceaux déjà lus, il ne s'y ajoute pas
        L.push(p.part);
      }
      if(L) n0=Math.max(1,n/2);
    }
    if(!L) return {error:'Les encaissements '+lxUrsDe(m,true)+' sont trop nombreux pour être lus par cette page. Relevez le total dans votre compte Stripe avant de déclarer.'};
    parts[m]=L; if(L.every(function(P){ return P.clos; })) clos[m]=L;
  }
  return lxUrsReunir(a,liste,parts,new Date().toISOString());
}
// [/urssaf:calculs]

// an : relevés par année {d (données) ou err, t} ; decl : {AAAA-MM: {…}} ou null si non lu
window._URS={an:{},charge:{},clos:{},avance:null,decl:null,declErr:null,declT:0,annee:null,detail:null};
function lxUrsE(c){ return saE(c/100); }
function lxUrsEur(n){ return Number(n).toLocaleString('fr-FR')+' €'; }
function lxUrsPrec(){ return lxUrsMoisPlus(lxMoisParis(),-1); }
function lxUrsPremier(){ return LX_URSSAF.debut.slice(0,7); }
function lxUrsMois(m){ var r=window._URS.an[Number(m.slice(0,4))]; if(!r||!r.d) return null; return r.d.mois[m]||null; }
// Relevé utilisable pour déclarer : lu en entier
function lxUrsSur(m){ var r=window._URS.an[Number(m.slice(0,4))]; return !!(r&&r.d&&!r.d.incomplet&&r.d.mois[m]); }
// Réserve sur le montant d'un mois : un mouvement non classé ce mois-là (ou liste coupée), ou un paiement encore en attente
function lxUrsReserve(m){
  var r=window._URS.an[Number(m.slice(0,4))], d=r&&r.d; if(!d) return '';
  var nr=(d.non_reconnus||[]).filter(function(x){ return !x.mois||x.mois===m; }).length, coupe=Number(d.non_reconnus_nb||0)>(d.non_reconnus||[]).length, att=Number(d.attente&&d.attente.nb||0);
  var T=[]; if(nr||coupe) T.push((nr>1||coupe?'des mouvements n’ont':'un mouvement n’a')+' pas pu être classé'+(nr>1||coupe?'s':'')); if(att) T.push(att>1?att+' paiements sont encore en attente':'un paiement est encore en attente');
  return T.length?'Montant à vérifier : '+T.join(' et ')+'. Comparez avec votre compte Stripe avant de déclarer.':'';
}
function lxUrsLireAnnee(a,forcer){
  var U=window._URS, r=U.an[a];
  if(!forcer&&r&&r.d&&Date.now()-r.t<5*60000) return Promise.resolve();
  if(U.charge[a]) return U.charge[a];
  var demander=function(b){ return saApi(Object.assign({op:'urssaf'},b),40000); };
  U.charge[a]=lxUrsReleve(a,forcer,demander,U.clos,function(i,n){ U.avance=[i,n]; var z=document.getElementById('ursZone'); if(z&&!U.an[a]) z.innerHTML='<div class="card" role="status" style="color:var(--text3)">Lecture des encaissements : '+saNum(i)+' mois sur '+saNum(n)+'…</div>'; }).catch(function(e){ console.warn('[urssaf]',e&&e.message); return {error:'Lecture interrompue. Réessayez dans quelques minutes.'}; }).then(function(d){
    if(!d||d.error||!d.mois) U.an[a]={err:(d&&d.error)||'Réponse inattendue.',t:Date.now()};
    else if(d.mode!=='live') U.an[a]={err:'Stripe est en mode test : ces paiements ne sont pas réels et ne se déclarent pas.',t:Date.now()};
    else U.an[a]={d:d,t:Date.now()};
    U.charge[a]=null;
  });
  return U.charge[a];
}
function lxUrsPoserDecl(L){ var o={}; (L||[]).forEach(function(x){ o[x.mois]=x; }); window._URS.decl=o; window._URS.declErr=null; window._URS.declT=Date.now(); }
async function lxUrsLireDecl(){
  try{ var r=await _sb.rpc('admin_urssaf_lire'); if(r.error) throw new Error(r.error.message); if(!Array.isArray(r.data)) throw new Error('réponse inattendue'); lxUrsPoserDecl(r.data); }
  catch(e){ window._URS.decl=null; window._URS.declErr=lxPanne(String(e&&e.message||e)); }
}
function rUrssaf(){
  setTimeout(function(){ lxUrsCharger(false); },20);
  return '<div class="topbar"><h1>Déclaration URSSAF <span>Micro-entreprise, déclaration mensuelle · Luxyra seulement</span></h1><button type="button" class="tb-btn" data-lx-click="lxUrsCharger(true)">'+lxIc('relire')+'Actualiser</button></div><div id="ursZone"><div class="card" style="color:var(--text3)">Lecture des encaissements…</div></div>';
}
async function lxUrsCharger(forcer){
  var U=window._URS, prec=Number(lxUrsPrec().slice(0,4)), cour=Number(lxMoisParis().slice(0,4)); if(!U.annee) U.annee=cour;
  var el=document.getElementById('ursZone'); if(!el) return;
  if(U.an[U.annee]||U.an[prec]) lxUrsRendu(); // chiffres déjà lus affichés tout de suite
  if(forcer) el.innerHTML='<div class="card" style="color:var(--text3)">Lecture des encaissements…</div>';
  await Promise.all([lxUrsLireDecl(),lxUrsLireAnnee(prec,forcer)].concat(U.annee!==prec?[lxUrsLireAnnee(U.annee,forcer)]:[]));
  lxUrsRendu();
}
function lxUrsAnnee(a){ window._URS.annee=Number(a); window._URS.detail=null; return lxUrsCharger(false); }
function lxUrsErreur(t){ return '<div role="alert" style="border-left:3px solid var(--orange);padding:8px 12px;margin:10px 0;font-size:14px;color:var(--text)">'+t+'</div>'; }
function lxUrsJauge(titre,cumul,max,suite,ou){
  var pct=Math.max(0,cumul)/(max*100)*100, c=pct>=100?'var(--red)':(pct>=80?'var(--orange)':'var(--gold)'), p=pct<10?Math.round(pct*10)/10:Math.floor(pct);
  return '<div style="margin-top:14px"><div style="display:flex;justify-content:space-between;gap:10px;font-size:14px;color:var(--text2)"><span>'+titre+'</span><b style="color:var(--text);white-space:nowrap">'+lxUrsEur(max)+'</b></div>'+
    '<div role="progressbar" aria-label="'+saEsc(titre)+'" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+Math.min(100,Math.floor(pct))+'" style="height:8px;background:var(--bg4);overflow:hidden;margin:6px 0 3px"><i style="display:block;height:100%;width:'+Math.min(100,pct).toFixed(1)+'%;background:'+c+'"></i></div>'+
    '<div style="font-size:12px;color:var(--text2)">'+String(p).replace('.',',')+' % atteint'+(suite?' · '+suite:'')+'</div>'+
    (pct>=80?lxUrsErreur('<b>'+(pct>=100?'Montant dépassé':'Attention, plus de 80 % atteints')+'.</b> Vérifiez votre situation '+(ou||'sur votre espace URSSAF')+'.'):'')+'</div>';
}
function lxUrsCarteMois(){
  var m=lxUrsPrec(), a=Number(m.slice(0,4)), r=window._URS.an[a]||{err:'Relevé non lu.'}, x=lxUrsMois(m), dc=window._URS.decl&&window._URS.decl[m], sur=lxUrsSur(m), lim=lxUrsLimite(m);
  var h='<div class="card" id="ursMois" style="border-color:var(--gold2);margin:0"><div style="font-size:12px;color:var(--text2)">À déclarer pour '+saEsc(lxUrsNom(m,true))+'</div>';
  if(sur) h+='<div id="ursMontant" style="font-size:26px;font-weight:800;color:var(--gold);line-height:1.2;margin:4px 0">'+lxUrsEur(lxUrsArrondi(x.total))+'</div><div style="font-size:14px;color:var(--text2)">'+lxUrsE(x.total)+' encaissés · au plus tard le <b style="color:var(--text)">'+lxUrsJour(lim)+'</b></div>';
  else h+='<div id="ursMontant" style="font-size:26px;font-weight:800;color:var(--text2);margin:6px 0">Montant non calculé</div>'+lxUrsErreur(saEsc(r.err||(r.d&&r.d.incomplet?'Le relevé est incomplet : trop de mouvements à lire en une fois.':'Relevé non lu.'))+' Aucun montant n’est affiché plutôt qu’un montant faux.')+'<div style="font-size:14px;color:var(--text2)">À déclarer au plus tard le <b style="color:var(--text)">'+lxUrsJour(lim)+'</b></div>';
  h+='<div style="font-size:14px;color:var(--text2);margin-top:8px">Case à remplir : <span style="color:var(--text);border:1px dashed var(--gold2);padding:1px 8px;display:inline-block">Prestations de services commerciales ou artisanales (BIC)</span></div>';
  if(sur&&lxUrsReserve(m)) h+='<div id="ursReserve">'+lxUrsErreur(saEsc(lxUrsReserve(m)))+'</div>';
  if(sur&&x.total<0) h+=lxUrsErreur('Les remboursements dépassent les encaissements de '+lxUrsE(-x.total)+'. La saisie ne peut pas être négative : vérifiez la marche à suivre sur votre espace URSSAF.');
  if(dc){ h+='<div id="ursDeclare" style="margin-top:12px;color:var(--green);font-weight:700">Déclaré le '+lxUrsJour(dc.declare_le,true)+' ('+lxUrsEur(dc.montant_arrondi)+')</div>'; if(sur&&dc.montant_arrondi!==lxUrsArrondi(x.total)) h+=lxUrsErreur('Le calcul donne aujourd’hui '+lxUrsEur(lxUrsArrondi(x.total))+', le montant noté est '+lxUrsEur(dc.montant_arrondi)+'. Vérifiez votre déclaration sur votre espace URSSAF.'); }
  if(!window._URS.decl) h+=lxUrsErreur('Le suivi des déclarations n’a pas pu être lu'+(window._URS.declErr?' ('+saEsc(window._URS.declErr)+')':'')+'. Les montants restent justes.');
  h+='<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:14px">'+(sur?'<button type="button" class="tb-btn'+(dc?'':' primary')+'" data-lx-click="lxUrsCopier()">Copier le montant</button>':'')+
    '<a class="tb-btn" style="text-decoration:none" href="https://www.autoentrepreneur.urssaf.fr" target="_blank" rel="noopener">Ouvrir le site de l’URSSAF</a>'+
    (dc?'<button type="button" class="tb-btn" data-lx-click="lxUrsAnnuler(\''+saJs(m)+'\')">Annuler « déclaré »</button>':(sur&&window._URS.decl?'<button type="button" class="tb-btn" data-lx-click="lxUrsDeclarer(\''+saJs(m)+'\')">J’ai déclaré ce mois</button>':''))+'</div>';
  return h+'<div style="font-size:12px;color:var(--text2);margin-top:10px">Cette page ne déclare rien à votre place : elle donne le chiffre, vous le saisissez sur le site de l’URSSAF. Date indicative, vérifiez sur votre espace URSSAF.</div></div>';
}
function lxUrsCarteAnnee(a,L){
  var cumul=L.reduce(function(s,x){ return s+x.total; },0), S=lxUrsSeuils(a), h='<div class="card" id="ursAnnee" style="margin:0"><div style="font-size:12px;color:var(--text2)">Depuis le 1er janvier '+saNum(a)+'</div>'+
    '<div id="ursCumul" style="font-size:26px;font-weight:800;color:var(--gold);margin:4px 0">'+lxUrsE(cumul)+'</div><div style="font-size:14px;color:var(--text2)">encaissés, remboursements déduits</div>';
  if(!S) return h+lxUrsErreur('Plafond de la micro-entreprise et seuil de TVA : montant de l’année non renseigné. À compléter avec les montants officiels.')+'</div>';
  h+=lxUrsJauge('Plafond de la micro-entreprise (prestations de services)',cumul,S.plafond,S.jours?'année de création : '+lxUrsEur(S.plein)+' ramenés à '+S.jours+' jours d’activité sur '+S.duree+' ; plafond plein les années suivantes':'');
  h+=lxUrsJauge('Seuil de la franchise de TVA (prestations de services)',cumul,S.tva,(S.jours?'année de création : '+lxUrsEur(S.tva_plein)+' ramenés à '+S.jours+' jours d’activité ; ':'')+'seuil de tolérance '+lxUrsEur(S.tolerance),'sur impots.gouv.fr');
  return h+'<div style="font-size:12px;color:var(--text2);margin-top:12px">Montants vérifiés le '+saEsc(LX_URSSAF.verifie_le)+', à revérifier chaque début d’année. Luxyra seulement : si vous encaissez autre chose sur le même SIRET, ajoutez-le.</div></div>';
}
// Lignes de l'année, de la plus récente à la plus ancienne ; un mois d'avant l'immatriculation n'apparaît que s'il contient un mouvement
function lxUrsLignes(a){
  var r=window._URS.an[a], auj=lxJourParis(), D=window._URS.decl; if(!r||!r.d) return [];
  return Object.keys(r.d.mois).filter(function(m){ return m>=lxUrsPremier()||r.d.mois[m].nb>0; }).sort().reverse().map(function(m){
    var x=r.d.mois[m]; return {m:m,abo:x.abonnements,sms:x.sms,autres:x.autres,rb:x.remboursements+x.litiges,litiges:x.litiges,total:x.total,arrondi:lxUrsArrondi(x.total),limite:lxUrsLimite(m),nb:x.nb,decl:D&&D[m],etat:D||m>=auj.slice(0,7)?lxUrsEtat(m,auj,D&&D[m]):'inconnu'};
  });
}
function lxUrsEtatTexte(x){ return {encours:'mois en cours',adeclarer:'à déclarer',retard:'en retard',ancien:'avant le suivi',inconnu:'suivi non lu'}[x.etat]||('déclaré le '+lxUrsJour(x.decl.declare_le,true)); }
function lxUrsTotaux(L){ var t={abo:0,sms:0,autres:0,rb:0,total:0,arrondi:0}; L.forEach(function(x){ for(var k in t) t[k]+=x[k]; }); return t; }
function lxUrsTableau(a,L,d){
  var T=lxUrsTotaux(L), au=L.some(function(x){ return x.autres!==0; }), td=function(v,s,l){ return '<td data-l="'+l+'" style="text-align:right;white-space:nowrap;padding-left:8px;padding-right:8px;'+(s||'')+'">'+v+'</td>'; }, th=function(v){ return '<th style="text-align:right;padding-left:8px;padding-right:8px">'+v+'</th>'; };
  var col={encours:'var(--text2)',adeclarer:'var(--orange)',retard:'var(--red)',declare:'var(--green)',ancien:'var(--text2)',inconnu:'var(--text2)'};
  var bt=function(f,t,lien){ return '<button type="button" class="tb-btn" style="white-space:nowrap;font-size:12px;'+(lien?'padding:2px 0;border:none;background:none;color:var(--text2);text-decoration:underline;font-weight:500':'padding:6px 10px')+'" data-lx-click="'+f+'">'+t+'</button>'; };
  // Lot 2, n° 15 : sous 600 px, une carte par mois ; « À déclarer » et « État » en tête, visibles sans faire glisser
  var h='<style>@media(max-width:600px){#ursTable,#ursTable tbody{display:block!important;overflow:visible!important}#ursTable tr:first-child{display:none}#ursTable tr{display:grid;grid-template-columns:1fr 1fr;gap:8px 12px;padding:14px 12px;border:1px solid var(--border);margin-bottom:10px}#ursTable td{display:block;order:3;border:none!important;padding:0!important;text-align:left!important;white-space:normal!important;min-width:0}#ursTable td[data-l]::before{content:attr(data-l);display:block;font-size:12px;font-weight:400;color:var(--text2)}#ursTable td[data-l="Mois"]{order:0;grid-column:1/3;font-weight:700;font-size:16px}#ursTable td[data-l="Mois"]::before,#ursTable td:empty{display:none}#ursTable td[data-l="À déclarer"],#ursTable td[data-l="État"]{order:1;font-size:16px}#ursTable td[data-l="Actions"]{order:4;grid-column:1/3}#ursTable td[data-l="Actions"]::before{display:none}#ursTable td[data-l="Actions"] button{width:100%}}</style><div style="overflow-x:auto"><table id="ursTable"><tr><th>Mois</th>'+th('Abonnements')+th('SMS')+(au?th('Autres'):'')+th('Remboursements')+th('À déclarer')+th('Date limite')+'<th>État</th><th></th></tr>';
  L.forEach(function(x){
    h+='<tr><td data-l="Mois" style="white-space:nowrap">'+saEsc(lxUrsNom(x.m).replace(/^./,function(c){ return c.toUpperCase(); }))+'</td>'+td(lxUrsE(x.abo),'','Abonnements')+td(lxUrsE(x.sms),'','SMS')+(au?td(lxUrsE(x.autres),'','Autres'):'')+td(lxUrsE(x.rb)+(x.litiges?'<div style="font-size:12px;color:var(--orange)">dont litige perdu '+lxUrsE(x.litiges)+'</div>':''),'','Remboursements')+td(d.incomplet?'—':lxUrsEur(x.arrondi),'color:var(--gold);font-weight:700','À déclarer')+td(lxUrsJour(x.limite),'','Date limite')+
      '<td data-l="État" style="white-space:nowrap;color:'+col[x.etat]+'">'+lxUrsEtatTexte(x)+(x.decl&&!d.incomplet&&x.decl.montant_arrondi!==x.arrondi?'<div style="font-size:12px;color:var(--orange)">montant noté : '+lxUrsEur(x.decl.montant_arrondi)+'</div>':'')+
      ((x.etat==='adeclarer'||x.etat==='retard'||x.etat==='ancien')&&!d.incomplet?'<div>'+bt('lxUrsNoter(\''+saJs(x.m)+'\')','Noter la déclaration',1)+'</div>':'')+(x.etat==='declare'?'<div>'+bt('lxUrsAnnuler(\''+saJs(x.m)+'\')','Annuler « déclaré »',1)+'</div>':'')+'</td>'+
      '<td data-l="Actions">'+bt('lxUrsDetail(\''+saJs(x.m)+'\')','Voir les encaissements')+'</td></tr>';
  });
  h+='<tr id="ursTotal" style="font-weight:700"><td data-l="Mois">Total '+saNum(a)+'</td>'+td(lxUrsE(T.abo),'','Abonnements')+td(lxUrsE(T.sms),'','SMS')+(au?td(lxUrsE(T.autres),'','Autres'):'')+td(lxUrsE(T.rb),'','Remboursements')+td(d.incomplet?'—':lxUrsEur(T.arrondi),'color:var(--gold)','À déclarer')+'<td></td><td></td><td></td></tr></table></div>';
  return h;
}
// Tout ce qui n'entre pas dans les colonnes est dit, jamais écarté en silence
function lxUrsAvis(d){
  var h='', lo=Object.keys(d.litiges_ouverts||{}).reduce(function(s,k){ return s+d.litiges_ouverts[k]; },0);
  if(d.incomplet) h+=lxUrsErreur('<b>Relevé incomplet :</b> trop de mouvements à lire en une fois. Les montants de cette année sont partiels, ne les déclarez pas.');
  if(d.classement_incomplet) h+=lxUrsErreur('La répartition entre abonnements, SMS et autres est incomplète. Les totaux restent justes.');
  if(lo) h+=lxUrsErreur('Litige en cours : '+lxUrsE(lo)+' retenus par Stripe, pas encore déduits. Ils le seront si le litige est perdu.');
  var lp=Object.keys(d.mois).filter(function(m){ return d.mois[m].litiges; });
  if(lp.length) h+=lxUrsErreur('Litige perdu : la somme est déduite du mois où Stripe l’a reprise ('+lp.map(function(m){ return lxUrsNom(m); }).join(', ')+'), même si le litige a été perdu plus tard. Si ce mois était déjà déclaré, c’est cette déclaration-là qui est à corriger sur votre espace URSSAF.');
  if(d.attente&&d.attente.nb) h+=lxUrsErreur(lxPl(d.attente.nb,'paiement')+' en attente de confirmation ('+lxUrsE(d.attente.montant)+')');
  if(d.non_reconnus_nb) h+=lxUrsErreur(lxPl(d.non_reconnus_nb,'mouvement Stripe non reconnu','mouvements Stripe non reconnus')+(Number(d.non_reconnus_nb)>=2?', non comptés : ':', non compté : ')+(d.non_reconnus||[]).slice(0,5).map(function(x){ return saEsc((x.mois?lxUrsNom(x.mois):'date inconnue')+', '+x.type+', '+(x.montant==null?'montant illisible':String(x.montant/100).replace('.',',')+' '+x.devise.toUpperCase())+(x.origine_introuvable?' (paiement d’origine introuvable, non déduit)':'')); }).join(' ; ')+'. À vérifier dans Stripe.');
  if(d.ecartes&&d.ecartes.nb) h+='<div style="font-size:12px;color:var(--text2);margin-top:8px">Non comptés : '+lxPl(d.ecartes.nb,'paiement')+' de clients d’établissements ('+lxUrsE(d.ecartes.montant)+'), passés par le compte de Luxyra et reversés aux établissements.</div>';
  return h;
}
var LX_URS_GENRES={abonnement:'Abonnement',sms:'SMS',autre:'Autre encaissement',remboursement:'Remboursement',litige:'Litige perdu'};
function lxUrsDetailHtml(m){
  var x=lxUrsMois(m); if(!x) return '';
  var L=(x.detail||[]).slice().sort(function(a,b){ return a.le<b.le?1:-1; });
  return '<div class="card" id="ursDetail"><div style="display:flex;justify-content:space-between;gap:10px;align-items:center;flex-wrap:wrap"><h3 style="margin:0">Encaissements '+saEsc(lxUrsDe(m,true))+'</h3><button type="button" class="tb-btn" data-lx-click="lxUrsDetail(null)">Fermer</button></div><div style="margin-top:10px">'+
    _lxTable(['Date','Établissement ou client','Nature','Montant',''],L.map(function(o){
      return [_lxDt(o.le,true), saEsc(o.qui||'—'), saEsc((LX_URS_GENRES[o.genre]||o.genre)+(o.sur&&o.sur!=='autre'?' ('+LX_URS_GENRES[o.sur].replace(/^A/,'a')+')':'')+(o.libelle?' : '+o.libelle:'')), '<span style="white-space:nowrap">'+lxUrsE(o.montant)+'</span>',
        o.paiement?'<a href="https://dashboard.stripe.com/payments/'+encodeURIComponent(o.paiement)+'" target="_blank" rel="noopener" style="white-space:nowrap;display:inline-block;padding:6px 0">Voir dans Stripe</a>':'—'];
    }),'Aucun encaissement ce mois-ci. Un mois à 0 € se déclare aussi.')+'</div><div style="font-size:14px;margin-top:10px">Total : <b>'+lxUrsE(x.total)+'</b></div></div>';
}
function lxUrsRendu(){
  var el=document.getElementById('ursZone'); if(!el) return;
  var U=window._URS, a=U.annee, r=U.an[a], cour=Number(lxMoisParis().slice(0,4)), L=lxUrsLignes(a), ans=[];
  for(var y=Number(LX_URSSAF.debut.slice(0,4));y<=cour;y++) ans.push(y);
  var h='<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,340px),1fr));gap:20px;margin-bottom:14px">'+lxUrsCarteMois();
  if(r&&r.d&&!r.d.incomplet) h+=lxUrsCarteAnnee(a,L);
  else h+='<div class="card" id="ursAnnee" style="margin:0"><div style="font-size:12px;color:var(--text2)">Depuis le 1er janvier '+saNum(a)+'</div><div id="ursCumul" style="font-size:20px;font-weight:800;color:var(--text2);margin:6px 0">Cumul non calculé</div>'+lxUrsErreur(saEsc(r&&r.err||(r&&r.d?'Relevé incomplet.':'Relevé non lu.')))+'</div>';
  h+='</div><div class="card"><div style="display:flex;justify-content:space-between;gap:10px;align-items:center;flex-wrap:wrap;margin-bottom:10px"><h3 style="margin:0">Mois par mois, '+saNum(a)+'</h3>'+
    (ans.length>1?'<label style="font-size:14px;color:var(--text2)">Année <select class="dp-actions-select" data-lx-change="lxUrsAnnee(this.value)">'+ans.reverse().map(function(y){ return '<option value="'+y+'"'+(y===a?' selected':'')+'>'+y+'</option>'; }).join('')+'</select></label>':'')+'</div>';
  if(r&&r.d) h+=lxUrsTableau(a,L,r.d)+lxUrsAvis(r.d)+'<div style="margin-top:12px"><button type="button" class="tb-btn" data-lx-click="lxUrsCsv()">Télécharger le relevé (CSV)</button></div>';
  else h+=lxUrsErreur(saEsc(r&&r.err||'Relevé non lu.')+' Aucun montant n’est affiché plutôt qu’un montant faux.')+'<button type="button" class="tb-btn primary" data-lx-click="lxUrsCharger(true)">Réessayer</button>';
  h+='<div style="font-size:12px;color:var(--text2);margin-top:12px;line-height:1.6">Montants encaissés (date du paiement, heure de Paris), avant les frais Stripe, qui ne se déduisent pas. Remboursements déduits au mois du remboursement, litiges perdus au mois où Stripe a repris la somme. Un prélèvement bancaire compte le jour où il est encaissé. Un mois à 0 € se déclare aussi. Dates limites indicatives, vérifiez sur votre espace URSSAF.<br>Luxyra seulement : les paiements des clients des établissements (acomptes, bons cadeaux) ne sont pas comptés. Un règlement reçu hors de Stripe est à ajouter vous-même.'+
    (r&&r.d?'<br>Relevé du '+saEsc(lxFmtParis(r.d.releve_le,true))+'.':'')+'</div></div>';
  if(U.detail) h+=lxUrsDetailHtml(U.detail);
  el.innerHTML=h;
}
function lxUrsDetail(m){ window._URS.detail=m; lxUrsRendu(); var d=document.getElementById(m?'ursDetail':'ursTable'); if(d){ d.setAttribute('tabindex','-1'); d.style.outline='none'; try{ d.focus({preventScroll:true}); }catch(e){} if(m) d.scrollIntoView({block:'nearest'}); } } // clavier : la position suit l'ouverture et la fermeture
function lxUrsCopier(){ var m=lxUrsPrec(); if(lxUrsSur(m)) return lxCopier(lxUrsArrondi(lxUrsMois(m).total)); }
async function lxUrsMarquer(m,declare,le){
  if(window._URS.envoi) return; window._URS.envoi=true;
  try{
    var r=await _sb.rpc('admin_urssaf_marquer',{p_mois:m+'-01',p_declare:declare,p_declare_le:le||null,p_montant_reel_centimes:declare?lxUrsMois(m).total:null});
    if(r.error) throw new Error(r.error.message);
    lxUrsPoserDecl(r.data); toast(declare?'Mois noté comme déclaré.':'Note retirée.','success');
  }catch(e){ await lxAlert('Rien n’a été enregistré : '+(e&&e.message||e)); await lxUrsLireDecl(); }
  finally{ window._URS.envoi=false; }
  lxUrsRendu();
}
async function lxUrsDeclarer(m){
  if(!lxUrsSur(m)) return;
  if(await lxConfirm('Avez-vous saisi '+lxUrsEur(lxUrsArrondi(lxUrsMois(m).total))+' sur le site de l’URSSAF pour '+lxUrsNom(m,true)+' ?\n\nLa date du jour sera enregistrée. Cette page ne déclare rien à votre place.',{titre:'J’ai déclaré ce mois',ok:'Oui, c’est déclaré'})) return lxUrsMarquer(m,true,null);
}
async function lxUrsNoter(m){ // mois plus ancien : la date réelle de la déclaration est demandée
  if(!lxUrsSur(m)) return;
  var v=await lxSaisie('Déclaration '+lxUrsDe(m,true)+' (montant calculé : '+lxUrsEur(lxUrsArrondi(lxUrsMois(m).total))+').\nDate à laquelle vous l’avez faite (JJ/MM/AAAA) :',lxUrsJour(lxJourParis()),{titre:'Noter la déclaration',ok:'Enregistrer'}); if(v===null) return;
  var p=/^\s*(\d{1,2})\/(\d{1,2})\/(\d{4})\s*$/.exec(v), iso=p?p[3]+'-'+('0'+p[2]).slice(-2)+'-'+('0'+p[1]).slice(-2):'', d=new Date(iso+'T12:00:00Z');
  if(!p||isNaN(d)||lxUrsIso(d)!==iso){ await lxAlert('Date non reconnue. Écrivez-la sous la forme 12/11/2026.'); return; }
  return lxUrsMarquer(m,true,iso);
}
async function lxUrsAnnuler(m){ if(await lxConfirm('Retirer la note « déclaré » pour '+lxUrsNom(m,true)+' ?\n\nCela ne change rien sur le site de l’URSSAF.',{titre:'Annuler « déclaré »',ok:'Retirer la note'})) return lxUrsMarquer(m,false,null); }
function lxUrsCsv(){
  var a=window._URS.annee, r=window._URS.an[a]; if(!r||!r.d) return;
  var L=lxUrsLignes(a), T=lxUrsTotaux(L), e=function(c){ return (c/100).toFixed(2).replace('.',','); }, inc=r.d.incomplet;
  var rows=[['Mois','Abonnements','SMS','Autres','Remboursements et litiges perdus','Encaissé net','À déclarer','Date limite','État']]
    .concat(L.map(function(x){ return [lxUrsNom(x.m,true),e(x.abo),e(x.sms),e(x.autres),e(x.rb),e(x.total),inc?'incomplet':x.arrondi,lxUrsJour(x.limite),lxUrsEtatTexte(x)]; }))
    .concat([['Total '+a+(inc?' (relevé incomplet)':''),e(T.abo),e(T.sms),e(T.autres),e(T.rb),e(T.total),inc?'incomplet':T.arrondi,'','']]);
  var blob=new Blob(['\ufeff'+rows.map(function(x){ return x.map(lxCsv).join(';'); }).join('\r\n')],{type:'text/csv;charset=utf-8'});
  var l=document.createElement('a'); l.href=URL.createObjectURL(blob); l.download='luxyra-urssaf-'+a+'.csv'; l.click();
}
// ---- Rappel sur « Aujourd'hui » : lu à part, après l'affichage de la page ; une panne de Stripe n'enlève que le montant
function lxUrsAFaire(){ // mois terminés non notés : les anciens toujours, le mois précédent à partir du 20
  var D=window._URS.decl, auj=lxJourParis(), prec=lxUrsPrec(), L=[]; if(!D) return L;
  for(var m=(LX_URSSAF.suivi>lxUrsPremier()?LX_URSSAF.suivi:lxUrsPremier());m<=prec;m=lxUrsMoisPlus(m,1)) if(!D[m]&&(m<prec||Number(auj.slice(8))>=20)) L.push(m);
  return L;
}
async function lxUrsRappelCharger(relire){
  if(relire||!window._URS.decl||Date.now()-window._URS.declT>5*60000) await lxUrsLireDecl();
  var ans={}; lxUrsAFaire().forEach(function(m){ ans[Number(m.slice(0,4))]=1; });
  if(Object.keys(ans).length){ lxTdbRendu(); await Promise.all(Object.keys(ans).map(function(a){ return lxUrsLireAnnee(Number(a),relire); })); }
  lxTdbRendu();
}
function lxUrsRappels(){ // [{titre, sous}] (texte simple, échappé à l'affichage)
  var U=window._URS, auj=lxJourParis(), prec=lxUrsPrec();
  if(!U.decl) return U.declErr&&Number(auj.slice(8))>=20?[{titre:'Déclaration URSSAF '+lxUrsDe(prec)+' : le suivi n’a pas pu être lu',sous:'À déclarer au plus tard le '+lxUrsJour(lxUrsLimite(prec),true)+' si ce n’est pas déjà fait.'}]:[];
  var L=lxUrsAFaire(), tard=L.filter(function(m){ return auj>lxUrsLimite(m); }), R=[];
  if(tard.length>1) R.push({titre:tard.length+' déclarations URSSAF non notées comme faites',sous:tard.map(function(m){ return lxUrsNom(m); }).join(', ')+'. Date limite dépassée. Si elles sont faites, notez-les.'});
  L.forEach(function(m){
    var t=auj>lxUrsLimite(m); if(t&&tard.length>1) return;
    var r=U.an[Number(m.slice(0,4))], q='Déclaration URSSAF '+lxUrsDe(m)+' : ', j=lxUrsJour(lxUrsLimite(m),true), mt=lxUrsSur(m)?lxUrsEur(lxUrsArrondi(lxUrsMois(m).total))+(lxUrsReserve(m)?' (montant à vérifier)':''):null;
    R.push({titre:t?q+(mt?mt+' à déclarer, ':'')+'date limite dépassée ('+j+').':q+(mt?mt+' ':'')+'à déclarer au plus tard le '+j+'.', sous:(mt?'':(r&&(r.err||r.d)?'Montant non lu chez Stripe pour le moment.':'Lecture du montant…'))+(t?(mt?'':' ')+'Si elle est faite, notez-la.':'')});
  });
  return R;
}

// --- Communication › Statistiques d'envoi (Brevo, worker /api/admin/brevo-emails) ---
function rEmailStats(){
  setTimeout(function(){ lxEmailStatsCharger(false); },20);
  return '<div class="topbar"><h1>Statistiques d’envoi <span>E-mails automatiques envoyés par Brevo</span></h1><button class="tb-btn" data-lx-click="lxEmailStatsCharger(true)">'+lxIc('relire')+'Actualiser</button></div><div id="emStatsZone"><div class="card" style="color:var(--text3)">Chargement…</div></div>';
}
async function lxEmailStatsCharger(forcer){
  var el=document.getElementById('emStatsZone'); if(!el) return;
  var d;
  d=await lxDemander("/api/admin/brevo-emails"+(forcer?"?refresh=1":""),{headers:{"Authorization":"Bearer "+(await lxAdminJeton())}},30000);
  if(d.error){ el.innerHTML='<div class="card" style="color:var(--red)">'+saEsc(d.error)+'<div style="font-size:12px;color:var(--text3);margin-top:6px">Statistiques Brevo momentanément indisponibles. Réessayez avec « Actualiser ».</div></div>'; return; }
  var pct=function(a,b){ return b>0?lxPct(Math.round(a*1000/b)/10,1):'—'; };
  var bloc=function(t,x){ x=x||{}; var rej=(x.rejets_definitifs||0)+(x.rejets_temporaires||0);
    return '<div class="card"><h3>'+t+'</h3><div style="display:flex;gap:10px;flex-wrap:wrap">'+
      saCarte('Envoyés',saEsc(x.envoyes||0))+saCarte('Délivrés',saEsc(x.delivres||0),pct(x.delivres||0,x.envoyes||0)+' des envois','var(--green)')+
      saCarte('Ouvertures uniques',saEsc(x.ouvertures_uniques||0),pct(x.ouvertures_uniques||0,x.delivres||0)+' des délivrés (estimation)')+
      saCarte('Rejets',saEsc(rej),lxPl(x.rejets_definitifs||0,'définitif')+' · '+lxPl(x.rejets_temporaires||0,'temporaire'),rej?'var(--orange)':null)+
      saCarte('Bloqués',saEsc(x.bloques||0),'adresses bloquées par Brevo',x.bloques?'var(--red)':null)+
      saCarte('Spam / invalides',saEsc((x.spam||0)+' / '+(x.invalides||0)),'signalements / adresses invalides',(x.spam||x.invalides)?'var(--red)':null)+
      '</div></div>'; };
  var h=bloc('7 derniers jours',d.j7)+bloc('30 derniers jours',d.j30);
  var inc=d.incidents||[];
  h+='<div class="card"><h3>Derniers incidents, sur 7 jours</h3>'+_lxTable(['Date','Type','Destinataire','Objet','Raison'],inc.map(function(x){ return [_lxDt(x.date,true),saEsc(x.type),saEsc(x.email),saEsc(x.sujet),saEsc(x.raison)]; }),'Aucun rejet ni blocage sur 7 jours.')+'</div>';
  h+='<div style="font-size:12px;color:var(--text3)">Source : Brevo (relevé '+_lxDt(d.fetchedAt,true)+(d.cached?', il y a '+lxNb(d.ageSec)+' s':'')+(d.stale?', <b style="color:var(--orange)">'+saEsc(d.warning||'valeurs anciennes')+'</b>':'')+'). Les ouvertures sont sous-estimées (images bloquées par certaines messageries).</div>';
  el.innerHTML=h;
}

// --- Communication › Désinscriptions (2026-10-17 : page luxyra.fr/s/<code>, motifs ; RPC admin_desinscriptions_stats, is_admin) ---
// Aucune donnée personnelle : salon, canal, motif, texte libre « Autre » (affiché ÉCHAPPÉ via saEsc), date.
function rDesinscriptions(){
  setTimeout(function(){ lxDesinsCharger(window._lxDesinsJours===undefined?30:window._lxDesinsJours); },20);
  return '<div class="topbar"><h1>Désinscriptions <span>Liens « Stop SMS » et « Se désinscrire » : motifs déclarés</span></h1>'+
    '<div style="display:flex;gap:6px;flex-wrap:wrap">'+[[30,'30 jours'],[90,'90 jours'],[0,'Tout']].map(function(x){ return '<button class="tb-btn" data-desj="'+x[0]+'" data-lx-click="lxDesinsCharger('+saNum(x[0])+')">'+x[1]+'</button>'; }).join('')+'</div></div>'+
    '<div id="desZone"><div class="card" style="color:var(--text3)">Chargement…</div></div>';
}
function _lxDesBarres(liste, cle, lib){
  var max=Math.max.apply(null,[1].concat(liste.map(function(x){return Number(x.n)||0;})));
  var tot=liste.reduce(function(a,x){return a+(Number(x.n)||0);},0);
  if(!liste.length) return '<div style="padding:10px 0;color:var(--text3);font-size:14px">Aucune désinscription sur la période.</div>';
  return liste.map(function(x){ var n=Number(x.n)||0, pc=tot?Math.round(n*100/tot):0;
    return '<div style="margin:8px 0"><div style="display:flex;justify-content:space-between;gap:10px;font-size:14px"><span>'+saEsc(lib(x))+'</span><span style="color:var(--text2);white-space:nowrap">'+n+' · '+pc+' %</span></div>'+
      '<div style="height:8px;background:var(--bg4);margin-top:4px;overflow:hidden"><div style="height:100%;width:'+Math.max(2,Math.round(n*100/max))+'%;background:var(--barre);"></div></div></div>'; }).join('');
}
async function lxDesinsCharger(jours){
  window._lxDesinsJours=jours;
  document.querySelectorAll('[data-desj]').forEach(function(b){ var on=Number(b.getAttribute('data-desj'))===Number(jours); b.style.borderColor=on?'var(--gold)':''; b.style.color=on?'var(--gold)':''; });
  var el=document.getElementById('desZone'); if(!el) return;
  var r; try{ r=await _sb.rpc('admin_desinscriptions_stats',{p_jours:jours||null}); }catch(e){ r={error:{message:String(e&&e.message||e)}}; }
  if(r.error){ el.innerHTML='<div class="card" style="color:var(--red)">'+saEsc(lxPanne(r.error.message))+'</div>'; return; }
  var d=r.data||{}, t=d.totaux||{}, per=jours?(jours+' derniers jours'):'depuis le début';
  var canalLib={sms:'SMS publicitaires (opposition du numéro, tous établissements)',email:'E-mails d’offres (fiche de l’établissement)',all:'SMS + e-mails (anciens liens)'};
  var h='<div class="card"><div style="display:flex;gap:10px;flex-wrap:wrap">'+
    saCarte('30 jours',saEsc(t.j30||0))+saCarte('90 jours',saEsc(t.j90||0))+saCarte('Depuis le début',saEsc(t.tout||0))+
    saCarte('Réinscriptions',saEsc(t.annulees||0),'« me réinscrire » ('+per+')',t.annulees?'var(--green)':null)+'</div></div>';
  h+='<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:0 20px">';
  h+='<div class="card"><h3>Par motif <span style="font-weight:400;color:var(--text3);font-size:12px">('+per+')</span></h3>'+_lxDesBarres(d.par_motif||[],'motif',function(x){return x.libelle||x.motif;})+'</div>';
  h+='<div class="card"><h3>Par canal</h3>'+_lxDesBarres(d.par_canal||[],'canal',function(x){return canalLib[x.canal]||x.canal;})+'</div>';
  h+='</div>';
  h+='<div class="card"><h3>Par établissement <span style="font-weight:400;color:var(--text3);font-size:12px">(30 premiers)</span></h3>'+
    _lxTable(['Établissement','Total','SMS','E-mail'],(d.par_salon||[]).map(function(x){ return [saEsc(x.nom),saEsc(x.n),saEsc(x.sms),saEsc(x.email)]; }),'Aucune désinscription sur la période.')+'</div>';
  h+='<div class="card"><h3>Derniers motifs « Autre » <span style="font-weight:400;color:var(--text3);font-size:12px">(50 au plus, texte libre du client)</span></h3>'+
    _lxTable(['Date','Établissement','Canal','Texte'],(d.autres||[]).map(function(x){ return [_lxDt(x.cree_le,true),saEsc(x.salon),saEsc(x.canal==='sms'?'SMS':x.canal==='email'?'E-mail':'SMS + e-mail'),'<span style="white-space:pre-wrap;word-break:break-word">'+saEsc(x.texte)+'</span>']; }),'Aucun motif « Autre » sur la période.')+'</div>';
  h+='<div style="font-size:12px;color:var(--text3)">Comptées : désinscriptions par le lien (page avec motif obligatoire, ou « un clic » des messageries, ou ancien lien sans motif = « Non précisé »), hors réinscriptions. Les réponses STOP aux SMS ne passent pas par la page et ne sont pas comptées ici. Aucune donnée personnelle n’est conservée avec le motif.</div>';
  el.innerHTML=h;
}

// --- Qualité › Sauvegardes & tâches de nuit (GitHub via worker + repli cron.job_run_details) ---
function rSauvegardes(){
  setTimeout(function(){ lxSauvCharger(false); },20);
  return '<div class="topbar"><h1>Sauvegardes & tâches de nuit</h1><button class="tb-btn" data-lx-click="lxSauvCharger(true)">'+lxIc('relire')+'Actualiser</button></div><div id="sauvGh"><div class="card" style="color:var(--text3)">Lecture des sauvegardes…</div></div><div id="sauvCron"><div class="card" style="color:var(--text3)">Lecture des tâches de nuit…</div></div>';
}
// 26/12/2026 : dernier état connu des automatismes GitHub, gardé sur cet appareil. Quand GitHub refuse la lecture (quota, panne),
// le panneau montre le dernier relevé réussi avec sa date au lieu d'un message d'erreur. Un relevé trop vieux pour l'automatisme
// (sauvegarde de nuit : plus de 26 h) n'est pas réutilisé : mieux vaut dire « inconnu » qu'afficher un vieux « OK ».
var LX_GH_MEMO="lx_admin_gh_v1", LX_GH_MAX_H={"sauvegarde-nuit.yml":26,"test-restauration.yml":24*32,"deploy-worker.yml":24*30};
function lxGhDernierConnu(d){
  try{
    if(!d||d.error||!d.connecte||!d.workflows) return d;
    var memo={}; try{ memo=JSON.parse(localStorage.getItem(LX_GH_MEMO)||"{}")||{}; }catch(_e){ memo={}; }
    var change=false;
    d.workflows=d.workflows.map(function(w){
      if(!w.erreur){ if(!w.releve_ancien){ memo[w.fichier]={w:w,releve:d.fetchedAt}; change=true; } return w; }
      var m=memo[w.fichier], max=(LX_GH_MAX_H[w.fichier]||26)*3600000;
      if(m&&m.w&&m.releve&&(Date.now()-new Date(m.releve).getTime())<max) return Object.assign({},m.w,{releve_ancien:m.releve,erreur_lecture:w.erreur});
      return w;
    });
    if(change){ try{ localStorage.setItem(LX_GH_MEMO,JSON.stringify(memo)); }catch(_e){} }
  }catch(_e){}
  return d;
}
// Noms exacts des tâches, repliés : utiles pour les retrouver, jamais imposés à la lecture
function lxNomsTechniques(T){ return T.length?'<details><summary class="lx-mini">Détail technique</summary>'+T.map(function(t){ return '<div class="lx-code">'+saEsc(lxTacheLib(t.nom))+' : '+saEsc(t.nom)+(t.horaire?' · '+saEsc(t.horaire):'')+'</div>'; }).join('')+'</details>':''; }
async function lxSauvCharger(forcer){
  var g=document.getElementById('sauvGh'), c=document.getElementById('sauvCron'); if(!g||!c) return;
  var tok=await lxAdminJeton(), d;
  d=await lxDemander("/api/admin/github-actions"+(forcer?"?refresh=1":""),{headers:{"Authorization":"Bearer "+tok}},20000);
  d=lxGhDernierConnu(d);
  var h='<div class="card"><h3>Automatismes : sauvegarde chiffrée vers Google Drive, essai de restauration, mise en ligne</h3>';
  if(d.error) h+='<div style="color:var(--red)">'+saEsc(d.error)+'</div><div style="font-size:12px;color:var(--text3);margin-top:6px">État momentanément indisponible. Les échecs de sauvegarde vous sont aussi signalés par e-mail.</div>';
  else if(!d.connecte) h+='<div style="color:var(--orange)">État momentanément indisponible. Les échecs de sauvegarde vous sont aussi signalés par e-mail.</div>';
  else {
    (d.workflows||[]).forEach(function(w){
      var col=w.erreur?'var(--orange)':(w.ok?'var(--green)':'var(--red)');
      var t=w.dernier_termine;
      h+='<div style="padding:10px 0;border-top:1px solid var(--border)"><div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><b style="flex:1">'+saEsc(lxPhrase(w.nom).replace(/^Déploiement/,"Mise en ligne").replace(/^Test de restauration/,"Essai de restauration"))+'</b><span style="color:'+col+';font-weight:800">'+(w.erreur?''+saEsc(w.erreur):(w.ok?'Réussie':(w.en_retard?'En retard':'Échec')))+'</span></div>';
      if(!w.erreur) h+='<div style="font-size:12px;color:var(--text2);margin-top:4px">Dernière exécution terminée : '+(t?_lxDt(t.debut,true)+', '+saEsc(lxStatutStripe(t.conclusion||t.statut).toLowerCase())+(/^https:\/\/github\.com\//.test(String(t.lien||''))?' · <a href="'+saEsc(t.lien)+'" class="lx-lien" target="_blank" rel="noopener">voir le détail</a>':''):'aucune')+(w.dernier_succes&&t&&w.dernier_succes.id!==t.id?' · dernier succès : '+_lxDt(w.dernier_succes.debut,true):'')+'</div>';
      if(w.releve_ancien) h+='<div style="font-size:12px;color:var(--orange);margin-top:3px">État relevé le '+_lxDt(w.releve_ancien,true)+'. Le service ne répond pas pour le moment'+(w.erreur_lecture?' ('+saEsc(w.erreur_lecture)+')':'')+'.</div>';
      h+='</div>';
    });
    h+='<div style="font-size:12px;color:var(--text3);margin-top:6px">État relevé le '+_lxDt(d.fetchedAt,true)+'.</div>';
  }
  g.innerHTML=h+'</div>';
  var RC=await Promise.all([_sb.rpc('admin_taches_nuit'),_sb.rpc('admin_taches_autres')]), rc=RC[0]; // lot 2, n° 57 : les autres tâches aussi
  if(rc.error){ c.innerHTML='<div class="card" style="color:var(--red)">Tâches de nuit : '+saEsc(lxPanne(rc.error.message))+'</div>'; return; }
  var n=rc.data||{}, T=n.taches||[];
  c.innerHTML='<div class="card"><h3>Tâches quotidiennes de la base '+(n.ok?'<span style="color:var(--green);font-size:14px">toutes passées</span>':'<span style="color:var(--orange);font-size:14px">à vérifier</span>')+'</h3>'+
    _lxTable(['Tâche','Heure de Paris','Dernière exécution','Statut','Échecs sur 24 heures et 7 jours'],T.map(function(t){
      var ko=(Number(t.echecs_24h)||0)>0||t.manquee;
      return [saEsc(lxTacheLib(t.nom)), saEsc(lxHoraire(t.horaire)), _lxDt(t.derniere,true),
        '<span style="color:'+(ko?'var(--red)':(t.jamais_lancee?'var(--text3)':'var(--green)'))+';font-weight:700">'+(t.manquee?'n’a pas tourné depuis 26 heures':(t.jamais_lancee?'nouvelle, pas encore lancée':saEsc(lxStatutStripe(t.dernier_statut))))+'</span>'+(t.message?'<div style="font-size:12px;color:var(--text3);max-width:320px;word-break:break-word">'+saEsc(t.message)+'</div>':''),
        lxNb(t.echecs_24h)+' et '+lxNb(t.echecs_7j)]; }),'Aucune tâche quotidienne.')+'<div style="font-size:12px;color:var(--text3);margin-top:6px">Historique gardé 7 jours.</div>'+lxNomsTechniques(T)+'</div>'+lxTachesAutres(RC[1]);
}
// 28/12/2026 (lot 2, n° 57) : tâches qui tournent toutes les quelques minutes, chaque heure, chaque semaine, chaque mois ou chaque année
function lxTachesAutres(r){
  if(r.error) return lxErreurLecture('autres tâches automatiques (non quotidiennes)','lxSauvCharger(false)',r.error);
  var T=(r.data&&r.data.taches)||[], ok=!!(r.data&&r.data.ok), O=['minutes','heure','jour','semaine','mois','annee'];
  var ryt=function(t){ return {minutes:Number(t.pas_minutes)>1?'toutes les '+saNum(t.pas_minutes)+' minutes':'chaque minute',heure:'chaque heure',jour:'plusieurs fois par jour',semaine:'chaque semaine',mois:'chaque mois',annee:'chaque année'}[t.rythme]||'—'; };
  var et=function(t){ var st=String(t.dernier_statut||''), ko=Number(t.echecs_24h)>0||t.manquee;
    if(!t.active) return ['Arrêtée','var(--text2)']; if(t.manquee) return ['N’a pas tourné à temps','var(--red)']; if(!t.derniere) return [/^(semaine|mois|annee)$/.test(t.rythme)?'Pas de passage dans les 7 derniers jours':'Pas encore lancée','var(--text2)'];
    return [{succeeded:'Réussie',failed:'Échec',canceled:'Annulée',running:'En cours',starting:'En cours'}[st]||st,ko||st==='failed'?'var(--red)':'var(--green)']; };
  return '<div class="card"><h3>Autres tâches automatiques '+(ok?'<span style="color:var(--green);font-size:14px">aucun échec</span>':'<span style="color:var(--orange);font-size:14px">à vérifier</span>')+'</h3>'+
    _lxTable(['Tâche','Rythme','Dernière exécution','État','Échecs sur 24 heures et 7 jours'],T.slice().sort(function(a,b){ return O.indexOf(a.rythme)-O.indexOf(b.rythme)||(a.nom<b.nom?-1:1); }).map(function(t){ var e=et(t);
      return [saEsc(lxTacheLib(t.nom)),saEsc(ryt(t)),_lxDt(t.derniere,true),'<span style="color:'+e[1]+';font-weight:700">'+saEsc(e[0])+'</span>',lxNb(t.echecs_24h)+' et '+lxNb(t.echecs_7j)]; }),'Aucune autre tâche.')+
    '<div style="font-size:12px;color:var(--text2);margin-top:6px">Une tâche hebdomadaire, mensuelle ou annuelle ne peut pas être contrôlée ici : l’historique est gardé 7 jours.</div></div>';
}

// --- Qualité › RGPD & purges ---
function rRgpd(){
  setTimeout(lxRgpdCharger,20);
  return '<div class="topbar"><h1>RGPD & purges <span>Ce qui sera supprimé, et quand</span></h1><div style="display:flex;gap:6px;flex-wrap:wrap"><button class="tb-btn" data-lx-click="lxRgpdCharger()">'+lxIc('relire')+'Actualiser</button><button class="tb-btn primary" data-lx-click="lxRetentionLancer()">Lancer maintenant le traitement de conservation</button></div></div><div id="rgpdZone"><div class="card" style="color:var(--text3)">Chargement…</div></div><div id="rgpdChecks"></div>';
}
async function lxRgpdCharger(){
  var el=document.getElementById('rgpdZone'); if(!el) return;
  var r=await _sb.rpc('admin_rgpd_etat');
  if(r.error){ el.innerHTML='<div class="card" style="color:var(--red)">'+saEsc(lxPanne(r.error.message))+'<div style="font-size:12px;color:var(--text3);margin-top:6px">Page momentanément indisponible.</div></div>'; }
  else {
    var d=r.data||{}, h='';
    var lienSal=function(x){ var s=gSalon(x.id); return s?'<button type="button" class="lx-lien" data-lx-click="openD(\''+saJs(s.id)+'\')">'+saEsc(x.nom)+'</button>':saEsc(x.nom||'?'); };
    h+='<div class="card"><h3>Suppressions prévues 60 jours après la fin du service <span style="font-size:12px;color:var(--text3);font-weight:400">fiches clients, photos, rendez-vous et réservations en ligne ; la caisse reste 6 ans</span></h3>'+
      _lxTable(['Établissement','Statut','Fin du service','Préavis (53e jour)','Purge prévue'],(d.j60||[]).map(function(x){ return [lienSal(x),statusB(x.statut),_lxDt(x.fin_service),x.preavis_le?'envoyé le '+_lxDt(x.preavis_le):'prévu le '+_lxDt(x.preavis_prevu),'<b>'+_lxDt(x.purge_prevue)+'</b>']; }),'Aucune suppression prévue.')+
      ((d.j60_faites||[]).length?'<div style="font-size:12px;color:var(--text2);margin-top:8px">Déjà purgés : '+(d.j60_faites||[]).map(function(x){return saEsc(x.nom)+' ('+_lxDt(x.purge_le)+')';}).join(' · ')+'</div>':'')+'</div>';
    h+='<div class="card"><h3>Suppressions définitives à 6 ans <span style="font-size:12px;color:var(--text3);font-weight:400">6 ans après la dernière opération de caisse ou la fin du service ; préavis 30 jours avant</span></h3>'+
      _lxTable(['Établissement','Fermé ou résilié le','Préavis','Suppression prévue','Avant la suppression'],(d.six_ans||[]).map(function(x){ return [lienSal(x),_lxDt(x.ferme_le||x.resilie_le),x.preavis_le?'envoyé le '+_lxDt(x.preavis_le):'prévu le '+_lxDt(x.preavis_prevu),'<b>'+_lxDt(x.suppression_prevue)+'</b>','<button class="dp-btn" data-lx-click="lxExportNf525(\''+saJs(x.id)+'\')">Export NF525</button> <button class="dp-btn" data-lx-click="asVoirApp(\''+saJs(x.id)+'\')">Archives</button>']; }),'Aucun établissement résilié.')+
      ((d.six_ans_faites||[]).length?'<div style="font-size:12px;font-weight:700;margin-top:10px">Historique des suppressions</div>'+_lxTable(['Établissement','Fin du service','Fin de conservation','Supprimé le','Lignes'],(d.six_ans_faites||[]).map(function(x){return [saEsc(x.nom),_lxDt(x.fin_service),_lxDt(x.fin_conservation),_lxDt(x.supprime_le),saEsc(x.lignes)];})):'')+'</div>';
    h+='<div class="card"><h3>Comptes clients inactifs <span style="font-size:12px;color:var(--text3);font-weight:400">3 ans sans activité ; préavis 30 jours ; une connexion annule tout · '+lxPl(d.nb_comptes_clients||0,'compte')+' au total</span></h3>'+
      _lxTable(['Client','E-mail (masqué)','Dernière activité','Préavis','Suppression prévue'],(d.clients||[]).map(function(x){ return [saEsc(x.prenom||'—'),saEsc(x.email||''),_lxDt(x.derniere_activite),x.preavis_le?'envoyé le '+_lxDt(x.preavis_le):'—','<b>'+_lxDt(x.suppression_prevue)+'</b>']; }),'Aucun compte client en fin de conservation dans les 90 jours.')+'</div>';
    h+='<div class="card" style="font-size:12px;color:var(--text2);line-height:1.6"><b>Traitement automatique</b> : chaque nuit, '+lxHoraire('0 3 * * *').replace('chaque nuit ','')+' (heure de Paris) : préavis, puis suppressions dues. Le bouton « Lancer maintenant » exécute exactement le même traitement (rien n\'est forcé : seuls les cas dont le délai et le préavis sont écoulés sont traités). <b>Export des données d\'un client</b> : fiche client dans l\'application de l\'établissement (« Exporter les données »). <b>Export de la caisse d\'un établissement</b> : bouton « Export NF525 » ci-dessus ou page NF525.</div>';
    el.innerHTML=h;
  }
  // 29/12/2026 : explications dans nos mots (le texte technique renvoyé par la base reste en infobulle, et s'affiche si un contrôle échoue)
  var LX_RGPD_DIT={rgpd_delete:"L’effacement des données d’un client est en place et contrôlé automatiquement.",portabilite:"L’export des données d’un client est en place et contrôlé automatiquement.",consentement_marketing:"Les cases d’accord aux SMS et aux e-mails ne sont jamais cochées d’avance, sur la page de réservation comme dans le compte client. Point vérifié à la main.",hebergement_ue:"Les données sont hébergées en France (Paris). Point vérifié à la main.",notification_violation:"Engagement de l’article 7.5 du contrat : l’établissement est prévenu sous 24 heures, la CNIL sous 72 heures. Point vérifié à la main."};
  // Contrôles RGPD (anciennement en bas de Finance › NF525)
  var ck=document.getElementById('rgpdChecks'); if(!ck) return;
  var v=await _sb.rpc('verify_nf525_status');
  if(v.error){ ck.innerHTML=''; return; }
  var rg=(v.data||{}).rgpd||{};
  var bdg=function(ok){ return ok===true?'<span style="color:var(--green);font-weight:800">✓</span>':(ok===false?'<span style="color:var(--red);font-weight:800">✕</span>':'<span style="color:var(--orange);font-weight:700">Manuel</span>'); };
  ck.innerHTML='<div class="card"><h3>Contrôles RGPD</h3>'+[['rgpd_delete','Droit à l\'effacement (art. 17)'],['portabilite','Droit à la portabilité (art. 20)'],['consentement_marketing','Accord préalable aux messages publicitaires (art. 7)'],['hebergement_ue','Hébergement Union européenne'],['notification_violation','Signalement d’une fuite de données à la CNIL sous 72 heures (art. 33)']].map(function(it){ var x=rg[it[0]]||{}; return '<div style="padding:6px 0;border-top:1px solid var(--border);font-size:14px">'+bdg(x.ok)+' <b>'+it[1]+'</b><div style="font-size:12px;color:var(--text3)" title="'+saEsc(x.detail||'')+'">'+saEsc((x.ok===false?null:LX_RGPD_DIT[it[0]])||lxPhrase(x.detail||''))+'</div></div>'; }).join('')+'</div>';
}
async function lxRetentionLancer(){
  if(!(await lxConfirm("Lancer maintenant le traitement de conservation ?\n\nMême traitement que la nuit :\n• préavis e-mail aux établissements et clients concernés\n• suppression des données des établissements partis depuis 60 jours, préavis écoulé\n• suppression définitive des établissements arrivés à 6 ans (préavis de 30 jours écoulé)\n• suppression des comptes clients inactifs depuis 3 ans (préavis écoulé)\n\nSeuls les cas déjà dus sont traités. Les suppressions sont irréversibles."))) return;
  var w=(await lxSaisie("Pour confirmer, tapez PURGER :")); if(w!=="PURGER"){ (await lxAlert("Annulé.")); return; }
  try{
    var tok=await lxAdminJeton();
    var r=await fetch("/api/admin/retention-purge",{method:"POST",headers:{"Content-Type":"application/json","Authorization":"Bearer "+tok},body:"{}"});
    var j=await r.json().catch(function(){return {};});
    if(!r.ok){ (await lxAlert(""+(j.error||("erreur "+r.status)))); return; }
    (await lxAlert("Traitement terminé.\n\nPréavis 6 ans envoyés : "+(j.warned||0)+"\nÉtablissements supprimés (6 ans) : "+(j.purged||0)+"\nDevis > 10 ans purgés : "+(j.devisPurged||0)+"\nErreurs : "+(j.errors||0)+"\n\n(Les suppressions à 60 jours et celles des comptes clients sont notées au journal et vous sont notifiées.)"));
    lxRgpdCharger();
  }catch(e){ (await lxAlert(""+(e&&e.message||e))); }
}

// --- Qualité › Journal admin (admin_log : qui, quoi, cible, avant / après) ---
window._JF=window._JF||{jours:'30',action:'',salon:'',q:'',auto:'1'};
function rJournal(){
  setTimeout(lxJournalCharger,20);
  var F=window._JF, st='font-size:14px';
  var h='<div class="topbar"><h1>Journal des actions <span>Toutes les actions faites depuis le panneau</span></h1><button class="tb-btn" data-lx-click="lxJournalCharger()">'+lxIc('relire')+'Actualiser</button></div>';
  h+='<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px">'+
    '<select style="'+st+'" data-lx-change="lxJF(\'jours\',this.value)">'+[['1','24 h'],['7','7 jours'],['30','30 jours'],['90','90 jours'],['365','1 an']].map(function(o){return '<option value="'+o[0]+'"'+(F.jours===o[0]?' selected':'')+'>'+o[1]+'</option>';}).join('')+'</select>'+
    '<select style="'+st+'" data-lx-change="lxJF(\'salon\',this.value)"><option value="">Tous les établissements</option>'+(SALONS||[]).map(function(x){return '<option value="'+saEsc(x.id)+'"'+(F.salon===x.id?' selected':'')+'>'+saEsc(x.nom)+'</option>';}).join('')+'</select>'+
    '<input style="'+st+';min-width:160px" placeholder="Code de l’action" value="'+saEsc(F.action)+'" data-lx-change="lxJF(\'action\',this.value)">'+
    '<input style="'+st+';flex:1;min-width:160px" placeholder="Texte (détails, cible, auteur, avant et après)" value="'+saEsc(F.q)+'" data-lx-change="lxJF(\'q\',this.value)">'+
    '<label style="min-height:44px;font-size:12px;display:flex;gap:4px;align-items:center"><input type="checkbox"'+(F.auto==='1'?' checked':'')+' data-lx-change="lxJF(\'auto\',this.checked)"> Traces automatiques</label></div>';
  return h+'<div id="journalZone"><div class="card" style="color:var(--text3)">Chargement…</div></div>';
}
// Codes du journal -> phrase lisible (n° 37). Le code enregistré ne change pas ; un code inconnu est affiché en mots.
var LX_ACTIONS_LIB={SALON_SUPPRIME_SANS_VENTE_REELLE:"Établissement supprimé (aucune vente réelle)",CREATE_SALON:"Établissement créé",VUE_SALON:"Application de l’établissement consultée",DOCS_LOCKED:"Documents verrouillés",CLIENTS_REACTIVES:"Clients réactivés",CONSULTATION_EMAIL_CLIENT:"Adresse e-mail d’un client consultée",DONNEES_DEMO:"Données de démonstration",EMAIL_RELANCE_PERSONNELLE:"E-mail de relance personnelle envoyé",ESSAI_PROLONGE:"Essai prolongé",RGPD_PIECE_IDENTITE_SUPPRIMEE:"Pièce d’identité supprimée (RGPD)",SMS_STOP_START:"Désinscription SMS modifiée",STRIPE_CHARGES_DIRECTES_ON:"Paiements directs sur le compte Stripe des établissements activés",STRIPE_PORTAIL_OUVERT:"Espace de facturation Stripe ouvert",SUPPORT_NONLU_NETTOYAGE:"Compteurs de messages non lus remis à jour",ETAB_DESINSCRIT_COMMERCIAL:"Établissement désinscrit des messages commerciaux",A_REPARER_TRAITE:"Point à réparer traité",BREVO_RATIO_SMS:"Réglage des crédits Brevo modifié",CLAUDE_ANNULEE:"Demande à Claude annulée",CLAUDE_DEMANDE:"Demande à Claude envoyée",CLAUDE_ACCORD:"Demande à Claude acceptée",CLAUDE_REFUS:"Demande à Claude refusée",CONDITIONS_PARTICULIERES:"Conditions particulières modifiées",DECONNEXION_TOUS_APPAREILS:"Tous les appareils déconnectés",DEMANDE_ESSAI_STATUT:"Demande d’essai mise à jour",DEMANDE_ESSAI_SUPPRIMEE:"Demande d’essai supprimée",EDIT_APP_CONFIG:"Réglages modifiés",EDIT_LEGAL:"Informations légales modifiées",EMAIL_GROUPE:"E-mail groupé envoyé",EMAIL_GROUPE_DEBUT:"E-mail groupé commencé",EMAIL_MODELE_AJOUTE:"Modèle d’e-mail ajouté",EMAIL_MODELE_MODIFIE:"Modèle d’e-mail modifié",EMAIL_MODELE_SUPPRIME:"Modèle d’e-mail supprimé",ERREUR_IGNOREE:"Erreur ignorée",ERREUR_RESOLUE:"Erreur résolue",EXPORT_CSV_ETABLISSEMENTS:"Liste des établissements exportée",LIEN_INSCRIPTION:"Lien d’inscription préparé",MIGRATION_STATUT:"Migration mise à jour",MIGRATION_SUPPRIMEE:"Demande de migration supprimée",OUVERTURE_JUSTIFICATIF:"Justificatif consulté",POSTGREST_RECHARGE:"Structure de la base relue",PUSH_APPAREIL_AJOUTE:"Appareil ajouté aux notifications",PUSH_APPAREIL_REPARE:"Appareil réinscrit aux notifications",PUSH_APPAREIL_RETIRE:"Appareil retiré des notifications",SIRET_APPLIQUE:"SIRET appliqué",SMS_REGLAGES:"Réglages SMS modifiés",SUPPORT_CONVERSATION_MAJ:"Conversation mise à jour",SUPPORT_NOTE:"Note interne ajoutée",SUPPORT_REPONSE:"Réponse envoyée au support",TOGGLE_PACK_1000:"Pack de 1 000 SMS activé ou désactivé",TRIAL_EXTEND:"Essai prolongé",RELANCE_ATTESTATION_ON:"Rappel d’attestation activé",RELANCE_ATTESTATION_OFF:"Rappel d’attestation coupé",RELANCES_ESSAI_ON:"Relances d’essai activées",RELANCES_ESSAI_OFF:"Relances d’essai coupées",PLAN_OFFERT:"Forfait offert",PLAN_OFFERT_RETIRE:"Forfait offert retiré",CONNEXION_ADMIN:"Connexion au panneau",OFFER_MONTHS:"Mois offerts",RETENTION_MANUELLE:"Traitement de conservation lancé",RGPD_UNSUBSCRIBE:"Désinscription enregistrée",STRIPE_ANNULATION_FIN_PERIODE:"Résiliation programmée",STRIPE_EXPORT_FACTURES:"Factures exportées",STRIPE_FACTURATION_REMISE_COMME_AVANT:"Prélèvement remis comme avant",STRIPE_FACTURATION_REPRISE:"Prélèvement repris",STRIPE_FACTURATION_SUSPENDUE:"Prélèvement en pause",STRIPE_FACTURE_ANNULEE:"Facture annulée",STRIPE_FACTURE_NON_ANNULEE:"Facture non annulée",STRIPE_FORFAIT:"Forfait changé",STRIPE_LIEN_INSCRIPTION:"Lien d’inscription Stripe créé",STRIPE_RELANCE_FACTURE:"Facture relancée",STRIPE_REMBOURSEMENT:"Remboursement",STRIPE_REMISE:"Remise appliquée",STRIPE_REMISE_RETIREE:"Remise retirée",STRIPE_REPRISE:"Résiliation annulée",ARRET_CAISSE:"Caisse arrêtée",SALON_FERME:"Établissement fermé",SALON_MAJ:"Fiche modifiée",SMS_AJUSTEMENT:"Crédits SMS ajustés",SMS_BLOQUE:"SMS bloqués",SMS_DEBLOQUE:"SMS débloqués",RESET_PASSWORD_LINK:"Lien de mot de passe envoyé",SUPPORT_BOT_REACTIVE:"Assistant automatique réactivé",SUPPORT_REPONSE_TYPE_SUPPRIMEE:"Réponse type supprimée",ANNUAIRE_VALIDER:"Annuaire : établissement masqué",ANNUAIRE_REJETER:"Annuaire : signalement rejeté",ANNUAIRE_RESTAURER:"Annuaire : établissement réaffiché",AUTO_MODIF_SALONS:"Fiche modifiée",AUTO_MODIF_APP_CONFIG:"Réglage modifié",AUTO_MODIF_ADMIN_SUIVI_SALONS:"Suivi commercial modifié",AUTO_MODIF_ADMIN_EMAIL_MODELES:"Modèle d’e-mail modifié",AUTO_MODIF_SUPPORT_BOT_KB:"Base de l’assistant modifiée",AUTO_MODIF_DEMANDES_ESSAI:"Demande d’essai modifiée",AUTO_MODIF_MIGRATION_REQUESTS:"Demande de migration modifiée",AUTO_MODIF_PARRAINAGES:"Parrainage modifié",AUTO_MODIF_PUSH_SUBSCRIPTIONS:"Appareil de notification modifié",AUTO_MODIF_ADMIN_ACQUITTEMENTS:"Point traité"};
// Champs et tables : mots lisibles pour le journal (le nom enregistré reste en infobulle)
var LX_CHAMPS={trial_end:"Fin de l’essai",plan:"Forfait",status:"Statut",is_free:"Offert",free_until:"Offert jusqu’au",sms_credits:"Crédits SMS",nom:"Nom",ville:"Ville",cp:"Code postal",adresse:"Adresse",tel:"Téléphone",email:"E-mail",siret:"SIRET",siren:"SIREN",tva_intra:"TVA intracommunautaire",metier:"Métier",forme_juridique:"Forme juridique",gerant_nom:"Nom du gérant",gerant_prenom:"Prénom du gérant",notes_admin:"Notes internes",verification_status:"Vérification",documents_locked:"Documents verrouillés",verified_at:"Vérifié le",cancelled_at:"Résilié le",user_id:"Identifiant de connexion",etape:"Étape",etiquettes:"Étiquettes",rappel_le:"Rappel le",rappel_note:"Objet du rappel",updated_at:"Modifié le",subdomain:"Adresse du site",mode_caisse:"Caisse",stripe_subscription_id:"Abonnement Stripe",stripe_customer_id:"Client Stripe",conditions_particulieres:"Conditions particulières",actif:"Actif",contenu:"Contenu",titre:"Titre",ordre:"Ordre"};
function lxChampLib(k){ if(LX_CHAMPS[k]) return LX_CHAMPS[k]; k=lxPhrase(String(k||"").replace(/_/g," ")); return k.charAt(0).toUpperCase()+k.slice(1); }
var LX_TABLES={monitoring:"Surveillance technique",annuaire_retraits:"Retrait de l’annuaire",annuaire_signalements:"Signalement de l’annuaire",annuaire_etablissements:"Annuaire",client:"Client",stripe:"Stripe",salons:"Fiche de l’établissement",support_conversations:"Conversation",app_config:"Réglages",admin_email_modeles:"Modèle d’e-mail",admin_suivi_salons:"Suivi commercial",demandes_essai:"Demande d’essai",migration_requests:"Migration",push_subscriptions:"Appareil",claude_demandes:"Demande à Claude",support_bot_kb:"Base de l’assistant",support_reponses_types:"Réponse type",parrainages:"Parrainage",admin_acquittements:"Point à réparer"};
function lxCibleLib(c){ var t=String(c||"").split(":")[0]; return LX_TABLES[t]||(/_/.test(t)||/^[a-z]+$/.test(t)?lxChampLib(t):String(c||"")); }
// 29/12/2026 (contre-vérification M2) : le détail d'une ligne du journal est une donnée : il est affiché tel qu'il a été enregistré. Seuls les noms de champs et de tables CONNUS, isolés (jamais dans une adresse e-mail ou une adresse de site), sont mis en mots.
var LX_CLES={categorie:"Catégorie",etablissement:"Établissement",nombre:"Nombre",status:"Statut",resolved_at:"Résolu le",resolved_by:"Résolu par",unread_count_admin:"Messages non lus",assigned_to:"Suivi par",bot_enabled:"Assistant automatique",priority:"Priorité",last_message_at:"Dernier message",nom:"Nom",par:"Par",motif:"Motif",sujet:"Objet",envoyes:"Envoyés",echecs:"Échecs",salons:"Établissements",salon:"Établissement",salon_id:"Établissement",total:"Total",raison:"Raison",date:"Date",montant:"Montant",destinataires:"Destinataires",ok:"Réussi",erreurs:"Erreurs",nb:"Nombre",note:"Note",titre:"Titre",id:"Référence"};
function lxCleLib(k){ if(LX_CLES[k]||LX_CHAMPS[k]) return LX_CLES[k]||LX_CHAMPS[k]; k=String(k).replace(/_/g," ").replace(/\bsalons\b/g,"établissements").replace(/\bsalon\b/g,"établissement").replace(/\bemails?\b/g,"e-mail"); return k.charAt(0).toUpperCase()+k.slice(1); }
function lxValLib(v){ return v===null||v===undefined?"—":v===true?"oui":v===false?"non":Array.isArray(v)?v.map(lxValLib).join(", "):typeof v==="object"?JSON.stringify(v):String(v); }
// Hors des guillemets (noms, citations : jamais touchés), le nom commun « salon » est écrit « établissement » ; le texte enregistré reste en infobulle.
function lxMotsHorsCitations(t){ return String(t).split(/(«[^»]*»|"[^"]*"|“[^”]*”|\S+@\S+|https?:\/\/\S+)/).map(function(m,i){ return i%2?m:m.replace(/\b([Ll])e salon\b/g,"$1’établissement").replace(/\b([Dd])u salon\b/g,"$1e l’établissement").replace(/\b([Aa])u salon\b/g,"à l’établissement").replace(/\b([Cc])e salon\b/g,"$1et établissement").replace(/\b(un|par|chaque|ou|et|de) salon\b/g,"$1 établissement").replace(/\b(les|des|aux|ces|plusieurs|de|\d+) salons\b/g,"$1 établissements"); }).join(""); }
function lxDetailLib(d, action){
  d=String(d==null?"":d); var t=d.trim();
  if(/^[\{\[]/.test(t)){ try{ var o=JSON.parse(t); if(o&&typeof o==="object"&&!Array.isArray(o)) return Object.keys(o).map(function(k){ var v=lxValLib(o[k]); if(action==="A_REPARER_TRAITE"&&(k==="titre"||k==="categorie")) v=lxPhrase(v).replace(/\s*\((?:worker|edge_fn|cron)[:\w.-]*\)/g,""); return lxCleLib(k)+" : "+v; }).join(" · "); }catch(_e){} return d; }
  var mc=/^(\d+) champ\(s\)$/.exec(t); if(mc) return lxPl(Number(mc[1]),"champ");
  var ml=/^Champs : ([a-z0-9_]+(?:, [a-z0-9_]+)*)$/.exec(t); if(ml) return "Champs : "+ml[1].split(", ").map(function(k){ return lxCleLib(k).toLowerCase(); }).join(", ");
  return lxMotsHorsCitations(d).replace(/(^|[\s:,;(«"'])([a-z]+(?:_[a-z]+)+)(?=$|[\s:,;)»"'=])/g,function(m,a,k){ return a+(LX_CHAMPS[k]||LX_TABLES[k]||k); });
}
function lxActionLib(a){ a=String(a||""); if(LX_ACTIONS_LIB[a]) return LX_ACTIONS_LIB[a]; if(!/^[A-Z][A-Z0-9_]+$/.test(a)) return a||"—"; var m=/^AUTO_(MODIF|AJOUT|INSERT|SUPPR|DELETE)/.exec(a); if(m) return {MODIF:"Modification enregistrée",AJOUT:"Ajout enregistré",INSERT:"Ajout enregistré",SUPPR:"Suppression enregistrée",DELETE:"Suppression enregistrée"}[m[1]]+" automatiquement"; a=a.replace(/_/g," ").toLowerCase().replace(/\bsalons\b/g,"établissements").replace(/\bsalon\b/g,"établissement").replace(/\bemails?\b/g,"e-mail").replace(/\bbot\b/g,"assistant").replace(/\bpush\b/g,"notifications").replace(/\bdocs\b/g,"documents").replace(/\badmin\b/g,"administrateur").replace(/\bdu (établissements?)\b/g,"de l’$1").replace(/\ble (établissement)\b/g,"l’$1"); return a.charAt(0).toUpperCase()+a.slice(1); }
function lxJournalPlus(){ window._JLim=(window._JLim||500)+500; return lxJournalCharger(); }
async function lxJournalCharger(){
  var el=document.getElementById('journalZone'); if(!el) return;
  var F=window._JF, depuis=new Date(Date.now()-Number(F.jours||30)*864e5).toISOString();
  // 2026-10-31 : avec un texte, recherche serveur dans détails, cible, auteur, action ET valeurs avant / après (RPC lecture seule)
  var _t=(F.q||'').replace(/[%_,()*\\"]/g,' ').trim();
  var q=(_t?_sb.rpc('admin_journal_recherche',{p_q:_t,p_depuis:depuis,p_limite:Math.max(2000,window._JLim||500)}).select('*'):_sb.from('admin_log').select('*').gte('timestamp_action',depuis))
    .order('timestamp_action',{ascending:false}).limit(window._JLim||500); // 31/10 lot D : « plus anciens » (+500)
  if(F.salon) q=q.eq('salon_id',F.salon);
  if(F.action) q=q.ilike('action','%'+F.action.replace(/[%_,()]/g,'')+'%');
  if(F.auto!=='1') q=q.not('action','like','AUTO_%');
  var r=await q;
  if(r.error){ el.innerHTML='<div class="card" style="color:var(--red)">'+saEsc(lxPanne(r.error.message))+'</div>'; return; }
  var L=r.data||[], t=(F.q||'').toLowerCase();

  window._JL=L;
  var h='<div class="card" style="padding:0">';
  if(!L.length) h+='<div style="padding:16px;color:var(--text3)">Aucune action sur la période.</div>';
  L.forEach(function(x,i){
    var s=x.salon_id?gSalon(x.salon_id):null, auto=/^AUTO_/.test(String(x.action||''));
    var diff=(x.avant||x.apres);
    h+='<div style="padding:9px 14px;border-top:1px solid var(--border);font-size:12px'+(auto?';opacity:.85':'')+'">'+
      '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:baseline"><span style="color:var(--text3);font-family:var(--mono);font-size:12px">'+_lxDt(x.timestamp_action,true)+'</span>'+
      '<b style="color:'+(auto?'var(--text2)':'var(--gold)')+'">'+saEsc(lxActionLib(x.action))+'</b>'+
      (s?'<button type="button" class="lx-lien" data-lx-click="openD(\''+saJs(s.id)+'\')">'+saEsc(s.nom)+'</button>':'')+
      (x.cible?'<span class="lx-mini">'+saEsc(lxCibleLib(x.cible))+'</span>':'')+
      '<span style="margin-left:auto;color:var(--text3);font-size:12px">'+saEsc(x.admin_email||(x.admin_user_id?'administrateur':'automatique'))+'</span></div>'+
      (x.details?'<div style="color:var(--text2);margin-top:2px;word-break:break-word" title="Texte enregistré : '+saEsc(String(x.details).slice(0,400))+'">'+saEsc(lxDetailLib(String(x.details),x.action).slice(0,400))+'</div>':'')+
      (diff||x.cible?'<details><summary class="lx-mini">'+(diff?'Avant et après':'Détail technique')+'</summary>'+(x.cible?'<div class="lx-code">'+saEsc(x.action)+' · '+saEsc(x.cible)+'</div>':'')+(diff?lxJournalDiff(x.avant,x.apres):'')+'</details>':'')+
      '</div>';
  });
  var _lim=window._JLim||500, _plein=L.length>=_lim;
  el.innerHTML=h+'</div><div style="font-size:12px;color:var(--text3);margin-top:6px;display:flex;gap:10px;align-items:center;flex-wrap:wrap">'+lxPl(L.length,'action affichée')+(_plein?' — il y en a peut-être d’autres plus anciennes':'')+'. Le journal ne peut être ni modifié ni effacé depuis le panneau.'+(_plein?' <button class="tb-btn" type="button" data-lx-click="lxJournalPlus()">Plus anciens</button>':'')+'</div>';
}
function lxJournalDiff(av,ap){
  var A=(av&&typeof av==='object')?av:{}, P=(ap&&typeof ap==='object')?ap:{}, keys={};
  Object.keys(A).forEach(function(k){keys[k]=1;}); Object.keys(P).forEach(function(k){keys[k]=1;});
  var f=function(v){ if(v===undefined) return '<span style="color:var(--text3)">—</span>'; var t=typeof v==='string'?v:JSON.stringify(v); return saEsc(String(t).slice(0,300)); };
  var ks=Object.keys(keys); if(!ks.length) return '<div style="color:var(--text3)">—</div>';
  return '<table style="margin-top:4px;font-size:12px"><tr><th>Champ</th><th>Avant</th><th>Après</th></tr>'+ks.map(function(k){ return '<tr><td title="'+saEsc(k)+'">'+saEsc(lxChampLib(k))+'</td><td style="color:var(--red)">'+f(A[k])+'</td><td style="color:var(--green)">'+f(P[k])+'</td></tr>'; }).join('')+'</table>';
}

// --- Croissance & réglages › Liens externes ---
var LX_LIENS=[
  ['Google Play Console','https://play.google.com/console','Applications Android (clients, SMS Companion)'],
  ['Google Search Console','https://search.google.com/search-console?resource_id=sc-domain%3Aluxyra.fr','Référencement de luxyra.fr'],
  ['Cloudflare','https://dash.cloudflare.com/','Adresses et routage du site'],
  ['Base de données','https://supabase.com/dashboard/project/kxdgjtvrkwugbifgppai','Console de la base : données et journaux'],
  ['Brevo','https://app.brevo.com/','E-mails et SMS transactionnels'],
  ['Stripe','https://dashboard.stripe.com/','Abonnements et paiements'],
  ['GitHub, luxyra.fr','https://github.com/Luxyra-fr/luxyra.fr','Code du site et de l’application'],
  ['GitHub, automatismes','https://github.com/Luxyra-fr/luxyra.fr/actions','Sauvegarde de nuit, essai de restauration, mise en ligne'],
  ['GitHub, SMS Companion','https://github.com/Luxyra-fr/luxyra-sms-app','Application Android SMS']
];
function rLiens(){
  return '<div class="topbar"><h1>Liens externes</h1></div><div class="settings-grid">'+LX_LIENS.map(function(l){
    return '<a class="settings-card" style="display:block;text-decoration:none;color:var(--text)" href="'+saEsc(l[1])+'" target="_blank" rel="noopener"><h3 style="margin-bottom:4px">'+saEsc(l[0])+'</h3><div style="font-size:12px;color:var(--text3)">'+saEsc(l[2])+'</div></a>';
  }).join('')+'</div>';
}

// ===== EDIT LEGAL INFO (super-admin only — champs lockés côté salon) =====
function editLegal(id){
  var s=gSalon(id);if(!s)return;
  var h='<div class="mbg" data-lx-click="closeMod()"><div class="mbox" data-lx-click="event.stopPropagation()">';
  h+=lxFenTitre('Informations légales et identité','closeMod()');
  h+='<div style="background:var(--gold-bg);border:1px solid var(--gold2);padding:10px 12px;margin-bottom:14px;font-size:12px;color:var(--text2);line-height:1.5">';
  h+='L’établissement ne peut pas modifier ces champs. Toute modification faite ici est reprise automatiquement dans son application, sur sa page publique, sur ses tickets de caisse, ses factures et ses exports comptables.';
  h+='</div>';
  // Identité salon (verrouillée côté app)
  h+='<div style="font-size:12px;font-weight:700;color:var(--gold);margin:6px 0 6px">Identité de l’établissement</div>';
  var idFs=[
    ["elNom","Nom commercial de l’établissement",s.nom],
    ["elMetier","Métier",s.metier]
  ];
  idFs.forEach(function(f){
    if(f[0]==="elMetier"){ // n° 78 : liste fermée, mêmes valeurs que le lien d'inscription ; une valeur inconnue déjà enregistrée reste proposée
      var L=LX_METIERS.slice(); if(!L.some(function(m){ return m[0]===(f[2]||""); })) L.unshift([f[2]||"",f[2]||"À choisir"]);
      h+='<label class="lx-ch" style="margin-bottom:10px">'+f[1]+'<select id="elMetier">'+L.map(function(m){ return '<option value="'+saEsc(m[0])+'"'+(m[0]===(f[2]||"")?' selected':'')+'>'+saEsc(m[1])+'</option>'; }).join('')+'</select></label>'; return;
    }
    h+='<div style="margin-bottom:10px"><label style="font-size:12px;color:var(--text2);display:block;margin-bottom:3px">'+f[1]+'</label><input id="'+f[0]+'" value="'+saEsc(f[2]||"")+'" style="width:100%"></div>';
  });
  // Infos légales
  h+='<div style="font-size:12px;font-weight:700;color:var(--gold);margin:14px 0 6px">Infos légales</div>';
  var fs=[
    ["elGerantNom","Nom du gérant",s.gerantNom],
    ["elGerantPrenom","Prénom du gérant",s.gerantPrenom],
    ["elFormeJur","Forme juridique (SARL, SAS, EI, micro-entreprise…)",s.formeJur],
    ["elSiret","SIRET (14 chiffres)",s.siret],
    ["elSiren","SIREN (9 chiffres)",s.siren],
    ["elTva","N° de TVA intracommunautaire",s.tva]
  ];
  fs.forEach(function(f){
    h+='<div style="margin-bottom:10px"><label style="font-size:12px;color:var(--text2);display:block;margin-bottom:3px">'+f[1]+'</label><input id="'+f[0]+'" value="'+saEsc(f[2]||"")+'" style="width:100%"></div>';
  });
  // Coordonnées (peuvent rester éditables côté salon mais admin peut aussi modifier)
  h+='<div style="font-size:12px;font-weight:700;color:var(--gold);margin:14px 0 6px">Coordonnées</div>';
  var cFs=[["elAdresse","Adresse",s.adresse],["elCp","Code postal",s.cp],["elVille","Ville",s.ville],["elTel","Téléphone",s.tel]];
  cFs.forEach(function(f){
    h+='<div style="margin-bottom:10px"><label style="font-size:12px;color:var(--text2);display:block;margin-bottom:3px">'+f[1]+'</label><input id="'+f[0]+'" value="'+saEsc(f[2]||"")+'" style="width:100%"></div>';
  });
  h+='<button class="tb-btn primary" data-lx-click="doSaveLegal(&#39;'+id+'&#39;)" style="width:100%;margin-top:10px">Enregistrer</button>';
  h+='</div></div>';
  lxOpenModal(h); // 01/11 (audit B1)
}

async function doSaveLegal(id){
  if(!_sb||!_online)return;
  // Validation métier (les valeurs autorisées par le système)
  var mAllowed=["coiffure","barbier","esthetique","ongles","regard","maquillage","tatouage","spa","bien_etre"];
  var mVal=(document.getElementById("elMetier").value||"").trim().toLowerCase();
  if(mVal && mAllowed.indexOf(mVal)<0){
    (await lxAlert("Ce métier n’est pas valable. Métiers possibles : "+mAllowed.map(lxMetier).join(", ")+"."));
    return;
  }
  var data={
    nom:document.getElementById("elNom").value.trim(),
    metier:mVal,
    gerant_nom:document.getElementById("elGerantNom").value.trim(),
    gerant_prenom:document.getElementById("elGerantPrenom").value.trim(),
    forme_juridique:document.getElementById("elFormeJur").value.trim(),
    siret:document.getElementById("elSiret").value.trim(),
    siren:document.getElementById("elSiren").value.trim(),
    tva_intra:document.getElementById("elTva").value.trim(),
    adresse:document.getElementById("elAdresse").value.trim(),
    cp:document.getElementById("elCp").value.trim(),
    ville:document.getElementById("elVille").value.trim(),
    tel:document.getElementById("elTel").value.trim()
  };
  // 2026-10-31 : on n'envoie QUE les champs modifiés. Un champ vidé alors qu'il avait une valeur
  // n'est effacé qu'après confirmation explicite (sinon la valeur actuelle est gardée).
  if(!data.nom){(await lxAlert("Le nom de l’établissement est obligatoire."));return;}
  if(!data.metier){(await lxAlert("Le métier est obligatoire."));return;}
  var siretClean=data.siret.replace(/\s/g,"");
  if(siretClean && !/^\d{14}$/.test(siretClean)){
    (await lxAlert("Le SIRET doit contenir exactement 14 chiffres."));
    return;
  }
  data.siret=siretClean;
  if(siretClean && !data.siren) data.siren=siretClean.slice(0,9);
  var s0=gSalon(id)||{};
  var avant={nom:s0.nom,metier:s0.metier,gerant_nom:s0.gerantNom,gerant_prenom:s0.gerantPrenom,forme_juridique:s0.formeJur,siret:s0.siret,siren:s0.siren,tva_intra:s0.tva,adresse:s0.adresse,cp:s0.cp,ville:s0.ville,tel:s0.tel};
  var libs={gerant_nom:"Nom du gérant",gerant_prenom:"Prénom du gérant",forme_juridique:"Forme juridique",siret:"SIRET",siren:"SIREN",tva_intra:"N° TVA intracommunautaire",adresse:"Adresse",cp:"Code postal",ville:"Ville",tel:"Téléphone"};
  var vides=[], modif={};
  Object.keys(data).forEach(function(k){
    var av=avant[k]==null?"":String(avant[k]), ap=String(data[k]==null?"":data[k]);
    if(av===ap) return;
    if(ap==="" && av!==""){ vides.push(k); return; }
    modif[k]=data[k];
  });
  if(vides.length){
    var ok=await lxConfirm("Ces champs ont été vidés :\n\n"+vides.map(function(k){return "• "+(libs[k]||k)+" (actuellement « "+avant[k]+" »)";}).join("\n")+"\n\nEffacer ces valeurs ? « Annuler » = garder les valeurs actuelles.",{ok:"Effacer ces valeurs",danger:true,titre:"Champs vidés"});
    if(ok) vides.forEach(function(k){ modif[k]=""; });
  }
  if(!Object.keys(modif).length){ toast("Aucune modification à enregistrer."); return; }
  data=modif;
  var r=await _sb.rpc("admin_salon_maj",{p_id:id,p_patch:data,p_action:"EDIT_LEGAL"});
  if(r&&r.error){(await lxAlert("Modifications non enregistrées : "+(/_metier_liste/.test(r.error.message)?"métier inconnu. Métiers possibles : "+mAllowed.map(lxMetier).join(", ")+".":r.error.message)));return;}
  toast("Modifications enregistrées ("+lxPl(Object.keys(data).length,"champ")+").","success");
  await loadData();closeMod();render();openD(id);
}

// ===== VERIFICATION =====
async function toggleDocLock(salonId,lock){
  if(!_sb||!_online)return;
  var msg=lock?"Verrouiller les documents de cet établissement ?\n\nLe client ne pourra plus les remplacer tant que vous n'aurez pas déverrouillé.":"Déverrouiller les documents ?\n\nLe client pourra les modifier librement.";
  if(!(await lxConfirm(msg)))return;
  var r=await _sb.rpc("admin_salon_maj",{p_id:salonId,p_patch:{documents_locked:!!lock},p_action:lock?"DOCS_LOCKED":"DOCS_UNLOCKED"});
  if(r&&r.error){(await lxAlert("Erreur : "+r.error.message));return;}
  (await lxAlert(lock?"Documents verrouillés":"Documents déverrouillés"));
  await loadData();render();openD(salonId);
}

async function resetDocs(id){
  if(!(await lxConfirm("Supprimer TOUS les documents de cet établissement ?\n\nLe client devra les renvoyer. Le compte sera bloqué si le délai de 15 jours est dépassé.")))return;
  // 2026-10-14 : les FICHIERS sont d'abord supprimés du stockage (documents/{salon_id}/…), puis les colonnes vidées
  try{
    var st=_sb.storage.from("salon-documents"), pref="documents/"+id, chemins=[];
    var l1=await st.list(pref,{limit:1000});
    if(l1.error) throw new Error("liste des fichiers : "+l1.error.message);
    for(var i=0;i<(l1.data||[]).length;i++){
      var it=l1.data[i];
      if(it.id) chemins.push(pref+"/"+it.name);
      else { var l2=await st.list(pref+"/"+it.name,{limit:1000}); if(l2.error) throw new Error("liste des fichiers : "+l2.error.message); (l2.data||[]).forEach(function(x){ if(x.id) chemins.push(pref+"/"+it.name+"/"+x.name); }); }
    }
    if(chemins.length){ var rm=await st.remove(chemins); if(rm.error) throw new Error("suppression des fichiers : "+rm.error.message); }
    await saMaj("salons",{documents_kbis:null,documents_id:null,documents_id_verso:null,documents_id_supprime_le:null,verification_status:"pending",verified_at:null,verified_by:null,documents_uploaded_at:null},id,["verification_status"],"DOCS_RESET","Tous les documents supprimés ("+chemins.length+" fichier(s) effacé(s) du stockage)");
    (await lxAlert("Documents réinitialisés ("+lxPl(chemins.length,"fichier supprimé")+")"));
  }catch(eD){ (await lxAlert("Réinitialisation interrompue : "+(eD&&eD.message||eD))); return; }
  await loadData();render();openD(id);
}

async function verifSalon(id,status){
  if(!_sb||!_online)return;
  var labels={verified:"Valider les documents (déblocage définitif)",pending:"Remettre en attente de vérification",incomplete:"Marquer comme incomplet (le client devra renvoyer)",rejected:"Rejeter les documents (compte bloqué)"};
  if(!(await lxConfirm((labels[status]||"Changer le statut")+" ?\n\nÉtablissement : "+(gSalon(id)?gSalon(id).nom:id))))return;
  var data={verification_status:status};
  if(status==="verified"){data.verified_at=new Date().toISOString();data.verified_by=_uid;}
  if(status==="pending"||status==="rejected"){data.verified_at=null;data.verified_by=null;}
  try{ await saMaj("salons",data,id,["verification_status"],"VERIFY_"+status.toUpperCase()); }catch(eV){ (await lxAlert("Statut non modifié : "+(eV&&eV.message||eV))); return; }
  var msgs={verified:"Établissement vérifié !",pending:"Remis en attente",incomplete:"Marqué comme incomplet",rejected:"Établissement rejeté"};
  (await lxAlert(msgs[status]||"Statut mis à jour"));
  await loadData();render();openD(id);
}

// ===== EDIT USER ID =====
async function editUserId(id){
  var s=gSalon(id);if(!s)return;
  var newId=(await lxSaisie("Identifiant actuel :\n"+(s.userId||"aucun")+"\n\nNouvel identifiant de connexion :",s.userId||""));
  if(newId===null)return;
  if(newId&&/^[0-9a-f-]{36}$/i.test(newId.trim())){doEditUserId(id,newId);}
  else{(await lxAlert("Cet identifiant n’est pas valable."));}
}

async function doEditUserId(id,newUid){
  // 2026-10-14 : UUID vérifié, compte vérifié côté serveur, confirmation, ancien et nouveau identifiant journalisés
  var s=gSalon(id); newUid=String(newUid||"").trim().toLowerCase();
  if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(newUid)){ (await lxAlert("Cet identifiant n’est pas valable.")); return; }
  var ancien=(s&&s.userId)||"";
  if(newUid===ancien){ (await lxAlert("Identique à l'actuel : rien à changer")); return; }
  var ci=await _sb.rpc("admin_compte_info",{p_uid:newUid});
  if(ci.error){ (await lxAlert("Vérification impossible : "+ci.error.message)); return; }
  if(!ci.data||!ci.data.existe){ (await lxAlert("Aucun compte de connexion avec cet identifiant.")); return; }
  if(!(await lxConfirm("Rattacher « "+((s&&s.nom)||id)+" » au compte "+ci.data.email+" ?\n\nAncien : "+(ancien||"aucun")+"\nNouveau : "+newUid+(ci.data.autres_salons?"\n\nCe compte gère déjà "+lxPl(ci.data.autres_salons,"établissement")+".":"")+"\n\nLe gérant actuel perdra l'accès."))) return;
  // 31/10/2026 (audit I2) : le propriétaire ne se change plus par écriture directe (garde en base) ; fonction dédiée, journalisée en base
  var rc=await _sb.rpc("lx_admin_salon_changer_proprietaire",{p_salon:id,p_user:newUid});
  if(rc.error){ (await lxAlert("Non modifié : "+rc.error.message)); return; }
  (await lxAlert("Établissement rattaché à "+ci.data.email));
  await loadData();render();openD(id);
}

// ===== SAVE NOTES =====
async function saveNotes(id){
  var n=document.getElementById("dpNotes");if(!n)return;
  var _sN=gSalon(id), _avN=_sN?_sN.notesAdmin:null;
  try{ await saMaj("salons",{notes_admin:n.value},id,null,"NOTES_ADMIN"); }catch(eN){ (await lxAlert("Notes non enregistrées : "+(eN&&eN.message||eN))); return; }
  if(_sN) _sN.notesAdmin=n.value;
  (await lxAlert("Notes enregistrées !"));
}

// ============================================================
// STRIPE — gestion depuis le panneau admin (2026-10-09)
// Lecture + actions via /api/admin/stripe (réservé admin, chaque action journalisée).
// ============================================================


// === Fiche salon : menu d'actions déroulant (2026-10-09) ===
function asZoneSensible(s){
  if(s.fermeLe) return '';
  var bt=function(v,ic,txt,aide){ return '<p style="margin-top:8px">'+aide+'</p><button type="button" class="dp-btn danger" style="margin-top:8px" data-lx-click="asAction(\''+saJs(s.id)+'\',\''+saJs(v)+'\')">'+lxIc(ic)+txt+'</button>'; };
  var h='<div class="dp-section sensible"><div class="dp-label">'+lxIc('alerte')+'Zone sensible</div>';
  if(s.status!=="suspended") h+=bt("suspend","cadenas","Suspendre le compte","Suspendre retire à l’établissement l’accès à l’application. Vous pourrez revenir en arrière.");
  h+=bt("fermer","fermer","Fermer définitivement","Fermer met fin au service pour toujours. La caisse est conservée 6 ans.");
  // 03/11/2026 (audit E I2) : plus de suppression depuis le navigateur. Un établissement sans historique de caisse
  // est supprimé par la purge serveur (J+60 / 6 ans) ; sinon il se ferme (conservation 6 ans).
  return h+'</div>';
}
// Actions de la fiche : [valeur technique, libellé, icône, groupe]. Les valeurs sont celles traitées par asAction.
function asListeActions(s){
  var o=[], G=["","Consultation de son application","Pendant l’essai"];
  if(s.status==="active"||s.status==="trial") o.push(["plan","Changer de forfait (passer à "+(s.plan==="pro"?"Essentiel":"Pro")+")","carte",G[0]]);
  if(s.stripeSub) o.push(["mois","Offrir des mois d’abonnement","cadeau",G[0]]);
  o.push(["sms","Ajouter des SMS","sms",G[0]],["email","Envoyer un e-mail","mail",G[0]],["note","Noter un échange","plume",G[0]],["rappel","Programmer un rappel","horloge",G[0]],["support","Ouvrir le support","bulle",G[0]]);
  if(s.subdomain) o.push(["site","Ouvrir son site","site",G[0]]);
  o.push(["reset","Envoyer un lien de nouveau mot de passe","cle",G[0]]);
  if(!s.fermeLe && s.status==="suspended") o.push(["reactivate","Réactiver le compte","valide",G[0]]);
  o.push(["vue","Voir son application, en lecture seule","oeil",G[1]],["vue_revoquer","Fermer les consultations de cet établissement","fermer",G[1]],["vue_revoquer_tout","Fermer toutes les consultations, tous établissements","fermer",G[1]]);
  if(s.status==="trial") o.push(["essai7","Prolonger l’essai de 7 jours","horloge",G[2]],["essai14","Prolonger l’essai de 14 jours","horloge",G[2]],["essai30","Prolonger l’essai de 30 jours","horloge",G[2]]);
  return o; // 2026-10-31 (lot A, E4) : Suspendre / Fermer sont dans la « Zone sensible » en bas de fiche (asZoneSensible)
}
function asMenuActions(s){ return '<button type="button" class="dp-btn" aria-haspopup="dialog" data-lx-click="lxActionsOuvrir(\''+saJs(s.id)+'\')">'+lxIc('points')+'Actions</button>'; }
function lxActionsOuvrir(id){
  var s=gSalon(id); if(!s) return; var g="", h="";
  asListeActions(s).forEach(function(x){ if(x[3]!==g){ g=x[3]; h+='<div class="lx-opt-t">'+saEsc(g)+'</div>'; } h+='<button type="button" class="lx-opt" data-lx-click="lxActionChoisie(\''+saJs(id)+'\',\''+saJs(x[0])+'\')">'+lxIc(x[2])+saEsc(x[1])+'</button>'; });
  _lxAdminOpenModal(_lxAdminShellHtml({title:"Actions",body:h}));
}
function lxActionChoisie(id,v){ _lxAdminCloseModal(); return asAction(id,v); }
async function asAction(id,v){
  if(!v) return; var s=gSalon(id); if(!s) return;
  if(/^essai\d+$/.test(v)){ var j=parseInt(v.slice(5),10); if(!(await lxConfirm("Prolonger l'essai de "+s.nom+" de "+j+" jours ?"))) return; var d=new Date(Math.max(Date.now(), new Date(s.trialEnd||Date.now()).getTime())); d.setDate(d.getDate()+j);
    var _long=lxPlusDe90j(d); if(_long&&!(await lxConfirm("La fin de l’essai serait le "+d.toLocaleDateString("fr-FR")+", à plus de 90 jours. Confirmer cette date ?",{ok:"Confirmer cette date"}))) return;
    var _avT=s.trialEnd||null; var _rt=await _sb.rpc("admin_salon_maj",{p_id:id,p_patch:_long?{trial_end:d.toISOString(),confirmer_essai_long:true}:{trial_end:d.toISOString()},p_action:"TRIAL_EXTEND",p_details:"+"+j+" j"}); if(_rt.error||!_rt.data){ (await lxAlert("Essai non prolongé : "+((_rt.error&&_rt.error.message)||"aucune ligne (droits ?)"))); return; } s.trialEnd=d.toISOString(); lxTdbPerime(); if(window._currentSub==="impayes"){ (await lxAlert("Essai prolongé jusqu'au "+d.toLocaleDateString("fr-FR"))); render(); return; } try{ await _sb.from("admin_notes_salons").insert({salon_id:id,type:"autre",note:"Essai prolongé de "+j+" j (jusqu'au "+d.toLocaleDateString("fr-FR")+")",auteur:"admin"}); }catch(e){} (await lxAlert("Essai prolongé jusqu'au "+d.toLocaleDateString("fr-FR"))); openD(id); return; }
  if(v==="suspend") return lxSuspendre(id);
  if(v==="reactivate") return lxReactiver(id);
  if(v==="reset"&&!(await lxConfirm("Envoyer à « "+s.nom+" » ("+s.email+") un lien pour choisir un nouveau mot de passe ?"))) return;
  if(v==="plan"||v==="reset"||v==="delete"){ return actS(id,v); }
  if(v==="fermer") return lxFermerSalon(id);
  if(v==="mois") return lxOfferMonths(id);
  if(v==="sms") return addSmsCreditsCustom(id);
  if(v==="email") return mgOuvrir([id]); // la sélection de la liste n'est plus effacée
  if(v==="note"||v==="rappel"){ window._asOngletCourant="suivi"; openD(id); setTimeout(function(){ var el=document.getElementById(v==="note"?"asNote-"+id:"asRappel-"+id); if(el){ el.scrollIntoView({block:"center"}); el.focus(); } },150); return; }
  if(v==="site"){ if(!/^[a-z0-9-]{1,63}$/i.test(String(s.subdomain||""))) return (await lxAlert("L’adresse de son site n’est pas valable.")); return window.open("https://"+s.subdomain+".luxyra.fr","_blank","noopener"); }
  if(v==="vue") return asVoirApp(id);
  if(v==="vue_revoquer"||v==="vue_revoquer_tout") return asVuesRevoquer(v==="vue_revoquer"?id:null);
  if(v==="support"){ window._asOngletCourant="support"; openD(id); return; }
}

// ============================================================
// ADMIN PRO, LOT 3 (2026-10-09) : support dans la fiche, vue salon, export factures, recherche globale
// ============================================================
// --- Onglet Support de la fiche ---
function asOngletSupport(s){
  setTimeout(function(){ asChargerSupport(s.id); },20);
  return '<div class="dp-section"><div class="dp-label">'+lxIc('bulle')+'Conversations</div><div id="asSupport-'+s.id+'" style="font-size:14px;color:var(--text2)">Chargement…</div></div>';
}
async function asChargerSupport(id, convChoisie){
  var el=document.getElementById("asSupport-"+id); if(!el) return;
  var tour=window._asSupTour=(window._asSupTour||0)+1; // 27/12/2026 (m11) : une lecture dépassée par un autre choix n'est pas affichée
  var cv=await _sb.from("support_conversations").select("*").eq("salon_id",id).order("last_message_at",{ascending:false});
  if(cv.error){ if(tour===window._asSupTour) el.innerHTML=lxErreurLecture("conversations de cet établissement","asChargerSupport('"+saJs(id)+"')",cv.error); return; }
  var convs=cv.data||[];
  if(!convs.length){ el.innerHTML='<i>Aucune conversation avec cet établissement pour l\'instant.</i>'; return; }
  if(tour!==window._asSupTour) return;
  var cur=convChoisie||(convs[0]&&convs[0].id); window._asSupCur=cur;
  var h='<div class="lx-puces">'+convs.map(function(c){ return '<button type="button" aria-pressed="'+(c.id===cur)+'" class="'+(c.id===cur?'active':'')+'" data-lx-click="asChargerSupport(\''+saJs(id)+'\',\''+saJs(c.id)+'\')">'+new Date(c.last_message_at||c.created_at).toLocaleDateString("fr-FR")+(c.status==="open"?' • ouverte':c.status==="waiting"?' • en attente de l’établissement':' • résolue')+(c.escalade_bot&&c.status!=="resolved"?', transmise':'')+(c.unread_count_admin?' · '+lxPl(c.unread_count_admin,'non lu'):'')+'</button>'; }).join("")+'</div>';
  var ms=await _sb.from("support_messages").select("*",{count:"exact"}).eq("conversation_id",cur).order("created_at",{ascending:false}).limit(300); // lot A F2 : les plus récents
  if(tour!==window._asSupTour) return;
  if(ms.error){ el.innerHTML=h+lxErreurLecture("messages de cette conversation","asChargerSupport('"+saJs(id)+"','"+saJs(cur)+"')",ms.error); return; }
  if(ms.data) ms.data=ms.data.slice().reverse();
  if(ms.count!=null&&ms.data&&ms.count>ms.data.length) h+='<div style="font-size:12px;color:var(--text3);margin-bottom:4px">'+ms.data.length+' derniers messages sur '+ms.count+' (historique complet dans Support).</div>';
  h+='<div style="max-height:420px;overflow-y:auto;border:1px solid var(--border);padding:10px;background:var(--bg3)">';
  (ms.data||[]).forEach(function(m){
    var moi=m.sender==="admin", bot=m.sender==="bot";
    h+='<div style="display:flex;justify-content:'+(moi?'flex-end':'flex-start')+';margin:4px 0"><div style="max-width:80%;padding:7px 10px;background:'+(moi?'var(--gold-bg)':bot?'var(--blue-bg)':'var(--bg2)')+';font-size:14px;white-space:pre-wrap"><div style="font-size:12px;color:var(--text3)">'+(moi?'Luxyra (vous)':bot?'Assistant automatique':'Établissement')+' · '+lxFmtParis(m.created_at,true)+'</div>'+saEsc(m.message)+(Array.isArray(m.pieces)&&m.pieces.length?'<div style="font-size:12px;color:var(--gold);margin-top:3px">'+lxPl(m.pieces.length,'pièce jointe')+' — à voir dans la boîte de réception</div>':'')+'</div></div>';
  });
  h+='</div><div style="display:flex;gap:6px;margin-top:8px"><textarea id="asSupRep-'+id+'" rows="2" placeholder="Répondre à l’établissement…" style="flex:1"></textarea><button class="tb-btn primary" data-lx-click="asRepondreSupport(\''+saJs(id)+'\',\''+saJs(cur)+'\')">Envoyer</button></div>';
  el.innerHTML=h;
  var box=el.querySelector('div[style*="max-height:420px"]'); if(box) box.scrollTop=box.scrollHeight;
  // 26/12/2026 (n° 3) : marqués lus seulement si l'onglet Support est réellement à l'écran, et seulement les messages affichés
  if(ms.error||!box||box.offsetParent===null||document.visibilityState==="hidden") return;
  try{ await lxMarquerLus(cur, ms.data); }catch(e){ console.warn("[support] lu",e&&e.message); }
}
async function asRepondreSupport(id,conv){
  var t=document.getElementById("asSupRep-"+id); var msg=(t&&t.value||"").trim(); if(!msg) return;
  if(window._lxEnvoiSupport) return; window._lxEnvoiSupport=true; // 26/12/2026 (revue, n° 13) : un seul envoi à la fois
  var r; try{ r=await _sb.from("support_messages").insert({salon_id:id,conversation_id:conv,sender:"admin",message:msg,read_by_admin:true,read_by_client:false}); if(!r.error) t.value=""; }
  catch(e){ r={error:{message:"envoi non confirmé, vérifiez la conversation avant de recommencer"}}; } finally{ window._lxEnvoiSupport=false; }
  if(r.error){ (await lxAlert(""+r.error.message)); return; }
  try{ lxJournal("SUPPORT_REPONSE",{salon:id,cible:"support_conversations:"+conv,details:"Réponse envoyée (fiche établissement)"}); }catch(_){}
  // 2026-10-15 : statut « en attente du pro » et compteur posés par les déclencheurs ; une réponse humaine coupe le bot
  var _rb=await _sb.from("support_conversations").update({bot_active:false}).eq("id",conv);
  if(_rb&&_rb.error) console.warn("[support] bot non coupé",_rb.error.message);
  if(window._asSupCur===conv) asChargerSupport(id,conv);
}

// Mode d'exercice (2026-10-10)
function saModeCourt(s){ var m=s.modeActivite||"salon"; return m==="domicile"?"À domicile":(m==="mixte"?"Mixte":"En salon"); }
function saModeLib(s){ var m=s.modeActivite||"salon", z=(s.zoneKm!==null&&s.zoneKm!==undefined&&Number(s.zoneKm)>0)?" — zone de déplacement "+Number(s.zoneKm)+" km":"";
  return m==="domicile"?"À domicile"+z:(m==="mixte"?"Mixte (en salon et à domicile)"+z:"En salon ou institut"); }
// --- Voir l'app comme le salon (lecture seule) ---
async function asVoirApp(id){
  var s=gSalon(id); if(!s) return;
  if(!(await lxConfirm("Ouvrir l'application de « "+s.nom+" » en LECTURE SEULE ?\n\nVous voyez ce que voit l’établissement, pendant 15 minutes, sur une adresse séparée (vue.luxyra.fr). Rien ne peut y être modifié. La consultation est notée dans le registre interne des accès Luxyra."))) return;
  // 03/11 (audit RGPD panel I2) : motif obligatoire, enregistré par la base avec la consultation (après création du jeton)
  var motif=await lxSaisie("Motif de la consultation (obligatoire) : demande de l’établissement, n° ou sujet de la conversation support…","");
  if(motif===null) return; motif=String(motif||"").trim();
  if(motif.length<5){ (await lxAlert("Indiquez un motif d’au moins 5 caractères (ex. « demande support du 03/11 : planning »).")); return; }
  // 31/10 (lot C) : la vue s'ouvre sur son ORIGINE SÉPARÉE vue.luxyra.fr, avec un jeton de lecture de 15 min pour CET
  // établissement (créé et tracé par la base) ; la session admin ne quitte jamais admin.luxyra.fr.
  var r=await _sb.rpc("admin_vue_jeton_creer",{p_salon:id,p_motif:motif});
  if(r.error||!r.data||!/^[0-9a-f]{64}$/.test(String(r.data.jeton||""))){ (await lxAlert("Vue impossible : "+((r.error&&r.error.message)||"autorisation non reçue"))); return; }
  var exp=Date.parse(r.data.expire_le)||(Date.now()+15*60000);
  window.open("https://vue.luxyra.fr/app.html?vue_admin="+encodeURIComponent(id)+"#t="+r.data.jeton+"&e="+exp,"_blank","noopener");
}

// 31/10 (lot D) : fermer (révoquer) les vues en lecture seule encore ouvertes — effet sous 30 s (cache du relais)
async function asVuesRevoquer(id){
  var s=id?gSalon(id):null;
  if(!(await lxConfirm(id?("Fermer toutes les vues ouvertes de « "+(s?s.nom:"cet établissement")+" » ?"):"Fermer TOUTES les vues d’établissement encore ouvertes ?",{titre:"Fermer les vues",ok:"Fermer"}))) return;
  var r=await _sb.rpc("admin_vue_jeton_revoquer",{p_salon:id||null});
  if(r.error){ (await lxAlert(""+r.error.message)); return; }
  (await lxAlert(""+lxPl(Number(r.data)||0,"vue fermée")+". Elles s’arrêtent dans les 30 secondes."));
}

// --- Export des factures Luxyra (Stripe) ---
async function saExportFactures(){
  var m=(await lxSaisie("Mois à exporter (AAAA-MM), ou laissez vide pour les 12 derniers mois :", lxMoisParis())); if(m===null) return;
  var d=await saApi({op:"factures",mois:m.trim()});
  if(d.error){ (await lxAlert(""+d.error)); return; }
  var L=d.factures||[]; if(!L.length){ (await lxAlert("Aucune facture sur cette période.")); return; }
  var q=lxCsv;
  var cols=["Date","Numéro","Établissement","E-mail","Statut","HT","TVA","TTC","Payé","Remboursé","Lien PDF"];
  var rows=[cols.map(q).join(";")].concat(L.map(function(f){ return [f.date,f.numero,f.salon,f.email,f.statut,String(f.ht).replace(".",","),String(f.tva).replace(".",","),String(f.ttc).replace(".",","),String(f.paye).replace(".",","),f.rembourse===null?"à vérifier":String(f.rembourse).replace(".",","),f.pdf].map(q).join(";"); }));
  var tot=L.reduce(function(a,f){return a+(Number(f.paye)||0)-(Number(f.rembourse)||0);},0);
  var inc=L.filter(function(f){ return f.rembourse===null; }).length; // 26/12/2026 (revue, n° 17) : paiement non retrouvé chez Stripe = signalé, jamais compté pour zéro en silence
  rows.push(["","","","","TOTAL encaissé net"+(inc?" (hors "+lxPl(inc,"remboursement")+" à vérifier)":"")+(d.factures_incompletes?" (liste incomplète)":""),"","","","",String(Math.round(tot*100)/100).replace(".",","),""].map(q).join(";"));
  var blob=new Blob(["﻿"+rows.join("\r\n")],{type:"text/csv;charset=utf-8"});
  var a=document.createElement("a"); a.href=URL.createObjectURL(blob); a.download="luxyra-factures-"+(m.trim()||"12-mois")+".csv"; a.click();
  if(inc||d.remboursements_incomplets||d.factures_incompletes) (await lxAlert("Fichier créé, à compléter à la main :\n\n"+(d.factures_incompletes?"• Plus de 1 000 factures sur la période : le fichier s’arrête à "+L.length+". Exportez mois par mois.\n":"")+(inc?"• "+lxPl(inc,"facture")+" dont le paiement n’a pas été retrouvé chez Stripe : colonne « Remboursé » marquée « à vérifier ».\n":"")+(d.remboursements_incomplets?"• Plus de 1 000 remboursements sur la période : la liste peut être incomplète. Exportez mois par mois.":"")));
}

// --- Recherche globale (Ctrl+K) : pages, établissements, conversations du support et actions ; tout au clavier (29/12/2026, lot 4, n° 40) ---
var _RC={sel:0,cle:null,q:'',tour:0,msgs:null,tm:null};
function lxSansAccent(t){ return String(t||"").toLowerCase().replace(/’/g,"'").normalize("NFD").replace(/[\u0300-\u036f]/g,""); }
function lxRechActions(){
  var n=asFiltrer().length, tout=SALONS.filter(function(s){ return !s.fermeLe; }).length, sel=asSelection().length;
  return [{k:'lien',t:'Envoyer un lien d’inscription',mots:'inscrire nouveau établissement inviter',ic:'mail'},
    {k:'export',t:'Exporter la liste',mots:'fichier tableur établissements csv',s:n===tout?'Tous les établissements, au format tableur':lxPl(n,'établissement')+', selon les filtres de la liste',ic:'telecharger'},
    {k:'factures',t:'Exporter les factures',mots:'stripe abonnement comptabilité csv',s:'Factures d’abonnement Luxyra',ic:'telecharger'},
    {k:'mail',t:'Envoyer un e-mail à plusieurs établissements',mots:'message groupé courriel',s:sel?lxPl(sel,'établissement sélectionné'):'',ic:'mail'},
    {k:'affichage',t:'Passer en affichage '+(lxAffichageClair()?'sombre':'clair'),mots:'couleur thème mode',ic:'affichage'}];
}
function lxRechAction(k){ lxRechFermer(); if(k==='lien') return addModal(); if(k==='export') return asExport(false); if(k==='factures') return saExportFactures(); if(k==='mail') return mgOuvrir(null); if(k==='affichage') return lxAffichageBasculer(); }
function lxRechConv(conv,salon){ lxRechFermer(); closeDetail(); nav('communication','chat'); return lxChatOuvrirBoite(conv,salon); }
function lxRechercheOuvrir(){
  if(document.getElementById("lxRech")) return; if(lxCoucheDessus()&&lxCoucheDessus().id!=='detailOverlay') return; // jamais par-dessus une fenêtre en cours
  var d=document.createElement("div"); d.id="lxRech"; d.className="mbg rc";
  d.innerHTML='<div class="mbox large">'+lxFenTitre("Rechercher","lxRechFermer()")+'<div class="search-box">'+lxIc("recherche")+'<input id="lxRechQ" autocomplete="off" role="combobox" aria-expanded="true" aria-controls="lxRechR" aria-label="Rechercher une page, un établissement, une conversation ou une action" placeholder="'+(window.innerWidth<=900?'Que cherchez-vous ?':'Une page, un établissement, une conversation, une action…')+'"></div><div id="lxRechR"></div><div class="rc-k lx-mini"><span><kbd>↑</kbd> <kbd>↓</kbd> choisir</span><span><kbd>Entrée</kbd> ouvrir</span><span><kbd>Échap</kbd> fermer</span></div></div>';
  d.addEventListener("click",function(e){ if(e.target===d) lxRechFermer(); });
  _RC={sel:0,cle:null,q:'',tour:_RC.tour+1,msgs:null,tm:null}; document.body.appendChild(d); lxDlgOuvert(d);
  var i=document.getElementById("lxRechQ"); i.focus(); lxRechercher('');
  i.addEventListener("input",function(){ _RC.sel=0; _RC.cle=null; lxRechercher(i.value); });
  i.addEventListener("keydown",function(e){
    var L=document.querySelectorAll('#lxRechR .lx-opt'), n=L.length; if(e.isComposing||!n) return;
    if(e.key==='ArrowDown'||e.key==='ArrowUp'){ e.preventDefault(); lxRechMarquer((_RC.sel+(e.key==='ArrowDown'?1:n-1))%n,true); }
    else if(e.key==='Enter'){ e.preventDefault(); if(L[_RC.sel]) L[_RC.sel].click(); } });
  d.addEventListener("mousemove",function(e){ var b=e.target.closest('.lx-opt'); if(!b) return; var k=[].indexOf.call(document.querySelectorAll('#lxRechR .lx-opt'),b); if(k>=0&&k!==_RC.sel) lxRechMarquer(k); });
}
function lxRechMarquer(k,voir){
  var z=document.getElementById("lxRechR"), L=z?z.querySelectorAll('.lx-opt'):[]; _RC.sel=k;
  L.forEach(function(b,j){ var on=j===k; b.classList.toggle('sel',on); b.id='lxRo'+j; if(on){ b.setAttribute('aria-current','true'); _RC.cle=b.getAttribute('data-lx-click'); document.getElementById('lxRechQ').setAttribute('aria-activedescendant',b.id);
    if(voir){ var a=b.offsetTop, h=b.offsetHeight; if(k===0) z.scrollTop=0; else if(a<z.scrollTop+34) z.scrollTop=a-34; else if(a+h>z.scrollTop+z.clientHeight) z.scrollTop=a+h-z.clientHeight; } } else b.removeAttribute('aria-current'); });
}
function lxRechercher(q){
  q=String(q||"").trim(); _RC.q=q; clearTimeout(_RC.tm); var tour=++_RC.tour; _RC.msgs=null; lxRechAfficher();
  if(q.length>=2) _RC.tm=setTimeout(async function(){ // texte des messages : recherche existante du support, une fois la frappe terminée
    var r; try{ r=await lxLireBorne(_sb.rpc('admin_support_recherche',{p_q:q})); }catch(e){ r={error:e}; }
    if(tour!==_RC.tour||!document.getElementById("lxRechR")) return; _RC.msgs=r.error?'ko':(r.data||[]); lxRechAfficher(); },250);
}
function lxRechAfficher(){
  var el=document.getElementById("lxRechR"); if(!el) return; var q=_RC.q, s=q.length>=2?lxSansAccent(q):'', h='';
  var marque=function(t){ t=String(t||''); var a=lxSansAccent(t), p=s&&a.length===t.length?a.indexOf(s):-1; return p<0?saEsc(t):saEsc(t.slice(0,p))+'<mark>'+saEsc(t.slice(p,p+s.length))+'</mark>'+saEsc(t.slice(p+s.length)); };
  var a=function(t){ return lxSansAccent(t).indexOf(s)>=0; }, groupe=function(titre,L,verbe){ if(L.length) h+='<div class="lx-opt-t">'+titre+'</div>'+L.map(function(x){ return '<button type="button" class="lx-opt" data-lx-click="'+x.clic+'">'+lxIc(x.ic)+'<span class="rc-t"><b>'+marque(x.t)+'</b>'+(x.s?'<span class="lx-mini">'+marque(x.s)+'</span>':'')+'</span><span class="rc-e lx-mini" aria-hidden="true">'+(verbe||'Ouvrir')+'</span></button>'; }).join(''); };
  var act=function(L){ return L.map(function(x){ return {t:x.t,s:x.s,ic:x.ic,clic:'lxRechAction(\''+x.k+'\')'}; }); };
  if(!s){ h='<p class="lx-mini">Saisissez au moins 2 caractères, ou choisissez une action fréquente.</p>'; groupe('Actions fréquentes',act(lxRechActions()),'Lancer'); }
  else {
    groupe('Pages',lxPagesIndex().filter(function(x){ return a(x.chemin+" "+x.mots); }).slice(0,6).map(function(x){ return {t:x.chemin,ic:'fiche',clic:'lxRechAller(\''+saJs(x.tab)+'\',\''+saJs(x.sub||'')+'\')'}; }));
    groupe('Établissements',SALONS.filter(function(x){ return a([x.nom,x.ville,x.email,x.siret,x.tel,x.gerantNom,x.gerantPrenom].join(" ")); }).slice(0,8).map(function(x){ return {t:x.nom,s:[x.ville,x.email].filter(Boolean).join(' · '),ic:'maison',clic:'lxRechSalon(\''+saJs(x.id)+'\')'}; }));
    // conversations : par objet ou établissement d'abord, puis par texte des messages
    var vus={}, etat={open:'ouverte',waiting:'en attente de l’établissement',resolved:'résolue'}, C=(window.CHAT_CONVS||[]).filter(function(c){ return a(String(c.subject||'')+' '+chatNomSalon(c.salon_id)); }).slice(0,6).map(function(c){ vus[c.id]=1; return {c:c,x:''}; });
    if(Array.isArray(_RC.msgs)) _RC.msgs.forEach(function(m){ if(C.length>=8||vus[m.conversation_id]) return; vus[m.conversation_id]=1; C.push({c:chatConv(m.conversation_id)||{id:m.conversation_id,salon_id:m.salon_id,last_message_at:m.le},x:String(m.extrait||'').replace(/\s+/g,' ').slice(0,90)}); });
    groupe('Conversations du support',C.map(function(o){ var c=o.c; return {t:c.subject||'Conversation sans objet',s:[chatNomSalon(c.salon_id),etat[c.status]||'',c.last_message_at?fmtD(c.last_message_at):'',o.x?'« '+o.x+' »':''].filter(Boolean).join(' · '),ic:'bulle',clic:'lxRechConv(\''+saJs(c.id)+'\',\''+saJs(c.salon_id)+'\')'}; }));
    groupe('Actions',act(lxRechActions().filter(function(x){ return a(x.t+' '+x.mots); })),'Lancer');
    // 03/11 (audit RGPD panel B1) : plus de recherche dans les clients et tickets des établissements (sous-traitance) ;
    // pour aider un établissement : ouvrir sa vue en lecture seule, avec un motif (tracé).
    if(!h) h='<div style="padding:20px 4px">'+(_RC.msgs===null?'Recherche dans les conversations…':'Aucun résultat pour « '+saEsc(q)+' ».')+'</div>';
    if(_RC.msgs==='ko') h+='<p class="lx-mini at">Le texte des messages n’a pas pu être lu : seuls l’objet et l’établissement des conversations sont cherchés.</p>';
  }
  var garde=_RC.cle; el.innerHTML=h; var L=[].slice.call(el.querySelectorAll('.lx-opt')), k=L.map(function(b){ return b.getAttribute('data-lx-click'); }).indexOf(garde); if(L.length) lxRechMarquer(k>=0?k:0); else document.getElementById('lxRechQ').removeAttribute('aria-activedescendant'); // une réponse tardive ne change pas la ligne choisie
}
document.addEventListener("keydown",function(e){
  if((e.ctrlKey||e.metaKey)&&String(e.key).toLowerCase()==="k"){ e.preventDefault(); lxRechercheOuvrir(); }
  // lot A E8 : « / » ouvre la recherche (hors champ de saisie) ; 26/12/2026 (revue, n° 59) : dans une conversation, il ouvre les réponses types
  if(e.key==="/"&&!e.ctrlKey&&!e.metaKey&&!e.altKey){ var t=e.target||{}; var tag=String(t.tagName||'').toLowerCase(); if(tag!=='input'&&tag!=='textarea'&&tag!=='select'&&!t.isContentEditable&&!lxCoucheDessus()&&!(chatEstPage()&&window.CHAT_VUE==='boite'&&window.CHAT_ACTIVE)){ e.preventDefault(); lxRechercheOuvrir(); } }
});

// === SIRET : appliquer les informations officielles à la fiche (2026-10-09) ===
async function lxAppliquerSiret(id,mode){
  var s=gSalon(id), d=window._siretData&&window._siretData[id]; if(!s||!d) return;
  var map=[["siren","siren",d.siren],["tva_intra","tva",d.tva_intra],["forme_juridique","formeJur",d.forme_libelle],["adresse","adresse",d.adresse],["cp","cp",d.cp],["ville","ville",d.ville],["gerant_nom","gerantNom",d.dirigeant_nom],["gerant_prenom","gerantPrenom",d.dirigeant_prenom]];
  var patch={}, champs=[];
  map.forEach(function(m){ var val=m[2]; if(!val) return; var cur=String(s[m[1]]||"").trim(); if(mode==="vides" && cur) return; if(cur===String(val)) return; patch[m[0]]=val; champs.push(m[0]); });
  if(!champs.length){ (await lxAlert("Rien à compléter : la fiche est déjà à jour.")); return; }
  if(!(await lxConfirm((mode==="vides"?"Compléter les champs vides :\n":"Remplacer par les données officielles :\n")+champs.join(", ")+" ?"))) return;
  var r=await _sb.rpc("admin_salon_maj",{p_id:id,p_patch:patch,p_action:"SIRET_APPLIQUE",p_details:"Champs mis à jour depuis le répertoire officiel"}); if(r.error){ (await lxAlert(""+r.error.message)); return; }
  map.forEach(function(m){ if(patch[m[0]]!=null) s[m[1]]=patch[m[0]]; });
  (await lxAlert("Fiche mise à jour ("+lxPl(champs.length,"champ")+")")); openD(id);
}

// 2026-10-09 : vérification du SIRET d'un salon dans le répertoire officiel des entreprises
async function lxVerifierSiret(id){
  var s=gSalon(id); var el=document.getElementById("siretCheck-"+id); if(!s||!el) return;
  el.innerHTML='<div style="font-size:12px;color:var(--text2);margin-top:6px">Recherche…</div>';
  try{
    var r=await fetch("/api/siret?siret="+encodeURIComponent(String(s.siret||"").replace(/\s+/g,""))); var d=await r.json();
    if(!d.ok){ el.innerHTML='<div style="font-size:12px;color:var(--red);margin-top:6px">'+saEsc(d.error||"SIRET introuvable")+'</div>'; return; }
    window._siretData=window._siretData||{}; window._siretData[id]=d;
    var lignes=[["État",d.actif?'<b style="color:var(--green)">Active</b>':'<b style="color:var(--red)">FERMÉE'+(d.date_fermeture?' le '+saD(d.date_fermeture):'')+'</b>'],["Raison sociale",d.raison_sociale],["Enseigne",d.enseigne],["Forme",d.forme_libelle],["Adresse officielle",[d.adresse,d.cp,d.ville].filter(Boolean).join(" ")],["Code NAF",d.naf],["Dirigeant",[d.dirigeant_prenom,d.dirigeant_nom].filter(Boolean).join(" ")],["TVA intracom.",d.tva_intra],["Créée le",d.date_creation?saD(d.date_creation):""]];
    var ecarts=[];
    if(d.cp&&s.cp&&String(d.cp)!==String(s.cp)) ecarts.push("code postal différent ("+saEsc(s.cp)+" dans Luxyra)");
    if(d.tva_intra&&s.tva&&String(s.tva).replace(/\s+/g,"").toUpperCase()!==d.tva_intra) ecarts.push("n° TVA différent");
    var h='<div style="margin-top:8px;padding:10px;border:1px solid var(--border);font-size:12px">';
    lignes.forEach(function(l){ if(l[1]) h+='<div style="display:flex;justify-content:space-between;gap:8px;padding:2px 0"><span style="color:var(--text2)">'+l[0]+'</span><span style="text-align:right">'+(l[0]==="État"?l[1]:saEsc(l[1]))+'</span></div>'; });
    if(d.non_diffusible) h+='<div style="color:var(--text2);margin-top:4px">Fiche partiellement privée au répertoire (choix de l\'entrepreneur).</div>';
    if(ecarts.length) h+='<div style="color:var(--orange);margin-top:4px">'+ecarts.join(" · ")+'</div>';
    if(!d.actif) h+='<div style="color:var(--red);margin-top:6px;font-weight:700">Ce SIRET correspond à un établissement fermé : les tickets de cet établissement portent un SIRET qui n\'est plus valable. Demandez-lui son SIRET actuel.</div>';
    h+='<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px"><button class="dp-btn" data-lx-click="lxAppliquerSiret(&#39;'+id+'&#39;,&#39;vides&#39;)">Compléter les champs vides</button><button class="dp-btn" data-lx-click="lxAppliquerSiret(&#39;'+id+'&#39;,&#39;tout&#39;)">Remplacer par les données officielles</button></div>';
    h+='</div>'; el.innerHTML=h;
  }catch(e){ el.innerHTML='<div style="font-size:12px;color:var(--red)">Vérification impossible</div>'; }
}
async function saApi(body,ms){
  var tok=await lxAdminJeton();
  return lxDemander("/api/admin/stripe",{method:"POST",headers:{"Content-Type":"application/json","Authorization":"Bearer "+tok},body:JSON.stringify(body)},ms||60000);
}
function saE(v){ return (Number(v)||0).toLocaleString("fr-FR",{minimumFractionDigits:2,maximumFractionDigits:2})+" €"; }
function saD(s){ try{ return new Date(s).toLocaleDateString("fr-FR"); }catch(e){ return s||""; } }
// ============================================================
// 2026-10-14 : ANNUAIRE — modération des signalements « fermé » et des demandes de retrait
// (plus aucun masquage immédiat par un visiteur ; RPC annuaire_moderation_* réservées à l'admin 2FA)
// ============================================================
var ANN_STATUTS={en_attente:"En attente",email_a_confirmer:"E-mail non confirmé",a_valider:"À valider",valide:"Validé",rejete:"Rejeté",restaure:"↩ Restauré",auto:"Masqué (3 signalements)"};
function rAnnuaire(){
  setTimeout(annCharger,30);
  return '<div class="card"><h3>Signalements et retraits de l’annuaire</h3><div style="font-size:12px;color:var(--text2);margin-bottom:12px;line-height:1.5">« Établissement fermé » : masqué automatiquement après 3 signalements d’adresses différentes (jamais un établissement Luxyra), sinon à valider ici. Demande de retrait : confirmée par e-mail, puis validée ici (établissement Luxyra : confirmée par le gérant lui-même).</div><div id="annBox" style="font-size:14px;color:var(--text3)">Chargement…</div></div>';
}
async function annCharger(){
  var box=document.getElementById("annBox"); if(!box) return;
  var r=await _sb.rpc("annuaire_moderation_liste");
  if(r.error){ box.innerHTML='<div style="color:var(--red)">Erreur : '+saEsc(lxPanne(r.error.message))+'</div>'; return; }
  var d=r.data||{}, sg=d.signalements||[], mq=d.masques||[];
  var ouverts=sg.filter(function(x){return x.statut==="en_attente"||x.statut==="a_valider"||x.statut==="email_a_confirmer";});
  var traites=sg.filter(function(x){return ouverts.indexOf(x)<0;}).slice(0,50);
  function ligne(x,actions){
    return '<tr style="border-top:1px solid var(--border)"><td style="padding:6px 8px;white-space:nowrap;font-size:12px">'+saEsc(lxFmtParis(x.created_at,true))+'</td>'
      +'<td style="padding:6px 8px"><b>'+saEsc(x.nom||"?")+'</b><div style="font-size:12px;color:var(--text3)">'+saEsc(x.ville||"")+' · SIRET '+saEsc(x.siret)+(x.salon_id?' · <span style="color:var(--gold)">Luxyra</span>':'')+(x.masque?' · masqué':'')+'</div></td>'
      +'<td style="padding:6px 8px">'+(x.type==="ferme"?"Fermé ("+lxPl(x.nb_ferme||1,"signalement")+")":"Retrait"+(x.email?' — '+saEsc(x.email):''))+(x.motif?'<div style="font-size:12px;color:var(--text3)">'+saEsc(x.motif)+'</div>':'')+'</td>'
      +'<td style="padding:6px 8px;white-space:nowrap">'+saEsc(ANN_STATUTS[x.statut]||x.statut)+'</td>'
      +'<td style="padding:6px 8px;white-space:nowrap">'+actions+'</td></tr>';
  }
  var h='<h4 style="margin:4px 0 8px">À traiter ('+ouverts.length+')</h4>';
  h+=ouverts.length?'<table style="width:100%;border-collapse:collapse">'+ouverts.map(function(x){ return ligne(x,(x.statut==="email_a_confirmer"?'':'<button class="tb-btn" data-lx-click="annAction(\'valider\','+Number(x.id)+',null)">Masquer</button> ')+'<button class="tb-btn" data-lx-click="annAction(\'rejeter\','+Number(x.id)+',null)">Rejeter</button>'); }).join("")+'</table>':'<div style="color:var(--text3)">Rien à traiter.</div>';
  h+='<h4 style="margin:18px 0 8px">Établissements masqués ('+mq.length+')</h4>';
  h+=mq.length?'<table style="width:100%;border-collapse:collapse">'+mq.map(function(m){ return '<tr style="border-top:1px solid var(--border)"><td style="padding:6px 8px"><b>'+saEsc(m.nom||"?")+'</b><div style="font-size:12px;color:var(--text3)">'+saEsc(m.ville||"")+' · SIRET '+saEsc(m.siret)+'</div></td><td style="padding:6px 8px;font-size:12px;color:var(--text3)">'+saEsc(m.motif||"")+(m.demande_le?' — '+saEsc(new Date(m.demande_le).toLocaleDateString("fr-FR")):'')+'</td><td style="padding:6px 8px;white-space:nowrap"><button class="tb-btn" data-lx-click="annAction(\'restaurer\',null,\''+saJs(m.siret)+'\')">↩ Restaurer</button></td></tr>'; }).join("")+'</table>':'<div style="color:var(--text3)">Aucun.</div>';
  if(traites.length) h+='<h4 style="margin:18px 0 8px">Derniers traités</h4><table style="width:100%;border-collapse:collapse">'+traites.map(function(x){ return ligne(x,saEsc(x.traite_par||"")); }).join("")+'</table>';
  box.innerHTML=h;
}
async function annAction(action,id,siret){
  var lib={valider:"Masquer cet établissement de l'annuaire ?",rejeter:"Rejeter ce signalement (l'établissement reste affiché) ?",restaurer:"Réafficher cet établissement dans l'annuaire ?"}[action];
  if(!lib||!(await lxConfirm(lib))) return;
  var r=await _sb.rpc("annuaire_moderation_action",{p_action:action,p_id:id,p_siret:siret});
  if(r.error){ (await lxAlert(""+r.error.message)); return; }
  if(!r.data||!r.data.ok){ (await lxAlert("Rien n'a été modifié"+(r.data&&r.data.error?" : "+r.data.error:""))); return; }
  await saJournal(null,"ANNUAIRE_"+action.toUpperCase(),"SIRET "+(r.data.siret||siret||"")+(id?" (signalement "+id+")":""));
  annCharger();
}

// ============================================================
// 2026-10-14 : BASE DE CONNAISSANCES DU BOT (support_bot_kb) — éditable ici (admin 2FA, policies is_admin)
// Rappel : faits VÉRIFIÉS dans le code uniquement ; cas à transmettre à un humain : <ESCALATE/>.
// ============================================================
var KB_LIGNES=[];
function rBotKb(){
  setTimeout(kbCharger,30);
  return '<div class="card"><h3>Base de connaissances de l’assistant</h3><div style="font-size:12px;color:var(--text2);margin-bottom:10px;line-height:1.5">Relue à chaque réponse de l’assistant : un changement est pris en compte tout de suite. Uniquement des faits vérifiés dans l’application ; les cas à transmettre à l’équipe contiennent <code>&lt;ESCALATE/&gt;</code>.</div><div style="margin-bottom:10px"><button class="tb-btn" data-lx-click="kbEditer(null)">+ Nouvelle entrée</button></div><div id="kbBox" style="font-size:14px;color:var(--text3)">Chargement…</div></div>';
}
async function kbCharger(){
  var box=document.getElementById("kbBox"); if(!box) return;
  var r=await _sb.from("support_bot_kb").select("cle,titre,ordre,contenu,actif,maj_le").order("ordre",{ascending:true}).order("cle",{ascending:true});
  if(r.error){ box.innerHTML='<div style="color:var(--red)">Erreur : '+saEsc(lxPanne(r.error.message))+'</div>'; return; }
  KB_LIGNES=r.data||[];
  box.innerHTML='<table style="width:100%;border-collapse:collapse">'+KB_LIGNES.map(function(k,i){
    return '<tr style="border-top:1px solid var(--border)'+(k.actif?'':';opacity:.5')+'"><td style="padding:6px 8px;font-family:var(--mono);font-size:12px">'+saEsc(k.cle)+'</td><td style="padding:6px 8px"><b>'+saEsc(k.titre||"")+'</b><div style="font-size:12px;color:var(--text3);max-width:520px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">'+saEsc(String(k.contenu||"").slice(0,200))+'</div></td><td style="padding:6px 8px;font-size:12px">'+saEsc(k.ordre)+'</td><td style="padding:6px 8px;font-size:12px;white-space:nowrap">'+(k.actif?'Actif':'Inactif')+'<div style="color:var(--text3)">'+saEsc(k.maj_le?new Date(k.maj_le).toLocaleDateString("fr-FR"):"")+'</div></td><td style="padding:6px 8px"><button class="tb-btn" data-lx-click="kbEditer('+saNum(i)+')">Modifier</button></td></tr>';
  }).join("")+'</table>';
}
function kbEditer(i){
  var k=(i===null||i===undefined)?null:KB_LIGNES[i];
  var old=document.getElementById("kbModal"); if(old) old.remove();
  var m=document.createElement("div"); m.id="kbModal";
  m.className="mbg"; m.style.zIndex="9999";
  m.innerHTML='<div class="mbox large">'
    +lxFenTitre(k?'Modifier « '+(k.titre||k.cle)+' »':'Nouvelle entrée',"lxRetirerId('kbModal')")
    +'<label style="font-size:12px;color:var(--text2)">Clé (minuscules, chiffres, _)</label><input id="kbCle" maxlength="60" style="width:100%;margin:4px 0 10px"'+(k?' disabled':'')+'>'
    +'<label style="font-size:12px;color:var(--text2)">Titre</label><input id="kbTitre" maxlength="200" style="width:100%;margin:4px 0 10px">'
    +'<div style="display:flex;gap:12px;align-items:center;margin-bottom:10px"><label style="font-size:12px;color:var(--text2)">Ordre <input id="kbOrdre" type="number" style="width:90px"></label><label style="display:inline-flex;gap:8px;align-items:center;min-height:44px"><input id="kbActif" type="checkbox"> Actif</label></div>'
    +'<label style="font-size:12px;color:var(--text2)">Contenu</label><textarea id="kbContenu" rows="14" style="width:100%;margin:4px 0 12px"></textarea>'
    +'<div id="kbErr" style="color:var(--red);font-size:12px;min-height:16px;margin-bottom:8px"></div>'
    +'<div style="display:flex;gap:8px;justify-content:flex-end"><button class="tb-btn" data-lx-click="lxRetirerId(\'kbModal\')">Annuler</button><button class="tb-btn primary" id="kbOk">Enregistrer</button></div></div>';
  document.body.appendChild(m);
  // Valeurs posées par le DOM (jamais concaténées dans le HTML)
  document.getElementById("kbCle").value=k?k.cle:"";
  document.getElementById("kbTitre").value=k?(k.titre||""):"";
  document.getElementById("kbOrdre").value=k?(k.ordre==null?100:k.ordre):100;
  document.getElementById("kbActif").checked=k?!!k.actif:true;
  document.getElementById("kbContenu").value=k?(k.contenu||""):"";
  document.getElementById("kbOk").onclick=function(){ kbEnregistrer(k?k.cle:null); };
}
async function kbEnregistrer(cleOrig){
  var err=document.getElementById("kbErr");
  var cle=(cleOrig||document.getElementById("kbCle").value||"").trim();
  var row={titre:document.getElementById("kbTitre").value.trim(),ordre:parseInt(document.getElementById("kbOrdre").value,10)||100,actif:document.getElementById("kbActif").checked,contenu:document.getElementById("kbContenu").value,maj_le:new Date().toISOString()};
  if(!/^[a-z0-9_]{2,60}$/.test(cle)){ err.textContent="Clé invalide (2 à 60 caractères : a-z, 0-9, _)"; return; }
  if(!row.titre||!row.contenu.trim()){ err.textContent="Titre et contenu obligatoires"; return; }
  var r;
  if(cleOrig) r=await _sb.from("support_bot_kb").update(row).eq("cle",cleOrig).select("cle");
  else { row.cle=cle; r=await _sb.from("support_bot_kb").insert(row).select("cle"); }
  if(r.error||!r.data||!r.data.length){ err.textContent=lxPanne("Non enregistré : "+((r.error&&r.error.message)||"aucune ligne (droits ? double authentification ?)")); return; }
  await saJournal(null,cleOrig?"BOT_KB_MODIFIE":"BOT_KB_AJOUTE",cle);
  var m=document.getElementById("kbModal"); if(m) m.remove();
  kbCharger();
}

// 2026-10-31 (lot A, F4) : date « du jour » et mois à l'heure de Paris (toISOString donnait la veille entre 0 h et 2 h)
function lxJourParis(d){ try{ return new Intl.DateTimeFormat('fr-CA',{timeZone:'Europe/Paris',year:'numeric',month:'2-digit',day:'2-digit'}).format(d?new Date(d):new Date()); }catch(e){ var x=d?new Date(d):new Date(); return x.getFullYear()+'-'+String(x.getMonth()+1).padStart(2,'0')+'-'+String(x.getDate()).padStart(2,'0'); } }
function lxMoisParis(d){ return lxJourParis(d).slice(0,7); }
function saEsc(s){ return String(s==null?"":s).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];}); }
// 2026-10-14 : lecture complète par pages (range) — renvoie {data, error} comme supabase-js
async function saToutLire(page){
  var tout=[], a=0, pas=1000;
  for(var k=0;k<200;k++){
    var r=await lxLireBorne(page(a,a+pas-1));
    if(r.error) return {data: tout.length?tout:null, error:r.error};
    var d=r.data||[]; tout=tout.concat(d);
    if(d.length<pas) break; a+=pas;
  }
  return {data:tout, error:null};
}
// 2026-10-14 : écriture admin VÉRIFIÉE : erreur, ligne réellement modifiée, et valeurs relues (certaines colonnes
// sont remises à l'ancienne valeur sans erreur par la base si la session n'est pas admin 2FA).
async function saMaj(table, patch, id, aRelire, action, details){
  // 2026-10-31 (lot A, S3) : établissements = RPC admin_salon_maj (liste blanche + journal serveur), plus d'écriture directe
  if(table==="salons"){
    // 31/10 (lot B) : UNE ligne de journal écrite par le serveur, avec le nom d'action (plus de journal en double)
    var rs=await _sb.rpc("admin_salon_maj",{p_id:id,p_patch:patch,p_action:action||null,p_details:details||null});
    if(rs.error) throw new Error(rs.error.message);
    if(!rs.data) throw new Error("aucune ligne modifiée (reconnectez-vous)");
    (aRelire||[]).forEach(function(k){ var v=rs.data[k], att=patch[k]; if(String(v==null?"":v)!==String(att==null?"":att)) throw new Error("la valeur de « "+lxChampLib(k)+" » a été refusée"); });
    return rs.data;
  }
  var cols=["id"].concat(aRelire||[]);
  var r=await _sb.from(table).update(patch).eq("id",id).select(cols.join(","));
  if(r.error) throw new Error(r.error.message);
  if(!r.data||!r.data.length) throw new Error("aucune ligne modifiée (droits refusés ou double authentification expirée : reconnectez-vous)");
  (aRelire||[]).forEach(function(k){ var v=r.data[0][k], att=patch[k]; if(String(v==null?"":v)!==String(att==null?"":att)) throw new Error("la valeur de « "+lxChampLib(k)+" » a été refusée"); });
  return r.data[0];
}
// 2026-10-15 : passe par le helper unique lxJournal (journal admin)
async function saJournal(salonId, action, details, avant, apres){
  return lxJournal(action, { salon:salonId||null, cible:salonId?"salons:"+salonId:null, details:details||"", avant:avant, apres:apres });
}
// 2026-10-14 : valeur placée DANS une chaîne JavaScript entre apostrophes d'un attribut data-lx-click="f('…')" :
// échappement JavaScript d'abord (\ ' " retours ligne <), puis HTML (le navigateur décode l'attribut avant le JS).
function saNum(v){ var n=Number(v); return isFinite(n)?String(n):'null'; }
function saJs(v){ return saEsc(String(v==null?"":v).replace(/\\/g,"\\\\").replace(/'/g,"\\'").replace(/"/g,'\\"').replace(/\r\n|\r|\n|\u2028|\u2029/g," ").replace(/</g,"\\x3c")); }
// 26/12/2026 (revue, n° 49) : « 2026-12-26T18:05:55.835Z payout.paid » -> « 26/12/2026 à 19:05 (virement versé) », heure de Paris
var SA_EVENEMENTS={"payout.paid":"virement versé","checkout.session.completed":"paiement terminé","checkout.session.async_payment_succeeded":"paiement confirmé","charge.refunded":"remboursement","charge.dispute.created":"litige ouvert","account.updated":"compte mis à jour","account.application.deauthorized":"compte déconnecté"};
function saDernierEvenement(v){
  var p=String(v||"").trim().split(/\s+/), d=new Date(p[0]); if(isNaN(d)) return String(v||"");
  return d.toLocaleDateString("fr-FR",{timeZone:"Europe/Paris"})+" à "+d.toLocaleTimeString("fr-FR",{timeZone:"Europe/Paris",hour:"2-digit",minute:"2-digit"})+(p[1]?" ("+(SA_EVENEMENTS[p[1]]||"autre évènement")+")":"");
}
// Statuts renvoyés par Stripe : libellé affiché seulement, la valeur n'est jamais modifiée
var LX_STATUTS_STRIPE={active:"Actif",trialing:"En essai",past_due:"Impayé",unpaid:"Impayé",canceled:"Résilié",incomplete:"Incomplet",incomplete_expired:"Expiré",paused:"En pause",succeeded:"Réussi",success:"Réussi",failed:"Échoué",failure:"Échoué",pending:"En attente",processing:"En cours",in_progress:"En cours",queued:"En attente",completed:"Terminé",cancelled:"Annulé",enabled:"Activée",disabled:"Désactivée",paid:"Payé",open:"Impayé",void:"Annulé",draft:"Brouillon",uncollectible:"Irrécouvrable",in_transit:"En route",requires_action:"Action attendue",requires_payment_method:"Moyen de paiement attendu",requires_capture:"Empreinte en attente",needs_response:"Réponse attendue",under_review:"En cours d’examen",won:"Gagné",lost:"Perdu",warning_needs_response:"Réponse attendue",warning_under_review:"En cours d’examen",warning_closed:"Clos"};
function lxStatutStripe(s){ return LX_STATUTS_STRIPE[String(s||"")]||String(s||"—"); }
var SA_FORFAIT={essentiel:"Essentiel",pro:"Pro",pro_fondateur:"Pro Fondateur",autre:"Autre"};
function saCarte(t,v,sub,c){ return '<div class="kpi" style="flex:1;min-width:150px"><div class="kpi-label">'+t+'</div><div class="kpi-value"'+(c?' style="color:'+c+'"':'')+'>'+v+'</div>'+(sub?'<div class="kpi-sub">'+sub+'</div>':'')+'</div>'; }

function rStripe(){
  setTimeout(saChargerOverview,0);
  return '<div id="saOverview" style="color:var(--text2)">Chargement des données Stripe…</div>';
}
async function saChargerOverview(){
  var el=document.getElementById("saOverview"); if(!el) return;
  var d=await saApi({op:"overview"});
  if(d.error){ el.innerHTML='<div style="color:var(--red)">'+saEsc(d.error)+'</div><button type="button" class="tb-btn" style="margin-top:8px" data-lx-click="saChargerOverview()">Réessayer</button>'; return; }
  var a=d.abonnements||{}, f=a.par_forfait||{}; if(d.revenu) lxRevenuPoser(d.revenu); // 26/12/2026 (n° 18) : même relevé pour les trois écrans
  var h='<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px"><div style="font-size:12px;color:var(--text2)">Stripe en mode <b style="color:'+(d.mode==="live"?"var(--green)":"var(--orange)")+'">'+(d.mode==="live"?"réel":"test")+'</b></div><div style="display:flex;gap:6px"><button class="tb-btn" data-lx-click="saExportFactures()">Exporter les factures</button><button class="tb-btn" data-lx-click="saChargerOverview()">'+lxIc('relire')+'Actualiser</button></div></div>';
  h+='<div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:16px">';
  h+=a.mrr==null?saCarte("Revenu mensuel","—",saEsc("chiffre non affiché plutôt que faux"+(d.revenu&&d.revenu.erreur?" : "+d.revenu.erreur:""))):saCarte("Revenu mensuel",saE(a.mrr),"abonnements facturés, remises déduites"+(d.revenu?" · "+saE(d.revenu.avant_remise)+" avant remise":""),"var(--gold)");
  h+=saCarte("Abonnés actifs",a.actifs||0,"Essentiel "+(f.essentiel||0)+" · Pro "+(f.pro||0)+" · Fondateur "+(f.pro_fondateur||0)+(a.incomplet?" · liste lue en partie":""));
  h+=saCarte("Ce mois-ci","+"+(a.nouveaux_mois||0)+" / −"+(a.departs_mois||0),"nouveaux / départs");
  h+=saCarte("Impayés",a.impayes||0,lxPl(a.fin_de_periode||0,"résiliation programmée"),(a.impayes?"var(--red)":null));
  h+=saCarte("Solde Stripe",saE(d.solde&&d.solde.disponible),"+ "+saE(d.solde&&d.solde.en_attente)+" en attente");
  h+='</div>';
  // Paiements des clients : sur le compte du salon (charges directes)
  var pc=d.paiements_clientes||{};
  h+='<div class="card" style="margin-bottom:14px;border-left:4px solid '+(pc.charges_directes?'var(--green)':'var(--orange)')+'"><h3>Paiements des clients</h3>';
  h+='<div style="font-size:14px">'+(pc.charges_directes?'Encaissés <b>directement sur le compte Stripe de chaque établissement</b> (frais et litiges chez l’établissement, rien sur le compte Luxyra).':'Encore en <b>ancien mode</b> : ils transitent par le compte Luxyra (frais Stripe à la charge de Luxyra). Bascule prévue.')+'</div>';
  h+='<div style="font-size:12px;color:var(--text2);margin-top:4px">Liaison avec Stripe (comptes des établissements) : '+(pc.webhook_connect?'<b style="color:var(--green)">active</b>':'<b style="color:var(--orange)">non trouvée dans la liste de Stripe</b>')+(pc.dernier_evenement?' · dernier évènement reçu : <b>'+saEsc(saDernierEvenement(pc.dernier_evenement))+'</b>':' · aucun évènement reçu pour l\'instant')+'</div>';
  if((pc.webhooks||[]).length){ h+='<div style="font-size:12px;color:var(--text2);margin-top:6px">Liaisons connues de Stripe :'; pc.webhooks.forEach(function(w){ h+='<div>• '+saEsc(lxStatutStripe(w.statut))+', '+lxPl(w.evenements,'type d’évènement suivi','types d’évènements suivis')+'<details><summary class="lx-mini">Détail technique</summary><div class="lx-code">'+saEsc(w.url)+' : '+saEsc((w.liste||[]).join(", "))+'</div></details></div>'; }); h+='</div>'; }
  h+='</div>';
  // Litiges
  h+='<div class="card" style="margin-bottom:14px"><h3>Litiges à traiter ('+(d.litiges||[]).length+')</h3>';
  if(!(d.litiges||[]).length) h+='<div style="font-size:12px;color:var(--text2)">Aucun litige en cours</div>';
  (d.litiges||[]).forEach(function(x){ h+='<div style="display:flex;justify-content:space-between;gap:8px;padding:6px 0;border-top:1px solid var(--border);font-size:14px"><span>'+saE(x.montant)+' · '+saEsc({fraudulent:'paiement contesté comme frauduleux',duplicate:'payé deux fois',product_not_received:'prestation non reçue',product_unacceptable:'prestation contestée',subscription_canceled:'abonnement résilié',unrecognized:'paiement non reconnu',general:'motif général',credit_not_processed:'remboursement attendu'}[x.raison]||x.raison)+' · <b style="color:var(--red)">réponse avant le '+saD(x.echeance)+'</b></span><a href="https://dashboard.stripe.com/disputes/'+saEsc(x.id)+'" target="_blank" rel="noopener noreferrer" style="color:var(--gold)">Répondre dans Stripe</a></div>'; });
  h+='</div>';
  // Factures impayées
  h+='<div class="card" style="margin-bottom:14px"><h3>Factures d\'abonnement impayées ('+(d.factures_impayees||[]).length+')</h3>';
  if(!(d.factures_impayees||[]).length) h+='<div style="font-size:12px;color:var(--text2)">Aucune</div>';
  (d.factures_impayees||[]).forEach(function(x){
    h+='<div style="display:flex;justify-content:space-between;gap:8px;align-items:center;padding:6px 0;border-top:1px solid var(--border);font-size:14px"><span><b>'+saEsc(x.salon)+'</b> · '+saE(x.montant)+' · '+lxPl(x.tentatives||0,'tentative')+(x.prochaine?' · prochaine le '+saD(x.prochaine):'')+'</span><span style="display:flex;gap:6px">';
    if(x.url) h+='<a class="dp-btn" style="font-size:12px" href="'+saEsc(x.url)+'" target="_blank" rel="noopener noreferrer">Voir</a>';
    if(x.salon_id) h+='<button class="dp-btn" data-lx-click="saRelancer(\''+saJs(x.salon_id)+'\',\''+saJs(x.id)+'\',true)">Relancer le prélèvement</button>';
    h+='</span></div>';
  });
  h+='</div>';
  // Virements
  h+='<div class="card" style="margin-bottom:14px"><h3>Virements vers le compte bancaire de Luxyra</h3>';
  if(!(d.virements||[]).length) h+='<div style="font-size:12px;color:var(--text2)">Aucun virement</div>';
  (d.virements||[]).forEach(function(x){ h+='<div style="display:flex;justify-content:space-between;padding:4px 0;border-top:1px solid var(--border);font-size:14px"><span>'+saD(x.arrivee)+'</span><span>'+saE(x.montant)+' · '+saEsc(x.statut==="paid"?"versé":x.statut==="in_transit"?"en cours":x.statut)+'</span></div>'; });
  h+='</div>';
  // Comptes Stripe des salons
  h+='<div class="card"><h3>Comptes Stripe des établissements (paiements en ligne)</h3>';
  if(!(d.salons_connect||[]).length) h+='<div style="font-size:12px;color:var(--text2)">Aucun établissement</div>';
  (d.salons_connect||[]).forEach(function(x){ h+='<div class="dp-field"><button type="button" class="lx-lien nom" data-lx-click="openD(\''+saJs(x.id)+'\')">'+saEsc(x.nom)+'</button><span>'+saEsc({active:"Actif",pending_verification:"En vérification",incomplete:"Incomplet",not_started:"Non configuré",pending:"En cours",restricted:"Limité"}[x.statut]||lxStatutStripe(x.statut))+'</span></div>'; });
  h+='</div>';
  el.innerHTML=h;
}

// --- Bloc « Gestion Stripe » dans la fiche d'un salon ---
// ===== GESTES COMMERCIAUX (29/12/2026, lot 4, n° 84) : les quatre commandes réunies, et ce qui a déjà été accordé =====
// Présentation seulement : chaque bouton appelle l'opération existante (lxOfferMonths, saRemise, saveFreePlan, asAction). Source du tableau : journal
// des actions ; l'état lu chez Stripe (« Gestion Stripe ») précise la remise dès qu'il est chargé.
window._GC={};
var GC_ACTIONS=["OFFER_MONTHS","STRIPE_REMISE","STRIPE_REMISE_RETIREE","PLAN_OFFERT","PLAN_OFFERT_RETIRE","TRIAL_EXTEND","ESSAI_PROLONGE"];
function gcMoisPlus(j,n){ var d=new Date(j+"T12:00:00Z"), x=d.getUTCDate(); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth()+n); d.setUTCDate(Math.min(x,new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate())); return d.toISOString().slice(0,10); }
// L : lignes du journal, de la plus récente à la plus ancienne ; st : {remises:[…]} lu chez Stripe, ou null
function gcLire(s,L,st){
  var auj=lxJourParis(), R=[], suiteR=null, suiteP=null, essaiVu=false, stLu=false, moisVu=false;
  L.forEach(function(x){
    var d=String(x.details||""), le=lxJourParis(x.timestamp_action), a=x.action, m, o={le:le,fin:null,finTxt:"",motif:"",etat:"fini",etatTxt:"Terminé"}, encours=function(){ o.etat="cours"; o.etatTxt="En cours"; };
    if(a==="STRIPE_REMISE_RETIREE"){ suiteR=suiteR||"Retirée le "+fmtD(le); return; }
    if(a==="PLAN_OFFERT_RETIRE"){ suiteP=suiteP||"Retiré le "+fmtD(le); return; }
    if(a==="STRIPE_REMISE"){
      o.geste="Remise"; o.type="remise"; m=/^(?:Geste Luxyra )?([\d.,]+) ?(%|€)(?: — (.*?))? \((once|repeating|forever)(?: (\d+) mois)?\)/.exec(d);
      if(!m){ o.detail=lxDetailLib(d,a)||"—"; o.etat="flou"; o.etatTxt="À vérifier"; if(suiteR){ o.etat="fini"; o.etatTxt=suiteR; } suiteR=suiteR||"Remplacée"; R.push(o); return; }
      o.valeur=m[1].replace(".",",")+"\u00a0"+m[2]; o.motif=m[3]||""; o.detail=o.valeur+(m[4]==="once"?" sur une facture":m[4]==="forever"?" sans limite de durée":" pendant "+m[5]+" mois");
      if(m[4]==="repeating") o.fin=gcMoisPlus(le,Number(m[5])); o.finTxt=m[4]==="once"?"Une facture":m[4]==="forever"?"Sans limite":"";
      if(suiteR) o.etatTxt=suiteR;
      else if(st&&!stLu){ stLu=true; if((st.remises||[]).length){ var nj=d.slice(0,d.search(/ \((once|repeating|forever)/)).trim(), ns=String(st.remises[0].nom||"").trim(); if(ns&&ns===nj){ encours(); if(st.remises[0].fin) o.fin=String(st.remises[0].fin).slice(0,10); } else { o.etat="flou"; o.etatTxt="À vérifier"; } } } // une autre remise chez Stripe : celle du journal n'est pas dite « en cours »
      else if(m[4]==="forever"||(o.fin&&o.fin>=auj)) encours();
      else if(m[4]==="once"){ o.etat="flou"; o.etatTxt="À vérifier"; } // seul Stripe sait si la facture est passée
      suiteR="Remplacée"; R.push(o); return;
    }
    if(a==="OFFER_MONTHS"){ o.geste="Mois offerts"; o.type="mois"; m=/\+(\d+) mois/.exec(d); var f=/(\d{4}-\d\d-\d\d)/.exec(d); if(m&&m[1]==="1") o.geste="Mois offert"; o.valeur=m?m[1]+"\u00a0mois":""; o.detail=m?o.valeur+", facture repoussée":lxDetailLib(d,a); o.fin=f?f[1]:null; if(o.fin&&o.fin>auj){ if(moisVu) o.etatTxt="Prolongé ensuite"; else if(s.stripeSub&&s.status!=="cancelled"&&!s.fermeLe) encours(); else { o.etat="flou"; o.etatTxt="À vérifier"; } } moisVu=true; R.push(o); return; }
    if(a==="PLAN_OFFERT"){
      o.geste="Plan offert"; o.type="plan"; m=/^(pro|essential)\b(?: jusqu'au (\d{4}-\d\d-\d\d))?/.exec(d); o.valeur=m?(m[1]==="pro"?"Pro":"Essentiel"):""; o.fin=m&&m[2]||null; o.finTxt=m&&!m[2]?"Sans limite":""; o.detail=m?"Forfait "+o.valeur+(m[2]?"":", sans limite de durée"):lxDetailLib(d,a);
      if(suiteP) o.etatTxt=suiteP; else if(lxOffreEnCours(s)){ encours(); o.fin=s.freeUntil?String(s.freeUntil).slice(0,10):null; o.finTxt=s.freeUntil?"":"Sans limite"; } suiteP="Remplacé"; R.push(o); return; } // offre en cours : la date est celle de la fiche
    o.geste="Essai prolongé"; o.type="essai"; m=/\+ ?(\d+) j/.exec(d); o.valeur=m?m[1]:""; o.detail=m?lxPl(Number(m[1]),"jour")+" de plus":lxDetailLib(d,a)||"—";
    if(x.apres&&x.apres.trial_end) o.fin=lxJourParis(x.apres.trial_end); else if(!essaiVu&&s.status==="trial"&&s.trialEnd) o.fin=lxJourParis(s.trialEnd);
    if(s.status==="trial"&&o.fin&&o.fin>=auj){ if(essaiVu) o.etatTxt="Prolongé ensuite"; else encours(); } essaiVu=true; R.push(o);
  });
  return R;
}
function gcEnCours(s,R,st){
  var C=R.filter(function(o){ return o.etat==="cours"; }), T=C.map(function(o){ var j=o.fin?" jusqu’au "+fmtD(o.fin):"";
    return o.type==="remise"?"remise de "+(o.valeur||"montant non lu")+(j||(o.finTxt==="Une facture"?" sur une facture":" sans limite de durée")):o.type==="mois"?o.valeur+" "+(/^1\D/.test(o.valeur)?"offert":"offerts")+", prochaine facture le "+fmtD(o.fin):o.type==="plan"?"forfait "+(o.valeur||"")+" offert"+(s.freeUntil?" jusqu’au "+fmtD(s.freeUntil):" sans limite de durée"):"essai prolongé"+j; });
  if(lxOffreEnCours(s)&&!C.some(function(o){ return o.type==="plan"; })) T.push("forfait "+(s.plan==="pro"?"Pro":"Essentiel")+" offert"+(s.freeUntil?" jusqu’au "+fmtD(s.freeUntil):" sans limite de durée")); // accordé avant la tenue du journal
  if(st&&(st.remises||[]).length&&!C.some(function(o){ return o.type==="remise"; })) T.push("remise « "+st.remises[0].nom+" »"+(st.remises[0].fin?" jusqu’au "+fmtD(st.remises[0].fin):""));
  return T;
}
function gcBloc(s){
  window._GC[s.id]={}; // fiche rouverte : tout est relu
  var c=function(i,t,x,etat,cmd){ return '<div class="gc-c"><div class="gc-t">'+lxIc(i)+'<b>'+t+'</b></div><div class="lx-mini">'+x+'</div>'+etat+'<div class="gc-a">'+cmd+'</div></div>'; }, id=saJs(s.id), sans='<div class="lx-mini">Indisponible sans abonnement Stripe.</div>', essai=s.status==="trial"&&!s.fermeLe;
  var opt='<label class="gc-k"><input type="checkbox" id="dpFree"'+(s.isFree?' checked':'')+'> Plan offert</label><div class="gc-s"><label class="lx-ch">Forfait offert<select id="dpFreePlan"><option value="essential"'+(s.plan==="essential"?" selected":"")+'>Essentiel</option><option value="pro"'+(s.plan==="pro"?" selected":"")+'>Pro</option></select></label>'
    +'<label class="lx-ch">Durée<select id="dpFreeDur">'+(s.isFree&&s.freeUntil?(lxOffreEnCours(s)?'<option value="garder" selected>Garder la date actuelle ('+saEsc(fmtD(s.freeUntil))+')</option>':'<option value="" selected>Terminée le '+saEsc(fmtD(s.freeUntil))+' : choisir une durée</option>'):'')+'<option value="unlimited"'+(s.isFree&&!s.freeUntil?" selected":"")+'>Sans limite</option><option value="1m"'+(s.isFree?"":" selected")+'>1 mois</option><option value="3m">3 mois</option><option value="6m">6 mois</option><option value="1y">1 an</option></select></label></div>';
  return '<div class="dp-section gc"><div class="dp-label">'+lxIc('cadeau')+'Gestes commerciaux</div><div id="gcInfo-'+s.id+'"></div><div class="gc-g">'
    +c('cadeau','Offrir des mois','La prochaine facture est repoussée d’autant.',s.stripeSub?'':sans,s.stripeSub?'<button type="button" class="dp-btn" data-lx-click="lxOfferMonths(\''+id+'\')">Offrir des mois</button>':'')
    +c('euro','Remise','En pourcentage ou en euros, sur une ou plusieurs factures.','<div class="gc-e" id="gcRem-'+s.id+'">'+(s.stripeSub?'':sans)+'</div>',s.stripeSub?'<button type="button" class="dp-btn" data-lx-click="saRemise(\''+id+'\')">Appliquer une remise</button><span id="gcRet-'+s.id+'" class="gc-r"></span>':'')
    +c('carte','Plan offert',s.stripeSub?'Le prélèvement est mis en pause pendant l’offre.':'L’établissement utilise Luxyra sans abonnement pendant l’offre.',opt,'<button type="button" class="dp-btn success" data-lx-click="saveFreePlan(\''+id+'\')">Enregistrer le plan offert</button>')
    +c('horloge','Prolonger l’essai','Possible seulement pendant l’essai gratuit.','<div class="gc-e lx-mini">'+(essai?(s.trialEnd?'Essai '+(lxJoursRestants(s.trialEnd)>0?'en cours jusqu’au ':'terminé le ')+fmtD(s.trialEnd)+'.':''):s.fermeLe?'Établissement fermé.':s.stripeSub?'Essai terminé : cet établissement est abonné.':'Cet établissement n’est pas en essai.')+'</div>',[7,14,30].map(function(j){ return '<button type="button" class="dp-btn"'+(essai?' data-lx-click="asAction(\''+id+'\',\'essai'+j+'\')"':' disabled')+'>'+j+' jours</button>'; }).join(''))
    +'</div><div id="gcLog-'+s.id+'"><div class="lx-mini" style="margin-top:14px">Lecture des gestes déjà accordés…</div></div></div>';
}
async function gcCharger(id){
  if(!document.getElementById("gcLog-"+id)) return; var r; try{ r=await lxLireBorne(_sb.from("admin_log").select("id,timestamp_action,action,details,apres").eq("salon_id",id).in("action",GC_ACTIONS).order("timestamp_action",{ascending:false}).limit(200)); }catch(e){ r={error:e}; }
  var G=window._GC[id]=window._GC[id]||{}; G.err=r.error||null; if(!r.error) G.log=r.data||[]; gcMaj(id);
}
function gcMaj(id){
  var s=gSalon(id), G=window._GC[id]||{}, z=document.getElementById("gcLog-"+id); if(!s||!z) return;
  var st=G.stripe||null, R=gcLire(s,G.log||[],st), T=gcEnCours(s,R,st), i=document.getElementById("gcInfo-"+id), rem=R.filter(function(o){ return o.type==="remise"&&o.etat==="cours"; })[0], reste=st?(st.remises||[]).length>0:!!rem;
  if(i&&G.log) i.innerHTML='<div class="lx-info gc-i'+(T.length?' ok':'')+'">'+(T.length?'<b>'+lxPl(T.length,"geste")+' en cours :</b> '+saEsc(T.join(" ; "))+'. '+(reste?'Une nouvelle remise remplacerait l’actuelle ; un autre geste s’y ajouterait.':'Un nouveau geste s’y ajouterait.'):(s.stripeSub&&!st?'Aucun geste en cours au journal des actions.':'Aucun geste en cours.'))+'</div>';
  if(s.stripeSub){ var e=document.getElementById("gcRem-"+id), b=document.getElementById("gcRet-"+id);
    if(e) e.innerHTML=(reste?'<span class="badge badge-green">En cours</span> '+saEsc(rem?rem.valeur+(rem.fin?" jusqu’au "+fmtD(rem.fin):rem.finTxt==="Une facture"?" sur une facture":" sans limite de durée"):st.remises[0].nom+(st.remises[0].fin?" jusqu’au "+fmtD(st.remises[0].fin):"")):st?'<span class="lx-mini">Aucune remise en cours chez Stripe.</span>':'')+(st?'':'<div><button type="button" class="lx-lien" data-lx-click="saChargerSalon(\''+saJs(id)+'\')">Vérifier chez Stripe</button></div>');
    if(b) b.innerHTML=reste?'<button type="button" class="dp-btn" data-lx-click="lxSaAction(\''+saJs(id)+'\',\'retirer_coupon\',\'Retirer la remise de cet établissement ?\')">Retirer la remise</button>':''; }
  if(G.err){ z.innerHTML=lxErreurLecture("gestes déjà accordés à cet établissement","gcCharger('"+saJs(id)+"')",G.err); return; }
  z.innerHTML='<div class="gc-h"><b>Déjà accordé à cet établissement</b> <span class="lx-mini">'+(R.length?lxPl(R.length,"geste")+' au journal des actions':'')+'</span></div>'+(R.length?'<div class="table-wrap" style="margin:0"><table><tr><th>Accordé le</th><th>Geste</th><th>Détail</th><th>Prend fin le</th><th>Motif</th><th>État</th></tr>'
    +R.map(function(o){ return '<tr><td>'+(/^\d{4}-\d\d-\d\d$/.test(o.le)?fmtD(o.le):'—')+'</td><td><b>'+saEsc(o.geste)+'</b></td><td>'+saEsc(o.detail)+'</td><td>'+(/^\d{4}-\d\d-\d\d$/.test(o.fin||'')?fmtD(o.fin):saEsc(o.finTxt||"—"))+'</td><td>'+saEsc(o.motif||"—")+'</td><td><span class="badge badge-'+({cours:"green",flou:"orange",fini:"gris"}[o.etat])+'">'+saEsc(o.etatTxt)+'</span></td></tr>'; }).join('')+'</table></div>':'<div class="lx-mini">Aucun geste noté au journal des actions.</div>');
}
function saBlocSalon(s){
  if(!s.stripeSub&&!s.stripeCust&&!s.connectId) return '';
  return '<div class="dp-section"><div class="dp-label">'+lxIc('reglage')+'Gestion Stripe</div><div id="saSalon-'+s.id+'"><button class="dp-btn" style="width:100%" data-lx-click="saChargerSalon(\''+saJs(s.id)+'\')">Charger abonnement, factures et paiements</button></div></div>';
}
async function saChargerSalon(id){
  var el=document.getElementById("saSalon-"+id); if(!el) return;
  el.innerHTML='<div style="font-size:12px;color:var(--text2)">Chargement…</div>';
  var d=await saApi({op:"salon",salon_id:id});
  if(d.error){ el.innerHTML='<div style="color:var(--red)">'+saEsc(d.error)+'</div><button type="button" class="dp-btn" style="margin-top:8px" data-lx-click="saChargerSalon(\''+saJs(id)+'\')">Réessayer</button>'; return; }
  var h='';
  (window._GC[id]=window._GC[id]||{}).stripe=d.abonnement?{remises:d.abonnement.remises||[]}:null; gcCharger(id); // la remise en cours, lue chez Stripe, précise le tableau des gestes
  var ab=d.abonnement, ouiNon=function(v,o,n){ return '<span style="color:var(--'+(v?'green':'red')+')">'+(v?o:n)+'</span>'; };
  if(ab){
    if(ab.pause) h+='<div class="dp-field"><span class="k">Prélèvement</span><span class="v" style="color:var(--orange);font-weight:700">En pause'+(ab.pause.reprise_le?' jusqu\'au '+saD(ab.pause.reprise_le):'')+'</span></div>';
    h+='<div class="dp-field"><span class="k">Abonnement</span><span class="v"><b>'+saEsc(SA_FORFAIT[ab.forfait]||ab.forfait)+'</b> · '+(ab.mensuel===null?'montant non lu (remise illisible)':saE(ab.mensuel)+' par mois')+' · '+saEsc(lxStatutStripe(ab.statut).toLowerCase())+'</span></div>';
    h+='<div class="dp-field"><span class="k">Prochaine échéance</span><span class="v">'+saD(ab.fin_periode)+(ab.annule_fin_periode?' <b style="color:var(--red)">(résiliation programmée)</b>':'')+'</span></div>';
    if(ab.essai_jusqu) h+='<div class="dp-field"><span class="k">Offert jusqu\'au</span><span class="v">'+saD(ab.essai_jusqu)+'</span></div>';
    (ab.remises||[]).forEach(function(r){ h+='<div class="dp-field"><span class="k">Remise</span><span class="v">'+saEsc(r.nom)+(r.fin?' (jusqu\'au '+saD(r.fin)+')':'')+'</span></div>'; });
    h+='<div style="display:flex;gap:6px;flex-wrap:wrap;margin:8px 0">';
    h+='<button class="dp-btn" data-lx-click="saForfait(\''+saJs(id)+'\',\''+saJs(ab.forfait)+'\')">Changer de forfait</button>';
    if(ab.annule_fin_periode) h+='<button class="dp-btn success" data-lx-click="lxSaAction(\''+saJs(id)+'\',\'reprendre\',\'Annuler la résiliation programmée ? L\\\'abonnement continuera normalement.\')">Annuler la résiliation</button>';
    else h+='<button class="dp-btn danger" data-lx-click="lxSaAction(\''+saJs(id)+'\',\'annuler_fin_periode\',\'Résilier cet abonnement à la fin de la période payée ('+saD(ab.fin_periode)+') ?\',true)">Résilier en fin de période</button>';
    h+='</div>';
  }
  if((d.factures||[]).length){
    h+='<div style="font-weight:600;margin:16px 0 4px">Factures Luxyra</div>';
    d.factures.forEach(function(f){
      var st={paid:"payée",open:"<b style='color:var(--red)'>impayée</b>",void:"annulée",draft:"brouillon",uncollectible:"irrécouvrable"}[f.statut]||saEsc(f.statut);
      h+='<div class="dp-field"><span>'+saD(f.date)+' · '+saEsc(f.numero||"")+' · '+saE(f.statut==="paid"?f.paye:f.du)+' · '+st+'</span><span style="display:flex;gap:4px">';
      if(f.pdf) h+='<a class="dp-btn" href="'+saEsc(f.pdf)+'" target="_blank" rel="noopener noreferrer">PDF</a>';
      if(f.statut==="open") h+='<button class="dp-btn" data-lx-click="saRelancer(\''+saJs(id)+'\',\''+saJs(f.id)+'\')">Relancer</button>';
      if(f.statut==="paid"&&f.payment_intent) h+='<button class="dp-btn" data-lx-click="saRembourser(\''+saJs(id)+'\',\''+saJs(f.payment_intent)+'\','+Number(f.paye)+',\'abonnement Luxyra\')">Rembourser</button>';
      h+='</span></div>';
    });
  }
  var c=d.connect;
  if(c){
    h+='<div style="font-weight:600;margin:16px 0 4px">Compte Stripe de l’établissement</div>';
    h+='<div class="dp-field"><span class="k">Encaissements</span><span class="v">'+ouiNon(c.encaissements,'Actifs','Inactifs')+'</span></div><div class="dp-field"><span class="k">Virements</span><span class="v">'+ouiNon(c.virements,'Actifs','Inactifs')+'</span></div><div class="dp-field"><span class="k">Dossier</span><span class="v">'+ouiNon(c.dossier_envoye,'Envoyé','Non envoyé')+'</span></div>';
    if(c.blocage) h+='<div style="font-size:12px;color:var(--red)">Blocage : '+saEsc(c.blocage)+'</div>';
    if((c.en_retard||[]).length) h+='<div style="font-size:12px;color:var(--red)">En retard : '+saEsc(c.en_retard.join(", "))+'</div>';
    if((c.a_fournir||[]).length) h+='<div style="font-size:12px;color:var(--orange)">À fournir : '+saEsc(c.a_fournir.join(", "))+'</div>';
    if(!c.encaissements||!c.virements||(c.a_fournir||[]).length) h+='<button class="dp-btn" style="margin-top:6px" data-lx-click="saLienInscription(\''+saJs(id)+'\')">Lien pour terminer son inscription Stripe</button>';
    var P=d.paiements_clientes||[];
    h+='<div style="font-weight:600;margin:16px 0 4px">Paiements des clients sur 90 jours : '+lxNb(P.length)+'</div>';
    P.forEach(function(p){
      var stl={succeeded:"payé",requires_capture:"empreinte en attente",canceled:"annulé",processing:"en cours"}[p.statut]||saEsc(p.statut);
      h+='<div class="dp-field"><span>'+saD(p.date)+' · '+saE(p.montant)+' · '+saEsc(p.type||"")+' · '+stl+(p.rembourse?' · <b>remboursé '+saE(p.rembourse)+'</b>':'')+'<br><span style="color:var(--text2)">'+saEsc(p.description).slice(0,90)+'</span></span>';
      if(p.statut==="succeeded"&&p.rembourse<p.montant) h+='<button class="dp-btn" data-lx-click="saRembourser(\''+saJs(id)+'\',\''+saJs(p.id)+'\','+(p.montant-p.rembourse)+',\'paiement d\\\'un client (repris sur le compte de l’établissement)\')">Rembourser</button>';
      h+='</div>';
    });
  }
  if(!h) h='<div style="font-size:12px;color:var(--text2)">Aucune donnée Stripe pour cet établissement.</div>';
  h+='<button class="dp-btn" style="width:100%;margin-top:10px" data-lx-click="saChargerSalon(\''+saJs(id)+'\')">'+lxIc('relire')+'Actualiser</button>';
  el.innerHTML=h;
}
async function saAction(id,body,question,danger){
  if(question && !(await lxConfirm((danger?"":"")+question))) return;
  body.salon_id=id;
  var m=(await lxSaisie("Motif (gardé dans le journal) :","")); if(m===null) return; body.motif=m;
  var d=await saApi(body);
  if(d.error) (await lxAlert(lxEchecTexte(d))); else (await lxAlert("Fait"));
  saChargerSalon(id);
}
async function saRemise(id){
  var t=(await lxSaisie("Remise : saisissez un pourcentage (par exemple 50 %) ou un montant en euros (par exemple 5 €)","50%")); if(t===null) return;
  var pct=/%/.test(t)?parseFloat(String(t).replace(",",".")):0, mt=/€|eur/i.test(t)?parseFloat(String(t).replace(",",".")):0; if(pct) mt=0;
  if(!(pct>0&&pct<=100) && !(mt>0)){ await lxAlert("Indiquez un pourcentage (ex. 50%) ou un montant en euros (ex. 5€)."); return; } // 31/10 contre-audit
  var dur=await lxChoix("Durée de la remise :",[["1","Une seule facture"],["2","Plusieurs mois"],["3","Pour toujours"]],{titre:"Remise"}); if(dur===null) return;
  var body={op:"coupon",pourcentage:pct||0,montant:mt||0,duree:dur==="3"?"forever":dur==="2"?"repeating":"once"};
  if(dur==="2"){ var n=await lxChoix("Pendant combien de mois ?",[[2,"2 mois"],[3,"3 mois"],[6,"6 mois"],[12,"12 mois"]],{titre:"Remise"}); if(n===null) return; body.mois=n; }
  saAction(id,body,"Appliquer "+(pct?pct+" %":saE(mt))+" de remise ("+(body.duree==="once"?"1 facture":body.duree==="forever"?"pour toujours":body.mois+" mois")+") ?");
}
function saForfait(id,actuel){
  var cible=(actuel==="essentiel")?"pro":"essential";
  saAction(id,{op:"changer_forfait",plan:cible},"Passer cet établissement au forfait "+(cible==="pro"?"Pro (tarif Fondateur s'il reste des places)":"Essentiel (le site et la réservation en ligne seront coupés)")+" ? La différence est calculée au prorata par Stripe.",true);
}
async function saRelancer(id,fid,depuisOverview){
  if(!(await lxConfirm("Relancer maintenant le prélèvement de cette facture ?"))) return;
  var d=await saApi({op:"relancer_facture",salon_id:id,facture_id:fid});
  (await lxAlert(d.error?lxEchecTexte(d):"Facture payée"));
  if(depuisOverview) saChargerOverview(); else saChargerSalon(id);
}
async function saRembourser(id,pi,max,nature){
  var m=(await lxSaisie("Rembourser un "+nature+".\nMontant à rembourser (maximum "+saE(max)+") :",String(max).replace(".",","))); if(m===null) return;
  var mt=parseFloat(String(m).replace(",",".")); if(!(mt>0)||mt>max+0.001){ (await lxAlert("Montant invalide")); return; }
  var motif=(await lxSaisie("Motif du remboursement (obligatoire) :","")); if(!motif) return;
  if(!(await lxConfirm("Confirmer le remboursement de "+saE(mt)+" ? Action irréversible."))) return;
  var d=await saApi({op:"rembourser",salon_id:id,payment_intent:pi,montant:mt,motif:motif,reste_vu:(/^abonnement/.test(String(nature||""))?undefined:max)}); /* 01/11 : reste affiché contrôlé par le serveur (paiements clients) ; factures d'abonnement : le montant affiché est le total payé, le serveur relit Stripe (verrou + relecture) */
  (await lxAlert(d.error?(d.reseau?"Résultat inconnu : la réponse n’est pas arrivée. Le remboursement a peut-être été fait : vérifiez ce paiement (ci-dessous ou dans Stripe) avant de recommencer.":""+d.error):""+saE(d.montant)+" remboursés",d.reseau?{titre:"Remboursement à vérifier"}:undefined));
  saChargerSalon(id);
}
async function saLienInscription(id){
  var d=await saApi({op:"lien_inscription",salon_id:id});
  if(d.error){ (await lxAlert(""+d.error)); return; }
  try{ await navigator.clipboard.writeText(d.url); }catch(e){}
  (await lxSaisie("Lien copié (valable quelques minutes) — à envoyer à l’établissement :",d.url));
}

async function lxOfferMonths(salonId){
  var n=await lxChoix("Offrir combien de mois à cet établissement ?\n\nCela REPOUSSE sa prochaine échéance Stripe d'autant (aucune facture pendant ces mois). À utiliser uniquement pour un établissement réellement abonné payant.",[[1,"1 mois"],[2,"2 mois"],[3,"3 mois"],[6,"6 mois"],[12,"12 mois"]],{titre:"Offrir des mois"});
  if(n===null) return;
  if(!(await lxConfirm("Confirmer : offrir "+n+" mois ? La prochaine facture Stripe de l'établissement sera repoussée de "+n+" mois.",{ok:"Offrir "+n+" mois"}))) return;
  try{
    var sess=await _sb.auth.getSession();
    var jwt=(sess&&sess.data&&sess.data.session)?sess.data.session.access_token:null;
    if(!jwt){ return lxSessionFinie(); }
    var j=await lxDemander("/api/admin/offer-month",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({salon_id:salonId,months:n,jwt:jwt})},60000);
    if(j.success){ (await lxAlert(""+n+" mois offerts. Prochaine échéance : "+(j.next_billing?fmtD(j.next_billing):"à vérifier dans Stripe"))); if(typeof loadData==="function") loadData(); gcCharger(salonId); }
    else { (await lxAlert(lxEchecTexte(j.error?j:{error:"réponse inattendue",reseau:true}))); }
  }catch(e){ (await lxAlert(""+(e&&e.message))); }
}
async function saveFreePlan(id){
  var isFree=document.getElementById("dpFree").checked;
  var plan=document.getElementById("dpFreePlan").value;
  var dur=document.getElementById("dpFreeDur").value;
  var freeUntil=null, _sD=gSalon(id);
  if(isFree&&!dur){ (await lxAlert("Choisissez la durée du plan offert.")); return; }
  if(isFree&&dur==="garder") freeUntil=_sD&&_sD.freeUntil?String(_sD.freeUntil).slice(0,10):null; // 26/12/2026 (revue, n° 8) : la date en cours n'est plus effacée
  if(isFree&&dur==="garder"&&!freeUntil){ (await lxAlert("Date actuelle introuvable : choisissez une durée.")); return; }
  if(isFree&&dur!=="unlimited"&&dur!=="garder"){
    var d=new Date();
    if(dur==="1m")d.setMonth(d.getMonth()+1);
    else if(dur==="3m")d.setMonth(d.getMonth()+3);
    else if(dur==="6m")d.setMonth(d.getMonth()+6);
    else if(dur==="1y")d.setFullYear(d.getFullYear()+1);
    freeUntil=lxJourParis(d);
  }
  var update={is_free:isFree,free_until:freeUntil};
  if(isFree){update.plan=plan;update.status="active";update.trial_end=null;}
  // 2026-10-31 audit final I4 : confirmation (pause Stripe + passage en caisse réelle possibles)
  var _sC=gSalon(id);
  var _msgC=isFree?("Offrir le plan "+plan+(freeUntil?" jusqu’au "+fmtD(freeUntil):" sans limite de durée")+" ?"+(_sC&&_sC.stripeSub?"\n\nLa facturation Stripe de cet établissement sera mise en pause pendant l’offre.":"")):("Retirer le plan offert ?"+(_sC&&_sC.stripeSub?"\n\nLa facturation Stripe reprendra.":""));
  if(!(await lxConfirm(_msgC,{titre:isFree?"Plan offert":"Retrait du plan offert",ok:isFree?"Offrir":"Retirer",danger:!isFree}))) return;
  // 28/12/2026 (lot 2, n° 31) : prélèvement et fiche dans UNE opération : si la fiche ne peut pas être enregistrée, le prélèvement est remis comme avant
  var _s0=gSalon(id), _dt=isFree?(plan+(freeUntil?" jusqu'au "+freeUntil:" illimité")):"";
  if(_s0&&_s0.stripeSub){
    var dz=await saApi({op:"plan_offert",salon_id:id,offert:isFree,plan:plan,jusqu_au:freeUntil||"",details:_dt});
    if(dz.error){ (await lxAlert(dz.reseau?"Résultat inconnu : la réponse n’est pas arrivée. Rouvrez la fiche et vérifiez le forfait offert et le prélèvement avant de recommencer.":""+dz.error,{titre:"Plan offert non confirmé"})); lxPrelevementCharger(id); return; }
  } else {
    var _rf=await _sb.rpc("admin_salon_maj",{p_id:id,p_patch:update,p_action:isFree?"PLAN_OFFERT":"PLAN_OFFERT_RETIRE",p_details:_dt});
    if(_rf.error||!_rf.data){ (await lxAlert("Plan offert non enregistré : "+((_rf.error&&_rf.error.message)||"aucune ligne (droits ? double authentification ?)"))); return; }
  }
  var s=gSalon(id);
  if(s){s.isFree=isFree;s.freeUntil=freeUntil;s.plan=isFree?plan:s.plan;s.status=isFree?"active":s.status;}
  lxTdbPerime();
  (await lxAlert(""+(isFree?"Plan "+plan+" offert"+(freeUntil?" jusqu’au "+fmtD(freeUntil):" (illimité)"):"Plan gratuit désactivé")));
  openD(id);
}

async function addSmsCredits(id,nb){
  var m=(await lxSaisie("Motif (gardé dans l'historique) :","Geste commercial")); if(m===null) return;
  var v=await smsMouvement(id,nb,m); if(v!==null){ var s=gSalon(id); if(s) s.smsCredits=v; (await lxAlert("+"+nb+" SMS — solde "+v)); openD(id); }
}

async function addSmsCreditsCustom(id){
  var nb=(await lxSaisie("Nombre de SMS à ajouter :"));
  if(!nb||isNaN(nb)||+nb<=0)return;
  await addSmsCredits(id,+nb);
}

async function resetSmsCredits(id){
  var s=gSalon(id); var cur=s?(s.smsCredits||0):0; if(!cur){ (await lxAlert("Solde déjà à 0")); return; }
  if(!(await lxConfirm("Remettre le solde SMS à 0 ("+cur+" SMS retirés) ?")))return;
  var m=(await lxSaisie("Motif (gardé dans l'historique) :","")); if(m===null) return;
  var v=await smsMouvement(id,-cur,m||"Remise à zéro"); if(v===null) return;
  if(s){s.smsCredits=v;}
  (await lxAlert("Solde SMS remis à 0"));
  openD(id);
}

// ===================================================================================================
// 2026-10-31 (lot B, CSP stricte) : actions nommées qui remplacent le code écrit directement dans les attributs
// (la page n'exécute plus aucun code inline : script-src 'self'). Appelées par le répartiteur d'événements (lxRepartir).
// ===================================================================================================
function lxPoser(k,v){ if(!/^(_[A-Za-z0-9]+|CHAT_[A-Z_]+)$/.test(String(k))) return; window[k]=v; }
function lxPoserRendre(k,v){ lxPoser(k,v); render(); }
function lxPushToggleEtRendre(id,ev,on){ return lxPushToggleEvent(id,ev,on).then(lxRenderPushDevices); }
function lxMfaBandeauReplier(btn){ var p=btn.parentNode; var r=p.getAttribute('data-replie')==='1'; p.setAttribute('data-replie',r?'0':'1'); var c=p.querySelector('.lxMfaCorps'); if(c) c.style.display=r?'':'none'; btn.innerHTML=lxIc(r?'fermer':'cadenas'); }
function lxTdbRessayer(){ window._TDBerr=null; Object.keys(window._TDBc).forEach(function(n){ window._TDBc[n].err=null; }); lxTdbCharger(true); }
function lxTdbPlusMemo(ouvert){ try{ localStorage.setItem('lx_tdb_plus',ouvert?'1':'0'); }catch(e){} }
function lxPushPlusTard(){ window._lxAdminPushLater=true; var b=document.getElementById('pushBanner'); if(b) b.style.display='none'; }
function lxScSurvol(el,on){ el.style.borderColor=on?'var(--gold)':''; }
function lxChatFiltre(f){ window.CHAT_FILTER=f; CHAT_RECH=null; render(); }
function lxChatSalonRech(v){ window.CHAT_SALON_SEARCH=v; chatRenderListe(); }
function lxChatRechEntree(e,el){ if(e.key==='Enter'){ e.preventDefault(); chatRechercher(el.value); } }
function lxChatRechEffacer(){ CHAT_RECH=null; chatRenderListe(); }
function lxChatFichiers(el){ chatAjouterFichiers(el.files); el.value=''; }
function lxChatFermer(){ CHAT_MOBILE_CTX=false; window.CHAT_ACTIVE=null; chatQuitterCanal(); render(); }
function lxChatCtx(m){ CHAT_MOBILE_CTX=(m===2)?!CHAT_MOBILE_CTX:!!m; var g=document.getElementById('chatG'); if(g) g.classList.toggle('ctx',CHAT_MOBILE_CTX); }
function lxChatPlus(){ window.CHAT_LIMITE=(window.CHAT_LIMITE||300)+300; loadChatThread(); }
function lxChatRetirerFichier(i){ CHAT_FICHIERS.splice(i,1); chatRenderFichiers(); }
function lxChatOuvrirBoite(conv,salon){ window.CHAT_VUE='boite'; window.CHAT_FILTER='tous'; return openChatConv(conv,salon); }
function lxFermerSiFond(e,el){ if(e.target===el) el.remove(); }
function lxRetirerProche(el,sel){ var x=el.closest(sel); if(x) x.remove(); }
function lxCdOuvrir(id,ouvert){ window._lxCdOuvert=window._lxCdOuvert||{}; if(ouvert) window._lxCdOuvert[id]=true; else delete window._lxCdOuvert[id]; lxCdCharger(); }
function lxCdPlus(n){ window._lxCdLimite=Number(n)||15; lxCdCharger(); }
function lxBasculerSuivant(el){ var d=el.parentNode.nextElementSibling; if(d) d.style.display=d.style.display==='none'?'block':'none'; }
function lxAsRech(v){ window._AF.q=v; asRafraichir(); }
function lxAsFiltres(ouvert){ window._asFiltresOuverts=ouvert; }
function lxAsSelVider(){ window._ASEL={}; asRafraichir(); }
function lxSelectionner(el){ try{ el.select(); }catch(e){} }
function lxContratHash(el){ var a=[]; try{ a=JSON.parse(el.getAttribute('data-a')||'[]'); }catch(e){} return showContratHash.apply(null,a); }
function lxJF(k,v){ if(['jours','salon','action','q','auto'].indexOf(k)<0) return; window._JF=window._JF||{}; window._JF[k]=(k==='auto')?(v?'1':''):(typeof v==='string'&&(k==='action'||k==='q')?v.trim():v); window._JLim=500; lxJournalCharger(); }
function lxAsActionMenu(id,sel){ var v=sel.value; sel.selectedIndex=0; return asAction(id,v); }
function lxRechFermer(){ var r=document.getElementById('lxRech'); if(r){ clearTimeout(_RC.tm); r.remove(); lxDlgFerme(r); } }
function lxRechAller(tab,sub){ lxRechFermer(); if(sub) nav(tab,sub); else nav(tab); }
function lxRechSalon(id){ lxRechFermer(); nav('salons','liste'); setTimeout(function(){ openD(id); },120); }
// 31/10 (lot D) : menu latéral accessible : état annoncé (aria-expanded), menu fermé hors d'atteinte du clavier
// sous 900 px (inert), Échap le referme et rend le focus au bouton ☰.
function lxSidebarEtat(ouvert){
  var sb=document.querySelector('.sidebar'), bt=document.querySelector('.burger'); if(!sb) return;
  var mobile=window.innerWidth<=900;
  if(ouvert===undefined) ouvert=sb.classList.contains('open');
  sb.classList.toggle('open', !!ouvert);
  if(mobile){ if(ouvert){ sb.removeAttribute('inert'); sb.removeAttribute('aria-hidden'); } else { sb.setAttribute('inert',''); sb.setAttribute('aria-hidden','true'); } }
  else { sb.removeAttribute('inert'); sb.removeAttribute('aria-hidden'); }
  if(bt){ bt.setAttribute('aria-expanded', ouvert?'true':'false'); bt.setAttribute('aria-label', ouvert?'Fermer le menu':'Ouvrir le menu'); }
}
// Hauteur réelle de la bande (une ou deux lignes de rubriques) : la colonne et la fiche commencent juste dessous
function lxBandeMesurer(){ var sb=document.querySelector('.sidebar'); if(!sb||window.innerWidth<=900||!sb.offsetHeight) return; document.documentElement.style.setProperty('--bande', sb.offsetHeight+'px'); }
try{ new ResizeObserver(lxBandeMesurer).observe(document.querySelector('.sidebar')); }catch(_e){ window.addEventListener('resize', lxBandeMesurer); }
// Au téléphone, une liste déroulante remplace les sous-pages : elle revient à la page affichée tant que le changement n'est pas accepté
function lxPageChoisie(s){ var v=s.value; s.value=window._currentSub; nav(window._currentTab, v); }
function lxSidebarBascule(){ var sb=document.querySelector('.sidebar'); if(!sb) return; var o=!sb.classList.contains('open'); lxSidebarEtat(o); if(o){ var f=sb.querySelector('button,a,[tabindex]'); if(f) try{ f.focus(); }catch(_e){} } }
document.addEventListener('keydown', function(e){ if(e.key!=='Escape') return; var sb=document.querySelector('.sidebar'); if(sb && sb.classList.contains('open') && window.innerWidth<=900 && !document.querySelector('[role="dialog"][aria-modal="true"]:not([hidden])')){ lxSidebarEtat(false); var bt=document.querySelector('.burger'); if(bt) try{ bt.focus(); }catch(_e){} } });
window.addEventListener('resize', function(){ lxSidebarEtat(); });
document.addEventListener('DOMContentLoaded', function(){ lxSidebarEtat(); });
// 29/12/2026 : les pictogrammes enregistrés avec les raccourcis sont dessinés au trait, comme le reste du panneau (la donnée enregistrée n'est pas modifiée)
// Forme juridique : les codes courts de la page d'inscription sont écrits en clair (une forme saisie à la main reste telle quelle)
function lxFormeLib(f){ var k=String(f||"").trim(); return ({micro:"Micro-entreprise","micro-entreprise":"Micro-entreprise",ei:"Entreprise individuelle",eirl:"EIRL",eurl:"EURL",sarl:"SARL",sas:"SAS",sasu:"SASU",sa:"SA",sci:"SCI",association:"Association",autre:"Autre"})[k.toLowerCase()]||k; }
function lxRaccIcone(e){ var m={"➕":"plus","✉️":"mail","✉":"mail","📋":"fiche","⏰":"horloge","📊":"barres","💬":"bulle","💶":"euro","🔍":"recherche","⚙️":"reglage","🎁":"cadeau"}[String(e||"").trim()]; return m&&LX_ICONES[m]?lxIc(m):(m==="plus"?'<span aria-hidden="true" style="font-size:18px;line-height:1">+</span>':'<span aria-hidden="true" style="font-size:16px">'+saEsc(e||'')+'</span>'); }
function lxRaccourci(i){ var x=(window.ADMIN_SHORTCUTS||[])[Number(i)]; if(x) return shortcutClick(x.action_url); }
function lxChatRecharger(){ return loadChatConvs().then(render); }
function lxRetirerId(id){ var x=document.getElementById(id); if(x) x.remove(); }
function lxSuiviEtape(id,v){ return asSauverSuivi(id,{etape:v}).then(function(ok){ if(!ok) openD(id); }); } // non enregistré : la liste revient à l'étape réelle
function lxSuiviRappelEffacer(id){ return asSauverSuivi(id,{rappel_le:null,rappel_note:null}).then(function(ok){ if(ok) openD(id); }); }
function lxSaAction(id,op,question,danger){ if(['retirer_coupon','reprendre','annuler_fin_periode'].indexOf(op)<0) return; return saAction(id,{op:op},question,danger); }
function lxOuvrirLien(u){ if(/^(mailto|tel):/i.test(String(u||''))) window.open(u); }

// ===== Répartiteur unique d'événements (lot B) =====
// Les éléments portent data-lx-<événement>="appel(…);appel2(…);return false" : une grammaire minimale, SANS eval :
// appels d'actions de la liste blanche LX_ACTIONS avec des arguments littéraux (texte, nombre, true/false/null)
// ou this / event / this.value / this.checked / this.files / this.open / this.dataset.x ; plus event.preventDefault(),
// event.stopPropagation() et return false. Tout le reste est refusé (et signalé en console).
var LX_ACTIONS=Object.create(null);
// liste blanche générée à partir des attributs data-lx-* du panneau (lot B) ; toute nouvelle action doit y être ajoutée
['lxAffichageBasculer','lxPageChoisie','lxFenFermer','lxChatOptions','lxChatRedaction','lxChatOption','lxActionsOuvrir','lxActionChoisie','lxRechFermer','addModal','addSmsCredits','addSmsCreditsCustom','annAction','asAction','asAjouterEtiquette','asAjouterNote','asChargerSupport','asExport','asGroupe','asOnglet','asRepondreSupport','asRetirerEtiquette','asSauverRappel','asSel','asSelTout','asSet','asVoirApp','brevoCharger','brevoSauverReglages','chatAcChoisir','chatChangerStatut','chatColler','chatMode','chatOuvrirPiece','chatRTypesEditer','chatRTypesSupprimer','chatReactiverBot','chatRevueAjouterKb','chatRevueCharger','chatSurSaisie','chatTouchesSaisie','chatVue','chatIa','chatIaGarder','chatIaReprendre','chatIaUtiliser','closeDetail','closeMod','createFromDem','delDem','delMig','doAdminLogout','doAdminLogoutPartout','doLogin','doSaveLegal','editLegal','editUserId','emBasculer','emEditer','emSauver','emSupprimer','kbEditer','loadAppConfigEditor','loadSystemHealth','lxARCharger','lxARDetail','lxARTraiter','lxAlerteOuvrir','lxTdbNcTous','lxFicheAbonnement','lxPrelevementCharger','lxPrelevementReprendre','lxSupportOuvrir','lxRevenuRelire','lxAnaCacheClear','lxAppliquerSiret','lxAsActionMenu','lxAsFiltres','lxAsRech','lxAsSelVider','lxAttEdOuvrir','lxAttEdVoir','lxAttRelanceBasculer','lxAutoFixPgrst','lxBandeauReplier','lxBasculerSuivant','lxBonsCharger','lxCdAccord','lxCdAnnuler','lxCdEnvoyer','lxCdOuvrir','lxCdPlus','lxChatCtx','lxChatFermer','lxChatFichiers','lxChatFiltre','lxChatOuvrirBoite','lxChatPlus','lxChatRechEffacer','lxChatRechEntree','lxChatRecharger','lxChatRetirerFichier','lxChatSalonRech','lxCloseErrorDetail','lxClotJour','lxClotSalon','lxClotMode','lxClotPeriode','lxClotDate','lxClotEcarts','lxClotEffacer','lxPgAller','lxPgPar','lxInscRech','lxRechAction','lxRechConv','gcCharger','mgFermer','mgVue','mgModele','mgModeles','mgSaisie','mgInserer','mgGroupe','mgOter','mgAjouter','mgApercuDe','mgChoixCom','mgEtat','mgEssai','mgEnvoyer','lxContratHash','lxCopier','lxDesinsCharger','lxEmailStatsCharger','lxExportNf525','lxFermerSiFond','lxJF','lxJournalCharger','lxJournalPlus','lxLienCopier','lxLienMail','lxLienMaj','lxMarkResolvedManual','lxMfaActiver','lxMfaBandeauReplier','lxMfaFermer','lxModeAvanceBasculer','lxOfferMonths','lxOuvrirDoc','lxOuvrirLien','lxPoserRendre','lxPushDisable','lxPushEnable','lxPushPlusTard','lxPushTest','lxPushToggleEtRendre','lxRaccourci','lxRechAller','lxRechSalon','lxRechercheOuvrir','lxRequestClaudeFix','lxRetentionLancer','lxRetirerId','lxRetirerProche','lxRgpdCharger','lxSaAction','lxRecharger','lxListesReessayer','lxClotRelire','asGroupeArreter','emCharger','chatRTypesCharger','asChargerNotes','asChargerJournal','lxSauvCharger','lxScDrag','lxScDragEnd','lxScDrop','lxScMove','lxScSurvol','lxSelectionner','lxSetGroupedPeriod','lxShowErrorDetail','lxSidebarBascule','lxSmsSimul','lxSnoozeSignature','lxSuiviEtape','lxSuiviRappelEffacer','lxTdbCharger','lxTdbPlusMemo','lxTdbRessayer','lxTestMigrationPush','lxToggle1000','lxVerifierSiret','nav','openChatConv','openD','rMonitoringRefresh','resetDocs','resetSmsCredits','resolveChatConv','saChargerOverview','saChargerSalon','saExportFactures','saForfait','saLienInscription','saRelancer','saRembourser','saRemise','saveAppConfig','saveFreePlan','saveNotes','sendChatMsg','showMigrationMessage','showSalonContrat','admConditionsParticulieres','smsAjuster','smsBloquer','smsHistorique','smsSauverReglages','toggleDocLock','toggleDrawerFull','updDem','updMig','verifSalon','lxAller'].forEach(function(k){ LX_ACTIONS[k]=1; });
var LX_SEULES=Object.create(null);
['mgEnvoyer','mgEssai','lxRechAction','asAction','lxActionChoisie','lxPrelevementReprendre','saRembourser','resetSmsCredits','lxSaAction','saveFreePlan','saRemise','saForfait','lxRetentionLancer','emSupprimer','delDem','delMig','lxExportNf525','doAdminLogoutPartout','smsAjuster','smsBloquer','addSmsCredits','addSmsCreditsCustom','lxOfferMonths','verifSalon','toggleDocLock','resetDocs','lxAppliquerSiret','doSaveLegal','editUserId','lxAsActionMenu','asGroupe','saExportFactures','lxMarkResolvedManual','lxARTraiter','chatRTypesSupprimer','kbEditer','saveAppConfig','annAction','updDem','updMig','createFromDem','asVoirApp'].forEach(function(k){ LX_SEULES[k]=1; });
// ===== 03/11/2026 — 📈 Audience & clients (mesure d'audience sans cookie + comptes clients) =====
// Données : RPC admin_audience / admin_comptes_clients / admin_compte_client_email (is_admin + 2FA côté serveur).
// Statistiques globales uniquement (aucune ligne par visite) ; e-mail complet d'un client affiché au clic, tracé au journal.
window._lxAud={jours:30, onglet:'ensemble', d:null, q:'', page:0, liste:null};
var LX_AUD_PAGES={accueil:'Accueil',etablissement:'Pages des établissements (réservation)',recherche:'Recherche / annuaire « coiffeur à … »',pro:'Pro, tarifs et pages métiers',vitrine:'Démo, à propos, migration',inscription:'Inscription des établissements',blog:'Blog',legal:'Pages légales',espace_client:'Espace client',aide:'Centre d’aide',autre:'Autres pages'};
var LX_AUD_SOURCES={google:'Google',bing:'Bing',autres_moteurs:'Autres moteurs',direct:'Accès direct',reseaux:'Réseaux sociaux',interne:'Navigation sur luxyra.fr',autres_sites:'Autres sites'};
var LX_AUD_METIERS={coiffure:'Coiffure',barbier:'Barbier',esthetique:'Esthétique',ongles:'Ongles',regard:'Cils & sourcils',maquillage:'Maquillage',tatouage:'Tatouage & piercing',spa:'Spa & massages',bien_etre:'Bien-être',tous:'Tous métiers',autre:'Autre'};
function _lxAudN(n){ return (Number(n)||0).toLocaleString('fr-FR'); }
function _lxAudPct(a,b){ a=Number(a)||0; b=Number(b)||0; return b>0?Math.round(a*100/b):0; }
function rAudience(){
  // 03/11 (contre-audit) : changer d'onglet ne recharge plus les statistiques (même période déjà chargée)
  setTimeout(function(){ var A=window._lxAud; if(A.d && A._dj===A.jours){ if(A.onglet==='clients' && !A.liste) lxAudClientsCharger(true).then(lxAudDessiner); else lxAudDessiner(); } else lxAudCharger(); },20);
  var A=window._lxAud, per=[[7,'7 jours'],[30,'30 jours'],[365,'12 mois']], ong=[['ensemble','Vue d’ensemble'],['clients','Comptes clients'],['visites','Visites du site'],['recherches','Recherches']];
  var h='<div class="topbar"><h1>Audience & clients <span>Statistiques globales, sans cookie</span></h1><div class="lx-puces" style="margin:0">';
  per.forEach(function(p){ h+='<button type="button" aria-pressed="'+(A.jours===p[0])+'" class="tb-btn'+(A.jours===p[0]?' primary':'')+'" data-lx-click="lxAudPeriode('+p[0]+')">'+p[1]+'</button>'; });
  h+='<button type="button" class="tb-btn" title="Actualiser" aria-label="Actualiser" data-lx-click="lxAudCharger()">'+lxIc("relire")+'</button></div></div>';
  h+='<div class="lx-onglets" role="group" aria-label="Rubriques">';
  ong.forEach(function(o){ var act=A.onglet===o[0]; h+='<button type="button" class="'+(act?'active':'')+'" data-lx-click="lxAudOnglet(\''+o[0]+'\')">'+o[1]+'</button>'; });
  h+='</div><div id="audZone"><div class="card" style="color:var(--text3)">Chargement…</div></div>';
  return h;
}
function lxAudPeriode(j){ window._lxAud.jours=Number(j)||30; window._lxAud.d=null; render(); }
function lxAudOnglet(o){ window._lxAud.onglet=String(o||'ensemble'); render(); }
async function lxAudCharger(){
  var el=document.getElementById('audZone'); if(!el) return; var A=window._lxAud;
  var r=await _sb.rpc('admin_audience',{p_jours:A.jours});
  if(r.error){ el.innerHTML='<div class="card" style="color:var(--red)">'+saEsc(lxPanne(r.error.message))+'<div style="font-size:12px;color:var(--text3);margin-top:6px">Page momentanément indisponible.</div></div>'; return; }
  A.d=r.data||{}; A._dj=A.jours;
  // 14/12/2026 : fiabilité des chiffres (robots écartés) ; sans cette RPC, le reste s'affiche comme avant
  A.f=null; try{ var rf=await _sb.rpc('admin_audience_fiabilite',{p_jours:A.jours}); if(!rf.error) A.f=rf.data||null; }catch(_eF){}
  if(A.onglet==='clients' && !A.liste) await lxAudClientsCharger(true);
  lxAudDessiner();
}
// 14/12/2026 : bloc « Fiabilité des chiffres ». Depuis la date f.depuis, une page vue n'est comptée que si le navigateur
// confirme l'affichage ; on montre le volume écarté (robots déclarés, centres de données, pages servies jamais affichées).
function _lxAudFiab(f, detail){
  if(!f) return '';
  var st='font-size:12px;line-height:1.6;margin-bottom:12px';
  if(!f.depuis) return '<div class="card" style="'+st+';border-color:var(--gold2);background:var(--gold-bg)"><b>Fiabilité des chiffres</b><br>Les visites affichées incluent encore des robots. Le filtrage démarre dès la mise en ligne de la nouvelle mesure.</div>';
  var serv=Number(f.servies)||0, conf=Number(f.confirmees)||0, rd=Number(f.robots_declares)||0, cd=Number(f.centres_donnees)||0;
  var sans=Math.max(0, serv-conf), ecart=rd+cd+sans, tot=conf+ecart;
  var h='<div class="card" style="'+st+';border-color:var(--green);background:var(--green-bg)"><b>Fiabilité des chiffres</b><br>'+
    'Depuis le '+_lxDt(f.depuis)+', une page vue est comptée seulement quand le navigateur du visiteur confirme l’affichage. Les robots sont écartés.';
  h+='<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin-top:10px">'+
    _lxAudKpi('Pages vues réelles',_lxAudN(conf),tot?_lxAudPct(conf,tot)+'\u00a0% du trafic reçu':'','up')+
    _lxAudKpi('Robots écartés',_lxAudN(ecart),tot?_lxAudPct(ecart,tot)+'\u00a0% du trafic reçu':'','')+'</div>';
  if(detail){
    h+='<div style="margin-top:8px;color:var(--text2)">Détail des accès écartés : '+_lxAudN(rd)+' robots déclarés (moteurs, outils, IA) · '+_lxAudN(cd)+' accès depuis des centres de données · '+_lxAudN(sans)+' pages envoyées mais jamais affichées par un navigateur.</div>';
  }
  if((Number(f.vues_avant)||0)>0) h+='<div style="margin-top:8px;color:var(--text3)">La période affichée contient aussi '+_lxAudN(f.vues_avant)+' pages vues comptées avant le '+_lxDt(f.depuis)+', robots inclus : ces anciens chiffres sont surévalués et ne peuvent pas être recalculés.</div>';
  return h+'</div>';
}
function _lxAudKpi(label,val,sous,cls){ return '<div class="kpi"><div class="kpi-label">'+saEsc(label)+'</div><div class="kpi-value" style="font-size:20px">'+val+'</div>'+(sous?'<div class="kpi-sub" style="'+(cls==='up'?'color:var(--green)':cls==='dn'?'color:var(--red)':'')+'">'+sous+'</div>':'')+'</div>'; }
function _lxAudLignes(arr,lib,cle,tot){ if(!arr||!arr.length) return '<div style="font-size:12px;color:var(--text3)">Pas encore de données.</div>'; var mx=Math.max.apply(null,arr.map(function(x){return Number(x[cle])||0;}))||1;
  return arr.map(function(x){ var n=Number(x[cle])||0; return '<div style="padding:6px 0;border-bottom:1px solid var(--border)"><div style="display:flex;justify-content:space-between;gap:8px;font-size:14px"><span>'+saEsc(lib(x))+'</span><b>'+_lxAudN(n)+(tot?' <span style="font-weight:400;color:var(--text3);font-size:12px">'+_lxAudPct(n,tot)+'\u00a0%</span>':'')+'</b></div><div style="height:5px;background:var(--bg4);margin-top:3px"><div style="height:5px;width:'+Math.max(2,Math.round(n*100/mx))+'%;background:var(--barre);"></div></div></div>'; }).join(''); }
function _lxAudBarres(serie,cle,titre){ var s=serie||[]; if(s.length>60){ var g={}; s.forEach(function(x){ var k=String(x.jour).slice(0,7); g[k]=(g[k]||0)+(Number(x[cle])||0); }); s=Object.keys(g).sort().map(function(k){ var o={jour:k}; o[cle]=g[k]; return o; }); }
  var mx=Math.max.apply(null,s.map(function(x){return Number(x[cle])||0;}))||1;
  return '<div title="'+saEsc(titre)+'" style="display:flex;align-items:flex-end;gap:2px;height:90px;margin-bottom:8px">'+s.map(function(x){ var n=Number(x[cle])||0; return '<div title="'+saEsc(String(x.jour).length===7?lxMois(x.jour):lxJour(x.jour))+' : '+_lxAudN(n)+'" style="flex:1;min-width:2px;height:'+Math.max(n?4:1,Math.round(n*100/mx))+'%;background:'+(n?'linear-gradient(180deg,var(--barre),var(--barre2))':'var(--border)')+';"></div>'; }).join('')+'</div>'; }
function lxAudDessiner(){
  var el=document.getElementById('audZone'); if(!el) return; var A=window._lxAud, d=A.d||{}, c=d.clients||{}, e=d.entonnoir||{}, rc=d.recherches||{};
  var h='';
  var depuis=d.mesure_depuis?'Mesure des visites active depuis le '+_lxDt(d.mesure_depuis)+'.':'Mesure des visites : démarre avec la mise en ligne, aucune donnée encore.';
  // 03/11 (contre-audit) : évolution seulement si la période précédente est entièrement mesurée
  var evo=(d.prec_complete && d.visiteurs_prec>0)?Math.round((d.visiteurs-d.visiteurs_prec)*100/d.visiteurs_prec):null;
  if(A.onglet==='ensemble' || A.onglet==='visites') h+=_lxAudFiab(A.f, A.onglet==='visites');
  if(A.onglet==='ensemble'){
    h+='<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px;margin-bottom:12px">'+
      _lxAudKpi('Comptes clients',_lxAudN(c.total),'+'+_lxAudN(c.nouveaux)+' sur la période','up')+
      _lxAudKpi('Visiteurs (par jour, cumulés)',_lxAudN(d.visiteurs),evo===null?_lxAudN(d.vues)+' pages vues':(evo>=0?'+':'')+evo+'\u00a0% par rapport à la période précédente',evo===null?'':(evo>=0?'up':'dn'))+
      _lxAudKpi('Visites de la page Pro',_lxAudN(d.visites_pro),'→ '+lxPl(_lxAudN(e.etablissements),'établissement créé'),'up')+
      _lxAudKpi('Recherches d’établissement',_lxAudN(rc.total),_lxAudN(rc.sans_resultat)+' sans résultat',rc.sans_resultat?'dn':'')+
      _lxAudKpi('Réservations en ligne',_lxAudN(d.reservations),'sur la période','')+'</div>';
    var et=[[e.visites_pro,'visites Pro, tarifs, métiers'],[e.inscription_ouverte,'ouvrent l’inscription'],[e.email_verifie,'e-mail vérifié'],[e.etablissements,'établissements créés'],[e.payants,'abonnés payants']];
    var pire=null; for(var i=1;i<et.length;i++){ var a=Number(et[i-1][0])||0, b=Number(et[i][0])||0; if(a>0){ var p=100-Math.round(b*100/a); if(p>0&&(!pire||p>pire.p)) pire={p:p,de:et[i-1][1],a:et[i][1]}; } }
    h+='<div class="card"><h3>Entonnoir établissements <span style="font-size:12px;color:var(--text3);font-weight:400">de la visite de la page Pro à l’inscription</span></h3><div style="display:flex;gap:6px;flex-wrap:wrap;align-items:stretch">'+
      et.map(function(x,i){ return (i?'<div style="align-self:center;color:var(--text3)">›</div>':'')+'<div style="flex:1;min-width:110px;background:var(--bg3);border:1px solid var(--border);padding:10px;text-align:center"><b style="font-size:20px;display:block">'+_lxAudN(x[0])+'</b><small style="font-size:12px;color:var(--text3)">'+saEsc(x[1])+'</small></div>'; }).join('')+'</div>'+
      (pire?'<div style="font-size:12px;color:var(--text3);margin-top:8px">Étape qui perd le plus : <b style="color:var(--gold)">'+saEsc(pire.de)+' → '+saEsc(pire.a)+' ('+pire.p+' % d’abandon)</b></div>':'')+
      '<div style="font-size:12px;color:var(--text3);margin-top:6px">Toutes les étapes depuis le '+saEsc(d.entonnoir_depuis?_lxDt(d.entonnoir_depuis):'—')+' (début de la mesure ou de la période). Visites = visiteurs distincts par jour, additionnés (pages Pro, tarifs, métiers ; démo et à propos à part).</div></div>';
    h+='<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:0 20px">';
    h+='<div class="card"><h3>Nouveaux comptes clients <span style="font-size:12px;color:var(--text3);font-weight:400">par jour</span></h3>'+_lxAudBarres(d.serie,'comptes','Nouveaux comptes')+lxAudResumeClients(c)+'</div>';
    h+='<div class="card"><h3>Pages les plus vues</h3>'+_lxAudLignes((d.pages||[]).slice(0,6),function(x){return LX_AUD_PAGES[x.page]||x.page;},'vues')+lxAudProvenance(d)+'</div>';
    h+='</div><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:0 20px">';
    h+='<div class="card"><h3>Ce que les gens cherchent</h3>'+_lxAudLignes(rc.metiers,function(x){return LX_AUD_METIERS[x.metier]||x.metier;},'nb')+'</div>';
    h+='<div class="card"><h3>Villes recherchées <span style="font-size:12px;color:var(--text3);font-weight:400">sans établissement Luxyra = prospects</span></h3>'+lxAudVilles(rc.villes)+'</div></div>';
  } else if(A.onglet==='visites'){
    h+='<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px;margin-bottom:12px">'+_lxAudKpi('Visiteurs (par jour, cumulés)',_lxAudN(d.visiteurs),evo===null?'':(evo>=0?'+':'')+evo+'\u00a0% par rapport à la période précédente',evo===null?'':(evo>=0?'up':'dn'))+_lxAudKpi('Pages vues',_lxAudN(d.vues),'')+_lxAudKpi('Visites de la page Pro',_lxAudN(d.visites_pro),'')+'</div>';
    h+='<div class="card"><h3>Visiteurs par jour</h3>'+_lxAudBarres(d.serie,'visiteurs','Visiteurs')+'</div>';
    h+='<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:0 20px"><div class="card"><h3>Pages vues par rubrique</h3>'+_lxAudLignes(d.pages,function(x){return LX_AUD_PAGES[x.page]||x.page;},'vues',d.vues)+'</div>'+
      '<div class="card"><h3>Provenance</h3>'+_lxAudLignes(d.sources,function(x){return LX_AUD_SOURCES[x.source]||x.source;},'vues',d.vues)+'<h3 style="margin-top:14px">Appareil</h3>'+_lxAudLignes(d.appareils,function(x){return x.appareil==='mobile'?'Mobile':'Ordinateur';},'vues',d.vues)+'</div></div>';
  } else if(A.onglet==='recherches'){
    h+='<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px;margin-bottom:12px">'+_lxAudKpi('Recherches',_lxAudN(rc.total),'')+_lxAudKpi('Sans résultat',_lxAudN(rc.sans_resultat),_lxAudPct(rc.sans_resultat,rc.total)+' % des recherches',rc.sans_resultat?'dn':'')+'</div>';
    h+='<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:0 20px"><div class="card"><h3>Métiers recherchés</h3>'+_lxAudLignes(rc.metiers,function(x){return LX_AUD_METIERS[x.metier]||x.metier;},'nb',rc.total)+'</div>'+
      '<div class="card"><h3>Villes recherchées</h3>'+lxAudVilles(rc.villes)+'<div style="font-size:12px;color:var(--text3);margin-top:8px">La ville saisie est ramenée à la commune officielle (répertoire officiel), sinon le département pour un code postal (si le service ne répond pas), ou « autre » ; un code postal donne d’abord sa commune principale. Le texte libre (nom, prestation) n’est jamais enregistré.</div></div></div>';
  } else {
    h+='<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px;margin-bottom:12px">'+_lxAudKpi('Comptes clients',_lxAudN(c.total),'')+_lxAudKpi('Nouveaux sur la période',_lxAudN(c.nouveaux),c.nouveaux_prec!=null?'période précédente : '+_lxAudN(c.nouveaux_prec):'')+_lxAudKpi('Actifs sur 30 jours',_lxAudN(c.actifs_30j),'connectés en 30 jours')+'</div>';
    h+='<div class="card"><h3>Nouveaux comptes par jour</h3>'+_lxAudBarres(d.serie,'comptes','Nouveaux comptes')+lxAudResumeClients(c)+'</div>';
    h+=lxAudListeHtml();
  }
  h+='<div class="card" style="background:var(--green-bg);border-color:var(--green);font-size:12px;line-height:1.55"><b>Mesure d’audience conforme (règles CNIL)</b><br>'+
    '• Comptage fait par nos soins, sans cookie ni traceur dans le navigateur, sans Google Analytics : pas de bandeau de consentement.<br>'+
    '• Aucune adresse IP ni identité conservée pour les visites et recherches : un code pseudonyme temporaire, qui change chaque jour, sert seulement à compter les visiteurs distincts, puis il est effacé.<br>'+
    '• Statistiques globales réservées à Luxyra, jamais revendues ni croisées. Robots et navigateurs « ne pas me suivre » non comptés. Effacement après 13 mois.<br>'+
    '• Comptes clients : consultation seulement, e-mails masqués, aucun export. '+saEsc(depuis)+'</div>';
  el.innerHTML=h;
}
function lxAudResumeClients(c){ var t=Number(c.total)||0;
  return '<div style="font-size:14px">'+[['Créés sur le site / l’appli client',Math.max(0,(Number(c.nouveaux)||0)-(Number(c.invites)||0))],['Invités par un établissement',c.invites],['Actifs (connectés en 30 jours)',c.actifs_30j],['Accord offres SMS / e-mail',_lxAudPct(c.sms_offres,t)+' % / '+_lxAudPct(c.email_offres,t)+' %'],['Préavis inactivité 3 ans en cours',c.preavis]]
    .map(function(x){ return '<div style="display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px solid var(--border)"><span>'+saEsc(x[0])+'</span><b>'+(typeof x[1]==='string'?saEsc(x[1]):_lxAudN(x[1]))+'</b></div>'; }).join('')+'</div>'; }
function lxAudProvenance(d){ var t=Number(d.vues)||0; if(!t) return '';
  var s=(d.sources||[]).map(function(x){return saEsc(LX_AUD_SOURCES[x.source]||x.source)+' '+_lxAudPct(x.vues,t)+' %';}).join(' · ');
  var a=(d.appareils||[]).map(function(x){return (x.appareil==='mobile'?'mobile ':'ordinateur ')+_lxAudPct(x.vues,t)+' %';}).join(' · ');
  return '<div style="font-size:12px;color:var(--text3);margin-top:8px">Provenance : '+s+'<br>Appareil : '+saEsc(a)+'</div>'; }
function lxAudVilles(v){ if(!v||!v.length) return '<div style="font-size:12px;color:var(--text3)">Pas encore de données.</div>';
  return _lxTable(['Ville','Recherches','Établ. Luxyra'],v.map(function(x){ var n=Number(x.etablissements)||0; return [saEsc(x.ville),_lxAudN(x.nb)+(x.sans_resultat?' <span style="font-size:12px;color:var(--text3)">('+_lxAudN(x.sans_resultat)+' sans résultat)</span>':''),n+(n===0?' <span style="display:inline-block;font-size:12px;padding:2px 7px;background:var(--red-bg);color:var(--red);margin-left:4px">à démarcher</span>':'')]; })); }
async function lxAudClientsCharger(silencieux){
  var A=window._lxAud; var cle=(A.q||'')+'|'+A.page;
  if(A._lcEnCours && A._lcCle===cle) return silencieux?A._lcEnCours:A._lcEnCours.then(function(){ var z=document.getElementById('audListeCorps'); if(z) z.innerHTML=lxAudListeCorps(); }); // 03/11 : pas de double chargement de la même liste
  A._lcCle=cle; A._lcEnCours=(async function(){ try{ await lxAudClientsChargerFaire(silencieux); } finally { A._lcEnCours=null; } })();
  return A._lcEnCours;
}
async function lxAudClientsChargerFaire(silencieux){
  var A=window._lxAud; var r=await _sb.rpc('admin_comptes_clients',{p_q:A.q||null,p_limite:50,p_decalage:A.page*50});
  if(r.error){ A.liste={erreur:lxPanne(r.error.message)}; } else A.liste=r.data||{total:0,lignes:[]};
  if(!silencieux){ var z=document.getElementById('audListeCorps'); if(z) z.innerHTML=lxAudListeCorps(); else lxAudDessiner(); }
}
// 03/11/2026 (audit E M6) : recherche lancée à la validation (Entrée) seulement -> une ligne de journal par recherche, pas par frappe
function lxAudClients(q){ var A=window._lxAud; A._qSaisie=String(q||'').slice(0,80); if(!A._qSaisie && A.q){ A.q=''; A.page=0; lxAudClientsCharger(false); } }
function lxAudClientsEntree(ev,el){ if(!ev||ev.key!=='Enter') return; ev.preventDefault(); var A=window._lxAud; A.q=String((el&&el.value)||'').slice(0,80); A.page=0; lxAudClientsCharger(false); }
function lxAudClientsPage(dp){ var A=window._lxAud; A.page=Math.max(0,A.page+(Number(dp)||0)); lxAudClientsCharger(false); }
async function lxAudEmail(id,el){
  var r=await _sb.rpc('admin_compte_client_email',{p_id:id});
  if(r.error){ toast(''+r.error.message,'error'); return; }
  if(el) el.textContent=String(r.data||'');
  toast('E-mail affiché (consultation notée au journal).');
}
function lxAudListeHtml(){
  var A=window._lxAud;
  if(!A.liste){ setTimeout(function(){ lxAudClientsCharger(false); },10); }
  return '<div class="card"><h3>Liste des comptes clients <span style="font-size:12px;color:var(--text3);font-weight:400">recherche par nom ou e-mail · consultation seulement, pas d’export</span></h3>'+
    '<input type="search" id="audClientQ" placeholder="Nom, prénom ou e-mail… (Entrée)" value="'+saEsc(A.q||'')+'" data-lx-input="lxAudClients(this.value)" data-lx-keydown="lxAudClientsEntree(event,this)" style="width:100%;max-width:360px;margin-bottom:10px">'+
    '<div id="audListeCorps">'+lxAudListeCorps()+'</div>'+
    '<div style="font-size:12px;color:var(--text3);margin-top:6px">E-mail masqué par défaut ; affiché en entier au clic (consultation notée au journal). Une recherche par adresse e-mail est aussi notée au journal.</div></div>';
}
function lxAudListeCorps(){
  var A=window._lxAud, L=A.liste;
  if(!L) return '<div style="color:var(--text3)">Chargement…</div>';
  if(L.erreur) return '<div style="color:var(--red)">'+saEsc(L.erreur)+'</div>';
  var tot=Number(L.total)||0;
  var h=_lxTable(['Client','Créé le','Origine','Dernière connexion','RDV','Offres'],(L.lignes||[]).map(function(x){
    return [saEsc(x.nom||'—')+' · <button type="button" class="lx-lien" title="Afficher l’e-mail complet (noté au journal)" data-lx-click="lxAudEmail(\''+saJs(x.id)+'\',this)">'+saEsc(x.email)+'</button>'+(x.preavis?' <span style="font-size:12px;color:var(--orange)">préavis</span>':''),
      _lxDt(x.cree_le), x.origine==='invite'?'Invité par un établissement':'Site / appli', x.derniere_connexion?_lxDt(x.derniere_connexion):'—', _lxAudN(x.rdv),
      'SMS '+(x.sms_offres?'✓':'✗')+' · e-mail '+(x.email_offres?'✓':'✗')]; }),'Aucun compte trouvé.');
  h+='<div style="display:flex;justify-content:space-between;align-items:center;margin-top:8px;font-size:12px;color:var(--text3)"><span>'+lxPl(_lxAudN(tot),'compte')+(tot>50?' · page '+(A.page+1)+' / '+Math.ceil(tot/50):'')+'</span><span style="display:flex;gap:6px">'+
    (A.page>0?'<button type="button" class="tb-btn" data-lx-click="lxAudClientsPage(-1)">Précédents</button>':'')+((A.page+1)*50<tot?'<button type="button" class="tb-btn" data-lx-click="lxAudClientsPage(1)">Suivants</button>':'')+'</span></div>';
  return h;
}
['rAudience','lxAudPeriode','lxAudOnglet','lxAudCharger','lxAudClients','lxAudClientsEntree','lxAudClientsPage','lxAudEmail'].forEach(function(k){ LX_ACTIONS[k]=1; });
['lxUrsCharger','lxUrsAnnee','lxUrsCopier','lxUrsDeclarer','lxUrsNoter','lxUrsAnnuler','lxUrsDetail','lxUrsCsv'].forEach(function(k){ LX_ACTIONS[k]=1; });
['lxUrsDeclarer','lxUrsNoter','lxUrsAnnuler'].forEach(function(k){ LX_SEULES[k]=1; });
var _lxGramCache=Object.create(null);
function lxGrammaire(code){
  if(_lxGramCache[code]) return _lxGramCache[code];
  var i=0, n=code.length, out=[];
  function blanc(){ while(i<n&&/\s/.test(code[i])) i++; }
  function ident(){ var m=/^[A-Za-z_$][\w$]*(\.[A-Za-z_$][\w$]*)*/.exec(code.slice(i)); if(!m) return null; i+=m[0].length; return m[0]; }
  function chaine(q){ var r=''; i++; while(i<n&&code[i]!==q){ var c=code[i]; if(c==='\\'){ i++; var d=code[i]; if(d==='n') r+='\n'; else if(d==='t') r+='\t'; else if(d==='r') r+='\r'; else if(d==='u'){ r+=String.fromCharCode(parseInt(code.substr(i+1,4),16)); i+=4; } else if(d==='x'){ r+=String.fromCharCode(parseInt(code.substr(i+1,2),16)); i+=2; } else r+=d; i++; } else { r+=c; i++; } } if(code[i]!==q) throw new Error('chaîne non fermée'); i++; return r; }
  function arg(){ blanc(); var c=code[i];
    if(c==="'"||c==='"') return {t:'v',v:chaine(c)};
    var m=/^-?\d+(\.\d+)?/.exec(code.slice(i)); if(m){ i+=m[0].length; return {t:'v',v:Number(m[0])}; }
    var id=ident(); if(!id) throw new Error('argument inattendu');
    if(id==='true') return {t:'v',v:true}; if(id==='false') return {t:'v',v:false}; if(id==='null') return {t:'v',v:null}; if(id==='undefined') return {t:'v',v:undefined};
    if(id==='this') return {t:'this'}; if(id==='event') return {t:'ev'};
    var mm=/^this\.(value|checked|files|open|dataset\.[A-Za-z0-9_]+)$/.exec(id); if(mm) return {t:'prop',p:mm[1]};
    throw new Error('argument non autorisé : '+id); }
  blanc();
  while(i<n){
    blanc(); if(i>=n) break;
    if(code.slice(i,12+i)==='return false'){ i+=12; out.push({k:'rf'}); }
    else { var nom=ident(); if(!nom) throw new Error('instruction inattendue');
      blanc(); if(code[i]!=='(') throw new Error('appel attendu');
      i++; var args=[]; blanc();
      if(code[i]!==')'){ for(;;){ args.push(arg()); blanc(); if(code[i]===','){ i++; continue; } break; } }
      blanc(); if(code[i]!==')') throw new Error('« ) » attendue'); i++;
      if(nom==='event.preventDefault'&&!args.length) out.push({k:'pd'});
      else if(nom==='event.stopPropagation'&&!args.length) out.push({k:'sp'});
      else if(nom.indexOf('.')<0&&LX_ACTIONS[nom]) out.push({k:'c',f:nom,a:args});
      else throw new Error('action non autorisée : '+nom); }
    blanc(); if(code[i]===';') i++;
  }
  // contre-audit lot B (M2) : une action sensible doit être SEULE dans son attribut (aucun enchaînement possible)
  var nbAppels=out.filter(function(x){ return x.k==='c'; }).length;
  if(nbAppels>1&&out.some(function(x){ return x.k==='c'&&LX_SEULES[x.f]; })) throw new Error('action sensible enchaînée');
  _lxGramCache[code]=out; return out;
}
function lxExecuter(el,ev,code){
  var st; try{ st=lxGrammaire(code); }catch(e){ console.error('[lx-actions] refusé : '+e.message+' — « '+String(code).slice(0,120)+' »'); return; }
  for(var j=0;j<st.length;j++){ var x=st[j];
    if(x.k==='pd'||x.k==='rf'){ ev.preventDefault(); continue; }
    if(x.k==='sp'){ ev._lxStop=true; ev.stopPropagation(); continue; }
    var a=x.a.map(function(g){ if(g.t==='v') return g.v; if(g.t==='this') return el; if(g.t==='ev') return ev; if(g.p.indexOf('dataset.')===0) return el.dataset[g.p.slice(8)]; return el[g.p]; });
    var f=window[x.f]; if(typeof f!=='function'){ console.error('[lx-actions] action absente : '+x.f); continue; }
    try{ var r=f.apply(el,a); if(r===false) ev.preventDefault(); if(r&&typeof r.catch==='function') r.catch(function(e){ console.error(e); }); }catch(e){ console.error(e); }
  }
}
function lxRepartir(ev){
  var at='data-lx-'+ev.type, nd=ev.target;
  if(ev.type==='toggle'){ // 26/12/2026 (revue, n° 1) : liste fermée ; « toggle » se déclenche sans clic sur <details open>
    var _tg=nd&&nd.nodeType===1&&nd.hasAttribute(at)?nd.getAttribute(at):null;
    if(_tg==='lxTdbPlusMemo(this.open)'||_tg==='lxAsFiltres(this.open)') lxExecuter(nd,ev,_tg);
    return; }
  while(nd&&nd!==document&&nd.nodeType===1){
    if(nd.hasAttribute(at)){ lxExecuter(nd,ev,nd.getAttribute(at)); if(ev._lxStop) break; }
    nd=nd.parentNode;
  }
}
['click','change','input','keydown','submit','paste','mousedown','dragstart','dragover','dragleave','drop','dragend'].forEach(function(t){ document.addEventListener(t,lxRepartir,false); });
document.addEventListener('toggle',lxRepartir,true);

checkSession();
// Demandes d'essai relues toutes les 2 minutes, et au retour sur la page (28/12/2026, lot 2, n° 62 : plus rien quand la page est masquée)
document.addEventListener("visibilitychange",function(){ if(document.visibilityState==="visible"&&_online&&_sb) loadDemandes(); });
setInterval(async function(){if(_online&&_sb&&document.visibilityState!=="hidden"){await loadDemandes();var b=document.getElementById("badgeDemandes");if(b){var n=DEMANDES.filter(function(d){return d.status==="new";}).length;b.textContent=n>0?n:"";}}},120000);
// 28/12/2026 (lot 2, n° 63) : une version plus récente du panneau est en ligne : proposé, jamais imposé. Contrôle au retour sur la page et toutes les
// 30 minutes, 10 minutes au moins entre deux lectures.
var _lxVerT=0;
function lxVersionIci(){ var x=document.querySelector('script[src*="admin/admin.js"]'), m=x&&/[?&]v=([\w.-]+)/.exec(x.getAttribute("src")); return m?m[1]:null; }
// n° 87 : la vraie version en ligne (date du fichier chargé), rien si elle est inconnue
function lxVersionPied(){ var z=document.getElementById("lxVersionPied"), m=/^(\d{4})(\d\d)(\d\d)/.exec(lxVersionIci()||""); if(z) z.textContent=m?" · version du "+m[3]+"/"+m[2]+"/"+m[1]:""; }
async function lxVersionControler(){
  var ici=lxVersionIci(); if(!ici||!_online||document.visibilityState==="hidden"||Date.now()-_lxVerT<10*60000||document.getElementById("lxVersion")||document.getElementById("lxLectures")) return; _lxVerT=Date.now();
  try{
    var r=await lxBorner(fetch(location.pathname,{cache:"no-store",credentials:"same-origin"}),15000,null); if(!r||!r.ok) return;
    var m=/admin\/admin\.js\?v=([\w.-]+)/.exec(await r.text()); if(!m||m[1]===ici||document.getElementById("lxVersion")) return;
    var d=document.createElement("div"); d.id="lxVersion"; d.setAttribute("role","status"); d.style.cssText="position:fixed;left:50%;transform:translateX(-50%);bottom:16px;z-index:10030;width:min(460px,calc(100vw - 24px));box-sizing:border-box;background:var(--bg2);border:1px solid var(--gold);padding:12px 16px;display:flex;gap:10px;align-items:center;flex-wrap:wrap;box-shadow:0 8px 30px var(--ombre)";
    d.innerHTML='<div style="flex:1 1 200px;font-size:14px">Une version plus récente du panneau est disponible.</div><button type="button" class="tb-btn primary" data-lx-click="lxRecharger()">Recharger</button><button type="button" class="tb-btn" data-lx-click="lxRetirerId(\'lxVersion\')">Plus tard</button>'; document.body.appendChild(d);
  }catch(e){}
}
document.addEventListener("visibilitychange",function(){ if(document.visibilityState==="visible") lxVersionControler(); });
setInterval(lxVersionControler,30*60000);
