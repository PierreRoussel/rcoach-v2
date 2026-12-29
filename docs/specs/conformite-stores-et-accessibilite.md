# Conformité stores, accessibilité, juridique et sécurité

Constat sur la base `a308d29` (17/12/2026), mis à jour sur `chore/nightly-qol-2026-12-18` (`8723daa6`) le 18/12/2026. Ces exigences complètent la checklist opérationnelle [`docs/play-store-compliance.md`](../play-store-compliance.md).

**Contexte technique**

- Package : `com.rcoach.app`.
- SDK : `minSdk 26`, `targetSdk 36` (`android/variables.gradle`).
- Version : 1.2.9 (code 12), inchangée sur la branche de la nuit : à incrémenter avant de publier le nouvel AAB.
- Module Wear : `android/wear`, `wearMinSdk 30`, `standalone=false`.

## 1. Google Play — santé et Health Connect

**État constaté**

- Permissions Health Connect déclarées : `WRITE_EXERCISE`, `READ_HEART_RATE` (`android/app/src/main/AndroidManifest.xml`). `READ_EXERCISE` a été retirée le 18/12/2026 (branche `nightly/health-connect-legal`) : aucun `readRecords(ExerciseSessionRecord)` dans le code.
- L'application écrit des sessions d'exercice et lit la fréquence cardiaque (`packages/capacitor-health-connect`, `src/lib/health/`).
- Activité de justification `HealthConnectPermissionsRationaleActivity` et alias `ViewPermissionUsageActivity` présents.
- La justification ouvre `https://rcoach.fr/legal/health-connect` (`health_connect_privacy_policy_url` dans `android/app/src/main/res/values/strings.xml`, qui prime sur celle du plugin).

**Inventaire des permissions Android (manifest fusionné, `:app:assembleDebug` du 18/12/2026)**

Source : `android/app/build/intermediates/merged_manifests/debug/processDebugManifest/AndroidManifest.xml` et `android/app/build/outputs/logs/manifest-merger-debug-report.txt`.

