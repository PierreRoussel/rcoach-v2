// Règles de calcul, partagées par la page, le générateur et les tests. Longueurs en cm.
const REGLES={pose:3,marge:5,semelle:2,bras:1.2,disque:22.5,tete:25,charger:40,devant:120}
const Calc={
  poing:(taille)=>Math.round(taille*REGLES.bras),
  presse:(taille,poing)=>Math.ceil((poing||Calc.poing(taille))+REGLES.semelle+REGLES.disque+REGLES.marge),
  pose:(r)=>r.h+REGLES.pose,
  // Sans hauteur de barre publiée, on prend le haut du rack : résultat prudent.
  traction:(r)=>r.traction?(r.barre||r.h)+REGLES.tete+REGLES.marge:null,
  largeur:(r,barre)=>Math.max(r.l,barre+2*REGLES.charger),
  profondeur:(r)=>r.p+REGLES.devant,
  verdict(r,x){
    const pose=x.plafond>=Calc.pose(r),t=Calc.traction(r)
    return{pose,traction:pose&&t!==null&&x.plafond>=t,sansTraction:t===null,largeur:x.largeur?x.largeur>=Calc.largeur(r,x.barre):null,profondeur:x.profondeur?x.profondeur>=Calc.profondeur(r):null}
  }
}
if(typeof module!=='undefined')module.exports={Calc,REGLES}
