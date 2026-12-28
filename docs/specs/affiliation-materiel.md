# Affiliation : pages matériel

Constat du 28/12/2026 sur `feat/materiel-rack-plafond` (PR 80). Conventions : voir [README.md](README.md).

**But** : répondre à une question d'achat précise par un calcul que les fiches produits ne donnent pas, puis renvoyer vers le marchand avec un lien affilié signalé. Première page : « ce rack de musculation passe-t-il sous mon plafond ? », sur `https://rcoach.fr/materiel/`.

**Public** : une personne qui s'équipe à la maison et qui hésite sur la place disponible. Elle vient de Google ou d'une réponse d'assistant IA, surtout sur téléphone, et ne connaît pas RCoach.

**Hors périmètre** : comparateur de prix, avis ou notes de produits, vente directe, publicité dans l'application.

| Exigence | Sujet | Priorité | Statut |
|----------|-------|----------|--------|
| SPEC-AFF-001 | Calculateur rack et plafond | P1 | fait |
| SPEC-AFF-002 | Données et sources | P1 | partiel |
| SPEC-AFF-003 | Liens affiliés et transparence | P1 | partiel |
| SPEC-AFF-004 | Référencement et réponses IA | P1 | partiel |
| SPEC-AFF-005 | Liens avec le reste de RCoach | P1 | à faire |
| SPEC-AFF-006 | Accessibilité et poids de page | P1 | partiel |
| SPEC-AFF-007 | Mesure | P2 | à faire |
| SPEC-AFF-008 | Entretien | P2 | partiel |
| SPEC-AFF-009 | Règles pour toute nouvelle page matériel | P1 | partiel |
| SPEC-AFF-010 | Calculateur haltères réglables | P1 | partiel |

## 1. Page rack

### SPEC-AFF-001 — Calculateur rack et plafond

- **Priorité** : P1 | **Statut** : fait — `scripts/materiel/calc.cjs`, `scripts/materiel/page.js`, `public/materiel/index.html`
- **Description** : à partir du plafond au point le plus bas, de la taille, de la largeur de pièce (facultative) et de la longueur de barre, la page dit pour chaque rack s'il se pose et si les tractions restent possibles. Elle donne aussi le plafond nécessaire pour un développé debout.
- **Règles de calcul** (longueurs en cm, constantes dans `REGLES`) :

  | Résultat | Formule |
  |----------|---------|
  | Plafond pour poser le rack | hauteur + 3 |
  | Plafond pour des tractions | hauteur de la barre + 25 (tête) + 5 (marge). Sans hauteur de barre publiée, hauteur du rack |
  | Plafond pour un développé debout | taille × 1,2 (poing levé) + 2 (semelle) + 22,5 (disque) + 5 (marge), arrondi au-dessus |
  | Largeur de pièce | la plus grande valeur entre la largeur du rack et la longueur de barre + 80 |

- **Verdicts affichés** : « Trop haut », « Rentre », « Rentre, sans tractions », « Rentre, tractions possibles », « Pièce trop étroite pour une barre de N cm ».
- **Critères d'acceptation** :
  - [x] Le calcul retrouve à 1 cm près le conseil Decathlon : barre à 219 cm, plafond de 250 cm (`src/lib/seo/materiel.test.ts`).
  - [x] « Rentre » et « tractions possibles » sont deux verdicts distincts (même test).
  - [x] Un plafond hors de 170 à 400 cm, ou une taille hors de 130 à 220 cm, affiche une consigne au lieu d'un verdict.
  - [x] Sans JavaScript, le tableau donne déjà les deux plafonds nécessaires de chaque rack.
  - [x] Parcours bureau et mobile (`e2e/public/materiel-rack.spec.ts`).

### SPEC-AFF-002 — Données et sources

