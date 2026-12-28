// node scripts/materiel/build.cjs : écrit public/materiel/ (fichiers versionnés, hors app React).
// Liens affiliés : scripts/materiel/liens.json {"id-du-rack":"https://…"}. Sans ce fichier, aucun lien rémunéré.
// SORTIE et LIENS servent aux tests : dossier de sortie et fichier de liens de remplacement (chemins absolus).
process.chdir(__dirname)
const OUT=process.env.SORTIE?process.env.SORTIE.replace(/\/*$/,'/'):'../../public/materiel/',LIENS=process.env.LIENS||'liens.json'
const fs=require('fs'),{Calc,REGLES}=require('./calc.cjs'),{halteres,ecrire}=require('./halteres.cjs')
const racks=JSON.parse(fs.readFileSync('racks.json')),aff=fs.existsSync(LIENS)?JSON.parse(fs.readFileSync(LIENS)):{}
const X='',I='/materiel/',BASE=process.env.BASE||'https://rcoach.fr/materiel',DATE='2026-12-28',DLIB='28 décembre 2026'
const m=n=>(n/100).toFixed(2).replace('.',',')+' m',cm=n=>String(n).replace('.',',')+' cm'
const css=fs.readFileSync('style.css','utf8')
const lien=r=>aff[r.id]?`<a class="achat" rel="sponsored nofollow noopener" target="_blank" href="${aff[r.id]}">Voir le prix <small>lien affilié</small></a>`:`<a rel="nofollow noopener" target="_blank" href="${r.src}">Voir la fiche</a>`
for(const[id,url]of Object.entries(aff)){
  if(![...racks,...halteres].some(p=>p.id===id))throw new Error(`Lien affilié : identifiant inconnu « ${id} »`)
  if(!/^https:\/\/[^\s"<>]+$/.test(url))throw new Error(`Lien affilié : adresse https attendue pour « ${id} »`)
}
const nAff=Object.keys(aff).length,nAffRack=racks.filter(r=>aff[r.id]).length
const transp=nAffRack?`<p class="transp"><strong>Publicité :</strong> certains liens sont affiliés. Un achat peut nous rapporter une commission, sans changer votre prix. L’ordre suit la hauteur des racks, jamais la commission.</p>`:`<p class="transp">Aucun lien de cette page n’est rémunéré. L’ordre suit la hauteur des racks.</p>`
const page=(f,titre,desc,corps,ld,js='',o={})=>fs.writeFileSync(OUT+f,`<!DOCTYPE html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${titre}</title><meta name="description" content="${desc}"><link rel="canonical" href="${BASE}/${f==='index.html'?'':f.replace('.html',X)}">
<meta property="og:title" content="${titre}"><meta property="og:description" content="${desc}"><meta property="og:type" content="article"><meta property="og:locale" content="fr_FR">
<style>${css}${o.css||''}</style>${ld?`<script type="application/ld+json">${JSON.stringify(ld).replace(/</g,'\\u003c')}</script>`:''}</head><body>
<nav>${o.nav||`<a href="${I||'./'}">Ça rentre ?</a><a href="${I}halteres-reglables${X}">Haltères réglables</a><a href="${I}methode${X}">Méthode</a><a href="${I}transparence${X}">Transparence</a>`}</nav>
<main>${corps}</main><footer>Mis à jour le <time datetime="${o.date||DATE}">${o.dlib||DLIB}</time>. ${o.pied||'Dimensions relevées sur les pages citées, aucun rack n’a été testé par nos soins.'} Une erreur ? <a href="mailto:support@rcoach.fr">support@rcoach.fr</a></footer>${js}</body></html>`)
fs.rmSync(OUT,{recursive:true,force:true});fs.mkdirSync(OUT)
const tri=[...racks].sort((a,b)=>a.h-b.h)
const ligne=r=>`<tr data-id="${r.id}"><th scope="row">${r.nom}<small>${r.type}</small></th><td data-l="Hauteur">${cm(r.h)}</td><td data-l="Plafond pour le poser"><b>${m(Calc.pose(r))}</b></td><td data-l="Plafond pour des tractions"><b>${r.traction?m(Calc.traction(r)):'Pas de barre'}</b></td><td data-l="Au sol">${cm(r.l)} × ${cm(r.p)}${r.plie?`<small>${cm(r.plie)} plié</small>`:''}</td><td data-l="Charge annoncée">${r.charge?r.charge+' kg':'Non relevée'}</td><td class="v" data-l="Chez vous"></td><td>${lien(r)}<small>${r.note}</small></td></tr>`
const bas=tri.filter(r=>r.traction).sort((a,b)=>Calc.traction(a)-Calc.traction(b))[0]
const tailles=[160,170,175,180,185,190,200]
const plafonds=[200,210,220,230,240,250]
const nomCourt=r=>r.nom
const parPlafond=plafonds.map(p=>{const ok=tri.filter(r=>p>=Calc.pose(r)),tr=ok.filter(r=>r.traction&&p>=Calc.traction(r));const tmax=[...Array(61)].map((_,i)=>150+i).filter(t=>Calc.presse(t)<=p).pop()
 return`<tr><th scope="row">${m(p)}</th><td data-l="Racks qui se posent">${ok.length===racks.length?'Les '+racks.length+' modèles':ok.map(nomCourt).join(', ')||'Aucun'}</td><td data-l="Tractions complètes">${tr.length===racks.filter(r=>r.traction).length?'Les '+tr.length+' modèles avec barre':tr.map(nomCourt).join(', ')||'Aucun'}</td><td data-l="Développé debout jusqu’à">${tmax?m(tmax):'Moins de 1,50 m'}</td></tr>`}).join('')
const faq=[
['Quelle hauteur sous plafond faut-il pour un rack de musculation ?',`Comptez la hauteur du rack plus ${REGLES.pose} cm pour le poser. Sur les ${racks.length} modèles relevés, cela va de ${m(Calc.pose(tri[0]))} à ${m(Calc.pose(tri[tri.length-1]))}. Les tractions et le développé debout demandent davantage.`],
['Peut-on faire des tractions sous 2,30 m de plafond ?',`Oui avec la ${bas.nom}, la plus basse avec barre de traction : il lui faut environ ${m(Calc.traction(bas))}. En contrepartie, vous devrez plier les genoux si votre poing levé dépasse la hauteur de la barre.`],
['Quel plafond pour un développé militaire debout ?',`Environ ${m(Calc.presse(170))} pour une personne de 1,70 m, ${m(Calc.presse(180))} pour 1,80 m et ${m(Calc.presse(190))} pour 1,90 m, avec des disques de 45 cm. Le rack n’y change rien : c’est votre taille qui compte. Assis, la contrainte disparaît presque toujours.`],
['Quelle largeur de pièce prévoir ?',`Avec une barre de 220 cm, environ ${m(220+2*REGLES.charger)} : il faut ${REGLES.charger} cm de chaque côté pour charger les disques. C’est la barre qui fixe la largeur, pas le rack.`]]
const ld={"@context":"https://schema.org","@graph":[{"@type":"WebPage","name":"Rack de musculation et hauteur sous plafond","inLanguage":"fr","dateModified":DATE,"url":BASE+'/'},{"@type":"Dataset","name":"Dimensions et plafond nécessaire de racks de musculation","description":`Hauteur, encombrement et hauteur sous plafond calculée pour ${racks.length} racks, avec la source de chaque dimension.`,"dateModified":DATE,"creator":{"@type":"Organization","name":"RCoach","url":"https://rcoach.fr"},"license":"https://creativecommons.org/licenses/by/4.0/","distribution":{"@type":"DataDownload","encodingFormat":"text/csv","contentUrl":BASE+'/racks.csv'}}]}
page('index.html','Rack de musculation : quelle hauteur sous plafond ? Calculateur','Entrez votre plafond et votre taille : voyez quels racks rentrent, et si vous pourrez faire des tractions et du développé debout.',`
<h1>Ce rack passe‑t‑il sous votre plafond ?</h1>
<p class="chapo">Un rack se pose dès que le plafond le dépasse de ${REGLES.pose} cm. Pour des tractions, comptez ${REGLES.tete+REGLES.marge} cm au-dessus de la barre. Pour un développé debout, c’est votre taille qui décide : environ ${m(Calc.presse(180))} pour 1,80 m.</p>
${transp}
<section class="outil" aria-label="Calculateur"><form id="f">
<label>Plafond, au point le plus bas <span><input id="plafond" type="number" inputmode="numeric" min="170" max="400" value="230"> cm</span></label>
<label>Votre taille <span><input id="taille" type="number" inputmode="numeric" min="130" max="220" value="178"> cm</span></label>
<label>Largeur de la pièce <span><input id="largeur" type="number" inputmode="numeric" min="100" max="1500" placeholder="facultatif"> cm</span></label>
<label>Longueur de votre barre <span><select id="barre"><option value="220">220 cm</option><option value="180">180 cm</option><option value="150">150 cm</option></select></span></label></form>
<figure><svg id="dessin" viewBox="0 0 420 300" role="img" aria-labelledby="leg"></svg><figcaption id="leg" aria-live="polite"></figcaption></figure></section>
<h2>Les ${racks.length} racks, du plus bas au plus haut</h2>
<div class="tab"><table id="racks"><thead><tr><th>Rack</th><th>Hauteur</th><th>Plafond pour le poser</th><th>Plafond pour des tractions</th><th>Au sol</th><th>Charge annoncée</th><th>Chez vous</th><th>Où le voir</th></tr></thead><tbody>${tri.map(ligne).join('')}</tbody></table></div>
<p class="note">Seul le Rack 500 publie la hauteur de sa barre de traction (208 cm). Pour les autres, nous prenons le haut du rack : le vrai besoin peut être inférieur de quelques centimètres. <a href="${I}racks.csv" download>Télécharger les données</a></p>
<h2>Que faire selon votre plafond</h2>
<div class="tab"><table><thead><tr><th>Plafond</th><th>Racks qui se posent</th><th>Tractions complètes</th><th>Développé debout jusqu’à</th></tr></thead><tbody>${parPlafond}</tbody></table></div>
<h2>Plafond pour un développé debout</h2>
<div class="tab petit"><table><thead><tr><th>Votre taille</th><th>Disques de 45 cm</th><th>Petits disques de 25 cm</th></tr></thead><tbody>${tailles.map(t=>`<tr><th scope="row">${m(t)}</th><td data-l="Disques de 45 cm">${m(Calc.presse(t))}</td><td data-l="Disques de 25 cm">${m(Calc.presse(t)-10)}</td></tr>`).join('')}</tbody></table></div>
<h2>Avant d’acheter</h2><ul><li>Mesurez au point le plus bas : poutre, luminaire, rail de porte de garage.</li><li>Ajoutez l’épaisseur de vos dalles : 2 cm de sol en caoutchouc sont 2 cm de plafond perdus.</li><li>Si vous montez le rack couché, il lui faut sa diagonale pour se relever. La PRX-510 demande alors ${m(Math.ceil(Math.hypot(195,117)))}, contre ${m(195+REGLES.pose)} montée debout.</li><li>Un rack mural se fixe dans un mur porteur. Dans le placo seul, il ne tient pas.</li></ul>
<h2>Questions fréquentes</h2>${faq.map(([q,r])=>`<h3>${q}</h3><p>${r}</p>`).join('')}`,ld,
'<script src="/materiel/outil.js" defer></script>')
fs.writeFileSync(OUT+'outil.js',`${fs.readFileSync('calc.cjs','utf8').replace(/if\(typeof module.*$/m,'')}\nconst RACKS=${JSON.stringify(tri)};\n${fs.readFileSync('page.js','utf8')}`)
page('methode.html','Méthode : comment nous calculons le plafond nécessaire','Formules, marges et limites du calcul de hauteur sous plafond pour un rack, des tractions et un développé debout.',`
<h1>Comment nous calculons</h1><p class="chapo">Trois formules simples, avec des marges affichées. Vous pouvez refaire chaque calcul avec un mètre.</p>
<h2>Poser le rack</h2><p>Hauteur du rack + ${REGLES.pose} cm.</p>
<h2>Faire des tractions</h2><p>Hauteur de la barre + ${REGLES.tete} cm pour la tête au-dessus de la barre + ${REGLES.marge} cm de marge. Decathlon conseille 250 cm de plafond pour une barre à 219 cm sur son <a href="https://support.decathlon.fr/rack-900" rel="nofollow">Rack 900</a> ; notre formule donne 249 cm.</p>
<h2>Développer debout</h2><p>Hauteur du poing bras levés + ${REGLES.semelle} cm de semelle + le rayon du disque (${cm(REGLES.disque)}) + ${REGLES.marge} cm de marge. Sans mesure, nous estimons le poing levé à 1,2 fois la taille. C’est une approximation : levez un manche à balai contre un mur et mesurez, le résultat sera meilleur.</p>
<h2>Place autour</h2><p>Longueur de barre + ${REGLES.charger} cm de chaque côté pour charger. Devant le rack, nous conseillons ${REGLES.devant} cm. Ce sont nos repères, pas une norme.</p>
<h2>D’où viennent les dimensions</h2><p>De la page du fabricant ou d’un marchand, liée ici. Les dimensions changent parfois sans changement de nom : vérifiez la fiche avant de commander.</p><ul>${tri.map(r=>`<li>${r.nom} : <a href="${r.src}" rel="nofollow">${r.srcNom}</a></li>`).join('')}</ul>
<h2>Ce que nous ne faisons pas</h2><p>Nous n’avons pas testé ces racks. Nous ne notons donc ni leur stabilité ni leur finition, et nous ne publions pas de faux avis.</p>`)
page('transparence.html','Transparence et affiliation','Comment ce site gagne de l’argent, comment les produits sont choisis et classés.',`
<h1>Transparence</h1><p class="chapo">${nAff?'Certains liens nous rapportent une commission. Ils sont signalés à côté de chaque lien.':'Aucun lien n’est rémunéré à ce jour. Si cela change, chaque lien concerné sera signalé.'}</p>
<h2>Classement</h2><p>Les racks sont classés par hauteur, du plus bas au plus haut. Les haltères réglables sont classés par charge maximale, du plus léger au plus lourd. Une commission ne change ni l’ordre, ni les calculs.</p>
<h2>Sélection</h2><p>Racks : ${racks.length} modèles vendus en Europe dont la hauteur est publiée. Haltères réglables : ${halteres.length} modèles dont les paliers sont publiés ou se déduisent de la fiche. Les listes ne sont pas exhaustives. Un fabricant ne peut pas payer pour y entrer. Un modèle est retiré quand il n’est plus vendu ou que sa fiche disparaît.</p>
<h2>Qui publie</h2><p>RCoach, éditeur de l’application de musculation et nutrition <a href="https://rcoach.fr">rcoach.fr</a>. Les mentions légales de RCoach s’appliquent.</p>`)
fs.writeFileSync(OUT+'racks.csv','\ufeff'+['modele;type;largeur_cm;profondeur_cm;hauteur_cm;barre_traction_cm;charge_kg;plafond_pose_cm;plafond_tractions_cm;source',...tri.map(r=>[r.nom,r.type,r.l,r.p,r.h,r.barre??'',r.charge??'',Calc.pose(r),Calc.traction(r)??'',r.src].join(';'))].join('\n'))
const dHalteres=ecrire({page,OUT,BASE,I,aff})
fs.writeFileSync(OUT+'sitemap.xml',`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${[['',DATE],['halteres-reglables'+X,dHalteres],['methode'+X,DATE],['transparence'+X,DATE]].map(([p,d])=>`<url><loc>${BASE}/${p}</loc><lastmod>${d}</lastmod></url>`).join('')}</urlset>`)
console.log(fs.readdirSync(OUT).join(' '),'| affiliés:',nAff)
