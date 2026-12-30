# Spécifications fonctionnelles — espace athlète

- **Périmètre** : `/app/**`. Mobile d'abord (PWA et Android Capacitor), avec Wear OS.
- **Base du constat** : `a308d29`, le 17/12/2026 ; mis à jour sur `chore/nightly-qol-2026-12-18` (`8723daa6`), le 18/12/2026.
- **Conventions** : voir [README.md](README.md).

La partie A récapitule l'existant de façon synthétique : une exigence par domaine, ses critères de non-régression, les fichiers clés. La partie B décrit les fonctionnalités à forte valeur à venir.

## A. Existant

### SPEC-ATH-001 — Inscription, connexion, onboarding

- **Priorité** : P0 | **Statut** : fait
  - `src/routes/auth/{login,register,verify,forgot-password,reset-password}.tsx`
  - `src/routes/app/onboarding.tsx`
  - `src/components/onboarding/`
  - Checklist « Premiers pas » de l'accueil : `src/components/app/HomeFirstStepsCard.tsx`, `src/lib/app/athlete-first-steps.ts` (e2e `e2e/athlete/home-first-steps.spec.ts`)
  - Conseils « première utilisation » masquables : `src/lib/ui/dismissible-tip.ts`, `src/hooks/useDismissibleTip.ts` (e2e `e2e/nutrition/quick-add-tip.spec.ts`)
- **Description** : inscription par email (avec vérification) ou par Google (PKCE). Ensuite, un onboarding en slides et étapes de profil (unités, objectif, mesures). Si une invitation coach est en attente, elle est affichée. Sur l'accueil, une checklist « Premiers pas » guide les premières actions (séance, repas…) jusqu'à ce qu'elles soient faites.
- **Critères d'acceptation** :
  - [ ] Un nouvel utilisateur arrive sur `/app` en moins de 2 minutes après la vérification de l'email (e2e `e2e/`).
  - [ ] Une invitation coach en attente est proposée pendant l'onboarding et sur l'accueil.

### SPEC-ATH-002 — Séance active

- **Priorité** : P0 | **Statut** : fait
  - `src/routes/app/workout/active.tsx`
  - `src/lib/workout/active-store.ts`
  - `.cursor/rules/61-rcoach-workout-active.mdc`
  - Écran maintenu allumé : `src/lib/device/screen-wake-lock.ts`, `src/hooks/useScreenWakeLock.ts` ; séries restantes signalées avant de terminer : `src/lib/workout/finish-confirmation.ts` (e2e `e2e/athlete/active-workout-guards.spec.ts`)
- **Description** : séance en direct. Elle comprend :
  - des types de série : normale, échauffement, échec ;
  - les modes superset, circuit et EMOM ;
  - un minuteur de repos avec son et vibration ;
  - un calculateur de disques et le RPE ;
  - le rappel de la séance précédente ;
  - des suggestions de surcharge progressive (avec un quota pour les comptes gratuits) ;
  - l'écran maintenu allumé pendant la séance (repris après une requête ratée) et une vibration courte à la validation d'une série ;
  - un avertissement s'il reste des séries non validées au moment de terminer.
  
  Le brouillon est persisté dans Dexie et la séance se termine même hors ligne.
- **Critères d'acceptation** :
  - [ ] Si l'application est tuée en pleine séance, la séance reprend au même exercice et à la même série au relancement.
  - [ ] Une séance terminée hors ligne est envoyée au retour du réseau, sans doublon (`client_id` idempotent, `src/lib/graphql/sync-queue.ts`).

### SPEC-ATH-003 — Modèles de séance, historique, import