- **Priorité** : P1 | **Statut** : partiel — `scripts/materiel/racks.json` (7 modèles)
- **Description** : chaque dimension vient d'une page citée. Une valeur absente reste absente : `null` dans les données, « Non relevée » à l'écran. Rien n'est estimé sans le dire.
- **Champs** : `id`, `nom`, `type`, `l`, `p`, `h`, `barre`, `charge`, `traction`, `plie`, `src`, `srcNom`, `note`.
- **Critères d'acceptation** :
  - [x] Chaque rack a une source liée, reprise dans `methode.html` et `racks.csv`.
  - [ ] Les dimensions viennent de la fiche du fabricant quand elle existe. Aujourd'hui, ATX PRX-510, ATX PRX-520 et Tunturi RC20 viennent de revendeurs.
  - [ ] Chaque entrée porte une date de vérification (`verifieLe`), et un test échoue si une date manque.
  - [ ] Un test valide les bornes : hauteur entre 100 et 300 cm, largeur et profondeur entre 40 et 250 cm, `barre` inférieure ou égale à `h`.
  - [ ] Un modèle retiré de la vente est supprimé de la page.

### SPEC-AFF-003 — Liens affiliés et transparence

- **Priorité** : P1 | **Statut** : partiel — mécanisme prêt, aucun lien fourni
- **Description** : les liens vivent dans `scripts/materiel/liens.json` (`{"id-du-rack": "https://…"}`). Sans ce fichier, la page renvoie vers la source et annonce qu'aucun lien n'est rémunéré.
- **Critères d'acceptation** :
  - [x] Un lien rémunéré porte `rel="sponsored nofollow noopener"` et la mention « lien affilié » à côté du lien.
  - [x] Une mention « Publicité » apparaît en haut de page dès qu'un lien est affilié, et seulement dans ce cas (testé).
  - [x] L'ordre suit la hauteur des racks. La commission n'intervient ni dans l'ordre, ni dans le calcul.
  - [x] Le build échoue si `liens.json` cite un identifiant inconnu ou une adresse qui n'est pas en `https` (`src/lib/seo/materiel-halteres.test.ts`).
  - [ ] Le lien mène au modèle exact cité, contrôlé à la main à chaque ajout.
  - [ ] Aucun prix n'est écrit en dur : il devient faux sans prévenir.
  - [ ] ⚖️ À valider par un juriste / DPO : obligations d'un site qui compare des produits (critères de classement, rémunérations) et mentions légales.

**Programmes à demander, au nom de l'éditeur** (taux lus sur des sites tiers, seul le contrat fait foi) :