| Permission | Déclarée par | Écran / fonction qui l'utilise | Justification |
|------------|--------------|--------------------------------|---------------|
| `health.WRITE_EXERCISE` | `android/app` | Fin de séance (`src/routes/app/workout/active.tsx` → `pushWorkoutSession` → `HealthConnectPlugin.writeExerciseSession`) | Écrit la séance terminée (type musculation, titre, début, fin) dans Health Connect. |
| `health.READ_HEART_RATE` | `android/app` | Fin de séance → `readHeartRateSummary` (`readHeartRateSummary` / `readHeartRateSamples` natifs) ; affichage : récapitulatif de séance, fiche client coach, publication du fil, lien de partage | FC moyenne, max, par minute et zones de la séance. Lecture bornée à la plage début → fin de la séance. |
| `INTERNET` | `android/app`, `transport-backend-cct` (ML Kit) | Toute l'application (Nhost, Stripe, Open Food Facts) | Service en ligne. |
| `CAMERA` | `android/app` | Diète → ajout d'aliment → scan code-barres (`NativeBarcodeScannerOverlay`) | Lecture du code-barres d'un produit. |
| `POST_NOTIFICATIONS` | `android/app`, `@capacitor/local-notifications` | Rappels de fin d'essai Premium (`trial-reminder-scheduler.ts`, `useNotificationPermissions`) | Notifications locales, demandées à l'usage. Aussi : notification de séance en cours (SPEC-ATH-030), demandée au démarrage de la première séance. |
| `RECEIVE_BOOT_COMPLETED` | `@capacitor/local-notifications` | Idem | Replanifie les notifications locales après redémarrage. |
| `WAKE_LOCK` | `android/app` (miroir du module Wear), `@capacitor/local-notifications` | Notifications locales | Déclarée aussi par le plugin : la ligne du manifest app est redondante mais sans effet (voir ci-dessous). |
| `FOREGROUND_SERVICE` | `capacitor-session-notification` | Repos en cours, app en arrière-plan (`SessionTimerService`, type `shortService`, 3 min au plus) | Prévenir à l'heure de la fin du repos. Aucune permission de type (`FOREGROUND_SERVICE_*`). À déclarer si la Play Console le demande. |
| `POST_PROMOTED_NOTIFICATIONS` | `capacitor-session-notification` | Notification de séance en cours, Android 16+ | « Live Update » dans la barre d'état. Normale, sans dialogue. |
| `VIBRATE` | `android/app`, `@capacitor/haptics`, `capacitor-wear-bridge` | Retours haptiques (`@capacitor/haptics`) | Normale, sans dialogue. |
| `com.android.vending.BILLING` | `billing:9.0.0` (plugin d'achat Cordova) | Profil → Abonnement (Google Play Billing) | Abonnement Premium. |
| `ACCESS_NETWORK_STATE` | `transport-runtime` / `transport-backend-cct` (ML Kit) | Scan code-barres (télémétrie interne ML Kit) | Ajoutée par la dépendance, non utilisée par le code RCoach. |
| `com.rcoach.app.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION` | `androidx.core` | — | Permission de signature générée par AndroidX, sans dialogue. |

Module Wear (`android/wear/src/main/AndroidManifest.xml`) : `WAKE_LOCK`, `VIBRATE` (`WearHaptics.kt`).

**Déclarées mais non utilisées par leur propre module** (signalées, pas retirées : permissions normales sans dialogue, déjà apportées par une autre dépendance, aucun gain pour la déclaration Play) :

- `VIBRATE` dans `packages/capacitor-wear-bridge/android/src/main/AndroidManifest.xml` : aucun appel de vibration dans le Kotlin du plugin.
- `WAKE_LOCK` et `VIBRATE` dans `android/app` (« miroir » du module Wear) : déjà apportées par `@capacitor/local-notifications` et `@capacitor/haptics`.

**Données Health Connect, accès réels (vérifiés dans le code et la metadata Hasura)**

- Stockage serveur : table `workout_heart_rate` (FC par minute, minutes par zone, moyenne, max, FC max de référence), pas d'échantillons bruts. Suppression en cascade avec la séance (`ON DELETE CASCADE`) et le compte.
- Coach : `select` sur `workout_heart_rate` pour le coach dont la relation `coach_clients` est `active`, **sans opt-in séparé** (contrairement à `share_body_metrics` / `share_nutrition`). Écart avec SPEC-RGPD-009, que la page publique décrit tel quel.
- Amis : `feed_posts.snapshot.avgBpm` si l'athlète publie la séance dans le fil.
- Public : `get_shared_workout_jsonb` renvoie la FC de la séance si un lien de partage existe ; pas d'option pour l'exclure, pas de désactivation du lien dans l'interface.
- Agents IA (MCP, `functions/_agent`) : aucune requête sur `workout_heart_rate`.
- Export : `EXPORT_MY_WORKOUTS` inclut `heart_rate`.

### SPEC-STORE-001 — Déclaration Health Connect cohérente avec l'usage réel

- **Priorité** : P0 | **Statut** : fait dans le code (18/12/2026), reste le test manuel de refus — `docs/play-store-compliance.md`, test `src/content/legal/health-connect.test.ts`
- **Description** : chaque permission Health Connect déclarée est utilisée par une fonctionnalité visible et justifiée dans la déclaration Play Console (*Contenu de l'application → Santé*). Aucune permission n'est demandée « au cas où ».
- **Critères d'acceptation** :
  - [x] Le tableau permission → fonctionnalité → écran est tenu dans `docs/play-store-compliance.md`. Exemple : `READ_HEART_RATE` → FC de la séance → récapitulatif de séance et fiche client coach.
  - [x] `READ_EXERCISE` n'est déclarée que si une fonctionnalité lit des séances externes. Aucun `readRecords(ExerciseSessionRecord)` : retirée du manifest et du set `healthPermissions` du plugin. La vérification est automatisée : `health-connect.test.ts` compare manifest, plugin et page publique, et échoue si une permission de lecture n'a pas de `readRecords` correspondant.
  - [x] La permission est demandée au moment de l'usage (Profil → Appareils → Santé Connect → Connecter), jamais au démarrage de l'application.
  - [ ] Le refus de permission laisse l'application pleinement fonctionnelle, sans FC. Test manuel documenté dans `docs/wear-os-testing.md` ou équivalent.

### SPEC-STORE-002 — Écran de justification Health Connect in-app

- **Priorité** : P1 | **Statut** : fait (18/12/2026) — page `src/routes/legal/health-connect.tsx`, contenu `src/content/legal/health-connect.ts`
- **Description** : l'intent `ACTION_SHOW_PERMISSIONS_RATIONALE` affiche un écran natif ou web de l'application. Cet écran explique :
  - les données lues et écrites ;
  - leur finalité ;
  - qui y a accès (coach, partage) ;
  - la durée de conservation ;
  - la manière de révoquer la permission.
  
  La politique de confidentialité générale ne suffit pas.
- **Critères d'acceptation** :
  - [x] Route dédiée `/legal/health-connect` qui répond 200 et est prérendue (sitemap, `verify:routes`, e2e `e2e/public/health-connect-legal.spec.ts`).
  - [x] Elle est ouverte depuis l'activité de justification (`strings.xml`) et depuis la carte `HealthConnectProfileCard`, à côté du lien vers la politique. Liens aussi depuis la politique de confidentialité (§2) et le pied de page du site.
  - [x] Le contenu décrit l'état réel de la FC côté coach : visible du coach actif sans opt-in séparé. Il faudra le mettre à jour quand SPEC-RGPD-009 (`share_heart_rate`) sera livrée.
  - ⚖️ À valider par un juriste/DPO : texte de la page (notamment « ni vendues, ni utilisées à des fins publicitaires » et la description des accès coach, amis, lien public).

### SPEC-STORE-003 — Conformité à la politique « Health apps » de Google Play

- **Priorité** : P0 | **Statut** : partiel
- **Critères d'acceptation** :
  - [ ] Le formulaire *Health apps declaration* est rempli dans Play Console : catégories « Fitness », « Nutrition », « Suivi de poids ».
  - [ ] Aucune allégation médicale dans la fiche store ni dans l'application (cf. SPEC-LEGAL-004).
  - [x] Les données Health Connect ne sont ni utilisées pour la publicité ni vendues. Cet engagement figure dans la politique de confidentialité (§2) et sur `/legal/health-connect` (exigence *Limited Use* de Health Connect). ⚖️
  - [ ] Les données Health Connect ne sont transmises à aucun tiers non nécessaire. Agents MCP : aucune requête sur `workout_heart_rate` dans `functions/_agent` (vérifié le 18/12/2026), donc pas de transfert. Restent à arbitrer : la FC moyenne dans les publications du fil (amis) et la FC sur la page d'un lien de partage public, sans option d'exclusion (SPEC-RGPD-009). ⚖️

## 2. Google Play — Data safety, suppression de compte, abonnements

### SPEC-STORE-004 — Formulaire Data safety exact

- **Priorité** : P0 | **Statut** : partiel — `docs/play-store-compliance.md` §Data Safety
- **Critères d'acceptation** :
  - [ ] Le formulaire déclare aussi :
    - « Santé et remise en forme → Informations de santé » (poids, mesures, FC) en plus de la remise en forme ;
    - « Informations personnelles → Autres » pour la date de naissance et le téléphone saisis par le coach ;
    - « Messages » pour les motivations entre amis ;
    - le partage avec **Resend** (sous-traitant).
  - [ ] Le tableau dans `docs/play-store-compliance.md` est relu à chaque release. Le registre des traitements (SPEC-RGPD-001) fait foi.

### SPEC-STORE-005 — Suppression de compte accessible hors de l'application

- **Priorité** : P0 | **Statut** : fait dans le code, reste l'action Play Console — page publique `/legal/suppression-compte` (`src/routes/legal/suppression-compte.tsx`, contenu `src/content/legal/account-deletion.ts`), alias `/suppression-compte` en 301 (`public/_redirects`), suppression in-app (`AccountLegalSupportSection.tsx`, SPEC-ATH-021).
- **Description** : Google Play exige une URL publique où un utilisateur peut demander la suppression de son compte **sans réinstaller l'application**.
- **Critères d'acceptation** :
  - [x] Une route publique (prérendue) explique la procédure et propose deux voies :
    - se connecter sur le web pour supprimer immédiatement (`/auth/login?returnTo=/app/profile/settings`) ;
    - envoyer une demande par email au support, traitée sous 30 jours (`ACCOUNT_DELETION_EMAIL_DELAY_DAYS`).
  - [ ] La page liste les données supprimées et celles conservées (facturation). Fait, mais la durée de conservation de la facturation reste « selon les obligations comptables » : à chiffrer. ⚖️ À valider DPO.
  - [ ] L'URL `https://rcoach.fr/legal/suppression-compte` est renseignée dans `docs/play-store-compliance.md` (**fait**) et dans la Play Console, champ *Suppression de compte* (**action manuelle à faire**).
  - [x] Test e2e : la page répond 200, contient un H1, et le lien de connexion mène à l'écran de suppression après authentification (`e2e/public/account-deletion.spec.ts`).

### SPEC-STORE-006 — Abonnements conformes à la politique Play Billing

- **Priorité** : P0 | **Statut** : partiel — `functions/play-verify-purchase`, `functions/_billing/google-play.ts`
- **Description** : sur Android, l'achat Premium passe uniquement par Google Play Billing. L'état de l'abonnement reste synchronisé avec Google : renouvellement, annulation, remboursement, suspension, période de grâce.
- **Critères d'acceptation** :
  - [ ] Aucun lien ni bouton vers le paiement Stripe n'apparaît dans l'application Android (`Capacitor.isNativePlatform()`). Test unitaire sur le composant de choix de paiement.
  - [ ] Les Real-time Developer Notifications (Pub/Sub) sont reçues par une fonction qui appelle `apply_billing_subscription` pour gérer `SUBSCRIPTION_CANCELED`, `EXPIRED`, `REVOKED`, `ON_HOLD`, `IN_GRACE_PERIOD` et `RECOVERED`. Elles sont **absentes** aujourd'hui. À la place, le cron `play_sync_subscriptions` (toutes les 15 min, `functions/play-sync-subscriptions`) revérifie auprès de Google les abonnements proches de l'échéance ou expirés : renouvellement, impayé, pause et reprise sont couverts. Un remboursement en cours de période n'est vu qu'à l'approche de `current_period_end`.
  - [ ] L'écran d'offre affiche, avant l'achat : le prix TTC, la périodicité, la durée de l'essai, la date du premier prélèvement, le renouvellement automatique et la manière d'annuler.
  - [ ] Profil → Abonnement propose un lien profond vers la gestion de l'abonnement Play (`https://play.google.com/store/account/subscriptions?sku=…&package=com.rcoach.app`).
  - [ ] Test unitaire du handler RTDN sur chaque type de notification.

### SPEC-STORE-007 — Essai gratuit cohérent

- **Priorité** : P1 | **Statut** : fait — l'essai géré par l'application dure 7 jours (`start_my_premium_trial`, migration `1744200000000_billing_hardening`) et tous les textes en dérivent (`trialDays: 7`, `src/lib/subscription/plans.ts`).
- **Critères d'acceptation** :
  - [x] Une seule durée d'essai est affichée pour un même parcours (tarifs, offre, profil, `llms.txt`). À contrôler à chaque release : la durée configurée dans l'offre Play.
  - [x] Test unitaire : le texte affiché est dérivé de la même constante (`src/lib/subscription/plans.test.ts`, e2e `e2e/public/pricing-trial.spec.ts`).

## 3. Wear OS

### SPEC-WEAR-001 — Qualité d'application Wear OS

- **Priorité** : P1 | **Statut** : partiel — `android/wear`, `docs/wear-os-testing.md`. Améliorations du 18/12/2026 décrites en SPEC-ATH-009.
- **Description** : respecter les *Wear OS app quality guidelines*.
- **Critères d'acceptation** :
  - [x] Pas de demande de permission capteur côté montre : le manifeste Wear ne déclare que `WAKE_LOCK` et `VIBRATE` (`android/wear/src/main/AndroidManifest.xml`). Si la montre lit un jour la FC elle-même, les permissions `BODY_SENSORS` / `health.READ_HEART_RATE` sont demandées et déclarées.
  - [ ] Mode ambiant (*always-on*) pendant une séance active : écran sombre, pas d'animation, mise à jour au plus une fois par minute. Aujourd'hui l'écran est maintenu allumé (`keepScreenOn`), sans mode ambiant.
  - [ ] Toutes les cibles tactiles mesurent au moins 48 dp (**fait** pour les boutons de `WearActiveWorkoutScreen.kt`, libellés d'accessibilité ajoutés). Les textes restent lisibles sur un écran rond de 1,2" (Pixel Watch) : non vérifié sur une vraie montre. Captures dans la fiche store.
  - [x] Téléphone non connecté : écran « Téléphone non connecté » avec explication ; une commande non transmise est signalée. Reste à tester sur une vraie montre (application téléphone absente).
  - [ ] `versionCode` Wear = `appVersionCode + wearVersionCodeOffset` (1000000, `android/wear/build.gradle`), pas encore vérifié par la CI (cf. SPEC-DISP-003).

## 4. Accessibilité

**Cadre**

- **WCAG 2.1 AA** (référentiel technique de l'EN 301 549).
- **RGAA 4.1** : déclaration obligatoire seulement pour les acteurs publics et les entreprises de plus de 250 M€ de CA. Pour RCoach, c'est une bonne pratique.
- **European Accessibility Act** (directive 2019/882, transposée en France, applicable depuis le 28/06/2025) : il couvre les **services de commerce électronique**. La vente d'un abonnement en ligne en relève. **Les micro-entreprises (< 10 salariés et ≤ 2 M€ de CA ou de bilan) qui fournissent des services sont exemptées.** ⚖️ Il faut vérifier la situation de RCoach : l'exemption tombe en cas de croissance. L'exigence est donc gardée en P1 par anticipation.

**État constaté**

- `prefers-reduced-motion` passe par un seul hook `usePrefersReducedMotion` ; les délais d'animation sont neutralisés en mouvement réduit.
- Audit automatique `axe-core` dans les e2e depuis le 18/12/2026 (SPEC-A11Y-001) et `eslint-plugin-jsx-a11y` en erreur (SPEC-A11Y-002). Des e2e ciblés existent aussi : cibles tactiles (`e2e/helpers/a11y.ts`, `expectTouchTarget`), clavier coach (`e2e/coach/a11y-keyboard.spec.ts`), contraste des graphiques (`e2e/coach/chart-contrast.spec.ts`), erreurs de champ (`e2e/public/a11y-field-errors.spec.ts`).
- Aucune déclaration d'accessibilité.

### SPEC-A11Y-001 — Audit automatisé dans les tests e2e

- **Priorité** : P1 | **Statut** : fait — `e2e/a11y/axe.spec.ts` (helper `e2e/helpers/axe.ts`), 21 pages et 3 parcours × clair/sombre × desktop/mobile (96 tests), vert le 18/12/2026
- **Critères d'acceptation** :
  - [x] `@axe-core/playwright` est exécuté sur les parcours e2e critiques : inscription, connexion, accueil athlète, séance active, ajout d'aliment, paiement, suppression de compte, tableau de bord coach, fiche client. Couverts : inscription (`/auth/register`), connexion, accueil athlète, séance active (ouverte depuis un brouillon local IndexedDB, rien n'est enregistré), ajout d'aliment (`/app/diet/add` et feuille de portion ouverte), paiement (page des offres `/app/premium`, sans ouvrir Stripe), suppression de compte (page publique), tableau de bord coach, fiche client (`/coach/clients/:id`), plus accueil marketing, tarifs, pour les coachs, aide (sommaire et guide), fiche exercice, calculateur, confidentialité, diète, objectif poids, historique, profil, liste clients, statistiques coach. Corrigé à cette occasion sur la fiche client : sur-titres et mentions or en `brand-accent` (`--recap-gold-text`), jours hors du mois sans opacité sur le texte, séances du calendrier en texte plein avec liseré de statut, nom accessible du lien « Envoyer par email ».
  - [x] Zéro violation (tous niveaux d'impact, règles `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`) : une violation fait échouer le test. Aucune exclusion n'est nécessaire aujourd'hui ; le mécanisme n'autorise que des exclusions ciblées (règle + sélecteur + raison), jamais une règle désactivée globalement. Mutations GraphQL interceptées pendant l'audit.

### SPEC-A11Y-002 — Critères WCAG 2.1 AA prioritaires

- **Priorité** : P1 | **Statut** : partiel
- **Critères d'acceptation** :
  - [x] Contrastes : texte normal ≥ 4,5:1, grand texte et composants d'interface ≥ 3:1, dans les deux thèmes (Obsidienne et Crème, `src/design-system/themes/`). Test unitaire `src/design-system/themes/contrast-guard.test.ts` : interdit le champagne CTA (`primary`) en texte, lien ou picto (remplacé par `brand-accent`), et vérifie les séries `chart-1…5` ≥ 3:1 sur les fonds, pour chaque thème et chaque accent.
  - [x] Tous les boutons composés uniquement d'une icône ont un `aria-label` en français (libellés des primitives UI traduits). Une règle ESLint `jsx-a11y` est activée en erreur : règles recommandées d'`eslint-plugin-jsx-a11y` **en erreur** dans `eslint.config.js` depuis le 18/12/2026, 0 avertissement. Les 22 avertissements ont été résorbés : `autoFocus` remplacé par un focus géré à l'ouverture (`focusOnOpen`, `src/lib/ui/initial-focus.ts`, et `initialFocusRef` de `FullPageDialog`) ; fonds d'overlay cliquables remplacés par un bouton dédié hors tabulation (`OverlayBackdropButton`) ; conteneurs qui stoppent la propagation vers une carte cliquable remplacés par `EventBoundary` (`role="presentation"`). Le piège de focus des overlays ignore les éléments en `tabindex="-1"`.
  - [ ] Cibles tactiles ≥ 44×44 px dans l'espace athlète (WCAG 2.5.5 AAA, retenu comme règle maison mobile). Fait sur les écrans corrigés cette nuit (validation de série, switch, favoris, « + » des aliments, menu marketing…), vérifié par `expectTouchTarget` ; pas d'audit exhaustif.
  - [x] Navigation clavier dans l'espace coach : lien d'évitement, focus placé sur le contenu au changement de page, focus rendu au déclencheur à la fermeture des modales, Tab bouclé et Échap pour les célébrations (e2e `e2e/coach/a11y-keyboard.spec.ts`). Le clavier virtuel ne compte plus comme navigation clavier.
  - [x] Les graphiques Recharts ont une alternative textuelle : `src/design-system/components/chart-figure.tsx` (résumé lu par les lecteurs d'écran) côté athlète, tableau « Voir les données » côté coach.
  - [x] Le minuteur de repos (et de maintien) annonce le temps restant par paliers via `aria-live` (`ActiveWorkoutRestTimerOverlay.tsx`, `ActiveWorkoutHoldTimerOverlay.tsx`).
  - [ ] Aucune information ne repose uniquement sur la couleur. `FeedbackMessage` est doublé d'une icône et annoncé ; niveau de risque client et statut de facturation restent à auditer.

### SPEC-A11Y-003 — Déclaration d'accessibilité

- **Priorité** : P2 | **Statut** : à faire
- **Critères d'acceptation** :
  - [ ] Une page `/legal/accessibilite` présente l'état de conformité (non, partiellement ou totalement conforme), les dérogations, un contact pour signaler un défaut et les voies de recours. Lien dans le pied de page.

## 5. Mentions légales, CGU, CGV

**État constaté**

- `src/content/legal/{mentions,terms,cgv,privacy}.ts` et `src/lib/legal/config.ts`.
- Une seule date de mise à jour pour tous les documents : `LEGAL_LAST_UPDATED`.
- Depuis le 18/12/2026, directeur de la publication, hébergeurs et médiateur sont configurables (`src/lib/legal/config.ts`) mais **ne s'affichent que si les variables `VITE_LEGAL_PUBLICATION_DIRECTOR`, `VITE_LEGAL_HOST_*`, `VITE_LEGAL_MEDIATOR_*` sont renseignées au build** (voir `.env.example`).

### SPEC-LEGAL-001 — Mentions légales complètes (LCEN art. 6)

- **Priorité** : P0 | **Statut** : partiel — `src/content/legal/mentions.ts`, `src/lib/legal/config.ts` (e2e `e2e/public/legal-notice.spec.ts`)
- **Critères d'acceptation** :
  - [ ] Nom et prénom de l'entrepreneur individuel. Aujourd'hui `VITE_LEGAL_PUBLISHER_NAME` vaut « RCoach » par défaut, alors qu'un EI doit afficher son identité. ⚖️
  - [ ] Directeur de la publication nommé : prévu dans le code (`LEGAL_PUBLICATION_DIRECTOR`), à renseigner au build.
  - [ ] Hébergeurs avec raison sociale, adresse et téléphone : Nhost, Cloudflare. Section « Hébergeurs » en place (`LEGAL_HOSTS`, adresse Cloudflare fournie) ; coordonnées Nhost et téléphones à renseigner au build.
  - [ ] Test unitaire : `isLegalConfigComplete()` vérifie aussi ces champs.

### SPEC-LEGAL-002 — CGV abonnement et droit de rétractation

- **Priorité** : P0 | **Statut** : partiel — `src/content/legal/cgv.ts`
- **Critères d'acceptation** :
  - [ ] Prix TTC et périodicité écrits dans les CGV : 9,99 €/mois et 49,99 €/an (`src/lib/admin/subscription-mrr-cents.ts`), ou renvoi explicite à la page `/tarifs`, elle-même prérendue.
  - [ ] Rétractation de 14 jours (C. conso. L221-18). L'exception de l'art. L221-28 13° (contenu numérique fourni immédiatement) n'est valable qu'avec un **accord préalable exprès et la reconnaissance de la perte du droit**, recueillis au moment du paiement et confirmés sur un support durable. Il faut donc :
    - une case dédiée dans le parcours Stripe web ;
    - l'enregistrement de l'horodatage ;
    - la confirmation dans l'email de reçu.
  - [ ] Formulaire type de rétractation (annexe de l'art. R221-1) disponible.
  - [ ] **Médiateur de la consommation** désigné, avec nom, site et coordonnées (C. conso. L612-1). La section « Médiation de la consommation » des CGV existe (`src/content/legal/cgv.ts`) mais n'apparaît que si `VITE_LEGAL_MEDIATOR_NAME` est renseigné : le médiateur reste à désigner. ⚖️
  - [ ] Résiliation « en trois clics » (C. conso. L215-1-1, en vigueur depuis juin 2023) : un bouton « Résilier mon abonnement » accessible sur le web pour les abonnements Stripe. Aujourd'hui il faut passer par le portail Stripe, ce qui est acceptable si ce bouton y mène directement. ⚖️
  - [ ] Clause de droit applicable et de juridiction compétente, dans les CGU comme dans les CGV.

### SPEC-LEGAL-003 — Versionnage des documents légaux

- **Priorité** : P2 | **Statut** : partiel
- **Critères d'acceptation** :
  - [ ] Une date de mise à jour par document. L'historique des versions est consultable : archive des versions précédentes, ou lien vers l'historique git publié.
  - [ ] Lié à SPEC-RGPD-003 (réacceptation).

### SPEC-LEGAL-004 — Allégations santé et nutrition

- **Priorité** : P1 | **Statut** : fait — garde-fous des objectifs, test des allégations et mention « estimation » sur chaque chiffre calculé faits le 18/12/2026. Mention partagée `EstimateNotice` (`src/design-system/components/estimate-notice.tsx`). Avertissement santé dans `src/content/legal/terms.ts` ; mention « pas un avis médical » sur la carte « Ajuster mon objectif » (`AdaptiveCalorieTargetCard.tsx`) et sur les calculateurs publics (`src/components/marketing/calculators/CalculatorDisclaimer.tsx`). Seuils centralisés dans `src/lib/nutrition/health-guards.ts`.
- **Description** : le règlement (CE) 1924/2006 encadre les allégations nutritionnelles et de santé. Le Code de la santé publique interdit l'exercice illégal de la médecine et de la diététique. Les calculs de RCoach sont des estimations ; ils ne constituent ni un diagnostic ni une prescription. Calculs concernés :
  - TDEE de Mifflin-St Jeor (`src/lib/nutrition/tdee.ts`) ;
  - taux de masse grasse (`src/lib/measurements/body-fat.ts`) ;
  - suggestions caloriques (`src/lib/goals/weight-goal.ts`, `adaptive-calorie-target.ts`, `goal-coaching-lifecycle.ts`) ;
  - estimation de repas par IA.
- **Critères d'acceptation** :
  - [x] Une mention « estimation, ne remplace pas l'avis d'un professionnel de santé » apparaît à côté de chaque estimation chiffrée : objectif calorique (récapitulatif de l'assistant d'objectif, carte « Ajuster mon objectif », calculateurs), masse grasse (résultat du calculateur d'IMG), estimation IA d'un repas (écran de revue « Vérifie ton repas »), projection de poids (carte « Votre chemin vers… » des objectifs, trajectoire de la célébration d'objectif). La tuile d'accueil garde sa formulation courte « estimé le … ». E2e : `e2e/athlete/estimate-notices.spec.ts`, `e2e/nutrition/ai-meal-entry.spec.ts`, `e2e/public/calculators.spec.ts`.
  - [x] Des garde-fous bornent les objectifs (`src/lib/nutrition/health-guards.ts`, appliqués par `calculateTdee`, l'objectif adaptatif et l'ajustement intelligent) :
    - apport calorique suggéré jamais inférieur à 1200 kcal (femme) ou 1500 kcal (homme) ; sexe inconnu : 1500 kcal, la valeur la plus prudente ;
    - perte de poids cible au plus 1 % du poids par semaine.

    Une cible saisie à la main sous ces bornes est signalée sans blocage (assistant d'objectif, onboarding nutrition, réglages : `CalorieTargetHealthNotice.tsx`). Tests unitaires : `tdee.test.ts`, `health-guards.test.ts`, `weight-goal.test.ts`, `adaptive-calorie-target.test.ts`.
  - [x] Aucun texte marketing (`src/content/marketing/**`, fiche Play) n'utilise les termes « soigner », « guérir », « traiter », « médical », ni de promesse de perte de poids chiffrée. Un test unitaire parcourt le contenu marketing à la recherche de ces termes : `src/content/health-claims-guard.test.ts` couvre aussi l'aide, le blog, l'UI et `assets/play-store/` (plus « brûle les graisses », « détox », « résultats garantis », « régime miracle »). « Traiter » n'est refusé qu'à propos d'une maladie (le traitement des données reste permis) ; « médical » est admis dans une négation (« pas un avis médical »).
  - [x] IMC ou poids cible en zone d'insuffisance pondérale (IMC < 18,5) : l'objectif est refusé ou un avertissement est affiché, avec un renvoi vers un professionnel. L'assistant d'objectif poids refuse une perte dont la cible (ou le poids actuel) est sous un IMC de 18,5 et indique le poids minimal pour la taille ; un objectif existant dont la cible ne change pas reçoit un avertissement, sans blocage. Le coach ne fixe pas de cible calorique ni de poids (lecture seule) : rien à borner côté coach. E2e : `e2e/athlete/weight-goal-health-guards.spec.ts`.

## 6. Accès des agents IA tiers

### SPEC-STORE-008 — Consentement et transparence pour les agents (OAuth / MCP)

- **Priorité** : P1 | **Statut** : partiel — `src/routes/oauth/agent/authorize.tsx`, `src/routes/app/profile/agents.tsx`, `functions/_agent/`
- **Critères d'acceptation** :
  - [ ] L'écran d'autorisation liste en clair chaque scope, avec les catégories de données de santé qu'il couvre (nutrition, poids).
  - [ ] L'utilisateur voit dans Profil → Agents :
    - les clients autorisés ;
    - la date du dernier accès ;
    - le journal des appels (`agent_audit_logs`).
    
    Il peut tout révoquer en un clic.
  - [ ] La politique de confidentialité décrit ce flux : transfert vers un tiers choisi par l'utilisateur, sous sa responsabilité.

## 7. Sécurité (OWASP MASVS L1)

**État constaté**

- `android:allowBackup="true"`, mais la session est exclue des sauvegardes depuis le 18/12/2026 (`CapacitorStorage.xml` et `app_webview/` exclus dans `android/app/src/main/res/xml/backup_rules.xml` et `data_extraction_rules.xml`).
- Session Nhost recopiée dans Capacitor Preferences (SharedPreferences, non chiffré) : `src/lib/auth/native-session-storage.ts`.
- `public/_headers` : `X-Frame-Options`, `nosniff`, `Referrer-Policy`, `Strict-Transport-Security: max-age=31536000`, `Permissions-Policy` et une CSP en **`Content-Security-Policy-Report-Only`**, sans point de collecte.
- Introspection GraphQL **encore ouverte aux visiteurs anonymes** (constaté le 18/12/2026). `nhost/metadata/graphql_schema_introspection.yaml` déclare `disabled_for_roles: [public]` et la prod l'a bien chargé, mais Nhost fait tourner Hasura Community Edition (`v2.48.10-ce`), qui ignore ce réglage : la fermeture par rôle est réservée aux éditions Cloud et Enterprise. Même une requête admin avec `x-hasura-role: public` obtient le schéma. Aucun réglage Nhost ne ferme seulement le rôle `public` : l'allow list de CE est globale et toucherait aussi le rôle `user`. **Risque accepté le 18/12/2026** : les permissions Hasura protègent toujours les données, et le bundle JS public contient déjà les requêtes GraphQL. `npm run verify:graphql` affiche un avertissement tant que l'introspection anonyme répond, et le fichier de métadonnées reste en place pour le jour où l'édition Hasura le prendra en charge.
- CORS des fonctions : il renvoie l'`Origin` de la requête quelle qu'elle soit (`functions/_shared/cors.ts`).
- `functions/open-food-facts` n'exige pas d'authentification.

### SPEC-SEC-001 — Stockage sécurisé du jeton de session (MASVS-STORAGE-1)

- **Priorité** : P0 | **Statut** : partiel — exclusion des sauvegardes faite, chiffrement à faire
- **Critères d'acceptation** :
  - [ ] Le refresh token est stocké dans un stockage chiffré adossé au Keystore Android (EncryptedSharedPreferences, ou un plugin de stockage sécurisé). Il n'est plus en clair dans Preferences.
  - [x] Des règles `dataExtractionRules` / `fullBackupContent` excluent les préférences d'authentification (`CapacitorStorage.xml`) et le stockage du WebView, donc la base Dexie (`app_webview/`).
  - [ ] La migration lit l'ancien emplacement une fois, réécrit dans le stockage sécurisé, puis efface l'ancien. L'utilisateur n'est pas déconnecté. Test unitaire dans `native-session-storage.test.ts`.

### SPEC-SEC-002 — En-têtes de sécurité web

- **Priorité** : P1 | **Statut** : partiel — `public/_headers`
- **Critères d'acceptation** :
  - [ ] `Content-Security-Policy` avec liste explicite (**présente en Report-Only**, sans violation propre à l'app ; mode bloquant possible après désactivation de JavaScript Detections dans Cloudflare, voir `docs/deploiement-securite-2026-12.md`) :
    - `script-src 'self'` ;
    - `connect-src` limité à Nhost, Stripe, Open Food Facts et aux domaines des fonctions ;
    - `img-src` incluant le stockage Nhost ;
    - `frame-ancestors 'none'`.
    
    Déploiement d'abord en `Report-Only`, sur une préprod Cloudflare.
  - [ ] `Strict-Transport-Security: max-age=31536000; includeSubDomains` (envoyé sans `includeSubDomains`).
  - [x] `Permissions-Policy` : `camera=(self)`, pas de géolocalisation ni de microphone.
  - [ ] Contrôle après déploiement : `curl -sI https://rcoach.fr/ | grep -i content-security-policy`.

### SPEC-SEC-003 — CORS restreint sur les fonctions

- **Priorité** : P1 | **Statut** : à faire — `functions/_shared/cors.ts`
- **Critères d'acceptation** :
  - [ ] `Access-Control-Allow-Origin` n'est renvoyé que pour une liste blanche : `https://rcoach.fr`, `https://localhost` (Capacitor), les origines de dev et les préprods. Exceptions : endpoints MCP / OAuth, si leur protocole l'exige (documenté).
  - [ ] Test unitaire : une origine inconnue ne reçoit pas l'en-tête.

### SPEC-SEC-004 — Contrôles MASVS L1 restants

- **Priorité** : P1 | **Statut** : partiel
- **Critères d'acceptation** :
  - [ ] MASVS-NETWORK-1 : trafic HTTPS uniquement. `usesCleartextTraffic` absent ou `false` en release. Vérification par `aapt dump xmltree` en CI.
  - [ ] MASVS-PLATFORM-1 : les activités exportées se limitent au launcher, au callback OAuth, aux App Links, à la justification Health Connect et à l'usage des permissions. Le filtre `https://localhost` (callback OAuth) est vérifié contre le détournement d'intent : PKCE obligatoire, comme dans `40-rcoach-auth.mdc`.
  - [ ] MASVS-CODE-1 : `npm audit --omit=dev` sans vulnérabilité `high` ou `critical`, en CI.
  - [ ] MASVS-AUTH : longueur minimale du mot de passe ≥ 10 et limitation des tentatives de connexion, configurées dans Nhost (dashboard) et **documentées** dans le dépôt. Aujourd'hui elles ne sont pas visibles dans `nhost.toml`.
  - [ ] MASVS-PRIVACY-1 : les logs des fonctions (`console.*`) ne contiennent ni email, ni contenu soumis à l'IA, ni jeton. Le test de motif existant (`functions/_meal-text/handler.ts` : « neither stored nor logged ») est étendu à toutes les fonctions.
  - [ ] `functions/open-food-facts` : limitation de débit par IP, pour éviter l'usage comme proxy ouvert.

### SPEC-SEC-005 — Correctifs de l'audit de sécurité de décembre 2026

- **Priorité** : P0 | **Statut** : partiel — phase 1 dans `chore/nightly-qol-2026-12-18`, phase 2 sur la branche `nightly/security-phase2` (non déployée). Procédure : `docs/deploiement-securite-2026-12.md`, `docs/release-notes/2026-12-18-nightly.md`.
- **Description** : corriger les constats de l'audit du 17/12/2026 et de la revue adverse du 18/12/2026 sans casser l'APK déjà installé, qui embarque l'ancien front.
- **Fait (phase 1, vérifié dans le code)** :
  - amitié acceptée seulement par la personne invitée : trigger `guard_friendship_changes` (migration `1766190000000_friendships_status_guard`) ;
  - annuaire des profils remplacé par `find_friend_profile` (migration `1766190100000_find_friend_profile`, 30 recherches par heure) ; profils lisibles seulement pour les relations réelles ;
  - séance partagée lisible uniquement par son jeton : `get_shared_workout` (migration `1766190200000_get_shared_workout`), utilisée aussi par le middleware OG `functions/_share/workout-og-edge.ts` ;
  - photos du fil réservées à l'auteur et à ses amis ; une publication ne rattache que sa propre photo (check d'insertion sur `feed_posts.photo_file_id`) ;
  - JSON-LD échappé (`serializeJsonLd`), exercices créés par un utilisateur jamais publics, enrichissement d'exercice réservé à l'auteur ;
  - JWT HS256 accepté seulement si `NHOST_JWT_SECRET` est de type `HS256` (`functions/_billing/auth.ts`) ;
  - invitations coach plafonnées, nom affiché assaini ; fiches Open Food Facts partagées liées à un produit identifié ;
  - en-têtes HSTS, `Permissions-Policy`, CSP Report-Only. L'introspection anonyme n'est **pas** fermée : voir l'état constaté de la section 7 ;
  - données locales du compte (consentement santé, historique de recherche d'aliments, décision d'objectif adaptatif) purgées à la déconnexion (`src/lib/auth/sign-out.ts`).
  - Droits de compatibilité gardés pour l'ancien APK, figés par `src/lib/permissions/security-compat-phase1.test.ts`.
- **Critères d'acceptation** :
  - [ ] Phase 2 déployée quelques semaines après la nouvelle APK, quand la Play Console montre que la grande majorité des installations actives l'utilise. **La branche `nightly/security-phase2` part d'un état antérieur** (`1c109ed7`) : il faut la remettre à jour sur l'état final avant de la déployer, sinon sa metadata ferait perdre le check `feed_posts.photo_file_id` et la metadata du catalogue d'aliments `rcoach` (fusion sans conflit constatée le 18/12/2026).
  - [ ] Ré-authentification récente exigée par `account-delete` ; `delete_my_account` retiré du rôle `user` en phase 2.
  - [x] « Restaurer » un client archivé ne rouvre plus son profil au coach (SPEC-COACH-002).
  - [x] Liens `mailto:` du bilan de la semaine et de « Qui a besoin de vous » : adresse encodée.
  - [ ] Archive d'export RGPD supprimée du cache Android à la déconnexion (`CacheFilePlugin.java`).
  - [ ] `foods` : les aliments personnels (`source = user`) ne sont plus lisibles par tous les comptes (préexistant, à cadrer avec la recherche « communauté »).
  - [ ] Contrôles de données par migration dédiée (amitiés `accepted` créées par le demandeur, exercices publics avec `created_by`, fiches Open Food Facts orphelines), jamais par SQL manuel.
