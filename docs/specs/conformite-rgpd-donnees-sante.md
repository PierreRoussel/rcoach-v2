# Conformité RGPD et données de santé

> **⚖️ À valider par un juriste / DPO.** Ce document décrit l'état du code et les obligations probables. Il ne remplace pas un avis juridique. Pour les qualifications juridiques (donnée de santé, responsable de traitement, HDS), il expose les critères mais ne tranche pas.

Constat effectué sur la base `a308d29` (17/12/2026), mis à jour sur `chore/nightly-qol-2026-12-18` (`8723daa6`) le 18/12/2026.

## 1. Contexte

- **Éditeur** : RCoach, entrepreneur individuel. SIREN 917869810. Adresse : 10 Grand Place, 62760 Pas-en-Artois. Source : `src/lib/legal/config.ts`.
- **Contact** : `support@rcoach.fr`. Il n'existe ni DPO désigné ni adresse dédiée à la vie privée.
- **Utilisateurs** :
  - des athlètes, particuliers, majoritairement en France ;
  - des coachs, professionnels indépendants qui suivent des athlètes.
- **Hébergement** :
  - base de données, authentification, stockage et fonctions : Nhost Cloud. La région est configurée par `VITE_NHOST_REGION` (`eu-central-1` dans les fixtures de test) et n'est pas versionnée dans `nhost.toml` ;
  - application web (SPA) : Cloudflare Pages.

## 2. Données traitées et qualification

| Catégorie | Données | Tables / sources | Donnée de santé (art. 9) ? |
|-----------|---------|------------------|----------------------------|
| Identité / compte | email, nom affiché, avatar, rôle, code ami | `auth.users`, `profiles`, bucket `avatars` | Non |
| Mesures corporelles | sexe, âge, taille, tour de taille, poids, objectifs de poids | `user_measurements`, `weight_entries`, `waist_entries`, `weight_goals`, `nutrition_settings` | **Probable.** Un poids suivi dans le temps, associé à des objectifs, permet d'inférer l'état de santé (CJUE C-184/20 : interprétation large). ⚖️ |
| Fréquence cardiaque | moyenne, maximum, minute par minute, zones | `workout_heart_rate`, `profile_heart_rate_settings`. Origine : Health Connect, lecture `READ_HEART_RATE` | **Oui**, selon la position de la CNIL sur les données de capteurs physiologiques. ⚖️ |
| Activité physique | séances, séries, charges, RPE, notes libres | `workouts`, `workout_exercises`, `sets`, `workouts.notes` | Variable. Une note libre peut contenir une blessure ou une pathologie. ⚖️ |
| Nutrition | repas, quantités, macros, objectifs caloriques | `meal_log_entries`, `nutrition_settings` | Probable, si elle est associée au poids et aux objectifs. ⚖️ |
| Sommeil | — | **Non collecté** (aucune table, aucune permission Health Connect) | — |
| Social | amis, posts du fil (photo, légende), messages de motivation | `friendships`, `feed_posts` (`photo_file_id`), `friend_motivations`, bucket `feed-photos` | Non, sauf contenu publié |
| Données saisies par le coach | prénom, nom, **date de naissance**, téléphone, email de contact, montants facturés | `coach_clients` (migration `1765790000000_coach_client_identity_billing`), `coach_client_charges` | Non (identité et financier) |
| Facturation | statut d'abonnement, fournisseur, référence, motif de résiliation | `subscriptions`, `subscription_cancellation_feedback` | Non |
| IA | contenu soumis (photos, texte, tableur, texte et photo de repas) **transmis puis non conservé** ; compteurs d'usage | `session_imports` (métadonnées), `ai_usage_events` (date, type, statut, modèle, tokens, coût) | Variable, selon le contenu |
| Agents externes (MCP) | jetons hachés, journal d'audit des outils appelés | `agent_access_tokens`, `agent_refresh_tokens`, `agent_audit_logs` | Non (mais ces agents donnent accès aux données ci-dessus) |
| Support | sujet, message | `support_requests` | Variable |

**Conclusion opérationnelle.** Il faut traiter l'ensemble « poids + mesures + FC + nutrition » comme des **données de santé** relevant de l'art. 9 RGPD tant qu'un juriste n'a pas conclu autrement. C'est l'hypothèse prudente, et c'est celle qu'exige Google Play pour Health Connect.

## 3. Registre des traitements

Le registre de l'art. 30 RGPD n'existe pas dans le dépôt. Le tableau ci-dessous en est le socle. Il doit être tenu à jour à chaque PR qui ajoute une donnée.

