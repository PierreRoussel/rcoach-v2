# Conformité stores, accessibilité, juridique et sécurité

Constat sur la base `a308d29` (17/12/2026). Ces exigences complètent la checklist opérationnelle [`docs/play-store-compliance.md`](../play-store-compliance.md).

**Contexte technique**

- Package : `com.rcoach.app`.
- SDK : `minSdk 26`, `targetSdk 36` (`android/variables.gradle`).
- Version : 1.2.9 (code 12).
- Module Wear : `android/wear`, `wearMinSdk 30`, `standalone=false`.

## 1. Google Play — santé et Health Connect

**État constaté**

- Permissions Health Connect déclarées : `READ_EXERCISE`, `WRITE_EXERCISE`, `READ_HEART_RATE` (`android/app/src/main/AndroidManifest.xml`).
- L'application écrit des sessions d'exercice et lit la fréquence cardiaque (`packages/capacitor-health-connect`, `src/lib/health/`).
- Activité de justification `HealthConnectPermissionsRationaleActivity` et alias `ViewPermissionUsageActivity` présents.
- La justification ouvre seulement l'URL de la politique de confidentialité.

### SPEC-STORE-001 — Déclaration Health Connect cohérente avec l'usage réel

- **Priorité** : P0 | **Statut** : partiel — `docs/play-store-compliance.md`
- **Description** : chaque permission Health Connect déclarée est utilisée par une fonctionnalité visible et justifiée dans la déclaration Play Console (*Contenu de l'application → Santé*). Aucune permission n'est demandée « au cas où ».
- **Critères d'acceptation** :
  - [ ] Le tableau permission → fonctionnalité → écran est tenu dans `docs/play-store-compliance.md`. Exemple : `READ_HEART_RATE` → FC de la séance → récapitulatif de séance et fiche client coach.
  - [ ] `READ_EXERCISE` n'est déclarée que si une fonctionnalité lit des séances externes. Si aucun appel `readRecords(ExerciseSession)` n'est trouvé, la permission est retirée. Une vérification grep doit faire partie de la checklist de release.
  - [ ] La permission est demandée au moment de l'usage (Profil → Santé Connect → Connecter), jamais au démarrage de l'application.
  - [ ] Le refus de permission laisse l'application pleinement fonctionnelle, sans FC. Test manuel documenté dans `docs/wear-os-testing.md` ou équivalent.

### SPEC-STORE-002 — Écran de justification Health Connect in-app

- **Priorité** : P1 | **Statut** : partiel — `HealthConnectPermissionsRationaleActivity.kt`
- **Description** : l'intent `ACTION_SHOW_PERMISSIONS_RATIONALE` affiche un écran natif ou web de l'application. Cet écran explique :
  - les données lues et écrites ;
  - leur finalité ;
  - qui y a accès (coach, partage) ;
  - la durée de conservation ;
  - la manière de révoquer la permission.
  
  La politique de confidentialité générale ne suffit pas.
- **Critères d'acceptation** :
  - [ ] Route dédiée `/legal/health-connect` (ou section ancrée de la politique) qui répond 200 et est prérendue.
  - [ ] Elle est ouverte depuis l'activité de justification et depuis le bouton « Connecter » de `HealthConnectProfileCard`.
  - [ ] Le contenu est cohérent avec SPEC-RGPD-009 (visibilité de la FC par le coach).

### SPEC-STORE-003 — Conformité à la politique « Health apps » de Google Play

- **Priorité** : P0 | **Statut** : partiel
- **Critères d'acceptation** :
  - [ ] Le formulaire *Health apps declaration* est rempli dans Play Console : catégories « Fitness », « Nutrition », « Suivi de poids ».
  - [ ] Aucune allégation médicale dans la fiche store ni dans l'application (cf. SPEC-LEGAL-004).
  - [ ] Les données Health Connect ne sont ni utilisées pour la publicité ni vendues. Cet engagement figure dans la politique de confidentialité (exigence *Limited Use* de Health Connect).
  - [ ] Les données Health Connect ne sont transmises à aucun tiers non nécessaire. Point à trancher : les agents MCP (`src/lib/agent/scopes.ts`) peuvent-ils lire la FC ? Si oui, ce transfert à un tiers choisi par l'utilisateur doit être déclaré et conforme à *Limited Use*. ⚖️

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

- **Priorité** : P0 | **Statut** : partiel — in-app OK (`src/components/profile/AccountLegalSupportSection.tsx`). Le web renvoie à `/help`, qui exige d'être connecté et d'aller dans l'application.
- **Description** : Google Play exige une URL publique où un utilisateur peut demander la suppression de son compte **sans réinstaller l'application**.
- **Critères d'acceptation** :
  - [ ] Une route publique `/suppression-compte` (prérendue) explique la procédure et propose deux voies :
    - se connecter sur le web pour supprimer immédiatement ;
    - envoyer une demande par formulaire ou email au support, traitée sous 30 jours.
  - [ ] La page liste les données supprimées et celles conservées (facturation), avec leur durée.
  - [ ] L'URL est renseignée dans Play Console (champ *Suppression de compte*) et dans `docs/play-store-compliance.md`.
  - [ ] Test e2e : la page répond 200, contient un H1, et le lien de connexion mène à l'écran de suppression après authentification.

### SPEC-STORE-006 — Abonnements conformes à la politique Play Billing

- **Priorité** : P0 | **Statut** : partiel — `functions/play-verify-purchase`, `functions/_billing/google-play.ts`
- **Description** : sur Android, l'achat Premium passe uniquement par Google Play Billing. L'état de l'abonnement reste synchronisé avec Google : renouvellement, annulation, remboursement, suspension, période de grâce.
- **Critères d'acceptation** :
  - [ ] Aucun lien ni bouton vers le paiement Stripe n'apparaît dans l'application Android (`Capacitor.isNativePlatform()`). Test unitaire sur le composant de choix de paiement.
  - [ ] Les Real-time Developer Notifications (Pub/Sub) sont reçues par une fonction qui appelle `apply_billing_subscription` pour gérer `SUBSCRIPTION_CANCELED`, `EXPIRED`, `REVOKED`, `ON_HOLD`, `IN_GRACE_PERIOD` et `RECOVERED`. Elles sont **absentes** aujourd'hui : un remboursement ou un impayé laisse Premium actif jusqu'à `current_period_end`, voire au-delà.
  - [ ] L'écran d'offre affiche, avant l'achat : le prix TTC, la périodicité, la durée de l'essai, la date du premier prélèvement, le renouvellement automatique et la manière d'annuler.
  - [ ] Profil → Abonnement propose un lien profond vers la gestion de l'abonnement Play (`https://play.google.com/store/account/subscriptions?sku=…&package=com.rcoach.app`).
  - [ ] Test unitaire du handler RTDN sur chaque type de notification.

### SPEC-STORE-007 — Essai gratuit cohérent

- **Priorité** : P1 | **Statut** : partiel — l'essai géré par l'application dure 7 jours (`start_my_premium_trial`, migration `1744200000000_billing_hardening`). `subscribeOfferTrialDays` vaut 14 jours (`src/lib/subscription/plans.ts`).
- **Critères d'acceptation** :
  - [ ] Une seule durée d'essai est affichée pour un même parcours, et elle correspond à celle configurée chez Stripe ou dans l'offre Play.
  - [ ] Test unitaire : le texte affiché est dérivé de la même constante que la configuration de l'offre.

## 3. Wear OS

### SPEC-WEAR-001 — Qualité d'application Wear OS

- **Priorité** : P1 | **Statut** : partiel — `android/wear`, `docs/wear-os-testing.md`
- **Description** : respecter les *Wear OS app quality guidelines*.
- **Critères d'acceptation** :
  - [ ] Pas de demande de permission capteur côté montre (la FC est affichée depuis le téléphone). Si la montre lit un jour la FC elle-même, les permissions `BODY_SENSORS` / `health.READ_HEART_RATE` sont demandées et déclarées.
  - [ ] Mode ambiant (*always-on*) pendant une séance active : écran sombre, pas d'animation, mise à jour au plus une fois par minute.
  - [ ] Toutes les cibles tactiles mesurent au moins 48 dp. Les textes restent lisibles sur un écran rond de 1,2" (Pixel Watch). Captures dans la fiche store.
  - [ ] Montre non appairée, ou application téléphone absente : écran d'explication (`standalone=false`). La montre ne plante jamais.
  - [ ] `versionCode` Wear = `appVersionCode + 1000000`, vérifié par la CI (cf. SPEC-DISP-003).

## 4. Accessibilité

**Cadre**

- **WCAG 2.1 AA** (référentiel technique de l'EN 301 549).
- **RGAA 4.1** : déclaration obligatoire seulement pour les acteurs publics et les entreprises de plus de 250 M€ de CA. Pour RCoach, c'est une bonne pratique.
- **European Accessibility Act** (directive 2019/882, transposée en France, applicable depuis le 28/06/2025) : il couvre les **services de commerce électronique**. La vente d'un abonnement en ligne en relève. **Les micro-entreprises (< 10 salariés et ≤ 2 M€ de CA ou de bilan) qui fournissent des services sont exemptées.** ⚖️ Il faut vérifier la situation de RCoach : l'exemption tombe en cas de croissance. L'exigence est donc gardée en P1 par anticipation.

**État constaté**

- `prefers-reduced-motion` est géré dans 11 fichiers.
- Aucun outil d'audit automatique : `axe-core` est absent des dépendances.
- Aucune déclaration d'accessibilité.

### SPEC-A11Y-001 — Audit automatisé dans les tests e2e

- **Priorité** : P1 | **Statut** : à faire
- **Critères d'acceptation** :
  - [ ] `@axe-core/playwright` est exécuté sur les parcours e2e critiques : inscription, connexion, accueil athlète, séance active, ajout d'aliment, paiement, suppression de compte, tableau de bord coach, fiche client.
  - [ ] Zéro violation `serious` ou `critical` (règles `wcag2a`, `wcag2aa`, `wcag21aa`). Une violation fait échouer le test.

### SPEC-A11Y-002 — Critères WCAG 2.1 AA prioritaires

- **Priorité** : P1 | **Statut** : partiel
- **Critères d'acceptation** :
  - [ ] Contrastes : texte normal ≥ 4,5:1, grand texte et composants d'interface ≥ 3:1, dans les deux thèmes (Obsidienne et Crème, `src/design-system/themes/`). Test unitaire sur les paires de tokens.
  - [ ] Tous les boutons composés uniquement d'une icône ont un `aria-label` en français. Une règle ESLint `jsx-a11y` est activée en erreur.
  - [ ] Cibles tactiles ≥ 44×44 px dans l'espace athlète (WCAG 2.5.5 AAA, retenu comme règle maison mobile). Les steppers de séance active sont inclus.
  - [ ] Navigation clavier complète dans l'espace coach : focus visible, ordre logique, dialogues qui piègent le focus puis le restituent (shadcn/Radix).
  - [ ] Les graphiques Recharts (stats, insights coach) ont une alternative textuelle : résumé ou tableau.
  - [ ] Le minuteur de repos annonce la fin de repos par `aria-live`, en plus du son et de la vibration.
  - [ ] Aucune information ne repose uniquement sur la couleur. Exemples : niveau de risque client, statut de facturation payé ou en retard.

### SPEC-A11Y-003 — Déclaration d'accessibilité

- **Priorité** : P2 | **Statut** : à faire
- **Critères d'acceptation** :
  - [ ] Une page `/legal/accessibilite` présente l'état de conformité (non, partiellement ou totalement conforme), les dérogations, un contact pour signaler un défaut et les voies de recours. Lien dans le pied de page.

## 5. Mentions légales, CGU, CGV

**État constaté**

- `src/content/legal/{mentions,terms,cgv,privacy}.ts` et `src/lib/legal/config.ts`.
- Une seule date de mise à jour pour tous les documents : `LEGAL_LAST_UPDATED = '16 décembre 2026'`.

### SPEC-LEGAL-001 — Mentions légales complètes (LCEN art. 6)

- **Priorité** : P0 | **Statut** : partiel — `src/content/legal/mentions.ts`
- **Critères d'acceptation** :
  - [ ] Nom et prénom de l'entrepreneur individuel. Aujourd'hui seul « RCoach » apparaît, alors qu'un EI doit afficher son identité. ⚖️
  - [ ] Directeur de la publication nommé.
  - [ ] Hébergeurs avec raison sociale, adresse et téléphone : Nhost, Cloudflare.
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
  - [ ] **Médiateur de la consommation** désigné, avec nom, site et coordonnées (C. conso. L612-1). Il est **absent** aujourd'hui. ⚖️
  - [ ] Résiliation « en trois clics » (C. conso. L215-1-1, en vigueur depuis juin 2023) : un bouton « Résilier mon abonnement » accessible sur le web pour les abonnements Stripe. Aujourd'hui il faut passer par le portail Stripe, ce qui est acceptable si ce bouton y mène directement. ⚖️
  - [ ] Clause de droit applicable et de juridiction compétente, dans les CGU comme dans les CGV.

### SPEC-LEGAL-003 — Versionnage des documents légaux

- **Priorité** : P2 | **Statut** : partiel
- **Critères d'acceptation** :
  - [ ] Une date de mise à jour par document. L'historique des versions est consultable : archive des versions précédentes, ou lien vers l'historique git publié.
  - [ ] Lié à SPEC-RGPD-003 (réacceptation).

### SPEC-LEGAL-004 — Allégations santé et nutrition

- **Priorité** : P1 | **Statut** : partiel — avertissement santé dans `src/content/legal/terms.ts`
- **Description** : le règlement (CE) 1924/2006 encadre les allégations nutritionnelles et de santé. Le Code de la santé publique interdit l'exercice illégal de la médecine et de la diététique. Les calculs de RCoach sont des estimations ; ils ne constituent ni un diagnostic ni une prescription. Calculs concernés :
  - TDEE de Mifflin-St Jeor (`src/lib/nutrition/tdee.ts`) ;
  - taux de masse grasse (`src/lib/measurements/body-fat.ts`) ;
  - suggestions caloriques (`src/lib/goals/weight-goal.ts`) ;
  - estimation de repas par IA.
- **Critères d'acceptation** :
  - [ ] Une mention « estimation, ne remplace pas l'avis d'un professionnel de santé » apparaît à côté de chaque estimation chiffrée : objectif calorique, masse grasse, estimation IA d'un repas, projection de poids.
  - [ ] Des garde-fous bornent les objectifs :
    - apport calorique suggéré jamais inférieur à 1200 kcal (femme) ou 1500 kcal (homme) ;
    - perte de poids cible au plus 1 % du poids par semaine.
    
    Tests unitaires sur `tdee.ts` et `weight-goal.ts`.
  - [ ] Aucun texte marketing (`src/content/marketing/**`, fiche Play) n'utilise les termes « soigner », « guérir », « traiter », « médical », ni de promesse de perte de poids chiffrée. Un test unitaire parcourt le contenu marketing à la recherche de ces termes.
  - [ ] IMC ou poids cible en zone d'insuffisance pondérale (IMC < 18,5) : l'objectif est refusé ou un avertissement est affiché, avec un renvoi vers un professionnel.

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

- `android:allowBackup="true"`.
- Session Nhost recopiée dans Capacitor Preferences (SharedPreferences, non chiffré) : `src/lib/auth/native-session-storage.ts`.
- Pas de CSP (`public/_headers` ne contient que `X-Frame-Options`, `nosniff` et `Referrer-Policy`).
- CORS des fonctions : il renvoie l'`Origin` de la requête quelle qu'elle soit (`functions/_shared/cors.ts`).
- `functions/open-food-facts` n'exige pas d'authentification.

### SPEC-SEC-001 — Stockage sécurisé du jeton de session (MASVS-STORAGE-1)

- **Priorité** : P0 | **Statut** : à faire
- **Critères d'acceptation** :
  - [ ] Le refresh token est stocké dans un stockage chiffré adossé au Keystore Android (EncryptedSharedPreferences, ou un plugin de stockage sécurisé). Il n'est plus en clair dans Preferences.
  - [ ] `android:allowBackup="false"`, ou des règles `dataExtractionRules` / `fullBackupContent` qui excluent les préférences d'authentification et la base Dexie.
  - [ ] La migration lit l'ancien emplacement une fois, réécrit dans le stockage sécurisé, puis efface l'ancien. L'utilisateur n'est pas déconnecté. Test unitaire dans `native-session-storage.test.ts`.

### SPEC-SEC-002 — En-têtes de sécurité web

- **Priorité** : P1 | **Statut** : partiel — `public/_headers`
- **Critères d'acceptation** :
  - [ ] `Content-Security-Policy` avec liste explicite :
    - `script-src 'self'` ;
    - `connect-src` limité à Nhost, Stripe, Open Food Facts et aux domaines des fonctions ;
    - `img-src` incluant le stockage Nhost ;
    - `frame-ancestors 'none'`.
    
    Déploiement d'abord en `Report-Only`, sur une préprod Cloudflare.
  - [ ] `Strict-Transport-Security: max-age=31536000; includeSubDomains`.
  - [ ] `Permissions-Policy` : `camera=(self)`, pas de géolocalisation ni de microphone.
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