- **Priorité** : P1 | **Statut** : fait
  - Modèles : `src/routes/app/sessions/**`, avec un quota gratuit (`useFreeTemplateQuota`).
  - Historique : `src/routes/app/workouts/**`.
  - Import d'historique CSV Hevy / Strong : `src/routes/app/import.tsx`, lecture `src/lib/hevy/import.ts`, revue `src/lib/hevy/history-review.ts`, doublons `src/lib/hevy/history-duplicates.ts`.
  - Correspondance des exercices (partagée avec l'import de séance) : `src/lib/session-import/resolve-exercises.ts`, dictionnaire anglais → catalogue `src/lib/session-import/exercise-name-aliases.ts`, correspondances mémorisées `src/lib/session-import/local-import-aliases.ts` (copie locale) et `exercise_import_aliases` (copie serveur).
  - Import IA (photo, texte, tableur) : `src/routes/app/sessions/import.tsx`, `functions/session-import`. Quota : 1 import à vie en gratuit, 30 par mois en Premium.
- **Critères d'acceptation** :
  - [ ] Si un quota IA est dépassé, l'application affiche un message clair et ne débite rien (`reserve_session_import` est atomique).
  - [x] Import Hevy / Strong : les exercices qui ne correspondent à aucun exercice connu sont signalés à l'utilisateur, jamais ignorés en silence. Chaque nom distinct du fichier passe par une revue avant l'import (statuts Reconnu, À vérifier, Non reconnu, Ignoré) ; l'import reste bloqué tant qu'un exercice non reconnu n'est ni choisi ni ignoré explicitement, et le rapport final liste les exercices ignorés (tests `history-review.test.ts`, `e2e/athlete/history-import.spec.ts`).
  - [x] Correspondance robuste : casse, accents, ponctuation, pluriels, mots soudés (« Pull-Ups »), ordre des mots, équipement entre parenthèses reporté sur la ligne (« Bench Press (Dumbbell) » → Développé couché, haltères), dictionnaire d'environ 150 noms anglais courants vers des exercices réels du catalogue, puis similarité Jaro-Winkler avec seuils (`SURE_SCORE` 0,92 et écart 0,08 ; `CONFIRM_SCORE` 0,75). Garde-fous contre les faux positifs : deux mouvements différents ne se confondent pas (« Leg Curl » ≠ « Leg Press »), un nom court du catalogue ne capte pas un nom long inconnu. Un exercice non reconnu n'est jamais présélectionné (tests `resolve-exercises.test.ts`).
  - [x] Pour chaque exercice non reconnu ou à faible confiance : 3 suggestions au plus, recherche manuelle dans le catalogue, création d'un exercice perso, ou ignorer. Les choix et validations sont mémorisés (copie locale par compte, purgée à la déconnexion, et copie serveur) et appliqués aux imports suivants.
  - [x] Formats lus : Hevy (dates françaises ou anglaises, kg ou lb, km ou miles), Strong (charges lues en kg), export RCoach `seances-series.csv`. Une séance sans date lisible est comptée et signalée.
  - [x] Doublons : avant l'import, les séances du compte sur la plage de dates du fichier sont lues (`LIST_MY_WORKOUTS_IN_RANGE`). Une séance du fichier dont l'heure de début tombe dans la même minute qu'une séance existante (comparaison d'instants, indépendante du fuseau ; le nom n'est pas comparé, la séance a pu être renommée) est signalée à la revue (« N séances déjà présentes seront ignorées »), ignorée par défaut, et l'utilisateur peut choisir de les importer quand même. Le rapport final indique le nombre de séances déjà présentes ignorées. Si la vérification échoue, un message le signale et tout le fichier est importé (tests `history-duplicates.test.ts`, `e2e/athlete/history-import.spec.ts`).

### SPEC-ATH-004 — Statistiques et records

- **Priorité** : P1 | **Statut** : fait
  - `src/routes/app/stats.tsx`
  - `src/routes/app/stats/exercises/$exerciseId.tsx`
  - `src/lib/stats/workout-metrics.ts`
- **Description** :
  - volume hebdomadaire et répartition musculaire ;
  - analyse du RPE et repères de force ;
  - détection de records, de type `volume` ou `oneRm` (e1RM, `estimateOneRepMax`) ;
  - tiroir des records en fin de séance.
- **Critères d'acceptation** :
  - [ ] Un record battu est signalé dans le récapitulatif de fin de séance. Couvert par des tests unitaires sur `detectWorkoutPersonalRecords`.

### SPEC-ATH-005 — Nutrition

- **Priorité** : P0 | **Statut** : fait
  - `src/routes/app/diet/**`, `src/lib/nutrition/`
  - Open Food Facts : `functions/open-food-facts.ts`
  - Saisie de repas par IA : `functions/analyze-meal-text`, limitée à 3 par jour
  - Règle `.cursor/rules/60-rcoach-nutrition-offline.mdc`
- **Description** :
  - journal par repas ;
  - catalogue d'aliments (aliments communautaires, favoris, récents et fréquents) ;
  - scan de code-barres (ML Kit sur natif, scanner PWA) ;
  - OCR d'étiquette (Tesseract) ;
  - objectifs de macros calculés par la formule Mifflin × facteur d'activité, avec un ajustement selon l'objectif (−500, 0 ou +300 kcal) dans `src/lib/nutrition/tdee.ts` ;
  - séries de jours consécutifs ;
  - mode hors ligne (Dexie).
- **Ajouts du 18/12/2026** (vérifiés dans le code) :
  - catalogue générique RCoach d'aliments du sportif : SPEC-ATH-020 ;
  - recherche : synonymes (`src/lib/nutrition/food-search-synonyms.ts`), pluriels et `œ`, tri unique toutes sources confondues, recherche en une vague réseau, « Créer « … » » prérempli quand rien n'est trouvé (`src/lib/nutrition/food-search.ts`, `src/lib/nutrition/food-search-result.ts`, `src/routes/app/diet/add.tsx`, e2e `e2e/nutrition/food-search.spec.ts`) ;
  - portions usuelles (« 1 œuf moyen », pot, tranche) pour les aliments génériques : `src/lib/nutrition/standard-portions.ts`, `src/lib/nutrition/portion-options.ts` ;
  - scanner : saisie du code-barres au clavier (e2e `e2e/nutrition/barcode-manual-entry.spec.ts`), « Réessayer » après erreur ;
  - une modification refusée par le serveur n'est plus jetée en silence : bandeau `src/components/nutrition/NutritionSyncFailedBanner.tsx`, file `src/lib/graphql/nutrition-sync-queue.ts`, avertissement avant une déconnexion qui perdrait le journal non envoyé (`src/lib/nutrition/sign-out-pending-nutrition.ts`, e2e `e2e/nutrition/nutrition-sync-safety.spec.ts`).
- **Critères d'acceptation** :
  - [ ] Un code-barres inconnu propose la création de l'aliment, pré-remplie par l'OCR (`/app/diet/foods/new`).
  - [x] Une saisie hors ligne est synchronisée sans perte au retour du réseau. Un refus serveur est conservé et signalé, jamais supprimé en silence.

### SPEC-ATH-006 — Poids, mesures, objectifs

- **Priorité** : P1 | **Statut** : fait
  - Mesures : `src/lib/measurements/` (poids, tour de taille, masse grasse)
  - Objectifs : `src/routes/app/goals/index.tsx`, `src/components/goals/`
  - Coaching d'objectif : `src/lib/goals/weight-goal.ts`
- **Description** :
  - assistant de création d'objectif de poids ;
  - chemin vers l'objectif : départ, position du jour, 1 à 5 étapes à des poids ronds, cible, toujours visibles en entier (`src/lib/goals/goal-path.ts`, `WeightGoalPathCard.tsx`, e2e `e2e/athlete/weight-goal-path.spec.ts`) ;
  - récap plein écran à chaque étape franchie, quelle que soit la façon de noter la pesée : chemin, durée, séances, jours de repas notés, étape suivante (`src/lib/goals/goal-step-recap.ts`, `GoalStepRecapAnnouncer.tsx`, e2e `e2e/athlete/goal-step-recap.spec.ts`). Il remplace le palier de 500 g quand les deux tombent ensemble ; gratuit ; mémorisé sur l'appareil ;
  - dates projetées (Premium) et jalons ;
  - jauge de dérive en phase de maintien ;
  - coaching dynamique (Premium) : une nouvelle cible calorique est suggérée à partir de la tendance du poids, et l'utilisateur doit l'accepter ;
  - objectif calorique adaptatif (Premium) : carte « Ajuster mon objectif », voir SPEC-ATH-015.
- **Critères d'acceptation** :
  - [ ] Une suggestion de cible n'est jamais appliquée sans action de l'utilisateur.

### SPEC-ATH-007 — Planning et programmes du coach

- **Priorité** : P0 | **Statut** : fait
  - `src/routes/app/planning/index.tsx`
  - `src/lib/schedule/`
  - `PrescribedCoachPrograms.tsx`, `useStartPrescribedSession`
- **Description** : séances récurrentes, séances manquées, série de semaines consécutives. Les séances prescrites par le coach se démarrent en un tap.
- **Critères d'acceptation** :
  - [ ] Une séance prescrite démarrée puis terminée est rattachée à la prescription. Le coach voit alors l'écart entre le réalisé et le prescrit (`prescription-diff.ts`).

### SPEC-ATH-008 — Social et partage

- **Priorité** : P2 | **Statut** : fait
  - `src/routes/app/friends/**`, `src/components/social/`
  - Liens de partage publics : `src/routes/share/**`
- **Description** :
  - amis par code (ou email exact), via la fonction `find_friend_profile` (30 recherches par heure, profil réduit) : l'annuaire des profils n'est plus lisible (audit sécurité H1, SPEC-SEC-005) ;
  - inviter par email envoie un vrai email (`functions/friend-invite`, 20 par jour et 3 par destinataire) ; si l'envoi échoue, la demande reste enregistrée et l'écran le dit ;
  - une demande d'ami ne peut être acceptée que par la personne invitée (trigger `guard_friendship_changes`) ; une invitation en attente peut être annulée, avec confirmation ;
  - fil d'actualité alimenté par les récapitulatifs de séance ; photos du fil réservées à l'auteur et à ses amis (téléchargement authentifié), une publication ne rattache que sa propre photo ;
  - messages de motivation entre amis ;
  - posts du coach dans le fil ;
  - partage public d'une séance ou d'un modèle, avec génération d'une image. La séance partagée se lit uniquement par son jeton (fonction `get_shared_workout`, migration `1766190200000_get_shared_workout`) ; les pages `/share/*` sont en `noindex` (`src/routes/share/workout/$shareToken.tsx`).
- **Critères d'acceptation** :
  - [ ] Un lien de partage révoqué renvoie une page « lien expiré », sans aucune donnée.
  - [ ] Voir SPEC-RGPD-009 : la fréquence cardiaque n'apparaît sur un lien de partage que si l'utilisateur l'a choisi.

### SPEC-ATH-009 — Wear OS et Health Connect

- **Priorité** : P1 | **Statut** : fait
  - Montre : `android/wear`, `packages/capacitor-wear-bridge`, `src/lib/wear/workout-sync-protocol.ts`, `docs/wear-os-testing.md`
  - Health Connect : `packages/capacitor-health-connect` (écrit les sessions d'exercice, lit la fréquence cardiaque)
- **Description** :
  - la montre reflète la séance en cours sur le téléphone : séries, sélecteurs de charge, de répétitions et de RPE, repos ±15 s, FC ;
  - les séances sont exportées vers Health Connect et la FC est importée. L'activation de Health Connect demande un consentement explicite aux données de santé (SPEC-RGPD-002).
- **App montre, ajouts du 18/12/2026** (`android/wear/src/main/java/com/rcoach/app/wear/`) :
  - état « Téléphone non connecté » avec explication, et message « Téléphone injoignable : action non transmise » quand une commande échoue (`WearActiveWorkoutScreen.kt`, `WearSyncRepository.kt`, `strings.xml`) ;
  - côté téléphone, un envoi raté vers la montre ne bloque plus les suivants (`src/lib/wear/snapshot-publish-gate.ts`, `src/hooks/useWearWorkoutSync.ts`) ;
  - décompte du repos sans dérive et sans vibration en double (`WearRestClock.kt`, test `WearRestClockTest.kt`) ;
  - écran maintenu allumé pendant la séance, retour haptique à la validation, intitulé « Ensuite » au-dessus de la prochaine série (`WearActiveWorkoutScreen.kt`) ;
  - libellés d'accessibilité et cibles tactiles de 48 dp ;
  - côté téléphone, la séance active n'est plus republiée vers la montre chaque seconde (même module `snapshot-publish-gate.ts`).
  - Non testé sur une vraie montre : voir `docs/wear-os-testing.md`.
- **Critères d'acceptation** :
  - [ ] Une série validée sur la montre apparaît sur le téléphone en moins de 2 s quand les appareils sont connectés.
  - [ ] Si la liaison est coupée, les commandes sont rejouées dans l'ordre dès que la liaison revient.

### SPEC-ATH-010 — Premium et abonnement

- **Priorité** : P0 | **Statut** : fait
  - Écrans : `src/routes/app/premium/index.tsx`, `src/routes/app/profile/subscription.tsx`
  - Logique : `src/lib/subscription/`
  - Facturation : `functions/_billing`
- **Description** :
  - abonnement mensuel ou annuel, essai de 7 jours, durée alignée sur tous les textes (`trialDays: 7` dans `src/lib/subscription/plans.ts`, e2e `e2e/public/pricing-trial.spec.ts`) ;
  - paiement par Stripe sur le web et par Google Play sur Android ;
  - rappels de fin d'essai à J-5 et J-2 (notifications locales, `src/lib/notifications/trial-reminder-scheduler.ts`).
- **Critères d'acceptation** : voir SPEC-STORE-006 et SPEC-STORE-007.

### SPEC-ATH-011 — Agents IA connectés (MCP)

- **Priorité** : P2 | **Statut** : fait
  - Écran : `src/routes/app/profile/agents.tsx`
  - Serveur : `functions/mcp`, `functions/agent-oauth`
  - Scopes : `src/lib/agent/scopes.ts`
- **Description** : l'utilisateur peut connecter un assistant IA externe, par OAuth PKCE ou par jeton personnel. Les droits sont limités par scopes : lecture des séances, de la nutrition et du poids ; écriture de l'objectif calorique, des objectifs, du planning, des modèles et des exercices. La lecture des séances donne aussi le détail d'une séance (exercices, séries, charges, répétitions, RPE), sans fréquence cardiaque.
- **Critères d'acceptation** : voir SPEC-STORE-008.

## B. À venir (forte valeur)

### SPEC-ATH-012 — Export de mes données

- **Priorité** : P1 | **Statut** : fait. Profil → Compte et sécurité → Aide & légal → « Exporter mes données » (`src/components/profile/AccountDataExportSection.tsx`).
- **Description et critères** : voir SPEC-RGPD-004 (restes : horodatages de consentement serveur, photos).
- **Critère d'acceptation supplémentaire** :
  - [x] Export CSV des séances au format compatible Hevy / Strong (date, exercice, série, charge, répétitions, RPE), pour faciliter la réversibilité. `seances-series.csv` se réimporte avec l'import Hevy de RCoach (test `build-export.test.ts`).

### SPEC-ATH-013 — Rappels intelligents

- **Priorité** : P1 | **Statut** : partiel
  - Seuls les rappels d'essai sont programmés.
  - `src/lib/schedule/today-reminders.ts` ne produit que des messages in-app.
  - Les notifications push distantes sont reportées (`src/lib/notifications/push-infra.ts`).
- **Description** : notifications locales programmées à partir du planning et des habitudes.
- **Critères d'acceptation** :
  - [ ] Rappel de séance planifiée, à l'heure habituelle d'entraînement, calculée comme la médiane des 8 dernières séances sur ce créneau. Aucun rappel si la séance est déjà faite.
  - [ ] Rappel de pesée hebdomadaire (jour configurable) et rappel de saisie des repas (à 20 h si aucun repas n'est saisi). Chaque rappel est désactivable individuellement.
  - [ ] Au plus 1 notification par jour, toutes catégories confondues. Aucune entre 22 h et 7 h.
  - [ ] La permission `POST_NOTIFICATIONS` est demandée au premier rappel activé, avec une explication préalable.
  - [ ] Tests unitaires sur le calcul de l'heure. Test e2e sur l'écran de réglages.

### SPEC-ATH-014 — Mode hors ligne complet

- **Priorité** : P1 | **Statut** : partiel. Les files d'attente hors ligne existent pour les séances et la nutrition. Le planning, les modèles et les objectifs ne fonctionnent qu'en ligne.
- **Critères d'acceptation** :
  - [ ] En mode avion, un utilisateur déjà connecté peut :
    - ouvrir l'application ;
    - consulter les 30 derniers jours (séances, journal alimentaire, planning) ;
    - démarrer une séance depuis un modèle ;
    - saisir un repas à partir des favoris ou des aliments récents ;
    - saisir son poids.
  - [ ] Un indicateur global « hors ligne · N modifications en attente » est visible. L'écran de récupération existant permet de réessayer, d'exporter ou de supprimer.
  - [ ] Conflits : un élément modifié sur deux appareils suit la règle « dernière écriture gagne » par champ. La règle est documentée et testée.
  - [ ] Test e2e Playwright avec `context.setOffline(true)` sur les trois parcours.

### SPEC-ATH-015 — Objectifs nutritionnels adaptatifs

- **Priorité** : P1 | **Statut** : partiel — fait sauf l'envoi de la proposition au coach (critère restant, P2). Carte « Ajuster mon objectif » de la page Objectif poids (`src/components/goals/AdaptiveCalorieTargetCard.tsx`), logique dans `src/lib/goals/adaptive-calorie-target.ts`, calcul partagé avec la fiche client coach dans `src/lib/nutrition/adaptive-tdee.ts` (ré-exporté par `src/lib/coach/body-metrics.ts`).
- **Description** : à partir des apports saisis et de la tendance du poids des 21 derniers jours, RCoach estime la dépense réelle et propose une nouvelle cible pour le rythme de l'objectif. La carte explique le calcul en une phrase (« Ces 3 dernières semaines, vous avez mangé en moyenne X kcal par jour et votre poids a évolué de Y kg par semaine : votre dépense estimée est de Z kcal par jour. Pour votre objectif (−0,5 kg/sem), nous vous proposons W kcal par jour »).
- **Formule** (estimation, pas un avis médical) :
  - dépense ≈ apport moyen des jours complets − pente du poids (kg/j) × 7 700 kcal/kg ;
  - pente du poids : Theil-Sen (médiane des pentes entre pesées), robuste à une pesée isolée (rétention d'eau) ;
  - cible = dépense + rythme visé × 7 700 / 7, avec −0,5 kg/sem en perte, 0 en maintien, +0,25 kg/sem en prise de masse.
- **Garde-fous** :
  - au moins 14 jours de diète complets et 4 pesées étalées sur 10 jours ou plus, dans les 21 derniers jours. Sinon la carte affiche « Pas encore assez de données (N jours sur 14) » avec ce qui manque ;
  - un jour à 0 kcal n'est pas compté ; un jour sous 600 kcal ou sous la moitié de la médiane des jours saisis est considéré comme incomplet et exclu ;
  - écart entre la cible actuelle et la proposition : 150 kcal ou 10 % de la cible au plus (le plus petit des deux). La cible théorique est affichée quand la proposition est bornée ;
  - plancher de 1 200 kcal (femme) ou 1 500 kcal (homme, ou sexe inconnu) et rythme de perte borné à 1 % du poids par semaine (`src/lib/nutrition/health-guards.ts`, SPEC-LEGAL-004) ;
  - dépense estimée hors de 1 200–5 500 kcal : aucune proposition (journal probablement incomplet) ;
  - indice de fiabilité affiché (Fiable, Indicative, Peu fiable), calculé comme côté coach.
- **Critères d'acceptation** :
  - [x] Le calcul s'appuie sur la fonction utilisée côté coach (règle DRY `15-rcoach-dry.mdc`), déplacée dans `src/lib/nutrition/`.
  - [x] Une proposition n'est faite qu'avec assez de données ; sinon, l'application explique ce qui manque. Seuils retenus : 14 jours complets et 4 pesées sur 21 jours (plus exigeant que les 10 jours sur 14 envisagés au départ, pour une estimation moins bruitée).
  - [x] Écart entre deux cibles successives : 150 kcal au plus. Les garde-fous de SPEC-LEGAL-004 s'appliquent (mention « pas un avis médical » et lien vers le guide d'aide).
  - [x] Aucune cible n'est appliquée sans « Accepter ». « Accepter » ou « Ignorer » met la carte en pause 7 jours (une proposition par semaine au plus ; mémorisé sur l'appareil, sans migration).
  - [x] Réservé à Premium, comme le coaching d'objectif existant ; le plan gratuit voit une présentation et un lien vers les abonnements.
  - [ ] Si l'athlète a un coach actif qui a fixé la cible, la proposition est envoyée au coach et non à l'athlète. **Reste à faire** : aucune donnée ne dit aujourd'hui qui a fixé la cible, et l'envoi au coach demande une table ou une notification (migration). En attendant, la carte invite l'athlète suivi par un coach à lui en parler avant d'accepter.
- **Tests** : `src/lib/nutrition/adaptive-tdee.test.ts`, `src/lib/goals/adaptive-calorie-target.test.ts` (maintien, perte au bon rythme, perte trop rapide, plateau, plancher, prise de masse, données bruitées, trous et jours incomplets, rétention d'eau, données insuffisantes, dépense invraisemblable, pause hebdomadaire), `e2e/athlete/adaptive-calorie-target.spec.ts` (proposition et acceptation, état « pas assez de données »).

### SPEC-ATH-016 — Progression et records enrichis

- **Priorité** : P2 | **Statut** : partiel (records de volume et de e1RM uniquement)
- **Critères d'acceptation** :
  - [ ] Records par nombre de répétitions (meilleure charge à 1, 3, 5 et 10 répétitions) et record de durée ou de distance pour le cardio.
  - [ ] Page « Mes records » avec l'historique, la date et la séance d'origine. Elle est partageable (image, réutilise `share-image.ts`).
  - [ ] La formule du e1RM est affichée (info-bulle) et testée (Epley ou Brzycki, au choix, documenté).

### SPEC-ATH-017 — Check-in hebdomadaire athlète

- **Priorité** : P1 | **Statut** : à faire. C'est l'équivalent côté athlète de SPEC-COACH-014.
- **Critères d'acceptation** :
  - [ ] Chaque semaine, au jour choisi par le coach (ou le dimanche si l'athlète n'a pas de coach), un formulaire court est proposé :
    - poids (pré-rempli avec la moyenne de la semaine) ;
    - énergie, sommeil ressenti, stress et adhérence, sur une échelle de 1 à 5 ;
    - commentaire libre ;
    - photo facultative.
  - [ ] Le formulaire se remplit en moins de 60 s. Il est consultable dans un historique.
  - [ ] Les réponses ne sont partagées avec le coach que si la relation est active. Le sommeil ressenti et la photo relèvent de SPEC-RGPD-002 (consentement).

### SPEC-ATH-018 — Mesures corporelles étendues

- **Priorité** : P2 | **Statut** : partiel (poids et tour de taille uniquement)
- **Critères d'acceptation** :
  - [ ] Tour de poitrine, de hanches, de bras et de cuisse, avec un graphique par mesure. La migration est additive (nouvelle table ou colonnes nullables).
  - [ ] Ces mesures sont soumises au même opt-in coach que les autres (`share_body_metrics`).

## C. Ajouts du 18/12/2026

Fonctions livrées dans la nuit du 17 au 18/12/2026 qui n'avaient pas encore d'exigence. Statuts vérifiés dans le code.

### SPEC-ATH-019 — Centre d'aide athlète

- **Priorité** : P1 | **Statut** : fait
  - Routes publiques prérendues : `/help` (`src/routes/help/index.tsx`), `/help/athlete` et `/help/athlete/$slug` (`src/routes/help/athlete/`)
  - 10 guides MDX : `src/content/help/athlete/*.mdx` (démarrer, séance active, journal alimentaire, ajouter un aliment, historique et records, hors ligne et synchronisation, montre et Health Connect, social et partage, invitation d'un coach, compte et données)
  - Lien « Guides de l'application » dans le profil (`src/routes/app/profile/index.tsx`, `ATHLETE_HELP_PATH`)
- **Description** : un guide par fonction de l'espace athlète, lisible sans compte, avec une FAQ par page.
- **Critères d'acceptation** :
  - [x] Sommaire avec rubriques, un seul H1 et un canonical par page ; la page `/help` mène aux deux centres (e2e `e2e/public/help-athlete.spec.ts`).
  - [x] Questions fréquentes publiées en JSON-LD `FAQPage` (`src/lib/help/help-meta.ts`) ; pages listées dans `llms.txt` / `llms-full.txt` (`scripts/generate-sitemap.mjs`).
  - [ ] Liens contextuels « ? » depuis les écrans athlète : un seul aujourd'hui (carte « Ajuster mon objectif », `AdaptiveCalorieTargetCard.tsx`).

### SPEC-ATH-020 — Catalogue générique RCoach d'aliments du sportif

- **Priorité** : P1 | **Statut** : fait
  - Migrations additives : `1766209100000_food_source_rcoach` (valeur d'enum `rcoach`), `1766209100001_rcoach_foods_catalog` (colonne nullable `foods.catalog_slug`, index partiels), `1766209100002_rcoach_foods_seed` (40 aliments, idempotent sur `catalog_slug`)
  - Recherche : requête séparée dans `src/lib/graphql/operations.ts`, classement dans `src/lib/nutrition/food-search.ts`, affichage dans `src/components/nutrition/FoodSearchList.tsx`
- **Description** : aliments courants des sportifs absents de CIQUAL (protéines en poudre, caséine…), en valeurs moyennes génériques pour 100 g, avec une portion par défaut alignée sur `src/lib/nutrition/standard-portions.ts`.
- **Critères d'acceptation** :
  - [x] Les fiches `rcoach` apparaissent et sont classées dans la recherche, avec leur portion par défaut.
  - [x] Un utilisateur ne peut pas créer de fiche `rcoach` : `catalog_slug` n'est pas une colonne autorisée en écriture (revue du 18/12, `docs/deploiement-securite-2026-12.md`).
  - [x] L'ancien APK ne lit jamais la source `rcoach` : la migration n'a pas d'effet sur lui.
  - [ ] Valeurs nutritionnelles relues par une personne qualifiée (ce sont des moyennes d'étiquettes, pas des valeurs de référence).

### SPEC-ATH-021 — Suppression de compte depuis l'application

- **Priorité** : P0 | **Statut** : fait — Profil → Compte et sécurité → Aide & légal → « Supprimer mon compte » (`src/components/profile/AccountLegalSupportSection.tsx`, `src/lib/legal/delete-my-account.ts`)
- **Description** : la suppression passe par la function `account-delete` (résiliation Stripe, suppression du compte, fichiers personnels). Si la function n'est pas encore déployée, l'application retombe sur la mutation `delete_my_account`. Un abonnement Google Play actif déclenche un avertissement avec le lien « Gérer mes abonnements Google Play », car RCoach ne peut pas le résilier.
- **Critères d'acceptation** : voir SPEC-RGPD-005 (effacement) et SPEC-STORE-005 (page publique). e2e : `e2e/athlete/account-deletion-billing.spec.ts`, `e2e/public/account-deletion.spec.ts`.

### SPEC-ATH-022 — Calories d'un repas par photo

- **Priorité** : P1 | **Statut** : fait, précision réelle non mesurée
  - Fonction : `functions/analyze-meal-photo`, logique `functions/_meal-photo/`, prompt commun au texte `functions/_meal-analysis/prompt.ts`
  - Référentiel commun et calcul : `src/lib/nutrition/ai-entry/food-reference.ts`, `src/lib/nutrition/ai-entry/match-items.ts` (`resolveItemGrams`)
  - Interface : `/app/diet/add?aiPhoto=true`, `src/components/nutrition/ai-entry/`
  - Migration additive : `1766240000000_ai_meal_photo`
- **Description** : l'IA identifie les aliments et estime les quantités, le catalogue calcule les kcal. Texte et photo passent par le même référentiel : à aliment et poids égaux, les kcal sont identiques.
- **Limites** (constantes dans `src/lib/nutrition/ai-entry/contract.ts`) : 3 photos à vie en gratuit, 60 par mois en Premium, 10 et 120 essais par mois ; plafond de 10 $ par mois pour toute l'app (secret `AI_PHOTO_MONTHLY_BUDGET_USD`) ; coupure manuelle `AI_MEAL_PHOTO_ENABLED=false`.
- **Critères d'acceptation** :
  - [x] Même aliment et même poids par texte et par photo : mêmes kcal (`match-items.test.ts`).
  - [x] Aucun appel IA sans réservation de quota et de budget (`functions/_meal-photo/handler.test.ts`).
  - [x] Une photo sans aliment ou en échec n'est pas décomptée du quota.
  - [x] La photo et la note restent affichées après un échec (e2e `e2e/nutrition/ai-meal-photo.spec.ts`).
  - [ ] Précision mesurée sur au moins 30 repas pesés (`scripts/eval-meal-analysis.ts`, demande `ANTHROPIC_API_KEY`).

### SPEC-ATH-023 — Niveau de force à partager

- **Priorité** : P1 | **Statut** : fait, sauf le contrôle sur un appareil Android réel
  - Calcul : `src/lib/strength/` ; repères `strength-reference.ts`, régénérés par `scripts/build-strength-reference.py` (OpenPowerlifting, domaine public)
  - Écrans : `src/components/strength/`, dans `StatsDashboard` et la page d'un exercice, hors de `PremiumGate`
  - Partage : `src/lib/workout/share-image.ts`, `src/hooks/useStoryImage.ts` (aussi pour les stories de séance)
- **Description** : l'athlète voit son niveau, de Débutant à Élite, au squat, au développé couché, au soulevé de terre et au total, selon son poids et son sexe, et en partage une image. Gratuit. Aucune migration : le résultat est calculé sur l'appareil et n'est pas enregistré.
- **Critères d'acceptation** :
  - [x] À charge égale, le niveau change selon le poids et le sexe (`strength-level.test.ts`).
  - [x] Seules comptent les séries à la barre de 1 à 10 répétitions des 12 derniers mois, sur les six exercices du catalogue retenus.
  - [x] Un compte gratuit voit et partage son niveau (`e2e/athlete/strength-level.spec.ts`).
  - [x] La saisie rapide du sexe conserve l'âge, la taille et le tour de taille.
  - [x] L'image ne montre ni poids, ni sexe, ni âge, et jamais charge et classement ensemble (`strength-story.test.ts`).
  - [x] Aucun percentile sans source ne reste dans l'app.
  - [ ] Sur un téléphone Android, l'image arrive bien dans WhatsApp ou Instagram, pour cette carte et pour les stories de séance (contrôle manuel).

### SPEC-ATH-024 — Stats au poids du corps et max de reps

- **Priorité** : P1 | **Statut** : fait
  - Calcul : `src/lib/stats/exercise-metric.ts` (mesure suivie, d'après les séries enregistrées), `bodyweight-capacity.ts` (max de reps), `personal-records.ts`, `weekly-stats.ts`
  - Écrans : `ExerciseStatsPanel`, `RepCapacityCard`, `StatsDashboard`, récapitulatif de séance, bilan de la semaine du coach
  - Lest : `src/hooks/useAddedLoadColumn.ts`, colonne « + kg » en séance et dans l'éditeur de modèle ; `weight_kg` est toujours une charge ajoutée
- **Description** : les exercices au poids du corps ont leurs courbes, records et comparaisons en reps, en lest ou en durée. L'app estime le max de reps en une série, sans jamais donner de chiffre estimé quand l'effort est inconnu. Aucune migration : l'estimation est calculée sur l'appareil et n'est pas enregistrée.
- **Limites connues** :
  - Tractions et dips lestés : sur les données ouvertes de l'étude `yf5xvycdn2` (Mendeley Data, 66 personnes avec un lest d'au plus 60 % du poids), la conversion se trompe de 2,5 reps en moyenne, toujours vers le bas, et la fourchette contient la vraie valeur dans 61 % des cas.
  - `countWorkoutPersonalRecords` et `computeWorkoutVolume` alimentent les badges : leur calcul reste en charge seule.
- **Critères d'acceptation** :
  - [x] Un exercice sans charge a une courbe, une performance actuelle et une comparaison (`exercise-progression.test.ts`).
  - [x] Tractions et dips n'affichent aucun 1RM calculé sur le lest seul (`exercise-metric.test.ts`).
  - [x] « Réalisé », « ≈ » et « Au moins » ne sont jamais confondus (`bodyweight-capacity.test.ts`).
  - [x] La réponse sur les reps restantes enregistre le RPE de la série et met l'estimation à jour (`e2e/athlete/bodyweight-stats.spec.ts`).
  - [x] Un record de reps, de lest ou de durée apparaît au récapitulatif ; les badges ne changent pas (`personal-records.test.ts`).
  - [x] Le coach voit les records de reps, jamais l'estimation tirée du lest (`client-weekly-review.test.ts`).

### SPEC-ATH-025 — Récap de la semaine à partager

- **Priorité** : P1 | **Statut** : fait, sauf le contrôle sur un appareil Android réel
  - Calcul : `src/lib/stats/recap-week.ts` (semaine), `week-recap.ts` (séances, records, repas, poids), `week-recap-card.ts` (carte d'accueil) ; lecture : `src/hooks/useWeekRecap.ts`
  - Écrans : `src/routes/app/week-recap.tsx`, `WeekRecapView`, carte `HomeWeekRecapCard` du lundi au mercredi, lien « Ma semaine » dans `StatsDashboard`
  - Image : `week-story.ts` (contenu exact), `WeekStory`, `WeekShareDialog` ; fenêtre commune avec le niveau de force : `StoryShareDrawer`
- **Description** : l'athlète retrouve sa semaine, du lundi au dimanche, et partage une image de ses séances. Gratuit pour la semaine en cours et les 3 précédentes. Aucune migration : le récap est calculé sur l'appareil et n'est pas enregistré. Distinct du check-in (SPEC-ATH-017) et des rappels (SPEC-ATH-013).
- **Critères d'acceptation** :
  - [x] Les records comparent la semaine à tout l'historique d'avant le lundi, un par exercice et équipement (`week-recap.test.ts`).
  - [x] Un compte gratuit voit et partage la semaine en cours et les 3 précédentes (`e2e/athlete/week-recap.spec.ts`).
  - [x] Aucune donnée manquante ou en erreur n'est présentée comme un zéro (e2e).
  - [x] L'alimentation n'est sur l'image qu'après un choix fait à ce partage ; poids, calories et fréquence cardiaque jamais (`week-story.test.ts`).
  - [x] L'accueil ne fait qu'une petite requête de plus, du lundi au mercredi seulement (e2e).
  - [ ] Sur un téléphone Android, l'image arrive bien dans WhatsApp ou Instagram (contrôle manuel).

### SPEC-ATH-026 — Annonce du métabolisme estimé

- **Priorité** : P1 | **Statut** : fait
  - Déclenchement : `src/lib/goals/metabolism-announcement.ts`, `src/components/goals/MetabolismInsightAnnouncer.tsx` (monté dans `src/routes/app/route.tsx`)
  - Écran : `src/components/goals/MetabolismInsightOverlay.tsx` ; décision partagée avec la carte de SPEC-ATH-015 : `src/hooks/useAdaptiveDecision.ts`
- **Description** : dès que le journal et les pesées suffisent, le plus souvent juste après une pesée, l'app annonce en plein écran la dépense quotidienne estimée, puis propose la nouvelle cible calorique. Calcul, seuils et garde-fous sont ceux de SPEC-ATH-015. Premium. Aucune migration : la dernière annonce est mémorisée sur l'appareil et effacée à la déconnexion.
- **Règles d'affichage** :
  - dernière pesée de moins de 8 jours, estimation « Fiable » ou « Indicative » (jamais « Peu fiable ») ;
  - au plus une annonce tous les 14 jours, après une nouvelle pesée, et seulement avec une proposition ou une dépense qui a bougé de 100 kcal ou plus ;
  - pas d'annonce pendant la pause de 7 jours qui suit une décision, ni si les rappels de coaching d'objectif sont coupés ;
  - seulement sur l'accueil, la diète et Objectif poids, jamais pendant une séance ni par-dessus une autre fenêtre.
- **Critères d'acceptation** :
  - [x] Une pesée qui rend l'estimation possible ouvre l'annonce ; accepter enregistre la cible et met la carte « Ajuster mon objectif » en pause (`e2e/athlete/metabolism-announcement.spec.ts`).
  - [x] « Plus tard » ne change rien, et l'annonce ne revient pas au rechargement.
  - [x] La variation de poids estimée par semaine est affichée pour la cible actuelle et la cible proposée, dans l'annonce et dans la carte : (cible − dépense) × 7 / 7 700, arrondie à 100 g.
  - [x] Sans objectif de poids, l'estimation est annoncée sans proposer de cible.
  - [x] Objectif de poids atteint : la cible proposée vise le maintien, dans l'annonce comme dans la carte (`metabolism-announcement.test.ts`).

### SPEC-ATH-027 — Forme du jour et séance ajustée

- **Priorité** : P1 | **Statut** : fait
  - Calcul : `src/lib/workout/session-level.ts` ; réponse gardée sur l'appareil : `src/lib/cycle/feeling.ts`
  - Écrans : `HomeSessionHero`, `AdjustSessionSheet`, rappel dans `/app/workout/active`
  - Base : table `workout_adjustments`, liée à la séance et lisible par l'athlète seul
- **Description** : avant sa séance, l'athlète dit comment il se sent. Si ce n'est pas la forme, il choisit une version allégée ou douce, modifiable en cours de séance. La raison n'est jamais enregistrée en ligne.
- **Critères d'acceptation** :
  - [x] Une série validée ne change pas quand on change de version (`session-level.test.ts`, `e2e/athlete/adjusted-session.spec.ts`).
  - [x] Une séance ajustée ne sert pas de base aux charges proposées ensuite (`adjustment-schema.test.ts`, `recap-metrics.test.ts`).
  - [x] Un ami ou un coach ne peut ni lire ni déduire la mention « séance allégée » (permissions Hasura).
  - [x] Sans réponse, le démarrage et l'enregistrement sont inchangés (e2e).
  - [x] Si la table n'est pas encore déployée, l'enregistrement réussit sans la mention (`sync-queue.test.ts`).

### SPEC-ATH-028 — Suivi du cycle, sur l'appareil seulement

- **Priorité** : P1 | **Statut** : fait, sauf la relecture des textes par un juriste et un professionnel de santé
  - Calcul : `src/lib/cycle/cycle.ts` ; stockage : `private-store.ts` (base locale `rcoach-private`, rangée par compte) ; copie : `copy-file.ts`
  - Écrans : `/app/suivi`, `/app/suivi/reglages`, planning, objectifs, diète
- **Description** : suivi facultatif, après accord, à partir de 16 ans. L'estimation vient des dates et de la durée déclarées par la personne, jamais d'une durée fixe. Ni ovulation, ni fertilité, ni charge adaptée selon la phase.
- **Critères d'acceptation** :
  - [x] Aucune date ni symptôme dans les requêtes, et mêmes requêtes que le suivi soit actif ou non (`e2e/athlete/private-tracking.spec.ts`).
  - [x] Exporter, tout effacer et importer redonnent le même suivi ; un fichier invalide ne change rien (e2e).
  - [x] Un autre compte du même appareil ne voit rien ; à la déconnexion, la personne choisit de garder ou d'effacer (e2e).
  - [ ] Textes de confidentialité et messages de santé validés (contrôle humain).

### SPEC-ATH-029 — Pastilles nutrition sur les aliments

- **Priorité** : P2 | **Statut** : fait
  - Règles et seuils : `src/lib/nutrition/food-insights.ts` ; affichage : `src/components/nutrition/FoodInsightPills.tsx`
  - Écrans : résultats de recherche et onglets Fréquents / Récents / Favoris (2 pastilles au plus), lignes d'un repas (1), fiches de portion et de détail (toutes)
- **Description** : chaque aliment porte ses points marquants, calculés pour 100 g sur l'appareil : bonne source de protéines, bonne source de glucides, riche en bonnes graisses, peu calorique ; et, en ton neutre, riche en sucres, en gras saturés ou en sel. Aucune migration.
- **Critères d'acceptation** :
  - [x] Une valeur absente ou incohérente ne donne aucune pastille (`food-insights.test.ts`).
  - [x] Les légumes verts ne sont pas annoncés « bonne source de protéines », ni les frites « riche en bonnes graisses » (`food-insights.test.ts`).
  - [x] Pastilles visibles dans la recherche, la fiche de portion et le repas (`e2e/nutrition/food-insights.spec.ts`).

### SPEC-ATH-030 — Notification de séance en cours

- **Priorité** : P1 | **Statut** : fait (Android uniquement ; validation sur vrai téléphone à faire)
  - Natif : `packages/capacitor-session-notification` ; app : `src/lib/workout/session-notification.ts`, `session-notification-plan.ts`
- **Description** : quand l'app quitte l'écran avec une séance en cours, une notification ancrée affiche l'exercice et la série, ou le repos avec son décompte. On y valide la série, passe le repos, démarre ou termine un maintien. La fin du repos fait vibrer et sonner le téléphone.
- **Fonctionnement** : l'app envoie le déroulé complet à chaque changement ; le code natif l'applique seul (WebView figée, app tuée) et garde chaque action avec son heure, rejouée dans la séance au retour.
- **Critères d'acceptation** :
  - [x] Rien ne s'affiche tant que l'app est à l'écran, ni une fois la séance terminée ou abandonnée.
  - [x] Le déroulé annoncé est celui de la séance, supersets compris (`session-notification.test.ts`).
  - [x] Boutons, fin du repos et processus tué vérifiés sur émulateurs Android 11, 14 et 16 (`scripts/session-notification-emulator-check.mjs`).
  - [x] Heures réelles conservées, aucune série validée deux fois (`session-notification.test.ts`, `e2e/athlete/session-notification.spec.ts`).
  - [ ] Testé sur un vrai téléphone, écran verrouillé, avec un repos de plus de 3 minutes.
- **Limites** : EMOM et séance vide sans bouton (texte seul). Pas d'équivalent dans la version web.

### SPEC-ATH-033 — Vue simplifiée de la séance

- **Priorité** : P1 | **Statut** : fait (voix native Android à faire)
  - Vues : `src/components/workout/simple/` ; menu commun : `SessionMenu.tsx` ; annonces : `SetAnnouncer.tsx`, `src/lib/workout/set-announcement.ts`
  - Contrat entre les deux vues : `src/lib/workout/session-view-parity.ts`, règle `.cursor/rules/62-rcoach-workout-vues.mdc`
- **Description** : un exercice à la fois, avec sa démonstration, une phrase d'exécution et les chiffres prévus en lecture seule. La dernière série se valide en touchant son ressenti. Le menu passe d'une vue à l'autre ; la vue complète reste celle par défaut.
- **Critères d'acceptation** :
  - [x] Une série validée dans une vue l'est dans l'autre, avec le même effort ; le repos continue (`e2e/athlete/simple-workout-view.spec.ts`).
  - [x] Un chiffre non prévu est demandé au moment de valider (e2e) ; aucun chiffre prévu n'est modifiable.
  - [x] Annonces vocales à la fin du repos, coupées par défaut (e2e, `set-announcement.test.ts`).
  - [x] Même image que la fiche : photo ajoutée, sinon dessin, sinon dessin de l'exercice d'origine (`useExerciseVisual`, e2e).
  - [ ] Annonces dans l'app Android, par la voix du téléphone, écran éteint compris.
  - [ ] Testé sur un vrai téléphone, avec la montre et la notification.

### SPEC-ATH-032 — Suivi de tous les sports, base commune

- **Priorité** : P1 | **Statut** : base faite ; chaque format s'approfondit à part
  - Calcul : `src/lib/activity/` (journal horodaté, effort, enregistrement) ; brouillon : table Dexie `activityDraft`
  - Écrans : `/app/sport`, `/app/sport/live`, `/app/sport/past`, récap dans `/app/workouts/$workoutId`
  - Formats : `src/components/activity/formats/<format>/`, contrat dans `contract.ts`
  - Départ : un format qui fournit `Setup` ouvre l'écran « Préparer » (`/app/sport?sport=…`), prérempli avec le dernier réglage du sport sur l'appareil ; compte à rebours facultatif
  - Matchs : `formats/match/` ; `rules.ts` rejoue le score depuis les appuis (sets, sets au point, buts, rounds), `details` en version 2 ; la boxe et les arts martiaux utilisent ce format
  - Libre (`formats/free/`) : un geste par sport. Escalade : cotation et résultat de chaque essai ; ski et surf : descentes et vagues ; golf : coups par trou ; sport ajouté à la main : compteur ; équitation : durée seule. Note privée dans `details.note`, jamais dans `workouts.notes`, lisible par les amis
  - Base : table `workout_activities`, liée à la séance et lisible par l'athlète seul ; ressenti dans `workout_feedback`
- **Description** : 42 sports rangés en cinq formats (distance, WOD, cours, match, libre). Un même cadre chronomètre, met en pause, note le ressenti et garde la séance hors ligne. L'EMOM des séances de musculation n'est pas touché.
- **Critères d'acceptation** :
  - [x] Une séance survit à la fermeture de l'app, pauses déduites (`session.test.ts`, `e2e/athlete/other-sports.spec.ts`).
  - [x] Terminée sans réseau, elle est envoyée une seule fois au retour (e2e).
  - [x] Une seule séance à la fois, musculation comprise (e2e).
  - [x] Un ami ou un coach ne lit ni le détail ni le ressenti (`workout-activities-permissions.test.ts`, vérifié sur un vrai Hasura).
  - [x] Si la table n'est pas encore déployée, l'entrée reste cachée et rien d'autre ne change (e2e).

#### Format distance (course, trail, tapis, marche, randonnée, vélo, natation, rameur…)

- Code : `src/components/activity/formats/distance/` ; unités, longueurs de tour et raccourcis par sport dans `profile.ts`
- Trois départs : libre, objectif (distance ou durée), fractionné. Sans GPS : un tour de longueur connue ajoute la distance.
- `details` version 2 : `laps`, `lapM`, `steps`, `goal`, `climbM`. La version 1 (tours seuls) reste lisible.
- **Critères d'acceptation** :
  - [x] Les tours donnent distance et rythme sans rien saisir, pauses déduites (`distance.test.ts`, `e2e/athlete/sport-distance.spec.ts`).
  - [x] Un fractionné retrouve la bonne étape après rechargement (e2e).
  - [x] Les meilleurs temps viennent de tours consécutifs de longueur connue, jamais d'une estimation (`distance.test.ts`).
  - [x] L'écran en direct tient sans défiler sur 360 × 640, dans les deux thèmes (e2e).
  - [ ] Sons et vibrations vérifiés sur un vrai Android. Écran verrouillé, le temps reste juste mais les sons peuvent manquer.

#### GPS du format distance (Android, caché tant qu'il n'est pas publié)

- Code : `packages/capacitor-activity-tracker` (service, notification, fichier du tracé), `src/lib/activity/gps/` (calcul, dessin), `gps-driver.ts` et `Gps*.tsx`, `Track*.tsx` du format distance.
- Le calcul existe deux fois, en Kotlin (`Track.kt`, écran verrouillé) et en TypeScript (`track.ts`) : toute règle change des deux côtés, et `vectors/` vérifie que les résultats restent les mêmes.
- « Sans GPS » est le choix par défaut et ne demande jamais la position. Le site n'embarque aucun code GPS.
- Le tracé reste dans un fichier privé du téléphone, exclu des sauvegardes. En base : `distance_m`, `laps`, `lapM`, `source: 'gps'`, `gapM` (mètres estimés sans signal) et `track` (nom du fichier, sans position). Il est effacé avec la séance et à la déconnexion.
- Image partagée fabriquée sur le téléphone, 200 m cachés autour du départ et de l'arrivée par défaut.
- **Inclusion dans l'app** : seulement avec `RCOACH_GPS=true` au moment du build Gradle. Sans lui, aucune permission de localisation n'est déclarée et l'app cache le choix. Avant de l'activer pour une version publiée : essais sur de vrais téléphones, politique de confidentialité, déclarations et vidéo de la Play Console.
- **Critères d'acceptation** :
  - [x] Une pause ne compte ni mètres ni temps ; un trou de signal est estimé et annoncé (`track.test.ts`, `TrackTest.kt`).
  - [x] Une pause faite dans la notification, app fermée, revient à son heure (`gps-driver.test.ts`, `e2e/athlete/sport-gps.spec.ts`).
  - [x] Aucune coordonnée ne part dans une requête (e2e).
  - [x] Refus de l'autorisation : la séance se fait sans GPS (e2e).
  - [ ] Sur un vrai téléphone : une heure écran éteint sans kilomètre perdu, 3 % d'erreur au plus sur 5 km connus, 8 % de batterie au plus par heure.
- e2e : `npx vite build --mode android`, puis `E2E_ANDROID=1 PLAYWRIGHT_PREVIEW=1 npx playwright test e2e/athlete/sport-gps.spec.ts`.

#### Format « cours » (yoga, Pilates, barre, étirements, danse, step, aquagym)

- Code : `src/components/activity/formats/class/` ; tests : `logic.test.ts`, `e2e/athlete/sport-class.spec.ts`
- Pendant : un pétale toutes les 10 minutes, moments marqués et annulables, écran tamisé.
- À la fin, tout est facultatif : style, six zones de 0 à 3, noms des moments, prof, lieu, ressorts, note. « Comme la dernière fois » ne remplace jamais ce qui est saisi.
- Récap : fleur des zones, moments, régularité sur 30 jours, zone la moins travaillée (au moins trois cours notés sur les cinq derniers).
- `details` version 2 ; la version 1 reste lue. Aucune question d'humeur, de douleur ou de grossesse.

### SPEC-ATH-032-WOD — Suivi WOD : cross-training, HIIT, Tabata, Hyrox

- **Priorité** : P1 | **Statut** : fait
  - Code : `src/components/activity/formats/wod/` (`plan.ts` réglage, `logic.ts` score et comparaison)
- **Description** : AMRAP, For time, Tabata ou chrono libre, avec mouvements facultatifs. Le récap montre le score puis l'écart avec la dernière fois sur le même WOD.
- **Critères d'acceptation** (`wod.test.ts`, `e2e/athlete/wod.spec.ts`) :
  - [x] Un AMRAP de 12 min dure 12:00, même si le téléphone se rallume plus tard.
  - [x] 7 tours de 5, 10 et 15 reps, plus 12 reps, font 222 reps.
  - [x] « 21-15-9 » fixe trois tours ; le dernier appui arrête le chrono.
  - [x] For time à un seul tour : chaque appui valide un mouvement (Hyrox, chipper).
  - [x] Deux WOD ne se comparent qu'à réglages, mouvements et version (prescrite ou adaptée) identiques.
  - [x] « EMOM » ouvre la séance EMOM existante.
  - [x] Les séances enregistrées avec `details.v = 1` restent lisibles.
- **Limites** : les reps ne comptent pas dans le volume par muscle ; bips non garantis écran éteint ; comparaison sur les 20 dernières séances du sport.