| # | Traitement | Finalité | Base légale (proposée) ⚖️ | Personnes | Destinataires | Conservation (proposée) |
|---|------------|----------|---------------------------|-----------|---------------|-------------------------|
| T1 | Gestion de compte et authentification | Fournir le service | Contrat (6.1.b) | Athlètes, coachs | Nhost | Durée du compte |
| T2 | Journal d'entraînement | Fonctionnalité cœur ; **récap de la semaine** (sur l'appareil, non stocké ; image partagée à l'initiative de l'athlète, SPEC-ATH-025) | Contrat (6.1.b) ; consentement explicite (9.2.a) pour les notes de santé | Athlètes | Nhost ; coach actif | Durée du compte |
| T3 | Mesures corporelles et objectifs | Suivi de progression ; **calcul du niveau de force** (sexe, poids, âge ; sur l'appareil, résultat non stocké, SPEC-ATH-023) ; **estimation du max de reps** (poids et séries lestées ; sur l'appareil, résultat non stocké ni montré au coach, SPEC-ATH-024) ; **récap de la semaine** (dernière pesée et écart, affichés à l'athlète seul, jamais sur l'image, SPEC-ATH-025) ; **métabolisme estimé** (repas et pesées ; calculé sur l'appareil, dernière valeur gardée sur l'appareil et effacée à la déconnexion, SPEC-ATH-026) | **Consentement explicite (9.2.a)** | Athlètes | Nhost ; coach si opt-in `share_body_metrics` | Durée du compte |
| T4 | Fréquence cardiaque (Health Connect) | Analyse d'effort | **Consentement explicite (9.2.a)** | Athlètes Android | Nhost ; coach actif (sans opt-in, voir RGPD-009) ; public via lien de partage | Durée du compte |
| T5 | Journal nutritionnel | Suivi alimentaire ; **récap de la semaine** (jours suivis et protéines moyennes sur l'image seulement si l'athlète le choisit à ce partage, jamais les calories, SPEC-ATH-025) | **Consentement explicite (9.2.a)** | Athlètes | Nhost ; coach si opt-in `share_nutrition` ; **amis acceptés (sans opt-in)** | Durée du compte |
| T6 | Relation coach / athlète | Suivi sportif par un coach | Contrat entre coach et athlète ; consentement pour le partage de santé | Athlètes, coachs | Coach | Durée de la relation, puis voir RGPD-010 |
| T7 | Fiche client tenue par le coach (identité, facturation manuelle) | Gestion de clientèle du coach | Intérêt légitime ou contrat **du coach** (RCoach agit alors comme sous-traitant) | Athlètes (y compris non inscrits) | Coach | À définir par le coach (à cadrer dans le DPA) |
| T8 | Abonnement Premium | Facturation | Contrat ; obligation légale (comptabilité) | Athlètes | Stripe, Google Play | 10 ans pour les pièces comptables (C. com. L123-22) |
| T9 | Import IA de séance / saisie de repas IA (texte ou photo) | Fonctionnalité optionnelle | Consentement (action explicite) | Athlètes | Anthropic (États-Unis) | Contenu non conservé ; compteurs : durée du compte |
| T10 | Réseau social (amis, fil, motivations) | Fonctionnalité sociale | Contrat | Athlètes | Amis acceptés | Durée du compte |
| T11 | Emails transactionnels (invitations, événements coach) | Notifications | Contrat | Athlètes, invités non inscrits | **Resend** ; Nhost (emails d'authentification) | Journaux du prestataire |
| T12 | Accès d'agents IA tiers (OAuth / MCP) | Intégration choisie par l'utilisateur | Consentement (autorisation OAuth) | Athlètes | Client OAuth autorisé par l'utilisateur | Jetons : jusqu'à révocation ; audit : à définir |
| T13 | Support et retours de résiliation | Assistance, amélioration | Intérêt légitime | Tous | — | 3 ans après le dernier contact (recommandation CNIL) |
| T14 | Administration (KPI, modération du catalogue) | Pilotage | Intérêt légitime | Tous | Administrateurs RCoach | Agrégats |

### SPEC-RGPD-001 — Registre des traitements tenu à jour

- **Priorité** : P1 | **Statut** : à faire
- **Description** : un registre (art. 30) tenu dans le dépôt, avec une ligne par traitement. Chaque ligne donne la finalité, la base légale, les catégories de données, les destinataires, les durées de conservation, les transferts et les mesures de sécurité.
- **Critères d'acceptation** :
  - [ ] Le registre existe (fichier `docs/specs/registre-traitements.md` ou tableur du DPO) et couvre au moins les traitements T1 à T14.
  - [ ] Chaque sous-traitant du §6 y apparaît.
  - [ ] La checklist de PR rappelle de mettre à jour le registre quand une migration ajoute une colonne contenant une donnée personnelle.

## 4. Base légale et consentement

État actuel :

- **Inscription.** Une case unique couvre « CGU + politique de confidentialité » (`src/components/auth/RegisterLegalConsentField.tsx`). `record_legal_consent()` horodate `profiles.terms_accepted_at` et `privacy_accepted_at` (migration `1744300000000_legal_consent_and_account_deletion`). Trois limites :
  - seul le premier horodatage est conservé (COALESCE), sans version du document ;
  - la connexion Google depuis la page de connexion ne présente pas la case, et le consentement est enregistré implicitement au callback (`src/routes/auth/verify.tsx`) ;
  - si le backend n'est pas migré, l'erreur est avalée (`src/lib/legal/record-legal-consent.ts`).
- **Données de santé.** Depuis le 18/12/2026, l'activation de Health Connect exige de cocher une case non pré-cochée qui nomme l'art. 9 (`src/lib/health/health-data-consent.ts`, `src/components/health/HealthConnectProfileCard.tsx`). L'horodatage est enregistré dans `profiles.health_data_consent_at` par la fonction `record_health_data_consent` (migration `1766051234000_health_data_consent`) et remis à NULL au retrait. Rien n'est demandé pour le poids, les mesures et la nutrition. La politique de confidentialité (`src/content/legal/privacy.ts`) ne cite toujours pas l'art. 9.
- **Traceurs.** Aucun outil d'analytics ni de suivi d'erreurs tiers (`src/lib/analytics/track-event.ts` émet seulement un `CustomEvent` local). Aucun bandeau cookies n'est donc requis aujourd'hui.

### SPEC-RGPD-002 — Consentement explicite aux données de santé

- **Priorité** : P0 | **Statut** : partiel — Health Connect seulement : `src/lib/health/health-data-consent.ts`, `src/components/health/HealthConnectProfileCard.tsx`, migration `1766051234000_health_data_consent`, fonction `record_health_data_consent` (metadata `public_record_health_data_consent.yaml`). Copie locale `rcoach:health_data_consent_at` purgée à la déconnexion (`src/lib/auth/sign-out.ts`). Tests : `src/lib/health/health-data-consent.test.ts`.
- **Description** : avant la première saisie d'une donnée de santé, l'application recueille un consentement explicite, distinct des CGU, granulaire et retirable. Les données concernées sont :
  - le poids ou les mesures (T3) ;
  - la nutrition (T5) ;
  - la connexion à Health Connect (T4).
- **Critères d'acceptation** :
  - [ ] Écran dédié (onboarding, ou premier accès au module) avec une case non pré-cochée par finalité : « mesures corporelles », « nutrition », « fréquence cardiaque ». Le texte nomme l'art. 9 et le retrait possible. **Fait pour Health Connect uniquement** (case unique séances + FC, à chaque activation) ; rien pour le poids, les mesures et la nutrition.
  - [ ] Table `health_consents` (user_id, finalité, version du texte, accordé_le, retiré_le), en migration additive. Le refus n'empêche pas d'utiliser le journal d'entraînement. Aujourd'hui : une seule colonne `profiles.health_data_consent_at`, sans version du texte ni historique ; elle n'est pas lisible par le rôle `user` (donc absente de l'export, voir RGPD-004).
  - [ ] Retrait depuis Profil → Confidentialité. Après le retrait :
    - la collecte s'arrête ;
    - l'utilisateur choisit de supprimer ou de conserver l'historique ;
    - le choix est tracé.
  - [ ] Les permissions Hasura `insert` sur `weight_entries`, `meal_log_entries` et `workout_heart_rate` vérifient l'existence d'un consentement actif (test dans `src/lib/permissions`).
  - [ ] Test e2e : sans consentement, le module poids affiche l'écran de consentement ; avec consentement, la saisie fonctionne.

