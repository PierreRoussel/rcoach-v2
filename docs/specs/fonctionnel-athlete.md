# Spécifications fonctionnelles — espace athlète

- **Périmètre** : `/app/**`. Mobile d'abord (PWA et Android Capacitor), avec Wear OS.
- **Base du constat** : `a308d29`, le 17/12/2026.
- **Conventions** : voir [README.md](README.md).

La partie A récapitule l'existant de façon synthétique : une exigence par domaine, ses critères de non-régression, les fichiers clés. La partie B décrit les fonctionnalités à forte valeur à venir.

## A. Existant

### SPEC-ATH-001 — Inscription, connexion, onboarding

- **Priorité** : P0 | **Statut** : existant
  - `src/routes/auth/{login,register,verify,forgot-password,reset-password}.tsx`
  - `src/routes/app/onboarding.tsx`
  - `src/components/onboarding/`
- **Description** : inscription par email (avec vérification) ou par Google (PKCE). Ensuite, un onboarding en slides et étapes de profil (unités, objectif, mesures). Si une invitation coach est en attente, elle est affichée.
- **Critères d'acceptation** :
  - [ ] Un nouvel utilisateur arrive sur `/app` en moins de 2 minutes après la vérification de l'email (e2e `e2e/`).
  - [ ] Une invitation coach en attente est proposée pendant l'onboarding et sur l'accueil.

### SPEC-ATH-002 — Séance active

- **Priorité** : P0 | **Statut** : existant
  - `src/routes/app/workout/active.tsx`
  - `src/lib/workout/active-store.ts`
  - `.cursor/rules/61-rcoach-workout-active.mdc`
- **Description** : séance en direct. Elle comprend :
  - des types de série : normale, échauffement, échec ;
  - les modes superset, circuit et EMOM ;
  - un minuteur de repos avec son et vibration ;
  - un calculateur de disques et le RPE ;
  - le rappel de la séance précédente ;
  - des suggestions de surcharge progressive (avec un quota pour les comptes gratuits).
  
  Le brouillon est persisté dans Dexie et la séance se termine même hors ligne.
- **Critères d'acceptation** :
  - [ ] Si l'application est tuée en pleine séance, la séance reprend au même exercice et à la même série au relancement.
  - [ ] Une séance terminée hors ligne est envoyée au retour du réseau, sans doublon (`client_id` idempotent, `src/lib/graphql/sync-queue.ts`).

### SPEC-ATH-003 — Modèles de séance, historique, import

- **Priorité** : P1 | **Statut** : existant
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

- **Priorité** : P1 | **Statut** : existant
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

- **Priorité** : P0 | **Statut** : existant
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
- **Critères d'acceptation** :
  - [ ] Un code-barres inconnu propose la création de l'aliment, pré-remplie par l'OCR (`/app/diet/foods/new`).
  - [ ] Une saisie hors ligne est synchronisée sans perte au retour du réseau.

### SPEC-ATH-006 — Poids, mesures, objectifs

- **Priorité** : P1 | **Statut** : existant
  - Mesures : `src/lib/measurements/` (poids, tour de taille, masse grasse)
  - Objectifs : `src/routes/app/goals/index.tsx`, `src/components/goals/`
  - Coaching d'objectif : `src/lib/goals/weight-goal.ts`
- **Description** :
  - assistant de création d'objectif de poids ;
  - projection (Premium) et jalons ;
  - jauge de dérive en phase de maintien ;
  - coaching dynamique (Premium) : une nouvelle cible calorique est suggérée à partir de la tendance du poids, et l'utilisateur doit l'accepter ;
  - objectif calorique adaptatif (Premium) : carte « Ajuster mon objectif », voir SPEC-ATH-015.
- **Critères d'acceptation** :
  - [ ] Une suggestion de cible n'est jamais appliquée sans action de l'utilisateur.

### SPEC-ATH-007 — Planning et programmes du coach

- **Priorité** : P0 | **Statut** : existant
  - `src/routes/app/planning/index.tsx`
  - `src/lib/schedule/`
  - `PrescribedCoachPrograms.tsx`, `useStartPrescribedSession`
- **Description** : séances récurrentes, séances manquées, série de semaines consécutives. Les séances prescrites par le coach se démarrent en un tap.
- **Critères d'acceptation** :
  - [ ] Une séance prescrite démarrée puis terminée est rattachée à la prescription. Le coach voit alors l'écart entre le réalisé et le prescrit (`prescription-diff.ts`).

### SPEC-ATH-008 — Social et partage

- **Priorité** : P2 | **Statut** : existant
  - `src/routes/app/friends/**`, `src/components/social/`
  - Liens de partage publics : `src/routes/share/**`
- **Description** :
  - amis par code ;
  - fil d'actualité alimenté par les récapitulatifs de séance ;
  - messages de motivation entre amis ;
  - posts du coach dans le fil ;
  - partage public d'une séance ou d'un modèle, avec génération d'une image.
