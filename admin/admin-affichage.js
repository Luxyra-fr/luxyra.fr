// Affichage sombre (par défaut) ou clair de l'administration (28/12/2026).
// Chargé dans <head>, de façon synchrone, AVANT les styles : la bonne couleur est posée dès le premier affichage, écran de connexion compris.
// Le choix est propre à cet appareil (stockage local, clé lx_admin_affichage) ; aucune donnée n'est envoyée.
(function(){
  var CLE="lx_admin_affichage";
  window.lxAffichagePoser=function(v,memoriser){
    v=v==="clair"?"clair":"sombre";
    document.documentElement.setAttribute("data-affichage",v);
    try{ var m=document.querySelector('meta[name="theme-color"]'); if(m) m.setAttribute("content",v==="clair"?"#f7f3e8":"#100f14"); }catch(_e){}
    if(memoriser){ try{ localStorage.setItem(CLE,v); }catch(_e){} }
  };
  var v=null; try{ v=localStorage.getItem(CLE); }catch(_e){}
  window.lxAffichagePoser(v,false);
})();