### SPEC-RGPD-003 — Preuve de consentement versionnée

- **Priorité** : P1 | **Statut** : partiel — `nhost/migrations/default/1744300000000_legal_consent_and_account_deletion/up.sql`
- **Description** : conserver la version (date ou empreinte) des CGU et de la politique acceptées, et redemander l'acceptation après une modification substantielle.
- **Critères d'acceptation** :
  - [ ] Colonnes `terms_version` / `privacy_version` (additives), alimentées depuis `LEGAL_LAST_UPDATED` (`src/lib/legal/config.ts`).
  - [ ] Si la version acceptée est différente de la version courante, une modale bloquante demande la réacceptation au prochain lancement.
  - [ ] L'inscription Google affiche la même case de consentement que l'inscription par email avant de créer le compte (ou au premier retour, avant tout accès à `/app`).

## 5. Droits des personnes

| Droit | État | Référence |
|-------|------|-----------|
| Information | Politique publiée sur `/legal/privacy`. Plusieurs éléments sont **incomplets** (voir RGPD-011). | `src/content/legal/privacy.ts` |
| Accès / portabilité | **Existant** en libre-service : Profil → Compte et sécurité → Aide & légal → « Exporter mes données » (archive ZIP générée sur l'appareil). Demande par email au support pour le reste (horodatages de consentement, fichiers). | `src/components/profile/AccountDataExportSection.tsx`, `src/lib/legal/data-export/` |
| Rectification | En libre-service pour le profil, les mesures et les séances | écrans profil, journal |
| Effacement | **Fait** en application et documenté en public : function `account-delete` (résiliation Stripe, `delete_my_account()` avec ~50 FK en cascade, fichiers des buckets `avatars` et `feed-photos`), avertissement Google Play, page `/legal/suppression-compte`. **Lacunes** : voir RGPD-005. | `functions/account-delete/index.ts`, `functions/_account/`, `src/lib/legal/delete-my-account.ts`, `src/routes/legal/suppression-compte.tsx` |
| Retrait du consentement | Health Connect : la déconnexion remet `health_data_consent_at` à NULL ; révocable aussi depuis Android. Rien pour le poids et la nutrition (aucun consentement recueilli). | `src/lib/health/health-data-consent.ts` |
| Opposition / limitation | Par email | — |

### SPEC-RGPD-004 — Export des données en libre-service

- **Priorité** : P1 | **Statut** : fait (v1 côté client) — reste : consentements serveur, photos
- **Description** : l'utilisateur télécharge toutes ses données dans un format structuré (art. 15 et 20).
- **Implémentation** : `src/lib/legal/data-export/` (requêtes paginées `EXPORT_MY_*` dans `operations.ts`, assemblage JSON/CSV, ZIP `fflate` chargé à la demande), bouton `AccountDataExportSection`. Android : fichier écrit dans le cache de l'app (plugin local `RcoachCacheFile`, `CacheFilePlugin.java`) puis feuille de partage (`src/lib/device/save-file.ts`).
- **Critères d'acceptation** :
  - [x] Profil → Compte et sécurité → Aide & légal → « Exporter mes données » produit une archive ZIP qui contient :
    - `rcoach-donnees.json` : un JSON structuré par domaine (compte, profil, consentements, objectifs, mesures, séances et séries, fréquence cardiaque, nutrition, aliments créés, modèles, planning, amis, publications, badges, abonnements) ;
    - des CSV : `seances-series.csv` (format Hevy), `journal-alimentaire.csv`, `poids-et-mesures.csv` (`;`, virgule décimale, BOM UTF-8), plus un `LISEZMOI.txt`.
  - [x] Il ne contient que les lignes de l'appelant : chaque requête filtre sur `user_id = $userId` en plus des permissions Hasura (qui laissent lire les données d'athlètes ou d'amis). Test unitaire : `fetch-export-data.test.ts`.
  - [x] Requêtes paginées (500 lignes, 50 séances ou modèles par page), progression affichée, erreur en français avec « Réessayer ». Les cellules CSV commençant par `=`, `+`, `@` sont neutralisées (injection de formule).
  - [ ] Écart assumé : l'export est généré **côté client** (même isolation par JWT, pas de nouvelle fonction serveur). Une fonction Nhost reste à prévoir si la volumétrie dépasse ce que l'appareil peut assembler.
  - [ ] Horodatages d'acceptation des CGU / politique / consentement santé côté serveur : colonnes `profiles.*_accepted_at` et `health_data_consent_at` non exposées au rôle `user`. Le JSON ne contient que la date du consentement santé mémorisée sur l'appareil. À faire : exposer ces colonnes en lecture (permission limitée à `id = X-Hasura-User-Id`) ou via la fonction serveur.
  - [ ] Les photos (avatar, posts) sont incluses dans l'archive ou listées avec des URL signées à durée limitée. Aujourd'hui seuls les identifiants de fichier (`photo_file_id`) et l'URL d'avatar sont exportés.
  - [ ] L'export de 2 ans de données d'un utilisateur actif prend moins de 30 s (non mesuré).
  - [x] Test e2e : `e2e/athlete/account-data-export.spec.ts` (le bouton télécharge le ZIP, sections JSON et en-têtes CSV vérifiés).

### SPEC-RGPD-005 — Effacement complet

- **Priorité** : P0 | **Statut** : partiel — `functions/account-delete/index.ts`, `functions/_account/account-deletion.ts`, `functions/_account/storage.ts`, `public.delete_my_account()`
- **Description** : la suppression de compte efface toutes les données personnelles, fichiers compris, et traite les abonnements en cours.
- **Ordre constaté** (`account-delete`) : résiliation Stripe programmée en fin de période, puis `delete_my_account` avec le jeton de l'utilisateur, puis résiliation Stripe immédiate, puis suppression des fichiers. Un échec de suppression annule la résiliation programmée. Tests : `functions/_account/account-deletion.test.ts`, `functions/_billing/stripe-cancel.test.ts`, `src/lib/legal/delete-my-account.test.ts`, e2e `e2e/athlete/account-deletion-billing.spec.ts`.
- **Critères d'acceptation** :
  - [x] Les fichiers `storage.files` de l'utilisateur sont supprimés : buckets `avatars` et `feed-photos` (`PERSONAL_STORAGE_BUCKETS`). Les autres buckets (illustrations et médias d'exercices) ne sont pas traités.
  - [x] Abonnement Stripe actif : il est résilié côté Stripe avant la suppression, puis immédiatement après. Abonnement Play actif : l'utilisateur est averti qu'il doit l'annuler dans Google Play, avec le lien « Gérer mes abonnements Google Play » (`AccountLegalSupportSection.tsx`).
  - [ ] Ré-authentification : aujourd'hui un jeton d'accès valide suffit (constat de la revue du 18/12). Exiger un jeton récent, puis retirer `delete_my_account` du rôle `user` en phase 2 de sécurité.
  - [ ] Les lignes `coach_clients` dont l'athlète est la personne supprimée et qui contiennent des données d'identité saisies par le coach sont traitées selon la règle décidée en RGPD-010. Test de contrat existant à étendre : `src/lib/permissions/account-deletion-contract.test.ts`.
  - [ ] Les données conservées pour obligation légale (pièces de facturation) sont listées dans la politique, avec leur durée.
  - [ ] Test : après suppression, aucune ligne ne référence l'`id` supprimé dans les tables du §2 (hors colonnes `SET NULL` documentées).

