// Page « haltères réglables », appelée par build.cjs.
const fs=require('fs'),{Halteres:H,TOLERANCE}=require('./halteres-calc.cjs')
const halteres=JSON.parse(fs.readFileSync(__dirname+'/halteres.json','utf8'))
const max=h=>H.kg(h).at(-1),tri=[...halteres].sort((a,b)=>max(a)-max(b)||H.kg(b).length-H.kg(a).length)
module.exports={halteres,ecrire({page,OUT,BASE,I,aff}){
  const X={bas:8,haut:12},n=H.nb,DEFAUT=tri.find(h=>h.id==='bowflex-552i'),de=id=>tri.find(h=>h.id===id)
  const date=halteres.map(h=>h.verifieLe).sort().at(-1),dlib=new Date(date+'T12:00:00Z').toLocaleDateString('fr-FR',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'})
  const remunere=halteres.some(h=>aff[h.id])
  const lien=h=>aff[h.id]?`<a class="achat" rel="sponsored nofollow noopener" target="_blank" href="${aff[h.id]}">Voir le prix <small>lien affilié</small></a>`:`<a rel="nofollow noopener" target="_blank" href="${h.src}">Voir la fiche</a>`
  const passent=h=>H.sauts(h,X).filter(s=>s.etat!=='non').length
  const ligne=h=>{const p=H.aPartirDe(h,X);return`<tr data-id="${h.id}"><th scope="row">${h.nom}<small>${h.vente}</small></th><td data-l="Charge par haltère">${n(H.kg(h)[0])} à ${n(max(h))} kg</td><td data-l="Sauts qui passent">${passent(h)} sur ${h.paliers.length-1}</td><td data-l="Tous passent dès">${p===null?'Aucune charge':n(p)+' kg'}</td><td class="v" data-l="À votre charge"></td><td>${lien(h)}<small>${h.note}</small></td></tr>`}
  const charges=[6,10,14,20,28]
  const case_=(h,c)=>{const v=H.verdict(h,c,X);return v.etat==='depasse'?'Trop léger':v.etat==='dessous'?'Trop lourd':v.etat==='max'?'Dernier palier':`<b>${H.pct(v.pct)} <small>${n(v.a)} → ${n(v.b)} kg</small></b>`}
  const pas=[1,1.134,2,2.268],strict=(1+X.haut/30)/(1+X.bas/30)-1,seuil=(1+(X.haut+TOLERANCE)/30)/(1+X.bas/30)-1
  const bow=H.kg(DEFAUT),grand=H.saut(bow[8],bow[9],X),pb=H.kg(de('powerblock-elite-exp-32')),pbs=H.saut(pb[2],pb[3],X),dix=H.saut(10,12,X)
  const faq=[
['Des paliers de 2 kg suffisent-ils ?',`Oui à partir de ${n(H.aPartirDe(de('nuobell-232'),X))} kg par haltère, pour des séries de 8 à 12. En dessous, le saut est trop grand : de 10 à 12 kg, la charge monte de ${Math.round(dix.pct)} %. Il faudrait environ ${dix.reps} répétitions à 10 kg pour en garder 8 à 12 kg.`],
['Que faire quand le palier suivant est trop lourd ?','Gardez la charge et ajoutez des répétitions au-delà de votre fourchette, puis une série. Vous pouvez aussi ralentir la descente. Passez au palier suivant quand le nombre de répétitions indiqué est atteint sur toutes vos séries, avec une technique propre.'],
['Pourquoi vos charges diffèrent-elles de celles de la molette ?',`BowFlex et PowerBlock fabriquent leurs paliers en livres. La molette du 552i affiche 11 puis 14 kg, soit 27 % d’écart, mais les vrais paliers sont 25 et 30 livres : ${n(grand.a)} et ${n(grand.b)} kg, soit ${Math.round(grand.pct)} %. Nous calculons avec les livres.`],
['Faut-il acheter un ou deux haltères ?','Deux pour les développés et les exercices où les deux bras travaillent ensemble. Un seul suffit pour le rowing à un bras, le goblet squat ou les exercices faits un côté après l’autre. Vérifiez la fiche : certains modèles se vendent à l’unité.']]
  const titre='Haltères réglables : lesquels pour continuer à progresser ?'
  const ld={"@context":"https://schema.org","@graph":[{"@type":"WebPage","name":titre,"inLanguage":"fr","dateModified":date,"url":BASE+'/halteres-reglables'},{"@type":"Dataset","name":"Paliers de charge d’haltères réglables","description":`Paliers de ${halteres.length} haltères réglables, saut en pourcentage et répétitions à atteindre avant de monter, avec la source de chaque liste.`,"dateModified":date,"creator":{"@type":"Organization","name":"RCoach","url":"https://rcoach.fr"},"license":"https://creativecommons.org/licenses/by/4.0/","distribution":{"@type":"DataDownload","encodingFormat":"text/csv","contentUrl":BASE+'/halteres.csv'}}]}
  const insec=t=>t.replace(/(\d) (%|kg)/g,'$1\u00a0$2')
  page('halteres-reglables.html',titre,'Entrez votre charge : voyez le palier suivant de chaque haltère réglable, le saut en pourcentage et les répétitions à atteindre avant de monter.',insec(`
<h1>Quels haltères réglables pour continuer à progresser ?</h1>
<p class="chapo">Regardez le saut entre deux paliers, pas seulement la charge maximale. Pour des séries de 8 à 12, si vous montez dès 12 répétitions, un saut de plus de ${Math.floor(strict*100)} % vous fait retomber sous 8. À 10 kg, 2 kg de plus font déjà ${Math.round(dix.pct)} %.</p>
${remunere?'<p class="transp"><strong>Publicité :</strong> certains liens sont affiliés. Un achat peut nous rapporter une commission, sans changer votre prix. L’ordre suit la charge maximale, jamais la commission.</p>':'<p class="transp">Aucun lien de cette page n’est rémunéré. L’ordre suit la charge maximale.</p>'}
<section class="outil" aria-label="Calculateur"><form id="f">
<label>Votre charge actuelle, par haltère <span><input id="charge" type="text" inputmode="decimal" value="10" aria-describedby="aide"> kg</span></label>
<label>Répétitions par série <span><select id="reps"><option value="6-10">6 à 10</option><option value="8-12" selected>8 à 12</option><option value="10-15">10 à 15</option></select></span></label><p id="aide" role="status"></p></form>
<div><p id="leg" aria-live="polite">${DEFAUT.nom} : ${H.phrase(H.verdict(DEFAUT,10,X),X)}.</p>
<p class="entete" aria-hidden="true"><span>Palier</span><span>Saut</span><span></span><span>À atteindre</span></p>
<ul class="echelle" id="echelle" aria-label="Saut à chaque palier, et répétitions à atteindre avant de monter">${H.echelle(DEFAUT,X,H.verdict(DEFAUT,10,X).i)}</ul>
<p class="cle"><span><i style="background:var(--ok)"></i>Passe dans la fourchette</span><span><i style="background:var(--mid)"></i>Passe avec 1 ou 2 répétitions de plus</span><span><i style="background:var(--ko)"></i>Grand saut</span></p></div></section>
<h2>En bref</h2><ul><li><strong>Sous 11 kg par haltère</strong>, le BowFlex 552i a les pas les plus fins et les plus réguliers : ${n(bow[1]-bow[0])} kg, de ${n(bow[0])} à ${n(bow[8])} kg.</li><li><strong>Au-dessus de 16 kg</strong>, le PowerBlock Elite EXP a souvent les plus petits sauts, avec un pas plus large tous les trois paliers. Il monte à ${n(pb.at(-1))} kg.</li><li><strong>Avec des pas de 2 kg</strong> (NÜOBELL, Tunturi), tous les sauts passent dès ${n(H.aPartirDe(de('nuobell-232'),X))} kg.</li><li><strong>Le kit Decathlon à disques</strong> dépanne pour débuter, mais il s’arrête à 10 kg par main et chaque saut y atteint au moins 25 %.</li></ul>
<h2>Les ${halteres.length} modèles, du plus léger au plus lourd</h2>
<div class="tab"><table id="halteres"><thead><tr><th>Haltère</th><th>Charge par haltère</th><th>Sauts qui passent</th><th>Tous passent dès</th><th>À votre charge</th><th>Où le voir</th></tr></thead><tbody>${tri.map(ligne).join('')}</tbody></table></div>
<p class="note">« Sauts qui passent » et « Tous passent dès » valent pour des séries de 8 à 12. <a href="${I}halteres.csv" download>Télécharger les données</a></p>
<h2>Le saut suivant, selon votre charge</h2>
<div class="tab sauts"><table><thead><tr><th>Charge</th>${tri.map(h=>`<th>${h.nom}</th>`).join('')}</tr></thead><tbody>${charges.map(c=>`<tr><th scope="row">${c} kg</th>${tri.map(h=>`<td data-l="${h.nom}">${case_(h,c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
<h2>À partir de quelle charge un pas passe-t-il ?</h2>
<div class="tab petit"><table><thead><tr><th>Pas entre deux paliers</th><th>Séries de 8 à 12</th></tr></thead><tbody>${pas.map(p=>`<tr><th scope="row">${n(p)} kg</th><td data-l="Séries de 8 à 12">Dès ${n(Math.ceil(p/seuil*10)/10)} kg par haltère</td></tr>`).join('')}</tbody></table></div>
<h2>Avant d’acheter</h2><ul><li>Partez de votre exercice le plus léger, souvent les élévations latérales ou le curl : c’est là que les paliers bloquent.</li><li>Un pas annoncé de 1,1 kg n’est pas toujours régulier. Sur le PowerBlock Elite EXP, on passe aussi de ${n(pbs.a)} à ${n(pbs.b)} kg, soit ${Math.round(pbs.pct)} % d’un coup.</li><li>Comparez votre charge la plus lourde au maximum par haltère, pas au total de la paire.</li><li>Ne laissez pas tomber un haltère à sélecteur : le mécanisme peut casser. Les notices BowFlex l’interdisent.</li></ul>
<h2>Questions fréquentes</h2>${faq.map(([q,r])=>`<h3>${q}</h3><p>${r}</p>`).join('')}
<h2 id="methode">Comment nous calculons</h2>
<p>Le saut est l’écart entre deux paliers, divisé par le plus léger. Les répétitions à atteindre viennent de la formule d’Epley : maximum estimé = charge × (1 + répétitions / 30). Nous cherchons combien de répétitions il faut à la charge actuelle pour tenir encore le bas de la fourchette au palier suivant.</p>
<p>Un saut passe s’il demande au plus ${TOLERANCE} répétitions au-dessus de la fourchette. Ce repère suit l’<a href="https://pubmed.ncbi.nlm.nih.gov/19204579/" rel="nofollow">avis de l’ACSM de 2009</a> : monter de 2 à 10 % quand on dépasse l’objectif d’une ou deux répétitions, en restant vers le bas pour les petits muscles. Notre seuil est plus large que le sien. Des recommandations plus récentes sont parues en 2026 ; nous ne les avons pas relues.</p>
<p>C’est une estimation. La formule perd en précision au-delà de 10 répétitions environ, et varie selon la personne et l’exercice.</p>
<h3>D’où viennent les paliers</h3><p>De la page du fabricant ou d’un marchand. Le poids réel peut s’écarter du poids affiché.</p><ul>${tri.map(h=>`<li>${h.nom} : <a href="${h.srcPaliers}" rel="nofollow">${h.srcNom}</a></li>`).join('')}</ul>
<p>Ironmaster Quick-Lock : paliers non publiés de façon claire. La fiche annonce 15 réglages et des pas de 1,1 kg, sans donner la liste. Nous ne l’avons donc pas calculé.</p>
<p>Nous n’avons testé aucun de ces haltères. Nous ne notons ni leur solidité ni leur prise en main.</p>
<section class="appli"><p>Le modèle est choisi ? Suivez vos charges séance après séance avec <a href="https://rcoach.fr">RCoach</a>, gratuit pour démarrer. Pour la méthode, lisez <a href="/blog/surcharge-progressive-musculation">notre guide de la surcharge progressive</a>.</p></section>`),ld,
  '<script src="/materiel/halteres.js" defer></script>',{
    css:fs.readFileSync(__dirname+'/halteres.css','utf8'),date,dlib,
    nav:`<a href="${I}halteres-reglables">Haltères réglables</a><a href="${I}">Rack et plafond</a><a href="#methode">Méthode</a><a href="${I}transparence">Transparence</a>`,
    pied:'Paliers relevés sur les pages citées, aucun haltère n’a été testé par nos soins.'})
  fs.writeFileSync(OUT+'halteres.js',`${fs.readFileSync(__dirname+'/halteres-calc.cjs','utf8').replace(/if\(typeof module.*$/m,'')}\nconst HALTERES=${JSON.stringify(tri.map(({id,nom,unite,paliers})=>({id,nom,unite,paliers})))};\n${fs.readFileSync(__dirname+'/halteres-page.js','utf8')}`)
  fs.writeFileSync(OUT+'halteres.csv','\ufeff'+['modele;palier_kg;palier_suivant_kg;saut_pct;repetitions_a_atteindre_pour_8;source',...tri.flatMap(h=>H.sauts(h,X).map(s=>[h.nom,s.a.toFixed(2),s.b.toFixed(2),s.pct.toFixed(1),s.reps,h.srcPaliers].join(';')))].join('\n'))
  return date
}}