- **Critères d'acceptation** :
  - [ ] Un lien de partage révoqué renvoie une page « lien expiré », sans aucune donnée.
  - [ ] Voir SPEC-RGPD-009 : la fréquence cardiaque n'apparaît sur un lien de partage que si l'utilisateur l'a choisi.

### SPEC-ATH-009 — Wear OS et Health Connect

- **Priorité** : P1 | **Statut** : existant
  - Montre : `android/wear`, `packages/capacitor-wear-bridge`, `src/lib/wear/workout-sync-protocol.ts`, `docs/wear-os-testing.md`
  - Health Connect : `packages/capacitor-health-connect` (écrit les sessions d'exercice, lit la fréquence cardiaque)
- **Description** :
  - la montre reflète la séance en cours sur le téléphone : séries, sélecteurs de charge, de répétitions et de RPE, repos ±15 s, FC ;
  - les séances sont exportées vers Health Connect et la FC est importée.
- **Critères d'acceptation** :
  - [ ] Une série validée sur la montre apparaît sur le téléphone en moins de 2 s quand les appareils sont connectés.
  - [ ] Si la liaison est coupée, les commandes sont rejouées dans l'ordre dès que la liaison revient.

### SPEC-ATH-010 — Premium et abonnement

- **Priorité** : P0 | **Statut** : existant
  - Écrans : `src/routes/app/premium/index.tsx`, `src/routes/app/profile/subscription.tsx`
  - Logique : `src/lib/subscription/`
  - Facturation : `functions/_billing`
- **Description** :
  - abonnement mensuel ou annuel, essai de 7 jours ;
  - paiement par Stripe sur le web et par Google Play sur Android ;
  - rappels de fin d'essai à J-5 et J-2 (notifications locales, `src/lib/notifications/trial-reminder-scheduler.ts`).
- **Critères d'acceptation** : voir SPEC-STORE-006 et SPEC-STORE-007.

### SPEC-ATH-011 — Agents IA connectés (MCP)

- **Priorité** : P2 | **Statut** : existant
  - Écran : `src/routes/app/profile/agents.tsx`
  - Serveur : `functions/mcp`, `functions/agent-oauth`
  - Scopes : `src/lib/agent/scopes.ts`
- **Description** : l'utilisateur peut connecter un assistant IA externe, par OAuth PKCE ou par jeton personnel. Les droits sont limités par scopes : lecture des séances, de la nutrition et du poids ; écriture de l'objectif calorique, des objectifs, du planning, des modèles et des exercices.
- **Critères d'acceptation** : voir SPEC-STORE-008.

## B. À venir (forte valeur)

### SPEC-ATH-012 — Export de mes données

- **Priorité** : P1 | **Statut** : existant. Profil → Compte et sécurité → Aide & légal → « Exporter mes données » (`src/components/profile/AccountDataExportSection.tsx`).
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

- **Priorité** : P1 | **Statut** : livré (sauf routage vers le coach). Carte « Ajuster mon objectif » de la page Objectif poids (`src/components/goals/AdaptiveCalorieTargetCard.tsx`), logique dans `src/lib/goals/adaptive-calorie-target.ts`, calcul partagé avec la fiche client coach dans `src/lib/nutrition/adaptive-tdee.ts` (ré-exporté par `src/lib/coach/body-metrics.ts`).
- **Description** : à partir des apports saisis et de la tendance du poids des 21 derniers jours, RCoach estime la dépense réelle et propose une nouvelle cible pour le rythme de l'objectif. La carte explique le calcul en une phrase (« Ces 3 dernières semaines, vous avez mangé en moyenne X kcal par jour et votre poids a évolué de Y kg par semaine : votre dépense estimée est de Z kcal par jour. Pour votre objectif (−0,5 kg/sem), nous vous proposons W kcal par jour »).
- **Formule** (estimation, pas un avis médical) :
  - dépense ≈ apport moyen des jours complets − pente du poids (kg/j) × 7 700 kcal/kg ;
  - pente du poids : Theil-Sen (médiane des pentes entre pesées), robuste à une pesée isolée (rétention d'eau) ;
  - cible = dépense + rythme visé × 7 700 / 7, avec −0,5 kg/sem en perte, 0 en maintien, +0,25 kg/sem en prise de masse.
- **Garde-fous** :
  - au moins 14 jours de diète complets et 4 pesées étalées sur 10 jours ou plus, dans les 21 derniers jours. Sinon la carte affiche « Pas encore assez de données (N jours sur 14) » avec ce qui manque ;
  - un jour à 0 kcal n'est pas compté ; un jour sous 600 kcal ou sous la moitié de la médiane des jours saisis est considéré comme incomplet et exclu ;
  - écart entre la cible actuelle et la proposition : 150 kcal ou 10 % de la cible au plus (le plus petit des deux). La cible théorique est affichée quand la proposition est bornée ;
  - plancher de 1 200 kcal (`CALORIE_TARGET_FLOOR`, `src/lib/nutrition/tdee.ts`) ;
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