| Programme | Taux annoncé | Remarque |
|-----------|--------------|----------|
| Decathlon, via Rakuten | 6 %, jusqu'à 9 % ([Build And Chill](https://buildandchill.fr/affiliation/niche-rentable/sport/), septembre 2026). D'autres sites annoncent 4 à 15 % | À demander en premier : 4 des 7 racks |
| Amazon Partenaires | 4 % sur le sport ([Annuaire Affiliation](https://annuaireaffiliation.fr/affiliation/affiliation-en-questions-8626-affiliation-amazon-quels-taux-de-commission-en-2026), juillet 2026) | Attendre du trafic : 3 ventes demandées en 180 jours |

### SPEC-AFF-004 — Référencement et réponses IA

- **Priorité** : P1 | **Statut** : partiel — `scripts/materiel/build.cjs`, `public/materiel/sitemap.xml`
- **Description** : la page doit être lisible et citable sans exécuter de JavaScript. Aucun texte caché, aucune consigne destinée aux IA.
- **Critères d'acceptation** :
  - [x] Un seul H1, un `title`, une description et un canonical par page.
  - [x] Tableaux, réponses par hauteur de plafond et questions fréquentes présents dans le HTML.
  - [x] Sitemap dédié déclaré dans `robots.txt`.
  - [x] Le service worker laisse passer `/materiel` (`vite.config.ts`).
  - [ ] Image de partage (`og:image`) de 1200 × 630.
  - [ ] `/materiel/` figure dans `llms.txt` au même titre que les autres outils, par cohérence. Google indique ne pas s'en servir.
  - [ ] Après mise en ligne : page indexée dans Search Console, `sitemap.xml` accepté, contrôle du canonical servi.
  - [ ] Dépend de SPEC-SEO-004 : tant que Cloudflare refuse les robots IA, ces assistants ne peuvent pas lire la page.

### SPEC-AFF-005 — Liens avec le reste de RCoach

- **Priorité** : P1 | **Statut** : à faire
- **Description** : la page n'est liée depuis aucune autre. Sans lien interne, elle est difficile à découvrir, et un visiteur ne comprend pas ce que fait RCoach.
- **Critères d'acceptation** :
  - [ ] Une entrée « Rack et plafond » dans le hub `/outils`.
  - [ ] Un lien dans le texte d'au moins deux articles de blog où il est utile, par exemple `programme-full-body-3-jours` et `programme-musculation-debutant`.
  - [ ] En bas de page, un seul bloc vers RCoach après la réponse, jamais avant. Texte proposé : « Le rack est choisi ? Suivez vos charges séance après séance avec RCoach, gratuit pour démarrer. »
  - [ ] Un lien vers les exercices réalisables avec un rack (`/exercices`).
  - [ ] Aucun lien affilié dans `/app`, `/coach`, l'APK Android ou l'application montre.

### SPEC-AFF-006 — Accessibilité et poids de page

- **Priorité** : P1 | **Statut** : partiel
- **Critères d'acceptation** :
  - [x] Aucun débordement horizontal sur mobile (e2e).
  - [ ] Le verdict est annoncé aux lecteurs d'écran quand une valeur change, et ne repose pas que sur la couleur.
  - [ ] Audit axe-core WCAG 2.1 AA sans erreur, bureau et mobile, ajouté à l'e2e.
  - [ ] Cibles tactiles d'au moins 44 px.
  - [ ] Page de moins de 100 Ko transférés, sans police ni script tiers.

### SPEC-AFF-007 — Mesure

- **Priorité** : P2 | **Statut** : à faire
- **Description** : savoir si la page sert, sans cookie ni traceur tiers. Le clic sortant peut être compté chez le marchand.
- **Critères d'acceptation** :
  - [ ] Suivi mensuel de quatre chiffres : impressions et clics Search Console, clics sortants, ventes validées.
  - [ ] Aucune donnée saisie dans le calculateur ne quitte le navigateur.
  - [ ] Décision à 3 mois après l'indexation : moins de 100 clics Google par mois, on n'ajoute plus de page de ce type. Ce seuil est un choix de pilotage, pas une norme.

### SPEC-AFF-008 — Entretien

- **Priorité** : P2 | **Statut** : partiel
- **Critères d'acceptation** :
  - [x] `public/materiel/` est identique à ce que produit `node scripts/materiel/build.cjs` : un test le vérifie (`src/lib/seo/materiel-halteres.test.ts`), pour qu'aucune page générée ne soit modifiée à la main.
  - [ ] La date affichée vient des données, pas d'une constante du script.
  - [ ] Vérification des fiches et des liens tous les trois mois, à la main.

## 2. Autres pages matériel

### SPEC-AFF-009 — Règles pour toute nouvelle page matériel

- **Priorité** : P1 | **Statut** : partiel — première application : SPEC-AFF-010
- **Une page n'est créée que si** :
  1. elle répond à une question que se pose une personne qui s'entraîne ;
  2. un calcul ou un croisement de données apporte une réponse absente des fiches produits ;
  3. les données sont publiques et sourcées, sans test inventé ;
  4. le produit se vend au moins 80 €, ou renvoie vers un usage de RCoach ;
  5. elle ne ressemble pas à une page déjà en ligne : pas de déclinaison par ville, marque ou taille.
- **Exclus** :
  - compléments alimentaires et brûleurs de graisse : allégations de santé encadrées (SPEC-LEGAL-004), prix instables, mineurs dans le public ;
  - calcul de résistance d'un sol ou d'une fixation murale : une erreur peut blesser ;
  - tout ciblage à partir des données de santé ou d'entraînement d'un utilisateur.
- **Critères d'acceptation** :
  - [ ] Mêmes exigences que SPEC-AFF-002 à SPEC-AFF-006.
  - [x] Test unitaire du calcul et parcours e2e dans la même PR.
  - [ ] Une seule nouvelle page à la fois, relue avant la suivante.

**Candidats étudiés le 28/12/2026** :

| Question | Décision | Raison |
|----------|----------|--------|
| Quels haltères réglables pour continuer à progresser ? | Retenu, SPEC-AFF-010 | Paliers publiés par les fabricants ; les comparatifs trouvés donnent la charge maximale, pas le saut en pourcentage |
| Combien de disques acheter pour mes charges ? | Écarté | Panier faible, et des calculateurs de disques existent déjà en français |
| Quelle montre pour suivre ses séances ? | Écarté | Aucune montre réelle testée avec l'application (SPEC-WEAR-001) : la compatibilité serait une supposition |

### SPEC-AFF-010 — Calculateur haltères réglables

- **Priorité** : P1 | **Statut** : partiel — `scripts/materiel/halteres.cjs`, `scripts/materiel/halteres-calc.cjs`, `scripts/materiel/halteres.json` (6 modèles), `public/materiel/halteres-reglables.html`
- **Description** : à partir de la charge actuelle par haltère et d'une fourchette de répétitions, la page donne pour chaque modèle le palier suivant, le saut en pourcentage et les répétitions à atteindre avant de monter. Adresse : `/materiel/halteres-reglables`.
- **Règles de calcul** (charges en kg, par haltère) :

  | Résultat | Formule |
  |----------|---------|
  | Palier actuel | palier le plus proche de la charge saisie |
  | Saut | palier suivant / palier actuel − 1 |
  | Répétitions à atteindre | 30 × (palier suivant / palier actuel × (1 + bas de fourchette / 30) − 1), arrondi au-dessus (formule d'Epley, déjà utilisée dans l'application) |
  | Verdict | « Passe » jusqu'au haut de la fourchette, « Passe à N répétitions » jusqu'à 2 de plus, « Grand saut » au-delà |

- Les modèles conçus en livres (BowFlex, PowerBlock) sont calculés en livres : les kilos de la molette sont arrondis et faussent le saut (27 % affichés pour 20 % réels entre 11 et 14 kg).
- **Critères d'acceptation** :
  - [x] Calcul, bornes des données, source et date de vérification testés (`src/lib/seo/materiel-halteres.test.ts`).
  - [x] Tableaux, échelle des paliers et réponses présents dans le HTML sans JavaScript (`e2e/public/materiel-halteres.spec.ts`).
  - [x] Parcours bureau et mobile, audit axe-core WCAG 2.1 AA sans violation, aucun débordement horizontal (même e2e).
  - [x] Aucun prix. La mention « Publicité » n'apparaît que si un lien de cette page est affilié (testé).
  - [x] Un lien vers la page rack et inverse, un seul bloc RCoach après la réponse.
  - [ ] Relire à la main la fiche Tunturi Rapid et les listes en livres de BowFlex et PowerBlock : lues dans des extraits de recherche, pas sur la page complète.
  - [ ] Ironmaster Quick-Lock : à ajouter si le fabricant publie la liste complète des paliers.
  - [ ] Seuil de 2 répétitions au-dessus de la fourchette : choix de RCoach inspiré de l'ACSM (2009), à relire avec les recommandations de 2026.
  - [ ] Image de partage, entrée dans `/outils` et `llms.txt` : mêmes restes que SPEC-AFF-004 et SPEC-AFF-005.

## 3. Mise en ligne

1. Relire puis fusionner la PR 80.
2. Vérifier `https://rcoach.fr/materiel/` sur téléphone, puis `methode` et `transparence`.
3. Envoyer `https://rcoach.fr/materiel/sitemap.xml` dans Search Console.
4. Demander le programme Decathlon.
5. Ajouter les liens reçus dans `liens.json`, relancer le build, contrôler la mention « Publicité ».
