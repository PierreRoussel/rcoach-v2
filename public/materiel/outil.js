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


const RACKS=[{"id":"decathlon-rack-120","nom":"Decathlon Rack 120 kg pliable","type":"Support de barre pliable","l":127.5,"p":77,"h":174.5,"barre":null,"charge":120,"traction":false,"plie":45,"src":"https://www.decathlon.fr/p/rack-de-musculation-120-kg-pliable-en-2-sec-et-ultra-compact/351775/m8861148","srcNom":"Decathlon","note":"Barre posée entre 95 et 160 cm"},{"id":"atx-prx-510","nom":"ATX PRX-510","type":"Cage","l":119,"p":117,"h":195,"barre":null,"charge":500,"traction":true,"plie":null,"src":"https://motionsports.de/en-lu/products/atx%C2%AE-power-rack-510-hohe-195-cm","srcNom":"Motionsports","note":"Barre de traction multi-prises"},{"id":"decathlon-rack-500","nom":"Decathlon Rack 500 pliable","type":"Rack pliable","l":128,"p":111,"h":214,"barre":208,"charge":200,"traction":true,"plie":47,"src":"https://www.decathlon.fr/p/rack-de-musculation-pliable-retractable-squat-bench-et-traction-rack-500/_/R-p-330482","srcNom":"Decathlon","note":"130 kg maximum aux tractions"},{"id":"atx-prx-520","nom":"ATX PRX-520","type":"Cage","l":119,"p":117,"h":215,"barre":null,"charge":null,"traction":true,"plie":null,"src":"https://www.fitness-seller.nl/downloads/dl/file/id/180/vergelijkingstabel_atx_power_racks.pdf","srcNom":"tableau ATX, Fitness Seller","note":"Version haute de la PRX-510"},{"id":"decathlon-power-rack-900","nom":"Decathlon Power Rack 900 à câble","type":"Cage avec poulie","l":175,"p":166,"h":217,"barre":null,"charge":200,"traction":true,"plie":null,"src":"https://support.decathlon.fr/cage-de-musculation-power-rack-900-notice-reparation","srcNom":"support Decathlon","note":"122 cm de large sans les range-disques"},{"id":"tunturi-rc20","nom":"Tunturi RC20 (base)","type":"Cage modulable","l":138.5,"p":138.5,"h":221,"barre":null,"charge":450,"traction":true,"plie":null,"src":"https://www.mundofitness.fr/tunturi-rc20-cross-fit-rack.html","srcNom":"Mundo Fitness","note":"Barres de traction réglables en hauteur"},{"id":"decathlon-wall-rack-fold","nom":"Decathlon Wall Rack Fold","type":"Rack mural pliable","l":135,"p":85,"h":228,"barre":null,"charge":200,"traction":true,"plie":12,"src":"https://www.decathlon.fr/p/rack-mural-de-musculation-pliable-wall-rack-fold/334712/c1c280m8651534","srcNom":"Decathlon","note":"À fixer au mur, 150 kg maximum aux tractions"}];
const $=i=>document.getElementById(i),fr=n=>(n/100).toFixed(2).replace('.',',')+' m'
let choix='atx-prx-510'
function maj(){
  const x={plafond:+$('plafond').value,taille:+$('taille').value,largeur:+$('largeur').value||0,barre:+$('barre').value}
  if(!(x.plafond>=170&&x.plafond<=400&&x.taille>=130&&x.taille<=220)){$('leg').textContent='Entrez un plafond entre 170 et 400 cm et une taille entre 130 et 220 cm.';return}
  for(const r of RACKS){const v=Calc.verdict(r,x),tr=document.querySelector(`tr[data-id="${r.id}"]`),c=tr.querySelector('.v')
    let t='Trop haut',k='non';if(v.pose){t=v.traction?'Rentre, tractions possibles':v.sansTraction?'Rentre':'Rentre, sans tractions';k=v.traction||v.sansTraction?'oui':'moyen'}
    if(v.pose&&v.largeur===false){t=`Pièce trop étroite pour une barre de ${x.barre} cm`;k='non'}
    c.textContent=t;c.dataset.k=k;tr.classList.toggle('sel',r.id===choix)}
  dessine(x)}
function dessine(x){
  const r=RACKS.find(r=>r.id===choix),e=250/Math.max(x.plafond,r.h+10,Calc.presse(x.taille)),y=c=>280-c*e,v=Calc.verdict(r,x),pr=Calc.presse(x.taille),okp=x.plafond>=pr
  const rx=60,rw=r.p*e,px=310,t=x.taille,b=Calc.poing(t)+REGLES.semelle,L=(a,b1,c,d,k)=>`<line x1="${a}" y1="${b1}" x2="${c}" y2="${d}" class="${k}"/>`
  let g='';for(let c=0;c<=x.plafond;c+=10)g+=L(20,y(c),c%50?26:34,y(c),'reg')
  $('dessin').innerHTML=`<rect x="20" y="${y(x.plafond)}" width="380" height="${x.plafond*e}" class="mur"/><rect x="20" y="${Math.max(0,y(x.plafond)-8)}" width="380" height="8" class="plaf"/>${g}
  <rect x="${rx}" y="${y(r.h)}" width="${rw}" height="${r.h*e}" class="rack ${v.pose?'':'ko'}"/>${L(rx+rw*.5,y(r.h),rx+rw*.5,280,'rackm')}
  <circle cx="${px}" cy="${y(t-11)}" r="${11*e}" class="corps"/>${L(px,y(t-22),px,y(t*.48),'corps')}${L(px,y(t*.48),px-9*e,280,'corps')}${L(px,y(t*.48),px+9*e,280,'corps')}${L(px,y(t*.82),px+7*e,y(b),'corps')}
  <circle cx="${px+7*e}" cy="${y(b)}" r="${REGLES.disque*e}" class="disque ${okp?'':'ko'}"/>${L(20,280,400,280,'sol')}
  <text x="${rx}" y="297">${r.nom}</text><text x="${px-14}" y="297">Vous</text>`
  $('leg').textContent=`${r.nom} : ${v.pose?(v.traction?'il rentre et vous pouvez faire des tractions.':v.sansTraction?'il rentre, sans barre de traction.':`il rentre, mais des tractions demandent ${fr(Calc.traction(r))}.`):`il lui faut ${fr(Calc.pose(r))}, il ne rentre pas.`} Développé debout : ${okp?'possible':`il faut environ ${fr(pr)}, faites-le assis`}.`}
document.querySelectorAll('#racks tbody tr').forEach(tr=>{const th=tr.querySelector('th'),n=th.firstChild,b=document.createElement('button');b.type='button';b.className='nom';b.textContent=n.textContent;b.onclick=()=>{choix=tr.dataset.id;maj();if(matchMedia('(max-width:760px)').matches)$('dessin').scrollIntoView({block:'center'})};n.replaceWith(b)})
$('f').addEventListener('input',maj);$('f').addEventListener('submit',e=>e.preventDefault());maj()
