# Spécifications fonctionnelles — espace coach

- **Périmètre** : `/coach/**`. Pensé d'abord pour le web, et entièrement utilisable sur mobile (`.cursor/rules/31-rcoach-responsive.mdc`, `70-rcoach-coach.mdc`).
- **Base du constat** : `a308d29`, le 17/12/2026 ; mis à jour sur `chore/nightly-qol-2026-12-18` (`8723daa6`), le 18/12/2026.
- **Conventions** : voir [README.md](README.md).

**Modèle économique constaté**

- Aucun abonnement coach payant n'existe dans le code. Le seul produit est Premium athlète.
- Le coach dispose d'un **registre manuel** des sommes facturées à ses clients (`src/lib/coach/client-billing.ts`). Aucun paiement n'est encaissé par l'application.

## A. Existant

### SPEC-COACH-001 — Accès et onboarding coach

- **Priorité** : P0 | **Statut** : fait
  - `src/lib/coach/coach-access.ts`
  - `src/routes/coach_.bienvenue.tsx`
  - `src/routes/app/profile/coach-pro.tsx`
  - « Pour bien démarrer » sur le tableau de bord : `src/components/coach-onboarding/CoachDashboardOnboarding.tsx`, `src/lib/coach/coach-onboarding.ts` (e2e `e2e/coach/coach-next-steps.spec.ts`)
- **Description** : seuls les profils de rôle coach (ou les deux rôles) accèdent à `/coach`. Les autres sont redirigés vers `/pour-les-coachs`. Le premier accès ouvre un parcours d'accueil, puis le coach renseigne son profil professionnel (activité, spécialités). Le tableau de bord affiche ensuite une liste « Pour bien démarrer » avec l'état fait de chaque étape, jusqu'au premier programme assigné. La déconnexion mène à la page de connexion (e2e `e2e/coach/coach-navigation.spec.ts`).
- **Critères d'acceptation** :
  - [ ] Un athlète simple qui ouvre `/coach` est redirigé (test e2e).
  - [ ] Le parcours d'accueil n'est affiché qu'une seule fois.

### SPEC-COACH-002 — Invitation et consentement de l'athlète

- **Priorité** : P0 | **Statut** : fait
  - `functions/coach-invite`, `functions/coach-invite-respond`
  - `src/lib/coach/client-invitations.ts`
  - Code d'invitation : `PendingInviteCodeClaim`
- **Description** : le coach invite un athlète par email ou par code. L'athlète accepte ou refuse. Le coach peut relancer l'invitation après un délai minimal. Le partage du poids et de la nutrition se fait sur opt-in de l'athlète (`share_body_metrics`, `share_nutrition`). Le coach peut demander ce partage au plus une fois tous les 7 jours.
- **Ajouts du 18/12/2026** : invitations plafonnées et nom affiché assaini (`functions/coach-invite`, `functions/_coach/invite-email.ts`) ; bouton « Copier le code » sur les invitations en attente ; le profil d'un athlète n'est lisible que pour une relation réelle (metadata `public_profiles.yaml`).
- **Critères d'acceptation** :
  - [ ] Aucune donnée de l'athlète n'est visible avant son acceptation. Couvert par la matrice de permissions `src/lib/permissions`.
  - [ ] Quand la relation se termine, les deux opt-in sont remis à `false` par un trigger.
  - [ ] « Restaurer » un client parti (relation `archived` repassée en `pending`) ne doit plus rouvrir son profil au coach sans nouvel accord : trigger qui remet `athlete_id` à NULL (constat de la revue du 18/12, `docs/deploiement-securite-2026-12.md`, à valider côté produit).

### SPEC-COACH-003 — Portefeuille clients et tableau de bord

- **Priorité** : P0 | **Statut** : fait
  - `src/routes/coach/index.tsx`
  - `src/components/coach/CoachClientsPage.tsx`
  - `src/lib/coach/client-attention.ts`