### SPEC-RGPD-006 — Durées de conservation appliquées

- **Priorité** : P1 | **Statut** : à faire (`nhost/metadata/cron_triggers.yaml` vide)
- **Description** : les durées annoncées sont appliquées automatiquement.
- **Critères d'acceptation** :
  - [ ] Une tâche planifiée (cron trigger Hasura) purge ou anonymise :
    - les comptes inactifs depuis 3 ans, après un email de préavis 30 jours avant ;
    - `agent_audit_logs`, `agent_idempotency_keys` et `function_rate_limits` au-delà de 12 mois, 7 jours et 7 jours respectivement ;
    - les invitations coach non acceptées au-delà de 90 jours ;
    - `support_requests` au-delà de 3 ans.
  - [ ] Les durées sont centralisées dans une table de paramètres ou en constantes testées, et reprises dans la politique de confidentialité.
  - [ ] Durées ⚖️ à valider par le DPO.

## 6. Sous-traitants et transferts

| Sous-traitant | Rôle | Localisation | Transfert hors UE | Cité dans la politique ? |
|---------------|------|--------------|-------------------|--------------------------|
| Nhost (sur AWS) | BDD, auth, stockage, fonctions | UE (région à confirmer dans la console) | Société de droit suédois. AWS est soumis au CLOUD Act. ⚖️ | Oui |
| Cloudflare | Hébergement de la SPA, CDN | Mondial | Oui (DPF / CCT) | Oui |
| Google | OAuth, Play Billing, Health Connect (local à l'appareil) | Mondial | Oui (DPF) | Oui |
| Stripe | Paiement web | UE / États-Unis | Oui (DPF / CCT) | Oui |
| Anthropic | IA (modèle `claude-haiku-5-5`, `functions/_shared/anthropic.ts`) | États-Unis | Oui (CCT) | Oui |
| **Resend** | Emails transactionnels coach (`functions/_coach/invite-email.ts`) | États-Unis | Oui | Oui (depuis le 18/12/2026) |
| Open Food Facts | Recherche produits (proxy `functions/open-food-facts.ts`, sans donnée personnelle) ; images produits chargées par le navigateur | France | Non | Oui |
| **Gravatar** (Automattic) | Image de profil par défaut des comptes email, attribuée par Nhost Auth (empreinte MD5 de l'email) et chargée par le navigateur | États-Unis | Oui ⚖️ | Oui (depuis le 18/12/2026) |
| **wger** | Catalogue d'exercices (`functions/_exercise/wger.ts`), appel serveur sans donnée personnelle | — | Non (aucune donnée personnelle) | Oui (depuis le 18/12/2026) |

Inventaire complet des domaines (appels de données, liens, références) : [`src/lib/privacy/allowed-domains.ts`](../../src/lib/privacy/allowed-domains.ts).

### SPEC-RGPD-007 — Liste des sous-traitants exacte et contrats

- **Priorité** : P0 | **Statut** : partiel (liste blanche et tests faits le 18/12/2026 ; restent région Nhost, DPA, Data safety)
- **Description** : la politique liste tous les sous-traitants, avec leur pays et le mécanisme de transfert, et un DPA est signé avec chacun.
- **Critères d'acceptation** :
  - [ ] Resend ajouté dans `src/content/legal/privacy.ts` (**fait**, ⚖️ à valider DPO) et dans le formulaire Data safety (à faire : absent de `docs/play-store-compliance.md`).
  - [ ] La région Nhost effective est vérifiée et écrite dans la politique (ex. « Francfort, Allemagne »).
  - [ ] Un DPA ou les conditions de traitement sont archivés pour chaque sous-traitant (hors dépôt). La date de vérification est notée dans le registre.
  - [x] Test unitaire : les domaines appelés par `functions/**` (`fetch('https://…')`) font partie d'une liste blanche documentée. Ce test échoue si un nouveau domaine apparaît sans mise à jour de la liste. **Fait** : `src/lib/privacy/allowed-domains.ts` (domaine → sous-traitant → finalité → cité dans la politique ; usage `data`, `navigation` ou `reference`) et `allowed-domains.test.ts`, qui scanne aussi `src`, le shell Android, `index.html`, `capacitor.config.ts` et `public/_headers`, et vérifie l'accord avec la politique et la CSP Report-Only.
  - [x] Test e2e : `e2e/public/third-party-domains.spec.ts` (pages publiques et parcours athlète en lecture) échoue si une requête part vers un domaine hors liste blanche. Il a révélé Gravatar, ajouté à la politique et à `img-src`.
  - [ ] Gravatar : désactiver l'option de Nhost Auth (`auth.user.gravatar.enabled: false`, absente de `nhost/config.yaml`, donc active par défaut) et vider les `avatar_url` Gravatar existants, puis retirer Gravatar de la politique. Sans compte Gravatar, l'image par défaut renvoyée se charge et masque les initiales de `UserAvatar` ; l'option transmet une empreinte de l'email aux États-Unis. ⚖️
  - [ ] CSP : `fonts.googleapis.com`, `fonts.gstatic.com` (police auto-hébergée) et Cloudflare Web Analytics (aucun script injecté sur rcoach.fr) sont autorisés sans appel constaté : les retirer, ou citer la mesure d'audience dans la politique si Web Analytics est activé.

## 7. Hébergement de données de santé (HDS)

L'article L.1111-8 du Code de la santé publique impose un hébergeur certifié HDS pour les données de santé **collectées à l'occasion d'activités de prévention, de diagnostic, de soins ou de suivi social et médico-social**, pour le compte de la personne ou d'un professionnel de santé.

Éléments à apprécier (⚖️ **à trancher par un juriste, ce document ne conclut pas**) :

- **Arguments pour l'absence d'obligation HDS.** RCoach est une application de bien-être et d'entraînement. Les données sont saisies par l'utilisateur pour son propre suivi sportif. Les coachs sont des coachs sportifs (non professionnels de santé au sens du CSP). Aucune finalité de soin, de diagnostic ni de prévention médicale n'est revendiquée (avertissement dans `src/content/legal/terms.ts`).
- **Éléments qui feraient basculer.**
  - Un coach qui est kinésithérapeute, diététicien ou médecin et qui utilise RCoach pour suivre des patients.
  - Une fonctionnalité de rééducation, de suivi de pathologie (diabète, obésité médicale) ou de prescription par un professionnel de santé.
  - Des allégations de prévention santé.
- **Écarts constatés.**
  - Le profil coach (`coach_profiles.specialties`) n'empêche pas un professionnel de santé de s'inscrire.
  - Nhost n'est pas certifié HDS à notre connaissance (à vérifier). Une bascule HDS imposerait de migrer vers un hébergeur certifié.

### SPEC-RGPD-008 — Garde-fous de périmètre « bien-être »

- **Priorité** : P1 | **Statut** : à faire
- **Description** : garantir que le service reste hors du périmètre HDS tant qu'aucune décision contraire n'est prise.
- **Critères d'acceptation** :
  - [ ] Les CGU coach interdisent l'usage de RCoach pour un suivi de soins ou de patients. Le coach l'accepte à l'onboarding coach (`src/routes/coach_.bienvenue.tsx`), et l'acceptation est horodatée.
  - [ ] Aucun texte marketing ou in-app ne revendique une finalité médicale. Une revue est faite sur `src/content/marketing/**` (voir aussi SPEC-LEGAL-004).
  - [ ] La décision HDS est documentée (date, juriste consulté, conclusion) dans le registre.

## 8. Relation coach / athlète

### Qualification ⚖️

- **Données de l'athlète inscrit (séances, poids, nutrition).** RCoach est **responsable de traitement** : il fixe les finalités et les moyens. Le coach est un **destinataire** autorisé par l'athlète.
- **Données saisies par le coach sur son client** (identité, date de naissance, téléphone, facturation manuelle, `coach_clients`, `coach_client_charges`). C'est le **fichier client du coach**. Le coach en est probablement **responsable de traitement**, et RCoach est **sous-traitant** (art. 28). Cela impose un DPA dans les CGU coach. Ce DPA est **absent** aujourd'hui.

### Accès actuels (metadata Hasura)

- **Coach actif, sans opt-in** : séances, séries, **fréquence cardiaque** (`public_workout_heart_rate.yaml`), profil, badges, programmes, prescriptions.
- **Coach actif, sur opt-in de l'athlète** (`coach_clients.share_body_metrics`, `share_nutrition`, migration `1766010000000_coach_data_sharing_opt_in`) : poids, tour de taille, mesures, nutrition. Les flags sont réinitialisés quand la relation se termine.
- **Amis acceptés** : lecture de `meal_log_entries` **sans opt-in** (`public_meal_log_entries.yaml`).
- **Public (lien de partage d'une séance)** : fréquence cardiaque de la séance partagée. Depuis le 18/12/2026, la séance n'est lisible que par son jeton, via la fonction `get_shared_workout` (migration `1766190200000_get_shared_workout`) ; le rôle `public` ne peut plus lister les séances partagées une fois la phase 2 de sécurité déployée (en phase 1, des droits de compatibilité restent pour l'ancien APK, sans FC : voir `docs/deploiement-securite-2026-12.md`).
- **Texte corrigé** : la politique décrit maintenant la visibilité coach d'après les permissions (séances et FC tant que la relation est active, mesures et nutrition seulement sur opt-in) et les données saisies par le coach. ⚖️ À valider DPO.

### SPEC-RGPD-009 — Partage de la fréquence cardiaque et de la nutrition sur opt-in

- **Priorité** : P0 | **Statut** : partiel
- **Description** : toute donnée de santé n'est visible d'un tiers (coach, ami, public) qu'après un choix explicite de l'athlète, révocable à tout moment.
- **Critères d'acceptation** :
  - [ ] Nouveau flag `share_heart_rate` sur `coach_clients` (défaut `false`, migration additive). La permission coach sur `workout_heart_rate` en dépend. La valeur par défaut des relations existantes est décidée et documentée : rester à `true` pour ne pas casser l'existant, avec une bannière d'information.
  - [ ] Lecture de la nutrition par les amis : soumise à un réglage `profiles.share_nutrition_with_friends` (défaut `false`), ou permission retirée.
  - [ ] Lien de partage de séance : la FC n'est publiée que si l'option « inclure la fréquence cardiaque » est cochée au partage.
  - [ ] Les tests de matrice de permissions (`src/lib/permissions`) couvrent les trois cas.
  - [ ] La politique de confidentialité décrit exactement ces règles.

### SPEC-RGPD-010 — Accord de sous-traitance (DPA) dans les CGU coach

- **Priorité** : P1 | **Statut** : à faire
- **Description** : les CGU coach contiennent les clauses de l'art. 28 pour les données de clientèle saisies par le coach. Le coach informe lui-même ses clients.
- **Critères d'acceptation** :
  - [ ] Une section « Données de vos clients » dans `src/content/legal/terms.ts` (ou une annexe) précise : objet, durée, nature, catégories de données, obligations de RCoach, sous-traitants ultérieurs, sort des données en fin de contrat.
  - [ ] À la fin de la relation, ou à la suppression du compte coach, les données d'identité saisies par le coach sont supprimées (ou rendues exportables puis supprimées dans un délai défini). La règle est testée dans `account-deletion-contract.test.ts`.
  - [ ] ⚖️ Clauses validées par un juriste.

### SPEC-RGPD-011 — Politique de confidentialité complète et exacte

- **Priorité** : P0 | **Statut** : partiel — `src/content/legal/privacy.ts`
- **Critères d'acceptation** :
  - [ ] Les données de santé sont nommées explicitement : poids, mesures, fréquence cardiaque, nutrition. La base est l'art. 9.2.a, et la politique dit comment retirer le consentement.
  - [ ] Les règles de visibilité coach, amis et public correspondent à la metadata Hasura (cf. RGPD-009).
  - [x] Les données saisies par le coach (identité, date de naissance, téléphone) sont mentionnées.
  - [ ] Liste des sous-traitants à jour (RGPD-007 : Resend ajouté, région Nhost encore imprécise). Durées chiffrées (RGPD-006). Les « journaux techniques : quelques semaines à quelques mois » deviennent une durée précise.
  - [ ] Point de contact vie privée identifié (adresse dédiée ou DPO), et droit de définir des directives post-mortem (loi Informatique et Libertés, art. 85).
  - [x] Test unitaire : chaque sous-traitant de la liste blanche (RGPD-007) apparaît dans le texte de la politique (`allowed-domains.test.ts`).

## 9. Mineurs

État actuel : la politique indique que le service n'est « pas destiné aux moins de 16 ans sans consentement parental vérifiable » (`privacy.ts` l. 87). Aucun contrôle d'âge n'est fait à l'inscription. `profiles.birth_year` existe mais n'est pas demandé à l'inscription.

En France, l'âge du consentement numérique est fixé à 15 ans (loi Informatique et Libertés, art. 45). Le texte actuel (16 ans) est plus strict, ce qui reste admissible, mais il doit être cohérent avec la fiche Play (public cible). ⚖️

### SPEC-RGPD-012 — Déclaration d'âge à l'inscription

- **Priorité** : P1 | **Statut** : à faire
- **Critères d'acceptation** :
  - [ ] L'inscription (email et Google) demande l'année de naissance, enregistrée dans `profiles.birth_year`. En dessous de l'âge retenu, l'inscription est refusée avec un message explicite, ou soumise à un parcours parental si le produit le décide.
  - [ ] L'âge retenu (15 ou 16 ans) est identique dans la politique, les CGU et la classification Play Console.
  - [ ] Les fonctionnalités sociales et coach, ainsi que la nutrition hypocalorique (objectif de perte de poids), sont bloquées pour les moins de 18 ans, ou un avertissement adapté est affiché. ⚖️ Décision produit à documenter.
  - [ ] Test e2e : l'inscription avec une année de naissance qui donne moins de 15 ans est refusée.

## 10. Sécurité des données (art. 32)

Mesures constatées :

- JWT vérifié en RS256 / JWKS dans les fonctions (`functions/_billing/auth.ts`) ; HS256 accepté seulement si `NHOST_JWT_SECRET` est de type `HS256` (audit H3) ;
- recherche d'ami par fonction dédiée (`find_friend_profile`, 30 recherches par heure) au lieu d'un annuaire lisible ; risque résiduel à inscrire au registre : l'existence d'un compte reste déductible par email exact ;
- jetons d'agents stockés hachés en SHA-256 (`functions/_agent/token-crypto.ts`) ;
- signature HMAC du webhook Stripe vérifiée (`functions/_billing/stripe-webhook-signature.ts`) ;
- permissions Hasura par ligne ;
- trigger anti-falsification de l'abonnement (`guard_subscription_user_update`).

Les exigences de sécurité détaillées sont dans [conformite-stores-et-accessibilite.md §7](conformite-stores-et-accessibilite.md#7-sécurité-owasp-masvs-l1) et [non-fonctionnel.md](non-fonctionnel.md).

### SPEC-RGPD-013 — Procédure de violation de données

- **Priorité** : P1 | **Statut** : à faire
- **Critères d'acceptation** :
  - [ ] Une procédure écrite décrit : détection, qualification, notification à la CNIL sous 72 h (art. 33), information des personnes en cas de risque élevé (art. 34), registre des violations.
  - [ ] Un contact d'astreinte est identifié, avec les accès nécessaires pour révoquer en urgence les secrets suivants : Nhost admin, Stripe, Anthropic, Resend, compte de service Play.

### SPEC-RGPD-014 — Analyse d'impact (AIPD)

- **Priorité** : P1 | **Statut** : à faire
- **Description** : le traitement de données de santé à grande échelle, ou le croisement de données (FC, poids, nutrition, IA), figure sur la liste CNIL des traitements soumis à AIPD. ⚖️ Le seuil de « grande échelle » est à apprécier.
- **Critères d'acceptation** :
  - [ ] L'AIPD est réalisée (outil PIA de la CNIL) ou sa non-nécessité est justifiée par écrit, et la décision est datée dans le registre.
