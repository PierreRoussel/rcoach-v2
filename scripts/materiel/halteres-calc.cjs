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
if(typeof module!=='undefined')module.exports={Halteres,TOLERANCE}