- **Description** :
  - liste des clients avec un niveau de risque (`computeEngagementRisk`) ;
  - séances récentes ;
  - liste « clients à relancer » (aucune séance depuis 7 jours) ;
  - rédacteur de posts diffusés dans le fil de tous les athlètes actifs (confirmation avant retrait, Ctrl/⌘ + Entrée, portée affichée) ;
  - bloc « Qui a besoin de vous » (SPEC-COACH-011) ;
  - recherche par nom ou email dans la liste clients, confirmation d'archivage, squelettes de chargement et état d'erreur distinct de l'état vide (`CoachClientsPage.tsx`, e2e `e2e/coach/coach-clients-list-ux.spec.ts`, `e2e/coach/coach-loading-skeleton.spec.ts`).
- **Critères d'acceptation** :
  - [ ] Avec 100 clients, le tableau de bord s'affiche en moins de 2 s (voir SPEC-PERF-003).

### SPEC-COACH-004 — Fiche client

- **Priorité** : P0 | **Statut** : fait
  - `src/routes/coach/clients/$athleteId.tsx`
  - `src/components/coach/insights/ClientInsightTiles.tsx`
  - `src/lib/coach/body-metrics.ts`
- **Description** :
  - adhérence (séances prévues vs réalisées) et assiduité sur 12 semaines ;
  - calendrier du programme, grille d'habitudes, volume, RPE, répartition musculaire, FC ;
  - poids, nutrition et TDEE adaptatif, **si l'athlète les partage** (tuile « non partagé » sinon) ;
  - écarts entre séance réalisée et prescription ;
  - registre de facturation et identité du client ;
  - détail d'une séance ;
  - export PDF d'une séance (`src/lib/coach/session-pdf.tsx`).
- **Critères d'acceptation** :
  - [ ] Chaque tuile soumise à un partage affiche un état explicite « non partagé » avec une action « demander le partage ». Elle n'est jamais vide.

### SPEC-COACH-005 — Programmes et prescriptions

- **Priorité** : P0 | **Statut** : fait
  - Programmes : `src/routes/coach/programs/**`, `src/lib/coach/program-*.ts`
  - Prescriptions : `src/routes/coach/prescriptions/$prescriptionId.tsx`
