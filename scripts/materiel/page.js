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
