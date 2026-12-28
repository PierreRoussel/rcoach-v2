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