- **Description** :
  - bibliothèque de programmes et constructeur sur calendrier ;
  - assignation à un ou plusieurs clients ;
  - import des modèles personnels du coach ;
  - instantanés (une modification du programme n'altère pas l'historique de l'athlète) ;
  - statistiques par programme (volume par muscle) ;
  - prescriptions de séance avec commentaire du coach et suivi des écarts ;
  - duplication d'un programme en brouillon sans client (mêmes séances figées, même durée, début aujourd'hui), via les mutations d'insertion existantes, sans migration ;
  - modèles de séance : saisie rapide « séries × reps » (`4x8-12 @ 60 kg`, parseur de l'import de séance réutilisé) et réordonnancement des exercices par boutons Monter / Descendre (clavier, tactile).
- **Critères d'acceptation** :
  - [ ] Modifier un programme déjà assigné ne modifie pas les séances déjà réalisées. Couvert par des tests unitaires sur les instantanés.
  - [x] Un nom de programme manquant est signalé sous le champ (focus, `aria-invalid`) ; l'enregistrement de l'en-tête est confirmé par « Programme enregistré » ; quitter un programme dont l'en-tête est modifié demande « Quitter sans enregistrer ? » en nommant les champs. Unitaire `src/lib/coach/program-editor-form.test.ts`, e2e `e2e/coach/program-editor-ux.spec.ts`.
  - [x] « Dupliquer » crée un brouillon sans client avec les séances du programme et l'ouvre. Mêmes tests.
  - [x] La fiche client mène au programme en cours (« Modifier le programme ») et à son prévu / réalisé. e2e `e2e/coach/program-editor-ux.spec.ts`.
  - [x] Saisie rapide des séries et réordonnancement sans glisser-déposer dans l'éditeur de modèle. Unitaires `src/lib/session-import/quick-sets.test.ts`, `src/lib/workout/reorder-move.test.ts`, e2e `e2e/coach/template-editor-quick-entry.spec.ts`.

### SPEC-COACH-006 — Notifications du coach

- **Priorité** : P1 | **Statut** : fait
  - In-app : `src/lib/coach/coach-events.ts`, `useCoachEvents`
  - Email : `functions/coach-event-notify`, `useCoachNotificationSettings`
- **Description** : événements in-app pour l'acceptation d'une invitation, le départ d'un athlète et une séance terminée. Pour l'acceptation et le départ, un email peut aussi être envoyé (désactivable). La notification « A quitté le suivi » s'ouvre et se marque lue (`src/components/coach/CoachClientsPage.tsx`, `src/lib/coach/client-invitations.ts`, e2e `e2e/coach/coach-client-left-notification.spec.ts`).
- **Critères d'acceptation** :
  - [ ] Chaque type d'email est désactivable individuellement. Aucun email n'est envoyé si le réglage est désactivé (test unitaire).

### SPEC-COACH-007 — Registre de facturation manuel

- **Priorité** : P2 | **Statut** : fait
  - `src/lib/coach/client-billing.ts`
  - `ClientBillingTile`
  - table `coach_client_charges`
- **Description** : le coach enregistre des sommes (abonnement, séance, pack, autre) avec un statut à payer, payé ou en retard.
- **Critères d'acceptation** :
  - [ ] Une échéance dépassée passe automatiquement en « en retard ». L'information est donnée aussi sous forme de texte, pas seulement par la couleur (SPEC-A11Y-002).

### SPEC-COACH-008 — Administration (rôle admin)

- **Priorité** : P2 | **Statut** : fait
  - `src/routes/coach/admin/index.tsx`
  - `functions/admin-kpi`
  - `src/routes/coach/validate-product-renames/index.tsx`
- **Description** : indicateurs clés, utilisateurs, abonnements, badges, catalogue, support. Modération des propositions de renommage d'aliments.
- **Critères d'acceptation** :
  - [ ] Un utilisateur non admin reçoit une erreur 403 de `admin-kpi` (vérification de `profiles.role = 'admin'`, test unitaire).

## B. À venir (forte valeur)

### SPEC-COACH-009 — Pages d'aide coach

- **Priorité** : P1 | **Statut** : fait
  - Routes : `/help/coach` et `/help/coach/$slug` (`src/routes/help/coach/`), shell marketing `src/routes/help/route.tsx`
  - 13 guides MDX : `src/content/help/coach/*.mdx` (dont tableau de bord, fiche client, maintien calorique, statistiques)
  - Liens « ? » : `src/components/help/CoachHelpLink.tsx` (navigation, en-têtes de page, tuile Maintien calorique estimé)
  - e2e : `e2e/public/help-coach.spec.ts`
- **Critères d'acceptation** :
  - [x] Une section `/help/coach` (prérendue, indexable) contient une page par fonction :
    - inviter un athlète ;
    - demander le partage des données ;
    - créer, assigner et modifier un programme ;
    - prescrire une séance et lire les écarts ;
    - lire la fiche client (signification du risque, de l'adhérence, du TDEE) ;
    - publier un post ;
    - tenir le registre de facturation ;
    - fin de relation et données (traité dans les guides « Démarrer » et « Facturation client », pas de page dédiée).
  - [ ] Chaque écran coach propose un lien contextuel « ? » vers la page d'aide correspondante. Fait pour la navigation, le tableau de bord et les écrans clés ; pas vérifié écran par écran.
  - [x] Chaque page d'aide a un H1, un canonical et des données structurées `FAQPage` (+ `BreadcrumbList`). Le prérendu vérifie H1 et canonical.
  - [x] Test e2e : le lien d'aide de la fiche client (tuile Maintien calorique estimé) ouvre la bonne page.

### SPEC-COACH-010 — Bilan hebdomadaire automatique

- **Priorité** : P1 | **Statut** : partiel. Le bilan par client (fiche) et la vue multi-clients « Bilans de la semaine » sont livrés, calculés à la volée ; restent le commentaire du coach envoyé à l'athlète et les réponses au check-in.
  - Tuile « Bilan de la semaine » de la fiche client : `src/components/coach/insights/ClientWeeklyReviewTile.tsx`, calcul pur testé `src/lib/coach/client-weekly-review.ts` (réutilise `client-insights`). Semaine navigable (15 semaines en arrière), séances réalisées vs prévues (et à venir), régularité, volume et variation, records (1RM estimé vs 4 mois d'historique), FC moyenne ; calories et protéines vs objectifs et évolution du poids **uniquement si l'athlète les partage**, sinon « Non partagé par l'athlète ».
  - « Copier le bilan » (texte français prêt à coller) et « Envoyer par email » (`mailto:` prérempli si une adresse est connue). Aucune requête dédiée : données de `useCoachClientInsights` (seul ajout : `protein_pct`, déjà lisible par le coach sous opt-in nutrition).
  - Page « Bilans de la semaine » (`/coach/reviews`, décembre 2026) : `src/components/coach/insights/CoachWeeklyReviewsPage.tsx`, logique pure `src/lib/coach/coach-weekly-reviews.ts`, hook `src/hooks/useCoachWeeklyReviews.ts`. Entrée « Bilans de la semaine » dans la sidebar, sous Clients ; sur mobile, la barre du bas garde 4 onglets : accès par Clients (bouton « Bilans de la semaine », onglet Clients actif sur la page) et par le bloc « Qui a besoin de vous » du tableau de bord.
    - Tous les clients actifs (hors profil sportif du coach), semaine écoulée par défaut, navigable (15 semaines en arrière, jusqu'à la semaine en cours). Par client : séances faites / prévues, volume et variation, nutrition (kcal/j, écart à l'objectif, jours saisis), poids (dernière pesée, écart), records. Mêmes calculs que la tuile (`buildClientWeeklyReview`, indicateurs courts `weeklyReviewHighlights`) ; contrôles partagés extraits dans `weekly-review-controls.tsx` (navigation de semaine, copie, email).
    - Tri « à voir en priorité » : ordre de `buildCoachWatchlist` (Prioritaire, puis À voir), puis les clients sans signal par nom (« Sur les rails »). Le classement reflète la situation du jour, quelle que soit la semaine affichée. Recherche nom / email sans accents (`filterClientsByQuery`) et filtre « Tous » / « À voir en priorité ».
    - Performances : aucune requête par client. Une requête agrégée `GetCoachWeeklyReviews` par lot de 20 clients (lecture seule, permissions existantes, aucune migration) : séances complètes de la semaine et de la précédente, historique allégé de 16 semaines pour les records (nom d'exercice + séries), repas de la semaine, objectifs et pesées (dernière pesée avant la semaine par `distinct_on`) **seulement pour les clients qui partagent**. Programmes et watchlist réutilisent `GetCoachPortfolio`. Affichage par 20 (« Afficher 20 clients de plus ») : un lot n'est chargé que s'il contient un client affiché.
    - États : squelette, `QueryErrorState` (portefeuille ou bilans, avec « Réessayer »), aucun client actif (CTA « Inviter un client »), recherche sans résultat, semaine vide par client. Aide : `src/content/help/coach/bilans-semaine.mdx`.
    - Écart assumé avec la tuile : pour une semaine ancienne, les records sont comparés aux 16 semaines qui la précèdent (la tuile compare aux 120 jours chargés depuis aujourd'hui).
  - e2e : `e2e/coach/client-weekly-review.spec.ts`, `e2e/coach/coach-weekly-reviews.spec.ts` (desktop et mobile 375 px ; données simulées, mutations interceptées ; un test vérifie la requête agrégée contre Hasura avec des identifiants fictifs). Unitaires : `client-weekly-review.test.ts`, `coach-weekly-reviews.test.ts`, `coach-nav.test.ts`, `help-content.test.ts`.
  - Choix documenté : génération **à la volée** (fiche et vue multi-clients), pas de cron ni de table. Restent : commentaire du coach envoyé en `coach_event` (nécessite une table ou une colonne, non fait), réponses au check-in (SPEC-COACH-014).
- **Description** : chaque lundi, un bilan est préparé pour chaque client actif à partir des données déjà calculées dans `ClientInsightTiles`. Il contient :
  - les séances réalisées par rapport aux séances prescrites ;
  - le volume de la semaine et sa variation ;
  - les records battus ;
  - la tendance du poids et la moyenne calorique, si ces données sont partagées ;
  - les réponses au check-in (SPEC-COACH-014).
- **Critères d'acceptation** :
  - [x] Une vue « Bilans de la semaine » liste tous les clients, triés par priorité (risque décroissant).
  - [ ] Pour chaque client, le coach peut écrire un commentaire (nécessite une table : reste à faire).
  - [ ] Le commentaire du coach est envoyé à l'athlète sous forme d'événement in-app, et d'email si l'athlète l'a accepté.
  - [x] Les calculs réutilisent `src/lib/coach/*` (aucune duplication). Ils sont couverts par des tests unitaires sur une semaine de données fixes.
  - [x] Génération par un cron trigger Hasura, ou à la volée à l'ouverture de la vue. Ce choix est documenté (à la volée).

### SPEC-COACH-011 — Alertes d'adhérence proactives

- **Priorité** : P1 | **Statut** : partiel. Les listes de risque et de clients à relancer existent, mais aucune alerte n'est envoyée.
  - Bloc « Qui a besoin de vous » du tableau de bord : `src/lib/coach/coach-watchlist.ts` (seuils `WATCHLIST_THRESHOLDS`, calcul pur testé), `CoachWatchlist`. Signaux affichés sans envoi : aucune séance depuis 7 jours, séances prévues non faites cette semaine, fréquence divisée par deux par rapport aux 4 semaines précédentes, programme terminé sans suivant, invitation sans réponse depuis plus de 5 jours. Calculé sur les requêtes existantes du tableau de bord, sans donnée soumise à l'opt-in. Reste à faire : règles configurables, `coach_event`, email récapitulatif, RPE et nutrition. e2e : `e2e/coach/coach-watchlist.spec.ts`.
- **Critères d'acceptation** :
  - [ ] Les règles sont configurables par le coach. Valeurs par défaut :
    - aucune séance depuis 5 jours alors qu'une séance était prescrite ;
    - moins de 50 % d'adhérence sur 2 semaines ;
    - RPE moyen supérieur à 9 sur 3 séances (risque de surmenage) ;
    - aucune saisie alimentaire depuis 4 jours (si la nutrition est partagée).
  - [ ] Une alerte crée un `coach_event`, et un email récapitulatif quotidien est envoyé (désactivable). Une même alerte ne se répète pas sous 7 jours.
  - [ ] Depuis l'alerte, le coach envoie une relance prérédigée et modifiable à l'athlète en un clic.
  - [ ] Tests unitaires sur chaque règle. Test e2e sur la configuration.

### SPEC-COACH-012 — Modèles de programmes réutilisables et marketplace interne

- **Priorité** : P2 | **Statut** : partiel (bibliothèque de programmes, import de modèles personnels, duplication d'un programme en brouillon sans paramètres : SPEC-COACH-005)
- **Critères d'acceptation** :
  - [ ] Un programme peut être dupliqué en « modèle », avec des paramètres : nombre de semaines, jours par semaine, niveau.
  - [ ] Une progression automatique peut être définie par semaine (+2,5 % de charge, +1 répétition, semaine de décharge toutes les N semaines). Un aperçu de la semaine N est affiché avant l'assignation.
  - [ ] 5 modèles fournis par RCoach sont disponibles au premier accès (cohérents avec `/modeles-seance`).

### SPEC-COACH-013 — Messagerie coach ↔ athlète

- **Priorité** : P1 | **Statut** : partiel. Les posts sont diffusés à sens unique dans le fil (`coach_posts`). Il n'y a pas de discussion individuelle.
- **Critères d'acceptation** :
  - [ ] Un fil de discussion individuel par relation active, en texte seul pour la V1. Il est accessible depuis la fiche client et, côté athlète, depuis l'accueil.
  - [ ] Badge « non lu » des deux côtés. Notification email facultative.
  - [ ] Permissions Hasura : seuls le coach et l'athlète de la relation **active** peuvent lire ou écrire. Après la fin de la relation, lecture seule pendant 30 jours, puis l'historique est soumis aux durées de SPEC-RGPD-006.
  - [ ] La migration est additive (nouvelle table `coach_messages`). Les tests de la matrice de permissions sont mis à jour.

### SPEC-COACH-014 — Check-ins configurables

- **Priorité** : P1 | **Statut** : à faire. Côté athlète : SPEC-ATH-017.
- **Critères d'acceptation** :
  - [ ] Le coach choisit le jour et les questions : modèle par défaut, plus jusqu'à 5 questions personnalisées (échelle, texte ou nombre).
  - [ ] Le taux de réponse aux check-ins est visible par client et sur l'ensemble du portefeuille.
  - [ ] Les réponses alimentent le bilan hebdomadaire (SPEC-COACH-010).

### SPEC-COACH-015 — Tableau de bord de rétention

- **Priorité** : P2 | **Statut** : partiel. Section « Rétention » de la page Statistiques livrée (décembre 2026) ; restent le chiffre d'affaires et les cohortes par mois d'arrivée.
- **Critères d'acceptation** :
  - [x] Vue portefeuille (Statistiques → Rétention, 12 derniers mois) qui affiche :
    - [x] les clients actifs par mois (au moins une séance), en pause (suivis sans séance) et à l'activité non visible (archivés depuis) ;
    - [x] les arrivées et les départs (archivages) par mois ;
    - [x] la durée moyenne de la relation ;
    - [x] l'adhérence moyenne, globale et par mois (séances prévues faites ÷ séances prévues) ;
    - [ ] le chiffre d'affaires encaissé, d'après le registre de facturation.
  - [x] Taux de rétention à 30, 60 et 90 jours (clients arrivés depuis au moins N jours encore suivis N jours après leur arrivée).
  - [x] Nombre de clients à risque, calculé avec les signaux de « Qui a besoin de vous » (SPEC-COACH-011), avec un lien vers ce bloc plutôt qu'une liste en double.
  - [ ] Cohortes par mois d'arrivée : part des clients encore actifs à 1, 3 et 6 mois.
  - [x] Les chiffres sont calculés par des fonctions pures testées (`src/lib/coach/coach-retention.ts`). Il n'y a pas de requête SQL ad hoc dans les composants : une requête GraphQL bornée (`GetCoachRetention` : clients actifs, 12 mois, plafond de 10 000 séances, champs minimaux).
  - [x] Opt-in respecté : seules les relations `coach_clients`, les séances et les programmes sont lus, jamais la nutrition ni le poids.
- **Implémentation** : `src/components/coach/insights/CoachRetentionSection.tsx`, page `src/routes/coach/analytics/index.tsx`, e2e `e2e/coach/coach-retention.spec.ts`.
- **Règles de calcul** :
  - Client compté : relation acceptée au moins une fois (`athlete_id` renseigné), active ou archivée, hors profil sportif du coach. Les invitations en attente ou archivées sans réponse sont exclues.
  - Arrivée = `created_at` de la relation (date d'invitation : la date d'acceptation n'est pas stockée) ; départ = `archived_at`. Une relation réactivée efface `archived_at` : le client est compté suivi en continu.
  - Les séances d'un client archivé ne sont plus lisibles (permission Hasura sur la relation active) : ses mois de suivi passés sont classés « activité non visible » et exclus de l'adhérence.
  - Adhérence : séances prévues des programmes datés, dues avant aujourd'hui et après l'arrivée, rapprochées des séances faites (lien direct ou séance libre à ±1 jour, comme sur la fiche client).
  - Toutes les dates sont lues dans le fuseau local du coach.

### SPEC-COACH-016 — Facturation récurrente des clients

- **Priorité** : P2 | **Statut** : à faire. Seul le registre manuel existe (SPEC-COACH-007).
- **Description** : le coach encaisse ses clients via Stripe Connect (comptes Express), par abonnement mensuel ou par pack.
- **Critères d'acceptation** :
  - [ ] L'onboarding Stripe Connect se fait depuis le profil professionnel. RCoach n'a jamais accès aux coordonnées bancaires.
  - [ ] Un paiement réussi crée la ligne correspondante dans `coach_client_charges` avec le statut « payé ». Un impayé passe en « en retard » et génère une alerte (SPEC-COACH-011).
  - [ ] ⚖️ Les CGV coach précisent le rôle de RCoach (place de marché ou prestataire technique) et ses obligations (DAC7, facturation au nom du coach).
  - [ ] Prérequis : un abonnement coach payant décidé côté produit. Cette décision n'est pas prise dans le code aujourd'hui.

### SPEC-COACH-017 — Export du portefeuille et réversibilité coach

- **Priorité** : P2 | **Statut** : à faire
- **Critères d'acceptation** :
  - [ ] Export CSV des clients (identité saisie par le coach, statut, dates), du registre de facturation et des programmes (JSON).
  - [ ] Cet export est disponible avant la suppression du compte coach (lien avec SPEC-RGPD-010).

### SPEC-COACH-018 — Équipement et mode de suivi par ligne de prescription

- **Priorité** : P1 | **Statut** : partiel. Le client lit et envoie déjà `equipment` et `tracking_mode` sur les lignes : `src/hooks/useCoachPrescription.ts`, `src/lib/coach/build-prescription-seed.ts`, `src/lib/coach/prescription-to-active.ts`, `src/lib/coach/session-pdf-layout.ts`. Il retombe sur une requête sans ces champs tant que la base ne les a pas (`src/lib/graphql/prescription-line-schema.ts`). La table `coach_prescription_exercises` (migration `1744980000000_coach_session_prescription`) n'a pas ces colonnes, et Hasura ne les expose pas.
- **Description** :
  - une ligne de prescription porte son équipement (barre, haltères, poulie…) et son mode de suivi, comme une ligne de modèle, de programme ou de séance ;
  - aujourd'hui, quand le coach crée une prescription depuis un modèle ou un jour de programme, l'équipement choisi est perdu. L'athlète reçoit l'équipement par défaut de la fiche : un « Soulevé de terre · Haltères » devient un soulevé de terre à la barre ;
  - la fusion des fiches en double (migration `1766220000000_exercise_names_without_equipment`) rend l'écart plus fréquent. Une prescription de « Dumbbell Deadlift » pointe désormais vers « Deadlift », dont l'équipement par défaut est la barre. Au 18/12/2026, la prod ne compte aucune ligne de prescription : rien n'a été perdu.
- **Critères d'acceptation** :
  - [ ] Une migration additive ajoute `equipment text` et `tracking_mode text`, tous deux nullables, sur `coach_prescription_exercises`, avec les mêmes contraintes `CHECK` que `workout_template_exercises`. `null` veut dire « valeur de la fiche ».
  - [ ] La même migration reprend les lignes existantes : elle recopie équipement et suivi depuis la ligne de modèle liée (`template_exercise_id`) quand il y en a une, et laisse `null` sinon. Test sur une copie de la prod (PGlite), comme pour `1766220000000`.
  - [ ] Hasura : le coach lit, insère et modifie ces colonnes sur ses prescriptions ; l'athlète assigné les lit. Mêmes règles que les autres colonnes de ligne. `npm run verify:graphql` passe.
  - [ ] Le trigger `remap_merged_exercise_refs` traite ces colonnes comme pour les lignes de séance. Quand il redirige un id d'exercice fusionné, il complète un équipement vide (`null`, `''`, `other`) avec `exercise_merge_map.old_equipment`, et un suivi vide (`null`, `auto`) avec `old_tracking_mode`. Il ne remplace jamais une valeur choisie.
  - [ ] Créée depuis un modèle ou un jour de programme, la prescription garde l'équipement et le suivi de la ligne source. Couvert en unitaire (`build-prescription-seed`) et en e2e : un modèle « Soulevé de terre · Haltères » donne une prescription en haltères, puis une séance athlète en haltères.
  - [ ] L'éditeur de prescription (`src/components/coach/CoachPrescriptionEditor.tsx`) propose un choix d'équipement par ligne, limité aux `equipment_options` de la fiche, enregistré par `UPDATE_COACH_PRESCRIPTION_EXERCISE`. Le libellé « Exercice · Équipement » suit ce choix.
  - [ ] Dans la séance de l'athlète, l'équipement de la ligne passe avant celui de la fiche (déjà le cas dans `coachPrescriptionToActiveExercises`). Les charges précédentes proposées sont celles du même exercice avec le même équipement.
  - [ ] Le suivi prescrit / réalisé (`src/lib/coach/prescription-diff.ts`) affiche un badge « Équipement changé » quand l'athlète a fait l'exercice prescrit avec un autre équipement. Aujourd'hui, la comparaison ne regarde que l'exercice.
  - [ ] Compatibilité : l'APK 1.2.9 ne lit ni n'écrit ces colonnes (son code n'a pas le repli). Elle continue de fonctionner, et ses lignes gardent `equipment` à `null`, donc l'équipement de la fiche. Test : une insertion sans ces clés est acceptée.
  - [ ] Le repli de `prescription-line-schema.ts` est retiré dans une version ultérieure, une fois la migration en prod et les PWA en cache rafraîchies.
