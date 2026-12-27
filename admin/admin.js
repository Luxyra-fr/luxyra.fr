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
function lxFmtParis(d, avecHeure){ if(!d) return "—"; try{ var x=new Date(d); if(isNaN(x)) return String(d); return avecHeure ? x.toLocaleString("fr-FR",{day:"2-digit",month:"2-digit",year:"numeric",hour:"2-digit",minute:"2-digit"}) : x.toLocaleDateString("fr-FR"); }catch(e){ return String(d); } }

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
function _abToB64(a){if(!a)return null;var b="",u=new Uint8Array(a);for(var i=0;i<u.length;i++)b+=String.fromCharCode(u[i]);return btoa(b).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");}
async function lxPushSupported(){return "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;}
async function lxPushEnable(){
  if(window._lxPushEnCours) return false; // 31/10 : un double appui créait 2 abonnements en concurrence (lignes 57 et 58)
  window._lxPushEnCours=true;
  try{ return await _lxPushEnable(); } finally { window._lxPushEnCours=false; }
}
async function _lxPushEnable(){
  try{
    if(!await lxPushSupported()){(await lxAlert("Les notifications ne sont pas disponibles sur ce navigateur. Sur iPhone : ajoutez d'abord l'admin à l'écran d'accueil et ouvrez-la depuis l'icône."));return false;}
    if(typeof toast==="function") toast("Activation des notifications…");
    if(Notification.permission==="denied"){(await lxAlert("Les notifications sont bloquées pour luxyra.fr sur ce téléphone.\n\nRéglages du téléphone → Applications → Luxyra Admin (ou Chrome) → Notifications → Autoriser, puis réessayez."));return false;}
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
    (await lxAlert("✅ Notifications activées sur cet appareil."));
    if(typeof render==="function")render();
    return true;
  }catch(e){console.error("lxPushEnable",e);(await lxAlert("Erreur activation push : "+e.message));return false;}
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
      if(!(await lxConfirm("Retirer cet appareil ? Il ne recevra plus les notifications de l'admin."))) return;
      var _rp=await _sb.from("push_subscriptions").delete().eq("id",id).select("id");
      if(_rp.error||!_rp.data||!_rp.data.length){ (await lxAlert("❌ Appareil non retiré : "+((_rp.error&&_rp.error.message)||"aucune ligne"))); return; }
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
    var msg="Notification de test envoyée à "+(j.sent||0)+" appareil(s)"+(j.failed?" · "+j.failed+" en échec":"")+(j.cleaned?" · "+j.cleaned+" abonnement(s) expiré(s) retiré(s)":"")+".";
    msg+= window._lxAdminPushEndpoint ? "\n\nCet appareil est inscrit : la notification « 🔔 Test Luxyra » doit apparaître dans quelques secondes. Si rien n'apparaît, voir la marche à suivre dans l'aide (autorisations Android / économie de batterie)."
                                      : "\n\nCet appareil n'est PAS inscrit : touchez « 📲 Activer cet appareil ».";
    (await lxAlert(msg));
    if(j.cleaned && typeof lxPushAutoRepare==="function"){ setTimeout(lxPushAutoRepare,500); }
  }catch(e){(await lxAlert("Erreur test : "+e.message));}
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
  var _etat='<div style="padding:8px 10px;margin-bottom:8px;border-radius:8px;font-size:12px;'+(_ceDev?'background:rgba(74,222,128,.1);color:#4ade80">✅ Cet appareil est inscrit depuis le '+new Date(_ceDev.created_at).toLocaleString("fr-FR",{day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit"})+(_ceDev.last_used_at?' · dernière notification envoyée le '+new Date(_ceDev.last_used_at).toLocaleString("fr-FR",{day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit"}):''):'background:rgba(248,113,113,.1);color:#f87171">❌ Cet appareil n’est pas inscrit (ou son abonnement a expiré) : touchez « 📲 Activer cet appareil ».')+'</div>';
  if(!devs.length){box.innerHTML=_etat+'<div style="padding:10px;color:var(--text3)">Aucun appareil enregistré. Cliquez sur <b>Activer cet appareil</b> ci-dessous.</div>';return;}
  var EV=[["events_admin_reply","💬 Chat support"],["events_new_signup","📝 Inscriptions"],["events_critical","🚨 Erreurs / alertes"],["events_payment_failed","💳 Paiements"],["events_migration","📦 Migrations"]];
  var h="";
  devs.forEach(function(d){
    var last=d.last_used_at?new Date(d.last_used_at).toLocaleDateString("fr-FR"):"jamais";
    h+='<div style="padding:10px;border:1px solid var(--border);border-radius:8px;margin-bottom:8px">'
      +'<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">'
      +'<div style="font-weight:700">'+lxPushNomAppareil(d)+(_ep&&d.endpoint===_ep?' <span style="font-size:11px;color:#4ade80">· cet appareil</span>':'')+'</div>'
      +'<button class="tb-btn" style="padding:4px 10px;font-size:11px;color:var(--red)" data-lx-click="lxPushDisable(\''+saJs(d.id)+'\')">✖ Retirer</button>'
      +'</div>'
      +'<div style="font-size:11px;color:var(--text3);margin-bottom:8px">Enregistré le '+(d.created_at?new Date(d.created_at).toLocaleDateString("fr-FR"):"?")+' · dernière activité : '+last+'</div>'
      +'<div style="display:flex;gap:6px;flex-wrap:wrap">';
    EV.forEach(function(ev){
      var on=!!d[ev[0]];
      h+='<label style="display:flex;align-items:center;gap:4px;font-size:11px;padding:4px 8px;border-radius:6px;background:'+(on?'var(--gold-bg2)':'var(--bg3)')+';cursor:pointer">'
        +'<input type="checkbox" '+(on?"checked":"")+' data-lx-change="lxPushToggleEtRendre(\''+saJs(d.id)+'\',\''+saJs(ev[0])+'\',this.checked)"> '+ev[1]+'</label>';
    });
    h+='</div></div>';
  });
  box.innerHTML=_etat+h;
}
// Nom lisible d'un appareil d'après son service de push (aucune donnée de l'appareil n'est stockée en plus)
function lxPushNomAppareil(d){
  var e=String(d.endpoint||"");
  var t=/fcm\.googleapis\.com/.test(e)?"📱 Chrome / Android":(/notify\.windows\.com/.test(e)?"💻 Windows (Edge)":(/push\.apple\.com/.test(e)?"🍎 Apple (Safari / iPhone)":(/mozilla/.test(e)?"🦊 Firefox":"📱 Appareil")));
  return saEsc(t)+' <span style="font-size:10px;color:var(--text3);font-family:var(--mono)">#'+saEsc(d.id)+'</span>';
}
async function lxPushNeedsBanner(){
  if(!await lxPushSupported())return false;
  if(Notification.permission!=="default")return false;
  return true;
}
var curPage="tableau";window._currentTab="tableau";
// Tarifs par défaut, écrasés au load par loadPlansFromConfig() qui lit app_config
var PLANS=[{id:"essential",nom:"Essentiel",prix:14.99,couleur:"var(--blue)"},{id:"pro",nom:"Pro",prix:24.99,couleur:"var(--gold)"}];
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
function statusB(s){var m={active:{c:"green",l:"Actif"},trial:{c:"orange",l:"Essai"},past_due:{c:"red",l:"Impayé"},suspended:{c:"red",l:"Suspendu"},cancelled:{c:"red",l:"Résilié"},ferme:{c:"red",l:"🔒 Fermé"}};var x=m[s]||{c:"blue",l:s};return '<span class="badge badge-'+x.c+'">'+saEsc(x.l)+'</span>';}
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
function lxMfaModale(html){ var m=document.getElementById("lxMfa"); if(!m){ m=document.createElement("div"); m.id="lxMfa"; m.style.cssText="position:fixed;inset:0;background:rgba(0,0,0,.75);z-index:100000;display:flex;align-items:center;justify-content:center;padding:16px"; document.body.appendChild(m); } m.innerHTML='<div style="background:var(--bg2);border:1px solid var(--gold);border-radius:16px;padding:26px;max-width:380px;width:100%;text-align:center">'+html+'</div>'; lxDlgOuvert(m); return m; }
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
    if(_rs && Number(_rs.secondes)===0) showErr("Session de plus de 12 heures fermée par le serveur : reconnectez-vous (mot de passe + code).");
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
      lxMfaModale('<div style="font-size:30px">🔐</div><h2 style="color:var(--gold);margin:6px 0">Double authentification</h2><div style="font-size:13px;color:var(--text2);margin-bottom:12px">Saisissez le code à 6 chiffres de votre application d’authentification.</div><input id="lxMfaCode" inputmode="numeric" maxlength="6" autocomplete="one-time-code" style="width:100%;font-size:24px;letter-spacing:6px;text-align:center;padding:10px;border-radius:10px;background:var(--bg3);color:var(--text);border:1px solid var(--border)"><div id="lxMfaErr" style="color:var(--red);font-size:12px;min-height:18px;margin-top:6px"></div><button id="lxMfaOk" class="tb-btn primary" style="width:100%;margin-top:6px">Valider</button><button id="lxMfaOut" class="tb-btn" style="width:100%;margin-top:6px">Se déconnecter</button>');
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
  el.innerHTML='<div style="min-height:100vh;display:flex;align-items:center;justify-content:center;padding:16px"><div style="background:var(--bg2);border:1px solid var(--border);border-radius:16px;padding:28px;max-width:420px;width:100%;text-align:center">'+
    '<div style="font-size:34px">🔐</div><h2 style="color:var(--gold);margin:8px 0">Activez la double authentification</h2>'+
    '<div style="font-size:14px;color:var(--text2);line-height:1.5;margin-bottom:16px">L’administration ne s’ouvre qu’avec un code à 6 chiffres en plus du mot de passe. Tant qu’elle n’est pas activée, aucun droit administrateur n’est donné.</div>'+
    '<button class="tb-btn primary" style="width:100%;min-height:44px;font-size:15px" data-lx-click="lxMfaActiver()">Activer maintenant</button>'+
    '<button class="tb-btn" style="width:100%;min-height:40px;margin-top:8px" data-lx-click="doAdminLogout()">Se déconnecter</button></div></div>';
}
async function lxMfaActiver(){
  var en=await _sb.auth.mfa.enroll({factorType:"totp", friendlyName:"Luxyra admin "+lxJourParis()});
  if(en.error){ (await lxAlert("Activation impossible : "+en.error.message)); return; }
  var t=en.data.totp||{};
  lxMfaModale('<h2 style="color:var(--gold);margin-bottom:6px">Activer la double authentification</h2><div style="font-size:13px;color:var(--text2);margin-bottom:10px">1. Scannez ce QR code avec Google Authenticator, Microsoft Authenticator ou une application équivalente.</div><div style="background:#fff;border-radius:10px;padding:10px;display:inline-block"><img src="'+t.qr_code+'" style="width:190px;height:190px"></div><div style="font-size:11px;color:var(--text3);margin:8px 0;word-break:break-all">Clé manuelle : '+saEsc(t.secret||"")+'</div><div style="font-size:13px;color:var(--text2);margin:6px 0">2. Saisissez le code affiché :</div><input id="lxMfaCode" inputmode="numeric" maxlength="6" style="width:100%;font-size:22px;letter-spacing:6px;text-align:center;padding:8px;border-radius:10px;background:var(--bg3);color:var(--text);border:1px solid var(--border)"><div id="lxMfaErr" style="color:var(--red);font-size:12px;min-height:18px;margin-top:6px"></div><button id="lxMfaOk" class="tb-btn primary" style="width:100%">Activer</button><button class="tb-btn" style="width:100%;margin-top:6px" data-lx-click="lxMfaFermer()">Plus tard</button>');
  document.getElementById("lxMfaOk").onclick=async function(){
    var code=document.getElementById("lxMfaCode").value.replace(/\D/g,"");
    var r=await _sb.auth.mfa.challengeAndVerify({factorId:en.data.id, code:code});
    if(r.error){ document.getElementById("lxMfaErr").textContent="Code incorrect, réessayez"; return; }
    window._lxMfaActive=true; lxMfaFermer(); (await lxAlert("✅ Double authentification activée. Elle sera demandée à chaque connexion à l’admin."));
    var b=document.getElementById("lxMfaBandeau"); if(b) b.remove();
    if(!_online){ try{ await _sb.auth.signOut({scope:"local"}); }catch(_e){} showLogin(); showErr("Double authentification activée : reconnectez-vous (mot de passe + code)."); }
  };
}
setInterval(function(){ try{ if(_online && window._lxMfaActive===false && !document.getElementById("lxMfaBandeau")){ var b=document.createElement("div"); b.id="lxMfaBandeau"; b.style.cssText="position:fixed;bottom:14px;right:14px;z-index:150;background:rgba(239,83,80,.15);border:1px solid var(--red);color:var(--text);border-radius:12px;padding:10px 14px;font-size:13px;max-width:320px"; b.innerHTML='<button aria-label="Replier" title="Replier" style="float:right;background:none;border:none;color:var(--text2);font-size:16px;cursor:pointer;min-width:32px;min-height:32px" data-lx-click="lxMfaBandeauReplier(this)">✕</button><div class="lxMfaCorps">🔐 <b>Sécurisez l’admin</b> : activez la double authentification. <button class="tb-btn primary" style="margin-top:6px;width:100%;min-height:40px" data-lx-click="lxMfaActiver()">Activer maintenant</button></div>'; document.body.appendChild(b); } }catch(e){} }, 3000);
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
    b.innerHTML='<div class="lx-bd-plein"><button class="lx-bd-fermer" type="button" aria-label="Réduire" title="Réduire" data-lx-click="lxBandeauReplier(true)">×</button>📄 <b>Attestation de conformité (caisse) version '+saEsc(LX_ATT.versionMajeure)+'</b> : le volet éditeur est à signer pour que les établissements puissent signer le leur. <button class="tb-btn primary" style="margin-top:6px;width:100%" data-lx-click="lxAttEdOuvrir()">Lire et signer</button></div>'+
      '<button class="lx-bd-mini" type="button" data-lx-click="lxBandeauReplier(false)" title="Attestation à signer">📄 Attestation à signer</button>';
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
  var _m=lxMfaModale('<h2 style="color:var(--gold);margin:0 0 6px">Attestation de conformité de la caisse — volet 1 (éditeur)</h2><div style="font-size:12px;color:var(--text2);margin-bottom:8px">Modèle officiel BOI-LETTRE-000242. Version '+saEsc(LX_ATT.versionMajeure)+' (logiciel '+saEsc(LX_ATT.versionLogiciel)+'). Une fois signé, ce texte ne peut plus être modifié.</div>'+
    '<div style="text-align:left;max-height:50vh;overflow:auto;font-size:13px;line-height:1.55;background:var(--bg3);border-radius:10px;padding:12px">'+saEsc(txt).split("\n\n").map(function(x){return '<p style="margin:0 0 10px">'+x+'</p>';}).join('')+'</div>'+
    '<input id="lxAttEdNom" value="'+saEsc(LX_ATT.editeur.representant)+'" style="width:100%;margin-top:10px;padding:8px;border-radius:8px;background:var(--bg3);color:var(--text);border:1px solid var(--border)">'+
    '<label style="display:flex;gap:8px;text-align:left;font-size:12px;margin-top:8px"><input type="checkbox" id="lxAttEdOk"> Je suis le représentant légal de l’éditeur et je signe électroniquement ce volet 1.</label>'+
    '<div id="lxAttEdErr" style="color:var(--red);font-size:12px;min-height:18px;margin-top:6px"></div>'+
    '<button id="lxAttEdBtn" class="tb-btn primary" style="width:100%">Signer le volet 1</button><button class="tb-btn" style="width:100%;margin-top:6px" data-lx-click="lxMfaFermer()">Plus tard</button>');
  try{ _m.firstChild.style.maxWidth="640px"; }catch(e){}
  document.getElementById("lxAttEdBtn").onclick=async function(){
    var nom=document.getElementById("lxAttEdNom").value.trim(), e=document.getElementById("lxAttEdErr");
    if(!nom||!document.getElementById("lxAttEdOk").checked){ e.textContent="Nom et case à cocher obligatoires"; return; }
    this.disabled=true;
    var r=await _sb.rpc("nf525_signer_editeur",{p_version:LX_ATT.versionMajeure,p_mise_sur_marche:LX_ATT.miseSurMarche,p_signataire:nom,p_texte:txt,p_user_agent:navigator.userAgent});
    if(r.error){ e.textContent=r.error.message; this.disabled=false; return; }
    lxMfaFermer(); var b=document.getElementById("lxAttEdBandeau"); if(b) b.remove(); document.body.classList.remove("lx-bd-ouvert","lx-bd-replie");
    (await lxAlert("✅ Volet 1 signé. Les établissements peuvent maintenant signer leur volet 2 dans l’application (Paramètres → Caisse → Conformité de la caisse → Mon attestation)."));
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
    '<button class="tb-btn'+(on?'':' primary')+'" data-lx-click="lxAttRelanceBasculer('+(!on)+')">'+(on?'⏸ Couper l’email de rappel':'✉️ Activer l’email de rappel (1 seul envoi)')+'</button></div>'+
    '<div style="font-size:12px;color:var(--text3);margin:6px 0 10px">Uniquement pour les abonnements payés (pas en essai) : bandeau sur l’accueil de l’application + un seul email, 1 jour après le paiement, s’il n’a pas signé. '+(on?'<b style="color:var(--green)">Activé</b>':'<b style="color:var(--orange)">Désactivé</b>')+'</div>';
  L.forEach(function(s){ var x=sig[s.id], m=em[s.id];
    h+='<div style="display:flex;justify-content:space-between;gap:8px;padding:6px 0;border-top:1px solid var(--border);font-size:13px"><span>'+saEsc(s.nom)+'</span><span>'+(x?'<span style="color:var(--green)">✅ signée le '+new Date(x.signe_le).toLocaleDateString("fr-FR")+' ('+saEsc(x.representant)+')</span>':(nonC[s.id]?'<span style="color:var(--text3)">non concerné ('+saEsc(nonC[s.id])+')</span>':'<span style="color:var(--orange)">⏳ à signer</span>'+(prev[s.id]?' <span style="color:var(--text3)">(v'+saEsc(prev[s.id].version_majeure)+' signée le '+new Date(prev[s.id].signe_le).toLocaleDateString("fr-FR")+' — mise à jour en cours)</span>':''))+(m?' · <span style="color:var(--text3)">rappel envoyé le '+new Date(m.envoye_le).toLocaleDateString("fr-FR")+(m.ouvert_le?' (ouvert)':'')+'</span>':''))+'</span></div>'; });
  el.innerHTML=h+'</div>';
}
async function lxAttRelanceBasculer(on){
  if(!(await lxConfirm(on?"Activer l’email de rappel ? Chaque établissement ABONNÉ (pas en essai) qui a déjà encaissé et n’a pas signé recevra UN seul email, demain matin.":"Couper l’email de rappel ?"))) return;
  // 2026-10-31 (I7) : écriture atomique côté serveur, seules ces clés changent
  var _patch={relance_attestation_active:on};
  var r=await _sb.rpc("admin_config_maj",{p_cles:_patch,p_auteur:"admin (attestation)"});
  var merged=Object.assign({},window._appConfig||{},_patch);
  var cur={data:{config:Object.assign({},(r.data&&r.data.avant)||{})}};
  if(r.error){ (await lxAlert("❌ "+r.error.message)); return; } window._appConfig=merged;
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
function lxLiaisonPoser(ok){ _lxLiaison=!!ok; var st=document.getElementById("onlineStatus"); if(!st) return; var bon=_lxLiaison&&navigator.onLine!==false; st.textContent=bon?"● En ligne":"● Hors connexion"; st.style.color=bon?"var(--green)":"var(--orange)"; }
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
  return '<div class="card" role="alert" style="border-left:4px solid var(--orange);font-size:13px"><b>Lecture impossible</b> : '+saEsc(quoi)+'. Cette liste n’est peut-être pas vide. <button type="button" class="tb-btn" data-lx-click="'+clic+'">Réessayer</button></div>'; }
// 28/12/2026 (lot 2, n° 60) : une lecture tardive ne redessine la page que si elle est toujours affichée, sans saisie ni fenêtre en cours
function lxRendreSi(tab,sub){ if(window._currentTab!==tab||(window._currentSub||null)!==(sub||null)) return false; var a=document.activeElement; if((a&&/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName))||lxCoucheDessus()||document.getElementById("detailOverlay").classList.contains("open")) return false; render(); return true; }
// Listes lues à la connexion : erreur gardée pour l'écran ; « Réessayer » relit et redessine
window._LECT={};
function lxListeErreur(k,quoi){ return window._LECT[k]?lxErreurLecture(quoi,"lxListesReessayer()"):""; }
async function lxListesReessayer(){
  var d=document.getElementById("lxLectures"); if(d) d.innerHTML='<div role="status" style="font-size:13.5px">Nouvelle lecture en cours…</div>';
  await Promise.all([lxListesRelire(),loadPlansFromConfig(),window._LECT.raccourcis?loadShortcuts():null]); lxLecturesDire();
  // jamais redessiner par-dessus une saisie en cours, des réglages non enregistrés ou une fiche ouverte
  var saisie=[].some.call(document.querySelectorAll("#mainContent textarea"),function(x){ return x.value!==x.defaultValue; });
  if(!saisie&&!window._lxReglagesModifie&&!document.getElementById("detailOverlay").classList.contains("open")&&!lxCoucheDessus()) render(); else if(window._currentTab==="tableau") lxTdbRendu(); }
// Texte d'un échec d'ÉCRITURE : sans réponse, on ne dit jamais « non fait »
function lxEchecTexte(d,ou){ return d.reseau?"Résultat inconnu : la réponse n’est pas arrivée. Vérifiez "+(ou||"dans Stripe")+" avant de recommencer.":"❌ "+d.error; }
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
  d=document.createElement("div"); d.id="lxLectures"; d.setAttribute("role","alert"); d.style.cssText="position:fixed;left:50%;transform:translateX(-50%);bottom:16px;z-index:10030;width:min(520px,calc(100vw - 24px));box-sizing:border-box;background:var(--bg2);border:1px solid var(--orange);border-radius:12px;padding:12px 16px;display:flex;gap:10px;align-items:center;flex-wrap:wrap;box-shadow:0 8px 30px rgba(0,0,0,.5)";
  d.innerHTML='<div style="flex:1 1 240px;font-size:13.5px"><b>Lecture impossible</b> : '+saEsc(L.map(function(k){ return LX_LECTURES[k]; }).join(", "))+'. Les pages concernées peuvent être incomplètes.</div><button type="button" class="tb-btn primary" data-lx-click="lxListesReessayer()">Réessayer</button><button type="button" class="tb-btn" data-lx-click="lxRetirerId(\'lxLectures\')">Fermer</button>'; document.body.appendChild(d);
}
function lxEcranPanne(){
  document.querySelector(".sidebar").style.display="none"; document.querySelector(".burger").style.display="none";
  var el=document.getElementById("mainContent"); el.style.marginLeft="0"; var hors=navigator.onLine===false;
  el.innerHTML='<div style="min-height:100vh;display:flex;align-items:center;justify-content:center;padding:16px"><div class="card" role="alert" style="max-width:420px;width:100%;text-align:center"><div style="font-weight:800;font-size:17px;margin-bottom:8px">'+(hors?'Pas de connexion internet':'Service momentanément indisponible')+'</div><div style="font-size:13.5px;color:var(--text2);line-height:1.6;margin-bottom:16px">'+(hors?'Vérifiez votre connexion, puis réessayez.':'Le panneau n’a pas pu lire vos informations. Votre mot de passe n’est pas en cause et vous restez connecté.')+'</div><button type="button" class="tb-btn primary" data-lx-click="lxRecharger()">Réessayer</button></div></div>';
}
function lxRecharger(){ location.reload(); }

function showLogin(){
  document.querySelector(".sidebar").style.display="none";
  document.querySelector(".burger").style.display="none";
  var el=document.getElementById("mainContent");
  el.style.marginLeft="0";
  el.innerHTML='<div style="min-height:100vh;display:flex;align-items:center;justify-content:center"><div style="background:var(--bg2);border:1px solid var(--border);border-radius:16px;padding:32px;max-width:380px;width:100%"><div style="text-align:center;margin-bottom:24px"><img src="data:image/webp;base64,UklGRigDAABXRUJQVlA4IBwDAACQDwCdASowADAAPlEij0WjoaETnASQOAUEsYBXJ605F9ePOejDbec73pwG84/6hxHu6q1dzC/+R9wHs1+hv+V/efgG/Vr/Z9eT9t/Yt/XlTKjrpPnVbcfCR8tAOR6dRsfqF3udzZAdGylkMu2pczclBrwDhuRUDlbkjXhfxbiQjs9IdEwgAP78pX/Fh/xQon4sa1CAyc1/ohBG4jmXYWWfjbcyo11jsoAEsbKeULzwh4FPpVJacD7br1LCiiTDp6xN56OfIpUJgCP+FWVUJOptF9MFJb8tE/3ifo4Ng0+lY/VlDL4D/TB2T4CbrArX9vFDoA8SUi/m517TEcmWSSbht5H+dTrB2o0es+G2o659GdTCDQNyr9Hh8vrb3Y6Cc6zsBIJZMqmmOLAm9+SJtf95P9+xYORz7ZuF8tvS94dtKJwJGMeX8OQXzRL0KFHATmXJUqnLKsq/v1Zf1kmomC9u7aTBJ/4O7vOnFN6wS2rvppGtBvfLZ/FtS03eYzgPGzOItPGsadUwy7fTb/FZEnSeVSH1zzIXIEq/8+S7Ccq2dHZ69n6L9OXHDU5ajWGModmSmmOJLh/aBVTZvjrBUfHG4B0cxIHE16Jy/o5+f+wQRxjDHFxSihTQKV4cl4Vb322dDJx61utw0XwrKdyfqVuW7nGFAECCSOFIpzrlhBKChYG2Vd9wgu58MRtO2nPzXO1PkMGAe+QaaBL1S71cD0zDIE3yhpFNwL+TMswCh6JWdmOur6ca76M1MH1a76WXsgpuEc7lPJi3+mziL0Dv52LSajdG/5teMdG2pP/5GsX1GyLUZK9NnA2iIGNVArxMbvXQ15D/UVozmLf0GPQ5ICgwSw5Iv76FLCxKVsgS8ARQG8E3hqqMSb7XYCoHuYkTlowqF0qTthXyq89GJ++pf7hud/OAcFnN3z5dNSSvK8XkfJdwyJKp9Pcsug48wzT+NiKadVrEIS2eKfhxhdS8bzoWPR96Ff4lh9zxrh2Q8iLrcjwyaE+NrgC+wprpy9eV3uy1L7nH2heVxDPHLS4Qou4afIINoUvdBbv7wAAA" style="width:48px;height:48px;border-radius:10px;margin-bottom:8px" alt="L"><div style="font-size:28px;font-weight:900;color:var(--gold);letter-spacing:3px">LUXYRA</div><div style="font-size:12px;color:var(--text3);font-family:var(--mono);letter-spacing:2px">ADMINISTRATION</div></div><div id="loginErr" style="display:none;background:var(--red-bg);color:var(--red);padding:10px;border-radius:8px;font-size:13px;margin-bottom:12px"></div><form id="lxLoginForm" data-lx-submit="event.preventDefault();doLogin();return false" autocomplete="on"><div style="margin-bottom:12px"><label for="aEmail" style="font-size:12px;color:var(--text2);display:block;margin-bottom:4px">E-mail</label><input id="aEmail" name="username" type="email" autocomplete="username" inputmode="email" autocapitalize="none" spellcheck="false" style="width:100%;padding:10px 14px;border-radius:10px;border:1px solid var(--border);background:var(--bg3);color:var(--text);font-size:16px" placeholder="adresse e-mail"></div><div style="margin-bottom:20px"><label for="aPass" style="font-size:12px;color:var(--text2);display:block;margin-bottom:4px">Mot de passe</label><input id="aPass" name="password" type="password" autocomplete="current-password" style="width:100%;padding:10px 14px;border-radius:10px;border:1px solid var(--border);background:var(--bg3);color:var(--text);font-size:16px" placeholder="••••••••"></div><button type="submit" style="min-height:44px;width:100%;padding:12px;border-radius:10px;background:var(--gold);color:#000;font-weight:700;font-size:15px;border:none;cursor:pointer">Se connecter</button></form></div></div>';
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
  el.innerHTML='<div style="min-height:100vh;display:flex;align-items:center;justify-content:center;flex-direction:column;gap:12px;color:var(--text2)"><div style="font-size:28px">🔓</div><div style="font-weight:700;color:var(--gold)">Connexion réussie</div><div style="font-size:13px">Chargement de l\'admin…</div><div id="lxChargLong" role="status"></div></div>';
  setTimeout(function(){ var z=document.getElementById("lxChargLong"); if(z) z.innerHTML='<div class="card" style="max-width:380px;text-align:center;font-size:13px;line-height:1.6">Le chargement prend plus de temps que d’habitude. Vous pouvez attendre encore un peu ou réessayer.<div style="margin-top:12px"><button type="button" class="tb-btn primary" data-lx-click="lxRecharger()">Réessayer</button></div></div>'; },6000);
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
function lxErreurConnexion(e){
  var m=String((e&&e.message)||e||""), st=Number(e&&e.status)||0;
  if(/invalid login credentials|invalid_credentials|invalid email or password/i.test(m)) return "E-mail ou mot de passe incorrect.";
  if(/email not confirmed/i.test(m)) return "Adresse e-mail pas encore confirmée.";
  if(st===429||/rate limit|too many/i.test(m)) return "Trop de tentatives : patientez quelques minutes avant de réessayer.";
  if(/fetch|network|failed to fetch|load failed/i.test(m)) return "Connexion au serveur impossible : vérifiez internet puis réessayez.";
  if(/user.*(banned|disabled)/i.test(m)) return "Ce compte est désactivé.";
  return "Connexion impossible. Réessayez dans un instant.";
}
function showErr(m){var e=document.getElementById("loginErr");if(e){e.style.display="block";e.textContent=m;}}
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
    if(!(await lxConfirm("La déconnexion n’a pas abouti : les autres appareils sont TOUJOURS connectés.\n\n"+lxErreurConnexion(err)+"\n\nRéessayer ?",{titre:"Appareils toujours connectés",ok:"Réessayer",danger:true}))) return;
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
    if(sec<=0){ await doAdminLogout("Session de plus de 12 heures fermée par le serveur : reconnectez-vous (mot de passe + code)."); return; }
    if(sec>600) _prev12=false; // 2026-10-31 : réarmé après reconnexion
    if(sec<=600 && !_prev12){ _prev12=true; try{ toast("⏳ Votre session admin se termine dans "+Math.max(1,Math.round(sec/60))+" min (durée maximale 12 h) : enregistrez ce que vous faites."); }catch(_e){} }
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
  {id:'tableau',icon:'📊',label:'Aujourd’hui',subs:[]},
  {id:'audience',icon:'📈',label:'Audience & clients',subs:[]},
  {id:'salons',icon:'🏠',label:'Établissements',subs:[
    {id:'liste',label:'Liste & fiches'},{id:'inscriptions',label:'Inscriptions',badge:'inscriptions'},
    {id:'demandes',label:'Demandes d’essai',badge:'demandes'},{id:'migrations',label:'Migrations',badge:'migrations'},
    {id:'fermetures',label:'Fermetures & archives'}]},
  {id:'revenus',icon:'💰',label:'Revenus & abonnements',subs:[
    {id:'mrr',label:'Revenu mensuel & historique'},{id:'stripe',label:'Stripe'},{id:'impayes',label:'Essais & impayés',badge:'impayes',badge2:'essais'},
    {id:'bons',label:'Bons cadeaux'},{id:'parrainage',label:'Parrainage'},{id:'sms',label:'Revenus SMS'},{id:'urssaf',label:'Déclaration URSSAF'}]},
  {id:'communication',icon:'💬',label:'Support',subs:[
    {id:'chat',label:'Boîte de réception',badge:'chat'},{id:'bot',label:'Base du bot'}]},
  {id:'diffusion',icon:'📣',label:'Communication',subs:[
    {id:'sms',label:'SMS (Brevo)'},{id:'email',label:'Modèles & relances e-mail'},{id:'emailstats',label:'Statistiques d’envoi'},{id:'desinscriptions',label:'Désinscriptions'}]},
  {id:'qualite',icon:'🛡️',label:'Qualité & conformité',subs:[
    {id:'areparer',label:'À réparer',badge:'areparer'},{id:'monitoring',label:'Monitoring',avance:true},{id:'nf525',label:'NF525 & attestations'},
    {id:'clotures',label:'Clôtures Z'},{id:'sauvegardes',label:'Sauvegardes & tâches de nuit'},{id:'rgpd',label:'RGPD & purges'},
    {id:'journal',label:'Journal admin'},{id:'claude',label:'Demandes à Claude',badge:'claude'}]},
  {id:'croissance',icon:'🚀',label:'Croissance & réglages',subs:[
    {id:'annuaire',label:'Annuaire & SEO'},{id:'analytics',label:'Chiffres clés'},{id:'cohortes',label:'Cohortes'},
    {id:'reglages',label:'Réglages & notifications'},{id:'legal',label:'Légal'},{id:'systeme',label:'Système & intégrations',avance:true},{id:'liens',label:'Liens externes'}]}
];
// 2026-10-31 (I10) : pages techniques visibles dans le menu seulement en « mode avancé » (toujours accessibles
// par la recherche Ctrl+K, les alertes et les liens directs).
function lxModeAvance(){ try{ return localStorage.getItem('lx_mode_avance')==='1'; }catch(e){ return false; } }
function lxModeAvanceBasculer(){ try{ localStorage.setItem('lx_mode_avance', lxModeAvance()?'0':'1'); }catch(e){} toast(lxModeAvance()?'Mode avancé activé : pages techniques visibles.':'Mode avancé désactivé.'); lxMenuRendu(); if(typeof render==='function') render(); }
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
  var bdg=function(k,cls){ var v=B[k]||0; return '<span class="sb-badge"'+(LX_BADGE_IDS[k]?' id="'+LX_BADGE_IDS[k]+'"':'')+(cls?' style="'+cls+'"':'')+'>'+(v>0?saEsc(v):'')+'</span>'; };
  var h='<button type="button" class="sb-item" data-lx-click="lxRechercheOuvrir()" title="Rechercher (Ctrl+K ou /)"><span class="icon">🔍</span>Rechercher<span class="lx-kbd" style="margin-left:auto;font-size:10px;color:var(--text3)">Ctrl K</span></button>';
  LX_MENU.forEach(function(sec){
    var act=(sec.id===tab);
    var badgeSec='';
    if(sec.id==='tableau') badgeSec=bdg('tableau');
    else if(sec.id==='salons') badgeSec='<span class="sb-badge" id="badgeSalons" style="background:var(--bg4);color:var(--text2)">'+(B.salons||'')+'</span>';
    else if(sec.id==='communication') badgeSec=act?'':bdg('chat');
    else if(sec.id==='qualite') badgeSec=act?'':((B.areparer?'<span class="sb-badge">'+saEsc(B.areparer)+'</span>':'')+bdg('claude','background:var(--purple);margin-left:4px'));
    else if(sec.id==='revenus') badgeSec=act?'':((B.impayes?'<span class="sb-badge" title="Impayés" style="background:var(--red)">'+saEsc(B.impayes)+'</span>':'')+(B.essais?'<span class="sb-badge" title="Essais qui finissent sous 7 jours" style="background:var(--orange);margin-left:4px">'+saEsc(B.essais)+'</span>':''));
    h+='<button type="button" class="sb-item'+(act?' active':'')+'"'+(act?' aria-current="page"':'')+' data-tab="'+sec.id+'" data-lx-click="nav(\''+saJs(sec.id)+'\')"><span class="icon">'+sec.icon+'</span>'+saEsc(sec.label)+badgeSec+'</button>';
    if(act && sec.subs.length){
      lxSubsVisibles(sec, sub).forEach(function(x){
        h+='<button type="button" class="sb-sub'+(x.id===sub?' active':'')+'"'+(x.id===sub?' aria-current="page"':'')+' data-lx-click="nav(\''+saJs(sec.id)+'\',\''+saJs(x.id)+'\')">'+saEsc(x.label)+(x.badge?bdg(x.badge):'')+(x.badge2&&(B[x.badge2]||0)>0?bdg(x.badge2,'background:var(--orange);margin-left:4px'):'')+'</button>';
      });
    }
  });
  h+='<button type="button" class="sb-item" data-lx-click="lxModeAvanceBasculer()" aria-pressed="'+(lxModeAvance()?'true':'false')+'" title="Afficher ou masquer les pages techniques (Monitoring, Système, constantes)" style="margin-top:10px;opacity:.75"><span class="icon">⚙️</span>Mode avancé : '+(lxModeAvance()?'activé':'désactivé')+'</button>';
  el.innerHTML=h;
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
    var x='<div class="lx-subbar" role="tablist" aria-label="Sous-pages">'; // lot A E7/M3 : une ligne de puces défilantes
    lxSubsVisibles(sec, sub).forEach(function(it){
      var act=(sub===it.id), n=it.badge?(B[it.badge]||0):0;
      var badge=n>0?' <span style="display:inline-block;background:linear-gradient(135deg,#e74c3c,#c0392b);color:#fff;font-size:10px;font-weight:800;padding:2px 7px;border-radius:10px;margin-left:4px;min-width:18px;text-align:center">'+saEsc(n)+'</span>':'';
      var n2=it.badge2?(B[it.badge2]||0):0; if(n2>0) badge+=' <span title="Essais qui finissent sous 7 jours" style="display:inline-block;background:var(--orange);color:#fff;font-size:10px;font-weight:800;padding:2px 7px;border-radius:10px;margin-left:4px;min-width:18px;text-align:center">'+saEsc(n2)+'</span>';
      x+='<button type="button" role="tab" aria-selected="'+(act?'true':'false')+'" class="tb-btn" style="position:relative;'+(act?'background:var(--gold-bg);border-color:var(--gold);color:var(--gold)':'')+'" data-lx-click="nav(\''+saJs(tab)+'\',\''+saJs(it.id)+'\')">'+saEsc(it.label)+badge+'</button>';
    });
    return x+'</div>';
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
  // 2026-10-31 (lot A, E3) : le titre de chaque page = son libellé dans le menu (1re sous-page = nom de la section)
  if(tab!=='tableau' && typeof _lxSbLen==='number' && sec && sec.subs.length){
    var _it=sec.subs.filter(function(x){return x.id===sub;})[0]||sec.subs[0];
    var _lib=(_it===sec.subs[0])?sec.label:_it.label;
    var _pg=h.slice(_lxSbLen), _tb='<div class="topbar"><h1>';
    var _i=_pg.indexOf(_tb);
    if(_i>=0 && _i<400){ var _d=_i+_tb.length, _f=_pg.indexOf('<',_d); if(_f>_d) _pg=_pg.slice(0,_d)+saEsc(_lib)+' '+_pg.slice(_f); }
    else if(!(tab==='communication'&&sub!=='bot')) _pg='<div class="topbar"><h1>'+saEsc(_lib)+'</h1></div>'+_pg;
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
  var W=720,H=200,P=32,n=data.length;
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
      labels+='<text x="'+(x+bw/2)+'" y="'+(H-12)+'" text-anchor="middle" fill="var(--text3)" font-size="10" font-family="var(--mono)" opacity="0.6">'+d.label+'</text>';
      return;
    }
    var bh=(d.value/max)*(H-P*2);
    var y=H-P-bh;
    if(d.value>0){
      bars+='<rect x="'+x+'" y="'+y+'" width="'+bw+'" height="'+bh+'" rx="3" fill="url(#gold-grad)" opacity="0.85"><title>'+d.label+': '+fmtM(d.value)+'</title></rect>';
      values+='<text x="'+(x+bw/2)+'" y="'+(y-4)+'" text-anchor="middle" fill="var(--gold)" font-size="9" font-family="var(--mono)" font-weight="700">'+Math.round(d.value)+'</text>';
    }else{
      // Mesuré à 0 € (réel) : trait plein au sol pour le distinguer du "pas de données".
      var y0=H-P;
      bars+='<line x1="'+x+'" y1="'+y0+'" x2="'+(x+bw)+'" y2="'+y0+'" stroke="var(--gold)" stroke-width="2" opacity="0.7"><title>'+d.label+': '+fmtM(0)+' (mesuré)</title></line>';
    }
    labels+='<text x="'+(x+bw/2)+'" y="'+(H-12)+'" text-anchor="middle" fill="var(--text3)" font-size="10" font-family="var(--mono)">'+d.label+'</text>';
  });
  var legend='<div style="font-size:11px;color:var(--text3);margin-top:8px;line-height:1.6">'+(anyData?'Barre dorée = MRR mesuré · trait doré = 0 € mesuré · ':'')+'pointillé gris = pas de données (mois antérieurs au suivi mensuel, démarré en mai 2026).</div>';
  return '<svg viewBox="0 0 '+W+' '+H+'" style="width:100%;height:auto;display:block"><defs><linearGradient id="gold-grad" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#d4a843"/><stop offset="1" stop-color="#b8960f"/></linearGradient></defs>'+bars+labels+values+'</svg>'+legend;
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
  window._clotDate=(p.date==='today')?lxJourParis():null;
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
  if(nf&&nf.verdict==='attention') al.push({niveau:'attention',texte:'NF525 : point(s) à surveiller',page:'qualite/nf525'});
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
    '<div class="kpi-value" style="color:'+(o.couleur||'var(--text)')+';font-size:'+(o.petit?'20px':'26px')+'">'+o.valeur+'</div>'+
    (o.sous?'<div class="kpi-sub">'+o.sous+'</div>':'')+
    (o.liste&&o.liste.length?'<div style="font-size:11px;color:var(--text2);margin-top:6px;line-height:1.5">'+o.liste.slice(0,4).map(function(x){return '• '+x;}).join('<br>')+(o.liste.length>4?'<br>… +'+(o.liste.length-4):'')+'</div>':'')+
    '<div class="kpi-icon">'+(o.icone||'')+'</div></'+bal+'>';
}
function lxTdbRendu(){
  var el=document.getElementById('tdbZone'); if(!el) return;
  var d=window._TDB;
  if(!d){ el.innerHTML='<div class="card" style="text-align:center;color:var(--text3)">Chargement du tableau de bord…</div>'; return; }
  var nom=function(id){ var s=gSalon(id); return s?s.nom:'?'; };
  var h='';
  // 2026-10-31 (lot A, F6) : sans calcul serveur ni liste des établissements, AUCUN chiffre : « — » et Réessayer
  // 26/12/2026 (revue, n° 2) : si la liste a été lue, ce qu'elle permet de compter est affiché, le reste est dit « non vérifié »
  if(window._TDBerr && window._SALONS_OK) h+='<div class="card" role="alert" style="border-left:4px solid var(--orange);margin-bottom:14px"><div style="font-weight:700;margin-bottom:6px">Tableau de bord incomplet</div><div style="font-size:12px;color:var(--text2);margin-bottom:10px">Le calcul n\'a pas abouti ('+saEsc(window._TDBerr)+'). Seuls les points lus dans la liste des établissements sont affichés.</div><button class="tb-btn primary" data-lx-click="lxTdbRessayer()">Réessayer</button></div>';
  else if(window._TDBerr){ el.innerHTML='<div class="card" style="border-left:4px solid var(--orange)"><div style="font-weight:700;margin-bottom:6px">Tableau de bord indisponible pour le moment</div><div style="font-size:12px;color:var(--text2);margin-bottom:10px">Le calcul n\'a pas abouti ('+saEsc(window._TDBerr)+'). Les chiffres ne sont pas affichés plutôt que d\'être faux.</div><div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:10px">'+['Revenu mensuel','Payants','Essais','Impayés'].map(function(t){return '<div class="kpi" style="min-width:120px"><div class="kpi-label">'+t+'</div><div class="kpi-value">—</div></div>';}).join('')+'</div><button class="tb-btn primary" data-lx-click="lxTdbRessayer()">Réessayer</button></div>'; return; }

  // Données partagées
  var LIB_BLOCS={revenu:'revenu au tarif',abonnes:'nombre d’établissements',releve:'relevé mensuel',essais:'essais qui finissent',essais_termines:'essais terminés',impayes:'impayés',assistance:'assistance',compteurs:'demandes, migrations et rappels'}, blocs=(d.blocs_en_erreur||[]).map(function(x){ return LIB_BLOCS[x.bloc]||x.bloc; });
  // lot 2 : contrôles pas encore arrivés (aucune valeur) ou en échec : dits, jamais comptés comme « en ordre »
  var CT=window._TDBc, noms=Object.keys(LX_CONTROLES), cours=noms.filter(function(n){ var c=CT[n]; return !c||(!c.d&&!c.err); }), supC=!!window._TDBsupLect&&!window._TDBsup;
  noms.forEach(function(n){ if(CT[n]&&CT[n].err) blocs.push(LX_CONTROLES[n].lib+' ('+CT[n].err+')'); });
  var attend=cours.map(function(n){ return LX_CONTROLES[n].lib; }).concat(supC?['assistance']:[],window._listesLect?['établissements']:[]);
  if(blocs.length) h+='<div class="card" role="alert" style="border-left:4px solid var(--orange);margin-bottom:14px;font-size:13px"><b>Lecture impossible</b> : '+saEsc(blocs.join(', '))+'. Le reste du tableau est à jour. <button class="tb-btn" data-lx-click="lxTdbRessayer()">Réessayer</button></div>';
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
  if(nouveaux.length) A.push({niveau:'info',texte:nouveaux.length+' nouvel(aux) établissement(s) à accueillir (étape « Nouveau »)',page:'salons/liste',af:{etape:'nouveau'}});
  if(window._SALON_HEALTH){ var sf=SALONS.filter(function(s){var hh=_salonHealthOf(s.id);return hh&&hh.score!=null&&hh.score<40&&mrrOf(s)>0&&(Date.now()-new Date(s.created).getTime())>14*864e5;}); if(sf.length) A.push({niveau:'attention',texte:sf.length+' client(s) avec une santé faible (< 40) : '+sf.map(function(x){return x.nom;}).join(', '),page:'salons/liste',af:{tri:'sante'}}); }
  if(d.local){ var rp=SALONS.filter(function(s){var su2=asSuivi(s.id);return su2.rappel_le&&su2.rappel_le<=auj;}); if(rp.length) A.push({niveau:'info',texte:rp.length+' rappel(s) prévu(s)',page:'salons/liste',af:{rappel:'1',tri:'rappel'}}); }
  if(smsFr!=null && smsFr<C.seuil) A.push({niveau:'attention',texte:'Crédits SMS : environ '+smsFr+' envois restants',page:'diffusion/sms'});
  if(sv && !sv.erreur && !sv.ok) A.push({niveau:'grave',texte:'Sauvegarde de nuit en échec ou en retard',page:'qualite/sauvegardes'});
  var ord={grave:0,attention:1,info:2}; A.sort(function(a,b){return ((a.niveau in ord)?ord[a.niveau]:2)-((b.niveau in ord)?ord[b.niveau]:2);});
  var col={grave:'#ef5350',attention:'#ff9800',info:'#64b5f6'}, lib={grave:'GRAVE',attention:'À VOIR',info:'INFO'};
  window._TDBalertes=A;
  // ===== 14/12/2026 : page « Aujourd'hui » (proposition 1 validée) : À traiter (chaque point avec son action), En ordre, Chiffres =====
  var nAtt=se?se.attente.length:null;
  var _pt={grave:'var(--red)',attention:'var(--orange)',info:'var(--text3)'};
  var _ligne=function(coul,titre,sous,bouton,clic,plein){
    return '<div style="display:flex;gap:14px;align-items:center;padding:14px 4px;border-top:1px solid var(--border)">'+
      '<span style="width:8px;height:8px;border-radius:50%;flex:none;background:'+coul+'"></span>'+
      '<div style="flex:1;min-width:0"><div style="font-size:14px;font-weight:600">'+titre+'</div>'+(sous?'<div style="font-size:12.5px;color:var(--text2)">'+sous+'</div>':'')+'</div>'+
      (bouton?'<button type="button" class="tb-btn'+(plein?' primary':'')+'" style="white-space:nowrap" data-lx-click="'+clic+'">'+bouton+'</button>':'')+'</div>';
  };
  var T=[];
  A.forEach(function(x,i){ T.push(_ligne(_pt[x.niveau]||_pt.info, saEsc(x.texte), '', 'Ouvrir', 'lxAlerteOuvrir('+saNum(i)+')', x.niveau==='grave')); });
  var stLib={trial:'essai',suspended:'compte suspendu',cancelled:'résilié',expired:'expiré'};
  if(nAtt){ var _nomsA=se.attente.map(function(id){ var s=gSalon((chatConv(id)||{}).salon_id); return s?s.nom:null; }).filter(function(x,k,t){ return x&&t.indexOf(x)===k; });
    T.unshift(_ligne('var(--orange)', nAtt+' conversation'+(nAtt>1?'s attendent':' attend')+' votre réponse', saEsc(_nomsA.slice(0,3).join(', ')+(_nomsA.length>3?' et '+(_nomsA.length-3)+' de plus':'')), 'Répondre', 'lxSupportOuvrir(\'ouverts\')', true)); }
  lxPausesSansOffre().forEach(function(x){
    T.push(_ligne('var(--orange)', saEsc(x.s.nom)+' — accès ouvert, prélèvement en pause', 'Aucun plan offert en cours : son abonnement n’est pas facturé'+(x.p.reprise_le?' jusqu’au '+fmtD(x.p.reprise_le):'')+'.', 'Ouvrir la fiche', 'lxFicheAbonnement(\''+saJs(x.s.id)+'\')'));
  });
  try{ lxUrsRappels().forEach(function(x){ T.push(_ligne('var(--orange)', saEsc(x.titre), saEsc(x.sous), 'Ouvrir', 'lxAller(\'revenus/urssaf\')')); }); }catch(eU){ console.warn('[urssaf] rappel',eU&&eU.message); }
  // 26/12/2026 (revue, n° 44) : tous les essais terminés comptent dans le total ; au-delà de 8, « Voir les autres »
  var ncV=nc.filter(function(x){ return (asSuivi(x.id)||{}).etape!=='perdu'; }), ncC=(window._tdbNcTous||ncV.length<=8)?0:ncV.length-8; // classé « Perdu » dans le suivi : plus à traiter
  ncV.slice(0,ncC?8:ncV.length).forEach(function(x){
    var su3=asSuivi(x.id)||{};
    T.push(_ligne('var(--orange)', saEsc(x.nom)+' — essai terminé sans abonnement', saEsc(stLib[x.statut]||x.statut||'')+' · terminé il y a '+saEsc(x.depuis_jours)+' j'+(su3.rappel_le?' · rappel prévu le '+fmtD(su3.rappel_le):''), 'Ouvrir la fiche', 'openD(\''+saJs(x.id)+'\')'));
  });
  var nT=T.length+ncC;
  if(ncC) T.push(_ligne('var(--orange)', ncC+' autre'+(ncC>1?'s essais terminés':' essai terminé')+' sans abonnement', '', ncC>1?'Voir les '+ncC+' autres':'Voir l’autre', 'lxTdbNcTous()'));
  // 26/12/2026 (revue, n° 5) : seulement les conversations dont le dernier message vient de Luxyra, sans suite depuis 3 jours
  var cl=se?se.classer.length:0;
  if(cl>0){ nT++; T.push(_ligne('var(--text3)', cl+' échange'+(cl>1?'s ont':' a')+' reçu '+(cl>1?'leur':'sa')+' réponse', 'Sans suite depuis 3 jours : '+(cl>1?'ils peuvent être classés':'il peut être classé')+'.', 'Voir', 'lxSupportOuvrir(\'attente\')')); }
  h+='<div style="font-size:13.5px;color:var(--text2);margin:-4px 0 16px" role="status">'+(nT?nT+' point'+(nT>1?'s demandent':' demande')+' votre attention.'+(attend.length?' Contrôles en cours : '+saEsc(attend.join(', '))+'.':''):attend.length?'Rien de relevé pour l’instant. Contrôles en cours : '+saEsc(attend.join(', '))+'.':(window._TDBerr||blocs.length?'Aucun point relevé, mais tout n’a pas pu être lu.':'Rien ne demande votre attention aujourd\'hui.'))+'</div>';
  h+='<div class="card"><h3 style="letter-spacing:1px">À traiter <span style="color:var(--text3);font-weight:500">('+nT+')</span></h3>'+
     (T.length?T.join(''):'<div style="padding:14px 4px;color:'+(window._TDBerr||blocs.length||attend.length?'var(--text2)':'var(--green)')+';font-weight:600;border-top:1px solid var(--border)">'+(attend.length?'Contrôles en cours…':window._TDBerr||blocs.length?'Aucun point relevé dans ce qui a pu être lu.':'Tout est traité.')+'</div>')+
     '<div style="font-size:11px;color:var(--text3);margin-top:8px">Calculé le '+(d.genere_le?saEsc(new Date(d.genere_le).toLocaleString('fr-FR',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})):'—')+'.'+lxTdbAge()+'</div></div>';

  // Contrôles : quatre points permanents, chacun avec son état (un défaut apparaît aussi dans « À traiter »)
  var _etat=function(ok,titre,sous,page){
    var c=ok===true?'var(--green)':(ok===false?'var(--orange)':'var(--text3)');
    return '<button type="button" class="kpi" data-lx-click="lxAller(\''+saJs(page)+'\')" style="cursor:pointer;display:flex;gap:10px;align-items:center;text-align:left" title="Ouvrir : '+saEsc(titre)+'">'+
      '<span style="width:8px;height:8px;border-radius:50%;flex:none;background:'+c+'"></span><span><span style="display:block;font-size:13px;font-weight:600;color:var(--text)">'+saEsc(titre)+'</span><span style="font-size:12px;color:var(--text2)">'+sous+'</span></span></button>';
  };
  var nfOk=nf&&nf.verdict?nf.verdict==='ok':null;
  var svOk=(sv&&!sv.erreur)?!!sv.ok:(nuit.ok===true?true:(nuit.ok===false?false:null));
  h+='<div style="font-size:11px;letter-spacing:2px;color:var(--text3);font-weight:600;margin:22px 0 10px">CONTRÔLES</div><div class="kpi-row">';
  h+=_etat(nfOk,'Conformité de la caisse',nfOk===true?'Contrôles de la nuit conformes':(nfOk===false?saEsc((nf&&nf.problemes)||'')+' point(s) à voir':cours.indexOf('nf525')>=0?'Lecture en cours':'non vérifiée'),'qualite/nf525');
  h+=_etat(svOk,'Sauvegardes',(sv&&sv.dernier_termine)?'Dernière : '+saEsc(new Date(sv.dernier_termine.debut).toLocaleString('fr-FR',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})):(svOk===true?'Tâches de nuit conformes':(svOk===false?'à vérifier':cours.indexOf('nuit')>=0?'Lecture en cours':'non vérifiées')),'qualite/sauvegardes');
  var impLu=d.impayes!=null;
  h+=_etat(impLu?imp.length===0:null,'Paiements',!impLu?'non vérifiés':(imp.length?imp.length+' impayé'+(imp.length>1?'s':''):'Aucun impayé'),'revenus/impayes');
  h+=_etat(nAtt===null?null:nAtt===0,'Assistance',nAtt===null?(supC?'Lecture en cours':'non vérifiée'):(nAtt?nAtt+' conversation'+(nAtt>1?'s':'')+' en attente':'Aucune conversation en attente'),'communication/chat');
  h+='</div>';

  // Chiffres
  var i7=(d.inscrits_7j!=null?d.inscrits_7j:SALONS.filter(function(s){return !/^\s*(salon|luxyra)\s+d[eé]mo/i.test(s.nom||'')&&(Date.now()-new Date(s.created).getTime())<7*864e5;}).length);
  var ca30=null, ca30Inc=false; if(window._SALON_HEALTH&&window._SALONS_OK){ ca30=0; SALONS.forEach(function(s){ if(lxCategorie(s)==='test') return; var hh=_salonHealthOf(s.id); if(!hh) return; if(hh.ca_30d_reel===undefined) ca30Inc=true; else ca30+=Number(hh.ca_30d_reel)||0; }); if(ca30Inc) ca30=null; } // 26/12/2026 (revue, n° 15) : caisse réelle seulement
  h+='<div style="font-size:11px;letter-spacing:2px;color:var(--text3);font-weight:600;margin:22px 0 10px">CHIFFRES</div><div class="kpi-row">';
  var rv=lxRevenu(); // 26/12/2026 (revue, n° 18) : même chiffre sur « Aujourd'hui », « Revenus » et « Stripe »
  h+=_tdbCarte({label:'Revenu mensuel',valeur:rv.ok?fmtM(rv.total):'—',couleur:'var(--gold)',page:'revenus/mrr',
    sous:rv.ok?saEsc(rv.abonnements)+' abonnement'+(rv.abonnements>1?'s facturés':' facturé')+', remises déduites'+(rv.avant_remise!==rv.total?' · '+fmtM(rv.avant_remise)+' avant remise':'')+(ab.offerts?' · '+saEsc(ab.offerts)+' offert'+(ab.offerts>1?'s':''):''):saEsc(rv.message)});
  h+=_tdbCarte({label:'Établissements actifs',valeur:saEsc(ab.actifs!=null?ab.actifs:(ab.payants!=null?ab.payants:'—')),page:'salons/liste',
    sous:saEsc(i7)+' inscription(s) sur 7 jours'+(ab.tests?' · comptes de test exclus':'')});
  h+=_tdbCarte({label:'Encaissé par vos clients (30 j)',valeur:ca30==null?'—':fmtM(ca30),page:'qualite/clotures',sous:'caisse réelle, essais et tests exclus'});
  h+=_tdbCarte({label:'Essais',valeur:saEsc(ab.essais!=null?ab.essais:'—'),couleur:e7.length?'var(--orange)':'var(--text)',page:'revenus/impayes',
    sous:saEsc(e7.length)+' se termine(nt) sous 7 jours'});
  h+='</div>';

  // 4) LE RESTE, REPLIABLE
  var r='<div class="kpi-row">';
  r+=_tdbCarte({label:'Essais finissant sous 7 j',valeur:saEsc(e7.length),couleur:e7.length?'var(--orange)':'var(--text2)',icone:'⏰',page:'revenus/impayes',
    liste:e7.map(function(x){return saEsc(x.nom)+' — '+saEsc(x.jours)+' j';})});
  r+=_tdbCarte({label:'Paiements échoués / impayés',valeur:saEsc(imp.length),couleur:imp.length?'var(--red)':'var(--green)',icone:'💳',page:'revenus/impayes',
    liste:imp.map(function(x){return saEsc(x.nom)+(x.depuis?' depuis le '+fmtD(x.depuis):'');})});
  r+=_tdbCarte({label:'Questions transmises par le bot',valeur:bo?saEsc(bo.sans_reponse||0):'?',couleur:bo&&bo.sans_reponse?'var(--orange)':'var(--text2)',icone:'🤖',page:'communication/chat',
    sous:bo?'sans réponse humaine · '+saEsc(bo.total_30j||0)+' sur 30 j':'données indisponibles'});
  r+=_tdbCarte({label:'« À réparer » graves',valeur:ar&&ar.graves!=null?saEsc(ar.graves):'—',couleur:ar&&ar.graves?'var(--red)':(ar&&ar.graves===0?'var(--green)':'var(--text2)'),icone:'🔧',page:'qualite/areparer',
    sous:ar&&ar.total!=null?saEsc(ar.total)+' point(s) au total sur 72 h':(ar&&ar.erreur?'lecture impossible : '+saEsc(ar.erreur):'lecture en cours')});
  var nfLib={ok:'Conforme',attention:'À surveiller',ko:'Problème'};
  r+=_tdbCarte({label:'État NF525',valeur:nf&&nf.verdict?saEsc(nf.icone||'')+' '+saEsc(nfLib[nf.verdict]||nf.verdict):'—',petit:true,couleur:!(nf&&nf.verdict)?'var(--text2)':nf.verdict==='ok'?'var(--green)':(nf.verdict==='attention'?'var(--orange)':'var(--red)'),icone:'🧾',page:'qualite/nf525',
    sous:nf&&nf.problemes!=null?saEsc(nf.problemes)+' contrôle(s) non conforme(s)':(nf&&nf.erreur?'lecture impossible : '+saEsc(nf.erreur):'lecture en cours')});
  var svVal, svSous, svCol;
  if(sv && !sv.erreur){ svVal=sv.ok?'✅ OK':'❌ Échec'; svCol=sv.ok?'var(--green)':'var(--red)'; svSous=sv.dernier_termine?'dernière : '+saEsc(new Date(sv.dernier_termine.debut).toLocaleString('fr-FR',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}))+(sv.en_retard?' (en retard)':''):'aucune exécution'; }
  else if(sv && sv.erreur){ svVal='⚠️ ?'; svCol='var(--orange)'; svSous=saEsc(sv.erreur); }
  else { svVal=gh.error?'Indisponible':'Lecture en cours'; svCol='var(--text3)'; svSous='tâches de nuit de la base : '+(nuit.ok===true?'<span style="color:var(--green)">OK</span>':(nuit.ok===false?'<span style="color:var(--orange)">à vérifier</span>':'?')); }
  r+=_tdbCarte({label:'Sauvegarde de nuit',valeur:svVal,petit:true,couleur:svCol,icone:'💾',page:'qualite/sauvegardes',sous:svSous});
  r+=_tdbCarte({label:'Crédits Brevo',valeur:bv.error?'?':(cr==null?'?':saEsc(Number(cr).toLocaleString('fr-FR'))),couleur:smsFr!=null&&smsFr<C.seuil?'var(--red)':'var(--text)',icone:'📱',page:'diffusion/sms',
    sous:bv.error?saEsc(bv.error):(smsFr!=null?'≈ '+saEsc(smsFr.toLocaleString('fr-FR'))+' SMS France (estimation)':'—')});
  r+='</div>';
  var ouvert=false; try{ ouvert=localStorage.getItem('lx_tdb_plus')==='1'; }catch(e){}
  h+='<details class="card lx-replie"'+(ouvert?' open':'')+' data-lx-toggle="lxTdbPlusMemo(this.open)"><summary style="cursor:pointer;font-weight:700;min-height:40px;display:flex;align-items:center">Détail des indicateurs</summary><div style="margin-top:10px">'+r+'</div></details>';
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
  var h='<div class="topbar"><h1>Aujourd’hui <span>Ce qui demande votre attention, puis les chiffres</span></h1><div style="display:flex;gap:8px;align-items:center"><span style="font-size:12px;color:var(--text3);font-family:var(--mono)">'+fmtD(now.toISOString())+'</span><button class="tb-btn" data-lx-click="lxTdbCharger(true)">⟳ Actualiser</button></div></div>';
  // Invitation à abonner CET appareil aux notifications push (abonnement réel vérifié, service /admin/)
  if(window._lxAdminPushOk===undefined && !window._lxAdminPushChk && ("serviceWorker" in navigator) && ("PushManager" in window)){
    window._lxAdminPushChk=true;
    navigator.serviceWorker.getRegistration('/admin/').then(function(r){ return r ? r.pushManager.getSubscription() : null; })
      .then(function(sub){ window._lxAdminPushOk=!!sub; if(!sub) lxRendreSi('tableau',null); })
      .catch(function(){ window._lxAdminPushOk=true; });
  }
  if(("Notification" in window) && Notification.permission!=="denied" && (Notification.permission==="default" || window._lxAdminPushOk===false) && !window._lxAdminPushLater){
    h+='<div id="pushBanner" style="margin:0 0 14px;padding:14px 16px;border-radius:12px;background:#2a2108;border:2px solid var(--gold);display:flex;align-items:center;gap:12px;flex-wrap:wrap;color:#fff">'
      +'<div style="font-size:20px">🔔</div>'
      +'<div style="flex:1;min-width:200px"><div style="font-weight:700;color:var(--gold)">Cet appareil ne reçoit pas les notifications de l’admin</div>'
      +'<div style="font-size:12px;color:#f3ead2">Messages support, inscriptions, paiements, erreurs graves : envoyées même quand l’admin est fermée.</div></div>'
      +'<button class="tb-btn primary" data-lx-click="lxPushEnable()">Activer</button>'
      +'<button class="tb-btn" data-lx-click="lxPushPlusTard()">Plus tard</button>'
      +'</div>';
  }
  h+='<div id="tdbZone"></div>';
  setTimeout(function(){ lxTdbRendu(); lxTdbCharger(false); },20);
  // Raccourcis personnels (admin_shortcuts) — conservés
  var lxIsTouch=('ontouchstart' in window)||navigator.maxTouchPoints>0;
  h+='<div class="card" style="margin-top:16px"><h3>⚡ Raccourcis <span style="font-size:11px;color:var(--text3);font-weight:400;margin-left:8px">'+(lxIsTouch?'(↑↓ pour réordonner)':'(glisser-déposer pour réordonner)')+'</span></h3><div id="lxScGrid" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px;margin-top:8px">';
  (window.ADMIN_SHORTCUTS||[]).forEach(function(sc,idx){
    h+='<div class="lx-sc-card" data-idx="'+idx+'" '+(lxIsTouch?'':'draggable="true" data-lx-dragstart="lxScDrag(event,'+saNum(idx)+')" data-lx-dragover="event.preventDefault();lxScSurvol(this,1)" data-lx-dragleave="lxScSurvol(this,0)" data-lx-drop="lxScDrop(event,'+saNum(idx)+')" data-lx-dragend="lxScDragEnd()"')+' style="position:relative;border:2px solid transparent;border-radius:10px;transition:border-color .15s">';
    h+='<button class="tb-btn" style="width:100%;padding:14px;display:flex;flex-direction:column;align-items:flex-start;gap:6px;text-align:left;cursor:'+(lxIsTouch?'pointer':'grab')+'" data-lx-click="lxRaccourci('+saNum(idx)+')"><span style="font-size:20px">'+saEsc(sc.icon||'⭐')+'</span><span style="font-size:12px;font-weight:600">'+saEsc(sc.label||'')+'</span></button>';
    if(lxIsTouch){
      h+='<div style="position:absolute;top:4px;right:4px;display:flex;flex-direction:column;gap:2px">';
      if(idx>0)h+='<button data-lx-click="event.stopPropagation();lxScMove('+saNum(idx)+',-1)" style="background:var(--bg3);border:1px solid var(--border);color:var(--gold);width:24px;height:20px;border-radius:4px;font-size:11px;cursor:pointer;padding:0;line-height:1">▲</button>';
      if(idx<(window.ADMIN_SHORTCUTS||[]).length-1)h+='<button data-lx-click="event.stopPropagation();lxScMove('+saNum(idx)+',1)" style="background:var(--bg3);border:1px solid var(--border);color:var(--gold);width:24px;height:20px;border-radius:4px;font-size:11px;cursor:pointer;padding:0;line-height:1">▼</button>';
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
function lxChatAppliquerNonLus(){}  // 2026-10-15 : remplacé par le filtre « non lus » natif du nouveau chat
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
var CHAT_FILTRES=[['nonlus','Non lus'],['escalades','🙋 Escaladés'],['ouverts','Ouverts'],['attente','En attente du pro'],['resolus','Résolus'],['tous','Tous']];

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
function chatNomSalon(sid){ var s=gSalon(sid); return s?s.nom:'Salon '+String(sid||'').slice(0,8); }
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
  var m={open:['Ouvert','var(--orange)'],waiting:['En attente du pro','var(--blue)'],resolved:['Résolu','var(--text3)']}[c.status]||[c.status,'var(--text3)'];
  return '<span style="font-size:10px;padding:1px 7px;border-radius:8px;border:1px solid '+m[1]+';color:'+m[1]+';white-space:nowrap">'+saEsc(m[0])+'</span>';
}
function chatDuree(min){ if(min==null||isNaN(min)) return '—'; min=Number(min); if(min<60) return Math.round(min)+' min'; if(min<1440) return (Math.round(min/6)/10)+' h'; return (Math.round(min/144)/10)+' j'; }
function chatDepuis(d){ if(!d) return '—'; return chatDuree((Date.now()-new Date(d).getTime())/60000); }

function rChat(){
  var vue=window.CHAT_VUE||'boite';
  var h='<div class="topbar"><h1>Support <span>boîte de réception</span></h1><div style="display:flex;gap:6px;flex-wrap:wrap">';
  [['boite','💬 Boîte'],['types','⚡ Réponses types'],['revue','🤖 Revue du bot'],['stats','📊 Statistiques']].forEach(function(t){
    h+='<button class="tb-btn'+(vue===t[0]?' primary':'')+'" data-lx-click="chatVue(\''+saJs(t[0])+'\')">'+t[1]+'</button>';
  });
  h+='</div></div>';
  if(vue==='types') return h+chatRTypesPage();
  if(vue==='revue') return h+chatRevuePage();
  if(vue==='stats') return h+chatStatsPage();
  return h+chatBoite();
}
function chatVue(v){ window.CHAT_VUE=v; render(); }

function chatBoite(){
  var convs=window.CHAT_CONVS||[], f=window.CHAT_FILTER;
  var h='<div id="chatStats" style="margin-bottom:10px">'+chatStatsMini()+'</div>';
  h+='<div style="display:flex;gap:6px;margin-bottom:10px;flex-wrap:wrap;align-items:center">';
  CHAT_FILTRES.forEach(function(kv){
    var n=chatFiltrer(convs,kv[0]).length;
    h+='<button class="tb-btn'+(f===kv[0]?' primary':'')+'" data-lx-click="lxChatFiltre(\''+saJs(kv[0])+'\')">'+kv[1]+(kv[0]!=='tous'&&kv[0]!=='resolus'&&n?' <b>'+n+'</b>':'')+'</button>';
  });
  h+='<button class="tb-btn" title="Actualiser" data-lx-click="lxChatRecharger()">🔄</button></div>';
  h+='<div style="display:flex;gap:6px;margin-bottom:10px;flex-wrap:wrap">';
  h+='<input type="text" id="chatSearchSalon" placeholder="🔍 Filtrer par établissement ou sujet…" value="'+saEsc(window.CHAT_SALON_SEARCH||'')+'" data-lx-input="lxChatSalonRech(this.value)" style="flex:1;min-width:180px;padding:8px 12px;border-radius:8px;border:1px solid var(--border);background:var(--bg3);color:var(--text);font-size:13px">';
  h+='<input type="text" id="chatSearchMsg" placeholder="🔎 Rechercher dans les messages (Entrée)" value="'+saEsc(CHAT_RECH?CHAT_RECH.q:'')+'" data-lx-keydown="lxChatRechEntree(event,this)" style="flex:1;min-width:180px;padding:8px 12px;border-radius:8px;border:1px solid var(--border);background:var(--bg3);color:var(--text);font-size:13px">';
  h+='</div>';
  h+='<style>'
    +'.chatG{display:grid;grid-template-columns:300px minmax(0,1fr) 290px;gap:12px;height:calc(100vh - 300px);min-height:480px}'
    +'.chatG>div{min-height:0}.chatIt{padding:10px 12px;border-bottom:1px solid var(--border);cursor:pointer}.chatIt:hover{background:var(--bg3)}.chatIt.act{background:var(--gold-bg);box-shadow:inset 3px 0 0 var(--gold)}'
    +'.chatBul{max-width:78%;padding:8px 12px;border-radius:12px;font-size:13px;color:var(--text);word-wrap:break-word}'
    +'.chatPj{display:inline-block;margin:6px 6px 0 0;border:1px solid var(--border);border-radius:8px;overflow:hidden;background:var(--bg2);vertical-align:top}.chatPj img{display:block;max-width:220px;max-height:180px;object-fit:contain;cursor:zoom-in}'
    +'.chatPj a{display:block;padding:8px 10px;color:var(--gold);font-size:12px;text-decoration:none}'
    +'#chatAc{position:absolute;bottom:100%;left:0;right:0;max-height:220px;overflow:auto;background:var(--bg2);border:1px solid var(--gold);border-radius:10px;z-index:20;box-shadow:0 -6px 20px rgba(0,0,0,.4)}'
    +'#chatAc div{padding:8px 10px;cursor:pointer;font-size:12px;border-bottom:1px solid var(--border)}#chatAc div.sel{background:var(--gold-bg2)}'
    +'.chatKbd{font-family:var(--mono);font-size:10px;padding:1px 5px;border:1px solid var(--border);border-radius:4px;color:var(--text3)}'
    +'@media(max-width:1200px){.chatG{grid-template-columns:270px minmax(0,1fr)}.chatG>.chatCtxCol{display:none}.chatG.ctx>.chatCtxCol{display:block;position:fixed;right:8px;top:70px;bottom:8px;width:min(330px,92vw);z-index:50;box-shadow:0 10px 40px rgba(0,0,0,.6)}.chatCtxBtn{display:inline-block!important}}'
    +'@media(max-width:900px){.chatG{grid-template-columns:1fr;height:calc(100vh - 230px)}.chatG>.chatListCol{display:'+(window.CHAT_ACTIVE?'none':'block')+'}.chatG>.chatThreadCol{display:'+(window.CHAT_ACTIVE?'flex':'none')+'}.chatBack{display:inline-block!important}.chatBul{max-width:90%}.chatPj img{max-width:160px}#chatKbdAide{display:none}}'
    +'</style>';
  h+='<div class="chatG'+(CHAT_MOBILE_CTX?' ctx':'')+'" id="chatG">';
  h+='<div class="card chatListCol" id="chatList" style="overflow-y:auto;padding:0">'+chatListeHtml()+'</div>';
  h+='<div class="card chatThreadCol" style="display:flex;flex-direction:column;padding:0;min-width:0" id="chatThreadCol">'+chatThreadColHtml()+'</div>';
  h+='<div class="card chatCtxCol" id="chatCtx" style="overflow-y:auto;padding:12px;font-size:12px">'+chatCtxHtml()+'</div>';
  h+='</div>';
  h+='<div id="chatKbdAide" style="margin-top:6px;font-size:11px;color:var(--text3)"><span class="chatKbd">j</span>/<span class="chatKbd">k</span> conversation suivante / précédente · <span class="chatKbd">r</span> répondre · <span class="chatKbd">e</span> résoudre · <span class="chatKbd">/</span> réponses types · <span class="chatKbd">Ctrl</span>+<span class="chatKbd">Entrée</span> envoyer · <span class="chatKbd">Échap</span> quitter le champ</div>';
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
  function c(t,v,col){ return '<div style="background:var(--bg2);border:1px solid var(--border);border-radius:10px;padding:8px 12px;min-width:110px;flex:1"><div style="font-size:10px;color:var(--text2);text-transform:uppercase;letter-spacing:.4px">'+t+'</div><div style="font-size:17px;font-weight:800;margin-top:2px;color:'+(col||'var(--text)')+'">'+v+'</div></div>'; }
  var sem=(s.par_semaine||[]); var der=sem.length?sem[sem.length-1].n:0;
  return '<div style="display:flex;gap:8px;flex-wrap:wrap">'
    +c('À traiter',saEsc(s.ouvertes||0)+' <span style="font-size:11px;color:var(--text3)">+ '+saEsc(s.en_attente_pro||0)+' en attente</span>',(s.ouvertes?'var(--orange)':null))
    +c('Non lus',saEsc(s.non_lus||0),(s.non_lus?'var(--red)':null))
    +c('Plus ancienne attente',s.plus_ancienne_attente?saEsc(chatDepuis(s.plus_ancienne_attente)):'—',(s.plus_ancienne_attente&&(Date.now()-new Date(s.plus_ancienne_attente))>4*3600e3?'var(--red)':null))
    +c('1re réponse (médiane)',saEsc(chatDuree(s.premiere_reponse_min_med)))
    +c('Résolution (médiane)',s.resolution_h_med==null?'—':saEsc(chatDuree(s.resolution_h_med*60)))
    +c('Cette semaine',saEsc(der)+' conv.')
    +'</div>';
}
async function chatChargerStats(rendre){
  try{ var r=await _sb.rpc('admin_support_stats',{p_jours:30}); if(!r.error) CHAT_STATS=r.data; }catch(e){}
  var el=document.getElementById('chatStats'); if(el) el.innerHTML=chatStatsMini();
  if(rendre&&chatEstPage()&&window.CHAT_VUE==='stats') render();
}

function chatListeHtml(){
  if(CHAT_RECH){
    var h='<div style="padding:8px 12px;border-bottom:1px solid var(--border);display:flex;justify-content:space-between;align-items:center;gap:6px"><b style="font-size:12px">Résultats pour « '+saEsc(CHAT_RECH.q)+' »</b><button class="tb-btn" data-lx-click="lxChatRechEffacer()">✕</button></div>';
    if(CHAT_RECH.charge) return h+'<div style="padding:16px;color:var(--text3);font-size:12px">Recherche…</div>';
    if(CHAT_RECH.err) return h+'<div style="padding:16px;color:var(--red);font-size:12px">'+saEsc(CHAT_RECH.err)+'</div>';
    if(!CHAT_RECH.res.length) return h+'<div style="padding:16px;color:var(--text3);font-size:12px">Aucun message trouvé.</div>';
    CHAT_RECH.res.forEach(function(x){
      h+='<div class="chatIt'+(window.CHAT_ACTIVE===x.conversation_id?' act':'')+'" data-lx-click="openChatConv(\''+saJs(x.conversation_id)+'\',\''+saJs(x.salon_id)+'\')"><div style="display:flex;justify-content:space-between;gap:6px"><b style="font-size:12px">'+saEsc(chatNomSalon(x.salon_id))+'</b><span style="font-size:10px;color:var(--text3)">'+saEsc(fmtD(x.le))+'</span></div><div style="font-size:11px;color:var(--text2);margin-top:3px">'+(x.source==='note'?'🔒 ':x.source==='bot'?'🤖 ':x.source==='admin'?'↩️ ':'')+saEsc(x.extrait)+'</div></div>';
    });
    return h;
  }
  var l=chatListeVisible();
  if(!l.length) return '<div style="padding:24px;text-align:center;color:var(--text3);font-size:13px">Aucune conversation</div>';
  return l.map(function(c){
    var u=c.unread_count_admin||0;
    return '<div class="chatIt'+(window.CHAT_ACTIVE===c.id?' act':'')+'" data-conv="'+saEsc(c.id)+'" data-lx-click="openChatConv(\''+saJs(c.id)+'\',\''+saJs(c.salon_id)+'\')">'
      +'<div style="display:flex;justify-content:space-between;align-items:center;gap:6px"><div style="font-weight:'+(u?'800':'600')+';font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;flex:1">'+saEsc(chatNomSalon(c.salon_id))+'</div>'+(u?'<span class="sb-badge">'+saEsc(u)+'</span>':'')+'</div>'
      +'<div style="font-size:12px;color:var(--text2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:2px">'+saEsc(c.subject||'Conversation')+'</div>'
      +'<div style="display:flex;gap:5px;align-items:center;margin-top:4px;flex-wrap:wrap">'+chatStatutBadge(c)+(c.escalade_bot&&c.status!=='resolved'?'<span title="Le bot a passé la main" style="font-size:10px;color:var(--red)">🙋 escaladé</span>':'')+(c.bot_active?'<span style="font-size:10px;color:var(--blue)">🤖 bot actif</span>':'')+'<span style="font-size:10px;color:var(--text3);margin-left:auto">'+saEsc(chatDepuis(c.last_message_at||c.created_at))+'</span></div>'
      +'</div>';
  }).join('');
}
function chatRenderListe(){ var el=document.getElementById('chatList'); if(el) el.innerHTML=chatListeHtml(); }
async function chatRechercher(q){
  q=String(q||'').trim();
  if(q.length<2){ CHAT_RECH=null; chatRenderListe(); return; }
  CHAT_RECH={q:q,res:[],charge:true}; chatRenderListe();
  try{ var r=await _sb.rpc('admin_support_recherche',{p_q:q}); if(r.error) CHAT_RECH.err=r.error.message; else CHAT_RECH.res=r.data||[]; }
  catch(e){ CHAT_RECH.err=e.message; }
  CHAT_RECH.charge=false; chatRenderListe();
}

function chatThreadColHtml(){
  if(!window.CHAT_ACTIVE) return '<div style="flex:1;display:flex;align-items:center;justify-content:center;color:var(--text3);font-size:13px;padding:20px;text-align:center">Sélectionne une conversation<br><span style="font-size:11px">(ou <span class="chatKbd">j</span> pour ouvrir la première)</span></div>';
  var c=chatConv(window.CHAT_ACTIVE)||{};
  var h='<div id="chatHead" style="padding:8px 12px;border-bottom:1px solid var(--border)">'+chatHeadHtml(c)+'</div>';
  h+='<div id="chatThread" style="flex:1;overflow-y:auto;padding:14px;display:flex;flex-direction:column;gap:8px"><div style="color:var(--text3);font-size:12px">Chargement…</div></div>';
  h+='<div id="chatTyping" style="min-height:16px;padding:0 14px;font-size:11px;color:var(--gold)"></div>';
  h+='<div style="border-top:1px solid var(--border);padding:8px 10px">';
  h+='<div style="display:flex;gap:6px;margin-bottom:6px;align-items:center;flex-wrap:wrap"><button id="chatModeRep" class="tb-btn'+(CHAT_NOTE_MODE?'':' primary')+'" style="padding:4px 10px;font-size:12px" data-lx-click="chatMode(false)">↩️ Réponse</button><button id="chatModeNote" class="tb-btn'+(CHAT_NOTE_MODE?' primary':'')+'" style="padding:4px 10px;font-size:12px" data-lx-click="chatMode(true)">🔒 Note interne</button><span style="font-size:11px;color:var(--text3)">'+(CHAT_NOTE_MODE?'Visible uniquement par l’équipe Luxyra':'« / » pour une réponse type')+'</span></div>';
  h+='<div id="chatFichiers" style="display:flex;gap:6px;flex-wrap:wrap"></div>';
  h+='<div id="chatIaProp"></div>'; // 02/11/2026 : proposition « Corriger » / « Améliorer »
  h+='<div style="display:flex;gap:6px;align-items:flex-end;position:relative">';
  h+='<label class="tb-btn" title="Joindre une image ou un PDF (5 Mo max)" style="cursor:pointer;padding:9px 10px">📎<input type="file" id="chatFile" accept="image/png,image/jpeg,image/webp,application/pdf" multiple style="display:none" data-lx-change="lxChatFichiers(this)"></label>';
  h+='<div style="flex:1;position:relative"><div id="chatAc" style="display:none"></div><textarea id="chatInput" rows="1" maxlength="4000" placeholder="'+(CHAT_NOTE_MODE?'Note interne…':'Réponse… (Ctrl+Entrée pour envoyer)')+'" style="width:100%;resize:none;max-height:180px;padding:10px;border-radius:8px;border:1px solid '+(CHAT_NOTE_MODE?'var(--orange)':'var(--border)')+';background:'+(CHAT_NOTE_MODE?'rgba(251,146,60,.07)':'var(--bg3)')+';color:var(--text);font-family:var(--f1);font-size:13px" data-lx-input="chatSurSaisie(this)" data-lx-keydown="chatTouchesSaisie(event)" data-lx-paste="chatColler(event)"></textarea></div>';
  h+='<div style="display:flex;flex-direction:column;gap:4px"><div style="display:flex;gap:4px"><button class="tb-btn chat-ia" id="chatIaCorr" '+(((CHAT_DRAFT[window.CHAT_ACTIVE]||"").trim())?'':'disabled ')+'title="Corriger les fautes (orthographe, accents, ponctuation) sans reformuler" style="padding:6px 8px;font-size:12px" data-lx-click="chatIa(\'corriger\')">✨ Corriger</button><button class="tb-btn chat-ia" id="chatIaAmel" '+(((CHAT_DRAFT[window.CHAT_ACTIVE]||"").trim())?'':'disabled ')+'title="Même sens, phrase plus claire et plus professionnelle" style="padding:6px 8px;font-size:12px" data-lx-click="chatIa(\'ameliorer\')">✍️ Améliorer</button></div><button class="tb-btn primary" id="chatSendBtn" data-lx-click="sendChatMsg()">Envoyer</button></div></div></div>';
  return h;
}
function chatHeadHtml(c){
  var h='<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">';
  h+='<button class="chatBack tb-btn" style="display:none" data-lx-click="lxChatFermer()">←</button>';
  h+='<div style="flex:1;min-width:140px"><div style="font-weight:800;font-size:13px">'+saEsc(chatNomSalon(c.salon_id))+'</div><div style="font-size:11px;color:var(--text2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">'+saEsc(c.subject||'Conversation')+(CHAT_PRO_PRESENT?' · <span style="color:var(--green)">● en ligne dans la conversation</span>':'')+'</div></div>';
  h+='<select id="chatStatut" data-lx-change="chatChangerStatut(this.value)" style="padding:6px 8px;border-radius:8px;border:1px solid var(--border);background:var(--bg3);color:var(--text);font-size:12px">';
  [['open','Ouvert'],['waiting','En attente du pro'],['resolved','Résolu']].forEach(function(o){ h+='<option value="'+o[0]+'"'+(c.status===o[0]?' selected':'')+'>'+o[1]+'</option>'; });
  h+='</select>';
  if(c.bot_active===false) h+='<button class="tb-btn" title="Le bot répondra de nouveau aux prochains messages du pro" data-lx-click="chatReactiverBot()">🤖 Réactiver le bot</button>';
  else h+='<span style="font-size:11px;color:var(--blue)">🤖 bot actif</span>';
  if(c.status!=='resolved') h+='<button class="tb-btn" title="Résoudre (e)" data-lx-click="resolveChatConv()">✓ Résolu</button>';
  h+='<button class="tb-btn chatCtxBtn" style="display:none" data-lx-click="lxChatCtx(2)">ℹ️ Établissement</button>';
  h+='</div>';
  if(c.escalade_bot&&c.status!=='resolved') h+='<div style="margin-top:6px;font-size:11px;color:var(--red)">🙋 Passé à un humain '+saEsc(c.escalade_le?('le '+new Date(c.escalade_le).toLocaleString('fr-FR',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})):'')+' — '+saEsc({bot:'le bot n’avait pas la réponse',demande_pro:'demandé par le pro',erreur_bot:'erreur du bot',piece_jointe:'capture envoyée (le bot ne voit pas les images)'}[c.escalade_motif]||'')+'</div>';
  return h;
}
function chatRenderHead(){ var el=document.getElementById('chatHead'); var c=chatConv(window.CHAT_ACTIVE); if(el&&c) el.innerHTML=chatHeadHtml(c); }
function chatMode(note){ CHAT_NOTE_MODE=!!note; var i=document.getElementById('chatInput'); if(i) CHAT_DRAFT[window.CHAT_ACTIVE]=i.value; var col=document.getElementById('chatThreadCol'); if(col){ col.innerHTML=chatThreadColHtml(); loadChatThread(); var j=document.getElementById('chatInput'); if(j){ j.value=CHAT_DRAFT[window.CHAT_ACTIVE]||''; j.focus(); } chatRenderFichiers(); } }

function selectSalonChat(sid){ window.CHAT_SALON_SEARCH=chatNomSalon(sid); render(); }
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
async function reopenChatConv(){ if(!window.CHAT_ACTIVE) return; await chatChangerStatut('open'); }
async function chatReactiverBot(){
  var c=chatConv(window.CHAT_ACTIVE); if(!c) return;
  if(!(await lxConfirm('Réactiver le bot ? Il répondra de nouveau aux prochains messages de cet établissement dans cette conversation.'))) return;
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
  }catch(e){ el.innerHTML='<div style="color:var(--red);font-size:12px">Erreur chargement : '+saEsc(e&&e.message||e)+'</div>'; }
}
function chatRenderThread(){
  var el=document.getElementById('chatThread'); if(!el) return;
  var bas=(el.scrollHeight-el.scrollTop-el.clientHeight)<80;
  var items=CHAT_MSGS.map(function(m){return {t:'m',d:m.created_at,m:m};}).concat(CHAT_NOTES.map(function(n){return {t:'n',d:n.created_at,m:n};}));
  items.sort(function(a,b){return new Date(a.d)-new Date(b.d);});
  var luPro=CHAT_PRO_LU?new Date(CHAT_PRO_LU).getTime():0;
  var jour='';
  el.innerHTML=items.length?items.map(function(it){
    var m=it.m, dt=new Date(it.d), j=dt.toLocaleDateString('fr-FR',{weekday:'short',day:'2-digit',month:'2-digit'});
    var sep=''; if(j!==jour){ jour=j; sep='<div style="align-self:center;font-size:10px;color:var(--text3);margin:6px 0">'+saEsc(j)+'</div>'; }
    var hh=dt.toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'});
    if(it.t==='n') return sep+'<div class="chatBul" style="align-self:flex-end;background:rgba(251,146,60,.08);border:1px dashed var(--orange)"><div style="font-size:10px;font-weight:800;color:var(--orange);margin-bottom:3px">🔒 Note interne · invisible du pro</div><div style="white-space:pre-line">'+saEsc(m.contenu||'')+'</div><div style="font-size:10px;color:var(--text2);margin-top:4px;text-align:right">'+hh+'</div></div>';
    var mine=(m.sender==='admin'), bot=(m.sender==='bot');
    var lu=mine&&(m.read_by_client||(luPro&&luPro>=dt.getTime()));
    var ticks=mine?' <span style="color:'+(lu?'var(--blue)':'var(--text3)')+';font-weight:700" title="'+(lu?'Lu par le pro':'Envoyé')+'">'+(lu?'✓✓':'✓')+'</span>':'';
    var auteur=mine?'':(bot?'<div style="font-size:10px;font-weight:800;color:var(--blue);margin-bottom:3px">🤖 Bot'+(m.bot_avis===-1?' · <span style="color:var(--red)">👎 pas utile</span>':m.bot_avis===1?' · <span style="color:var(--green)">👍 utile</span>':'')+'</div>':'<div style="font-size:10px;font-weight:800;color:var(--gold);margin-bottom:3px">🏠 Établissement</div>');
    var txt=saEsc(m.message||''); if(bot) txt=txt.replace(/\*\*([^*\n]{1,120})\*\*/g,'<strong>$1</strong>');
    return sep+'<div class="chatBul" style="align-self:'+(mine?'flex-end':'flex-start')+';background:'+(mine?'var(--gold-bg2)':(bot?'rgba(79,195,247,.08)':'var(--bg3)'))+(bot?';border:1px dashed rgba(79,195,247,.35)':'')+'">'+auteur+(txt?'<div style="white-space:pre-line">'+txt+'</div>':'')+chatPiecesHtml(m.pieces)+'<div style="font-size:10px;color:var(--text2);margin-top:4px;text-align:right">'+hh+ticks+'</div></div>';
  }).join(''):'<div style="color:var(--text3);font-size:12px">Aucun message.</div>';
  if((window.CHAT_MSGS_TOTAL||0)>CHAT_MSGS.length) el.insertAdjacentHTML('afterbegin','<div style="text-align:center;margin:6px 0"><button class="tb-btn" data-lx-click="lxChatPlus()">Messages plus anciens ('+(window.CHAT_MSGS_TOTAL-CHAT_MSGS.length)+')</button></div>');
  chatSignerPieces(el);
  if(bas||!el.dataset.vu){ el.scrollTop=el.scrollHeight; el.dataset.vu='1'; }
}
// ---- Pièces jointes (stockage privé « support-pieces », liens signés 10 min) ----
function chatPiecesHtml(p){
  if(!Array.isArray(p)||!p.length) return '';
  return '<div>'+p.map(function(x){
    var ch=String(x&&x.chemin||''); if(!/^[0-9a-f-]{36}\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.(png|jpe?g|webp|pdf)$/i.test(ch)) return '';
    var nom=saEsc(x.nom||'pièce jointe'), taille=x.taille?' · '+Math.max(1,Math.round(x.taille/1024))+' Ko':'';
    if(x.type==='application/pdf') return '<span class="chatPj"><a href="#" data-pj="'+saEsc(ch)+'" data-lx-click="chatOuvrirPiece(this.dataset.pj);return false">📄 '+nom+saEsc(taille)+'</a></span>';
    return '<span class="chatPj" title="'+nom+'"><img alt="'+nom+'" data-pj="'+saEsc(ch)+'" src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7" data-lx-click="chatOuvrirPiece(this.dataset.pj)"></span>';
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
  el.innerHTML=CHAT_FICHIERS.map(function(x,i){ return '<span style="font-size:11px;background:var(--bg3);border:1px solid var(--border);border-radius:8px;padding:3px 8px;margin-bottom:6px">'+(x.type==='application/pdf'?'📄 ':'🖼 ')+saEsc(x.nom)+' <a href="#" data-lx-click="lxChatRetirerFichier('+saNum(i)+');return false" style="color:var(--red);text-decoration:none">✕</a></span>'; }).join('');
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
  if(n*m>250000) return '<span style="color:#a5d6a7">'+saEsc(b).replace(/\n/g,'<br>')+'</span>';
  var L=[]; for(var i=0;i<=n;i++){ L.push(new Array(m+1).fill(0)); }
  for(var i2=n-1;i2>=0;i2--) for(var j2=m-1;j2>=0;j2--) L[i2][j2]=(A[i2]===B[j2])?L[i2+1][j2+1]+1:Math.max(L[i2+1][j2],L[i2][j2+1]);
  var h='', i3=0, j3=0, nb=0;
  var del=function(x){ if(/^\s+$/.test(x)) return ''; nb++; return '<del style="color:#ef9a9a">'+saEsc(x)+'</del>'; };
  var ins=function(x){ if(/^\s+$/.test(x)) return saEsc(x).replace(/\n/g,'<br>'); return '<ins style="color:#a5d6a7;text-decoration:none;border-bottom:1px dotted #a5d6a7">'+saEsc(x)+'</ins>'; };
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
  zone.innerHTML='<div style="margin:6px 0;padding:10px;border:1px solid rgba(212,168,67,.4);border-radius:10px;font-size:12px;color:var(--gold)">'+(mode==='corriger'?'✨ Correction en cours…':'✍️ Amélioration en cours…')+'</div>';
  try{
    var jt=await lxAdminJeton();
    var r=await fetch((window.SUPABASE_URL||"https://kxdgjtvrkwugbifgppai.supabase.co")+"/functions/v1/lx-texte-support",{method:"POST",headers:{"Content-Type":"application/json","Authorization":"Bearer "+jt,"apikey":SUPABASE_KEY},body:JSON.stringify({mode:mode,texte:txt})});
    var j=await r.json().catch(function(){return {};});
    if(!r.ok||!j.texte) throw new Error(j.error||("Service indisponible (HTTP "+r.status+")"));
    CHAT_IA.propose=String(j.texte);
    chatIaAfficher();
  }catch(e){
    zone.innerHTML='<div style="margin:6px 0;padding:10px;border:1px solid var(--red);border-radius:10px;font-size:12px;color:var(--red)">❌ '+saEsc(e.message||'Erreur')+' — votre message n\'a pas été modifié.</div>';
  }finally{ CHAT_IA.enCours=false; chatIaEtat(); }
}
function chatIaAfficher(){
  var zone=document.getElementById('chatIaProp'); if(!zone) return;
  var same=CHAT_IA.propose.trim()===CHAT_IA.original.trim();
  var rendu=(CHAT_IA.mode==='corriger')?chatIaDiffHtml(CHAT_IA.original,CHAT_IA.propose):saEsc(CHAT_IA.propose).replace(/\n/g,'<br>');
  var titre=(CHAT_IA.mode==='corriger')?(same?'Aucune faute trouvée ✓':'Proposition corrigée — '+(CHAT_IA.nbCorr||0)+' correction'+((CHAT_IA.nbCorr||0)>1?'s':'')):'Proposition améliorée';
  var h='<div style="margin:6px 0;padding:10px;border:1.5px solid var(--gold);border-radius:10px;background:rgba(212,168,67,.07)">';
  h+='<div style="font-size:12px;color:var(--gold);font-weight:800;margin-bottom:6px">'+titre+'</div>';
  h+='<div style="font-size:13px;line-height:1.5;margin-bottom:8px">'+rendu+'</div>';
  h+='<textarea id="chatIaTexte" rows="3" maxlength="4000" style="width:100%;box-sizing:border-box;padding:8px;border-radius:8px;border:1px solid var(--border);background:var(--bg3);color:var(--text);font-size:13px;font-family:var(--f1)" title="Vous pouvez retoucher le texte avant de l\'envoyer">'+saEsc(CHAT_IA.propose)+'</textarea>';
  h+='<div style="display:flex;gap:6px;margin-top:6px;flex-wrap:wrap"><button class="tb-btn" data-lx-click="chatIaGarder()">Garder la mienne</button><button class="tb-btn" data-lx-click="chatIaReprendre()">Remplacer sans envoyer</button><button class="tb-btn primary" data-lx-click="chatIaUtiliser()">Utiliser et envoyer</button></div>';
  h+='</div>';
  zone.innerHTML=h;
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
    else if(k==='/'&&window.CHAT_ACTIVE){ e.preventDefault(); var t2=document.getElementById('chatInput'); if(t2){ t2.focus(); t2.value=(t2.value&&!/\s$/.test(t2.value)?t2.value+' ':t2.value)+'/'; t2.setSelectionRange(t2.value.length,t2.value.length); chatSurSaisie(t2); } }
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
function chatAfficherSaisie(){ var el=document.getElementById('chatTyping'); if(el) el.textContent=(Date.now()-CHAT_PRO_ECRIT<4000)?'✍️ L’établissement est en train d’écrire…':''; }

// ---- Contexte du salon ----
function chatCtxHtml(){
  var sid=window.CHAT_ACTIVE_SALON;
  if(!window.CHAT_ACTIVE||!sid) return '<div style="color:var(--text3)">Le contexte de l’établissement s’affiche ici.</div>';
  var d=CHAT_CTX[sid]&&CHAT_CTX[sid].d;
  var s=gSalon(sid)||{};
  var h='<div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:8px"><b style="font-size:13px">'+saEsc(s.nom||chatNomSalon(sid))+'</b><button class="tb-btn chatCtxBtn" style="display:none;padding:2px 8px" data-lx-click="lxChatCtx(0)">✕</button></div>';
  h+='<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px"><button class="tb-btn" style="font-size:11px" data-lx-click="openD(\''+saJs(sid)+'\')">📋 Fiche établissement</button>';
  var cust=(d&&d.salon&&d.salon.stripe_customer_id)||s.stripeCust;
  if(cust&&/^cus_[A-Za-z0-9]+$/.test(cust)) h+='<a class="tb-btn" style="font-size:11px;text-decoration:none" target="_blank" rel="noopener" href="https://dashboard.stripe.com/customers/'+encodeURIComponent(cust)+'">💳 Stripe ↗</a>';
  h+='</div>';
  if(!d) return h+'<div style="color:var(--text3)">Chargement…</div>';
  if(d.error) return h+'<div style="color:var(--red)">'+saEsc(d.error)+'</div>';
  var x=d.salon||{};
  function l(k,v){ return '<div style="display:flex;justify-content:space-between;gap:8px;padding:4px 0;border-bottom:1px solid var(--border)"><span style="color:var(--text2)">'+k+'</span><span style="text-align:right">'+v+'</span></div>'; }
  h+=l('Forfait',planB(x.plan||'essential')+(x.is_free?' <span class="badge badge-green">offert</span>':''));
  h+=l('Statut',statusB(x.status||'active')+(x.ferme_le?' <span class="badge badge-red">fermé</span>':''));
  if(x.trial_end){ var jr=Math.ceil((new Date(x.trial_end)-Date.now())/864e5); h+=l('Fin d’essai',saEsc(fmtD(x.trial_end))+(x.status==='trial'?' <b style="color:'+(jr<=3?'var(--red)':'var(--text)')+'">('+(jr>=0?'J-'+jr:'dépassée')+')</b>':'')); }
  h+=l('Abonnement',x.stripe_subscription_id?(x.cancelled_at?'<span style="color:var(--red)">résilié le '+saEsc(fmtD(x.cancelled_at))+'</span>':'<span style="color:var(--green)">actif</span>'):(x.is_free?'offert':'—'));
  if(x.free_until) h+=l('Offert jusqu’au',saEsc(fmtD(x.free_until)));
  h+=l('Caisse',x.mode_caisse==='reel'?'réelle':'mode test');
  h+=l('Dernière activité',saEsc(d.derniere_activite?chatDepuis(d.derniere_activite):'—'));
  h+=l('Dernier ticket',saEsc(d.dernier_ticket?fmtD(d.dernier_ticket):'—'));
  if(d.score!=null){ var dl=(d.score_7j!=null)?d.score-d.score_7j:null; h+=l('Santé',' <b style="color:'+(d.score<40?'var(--red)':d.score<70?'var(--orange)':'var(--green)')+'">'+saEsc(d.score)+'/100</b>'+(dl!=null&&dl!==0?' <span style="color:'+(dl<0?'var(--red)':'var(--green)')+'">'+(dl>0?'+':'')+saEsc(dl)+' en 7 j</span>':'')); }
  h+=l('Inscrit le',saEsc(fmtD(x.created_at)));
  h+=l('Conversations',saEsc(d.conversations||0));
  var er=(d.erreurs||[]).concat((d.journal||[]).map(function(j){ return {source:'journal',niveau:j.action,message:j.details,le:j.le}; }));
  er.sort(function(a,b){ return new Date(b.le)-new Date(a.le); });
  h+='<div style="margin-top:10px;font-weight:700">Erreurs récentes (14 j)</div>';
  if(!er.length) h+='<div style="color:var(--green);margin-top:4px">✓ Aucune vraie erreur</div>';
  er.slice(0,10).forEach(function(e){
    h+='<div style="margin-top:6px;padding:6px 8px;border-radius:8px;background:var(--bg3);border-left:3px solid '+(e.niveau==='critical'?'var(--red)':'var(--orange)')+'"><div style="font-size:10px;color:var(--text3)">'+saEsc(new Date(e.le).toLocaleString('fr-FR',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}))+' · '+saEsc(e.source)+' · '+saEsc(e.niveau)+'</div><div style="word-break:break-word">'+saEsc(String(e.message||'').slice(0,240))+'</div></div>';
  });
  return h;
}
async function chatChargerCtx(sid){
  if(!sid) return;
  var c=CHAT_CTX[sid];
  if(!c||Date.now()-c.t>60000){
    try{ var r=await _sb.rpc('admin_support_contexte',{p_salon:sid}); CHAT_CTX[sid]={t:Date.now(),d:r.error?{error:r.error.message}:(r.data&&r.data.ok===false?{error:r.data.error}:r.data)}; }
    catch(e){ CHAT_CTX[sid]={t:Date.now(),d:{error:e.message}}; }
  }
  if(sid===window.CHAT_ACTIVE_SALON){ var el=document.getElementById('chatCtx'); if(el) el.innerHTML=chatCtxHtml(); }
}

// ---- Onglet « Réponses types » (support_reponses_types, admin uniquement) ----
function chatRTypesPage(){
  setTimeout(chatRTypesCharger,30);
  return '<div class="card"><h3>⚡ Réponses types</h3><div style="font-size:12px;color:var(--text2);margin-bottom:10px;line-height:1.5">Dans la réponse, tapez <b>/</b> puis le raccourci (ex. <code>/capture</code>) et Entrée. Variables remplacées à l’insertion : <code>{prenom}</code> (prénom du gérant), <code>{salon}</code> (nom de l’établissement).</div><div style="margin-bottom:10px"><button class="tb-btn" data-lx-click="chatRTypesEditer(null)">+ Nouvelle réponse type</button></div><div id="chatRtBox" style="font-size:13px;color:var(--text3)">Chargement…</div></div>';
}
async function chatRTypesCharger(){
  var box=document.getElementById('chatRtBox'); if(!box) return;
  var l=await chatChargerRTypes(true);
  if(l.erreur){ box.innerHTML=lxErreurLecture("réponses types","chatRTypesCharger()"); return; }
  if(!l.length){ box.innerHTML='<i>Aucune réponse type.</i>'; return; }
  box.innerHTML='<table style="width:100%;border-collapse:collapse">'+l.map(function(x,i){
    return '<tr style="border-top:1px solid var(--border)'+(x.actif===false?';opacity:.5':'')+'"><td style="padding:6px 8px;font-family:var(--mono);font-size:12px;white-space:nowrap">/'+saEsc(x.raccourci)+'</td><td style="padding:6px 8px"><b>'+saEsc(x.titre)+'</b><div style="font-size:11px;color:var(--text3);max-width:560px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">'+saEsc(String(x.contenu).slice(0,200))+'</div></td><td style="padding:6px 8px;font-size:11px">'+saEsc(x.ordre)+'</td><td style="padding:6px 8px;white-space:nowrap"><button class="tb-btn" data-lx-click="chatRTypesEditer('+saNum(i)+')">✏️</button> <button class="tb-btn" data-lx-click="chatRTypesSupprimer('+saNum(i)+')">🗑</button></td></tr>';
  }).join('')+'</table>';
}
function chatRTypesEditer(i){
  var x=(i===null||i===undefined)?null:(CHAT_RT_TYPES||[])[i];
  var old=document.getElementById('chatRtModal'); if(old) old.remove();
  var m=document.createElement('div'); m.id='chatRtModal';
  m.style.cssText='position:fixed;inset:0;background:rgba(0,0,0,.75);z-index:9999;display:flex;align-items:center;justify-content:center;padding:16px';
  var st='width:100%;padding:9px;border-radius:8px;border:1px solid var(--border);background:var(--bg3);color:var(--text);margin:4px 0 10px';
  m.innerHTML='<div style="background:var(--bg2);border:1px solid var(--border);border-radius:14px;padding:20px;max-width:640px;width:100%;max-height:92vh;overflow:auto">'
    +'<h3 style="margin-bottom:12px">'+(x?'Modifier la réponse type':'Nouvelle réponse type')+'</h3>'
    +'<label style="font-size:12px;color:var(--text2)">Titre</label><input id="rtTitre" maxlength="120" style="'+st+'">'
    +'<div style="display:flex;gap:10px"><div style="flex:1"><label style="font-size:12px;color:var(--text2)">Raccourci (a-z, 0-9, _ -)</label><input id="rtRacc" maxlength="30" style="'+st+'"></div><div style="width:100px"><label style="font-size:12px;color:var(--text2)">Ordre</label><input id="rtOrdre" type="number" style="'+st+'"></div></div>'
    +'<label style="font-size:13px"><input id="rtActif" type="checkbox"> Active</label>'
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
  if(!/^[a-z0-9_-]{1,30}$/.test(row.raccourci)){ err.textContent='Raccourci invalide (a-z, 0-9, _ ou -, 30 caractères max)'; return; }
  if(!row.titre||!row.contenu){ err.textContent='Titre et contenu obligatoires'; return; }
  var r=id?await _sb.from('support_reponses_types').update(row).eq('id',id).select('id'):await _sb.from('support_reponses_types').insert(row).select('id');
  if(r.error||!r.data||!r.data.length){ err.textContent='Non enregistré : '+((r.error&&r.error.message)||'aucune ligne (droits ? double authentification ?)'); return; }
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
  return '<div id="chatRevueBox" class="card" style="font-size:13px;color:var(--text3)">Chargement…</div>';
}
async function chatRevueCharger(){
  var box=document.getElementById('chatRevueBox'); if(!box) return;
  var r=await _sb.rpc('admin_support_bot_revue',{p_jours:30});
  if(r.error){ box.innerHTML='<div style="color:var(--red)">Erreur : '+saEsc(r.error.message)+'</div>'; return; }
  CHAT_REVUE=r.data||{};
  function bloc(titre,cle,aide){
    var l=CHAT_REVUE[cle]||[];
    var h='<h3 style="margin:14px 0 4px">'+titre+' <span style="color:var(--text3);font-weight:400">('+l.length+')</span></h3><div style="font-size:11px;color:var(--text3);margin-bottom:6px">'+aide+'</div>';
    if(!l.length) return h+'<div style="color:var(--green);font-size:12px">Rien à revoir.</div>';
    l.forEach(function(x,i){
      h+='<div style="padding:8px 10px;margin-bottom:6px;border:1px solid var(--border);border-radius:10px;background:var(--bg3);color:var(--text)"><div style="font-size:11px;color:var(--text3)">'+saEsc(x.salon||'')+' · '+saEsc(new Date(x.le).toLocaleString('fr-FR',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}))+(x.motif?' · '+saEsc(x.motif):'')+'</div>'
        +'<div style="margin-top:3px;white-space:pre-line"><b>Q :</b> '+saEsc(x.question||'—')+'</div>'
        +(x.reponse?'<div style="margin-top:3px;white-space:pre-line;color:var(--text2)"><b>Bot :</b> '+saEsc(String(x.reponse).slice(0,400))+'</div>':'')
        +'<div style="display:flex;gap:6px;margin-top:6px;flex-wrap:wrap"><button class="tb-btn" style="font-size:11px" data-lx-click="chatRevueAjouterKb(\''+saJs(cle)+'\','+saNum(i)+')">➕ Ajouter à la base du bot</button><button class="tb-btn" style="font-size:11px" data-lx-click="lxChatOuvrirBoite(\''+saJs(x.conversation_id)+'\',\''+saJs(x.salon_id)+'\')">💬 Ouvrir la conversation</button></div></div>';
    });
    return h;
  }
  box.style.color='var(--text)';
  box.innerHTML='<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap"><div style="font-size:12px;color:var(--text2)">30 derniers jours · '+saEsc(CHAT_REVUE.avis_positifs||0)+' réponse(s) jugée(s) utile(s) 👍</div><button class="tb-btn" data-lx-click="chatRevueCharger()">↻ Actualiser</button></div>'
    +bloc('🙋 Passages de main','escalades','Le bot n’avait pas la réponse (ou le pro a demandé un humain, ou a envoyé une capture).')
    +bloc('👎 Réponses jugées inutiles','avis_negatifs','Le pro a cliqué « 👎 » sous la réponse du bot.')
    +bloc('⏳ Questions restées sans réponse','sans_reponse','Message du pro sans aucune réponse (bot ou équipe) depuis plus de 30 min.');
}
function chatRevueAjouterKb(cle,i){
  var x=(CHAT_REVUE&&CHAT_REVUE[cle]||[])[i]; if(!x) return;
  if(typeof kbEditer!=='function'){ lxAlert('Éditeur de la base indisponible'); return; }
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
  var h='<div class="card"><h3>📊 Support — 30 derniers jours</h3><div style="display:flex;gap:10px;flex-wrap:wrap;margin:10px 0">'
    +saCarte('1re réponse humaine',saEsc(chatDuree(s.premiere_reponse_min_med)),'médiane · moyenne '+saEsc(chatDuree(s.premiere_reponse_min_moy)))
    +saCarte('Résolution',s.resolution_h_med==null?'—':saEsc(chatDuree(s.resolution_h_med*60)),'médiane · moyenne '+(s.resolution_h_moy==null?'—':saEsc(chatDuree(s.resolution_h_moy*60))))
    +saCarte('Conversations',saEsc(s.conversations||0),saEsc(s.escaladees||0)+' passées à un humain · '+saEsc(s.traitees_par_bot_seul||0)+' réglées par le bot seul')
    +saCarte('File d’attente',saEsc(s.ouvertes||0),saEsc(s.en_attente_pro||0)+' en attente du pro · '+saEsc(s.non_lus||0)+' non lus',(s.ouvertes?'var(--orange)':null))
    +saCarte('Plus ancienne attente',s.plus_ancienne_attente?saEsc(chatDepuis(s.plus_ancienne_attente)):'—','message du pro sans réponse humaine')
    +'</div><div style="font-weight:700;margin:14px 0 6px">Conversations par semaine (8 semaines)</div><div style="display:flex;gap:8px;align-items:flex-end;height:120px">';
  sem.forEach(function(x){ h+='<div style="flex:1;text-align:center;font-size:10px;color:var(--text3)"><div style="font-size:11px;color:var(--text)">'+saEsc(x.n)+'</div><div style="background:var(--gold);border-radius:4px 4px 0 0;height:'+Math.round(90*x.n/max)+'px"></div><div>'+saEsc(String(x.semaine).slice(5))+'</div></div>'; });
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
var EM_TYPES = {essai_j3:"J+3 · Besoin d'aide ?",essai_j7:"J+7 · Ce qu'il reste à configurer",essai_fin:"J-2 · Fin d'essai"};
function rEmail(){
  var t=window._emailOnglet;
  var h='<div class="topbar"><h1>Emails <span>Relances, modèles, historique</span></h1></div>';
  h+='<div style="display:flex;gap:6px;margin-bottom:14px">'+[["relances","🤖 Relances d'essai"],["modeles","📝 Modèles"],["historique","📜 Historique"]].map(function(o){return '<button class="tf-btn'+(t===o[0]?' active':'')+'" data-lx-click="lxPoserRendre(\'_emailOnglet\',\''+saJs(o[0])+'\')">'+o[1]+'</button>';}).join("")+'</div>';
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
    var L=auto.map(function(x){return {d:x.envoye_le,salon:x.salon_id,txt:"🤖 "+(EM_TYPES[x.type]||x.type)+(x.sujet?" — "+x.sujet:""),ouvert:x.ouvert_le};}).concat((n.data||[]).map(function(x){return {d:x.cree_le,salon:x.salon_id,txt:"✉️ "+x.note,ouvert:null};})).sort(function(p,q){return new Date(q.d)-new Date(p.d);});
    el.innerHTML='<div class="card">'+(L.length?L.map(function(x){var s=gSalon(x.salon);return '<div style="display:flex;justify-content:space-between;gap:8px;padding:6px 0;border-top:1px solid var(--border);font-size:13px"><span><span style="color:var(--text3)">'+new Date(x.d).toLocaleString("fr-FR",{day:"2-digit",month:"2-digit",year:"2-digit",hour:"2-digit",minute:"2-digit"})+'</span> <b style="cursor:pointer" data-lx-click="openD(\''+saJs(x.salon)+'\')">'+saEsc(s?s.nom:"?")+'</b> '+saEsc(x.txt)+'</span><span style="font-size:11px">'+(x.ouvert?'<span style="color:var(--green)">👁 ouvert '+new Date(x.ouvert).toLocaleDateString("fr-FR")+'</span>':'')+'</span></div>';}).join(""):'<i>Aucun email envoyé pour l\'instant</i>')+'</div>';
    return;
  }
  // relances
  var cfg=window._appConfig||{}, on=cfg.relances_essai_actives===true;
  var h='<div class="card" style="margin-bottom:14px;border-left:4px solid '+(on?'var(--green)':'var(--orange)')+'"><div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap"><div><div style="font-weight:800">Relances automatiques pendant l\'essai : '+(on?'<span style="color:var(--green)">ACTIVÉES</span>':'<span style="color:var(--orange)">désactivées</span>')+'</div><div style="font-size:12px;color:var(--text2);margin-top:4px">Chaque matin vers 10 h, un email signé Alexandre part aux établissements en essai : J+3 (besoin d\'aide ?), J+7 (les étapes qui leur manquent, personnalisées), 2 jours avant la fin (choisir son forfait). Une seule fois par étape. Les établissements à l\'étape « Client » ou « Perdu » du suivi ne reçoivent rien.</div></div><button class="tb-btn'+(on?'':' primary')+'" data-lx-click="emBasculer('+(!on)+')">'+(on?'Désactiver':'Activer les relances')+'</button></div></div>';
  h+='<div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:14px">';
  Object.keys(EM_TYPES).forEach(function(k){
    var L=auto.filter(function(x){return x.type===k;}), ouv=L.filter(function(x){return x.ouvert_le;}).length;
    var conv=L.filter(function(x){var s=gSalon(x.salon_id);return s&&(s.stripeSub||s.status==="active")&&!s.isFree;}).length;
    h+=saCarte(EM_TYPES[k],L.length+" envoyé(s)",(L.length?Math.round(ouv*100/L.length):0)+" % ouverts · "+conv+" devenu(s) client(s)");
  });
  h+='</div><div class="card"><h3>Derniers envois</h3>'+(auto.length?auto.slice(0,50).map(function(x){var s=gSalon(x.salon_id);return '<div style="display:flex;justify-content:space-between;padding:5px 0;border-top:1px solid var(--border);font-size:13px"><span><span style="color:var(--text3)">'+new Date(x.envoye_le).toLocaleDateString("fr-FR")+'</span> <b style="cursor:pointer" data-lx-click="openD(\''+saJs(x.salon_id)+'\')">'+saEsc(s?s.nom:"?")+'</b> — '+saEsc(EM_TYPES[x.type]||x.type)+'</span><span style="font-size:11px">'+(x.ouvert_le?'<span style="color:var(--green)">👁 ouvert</span>':'<span style="color:var(--text3)">non ouvert</span>')+'</span></div>';}).join(""):'<i style="font-size:13px">Aucune relance envoyée pour l\'instant</i>')+'</div>';
  h+='<div style="font-size:11px;color:var(--text3);margin-top:8px">« Ouvert » est mesuré par une image invisible : certaines messageries la bloquent, le vrai taux est donc un peu plus élevé.</div>';
  el.innerHTML=h;
}
async function emBasculer(on){
  if(!(await lxConfirm(on?"Activer les relances automatiques ? Les établissements en essai concernés recevront le prochain email demain matin.":"Désactiver les relances automatiques ?"))) return;
  // 2026-10-31 (I7) : écriture atomique côté serveur, seules ces clés changent
  var _patch={relances_essai_actives:on};
  var r=await _sb.rpc("admin_config_maj",{p_cles:_patch,p_auteur:"admin (relances)"});
  var merged=Object.assign({},window._appConfig||{},_patch);
  var cur={data:{config:Object.assign({},(r.data&&r.data.avant)||{})}};
  if(r.error){ (await lxAlert("❌ "+r.error.message)); return; } window._appConfig=merged;
  try{ await lxJournal(on?"RELANCES_ESSAI_ON":"RELANCES_ESSAI_OFF",{cible:"app_config:relances_essai_actives",avant:{relances_essai_actives:!on},apres:{relances_essai_actives:on}}); }catch(e){}
  emCharger();
}
function emVueModeles(){
  var L=window._EM_MODELES||[];
  var h='<div style="margin-bottom:10px"><button class="tb-btn primary" data-lx-click="emEditer(null)">+ Nouveau modèle</button> <span style="font-size:12px;color:var(--text3)">Variables : {nom} = nom de l’établissement, {prenom} = prénom du gérant. Utilisables dans « Envoyer un email » (fiche ou sélection). L’e-mail part dans le gabarit Luxyra (logo, titre = objet, signature « Alexandre » ajoutée). Mise en forme, une par ligne : « - » liste · « ! » encadré · « @ » pastille sous le titre · [Texte du bouton](https://…) · **gras**.</span></div>';
  L.forEach(function(m){ h+='<div class="card" style="margin-bottom:10px"><div style="display:flex;justify-content:space-between;gap:8px"><b>'+saEsc(m.nom)+'</b><span><button class="dp-btn" style="font-size:11px" data-lx-click="emEditer('+saNum(m.id)+')">✏️ Modifier</button> <button class="dp-btn" style="font-size:11px;color:var(--red)" data-lx-click="emSupprimer('+saNum(m.id)+')">🗑</button></span></div><div style="font-size:12px;color:var(--text2);margin-top:4px">Objet : '+saEsc(m.sujet)+'</div><div style="font-size:12px;color:var(--text3);white-space:pre-line;margin-top:4px;max-height:90px;overflow:hidden">'+saEsc(m.corps)+'</div></div>'; });
  return h||'<i>Aucun modèle</i>';
}
function emEditer(id){
  var m=(window._EM_MODELES||[]).find(function(x){return x.id===id;})||{nom:"",sujet:"",corps:""};
  var h='<div class="mbg" style="position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:9999;display:flex;align-items:center;justify-content:center;padding:16px" data-lx-click="lxFermerSiFond(event,this)"><div style="background:var(--bg2);border:1px solid var(--border);border-radius:14px;padding:20px;width:100%;max-width:640px">';
  h+='<h3 style="margin-bottom:10px">'+(id?'Modifier':'Nouveau')+' modèle</h3>';
  h+='<input id="emNom" placeholder="Nom du modèle" value="'+saEsc(m.nom)+'" style="width:100%;padding:8px;margin-bottom:8px;border-radius:8px;background:var(--bg3);color:var(--text);border:1px solid var(--border)">';
  h+='<input id="emSujet" placeholder="Objet" value="'+saEsc(m.sujet)+'" style="width:100%;padding:8px;margin-bottom:8px;border-radius:8px;background:var(--bg3);color:var(--text);border:1px solid var(--border)">';
  h+='<textarea id="emCorps" rows="10" placeholder="Texte ({nom}, {prenom})" style="width:100%;padding:8px;border-radius:8px;background:var(--bg3);color:var(--text);border:1px solid var(--border)">'+saEsc(m.corps)+'</textarea>';
  h+='<div style="display:flex;gap:8px;justify-content:flex-end;margin-top:10px"><button class="dp-btn" data-lx-click="lxRetirerProche(this,\'.mbg\')">Annuler</button><button class="tb-btn primary" data-lx-click="emSauver('+(id||'null')+')">💾 Enregistrer</button></div></div></div>';
  var d=document.createElement("div"); d.innerHTML=h; document.body.appendChild(d.firstChild);
}
async function emSauver(id){
  var row={nom:document.getElementById("emNom").value.trim(),sujet:document.getElementById("emSujet").value.trim(),corps:document.getElementById("emCorps").value,maj_le:new Date().toISOString()};
  if(!row.nom||!row.sujet||!row.corps.trim()){ (await lxAlert("Nom, objet et texte sont obligatoires")); return; }
  var r=id?await _sb.from("admin_email_modeles").update(row).eq("id",id):await _sb.from("admin_email_modeles").insert(row);
  if(r.error){ (await lxAlert("❌ "+r.error.message)); return; }
  await lxJournal(id?"EMAIL_MODELE_MODIFIE":"EMAIL_MODELE_AJOUTE",{cible:"admin_email_modeles:"+(id||"nouveau"),details:row.nom});
  var m=document.querySelector(".mbg"); if(m) m.remove(); emCharger();
}
async function emSupprimer(id){ if(!(await lxConfirm("Supprimer ce modèle ?"))) return; var r=await _sb.from("admin_email_modeles").delete().eq("id",id).select("id"); if(r.error||!r.data||!r.data.length){ (await lxAlert("❌ Modèle non supprimé : "+((r.error&&r.error.message)||"aucune ligne (droits ?)"))); return; } await lxJournal("EMAIL_MODELE_SUPPRIME",{cible:"admin_email_modeles:"+id}); emCharger(); }

// === Étapes de démarrage (fiche + liste) ===
var DEMARRAGE = [["prestations","Prestations"],["horaires","Horaires"],["equipe","Équipe"],["clients","Clients"],["rdv","1er RDV"],["tickets","1er encaissement"],["clotures","1re clôture Z"],["site","Site en ligne"],["stripe","Paiements en ligne"],["logo","Logo"]];
async function asChargerDemarrage(){ try{ var r=await _sb.rpc("admin_salons_demarrage"); var m={}; (r.data||[]).forEach(function(x){m[x.salon_id]=x.etapes;}); window._DEMARRAGE=m; }catch(e){} }
function asDemarrageScore(id){ var e=(window._DEMARRAGE||{})[id]; if(!e) return null; var ok=0; DEMARRAGE.slice(0,7).forEach(function(d){ var v=e[d[0]]; if(v===true||Number(v)>0) ok++; }); return ok; }
function asBlocDemarrage(s){
  var e=(window._DEMARRAGE||{})[s.id];
  if(!e){ setTimeout(function(){ asChargerDemarrage().then(function(){ if(window._DEMARRAGE&&window._DEMARRAGE[s.id]&&window._curSalonId===s.id) openD(s.id); }); },10); return '<div class="dp-section"><div class="dp-label">🚀 Démarrage</div><div style="font-size:12px;color:var(--text2)">Chargement…</div></div>'; }
  var h='<div class="dp-section"><div class="dp-label">🚀 Démarrage ('+asDemarrageScore(s.id)+'/7 essentiels)</div><div style="display:flex;flex-wrap:wrap;gap:6px">';
  DEMARRAGE.forEach(function(d,i){ var v=e[d[0]]; var ok=(v===true||Number(v)>0); h+='<span style="font-size:12px;padding:4px 9px;border-radius:12px;border:1px solid '+(ok?'rgba(76,175,80,.4)':'var(--border)')+';background:'+(ok?'rgba(76,175,80,.1)':'transparent')+';color:'+(ok?'var(--green)':(i<7?'var(--orange)':'var(--text3)'))+'">'+(ok?'✓ ':'○ ')+saEsc(d[1])+(typeof v==="number"&&v>0?' ('+saEsc(v)+')':'')+'</span>'; });
  h+='</div><div id="asEmAuto-'+s.id+'" style="font-size:12px;color:var(--text2);margin-top:8px"></div></div>';
  setTimeout(async function(){ var el=document.getElementById("asEmAuto-"+s.id); if(!el) return; var r=await _sb.from("salon_emails_auto").select("*").eq("salon_id",s.id).order("envoye_le"); el.innerHTML=(r.data||[]).length?'Relances reçues : '+(r.data||[]).map(function(x){return saEsc(EM_TYPES[x.type]||x.type)+' le '+new Date(x.envoye_le).toLocaleDateString("fr-FR")+(x.ouvert_le?' (👁 ouvert)':' (non ouvert)');}).join(' · '):''; },20);
  return h;
}
async function emChoisirModele(){
  var r=await _sb.from("admin_email_modeles").select("*").order("nom"); var L=r.data||[];
  if(r.error&&!(await lxConfirm("Vos modèles d’e-mail n’ont pas pu être lus. Écrire le message librement ?",{titre:"Modèles non lus",ok:"Écrire librement"}))) return false;
  if(!L.length) return null;
  // 2026-10-31 (I8) : vrai choix au lieu d'un numéro à taper
  var c=await lxChoix("Partir d'un modèle ?",[["__libre","✍️ Écrire librement"]].concat(L.map(function(m,i){return [i,m.nom];})),{titre:"Modèle d’e-mail"});
  if(c===null) return false; if(c==="__libre") return null; return L[c]||null;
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
  var h='<div class="topbar"><h1>Claude <span>Demandes depuis le téléphone</span></h1></div>';
  h+='<div style="padding:16px;max-width:820px">';
  h+='<div style="background:var(--bg2);border:1px solid var(--border);border-radius:12px;padding:14px;margin-bottom:16px">';
  h+='<div style="font-weight:700;color:var(--gold);margin-bottom:6px">✍️ Nouvelle demande</div>';
  h+='<textarea id="lxCdTexte" rows="4" placeholder="Ex. : « Delphine dit que son ticket ne s\'imprime pas », « Ajoute un bouton … », « Regarde l\'erreur de ce matin »…" style="width:100%;box-sizing:border-box;padding:10px;border-radius:8px;border:1px solid var(--border);background:var(--bg3);color:var(--text);font-size:14px;font-family:inherit"></textarea>';
  h+='<div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-top:8px">';
  h+='<label style="display:flex;gap:6px;align-items:center;font-size:13px"><input type="checkbox" id="lxCdUrg" style="width:auto"> Urgent</label>';
  h+='<button class="btn gold" style="margin-left:auto" data-lx-click="lxCdEnvoyer()">Envoyer à Claude</button></div>';
  h+='<div style="font-size:11px;color:var(--text3);margin-top:8px;line-height:1.5">Les demandes écrites ici sont reprises par Claude à sa prochaine session de travail. Pour une demande urgente, ouvrez une conversation avec Claude depuis votre téléphone. Tout ce qui touche la caisse, les données des établissements, les e-mails/SMS aux clients ou les paiements attend ton OK ici.</div>';
  h+='</div>';
  h+='<div id="lxCdListe" style="color:var(--text3)">Chargement…</div></div>';
  setTimeout(lxCdCharger,30);
  return h;
}
async function lxCdCharger(){
  var box=document.getElementById('lxCdListe'); if(!box) return;
  var lim=window._lxCdLimite||15;
  var r=await saToutLire(function(a,b){ return _sb.from('claude_demandes').select('*').order('cree_le',{ascending:false}).order('id').range(a,b); }); // lot B : toutes les demandes (plus de plafond silencieux)
  if(r.error){ box.innerHTML='<div style="color:var(--red)">Erreur : '+_esc(r.error.message)+'</div>'; return; }
  var L=r.data||[]; try{ localStorage.setItem('lx_cd_vu', new Date().toISOString()); }catch(_){} lxCdBadge(L);
  if(!L.length){ box.innerHTML='<div style="padding:20px;text-align:center">Aucune demande pour l\'instant.</div>'; return; }
  window._lxCdOuvert=window._lxCdOuvert||{};
  var lib={nouvelle:['En attente','#9e9e9e'],en_cours:['En cours','#42a5f5'],attente_ok:['Attend ton OK','#ff9800'],faite:['Fait','#66bb6a'],refusee:['Non faisable','#ef5350'],annulee:['Annulée','#757575']};
  var f=function(d){ return d? new Date(d).toLocaleString('fr-FR',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}) : ''; };
  var actives=L.filter(function(d){return ['nouvelle','en_cours','attente_ok'].indexOf(d.statut)>=0;});
  var finies=L.filter(function(d){return ['nouvelle','en_cours','attente_ok'].indexOf(d.statut)<0;});
  var carte=function(d,plie){
    var st=lib[d.statut]||[d.statut,'#9e9e9e'];
    var h='<div style="background:var(--bg2);border:1px solid var(--border);border-left:4px solid '+st[1]+';border-radius:10px;padding:'+(plie?'10px 12px':'12px')+';margin-bottom:8px">';
    if(plie){
      h+='<div data-lx-click="lxCdOuvrir('+saNum(d.id)+',true)" style="display:flex;gap:8px;align-items:center;cursor:pointer"><span style="font-size:10px;font-weight:800;padding:2px 7px;border-radius:6px;background:'+st[1]+'22;color:'+st[1]+';white-space:nowrap">'+saEsc(st[0])+'</span><span style="flex:1;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">'+_esc(d.texte)+'</span><span style="font-size:11px;color:var(--text3);white-space:nowrap">'+f(d.cree_le)+' ›</span></div></div>';
      return h;
    }
    h+='<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:6px"><span style="font-size:11px;font-weight:800;padding:2px 8px;border-radius:6px;background:'+st[1]+'22;color:'+st[1]+'">'+saEsc(st[0])+'</span>'+(d.urgence==='urgente'?'<span style="font-size:11px;color:var(--red);font-weight:700">URGENT</span>':'')+'<span style="font-size:11px;color:var(--text3);margin-left:auto">#'+d.id+' · '+f(d.cree_le)+(window._lxCdOuvert[d.id]?' · <a href="#" data-lx-click="lxCdOuvrir('+saNum(d.id)+',false);return false" style="color:var(--text3)">replier</a>':'')+'</span></div>';
    h+='<div style="font-size:14px;white-space:pre-wrap;word-break:break-word">'+_esc(d.texte)+'</div>';
    if(d.reponse){ h+='<div style="margin-top:10px;padding:10px;border-radius:8px;background:var(--bg3);font-size:13px;line-height:1.5;white-space:pre-wrap;word-break:break-word"><b style="color:var(--gold)">🤖 Claude</b> <span style="font-size:11px;color:var(--text3)">'+f(d.repondu_le)+(d.traite_par?' · '+_esc(d.traite_par):'')+'</span>\n'+_esc(d.reponse)+'</div>'; }
    if(d.statut==='attente_ok' && d.accord===null){
      if(d.proposition) h+='<div style="margin-top:8px;padding:10px;border-radius:8px;border:1px dashed #ff9800;font-size:13px;white-space:pre-wrap;word-break:break-word"><b>Proposition :</b>\n'+_esc(d.proposition)+'</div>';
      h+='<input id="lxCdCom'+d.id+'" placeholder="Commentaire (facultatif)" style="width:100%;box-sizing:border-box;margin-top:8px;padding:8px;border-radius:8px;border:1px solid var(--border);background:var(--bg3);color:var(--text)">';
      h+='<div style="display:flex;gap:8px;margin-top:8px"><button class="btn gold" style="flex:1" data-lx-click="lxCdAccord('+saNum(d.id)+',true)">✅ OK, vas-y</button><button class="btn ghost" style="flex:1" data-lx-click="lxCdAccord('+saNum(d.id)+',false)">✋ Non</button></div>';
    } else if(d.accord!==null && d.accord!==undefined){
      h+='<div style="margin-top:6px;font-size:12px;color:var(--text3)">Ta réponse : '+(d.accord?'✅ OK':'✋ Non')+' · '+f(d.accord_le)+(d.commentaire_accord?' — '+_esc(d.commentaire_accord):'')+'</div>';
    }
    if(d.statut==='nouvelle') h+='<div style="margin-top:8px"><button class="btn ghost" style="padding:4px 10px;font-size:11px" data-lx-click="lxCdAnnuler('+saNum(d.id)+')">Annuler la demande</button></div>';
    return h+'</div>';
  };
  var h='';
  if(actives.length){ h+='<div style="font-size:12px;font-weight:700;color:var(--text2);margin:4px 0 8px">En cours ('+actives.length+')</div>'; actives.forEach(function(d){ h+=carte(d,false); }); }
  if(finies.length){
    h+='<div style="font-size:12px;font-weight:700;color:var(--text2);margin:14px 0 8px">Terminées ('+finies.length+') — touche une ligne pour la lire</div>';
    var vu=lxCdVu();
    finies.slice(0,lim).forEach(function(d,i){
      var recente = i===0 && d.repondu_le && (Date.now()-new Date(d.repondu_le).getTime() < 86400000);
      h+=carte(d, !(window._lxCdOuvert[d.id] || recente));
    });
    if(finies.length>lim) h+='<button class="btn ghost" style="width:100%;margin-top:4px" data-lx-click="lxCdPlus('+(lim+15)+')">Voir les plus anciennes ('+(finies.length-lim)+')</button>';
  }
  box.innerHTML=h;
}
function lxCdVu(){ try{ return localStorage.getItem('lx_cd_vu')||''; }catch(_){ return ''; } }
function lxCdBadge(L){ try{ var vu=lxCdVu(); var n=(L||[]).filter(function(d){return (d.statut==='attente_ok'&&d.accord===null) || (d.repondu_le && (!vu || new Date(d.repondu_le)>new Date(vu)) && window._currentSub!=='claude');}).length; window._lxCdNb=n; var b=document.getElementById('badgeClaude'); if(b){ b.textContent=n?String(n):''; b.style.display=n?'':'none'; } }catch(_){} }
async function lxCdEnvoyer(){
  var t=(document.getElementById('lxCdTexte').value||'').trim(); if(t.length<3){ (await lxAlert('Écris ta demande.')); return; }
  var u=document.getElementById('lxCdUrg').checked?'urgente':'normale';
  var r=await _sb.from('claude_demandes').insert({texte:t,urgence:u,source:'admin'});
  if(r.error){ (await lxAlert('Envoi impossible : '+r.error.message)); return; }
  lxJournal('CLAUDE_DEMANDE',{cible:'claude_demandes',details:t.slice(0,300)});
  document.getElementById('lxCdTexte').value=''; document.getElementById('lxCdUrg').checked=false;
  if(typeof toast==='function') toast('Demande envoyée à Claude'); lxCdCharger();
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
  var h='<div class="topbar"><h1>Monitoring <span>Erreurs et santé technique</span></h1><div style="display:flex;gap:6px;flex-wrap:wrap"><button class="tb-btn" data-lx-click="rMonitoringRefresh()">⟳ Rafraîchir</button><button class="tb-btn" data-lx-click="nav(\'croissance\',\'reglages\')">🔔 Notifications push</button></div></div>';
  h+='<style>#monitoringContent table{display:block;overflow-x:auto;-webkit-overflow-scrolling:touch;max-width:100%}#monitoringContent td,#monitoringContent th{word-break:break-word}#monitoringContent pre,#monitoringContent code{white-space:pre-wrap;word-break:break-all}@media(max-width:700px){#monitoringContent{padding:8px!important}#monitoringContent>div{padding-left:10px!important;padding-right:10px!important}.topbar h1{display:flex;flex-wrap:wrap;gap:6px;align-items:center;font-size:18px}.topbar h1 button{margin-left:0!important}#monitoringContent [style*="grid-template-columns"]{grid-template-columns:1fr 1fr!important}}</style>';
  // 2026-10-15 : « À réparer » et NF525 ont chacun UNE page (Qualité & conformité) ; l'état des intégrations est
  // dans Croissance & réglages › Système (plus de doublons ici).
  h+='<div style="padding:12px 20px 0;font-size:12px;color:var(--text3)">Voir aussi : <a href="#" data-lx-click="nav(\'qualite\',\'areparer\');return false">🔧 À réparer</a> · <a href="#" data-lx-click="nav(\'qualite\',\'nf525\');return false">🧾 NF525</a> · <a href="#" data-lx-click="nav(\'croissance\',\'systeme\');return false">🔌 État des intégrations</a></div>';
  h+='<div id="monitoringContent" style="padding:20px"><div style="text-align:center;color:var(--text3);padding:40px">Chargement…</div></div>';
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
    var [summary, recent, publicErrs, serverErrs, cronHealth, grouped, anomalies, quotas, slowQueries, topEndpoints, integrations, fixQueue] = await Promise.all([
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
      Promise.resolve({ data: [] }), // 2026-10-15 : intégrations affichées une seule fois (page Système)
      _sb.from('claude_fix_requests').select('id, signature, sample_message, salon_nom, requested_at, status, claude_notes, classification')
        .in('status', ['pending','in_progress']).order('requested_at', { ascending: false }).limit(20)
    ]);
    if(summary.error) throw new Error('Summary: '+summary.error.message);
    if(recent.error) throw new Error('Recent: '+recent.error.message);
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
    var rowsIntegrations = (integrations && !integrations.error) ? (integrations.data || []) : [];
    var rowsFixQueue = (fixQueue && !fixQueue.error) ? (fixQueue.data || []) : [];
    // 26/12/2026 (revue, n° 14) : une lecture en échec est dite, jamais présentée comme « aucune erreur »
    var lus = [[publicErrs,'pages publiques'],[serverErrs,'erreurs du serveur'],[cronHealth,'tâches automatiques'],[grouped,'erreurs regroupées'],[anomalies,'activité inhabituelle'],[quotas,'ressources surveillées'],[slowQueries,'requêtes lentes'],[topEndpoints,'adresses en erreur'],[fixQueue,'demandes de correction']];
    var echecs = {}; lus.forEach(function(x){ if(!x[0] || x[0].error) echecs[x[1]] = 1; });
    container.innerHTML = _renderMonitoringHTML(rowsS, rowsR, rowsP, rowsServer, rowsCron, rowsGrouped, rowsAnomalies, rowsQuotas, rowsSlowQ, rowsTopEp, rowsIntegrations, rowsFixQueue, echecs);
  } catch(e){
    container.innerHTML = '<div style="padding:30px;border-radius:12px;background:rgba(244,67,54,.08);border:1px solid rgba(244,67,54,.25);color:#ef5350">'
      + '<div style="font-weight:800;margin-bottom:8px;font-size:15px">❌ Erreur chargement</div>'
      + '<div style="font-size:13px">'+saEsc(e.message||e)+'</div>'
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
  if(!(await lxConfirm('Ignorer cette signature d\'erreur pendant '+days+' jours ?\n\n'+signature))) return;
  try {
    var r = await _sb.rpc('snooze_error_signature', { p_signature: signature, p_days: days, p_reason: 'Manual via panel' });
    if(r.error) throw new Error(r.error.message);
    lxJournal('ERREUR_IGNOREE',{cible:'signature:'+signature,details:days+' jours'});
    rMonitoringRefresh();
  } catch(e){ (await lxAlert('Erreur snooze : '+(e.message||e))); }
};

// === Drilldown : détail d'une signature d'erreur ===
window.lxShowErrorDetail = async function(signature){
  if(!signature) return;
  var modal = document.getElementById('lxErrorDetailModal');
  if(!modal){
    modal = document.createElement('div');
    modal.id = 'lxErrorDetailModal';
    modal.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.7);z-index:9999;display:flex;align-items:center;justify-content:center;padding:20px;backdrop-filter:blur(4px)';
    modal.onclick = function(e){ if(e.target===modal) lxCloseErrorDetail(); };
    document.body.appendChild(modal);
  }
  modal.style.display = 'flex';
  modal.innerHTML = '<div style="background:var(--bg);border:1px solid var(--border);border-radius:14px;max-width:920px;width:100%;max-height:90vh;overflow:auto;padding:24px">'
    + '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px">'
    + '<h2 style="margin:0;font-size:18px;color:var(--gold)">🔍 Détail de l\'erreur</h2>'
    + '<button data-lx-click="lxCloseErrorDetail()" style="background:transparent;border:1px solid var(--border);color:var(--text2);border-radius:8px;padding:6px 12px;cursor:pointer">✕ Fermer</button>'
    + '</div>'
    + '<div style="font-family:monospace;font-size:11px;color:var(--text3);margin-bottom:14px;padding:8px 12px;background:var(--bg2);border-radius:6px;word-break:break-all">'+_esc(signature)+'</div>'
    + '<div id="lxErrorDetailBody" style="color:var(--text3);text-align:center;padding:40px">Chargement…</div>'
    + '</div>';
  try {
    var r = await _sb.rpc('admin_error_signature_detail', { p_signature: signature, p_hours: 168 });
    if(r.error) throw new Error(r.error.message);
    var rows = r.data || [];
    var body = document.getElementById('lxErrorDetailBody');
    if(rows.length === 0){
      body.innerHTML = '<div style="color:var(--text3);padding:30px;text-align:center">Aucune occurrence trouvée sur 7 jours.</div>';
      return;
    }
    // Statistiques agrégées
    var distinctSalons = {};
    var distinctPages = {};
    var distinctOperators = {};
    rows.forEach(function(o){
      if(o.salon_nom) distinctSalons[o.salon_nom] = (distinctSalons[o.salon_nom]||0)+1;
      if(o.page) distinctPages[o.page] = (distinctPages[o.page]||0)+1;
      if(o.operator_name) distinctOperators[o.operator_name] = (distinctOperators[o.operator_name]||0)+1;
    });
    var firstSeen = rows[rows.length-1].occurred_at;
    var lastSeen = rows[0].occurred_at;

    // Classification automatique : utilise le message de la dernière occurrence
    var sampleMsg = rows[0].message || '';
    var html = '';
    try {
      var classifyRes = await _sb.rpc('classify_error', { p_msg: sampleMsg });
      if(!classifyRes.error && classifyRes.data){
        var cls = classifyRes.data;
        var kindColors = {
          schema_missing_column:'#ef5350', schema_missing_table:'#ef5350',
          rls_denied:'#ff9800', rpc_missing:'#ef5350', postgrest_cache:'#ffd54f',
          network:'#9e9e9e', js_type_error:'#ff9800', stripe_api:'#ef5350',
          email_send:'#ff9800', rate_limit:'#ffd54f', cors:'#ff9800',
          resource_404:'#9e9e9e', push_subscription:'#9e9e9e', unknown:'#9e9e9e'
        };
        var kColor = kindColors[cls.kind] || '#9e9e9e';
        html += '<div style="margin-bottom:18px;padding:14px;background:'+kColor+'11;border:1px solid '+kColor+'44;border-left:4px solid '+kColor+';border-radius:10px">';
        html += '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:6px">';
        html += '<div style="font-weight:700;color:'+kColor+';font-size:14px">🤖 '+_esc(cls.human_title||'')+'</div>';
        html += '<span style="font-size:10px;padding:2px 8px;background:'+kColor+'22;color:'+kColor+';border-radius:5px;font-family:monospace;font-weight:800">'+_esc(cls.kind||'')+'</span>';
        html += '</div>';
        if(cls.human_explain) html += '<div style="font-size:12px;color:var(--text2);margin-bottom:8px;line-height:1.5">'+_esc(cls.human_explain)+'</div>';
        if(cls.fix_proposal){
          html += '<div style="background:var(--bg);border-radius:6px;padding:10px 12px;margin-top:6px">';
          html += '<div style="font-size:10px;color:var(--text3);text-transform:uppercase;letter-spacing:.5px;margin-bottom:4px;font-weight:700">💡 Proposition de fix</div>';
          html += '<div style="font-size:12px;color:var(--text2);line-height:1.5">'+_esc(cls.fix_proposal)+'</div>';
          html += '</div>';
        }
        if(cls.actionable === false){
          html += '<div style="font-size:11px;color:var(--text3);margin-top:8px;font-style:italic">ℹ️ Cette erreur ne nécessite probablement pas d\'action — comportement normal ou hors de votre contrôle.</div>';
        }
        // ===== BOUTONS D'ACTION DEPUIS LE TÉLÉPHONE =====
        // Sans Cowork mobile, Alex peut quand même agir directement ici.
        var sigJs = saJs(signature); // 31/10 audit C1 : échappement JS + HTML complet (signature contrôlable par un tiers via report_server_error)
        html += '<div style="margin-top:14px;display:flex;gap:8px;flex-wrap:wrap">';
        // Bouton "Demander à Claude" — toujours visible, queue le fix pour la prochaine session Cowork PC
        html += '<button data-lx-click="lxRequestClaudeFix(\''+sigJs+'\')" style="flex:1;min-width:160px;padding:11px 14px;background:#d4a843;color:#0f0e0c;border:none;border-radius:8px;font-weight:700;font-size:13px;cursor:pointer">📨 Demander à Claude de corriger</button>';
        // Bouton auto-fix si la classif autorise
        if(cls.autofix_safe && cls.kind==='postgrest_cache'){
          html += '<button data-lx-click="lxAutoFixPgrst()" style="flex:1;min-width:140px;padding:11px 14px;background:#66bb6a;color:#fff;border:none;border-radius:8px;font-weight:700;font-size:13px;cursor:pointer">🔧 Recharger schéma (auto)</button>';
        }
        // Bouton "Marquer résolu" — pour les cas où tu sais qu'un fix a été appliqué
        html += '<button data-lx-click="lxMarkResolvedManual(\''+sigJs+'\')" style="flex:1;min-width:140px;padding:11px 14px;background:transparent;border:1px solid #66bb6a;color:#66bb6a;border-radius:8px;font-weight:700;font-size:13px;cursor:pointer">✓ Marquer résolu</button>';
        // Bouton "Pas un bug" (snooze 30j)
        if(cls.actionable === false){
          html += '<button data-lx-click="lxSnoozeSignature(\''+sigJs+'\', 30)" style="flex:1;min-width:140px;padding:11px 14px;background:transparent;border:1px solid var(--text3);color:var(--text3);border-radius:8px;font-weight:700;font-size:13px;cursor:pointer">🔕 Ignorer 30j</button>';
        }
        html += '</div>';
        html += '</div>';
      }
    } catch(_) {}

    html += '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:10px;margin-bottom:18px">';
    html += '<div style="padding:10px 14px;background:var(--bg2);border-radius:8px"><div style="font-size:10px;color:var(--text3);text-transform:uppercase;letter-spacing:.5px">Occurrences (7j)</div><div style="font-size:20px;font-weight:800;color:#ef5350">'+rows.length+'</div></div>';
    html += '<div style="padding:10px 14px;background:var(--bg2);border-radius:8px"><div style="font-size:10px;color:var(--text3);text-transform:uppercase;letter-spacing:.5px">Établissements touchés</div><div style="font-size:20px;font-weight:800;color:#ff9800">'+Object.keys(distinctSalons).length+'</div></div>';
    if(Object.keys(distinctPages).length>0){
      html += '<div style="padding:10px 14px;background:var(--bg2);border-radius:8px"><div style="font-size:10px;color:var(--text3);text-transform:uppercase;letter-spacing:.5px">Pages distinctes</div><div style="font-size:20px;font-weight:800;color:var(--text2)">'+Object.keys(distinctPages).length+'</div></div>';
    }
    if(Object.keys(distinctOperators).length>0){
      html += '<div style="padding:10px 14px;background:var(--bg2);border-radius:8px"><div style="font-size:10px;color:var(--text3);text-transform:uppercase;letter-spacing:.5px">Opérateurs</div><div style="font-size:13px;color:var(--text2);margin-top:4px;word-break:break-word">'+_esc(Object.keys(distinctOperators).join(', '))+'</div></div>';
    }
    html += '</div>';
    // Salons concernés
    var salonList = Object.keys(distinctSalons).sort(function(a,b){return distinctSalons[b]-distinctSalons[a];});
    if(salonList.length > 0){
      html += '<div style="margin-bottom:18px"><div style="font-size:11px;color:var(--text3);text-transform:uppercase;letter-spacing:.5px;margin-bottom:6px">Établissements concernés</div>';
      html += '<div style="display:flex;flex-wrap:wrap;gap:6px">';
      salonList.forEach(function(sn){
        html += '<span style="padding:3px 10px;background:var(--bg2);border:1px solid var(--border);border-radius:6px;font-size:12px;color:var(--text2)">'+_esc(sn)+' <span style="color:var(--text3)">×'+distinctSalons[sn]+'</span></span>';
      });
      html += '</div></div>';
    }
    // Liste des occurrences
    html += '<div style="font-size:11px;color:var(--text3);text-transform:uppercase;letter-spacing:.5px;margin-bottom:8px">Dernières occurrences ('+Math.min(rows.length, 20)+')</div>';
    html += '<div style="display:flex;flex-direction:column;gap:8px;max-height:50vh;overflow-y:auto">';
    rows.forEach(function(o, idx){
      var ago = new Date(o.occurred_at).toLocaleString('fr-FR');
      html += '<div style="background:var(--bg2);border:1px solid var(--border);border-radius:8px;padding:10px 12px">';
      html += '<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;flex-wrap:wrap;margin-bottom:6px">';
      html += '<div style="font-size:11px;color:var(--text3)"><strong style="color:var(--text2)">#'+(idx+1)+'</strong> · '+_esc(ago)+' · '+_esc(o.salon_nom||'—')+(o.operator_name?' · '+_esc(o.operator_name):'')+'</div>';
      if(o.severity){
        var sevC = o.severity==='critical'?'#ef5350':(o.severity==='error'?'#ff9800':'#ffd54f');
        html += '<span style="padding:2px 8px;border-radius:5px;background:'+sevC+'22;color:'+sevC+';font-size:9px;font-weight:800;letter-spacing:.5px">'+_esc(o.severity)+'</span>';
      }
      html += '</div>';
      html += '<div style="font-family:monospace;font-size:11px;color:#ef5350;word-break:break-word;margin-bottom:6px">'+_esc((o.message||'').slice(0,500))+'</div>';
      var metaBits = [];
      if(o.page) metaBits.push('📄 '+_esc(o.page));
      if(o.url) metaBits.push('🔗 '+_esc((o.url||'').slice(0,80)));
      if(o.http_path) metaBits.push('🛣️ '+_esc(o.http_path)+(o.http_status?' ('+o.http_status+')':''));
      if(o.ua){
        var uaS = o.ua.indexOf('Android')>=0?'Android':o.ua.indexOf('iPhone')>=0?'iPhone':o.ua.indexOf('iPad')>=0?'iPad':o.ua.indexOf('Windows')>=0?'Windows':o.ua.indexOf('Macintosh')>=0?'Mac':'Autre';
        metaBits.push('📱 '+uaS);
      }
      if(metaBits.length) html += '<div style="font-size:11px;color:var(--text3);margin-bottom:6px">'+metaBits.join(' · ')+'</div>';
      if(o.stack){
        html += '<details style="margin-top:6px"><summary style="cursor:pointer;font-size:11px;color:var(--text3)">Stack trace</summary>';
        html += '<pre style="margin:6px 0 0;padding:8px;background:var(--bg);border-radius:6px;font-size:10px;color:var(--text2);overflow-x:auto;white-space:pre-wrap;word-break:break-all">'+_esc(o.stack)+'</pre>';
        html += '</details>';
      }
      html += '</div>';
    });
    html += '</div>';
    body.innerHTML = html;
  } catch(e){
    var body2 = document.getElementById('lxErrorDetailBody');
    if(body2) body2.innerHTML = '<div style="color:#ef5350;padding:30px;text-align:center">Erreur : '+_esc(e.message||String(e))+'</div>';
  }
};
window.lxCloseErrorDetail = function(){
  var modal = document.getElementById('lxErrorDetailModal');
  if(modal) modal.style.display = 'none';
};

// === Actions depuis le tel (sans Cowork mobile) ===
window.lxRequestClaudeFix = async function(signature){
  if(!signature) return;
  var note = (await lxSaisie('Note pour Claude (optionnel) — décris ce que tu vois côté établissement, contexte, ce que tu attendais :'));
  // null = annulé, '' = pas de note mais quand même envoyer
  if(note === null) return;
  try {
    var r = await _sb.rpc('admin_request_claude_fix', { p_signature: signature, p_user_notes: note || null });
    if(r.error) throw new Error(r.error.message);
    var msg = r.data && r.data.was_existing
      ? '✓ Mise à jour de la demande existante (id #'+r.data.id+'). Claude traitera à la prochaine ouverture Cowork.'
      : '✓ Demande envoyée à Claude (id #'+r.data.id+'). Elle sera traitée à la prochaine ouverture Cowork sur PC.';
    (await lxAlert(msg));
  } catch(e){ (await lxAlert('Erreur : '+(e.message||e))); }
};

window.lxAutoFixPgrst = async function(){
  if(!(await lxConfirm('Recharger le cache schéma PostgREST ?\n\nCette action est sûre et réversible — elle force Supabase à re-lire la structure de la base. À utiliser si tu vois "Could not find the table" en cache après une migration.'))) return;
  try {
    var r = await _sb.rpc('admin_autofix_postgrest_reload');
    if(r.error) throw new Error(r.error.message);
    lxJournal('POSTGREST_RECHARGE',{cible:'postgrest'});
    (await lxAlert('✓ Cache schéma rechargé. Attends 5-10 sec puis rafraîchis le panel.'));
  } catch(e){ (await lxAlert('Erreur : '+(e.message||e))); }
};

window.lxMarkResolvedManual = async function(signature){
  if(!signature) return;
  if(!(await lxConfirm('Marquer cette erreur comme résolue ?\n\nElle disparaîtra du panel groupé. Si elle réapparaît, un badge "RÉOUVERTE" rouge s\'affichera.'))) return;
  try {
    var r = await _sb.rpc('mark_error_resolved', { p_signature_hash: signature, p_commit_sha: null, p_notes: 'Marqué manuel depuis panel' });
    if(r.error) throw new Error(r.error.message);
    lxJournal('ERREUR_RESOLUE',{cible:'signature:'+signature});
    (await lxAlert('✓ Signature marquée résolue. La ligne disparaîtra du panel groupé au prochain refresh.'));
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
          c.errAR = r[0].error ? (r[0].error.message || 'Erreur') : null; if(!r[0].error) c.items = r[0].data || [];
          c.errNF = r[1].error ? (r[1].error.message || 'Erreur') : null; if(!r[1].error) c.nf = r[1].data || null;
          c.t = Date.now();
        }catch(e){ c.errAR = c.errNF = String((e && e.message) || e); }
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
function _lxARDate(t){ try{ return t ? new Date(t).toLocaleString('fr-FR', { day:'2-digit', month:'2-digit', hour:'2-digit', minute:'2-digit' }) : '—'; }catch(_){ return '—'; } }
function _lxARHtml(){
  var c = window._lxAR, items = c.items;
  var nbG = items ? items.filter(function(x){ return x.niveau === 'grave'; }).length : 0;
  var bord = !items ? 'var(--border)' : (nbG ? '#ef5350' : (items.length ? '#ff9800' : '#66bb6a'));
  var h = '<div class="card" style="border-left:4px solid ' + bord + '">';
  h += '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:10px">';
  h += '<h3 style="margin:0">🔧 À réparer' + (items && items.length ? ' <span style="color:var(--text3);font-weight:500">(' + items.length + (nbG ? ' dont ' + nbG + ' grave' + (nbG > 1 ? 's' : '') : '') + ')</span>' : '') + '</h3>';
  h += '<button class="tb-btn" style="padding:5px 10px;font-size:12px" data-lx-click="lxARCharger(true)">⟳ Vérifier</button></div>';
  if(c.errAR){
    h += '<div style="color:var(--red);font-size:13px">❌ Vérification impossible : ' + saEsc(c.errAR) + '</div>';
  }else if(!items){
    h += '<div style="color:var(--text3);font-size:13px">Vérification en cours…</div>';
  }else if(!items.length){
    h += '<div style="padding:12px;text-align:center;color:#66bb6a;font-weight:700;font-size:14px">✅ Rien à réparer (vérifié sur 72 h)</div>';
  }else{
    items.forEach(function(it, i){
      var grave = it.niveau === 'grave', col = grave ? '#ef5350' : '#ff9800';
      var sig = /^[0-9a-f]{32}$/.test(String(it.signature || '')) ? it.signature : '';
      var sal = (it.salons || []).filter(Boolean);
      var ouvert = !!c.ouverts[String(it.signature || 'i' + i)];
      h += '<div style="padding:10px 0;border-top:1px solid var(--border)">';
      h += '<div style="display:flex;gap:8px;align-items:flex-start;flex-wrap:wrap">';
      h += '<span style="font-size:10px;font-weight:800;padding:2px 7px;border-radius:5px;background:' + col + '22;color:' + col + ';white-space:nowrap">' + (grave ? 'GRAVE' : 'À RÉPARER') + '</span>';
      h += '<span style="font-weight:700;font-size:13px;flex:1;min-width:180px;word-break:break-word">' + saEsc(it.titre) + (it.nombre > 1 ? ' <span style="color:var(--text3);font-weight:400">×' + saEsc(it.nombre) + '</span>' : '') + '</span>';
      h += '<span style="font-size:11px;color:var(--text3)">' + saEsc(it.categorie) + '</span></div>';
      h += '<div style="font-size:12px;color:var(--text2);margin-top:4px;line-height:1.45;word-break:break-word">' + saEsc(it.explication) + '</div>';
      h += '<div style="font-size:12px;margin-top:4px;word-break:break-word"><b>À faire :</b> ' + saEsc(it.action) + '</div>';
      h += '<div style="font-size:11px;color:var(--text3);margin-top:4px">' + (it.nombre > 1 ? 'Première fois : ' + _lxARDate(it.premiere) + ' · ' : '') + 'Dernière fois : ' + _lxARDate(it.derniere) + (sal.length ? ' · ' + saEsc(sal.join(', ')) : '') + '</div>';
      h += '<div style="display:flex;gap:6px;margin-top:6px;flex-wrap:wrap">';
      h += '<button class="tb-btn" style="padding:4px 10px;font-size:12px" data-lx-click="lxARDetail(' + i + ')">' + (ouvert ? 'Masquer le détail' : 'Voir le détail') + '</button>';
      if(sig) h += '<button class="tb-btn" style="padding:4px 10px;font-size:12px" data-lx-click="lxARTraiter(' + i + ')">✓ Marquer comme traité</button>';
      h += '</div>';
      if(ouvert) h += '<pre style="margin-top:6px;padding:8px;background:var(--bg3);border-radius:6px;font-size:11px;white-space:pre-wrap;word-break:break-all;max-height:220px;overflow:auto">' + saEsc(it.exemple || '(pas de détail technique)') + '</pre>';
      h += '</div>';
    });
  }
  h += '<div style="font-size:11px;color:var(--text3);margin-top:8px">Les messages normaux (refus SMS RGPD, avertissements affichés, coupures réseau, requêtes lentes…) ne sont pas listés ici.</div>';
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
  }catch(e){ (await lxAlert('❌ Non enregistré : ' + ((e && e.message) || e))); }
};
function _lxNfHtml(){
  var c = window._lxAR, nf = c.nf;
  var col = function(v){ return v === 'ok' ? '#66bb6a' : (v === 'attention' ? '#ff9800' : '#ef5350'); };
  var lib = function(v){ return v === 'ok' ? 'Conforme' : (v === 'attention' ? 'À surveiller' : 'Problème'); };
  var ligne = function(l){
    return '<div style="display:flex;gap:8px;padding:5px 0;font-size:12px;line-height:1.45"><span style="flex:0 0 auto">' + saEsc(l.icone) + '</span>'
      + '<span style="word-break:break-word"><b>' + saEsc(l.libelle) + '</b> — ' + saEsc(l.explication) + '</span></div>';
  };
  var h = '<div class="card" style="border-left:4px solid ' + (nf ? col(nf.verdict) : 'var(--border)') + '">';
  h += '<h3 style="margin:0 0 10px">🧾 NF525' + (nf ? ' <span style="font-size:13px;color:' + col(nf.verdict) + '">' + saEsc(nf.icone) + ' ' + lib(nf.verdict) + '</span>' : '') + '</h3>';
  if(c.errNF){ return h + '<div style="color:var(--red);font-size:13px">❌ État NF525 indisponible : ' + saEsc(c.errNF) + '</div></div>'; }
  if(!nf){ return h + '<div style="color:var(--text3);font-size:13px">Vérification en cours…</div></div>'; }
  h += '<div style="font-size:12px;font-weight:700;color:var(--text2);margin-bottom:2px">Contrôles généraux</div>';
  (nf.global || []).forEach(function(l){ h += ligne(l); });
  (nf.salons || []).forEach(function(s){
    var lignes = s.lignes || [], ko = lignes.filter(function(l){ return l.verdict !== 'ok'; }), ok = lignes.filter(function(l){ return l.verdict === 'ok'; });
    h += '<div style="margin-top:10px;padding-top:8px;border-top:1px solid var(--border)">';
    h += '<div style="font-weight:700;font-size:13px">' + saEsc(s.icone) + ' ' + saEsc(s.nom) + ' <span style="font-weight:400;font-size:11px;color:var(--text3)">· caisse ' + (s.mode_caisse === 'reel' ? 'réelle' : 'en mode test') + (s.ferme ? ' · fermé' : '') + '</span></div>';
    ko.forEach(function(l){ h += ligne(l); });
    if(ok.length) h += '<details style="margin-top:2px"><summary style="cursor:pointer;font-size:12px;color:var(--text3)">' + (ko.length ? ok.length + ' autre(s) contrôle(s) conforme(s)' : 'Les ' + ok.length + ' contrôles sont conformes') + '</summary>' + ok.map(ligne).join('') + '</details>';
    h += '</div>';
  });
  // 2026-10-16 (incident Z n°128) : annotations correctives signées (Z jamais modifiée, montants exacts = journal des tickets)
  if(c.annot && c.annot.length){
    h += '<div style="margin-top:10px;padding-top:8px;border-top:1px solid var(--border)"><div style="font-weight:700;font-size:13px">📝 Annotations correctives de clôtures Z</div>';
    c.annot.forEach(function(a){
      h += '<div style="font-size:12px;line-height:1.45;padding:5px 0">' + saEsc((a.salons && a.salons.nom) || '') + ' — annotation n°' + saEsc(a.num) + ' du ' + _lxARDate(a.created_at) + ' : <b>Z n°' + saEsc(a.cloture_num) + ' du ' + saEsc(a.cloture_date) + '</b> clôturée ' + saEsc(a.wrong_nb_tickets) + ' ticket(s) / ' + Number(a.wrong_total_ca).toFixed(2) + ' € → exact ' + saEsc(a.correct_nb_tickets) + ' ticket(s) / ' + Number(a.correct_total_ca).toFixed(2) + ' € (journal des tickets). ' + saEsc(a.motif) + '<br><span style="font-family:monospace;font-size:10px;color:var(--text3);word-break:break-all">Empreinte ' + saEsc(a.hash) + ' · JET 900</span></div>';
    });
    h += '</div>';
  }
  h += '<div style="font-size:11px;color:var(--text3);margin-top:8px">Vérifié le ' + _lxARDate(nf.genere_le) + ' (lecture seule : les tests de nuit ne sont pas relancés ici, leur dernier résultat est affiché).</div>';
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
    return R('grave','Test de nuit : une protection de la caisse ne répond pas','Chaque nuit, Luxyra essaie de modifier ou supprimer des données de caisse ; tout doit être refusé. Ici, une tentative est passée (elle a été annulée aussitôt).','Prévenir Claude immédiatement.');
  }
  if(/NF525_SIGNATURE_KO|signature.*(invalide|KO)/i.test(m)) return R('grave','Contrôle des signatures de caisse en échec','Le contrôle automatique a trouvé un enregistrement de caisse dont la signature ne correspond plus.','Prévenir Claude immédiatement.');
  if(/^Slow query|slow_query/i.test(m)||src==='slow_query') return R('info','Requête un peu lente','Une opération de la base a pris plus d\'une seconde en moyenne. Sans effet visible tant que l\'appli reste fluide.','Rien à faire.');
  if(/Map container is already initialized/i.test(m)) return R('info','Carte de la page de l’établissement affichée deux fois','Erreur d\'affichage sans conséquence pour le client (corrigée le 12/10).','Rien à faire.');
  if(/ticket encaiss[eé] inalt[eé]rable/i.test(m)) return R('info','Tentative de modifier un ticket déjà encaissé','La caisse a refusé, comme prévu par la loi : un ticket encaissé ne se modifie pas (on fait un avoir).','Rien à faire.');
  if(/ferm[eé]\/absent ce jour/i.test(m)) return R('info','Message affiché : jour fermé ou collaborateur absent','Simple avertissement montré à l\'utilisateur.','Rien à faire.');
  if(/Aucun administrateur configur/i.test(m)) return R('surveiller','Aucun administrateur défini dans l\'établissement','Certaines actions (annulation, remise…) demandent un code administrateur.','Vérifier l\'équipe de l\'établissement concerné.');
  if(/Acc[eè]s refus[eé]/i.test(m)) return R('info','Action refusée faute de droits','Un utilisateur a tenté une action réservée au titulaire du compte.','Rien à faire.');
  if(/Failed to fetch|NetworkError|Load failed|network|ERR_INTERNET|timeout/i.test(m)) return R('info','Coupure de réseau chez l\'utilisateur','Le téléphone ou l\'ordinateur a perdu la connexion un instant.','Rien à faire si cela reste rare.');
  // 2026-10-15 : messages normaux montrés à l'utilisateur (pas des pannes) -> « sans gravité », masqués du résumé
  if(/refus[ée]?\s*\(RGPD\)|a refus[ée] (les )?sms|sans (accord|consentement)|n'a pas (donné son accord|consenti)/i.test(m)) return R('info','SMS non envoyé : le client n\'a pas donné son accord','Fonctionnement normal : Luxyra bloque les SMS aux clients qui n\'ont pas accepté d\'en recevoir (RGPD).','Rien à faire.');
  // 2026-10-15 : page publique pas chargée chez un visiteur (le message cite « Stripe=undefined » : ce n'est PAS un paiement)
  if(/SITE JS NON DEMARRE|boot_failed/i.test(m)) return R('surveiller','Page de réservation pas chargée chez un visiteur','Le site ne s\'est pas complètement chargé sur l\'appareil d\'un visiteur (connexion lente, page quittée ou mise à jour en cours). Aucun paiement n\'est concerné.','Rien à faire si c\'est isolé ; prévenir Claude si cela se répète.');
  // 06/11/2026 : contrôle quotidien « établissement Pro sans Stripe Connect » = information (pas une panne) ; image « data: » = espace réservé, pas une panne
  if(/stripe_connect_inactive|sans Stripe Connect actif/i.test(m)) return R('info','Établissement Pro sans compte Stripe connecté','Les réservations en ligne fonctionnent ; seuls les acomptes / empreintes en ligne seraient indisponibles. Signalé seulement si l\'établissement a activé un acompte ou une empreinte.','Rien à faire, sauf si l\'établissement veut encaisser des acomptes en ligne.');
  if(/Resource load failed: <img> data:/i.test(m)) return R('info','Image d\'attente d\'une pièce jointe (corrigé le 06/11)','Petite image intégrée affichée avant la photo réelle d\'une pièce jointe du support. Sans effet pour l\'utilisateur.','Rien à faire.');
  if(/stripe/i.test(m)) return R('grave','Problème avec les paiements en ligne (Stripe)','Un paiement, un acompte ou un abonnement a pu échouer.','Regarder le détail ou prévenir Claude.');
  if(/permission denied|row-level security|RLS/i.test(m)) return R('surveiller','Accès aux données refusé','Une page a tenté de lire ou d\'écrire une donnée sans autorisation.','Prévenir Claude si cela se répète.');
  if(/does not exist|column|relation|function .* not exist|PGRST/i.test(m)) return R('grave','Élément manquant dans la base','Une fonction de l\'appli appelle un élément qui n\'existe pas : une fonctionnalité peut être en panne.','Prévenir Claude.');
  if(/email|brevo|smtp/i.test(m)) return R('surveiller','Envoi d\'e-mail en échec','Un e-mail (confirmation, rappel…) n\'est peut-être pas parti.','Prévenir Claude si cela se répète.');
  if(/sms/i.test(m)) return R('surveiller','Envoi de SMS en échec','Un SMS n\'est peut-être pas parti.','Prévenir Claude si cela se répète.');
  if(/^\s*\{?.{0,12}\[ALERT\]/.test(m) && !/TypeError|ReferenceError|is not a function/i.test(m)) return R('info','Message affiché à un utilisateur','Simple avertissement montré dans l\'appli (pas une panne).','Rien à faire.');
  if(/TypeError|ReferenceError|is not a function|undefined|null/i.test(m)) return R('surveiller','Erreur dans une page de l\'appli','Un bouton ou un écran a rencontré un problème technique.','Prévenir Claude si cela se répète ou si quelqu\'un s\'en plaint.');
  return R('surveiller','Erreur technique','Message d\'origine : '+m.slice(0,140),'Prévenir Claude si cela se répète.');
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
  var etat = nbG? ['#ef5350','🔴 À traiter maintenant'] : nbS? ['#ff9800','🟠 À surveiller'] : incomplet? ['#ff9800','État inconnu : une partie des erreurs n’a pas pu être lue'] : ['#66bb6a','🟢 Tout va bien'];
  var h='<div class="lx-clair" style="margin-bottom:18px;padding:14px;border-radius:12px;background:var(--bg2);border:1px solid var(--border);border-left:4px solid '+etat[0]+'">';
  h+='<div style="font-weight:800;font-size:15px;color:'+etat[0]+';margin-bottom:4px">'+etat[1]+'</div>';
  h+='<div style="font-size:12px;color:var(--text3);margin-bottom:10px">Résumé en clair des dernières 24 h'+(arr.length?'':(incomplet?' : lecture impossible, réessayez.':' : aucune erreur.'))+'</div>';
  var coul={grave:'#ef5350',surveiller:'#ff9800',info:'#9e9e9e'}, lib={grave:'Grave',surveiller:'À surveiller',info:'Sans gravité'};
  // 2026-10-15 : seuls les points utiles (grave / à surveiller) sont listés ; le « sans gravité » est replié
  var _info=arr.filter(function(g){return g.x.niveau==='info';}); arr=arr.filter(function(g){return g.x.niveau!=='info';});
  if(_info.length) h+='<div style="font-size:11px;color:var(--text3);margin-bottom:6px">'+_info.reduce(function(n,g){return n+g.n;},0)+' message(s) sans gravité masqué(s) <a href="#" data-lx-click="lxBasculerSuivant(this);return false" style="color:var(--text2)">afficher</a></div><div style="display:none;font-size:11px;color:var(--text3);margin-bottom:8px">'+_info.map(function(g){return '• '+_esc(g.x.titre)+(g.n>1?' ×'+g.n:'');}).join('<br>')+'</div>';
  arr.forEach(function(g){
    var hh=new Date(g.last).toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'});
    var sal=Object.keys(g.salons);
    h+='<div style="padding:10px 0;border-top:1px solid var(--border)">';
    h+='<div style="display:flex;gap:8px;align-items:flex-start;flex-wrap:wrap"><span style="font-size:10px;font-weight:800;padding:2px 7px;border-radius:5px;background:'+coul[g.x.niveau]+'22;color:'+coul[g.x.niveau]+';white-space:nowrap">'+lib[g.x.niveau]+'</span>';
    h+='<span style="font-weight:700;font-size:13px;flex:1;min-width:180px;word-break:break-word">'+_esc(g.x.titre)+(g.n>1?' <span style="color:var(--text3);font-weight:400">×'+g.n+'</span>':'')+'</span></div>';
    h+='<div style="font-size:12px;color:var(--text2);margin-top:4px;line-height:1.45;word-break:break-word">'+_esc(g.x.explication)+'</div>';
    h+='<div style="font-size:11px;color:var(--text3);margin-top:4px">Dernière fois : '+hh+(sal.length?' · '+_esc(sal.join(', ')):'')+(g.x.action?' · <b style="color:var(--text2)">'+_esc(g.x.action)+'</b>':'')+'</div>';
    h+='</div>';
  });
  h+='<div style="font-size:11px;color:var(--text3);margin-top:8px">Le détail technique complet est plus bas.</div></div>';
  return h;
}
function _renderMonitoringHTML(summary, recent, publicErrs, serverErrs, cronHealth, grouped, anomalies, quotas, slowQueries, topEndpoints, integrations, fixQueue, echecs){
  echecs = echecs || {};
  var _illisibles = Object.keys(echecs);
  var _nonLu = function(t){ return '<div style="margin-top:24px;padding:16px;background:rgba(255,152,0,.08);border:1px solid rgba(255,152,0,.35);border-radius:12px;font-size:13px;color:#ff9800"><strong>'+t+'</strong> · Lecture impossible pour le moment : état inconnu.</div>'; };
  publicErrs = publicErrs || [];
  serverErrs = serverErrs || [];
  // === Stats globales (KPI cards) ===
  var total1h=0, total24h=0, total7j=0, nbSalonsAffected=summary.length;
  summary.forEach(function(s){
    total1h += Number(s.nb_erreurs_1h)||0;
    total24h += Number(s.nb_erreurs_24h)||0;
    total7j += Number(s.nb_erreurs_7j)||0;
  });
  // FIX : inclure aussi les erreurs SERVEUR (server_errors) dans les compteurs (sinon "0 erreur" faux)
  (function(){
    var _now=Date.now();
    (serverErrs||[]).forEach(function(e){
      if(!e||!e.reported_at) return;
      var _age=_now-new Date(e.reported_at).getTime();
      if(_age<=3600000) total1h++;
      if(_age<=86400000) total24h++;
      if(_age<=604800000) total7j++;
    });
  })();
  var ok = total24h===0 && !_illisibles.length;
  var color1h = total1h>0 ? '#ef5350' : '#9e9e9e';
  var color24h = total24h>0 ? '#ff9800' : '#9e9e9e';
  var h='';
  try{ h+=_lxMonitoringEnClair(serverErrs, publicErrs, recent, !!(echecs['pages publiques']||echecs['erreurs du serveur'])); }catch(_e){}
  // Queue des demandes envoyées à Claude (visible depuis tel)
  fixQueue = fixQueue || [];
  if(fixQueue.length > 0){
    h+='<div style="margin-bottom:20px;padding:14px 16px;background:rgba(212,168,67,.08);border:1px solid rgba(212,168,67,.3);border-radius:12px">';
    h+='<div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;margin-bottom:10px">';
    h+='<h2 style="margin:0;font-size:15px;color:#d4a843">📨 Demandes envoyées à Claude ('+fixQueue.length+')</h2>';
    h+='<span style="font-size:11px;color:var(--text3)">Sera traité à la prochaine ouverture Cowork PC</span>';
    h+='</div>';
    fixQueue.forEach(function(fq){
      var clsTitle = (fq.classification && fq.classification.human_title) || 'Erreur';
      var since = fq.requested_at ? new Date(fq.requested_at).toLocaleString('fr-FR',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}) : '—';
      var statusBadge = fq.status==='in_progress'
        ? '<span style="padding:2px 8px;border-radius:5px;background:rgba(255,152,0,.15);color:#ff9800;font-size:10px;font-weight:800">🔄 EN COURS</span>'
        : '<span style="padding:2px 8px;border-radius:5px;background:rgba(212,168,67,.15);color:#d4a843;font-size:10px;font-weight:800">⏳ EN ATTENTE</span>';
      h+='<div style="padding:10px 12px;background:var(--bg2);border-radius:8px;margin-bottom:6px">';
      h+='<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px">';
      h+='<div style="font-weight:700;font-size:13px;color:var(--text2)">'+_esc(clsTitle)+'</div>';
      h+='<div>'+statusBadge+'</div>';
      h+='</div>';
      h+='<div style="font-size:11px;color:var(--text3);margin-top:2px">'+_esc(fq.salon_nom||'—')+' · demandé le '+since+'</div>';
      if(fq.claude_notes){
        h+='<div style="font-size:11px;color:var(--text2);margin-top:6px;font-style:italic">📝 '+_esc(fq.claude_notes)+'</div>';
      }
      h+='</div>';
    });
    h+='</div>';
  }
  if(_illisibles.length) h+='<div role="alert" style="padding:16px;border-radius:12px;background:rgba(255,152,0,.08);border:1px solid rgba(255,152,0,.35);margin-bottom:20px;font-size:13px;color:#ff9800"><strong>Lecture impossible</strong> : '+saEsc(_illisibles.join(', '))+'. Les chiffres ci-dessous sont incomplets.</div>';
  // Bandeau "tout va bien" si zéro erreur 24h
  if(ok){
    h+='<div style="padding:20px;border-radius:14px;background:linear-gradient(135deg,rgba(76,175,80,.15),rgba(76,175,80,.05));border:1px solid rgba(76,175,80,.35);margin-bottom:20px;display:flex;align-items:center;gap:14px">';
    h+='<div style="font-size:32px">✅</div>';
    h+='<div><div style="font-weight:800;color:#66bb6a;font-size:15px">Aucune erreur sur 24h</div><div style="font-size:12px;color:var(--text3);margin-top:2px">Tous les établissements fonctionnent normalement</div></div>';
    h+='</div>';
  }
  // KPI cards
  h+='<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:14px;margin-bottom:24px">';
  h+=_kpi('Dernière heure', total1h, color1h, '⏱️');
  h+=_kpi('Dernières 24h', total24h, color24h, '📅');
  h+=_kpi('7 derniers jours', total7j, '#a29bfe', '📊');
  h+=_kpi('Établissements concernés', nbSalonsAffected, nbSalonsAffected>0?'#ff9800':'#9e9e9e', '🏠');
  h+='</div>';
  // === Tableau résumé par salon ===
  if(summary.length > 0){
    h+='<div style="margin-bottom:24px"><h2 style="font-size:16px;margin:0 0 12px;color:var(--gold)">📋 Résumé par établissement (7 derniers jours)</h2>';
    h+='<div style="background:var(--bg2);border:1px solid var(--border);border-radius:12px;overflow:hidden">';
    h+='<table style="width:100%;border-collapse:collapse;font-size:13px">';
    h+='<thead style="background:var(--bg3)"><tr>'
      +'<th style="text-align:left;padding:10px 12px;color:var(--text3);font-size:11px;text-transform:uppercase">Établissement</th>'
      +'<th style="text-align:center;padding:10px 12px;color:var(--text3);font-size:11px">1h</th>'
      +'<th style="text-align:center;padding:10px 12px;color:var(--text3);font-size:11px">24h</th>'
      +'<th style="text-align:center;padding:10px 12px;color:var(--text3);font-size:11px">7j</th>'
      +'<th style="text-align:left;padding:10px 12px;color:var(--text3);font-size:11px">Message fréquent</th>'
      +'<th style="text-align:right;padding:10px 12px;color:var(--text3);font-size:11px">Dernière</th>'
      +'</tr></thead><tbody>';
    summary.forEach(function(s){
      var c1 = (s.nb_erreurs_1h>0?'#ef5350':'var(--text3)');
      var c24 = (s.nb_erreurs_24h>0?'#ff9800':'var(--text3)');
      var msg = (s.message_le_plus_frequent||'').length>60 ? s.message_le_plus_frequent.slice(0,60)+'…' : (s.message_le_plus_frequent||'—');
      h+='<tr style="border-top:1px solid var(--border)">'
        +'<td style="padding:10px 12px"><strong>'+_esc(s.salon_nom)+'</strong> <span style="font-size:10px;color:var(--text3);text-transform:uppercase;background:var(--bg3);padding:2px 6px;border-radius:4px;margin-left:6px">'+_esc(s.salon_plan||'')+'</span></td>'
        +'<td style="text-align:center;padding:10px 12px;color:'+c1+';font-weight:'+(s.nb_erreurs_1h>0?'800':'500')+'">'+_esc(s.nb_erreurs_1h)+'</td>'
        +'<td style="text-align:center;padding:10px 12px;color:'+c24+';font-weight:'+(s.nb_erreurs_24h>0?'800':'500')+'">'+_esc(s.nb_erreurs_24h)+'</td>'
        +'<td style="text-align:center;padding:10px 12px;color:var(--text2)">'+_esc(s.nb_erreurs_7j)+'</td>'
        +'<td style="padding:10px 12px;color:var(--text2);font-family:monospace;font-size:11px" title="'+_esc(s.message_le_plus_frequent||'')+'">'+_esc(msg)+'</td>'
        +'<td style="text-align:right;padding:10px 12px;color:var(--text3);font-size:11px;white-space:nowrap">'+_esc(s.derniere_erreur_paris||'—')+'</td>'
      +'</tr>';
    });
    h+='</tbody></table></div></div>';
  }
  // === Intégrations externes : Stripe, Brevo, Supabase, Cloudflare worker ===
  integrations = integrations || [];
  if(integrations.length > 0){
    h+='<div style="margin-bottom:24px"><h2 style="font-size:16px;margin:0 0 12px;color:var(--gold)">🔌 Intégrations externes</h2>';
    h+='<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px">';
    integrations.forEach(function(it){
      var st = it.status||'no_data';
      var stColor = st==='ok' ? '#66bb6a' : (st==='stale' ? '#ffd54f' : (st==='down' ? '#ef5350' : '#9e9e9e'));
      var stBg = st==='ok' ? 'rgba(102,187,106,.08)' : (st==='stale' ? 'rgba(255,213,79,.08)' : (st==='down' ? 'rgba(239,83,80,.08)' : 'rgba(158,158,158,.06)'));
      var stIcon = st==='ok' ? '✓' : (st==='stale' ? '⏱' : (st==='down' ? '✕' : '?'));
      var stLabel = st==='ok' ? 'OK' : (st==='stale' ? 'Périmé' : (st==='down' ? 'EN PANNE' : 'Pas de données'));
      var svcLabels = { supabase_db:'Supabase DB', stripe_api:'Stripe API', brevo_api:'Brevo API', cloudflare_worker:'Cloudflare Worker' };
      var svcName = svcLabels[it.service] || it.service;
      var lastCheckTxt = it.last_check_at ? new Date(it.last_check_at).toLocaleString('fr-FR',{hour:'2-digit',minute:'2-digit',day:'2-digit',month:'2-digit'}) : '—';
      h+='<div style="padding:14px;background:'+stBg+';border:1px solid '+stColor+'33;border-radius:10px">';
      h+='<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">';
      h+='<div style="font-weight:700;font-size:13px;color:var(--text2)">'+_esc(svcName)+'</div>';
      h+='<div style="font-size:11px;font-weight:800;color:'+stColor+';padding:2px 8px;border-radius:5px;background:'+stColor+'22">'+stIcon+' '+stLabel+'</div>';
      h+='</div>';
      h+='<div style="font-size:11px;color:var(--text3);margin-bottom:4px">Dernier check : '+lastCheckTxt+'</div>';
      if(it.last_error){
        h+='<div style="font-size:11px;color:'+stColor+';margin-top:6px;font-family:monospace;word-break:break-word">⚠ '+_esc(String(it.last_error).slice(0,120))+'</div>';
      } else {
        h+='<div style="font-size:11px;color:var(--text3);margin-top:4px;font-style:italic">'+_esc(it.details||'')+'</div>';
      }
      h+='</div>';
    });
    h+='</div>';
    h+='<div style="font-size:11px;color:var(--text3);margin-top:8px;font-style:italic">Vérification automatique toutes les 30 min. Périmé = pas de vérification récente (problème de monitoring). EN PANNE = service répond mais en erreur.</div></div>';
  }

  // === Top endpoints qui échouent (server_errors groupé par http_path) ===
  topEndpoints = topEndpoints || [];
  if(topEndpoints.length > 0){
    h+='<div style="margin-bottom:24px"><h2 style="font-size:16px;margin:0 0 12px;color:var(--gold)">🎯 Top endpoints en erreur (24h)</h2>';
    h+='<div style="background:var(--bg2);border:1px solid var(--border);border-radius:12px;overflow:hidden">';
    h+='<table style="width:100%;border-collapse:collapse;font-size:12px">';
    h+='<thead style="background:var(--bg3)"><tr>'
      +'<th style="text-align:left;padding:9px 12px;color:var(--text3);font-size:11px">Endpoint</th>'
      +'<th style="text-align:center;padding:9px 12px;color:var(--text3);font-size:11px">Erreurs</th>'
      +'<th style="text-align:center;padding:9px 12px;color:var(--text3);font-size:11px">Status</th>'
      +'<th style="text-align:center;padding:9px 12px;color:var(--text3);font-size:11px">Sévérité</th>'
      +'<th style="text-align:left;padding:9px 12px;color:var(--text3);font-size:11px">Échantillon</th>'
      +'<th style="text-align:right;padding:9px 12px;color:var(--text3);font-size:11px">Dernière</th>'
      +'</tr></thead><tbody>';
    topEndpoints.forEach(function(ep){
      var sevColor = ep.worst_severity==='critical' ? '#ef5350' : (ep.worst_severity==='error'?'#ff9800':'#ffd54f');
      var statusColor = (ep.last_status>=500) ? '#ef5350' : ((ep.last_status>=400)?'#ff9800':'var(--text3)');
      var msgShort = (ep.sample_msg||'').length>80 ? ep.sample_msg.slice(0,80)+'…' : (ep.sample_msg||'—');
      var lastShort = ep.last_seen ? new Date(ep.last_seen).toLocaleString('fr-FR',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}) : '—';
      h+='<tr style="border-top:1px solid var(--border)">'
        +'<td style="padding:8px 12px;color:var(--text2);font-family:monospace;font-size:11px;max-width:280px;overflow:hidden;text-overflow:ellipsis" title="'+_esc(ep.http_path||'')+'">'+_esc(ep.http_path||'—')+'</td>'
        +'<td style="text-align:center;padding:8px 12px;color:'+sevColor+';font-weight:800">'+_esc(ep.nb_errors)+'</td>'
        +'<td style="text-align:center;padding:8px 12px;color:'+statusColor+';font-weight:700">'+_esc(ep.last_status||'—')+'</td>'
        +'<td style="text-align:center;padding:8px 12px"><span style="padding:2px 8px;border-radius:5px;background:'+sevColor+'22;color:'+sevColor+';font-size:10px;font-weight:800">'+_esc(ep.worst_severity||'?')+'</span></td>'
        +'<td style="padding:8px 12px;color:var(--text2);font-family:monospace;font-size:11px;max-width:350px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="'+_esc(ep.sample_msg||'')+'">'+_esc(msgShort)+'</td>'
        +'<td style="text-align:right;padding:8px 12px;color:var(--text3);font-size:11px;white-space:nowrap">'+_esc(lastShort)+'</td>'
        +'</tr>';
    });
    h+='</tbody></table></div>';
    h+='<div style="font-size:11px;color:var(--text3);margin-top:8px;font-style:italic">Endpoints (HTTP path) ayant généré le plus d\'erreurs sur 24h. Permet de cibler la fonction edge qui plante le plus.</div></div>';
  }

  // === FIX 2026-05-17 nuit : Anomalies business (silence = bug) ===
  anomalies = anomalies || [];
  if(anomalies.length > 0){
    h+='<div style="margin-bottom:24px;padding:18px;border-radius:12px;background:rgba(255,152,0,.08);border:1px solid rgba(255,152,0,.3)">';
    h+='<h2 style="font-size:16px;margin:0 0 12px;color:#ff9800">📉 Anomalies business détectées ('+anomalies.length+')</h2>';
    h+='<div style="font-size:11px;color:var(--text3);margin-bottom:12px;font-style:italic">Le silence aussi est un bug : on compare l\'activité du jour à la moyenne 14j.</div>';
    anomalies.forEach(function(a){
      var ratio = a.ratio != null ? Math.round(a.ratio * 100) + '%' : '—';
      h+='<div style="padding:10px 12px;background:var(--bg2);border-left:3px solid #ff9800;border-radius:8px;margin-bottom:8px">';
      h+='<div style="font-weight:700;color:#ff9800;font-size:13px">'+_esc(a.anomaly_kind||'')+' — '+_esc(a.salon_nom||'')+'</div>';
      h+='<div style="font-size:12px;color:var(--text2);margin-top:4px">'+_esc(a.message||'')+'</div>';
      h+='<div style="font-size:11px;color:var(--text3);margin-top:4px">Attendu : '+_esc(a.expected_today||0)+' • Réel : <strong style="color:#ff9800">'+_esc(a.actual_today||0)+'</strong> • Ratio : '+ratio+'</div>';
      h+='</div>';
    });
    h+='</div>';
  }

  // === FIX 2026-05-17 nuit : Quotas / coûts ===
  quotas = quotas || [];
  if(quotas.length > 0){
    h+='<div style="margin-bottom:24px;padding:18px;border-radius:12px;background:rgba(255,213,79,.05);border:1px solid rgba(255,213,79,.25)">';
    h+='<h2 style="font-size:16px;margin:0 0 12px;color:#ffd54f">💾 Quotas & ressources surveillées ('+quotas.length+')</h2>';
    quotas.forEach(function(q){
      var sevColor = q.severity==='critical' ? '#ef5350' : (q.severity==='error'?'#ff9800':'#ffd54f');
      h+='<div style="padding:10px 12px;background:var(--bg2);border-left:3px solid '+sevColor+';border-radius:8px;margin-bottom:8px">';
      h+='<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">';
      h+='<div style="font-weight:700;color:'+sevColor+';font-size:13px">'+_esc(q.resource||'')+'</div>';
      if(q.usage_pct != null) h+='<div style="font-size:14px;font-weight:800;color:'+sevColor+'">'+_esc(q.usage_pct)+'%</div>';
      h+='</div>';
      h+='<div style="font-size:12px;color:var(--text2);margin-top:4px">'+_esc(q.message||'')+'</div>';
      if(q.usage_label || q.threshold_label) h+='<div style="font-size:11px;color:var(--text3);margin-top:4px">'+_esc(q.usage_label||'')+(q.threshold_label?' / '+_esc(q.threshold_label):'')+'</div>';
      h+='</div>';
    });
    h+='</div>';
  }

  // === FIX 2026-05-17 nuit : Vue groupée par signature (24h) ===
  // Évite que 100 occurrences du même bug polluent le panel.
  grouped = grouped || [];
  var curHours = window._lxGroupHours || 24;
  var periodLabel = curHours <= 24 ? '24h' : (curHours <= 168 ? '7 jours' : '30 jours');
  function periodBtn(h, label, active){
    return '<button data-lx-click="lxSetGroupedPeriod('+saNum(h)+')" style="padding:4px 10px;margin-left:4px;border-radius:6px;border:1px solid '+(active?'var(--gold)':'var(--border)')+';background:'+(active?'var(--gold-bg)':'transparent')+';color:'+(active?'var(--gold)':'var(--text3)')+';font-size:11px;font-weight:'+(active?'700':'500')+';cursor:pointer">'+label+'</button>';
  }
  if(grouped.length > 0){
    h+='<div style="margin-bottom:24px"><h2 style="font-size:16px;margin:0 0 12px;color:var(--gold);display:flex;align-items:center;flex-wrap:wrap">🧩 Vue groupée — '+grouped.length+' signature'+(grouped.length>1?'s':'')+' uniques ('+periodLabel+')'
      +'<span style="margin-left:auto">'+periodBtn(24,'24h',curHours===24)+periodBtn(168,'7j',curHours===168)+periodBtn(720,'30j',curHours===720)+'</span></h2>';
    h+='<div style="background:var(--bg2);border:1px solid var(--border);border-radius:12px;overflow:hidden">';
    h+='<table style="width:100%;border-collapse:collapse;font-size:12px">';
    h+='<thead style="background:var(--bg3)"><tr>'
      +'<th style="text-align:left;padding:10px 12px;color:var(--text3);font-size:11px">SOURCE</th>'
      +'<th style="text-align:left;padding:10px 12px;color:var(--text3);font-size:11px">TYPE</th>'
      +'<th style="text-align:center;padding:10px 12px;color:var(--text3);font-size:11px">OCC.</th>'
      +'<th style="text-align:center;padding:10px 12px;color:var(--text3);font-size:11px">SALONS</th>'
      +'<th style="text-align:left;padding:10px 12px;color:var(--text3);font-size:11px">MESSAGE</th>'
      +'<th style="text-align:right;padding:10px 12px;color:var(--text3);font-size:11px">PREMIÈRE</th>'
      +'<th style="text-align:right;padding:10px 12px;color:var(--text3);font-size:11px">DERNIÈRE</th>'
      +'<th style="text-align:center;padding:10px 12px;color:var(--text3);font-size:11px">ACTION</th>'
      +'</tr></thead><tbody>';
    grouped.forEach(function(g){
      var sevColor = g.severity_max==='critical' ? '#ef5350' : (g.severity_max==='error'?'#ff9800':(g.severity_max==='warning'?'#ffd54f':'#9e9e9e'));
      var sevBg = g.severity_max==='critical' ? 'rgba(239,83,80,.1)' : (g.severity_max==='error'?'rgba(255,152,0,.1)':(g.severity_max==='warning'?'rgba(255,213,79,.1)':'rgba(158,158,158,.1)'));
      var srcLabel = g.source_type==='audit_log'?'JS app':(g.source_type==='server_errors'?'Serveur':'JS public');
      var msgShort = (g.msg||'').length>80 ? g.msg.slice(0,80)+'…' : (g.msg||'—');
      var firstShort = g.first_seen ? new Date(g.first_seen).toLocaleString('fr-FR',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}) : '—';
      var lastShort = g.last_seen ? new Date(g.last_seen).toLocaleString('fr-FR',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}) : '—';
      var sigEscaped = saJs(g.signature||''); // 2026-10-14 : barres obliques inverses, guillemets, < et retours ligne aussi
      // Badge réouverte (priorité visuelle max)
      var statusBadge = '';
      var rowBg = '';
      if(g.reopened){
        statusBadge = '<span style="display:inline-block;margin-left:6px;padding:2px 6px;border-radius:5px;background:rgba(239,83,80,.18);color:#ef5350;font-size:9px;font-weight:800;letter-spacing:.5px" title="Cette erreur avait été marquée résolue mais elle est réapparue. Le fix n\'a pas fonctionné.">⚠ RÉOUVERTE</span>';
        rowBg = 'background:rgba(239,83,80,.04);';
      }
      h+='<tr style="border-top:1px solid var(--border);cursor:pointer;'+rowBg+'" title="Cliquer pour voir le détail" data-lx-click="lxShowErrorDetail(\''+sigEscaped+'\')">'
        +'<td style="padding:8px 12px;color:var(--text3);font-size:11px">'+_esc(srcLabel)+'</td>'
        +'<td style="padding:8px 12px"><span style="padding:2px 8px;border-radius:6px;background:'+sevBg+';color:'+sevColor+';font-size:10px;font-weight:800">'+_esc(g.category||'')+'</span>'+statusBadge+'</td>'
        +'<td style="text-align:center;padding:8px 12px;color:'+sevColor+';font-weight:800">'+_esc(g.nb_occurrences)+'</td>'
        +'<td style="text-align:center;padding:8px 12px;color:var(--text3)">'+_esc(g.salons_count||0)+'</td>'
        +'<td style="padding:8px 12px;color:var(--text2);font-family:monospace;font-size:11px;max-width:400px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="'+_esc(g.msg||'')+'">'+_esc(msgShort)+'</td>'
        +'<td style="text-align:right;padding:8px 12px;color:var(--text3);font-size:11px;white-space:nowrap">'+_esc(firstShort)+'</td>'
        +'<td style="text-align:right;padding:8px 12px;color:var(--text3);font-size:11px;white-space:nowrap">'+_esc(lastShort)+'</td>'
        +'<td style="text-align:center;padding:8px 12px;white-space:nowrap" data-lx-click="event.stopPropagation()"><button data-lx-click="lxSnoozeSignature(\''+sigEscaped+'\', 7)" style="padding:4px 8px;background:transparent;border:1px solid var(--text3);color:var(--text3);border-radius:6px;font-size:10px;cursor:pointer" title="Ignorer cette erreur pendant 7 jours">🔕 7j</button></td>'
        +'</tr>';
    });
    h+='</tbody></table></div>';
    h+='<div style="font-size:11px;color:var(--text3);margin-top:8px;font-style:italic">Cliquer sur une ligne pour voir les occurrences détaillées (stack, salon, user agent…). Les erreurs résolues sont masquées sauf si elles réapparaissent (badge ⚠ RÉOUVERTE).</div></div>';
  }

  // === Détail des erreurs récentes ===
  if(recent.length > 0){
    h+='<h2 style="font-size:16px;margin:0 0 12px;color:var(--gold)">🔍 Détail des erreurs récentes ('+recent.length+' dernières)</h2>';
    h+='<div style="display:flex;flex-direction:column;gap:10px">';
    recent.slice(0, 30).forEach(function(r){
      // FIX 2026-05-15 : badge type d'erreur (JS_ERROR rouge / DB_ERROR orange / JS_CONSOLE_ERROR jaune)
      var typeColor = '#ef5350'; var typeLabel = 'JS'; var typeBg = 'rgba(239,83,80,.1)';
      if(r.action_type === 'DB_ERROR'){ typeColor='#ff9800'; typeLabel='DB'; typeBg='rgba(255,152,0,.1)'; }
      else if(r.action_type === 'JS_CONSOLE_ERROR'){ typeColor='#ffd54f'; typeLabel='CONSOLE'; typeBg='rgba(255,213,79,.1)'; }
      h+='<div style="background:var(--bg2);border:1px solid var(--border);border-left:3px solid '+typeColor+';border-radius:10px;padding:12px 14px">';
      h+='<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;font-size:11px;flex-wrap:wrap;gap:8px">';
      h+='<div><span style="display:inline-block;padding:2px 8px;border-radius:6px;background:'+typeBg+';color:'+typeColor+';font-size:10px;font-weight:800;letter-spacing:.5px;margin-right:8px">'+typeLabel+'</span><strong style="color:var(--text)">'+_esc(r.salon_nom)+'</strong> <span style="color:var(--text3);margin-left:6px">'+_esc(r.operator_name||'?')+'</span></div>';
      h+='<div style="color:var(--text3)">'+_esc(r.quand_paris||'')+'</div>';
      h+='</div>';
      h+='<div style="font-family:monospace;font-size:12px;color:#ef5350;margin-bottom:6px;word-break:break-word">'+_esc(r.msg||'')+'</div>';
      var meta='';
      if(r.file) meta+='<span style="color:var(--text3);margin-right:10px">📄 '+_esc((r.file||'').split('/').pop().split('?')[0])+(r.line?':'+_esc(r.line):'')+'</span>';
      if(r.url) meta+='<span style="color:var(--text3);margin-right:10px">🔗 '+_esc(r.url)+'</span>';
      if(r.user_agent){
        var uaShort = r.user_agent.indexOf('Android')>=0?'Android':r.user_agent.indexOf('iPhone')>=0?'iPhone':r.user_agent.indexOf('iPad')>=0?'iPad':r.user_agent.indexOf('Windows')>=0?'Windows':r.user_agent.indexOf('Macintosh')>=0?'Mac':'Autre';
        meta+='<span style="color:var(--text3)">📱 '+uaShort+'</span>';
      }
      if(meta) h+='<div style="font-size:11px;margin-top:4px">'+meta+'</div>';
      if(r.stack){
        h+='<details style="margin-top:8px"><summary style="cursor:pointer;font-size:11px;color:var(--text3)">Stack trace</summary>';
        h+='<pre style="margin:8px 0 0;padding:10px;background:var(--bg);border-radius:6px;font-size:10px;color:var(--text2);overflow-x:auto;white-space:pre-wrap;word-break:break-all">'+_esc(r.stack)+'</pre>';
        h+='</details>';
      }
      h+='</div>';
    });
    h+='</div>';
  } else {
    if(summary.length===0){
      h+='<div style="text-align:center;padding:60px 20px;color:var(--text3)">'
        +'<div style="font-size:48px;margin-bottom:12px">🎉</div>'
        +'<div style="font-weight:700;font-size:15px;color:var(--text2)">Pas une seule erreur JavaScript détectée sur 7 jours</div>'
        +'<div style="font-size:12px;margin-top:6px">Le hook window.onerror est actif sur chaque tablette de salon.</div>'
        +'</div>';
    }
  }
  // === Section "Pages publiques anonymes" — index, tarifs, pro, inscription, etc. ===
  if(publicErrs && publicErrs.length > 0){
    h+='<div style="margin:30px 0 12px;display:flex;align-items:center;gap:10px"><h2 style="font-size:16px;margin:0;color:var(--gold)">🌐 Erreurs sur pages publiques</h2><span style="font-size:11px;color:var(--text3)">'+publicErrs.length+' erreur(s)</span></div>';
    h+='<div style="background:var(--bg2);border:1px solid var(--border);border-radius:12px;overflow:hidden">';
    h+='<table style="width:100%;border-collapse:collapse;font-size:12px">';
    h+='<thead style="background:var(--bg3)"><tr>'
      +'<th style="text-align:left;padding:9px 12px;color:var(--text3);font-size:11px">Source</th>'
      +'<th style="text-align:left;padding:9px 12px;color:var(--text3);font-size:11px">Type</th>'
      +'<th style="text-align:left;padding:9px 12px;color:var(--text3);font-size:11px">Message</th>'
      +'<th style="text-align:left;padding:9px 12px;color:var(--text3);font-size:11px">Page</th>'
      +'<th style="text-align:right;padding:9px 12px;color:var(--text3);font-size:11px">Quand</th>'
      +'</tr></thead><tbody>';
    var sourceColors = {
      index:'#3b82f6', tarifs:'#a855f7', pro:'#ec4899', inscription:'#10b981',
      compte:'#f59e0b', bons_cadeaux:'#ef4444', recherche:'#06b6d4', site_salon:'#c8a84e', other:'#71717a'
    };
    for(var pi=0; pi<Math.min(publicErrs.length, 20); pi++){
      var pe = publicErrs[pi];
      var col = sourceColors[pe.source] || '#71717a';
      var ago = new Date(pe.reported_at).toLocaleString('fr-FR');
      var msg = saEsc(pe.message || ''); // 2026-10-14 : guillemets aussi (attribut title)
      h+='<tr style="border-top:1px solid var(--border)">'
        +'<td style="padding:8px 12px"><span style="display:inline-block;padding:3px 8px;border-radius:6px;font-size:10px;font-weight:700;background:'+col+'22;color:'+col+';text-transform:uppercase">'+saEsc(pe.source)+'</span></td>'
        +'<td style="padding:8px 12px;color:var(--text3);font-size:11px">'+saEsc(pe.type)+'</td>'
        +'<td style="padding:8px 12px;color:#ef5350;max-width:340px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="'+msg+'">'+msg+'</td>'
        +'<td style="padding:8px 12px;color:var(--text3);font-size:11px;max-width:160px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">'+saEsc(pe.page||'')+(pe.salon_slug ? ' <span style="color:var(--gold)">['+saEsc(pe.salon_slug)+']</span>' : '')+'</td>'
        +'<td style="padding:8px 12px;color:var(--text3);font-size:11px;text-align:right;white-space:nowrap">'+ago+'</td>'
        +'</tr>';
    }
    h+='</tbody></table></div>';
    h+='<div style="font-size:11px;color:var(--text3);margin-top:8px;font-style:italic">Erreurs capturées sur les pages publiques sans contexte salon (homepage, tarifs, inscription, etc.). Le hook lx-monitoring.js est actif sur toutes les pages HTML publiques.</div>';
  } else if(echecs['pages publiques']){ h+=_nonLu('Pages publiques');
  } else {
    h+='<div style="margin-top:24px;padding:16px;background:rgba(76,175,80,.08);border:1px solid rgba(76,175,80,.25);border-radius:12px;font-size:13px;color:#66bb6a"><strong>🌐 Pages publiques</strong> · Aucune erreur récente sur index, tarifs, pro, inscription, compte, bons cadeaux, recherche.</div>';
  }
  // === Section "Erreurs serveur" — Worker Cloudflare, Edge functions Supabase, Cron ===
  if(serverErrs && serverErrs.length > 0){
    var nbCritical = serverErrs.filter(function(s){return s.severity==='critical';}).length;
    h+='<div style="margin:30px 0 12px;display:flex;align-items:center;gap:10px">'
      +'<h2 style="font-size:16px;margin:0;color:'+(nbCritical>0?'#ef5350':'var(--gold)')+'">⚙️ Erreurs serveur</h2>'
      +'<span style="font-size:11px;color:var(--text3)">'+serverErrs.length+' erreur(s)'+(nbCritical>0?' · '+nbCritical+' critique(s)':'')+'</span>'
      +'</div>';
    h+='<div style="background:var(--bg2);border:1px solid var(--border);border-radius:12px;overflow:hidden">';
    h+='<table style="width:100%;border-collapse:collapse;font-size:12px">';
    h+='<thead style="background:var(--bg3)"><tr>'
      +'<th style="text-align:left;padding:9px 12px;color:var(--text3);font-size:11px">Sévérité</th>'
      +'<th style="text-align:left;padding:9px 12px;color:var(--text3);font-size:11px">Source</th>'
      +'<th style="text-align:left;padding:9px 12px;color:var(--text3);font-size:11px">Message</th>'
      +'<th style="text-align:left;padding:9px 12px;color:var(--text3);font-size:11px">Path</th>'
      +'<th style="text-align:right;padding:9px 12px;color:var(--text3);font-size:11px">Quand</th>'
      +'</tr></thead><tbody>';
    var sevColors = { critical:'#ef5350', error:'#ff9800', warning:'#fbc02d' };
    for(var si=0; si<Math.min(serverErrs.length, 20); si++){
      var se = serverErrs[si];
      var sevCol = sevColors[se.severity] || '#9e9e9e';
      var ago = new Date(se.reported_at).toLocaleString('fr-FR');
      var msg = saEsc(se.message || ''); // 2026-10-14 : guillemets aussi (attribut title)
      h+='<tr style="border-top:1px solid var(--border)">'
        +'<td style="padding:8px 12px"><span style="display:inline-block;padding:3px 8px;border-radius:6px;font-size:10px;font-weight:800;background:'+sevCol+'22;color:'+sevCol+';text-transform:uppercase">'+saEsc(se.severity)+'</span></td>'
        +'<td style="padding:8px 12px;color:var(--text3);font-size:11px;font-family:monospace">'+saEsc(se.source)+'</td>'
        +'<td style="padding:8px 12px;color:#ef5350;max-width:340px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="'+msg+'">'+msg+'</td>'
        +'<td style="padding:8px 12px;color:var(--text3);font-size:11px;max-width:160px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">'+saEsc(se.http_path||'')+(se.http_status?' <span style="color:#ef5350">'+saEsc(se.http_status)+'</span>':'')+'</td>'
        +'<td style="padding:8px 12px;color:var(--text3);font-size:11px;text-align:right;white-space:nowrap">'+ago+'</td>'
        +'</tr>';
    }
    h+='</tbody></table></div>';
    h+='<div style="font-size:11px;color:var(--text3);margin-top:8px;font-style:italic">Worker Cloudflare, edge functions Supabase et jobs cron. Les criticals déclenchent une alerte mail automatique.</div>';
  } else if(echecs['erreurs du serveur']){ h+=_nonLu('Serveur');
  } else {
    h+='<div style="margin-top:24px;padding:16px;background:rgba(76,175,80,.08);border:1px solid rgba(76,175,80,.25);border-radius:12px;font-size:13px;color:#66bb6a"><strong>⚙️ Serveur</strong> · Aucune erreur récente sur le worker Cloudflare, les edge functions Supabase ou les jobs cron.</div>';
  }
  // === FIX 2026-05-17 nuit : Slow queries Postgres (pg_stat_statements) ===
  slowQueries = slowQueries || [];
  if(slowQueries.length > 0){
    h+='<div style="margin-top:24px"><h2 style="font-size:16px;margin:0 0 12px;color:var(--gold)">🐌 Slow queries Postgres ('+slowQueries.length+', moyenne ≥ 200ms)</h2>';
    h+='<div style="background:var(--bg2);border:1px solid var(--border);border-radius:12px;overflow:hidden">';
    h+='<table style="width:100%;border-collapse:collapse;font-size:11px">';
    h+='<thead style="background:var(--bg3)"><tr>'
      +'<th style="text-align:left;padding:8px 12px;color:var(--text3);font-size:11px">REQUÊTE</th>'
      +'<th style="text-align:center;padding:8px 12px;color:var(--text3);font-size:11px">CALLS</th>'
      +'<th style="text-align:right;padding:8px 12px;color:var(--text3);font-size:11px">MOY (ms)</th>'
      +'<th style="text-align:right;padding:8px 12px;color:var(--text3);font-size:11px">MAX (ms)</th>'
      +'<th style="text-align:right;padding:8px 12px;color:var(--text3);font-size:11px">TOTAL (ms)</th>'
      +'<th style="text-align:right;padding:8px 12px;color:var(--text3);font-size:11px">% DB</th>'
      +'</tr></thead><tbody>';
    slowQueries.forEach(function(q){
      var meanColor = q.mean_ms > 1000 ? '#ef5350' : (q.mean_ms > 500 ? '#ff9800' : '#ffd54f');
      var pctColor = q.pct_total > 20 ? '#ef5350' : (q.pct_total > 10 ? '#ff9800' : 'var(--text3)');
      var qShort = (q.query_short||'').length > 100 ? q.query_short.slice(0,100)+'…' : (q.query_short||'');
      h+='<tr style="border-top:1px solid var(--border)" title="'+_esc(q.query_short||'')+'">'
        +'<td style="padding:8px 12px;color:var(--text2);font-family:monospace;max-width:500px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">'+_esc(qShort)+'</td>'
        +'<td style="text-align:center;padding:8px 12px;color:var(--text2)">'+_esc(q.calls||0)+'</td>'
        +'<td style="text-align:right;padding:8px 12px;color:'+meanColor+';font-weight:700">'+_esc(q.mean_ms||0)+'</td>'
        +'<td style="text-align:right;padding:8px 12px;color:var(--text3)">'+_esc(q.max_ms||0)+'</td>'
        +'<td style="text-align:right;padding:8px 12px;color:var(--text3)">'+_esc(q.total_ms||0)+'</td>'
        +'<td style="text-align:right;padding:8px 12px;color:'+pctColor+';font-weight:700">'+_esc(q.pct_total||0)+'%</td>'
        +'</tr>';
    });
    h+='</tbody></table></div>';
    h+='<div style="font-size:11px;color:var(--text3);margin-top:8px;font-style:italic">Via pg_stat_statements. Cron quotidien alerte si une requête > 1s en moyenne. % DB = part du temps DB cumulé.</div></div>';
  }

  // === Section Cron health (FIX 2026-05-16 nuit : visibilité 100% sur les jobs planifiés) ===
  cronHealth = cronHealth || [];
  if(cronHealth.length > 0){
    var anyFail = cronHealth.some(function(c){ return Number(c.ko_7j||0) > 0; });
    h+='<div style="margin-top:24px"><h2 style="font-size:16px;margin:0 0 12px;color:'+(anyFail?'#ff9800':'var(--gold)')+'">⏱️ Cron jobs (7j) '
      +'<span style="font-size:11px;color:var(--text3);font-weight:400">'+cronHealth.length+' job'+(cronHealth.length>1?'s':'')+'</span></h2>';
    h+='<div style="background:var(--bg2);border:1px solid var(--border);border-radius:12px;overflow:hidden"><table style="width:100%;border-collapse:collapse;font-size:12px">';
    h+='<thead style="background:var(--bg3)"><tr>'
      +'<th style="text-align:left;padding:8px 12px;color:var(--text3);font-size:11px">Job</th>'
      +'<th style="text-align:left;padding:8px 12px;color:var(--text3);font-size:11px">Schedule</th>'
      +'<th style="text-align:center;padding:8px 12px;color:var(--text3);font-size:11px">OK 7j</th>'
      +'<th style="text-align:center;padding:8px 12px;color:var(--text3);font-size:11px">KO 7j</th>'
      +'<th style="text-align:right;padding:8px 12px;color:var(--text3);font-size:11px">Dernier succès</th>'
      +'<th style="text-align:right;padding:8px 12px;color:var(--text3);font-size:11px">Dernier échec</th>'
      +'</tr></thead><tbody>';
    cronHealth.forEach(function(c){
      var ko = Number(c.ko_7j||0);
      var ok = Number(c.ok_7j||0);
      h+='<tr style="border-top:1px solid var(--border)">'
        +'<td style="padding:8px 12px;font-weight:600;color:var(--text)">'+_esc(c.jobname||'')+'</td>'
        +'<td style="padding:8px 12px;color:var(--text3);font-family:monospace;font-size:11px">'+_esc(c.schedule||'')+'</td>'
        +'<td style="text-align:center;padding:8px 12px;color:'+(ok>0?'#66bb6a':'var(--text3)')+';font-weight:'+(ok>0?'700':'500')+'">'+ok+'</td>'
        +'<td style="text-align:center;padding:8px 12px;color:'+(ko>0?'#ef5350':'var(--text3)')+';font-weight:'+(ko>0?'800':'500')+'">'+ko+'</td>'
        +'<td style="text-align:right;padding:8px 12px;color:var(--text3);font-size:11px;white-space:nowrap">'+(c.dernier_succes?new Date(c.dernier_succes).toLocaleString('fr-FR',{timeZone:'Europe/Paris'}):'—')+'</td>'
        +'<td style="text-align:right;padding:8px 12px;color:'+(c.dernier_echec?'#ef5350':'var(--text3)')+';font-size:11px;white-space:nowrap" title="'+_esc(c.dernier_msg_echec||'')+'">'+(c.dernier_echec?new Date(c.dernier_echec).toLocaleString('fr-FR',{timeZone:'Europe/Paris'}):'—')+'</td>'
        +'</tr>';
    });
    h+='</tbody></table></div>';
    h+='<div style="font-size:11px;color:var(--text3);margin-top:8px;font-style:italic">Tout échec cron est automatiquement reporté dans Server errors via trigger.</div></div>';
  }
  h+='<div style="text-align:center;color:var(--text3);font-size:11px;margin-top:24px">Actualisé toutes les 60 secondes quand la page est affichée — dernière mise à jour : '+new Date().toLocaleTimeString('fr-FR')+'</div>';
  return h;
}
function _kpi(label, value, color, icon){
  return '<div style="background:var(--bg2);border:1px solid var(--border);border-radius:12px;padding:14px 16px;display:flex;align-items:center;gap:12px">'
    + '<div style="font-size:28px">'+icon+'</div>'
    + '<div style="flex:1"><div style="font-size:11px;color:var(--text3);text-transform:uppercase;letter-spacing:.5px;margin-bottom:2px">'+label+'</div>'
    + '<div style="font-weight:800;font-size:24px;color:'+color+'">'+value+'</div></div>'
    + '</div>';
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
  h+='<div class="kpi"><div class="kpi-label">Total clients</div><div class="kpi-value" style="color:var(--blue)">'+totalC+'</div><div class="kpi-sub">Tous établissements confondus</div></div>';
  h+='<div class="kpi"><div class="kpi-label">Total collaborateurs</div><div class="kpi-value" style="color:var(--gold)">'+totalCollabs+'</div></div>';
  h+='<div class="kpi"><div class="kpi-label">Essentiel payants</div><div class="kpi-value" style="color:var(--green)">'+(byPlan.essential||0)+'</div><div class="kpi-sub">abonnement Stripe en cours</div></div>';
  h+='<div class="kpi"><div class="kpi-label">Pro payants</div><div class="kpi-value" style="color:var(--purple)">'+(byPlan.pro||0)+'</div><div class="kpi-sub">offerts : '+nOff+' · comptes de test : '+nTest+'</div></div>';
  h+='</div>';
  h+='<div class="card"><h3>📊 Répartition par métier</h3>';
  Object.keys(byMetier).forEach(function(k){
    var pct=Math.round((byMetier[k]/Math.max(1,SALONS.filter(function(x){return !x.fermeLe;}).length))*100);
    h+='<div style="margin:10px 0"><div style="display:flex;justify-content:space-between;font-size:13px;margin-bottom:4px"><span>'+saEsc(k)+'</span><span style="color:var(--gold);font-family:var(--mono)">'+saEsc(byMetier[k])+' ('+saEsc(pct)+'%)</span></div><div style="height:8px;background:var(--bg3);border-radius:4px;overflow:hidden"><div style="height:100%;width:'+pct+'%;background:var(--gold)"></div></div></div>';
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
  return h+'<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:12px"><div style="font-size:12px;color:var(--text3)">Part des établissements inscrits chaque mois qui payaient ensuite (12 derniers mois d’inscription)</div><button class="tb-btn" data-lx-click="lxAnaCacheClear()" style="font-size:11px;padding:6px 12px">🔄 Actualiser</button></div><div id="lxCohortes">'+lxCohortesHtml(lxAnaCacheGet('cohorts'))+'</div>';
}
async function lxCohortesCharger(){
  if(!document.getElementById('lxCohortes')||lxAnaCacheGet('cohorts')) return;
  var o; try{ var r=await _sb.rpc('admin_cohortes'); o=r.error?{err:r.error.message}:{lignes:r.data||[]}; }catch(e){ o={err:String(e&&e.message||e)}; }
  if(!o.err) lxAnaCacheSet('cohorts',o);
  var z=document.getElementById('lxCohortes'); if(z) z.innerHTML=lxCohortesHtml(o);
}
function lxCohortesHtml(o){
  if(!o) return '<div class="card" style="color:var(--text3)">Chargement…</div>';
  if(o.err) return '<div class="card" style="border-left:4px solid var(--orange)"><b>Lecture impossible</b> : '+saEsc(o.err)+' <button class="tb-btn" data-lx-click="lxAnaCacheClear()">Réessayer</button></div>';
  var rows=o.lignes; if(!rows.length) return '<div class="card" style="text-align:center;padding:40px;color:var(--text3)">Aucune inscription à analyser.</div>';
  function heat(p){if(p>=70)return 'background:rgba(212,175,55,.45);color:var(--gold)';if(p>=40)return 'background:rgba(212,175,55,.25)';if(p>=15)return 'background:rgba(212,175,55,.12)';return 'background:var(--bg3);color:var(--text3)';}
  var th=function(t,a){ return '<th style="text-align:'+a+';padding:10px 8px;color:var(--text3);font-weight:600">'+t+'</th>'; };
  var h='<div class="card" style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:13px"><thead><tr style="border-bottom:1px solid var(--border)">'+th('Mois','left')+th('Inscrits','right')+th('1 mois','center')+th('3 mois','center')+th('6 mois','center')+'</tr></thead><tbody>';
  var T={n:0,m1:[0,0],m3:[0,0],m6:[0,0]};
  rows.forEach(function(r){
    var n=Number(r.inscrits)||0; T.n+=n;
    h+='<tr style="border-bottom:1px solid var(--border)"><td style="padding:10px 8px;font-weight:600">'+saEsc(new Date(r.mois+'-15T12:00:00Z').toLocaleDateString('fr-FR',{month:'short',year:'numeric'}))+'</td><td style="text-align:right;padding:10px 8px;font-family:var(--mono);color:var(--gold)">'+n+'</td>';
    ['m1','m3','m6'].forEach(function(k){
      if(r[k]===null||r[k]===undefined||!n){ h+='<td style="text-align:center;padding:8px;color:var(--text3)">—</td>'; return; }
      T[k][0]+=Number(r[k]); T[k][1]+=n; var p=Math.round(Number(r[k])*100/n);
      h+='<td style="text-align:center;padding:8px"><div title="'+saEsc(r[k])+' sur '+n+'" style="display:inline-block;padding:6px 12px;border-radius:6px;font-family:var(--mono);font-size:12px;white-space:nowrap;'+heat(p)+'">'+p+' %</div></td>';
    });
    h+='</tr>';
  });
  h+='<tr style="border-top:2px solid var(--gold);background:var(--bg3)"><td style="padding:12px 8px;font-weight:800;color:var(--gold)">TOTAL</td><td style="text-align:right;padding:12px 8px;font-family:var(--mono);font-weight:800;color:var(--gold)">'+T.n+'</td>'+['m1','m3','m6'].map(function(k){ return '<td style="text-align:center;padding:12px 8px;font-family:var(--mono);font-weight:800;color:var(--gold)">'+(T[k][1]?Math.round(T[k][0]*100/T[k][1])+' %':'—')+'</td>'; }).join('')+'</tr></tbody></table></div>';
  return h+'<div style="font-size:11px;color:var(--text3);margin-top:8px;padding:0 4px">Compté sur les relevés faits le 1er de chaque mois : « 1 mois » = abonné payant à la fin du mois suivant l’inscription. « — » : période pas encore atteinte, ou mois sans relevé (avant mai 2026). Le total ne porte que sur les mois mesurés. Comptes de test exclus.</div>';
}

async function loadClotures(){
  // FIX 2026-07-13 : la table 'z_closures' N'EXISTE PAS (table fantome). L'appel echouait,
  // le catch retombait sur [] => la vue "Clotures Z" du panel etait TOUJOURS VIDE.
  // La vraie table est 'clotures' (date_cloture, num, total_ca, nb_tickets, hash...).
  // RLS : la policy salon_clotures_select autorise is_admin() => lecture cross-salons OK.
  // 2026-10-31 (lot A, F1) : filtres établissement / jour appliqués PAR LE SERVEUR, lecture par pages (« charger plus »),
  // total exact affiché : plus aucune troncature silencieuse. Lecture seule (aucune donnée de caisse modifiée).
  var lim=window._clotLimite||200;
  window._clotCle=(window._clotSalon||'')+'|'+(window._clotDate||'')+'|'+lim;
  try{
    var q=_sb.from('clotures')
      .select('id,salon_id,date_cloture,num,total_ca,total_ht,nb_tickets,nb_annulations,ecart_caisse,hash,timestamp_cloture,mode_caisse',{count:'exact'});
    if(window._clotSalon) q=q.eq('salon_id',window._clotSalon);
    if(window._clotDate) q=q.eq('date_cloture',window._clotDate);
    var r=await q.order('date_cloture',{ascending:false}).order('num',{ascending:false}).range(0,lim-1);
    if(r.error) throw r.error; window.Z_ERREUR=null;
    window.Z_CLOSURES=r.data||[]; window.Z_TOTAL=(r.count==null?window.Z_CLOSURES.length:r.count);
  }catch(e){ window.Z_CLOSURES=[]; window.Z_TOTAL=0; window.Z_ERREUR=(e&&e.message)||String(e); }
  // 28/12/2026 (lot 2, n° 56) : totaux de TOUTES les clôtures, calculés par la base (lecture seule) ; à défaut « — », jamais un total partiel
  window.Z_TOTAUX=null;
  if(!window.Z_ERREUR) try{ var t=await _sb.rpc('admin_clotures_totaux',{p_salon:window._clotSalon||null,p_jour:window._clotDate||null}); if(!t.error&&t.data&&Array.isArray(t.data.lignes)) window.Z_TOTAUX=t.data.lignes; else console.warn('[clôtures] totaux',t.error&&t.error.message); }catch(e){}
}
function lxClotRelire(){ window.Z_CLOSURES=null; render(); }
function rClotures(){
  var _cleZ=(window._clotSalon||'')+'|'+(window._clotDate||'')+'|'+(window._clotLimite||200);
  if(!window.Z_CLOSURES||window._clotCle!==_cleZ){loadClotures().then(function(){ if(window._currentTab==='qualite'&&window._currentSub==='clotures') render(); });return '<div style="padding:20px;color:var(--text3)">Chargement…</div>';}
  if(window.Z_ERREUR) return '<div class="topbar"><h1>Clôtures Z</h1></div>'+lxErreurLecture('clôtures','lxClotRelire()',window.Z_ERREUR);
  var zs=window.Z_CLOSURES;
  // 2026-10-31 : clôtures de TEST et RÉELLES séparées (lecture seule, colonne mode_caisse de la clôture)
  var _cm=window._clotMode||'reel';
  // mode_caisse vide (clôtures antérieures au champ) : déduit de l'établissement (caisse en test, Salon/Luxyra Démo)
  var _estTestZ=function(z){ if(z.mode_caisse) return z.mode_caisse==='test'; var sa=gSalon(z.salon_id); return !!(sa&&(sa.modeCaisse==='test'||/^\s*(salon|luxyra)\s+d[eé]mo/i.test(sa.nom||''))); };
  var TZ=window.Z_TOTAUX, somme=function(L,k){ return L.reduce(function(a,x){ return a+(Number(x[k])||0); },0); }, deMode=function(m){ return !TZ?null:TZ.filter(function(x){ return m==='all'||(m==='test')===!!x.test; }); };
  var TC=deMode(_cm), nTestZ=TZ?somme(deMode('test'),'nb'):'—', nReelZ=TZ?somme(deMode('reel'),'nb'):'—';
  if(_cm==='reel') zs=zs.filter(function(z){return !_estTestZ(z);}); else if(_cm==='test') zs=zs.filter(_estTestZ);
  // FIX 2026-07-13 : colonnes reelles de 'clotures' (date_cloture / total_ca), pas 'z_closures'.
  var h='<div class="topbar"><h1>Clôtures Z <span>'+(TC?somme(TC,'nb'):'—')+' clôture(s) '+({reel:'réelles',test:'de test',all:'au total'}[_cm])+' — '+zs.length+' affichée(s) ci-dessous</span></h1><div style="display:flex;gap:6px;flex-wrap:wrap">'
    +'<button class="tb-btn'+(_cm==='reel'?' primary':'')+'" data-lx-click="lxPoserRendre(\'_clotMode\',\'reel\')">Réelles ('+nReelZ+')</button>'
    +'<button class="tb-btn'+(_cm==='test'?' primary':'')+'" data-lx-click="lxPoserRendre(\'_clotMode\',\'test\')">Test ('+nTestZ+')</button>'
    +'<button class="tb-btn'+(_cm==='all'?' primary':'')+'" data-lx-click="lxPoserRendre(\'_clotMode\',\'all\')">Toutes</button>'
    +'<select data-lx-change="lxClotSalon(this.value)" style="padding:6px;border-radius:8px;background:var(--bg3);color:var(--text);border:1px solid var(--border)"><option value="">Tous les établissements</option>'+SALONS.map(function(x){return '<option value="'+x.id+'"'+(window._clotSalon===x.id?' selected':'')+'>'+saEsc(x.nom)+'</option>';}).join('')+'</select><button class="tb-btn'+(window._clotDate?' primary':'')+'" data-lx-click="lxClotJour()">'+(window._clotDate?'✓ Aujourd\'hui':'Aujourd\'hui seulement')+'</button><button class="tb-btn" data-lx-click="lxClotRelire()">⟳ Actualiser</button></div></div>';
  h+='<div class="kpi-row">';
  h+='<div class="kpi"><div class="kpi-label">Z aujourd\'hui</div><div class="kpi-value" style="color:var(--gold)">'+(TC?somme(TC,'jour'):'—')+'</div></div>';
  h+='<div class="kpi"><div class="kpi-label">Clôtures</div><div class="kpi-value" style="color:var(--blue)">'+(TC?somme(TC,'nb'):'—')+'</div></div>';
  h+='<div class="kpi"><div class="kpi-label">CA cumulé ('+({reel:'réel',test:'test',all:'réel + test'}[_cm])+')</div><div class="kpi-value" style="color:var(--gold)">'+(TC?fmtM(somme(TC,'ca')):'—')+'</div>'+(TC?'':'<div class="kpi-sub">total non calculé</div>')+'</div>';
  h+='<div class="kpi"><div class="kpi-label">\u00c9carts de caisse</div><div class="kpi-value" style="color:'+(!TC?'var(--text2)':somme(TC,'ecarts')?'var(--red)':'var(--green)')+'">'+(TC?somme(TC,'ecarts'):'—')+'</div></div>';
  h+='</div>';
  if(!zs.length){
    h+='<div class="card" style="padding:20px;color:var(--text3);font-size:13px">Aucune cl\u00f4ture Z trouv\u00e9e.</div>';
    return h;
  }
  // Synthèse par établissement
  var parE={}; (TC||[]).forEach(function(z){ var k=z.salon_id; var o=parE[k]||(parE[k]={n:0,ca:0,der:null,ec:0}); o.n+=Number(z.nb)||0; o.ca+=Number(z.ca)||0; if(!o.der||String(z.derniere)>String(o.der)) o.der=z.derniere; o.ec+=Number(z.ecarts)||0; });
  if(TC) h+='<div class="card"><h3>🏠 Par établissement</h3><div style="overflow-x:auto"><table><tr><th>Établissement</th><th>Clôtures</th><th>CA TTC</th><th>Dernière</th><th>Écarts</th></tr>';
  Object.keys(parE).sort(function(a,b){return parE[b].ca-parE[a].ca;}).forEach(function(k){ var o=parE[k], sa=gSalon(k);
    h+='<tr style="cursor:pointer" data-lx-click="lxPoserRendre(\'_clotSalon\',\''+saJs(k)+'\')"><td>'+saEsc(sa?sa.nom:'?')+'</td><td>'+o.n+'</td><td style="font-family:var(--mono);color:var(--gold)">'+fmtM(o.ca)+'</td><td>'+fmtD(o.der)+'</td><td style="color:'+(o.ec?'var(--red)':'var(--text3)')+'">'+(o.ec||'—')+'</td></tr>'; });
  if(TC) h+='</table></div></div>';
  h+='<div class="table-wrap"><div style="overflow-x:auto"><table><tr><th>Date</th><th>N\u00b0</th><th>Établissement</th><th>Caisse</th><th>CA TTC</th><th>Dont HT</th><th>Tickets</th><th>Annul.</th><th>\u00c9cart caisse</th><th>Hash</th></tr><tbody>';
  zs.forEach(function(z){
    var sa=gSalon(z.salon_id);
    var ec=Number(z.ecart_caisse||0);
    h+='<tr><td>'+fmtD(z.date_cloture)+'</td>'
      +'<td style="font-family:var(--mono)">#'+saEsc(z.num||'?')+'</td>'
      +'<td>'+saEsc(sa?sa.nom:'?')+'</td>'
      +'<td>'+(_estTestZ(z)?'<span class="badge" style="background:rgba(255,152,0,.12);color:var(--orange)">test</span>':'<span class="badge badge-green">réelle</span>')+(z.mode_caisse?'':'<div style="font-size:9px;color:var(--text3)">déduit</div>')+'</td>'
      +'<td style="font-family:var(--mono);color:var(--gold)">'+fmtM(z.total_ca||0)+'</td>'
      +'<td style="font-family:var(--mono);color:var(--text3)">'+fmtM(z.total_ht||0)+'</td>'
      +'<td>'+saEsc(z.nb_tickets||0)+'</td>'
      +'<td>'+saEsc(z.nb_annulations||0)+'</td>'
      +'<td style="font-family:var(--mono);color:'+(ec!==0?'var(--red)':'var(--text3)')+'">'+(ec!==0?fmtM(ec):'\u2014')+'</td>'
      +'<td style="font-family:var(--mono);font-size:10px;color:var(--text3)">'+String(z.hash||'').slice(0,12)+'\u2026</td></tr>';
  });
  h+='</tbody></table></div></div>';
  if(window.Z_CLOSURES.length<(window.Z_TOTAL||0)) h+='<div style="text-align:center;margin:12px 0"><button class="tb-btn" data-lx-click="lxClotPlus()">Charger plus ('+(window.Z_TOTAL-window.Z_CLOSURES.length)+' restante(s))</button></div>';
  return h;
}

// Paramètres / Légal & Système
function rLegalPage(){
  var h='<div class="topbar"><h1>Légal <span>Documents & conformité</span></h1></div>';
  h+='<div class="card"><h3>📜 Documents légaux publiés</h3>';
  h+='<div style="font-size:12px;color:var(--text3);margin-bottom:10px">Pages réellement en ligne. L\'édition se fait dans le code source (fichiers .html), pas depuis ce panel.</div>';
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
    h+='<div style="display:flex;justify-content:space-between;align-items:center;padding:10px;background:var(--bg3);border-radius:8px"><span style="font-size:13px">'+saEsc(d.nom)+'</span><a href="'+d.url+'" target="_blank" rel="noopener" class="tb-btn" style="text-decoration:none">Voir la page ↗</a></div>';
  });
  h+='</div></div>';
  // Conformité : ne plus afficher de coches vertes codées en dur. Renvoyer vers la page vérifiée.
  h+='<div class="card" style="margin-top:16px"><h3>⚖️ Conformité</h3>';
  h+='<div style="font-size:13px;color:var(--text2);line-height:1.8">L\'état de conformité <strong>NF525 et RGPD</strong> n\'est pas affiché ici en statique : il est calculé en temps réel (triggers d\'inaltérabilité, archivage, RLS…) sur la page dédiée.</div>';
  h+='<button class="tb-btn" style="margin-top:12px" data-lx-click="nav(\'qualite\',\'nf525\')">🛡️ État NF525 vérifié →</button> <button class="tb-btn" style="margin-top:12px" data-lx-click="nav(\'qualite\',\'rgpd\')">🇪🇺 RGPD & purges →</button>';
  h+='<div style="font-size:11px;color:var(--text3);margin-top:12px;line-height:1.6">Rappel : Luxyra fonctionne avec une <strong>attestation individuelle de l’éditeur</strong>, prévue à l’article 286, I, 3° bis du Code général des impôts. Aucune certification par un organisme n’a été demandée.</div>';
  h+='</div>';
  return h;
}
function rSystemPage(){
  var h='<div class="topbar"><h1>Système <span>État services</span> <button data-lx-click="loadSystemHealth()" style="margin-left:12px;padding:6px 14px;border-radius:8px;border:1px solid var(--gold);background:var(--gold-bg);color:var(--gold);font-weight:700;cursor:pointer;font-size:12px">⟳ Rafraîchir</button></h1></div>';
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
      supabase_db: { name:'Supabase DB', sub: (SUPABASE_URL||'').replace('https://','').slice(0,30) },
      stripe_api: { name:'Stripe API', sub: 'Paiements (mode ' + _stripeMode + ')' },
      brevo_api: { name:'Brevo API', sub:'API joignable (envois non vérifiés en temps réel)' },
      cloudflare_worker: { name:'Cloudflare Worker', sub:'Routeur HTTP luxyra.fr (/health)' }
    };

    function statusBadge(st){
      if(st === 'ok') return { color:'var(--green)', icon:'✓', label:'OK' };
      if(st === 'stale') return { color:'#ffd54f', icon:'⏱', label:'Périmé' };
      if(st === 'down') return { color:'var(--red)', icon:'✕', label:'EN PANNE' };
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
        else lastCheckTxt = 'vérifié il y a '+Math.floor(diffSec/86400)+' j';
      }
      html += '<div class="kpi"><div class="kpi-label">'+lbl.name+'</div>';
      html += '<div class="kpi-value" style="color:'+b.color+';font-size:18px">'+b.icon+' '+b.label+'</div>';
      html += '<div class="kpi-sub">'+lbl.sub+(lastCheckTxt?'<br><span style="font-size:10px;color:var(--text3)">'+lastCheckTxt+'</span>':'')+'</div></div>';
    });
    // Realtime chat (frontend uniquement)
    var chatOn = !!window.CHAT_SUB;
    html += '<div class="kpi"><div class="kpi-label">Realtime chat</div>';
    html += '<div class="kpi-value" style="color:'+(chatOn?'var(--green)':'var(--text3)')+';font-size:18px">'+(chatOn?'✓ Actif':'○ Inactif')+'</div>';
    html += '<div class="kpi-sub">WebSocket Supabase</div></div>';
    html += '</div>';

    html += '<div style="margin-top:14px;padding:10px 14px;background:rgba(212,168,67,.06);border:1px solid rgba(212,168,67,.2);border-radius:8px;font-size:12px;color:var(--text3)">';
    html += 'État vérifié automatiquement toutes les 30 minutes. ';
    html += 'Cliquer <strong>⟳ Rafraîchir</strong> pour relire l\'état actuel.';
    html += '</div>';

    box.innerHTML = html;
  } catch(e){
    box.innerHTML = '<div style="padding:20px;background:rgba(239,83,80,.08);border:1px solid rgba(239,83,80,.25);border-radius:10px;color:var(--red)">❌ Erreur chargement : '+saEsc(e.message||e)+'</div>';
  }
}

// ===== ÉTABLISSEMENTS =====
// ============================================================
// GESTION PRO DES SALONS (2026-10-09) : filtres, tri, export, suivi commercial, actions groupées
// ============================================================
window._AF = window._AF || asFiltresVides();
window._ASEL = window._ASEL || {};
window._SUIVI = window._SUIVI || {};
var ETAPES = {nouveau:"🆕 Nouveau",essai:"🧪 En essai",a_relancer:"📞 À relancer",client:"✅ Client",fidele:"⭐ Fidèle",a_risque:"⚠️ À risque",perdu:"❌ Perdu"};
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
function asMajBarre(){ var n=asSelection().length, b=document.getElementById("asBarre"); if(!b) return; b.style.display=n?"flex":"none"; var c=document.getElementById("asNb"); if(c) c.textContent=n; }
function asSet(k,v){ window._AF[k]=v; asRafraichir(); }
function asRafraichir(){ var tb=document.getElementById("sTbody"); var L=asFiltrer(); if(tb) tb.innerHTML=asLignes(L); var c=document.getElementById("asCompte"); if(c) c.textContent=L.length+" / "+SALONS.filter(function(x){return !x.fermeLe;}).length; asMajBarre(); }
function asSelect(k,opts){ var v=window._AF[k]; return '<select data-lx-change="asSet(\''+saJs(k)+'\',this.value)" style="padding:6px 8px;border-radius:8px;border:1px solid var(--border);background:var(--bg3);color:var(--text);font-size:12px">'+opts.map(function(o){return '<option value="'+saEsc(o[0])+'"'+(String(v)===String(o[0])?' selected':'')+'>'+saEsc(o[1])+'</option>';}).join("")+'</select>'; }
function rSalons(){
  setTimeout(function(){ asChargerSuivi().then(asRafraichir); lxLoadSalonHealth(); asChargerDemarrage().then(asRafraichir); },30);
  var h='<div class="topbar"><h1>Établissements <span id="asCompte">'+SALONS.filter(function(x){return !x.fermeLe;}).length+'</span></h1><div style="display:flex;gap:6px"><button class="tb-btn" data-lx-click="asExport(false)">⬇️ Export CSV</button><button class="tb-btn primary" data-lx-click="addModal()">✉️ Envoyer un lien d’inscription</button></div></div>';
  h+=lxListeErreur("salons","liste des établissements"+(SALONS.length?" (dernière liste lue affichée ci-dessous)":""));
  h+='<div class="search-box"><span>🔍</span><input id="sSearch" value="'+saEsc(window._AF.q)+'" placeholder="Nom, ville, email, SIRET, gérant, téléphone…" data-lx-input="lxAsRech(this.value)"></div>';
  // 2026-10-31 (I9) : filtres repliés sur téléphone (ouverts sur ordinateur), avec le nombre de filtres actifs
  var _af=window._AF||{}, _nbF=["statut","forfait","etape","metier"].filter(function(k){return _af[k]&&_af[k]!=="all";}).length+["etiquette","essai","inactif","rappel"].filter(function(k){return !!_af[k];}).length;
  h+='<details class="lx-filtres"'+((window.innerWidth>=900||window._asFiltresOuverts)?' open':'')+' data-lx-toggle="lxAsFiltres(this.open)"><summary>⚙️ Filtres et tri'+(_nbF?' <span class="badge badge-gold" style="margin-left:6px">'+_nbF+' actif(s)</span>':'')+'</summary>';
  h+='<div style="display:flex;gap:6px;flex-wrap:wrap;margin:10px 0">';
  h+=asSelect("statut",[["all","Tous statuts"],["active","Actifs"],["trial","Essai"],["past_due","Impayés"],["suspended","Suspendus"],["cancelled","Résiliés"],["ferme","🔒 Fermés"],["pending","⏳ Non vérifiés"],["risk","⚠️ Inactifs ≥ 7 j"]]);
  h+=asSelect("forfait",[["all","Tous forfaits"],["essential","Essentiel"],["pro","Pro"],["offert","🎁 Offerts"],["test","🧪 Comptes de test"]]);
  h+=asSelect("etape",[["all","Toutes étapes"]].concat(Object.keys(ETAPES).map(function(k){return [k,ETAPES[k]];})));
  h+=asSelect("etiquette",[["","Toutes étiquettes"]].concat(asToutesEtiquettes().map(function(e){return [e,"🏷 "+e];})));
  h+=asSelect("metier",[["all","Tous métiers"],["coiffure","Coiffure"],["barbier","Barbier"],["esthetique","Esthétique"],["ongles","Ongles"],["regard","Cils & sourcils"],["maquillage","Maquillage"],["tatouage","Tatouage & piercing"],["spa","Spa & massages"],["bien_etre","Bien-être"]]);
  h+=asSelect("essai",[["","Fin d'essai : tous"],["3","Essai finit ≤ 3 j"],["7","Essai finit ≤ 7 j"]]);
  h+=asSelect("inactif",[["","Activité : tous"],["7","Sans ticket ≥ 7 j"],["30","Sans ticket ≥ 30 j"]]);
  h+=asSelect("rappel",[["","Rappels : tous"],["1","Avec rappel"]]);
  h+=asSelect("tri",[["created_desc","Tri : plus récents"],["created_asc","Plus anciens"],["nom","Nom A→Z"],["ca","CA 30 j"],["essai","Fin d'essai proche"],["rappel","Prochain rappel"],["sante","Santé (plus faible d'abord)"]]);
  h+='</div></details>';
  h+='<div id="asBarre" style="display:none;gap:6px;flex-wrap:wrap;align-items:center;padding:10px;border:1px solid var(--gold);border-radius:10px;margin-bottom:10px;background:rgba(200,168,78,.06)"><b><span id="asNb">0</span> sélectionné(s)</b>';
  h+='<button class="dp-btn" data-lx-click="asGroupe(\'email\')">✉️ Email</button><button class="dp-btn" data-lx-click="asGroupe(\'sms\')">📱 Ajouter des SMS</button><button class="dp-btn" data-lx-click="asGroupe(\'essai\')">⏰ Prolonger l\'essai</button><button class="dp-btn" data-lx-click="asGroupe(\'etape\')">🧭 Étape</button><button class="dp-btn" data-lx-click="asGroupe(\'etiquette\')">🏷 Étiquette</button><button class="dp-btn" data-lx-click="asExport(true)">⬇️ Exporter</button><button class="dp-btn" data-lx-click="lxAsSelVider()">✕ Vider</button></div>';
  h+='<div class="table-wrap"><div style="overflow-x:auto"><table class="lx-cartes"><tr><th><input type="checkbox" data-lx-change="asSelTout(this.checked)"></th><th>Établissement</th><th>Forfait</th><th>Statut</th><th>Étape</th><th>Santé</th><th>Clients</th><th>Démarrage</th><th>Créé le</th><th>Activité</th><th>Rappel</th><th></th></tr><tbody id="sTbody">'+asLignes(asFiltrer())+'</tbody></table></div></div>';
  return h;
}
function asLignes(L){
  var mI={coiffure:"✂️",barbier:"💈",esthetique:"💆",ongles:"💅",regard:"👁️",maquillage:"💄",tatouage:"🖋️",spa:"🌿",bien_etre:"🧘"}, h="";
  L.forEach(function(s){
    var su=asSuivi(s.id), j=asJoursEssai(s);
    h+='<tr><td><input type="checkbox" '+(window._ASEL[s.id]?'checked':'')+' data-lx-change="asSel(\''+saJs(s.id)+'\',this.checked)"></td>';
    h+='<td style="cursor:pointer" data-lx-click="openD(\''+saJs(s.id)+'\')"><div class="td-salon"><div class="td-avatar" style="background:'+s.color+'">'+saAvatar(s)+'</div><div><div class="td-name">'+saEsc(s.nom)+(s.siretAlerte?' <span title="'+saEsc(s.siretAlerte)+'" style="color:var(--orange);font-size:12px">⚠️ SIRET</span>':'')+'</div><div class="td-city">'+(mI[s.metier]||"✂️")+' '+saEsc(s.ville)+' · '+saModeCourt(s)+((su.etiquettes||[]).length?' · '+su.etiquettes.map(function(e){return '<span class="badge" style="font-size:9px">'+saEsc(e)+'</span>';}).join(" "):'')+'</div></div></div></td>';
    h+='<td>'+planB(s.plan)+(lxEstOffert(s)?' <span class="badge badge-gold" style="font-size:9px">🎁 Offert</span>':(lxEstTest(s)?' <span class="badge" style="font-size:9px;background:var(--bg3);color:var(--text3)">🧪 Test</span>':''))+'</td>';
    h+='<td>'+statusB(s.fermeLe?"ferme":s.status)+(j!==null?'<div style="font-size:10px;color:'+(j<=3?'var(--red)':'var(--text3)')+'">'+(j>0?j+' j restants':'essai fini')+'</div>':'')+'</td>';
    h+='<td style="font-size:11px">'+saEsc(ETAPES[su.etape]||su.etape)+'</td><td>'+asScoreBadge(s.id)+'</td><td>'+((_salonHealthOf(s.id)||{}).clients!=null?_salonHealthOf(s.id).clients:s.clients)+'</td><td style="font-size:12px">'+(function(){var d=asDemarrageScore(s.id);return d==null?'…':'<span style="color:'+(d>=6?'var(--green)':d>=3?'var(--orange)':'var(--red)')+'">'+d+'/7</span>';})()+'</td><td style="font-size:12px;color:var(--text3)">'+fmtD(s.created)+'</td>'+_salonActivityCell(s);
    h+='<td style="font-size:11px">'+(su.rappel_le?'<span style="color:'+(su.rappel_le<=lxJourParis()?'var(--red)':'var(--text2)')+'">📞 '+fmtD(su.rappel_le)+'</span>':'—')+'</td>';
    h+='<td><div class="td-actions"><button class="td-btn" data-lx-click="openD(\''+saJs(s.id)+'\')" title="Fiche">👁</button><button class="td-btn" data-lx-click="lxOuvrirLien(\'mailto:'+saJs(s.email)+'\')" title="Email">✉️</button>'+(s.tel?'<button class="td-btn" data-lx-click="lxOuvrirLien(\'tel:'+saJs(s.tel)+'\')" title="Appeler">📞</button>':'')+'</div></td></tr>';
  });
  return h||'<tr><td colspan="12" style="text-align:center;padding:40px;color:var(--text3)">Aucun établissement</td></tr>';
}
function asExport(selection){
  var L=selection?asSelection():asFiltrer();
  var cols=["Nom","Ville","CP","Adresse","Email","Téléphone","SIRET","Forme","Gérant","Forfait","Offert","Statut","Fin essai","Étape","Étiquettes","Rappel","Clients","Collaborateurs","Tickets 30 j","CA 30 j","Dernier ticket","Crédits SMS","Créé le"];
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
function saMailLuxyra(sujet, texte){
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
    +'<div style="padding:16px 26px 22px;font-size:11px;color:#8a8a8a;border-top:1px solid #eee;margin-top:18px;line-height:1.5">Luxyra — Alexandre JENSEN, entrepreneur individuel — SIRET 910 928 464 00023<br>29 rue de l\'Abbé Alexandre Pax, 57200 Sarreguemines — <a href="mailto:contact@luxyra.fr" style="color:#b8922e">contact@luxyra.fr</a> — <a href="https://luxyra.fr" style="color:#b8922e">luxyra.fr</a></div>'
    +'</div></div>';
}
// version texte du même e-mail (messageries sans mise en forme)
function saMailTexte(texte){
  var L=String(texte==null?"":texte).replace(/\r/g,"").split("\n");
  while(L.length&&!L[L.length-1].trim()) L.pop();
  if(L.length&&/^alexandre\.?$/i.test(L[L.length-1].trim())) L.pop();
  return L.map(function(l){ var t=l.trim(); return t.replace(/^[@!]\s+/,"").replace(/^\[([^\]]{1,80})\]\((https:\/\/[^\s()<>"']{1,300})\)$/,"$1 : $2").replace(/\*\*([^*]+)\*\*/g,"$1"); }).join("\n")+"\n\nAlexandre\nFondateur de Luxyra";
}
// aperçu de l'e-mail tel qu'il partira, puis « Envoyer » ou « Annuler » (Échap et clic sur le fond = Annuler)
function emApercuConfirmer(html, n){
  return new Promise(function(resolve){
    var f=document.createElement("div");
    f.style.cssText="position:fixed;inset:0;background:rgba(0,0,0,.72);z-index:10050;display:flex;align-items:center;justify-content:center;padding:14px";
    f.setAttribute("role","dialog"); f.setAttribute("aria-modal","true"); f.setAttribute("aria-label","Aperçu de l’e-mail");
    f.innerHTML='<div style="background:var(--bg2);border:1px solid var(--border);border-radius:14px;width:100%;max-width:680px;max-height:94vh;display:flex;flex-direction:column;overflow:hidden">'
      +'<div style="padding:14px 18px 10px"><b>Aperçu de l’e-mail</b><div style="font-size:12px;color:var(--text2);margin-top:2px">Tel qu’il sera reçu. {nom} et {prenom} sont remplacés par ceux du premier établissement de la sélection.</div></div>'
      +'<div data-r="vue" style="overflow:auto;flex:1;border-top:1px solid var(--border);border-bottom:1px solid var(--border)"></div>'
      +'<div style="display:flex;gap:10px;padding:12px 18px"><button type="button" data-r="non" class="dp-btn" style="flex:1;min-height:44px">Annuler</button><button type="button" data-r="oui" class="tb-btn primary" style="flex:2;min-height:44px">Envoyer à '+n+' établissement(s)</button></div></div>';
    f.querySelector('[data-r="vue"]').innerHTML=html;
    var finir=function(v){ document.removeEventListener("keydown",touche,true); f.remove(); resolve(v); };
    var touche=function(e){ if(e.key==="Escape"){ e.preventDefault(); e.stopPropagation(); finir(false); } };
    f.addEventListener("click",function(e){ if(e.target===f) finir(false); });
    f.querySelector('[data-r="non"]').addEventListener("click",function(){ finir(false); });
    f.querySelector('[data-r="oui"]').addEventListener("click",function(){ finir(true); });
    f.querySelectorAll('[data-r="vue"] a').forEach(function(a){ a.addEventListener("click",function(e){ e.preventDefault(); }); }); // l'aperçu ne navigue pas
    document.addEventListener("keydown",touche,true);
    document.body.appendChild(f); f.querySelector('[data-r="non"]').focus();
  });
}
// 26/12/2026 (revue, n° 9) : un envoi, avec nouvel essai quand le serveur demande d'attendre (20 envois par minute et par adresse).
// Seul un refus « trop de requêtes » est réessayé : après une coupure, l'e-mail a pu partir, on ne le renvoie pas.
async function emEnvoyerUn(charge){
  for(var k=0;;k++){
    var r; try{ r=await fetch("/api/email/custom",{method:"POST",headers:{"Content-Type":"application/json","Authorization":"Bearer "+(await lxAdminJeton())},body:JSON.stringify(charge)}); }catch(e){ return {ok:false,raison:"réponse non reçue, à vérifier"}; }
    var j=await r.json().catch(function(){return null;});
    if(r.ok&&j&&j.success===true) return {ok:true}; // 27/12/2026 (M2) : le serveur répond 200 avec success:false quand l'envoi est refusé
    if(r.status!==429||k>=4) return {ok:false,raison:String((j&&j.error)||(r.ok?"envoi non confirmé par le serveur, à vérifier":"erreur "+r.status)).slice(0,120)};
    await new Promise(function(f){ setTimeout(f,21000); });
  }
}
// 28/12/2026 (lot 2, n° 30) : avancement visible, un seul traitement groupé à la fois, arrêt possible, compte rendu et journal même partiels
window._GRP=null; // {titre, fait, total, arret}
function asGroupeAvance(fait){
  var G=window._GRP, el=document.getElementById("lxGrp"); if(!G){ if(el) el.remove(); return; } G.fait=fait;
  if(!el){ el=document.createElement("div"); el.id="lxGrp"; el.setAttribute("role","status"); el.style.cssText="position:fixed;left:50%;transform:translateX(-50%);bottom:16px;z-index:10040;width:min(440px,calc(100vw - 24px));box-sizing:border-box;background:var(--bg2);border:1px solid var(--gold);border-radius:12px;padding:14px 16px;box-shadow:0 8px 30px rgba(0,0,0,.5)"; document.body.appendChild(el); }
  var pc=Math.round(fait*100/Math.max(1,G.total));
  el.innerHTML='<div style="display:flex;justify-content:space-between;gap:10px;align-items:center"><b style="font-size:14px">'+saEsc(G.titre)+' : '+saNum(fait)+' sur '+saNum(G.total)+'</b><button type="button" class="tb-btn" data-lx-click="asGroupeArreter()"'+(G.arret?' disabled':'')+'>'+(G.arret?'Arrêt en cours…':'Arrêter')+'</button></div><div role="progressbar" aria-label="'+saEsc(G.titre)+'" aria-valuemin="0" aria-valuemax="'+saNum(G.total)+'" aria-valuenow="'+saNum(fait)+'" style="height:8px;border-radius:5px;background:var(--bg4);overflow:hidden;margin:8px 0 6px"><i style="display:block;height:100%;width:'+pc+'%;background:var(--gold)"></i></div><div style="font-size:12px;color:var(--text2)">Gardez cette page ouverte jusqu’à la fin.</div>';
}
function asGroupeArreter(){ if(window._GRP){ window._GRP.arret=true; asGroupeAvance(window._GRP.fait); } }
window.addEventListener("beforeunload",function(e){ if(window._GRP){ e.preventDefault(); e.returnValue=""; } });
async function asGroupeBilan(n,ko){ if(ko.length) (await lxAlert((n-ko.length)+" sur "+n+" enregistrés.\n\nNon enregistrés : "+ko.slice(0,30).join(", ")+(ko.length>30?"…":""),{titre:"Suivi enregistré en partie"})); }
async function asGroupe(action){
  if(window._GRP){ (await lxAlert("Un traitement est déjà en cours ("+window._GRP.titre+"). Attendez la fin ou arrêtez-le.",{titre:"Déjà en cours"})); return; }
  try{ return await _asGroupe(action); } finally{ window._GRP=null; asGroupeAvance(0); }
}
async function _asGroupe(action){
  var L=asSelection(); if(!L.length) return;
  if(action==="email"){
    var mod=await emChoisirModele(); if(mod===false) return;
    var sujet=(await lxSaisie("Objet de l'email ("+L.length+" établissement(s)) :",mod?mod.sujet:"")); if(!sujet) return;
    var corps=mod?((await lxConfirm("Envoyer le modèle « "+mod.nom+" » tel quel ?\n\n"+mod.corps.slice(0,400)))?mod.corps:null):(await lxSaisie("Message ({nom} = nom de l’établissement, {prenom} = prénom du gérant).\nMise en forme, une par ligne : « - » liste · « ! » encadré · « @ » pastille sous le titre · [Texte du bouton](https://…) · **gras**.\nLa signature « Alexandre, fondateur de Luxyra » est ajoutée automatiquement.","",{multiligne:true,titre:"Message"})); if(!corps) return;
    var _ex=L[0]||{}, _txEx=corps.replace(/\{nom\}/g,_ex.nom||"").replace(/\{prenom\}/g,_ex.gerantPrenom||"");
    if(!(await emApercuConfirmer(saMailLuxyra(sujet,_txEx), L.length))) return;
    var ok=0, ko=0, koN=[], okN=[], okI=[], koI=[];
    window._GRP={titre:"Envoi des e-mails",fait:0,total:L.length}; asGroupeAvance(0);
    // trace dès le départ : si la page est fermée en cours d'envoi, la liste des destinataires prévus reste au journal (n° 30 et 70)
    await lxJournal("EMAIL_GROUPE_DEBUT",{cible:"salons:"+L.length,details:{sujet:sujet},apres:{destinataires:L.map(function(x){return x.id;})}});
    for(var i=0;i<L.length&&!window._GRP.arret;i++){ var s=L[i]; asGroupeAvance(i); if(!s.email){ko++;koI.push(s.id);koN.push((s.nom||s.id)+" (pas d'e-mail)");continue;}
      var txt=corps.replace(/\{nom\}/g,s.nom).replace(/\{prenom\}/g,s.gerantPrenom||"");
      var env=await emEnvoyerUn({to:s.email,toName:s.nom,salonName:"Luxyra",salonEmail:"support@luxyra.fr",subject:sujet,htmlContent:saMailLuxyra(sujet,txt),textContent:saMailTexte(txt)});
      if(env.ok){ ok++; okI.push(s.id); okN.push(s.nom||s.id); } else { ko++; koI.push(s.id); koN.push((s.nom||s.id)+" ("+env.raison+")"); }
      // 26/12/2026 (revue, n° 10) : l'historique ne dit « e-mail » que si l'envoi a été accepté
      try{ await _sb.from("admin_notes_salons").insert({salon_id:s.id,type:env.ok?"email":"autre",note:(env.ok?"Email groupé : ":"E-mail NON envoyé ("+env.raison+") : ")+sujet,auteur:"admin"}); }catch(e){}
      if(i<L.length-1&&!window._GRP.arret) await new Promise(function(r){setTimeout(r,3200);}); // 19 envois par minute au plus
    }
    var nonT=L.slice(ok+ko); window._GRP=null; asGroupeAvance(0); // arrêté avant la fin
    await lxJournal("EMAIL_GROUPE",{cible:"salons:"+L.length,details:{sujet:sujet,envoyes:ok,echecs:ko,arretes:nonT.length,salons:okN.slice(0,50),non_envoyes:koN.slice(0,30)},apres:{envoyes:okI,non_envoyes:koI.concat(nonT.map(function(x){return x.id;}))}}); // 27/12/2026 (M2) : « salons » = réellement envoyés
    (await lxAlert("✉️ "+ok+" envoyé(s)"+(ko?", "+ko+" échec(s)\n\n❌ "+koN.slice(0,30).join(", "):"")+(nonT.length?"\n\nEnvoi arrêté : "+nonT.length+" établissement(s) non traité(s) : "+nonT.slice(0,30).map(function(x){return x.nom||x.id;}).join(", ")+(nonT.length>30?"…":"")+".":""))); return;
  }
  if(action==="sms"){
    var n=await lxChoix("Combien de SMS ajouter à chacun des "+L.length+" établissement(s) ?",[[20,"20 SMS"],[50,"50 SMS"],[100,"100 SMS"],[250,"250 SMS"],[500,"500 SMS"]],{titre:"Offrir des SMS"}); if(!(n>0&&n<=5000)) return;
    var motif=(await lxSaisie("Motif (gardé dans l'historique) :","Geste commercial")); if(motif===null) return;
    // 31/10 (lot D) : les échecs ne sont plus passés sous silence
    window._GRP={titre:"Ajout des SMS",fait:0,total:L.length}; asGroupeAvance(0);
    var okS=0, koS=[]; for(var k=0;k<L.length&&!window._GRP.arret;k++){ asGroupeAvance(k); var _v=null; try{ _v=await smsMouvement(L[k].id,n,motif,true); }catch(_e){ _v=null; } if(_v===null||_v===undefined||_v===false) koS.push(L[k].nom||L[k].id); else okS++; }
    var nonS=L.slice(okS+koS.length); window._GRP=null; asGroupeAvance(0);
    (await lxAlert("📱 +"+n+" SMS ajoutés à "+okS+" établissement(s)"+(koS.length?"\n\n❌ Non ajoutés ("+koS.length+") : "+koS.slice(0,30).join(", ")+(koS.length>30?"…":""):"")+(nonS.length?"\n\nArrêté avant la fin, rien ajouté à : "+nonS.slice(0,30).map(function(x){return x.nom||x.id;}).join(", ")+(nonS.length>30?"…":""):""))); if(typeof loadData==="function") loadData(); return;
  }
  if(action==="essai"){
    var jours=await lxChoix("Prolonger l'essai de combien de jours ? (établissements en essai uniquement)",[[3,"3 jours"],[7,"7 jours"],[14,"14 jours"],[30,"30 jours"]],{titre:"Prolonger l’essai"}); if(!(jours>0&&jours<=90)) return;
    var nb=0, koE=[], horsEssai=0; for(var m=0;m<L.length;m++){ var x=L[m]; if(x.status!=="trial"){ horsEssai++; continue; } var d=new Date(Math.max(Date.now(), new Date(x.trialEnd||Date.now()).getTime())); d.setDate(d.getDate()+jours);
      var _rg=await _sb.rpc("admin_salon_maj",{p_id:x.id,p_patch:{trial_end:d.toISOString()},p_action:"TRIAL_EXTEND",p_details:"+"+jours+" j (action groupée)"}); if(_rg.error||!_rg.data){ koE.push((x.nom||x.id)+(_rg.error?" ("+String(_rg.error.message||"").slice(0,60)+")":"")); continue; } nb++;
      try{ await _sb.from("admin_notes_salons").insert({salon_id:x.id,type:"autre",note:"Essai prolongé de "+jours+" j (jusqu'au "+d.toLocaleDateString("fr-FR")+")",auteur:"admin"}); }catch(e){} }
    (await lxAlert("⏰ Essai prolongé pour "+nb+" établissement(s)"+(horsEssai?"\n("+horsEssai+" hors essai, ignoré(s))":"")+(koE.length?"\n\n❌ Échec ("+koE.length+") : "+koE.slice(0,20).join(" ; "):""))); if(typeof loadData==="function") loadData(); return;
  }
  if(action==="etape"){
    var e=await lxChoix("Nouvelle étape pour "+L.length+" établissement(s) :",Object.keys(ETAPES).map(function(k){return [k,ETAPES[k]];}),{titre:"Étape de suivi"}); if(!e) return;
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
  var h=asBlocDemarrage(s)+'<div class="dp-section"><div class="dp-label">🧭 Suivi commercial</div>';
  h+='<div class="dp-field"><span class="k">Étape</span><span class="v"><select data-lx-change="lxSuiviEtape(\''+saJs(s.id)+'\',this.value)" style="padding:4px 8px;border-radius:6px;background:var(--bg3);color:var(--text);border:1px solid var(--border)">'+Object.keys(ETAPES).map(function(k){return '<option value="'+k+'"'+(su.etape===k?' selected':'')+'>'+ETAPES[k]+'</option>';}).join("")+'</select></span></div>';
  h+='<div class="dp-field"><span class="k">Étiquettes</span><span class="v">'+(su.etiquettes||[]).map(function(e){return '<span class="badge" style="cursor:pointer" title="Retirer" data-lx-click="asRetirerEtiquette(\''+saJs(s.id)+'\','+(su.etiquettes||[]).indexOf(e)+')">'+saEsc(e)+' ✕</span>';}).join(" ")+' <button class="dp-btn" style="font-size:10px;padding:2px 8px" data-lx-click="asAjouterEtiquette(\''+saJs(s.id)+'\')">+ Ajouter</button></span></div>';
  h+='<div class="dp-field"><span class="k">Rappel</span><span class="v"><input type="date" id="asRappel-'+s.id+'" value="'+saEsc(su.rappel_le||"")+'" style="padding:4px;border-radius:6px;background:var(--bg3);color:var(--text);border:1px solid var(--border)"></span></div>';
  h+='<input id="asRappelNote-'+s.id+'" value="'+saEsc(su.rappel_note||"")+'" placeholder="Objet du rappel (ex. rappeler pour passer au Pro)" style="width:100%;padding:6px;border-radius:6px;background:var(--bg3);color:var(--text);border:1px solid var(--border);font-size:12px">';
  h+='<div style="display:flex;gap:6px;margin-top:6px"><button class="dp-btn" data-lx-click="asSauverRappel(\''+saJs(s.id)+'\')">💾 Enregistrer le rappel</button>'+(su.rappel_le?'<button class="dp-btn" data-lx-click="lxSuiviRappelEffacer(\''+saJs(s.id)+'\')">✓ Rappel fait</button>':'')+'</div>';
  h+='<div style="font-size:11px;color:var(--text3);margin-top:4px">Le jour du rappel, une notification arrive sur le téléphone admin (9 h).</div></div>';
  h+='<div class="dp-section"><div class="dp-label">🗒 Historique des échanges</div>';
  h+='<div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:6px"><select id="asNoteType-'+s.id+'" style="padding:4px;border-radius:6px;background:var(--bg3);color:var(--text);border:1px solid var(--border)"><option value="note">📝 Note</option><option value="appel">📞 Appel</option><option value="email">✉️ Email</option><option value="rdv">🤝 Rendez-vous</option></select><input id="asNote-'+s.id+'" placeholder="Ce qui a été dit / fait…" style="flex:1 1 160px;min-width:0;padding:6px;border-radius:6px;background:var(--bg3);color:var(--text);border:1px solid var(--border);font-size:12px"><button class="dp-btn" data-lx-click="asAjouterNote(\''+saJs(s.id)+'\')">Ajouter</button></div>';
  h+='<div id="asNotes-'+s.id+'" style="font-size:12px;color:var(--text2)">Chargement…</div></div>';
  setTimeout(function(){ asChargerNotes(s.id); },20);
  return h;
}
async function asChargerNotes(id){
  var el=document.getElementById("asNotes-"+id); if(!el) return;
  var r=await _sb.from("admin_notes_salons").select("*").eq("salon_id",id).order("cree_le",{ascending:false}).limit(100);
  if(r.error){ el.innerHTML=lxErreurLecture("échanges notés","asChargerNotes('"+saJs(id)+"')",r.error); return; }
  var ic={note:"📝",appel:"📞",email:"✉️",rdv:"🤝",autre:"•"};
  el.innerHTML=(r.data||[]).length?(r.data||[]).map(function(n){return '<div style="padding:6px 0;border-top:1px solid var(--border)"><span style="color:var(--text3)">'+new Date(n.cree_le).toLocaleString("fr-FR",{day:"2-digit",month:"2-digit",year:"2-digit",hour:"2-digit",minute:"2-digit"})+'</span> '+(ic[n.type]||"•")+' '+saEsc(n.note)+'</div>';}).join(""):'<i>Aucun échange noté</i>';
}
async function asAjouterNote(id){
  var i=document.getElementById("asNote-"+id), t=document.getElementById("asNoteType-"+id); var v=(i&&i.value||"").trim(); if(!v) return;
  var r=await _sb.from("admin_notes_salons").insert({salon_id:id,type:t?t.value:"note",note:v,auteur:"admin"}); if(r.error){(await lxAlert("❌ "+r.error.message));return;}
  i.value=""; asChargerNotes(id);
}
async function asSauverRappel(id){
  var d=document.getElementById("asRappel-"+id).value||null, n=document.getElementById("asRappelNote-"+id).value||null;
  if(!(await asSauverSuivi(id,{rappel_le:d,rappel_note:n}))) return; (await lxAlert(d?"📞 Rappel enregistré pour le "+new Date(d).toLocaleDateString("fr-FR"):"Rappel retiré"));
}
async function asAjouterEtiquette(id){ var e=((await lxSaisie("Étiquette :",""))||"").trim(); if(!e) return; var arr=(asSuivi(id).etiquettes||[]).slice(); if(arr.indexOf(e)<0) arr.push(e); if(await asSauverSuivi(id,{etiquettes:arr})) openD(id); }
async function asRetirerEtiquette(id,e){ var _l=asSuivi(id).etiquettes||[]; if(typeof e==="number") e=_l[e]; var arr=_l.filter(function(x){return x!==e;}); if(await asSauverSuivi(id,{etiquettes:arr})) openD(id); }

// --- Fiche : onglet Activité & journal ---
function asOngletActivite(s){
  var hh=_salonHealthOf(s.id);
  var h='<div class="dp-section"><div class="dp-label">📈 Activité</div>';
  if(!hh){ setTimeout(function(){ lxLoadSalonHealth().then(function(){ if(_salonHealthOf(s.id) && window._curSalonId===s.id && window._asOngletCourant==="activite") openD(s.id); }); },10); h+='<div style="font-size:12px;color:var(--text2)">Chargement…</div>'; hh={}; }
  if(hh.score!=null) h+='<div class="dp-field"><span class="k">Score de santé</span><span class="v" style="font-size:16px">'+asScoreBadge(s.id)+' / 100</span></div><div style="font-size:11px;color:var(--text3);margin:-2px 0 6px">Activité récente (40) + volume de tickets (25) + tendance vs mois précédent (20) + RDV à venir (15). Alerte sur ton téléphone si chute de 25 points en 7 jours.</div>';
  [["Tickets mois précédent",(hh.tickets_prec_30d||0)],["Dernier ticket",hh.last_ticket?fmtD(hh.last_ticket):"jamais"],["Dernière clôture Z",hh.last_cloture?fmtD(hh.last_cloture):"—"],["CA ce mois",fmtM(hh.ca_mois||0)],["CA 30 jours",fmtM(hh.ca_30d||0)+" ("+(hh.tickets_30d||0)+" tickets)"],["CA total depuis l'inscription",fmtM(hh.ca_total||0)+" ("+(hh.tickets_total||0)+" tickets)"],["Clients",hh.clients!=null?hh.clients:s.clients],["Collaborateurs actifs",hh.collaborateurs!=null?hh.collaborateurs:s.collabs],["RDV à venir",hh.rdv_a_venir||0],["Réservations en ligne (30 j)",hh.rdv_en_ligne_30d||0],["Crédits SMS",s.smsCredits]].forEach(function(f){ h+='<div class="dp-field"><span class="k">'+f[0]+'</span><span class="v">'+f[1]+'</span></div>'; });
  h+='</div><div class="dp-section"><div class="dp-label">📜 Journal admin (actions sur cet établissement)</div><div id="asJournal-'+s.id+'" style="font-size:12px;color:var(--text2)">Chargement…</div></div>';
  setTimeout(function(){ asChargerJournal(s.id); },20);
  return h;
}
async function asChargerJournal(id){ var el=document.getElementById("asJournal-"+id); if(!el) return; var r=await _sb.from("admin_log").select("*").eq("salon_id",id).order("timestamp_action",{ascending:false}).limit(60);
    if(r.error){ el.innerHTML=lxErreurLecture("journal de cet établissement","asChargerJournal('"+saJs(id)+"')",r.error); return; }
    el.innerHTML=(r.data||[]).length?(r.data||[]).map(function(x){return '<div style="padding:5px 0;border-top:1px solid var(--border)"><span style="color:var(--text3)">'+new Date(x.timestamp_action).toLocaleString("fr-FR",{day:"2-digit",month:"2-digit",year:"2-digit",hour:"2-digit",minute:"2-digit"})+'</span> <b>'+saEsc(x.action)+'</b> '+saEsc(x.details||"")+'</div>';}).join(""):'<i>Aucune action enregistrée</i>'; }
function asOnglet(t){ document.querySelectorAll("#detailPanel .dpTab").forEach(function(d){ d.style.display=(d.getAttribute("data-t")===t)?"":"none"; }); document.querySelectorAll("#detailPanel .dpTabBtn").forEach(function(b){ b.classList.toggle("active",b.getAttribute("data-t")===t); }); window._asOngletCourant=t;
  var _d=document.querySelector('#detailPanel .dpTab[data-t="'+t+'"]'), _f={suivi:asOngletSuivi,activite:asOngletActivite,support:asOngletSupport}[t], _s=gSalon(window._curSalonId);
  if(_d&&_f&&_s&&!_d.firstChild) _d.innerHTML=_f(_s); }

// === Score de santé (2026-10-09) ===
function asScoreBadge(id){ var hh=_salonHealthOf(id); if(!hh||hh.score==null) return '…'; var v=hh.score, c=v>=70?'var(--green)':v>=40?'var(--orange)':'var(--red)'; var d=(hh.score_7j!=null)?v-hh.score_7j:null; return '<span style="font-weight:800;color:'+c+'">'+v+'</span>'+(d?'<span style="font-size:10px;color:'+(d>0?'var(--green)':'var(--red)')+'"> '+(d>0?'▲':'▼')+Math.abs(d)+'</span>':''); }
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
  if(!hh){ return '<td style="font-size:11px;color:var(--text3)">'+(live?'…':'—')+'</td>'; }
  var rk=_salonRisk(s);
  var col=rk.risk?'var(--red)':((rk.days!=null&&rk.days<=2)?'var(--green)':'var(--text2)');
  var main=hh.last_ticket?(rk.days===0?'aujourd\'hui':(rk.days===1?'hier':rk.days+'j')):'jamais';
  return '<td style="font-size:11px"><div style="color:'+col+';font-weight:'+(rk.risk?'700':'400')+'">'+(rk.risk?'⚠️ ':'')+main+'</div><div style="color:var(--text3);font-size:10px">'+(hh.tickets_30d||0)+' tk · '+fmtM(hh.ca_30d||0)+' /30j</div></td>';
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
  // 01/11 (audit B2) : ✕ toujours visible (téléphone) ; menu « Actions » sur une 2e ligne sous le nom
  var h='<div class="dp-sticky-header" style="position:sticky;top:0;z-index:10;background:var(--bg2);border-bottom:1px solid var(--border);padding:12px 16px;margin:-20px -20px 16px -20px">'
    +'<div style="display:flex;align-items:center;gap:10px"><div class="td-avatar" style="background:'+s.color+';flex-shrink:0">'+saAvatar(s)+'</div>'
    +'<div style="flex:1;min-width:0"><div style="font-weight:700;font-size:15px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">'+saEsc(s.nom)+'</div><div style="font-size:11px;color:var(--text3)">'+saEsc(s.ville||"")+'</div></div>'
    +'<button class="dp-expand lx-hide-mobile" data-lx-click="toggleDrawerFull()" title="Plein écran" id="dpExpandBtn">⛶</button>'
    +'<button data-lx-click="closeDetail()" style="flex-shrink:0;background:transparent;border:1px solid var(--border);color:var(--text);width:40px;height:40px;border-radius:10px;cursor:pointer;font-size:20px;display:flex;align-items:center;justify-content:center" title="Fermer" aria-label="Fermer la fiche">✕</button></div>'
    +'<div style="margin-top:8px">'+asMenuActions(s)+'</div></div>';
  h+='<div class="dp-stats"><div class="dp-stat"><div class="n" style="color:var(--blue)">'+((_salonHealthOf(s.id)||{}).clients!=null?_salonHealthOf(s.id).clients:s.clients)+'</div><div class="l">Clients</div></div><div class="dp-stat"><div class="n" style="color:var(--gold)">'+((_salonHealthOf(s.id)||{}).collaborateurs!=null?_salonHealthOf(s.id).collaborateurs:s.collabs)+'</div><div class="l">Collabs</div></div><div class="dp-stat"><div class="n">'+verifB(s.verif)+'</div><div class="l">Vérification</div></div></div>';
  // 27/12/2026 (M3) : prélèvement en pause, visible sur tous les onglets tant que la pause existe
  if(s.stripeSub&&!s.fermeLe){ h+='<div id="lxPrel-'+s.id+'"></div>'; setTimeout(function(){ lxPrelevementCharger(s.id); },20); }
  // 2026-10-09 : fiche à onglets
  var _ot=window._asOngletCourant||"identite";
  h+='<div style="display:flex;gap:4px;flex-wrap:wrap;margin:6px 0 12px">'+[["identite","🏢 Identité"],["abonnement","💳 Abonnement"],["suivi","🧭 Suivi"],["activite","📈 Activité"],["support","💬 Support"],["technique","⚙️ Technique & SMS"]].map(function(t){return '<button class="tf-btn dpTabBtn'+(_ot===t[0]?' active':'')+'" data-t="'+t[0]+'" data-lx-click="asOnglet(\''+saJs(t[0])+'\')">'+t[1]+'</button>';}).join("")+'</div>';
  h+='<div class="dpTab" data-t="identite"'+(_ot==="identite"?'':' style="display:none"')+'>';

  // VERIFICATION
  if(s.verif!=="verified"){
    h+='<div class="dp-section" style="background:var(--orange-bg);border-radius:10px;padding:12px"><div class="dp-label">V\u00e9rification requise</div>';
    h+='<div style="display:flex;gap:6px;margin-top:6px"><button class="dp-btn success" data-lx-click="verifSalon(&#39;'+s.id+'&#39;,&#39;verified&#39;)">\u2705 Valider</button><button class="dp-btn" data-lx-click="verifSalon(&#39;'+s.id+'&#39;,&#39;incomplete&#39;)">\ud83d\udcdd Incomplet</button><button class="dp-btn danger" data-lx-click="verifSalon(&#39;'+s.id+'&#39;,&#39;rejected&#39;)">\u274c Rejeter</button></div></div>';
  } else {
    h+='<div class="dp-section" style="background:rgba(45,154,94,.06);border-radius:10px;padding:12px"><div class="dp-label" style="color:var(--green)">\u2705 Documents v\u00e9rifi\u00e9s</div>';
    h+='<div style="display:flex;gap:6px;margin-top:6px"><button class="dp-btn" style="color:var(--orange)" data-lx-click="verifSalon(&#39;'+s.id+'&#39;,&#39;pending&#39;)">\u23f3 Annuler la v\u00e9rification</button><button class="dp-btn danger" data-lx-click="verifSalon(&#39;'+s.id+'&#39;,&#39;rejected&#39;)">\u274c Rejeter</button></div></div>';
  }

  // INFO LEGALES
  h+='<div class="dp-section"><div class="dp-label">🏢 Informations légales</div>';
  (function(){ var par=s.parrainId?gSalon(s.parrainId):null, fil=SALONS.filter(function(x){return x.parrainId===s.id;});
    h+='<div style="font-size:12px;color:var(--text2);margin-bottom:8px">🎁 Code parrainage : <b>'+saEsc(s.codeParr||"—")+'</b>'+(par?' · parrainé par <a href="#" data-lx-click="openD(\''+saJs(par.id)+'\');return false" style="color:var(--gold)">'+saEsc(par.nom)+'</a>':'')+(fil.length?' · a parrainé : '+fil.map(function(f){return '<a href="#" data-lx-click="openD(\''+saJs(f.id)+'\');return false" style="color:var(--gold)">'+saEsc(f.nom)+'</a>';}).join(", "):'')+'</div>'; })();
  if(s.siretAlerte) h+='<div style="background:rgba(255,152,0,.1);border:1px solid rgba(255,152,0,.4);border-radius:8px;padding:8px;font-size:12px;margin-bottom:8px">⚠️ '+saEsc(s.siretAlerte)+'</div>';
  if(!s.mediateur && !s.fermeLe) h+='<div style="background:rgba(255,152,0,.1);border:1px solid rgba(255,152,0,.4);border-radius:8px;padding:8px;font-size:12px;margin-bottom:8px">⚠️ Médiateur de la consommation non renseigné : obligatoire pour un établissement qui vend aux particuliers (affiché dans les mentions de sa page de réservation). À compléter par l’établissement dans Paramètres › Infos établissement.</div>';
  [["Gérant",s.gerantPrenom+" "+s.gerantNom],["Forme juridique",s.formeJur],["SIRET",s.siret],["SIREN",s.siren],["TVA Intra.",s.tva]].forEach(function(f){
    h+='<div class="dp-field"><span class="k">'+f[0]+'</span><span class="v">'+(f[1]&&f[1].trim()?saEsc(f[1]):'<span style="color:var(--text3);font-style:italic">—</span>')+'</span></div>';
  });
  h+='<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px"><button class="dp-btn" data-lx-click="editLegal(&#39;'+s.id+'&#39;)">✏️ Modifier infos légales</button>'+(s.siret?'<button class="dp-btn" data-lx-click="lxVerifierSiret(&#39;'+s.id+'&#39;)">🔎 Vérifier le SIRET (répertoire officiel)</button>':'')+'</div><div id="siretCheck-'+s.id+'"></div></div>';

  // COORDONNEES
  h+='<div class="dp-section"><div class="dp-label">📍 Coordonnées</div>';
  h+='<div class="dp-field"><span class="k">Adresse</span><span class="v">'+saEsc(s.adresse||"—")+'</span></div>';
  h+='<div class="dp-field"><span class="k">CP / Ville</span><span class="v">'+saEsc((s.cp?s.cp+" ":"")+(s.ville||""))+'</span></div>';
  h+='<div class="dp-field"><span class="k">Email</span><span class="v">'+saEsc(s.email)+'</span></div>';
  h+='<div class="dp-field"><span class="k">Tél</span><span class="v">'+saEsc(s.tel||"—")+'</span></div>';
  h+='<div class="dp-field"><span class="k">Métier</span><span class="v">'+saEsc(s.metier)+'</span></div>';
  if(s.metiersAutres&&s.metiersAutres.length) h+='<div class="dp-field"><span class="k">Autres activités</span><span class="v">'+saEsc(s.metiersAutres.join(", "))+'</span></div>';
  h+='<div class="dp-field"><span class="k">Exercice</span><span class="v">'+saModeLib(s)+'</span></div>';
  h+='<div class="dp-field"><span class="k">TVA</span><span class="v">'+(s.tauxTva===null||s.tauxTva===undefined||s.tauxTva===""?'—':(Number(s.tauxTva)<=0?'Franchise (art. 293 B) — non concerné par l’attestation de caisse':'Assujetti ('+Number(s.tauxTva)+' %)'))+'</span></div>';
  h+='<div class="dp-field"><span class="k">Sous-domaine</span><span class="v">'+(s.subdomain&&/^[a-z0-9-]{1,63}$/i.test(s.subdomain)?'<a href="https://'+saEsc(s.subdomain)+'.luxyra.fr" target="_blank" rel="noopener" style="color:var(--gold)">'+saEsc(s.subdomain)+'.luxyra.fr</a>':(s.subdomain?saEsc(s.subdomain):'—'))+'</span></div></div>';

  // DOCUMENTS
  h+='<div class="dp-section"><div class="dp-label">\ud83d\udcc4 Documents</div>';
  h+='<div class="dp-field"><span class="k">Kbis / INSEE</span><span class="v">'+(s.docKbis?'<a href="#" data-lx-click="lxOuvrirDoc(\''+saJs(s.docKbis)+'\');return false" style="color:var(--green);font-weight:700">\u2705 Re\u00e7u \u2014 Voir / T\u00e9l\u00e9charger \u2197</a>':(s.docKbisSupprimeLe?'<span style="color:var(--text2)">\ud83d\uddd1 Kbis supprim\u00e9 (5 ans apr\u00e8s la fin, le '+saEsc(fmtD(s.docKbisSupprimeLe))+')</span>':'<span style="color:var(--orange)">\u23f3 En attente</span>'))+'</span></div>';
  h+='<div class="dp-field"><span class="k">Pi\u00e8ce d\u2019identit\u00e9 (recto)</span><span class="v">'+(s.docId?'<a href="#" data-lx-click="lxOuvrirDoc(\''+saJs(s.docId)+'\');return false" style="color:var(--green);font-weight:700">\u2705 Re\u00e7u \u2014 Voir \u2197</a>':(s.docIdSupprimeLe?'<span style="color:var(--text2)">\ud83d\uddd1 Supprim\u00e9e apr\u00e8s v\u00e9rification ('+saEsc(fmtD(s.docIdSupprimeLe))+')</span>':'<span style="color:var(--orange)">\u23f3 En attente</span>'))+'</span></div>';
  h+='<div class="dp-field"><span class="k">Pi\u00e8ce d\u2019identit\u00e9 (verso)</span><span class="v">'+(s.docIdVerso?'<a href="#" data-lx-click="lxOuvrirDoc(\''+saJs(s.docIdVerso)+'\');return false" style="color:var(--green);font-weight:700">\u2705 Re\u00e7u \u2014 Voir \u2197</a>':'<span style="color:var(--text3);font-style:italic">Non fourni</span>')+'</span></div>';
  h+='<div class="dp-field"><span class="k">V\u00e9rification</span><span class="v" style="color:'+(s.verif==="verified"?"var(--green)":s.verif==="pending_review"?"var(--gold)":"var(--orange)")+'"><strong>'+(s.verif==="verified"?"\u2705 V\u00e9rifi\u00e9":s.verif==="pending_review"?"\ud83d\udd0d \u00c0 v\u00e9rifier":"\u23f3 En attente des documents")+'</strong></span></div>';
  // Verrouillage des documents
  h+='<div class="dp-field"><span class="k">Verrouillage</span><span class="v">';
  if(s.documents_locked){
    h+='<span style="color:var(--green);font-weight:700">\ud83d\udd12 Verrouill\u00e9</span>';
    h+='<button data-lx-click="toggleDocLock(&#39;'+s.id+'&#39;,false)" style="padding:4px 10px;margin-left:8px;border-radius:6px;background:rgba(255,170,0,.15);color:#ffaa00;border:1px solid rgba(255,170,0,.3);font-size:11px;cursor:pointer;font-weight:700">\ud83d\udd13 D\u00e9verrouiller</button>';
  }else{
    h+='<span style="color:var(--orange)">\ud83d\udd13 Modifiable par le client</span>';
    if(s.docKbis||s.docId){
      h+='<button data-lx-click="toggleDocLock(&#39;'+s.id+'&#39;,true)" style="padding:4px 10px;margin-left:8px;border-radius:6px;background:rgba(45,154,94,.15);color:var(--green);border:1px solid rgba(45,154,94,.3);font-size:11px;cursor:pointer;font-weight:700">\ud83d\udd12 Verrouiller</button>';
    }
  }
  h+='</span></div>';
  if(s.docKbis&&s.docId&&s.verif!=="verified"){
    h+='<button class="dp-btn success" style="width:100%;margin-top:8px" data-lx-click="verifSalon(&#39;'+s.id+'&#39;,&#39;verified&#39;)">\u2705 Valider les documents</button>';
  }
  if(s.docKbis||s.docId){
    h+='<button class="dp-btn" style="width:100%;margin-top:6px;color:var(--orange)" data-lx-click="resetDocs(&#39;'+s.id+'&#39;)">\ud83d\uddd1 R\u00e9initialiser tous les documents</button>';
  }
  // Contrat signature
  // 03/11/2026 : état de la signature (inscription ou appli) + conditions particulières (admin seulement)
  var _sgC=null; try{ _sgC=typeof s.contratSignature==="string"&&s.contratSignature?JSON.parse(s.contratSignature):(s.contratSignature||null); }catch(_eSg){ _sgC=null; }
  var _etatC=_sgC&&(_sgC.contrat_hash||_sgC.date)?('\u2705 Contrat v'+saEsc(_sgC.contrat_version||"?")+' sign\u00e9 le '+(_sgC.date?saEsc(new Date(_sgC.date).toLocaleDateString("fr-FR")):"\u2014")+' par '+saEsc(_sgC.signataire||"\u2014")+(_sgC.qualite?' ('+saEsc(_sgC.qualite)+')':'')+(_sgC.mode==="appli"?' \u00b7 dans l\u2019appli':' \u00b7 \u00e0 l\u2019inscription')):'\u26a0\ufe0f Contrat non sign\u00e9';
  h+='<div class="dp-field" style="margin-top:8px"><span class="k">Contrat</span><span class="v" style="font-size:12px">'+_etatC+(s.contratHistorique&&s.contratHistorique.length?' \u00b7 '+s.contratHistorique.length+' signature(s) pr\u00e9c\u00e9dente(s)':'')+'<br><button class="dp-btn" style="font-size:11px;margin-top:4px" data-lx-click="showSalonContrat(&#39;'+s.id+'&#39;)">\ud83d\udcdd Voir la signature</button> <button class="dp-btn" style="font-size:11px;margin-top:4px" data-lx-click="admConditionsParticulieres(&#39;'+s.id+'&#39;)">\u270f\ufe0f Conditions particuli\u00e8res</button></span></div>';
  if(s.conditionsParticulieres) h+='<div style="font-size:11.5px;color:var(--text2);background:var(--bg3);border:1px solid var(--border);border-radius:8px;padding:8px;margin-top:6px;white-space:pre-wrap"><b>Conditions particuli\u00e8res :</b> '+saEsc(s.conditionsParticulieres)+'</div>';
  h+='</div>';

  h+='</div><div class="dpTab" data-t="abonnement"'+(_ot==="abonnement"?'':' style="display:none"')+'>';
  // STRIPE CONNECT
  h+='<div class="dp-section"><div class="dp-label">\ud83d\udcb3 Paiements en ligne (Connect)</div>';
  var cSt=s.connectStatus||"not_started";
  var cStMap={active:{c:"var(--green)",l:"\u2705 Actif",bg:"rgba(45,154,94,.08)"},pending_verification:{c:"var(--gold)",l:"\u23f3 En v\u00e9rification",bg:"rgba(200,168,78,.08)"},incomplete:{c:"var(--orange)",l:"\ud83d\udcdd Incomplet",bg:"rgba(255,152,0,.08)"},not_started:{c:"var(--text3)",l:"\u2014 Non configur\u00e9",bg:"rgba(255,255,255,.03)"},pending:{c:"var(--orange)",l:"\u23f3 En cours",bg:"rgba(255,152,0,.08)"}};
  var cs=cStMap[cSt]||cStMap.not_started;
  h+='<div class="dp-field"><span class="k">Statut</span><span class="v" style="color:'+cs.c+';font-weight:700">'+cs.l+'</span></div>';
  if(s.connectId)h+='<div class="dp-field"><span class="k">Compte</span><span class="v"><a href="https://dashboard.stripe.com/connect/accounts/'+encodeURIComponent(s.connectId)+'" target="_blank" rel="noopener noreferrer" style="color:var(--gold);font-size:11px">'+saEsc(s.connectId)+' \u2197</a></span></div>';
  h+='<div class="dp-field"><span class="k">Commission Luxyra</span><span class="v" style="color:var(--green);font-weight:700">0%</span></div>';
  h+='</div>';

  // ABONNEMENT + STRIPE
  h+='<div class="dp-section"><div class="dp-label">💳 Abonnement</div>';
  h+='<div class="dp-field"><span class="k">Plan</span><span class="v">'+planB(s.plan)+'</span></div>';
  h+='<div class="dp-field"><span class="k">Statut</span><span class="v">'+statusB(s.fermeLe?"ferme":s.status)+'</span></div>';
  if(s.fermeLe) h+='<div class="dp-field"><span class="k">Fermé le</span><span class="v">'+new Date(s.fermeLe).toLocaleDateString("fr-FR")+' — '+saEsc(s.fermeMotif||"")+'<div style="font-size:11px;color:var(--text3)">Caisse, clôtures, signatures et journal conservés 6 ans (jusqu\'au '+(function(){var d=new Date(s.fermeLe);d.setFullYear(d.getFullYear()+6);return d.toLocaleDateString("fr-FR");})()+'). Le gérant garde l\'accès en lecture seule (Mode archives).</div></span></div>';
  h+='<div class="dp-field"><span class="k">Inscrit le</span><span class="v">'+fmtD(s.created)+'</span></div>';
  if(s.trialEnd&&!s.stripeSub&&!lxOffreEnCours(s)){ var days=lxJoursRestants(s.trialEnd); h+='<div class="dp-field"><span class="k">Fin essai</span><span class="v" style="color:'+(days<=3?"var(--red)":"var(--orange)")+'">'+fmtD(s.trialEnd)+(days>0?' ('+days+' j restant'+(days>1?'s':'')+')':' (terminé'+(days<0?' depuis '+(-days)+' j':'')+')')+'</span></div>'; } // masqué pour un abonné ou un plan offert
  // 2026-10-15 : liens Stripe (client, abonnement) — 2026-10-31 : portail client retiré (lecture seule)
  if(s.stripeCust)h+='<div class="dp-field" style="align-items:flex-start"><span class="k">Stripe</span><span class="v" style="display:flex;gap:4px;flex-wrap:wrap;justify-content:flex-end">'+lxStripeLiens(s)+'</span></div>';
  h+='<div class="dp-field" style="align-items:flex-start"><span class="k">Geste</span><span class="v">'+(s.stripeSub?('<button class="dp-btn" style="font-size:12px;padding:6px 10px" data-lx-click="lxOfferMonths(&#39;'+s.id+'&#39;)">🎁 Offrir des mois</button>'):'<span style="font-size:11px;color:var(--text3)">Pas d\'abonnement Stripe — geste indisponible</span>')+'</span></div>';
  h+='</div>';

  h+=saBlocSalon(s);

  // PLAN GRATUIT
  h+='<div class="dp-section"><div class="dp-label">🎁 Plan offert</div>';
  h+='<div class="dp-field"><span class="k">Gratuit\u00e9</span><span class="v"><label style="display:flex;align-items:center;gap:8px;cursor:pointer"><input type="checkbox" id="dpFree" '+(s.isFree?'checked':'')+'> <span style="font-weight:700;color:'+(s.isFree?'var(--green)':'var(--text2)')+'">Plan offert'+(s.isFree?' \u2705':'')+'</span></label></span></div>';
  h+='<div style="display:flex;gap:8px;margin-top:8px">';
  h+='<div style="flex:1"><label style="font-size:11px;color:var(--text2);display:block;margin-bottom:3px">Plan offert</label><select id="dpFreePlan" style="width:100%;padding:6px 10px;border-radius:8px;border:1px solid var(--border);background:var(--bg3);color:var(--text);font-size:13px"><option value="essential"'+(s.plan==="essential"?" selected":"")+'>Essentiel</option><option value="pro"'+(s.plan==="pro"?" selected":"")+'>Pro</option></select></div>';
  h+='<div style="flex:1"><label style="font-size:11px;color:var(--text2);display:block;margin-bottom:3px">Dur\u00e9e</label><select id="dpFreeDur" style="width:100%;padding:6px 10px;border-radius:8px;border:1px solid var(--border);background:var(--bg3);color:var(--text);font-size:13px">'+(s.isFree&&s.freeUntil?(lxOffreEnCours(s)?'<option value="garder" selected>Garder la date actuelle ('+saEsc(fmtD(s.freeUntil))+')</option>':'<option value="" selected>Terminée le '+saEsc(fmtD(s.freeUntil))+' : choisir une durée</option>'):'')+'<option value="unlimited"'+(s.isFree&&s.freeUntil?"":(s.isFree?" selected":""))+'>Illimit\u00e9e</option><option value="1m"'+(s.isFree?"":" selected")+'>1 mois</option><option value="3m">3 mois</option><option value="6m">6 mois</option><option value="1y">1 an</option></select></div>';
  h+='</div>';
  h+='<button class="dp-btn success" style="margin-top:8px;width:100%" data-lx-click="saveFreePlan(&#39;'+s.id+'&#39;)">💾 Enregistrer le plan offert</button>';
  h+='</div>';

  h+='</div><div class="dpTab" data-t="suivi"'+(_ot==="suivi"?'':' style="display:none"')+'>'+(_ot==="suivi"?asOngletSuivi(s):'')+'</div>';
  h+='<div class="dpTab" data-t="activite"'+(_ot==="activite"?'':' style="display:none"')+'>'+(_ot==="activite"?asOngletActivite(s):'')+'</div>';
  h+='<div class="dpTab" data-t="support"'+(_ot==="support"?'':' style="display:none"')+'>'+(_ot==="support"?asOngletSupport(s):'')+'</div>'; // 26/12/2026 (n° 3) : Suivi, Activité et Support ne sont lus qu'à l'ouverture de leur onglet
  h+='<div class="dpTab" data-t="technique"'+(_ot==="technique"?'':' style="display:none"')+'>';
  // TECHNIQUE
  h+='<div class="dp-section"><div class="dp-label">⚙️ Technique</div>';
  // 2026-10-31 : identifiants complets et copiables
  h+='<div class="dp-field"><span class="k">Identifiant établissement</span><span class="v" style="font-size:10px;font-family:var(--mono);word-break:break-all">'+saEsc(s.id)+' <button class="td-btn" style="min-width:32px" title="Copier" aria-label="Copier l’identifiant" data-lx-click="lxCopier(\''+saJs(s.id)+'\')">📋</button></span></div>';
  h+='<div class="dp-field"><span class="k">Identifiant de connexion</span><span class="v" style="font-size:10px;font-family:var(--mono);word-break:break-all">'+(s.userId?saEsc(s.userId)+' <button class="td-btn" style="min-width:32px" title="Copier" aria-label="Copier l’identifiant de connexion" data-lx-click="lxCopier(\''+saJs(s.userId)+'\')">📋</button>':'—')+'</span></div>';
  h+='<button class="dp-btn" style="margin-top:6px" data-lx-click="editUserId(&#39;'+s.id+'&#39;)">🔑 Changer l’identifiant de connexion</button></div>';

  // SMS CREDITS
  h+='<div class="dp-section"><div class="dp-label">\ud83d\udcf1 Cr\u00e9dits SMS</div>';
  h+='<div class="dp-field"><span class="k">Solde actuel</span><span class="v" style="font-size:18px;font-weight:900;color:var(--accent)">'+(s.smsCredits||0)+' SMS</span></div>';
  h+='<div class="dp-field"><span class="k">Bonus bienvenue</span><span class="v">'+(s.plan==="pro"?(s.welcomeSmsBonusGiven?"✅ 150 SMS déjà crédités":"⏳ 150 SMS au 1er paiement Pro"):"— (Essentiel)")+'</span></div>';
  h+='<div class="dp-field"><span class="k">Dernier reset</span><span class="v">'+fmtD(s.smsLastReset)+'</span></div>';
  h+='<div style="display:flex;gap:6px;margin-top:8px;flex-wrap:wrap">';
  h+='<button class="dp-btn success" data-lx-click="addSmsCredits(&#39;'+s.id+'&#39;,30)">+30 SMS</button>';
  h+='<button class="dp-btn success" data-lx-click="addSmsCredits(&#39;'+s.id+'&#39;,100)">+100 SMS</button>';
  h+='<button class="dp-btn success" data-lx-click="addSmsCredits(&#39;'+s.id+'&#39;,250)">+250 SMS</button>';
  h+='<button class="dp-btn success" data-lx-click="addSmsCredits(&#39;'+s.id+'&#39;,500)">+500 SMS</button>';
  h+='<button class="dp-btn" data-lx-click="addSmsCreditsCustom(&#39;'+s.id+'&#39;)">Autre montant</button>';
  h+='<button class="dp-btn" style="color:var(--orange)" data-lx-click="resetSmsCredits(&#39;'+s.id+'&#39;)">Remettre \u00e0 0</button>';
  h+='</div></div>';

  // CARTES D'ABONNEMENT
  h+='<div class="dp-section"><div class="dp-label">\ud83d\udcb3 Cartes d\u2019abonnement</div>';
  h+='<div id="dpCartes_'+s.id+'" style="font-size:12px;color:var(--text3)">Chargement...</div></div>';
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
      h2+='<div style="text-align:center;padding:6px;background:var(--bg3);border-radius:8px"><div style="font-size:18px;font-weight:800;color:var(--gold)">'+actives.length+'</div><div style="font-size:9px;color:var(--text3)">Actives</div></div>';
      h2+='<div style="text-align:center;padding:6px;background:var(--bg3);border-radius:8px"><div style="font-size:18px;font-weight:800">'+totalCA.toFixed(2)+'\u20ac</div><div style="font-size:9px;color:var(--text3)">CA cartes</div></div>';
      h2+='<div style="text-align:center;padding:6px;background:var(--bg3);border-radius:8px"><div style="font-size:18px;font-weight:800;color:#4caf50">'+totalEco.toFixed(2)+'\u20ac</div><div style="font-size:9px;color:var(--text3)">\u00c9co clients</div></div>';
      h2+='</div>';
      actives.forEach(function(c){
        h2+='<div style="display:flex;justify-content:space-between;font-size:11px;padding:4px 0;border-bottom:1px solid var(--border)">';
        h2+='<span>\ud83d\udcb3 <strong>'+saEsc(c.carte_nom)+'</strong></span>';
        h2+='<span style="color:var(--text3)">Exp. '+saEsc(c.date_expiration||"\u2014")+'</span></div>';
      });
      el.innerHTML=h2;
    }catch(e){var el2=document.getElementById("dpCartes_"+sId);if(el2)el2.innerHTML='<div style="color:var(--text3);font-size:11px">Erreur chargement</div>';}
  })(s.id);

  h+='</div>';
  // NOTES
  h+='<div class="dp-section"><div class="dp-label">📝 Notes internes</div>';
  h+='<textarea id="dpNotes" style="width:100%;height:60px;background:var(--bg3);border:1px solid var(--border);border-radius:8px;color:var(--text);padding:8px;font-size:12px;font-family:var(--f1);resize:vertical">'+saEsc(s.notesAdmin||"")+'</textarea>';
  h+='<button class="dp-btn" style="margin-top:6px" data-lx-click="saveNotes(&#39;'+s.id+'&#39;)">💾 Enregistrer</button></div>';

  // ACTIONS (menu déroulant, 2026-10-09)
  h+='<div class="dp-section"><div class="dp-label">Actions</div>'+asMenuActions(s)+'</div>';
  h+=asZoneSensible(s); // lot A E4 : actions irréversibles à part, en bas de fiche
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
function toggleDrawerFull(){
  var ov=document.getElementById("detailOverlay");
  if(!ov)return;
  ov.classList.toggle("fullscreen");
  window._dpReduit=!ov.classList.contains("fullscreen");
  var btn=document.getElementById("dpExpandBtn");
  if(btn)btn.textContent=ov.classList.contains("fullscreen")?"⛶":"⛶";
  if(btn)btn.title=ov.classList.contains("fullscreen")?"Réduire":"Plein écran";
}
// 26/12/2026 (revue, n° 58) : Échap ferme SEULEMENT la couche du dessus (fenêtre, recherche, puis fiche), partout.
function lxCoucheDessus(){
  var L=[].slice.call(document.querySelectorAll('#lxMfa,#lxAdminModal,#lxRech,#lxErrorDetailModal,#kbModal,#chatRtModal,#lxModalArea .mbg,body > .mbg,[data-lx-click^="lxFermerSiFond"],[role="dialog"][aria-label="Aperçu de l’e-mail"],#detailOverlay.open'));
  L=L.filter(function(x){ return getComputedStyle(x).display!=='none'; }).map(function(x,i){ return {x:x,z:Number(getComputedStyle(x).zIndex)||0,i:i}; });
  L.sort(function(a,b){ return a.z-b.z||a.i-b.i; }); return L.length?L[L.length-1].x:null;
}
document.addEventListener('keydown',function(e){
  if(e.key!=='Escape') return;
  var x=lxCoucheDessus(); if(!x) return;
  if(x.getAttribute('aria-label')==='Aperçu de l’e-mail') return; // cette fenêtre traite elle-même Échap
  e.preventDefault(); e.stopImmediatePropagation();
  if(x.id==='lxMfa') return; // connexion et signature de l'attestation : boutons de la fenêtre seulement, comme avant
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
  if(!(await lxConfirm("🔒 FERMER DÉFINITIVEMENT « "+s.nom+" » ?\n\n• Page publique et présence dans la recherche retirées\n• Réservations en ligne à venir annulées (sans message aux clients)\n• Fiches clients anonymisées\n• Accès de l'équipe coupés ; le gérant garde l'accès en lecture seule (Mode archives)\n\nCONSERVÉ 6 ANS : tickets, clôtures, signatures, journal, archives, factures.\n\nAction irréversible. Continuer ?",{titre:"Fermer définitivement",ok:"Fermer définitivement",danger:true}))) return;
  var motif=(await lxSaisie("Motif de la fermeture (obligatoire) :\nex. « cessation d'activité », « compte de démonstration »"));
  if(!motif||motif.trim().length<3){ (await lxAlert("Motif obligatoire : fermeture annulée.")); return; }
  var word=(await lxSaisie("Pour confirmer, tapez exactement le nom de l'établissement :\n\n"+s.nom));
  if(word!==s.nom){ (await lxAlert("❌ Nom incorrect, fermeture annulée.")); return; }
  var r=await _sb.rpc("admin_fermer_salon",{p_salon:id,p_motif:motif.trim(),p_operateur:null});
  if(r.error){ (await lxAlert("❌ "+r.error.message+"\n\nRien n'a été modifié.")); return; }
  var d=r.data||{};
  if(!d.ok){ (await lxAlert("❌ "+(d.err||"Fermeture refusée")+"\n\nRien n'a été modifié.")); return; }
  (await lxAlert("🔒 « "+s.nom+" » est fermé définitivement.\n\n"+(d.clientes_anonymisees||0)+" fiche(s) client(s) anonymisée(s)\n"+(d.rdv_annules||0)+" réservation(s) à venir annulée(s)\n"+(d.operateurs_desactives||0)+" accès équipe coupé(s)\n\nDonnées de caisse conservées 6 ans."));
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
    suites.push(pause?"Le prélèvement est mis en pause : les prochaines factures de l’abonnement sont annulées jusqu’à la réactivation, pas reportées.":"Le prélèvement de l’abonnement CONTINUE : l’établissement paiera sans avoir accès à l’application.");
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
  var bloc=function(titre,texte,bouton){ return '<div class="dp-section" role="status" style="background:var(--orange-bg);border-radius:10px;padding:12px"><div style="font-weight:700;color:var(--orange)">'+titre+'</div><div style="font-size:12.5px;color:var(--text2);margin-top:4px">'+texte+'</div>'+(bouton||'')+'</div>'; };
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
    if(ep.statut==="canceled"&&!lxOffreEnCours(s)){ (await lxAlert("L’abonnement de « "+s.nom+" » est résilié chez Stripe : le réactiver donnerait un accès gratuit sans limite.\n\nPour lui rendre l’accès, offrez un forfait avec une durée (onglet Abonnement). Il pourra ensuite se réabonner.")); lxFicheAbonnement(id); return; }
    if(!(await lxConfirm("Réactiver le compte de « "+s.nom+" » ?\n\nL’accès à l’application est rendu. "+(lxOffreEnCours(s)?"Son plan offert reste en place"+(s.freeUntil?" jusqu’au "+fmtD(s.freeUntil):"")+" : pas de prélèvement d’ici là.":"Si le prélèvement de l’abonnement était en pause, il reprend."),{titre:"Réactiver le compte",ok:"Réactiver"}))) return;
  } else if(lxOffreEnCours(s)){
    if(!(await lxConfirm("Réactiver le compte de « "+s.nom+" » ?\n\nPlan offert "+(s.freeUntil?"jusqu’au "+fmtD(s.freeUntil):"sans limite de durée")+", sans abonnement.",{titre:"Réactiver le compte",ok:"Réactiver"}))) return;
  } else {
    var ch=[]; if(s.trialEnd&&new Date(s.trialEnd)>new Date()) ch.push(["reste","Reprendre l’essai jusqu’au "+fmtD(s.trialEnd)]);
    ch.push([7,"Rouvrir l’essai pour 7 jours"],[14,"Rouvrir l’essai pour 14 jours"],[30,"Rouvrir l’essai pour 30 jours"],["offert","Offrir un forfait (durée à choisir dans l’onglet Abonnement)"]);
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
    var d2=await saApi({op:"changer_forfait",salon_id:id,plan:np2,motif:"bouton forfait admin"}); (await lxAlert(d2.error?lxEchecTexte(d2):"📦 Forfait changé (Stripe + application)")); if(typeof loadData==="function") loadData(); return;
  }
  else if(act==="plan"){var np=s.plan==="essential"?"pro":"essential";if(!(await lxConfirm("Changer le plan de "+s.nom+" en "+np.toUpperCase()+" ?")))return;await saMaj("salons",{plan:np},id,["plan"],"PLAN_CHANGE",(s.plan||"")+" -> "+np);(await lxAlert("📦 Plan changé en "+np));}
  else if(act==="reset"){var _rr=await _sb.auth.resetPasswordForEmail(s.email);if(_rr&&_rr.error){(await lxAlert("❌ Envoi impossible : "+_rr.error.message));return;}await saJournal(id,"RESET_PASSWORD_LINK","Lien envoyé à l’adresse du compte de l’établissement");(await lxAlert("🔑 Lien de réinitialisation envoyé à "+s.email));return;}
  else if(act==="delete"){ (await lxAlert("La suppression d’un établissement n’est plus possible depuis le panel.\n\nFermez-le (zone sensible) : la purge automatique du serveur supprime ensuite ses données selon les durées légales.")); return; }
  }catch(eA){ (await lxAlert("❌ Action non appliquée : "+(eA&&eA.message||eA))); return; }
  await loadData();render();if(act!=="delete")openD(id);
}

// ===== LIEN D'INSCRIPTION (2026-10-31, I4) =====
// Remplace « + Nouvel établissement » (création d'un compte avec mot de passe envoyé en clair par e-mail).
// L'établissement s'inscrit lui-même sur inscription.html (pré-remplie) : il choisit son mot de passe,
// accepte les CGV et vérifie son e-mail. Aucun mot de passe ne transite par l'admin.
var LX_METIERS=[["coiffure","Coiffure"],["barbier","Barbier"],["esthetique","Esthétique"],["ongles","Ongles"],["regard","Cils & sourcils"],["maquillage","Maquillage"],["tatouage","Tatouage & piercing"],["spa","Spa & massages"],["bien_etre","Bien-être"]]; // lot 2 : mêmes neuf métiers et mêmes libellés que la page d'inscription
function addModal(pre){
  pre=pre||{};
  var inp='width:100%;padding:10px 12px;min-height:40px;border-radius:8px;border:1px solid var(--border);background:var(--bg3);color:var(--text);font-size:14px;box-sizing:border-box';
  var h='<div class="mbg" data-lx-click="closeMod()"><div class="mbox" data-lx-click="event.stopPropagation()">';
  h+='<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px"><h2 style="font-size:18px">✉️ Envoyer un lien d’inscription</h2><button data-lx-click="closeMod()" aria-label="Fermer" style="background:none;border:none;color:var(--text);font-size:20px;cursor:pointer;min-width:40px;min-height:40px">✕</button></div>';
  h+='<div style="font-size:12px;color:var(--text2);line-height:1.6;margin-bottom:14px">L’établissement s’inscrit lui-même : il choisit son mot de passe, accepte les CGV et vérifie son e-mail. Les champs ci-dessous pré-remplissent la page d’inscription (tous facultatifs).</div>';
  h+='<div style="margin-bottom:12px"><label style="font-size:12px;color:var(--text2);display:block;margin-bottom:4px">Nom de l’établissement</label><input id="liNom" data-lx-input="lxLienMaj()" value="'+saEsc(pre.nom||'')+'" style="'+inp+'"></div>';
  h+='<div style="margin-bottom:12px"><label style="font-size:12px;color:var(--text2);display:block;margin-bottom:4px">E-mail du gérant</label><input id="liEmail" type="email" data-lx-input="lxLienMaj()" value="'+saEsc(pre.email||'')+'" style="'+inp+'"></div>';
  h+='<div style="margin-bottom:12px"><label style="font-size:12px;color:var(--text2);display:block;margin-bottom:4px">SIRET (14 chiffres)</label><input id="liSiret" inputmode="numeric" data-lx-input="lxLienMaj()" value="'+saEsc(pre.siret||'')+'" style="'+inp+'"></div>';
  h+='<div style="margin-bottom:12px"><label style="font-size:12px;color:var(--text2);display:block;margin-bottom:4px">Métier</label><select id="liMetier" data-lx-change="lxLienMaj()" style="'+inp+'">'+LX_METIERS.map(function(m){return '<option value="'+m[0]+'"'+(pre.metier===m[0]?' selected':'')+'>'+m[1]+'</option>';}).join('')+'</select></div>';
  h+='<div style="margin-bottom:12px"><label style="font-size:12px;color:var(--text2);display:block;margin-bottom:4px">Lien à envoyer</label><input id="liLien" readonly data-lx-click="lxSelectionner(this)" style="'+inp+';font-family:var(--mono);font-size:12px"></div>';
  h+='<div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn gold" style="flex:1;min-height:44px" data-lx-click="lxLienCopier()">📋 Copier le lien</button><button class="btn" style="flex:1;min-height:44px" data-lx-click="lxLienMail()">✉️ Préparer l’e-mail</button></div>';
  h+='<div style="margin-top:10px;font-size:11px;color:var(--text3)">« Préparer l’e-mail » ouvre votre messagerie avec le message pré-rempli : rien n’est envoyé sans votre clic.</div>';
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
function rInscriptions(){
  var h='<div class="topbar"><h1>Inscriptions <span>'+INSCRIPTIONS.length+' comptes cr\u00e9\u00e9s</span></h1></div>'+lxListeErreur("inscriptions","inscriptions");
  if(!INSCRIPTIONS.length)return window._LECT.inscriptions?h:h+'<div class="card" style="text-align:center;padding:40px"><div style="font-size:36px;margin-bottom:12px">\ud83d\udcdd</div><div style="color:var(--text3)">Aucune inscription. Les nouvelles inscriptions apparaîtront ici automatiquement.</div></div>';
  h+='<div class="table-wrap"><div class="table-header"><div class="table-title">\ud83d\udcdd Inscriptions (auto-enregistr\u00e9es \u00e0 la cr\u00e9ation du compte)</div></div>';
  h+='<div style="overflow-x:auto"><table><tr><th>Date</th><th>\u00c9tablissement</th><th>G\u00e9rant</th><th>Email</th><th>T\u00e9l</th><th>Ville</th><th>M\u00e9tier</th><th>Forme jur.</th><th>Contrat</th></tr>';
  INSCRIPTIONS.forEach(function(ins){
    var dt=ins.created_at?new Date(ins.created_at).toLocaleDateString("fr-FR",{day:"2-digit",month:"2-digit",year:"2-digit",hour:"2-digit",minute:"2-digit"}):"—";
    h+='<tr>';
    h+='<td style="font-size:11px;font-family:var(--mono);white-space:nowrap">'+dt+'</td>';
    h+='<td style="font-weight:700">'+saEsc(ins.nom_salon||"—")+'</td>';
    h+='<td>'+saEsc(ins.gerant||"—")+'</td>';
    h+='<td><a href="mailto:'+saEsc(ins.email||"")+'" style="color:var(--gold)">'+saEsc(ins.email||"—")+'</a></td>';
    h+='<td>'+saEsc(ins.telephone||"—")+'</td>';
    h+='<td>'+saEsc(ins.ville||"—")+'</td>';
    h+='<td>'+saEsc(ins.metier||"—")+'</td>';
    h+='<td>'+saEsc(ins.forme_juridique||"—")+'</td>';
    h+='<td>';
    // 2026-10-15 : même source que la fiche du salon -> si le journal n'a pas l'empreinte, on prend la signature enregistrée sur le salon
    if(!ins.contrat_hash && ins.salon_id && typeof SALONS!=="undefined"){ try{ var _sS=SALONS.find(function(x){return x.id===ins.salon_id;}); var _sg=_sS&&(typeof _sS.contratSignature==="string"?JSON.parse(_sS.contratSignature):_sS.contratSignature); if(_sg&&_sg.contrat_hash){ ins.contrat_hash=_sg.contrat_hash; } }catch(_eSg){} }
    if(ins.contrat_hash){
      h+='<span style="color:var(--green);font-size:12px;font-weight:700;cursor:pointer" data-a="'+saEsc(JSON.stringify([ins.contrat_hash||"",ins.gerant||"",ins.nom_salon||"",ins.email||"",ins.created_at||""]))+'" data-lx-click="lxContratHash(this)" title="Cliquer pour voir le hash">\u2705 Sign\u00e9</span>';
    }else{
      h+='<span style="color:var(--orange);font-size:12px">\u26a0\ufe0f Non sign\u00e9</span>';
    }
    h+='</td></tr>';
  });
  h+='</table></div></div>';

  // Documents r\u00e9capitulatif
  var docsNeeded=SALONS.filter(function(s){return s.status==="active"&&s.stripeSub&&(!s.docKbis||(!s.docId&&!s.docIdSupprimeLe));}); // 03/11 (RGPD I4)
  var docsPending=SALONS.filter(function(s){return s.verif==="pending_review"&&!s.fermeLe;});
  if(docsNeeded.length||docsPending.length){
    h+='<div class="card"><h3>\ud83d\udcc1 Documents \u00e0 contr\u00f4ler</h3>';
    if(docsPending.length){
      h+='<div style="font-size:13px;color:var(--gold);font-weight:700;margin-bottom:8px">\ud83d\udd0d '+docsPending.length+' en attente de v\u00e9rification</div>';
      docsPending.forEach(function(s){
        h+='<div style="display:flex;align-items:center;justify-content:space-between;padding:10px 0;border-bottom:1px solid var(--border)">';
        h+='<div><strong>'+saEsc(s.nom)+'</strong> <span style="font-size:12px;color:var(--text3)">'+saEsc(s.ville)+'</span></div>';
        h+='<div style="display:flex;gap:6px">';
        if(s.docKbis)h+='<a href="#" data-lx-click="lxOuvrirDoc(\''+saJs(s.docKbis)+'\');return false" style="padding:4px 10px;border-radius:6px;background:rgba(45,154,94,.1);color:var(--green);font-size:11px;font-weight:700;text-decoration:none">\ud83d\udcc4 Kbis</a>';
        if(s.docId)h+='<a href="#" data-lx-click="lxOuvrirDoc(\''+saJs(s.docId)+'\');return false" style="padding:4px 10px;border-radius:6px;background:rgba(45,154,94,.1);color:var(--green);font-size:11px;font-weight:700;text-decoration:none">\ud83c\udd94 Pi\u00e8ce ID</a>';
        h+='<button class="td-btn" data-lx-click="verifSalon(&#39;'+s.id+'&#39;,&#39;verified&#39;)" style="color:var(--green)" title="Valider">\u2705</button>';
        h+='</div></div>';
      });
    }
    if(docsNeeded.length){
      h+='<div style="font-size:13px;color:var(--orange);font-weight:700;margin:12px 0 8px">\u26a0\ufe0f '+docsNeeded.length+' abonn\u00e9(s) sans documents</div>';
      docsNeeded.forEach(function(s){
        h+='<div style="display:flex;align-items:center;justify-content:space-between;padding:8px 0;border-bottom:1px solid var(--border);font-size:13px">';
        h+='<span><strong>'+saEsc(s.nom)+'</strong> — '+saEsc(s.email)+'</span>';
        h+='<span style="color:var(--orange);font-size:12px">'+(s.docKbis?'\u2705 Kbis':'\u274c Kbis')+' '+((s.docId||s.docIdSupprimeLe)?'\u2705 ID':'\u274c ID')+'</span>';
        h+='</div>';
      });
    }
    h+='</div>';
  }
  return h;
}

function showContratHash(hash,gerant,salon,email,date){
  var d=date?new Date(date).toLocaleString("fr-FR"):"—";
  lxAlert("PREUVE DE SIGNATURE DU CONTRAT\n\nSignataire : "+gerant+"\n\u00c9tablissement : "+salon+"\nEmail : "+email+"\nDate : "+d+"\n\nHash SHA-256 :\n"+hash);
}

// 03/11/2026 : conditions particulières du contrat (admin seulement, tracé dans le journal admin). Une modification
// redemande la signature à l'établissement (bandeau dans l'appli), car elles font partie du texte signé.
async function admConditionsParticulieres(salonId){
  var s=SALONS.find(function(x){return x.id===salonId;}); if(!s){ lxAlert("\u00c9tablissement introuvable"); return; }
  var v=await lxSaisie("Conditions particuli\u00e8res du contrat de \u00ab "+(s.nom||"")+" \u00bb.\nElles s\u2019ajoutent au contrat et font partie du texte sign\u00e9 : apr\u00e8s une modification, l\u2019\u00e9tablissement devra signer \u00e0 nouveau (bandeau dans son appli).\nLaisser vide pour les retirer.", s.conditionsParticulieres||"", {multiligne:true, titre:"Conditions particuli\u00e8res"});
  if(v===null) return; v=String(v).trim().slice(0,2000);
  if(v===String(s.conditionsParticulieres||"").trim()) return;
  var r=await _sb.rpc("admin_salon_maj",{p_id:salonId,p_patch:{conditions_particulieres:v||null},p_action:"CONDITIONS_PARTICULIERES",p_details:v?"Conditions particuli\u00e8res modifi\u00e9es":"Conditions particuli\u00e8res retir\u00e9es"});
  if(r.error){ lxAlert("\u274c "+r.error.message); return; }
  s.conditionsParticulieres=v; toast("Conditions particuli\u00e8res enregistr\u00e9es","success"); try{ openD(salonId); }catch(_e){}
}
function showSalonContrat(salonId){
  var s=SALONS.find(function(x){return x.id===salonId;});
  if(!s){lxAlert("\u00c9tablissement non trouv\u00e9");return;}
  var sig=null;
  try{sig=typeof s.contratSignature==="string"?JSON.parse(s.contratSignature):s.contratSignature;}catch(e){}
  if(!sig){lxAlert("Aucune signature de contrat enregistr\u00e9e pour cet \u00e9tablissement."+(s.conditionsParticulieres?"\n\nConditions particuli\u00e8res en attente de signature :\n"+s.conditionsParticulieres:""));return;}
  var h='<div style="position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,.8);display:flex;align-items:center;justify-content:center;padding:20px" data-lx-click="lxFermerSiFond(event,this)">';
  h+='<div style="background:var(--bg2);border:2px solid rgba(212,168,67,.3);border-radius:20px;padding:28px;max-width:500px;width:100%">';
  h+='<h2 style="color:var(--gold);font-size:18px;margin-bottom:16px">\ud83d\udcdd Preuve de signature du contrat</h2>';
  h+='<div style="background:var(--bg3);border:1px solid var(--border);border-radius:12px;padding:16px;margin-bottom:16px">';
  h+='<div style="display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px solid var(--border);font-size:13px"><span style="color:var(--text3)">Signataire</span><strong>'+saEsc(sig.signataire||"\u2014")+'</strong></div>';
  h+='<div style="display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px solid var(--border);font-size:13px"><span style="color:var(--text3)">\u00c9tablissement</span><strong>'+saEsc(sig.etablissement||"\u2014")+'</strong></div>';
  h+='<div style="display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px solid var(--border);font-size:13px"><span style="color:var(--text3)">Email</span><strong>'+saEsc(sig.email||"\u2014")+'</strong></div>';
  h+='<div style="display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px solid var(--border);font-size:13px"><span style="color:var(--text3)">Date de signature</span><strong>'+(sig.date?new Date(sig.date).toLocaleString("fr-FR"):"\u2014")+'</strong></div>';
  h+='<div style="display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px solid var(--border);font-size:13px"><span style="color:var(--text3)">CGV accept\u00e9es</span><strong style="color:var(--green)">'+(sig.cgv_accepted?"\u2714 Oui":"\u274c Non")+'</strong></div>';
  h+='<div style="display:flex;justify-content:space-between;padding:6px 0;font-size:13px"><span style="color:var(--text3)">Confidentialit\u00e9</span><strong style="color:var(--green)">'+(sig.confidentialite_accepted?"\u2714 Oui":"\u274c Non")+'</strong></div>';
  // 03/11/2026 : version, qualité, mode de signature, conditions particulières, historique
  h+='<div style="display:flex;justify-content:space-between;padding:6px 0;border-top:1px solid var(--border);font-size:13px"><span style="color:var(--text3)">Version</span><strong>'+saEsc(sig.contrat_version||"\u2014")+(sig.mode==="appli"?' (sign\u00e9e dans l\u2019appli)':' (inscription)')+'</strong></div>';
  if(sig.qualite) h+='<div style="display:flex;justify-content:space-between;padding:6px 0;border-top:1px solid var(--border);font-size:13px"><span style="color:var(--text3)">Qualit\u00e9</span><strong>'+saEsc(sig.qualite)+'</strong></div>';
  if(sig.conditions_particulieres) h+='<div style="padding:6px 0;border-top:1px solid var(--border);font-size:12px"><span style="color:var(--text3)">Conditions particuli\u00e8res sign\u00e9es :</span><br>'+saEsc(sig.conditions_particulieres)+'</div>';
  h+='</div>';
  if(s.contratHistorique&&s.contratHistorique.length){
    h+='<div style="background:var(--bg3);border:1px solid var(--border);border-radius:12px;padding:12px;margin-bottom:16px;font-size:12px"><div style="color:var(--text3);margin-bottom:6px">Signatures pr\u00e9c\u00e9dentes (conserv\u00e9es)</div>';
    s.contratHistorique.slice().reverse().forEach(function(x){ var o=x; try{ if(typeof o==="string") o=JSON.parse(o); }catch(_eH){} if(Array.isArray(o)){ var _o2=null; o.forEach(function(y){ var z=y; try{ if(typeof z==="string") z=JSON.parse(z); }catch(_e3){} if(z&&typeof z==="object"&&!Array.isArray(z)) _o2=Object.assign(_o2||{},z); }); o=_o2; }
      if(!o||typeof o!=="object") return; h+='<div style="padding:4px 0;border-top:1px solid var(--border)">v'+saEsc(o.contrat_version||"?")+' \u2014 '+(o.date?saEsc(new Date(o.date).toLocaleString("fr-FR")):"\u2014")+' \u2014 '+saEsc(o.signataire||"\u2014")+(o.remplacee_le?' \u00b7 remplac\u00e9e le '+saEsc(new Date(o.remplacee_le).toLocaleDateString("fr-FR")):'')+'</div>'; });
    h+='</div>';
  }
  h+='<div style="background:var(--bg3);border:1px solid var(--border);border-radius:12px;padding:12px;margin-bottom:16px">';
  h+='<div style="font-size:11px;color:var(--text3);margin-bottom:4px">Hash SHA-256 du contrat :</div>';
  h+='<div style="font-size:10px;font-family:var(--mono);color:var(--gold);word-break:break-all">'+saEsc(sig.contrat_hash||"\u2014")+'</div>';
  h+='</div>';
  if(s.contratAcceptedAt){
    h+='<div style="font-size:12px;color:var(--text3);margin-bottom:16px">Contrat accept\u00e9 le : <strong>'+new Date(s.contratAcceptedAt).toLocaleString("fr-FR")+'</strong></div>';
  }
  h+='<button data-lx-click="lxRetirerProche(this,\'div[style]\')" style="width:100%;padding:12px;border-radius:10px;border:1px solid var(--border);background:var(--bg3);color:var(--text);font-weight:700;cursor:pointer">Fermer</button>';
  h+='</div></div>';
  var el=document.createElement("div");el.innerHTML=h;
  document.body.appendChild(el.firstChild);
}

// ===== DEMANDES =====
function rDemandes(){
  var h='<div class="topbar"><h1>Demandes d’essai <span>'+DEMANDES.length+'</span></h1></div>'+lxListeErreur("demandes","demandes d’essai");
  if(!DEMANDES.length)return window._LECT.demandes?h:h+'<div class="card" style="text-align:center;padding:40px"><div style="font-size:36px;margin-bottom:12px">📩</div><div style="color:var(--text3)">Aucune demande. Les demandes du formulaire luxyra.fr apparaîtront ici.</div></div>';
  h+='<div class="table-wrap"><div class="table-header"><div class="table-title">📩 Depuis le site vitrine</div></div><div style="overflow-x:auto"><table><tr><th>Date</th><th>Établissement</th><th>Contact</th><th>Email</th><th>Tél</th><th>Ville</th><th>Métier</th><th>Plan</th><th>Statut</th><th>Actions</th></tr>';
  DEMANDES.forEach(function(d){
    var dt=d.created_at?new Date(d.created_at).toLocaleDateString("fr-FR",{day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit"}):"—";
    var stC=d.status==="new"?"var(--gold)":d.status==="contacted"?"var(--blue)":"var(--green)";
    var stL=d.status==="new"?"✨ Nouveau":d.status==="contacted"?"📞 Contacté":"✅ Traité";
    h+='<tr'+(d.status==="new"?' style="font-weight:600"':'')+'><td style="font-size:11px;font-family:var(--mono)">'+dt+'</td>';
    h+='<td>'+saEsc(d.nom_salon||d.nom_etablissement||"—")+'</td><td>'+saEsc(d.nom_contact||"—")+'</td>';
    h+='<td><a href="mailto:'+saEsc(d.email||"")+'">'+saEsc(d.email||"—")+'</a></td>';
    h+='<td>'+saEsc(d.telephone||"—")+'</td><td>'+saEsc(d.ville||"—")+'</td><td>'+saEsc(d.metier||"—")+'</td><td>'+saEsc(d.plan||"—")+'</td>';
    h+='<td><span style="color:'+stC+';font-size:12px;font-weight:700">'+saEsc(stL)+'</span></td>';
    h+='<td><div class="td-actions">';
    if(d.status==="new")h+='<button class="td-btn" data-lx-click="updDem(&#39;'+d.id+'&#39;,&#39;contacted&#39;)" title="Contacté">📞</button>';
    if(d.status!=="done")h+='<button class="td-btn" data-lx-click="updDem(&#39;'+d.id+'&#39;,&#39;done&#39;)" title="Traité">✅</button>';
    h+='<button class="td-btn" data-lx-click="createFromDem(&#39;'+d.id+'&#39;)" title="Envoyer un lien d’inscription" aria-label="Envoyer un lien d’inscription">✉️</button>';
    h+='<button class="td-btn" data-lx-click="delDem(&#39;'+d.id+'&#39;)" title="Supprimer" style="color:var(--red)">🗑️</button>';
    h+='</div></td></tr>';
  });
  h+='</table></div></div>';return h;
}

async function updDem(id,st){
  var _dm=DEMANDES.find(function(x){return x.id===id;})||{};
  var _ru=await _sb.from("demandes_essai").update({status:st}).eq("id",id).select("id");
  if(_ru.error||!_ru.data||!_ru.data.length){ (await lxAlert("❌ Statut non modifié : "+((_ru.error&&_ru.error.message)||"aucune ligne (droits ?)"))); return; }
  await lxJournal("DEMANDE_ESSAI_STATUT",{cible:"demandes_essai:"+id,details:_dm.nom_salon||_dm.nom_etablissement||"",avant:{status:_dm.status},apres:{status:st}});
  var labels={contacted:"📞 Marqué comme contacté",done:"✅ Marqué comme traité"};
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
  wrap.style.cssText="position:fixed;inset:0;z-index:99999;background:rgba(0,0,0,.7);backdrop-filter:blur(4px);display:flex;align-items:center;justify-content:center;padding:16px;animation:lxFadeIn .2s ease";
  wrap.onclick=function(e){if(e.target===wrap)_lxAdminCloseModal();};
  wrap.innerHTML=html;
  document.body.appendChild(wrap);
  lxDlgOuvert(wrap, wrap.firstElementChild);
  // Inject keyframes once
  if(!document.getElementById("lxAdminModalCss")){
    var st=document.createElement("style");st.id="lxAdminModalCss";
    st.textContent="@keyframes lxFadeIn{from{opacity:0}to{opacity:1}}@keyframes lxScaleIn{from{transform:scale(.95);opacity:0}to{transform:scale(1);opacity:1}}";
    document.head.appendChild(st);
  }
}
function _lxAdminShellHtml(opts){
  // opts: surtitle, title, body, footer, color
  var color = opts.color || "#c8a84e";
  var surtitle = opts.surtitle || "";
  var title = opts.title || "";
  var body = opts.body || "";
  var footer = opts.footer || "";
  var maxW = opts.maxWidth || "440px";
  return '<div style="background:radial-gradient(ellipse at top,#15101a 0%,#0a0a0e 70%);border-radius:14px;border:1px solid rgba(212,168,67,.3);position:relative;overflow:hidden;max-width:'+maxW+';width:100%;box-shadow:0 8px 40px rgba(0,0,0,.6);animation:lxScaleIn .25s ease" data-lx-click="event.stopPropagation()">'
    + '<div style="height:3px;background:linear-gradient(90deg,transparent,#a8862e 18%,'+color+' 50%,#a8862e 82%,transparent)"></div>'
    + '<div style="padding:24px 24px 22px">'
    + (surtitle ? '<div style="text-align:center;margin-bottom:6px;font-family:Georgia,serif;font-size:10px;color:rgba(212,168,67,.55);letter-spacing:5px;font-style:italic;text-transform:uppercase">'+surtitle+'</div>' : '')
    + (title ? '<h2 style="text-align:center;margin:0 0 18px;color:'+color+';font-family:Georgia,serif;font-weight:500;font-size:20px;letter-spacing:3px;text-transform:uppercase">'+title+'</h2>' : '')
    + '<div style="display:flex;align-items:center;justify-content:center;gap:14px;margin-bottom:20px">'
    +   '<div style="height:1px;background:linear-gradient(90deg,transparent,rgba(212,168,67,.5));flex:1"></div>'
    +   '<svg width="18" height="13" viewBox="0 0 22 16"><path d="M 11 1 L 12.2 6.5 L 18 8 L 12.2 9.5 L 11 15 L 9.8 9.5 L 4 8 L 9.8 6.5 Z" fill="'+color+'"/></svg>'
    +   '<div style="height:1px;background:linear-gradient(90deg,rgba(212,168,67,.5),transparent);flex:1"></div>'
    + '</div>'
    + body
    + (footer ? '<div style="margin-top:18px">'+footer+'</div>' : '')
    + '</div>'
    + '<div style="height:3px;background:linear-gradient(90deg,transparent,#a8862e 18%,'+color+' 50%,#a8862e 82%,transparent)"></div>'
    + '</div>';
}
// lxAdminAlert : Promise-based, 1 bouton OK
function lxAdminAlert(message, opts){
  opts = opts || {};
  return new Promise(function(resolve){
    var btnId = "lxAdminAlertOk_"+Date.now();
    var body = '<div style="text-align:center;font-size:14px;line-height:1.7;color:#d4d0ca;margin:0 0 8px;white-space:pre-wrap">'+(opts.html?message:escHtml(message))+'</div>';
    var footer = '<button id="'+btnId+'" style="width:100%;padding:12px;font-family:Georgia,serif;font-size:13px;letter-spacing:2px;text-transform:uppercase;background:linear-gradient(135deg,#c8a84e,#b8960f);color:#0a0a0a;border:none;border-radius:8px;cursor:pointer;font-weight:700">OK</button>';
    _lxAdminOpenModal(_lxAdminShellHtml({surtitle:opts.surtitle||"Luxyra Admin",title:opts.title||"Information",body:body,footer:footer,color:opts.color||"#c8a84e"}));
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
    var color = opts.danger ? "#e88080" : "#c8a84e";
    var okBg = opts.danger
      ? "linear-gradient(135deg,#c84e4e,#9f0e0e);color:#fff"
      : "linear-gradient(135deg,#c8a84e,#b8960f);color:#0a0a0a";
    var body = '<div style="text-align:center;font-size:14px;line-height:1.7;color:#d4d0ca;margin:0 0 8px;white-space:pre-wrap">'+(opts.html?message:escHtml(message))+'</div>';
    var footer = '<div style="display:flex;gap:10px">'
      + '<button id="'+noId+'" style="flex:1;padding:12px;font-family:Georgia,serif;font-size:13px;letter-spacing:1.5px;text-transform:uppercase;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.12);color:#fff;border-radius:8px;cursor:pointer">Annuler</button>'
      + '<button id="'+okId+'" style="flex:'+(opts.okFlex||"2")+';padding:12px;font-family:Georgia,serif;font-size:13px;letter-spacing:1.5px;text-transform:uppercase;background:'+okBg+';border:none;border-radius:8px;cursor:pointer;font-weight:700">'+(opts.okLabel||"Confirmer")+'</button>'
      + '</div>';
    // 27/12/2026 (M4) : option facultative, décochée ; lue dans opts.coche après « Confirmer »
    if(opts.option) body+='<label style="display:flex;gap:10px;align-items:flex-start;text-align:left;font-size:13px;line-height:1.5;color:#f0e6c8;margin:12px 0 4px;padding:10px 12px;border:1px solid rgba(212,168,67,.35);border-radius:8px;cursor:pointer"><input type="checkbox" id="'+okId+'_c" style="margin-top:3px;flex:none"><span>'+escHtml(opts.option)+'</span></label>';
    _lxAdminOpenModal(_lxAdminShellHtml({surtitle:opts.surtitle||"Confirmation requise",title:opts.title||"Action",body:body,footer:footer,color:color}));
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
function lxAlert(msg, o){ o=o||{}; return lxAdminAlert(String(msg==null?'':msg),{title:o.titre||'Information',surtitle:o.surtitre||'Luxyra Admin',color:o.couleur}); }
function lxConfirm(msg, o){ o=o||{}; var p={title:o.titre||'Confirmation',okLabel:o.ok||'Confirmer',danger:!!o.danger,surtitle:o.surtitre,option:o.option}; return lxAdminConfirm(String(msg==null?'':msg),p).then(function(v){ o.coche=!!(v&&p.coche); return v; }); }
function lxChoix(msg, choix, o){
  o=o||{};
  return new Promise(function(resolve){
    var id='lxCh_'+Date.now();
    var body='<div style="text-align:center;font-size:14px;line-height:1.6;color:#d4d0ca;margin:0 0 12px;white-space:pre-wrap">'+saEsc(msg||'')+'</div>'
      +'<div id="'+id+'" style="display:flex;flex-direction:column;gap:8px">'
      +(choix||[]).map(function(c,i){ return '<button data-i="'+i+'" style="min-height:44px;padding:10px 14px;border-radius:8px;border:1px solid rgba(212,168,67,.35);background:rgba(212,168,67,.08);color:#f0e6c8;font-size:14px;text-align:left;cursor:pointer">'+saEsc(c[1])+'</button>'; }).join('')
      +'<button data-i="-1" style="min-height:44px;padding:10px 14px;border-radius:8px;border:1px solid rgba(255,255,255,.12);background:rgba(255,255,255,.05);color:#fff;font-size:13px;cursor:pointer">Annuler</button></div>';
    _lxAdminOpenModal(_lxAdminShellHtml({surtitle:o.surtitre||'Choisir',title:o.titre||'Choix',body:body,footer:'',color:'#c8a84e'}));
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
    var champ=multi?'<textarea id="'+id+'_v" rows="5" style="width:100%;box-sizing:border-box;padding:10px 12px;border-radius:8px;border:1px solid rgba(212,168,67,.35);background:#111;color:#f0e6c8;font-size:14px;resize:vertical">'+saEsc(defaut==null?'':defaut)+'</textarea>'
      :'<input id="'+id+'_v" value="'+saEsc(defaut==null?'':defaut)+'" style="width:100%;box-sizing:border-box;min-height:44px;padding:10px 12px;border-radius:8px;border:1px solid rgba(212,168,67,.35);background:#111;color:#f0e6c8;font-size:15px">';
    var body='<div style="font-size:14px;line-height:1.6;color:#d4d0ca;margin:0 0 12px;white-space:pre-wrap">'+saEsc(msg||'')+'</div>'+champ;
    var footer='<div style="display:flex;gap:10px"><button id="'+id+'_n" style="flex:1;min-height:44px;border-radius:8px;border:1px solid rgba(255,255,255,.12);background:rgba(255,255,255,.05);color:#fff;cursor:pointer">Annuler</button><button id="'+id+'_o" style="flex:2;min-height:44px;border-radius:8px;border:none;background:linear-gradient(135deg,#c8a84e,#b8960f);color:#0a0a0a;font-weight:700;cursor:pointer">'+saEsc(o.ok||'Valider')+'</button></div>';
    _lxAdminOpenModal(_lxAdminShellHtml({surtitle:o.surtitre||'Luxyra Admin',title:o.titre||'Saisie',body:body,footer:footer,color:'#c8a84e'}));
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
  try{
    var z=document.getElementById('lxToasts');
    if(!z){ z=document.createElement('div'); z.id='lxToasts'; z.setAttribute('role','status'); z.setAttribute('aria-live','polite'); document.body.appendChild(z); }
    var t=document.createElement('div'); t.className='lx-toast'+(type==='error'?' err':(type==='success'?' ok':''));
    t.textContent=String(msg==null?'':msg); z.appendChild(t);
    setTimeout(function(){ t.style.opacity='0'; setTimeout(function(){ if(t.parentNode) t.parentNode.removeChild(t); },300); }, type==='error'?6000:3200);
  }catch(_){}
}

function rMigrations(){
  var h='<div class="topbar" style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px"><h1 style="margin:0">Migrations <span>'+MIGRATIONS.length+'</span></h1>';
  h+='<button class="tb-btn" data-lx-click="lxTestMigrationPush()" style="background:rgba(212,168,67,.08);border-color:rgba(212,168,67,.3);color:var(--gold);font-size:12px">🧪 Tester push notification</button>';
  h+='</div>'+lxListeErreur("migrations","demandes de migration");
  if(!MIGRATIONS.length)return window._LECT.migrations?h:h+'<div class="card" style="text-align:center;padding:40px"><div style="font-size:36px;margin-bottom:12px">📥</div><div style="color:var(--text3)">Aucune demande de migration. Les demandes du formulaire <strong>/migration</strong> et de l\'app salon (Settings → Migration) apparaîtront ici.</div></div>';

  // Stats compactes
  var counts={new:0,contacted:0,in_progress:0,completed:0,cancelled:0};
  MIGRATIONS.forEach(function(m){if(counts[m.status]!==undefined)counts[m.status]++;});
  h+='<div style="display:flex;gap:10px;margin-bottom:16px;flex-wrap:wrap">';
  h+='<div class="card" style="flex:1;min-width:120px;padding:14px"><div style="font-size:11px;color:var(--text3);text-transform:uppercase;letter-spacing:1px">✨ Nouvelles</div><div style="font-size:24px;font-weight:700;color:var(--gold)">'+counts.new+'</div></div>';
  h+='<div class="card" style="flex:1;min-width:120px;padding:14px"><div style="font-size:11px;color:var(--text3);text-transform:uppercase;letter-spacing:1px">📞 Contactés</div><div style="font-size:24px;font-weight:700;color:var(--blue)">'+counts.contacted+'</div></div>';
  h+='<div class="card" style="flex:1;min-width:120px;padding:14px"><div style="font-size:11px;color:var(--text3);text-transform:uppercase;letter-spacing:1px">🔧 En cours</div><div style="font-size:24px;font-weight:700;color:var(--orange)">'+counts.in_progress+'</div></div>';
  h+='<div class="card" style="flex:1;min-width:120px;padding:14px"><div style="font-size:11px;color:var(--text3);text-transform:uppercase;letter-spacing:1px">✅ Complétées</div><div style="font-size:24px;font-weight:700;color:var(--green)">'+counts.completed+'</div></div>';
  h+='</div>';

  // Labels lisibles
  var SOURCE_LABELS={"caisse-salon":"Caisse salon","reservation-online":"Plateforme résa","planning":"Planning/agenda","excel":"Excel/CSV","papier":"Papier","autre":"Autre"};
  var STATUS_LABELS={"new":"✨ Nouveau","contacted":"📞 Contacté","in_progress":"🔧 En cours","completed":"✅ Complété","cancelled":"🚫 Annulé"};
  var STATUS_COLORS={"new":"var(--gold)","contacted":"var(--blue)","in_progress":"var(--orange)","completed":"var(--green)","cancelled":"var(--red)"};
  var SCOPE_META={
    clients:    {icon:"👤", label:"Fiche client"},
    fiches_tech:{icon:"📋", label:"Fiches techniques"},
    photos:     {icon:"📷", label:"Photos clients"},
    rdvs:       {icon:"📅", label:"Historique RDV"},
    archives:   {icon:"📚", label:"Anciennes factures (archive)"},
    fidelite:   {icon:"⭐", label:"Programme fidélité"},
    abos:       {icon:"💳", label:"Cartes abonnement"}
  };
  function renderScopeIcons(scope){
    if(!scope || typeof scope!=="object") return '<span style="color:var(--text3);font-size:11px">—</span>';
    var html='<div style="display:flex;gap:4px;flex-wrap:wrap">';
    Object.keys(SCOPE_META).forEach(function(k){
      var meta=SCOPE_META[k];
      var on=!!scope[k];
      html+='<span title="'+(on?"✓ ":"✗ ")+meta.label+'" style="display:inline-block;font-size:14px;line-height:1;padding:2px;'+(on?"":"opacity:.18;filter:grayscale(1)")+'">'+meta.icon+'</span>';
    });
    html+='</div>';
    return html;
  }

  h+='<div class="table-wrap"><div class="table-header"><div class="table-title">📥 Toutes les demandes</div></div><div style="overflow-x:auto"><table>';
  h+='<tr><th>Date</th><th>Établissement</th><th>Source</th><th>Contact</th><th>Volume</th><th>Périmètre</th><th>Origine</th><th>Statut</th><th>Actions</th></tr>';
  MIGRATIONS.forEach(function(m){
    var dt=m.created_at?new Date(m.created_at).toLocaleDateString("fr-FR",{day:"2-digit",month:"2-digit",year:"2-digit",hour:"2-digit",minute:"2-digit"}):"—";
    var sourceLbl=(SOURCE_LABELS[m.source_type]||saEsc(m.source_type||"—"));
    if(m.source_software_name)sourceLbl+=' <span style="font-size:10px;color:var(--text3)">('+escHtml(m.source_software_name)+')</span>';
    var stC=STATUS_COLORS[m.status]||"var(--text2)";
    var stL=STATUS_LABELS[m.status]||m.status;
    var origin=m.salon_id?'<span title="Demande depuis l\'app (salon abonné, ID '+saEsc(m.salon_id)+')" style="color:var(--gold);font-size:11px;font-weight:700">🔐 App</span>':'<span title="Demande publique" style="color:var(--text3);font-size:11px">🌐 Public</span>';
    h+='<tr'+(m.status==="new"?' style="font-weight:600"':'')+'>';
    h+='<td style="font-size:11px;font-family:var(--mono);white-space:nowrap">'+dt+'</td>';
    h+='<td><div style="font-weight:600">'+escHtml(m.salon_name)+'</div></td>';
    h+='<td style="font-size:13px">'+sourceLbl+'</td>';
    h+='<td style="font-size:12px"><a href="mailto:'+escHtml(m.email)+'" style="color:var(--gold)">'+escHtml(m.email)+'</a><br><a href="tel:'+escHtml(m.phone)+'" style="color:var(--text2)">'+escHtml(m.phone)+'</a></td>';
    h+='<td style="font-size:12px">'+escHtml(m.client_count_range||"—")+'</td>';
    h+='<td>'+renderScopeIcons(m.data_scope)+'</td>';
    h+='<td>'+origin+'</td>';
    h+='<td><span style="color:'+stC+';font-size:12px;font-weight:700;white-space:nowrap">'+saEsc(stL)+'</span></td>';
    h+='<td><div class="td-actions" style="flex-wrap:wrap;gap:4px">';
    if(m.message)h+='<button class="td-btn" data-lx-click="showMigrationMessage(&#39;'+m.id+'&#39;)" title="Voir le message">💬</button>';
    if(m.status==="new")h+='<button class="td-btn" data-lx-click="updMig(&#39;'+m.id+'&#39;,&#39;contacted&#39;)" title="Marquer contacté">📞</button>';
    if(m.status==="new"||m.status==="contacted")h+='<button class="td-btn" data-lx-click="updMig(&#39;'+m.id+'&#39;,&#39;in_progress&#39;)" title="Démarrer migration">🔧</button>';
    if(m.status!=="completed")h+='<button class="td-btn" data-lx-click="updMig(&#39;'+m.id+'&#39;,&#39;completed&#39;)" title="Marquer complété (retire l\'entrée du menu app de l’établissement)" style="background:rgba(76,175,80,.15);color:var(--green)">✅</button>';
    if(m.status!=="cancelled"&&m.status!=="completed")h+='<button class="td-btn" data-lx-click="updMig(&#39;'+m.id+'&#39;,&#39;cancelled&#39;)" title="Annuler" style="color:var(--text3)">🚫</button>';
    h+='<button class="td-btn" data-lx-click="delMig(&#39;'+m.id+'&#39;)" title="Supprimer" style="color:var(--red)">🗑️</button>';
    h+='</div></td></tr>';
  });
  h+='</table></div></div>';
  return h;
}

function showMigrationMessage(id){
  var m=MIGRATIONS.find(function(x){return x.id===id;});if(!m)return;
  var msgHtml=m.message?escHtml(m.message):"<em style='color:rgba(255,255,255,.4)'>Aucun message rédigé par le client</em>"; // 31/10 contre-audit : plus de balises réactivées
  var html='<div style="text-align:left;font-size:14px;line-height:1.7;color:#d4d0ca;background:rgba(0,0,0,.25);border:1px solid rgba(212,168,67,.15);border-radius:10px;padding:14px;white-space:pre-wrap;font-family:-apple-system,Segoe UI,sans-serif">'+msgHtml+'</div>'
    +'<div style="margin-top:10px;font-size:11px;color:rgba(255,255,255,.4);text-align:center;letter-spacing:1px">— '+escHtml(m.salon_name)+' —</div>';
  lxAdminAlert(html,{html:true,surtitle:"Message du client",title:"Précisions"});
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
  if(!m){await lxAdminAlert("Demande introuvable",{title:"Erreur",color:"#e88080"});return;}

  var confirmCfg={
    contacted:{title:"Contact effectué",okLabel:"📞 Marquer contacté",msg:"Marquer cette demande comme CONTACTÉE ?\n\nC'est noté à des fins de suivi interne, l’établissement n'est pas notifié."},
    in_progress:{title:"Démarrer migration",okLabel:"🔧 Démarrer",msg:"Démarrer la migration pour\n"+m.salon_name+" ?\n\nLe salon continue de voir « Migration en cours » dans son app."},
    completed:{title:"Marquer complété",okLabel:"✅ Compléter",msg:"Marquer la migration COMPLÉTÉE ?\n\n→ L'entrée « Migration » disparaît du menu Paramètres de l'app de l’établissement.\n→ L’établissement est notifié au prochain reload."},
    cancelled:{title:"Annuler la demande",okLabel:"🚫 Annuler",danger:true,msg:"Annuler cette demande ?\n\n→ Le statut côté app de l’établissement est retiré.\n→ L’établissement pourra refaire une nouvelle demande."},
  };
  var c = confirmCfg[st];
  if(c){
    var ok = await lxAdminConfirm(c.msg,{title:c.title,okLabel:c.okLabel,danger:c.danger,surtitle:"Action sur la demande"});
    if(!ok)return;
  }

  try {
    var u1=await _sb.from("migration_requests").update({status:st,status_updated_at:new Date().toISOString()}).eq("id",id);
    if(u1.error){await lxAdminAlert("Erreur update demande : "+u1.error.message,{title:"Échec",color:"#e88080"});return;}
    lxJournal("MIGRATION_STATUT",{salon:m.salon_id||null,cible:"migration_requests:"+id,details:m.salon_name||"",avant:{status:m.status},apres:{status:st}});

    // Synchro config_json salon : completed → "completed" ; cancelled → null
    if(m.salon_id && (st==="completed"||st==="cancelled")){
      var newCfgStatus = st==="completed" ? "completed" : null;
      var sync = await _migSyncSalonConfig(m.salon_id, newCfgStatus);
      if(!sync.ok){
        await lxAdminAlert("Statut mis à jour mais sync salon échouée : "+sync.err,{title:"Sync partielle",color:"#e88080"});
        await loadMigrations();render();
        return;
      }
    }

    var labels={
      contacted:{t:"📞 Contact noté",b:"La demande est marquée comme contactée."},
      in_progress:{t:"🔧 Migration démarrée",b:"L’établissement voit « Migration en cours » dans son app."},
      completed:{t:"✅ Migration complétée",b:"L'entrée « Migration » disparaît du menu Paramètres de l'app de l’établissement."},
      cancelled:{t:"🚫 Demande annulée",b:"L’établissement peut refaire une nouvelle demande quand il le souhaite."},
    };
    var lbl=labels[st];
    if(lbl) await lxAdminAlert(lbl.b,{title:lbl.t,surtitle:"Statut mis à jour"});
    await loadMigrations();render();
  } catch(e){
    await lxAdminAlert("Erreur : "+e.message,{title:"Échec",color:"#e88080"});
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
        title:"📥 Test push migration",
        body:"Si tu vois ceci sur ton téléphone, le canal Migration est opérationnel ✓",
        url:"https://admin.luxyra.fr/?tab=salons&sub=migrations",
        target_user_id:_uid
      })
    });
    var j = await r.json();
    if(j.sent>0){
      await lxAdminAlert("📲 "+j.sent+" notification"+(j.sent>1?"s":"")+" envoyée"+(j.sent>1?"s":"")+" à votre/vos appareil"+(j.sent>1?"s":"")+".\n\nSi rien ne s'affiche dans les prochaines secondes :\n• Vérifiez que les notifications de luxyra.fr sont autorisées sur le téléphone\n• Vérifiez que le toggle 'events_migration' est ON\n• Vérifiez que le téléphone n'est pas en mode 'Ne pas déranger'",{title:"Push envoyé",surtitle:"Test canal migration"});
    } else if(j.failed>0){
      await lxAdminAlert("Aucune notification reçue. "+j.failed+" appareil"+(j.failed>1?"s ont":" a")+" échoué (sans doute expiré).\n\n→ Allez dans Croissance & réglages › Réglages & notifications pour réactiver vos appareils.",{title:"Échec d'envoi",color:"#e88080"});
    } else {
      await lxAdminAlert("Aucun appareil souscrit pour les notifs Migration.\n\n→ Activez les notifications push depuis Croissance & réglages › Réglages & notifications.",{title:"Aucun appareil",color:"#f39c12"});
    }
  } catch(e){
    await lxAdminAlert("Erreur lors du test : "+e.message,{title:"Échec",color:"#e88080"});
  }
}
window.lxTestMigrationPush = lxTestMigrationPush;

async function delMig(id){
  var m=MIGRATIONS.find(function(x){return x.id===id;});
  if(!m){await lxAdminAlert("Demande introuvable",{title:"Erreur",color:"#e88080"});return;}

  var msg = "Supprimer définitivement la demande de\n"+m.salon_name+" ?\n\nAction irréversible — la trace en historique est perdue.";
  if(m.salon_id) msg += "\n\nLe statut « Migration en cours » sera également retiré de l'app de l’établissement (si présent).";
  var ok = await lxAdminConfirm(msg,{title:"Suppression définitive",okLabel:"🗑️ Supprimer",danger:true,surtitle:"Action irréversible"});
  if(!ok)return;

  try {
    // Cleanup config_json du salon AVANT suppression (si liée à un salon)
    if(m.salon_id){
      var sync = await _migSyncSalonConfig(m.salon_id, null);
      if(!sync.ok){
        var keepGoing = await lxAdminConfirm("Erreur sync salon : "+sync.err+"\n\nSupprimer quand même la demande ?",{title:"Sync échouée",okLabel:"Supprimer quand même",danger:true});
        if(!keepGoing)return;
      }
    }
    var d=await _sb.from("migration_requests").delete().eq("id",id);
    if(d.error){await lxAdminAlert("Erreur suppression : "+d.error.message,{title:"Échec",color:"#e88080"});return;}
    lxJournal("MIGRATION_SUPPRIMEE",{salon:m.salon_id||null,cible:"migration_requests:"+id,avant:{salon_name:m.salon_name,status:m.status}});
    await loadMigrations();render();
    await lxAdminAlert("La demande a été supprimée définitivement.",{title:"🗑️ Suppression effectuée",surtitle:"Confirmation"});
  } catch(e){
    await lxAdminAlert("Erreur : "+e.message,{title:"Échec",color:"#e88080"});
  }
}

async function delDem(id){
  if(!(await lxConfirm("Supprimer cette demande ?")))return;
  var _dd=DEMANDES.find(function(x){return x.id===id;})||{};
  var _rd=await _sb.from("demandes_essai").delete().eq("id",id).select("id");
  if(_rd.error||!_rd.data||!_rd.data.length){ (await lxAlert("❌ Demande non supprimée : "+((_rd.error&&_rd.error.message)||"aucune ligne (droits ?)"))); return; }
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
  h+='<div class="kpi"><div class="kpi-label">Revenu mensuel</div><div class="kpi-value" style="color:var(--gold)">'+fmtM(R.total)+'</div><div class="kpi-sub">'+saEsc(R.abonnements)+' abonnement'+(R.abonnements>1?'s facturés':' facturé')+', remises déduites'+(R.impayes?' · dont '+fmtM(R.impayes)+' impayés':'')+'<br>Tarif avant remise : '+fmtM(R.avant_remise)+'</div><div class="kpi-icon">💰</div></div>';
  h+='<div class="kpi"><div class="kpi-label">Projection sur 12 mois</div><div class="kpi-value" style="color:var(--green)">'+fmtM(R.total*12)+'</div><div class="kpi-sub">revenu mensuel × 12</div><div class="kpi-icon">📈</div></div>';
  h+='<div class="kpi"><div class="kpi-label">Revenu moyen par abonnement</div><div class="kpi-value">'+fmtM(R.abonnements?Math.round(R.total/R.abonnements*100)/100:0)+'</div><div class="kpi-sub">non comptés : '+saEsc(R.mois_offerts)+' en mois offerts, '+saEsc(R.en_pause)+' en pause</div><div class="kpi-icon">🏠</div></div></div>';
  h+='<div class="chart-card"><div class="chart-title">💰 Revenu mensuel par formule</div>';
  var reste=R.total;
  PLANS.forEach(function(p){
    var rev=0; SALONS.forEach(function(s){ if(s.plan===p.id) rev+=Number(R.par[s.id])||0; }); rev=Math.round(rev*100)/100; reste-=rev;
    var pct=R.total>0?Math.round(rev/R.total*100):0;
    h+='<div class="chart-bar-row"><div class="chart-bar-label">'+saEsc(p.nom)+' ('+saEsc(p.prix)+'€)</div><div class="chart-bar-track"><div class="chart-bar-fill" style="width:'+pct+'%;background:'+p.couleur+'">'+fmtM(rev)+'</div></div><div class="chart-bar-val">'+pct+'%</div></div>';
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
  h+='<div class="chart-card"><div class="chart-title">📊 Revenu mensuel — 12 derniers mois <span style="font-size:11px;color:var(--text3);font-weight:400">relevé le 1er de chaque mois, au tarif avant remise</span></div><div id="lxMrrChart">'+svgMRR(mrr12())+'</div></div>';
  setTimeout(loadMrrHistory, 60);
  // 2026-10-15 : la « simulation de croissance » (+5 comptes Pro / mois, chiffre inventé) est remplacée par la
  // croissance RÉELLE : inscriptions et passages au payant par mois, et tendance mesurée du revenu.
  h+='<div class="chart-card"><div class="chart-title">📈 Croissance réelle <span style="font-size:11px;color:var(--text3);font-weight:400">6 derniers mois, données mesurées</span></div><div id="lxCroissance">'+lxCroissanceReelle()+'</div></div>';
  h+='<div class="chart-card"><div class="chart-title">🔄 Départs & mouvements du revenu mensuel <span style="font-size:11px;color:var(--text3);font-weight:400">(mois sur mois, données réelles mesurées)</span></div><div id="lxMrrMovements"><div style="color:var(--text3);font-size:13px">Chargement…</div></div></div>';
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
  mois.forEach(function(m){ h+='<div class="chart-bar-row"><div class="chart-bar-label">'+saEsc(m.l)+'</div><div class="chart-bar-track"><div class="chart-bar-fill" style="width:'+Math.max(m.ins?6:0,Math.round(m.ins*100/max))+'%;background:linear-gradient(90deg,var(--gold),var(--green))">'+(m.ins?saEsc(m.ins)+' inscrit(s)':'')+'</div></div><div class="chart-bar-val" style="width:110px">'+saEsc(m.pay)+' payant(s)</div></div>'; });
  var hist=window._mrrHist||{}, ks=Object.keys(hist).sort(), vals=ks.map(function(k){return Number(hist[k])||0;});
  var nz=vals.filter(function(v){return v>0;}).length;
  if(ks.length>=3 && nz>=2){
    var n=Math.min(6,vals.length), pente=(vals[vals.length-1]-vals[vals.length-n])/(n-1);
    h+='<div style="font-size:12px;color:var(--text2);margin-top:10px">Tendance mesurée du revenu : <b style="color:'+(pente>=0?'var(--green)':'var(--red)')+'">'+(pente>=0?'+':'')+fmtM(Math.round(pente*100)/100)+' / mois</b> en moyenne sur '+n+' relevés. Au même rythme : '+fmtM(Math.max(0,vals[vals.length-1]+pente*6))+' dans 6 mois (projection de la tendance réelle, pas une promesse).</div>';
  } else {
    h+='<div style="font-size:12px;color:var(--text3);margin-top:10px">Pas encore de projection : il faut au moins 2 relevés mensuels avec un revenu (aujourd\'hui : '+saEsc(nz)+'). La tendance s\'affichera automatiquement.</div>';
  }
  h+='<div style="font-size:11px;color:var(--text3);margin-top:4px">« payant(s) » = établissements inscrits ce mois-là qui paient aujourd\'hui.</div>';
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
    if(snaps.length<2){ box.innerHTML='<div style="color:var(--text3);font-size:13px">Disponible dès 2 mois mesurés (le suivi mensuel a démarré en mai 2026). Le 2e point sera relevé le 1er du mois prochain.</div>'; return; }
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
    if(payStart===0 && mNew===0){ box.innerHTML='<div style="color:var(--text3);font-size:13px">Aucun établissement payant sur la période — rien à décomposer. Ce bloc s\'activera dès les premiers abonnements payants.</div>'; return; }
    function row(lbl,val,col){ return '<div class="chart-bar-row"><div class="chart-bar-label">'+lbl+'</div><div class="chart-bar-val" style="color:'+col+';font-family:var(--mono)">'+(val>=0?'+':'')+fmtM(val)+'</div></div>'; }
    var html='<div style="font-size:12px;color:var(--text3);margin-bottom:10px">'+_ymLabel(prev.snapshot_month)+' → '+_ymLabel(cur.snapshot_month)+'</div>';
    html+=row('🆕 Nouveau',mNew,'var(--green)');
    html+=row('⬆️ Expansion',mExp,'var(--green)');
    html+=row('⬇️ Contraction',-mContr,'var(--orange)');
    html+=row('❌ Churn',-mChurn,'var(--red)');
    html+='<div style="border-top:1px solid var(--border);margin-top:8px;padding-top:8px">'+row('= Variation nette',net,net>=0?'var(--gold)':'var(--red)')+'</div>';
    html+='<div style="font-size:12px;color:var(--text2);margin-top:12px">Taux de départ : <strong style="color:'+(churnRate>5?'var(--red)':'var(--green)')+'">'+String(churnRate).replace('.',',')+' %</strong> <span style="color:var(--text3)">('+nChurn+' / '+payStart+' établissements payants en début de période)</span></div>';
    box.innerHTML=html;
  }catch(e){ box.innerHTML='<div style="color:var(--red);font-size:13px">Erreur : '+saEsc(String((e&&e.message)||e))+'</div>'; }
}

// ===== PACKS SMS =====
// ============================================================
// SMS — GESTION PRO (2026-10-09) : tableau de bord, par salon, réglages
// ============================================================
window._smsOnglet = window._smsOnglet || "dash";
var SMS_CTX = {rappel_24h:"Rappels 24 h",rappel_2h:"Rappels 2 h",confirmation_rdv:"Confirmations RDV",confirmation_rdv_groupe:"Confirmations (groupe)",campagne:"Campagnes",custom:"Messages manuels",anniversaire:"Anniversaires",autre:"Autres"};
function rSMS(){
  var t=window._smsOnglet;
  var h='<div style="display:flex;gap:6px;margin-bottom:14px">'+[["dash","📊 Tableau de bord"],["salons","🏠 Par établissement"],["reglages","⚙️ Réglages & packs"]].map(function(o){return '<button class="tf-btn'+(t===o[0]?' active':'')+'" data-lx-click="lxPoserRendre(\'_smsOnglet\',\''+saJs(o[0])+'\')">'+o[1]+'</button>';}).join("")+'</div>';
  if(t==="reglages") return h+smsFormReglages()+rSMSReglages();
  setTimeout(smsCharger,0);
  return h+'<div id="smsZone" style="color:var(--text2)">Chargement…</div>';
}
async function smsCharger(){
  var el=document.getElementById("smsZone"); if(!el) return;
  var r=await _sb.rpc("admin_sms_stats"); if(r.error){ el.innerHTML='<div style="color:var(--red)">❌ '+saEsc(r.error.message)+'</div>'; return; }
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
  h+=saCarte("SMS facturés ce mois",smsFactures,ceMois.brevo+" message(s) · + "+ceMois.natif+" via téléphone (gratuits)"+(Number(cm.rembourses)?" · "+cm.rembourses+" rendu(s) après échec":""));
  h+=saCarte("Coût Brevo du mois",cout!=null?saE(cout):"?",C.cout!=null?"à "+C.cout.toLocaleString("fr-FR")+" € / SMS":"coût unitaire à renseigner (Réglages)");
  h+=saCarte("Packs vendus ce mois",saE(packs.eur||0),(packs.nb||0)+" pack(s) · "+(packs.sms||0)+" SMS","var(--gold)");
  h+=saCarte("Marge brute du mois",cout!=null?saE((packs.eur||0)-cout):"?","packs vendus − coût Brevo",cout!=null&&((packs.eur||0)-cout)<0?"var(--red)":"var(--green)");
  h+=saCarte("Salons Pro sous "+C.seuil+" SMS",bas.length,bas.map(function(s){return saEsc(s.nom)+" ("+saEsc(s.credits)+")";}).join(", ")||"aucun",bas.length?"var(--orange)":null);
  h+='</div>';
  // 2026-10-15 : crédits restants du compte Brevo Luxyra face aux crédits vendus aux établissements
  h+='<div class="card" style="margin-bottom:14px"><h3>💳 Crédits Brevo</h3><div id="brevoCredits" style="font-size:13px;color:var(--text2)">Chargement…</div></div>';
  setTimeout(function(){ brevoCharger(false); },10);
  // 2026-10-10 : distribution des SMS (accusés de réception Brevo) + rapprochement quotidien Luxyra/Brevo
  var lv=d.livraison_30j||{}, rap=null; try{ rap=d.rapprochement?JSON.parse(d.rapprochement):null; }catch(e){}
  h+='<div class="card" style="margin-bottom:14px"><h3>📬 Distribution (30 derniers jours)</h3><div style="display:flex;gap:14px;flex-wrap:wrap;font-size:13px;margin-top:6px">'
    +'<span>✅ Livrés : <b>'+saEsc(lv.livre||0)+'</b></span><span>📤 Envoyés (accusé en attente) : <b>'+((lv.envoye||0)+(lv.en_attente||0))+'</b></span><span style="color:'+((lv.echec||0)?'var(--red)':'inherit')+'">❌ Non distribués : <b>'+saEsc(lv.echec||0)+'</b></span><span>↩️ Crédits rendus aux établissements : <b>'+saEsc(d.rembourses_30j||0)+'</b></span></div>';
  if(rap) h+='<div style="font-size:12px;color:var(--text2);margin-top:8px">Contrôle du '+saEsc(rap.jour)+' : Luxyra '+saEsc(rap.luxyra)+' envoi(s) · Brevo '+(rap.brevo==null?'?':saEsc(rap.brevo))+(rap.brevo!=null&&rap.brevo!==rap.luxyra?' <b style="color:var(--orange)">écart</b>':' ✓')+(rap.soldeBrevo!=null?' · solde du compte Brevo Luxyra : <b style="color:'+(rap.soldeBrevo<200?'var(--red)':'inherit')+'">'+saEsc(rap.soldeBrevo)+'</b> crédits':'')+'</div>';
  else h+='<div style="font-size:12px;color:var(--text3);margin-top:8px">Le contrôle Luxyra ↔ Brevo tourne chaque matin vers 10 h (premier résultat demain).</div>';
  h+='</div>';
  // Revenus SMS sur 12 mois : ventes de packs (Stripe) face au coût Brevo
  h+='<div class="card" style="margin-bottom:14px"><h3>💶 Revenus SMS (12 mois)</h3><div id="smsRevenus" style="font-size:13px;color:var(--text2)">Chargement des ventes Stripe…</div></div>';
  setTimeout(function(){ smsChargerRevenus(d); },20);
  // 30 derniers jours (barres)
  var jours={}; (d.par_jour||[]).forEach(function(x){jours[x.jour]=x;});
  var max=1, L=[]; for(var i=29;i>=0;i--){ var dt=lxJourParis(Date.now()-i*86400000); var v=jours[dt]||{brevo:0,natif:0}; L.push([dt,v]); max=Math.max(max,v.brevo+v.natif); }
  h+='<div class="card" style="margin-bottom:14px"><h3>📈 30 derniers jours</h3><div style="display:flex;align-items:flex-end;gap:3px;height:120px;margin-top:10px">';
  L.forEach(function(p){ var v=p[1], hb=Math.round(v.brevo/max*110), hn=Math.round(v.natif/max*110); h+='<div title="'+new Date(p[0]).toLocaleDateString("fr-FR")+' : '+v.brevo+' Brevo, '+v.natif+' téléphone" style="flex:1;display:flex;flex-direction:column;justify-content:flex-end"><div style="height:'+hn+'px;background:#64b5f6"></div><div style="height:'+hb+'px;background:var(--gold);border-radius:3px 3px 0 0"></div></div>'; });
  h+='</div><div style="font-size:11px;color:var(--text3);margin-top:6px"><span style="color:var(--gold)">■</span> Brevo (payants) &nbsp; <span style="color:#64b5f6">■</span> téléphone de l’établissement (gratuits)</div></div>';
  // Par type ce mois
  var ctx=d.par_contexte_mois||{}; var kk=Object.keys(ctx).sort(function(a,b){return ctx[b]-ctx[a];});
  h+='<div class="card" style="margin-bottom:14px"><h3>🏷 Par type ce mois</h3>'+(kk.length?kk.map(function(k){return '<div style="display:flex;justify-content:space-between;padding:4px 0;border-top:1px solid var(--border);font-size:13px"><span>'+saEsc(SMS_CTX[k]||k)+'</span><b>'+saEsc(ctx[k])+'</b></div>';}).join(""):'<div style="font-size:12px;color:var(--text3)">Aucun SMS ce mois</div>')+'</div>';
  // 12 mois
  h+='<div class="card"><h3>📅 12 derniers mois</h3>'+(mois.length?mois.slice().reverse().map(function(m){return '<div style="display:flex;justify-content:space-between;padding:4px 0;border-top:1px solid var(--border);font-size:13px"><span>'+saEsc(m.mois)+'</span><span>'+saEsc(m.brevo)+' Brevo'+(m.natif?' · '+saEsc(m.natif)+' téléphone':'')+(C.cout!=null?' · coût '+saE(m.brevo*C.cout):'')+'</span></div>';}).join(""):'<div style="font-size:12px;color:var(--text3)">—</div>')+'</div>';
  return h;
}
async function smsChargerRevenus(d){
  var el=document.getElementById("smsRevenus"); if(!el) return;
  var C=smsCfg(), r=await saApi({op:"sms_revenus"});
  if(r.error){ el.innerHTML='<span style="color:var(--red)">'+saEsc(r.error)+'</span>'; return; }
  var part=r.incomplet?'<div style="font-size:13px;color:var(--orange);margin-bottom:8px">Ventes trop nombreuses : une partie seulement a été lue. Les montants ci-dessous sont trop bas.</div>':'';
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
    h+='<tr><td>'+m+'</td><td>'+(p.nb?saEsc(p.nb)+' ('+saEsc(p.sms)+' SMS)':'—')+'</td><td>'+saE(p.eur)+'</td><td>'+nbs+(reel?'':' <span title="avant le 09/10/2026 : nombre de messages, un message long a pu compter double" style="color:var(--text3)">≈</span>')+'</td><td>'+(cout!=null?saE(cout):'?')+'</td><td style="font-weight:800;color:'+(marge==null?'inherit':marge<0?'var(--red)':'var(--green)')+'">'+(marge!=null?saE(marge):'?')+'</td></tr>';
  });
  var mT=C.cout!=null?T.eur-T.cout:null;
  h+='<tr style="font-weight:900"><td>Total</td><td>'+T.nb+'</td><td>'+saE(T.eur)+'</td><td>'+T.sms+'</td><td>'+(C.cout!=null?saE(T.cout):'?')+'</td><td style="color:'+(mT==null?'inherit':mT<0?'var(--red)':'var(--green)')+'">'+(mT!=null?saE(mT):'?')+'</td></tr></table></div>';
  h+='<div style="font-size:11px;color:var(--text3);margin-top:6px">Encaissé = montant payé par les établissements pour les packs (Stripe). Coût = SMS facturés × '+(C.cout!=null?C.cout.toLocaleString("fr-FR")+' €':'coût unitaire à renseigner dans Réglages')+'. Les 30 SMS inclus chaque mois dans le forfait Pro sont comptés dans le coût mais payés par l\'abonnement, d\'où une marge des packs parfois négative. ≈ : mois antérieurs au comptage exact.</div>';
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
  var btn='<button class="dp-btn" style="font-size:11px;padding:4px 9px" data-lx-click="brevoCharger(true)">🔄 Actualiser</button>';
  if(d.error){
    el.innerHTML='<div style="color:var(--red)">❌ '+saEsc(d.error)+'</div><div style="margin-top:8px">'+btn+'</div>'+brevoFormRatio(C);
    return;
  }
  var nf=function(n){ return (Number(n)||0).toLocaleString("fr-FR"); };
  var credits=d.smsCredits, smsFr=credits!=null?Math.floor(credits/C.ratio):null;
  // Crédits SMS vendus aux établissements = solde total encore dû (salons.sms_credits)
  var vendus=0, nbSal=0; (SALONS||[]).forEach(function(s){ var v=Number(s.smsCredits)||0; if(v>0){ vendus+=v; nbSal++; } });
  var bas=smsFr!=null&&smsFr<C.seuil, manque=smsFr!=null&&smsFr<vendus;
  h+='<div style="display:flex;gap:10px;flex-wrap:wrap;margin:6px 0 10px">';
  h+=saCarte("Crédits SMS Brevo",credits==null?"?":saEsc(nf(credits)),credits==null?"aucun plan « sms » renvoyé par Brevo":"solde du compte Brevo Luxyra");
  h+=saCarte("≈ SMS France",smsFr==null?"?":"≈ "+saEsc(nf(smsFr)),"crédits ÷ "+saEsc(C.ratio.toLocaleString("fr-FR"))+" (estimation)",smsFr==null?null:bas?"var(--red)":"var(--green)");
  h+=saCarte("Crédits vendus aux établissements",saEsc(nf(vendus)),nbSal+" établissement(s) avec un solde > 0","var(--gold)");
  h+=saCarte("Crédits Brevo disponibles − vendus",smsFr==null?"?":saEsc((smsFr-vendus>=0?"+":"")+nf(smsFr-vendus))+" SMS",manque?"recharge Brevo à prévoir":"couverture suffisante",smsFr==null?null:manque?"var(--red)":"var(--green)");
  h+='</div>';
  if(bas||manque){
    h+='<div style="background:rgba(229,57,53,.12);border:1px solid var(--red);color:var(--red);border-radius:8px;padding:8px 10px;margin-bottom:10px;font-weight:700">⚠️ '
      +(bas?'Moins de '+saEsc(nf(C.seuil))+' SMS France restants chez Brevo. ':'')
      +(manque?'Les établissements détiennent plus de crédits ('+saEsc(nf(vendus))+') que le compte Brevo ne peut en envoyer (≈ '+saEsc(nf(smsFr))+'). ':'')
      +'Recharger le compte Brevo.</div>';
  }
  var T={free:"Gratuit",payAsYouGo:"Crédits email (pay as you go)",subscription:"Abonnement email",reseller:"Revendeur"};
  var ep=d.emailPlans||[];
  h+='<div style="font-size:12px;margin-bottom:6px"><b>Email / plan :</b> '+(ep.length?ep.map(function(p){
    return saEsc(T[p.type]||p.type)+' : <b>'+(p.credits==null?'?':saEsc(nf(p.credits)))+'</b>'+(p.creditsType?' <span style="color:var(--text3)">('+saEsc(p.creditsType)+')</span>':'')+(p.endDate?' <span style="color:var(--text3)">jusqu\'au '+saEsc(saD(p.endDate))+'</span>':'');
  }).join(' · '):'<span style="color:var(--text3)">aucun plan email renvoyé</span>')+'</div>';
  var a=d.account||{};
  h+='<div style="font-size:11px;color:var(--text3)">Compte Brevo : '+saEsc(a.companyName||"—")+' · '+saEsc(a.email||"—")
    +' · relevé '+(d.fetchedAt?saEsc(new Date(d.fetchedAt).toLocaleString("fr-FR",{day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit",second:"2-digit"})):'?')
    +(d.cached?' (cache, il y a '+saEsc(d.ageSec)+' s)':'')+(d.stale?' <b style="color:var(--orange)">'+saEsc(d.warning||"valeurs anciennes")+'</b>':'')+' &nbsp;'+btn+'</div>';
  h+=brevoFormRatio(C);
  el.innerHTML=h;
}
function brevoFormRatio(C){
  var st='width:110px;padding:6px;border-radius:8px;border:1px solid var(--border);background:var(--bg3);color:var(--text)';
  return '<div style="display:flex;gap:12px;flex-wrap:wrap;align-items:flex-end;margin-top:12px;padding-top:10px;border-top:1px solid var(--border)">'
    +'<div><label style="font-size:11px;color:var(--text2);display:block;margin-bottom:3px">Crédits Brevo par SMS France</label><input id="brevoRatio" type="number" step="0.01" min="0.01" value="'+saEsc(C.ratio)+'" style="'+st+'"></div>'
    +'<div><label style="font-size:11px;color:var(--text2);display:block;margin-bottom:3px">Alerte sous (SMS France)</label><input id="brevoSeuil" type="number" step="1" min="0" value="'+saEsc(C.seuil)+'" style="'+st+'"></div>'
    +'<button class="dp-btn" data-lx-click="brevoSauverReglages()">💾 Enregistrer</button>'
    +'<div style="font-size:11px;color:var(--orange);flex-basis:100%">Ratio à vérifier dans votre compte Brevo (tarif SMS France en crédits). Le nombre de SMS affiché n\'est qu\'une estimation.</div></div>';
}
async function brevoSauverReglages(){
  var r1=Number(String((document.getElementById("brevoRatio")||{}).value||"").trim().replace(",","."));
  var s1=Number(String((document.getElementById("brevoSeuil")||{}).value||"").trim().replace(",","."));
  if(!(isFinite(r1)&&r1>0&&r1<=100)){ (await lxAlert("Ratio invalide (nombre > 0, 100 maximum).")); return; }
  if(!(isFinite(s1)&&s1>=0)){ (await lxAlert("Seuil invalide.")); return; }
  var patch={brevo_credits_par_sms_fr:r1, brevo_seuil_sms_fr:Math.round(s1)};
  if(!(await lxConfirm("Enregistrer : "+r1.toLocaleString("fr-FR")+" crédits Brevo par SMS France, alerte sous "+patch.brevo_seuil_sms_fr+" SMS ?"))) return;
  // 2026-10-31 (I7) : écriture atomique côté serveur, seules ces clés changent
  var _patch=patch;
  var r=await _sb.rpc("admin_config_maj",{p_cles:_patch,p_auteur:"admin (crédits Brevo)"});
  var merged=Object.assign({},window._appConfig||{},_patch);
  var cur={data:{config:Object.assign({},(r.data&&r.data.avant)||{})}};
  if(r.error){ (await lxAlert("❌ "+r.error.message)); return; }
  window._appConfig=merged; try{ await lxJournal("BREVO_RATIO_SMS",{cible:"app_config",avant:{brevo_credits_par_sms_fr:cur.data.config.brevo_credits_par_sms_fr,brevo_seuil_sms_fr:cur.data.config.brevo_seuil_sms_fr},apres:patch}); }catch(e){}
  brevoRendu();
}
function smsVueSalons(d){
  var C=smsCfg();
  var h='<div class="table-wrap"><div style="overflow-x:auto"><table><tr><th>Établissement</th><th>Solde</th><th>Ce mois</th><th>30 j</th><th>Dernier envoi</th><th>En attente</th><th>Mode</th><th>État</th><th>Actions</th></tr>';
  (d.salons||[]).forEach(function(s){
    var bas=s.plan==="pro"&&s.credits<C.seuil;
    h+='<tr><td><b>'+saEsc(s.nom)+'</b><div style="font-size:10px;color:var(--text3)">'+saEsc(s.plan)+' · '+saEsc(s.status)+'</div></td>';
    h+='<td style="font-weight:800;color:'+(s.credits<=0?'var(--red)':bas?'var(--orange)':'var(--green)')+'">'+saEsc(s.credits)+'</td><td>'+saEsc(s.envoyes_mois)+'</td><td>'+saEsc(s.envoyes_30j)+'</td>';
    h+='<td style="font-size:11px">'+(s.dernier_envoi?new Date(s.dernier_envoi).toLocaleString("fr-FR",{day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit"}):"—")+'</td>';
    h+='<td>'+(s.en_attente?'<span title="SMS non envoyés faute de crédits" style="color:var(--orange)">'+saEsc(s.en_attente)+'</span>':'0')+'</td><td style="font-size:11px">'+(s.mode==="native"?"📱 téléphone":"Brevo")+'</td>';
    h+='<td>'+(s.bloque?'<span style="color:var(--red);font-weight:700">⛔ Bloqué</span>':'<span style="color:var(--green)">Actif</span>')+'</td>';
    h+='<td><div style="display:flex;gap:4px;flex-wrap:wrap"><button class="dp-btn" style="font-size:10px;padding:3px 7px" data-lx-click="smsAjuster(\''+saJs(s.id)+'\',1)">+ SMS</button><button class="dp-btn" style="font-size:10px;padding:3px 7px" data-lx-click="smsAjuster(\''+saJs(s.id)+'\',-1)">− SMS</button><button class="dp-btn" style="font-size:10px;padding:3px 7px" data-lx-click="smsHistorique(\''+saJs(s.id)+'\')">Historique</button><button class="dp-btn" style="font-size:10px;padding:3px 7px;color:'+(s.bloque?'var(--green)':'var(--red)')+'" data-lx-click="smsBloquer(\''+saJs(s.id)+'\','+(!s.bloque)+')">'+(s.bloque?'Débloquer':'Bloquer')+'</button></div></td></tr>';
  });
  return h+'</table></div></div><div style="font-size:11px;color:var(--text3);margin-top:8px">« En attente » = rappels non envoyés faute de crédits (ils partent dès la recharge s\'ils sont encore utiles). « Bloqué » = plus aucun SMS payant envoyé pour cet établissement.</div>';
}
async function smsMouvement(id,delta,motif,silencieux){
  var r=await _sb.rpc("admin_sms_ajuster",{p_salon:id,p_delta:delta,p_motif:motif||""});
  if(r.error){ if(!silencieux) (await lxAlert("❌ "+r.error.message)); return null; }
  return r.data;
}
async function smsAjuster(id,signe){
  var n=await lxChoix(signe>0?"Combien de SMS ajouter ?":"Combien de SMS retirer ?",[[10,"10 SMS"],[20,"20 SMS"],[50,"50 SMS"],[100,"100 SMS"],[250,"250 SMS"],["autre","Autre nombre…"]],{titre:"Crédits SMS"}); if(n==="autre") n=parseInt((await lxSaisie("Nombre de SMS :","")),10); if(!(n>0)) return;
  var m=(await lxSaisie("Motif (gardé dans l'historique) :",signe>0?"Geste commercial":"Correction")); if(m===null) return;
  var v=await smsMouvement(id,signe*n,m); if(v!==null){ (await lxAlert("✅ Nouveau solde : "+v+" SMS")); smsCharger(); if(typeof loadData==="function") loadData(); }
}
async function smsBloquer(id,b){
  var m=(await lxSaisie(b?"Bloquer l'envoi de SMS payants pour cet établissement. Motif :":"Débloquer l'envoi. Motif :","")); if(m===null) return;
  var r=await _sb.rpc("admin_sms_bloquer",{p_salon:id,p_bloque:b,p_motif:m}); if(r.error){ (await lxAlert("❌ "+r.error.message)); return; } smsCharger();
}
async function smsHistorique(id,nom){
  if(nom==null){ var _sx=(window._smsStats&&window._smsStats.salons||[]).filter(function(x){return x.id===id;})[0]||gSalon(id); nom=_sx?_sx.nom:""; }
  var r=await _sb.from("sms_mouvements").select("*").eq("salon_id",id).order("cree_le",{ascending:false}).limit(100);
  if(r.error){ (await lxAlert("L’historique des crédits SMS n’a pas pu être lu. Réessayez dans un instant.")); return; }
  var T={achat_pack:"🛒 Achat pack",bonus:"🎁 Bonus",ajout_admin:"➕ Ajout admin",retrait_admin:"➖ Retrait admin"};
  var L=(r.data||[]).map(function(x){return new Date(x.cree_le).toLocaleString("fr-FR",{day:"2-digit",month:"2-digit",year:"2-digit",hour:"2-digit",minute:"2-digit"})+"  "+(T[x.type]||x.type)+"  "+(x.delta>0?"+":"")+x.delta+" → solde "+(x.solde_apres==null?"?":x.solde_apres)+(x.montant_eur?"  ("+Number(x.montant_eur).toFixed(2)+" €)":"")+(x.motif?"  — "+x.motif:"");});
  (await lxAlert("Historique des crédits SMS — "+nom+"\n\n"+(L.length?L.join("\n"):"Aucun mouvement enregistré (historique tenu depuis le 09/10/2026).")));
}
function smsFormReglages(){
  var c=window._appConfig||{};
  var champs=[["sms_pack_100_eur","Prix pack 100 SMS (€)"],["sms_pack_250_eur","Prix pack 250 SMS (€)"],["sms_pack_500_eur","Prix pack 500 SMS (€)"],["sms_pack_1000_eur","Prix pack 1000 SMS (€)"],["sms_bonus_first_pay","SMS offerts au 1er paiement Pro"],["sms_price_ttc","Prix unitaire de référence (€)"],["sms_cost_brevo_eur","Coût réel Brevo par SMS (€)"],["sms_seuil_alerte","Seuil « solde bas » (SMS)"]];
  var h='<div class="card" style="margin-bottom:14px"><h3>⚙️ Réglages SMS</h3><div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:10px">';
  champs.forEach(function(f){ var v=c[f[0]]; if(f[0]==="sms_seuil_alerte"&&v==null) v=20; h+='<div><label style="font-size:11px;color:var(--text2);display:block;margin-bottom:3px">'+f[1]+'</label><input id="smsC_'+f[0]+'" type="number" step="0.001" value="'+saEsc(v)+'" style="width:100%;padding:8px;border-radius:8px;border:1px solid var(--border);background:var(--bg3);color:var(--text)"></div>'; });
  h+='</div><button class="tb-btn primary" style="margin-top:12px" data-lx-click="smsSauverReglages()">💾 Enregistrer les réglages</button><div style="font-size:11px;color:var(--text3);margin-top:6px">Les nouveaux prix s\'appliquent immédiatement dans l\'app des établissements, sur le site et au paiement.</div></div>';
  return h;
}
async function smsSauverReglages(){
  var keys=["sms_pack_100_eur","sms_pack_250_eur","sms_pack_500_eur","sms_pack_1000_eur","sms_bonus_first_pay","sms_price_ttc","sms_cost_brevo_eur","sms_seuil_alerte"];
  var patch={}, err=null;
  keys.forEach(function(k){ var el=document.getElementById("smsC_"+k); if(!el) return; var v=el.value.trim(); if(v===""){ if(k==="sms_cost_brevo_eur") patch[k]=null; return; } var n=Number(v.replace(",",".")); if(!isFinite(n)||n<0){ err=k; return; } patch[k]=(k==="sms_bonus_first_pay"||k==="sms_seuil_alerte")?Math.round(n):n; });
  if(err){ (await lxAlert("Valeur invalide : "+err)); return; }
  if(!(await lxConfirm("Enregistrer ces réglages SMS ?"))) return;
  // 2026-10-31 (I7) : écriture atomique côté serveur, seules ces clés changent
  var _patch=patch;
  var r=await lxConfigMaj(_patch,"admin (réglages SMS)");
  var merged=Object.assign({},window._appConfig||{},_patch);
  var cur={data:{config:Object.assign({},(r.data&&r.data.avant)||{})}};
  if(r.error){ (await lxAlert("❌ "+r.error.message)); return; }
  window._appConfig=merged; try{ await lxJournal("SMS_REGLAGES",{cible:"app_config",apres:patch}); }catch(e){}
  (await lxAlert("✅ Réglages enregistrés")); render();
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
  function fmt3(n){return (n||0).toLocaleString('fr-FR',{minimumFractionDigits:3,maximumFractionDigits:3})+'€';}

  var h='<div class="topbar"><h1>Packs SMS <span>Gestion des crédits</span></h1></div>';
  // KPI coût Brevo : vrai chiffre si renseigné, sinon "non renseigné" (jaune) — on n'invente pas.
  var coutKpi = brevoCost!=null
    ? '<div class="kpi-value">'+fmt3(brevoCost)+'</div><div class="kpi-sub">Saisi manuellement (factures Brevo)</div>'
    : '<div class="kpi-value" style="color:#ffd54f">non renseigné</div><div class="kpi-sub">À saisir : Croissance & réglages › Réglages & notifications › Avancé</div>';
  h+='<div class="kpi-row"><div class="kpi"><div class="kpi-label">Coût d\'achat / SMS (Brevo)</div>'+coutKpi+'</div>';
  h+='<div class="kpi"><div class="kpi-label">Prix unitaire facturé</div><div class="kpi-value">'+fmt3(smsPriceSell)+'</div><div class="kpi-sub">Réf. hors pack (app_config)</div></div>';
  h+='<div class="kpi"><div class="kpi-label">'+bonus+' SMS offerts</div><div class="kpi-value" style="color:var(--green)">1er paiement Pro</div><div class="kpi-sub">Bonus one-shot, mode LIVE</div></div></div>';
  // Taux de charges réels (depuis app_config) pour calculer la marge NETTE.
  var urssaf = Number(cfg.urssaf_services_pct != null ? cfg.urssaf_services_pct : 21.2)/100; // revente SMS = prestation de services
  var cfp = 0.002; // contribution formation pro (prestations BIC)
  var sfp = Number(cfg.stripe_fee_pct != null ? cfg.stripe_fee_pct : 1.5)/100;
  var sff = Number(cfg.stripe_fee_fixed != null ? cfg.stripe_fee_fixed : 0.25);
  var chargeRate = urssaf + cfp; // sur le CA encaissé
  // Net = prix - coût Brevo - frais Stripe - (URSSAF+CFP sur CA)
  function netPack(q,p){ if(brevoCost==null)return null; return p - q*brevoCost - (p*sfp+sff) - p*chargeRate; }

  h+='<div class="card"><h3>📱 Packs disponibles <span style="font-size:11px;color:var(--text3);font-weight:400">marge NETTE (Brevo + Stripe + URSSAF '+(urssaf*100).toFixed(1)+'%)</span></h3>';
  var packsList=[{q:100,p:pack100Price},{q:250,p:pack250Price},{q:500,p:pack500Price},{q:1000,p:pack1000Price,gated:true}];
  packsList.forEach(function(x){
    var net=netPack(x.q,x.p), col, txt;
    if(net==null){ col='#ffd54f'; txt='Marge inconnue — coût Brevo non renseigné'; }
    else{
      var pc=Math.round(net/x.p*100);
      col = net<0 ? '#f87171' : (pc<15 ? '#ffd54f' : 'var(--green)');
      txt = 'Net '+fmtM(net)+' ('+pc+'%) · coût Brevo '+fmtM(x.q*brevoCost);
    }
    var badge = x.gated ? (pack1000On?' <span class="badge badge-green" style="font-size:9px">actif</span>':' <span style="font-size:9px;color:#ffd54f">désactivé</span>') : '';
    h+='<div class="sf-row"><div><div class="sf-label">'+x.q+' SMS'+badge+'</div><div class="sf-desc" style="color:'+col+'">'+fmtM(x.p)+' — '+txt+'</div></div><div style="font-family:var(--mono);color:var(--gold);font-weight:700">'+fmtM(x.p)+'</div></div>';
  });
  h+='<div style="margin-top:10px;font-size:11px;color:var(--text3)">Net = prix encaissé − coût Brevo − frais Stripe ('+(sfp*100)+'% + '+fmtM(sff)+') − charges sociales ('+(urssaf*100).toFixed(1)+'% URSSAF + 0,2% CFP). Tarifs et coût Brevo modifiables dans Croissance & réglages › Réglages & notifications › Avancé : constantes business.</div>';
  h+='<div style="margin-top:14px;padding:12px;border-radius:10px;border:1px solid var(--border);background:var(--bg3)">';
  h+='<div style="font-size:13px;font-weight:600;margin-bottom:4px">Pack 1000 SMS — '+(pack1000On?'<span style="color:var(--green)">activé pour les établissements</span>':'<span style="color:#ffd54f">désactivé</span>')+'</div>';
  h+='<div style="font-size:11px;color:var(--text3);margin-bottom:8px">Propose (ou retire) le pack de 1 000 SMS dans l’application des établissements.</div>';
  h+='<button class="tb-btn" data-lx-click="lxToggle1000('+(pack1000On?'false':'true')+')" style="padding:8px 16px">'+(pack1000On?'Désactiver le Pack 1000':'Activer le Pack 1000')+'</button>';
  h+='</div></div>';

  // === SIMULATEUR DE PRIX ===
  h+='<div class="card"><h3>🧮 Simulateur de prix pack</h3>';
  if(brevoCost==null){
    h+='<div style="color:#ffd54f;font-size:13px">Renseignez d\'abord le coût d\'achat Brevo (Croissance & réglages › Réglages & notifications › Avancé : constantes business) pour simuler.</div>';
  }else{
    h+='<div style="font-size:12px;color:var(--text3);margin-bottom:12px">Entre une quantité et une marge nette cible : le prix de vente conseillé se calcule (charges incluses).</div>';
    h+='<div style="display:flex;gap:14px;flex-wrap:wrap;align-items:flex-end">';
    h+='<div><label style="font-size:11px;color:var(--text2);display:block;margin-bottom:3px">Quantité SMS</label><input id="simQ" type="number" value="100" step="10" data-lx-input="lxSmsSimul()" style="width:110px;padding:8px 10px;border-radius:8px;border:1px solid var(--border);background:var(--bg3);color:var(--text);font-family:var(--mono);font-weight:700"></div>';
    h+='<div><label style="font-size:11px;color:var(--text2);display:block;margin-bottom:3px">Marge nette cible (%)</label><input id="simM" type="number" value="30" step="5" data-lx-input="lxSmsSimul()" style="width:110px;padding:8px 10px;border-radius:8px;border:1px solid var(--border);background:var(--bg3);color:var(--text);font-family:var(--mono);font-weight:700"></div>';
    h+='<div style="flex:1;min-width:200px"><div style="font-size:11px;color:var(--text2);margin-bottom:3px">Prix de vente conseillé</div><div id="simOut" style="font-size:22px;font-weight:800;color:var(--gold);font-family:var(--mono)">—</div></div>';
    h+='</div>';
    h+='<div id="simDetail" style="margin-top:12px;font-size:12px;color:var(--text3);line-height:1.7"></div>';
    // Données passées au simulateur (set direct, car un <script> injecté via innerHTML ne s'exécute pas)
    window._smsSim={cost:brevoCost,sfp:sfp,sff:sff,charge:chargeRate};
  }
  h+='</div>';

  h+='<div class="card"><h3>📨 Configuration envoi</h3><div style="font-size:13px;color:var(--text2);line-height:1.8"><div>Fournisseur SMS : Brevo (selon variable d\'environnement Supabase)</div><div>Rappels automatiques : 24h et 2h avant le RDV (si activés par l’établissement)</div><div>Campagnes : anniversaires, inactifs, promotions</div></div></div>';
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
  if(q<=0 || denom<=0){ out.textContent='—'; if(det)det.innerHTML = denom<=0 ? '<span style="color:#f87171">Marge cible trop élevée : impossible avec ces charges (max ≈ '+Math.floor((1-s.sfp-s.charge)*100)+'%).</span>' : ''; return; }
  var price = (q*s.cost + s.sff) / denom;
  var brevo=q*s.cost, stripe=price*s.sfp+s.sff, charges=price*s.charge, net=price-brevo-stripe-charges;
  out.textContent = price.toLocaleString('fr-FR',{minimumFractionDigits:2,maximumFractionDigits:2})+'€';
  if(det) det.innerHTML='Sur '+q+' SMS à ce prix : coût Brevo '+brevo.toLocaleString('fr-FR',{minimumFractionDigits:2,maximumFractionDigits:2})+'€ · Stripe '+stripe.toLocaleString('fr-FR',{minimumFractionDigits:2,maximumFractionDigits:2})+'€ · charges '+charges.toLocaleString('fr-FR',{minimumFractionDigits:2,maximumFractionDigits:2})+'€ → <strong style="color:var(--green)">net '+net.toLocaleString('fr-FR',{minimumFractionDigits:2,maximumFractionDigits:2})+'€</strong>.';
}
// Active/désactive le Pack 1000 côté salon (flag sms_pack_1000_enabled). Fusion pour ne rien écraser.
async function lxToggle1000(on){
  if(on && !(await lxConfirm("Activer le Pack 1000 SMS pour les établissements ?",{ok:"Activer"}))) return;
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
  h+='<div class="settings-card"><h3>📦 Plans & tarifs</h3>';
  PLANS.forEach(function(p){h+='<div class="sf-row"><div class="sf-label">'+saEsc(p.nom)+'</div><div style="font-family:var(--mono);font-weight:700;color:var(--gold)">'+saEsc(fmtM(Number(String(p.prix).replace(',','.'))))+'/mois</div></div>';});
  h+='<div style="margin-top:10px;font-size:11px;color:var(--text3)">Les prix se configurent dans Stripe.</div></div>';
  // FIX 2026-05-19 : valeurs depuis app_config (au lieu d'être codées en dur)
  var _cfg = window._appConfig || {};
  var _trialDays = _cfg.trial_days != null ? _cfg.trial_days : 14;
  var _trialCb = _cfg.trial_card_required === true ? '<span style="color:var(--green)">Oui</span>' : '<span style="color:var(--red)">Non</span>';
  var _appVer = _cfg.app_version || 'v6.3';
  var _commit = _cfg.app_commit_short ? ' · '+_cfg.app_commit_short : '';
  var _siret = _cfg.luxyra_siret_editeur || '910 928 464 00023';
  var _forme = _cfg.luxyra_forme_juridique || 'Micro-entrepreneur';
  h+='<div class="settings-card"><h3>🆓 Essai gratuit</h3><div class="sf-row"><div class="sf-label">Durée</div><div style="font-weight:700">'+saEsc(_trialDays)+' jours</div></div><div class="sf-row"><div class="sf-label">CB requise</div><div>'+_trialCb+'</div></div></div>';
  h+='<div class="settings-card"><h3>🏢 Éditeur</h3><div class="sf-row"><div class="sf-label">Éditeur</div><div>Luxyra ('+saEsc(_forme)+')</div></div><div class="sf-row"><div class="sf-label">SIRET</div><div style="font-family:var(--mono);font-size:12px">'+saEsc(_siret)+'</div></div><div class="sf-row"><div class="sf-label">Email support</div><div>support@luxyra.fr</div></div><div class="sf-row"><div class="sf-label">Version app (commit déployé)</div><div id="appVersionLive" style="font-family:var(--mono);font-size:12px;color:var(--text3)">chargement…</div></div></div>';
  // Lit le VRAI dernier commit déployé via l'API GitHub publique (pas une valeur en dur)
  setTimeout(loadAppVersionLive, 100);
  // 2026-10-15 : état RÉEL des notifications (la carte précédente affirmait « Web Push abandonné, ntfy.sh » alors que
  // le push admin fonctionne : send-push / notify_admins vers les appareils de push_subscriptions, 2 enregistrés).
  h+='<div class="settings-card" style="grid-column:1/-1"><h3>🔔 Notifications de l’admin</h3>'
    +'<div style="font-size:12px;color:var(--text2);line-height:1.6;margin-bottom:10px">'
    +'Chaque appareil enregistré ci-dessous est prévenu même quand le panneau est fermé : messages au support, inscriptions, paiements, migrations et alertes. Choisissez pour chacun les types reçus. '
    +'Un appareil non enregistré ne reçoit rien.</div>'
    +'<div id="pushDevicesBox" style="font-size:13px;color:var(--text3)">Chargement des appareils…</div>'
    +'<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px"><button class="tb-btn primary" data-lx-click="lxPushEnable()">📲 Activer cet appareil</button><button class="tb-btn" data-lx-click="lxPushTest()">🔔 Envoyer une notification de test</button><button class="tb-btn" data-lx-click="lxPushDisable()">✖ Désactiver cet appareil</button></div>'
    +'</div>';
  // === NEW : Constantes business éditables ===
  // 2026-10-31 (I10) : constantes repliées (« Avancé »), ouvertes d'office en mode avancé
  h+='<details class="settings-card lx-replie" style="grid-column:1/-1"'+(lxModeAvance()?' open':'')+'><summary style="cursor:pointer;min-height:40px;display:flex;align-items:center;gap:8px"><h3 style="margin:0">⚙️ Avancé : constantes business</h3><span style="font-size:11px;color:var(--text3)">tarifs, frais Stripe, SMS, seuils, identité éditeur — modification propagée partout</span></summary>';
  h+='<div id="appConfigEditBox" style="font-size:13px;color:var(--text3);margin-top:10px">⏳ Chargement…</div>';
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
      ? new Date(j.commit.committer.date).toLocaleString('fr-FR', {day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'})
      : '?';
    var msg = (j.commit && j.commit.message ? j.commit.message : '').split('\n')[0].slice(0,50);
    el.innerHTML = '<span style="color:var(--text)">'+saEsc(sha)+'</span> · '+saEsc(date)
      + '<div style="font-size:10px;color:var(--text3);margin-top:2px">'+saEsc(msg)+'</div>';
    el.title = 'Dernier commit déployé sur la branche main (source : API GitHub)';
  } catch(e){
    // Honnête : si on ne peut pas joindre GitHub, on le dit (pas de fausse version)
    el.innerHTML = '<span style="color:#ffd54f">⚠ version non récupérée</span> <span style="font-size:10px;color:var(--text3)">(API GitHub injoignable)</span>';
  }
}

// === Édition des constantes globales (singleton app_config) ===
async function loadAppConfigEditor(){ window._lxReglagesModifie=false;
  var box = document.getElementById("appConfigEditBox");
  if(!box) return;
  try{
    var r = await _sb.from("app_config").select("config, updated_at, updated_by").eq("id", 1).maybeSingle();
    if(r.error){ box.innerHTML = '<div style="color:var(--red)">Erreur : '+saEsc(r.error.message)+'</div>'; return; }
    var cfg = Object.assign({},(r.data && r.data.config) || {}, (await lxConfigPriveeLire())||{}); window._appCfgEditeur = cfg; window._appConfig = Object.assign({}, window._appConfig||{}, cfg);
    var updatedAt = r.data && r.data.updated_at ? new Date(r.data.updated_at).toLocaleString("fr-FR") : "?";
    var updatedBy = r.data && r.data.updated_by || "?";
    var fields = [
      {section:"💳 Frais Stripe (CB EU)"},
      {key:"stripe_fee_pct", label:"Pourcentage CB EU (%)", val:cfg.stripe_fee_pct, step:0.1, hint:"Tarif standard Stripe France 2024-2026 = 1,5"},
      {key:"stripe_fee_fixed", label:"Frais fixe par transaction (€)", val:cfg.stripe_fee_fixed, step:0.01, hint:"Standard = 0,25"},
      {key:"stripe_fee_uk_pct", label:"Pourcentage CB UK (%)", val:cfg.stripe_fee_uk_pct, step:0.1},
      {key:"stripe_fee_intl_pct", label:"Pourcentage CB hors EU (%)", val:cfg.stripe_fee_intl_pct, step:0.1},
      {key:"stripe_fee_sepa_pct", label:"Pourcentage SEPA (%)", val:cfg.stripe_fee_sepa_pct, step:0.1},
      {key:"stripe_fee_sepa_max", label:"Plafond frais SEPA (€)", val:cfg.stripe_fee_sepa_max, step:0.5},
      {section:"📱 SMS"},
      {key:"sms_bonus_first_pay", label:"SMS offerts au 1er paiement Pro", val:cfg.sms_bonus_first_pay, step:1, hint:"Actuel = 150"},
      {key:"sms_price_ttc", label:"Prix unitaire SMS facturé (€ TTC)", val:cfg.sms_price_ttc, step:0.001, hint:"Prix de VENTE de référence hors pack. Standard = 0,065"},
      {key:"sms_cost_brevo_eur", label:"Coût d'achat réel / SMS chez Brevo (€ TTC)", val:cfg.sms_cost_brevo_eur, step:0.001, hint:"COÛT, pas prix. Relevé sur factures Brevo. Ex. 6€ les 500 = 0,012. Sert au calcul de la vraie marge des packs."},
      {key:"sms_pack_100_eur", label:"Pack 100 SMS (€ TTC)", val:cfg.sms_pack_100_eur, step:0.01, hint:"Affiché dans app + facturé par Stripe"},
      {key:"sms_pack_250_eur", label:"Pack 250 SMS (€ TTC)", val:cfg.sms_pack_250_eur, step:0.01, hint:"Pack médian, accessible côté worker uniquement"},
      {key:"sms_pack_500_eur", label:"Pack 500 SMS (€ TTC)", val:cfg.sms_pack_500_eur, step:0.01, hint:"Affiché dans app + facturé par Stripe"},
      {key:"sms_pack_1000_eur", label:"Pack 1000 SMS (€ TTC)", val:cfg.sms_pack_1000_eur, step:0.01, hint:"Visible côté établissement seulement si activé (page Packs SMS). Worker Cloudflare doit gérer sms_1000."},
      {section:"🏛 URSSAF (auto-entrepreneur)"},
      {key:"urssaf_services_pct", label:"Cotisations URSSAF prestations services (%)", val:cfg.urssaf_services_pct, step:0.1},
      {key:"urssaf_ventes_pct", label:"Cotisations URSSAF ventes marchandises (%)", val:cfg.urssaf_ventes_pct, step:0.1},
      {section:"📊 Seuils micro-entrepreneur"},
      {key:"micro_seuil_ca_services", label:"Seuil CA régime micro - services (€)", val:cfg.micro_seuil_ca_services, step:100},
      {key:"micro_seuil_ca_ventes", label:"Seuil CA régime micro - ventes (€)", val:cfg.micro_seuil_ca_ventes, step:100},
      {key:"micro_seuil_tva_services", label:"Seuil franchise TVA - services (€)", val:cfg.micro_seuil_tva_services, step:100},
      {key:"micro_seuil_tva_ventes", label:"Seuil franchise TVA - ventes (€)", val:cfg.micro_seuil_tva_ventes, step:100},
      {section:"💎 Tarifs Luxyra (AFFICHAGE uniquement)"},
      {key:"plan_essential_eur", label:"Prix abonnement Essentiel (€/mois HT)", val:cfg.plan_essential_eur, step:0.01, hint:"⚠️ AFFICHAGE seulement. Pour Stripe, voir procédure ci-dessous"},
      {key:"plan_pro_eur", label:"Prix abonnement Pro (€/mois HT)", val:cfg.plan_pro_eur, step:0.01, hint:"⚠️ AFFICHAGE seulement. Pour Stripe, voir procédure ci-dessous"},
      {key:"plan_pro_founder_eur", label:"Prix Pro Fondateur (€/mois HT)", val:cfg.plan_pro_founder_eur, step:0.01, hint:"Sert au calcul du revenu mensuel (tableau de bord). Vide = 14,99 € par défaut. La facturation reste celle de Stripe"},
      {section:"🏢 Identité éditeur Luxyra (TVA + forme juridique)"},
      {key:"luxyra_tva_pct", label:"Taux TVA Luxyra (%)", val:cfg.luxyra_tva_pct, step:0.5, hint:"0 = franchise micro art. 293B (actuel) — 20 = SAS assujettie. Bascule auto factures + affichage"},
      {key:"luxyra_forme_juridique", label:"Forme juridique éditeur", val:cfg.luxyra_forme_juridique, type:"text", hint:"Ex. Entreprise individuelle (micro-entrepreneur) — SAS au capital de 1 000 €"},
      {key:"luxyra_siret_editeur", label:"SIRET / SIREN éditeur", val:cfg.luxyra_siret_editeur, type:"text", hint:"Sans espaces. Ex. 91092846400023"},
      {key:"luxyra_adresse", label:"Adresse de l'éditeur (factures)", val:cfg.luxyra_adresse, type:"text", hint:"Obligatoire sur les factures. Ex. 12 rue X, 57200 Sarreguemines"},
      {key:"luxyra_tva_intra", label:"N° TVA intracommunautaire", val:cfg.luxyra_tva_intra, type:"text", hint:"Vide en franchise. Ex. FR12345678901 en SAS"},
      {key:"luxyra_capital_social", label:"Capital social", val:cfg.luxyra_capital_social, type:"text", hint:"Vide en EI. Ex. 1 000 € en SAS"}
    ];
    var html = '<div style="font-size:11px;color:var(--text3);margin-bottom:14px">Dernière modif : '+saEsc(updatedAt)+' par '+saEsc(updatedBy)+'</div>';
    fields.forEach(function(f){
      if(f.section){
        html += '<div style="font-size:11px;font-weight:700;color:var(--gold);text-transform:uppercase;letter-spacing:1px;margin:14px 0 6px;padding-bottom:4px;border-bottom:1px solid rgba(212,168,67,.15)">'+f.section+'</div>';
        return;
      }
      html += '<div style="display:flex;align-items:center;gap:10px;padding:6px 0">';
      html += '<label style="flex:1;font-size:12px;color:var(--text2)">'+f.label;
      if(f.hint) html += '<div style="font-size:10px;color:var(--text3);margin-top:1px">'+f.hint+'</div>';
      html += '</label>';
      if(f.type === "text"){
        var safeVal = saEsc(f.val);
        html += '<input id="ac_'+f.key+'" type="text" value="'+safeVal+'" style="width:240px;padding:6px 10px;border-radius:6px;border:1px solid var(--border);background:var(--bg3);color:var(--text);font-size:13px;font-family:var(--mono,monospace)">';
      } else {
        html += '<input id="ac_'+f.key+'" type="number" step="'+(f.step||0.01)+'" value="'+saEsc(f.val)+'" style="width:120px;padding:6px 10px;text-align:right;border-radius:6px;border:1px solid var(--border);background:var(--bg3);color:var(--text);font-size:13px;font-weight:700;font-family:var(--mono,monospace)">';
      }
      html += '</div>';
    });
    html += '<div style="margin-top:16px;display:flex;gap:8px;align-items:center">';
    html += '<button class="btn gold" data-lx-click="saveAppConfig()" style="padding:10px 20px;font-weight:700">💾 Enregistrer (propagé partout)</button>';
    html += '<button class="btn ghost" data-lx-click="loadAppConfigEditor()" style="padding:10px 20px">↺ Annuler</button>';
    html += '<div style="margin-left:auto;font-size:11px;color:var(--text3)">⚠️ Modifs visibles dans : app salon, site public, exports comptables, edge functions</div>';
    html += '</div>';

    // === BANDEAU IMPORTANT : changement de prix abonnement ===
    html += '<div style="margin-top:20px;padding:16px;background:rgba(248,113,113,.08);border:1.5px solid rgba(248,113,113,.3);border-radius:12px">';
    html += '<div style="font-weight:800;color:#f87171;font-size:13px;margin-bottom:8px">⚠️ Changer le prix d\'un abonnement Luxyra ?</div>';
    html += '<div style="font-size:12px;color:var(--text2);line-height:1.7">';
    html += 'Modifier ici les valeurs <strong>plan_essential_eur</strong> ou <strong>plan_pro_eur</strong> change <strong>uniquement l\'affichage</strong> (page tarifs, emails, factures Luxyra). ';
    html += 'La <strong>facturation Stripe</strong> garde son ancien prix tant que vous n\'avez pas mis à jour le Price ID dans Stripe Dashboard.';
    html += '<br><br><strong>Procédure complète pour changer un prix d\'abonnement :</strong>';
    html += '<ol style="margin:8px 0 0 18px;padding:0;line-height:1.6">';
    html += '<li>Aller sur <a href="https://dashboard.stripe.com/products" target="_blank" rel="noopener noreferrer" style="color:var(--gold)">dashboard.stripe.com/products</a></li>';
    html += '<li>Cliquer sur le produit (Luxyra Essentiel ou Luxyra Pro)</li>';
    html += '<li>Section <strong>Pricing</strong> → bouton <strong>« Add another price »</strong></li>';
    html += '<li>Créer le nouveau prix → copier le nouvel ID (price_xxx...)</li>';
    html += '<li>Cloudflare Worker <strong>luxyra-router</strong> → modifier <code style="background:rgba(255,255,255,.05);padding:2px 6px;border-radius:4px;color:var(--gold)">CONFIG.PRICE_ESSENTIAL</code> ou <code style="background:rgba(255,255,255,.05);padding:2px 6px;border-radius:4px;color:var(--gold)">CONFIG.PRICE_PRO</code> avec le nouvel ID</li>';
    html += '<li>Redéployer le worker</li>';
    html += '<li>Modifier ICI les valeurs pour cohérence affichage</li>';
    html += '</ol>';
    html += '<div style="margin-top:8px;font-size:11px;color:var(--text3);font-style:italic">Note : les abonnements existants gardent leur ancien tarif (Stripe respecte le contrat signé). Pour les migrer, faut le faire un par un via l\'API Stripe ou laisser le Customer Portal.</div>';
    html += '</div></div>';
    box.innerHTML = html;
  }catch(e){
    box.innerHTML = '<div style="color:var(--red)">Erreur : '+saEsc(e.message)+'</div>';
  }
}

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
    if(isNaN(v)){ await lxAlert("Valeur invalide pour « "+numKeys[i]+" »."); el.focus(); return; }
    if(v < 0){ await lxAlert("Valeur négative interdite pour « "+numKeys[i]+" »."); el.focus(); return; }
    if(String(cur[numKeys[i]])!==String(v)) newConfig[numKeys[i]] = v;
  }
  for(var j=0;j<textKeys.length;j++){
    var elt = document.getElementById("ac_"+textKeys[j]);
    if(!elt) continue;
    var tv=(elt.value||"").trim();
    if(tv==="" && (cur[textKeys[j]]==null || cur[textKeys[j]]==="")) continue;
    if(tv===""){
      // Vider un champ texte doit être explicite (ex. n° de TVA intra en franchise)
      if(!(await lxConfirm("Le champ « "+textKeys[j]+" » est vide.\n\nVoulez-vous VRAIMENT effacer la valeur actuelle (« "+cur[textKeys[j]]+" ») ?\n\nAnnuler = garder la valeur actuelle.",{ok:"Effacer la valeur",danger:true}))) continue;
    }
    if(String(cur[textKeys[j]]==null?"":cur[textKeys[j]])!==tv) newConfig[textKeys[j]] = tv;
  }
  var nb=Object.keys(newConfig).length;
  if(!nb){ window._lxReglagesModifie=false; toast("Aucune modification à enregistrer."); return; }
  if(!(await lxConfirm("Enregistrer "+nb+" modification(s) ?\n\n"+Object.keys(newConfig).map(function(k){return "• "+k+" : "+(cur[k]==null?"(vide)":cur[k])+" → "+newConfig[k];}).join("\n")+"\n\nElles s'appliquent tout de suite : app des établissements, site public, e-mails, exports comptables.",{ok:"Enregistrer"}))) return;
  try{
    var r = await lxConfigMaj(newConfig);
    if(r.error){ await lxAlert("Enregistrement refusé, rien n'a été modifié : "+r.error.message); return; }
    window._appConfig = Object.assign({}, cur, newConfig); window._lxReglagesModifie=false;
    await lxJournal("EDIT_APP_CONFIG",{cible:"app_config",avant:(r.data&&r.data.avant)||{},apres:newConfig});
    toast("✅ Configuration enregistrée ("+nb+" modification(s)).");
    loadAppConfigEditor();
  }catch(e){ await lxAlert("Enregistrement impossible, rien n'a été modifié : "+(e&&e.message||e)); }
}

// ===== NF525 (2026-10-15 : UNE seule page, source de vérité = RPC admin_nf525_etat) =====
// Remplace les 3 affichages d'avant (cockpit, monitoring, Finance › NF525 basé sur verify_nf525_status — ce dernier
// est appelé À L'INTÉRIEUR de admin_nf525_etat, ses contrôles RGPD sont repris dans la page RGPD & purges).
function rNF525(){
  var h='<div class="topbar"><h1>NF525 <span>Conformité de la caisse, global et par établissement</span></h1><div style="display:flex;gap:6px;flex-wrap:wrap"><button class="tb-btn" data-lx-click="lxARCharger(true)">⟳ Vérifier</button><button class="tb-btn" data-lx-click="nav(\'qualite\',\'clotures\')">📋 Clôtures Z</button></div></div>';
  h+='<div id="lxNfPage"></div>';
  h+='<div class="card"><h3>📄 Attestations</h3><div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px"><button class="tb-btn" data-lx-click="lxAttEdVoir()">📄 Attestation éditeur signée (volet 1)</button><a class="tb-btn" style="text-decoration:none" href="/nf525-attestation-generale.html" target="_blank" rel="noopener">Attestation publique ↗</a></div><div id="lxAttListe"></div></div>';
  h+='<div class="card"><h3>📦 Export NF525 par établissement</h3><div style="font-size:12px;color:var(--text2);margin-bottom:8px">Fichier JSON (tickets, clôtures, contrôle du chaînage) produit par le worker <code>/api/admin/export-nf525</code>, pour un contrôle fiscal ou l\'archivage.</div>'+
    (SALONS||[]).map(function(x){ return '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:6px 0;border-top:1px solid var(--border);font-size:13px"><span>'+saEsc(x.nom)+(x.fermeLe?' <span class="badge badge-red" style="font-size:9px">fermé</span>':'')+'</span><button class="dp-btn" data-lx-click="lxExportNf525(\''+saJs(x.id)+'\')">⬇️ Exporter</button></div>'; }).join('')+'</div>';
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
    if(!r.ok){ var j=await r.json().catch(function(){return {};}); (await lxAlert("❌ Export impossible : "+(j.error||("erreur "+r.status)))); return; }
    var blob=await r.blob(); var a=document.createElement("a"); a.href=URL.createObjectURL(blob);
    a.download="luxyra-nf525-"+(s.siret||id)+"-"+lxJourParis()+".json"; a.click();
    // journalisé côté serveur (EXPORT_NF525 avec le motif)
  }catch(e){ (await lxAlert("❌ Export impossible : "+(e&&e.message||e))); }
}

// ============================================================
// NOUVELLES PAGES (2026-10-15, audit docs/admin-audit-1015.md)
// ============================================================
function _lxDt(d,h){ if(!d) return '—'; try{ var x=new Date(d); if(isNaN(x)) return saEsc(d); return h?x.toLocaleString('fr-FR',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'}):x.toLocaleDateString('fr-FR'); }catch(e){ return saEsc(d); } }
function _lxTable(cols, rows, vide){
  if(!rows.length) return '<div style="padding:14px;color:var(--text3);font-size:13px">'+(vide||'Rien à afficher.')+'</div>';
  return '<div style="overflow-x:auto"><table><tr>'+cols.map(function(c){return '<th>'+c+'</th>';}).join('')+'</tr>'+rows.map(function(r){return '<tr>'+r.map(function(c){return '<td>'+c+'</td>';}).join('')+'</tr>';}).join('')+'</table></div>';
}

// --- Stripe : fiche client et abonnement dans le tableau de bord Stripe ---
// 2026-10-31 contre-audit : plus de « portail client » depuis l'admin (il permettait de résilier ou de changer la carte
// de l'établissement) ; la route /api/stripe/portal est refusée à l'admin côté serveur.
function lxStripeLiens(s){
  if(!s||!s.stripeCust) return '';
  var cus=encodeURIComponent(s.stripeCust), sub=s.stripeSub?encodeURIComponent(s.stripeSub):'';
  return '<a class="dp-btn" style="text-decoration:none;font-size:11px" href="https://dashboard.stripe.com/customers/'+cus+'" target="_blank" rel="noopener">Client Stripe ↗</a>'+
    (sub?' <a class="dp-btn" style="text-decoration:none;font-size:11px" href="https://dashboard.stripe.com/subscriptions/'+sub+'" target="_blank" rel="noopener">Abonnement ↗</a>':'')+
    '';
}

// --- Établissements › Fermetures & archives ---
function rFermetures(){
  var L=(SALONS||[]).filter(function(s){return !!s.fermeLe;}).sort(function(a,b){return new Date(b.fermeLe)-new Date(a.fermeLe);});
  var h='<div class="topbar"><h1>Fermetures <span>'+L.length+' établissement(s) fermé(s)</span></h1></div>';
  h+='<div class="card" style="font-size:12px;color:var(--text2);line-height:1.6">Un établissement fermé garde sa caisse, ses clôtures, ses signatures et son journal <b>6 ans</b> ; le gérant conserve l\'accès en lecture seule (Mode archives). Suppression automatique ensuite (voir <a href="#" data-lx-click="nav(\'qualite\',\'rgpd\');return false">RGPD & purges</a>).</div>';
  var rows=L.map(function(s){ var fin=new Date(s.fermeLe); fin.setFullYear(fin.getFullYear()+6);
    return ['<b style="cursor:pointer" data-lx-click="openD(\''+saJs(s.id)+'\')">'+saEsc(s.nom)+'</b><div style="font-size:11px;color:var(--text3)">'+saEsc(s.ville)+'</div>', _lxDt(s.fermeLe), saEsc(s.fermeMotif||'—'), saEsc(s.fermePar||'—'), fin.toLocaleDateString('fr-FR'),
      '<div class="td-actions" style="flex-wrap:wrap"><button class="dp-btn" style="font-size:11px" data-lx-click="openD(\''+saJs(s.id)+'\')">Fiche</button><button class="dp-btn" style="font-size:11px" data-lx-click="asVoirApp(\''+saJs(s.id)+'\')">📚 Archives (lecture seule)</button><button class="dp-btn" style="font-size:11px" data-lx-click="lxExportNf525(\''+saJs(s.id)+'\')">⬇️ Export NF525</button></div>']; });
  h+='<div class="table-wrap">'+_lxTable(['Établissement','Fermé le','Motif','Par','Conservé jusqu\'au','Archives'],rows,'Aucun établissement fermé.')+'</div>';
  return h;
}

// --- Revenus › Essais & impayés ---
function rEssaisImpayes(){
  var now=Date.now();
  var essais=(SALONS||[]).filter(function(s){return s.status==='trial'&&!s.fermeLe;}).sort(function(a,b){return new Date(a.trialEnd||0)-new Date(b.trialEnd||0);});
  var imp=(SALONS||[]).filter(function(s){return s.status==='past_due'&&!s.fermeLe;});
  var h='<div class="topbar"><h1>Essais & impayés</h1><button class="tb-btn" data-lx-click="nav(\'revenus\',\'stripe\')">💳 Factures impayées dans Stripe →</button></div>';
  h+='<div class="card"><h3>💳 Paiements échoués / impayés ('+imp.length+')</h3>'+_lxTable(['Établissement','Forfait','Depuis','Stripe','Actions'],imp.map(function(s){
    return ['<b style="cursor:pointer" data-lx-click="openD(\''+saJs(s.id)+'\')">'+saEsc(s.nom)+'</b><div style="font-size:11px;color:var(--text3)">'+saEsc(s.email)+'</div>', planB(s.plan), s.pastDueSince?_lxDt(s.pastDueSince):'—', lxStripeLiens(s)||'<span style="color:var(--text3)">pas de client Stripe</span>',
      '<button class="dp-btn" style="font-size:11px" data-lx-click="openD(\''+saJs(s.id)+'\')">Fiche</button>'+(s.email?' <a class="dp-btn" style="font-size:11px;text-decoration:none" href="mailto:'+saEsc(s.email)+'">✉️</a>':'')]; }),'Aucun impayé.')+
    '<div style="font-size:11px;color:var(--text3);margin-top:6px">Relance d\'une facture et détail des échecs : page Stripe (bouton en haut).</div></div>';
  h+='<div class="card"><h3>⏰ Essais en cours ('+essais.length+')</h3>'+_lxTable(['Établissement','Fin d\'essai','Reste','Démarrage','Actions'],essais.map(function(s){
    var j=lxJoursRestants(s.trialEnd); var d=asDemarrageScore(s.id);
    return ['<b style="cursor:pointer" data-lx-click="openD(\''+saJs(s.id)+'\')">'+saEsc(s.nom)+'</b><div style="font-size:11px;color:var(--text3)">'+saEsc(s.ville)+'</div>', _lxDt(s.trialEnd),
      j==null?'—':'<b style="color:'+(j<=3?'var(--red)':(j<=7?'var(--orange)':'var(--text2)'))+'">'+(j>0?j+' j':'terminé')+'</b>', d==null?'…':d+'/7',
      '<div class="td-actions" style="flex-wrap:wrap"><button class="dp-btn" style="font-size:11px" data-lx-click="asAction(\''+saJs(s.id)+'\',\'essai7\')">+7 j</button><button class="dp-btn" style="font-size:11px" data-lx-click="asAction(\''+saJs(s.id)+'\',\'essai14\')">+14 j</button><button class="dp-btn" style="font-size:11px" data-lx-click="openD(\''+saJs(s.id)+'\')">Fiche</button>'+(s.stripeCust?lxStripeLiens(s):'')+'</div>']; }),'Aucun essai en cours.')+'</div>';
  if(!window._DEMARRAGE) setTimeout(function(){ asChargerDemarrage().then(function(){ if(window._DEMARRAGE) lxRendreSi('revenus','impayes'); }); },30);
  return h;
}

// --- Revenus › Parrainage ---
var PARR_STATUTS={inscrit:'🆕 Inscrit',en_cours:'⏳ En cours',en_attente:'⏸ En attente (parrain sans abonnement payant)',recompense:'✅ Récompensé',refuse:'✖ Refusé'};
// --- Revenus › Bons cadeaux (lecture seule : encours par établissement) — 2026-10-31 ---
function rBonsCadeaux(){
  setTimeout(lxBonsCharger,20);
  return '<div class="topbar"><h1>Bons cadeaux <span>Lecture seule — l’encours est une dette de l’établissement envers ses clients</span></h1><button class="tb-btn" data-lx-click="lxBonsCharger()">⟳ Actualiser</button></div><div id="bonsZone"><div class="card" style="color:var(--text3)">Chargement…</div></div>';
}
async function lxBonsCharger(){
  var el=document.getElementById('bonsZone'); if(!el) return;
  var r=await _sb.rpc('admin_bons_cadeaux_etat');
  if(r.error){ el.innerHTML='<div class="card" style="color:var(--red)">❌ '+saEsc(r.error.message)+'</div>'; return; }
  var d=r.data||{}, T=d.total_reels||{}, L=d.etablissements||[];
  var h='<div class="kpi-row">'+
    '<div class="kpi"><div class="kpi-label">Bons émis (établissements réels)</div><div class="kpi-value">'+saEsc(T.emis||0)+'</div></div>'+
    '<div class="kpi"><div class="kpi-label">Encours à honorer</div><div class="kpi-value" style="color:var(--gold)">'+fmtM(Number(T.encours)||0)+'</div></div>'+
    '<div class="kpi"><div class="kpi-label">Déjà utilisé</div><div class="kpi-value" style="color:var(--green)">'+fmtM(Number(T.utilise)||0)+'</div></div>'+
    '<div class="kpi"><div class="kpi-label">Expirés avec un reste</div><div class="kpi-value" style="color:'+((T.expires||0)>0?'var(--orange)':'var(--text2)')+'">'+saEsc(T.expires||0)+'</div></div></div>';
  h+='<div class="card"><h3>Par établissement</h3>'+_lxTable(['Établissement','Émis','Valeur émise','Utilisé','Encours','Expirés (reste)','Vendus en ligne'],L.map(function(x){
    var s=gSalon(x.salon_id), nom=s?'<a href="#" data-lx-click="openD(\''+saJs(s.id)+'\');return false" style="color:var(--gold)">'+saEsc(x.nom||s.nom)+'</a>':saEsc(x.nom||'?');
    return [nom+(x.test?' <span class="badge" style="font-size:10px">test</span>':''), saEsc(x.emis), fmtM(Number(x.valeur_emise)||0), fmtM(Number(x.utilise)||0),
      '<b style="color:var(--gold)">'+fmtM(Number(x.encours)||0)+'</b>', saEsc(x.expires)+(Number(x.restant_expire)>0?' ('+fmtM(Number(x.restant_expire))+')':''), saEsc(x.en_ligne)];
  }),'Aucun bon cadeau émis pour l’instant.')+'<div style="font-size:11px;color:var(--text3);margin-top:6px">Bons payés uniquement (les paiements en ligne non aboutis sont exclus). Rien ne peut être modifié ici : les bons se gèrent dans la caisse de l’établissement.</div></div>';
  el.innerHTML=h;
}
function rParrainage(){
  setTimeout(lxParrCharger,20);
  return '<div class="topbar"><h1>Parrainage <span>Tous les parrainages entre établissements</span></h1></div><div id="parrZone"><div class="card" style="color:var(--text3)">Chargement…</div></div>';
}
async function lxParrCharger(){
  var el=document.getElementById('parrZone'); if(!el) return;
  var r=await saToutLire(function(x,y){ return _sb.from('parrainages').select('*').order('cree_le',{ascending:false}).order('id').range(x,y); }); // lot A F3 : totaux exacts
  if(r.error){ el.innerHTML='<div class="card" style="color:var(--red)">❌ '+saEsc(r.error.message)+'</div>'; return; }
  var L=r.data||[], tot=0, nbR=0, nbA=0;
  L.forEach(function(p){ if(p.statut==='recompense'){ nbR++; tot+=Number(p.montant)||0; } if(p.statut==='en_attente'||p.statut==='en_cours'||p.statut==='inscrit') nbA++; });
  var codes=(SALONS||[]).filter(function(s){return s.codeParr&&!s.fermeLe;}).length;
  var h='<div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:14px">'+saCarte('Parrainages',L.length,'au total')+saCarte('Récompensés',nbR,saE(tot)+' offerts (crédit Stripe)','var(--green)')+saCarte('En cours / en attente',nbA,'récompense à venir','var(--orange)')+saCarte('Codes actifs',codes,'établissements ouverts avec un code')+'</div>';
  var nom=function(id){ var s=gSalon(id); return s?'<a href="#" data-lx-click="openD(\''+saJs(s.id)+'\');return false" style="color:var(--gold)">'+saEsc(s.nom)+'</a>':'<span style="color:var(--text3)">'+saEsc(String(id||'?').slice(0,8))+'</span>'; };
  h+='<div class="card">'+_lxTable(['Créé le','Parrain','Filleul','Statut','Récompense','Référence Stripe','Motif'],L.map(function(p){
    var par=gSalon(p.parrain_id), ref=String(p.stripe_ref||'');
    var lien=ref?(par&&par.stripeCust?'<a href="https://dashboard.stripe.com/customers/'+encodeURIComponent(par.stripeCust)+'" target="_blank" rel="noopener" style="font-family:var(--mono);font-size:11px;color:var(--gold)">'+saEsc(ref)+' ↗</a>':'<span style="font-family:var(--mono);font-size:11px">'+saEsc(ref)+'</span>'):'—';
    return [_lxDt(p.cree_le), nom(p.parrain_id), nom(p.filleul_id), saEsc(PARR_STATUTS[p.statut]||p.statut), p.montant!=null?saE(p.montant)+(p.recompense_le?'<div style="font-size:10px;color:var(--text3)">le '+_lxDt(p.recompense_le)+'</div>':''):'—', lien, saEsc(p.motif||'')]; }),'Aucun parrainage pour l\'instant.')+'</div>';
  el.innerHTML=h;
}

// --- Revenus › Revenus SMS (12 mois : packs vendus face au coût Brevo) ---
function rRevenusSms(){
  setTimeout(async function(){ var el=document.getElementById('smsRevenus'); if(!el) return; var r=await _sb.rpc("admin_sms_stats"); if(r.error){ el.innerHTML='<span style="color:var(--red)">❌ '+saEsc(r.error.message)+'</span>'; return; } smsChargerRevenus(r.data||{}); },20);
  return '<div class="topbar"><h1>Revenus SMS <span>Packs vendus face au coût Brevo</span></h1><button class="tb-btn" data-lx-click="nav(\'diffusion\',\'sms\')">📱 Gestion des SMS →</button></div><div class="card"><div id="smsRevenus" style="font-size:13px;color:var(--text2)">Chargement des ventes Stripe…</div></div>';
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
    if(!L) return {error:'Les encaissements '+lxUrsDe(m,true)+' sont trop nombreux pour être lus par cette page. Aucun montant n’est affiché : relevez le total dans votre compte Stripe avant de déclarer.'};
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
  catch(e){ window._URS.decl=null; window._URS.declErr=String(e&&e.message||e); }
}
function rUrssaf(){
  setTimeout(function(){ lxUrsCharger(false); },20);
  return '<div class="topbar"><h1>Déclaration URSSAF <span>Micro-entreprise, déclaration mensuelle · Luxyra seulement</span></h1><button type="button" class="tb-btn" data-lx-click="lxUrsCharger(true)">⟳ Actualiser</button></div><div id="ursZone"><div class="card" style="color:var(--text3)">Lecture des encaissements…</div></div>';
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
function lxUrsErreur(t){ return '<div role="alert" style="border-left:3px solid var(--orange);padding:8px 12px;margin:10px 0;font-size:13px;color:var(--text)">'+t+'</div>'; }
function lxUrsJauge(titre,cumul,max,suite,ou){
  var pct=Math.max(0,cumul)/(max*100)*100, c=pct>=100?'var(--red)':(pct>=80?'var(--orange)':'var(--gold)'), p=pct<10?Math.round(pct*10)/10:Math.floor(pct);
  return '<div style="margin-top:14px"><div style="display:flex;justify-content:space-between;gap:10px;font-size:13px;color:var(--text2)"><span>'+titre+'</span><b style="color:var(--text);white-space:nowrap">'+lxUrsEur(max)+'</b></div>'+
    '<div role="progressbar" aria-label="'+saEsc(titre)+'" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+Math.min(100,Math.floor(pct))+'" style="height:8px;border-radius:5px;background:var(--bg4);overflow:hidden;margin:6px 0 3px"><i style="display:block;height:100%;width:'+Math.min(100,pct).toFixed(1)+'%;background:'+c+'"></i></div>'+
    '<div style="font-size:12px;color:var(--text2)">'+String(p).replace('.',',')+' % atteint'+(suite?' · '+suite:'')+'</div>'+
    (pct>=80?lxUrsErreur('<b>'+(pct>=100?'Montant dépassé':'Attention, plus de 80 % atteints')+'.</b> Vérifiez votre situation '+(ou||'sur votre espace URSSAF')+'.'):'')+'</div>';
}
function lxUrsCarteMois(){
  var m=lxUrsPrec(), a=Number(m.slice(0,4)), r=window._URS.an[a]||{err:'Relevé non lu.'}, x=lxUrsMois(m), dc=window._URS.decl&&window._URS.decl[m], sur=lxUrsSur(m), lim=lxUrsLimite(m);
  var h='<div class="card" id="ursMois" style="border-color:rgba(212,168,67,.45);margin:0"><div style="font-size:12px;letter-spacing:.5px;text-transform:uppercase;color:var(--text2)">À déclarer pour '+saEsc(lxUrsNom(m,true))+'</div>';
  if(sur) h+='<div id="ursMontant" style="font-size:40px;font-weight:800;color:var(--gold);line-height:1.2;margin:4px 0">'+lxUrsEur(lxUrsArrondi(x.total))+'</div><div style="font-size:13px;color:var(--text2)">'+lxUrsE(x.total)+' encaissés · au plus tard le <b style="color:var(--text)">'+lxUrsJour(lim)+'</b></div>';
  else h+='<div id="ursMontant" style="font-size:26px;font-weight:800;color:var(--text2);margin:6px 0">Montant non calculé</div>'+lxUrsErreur(saEsc(r.err||(r.d&&r.d.incomplet?'Le relevé est incomplet : trop de mouvements à lire en une fois.':'Relevé non lu.'))+' Aucun montant n’est affiché plutôt qu’un montant faux.')+'<div style="font-size:13px;color:var(--text2)">À déclarer au plus tard le <b style="color:var(--text)">'+lxUrsJour(lim)+'</b></div>';
  h+='<div style="font-size:13px;color:var(--text2);margin-top:8px">Case à remplir : <span style="color:var(--text);border:1px dashed rgba(212,168,67,.5);border-radius:6px;padding:1px 8px;display:inline-block">Prestations de services commerciales ou artisanales (BIC)</span></div>';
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
  var cumul=L.reduce(function(s,x){ return s+x.total; },0), S=lxUrsSeuils(a), h='<div class="card" id="ursAnnee" style="margin:0"><div style="font-size:12px;letter-spacing:.5px;text-transform:uppercase;color:var(--text2)">Depuis le 1er janvier '+saNum(a)+'</div>'+
    '<div id="ursCumul" style="font-size:26px;font-weight:800;color:var(--gold);margin:4px 0">'+lxUrsE(cumul)+'</div><div style="font-size:13px;color:var(--text2)">encaissés, remboursements déduits</div>';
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
  var h='<style>@media(max-width:600px){#ursTable,#ursTable tbody{display:block!important;overflow:visible!important}#ursTable tr:first-child{display:none}#ursTable tr{display:grid;grid-template-columns:1fr 1fr;gap:8px 12px;padding:14px 12px;border:1px solid var(--border);border-radius:12px;margin-bottom:10px}#ursTable td{display:block;order:3;border:none!important;padding:0!important;text-align:left!important;white-space:normal!important;min-width:0}#ursTable td[data-l]::before{content:attr(data-l);display:block;font-size:12px;font-weight:400;color:var(--text2)}#ursTable td[data-l="Mois"]{order:0;grid-column:1/3;font-weight:700;font-size:15px}#ursTable td[data-l="Mois"]::before,#ursTable td:empty{display:none}#ursTable td[data-l="À déclarer"],#ursTable td[data-l="État"]{order:1;font-size:15px}#ursTable td[data-l="Actions"]{order:4;grid-column:1/3}#ursTable td[data-l="Actions"]::before{display:none}#ursTable td[data-l="Actions"] button{width:100%}}</style><div style="overflow-x:auto"><table id="ursTable"><tr><th>Mois</th>'+th('Abonnements')+th('SMS')+(au?th('Autres'):'')+th('Remboursements')+th('À déclarer')+th('Date limite')+'<th>État</th><th></th></tr>';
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
  if(d.attente&&d.attente.nb) h+=lxUrsErreur(saNum(d.attente.nb)+' paiement(s) en attente de confirmation ('+lxUrsE(d.attente.montant)+') : pas encore compté(s).');
  if(d.non_reconnus_nb) h+=lxUrsErreur(saNum(d.non_reconnus_nb)+' mouvement(s) Stripe non reconnu(s), non compté(s) : '+(d.non_reconnus||[]).slice(0,5).map(function(x){ return saEsc((x.mois?lxUrsNom(x.mois):'date inconnue')+', '+x.type+', '+(x.montant==null?'montant illisible':String(x.montant/100).replace('.',',')+' '+x.devise.toUpperCase())+(x.origine_introuvable?' (paiement d’origine introuvable, non déduit)':'')); }).join(' ; ')+'. À vérifier dans Stripe.');
  if(d.ecartes&&d.ecartes.nb) h+='<div style="font-size:12px;color:var(--text2);margin-top:8px">Non comptés : '+saNum(d.ecartes.nb)+' paiement(s) de clients d’établissements ('+lxUrsE(d.ecartes.montant)+'), passés par le compte de Luxyra et reversés aux établissements.</div>';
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
    }),'Aucun encaissement ce mois-ci. Un mois à 0 € se déclare aussi.')+'</div><div style="font-size:13px;margin-top:10px">Total : <b>'+lxUrsE(x.total)+'</b></div></div>';
}
function lxUrsRendu(){
  var el=document.getElementById('ursZone'); if(!el) return;
  var U=window._URS, a=U.annee, r=U.an[a], cour=Number(lxMoisParis().slice(0,4)), L=lxUrsLignes(a), ans=[];
  for(var y=Number(LX_URSSAF.debut.slice(0,4));y<=cour;y++) ans.push(y);
  var h='<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,340px),1fr));gap:14px;margin-bottom:14px">'+lxUrsCarteMois();
  if(r&&r.d&&!r.d.incomplet) h+=lxUrsCarteAnnee(a,L);
  else h+='<div class="card" id="ursAnnee" style="margin:0"><div style="font-size:12px;letter-spacing:.5px;text-transform:uppercase;color:var(--text2)">Depuis le 1er janvier '+saNum(a)+'</div><div id="ursCumul" style="font-size:20px;font-weight:800;color:var(--text2);margin:6px 0">Cumul non calculé</div>'+lxUrsErreur(saEsc(r&&r.err||(r&&r.d?'Relevé incomplet.':'Relevé non lu.')))+'</div>';
  h+='</div><div class="card"><div style="display:flex;justify-content:space-between;gap:10px;align-items:center;flex-wrap:wrap;margin-bottom:10px"><h3 style="margin:0">Mois par mois, '+saNum(a)+'</h3>'+
    (ans.length>1?'<label style="font-size:13px;color:var(--text2)">Année <select class="dp-actions-select" data-lx-change="lxUrsAnnee(this.value)">'+ans.reverse().map(function(y){ return '<option value="'+y+'"'+(y===a?' selected':'')+'>'+y+'</option>'; }).join('')+'</select></label>':'')+'</div>';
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
  return '<div class="topbar"><h1>Statistiques d’envoi <span>E-mails transactionnels Brevo</span></h1><button class="tb-btn" data-lx-click="lxEmailStatsCharger(true)">⟳ Actualiser</button></div><div id="emStatsZone"><div class="card" style="color:var(--text3)">Chargement…</div></div>';
}
async function lxEmailStatsCharger(forcer){
  var el=document.getElementById('emStatsZone'); if(!el) return;
  var d;
  d=await lxDemander("/api/admin/brevo-emails"+(forcer?"?refresh=1":""),{headers:{"Authorization":"Bearer "+(await lxAdminJeton())}},30000);
  if(d.error){ el.innerHTML='<div class="card" style="color:var(--red)">❌ '+saEsc(d.error)+'<div style="font-size:11px;color:var(--text3);margin-top:6px">Statistiques Brevo momentanément indisponibles. Réessayez avec « Actualiser ».</div></div>'; return; }
  var pct=function(a,b){ return b>0?Math.round(a*1000/b)/10+' %':'—'; };
  var bloc=function(t,x){ x=x||{}; var rej=(x.rejets_definitifs||0)+(x.rejets_temporaires||0);
    return '<div class="card"><h3>'+t+'</h3><div style="display:flex;gap:10px;flex-wrap:wrap">'+
      saCarte('Envoyés',saEsc(x.envoyes||0))+saCarte('Délivrés',saEsc(x.delivres||0),pct(x.delivres||0,x.envoyes||0)+' des envois','var(--green)')+
      saCarte('Ouvertures uniques',saEsc(x.ouvertures_uniques||0),pct(x.ouvertures_uniques||0,x.delivres||0)+' des délivrés (estimation)')+
      saCarte('Rejets',saEsc(rej),saEsc(x.rejets_definitifs||0)+' définitif(s) · '+saEsc(x.rejets_temporaires||0)+' temporaire(s)',rej?'var(--orange)':null)+
      saCarte('Bloqués',saEsc(x.bloques||0),'adresses bloquées par Brevo',x.bloques?'var(--red)':null)+
      saCarte('Spam / invalides',saEsc((x.spam||0)+' / '+(x.invalides||0)),'signalements / adresses invalides',(x.spam||x.invalides)?'var(--red)':null)+
      '</div></div>'; };
  var h=bloc('7 derniers jours',d.j7)+bloc('30 derniers jours',d.j30);
  var inc=d.incidents||[];
  h+='<div class="card"><h3>⚠️ Derniers incidents (7 j)</h3>'+_lxTable(['Date','Type','Destinataire','Objet','Raison'],inc.map(function(x){ return [_lxDt(x.date,true),saEsc(x.type),saEsc(x.email),saEsc(x.sujet),saEsc(x.raison)]; }),'Aucun rejet ni blocage sur 7 jours.')+'</div>';
  h+='<div style="font-size:11px;color:var(--text3)">Source : Brevo (relevé '+_lxDt(d.fetchedAt,true)+(d.cached?', cache '+saEsc(d.ageSec)+' s':'')+(d.stale?' — <b style="color:var(--orange)">'+saEsc(d.warning||'valeurs anciennes')+'</b>':'')+'). Les ouvertures sont sous-estimées (images bloquées par certaines messageries).</div>';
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
  if(!liste.length) return '<div style="padding:10px 0;color:var(--text3);font-size:13px">Aucune désinscription sur la période.</div>';
  return liste.map(function(x){ var n=Number(x.n)||0, pc=tot?Math.round(n*100/tot):0;
    return '<div style="margin:8px 0"><div style="display:flex;justify-content:space-between;gap:10px;font-size:13px"><span>'+saEsc(lib(x))+'</span><span style="color:var(--text2);white-space:nowrap">'+n+' · '+pc+' %</span></div>'+
      '<div style="height:8px;border-radius:6px;background:rgba(255,255,255,.06);margin-top:4px;overflow:hidden"><div style="height:100%;width:'+Math.max(2,Math.round(n*100/max))+'%;background:var(--gold);border-radius:6px"></div></div></div>'; }).join('');
}
async function lxDesinsCharger(jours){
  window._lxDesinsJours=jours;
  document.querySelectorAll('[data-desj]').forEach(function(b){ var on=Number(b.getAttribute('data-desj'))===Number(jours); b.style.borderColor=on?'var(--gold)':''; b.style.color=on?'var(--gold)':''; });
  var el=document.getElementById('desZone'); if(!el) return;
  var r; try{ r=await _sb.rpc('admin_desinscriptions_stats',{p_jours:jours||null}); }catch(e){ r={error:{message:String(e&&e.message||e)}}; }
  if(r.error){ el.innerHTML='<div class="card" style="color:var(--red)">❌ '+saEsc(r.error.message)+'</div>'; return; }
  var d=r.data||{}, t=d.totaux||{}, per=jours?(jours+' derniers jours'):'depuis le début';
  var canalLib={sms:'SMS publicitaires (opposition du numéro, tous établissements)',email:'E-mails d’offres (fiche de l’établissement)',all:'SMS + e-mails (anciens liens)'};
  var h='<div class="card"><div style="display:flex;gap:10px;flex-wrap:wrap">'+
    saCarte('30 jours',saEsc(t.j30||0))+saCarte('90 jours',saEsc(t.j90||0))+saCarte('Depuis le début',saEsc(t.tout||0))+
    saCarte('Réinscriptions',saEsc(t.annulees||0),'« me réinscrire » ('+per+')',t.annulees?'var(--green)':null)+'</div></div>';
  h+='<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:14px">';
  h+='<div class="card"><h3>Par motif <span style="font-weight:400;color:var(--text3);font-size:12px">('+per+')</span></h3>'+_lxDesBarres(d.par_motif||[],'motif',function(x){return x.libelle||x.motif;})+'</div>';
  h+='<div class="card"><h3>Par canal</h3>'+_lxDesBarres(d.par_canal||[],'canal',function(x){return canalLib[x.canal]||x.canal;})+'</div>';
  h+='</div>';
  h+='<div class="card"><h3>Par établissement <span style="font-weight:400;color:var(--text3);font-size:12px">(30 premiers)</span></h3>'+
    _lxTable(['Établissement','Total','SMS','E-mail'],(d.par_salon||[]).map(function(x){ return [saEsc(x.nom),saEsc(x.n),saEsc(x.sms),saEsc(x.email)]; }),'Aucune désinscription sur la période.')+'</div>';
  h+='<div class="card"><h3>Derniers motifs « Autre » <span style="font-weight:400;color:var(--text3);font-size:12px">(50 au plus, texte libre du client)</span></h3>'+
    _lxTable(['Date','Établissement','Canal','Texte'],(d.autres||[]).map(function(x){ return [_lxDt(x.cree_le,true),saEsc(x.salon),saEsc(x.canal==='sms'?'SMS':x.canal==='email'?'E-mail':'SMS + e-mail'),'<span style="white-space:pre-wrap;word-break:break-word">'+saEsc(x.texte)+'</span>']; }),'Aucun motif « Autre » sur la période.')+'</div>';
  h+='<div style="font-size:11px;color:var(--text3)">Comptées : désinscriptions par le lien (page avec motif obligatoire, ou « un clic » des messageries, ou ancien lien sans motif = « Non précisé »), hors réinscriptions. Les réponses STOP aux SMS ne passent pas par la page et ne sont pas comptées ici. Aucune donnée personnelle n’est conservée avec le motif.</div>';
  el.innerHTML=h;
}

// --- Qualité › Sauvegardes & tâches de nuit (GitHub via worker + repli cron.job_run_details) ---
function rSauvegardes(){
  setTimeout(function(){ lxSauvCharger(false); },20);
  return '<div class="topbar"><h1>Sauvegardes & tâches de nuit</h1><button class="tb-btn" data-lx-click="lxSauvCharger(true)">⟳ Actualiser</button></div><div id="sauvGh"><div class="card" style="color:var(--text3)">Lecture de GitHub…</div></div><div id="sauvCron"><div class="card" style="color:var(--text3)">Lecture des tâches de nuit…</div></div>';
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
async function lxSauvCharger(forcer){
  var g=document.getElementById('sauvGh'), c=document.getElementById('sauvCron'); if(!g||!c) return;
  var tok=await lxAdminJeton(), d;
  d=await lxDemander("/api/admin/github-actions"+(forcer?"?refresh=1":""),{headers:{"Authorization":"Bearer "+tok}},20000);
  d=lxGhDernierConnu(d);
  var h='<div class="card"><h3>💾 Automatismes GitHub (sauvegarde chiffrée vers Google Drive, test de restauration, déploiement)</h3>';
  if(d.error) h+='<div style="color:var(--red)">❌ '+saEsc(d.error)+'</div><div style="font-size:11px;color:var(--text3);margin-top:6px">État GitHub momentanément indisponible. Les échecs de sauvegarde arrivent aussi par e-mail GitHub.</div>';
  else if(!d.connecte) h+='<div style="color:var(--orange)">État momentanément indisponible. Les échecs de sauvegarde arrivent aussi par e-mail GitHub.</div>';
  else {
    (d.workflows||[]).forEach(function(w){
      var col=w.erreur?'var(--orange)':(w.ok?'var(--green)':'var(--red)');
      var t=w.dernier_termine;
      h+='<div style="padding:10px 0;border-top:1px solid var(--border)"><div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><b style="flex:1">'+saEsc(w.nom)+'</b><span style="color:'+col+';font-weight:800">'+(w.erreur?'⚠️ '+saEsc(w.erreur):(w.ok?'✅ OK':(w.en_retard?'⏱ En retard':'❌ Échec')))+'</span></div>';
      if(!w.erreur) h+='<div style="font-size:12px;color:var(--text2);margin-top:4px">Dernière exécution terminée : '+(t?_lxDt(t.debut,true)+' — '+saEsc(t.conclusion||t.statut)+(/^https:\/\/github\.com\//.test(String(t.lien||''))?' · <a href="'+saEsc(t.lien)+'" target="_blank" rel="noopener">voir ↗</a>':''):'aucune')+(w.dernier_succes&&t&&w.dernier_succes.id!==t.id?' · dernier succès : '+_lxDt(w.dernier_succes.debut,true):'')+'</div>';
      if(w.releve_ancien) h+='<div style="font-size:11px;color:var(--orange);margin-top:3px">État relevé le '+_lxDt(w.releve_ancien,true)+'. GitHub ne répond pas pour le moment'+(w.erreur_lecture?' ('+saEsc(w.erreur_lecture)+')':'')+'.</div>';
      h+='</div>';
    });
    h+='<div style="font-size:11px;color:var(--text3);margin-top:6px">État lu sur GitHub le '+_lxDt(d.fetchedAt,true)+'.</div>';
  }
  g.innerHTML=h+'</div>';
  var RC=await Promise.all([_sb.rpc('admin_taches_nuit'),_sb.rpc('admin_taches_autres')]), rc=RC[0]; // lot 2, n° 57 : les autres tâches aussi
  if(rc.error){ c.innerHTML='<div class="card" style="color:var(--red)">❌ Tâches de nuit : '+saEsc(rc.error.message)+'</div>'; return; }
  var n=rc.data||{}, T=n.taches||[];
  c.innerHTML='<div class="card"><h3>🌙 Tâches quotidiennes de la base '+(n.ok?'<span style="color:var(--green);font-size:13px">✅ toutes passées</span>':'<span style="color:var(--orange);font-size:13px">⚠️ à vérifier</span>')+'</h3>'+
    _lxTable(['Tâche','Horaire (UTC)','Dernière exécution','Statut','Échecs 24 h / 7 j'],T.map(function(t){
      var ko=(Number(t.echecs_24h)||0)>0||t.manquee;
      return ['<span style="font-family:var(--mono);font-size:11px">'+saEsc(t.nom)+'</span>', '<span style="font-family:var(--mono);font-size:11px">'+saEsc(t.horaire)+'</span>', _lxDt(t.derniere,true),
        '<span style="color:'+(ko?'var(--red)':(t.jamais_lancee?'var(--text3)':'var(--green)'))+';font-weight:700">'+(t.manquee?'n\'a pas tourné (26 h)':(t.jamais_lancee?'nouvelle, pas encore lancée':saEsc(t.dernier_statut||'—')))+'</span>'+(t.message?'<div style="font-size:10px;color:var(--text3);max-width:320px;word-break:break-word">'+saEsc(t.message)+'</div>':''),
        saEsc(t.echecs_24h)+' / '+saEsc(t.echecs_7j)]; }),'Aucune tâche quotidienne.')+'<div style="font-size:11px;color:var(--text3);margin-top:6px">Historique gardé 7 jours.</div></div>'+lxTachesAutres(RC[1]);
}
// 28/12/2026 (lot 2, n° 57) : tâches qui tournent toutes les quelques minutes, chaque heure, chaque semaine, chaque mois ou chaque année
function lxTachesAutres(r){
  if(r.error) return lxErreurLecture('autres tâches automatiques (non quotidiennes)','lxSauvCharger(false)',r.error);
  var T=(r.data&&r.data.taches)||[], ok=!!(r.data&&r.data.ok), O=['minutes','heure','jour','semaine','mois','annee'];
  var ryt=function(t){ return {minutes:Number(t.pas_minutes)>1?'toutes les '+saNum(t.pas_minutes)+' minutes':'chaque minute',heure:'chaque heure',jour:'plusieurs fois par jour',semaine:'chaque semaine',mois:'chaque mois',annee:'chaque année'}[t.rythme]||'—'; };
  var et=function(t){ var st=String(t.dernier_statut||''), ko=Number(t.echecs_24h)>0||t.manquee;
    if(!t.active) return ['Arrêtée','var(--text2)']; if(t.manquee) return ['N’a pas tourné à temps','var(--red)']; if(!t.derniere) return [/^(semaine|mois|annee)$/.test(t.rythme)?'Pas de passage dans les 7 derniers jours':'Pas encore lancée','var(--text2)'];
    return [{succeeded:'Réussie',failed:'Échec',canceled:'Annulée',running:'En cours',starting:'En cours'}[st]||st,ko||st==='failed'?'var(--red)':'var(--green)']; };
  return '<div class="card"><h3>Autres tâches automatiques '+(ok?'<span style="color:var(--green);font-size:13px">aucun échec</span>':'<span style="color:var(--orange);font-size:13px">à vérifier</span>')+'</h3>'+
    _lxTable(['Tâche','Rythme','Dernière exécution','État','Échecs 24 h / 7 j'],T.slice().sort(function(a,b){ return O.indexOf(a.rythme)-O.indexOf(b.rythme)||(a.nom<b.nom?-1:1); }).map(function(t){ var e=et(t);
      return ['<span style="font-family:var(--mono);font-size:12px">'+saEsc(t.nom)+'</span>',saEsc(ryt(t)),_lxDt(t.derniere,true),'<span style="color:'+e[1]+';font-weight:700">'+saEsc(e[0])+'</span>',saEsc(t.echecs_24h)+' / '+saEsc(t.echecs_7j)]; }),'Aucune autre tâche.')+
    '<div style="font-size:12px;color:var(--text2);margin-top:6px">Une tâche hebdomadaire, mensuelle ou annuelle ne peut pas être contrôlée ici : l’historique est gardé 7 jours.</div></div>';
}

// --- Qualité › RGPD & purges ---
function rRgpd(){
  setTimeout(lxRgpdCharger,20);
  return '<div class="topbar"><h1>RGPD & purges <span>Ce qui sera supprimé, et quand</span></h1><div style="display:flex;gap:6px;flex-wrap:wrap"><button class="tb-btn" data-lx-click="lxRgpdCharger()">⟳ Actualiser</button><button class="tb-btn primary" data-lx-click="lxRetentionLancer()">▶ Lancer maintenant le traitement de conservation</button></div></div><div id="rgpdZone"><div class="card" style="color:var(--text3)">Chargement…</div></div><div id="rgpdChecks"></div>';
}
async function lxRgpdCharger(){
  var el=document.getElementById('rgpdZone'); if(!el) return;
  var r=await _sb.rpc('admin_rgpd_etat');
  if(r.error){ el.innerHTML='<div class="card" style="color:var(--red)">❌ '+saEsc(r.error.message)+'<div style="font-size:11px;color:var(--text3);margin-top:6px">RPC admin_rgpd_etat : appliquer docs/migrations_1015/admin_structure.sql.</div></div>'; }
  else {
    var d=r.data||{}, h='';
    var lienSal=function(x){ var s=gSalon(x.id); return s?'<a href="#" data-lx-click="openD(\''+saJs(s.id)+'\');return false" style="color:var(--gold)">'+saEsc(x.nom)+'</a>':saEsc(x.nom||'?'); };
    h+='<div class="card"><h3>🧹 Purges RGPD J+60 à venir <span style="font-size:11px;color:var(--text3);font-weight:400">fiches clients, photos, RDV et réservations en ligne ; la caisse reste 6 ans</span></h3>'+
      _lxTable(['Établissement','Statut','Fin du service','Préavis (J+53)','Purge prévue'],(d.j60||[]).map(function(x){ return [lienSal(x),statusB(x.statut),_lxDt(x.fin_service),x.preavis_le?'envoyé le '+_lxDt(x.preavis_le):'prévu le '+_lxDt(x.preavis_prevu),'<b>'+_lxDt(x.purge_prevue)+'</b>']; }),'Aucune purge J+60 prévue.')+
      ((d.j60_faites||[]).length?'<div style="font-size:12px;color:var(--text2);margin-top:8px">Déjà purgés : '+(d.j60_faites||[]).map(function(x){return saEsc(x.nom)+' ('+_lxDt(x.purge_le)+')';}).join(' · ')+'</div>':'')+'</div>';
    h+='<div class="card"><h3>🗄 Suppressions définitives à 6 ans <span style="font-size:11px;color:var(--text3);font-weight:400">6 ans après la dernière opération de caisse ou la fin du service ; préavis 30 j avant</span></h3>'+
      _lxTable(['Établissement','Fermé / résilié','Préavis','Suppression prévue','Avant la suppression'],(d.six_ans||[]).map(function(x){ return [lienSal(x),_lxDt(x.ferme_le||x.resilie_le),x.preavis_le?'envoyé le '+_lxDt(x.preavis_le):'prévu le '+_lxDt(x.preavis_prevu),'<b>'+_lxDt(x.suppression_prevue)+'</b>','<button class="dp-btn" style="font-size:11px" data-lx-click="lxExportNf525(\''+saJs(x.id)+'\')">⬇️ Export NF525</button> <button class="dp-btn" style="font-size:11px" data-lx-click="asVoirApp(\''+saJs(x.id)+'\')">📚 Archives</button>']; }),'Aucun établissement résilié.')+
      ((d.six_ans_faites||[]).length?'<div style="font-size:12px;font-weight:700;margin-top:10px">Historique des suppressions</div>'+_lxTable(['Établissement','Fin du service','Fin de conservation','Supprimé le','Lignes'],(d.six_ans_faites||[]).map(function(x){return [saEsc(x.nom),_lxDt(x.fin_service),_lxDt(x.fin_conservation),_lxDt(x.supprime_le),saEsc(x.lignes)];})):'')+'</div>';
    h+='<div class="card"><h3>👤 Comptes clients inactifs <span style="font-size:11px;color:var(--text3);font-weight:400">3 ans sans activité ; préavis 30 j ; une connexion annule tout · '+saEsc(d.nb_comptes_clients||0)+' compte(s) au total</span></h3>'+
      _lxTable(['Client','E-mail (masqué)','Dernière activité','Préavis','Suppression prévue'],(d.clients||[]).map(function(x){ return [saEsc(x.prenom||'—'),saEsc(x.email||''),_lxDt(x.derniere_activite),x.preavis_le?'envoyé le '+_lxDt(x.preavis_le):'—','<b>'+_lxDt(x.suppression_prevue)+'</b>']; }),'Aucun compte client en fin de conservation dans les 90 jours.')+'</div>';
    h+='<div class="card" style="font-size:12px;color:var(--text2);line-height:1.6"><b>Traitement automatique</b> : chaque nuit à 03:00 UTC (worker <code>runRetentionPurgeJob</code>) — préavis puis purges dues. Le bouton « Lancer maintenant » exécute exactement le même traitement (rien n\'est forcé : seuls les cas dont le délai et le préavis sont écoulés sont traités). <b>Export des données d\'un client</b> : fiche client dans l\'application de l\'établissement (« Exporter les données », RPC rgpd_export_client_data). <b>Export de la caisse d\'un établissement</b> : bouton « Export NF525 » ci-dessus ou page NF525.</div>';
    el.innerHTML=h;
  }
  // Contrôles RGPD (anciennement en bas de Finance › NF525)
  var ck=document.getElementById('rgpdChecks'); if(!ck) return;
  var v=await _sb.rpc('verify_nf525_status');
  if(v.error){ ck.innerHTML=''; return; }
  var rg=(v.data||{}).rgpd||{};
  var bdg=function(ok){ return ok===true?'<span style="color:var(--green);font-weight:800">✓</span>':(ok===false?'<span style="color:var(--red);font-weight:800">✕</span>':'<span style="color:#ffd54f;font-weight:700">⚠ Manuel</span>'); };
  ck.innerHTML='<div class="card"><h3>🇪🇺 Contrôles RGPD</h3>'+[['rgpd_delete','Droit à l\'effacement (art. 17)'],['portabilite','Droit à la portabilité (art. 20)'],['consentement_marketing','Consentement marketing opt-in (art. 7)'],['hebergement_ue','Hébergement Union européenne'],['notification_violation','Notification de violation 72 h CNIL (art. 33)']].map(function(it){ var x=rg[it[0]]||{}; return '<div style="padding:6px 0;border-top:1px solid var(--border);font-size:13px">'+bdg(x.ok)+' <b>'+it[1]+'</b><div style="font-size:11px;color:var(--text3)">'+saEsc(x.detail||'')+'</div></div>'; }).join('')+'</div>';
}
async function lxRetentionLancer(){
  if(!(await lxConfirm("Lancer MAINTENANT le traitement de conservation ?\n\nMême traitement que la nuit :\n• préavis e-mail aux établissements et clients concernés\n• purge RGPD J+60 des établissements dont le préavis est écoulé\n• suppression définitive des établissements arrivés à 6 ans (préavis de 30 j écoulé)\n• suppression des comptes clients inactifs depuis 3 ans (préavis écoulé)\n\nSeuls les cas DÉJÀ DUS sont traités. Les suppressions sont irréversibles."))) return;
  var w=(await lxSaisie("Pour confirmer, tapez PURGER :")); if(w!=="PURGER"){ (await lxAlert("Annulé.")); return; }
  try{
    var tok=await lxAdminJeton();
    var r=await fetch("/api/admin/retention-purge",{method:"POST",headers:{"Content-Type":"application/json","Authorization":"Bearer "+tok},body:"{}"});
    var j=await r.json().catch(function(){return {};});
    if(!r.ok){ (await lxAlert("❌ "+(j.error||("erreur "+r.status)))); return; }
    (await lxAlert("✅ Traitement terminé.\n\nPréavis 6 ans envoyés : "+(j.warned||0)+"\nÉtablissements supprimés (6 ans) : "+(j.purged||0)+"\nDevis > 10 ans purgés : "+(j.devisPurged||0)+"\nErreurs : "+(j.errors||0)+"\n\n(Les purges J+60 et comptes clients sont tracées dans le journal et notifiées par push.)"));
    lxRgpdCharger();
  }catch(e){ (await lxAlert("❌ "+(e&&e.message||e))); }
}

// --- Qualité › Journal admin (admin_log : qui, quoi, cible, avant / après) ---
window._JF=window._JF||{jours:'30',action:'',salon:'',q:'',auto:'1'};
function rJournal(){
  setTimeout(lxJournalCharger,20);
  var F=window._JF, st='padding:6px 8px;border-radius:8px;border:1px solid var(--border);background:var(--bg3);color:var(--text);font-size:12px';
  var h='<div class="topbar"><h1>Journal admin <span>Toutes les actions de l’administration</span></h1><button class="tb-btn" data-lx-click="lxJournalCharger()">⟳ Actualiser</button></div>';
  h+='<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px">'+
    '<select style="'+st+'" data-lx-change="lxJF(\'jours\',this.value)">'+[['1','24 h'],['7','7 jours'],['30','30 jours'],['90','90 jours'],['365','1 an']].map(function(o){return '<option value="'+o[0]+'"'+(F.jours===o[0]?' selected':'')+'>'+o[1]+'</option>';}).join('')+'</select>'+
    '<select style="'+st+'" data-lx-change="lxJF(\'salon\',this.value)"><option value="">Tous les établissements</option>'+(SALONS||[]).map(function(x){return '<option value="'+saEsc(x.id)+'"'+(F.salon===x.id?' selected':'')+'>'+saEsc(x.nom)+'</option>';}).join('')+'</select>'+
    '<input style="'+st+';min-width:160px" placeholder="Action (ex. STRIPE, TRIAL)" value="'+saEsc(F.action)+'" data-lx-change="lxJF(\'action\',this.value)">'+
    '<input style="'+st+';flex:1;min-width:160px" placeholder="Texte (détails, cible, auteur, avant / après)" value="'+saEsc(F.q)+'" data-lx-change="lxJF(\'q\',this.value)">'+
    '<label style="font-size:12px;display:flex;gap:4px;align-items:center"><input type="checkbox"'+(F.auto==='1'?' checked':'')+' data-lx-change="lxJF(\'auto\',this.checked)"> traces automatiques (avant / après)</label></div>';
  return h+'<div id="journalZone"><div class="card" style="color:var(--text3)">Chargement…</div></div>';
}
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
  if(r.error){ el.innerHTML='<div class="card" style="color:var(--red)">❌ '+saEsc(r.error.message)+'</div>'; return; }
  var L=r.data||[], t=(F.q||'').toLowerCase();

  window._JL=L;
  var h='<div class="card" style="padding:0">';
  if(!L.length) h+='<div style="padding:16px;color:var(--text3)">Aucune action sur la période.</div>';
  L.forEach(function(x,i){
    var s=x.salon_id?gSalon(x.salon_id):null, auto=/^AUTO_/.test(String(x.action||''));
    var diff=(x.avant||x.apres);
    h+='<div style="padding:9px 14px;border-top:1px solid var(--border);font-size:12px'+(auto?';opacity:.85':'')+'">'+
      '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:baseline"><span style="color:var(--text3);font-family:var(--mono);font-size:11px">'+_lxDt(x.timestamp_action,true)+'</span>'+
      '<b style="color:'+(auto?'var(--text2)':'var(--gold)')+'">'+saEsc(x.action)+'</b>'+
      (s?'<a href="#" data-lx-click="openD(\''+saJs(s.id)+'\');return false" style="color:var(--text)">'+saEsc(s.nom)+'</a>':'')+
      (x.cible?'<span style="color:var(--text3);font-family:var(--mono);font-size:10px">'+saEsc(x.cible)+'</span>':'')+
      '<span style="margin-left:auto;color:var(--text3);font-size:11px">'+saEsc(x.admin_email||(x.admin_user_id?'admin':'serveur'))+'</span></div>'+
      (x.details?'<div style="color:var(--text2);margin-top:2px;word-break:break-word">'+saEsc(String(x.details).slice(0,400))+'</div>':'')+
      (diff?'<details style="margin-top:4px"><summary style="cursor:pointer;color:var(--text3);font-size:11px">Avant / après</summary>'+lxJournalDiff(x.avant,x.apres)+'</details>':'')+
      '</div>';
  });
  var _lim=window._JLim||500, _plein=L.length>=_lim;
  el.innerHTML=h+'</div><div style="font-size:11px;color:var(--text3);margin-top:6px;display:flex;gap:10px;align-items:center;flex-wrap:wrap">'+L.length+' action(s) affichée(s)'+(_plein?' — il y en a peut-être d’autres plus anciennes':'')+'. Le journal ne peut être ni modifié ni effacé depuis le panneau.'+(_plein?' <button class="tb-btn" type="button" data-lx-click="lxJournalPlus()">⬇ Plus anciens</button>':'')+'</div>';
}
function lxJournalDiff(av,ap){
  var A=(av&&typeof av==='object')?av:{}, P=(ap&&typeof ap==='object')?ap:{}, keys={};
  Object.keys(A).forEach(function(k){keys[k]=1;}); Object.keys(P).forEach(function(k){keys[k]=1;});
  var f=function(v){ if(v===undefined) return '<span style="color:var(--text3)">—</span>'; var t=typeof v==='string'?v:JSON.stringify(v); return saEsc(String(t).slice(0,300)); };
  var ks=Object.keys(keys); if(!ks.length) return '<div style="color:var(--text3)">—</div>';
  return '<table style="margin-top:4px;font-size:11px"><tr><th>Champ</th><th>Avant</th><th>Après</th></tr>'+ks.map(function(k){ return '<tr><td style="font-family:var(--mono)">'+saEsc(k)+'</td><td style="color:var(--red)">'+f(A[k])+'</td><td style="color:var(--green)">'+f(P[k])+'</td></tr>'; }).join('')+'</table>';
}

// --- Croissance & réglages › Liens externes ---
var LX_LIENS=[
  ['Google Play Console','https://play.google.com/console','Applications Android (clients, SMS Companion)'],
  ['Google Search Console','https://search.google.com/search-console?resource_id=sc-domain%3Aluxyra.fr','Référencement de luxyra.fr'],
  ['Cloudflare','https://dash.cloudflare.com/','Worker luxyra-router, DNS, secrets'],
  ['Supabase','https://supabase.com/dashboard/project/kxdgjtvrkwugbifgppai','Base de données, fonctions, journaux'],
  ['Brevo','https://app.brevo.com/','E-mails et SMS transactionnels'],
  ['Stripe','https://dashboard.stripe.com/','Abonnements, paiements, Connect'],
  ['GitHub — luxyra.fr','https://github.com/Luxyra-fr/luxyra.fr','Code du site, de l\'app et du worker'],
  ['GitHub — automatismes','https://github.com/Luxyra-fr/luxyra.fr/actions','Sauvegarde de nuit, test de restauration, déploiement'],
  ['GitHub — SMS Companion','https://github.com/Luxyra-fr/luxyra-sms-app','Application Android SMS']
];
function rLiens(){
  return '<div class="topbar"><h1>Liens externes</h1></div><div class="settings-grid">'+LX_LIENS.map(function(l){
    return '<a class="settings-card" style="display:block;text-decoration:none;color:var(--text)" href="'+saEsc(l[1])+'" target="_blank" rel="noopener"><h3 style="margin-bottom:4px">'+saEsc(l[0])+' ↗</h3><div style="font-size:12px;color:var(--text3)">'+saEsc(l[2])+'</div></a>';
  }).join('')+'</div>';
}

// ===== EDIT LEGAL INFO (super-admin only — champs lockés côté salon) =====
function editLegal(id){
  var s=gSalon(id);if(!s)return;
  var h='<div class="mbg" data-lx-click="closeMod()"><div class="mbox" data-lx-click="event.stopPropagation()" style="max-width:560px;max-height:90vh;overflow-y:auto">';
  h+='<div style="display:flex;justify-content:space-between;margin-bottom:14px"><h2 style="font-size:18px">🏢 Informations légales &amp; identité</h2><button data-lx-click="closeMod()" style="background:none;border:none;color:var(--text);font-size:20px;cursor:pointer">✕</button></div>';
  h+='<div style="background:rgba(212,168,67,.06);border:1px solid rgba(212,168,67,.2);border-radius:10px;padding:10px 12px;margin-bottom:14px;font-size:12px;color:var(--text2);line-height:1.5">';
  h+='⚠️ Ces champs sont verrouillés côté établissement. Toute modification ici se propage automatiquement à : l\'app de l’établissement, le site public (luxyra.fr/&lt;slug&gt;), les tickets de caisse, les factures et les exports comptables.';
  h+='</div>';
  // Identité salon (verrouillée côté app)
  h+='<div style="font-size:11px;font-weight:700;color:var(--gold);text-transform:uppercase;letter-spacing:1px;margin:6px 0 6px">Identité de l’établissement</div>';
  var idFs=[
    ["elNom","Nom commercial de l’établissement",s.nom],
    ["elMetier","Métier (coiffure / barbier / esthetique / ongles / regard / maquillage / tatouage / spa / bien_etre)",s.metier]
  ];
  idFs.forEach(function(f){
    h+='<div style="margin-bottom:10px"><label style="font-size:11px;color:var(--text2);display:block;margin-bottom:3px">'+f[1]+'</label><input id="'+f[0]+'" value="'+saEsc(f[2]||"")+'" style="width:100%;padding:8px 12px;border-radius:8px;border:1px solid var(--border);background:var(--bg3);color:var(--text);font-size:13px"></div>';
  });
  // Infos légales
  h+='<div style="font-size:11px;font-weight:700;color:var(--gold);text-transform:uppercase;letter-spacing:1px;margin:14px 0 6px">Infos légales</div>';
  var fs=[
    ["elGerantNom","Nom du gérant",s.gerantNom],
    ["elGerantPrenom","Prénom du gérant",s.gerantPrenom],
    ["elFormeJur","Forme juridique (SARL, SAS, EI, micro...)",s.formeJur],
    ["elSiret","SIRET (14 chiffres)",s.siret],
    ["elSiren","SIREN (9 chiffres)",s.siren],
    ["elTva","N° TVA Intracommunautaire",s.tva]
  ];
  fs.forEach(function(f){
    h+='<div style="margin-bottom:10px"><label style="font-size:11px;color:var(--text2);display:block;margin-bottom:3px">'+f[1]+'</label><input id="'+f[0]+'" value="'+saEsc(f[2]||"")+'" style="width:100%;padding:8px 12px;border-radius:8px;border:1px solid var(--border);background:var(--bg3);color:var(--text);font-size:13px"></div>';
  });
  // Coordonnées (peuvent rester éditables côté salon mais admin peut aussi modifier)
  h+='<div style="font-size:11px;font-weight:700;color:var(--gold);text-transform:uppercase;letter-spacing:1px;margin:14px 0 6px">Coordonnées</div>';
  var cFs=[["elAdresse","Adresse",s.adresse],["elCp","Code postal",s.cp],["elVille","Ville",s.ville],["elTel","Téléphone",s.tel]];
  cFs.forEach(function(f){
    h+='<div style="margin-bottom:10px"><label style="font-size:11px;color:var(--text2);display:block;margin-bottom:3px">'+f[1]+'</label><input id="'+f[0]+'" value="'+saEsc(f[2]||"")+'" style="width:100%;padding:8px 12px;border-radius:8px;border:1px solid var(--border);background:var(--bg3);color:var(--text);font-size:13px"></div>';
  });
  h+='<button data-lx-click="doSaveLegal(&#39;'+id+'&#39;)" style="width:100%;padding:12px;border-radius:10px;background:var(--gold);color:#000;font-weight:700;font-size:14px;border:none;cursor:pointer;margin-top:10px">💾 Enregistrer (propagé partout)</button>';
  h+='</div></div>';
  lxOpenModal(h); // 01/11 (audit B1)
}

async function doSaveLegal(id){
  if(!_sb||!_online)return;
  // Validation métier (les valeurs autorisées par le système)
  var mAllowed=["coiffure","barbier","esthetique","ongles","regard","maquillage","tatouage","spa","bien_etre"];
  var mVal=(document.getElementById("elMetier").value||"").trim().toLowerCase();
  if(mVal && mAllowed.indexOf(mVal)<0){
    (await lxAlert("Métier invalide. Valeurs autorisées : "+mAllowed.join(", ")));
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
  if(r&&r.error){(await lxAlert("Modifications non enregistrées : "+(/_metier_liste/.test(r.error.message)?"métier inconnu. Métiers possibles : "+mAllowed.join(", ")+".":r.error.message)));return;}
  toast("✅ Modifications enregistrées ("+Object.keys(data).length+" champ(s)).","success");
  await loadData();closeMod();render();openD(id);
}

// ===== VERIFICATION =====
async function toggleDocLock(salonId,lock){
  if(!_sb||!_online)return;
  var msg=lock?"\ud83d\udd12 Verrouiller les documents de cet établissement ?\n\nLe client ne pourra plus les remplacer tant que vous n'aurez pas d\u00e9verrouill\u00e9.":"\ud83d\udd13 D\u00e9verrouiller les documents ?\n\nLe client pourra les modifier librement.";
  if(!(await lxConfirm(msg)))return;
  var r=await _sb.rpc("admin_salon_maj",{p_id:salonId,p_patch:{documents_locked:!!lock},p_action:lock?"DOCS_LOCKED":"DOCS_UNLOCKED"});
  if(r&&r.error){(await lxAlert("Erreur : "+r.error.message));return;}
  (await lxAlert(lock?"\u2705 Documents verrouill\u00e9s":"\ud83d\udd13 Documents d\u00e9verrouill\u00e9s"));
  await loadData();render();openD(salonId);
}

async function resetDocs(id){
  if(!(await lxConfirm("\u26a0 Supprimer TOUS les documents de cet établissement ?\n\nLe client devra les renvoyer. Le compte sera bloqu\u00e9 si le d\u00e9lai de 15 jours est d\u00e9pass\u00e9.")))return;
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
    await saMaj("salons",{documents_kbis:null,documents_id:null,documents_id_verso:null,documents_id_supprime_le:null,verification_status:"pending",verified_at:null,verified_by:null,documents_uploaded_at:null},id,["verification_status"],"DOCS_RESET","Tous les documents supprim\u00e9s ("+chemins.length+" fichier(s) effac\u00e9(s) du stockage)");
    (await lxAlert("\ud83d\uddd1 Documents r\u00e9initialis\u00e9s ("+chemins.length+" fichier(s) supprim\u00e9(s))"));
  }catch(eD){ (await lxAlert("\u274c R\u00e9initialisation interrompue : "+(eD&&eD.message||eD))); return; }
  await loadData();render();openD(id);
}

async function verifSalon(id,status){
  if(!_sb||!_online)return;
  var labels={verified:"\u2705 Valider les documents (d\u00e9blocage d\u00e9finitif)",pending:"\u23f3 Remettre en attente de v\u00e9rification",incomplete:"\ud83d\udcdd Marquer comme incomplet (le client devra renvoyer)",rejected:"\u274c Rejeter les documents (compte bloqu\u00e9)"};
  if(!(await lxConfirm((labels[status]||"Changer le statut")+" ?\n\nSalon: "+(gSalon(id)?gSalon(id).nom:id))))return;
  var data={verification_status:status};
  if(status==="verified"){data.verified_at=new Date().toISOString();data.verified_by=_uid;}
  if(status==="pending"||status==="rejected"){data.verified_at=null;data.verified_by=null;}
  try{ await saMaj("salons",data,id,["verification_status"],"VERIFY_"+status.toUpperCase()); }catch(eV){ (await lxAlert("\u274c Statut non modifi\u00e9 : "+(eV&&eV.message||eV))); return; }
  var msgs={verified:"\u2705 \u00c9tablissement v\u00e9rifi\u00e9 !",pending:"\u23f3 Remis en attente",incomplete:"\ud83d\udcdd Marqu\u00e9 comme incomplet",rejected:"\u274c \u00c9tablissement rejet\u00e9"};
  (await lxAlert(msgs[status]||"Statut mis \u00e0 jour"));
  await loadData();render();openD(id);
}

// ===== EDIT USER ID =====
async function editUserId(id){
  var s=gSalon(id);if(!s)return;
  var newId=(await lxSaisie("User ID actuel :\n"+(s.userId||"aucun")+"\n\nNouveau user_id (UUID auth) :",s.userId||""));
  if(newId===null)return;
  if(newId&&/^[0-9a-f-]{36}$/i.test(newId.trim())){doEditUserId(id,newId);}
  else{(await lxAlert("User ID invalide (doit être un UUID)"));}
}

async function doEditUserId(id,newUid){
  // 2026-10-14 : UUID vérifié, compte vérifié côté serveur, confirmation, ancien et nouveau identifiant journalisés
  var s=gSalon(id); newUid=String(newUid||"").trim().toLowerCase();
  if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(newUid)){ (await lxAlert("User ID invalide (UUID attendu)")); return; }
  var ancien=(s&&s.userId)||"";
  if(newUid===ancien){ (await lxAlert("Identique à l'actuel : rien à changer")); return; }
  var ci=await _sb.rpc("admin_compte_info",{p_uid:newUid});
  if(ci.error){ (await lxAlert("Vérification impossible : "+ci.error.message)); return; }
  if(!ci.data||!ci.data.existe){ (await lxAlert("Aucun compte de connexion avec cet identifiant.")); return; }
  if(!(await lxConfirm("Rattacher « "+((s&&s.nom)||id)+" » au compte "+ci.data.email+" ?\n\nAncien : "+(ancien||"aucun")+"\nNouveau : "+newUid+(ci.data.autres_salons?"\n\n⚠️ Ce compte gère déjà "+ci.data.autres_salons+" établissement(s).":"")+"\n\nLe gérant actuel perdra l'accès."))) return;
  // 31/10/2026 (audit I2) : le propriétaire ne se change plus par écriture directe (garde en base) ; fonction dédiée, journalisée en base
  var rc=await _sb.rpc("lx_admin_salon_changer_proprietaire",{p_salon:id,p_user:newUid});
  if(rc.error){ (await lxAlert("❌ Non modifié : "+rc.error.message)); return; }
  (await lxAlert("✅ Établissement rattaché à "+ci.data.email));
  await loadData();render();openD(id);
}

// ===== SAVE NOTES =====
async function saveNotes(id){
  var n=document.getElementById("dpNotes");if(!n)return;
  var _sN=gSalon(id), _avN=_sN?_sN.notesAdmin:null;
  try{ await saMaj("salons",{notes_admin:n.value},id,null,"NOTES_ADMIN"); }catch(eN){ (await lxAlert("❌ Notes non enregistrées : "+(eN&&eN.message||eN))); return; }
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
  var bt=function(v,txt,aide){ return '<button type="button" class="dp-btn" style="border-color:var(--red);color:var(--red);background:transparent;text-align:left;width:100%;margin-bottom:6px" data-lx-click="asAction(\''+saJs(s.id)+'\',\''+saJs(v)+'\')">'+txt+'<div style="font-size:12px;color:var(--text3);font-weight:400;margin-top:2px">'+aide+'</div></button>'; };
  var h='<div class="dp-section" style="border:1px solid rgba(231,76,60,.35);border-radius:12px;padding:12px;margin-top:16px"><div class="dp-label" style="color:var(--red)">⚠️ Zone sensible</div>';
  if(s.status!=="suspended") h+=bt("suspend","⛔ Suspendre le compte","L’établissement n’a plus accès à l’application (réversible).");
  h+=bt("fermer","🔒 Fermer définitivement","Fin du service ; la caisse est conservée 6 ans.");
  // 03/11/2026 (audit E I2) : plus de suppression depuis le navigateur. Un établissement sans historique de caisse
  // est supprimé par la purge serveur (J+60 / 6 ans) ; sinon il se ferme (conservation 6 ans).
  return h+'</div>';
}
function asMenuActions(s){
  var o=[["","⚙️ Actions…"]];
  if(s.status==="trial"){ o.push(["essai7","⏰ Prolonger l'essai de 7 jours"],["essai14","⏰ Prolonger l'essai de 14 jours"],["essai30","⏰ Prolonger l'essai de 30 jours"]); }
  if(s.status==="active"||s.status==="trial") o.push(["plan","📦 Changer de forfait ("+(s.plan==="pro"?"→ Essentiel":"→ Pro")+")"]);
  if(s.stripeSub) o.push(["mois","🎁 Offrir des mois d'abonnement"]);
  o.push(["vue","👁 Voir l'app de l’établissement (lecture seule)"],["vue_revoquer","🚫 Fermer les vues ouvertes de cet établissement"],["vue_revoquer_tout","🚫 Fermer toutes les vues ouvertes (tous les établissements)"],["support","💬 Ouvrir le support"]);
  o.push(["sms","📱 Ajouter des SMS"],["email","✉️ Envoyer un email"],["note","📝 Noter un échange"],["rappel","📞 Programmer un rappel"]);
  if(s.subdomain) o.push(["site","🌐 Ouvrir son site"]);
  if(!s.fermeLe && s.status==="suspended") o.push(["reactivate","✅ Réactiver le compte"]);
  o.push(["reset","🔑 Envoyer un lien de nouveau mot de passe"]);
  // 2026-10-31 (lot A, E4) : Suspendre / Fermer / Supprimer sont dans la « Zone sensible » en bas de fiche (asZoneSensible)
  return '<select class="dp-actions-select" data-lx-change="lxAsActionMenu(\''+saJs(s.id)+'\',this)">'+o.map(function(x){return '<option value="'+x[0]+'">'+x[1]+'</option>';}).join("")+'</select>';
}
async function asAction(id,v){
  if(!v) return; var s=gSalon(id); if(!s) return;
  if(/^essai\d+$/.test(v)){ var j=parseInt(v.slice(5),10); if(!(await lxConfirm("Prolonger l'essai de "+s.nom+" de "+j+" jours ?"))) return; var d=new Date(Math.max(Date.now(), new Date(s.trialEnd||Date.now()).getTime())); d.setDate(d.getDate()+j);
    var _long=lxPlusDe90j(d); if(_long&&!(await lxConfirm("La fin de l’essai serait le "+d.toLocaleDateString("fr-FR")+", à plus de 90 jours. Confirmer cette date ?",{ok:"Confirmer cette date"}))) return;
    var _avT=s.trialEnd||null; var _rt=await _sb.rpc("admin_salon_maj",{p_id:id,p_patch:_long?{trial_end:d.toISOString(),confirmer_essai_long:true}:{trial_end:d.toISOString()},p_action:"TRIAL_EXTEND",p_details:"+"+j+" j"}); if(_rt.error||!_rt.data){ (await lxAlert("❌ Essai non prolongé : "+((_rt.error&&_rt.error.message)||"aucune ligne (droits ?)"))); return; } s.trialEnd=d.toISOString(); lxTdbPerime(); if(window._currentSub==="impayes"){ (await lxAlert("⏰ Essai prolongé jusqu'au "+d.toLocaleDateString("fr-FR"))); render(); return; } try{ await _sb.from("admin_notes_salons").insert({salon_id:id,type:"autre",note:"Essai prolongé de "+j+" j (jusqu'au "+d.toLocaleDateString("fr-FR")+")",auteur:"admin"}); }catch(e){} (await lxAlert("⏰ Essai prolongé jusqu'au "+d.toLocaleDateString("fr-FR"))); openD(id); return; }
  if(v==="suspend") return lxSuspendre(id);
  if(v==="reactivate") return lxReactiver(id);
  if(v==="reset"&&!(await lxConfirm("Envoyer à « "+s.nom+" » ("+s.email+") un lien pour choisir un nouveau mot de passe ?"))) return;
  if(v==="plan"||v==="reset"||v==="delete"){ return actS(id,v); }
  if(v==="fermer") return lxFermerSalon(id);
  if(v==="mois") return lxOfferMonths(id);
  if(v==="sms") return addSmsCreditsCustom(id);
  if(v==="email"){ window._ASEL={}; window._ASEL[id]=1; return asGroupe("email"); }
  if(v==="note"||v==="rappel"){ window._asOngletCourant="suivi"; openD(id); setTimeout(function(){ var el=document.getElementById(v==="note"?"asNote-"+id:"asRappel-"+id); if(el){ el.scrollIntoView({block:"center"}); el.focus(); } },150); return; }
  if(v==="site"){ if(!/^[a-z0-9-]{1,63}$/i.test(String(s.subdomain||""))) return (await lxAlert("Sous-domaine invalide")); return window.open("https://"+s.subdomain+".luxyra.fr","_blank","noopener"); }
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
  return '<div class="dp-section"><div class="dp-label">💬 Conversations support</div><div id="asSupport-'+s.id+'" style="font-size:13px;color:var(--text2)">Chargement…</div></div>';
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
  var h='<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px">'+convs.map(function(c){ return '<button class="tf-btn'+(c.id===cur?' active':'')+'" data-lx-click="asChargerSupport(\''+saJs(id)+'\',\''+saJs(c.id)+'\')">'+new Date(c.last_message_at||c.created_at).toLocaleDateString("fr-FR")+(c.status==="open"?' • ouverte':c.status==="waiting"?' • en attente du pro':' • résolue')+(c.escalade_bot&&c.status!=="resolved"?' 🙋':'')+(c.unread_count_admin?' ('+saEsc(c.unread_count_admin)+' non lu)':'')+'</button>'; }).join("")+'</div>';
  var ms=await _sb.from("support_messages").select("*",{count:"exact"}).eq("conversation_id",cur).order("created_at",{ascending:false}).limit(300); // lot A F2 : les plus récents
  if(tour!==window._asSupTour) return;
  if(ms.error){ el.innerHTML=h+lxErreurLecture("messages de cette conversation","asChargerSupport('"+saJs(id)+"','"+saJs(cur)+"')",ms.error); return; }
  if(ms.data) ms.data=ms.data.slice().reverse();
  if(ms.count!=null&&ms.data&&ms.count>ms.data.length) h+='<div style="font-size:11px;color:var(--text3);margin-bottom:4px">'+ms.data.length+' derniers messages sur '+ms.count+' (historique complet dans Support).</div>';
  h+='<div style="max-height:420px;overflow-y:auto;border:1px solid var(--border);border-radius:10px;padding:10px;background:var(--bg3)">';
  (ms.data||[]).forEach(function(m){
    var moi=m.sender==="admin", bot=m.sender==="bot";
    h+='<div style="display:flex;justify-content:'+(moi?'flex-end':'flex-start')+';margin:4px 0"><div style="max-width:80%;padding:7px 10px;border-radius:10px;background:'+(moi?'rgba(200,168,78,.18)':bot?'rgba(100,181,246,.12)':'var(--bg2)')+';font-size:13px;white-space:pre-wrap"><div style="font-size:10px;color:var(--text3)">'+(moi?'Luxyra (vous)':bot?'Bot':'Établissement')+' · '+new Date(m.created_at).toLocaleString("fr-FR",{day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit"})+'</div>'+saEsc(m.message)+(Array.isArray(m.pieces)&&m.pieces.length?'<div style="font-size:11px;color:var(--gold);margin-top:3px">📎 '+m.pieces.length+' pièce(s) jointe(s) — voir Communication › Chat support</div>':'')+'</div></div>';
  });
  h+='</div><div style="display:flex;gap:6px;margin-top:8px"><textarea id="asSupRep-'+id+'" rows="2" placeholder="Répondre à l’établissement…" style="flex:1;padding:8px;border-radius:8px;background:var(--bg3);color:var(--text);border:1px solid var(--border)"></textarea><button class="tb-btn primary" data-lx-click="asRepondreSupport(\''+saJs(id)+'\',\''+saJs(cur)+'\')">Envoyer</button></div>';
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
  if(r.error){ (await lxAlert("❌ "+r.error.message)); return; }
  try{ lxJournal("SUPPORT_REPONSE",{salon:id,cible:"support_conversations:"+conv,details:"Réponse envoyée (fiche établissement)"}); }catch(_){}
  // 2026-10-15 : statut « en attente du pro » et compteur posés par les déclencheurs ; une réponse humaine coupe le bot
  var _rb=await _sb.from("support_conversations").update({bot_active:false}).eq("id",conv);
  if(_rb&&_rb.error) console.warn("[support] bot non coupé",_rb.error.message);
  if(window._asSupCur===conv) asChargerSupport(id,conv);
}

// Mode d'exercice (2026-10-10)
function saModeCourt(s){ var m=s.modeActivite||"salon"; return m==="domicile"?"🚗 À domicile":(m==="mixte"?"🔀 Mixte":"🏠 En salon"); }
function saModeLib(s){ var m=s.modeActivite||"salon", z=(s.zoneKm!==null&&s.zoneKm!==undefined&&Number(s.zoneKm)>0)?" — zone de déplacement "+Number(s.zoneKm)+" km":"";
  return m==="domicile"?"🚗 À domicile"+z:(m==="mixte"?"🔀 Mixte (en salon et à domicile)"+z:"🏠 En salon / institut"); }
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
  if(r.error||!r.data||!/^[0-9a-f]{64}$/.test(String(r.data.jeton||""))){ (await lxAlert("❌ Vue impossible : "+((r.error&&r.error.message)||"jeton non reçu"))); return; }
  var exp=Date.parse(r.data.expire_le)||(Date.now()+15*60000);
  window.open("https://vue.luxyra.fr/app.html?vue_admin="+encodeURIComponent(id)+"#t="+r.data.jeton+"&e="+exp,"_blank","noopener");
}

// 31/10 (lot D) : fermer (révoquer) les vues en lecture seule encore ouvertes — effet sous 30 s (cache du relais)
async function asVuesRevoquer(id){
  var s=id?gSalon(id):null;
  if(!(await lxConfirm(id?("Fermer toutes les vues ouvertes de « "+(s?s.nom:"cet établissement")+" » ?"):"Fermer TOUTES les vues d’établissement encore ouvertes ?",{titre:"Fermer les vues",ok:"Fermer"}))) return;
  var r=await _sb.rpc("admin_vue_jeton_revoquer",{p_salon:id||null});
  if(r.error){ (await lxAlert("❌ "+r.error.message)); return; }
  (await lxAlert("✅ "+(Number(r.data)||0)+" vue(s) fermée(s). Elles s’arrêtent dans les 30 secondes."));
}

// --- Export des factures Luxyra (Stripe) ---
async function saExportFactures(){
  var m=(await lxSaisie("Mois à exporter (AAAA-MM), ou laisse vide pour les 12 derniers mois :", lxMoisParis())); if(m===null) return;
  var d=await saApi({op:"factures",mois:m.trim()});
  if(d.error){ (await lxAlert("❌ "+d.error)); return; }
  var L=d.factures||[]; if(!L.length){ (await lxAlert("Aucune facture sur cette période.")); return; }
  var q=lxCsv;
  var cols=["Date","Numéro","Établissement","Email","Statut","HT","TVA","TTC","Payé","Remboursé","Lien PDF"];
  var rows=[cols.map(q).join(";")].concat(L.map(function(f){ return [f.date,f.numero,f.salon,f.email,f.statut,String(f.ht).replace(".",","),String(f.tva).replace(".",","),String(f.ttc).replace(".",","),String(f.paye).replace(".",","),f.rembourse===null?"à vérifier":String(f.rembourse).replace(".",","),f.pdf].map(q).join(";"); }));
  var tot=L.reduce(function(a,f){return a+(Number(f.paye)||0)-(Number(f.rembourse)||0);},0);
  var inc=L.filter(function(f){ return f.rembourse===null; }).length; // 26/12/2026 (revue, n° 17) : paiement non retrouvé chez Stripe = signalé, jamais compté pour zéro en silence
  rows.push(["","","","","TOTAL encaissé net"+(inc?" (hors "+inc+" remboursement(s) à vérifier)":"")+(d.factures_incompletes?" (liste incomplète)":""),"","","","",String(Math.round(tot*100)/100).replace(".",","),""].map(q).join(";"));
  var blob=new Blob(["﻿"+rows.join("\r\n")],{type:"text/csv;charset=utf-8"});
  var a=document.createElement("a"); a.href=URL.createObjectURL(blob); a.download="luxyra-factures-"+(m.trim()||"12-mois")+".csv"; a.click();
  if(inc||d.remboursements_incomplets||d.factures_incompletes) (await lxAlert("Fichier créé, à compléter à la main :\n\n"+(d.factures_incompletes?"• Plus de 1 000 factures sur la période : le fichier s’arrête à "+L.length+". Exportez mois par mois.\n":"")+(inc?"• "+inc+" facture(s) dont le paiement n’a pas été retrouvé chez Stripe : colonne « Remboursé » marquée « à vérifier ».\n":"")+(d.remboursements_incomplets?"• Plus de 1 000 remboursements sur la période : la liste peut être incomplète. Exportez mois par mois.":"")));
}

// --- Recherche globale (Ctrl+K) ---
function lxRechercheOuvrir(){
  if(document.getElementById("lxRech")) return;
  var d=document.createElement("div"); d.id="lxRech";
  d.style.cssText="position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:99999;display:flex;justify-content:center;align-items:flex-start;padding:10vh 12px 12px";
  d.innerHTML='<div style="width:100%;max-width:640px;background:var(--bg2);border:1px solid var(--gold);border-radius:14px;overflow:hidden"><input id="lxRechQ" placeholder="Rechercher une page ou un établissement…" style="width:100%;padding:16px;font-size:16px;background:var(--bg3);color:var(--text);border:none;border-bottom:1px solid var(--border)"><div id="lxRechR" style="max-height:60vh;overflow-y:auto;padding:6px 0;font-size:13px;color:var(--text2)"><div style="padding:10px 16px">Tape au moins 2 caractères · Échap pour fermer</div></div></div>';
  d.addEventListener("click",function(e){ if(e.target===d) d.remove(); });
  document.body.appendChild(d);
  var i=document.getElementById("lxRechQ"); i.focus();
  var tm=null; i.addEventListener("input",function(){ clearTimeout(tm); tm=setTimeout(function(){ lxRechercher(i.value); },250); });
}
async function lxRechercher(q){
  var el=document.getElementById("lxRechR"); if(!el) return; q=String(q||"").trim();
  if(q.length<2){ el.innerHTML='<div style="padding:10px 16px">Tape au moins 2 caractères</div>'; return; }
  var ql=q.toLowerCase();
  var sal=SALONS.filter(function(s){ return (s.nom+" "+s.ville+" "+s.email+" "+s.siret+" "+s.tel+" "+s.gerantNom+" "+s.gerantPrenom).toLowerCase().indexOf(ql)>=0; }).slice(0,8);
  var h='';
  // 2026-10-15 : pages du nouveau menu (7 rubriques) dans l'index de recherche
  var sansAcc=function(t){ return String(t||"").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,""); };
  var qa=sansAcc(q), pg=lxPagesIndex().filter(function(x){ return sansAcc(x.chemin+" "+x.mots).indexOf(qa)>=0; }).slice(0,6);
  if(pg.length) h+='<div style="padding:6px 16px;font-size:11px;color:var(--text3);text-transform:uppercase">Pages</div>'+pg.map(function(x){ return '<div style="padding:8px 16px;cursor:pointer" class="lxHov" data-lx-click="lxRechAller(\''+saJs(x.tab)+'\',\''+saJs(x.sub||'')+'\')">📄 <b>'+saEsc(x.chemin)+'</b></div>'; }).join("");
  if(sal.length) h+='<div style="padding:6px 16px;font-size:11px;color:var(--text3);text-transform:uppercase">Établissements</div>'+sal.map(function(s){ return '<div style="padding:8px 16px;cursor:pointer" class="lxHov" data-lx-click="lxRechSalon(\''+saJs(s.id)+'\')">🏠 <b>'+saEsc(s.nom)+'</b> <span style="color:var(--text3)">'+saEsc(s.ville)+' · '+saEsc(s.email)+'</span></div>'; }).join("");
  // 03/11 (audit RGPD panel B1) : plus de recherche dans les clients et tickets des établissements (sous-traitance) ;
  // pour aider un établissement : ouvrir sa vue en lecture seule, avec un motif (tracé).
  el.innerHTML=h||'<div style="padding:10px 16px">Aucun résultat</div>';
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
  var r=await _sb.rpc("admin_salon_maj",{p_id:id,p_patch:patch,p_action:"SIRET_APPLIQUE",p_details:"Champs mis à jour depuis le répertoire officiel"}); if(r.error){ (await lxAlert("❌ "+r.error.message)); return; }
  map.forEach(function(m){ if(patch[m[0]]!=null) s[m[1]]=patch[m[0]]; });
  (await lxAlert("✅ Fiche mise à jour ("+champs.length+" champ(s))")); openD(id);
}

// 2026-10-09 : vérification du SIRET d'un salon dans le répertoire officiel des entreprises
async function lxVerifierSiret(id){
  var s=gSalon(id); var el=document.getElementById("siretCheck-"+id); if(!s||!el) return;
  el.innerHTML='<div style="font-size:12px;color:var(--text2);margin-top:6px">Recherche…</div>';
  try{
    var r=await fetch("/api/siret?siret="+encodeURIComponent(String(s.siret||"").replace(/\s+/g,""))); var d=await r.json();
    if(!d.ok){ el.innerHTML='<div style="font-size:12px;color:var(--red);margin-top:6px">⚠️ '+saEsc(d.error||"SIRET introuvable")+'</div>'; return; }
    window._siretData=window._siretData||{}; window._siretData[id]=d;
    var lignes=[["État",d.actif?'<b style="color:var(--green)">Active</b>':'<b style="color:var(--red)">FERMÉE'+(d.date_fermeture?' le '+saD(d.date_fermeture):'')+'</b>'],["Raison sociale",d.raison_sociale],["Enseigne",d.enseigne],["Forme",d.forme_libelle],["Adresse officielle",[d.adresse,d.cp,d.ville].filter(Boolean).join(" ")],["Code NAF",d.naf],["Dirigeant",[d.dirigeant_prenom,d.dirigeant_nom].filter(Boolean).join(" ")],["TVA intracom.",d.tva_intra],["Créée le",d.date_creation?saD(d.date_creation):""]];
    var ecarts=[];
    if(d.cp&&s.cp&&String(d.cp)!==String(s.cp)) ecarts.push("code postal différent ("+saEsc(s.cp)+" dans Luxyra)");
    if(d.tva_intra&&s.tva&&String(s.tva).replace(/\s+/g,"").toUpperCase()!==d.tva_intra) ecarts.push("n° TVA différent");
    var h='<div style="margin-top:8px;padding:10px;border:1px solid var(--border);border-radius:10px;font-size:12px">';
    lignes.forEach(function(l){ if(l[1]) h+='<div style="display:flex;justify-content:space-between;gap:8px;padding:2px 0"><span style="color:var(--text2)">'+l[0]+'</span><span style="text-align:right">'+(l[0]==="État"?l[1]:saEsc(l[1]))+'</span></div>'; });
    if(d.non_diffusible) h+='<div style="color:var(--text2);margin-top:4px">Fiche partiellement privée au répertoire (choix de l\'entrepreneur).</div>';
    if(ecarts.length) h+='<div style="color:var(--orange);margin-top:4px">⚠️ '+ecarts.join(" · ")+'</div>';
    if(!d.actif) h+='<div style="color:var(--red);margin-top:6px;font-weight:700">⛔ Ce SIRET correspond à un établissement FERMÉ : les tickets de cet établissement portent un SIRET qui n\'est plus valable. Demande-lui son SIRET actuel.</div>';
    h+='<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px"><button class="dp-btn" data-lx-click="lxAppliquerSiret(&#39;'+id+'&#39;,&#39;vides&#39;)">✍️ Compléter les champs vides</button><button class="dp-btn" data-lx-click="lxAppliquerSiret(&#39;'+id+'&#39;,&#39;tout&#39;)">🔄 Remplacer par les données officielles</button></div>';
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
var ANN_STATUTS={en_attente:"⏳ En attente",email_a_confirmer:"✉️ Email non confirmé",a_valider:"🟠 À valider",valide:"✅ Validé",rejete:"✖ Rejeté",restaure:"↩ Restauré",auto:"🤖 Masqué (3 signalements)"};
function rAnnuaire(){
  setTimeout(annCharger,30);
  return '<div class="card"><h3>🗂 Annuaire — signalements et retraits</h3><div style="font-size:12px;color:var(--text2);margin-bottom:12px;line-height:1.5">« Établissement fermé » : masqué automatiquement après 3 signalements d\u2019adresses différentes (jamais un établissement Luxyra), sinon à valider ici. Demande de retrait : confirmée par email, puis validée ici (établissement Luxyra : confirmée par le gérant lui-même).</div><div id="annBox" style="font-size:13px;color:var(--text3)">Chargement…</div></div>';
}
async function annCharger(){
  var box=document.getElementById("annBox"); if(!box) return;
  var r=await _sb.rpc("annuaire_moderation_liste");
  if(r.error){ box.innerHTML='<div style="color:var(--red)">Erreur : '+saEsc(r.error.message)+'</div>'; return; }
  var d=r.data||{}, sg=d.signalements||[], mq=d.masques||[];
  var ouverts=sg.filter(function(x){return x.statut==="en_attente"||x.statut==="a_valider"||x.statut==="email_a_confirmer";});
  var traites=sg.filter(function(x){return ouverts.indexOf(x)<0;}).slice(0,50);
  function ligne(x,actions){
    return '<tr style="border-top:1px solid var(--border)"><td style="padding:6px 8px;white-space:nowrap;font-size:11px">'+saEsc(new Date(x.created_at).toLocaleString("fr-FR"))+'</td>'
      +'<td style="padding:6px 8px"><b>'+saEsc(x.nom||"?")+'</b><div style="font-size:11px;color:var(--text3)">'+saEsc(x.ville||"")+' · SIRET '+saEsc(x.siret)+(x.salon_id?' · <span style="color:var(--gold)">Luxyra</span>':'')+(x.masque?' · masqué':'')+'</div></td>'
      +'<td style="padding:6px 8px">'+(x.type==="ferme"?"Fermé ("+saEsc(x.nb_ferme||1)+" signalement(s))":"Retrait"+(x.email?' — '+saEsc(x.email):''))+(x.motif?'<div style="font-size:11px;color:var(--text3)">'+saEsc(x.motif)+'</div>':'')+'</td>'
      +'<td style="padding:6px 8px;white-space:nowrap">'+saEsc(ANN_STATUTS[x.statut]||x.statut)+'</td>'
      +'<td style="padding:6px 8px;white-space:nowrap">'+actions+'</td></tr>';
  }
  var h='<h4 style="margin:4px 0 8px">À traiter ('+ouverts.length+')</h4>';
  h+=ouverts.length?'<table style="width:100%;border-collapse:collapse">'+ouverts.map(function(x){ return ligne(x,(x.statut==="email_a_confirmer"?'':'<button class="tb-btn" data-lx-click="annAction(\'valider\','+Number(x.id)+',null)">✅ Masquer</button> ')+'<button class="tb-btn" data-lx-click="annAction(\'rejeter\','+Number(x.id)+',null)">✖ Rejeter</button>'); }).join("")+'</table>':'<div style="color:var(--text3)">Rien à traiter.</div>';
  h+='<h4 style="margin:18px 0 8px">Établissements masqués ('+mq.length+')</h4>';
  h+=mq.length?'<table style="width:100%;border-collapse:collapse">'+mq.map(function(m){ return '<tr style="border-top:1px solid var(--border)"><td style="padding:6px 8px"><b>'+saEsc(m.nom||"?")+'</b><div style="font-size:11px;color:var(--text3)">'+saEsc(m.ville||"")+' · SIRET '+saEsc(m.siret)+'</div></td><td style="padding:6px 8px;font-size:11px;color:var(--text3)">'+saEsc(m.motif||"")+(m.demande_le?' — '+saEsc(new Date(m.demande_le).toLocaleDateString("fr-FR")):'')+'</td><td style="padding:6px 8px;white-space:nowrap"><button class="tb-btn" data-lx-click="annAction(\'restaurer\',null,\''+saJs(m.siret)+'\')">↩ Restaurer</button></td></tr>'; }).join("")+'</table>':'<div style="color:var(--text3)">Aucun.</div>';
  if(traites.length) h+='<h4 style="margin:18px 0 8px">Derniers traités</h4><table style="width:100%;border-collapse:collapse">'+traites.map(function(x){ return ligne(x,saEsc(x.traite_par||"")); }).join("")+'</table>';
  box.innerHTML=h;
}
async function annAction(action,id,siret){
  var lib={valider:"Masquer cet établissement de l'annuaire ?",rejeter:"Rejeter ce signalement (l'établissement reste affiché) ?",restaurer:"Réafficher cet établissement dans l'annuaire ?"}[action];
  if(!lib||!(await lxConfirm(lib))) return;
  var r=await _sb.rpc("annuaire_moderation_action",{p_action:action,p_id:id,p_siret:siret});
  if(r.error){ (await lxAlert("❌ "+r.error.message)); return; }
  if(!r.data||!r.data.ok){ (await lxAlert("❌ Rien n'a été modifié"+(r.data&&r.data.error?" : "+r.data.error:""))); return; }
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
  return '<div class="card"><h3>🤖 Base de connaissances du bot</h3><div style="font-size:12px;color:var(--text2);margin-bottom:10px;line-height:1.5">Relue à chaque réponse du bot (aucun redéploiement). Uniquement des faits vérifiés dans l\u2019application ; les cas à confier à un humain contiennent <code>&lt;ESCALATE/&gt;</code>.</div><div style="margin-bottom:10px"><button class="tb-btn" data-lx-click="kbEditer(null)">+ Nouvelle entrée</button></div><div id="kbBox" style="font-size:13px;color:var(--text3)">Chargement…</div></div>';
}
async function kbCharger(){
  var box=document.getElementById("kbBox"); if(!box) return;
  var r=await _sb.from("support_bot_kb").select("cle,titre,ordre,contenu,actif,maj_le").order("ordre",{ascending:true}).order("cle",{ascending:true});
  if(r.error){ box.innerHTML='<div style="color:var(--red)">Erreur : '+saEsc(r.error.message)+'</div>'; return; }
  KB_LIGNES=r.data||[];
  box.innerHTML='<table style="width:100%;border-collapse:collapse">'+KB_LIGNES.map(function(k,i){
    return '<tr style="border-top:1px solid var(--border)'+(k.actif?'':';opacity:.5')+'"><td style="padding:6px 8px;font-family:var(--mono);font-size:11px">'+saEsc(k.cle)+'</td><td style="padding:6px 8px"><b>'+saEsc(k.titre||"")+'</b><div style="font-size:11px;color:var(--text3);max-width:520px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">'+saEsc(String(k.contenu||"").slice(0,200))+'</div></td><td style="padding:6px 8px;font-size:11px">'+saEsc(k.ordre)+'</td><td style="padding:6px 8px;font-size:11px;white-space:nowrap">'+(k.actif?'Actif':'Inactif')+'<div style="color:var(--text3)">'+saEsc(k.maj_le?new Date(k.maj_le).toLocaleDateString("fr-FR"):"")+'</div></td><td style="padding:6px 8px"><button class="tb-btn" data-lx-click="kbEditer('+saNum(i)+')">✏️ Modifier</button></td></tr>';
  }).join("")+'</table>';
}
function kbEditer(i){
  var k=(i===null||i===undefined)?null:KB_LIGNES[i];
  var old=document.getElementById("kbModal"); if(old) old.remove();
  var m=document.createElement("div"); m.id="kbModal";
  m.style.cssText="position:fixed;inset:0;background:rgba(0,0,0,.75);z-index:9999;display:flex;align-items:center;justify-content:center;padding:16px";
  m.innerHTML='<div style="background:var(--bg2);border:1px solid var(--border);border-radius:14px;padding:20px;max-width:760px;width:100%;max-height:92vh;overflow:auto">'
    +'<h3 style="margin-bottom:12px">'+(k?'Modifier « '+saEsc(k.cle)+' »':'Nouvelle entrée')+'</h3>'
    +'<label style="font-size:12px;color:var(--text2)">Clé (minuscules, chiffres, _)</label><input id="kbCle" maxlength="60" style="width:100%;padding:9px;border-radius:8px;border:1px solid var(--border);background:var(--bg3);color:var(--text);margin:4px 0 10px"'+(k?' disabled':'')+'>'
    +'<label style="font-size:12px;color:var(--text2)">Titre</label><input id="kbTitre" maxlength="200" style="width:100%;padding:9px;border-radius:8px;border:1px solid var(--border);background:var(--bg3);color:var(--text);margin:4px 0 10px">'
    +'<div style="display:flex;gap:12px;align-items:center;margin-bottom:10px"><label style="font-size:12px;color:var(--text2)">Ordre <input id="kbOrdre" type="number" style="width:90px;padding:7px;border-radius:8px;border:1px solid var(--border);background:var(--bg3);color:var(--text)"></label><label style="font-size:13px"><input id="kbActif" type="checkbox"> Actif</label></div>'
    +'<label style="font-size:12px;color:var(--text2)">Contenu</label><textarea id="kbContenu" rows="14" style="width:100%;padding:9px;border-radius:8px;border:1px solid var(--border);background:var(--bg3);color:var(--text);font-family:var(--mono);font-size:12px;margin:4px 0 12px"></textarea>'
    +'<div id="kbErr" style="color:var(--red);font-size:12px;min-height:16px;margin-bottom:8px"></div>'
    +'<div style="display:flex;gap:8px;justify-content:flex-end"><button class="tb-btn" data-lx-click="lxRetirerId(\'kbModal\')">Annuler</button><button class="tb-btn" style="background:var(--gold-bg);border-color:var(--gold);color:var(--gold)" id="kbOk">Enregistrer</button></div></div>';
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
  if(r.error||!r.data||!r.data.length){ err.textContent="Non enregistré : "+((r.error&&r.error.message)||"aucune ligne (droits ? double authentification ?)"); return; }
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
    (aRelire||[]).forEach(function(k){ var v=rs.data[k], att=patch[k]; if(String(v==null?"":v)!==String(att==null?"":att)) throw new Error("la base a refusé la valeur de « "+k+" »"); });
    return rs.data;
  }
  var cols=["id"].concat(aRelire||[]);
  var r=await _sb.from(table).update(patch).eq("id",id).select(cols.join(","));
  if(r.error) throw new Error(r.error.message);
  if(!r.data||!r.data.length) throw new Error("aucune ligne modifiée (droits refusés ou double authentification expirée : reconnectez-vous)");
  (aRelire||[]).forEach(function(k){ var v=r.data[0][k], att=patch[k]; if(String(v==null?"":v)!==String(att==null?"":att)) throw new Error("la base a refusé la valeur de « "+k+" »"); });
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
var SA_FORFAIT={essentiel:"Essentiel",pro:"Pro",pro_fondateur:"Pro Fondateur",autre:"Autre"};
function saCarte(t,v,sub,c){ return '<div style="background:var(--bg2);border:1px solid var(--border);border-radius:12px;padding:14px;min-width:150px;flex:1"><div style="font-size:11px;color:var(--text2);text-transform:uppercase;letter-spacing:.5px">'+t+'</div><div style="font-size:22px;font-weight:800;margin-top:4px;color:'+(c||'var(--text)')+'">'+v+'</div>'+(sub?'<div style="font-size:11px;color:var(--text2);margin-top:2px">'+sub+'</div>':'')+'</div>'; }

function rStripe(){
  setTimeout(saChargerOverview,0);
  return '<div id="saOverview" style="padding:20px;color:var(--text2)">Chargement des données Stripe…</div>';
}
async function saChargerOverview(){
  var el=document.getElementById("saOverview"); if(!el) return;
  var d=await saApi({op:"overview"});
  if(d.error){ el.innerHTML='<div style="color:var(--red)">❌ '+saEsc(d.error)+'</div><button type="button" class="tb-btn" style="margin-top:8px" data-lx-click="saChargerOverview()">Réessayer</button>'; return; }
  var a=d.abonnements||{}, f=a.par_forfait||{}; if(d.revenu) lxRevenuPoser(d.revenu); // 26/12/2026 (n° 18) : même relevé pour les trois écrans
  var h='<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px"><div style="font-size:12px;color:var(--text2)">Stripe en mode <b style="color:'+(d.mode==="live"?"var(--green)":"var(--orange)")+'">'+(d.mode==="live"?"RÉEL":"TEST")+'</b></div><div style="display:flex;gap:6px"><button class="tb-btn" data-lx-click="saExportFactures()">⬇️ Export factures (CSV)</button><button class="tb-btn" data-lx-click="saChargerOverview()">↻ Actualiser</button></div></div>';
  h+='<div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:16px">';
  h+=a.mrr==null?saCarte("Revenu mensuel","—",saEsc("chiffre non affiché plutôt que faux"+(d.revenu&&d.revenu.erreur?" : "+d.revenu.erreur:""))):saCarte("Revenu mensuel",saE(a.mrr),"abonnements facturés, remises déduites"+(d.revenu?" · "+saE(d.revenu.avant_remise)+" avant remise":""),"var(--gold)");
  h+=saCarte("Abonnés actifs",a.actifs||0,"Essentiel "+(f.essentiel||0)+" · Pro "+(f.pro||0)+" · Fondateur "+(f.pro_fondateur||0)+(a.incomplet?" · liste lue en partie":""));
  h+=saCarte("Ce mois-ci","+"+(a.nouveaux_mois||0)+" / −"+(a.departs_mois||0),"nouveaux / départs");
  h+=saCarte("Impayés",a.impayes||0,(a.fin_de_periode||0)+" résiliation(s) programmée(s)",(a.impayes?"var(--red)":null));
  h+=saCarte("Solde Stripe",saE(d.solde&&d.solde.disponible),"+ "+saE(d.solde&&d.solde.en_attente)+" en attente");
  h+='</div>';
  // Paiements des clients : sur le compte du salon (charges directes)
  var pc=d.paiements_clientes||{};
  h+='<div class="card" style="margin-bottom:14px;border-left:4px solid '+(pc.charges_directes?'var(--green)':'var(--orange)')+'"><div style="font-weight:800;margin-bottom:6px">💳 Paiements des clients</div>';
  h+='<div style="font-size:13px">'+(pc.charges_directes?'✅ Encaissés <b>directement sur le compte Stripe de chaque établissement</b> (frais et litiges chez l’établissement, rien sur le compte Luxyra).':'⏳ Encore en <b>ancien mode</b> : ils transitent par le compte Luxyra (frais Stripe à la charge de Luxyra). Bascule prévue.')+'</div>';
  h+='<div style="font-size:12px;color:var(--text2);margin-top:4px">Webhook « comptes connectés » vers luxyra.fr/api/stripe/webhook-connect : '+(pc.webhook_connect?'<b style="color:var(--green)">configuré ✓</b>':'<b style="color:var(--orange)">non trouvé dans la liste Stripe</b>')+(pc.dernier_evenement?' · dernier évènement reçu : <b>'+saEsc(saDernierEvenement(pc.dernier_evenement))+'</b>':' · aucun évènement reçu pour l\'instant')+'</div>';
  if((pc.webhooks||[]).length){ h+='<div style="font-size:11px;color:var(--text2);margin-top:6px">Webhooks vus par Stripe :'; pc.webhooks.forEach(function(w){ h+='<div>• '+saEsc(w.url)+' — '+saEsc(w.statut)+' — '+saEsc(w.evenements)+' évènement(s) : '+saEsc((w.liste||[]).join(", "))+'</div>'; }); h+='</div>'; }
  h+='</div>';
  // Litiges
  h+='<div class="card" style="margin-bottom:14px"><div style="font-weight:800;margin-bottom:8px">⚠️ Litiges à traiter ('+(d.litiges||[]).length+')</div>';
  if(!(d.litiges||[]).length) h+='<div style="font-size:12px;color:var(--text2)">Aucun litige en cours 👍</div>';
  (d.litiges||[]).forEach(function(x){ h+='<div style="display:flex;justify-content:space-between;gap:8px;padding:6px 0;border-top:1px solid var(--border);font-size:13px"><span>'+saE(x.montant)+' — '+saEsc(x.raison)+' — <b style="color:var(--red)">réponse avant le '+saD(x.echeance)+'</b></span><a href="https://dashboard.stripe.com/disputes/'+saEsc(x.id)+'" target="_blank" rel="noopener noreferrer" style="color:var(--gold)">Répondre dans Stripe ↗</a></div>'; });
  h+='</div>';
  // Factures impayées
  h+='<div class="card" style="margin-bottom:14px"><div style="font-weight:800;margin-bottom:8px">🧾 Factures d\'abonnement impayées ('+(d.factures_impayees||[]).length+')</div>';
  if(!(d.factures_impayees||[]).length) h+='<div style="font-size:12px;color:var(--text2)">Aucune</div>';
  (d.factures_impayees||[]).forEach(function(x){
    h+='<div style="display:flex;justify-content:space-between;gap:8px;align-items:center;padding:6px 0;border-top:1px solid var(--border);font-size:13px"><span><b>'+saEsc(x.salon)+'</b> — '+saE(x.montant)+' — '+saEsc(x.tentatives||0)+' tentative(s)'+(x.prochaine?' · prochaine le '+saD(x.prochaine):'')+'</span><span style="display:flex;gap:6px">';
    if(x.url) h+='<a class="dp-btn" style="font-size:11px" href="'+saEsc(x.url)+'" target="_blank" rel="noopener noreferrer">Voir</a>';
    if(x.salon_id) h+='<button class="dp-btn" style="font-size:11px" data-lx-click="saRelancer(\''+saJs(x.salon_id)+'\',\''+saJs(x.id)+'\',true)">Relancer le prélèvement</button>';
    h+='</span></div>';
  });
  h+='</div>';
  // Virements
  h+='<div class="card" style="margin-bottom:14px"><div style="font-weight:800;margin-bottom:8px">🏦 Virements vers le compte bancaire de Luxyra</div>';
  if(!(d.virements||[]).length) h+='<div style="font-size:12px;color:var(--text2)">Aucun virement</div>';
  (d.virements||[]).forEach(function(x){ h+='<div style="display:flex;justify-content:space-between;padding:4px 0;border-top:1px solid var(--border);font-size:13px"><span>'+saD(x.arrivee)+'</span><span>'+saE(x.montant)+' · '+saEsc(x.statut==="paid"?"versé":x.statut==="in_transit"?"en cours":x.statut)+'</span></div>'; });
  h+='</div>';
  // Comptes Stripe des salons
  h+='<div class="card"><div style="font-weight:800;margin-bottom:8px">💳 Comptes Stripe des établissements (paiements en ligne)</div>';
  if(!(d.salons_connect||[]).length) h+='<div style="font-size:12px;color:var(--text2)">Aucun salon</div>';
  (d.salons_connect||[]).forEach(function(x){ h+='<div style="display:flex;justify-content:space-between;padding:4px 0;border-top:1px solid var(--border);font-size:13px;cursor:pointer" data-lx-click="openD(\''+saJs(x.id)+'\')"><span>'+saEsc(x.nom)+'</span><span>'+saEsc(x.statut||"?")+'</span></div>'; });
  h+='</div>';
  el.innerHTML=h;
}

// --- Bloc « Gestion Stripe » dans la fiche d'un salon ---
function saBlocSalon(s){
  if(!s.stripeSub&&!s.stripeCust&&!s.connectId) return '';
  return '<div class="dp-section"><div class="dp-label">⚙️ Gestion Stripe</div><div id="saSalon-'+s.id+'"><button class="dp-btn" style="width:100%" data-lx-click="saChargerSalon(\''+saJs(s.id)+'\')">Charger abonnement, factures et paiements</button></div></div>';
}
async function saChargerSalon(id){
  var el=document.getElementById("saSalon-"+id); if(!el) return;
  el.innerHTML='<div style="font-size:12px;color:var(--text2)">Chargement…</div>';
  var d=await saApi({op:"salon",salon_id:id});
  if(d.error){ el.innerHTML='<div style="color:var(--red)">❌ '+saEsc(d.error)+'</div><button type="button" class="dp-btn" style="margin-top:8px" data-lx-click="saChargerSalon(\''+saJs(id)+'\')">Réessayer</button>'; return; }
  var h='';
  var ab=d.abonnement;
  if(ab){
    if(ab.pause) h+='<div class="dp-field"><span class="k">Prélèvement</span><span class="v" style="color:var(--orange);font-weight:700">En pause'+(ab.pause.reprise_le?' jusqu\'au '+saD(ab.pause.reprise_le):'')+'</span></div>';
    h+='<div class="dp-field"><span class="k">Abonnement</span><span class="v"><b>'+saEsc(SA_FORFAIT[ab.forfait]||ab.forfait)+'</b> · '+(ab.mensuel===null?'montant non lu (remise illisible)':saE(ab.mensuel)+'/mois')+' · '+saEsc(ab.statut)+'</span></div>';
    h+='<div class="dp-field"><span class="k">Prochaine échéance</span><span class="v">'+saD(ab.fin_periode)+(ab.annule_fin_periode?' <b style="color:var(--red)">(résiliation programmée)</b>':'')+'</span></div>';
    if(ab.essai_jusqu) h+='<div class="dp-field"><span class="k">Offert jusqu\'au</span><span class="v">'+saD(ab.essai_jusqu)+'</span></div>';
    (ab.remises||[]).forEach(function(r){ h+='<div class="dp-field"><span class="k">Remise</span><span class="v">'+saEsc(r.nom)+(r.fin?' (jusqu\'au '+saD(r.fin)+')':'')+'</span></div>'; });
    h+='<div style="display:flex;gap:6px;flex-wrap:wrap;margin:8px 0">';
    h+='<button class="dp-btn" style="font-size:11px" data-lx-click="saRemise(\''+saJs(id)+'\')">🏷 Appliquer une remise</button>';
    if((ab.remises||[]).length) h+='<button class="dp-btn" style="font-size:11px" data-lx-click="lxSaAction(\''+saJs(id)+'\',\'retirer_coupon\',\'Retirer la remise de cet établissement ?\')">Retirer la remise</button>';
    h+='<button class="dp-btn" style="font-size:11px" data-lx-click="saForfait(\''+saJs(id)+'\',\''+saJs(ab.forfait)+'\')">🔁 Changer de forfait</button>';
    if(ab.annule_fin_periode) h+='<button class="dp-btn success" style="font-size:11px" data-lx-click="lxSaAction(\''+saJs(id)+'\',\'reprendre\',\'Annuler la résiliation programmée ? L\\\'abonnement continuera normalement.\')">↩ Annuler la résiliation</button>';
    else h+='<button class="dp-btn" style="font-size:11px;color:var(--red)" data-lx-click="lxSaAction(\''+saJs(id)+'\',\'annuler_fin_periode\',\'Résilier cet abonnement à la fin de la période payée ('+saD(ab.fin_periode)+') ?\',true)">Résilier en fin de période</button>';
    h+='</div>';
  }
  if((d.factures||[]).length){
    h+='<div style="font-weight:700;font-size:12px;margin:10px 0 4px">Factures Luxyra</div>';
    d.factures.forEach(function(f){
      var st={paid:"payée",open:"<b style='color:var(--red)'>impayée</b>",void:"annulée",draft:"brouillon",uncollectible:"irrécouvrable"}[f.statut]||saEsc(f.statut);
      h+='<div style="display:flex;justify-content:space-between;gap:6px;align-items:center;font-size:12px;padding:4px 0;border-top:1px solid var(--border)"><span>'+saD(f.date)+' · '+saEsc(f.numero||"")+' · '+saE(f.statut==="paid"?f.paye:f.du)+' · '+st+'</span><span style="display:flex;gap:4px">';
      if(f.pdf) h+='<a class="dp-btn" style="font-size:10px;padding:3px 7px" href="'+saEsc(f.pdf)+'" target="_blank" rel="noopener noreferrer">PDF</a>';
      if(f.statut==="open") h+='<button class="dp-btn" style="font-size:10px;padding:3px 7px" data-lx-click="saRelancer(\''+saJs(id)+'\',\''+saJs(f.id)+'\')">Relancer</button>';
      if(f.statut==="paid"&&f.payment_intent) h+='<button class="dp-btn" style="font-size:10px;padding:3px 7px" data-lx-click="saRembourser(\''+saJs(id)+'\',\''+saJs(f.payment_intent)+'\','+Number(f.paye)+',\'abonnement Luxyra\')">Rembourser</button>';
      h+='</span></div>';
    });
  }
  var c=d.connect;
  if(c){
    h+='<div style="font-weight:700;font-size:12px;margin:12px 0 4px">Compte Stripe de l’établissement</div>';
    h+='<div style="font-size:12px">Encaissements : '+(c.encaissements?'✅':'❌')+' · Virements : '+(c.virements?'✅':'❌')+' · Dossier envoyé : '+(c.dossier_envoye?'✅':'❌')+'</div>';
    if(c.blocage) h+='<div style="font-size:12px;color:var(--red)">Blocage : '+saEsc(c.blocage)+'</div>';
    if((c.en_retard||[]).length) h+='<div style="font-size:12px;color:var(--red)">En retard : '+saEsc(c.en_retard.join(", "))+'</div>';
    if((c.a_fournir||[]).length) h+='<div style="font-size:12px;color:var(--orange)">À fournir : '+saEsc(c.a_fournir.join(", "))+'</div>';
    if(!c.encaissements||!c.virements||(c.a_fournir||[]).length) h+='<button class="dp-btn" style="font-size:11px;margin-top:6px" data-lx-click="saLienInscription(\''+saJs(id)+'\')">🔗 Lien pour terminer son inscription Stripe</button>';
    var P=d.paiements_clientes||[];
    h+='<div style="font-weight:700;font-size:12px;margin:12px 0 4px">Paiements des clients (90 jours) : '+P.length+'</div>';
    P.forEach(function(p){
      var stl={succeeded:"payé",requires_capture:"empreinte en attente",canceled:"annulé",processing:"en cours"}[p.statut]||saEsc(p.statut);
      h+='<div style="display:flex;justify-content:space-between;gap:6px;align-items:center;font-size:12px;padding:4px 0;border-top:1px solid var(--border)"><span>'+saD(p.date)+' · '+saE(p.montant)+' · '+saEsc(p.type||"")+' · '+stl+(p.rembourse?' · <b>remboursé '+saE(p.rembourse)+'</b>':'')+'<br><span style="color:var(--text2)">'+saEsc(p.description).slice(0,90)+'</span></span>';
      if(p.statut==="succeeded"&&p.rembourse<p.montant) h+='<button class="dp-btn" style="font-size:10px;padding:3px 7px" data-lx-click="saRembourser(\''+saJs(id)+'\',\''+saJs(p.id)+'\','+(p.montant-p.rembourse)+',\'paiement d\\\'un client (repris sur le compte de l’établissement)\')">Rembourser</button>';
      h+='</div>';
    });
  }
  if(!h) h='<div style="font-size:12px;color:var(--text2)">Aucune donnée Stripe pour cet établissement.</div>';
  h+='<button class="dp-btn" style="width:100%;margin-top:10px;font-size:11px" data-lx-click="saChargerSalon(\''+saJs(id)+'\')">↻ Actualiser</button>';
  el.innerHTML=h;
}
async function saAction(id,body,question,danger){
  if(question && !(await lxConfirm((danger?"⚠️ ":"")+question))) return;
  body.salon_id=id;
  var m=(await lxSaisie("Motif (gardé dans le journal admin) :","")); if(m===null) return; body.motif=m;
  var d=await saApi(body);
  if(d.error) (await lxAlert(lxEchecTexte(d))); else (await lxAlert("✅ Fait"));
  saChargerSalon(id);
}
async function saRemise(id){
  var t=(await lxSaisie("Remise : tape un pourcentage (ex. 50%) ou un montant en euros (ex. 5€)","50%")); if(t===null) return;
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
  (await lxAlert(d.error?lxEchecTexte(d):"✅ Facture payée"));
  if(depuisOverview) saChargerOverview(); else saChargerSalon(id);
}
async function saRembourser(id,pi,max,nature){
  var m=(await lxSaisie("Rembourser un "+nature+".\nMontant à rembourser (max "+saE(max)+") :",String(max).replace(".",","))); if(m===null) return;
  var mt=parseFloat(String(m).replace(",",".")); if(!(mt>0)||mt>max+0.001){ (await lxAlert("Montant invalide")); return; }
  var motif=(await lxSaisie("Motif du remboursement (obligatoire) :","")); if(!motif) return;
  if(!(await lxConfirm("⚠️ Confirmer le remboursement de "+saE(mt)+" ? Action irréversible."))) return;
  var d=await saApi({op:"rembourser",salon_id:id,payment_intent:pi,montant:mt,motif:motif,reste_vu:(/^abonnement/.test(String(nature||""))?undefined:max)}); /* 01/11 : reste affiché contrôlé par le serveur (paiements clients) ; factures d'abonnement : le montant affiché est le total payé, le serveur relit Stripe (verrou + relecture) */
  (await lxAlert(d.error?(d.reseau?"Résultat inconnu : la réponse n’est pas arrivée. Le remboursement a peut-être été fait : vérifiez ce paiement (ci-dessous ou dans Stripe) avant de recommencer.":"❌ "+d.error):"✅ "+saE(d.montant)+" remboursés",d.reseau?{titre:"Remboursement à vérifier"}:undefined));
  saChargerSalon(id);
}
async function saLienInscription(id){
  var d=await saApi({op:"lien_inscription",salon_id:id});
  if(d.error){ (await lxAlert("❌ "+d.error)); return; }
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
    if(j.success){ (await lxAlert("✅ "+n+" mois offerts. Prochaine échéance : "+(j.next_billing?fmtD(j.next_billing):"à vérifier dans Stripe"))); if(typeof loadData==="function") loadData(); }
    else { (await lxAlert(lxEchecTexte(j.error?j:{error:"réponse inattendue",reseau:true}))); }
  }catch(e){ (await lxAlert("❌ "+(e&&e.message))); }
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
  var _msgC=isFree?("Offrir le plan "+plan+(freeUntil?" jusqu\u2019au "+fmtD(freeUntil):" sans limite de durée")+" ?"+(_sC&&_sC.stripeSub?"\n\nLa facturation Stripe de cet établissement sera mise en pause pendant l\u2019offre.":"")):("Retirer le plan offert ?"+(_sC&&_sC.stripeSub?"\n\nLa facturation Stripe reprendra.":""));
  if(!(await lxConfirm(_msgC,{titre:isFree?"Plan offert":"Retrait du plan offert",ok:isFree?"Offrir":"Retirer",danger:!isFree}))) return;
  // 28/12/2026 (lot 2, n° 31) : prélèvement et fiche dans UNE opération : si la fiche ne peut pas être enregistrée, le prélèvement est remis comme avant
  var _s0=gSalon(id), _dt=isFree?(plan+(freeUntil?" jusqu'au "+freeUntil:" illimité")):"";
  if(_s0&&_s0.stripeSub){
    var dz=await saApi({op:"plan_offert",salon_id:id,offert:isFree,plan:plan,jusqu_au:freeUntil||"",details:_dt});
    if(dz.error){ (await lxAlert(dz.reseau?"Résultat inconnu : la réponse n’est pas arrivée. Rouvrez la fiche et vérifiez le plan offert et le prélèvement avant de recommencer.":"❌ "+dz.error,{titre:"Plan offert non confirmé"})); lxPrelevementCharger(id); return; }
  } else {
    var _rf=await _sb.rpc("admin_salon_maj",{p_id:id,p_patch:update,p_action:isFree?"PLAN_OFFERT":"PLAN_OFFERT_RETIRE",p_details:_dt});
    if(_rf.error||!_rf.data){ (await lxAlert("❌ Plan offert non enregistré : "+((_rf.error&&_rf.error.message)||"aucune ligne (droits ? double authentification ?)"))); return; }
  }
  var s=gSalon(id);
  if(s){s.isFree=isFree;s.freeUntil=freeUntil;s.plan=isFree?plan:s.plan;s.status=isFree?"active":s.status;}
  lxTdbPerime();
  (await lxAlert("\u2705 "+(isFree?"Plan "+plan+" offert"+(freeUntil?" jusqu\u2019au "+fmtD(freeUntil):" (illimit\u00e9)"):"Plan gratuit d\u00e9sactiv\u00e9")));
  openD(id);
}

async function addSmsCredits(id,nb){
  var m=(await lxSaisie("Motif (gardé dans l'historique) :","Geste commercial")); if(m===null) return;
  var v=await smsMouvement(id,nb,m); if(v!==null){ var s=gSalon(id); if(s) s.smsCredits=v; (await lxAlert("✅ +"+nb+" SMS — solde "+v)); openD(id); }
}

async function addSmsCreditsCustom(id){
  var nb=(await lxSaisie("Nombre de SMS \u00e0 ajouter :"));
  if(!nb||isNaN(nb)||+nb<=0)return;
  await addSmsCredits(id,+nb);
}

async function resetSmsCredits(id){
  var s=gSalon(id); var cur=s?(s.smsCredits||0):0; if(!cur){ (await lxAlert("Solde déjà à 0")); return; }
  if(!(await lxConfirm("Remettre le solde SMS à 0 ("+cur+" SMS retirés) ?")))return;
  var m=(await lxSaisie("Motif (gardé dans l'historique) :","")); if(m===null) return;
  var v=await smsMouvement(id,-cur,m||"Remise à zéro"); if(v===null) return;
  if(s){s.smsCredits=v;}
  (await lxAlert("\u2705 Solde SMS remis \u00e0 0"));
  openD(id);
}

// ===================================================================================================
// 2026-10-31 (lot B, CSP stricte) : actions nommées qui remplacent le code écrit directement dans les attributs
// (la page n'exécute plus aucun code inline : script-src 'self'). Appelées par le répartiteur d'événements (lxRepartir).
// ===================================================================================================
function lxPoser(k,v){ if(!/^(_[A-Za-z0-9]+|CHAT_[A-Z_]+)$/.test(String(k))) return; window[k]=v; }
function lxPoserRendre(k,v){ lxPoser(k,v); render(); }
function lxPushToggleEtRendre(id,ev,on){ return lxPushToggleEvent(id,ev,on).then(lxRenderPushDevices); }
function lxMfaBandeauReplier(btn){ var p=btn.parentNode; var r=p.getAttribute('data-replie')==='1'; p.setAttribute('data-replie',r?'0':'1'); var c=p.querySelector('.lxMfaCorps'); if(c) c.style.display=r?'':'none'; btn.textContent=r?'✕':'🔐'; }
function lxTdbRessayer(){ window._TDBerr=null; Object.keys(window._TDBc).forEach(function(n){ window._TDBc[n].err=null; }); lxTdbCharger(true); }
function lxTdbPlusMemo(ouvert){ try{ localStorage.setItem('lx_tdb_plus',ouvert?'1':'0'); }catch(e){} }
function lxPushPlusTard(){ window._lxAdminPushLater=true; var b=document.getElementById('pushBanner'); if(b) b.style.display='none'; }
function lxScSurvol(el,on){ el.style.borderColor=on?'var(--gold)':''; }
function lxChatFiltre(f){ window.CHAT_FILTER=f; CHAT_RECH=null; render(); }
function lxChatSalonRech(v){ window.CHAT_SALON_SEARCH=v; chatRenderListe(); }
function lxChatRechEntree(e,el){ if(e.key==='Enter'){ e.preventDefault(); chatRechercher(el.value); } }
function lxChatRechEffacer(){ CHAT_RECH=null; chatRenderListe(); }
function lxChatFichiers(el){ chatAjouterFichiers(el.files); el.value=''; }
function lxChatFermer(){ window.CHAT_ACTIVE=null; chatQuitterCanal(); render(); }
function lxChatCtx(m){ CHAT_MOBILE_CTX=(m===2)?!CHAT_MOBILE_CTX:!!m; var g=document.getElementById('chatG'); if(g) g.classList.toggle('ctx',CHAT_MOBILE_CTX); }
function lxChatPlus(){ window.CHAT_LIMITE=(window.CHAT_LIMITE||300)+300; loadChatThread(); }
function lxChatRetirerFichier(i){ CHAT_FICHIERS.splice(i,1); chatRenderFichiers(); }
function lxChatOuvrirBoite(conv,salon){ window.CHAT_VUE='boite'; window.CHAT_FILTER='tous'; return openChatConv(conv,salon); }
function lxFermerSiFond(e,el){ if(e.target===el) el.remove(); }
function lxRetirerProche(el,sel){ var x=el.closest(sel); if(x) x.remove(); }
function lxCdOuvrir(id,ouvert){ window._lxCdOuvert=window._lxCdOuvert||{}; if(ouvert) window._lxCdOuvert[id]=true; else delete window._lxCdOuvert[id]; lxCdCharger(); }
function lxCdPlus(n){ window._lxCdLimite=Number(n)||15; lxCdCharger(); }
function lxBasculerSuivant(el){ var d=el.parentNode.nextElementSibling; if(d) d.style.display=d.style.display==='none'?'block':'none'; }
function lxClotSalon(v){ window._clotSalon=v||null; render(); }
function lxClotJour(){ window._clotDate=window._clotDate?null:lxJourParis(); render(); }
function lxClotPlus(){ window._clotLimite=(window._clotLimite||200)+200; render(); }
function lxAsRech(v){ window._AF.q=v; asRafraichir(); }
function lxAsFiltres(ouvert){ window._asFiltresOuverts=ouvert; }
function lxAsSelVider(){ window._ASEL={}; asRafraichir(); }
function lxSelectionner(el){ try{ el.select(); }catch(e){} }
function lxContratHash(el){ var a=[]; try{ a=JSON.parse(el.getAttribute('data-a')||'[]'); }catch(e){} return showContratHash.apply(null,a); }
function lxJF(k,v){ if(['jours','salon','action','q','auto'].indexOf(k)<0) return; window._JF=window._JF||{}; window._JF[k]=(k==='auto')?(v?'1':''):(typeof v==='string'&&(k==='action'||k==='q')?v.trim():v); window._JLim=500; lxJournalCharger(); }
function lxAsActionMenu(id,sel){ var v=sel.value; sel.selectedIndex=0; return asAction(id,v); }
function lxRechFermer(){ var r=document.getElementById('lxRech'); if(r) r.remove(); }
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
function lxSidebarBascule(){ var sb=document.querySelector('.sidebar'); if(!sb) return; var o=!sb.classList.contains('open'); lxSidebarEtat(o); if(o){ var f=sb.querySelector('button,a,[tabindex]'); if(f) try{ f.focus(); }catch(_e){} } }
document.addEventListener('keydown', function(e){ if(e.key!=='Escape') return; var sb=document.querySelector('.sidebar'); if(sb && sb.classList.contains('open') && window.innerWidth<=900 && !document.querySelector('[role="dialog"][aria-modal="true"]:not([hidden])')){ lxSidebarEtat(false); var bt=document.querySelector('.burger'); if(bt) try{ bt.focus(); }catch(_e){} } });
window.addEventListener('resize', function(){ lxSidebarEtat(); });
document.addEventListener('DOMContentLoaded', function(){ lxSidebarEtat(); });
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
['addModal','addSmsCredits','addSmsCreditsCustom','annAction','asAction','asAjouterEtiquette','asAjouterNote','asChargerSupport','asExport','asGroupe','asOnglet','asRepondreSupport','asRetirerEtiquette','asSauverRappel','asSel','asSelTout','asSet','asVoirApp','brevoCharger','brevoSauverReglages','chatAcChoisir','chatChangerStatut','chatColler','chatMode','chatOuvrirPiece','chatRTypesEditer','chatRTypesSupprimer','chatReactiverBot','chatRevueAjouterKb','chatRevueCharger','chatSurSaisie','chatTouchesSaisie','chatVue','chatIa','chatIaGarder','chatIaReprendre','chatIaUtiliser','closeDetail','closeMod','createFromDem','delDem','delMig','doAdminLogout','doAdminLogoutPartout','doLogin','doSaveLegal','editLegal','editUserId','emBasculer','emEditer','emSauver','emSupprimer','kbEditer','loadAppConfigEditor','loadSystemHealth','lxARCharger','lxARDetail','lxARTraiter','lxAlerteOuvrir','lxTdbNcTous','lxFicheAbonnement','lxPrelevementCharger','lxPrelevementReprendre','lxSupportOuvrir','lxRevenuRelire','lxAnaCacheClear','lxAppliquerSiret','lxAsActionMenu','lxAsFiltres','lxAsRech','lxAsSelVider','lxAttEdOuvrir','lxAttEdVoir','lxAttRelanceBasculer','lxAutoFixPgrst','lxBandeauReplier','lxBasculerSuivant','lxBonsCharger','lxCdAccord','lxCdAnnuler','lxCdEnvoyer','lxCdOuvrir','lxCdPlus','lxChatCtx','lxChatFermer','lxChatFichiers','lxChatFiltre','lxChatOuvrirBoite','lxChatPlus','lxChatRechEffacer','lxChatRechEntree','lxChatRecharger','lxChatRetirerFichier','lxChatSalonRech','lxCloseErrorDetail','lxClotJour','lxClotPlus','lxClotSalon','lxContratHash','lxCopier','lxDesinsCharger','lxEmailStatsCharger','lxExportNf525','lxFermerSiFond','lxJF','lxJournalCharger','lxJournalPlus','lxLienCopier','lxLienMail','lxLienMaj','lxMarkResolvedManual','lxMfaActiver','lxMfaBandeauReplier','lxMfaFermer','lxModeAvanceBasculer','lxOfferMonths','lxOuvrirDoc','lxOuvrirLien','lxPoserRendre','lxPushDisable','lxPushEnable','lxPushPlusTard','lxPushTest','lxPushToggleEtRendre','lxRaccourci','lxRechAller','lxRechSalon','lxRechercheOuvrir','lxRequestClaudeFix','lxRetentionLancer','lxRetirerId','lxRetirerProche','lxRgpdCharger','lxSaAction','lxRecharger','lxListesReessayer','lxClotRelire','asGroupeArreter','emCharger','chatRTypesCharger','asChargerNotes','asChargerJournal','lxSauvCharger','lxScDrag','lxScDragEnd','lxScDrop','lxScMove','lxScSurvol','lxSelectionner','lxSetGroupedPeriod','lxShowErrorDetail','lxSidebarBascule','lxSmsSimul','lxSnoozeSignature','lxSuiviEtape','lxSuiviRappelEffacer','lxTdbCharger','lxTdbPlusMemo','lxTdbRessayer','lxTestMigrationPush','lxToggle1000','lxVerifierSiret','nav','openChatConv','openD','rMonitoringRefresh','resetDocs','resetSmsCredits','resolveChatConv','saChargerOverview','saChargerSalon','saExportFactures','saForfait','saLienInscription','saRelancer','saRembourser','saRemise','saveAppConfig','saveFreePlan','saveNotes','sendChatMsg','showMigrationMessage','showSalonContrat','admConditionsParticulieres','smsAjuster','smsBloquer','smsHistorique','smsSauverReglages','toggleDocLock','toggleDrawerFull','updDem','updMig','verifSalon','lxAller'].forEach(function(k){ LX_ACTIONS[k]=1; });
var LX_SEULES=Object.create(null);
['asAction','lxPrelevementReprendre','saRembourser','resetSmsCredits','lxSaAction','saveFreePlan','saRemise','saForfait','lxRetentionLancer','emSupprimer','delDem','delMig','lxExportNf525','doAdminLogoutPartout','smsAjuster','smsBloquer','addSmsCredits','addSmsCreditsCustom','lxOfferMonths','verifSalon','toggleDocLock','resetDocs','lxAppliquerSiret','doSaveLegal','editUserId','lxAsActionMenu','asGroupe','saExportFactures','lxMarkResolvedManual','lxARTraiter','chatRTypesSupprimer','kbEditer','saveAppConfig','annAction','updDem','updMig','createFromDem','asVoirApp'].forEach(function(k){ LX_SEULES[k]=1; });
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
  var A=window._lxAud, per=[[7,'7 j'],[30,'30 j'],[365,'12 mois']], ong=[['ensemble','Vue d’ensemble'],['clients','👤 Comptes clients'],['visites','🌐 Visites du site'],['recherches','🔎 Recherches']];
  var h='<div class="topbar"><h1>Audience & clients <span>Statistiques globales, sans cookie</span></h1><div style="display:flex;gap:6px;flex-wrap:wrap">';
  per.forEach(function(p){ h+='<button type="button" class="tb-btn" style="'+(A.jours===p[0]?'background:var(--gold-bg);border-color:var(--gold);color:var(--gold)':'')+'" data-lx-click="lxAudPeriode('+p[0]+')">'+p[1]+'</button>'; });
  h+='<button type="button" class="tb-btn" data-lx-click="lxAudCharger()">⟳</button></div></div>';
  h+='<div class="lx-subbar" role="tablist" aria-label="Rubriques">';
  ong.forEach(function(o){ var act=A.onglet===o[0]; h+='<button type="button" role="tab" aria-selected="'+(act?'true':'false')+'" class="tb-btn" style="'+(act?'background:var(--gold-bg);border-color:var(--gold);color:var(--gold)':'')+'" data-lx-click="lxAudOnglet(\''+o[0]+'\')">'+o[1]+'</button>'; });
  h+='</div><div id="audZone"><div class="card" style="color:var(--text3)">Chargement…</div></div>';
  return h;
}
function lxAudPeriode(j){ window._lxAud.jours=Number(j)||30; window._lxAud.d=null; render(); }
function lxAudOnglet(o){ window._lxAud.onglet=String(o||'ensemble'); render(); }
async function lxAudCharger(){
  var el=document.getElementById('audZone'); if(!el) return; var A=window._lxAud;
  var r=await _sb.rpc('admin_audience',{p_jours:A.jours});
  if(r.error){ el.innerHTML='<div class="card" style="color:var(--red)">❌ '+saEsc(r.error.message)+'<div style="font-size:11px;color:var(--text3);margin-top:6px">RPC admin_audience : appliquer docs/migrations_1103_audience/audience.sql.</div></div>'; return; }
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
  var st='font-size:12.5px;line-height:1.6;margin-bottom:12px';
  if(!f.depuis) return '<div class="card" style="'+st+';border-color:rgba(255,193,7,.45);background:rgba(255,193,7,.06)"><b>Fiabilité des chiffres</b><br>Les visites affichées incluent encore des robots. Le filtrage démarre dès la mise en ligne de la nouvelle mesure.</div>';
  var serv=Number(f.servies)||0, conf=Number(f.confirmees)||0, rd=Number(f.robots_declares)||0, cd=Number(f.centres_donnees)||0;
  var sans=Math.max(0, serv-conf), ecart=rd+cd+sans, tot=conf+ecart;
  var h='<div class="card" style="'+st+';border-color:rgba(76,175,80,.35);background:rgba(76,175,80,.06)"><b>Fiabilité des chiffres</b><br>'+
    'Depuis le '+_lxDt(f.depuis)+', une page vue est comptée seulement quand le navigateur du visiteur confirme l’affichage. Les robots sont écartés.';
  h+='<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin-top:10px">'+
    _lxAudKpi('Pages vues réelles',_lxAudN(conf),tot?_lxAudPct(conf,tot)+' % du trafic reçu':'','up')+
    _lxAudKpi('Robots écartés',_lxAudN(ecart),tot?_lxAudPct(ecart,tot)+' % du trafic reçu':'','')+'</div>';
  if(detail){
    h+='<div style="margin-top:8px;color:var(--text2)">Détail des accès écartés : '+_lxAudN(rd)+' robots déclarés (moteurs, outils, IA) · '+_lxAudN(cd)+' accès depuis des centres de données · '+_lxAudN(sans)+' pages envoyées mais jamais affichées par un navigateur.</div>';
  }
  if((Number(f.vues_avant)||0)>0) h+='<div style="margin-top:8px;color:var(--text3)">La période affichée contient aussi '+_lxAudN(f.vues_avant)+' pages vues comptées avant le '+_lxDt(f.depuis)+', robots inclus : ces anciens chiffres sont surévalués et ne peuvent pas être recalculés.</div>';
  return h+'</div>';
}
function _lxAudKpi(label,val,sous,cls){ return '<div class="kpi"><div class="kpi-label">'+saEsc(label)+'</div><div class="kpi-value" style="font-size:24px">'+val+'</div>'+(sous?'<div class="kpi-sub" style="'+(cls==='up'?'color:var(--green)':cls==='dn'?'color:var(--red)':'')+'">'+sous+'</div>':'')+'</div>'; }
function _lxAudLignes(arr,lib,cle,tot){ if(!arr||!arr.length) return '<div style="font-size:12px;color:var(--text3)">Pas encore de données.</div>'; var mx=Math.max.apply(null,arr.map(function(x){return Number(x[cle])||0;}))||1;
  return arr.map(function(x){ var n=Number(x[cle])||0; return '<div style="padding:6px 0;border-bottom:1px solid var(--border)"><div style="display:flex;justify-content:space-between;gap:8px;font-size:13px"><span>'+saEsc(lib(x))+'</span><b>'+_lxAudN(n)+(tot?' <span style="font-weight:400;color:var(--text3);font-size:11px">'+_lxAudPct(n,tot)+' %</span>':'')+'</b></div><div style="height:5px;background:var(--bg4,#273046);border-radius:4px;margin-top:3px"><div style="height:5px;width:'+Math.max(2,Math.round(n*100/mx))+'%;background:var(--gold);border-radius:4px"></div></div></div>'; }).join(''); }
function _lxAudBarres(serie,cle,titre){ var s=serie||[]; if(s.length>60){ var g={}; s.forEach(function(x){ var k=String(x.jour).slice(0,7); g[k]=(g[k]||0)+(Number(x[cle])||0); }); s=Object.keys(g).sort().map(function(k){ var o={jour:k}; o[cle]=g[k]; return o; }); }
  var mx=Math.max.apply(null,s.map(function(x){return Number(x[cle])||0;}))||1;
  return '<div title="'+saEsc(titre)+'" style="display:flex;align-items:flex-end;gap:2px;height:90px;margin-bottom:8px">'+s.map(function(x){ var n=Number(x[cle])||0; return '<div title="'+saEsc(x.jour)+' : '+_lxAudN(n)+'" style="flex:1;min-width:2px;height:'+Math.max(n?4:1,Math.round(n*100/mx))+'%;background:'+(n?'linear-gradient(180deg,#e8c873,#a8862e)':'var(--border)')+';border-radius:3px 3px 0 0"></div>'; }).join('')+'</div>'; }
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
      _lxAudKpi('Visiteurs (par jour, cumulés)',_lxAudN(d.visiteurs),evo===null?_lxAudN(d.vues)+' pages vues':(evo>=0?'+':'')+evo+' % vs période préc.',evo===null?'':(evo>=0?'up':'dn'))+
      _lxAudKpi('Visites page Pro',_lxAudN(d.visites_pro),'→ '+_lxAudN(e.etablissements)+' établissement(s) créé(s)','up')+
      _lxAudKpi('Recherches de salon',_lxAudN(rc.total),_lxAudN(rc.sans_resultat)+' sans résultat',rc.sans_resultat?'dn':'')+
      _lxAudKpi('Réservations en ligne',_lxAudN(d.reservations),'sur la période','')+'</div>';
    var et=[[e.visites_pro,'visites Pro, tarifs, métiers'],[e.inscription_ouverte,'ouvrent l’inscription'],[e.email_verifie,'e-mail vérifié'],[e.etablissements,'établissements créés'],[e.payants,'abonnés payants']];
    var pire=null; for(var i=1;i<et.length;i++){ var a=Number(et[i-1][0])||0, b=Number(et[i][0])||0; if(a>0){ var p=100-Math.round(b*100/a); if(p>0&&(!pire||p>pire.p)) pire={p:p,de:et[i-1][1],a:et[i][1]}; } }
    h+='<div class="card"><h3>🧲 Entonnoir établissements <span style="font-size:11px;color:var(--text3);font-weight:400">visite Pro → établissement inscrit</span></h3><div style="display:flex;gap:6px;flex-wrap:wrap;align-items:stretch">'+
      et.map(function(x,i){ return (i?'<div style="align-self:center;color:var(--text3)">›</div>':'')+'<div style="flex:1;min-width:110px;background:var(--bg3);border:1px solid var(--border);border-radius:10px;padding:10px;text-align:center"><b style="font-size:18px;display:block">'+_lxAudN(x[0])+'</b><small style="font-size:11px;color:var(--text3)">'+saEsc(x[1])+'</small></div>'; }).join('')+'</div>'+
      (pire?'<div style="font-size:12px;color:var(--text3);margin-top:8px">Étape qui perd le plus : <b style="color:var(--gold)">'+saEsc(pire.de)+' → '+saEsc(pire.a)+' ('+pire.p+' % d’abandon)</b></div>':'')+
      '<div style="font-size:11px;color:var(--text3);margin-top:6px">Toutes les étapes depuis le '+saEsc(d.entonnoir_depuis?_lxDt(d.entonnoir_depuis):'—')+' (début de la mesure ou de la période). Visites = visiteurs distincts par jour, additionnés (pages Pro, tarifs, métiers ; démo et à propos à part).</div></div>';
    h+='<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:12px">';
    h+='<div class="card"><h3>👤 Nouveaux comptes clients <span style="font-size:11px;color:var(--text3);font-weight:400">par jour</span></h3>'+_lxAudBarres(d.serie,'comptes','Nouveaux comptes')+lxAudResumeClients(c)+'</div>';
    h+='<div class="card"><h3>🌐 Pages les plus vues</h3>'+_lxAudLignes((d.pages||[]).slice(0,6),function(x){return LX_AUD_PAGES[x.page]||x.page;},'vues')+lxAudProvenance(d)+'</div>';
    h+='</div><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:12px">';
    h+='<div class="card"><h3>🔎 Ce que les gens cherchent</h3>'+_lxAudLignes(rc.metiers,function(x){return LX_AUD_METIERS[x.metier]||x.metier;},'nb')+'</div>';
    h+='<div class="card"><h3>📍 Villes recherchées <span style="font-size:11px;color:var(--text3);font-weight:400">sans établissement Luxyra = prospects</span></h3>'+lxAudVilles(rc.villes)+'</div></div>';
  } else if(A.onglet==='visites'){
    h+='<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px;margin-bottom:12px">'+_lxAudKpi('Visiteurs (par jour, cumulés)',_lxAudN(d.visiteurs),evo===null?'':(evo>=0?'+':'')+evo+' % vs période préc.',evo===null?'':(evo>=0?'up':'dn'))+_lxAudKpi('Pages vues',_lxAudN(d.vues),'')+_lxAudKpi('Visites page Pro',_lxAudN(d.visites_pro),'')+'</div>';
    h+='<div class="card"><h3>📅 Visiteurs par jour</h3>'+_lxAudBarres(d.serie,'visiteurs','Visiteurs')+'</div>';
    h+='<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:12px"><div class="card"><h3>🌐 Pages vues par rubrique</h3>'+_lxAudLignes(d.pages,function(x){return LX_AUD_PAGES[x.page]||x.page;},'vues',d.vues)+'</div>'+
      '<div class="card"><h3>🧭 Provenance</h3>'+_lxAudLignes(d.sources,function(x){return LX_AUD_SOURCES[x.source]||x.source;},'vues',d.vues)+'<h3 style="margin-top:14px">📱 Appareil</h3>'+_lxAudLignes(d.appareils,function(x){return x.appareil==='mobile'?'Mobile':'Ordinateur';},'vues',d.vues)+'</div></div>';
  } else if(A.onglet==='recherches'){
    h+='<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px;margin-bottom:12px">'+_lxAudKpi('Recherches',_lxAudN(rc.total),'')+_lxAudKpi('Sans résultat',_lxAudN(rc.sans_resultat),_lxAudPct(rc.sans_resultat,rc.total)+' % des recherches',rc.sans_resultat?'dn':'')+'</div>';
    h+='<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:12px"><div class="card"><h3>🔎 Métiers recherchés</h3>'+_lxAudLignes(rc.metiers,function(x){return LX_AUD_METIERS[x.metier]||x.metier;},'nb',rc.total)+'</div>'+
      '<div class="card"><h3>📍 Villes recherchées</h3>'+lxAudVilles(rc.villes)+'<div style="font-size:11px;color:var(--text3);margin-top:8px">La ville saisie est ramenée à la commune officielle (base INSEE, geo.api.gouv.fr), sinon le département pour un code postal (si le service ne répond pas), ou « autre » ; un code postal donne d’abord sa commune principale. Le texte libre (nom, prestation) n’est jamais enregistré.</div></div></div>';
  } else {
    h+='<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px;margin-bottom:12px">'+_lxAudKpi('Comptes clients',_lxAudN(c.total),'')+_lxAudKpi('Nouveaux sur la période',_lxAudN(c.nouveaux),c.nouveaux_prec!=null?'période préc. : '+_lxAudN(c.nouveaux_prec):'')+_lxAudKpi('Actifs (30 j)',_lxAudN(c.actifs_30j),'connectés en 30 j')+'</div>';
    h+='<div class="card"><h3>👤 Nouveaux comptes par jour</h3>'+_lxAudBarres(d.serie,'comptes','Nouveaux comptes')+lxAudResumeClients(c)+'</div>';
    h+=lxAudListeHtml();
  }
  h+='<div class="card" style="background:rgba(76,175,80,.06);border-color:rgba(76,175,80,.35);font-size:12.5px;line-height:1.55"><b>✅ Mesure d’audience conforme (règles CNIL)</b><br>'+
    '• Comptage par notre serveur, sans cookie ni traceur dans le navigateur, sans Google Analytics : pas de bandeau de consentement.<br>'+
    '• Aucune adresse IP ni identité conservée pour les visites et recherches : un code pseudonyme temporaire, qui change chaque jour, sert seulement à compter les visiteurs distincts, puis il est effacé.<br>'+
    '• Statistiques globales réservées à Luxyra, jamais revendues ni croisées. Robots et navigateurs « ne pas me suivre » non comptés. Effacement après 13 mois.<br>'+
    '• Comptes clients : consultation seulement, e-mails masqués, aucun export. '+saEsc(depuis)+'</div>';
  el.innerHTML=h;
}
function lxAudResumeClients(c){ var t=Number(c.total)||0;
  return '<div style="font-size:13px">'+[['Créés sur le site / l’appli client',Math.max(0,(Number(c.nouveaux)||0)-(Number(c.invites)||0))],['Invités par un établissement',c.invites],['Actifs (connectés en 30 j)',c.actifs_30j],['Accord offres SMS / e-mail',_lxAudPct(c.sms_offres,t)+' % / '+_lxAudPct(c.email_offres,t)+' %'],['Préavis inactivité 3 ans en cours',c.preavis]]
    .map(function(x){ return '<div style="display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px solid var(--border)"><span>'+saEsc(x[0])+'</span><b>'+(typeof x[1]==='string'?saEsc(x[1]):_lxAudN(x[1]))+'</b></div>'; }).join('')+'</div>'; }
function lxAudProvenance(d){ var t=Number(d.vues)||0; if(!t) return '';
  var s=(d.sources||[]).map(function(x){return saEsc(LX_AUD_SOURCES[x.source]||x.source)+' '+_lxAudPct(x.vues,t)+' %';}).join(' · ');
  var a=(d.appareils||[]).map(function(x){return (x.appareil==='mobile'?'mobile ':'ordinateur ')+_lxAudPct(x.vues,t)+' %';}).join(' · ');
  return '<div style="font-size:12px;color:var(--text3);margin-top:8px">Provenance : '+s+'<br>Appareil : '+saEsc(a)+'</div>'; }
function lxAudVilles(v){ if(!v||!v.length) return '<div style="font-size:12px;color:var(--text3)">Pas encore de données.</div>';
  return _lxTable(['Ville','Recherches','Établ. Luxyra'],v.map(function(x){ var n=Number(x.etablissements)||0; return [saEsc(x.ville),_lxAudN(x.nb)+(x.sans_resultat?' <span style="font-size:11px;color:var(--text3)">('+_lxAudN(x.sans_resultat)+' sans résultat)</span>':''),n+(n===0?' <span style="display:inline-block;font-size:10px;padding:2px 7px;border-radius:10px;background:rgba(239,83,80,.15);color:#ef9a9a;margin-left:4px">à démarcher</span>':'')]; })); }
async function lxAudClientsCharger(silencieux){
  var A=window._lxAud; var cle=(A.q||'')+'|'+A.page;
  if(A._lcEnCours && A._lcCle===cle) return silencieux?A._lcEnCours:A._lcEnCours.then(function(){ var z=document.getElementById('audListeCorps'); if(z) z.innerHTML=lxAudListeCorps(); }); // 03/11 : pas de double chargement de la même liste
  A._lcCle=cle; A._lcEnCours=(async function(){ try{ await lxAudClientsChargerFaire(silencieux); } finally { A._lcEnCours=null; } })();
  return A._lcEnCours;
}
async function lxAudClientsChargerFaire(silencieux){
  var A=window._lxAud; var r=await _sb.rpc('admin_comptes_clients',{p_q:A.q||null,p_limite:50,p_decalage:A.page*50});
  if(r.error){ A.liste={erreur:r.error.message}; } else A.liste=r.data||{total:0,lignes:[]};
  if(!silencieux){ var z=document.getElementById('audListeCorps'); if(z) z.innerHTML=lxAudListeCorps(); else lxAudDessiner(); }
}
// 03/11/2026 (audit E M6) : recherche lancée à la validation (Entrée) seulement -> une ligne de journal par recherche, pas par frappe
function lxAudClients(q){ var A=window._lxAud; A._qSaisie=String(q||'').slice(0,80); if(!A._qSaisie && A.q){ A.q=''; A.page=0; lxAudClientsCharger(false); } }
function lxAudClientsEntree(ev,el){ if(!ev||ev.key!=='Enter') return; ev.preventDefault(); var A=window._lxAud; A.q=String((el&&el.value)||'').slice(0,80); A.page=0; lxAudClientsCharger(false); }
function lxAudClientsPage(dp){ var A=window._lxAud; A.page=Math.max(0,A.page+(Number(dp)||0)); lxAudClientsCharger(false); }
async function lxAudEmail(id,el){
  var r=await _sb.rpc('admin_compte_client_email',{p_id:id});
  if(r.error){ toast('❌ '+r.error.message,'error'); return; }
  if(el) el.textContent=String(r.data||'');
  toast('E-mail affiché (consultation notée au journal admin).');
}
function lxAudListeHtml(){
  var A=window._lxAud;
  if(!A.liste){ setTimeout(function(){ lxAudClientsCharger(false); },10); }
  return '<div class="card"><h3>👤 Liste des comptes clients <span style="font-size:11px;color:var(--text3);font-weight:400">recherche par nom ou e-mail · consultation seulement, pas d’export</span></h3>'+
    '<input type="search" id="audClientQ" placeholder="🔍 Nom, prénom ou e-mail… (Entrée)" value="'+saEsc(A.q||'')+'" data-lx-input="lxAudClients(this.value)" data-lx-keydown="lxAudClientsEntree(event,this)" style="width:100%;max-width:360px;padding:8px 12px;border-radius:8px;border:1px solid var(--border);background:var(--bg3);color:var(--text);font-size:13px;margin-bottom:10px">'+
    '<div id="audListeCorps">'+lxAudListeCorps()+'</div>'+
    '<div style="font-size:11px;color:var(--text3);margin-top:6px">E-mail masqué par défaut ; affiché en entier au clic (consultation notée dans le journal admin). Une recherche par adresse e-mail est aussi notée au journal.</div></div>';
}
function lxAudListeCorps(){
  var A=window._lxAud, L=A.liste;
  if(!L) return '<div style="color:var(--text3)">Chargement…</div>';
  if(L.erreur) return '<div style="color:var(--red)">❌ '+saEsc(L.erreur)+'</div>';
  var tot=Number(L.total)||0;
  var h=_lxTable(['Client','Créé le','Origine','Dernière connexion','RDV','Offres'],(L.lignes||[]).map(function(x){
    return [saEsc(x.nom||'—')+' · <a href="#" title="Afficher l’e-mail complet (noté au journal)" data-lx-click="lxAudEmail(\''+saJs(x.id)+'\',this);return false" style="color:var(--gold)">'+saEsc(x.email)+'</a>'+(x.preavis?' <span style="font-size:10px;color:var(--orange)">préavis</span>':''),
      _lxDt(x.cree_le), x.origine==='invite'?'Invité par un établissement':'Site / appli', x.derniere_connexion?_lxDt(x.derniere_connexion):'—', _lxAudN(x.rdv),
      'SMS '+(x.sms_offres?'✓':'✗')+' · e-mail '+(x.email_offres?'✓':'✗')]; }),'Aucun compte trouvé.');
  h+='<div style="display:flex;justify-content:space-between;align-items:center;margin-top:8px;font-size:12px;color:var(--text3)"><span>'+_lxAudN(tot)+' compte(s)'+(tot>50?' · page '+(A.page+1)+' / '+Math.ceil(tot/50):'')+'</span><span style="display:flex;gap:6px">'+
    (A.page>0?'<button type="button" class="tb-btn" data-lx-click="lxAudClientsPage(-1)">‹ Préc.</button>':'')+((A.page+1)*50<tot?'<button type="button" class="tb-btn" data-lx-click="lxAudClientsPage(1)">Suiv. ›</button>':'')+'</span></div>';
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
async function lxVersionControler(){
  var ici=lxVersionIci(); if(!ici||!_online||document.visibilityState==="hidden"||Date.now()-_lxVerT<10*60000||document.getElementById("lxVersion")||document.getElementById("lxLectures")) return; _lxVerT=Date.now();
  try{
    var r=await lxBorner(fetch(location.pathname,{cache:"no-store",credentials:"same-origin"}),15000,null); if(!r||!r.ok) return;
    var m=/admin\/admin\.js\?v=([\w.-]+)/.exec(await r.text()); if(!m||m[1]===ici||document.getElementById("lxVersion")) return;
    var d=document.createElement("div"); d.id="lxVersion"; d.setAttribute("role","status"); d.style.cssText="position:fixed;left:50%;transform:translateX(-50%);bottom:16px;z-index:10030;width:min(460px,calc(100vw - 24px));box-sizing:border-box;background:var(--bg2);border:1px solid var(--gold);border-radius:12px;padding:12px 16px;display:flex;gap:10px;align-items:center;flex-wrap:wrap;box-shadow:0 8px 30px rgba(0,0,0,.5)";
    d.innerHTML='<div style="flex:1 1 200px;font-size:13.5px">Une version plus récente du panneau est disponible.</div><button type="button" class="tb-btn primary" data-lx-click="lxRecharger()">Recharger</button><button type="button" class="tb-btn" data-lx-click="lxRetirerId(\'lxVersion\')">Plus tard</button>'; document.body.appendChild(d);
  }catch(e){}
}
document.addEventListener("visibilitychange",function(){ if(document.visibilityState==="visible") lxVersionControler(); });
setInterval(lxVersionControler,30*60000);
