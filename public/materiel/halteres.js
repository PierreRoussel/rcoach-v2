// Règles de la page haltères, partagées par la page, le générateur et les tests. Charges en kg, par haltère.
const LB=0.45359237,TOLERANCE=2
const Halteres={
  kg:(h)=>h.paliers.map(p=>h.unite==='lb'?p*LB:p),
  // Epley, comme dans l'application : maximum estimé = charge × (1 + répétitions / 30).
  // Répétitions à atteindre avec a pour tenir encore « bas » répétitions avec b.
  aAtteindre:(a,b,bas)=>Math.ceil(30*(b/a*(1+bas/30)-1)-1e-9),
  saut(a,b,x){
    const reps=Halteres.aAtteindre(a,b,x.bas)
    return{a,b,pct:(b/a-1)*100,reps,etat:reps<=x.haut?'oui':reps<=x.haut+TOLERANCE?'moyen':'non'}
  },
  sauts:(h,x)=>Halteres.kg(h).slice(0,-1).map((a,i)=>Halteres.saut(a,Halteres.kg(h)[i+1],x)),
  // Charge à partir de laquelle tous les paliers suivants passent ; null si le dernier saut est encore trop grand.
  aPartirDe(h,x){
    const s=Halteres.sauts(h,x);let i=s.length
    while(i>0&&s[i-1].etat!=='non')i--
    return i===s.length?null:s[i].a
  },
  verdict(h,charge,x){
    const kg=Halteres.kg(h),max=kg[kg.length-1]
    if(charge>max+.5)return{etat:'depasse',max}
    if(charge<kg[0]-.5)return{etat:'dessous',min:kg[0]}
    const i=kg.reduce((m,p,j)=>Math.abs(p-charge)<Math.abs(kg[m]-charge)?j:m,0)
    return i===kg.length-1?{etat:'max',i,max}:{i,...Halteres.saut(kg[i],kg[i+1],x)}
  },
  nb:(n)=>String(Math.round(n*10)/10).replace('.',','),
  pct:(n)=>'+'+Math.round(n)+'\u00a0%',
  reps:(n)=>n>20?'plus de 20':String(n),
  phrase(v,x){
    const n=Halteres.nb
    if(v.etat==='depasse')return`Trop léger : s’arrête à ${n(v.max)}\u00a0kg`
    if(v.etat==='dessous')return`Démarre à ${n(v.min)}\u00a0kg`
    if(v.etat==='max')return'Dernier palier atteint'
    const t=`${n(v.a)} → ${n(v.b)}\u00a0kg, ${Halteres.pct(v.pct)}. `
    return t+(v.etat==='oui'?`Passe dès ${x.haut} répétitions`:v.etat==='moyen'?`Passe à ${v.reps} répétitions`:`Grand saut : ${Halteres.reps(v.reps)} répétitions`)
  },
  echelle(h,x,i){
    const s=Halteres.sauts(h,x),max=Math.max(...s.map(k=>k.pct))
    return s.map((k,j)=>`<li${j===i?' class="ici"':''}><span>${Halteres.nb(k.a)} → ${Halteres.nb(k.b)}\u00a0kg</span><span class="piste"><i data-k="${k.etat}" style="width:${(k.pct/max*100).toFixed(1)}%"></i></span><span>${Halteres.pct(k.pct)}</span><span>${k.reps>20?'20+':k.reps}\u00a0rép.</span></li>`).join('')
  }
}


const HALTERES=[{"id":"decathlon-kit-20","nom":"Decathlon kit haltères 20 kg","unite":"kg","paliers":[2,4,6,8,10]},{"id":"tunturi-rapid-20","nom":"Tunturi Rapid 20 kg","unite":"kg","paliers":[4,6,8,10,12,14,16,18,20]},{"id":"bowflex-552i","nom":"BowFlex SelectTech 552i","unite":"lb","paliers":[5,7.5,10,12.5,15,17.5,20,22.5,25,30,35,40,45,50,52.5]},{"id":"powerblock-elite-exp-32","nom":"PowerBlock Elite EXP 2-32 kg","unite":"lb","paliers":[5,7.5,10,15,17.5,20,25,27.5,30,35,37.5,40,45,47.5,50,55,57.5,60,65,67.5,70]},{"id":"nuobell-232","nom":"NÜOBELL 232","unite":"kg","paliers":[2,4,6,8,10,12,14,16,18,20,22,24,26,28,30,32]},{"id":"bowflex-db90","nom":"BowFlex SelectTech DB90","unite":"lb","paliers":[10,15,20,25,30,35,40,45,50,55,60,65,70,75,80,85,90]}];
const $=i=>document.getElementById(i)
let choix='bowflex-552i'
function maj(){
  const charge=+$('charge').value.replace(',','.'),[bas,haut]=$('reps').value.split('-').map(Number),x={bas,haut}
  const valide=charge>=1&&charge<=60
  $('aide').textContent=valide?'':'Entrez une charge entre 1 et 60 kg.'
  for(const h of HALTERES){
    const tr=document.querySelector(`tr[data-id="${h.id}"]`),c=tr.querySelector('.v'),v=valide?Halteres.verdict(h,charge,x):null
    c.textContent=v?Halteres.phrase(v,x):'';c.dataset.k=!v?'':v.etat==='oui'||v.etat==='moyen'?v.etat:'non'
    tr.classList.toggle('sel',h.id===choix);tr.querySelector('.nom').setAttribute('aria-pressed',h.id===choix)
    if(h.id===choix){
      $('leg').textContent=v?`${h.nom} : ${Halteres.phrase(v,x)}.`:h.nom
      $('echelle').innerHTML=Halteres.echelle(h,x,v?v.i:undefined)
    }
  }
}
document.querySelectorAll('#halteres tbody tr').forEach(tr=>{const n=tr.querySelector('th').firstChild,b=document.createElement('button');b.type='button';b.className='nom';b.textContent=n.textContent;b.onclick=()=>{choix=tr.dataset.id;maj();if(matchMedia('(max-width:760px)').matches)$('leg').scrollIntoView({block:'start'})};n.replaceWith(b)})
$('f').addEventListener('input',maj);$('f').addEventListener('submit',e=>e.preventDefault());maj()
