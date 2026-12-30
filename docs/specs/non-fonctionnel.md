# Exigences non fonctionnelles

Constat sur la base `a308d29` (17/12/2026), mis à jour sur `chore/nightly-qol-2026-12-18` (`8723daa6`) le 18/12/2026. Conventions : voir [README.md](README.md).

**Contexte technique**

- **Application web** : SPA Vite + React (TanStack Router), PWA (`vite-plugin-pwa`, service worker network-first pour GraphQL, `vite.config.ts`).
- **Hébergement** :
  - site prérendu sur Cloudflare Pages (`npm run build:pages`) ;
  - backend Nhost (Hasura, Postgres, Auth, Storage, Functions Node 22).
- **Applications natives** : Android via Capacitor 8, Wear OS natif (Kotlin).
- **CI** : `.github/workflows/ci.yml` lance `typecheck`, `lint` (bloquant, zéro erreur) et `npm test`, puis compile le web (`vite build`, sans prérendu) et le shell Android embarqué (`vite build --mode android` + `scripts/verify-android-shell-dist.mjs`). Les tests e2e, le prérendu et les builds Gradle ne tournent pas en CI.

## 1. Performance

### SPEC-PERF-001 — Core Web Vitals des pages publiques

- **Priorité** : P1 | **Statut** : à faire (aucune mesure automatisée)
- **Critères d'acceptation** :
  - [ ] Seuils au 75e percentile sur mobile (profil Lighthouse « Moto G Power », réseau 4G lent) :
    - LCP ≤ 2,5 s ;
    - INP ≤ 200 ms ;
    - CLS ≤ 0,1.
    
    Pages concernées : `/`, `/tarifs`, `/fonctionnalites`, `/pour-les-coachs`, `/exercices/*`, `/blog/*`.
  - [ ] Lighthouse CI (`@lhci/cli`) sur le build prérendu, avec un score Performance ≥ 90 et SEO = 100. La CI échoue si un seuil est franchi.
  - [ ] Les images marketing sont en AVIF ou WebP, avec `width`/`height` explicites. L'image LCP est chargée avec `fetchpriority="high"`.

### SPEC-PERF-002 — Budget de bundle

- **Priorité** : P1 | **Statut** : partiel — découpage des routes à la demande avec préchargement au survol (`autoCodeSplitting`, `vite.config.ts`, e2e `e2e/public/route-splitting-nav.spec.ts`), police Hanken Grotesk auto-hébergée (e2e `e2e/public/self-hosted-font.spec.ts`), moteur PDF exclu du précache PWA (`globIgnores`), corps MDX du blog chargé à la demande, silhouette musculaire chargée à la demande, shell Android sans l'arbre de routes web (`scripts/verify-android-shell-dist.mjs`). Budget gzip mesuré en CI (job `build`) par `scripts/check-bundle-budget.mjs` contre `bundle-budgets.json` (plafonds = mesure du 18/12/2026 + 10 %). Mesure du 18/12/2026 : web entrée 169,0 Ko, JS initial (entrée + modulepreload) 342,0 Ko, CSS 38,6 Ko, total JS 1 923,9 Ko ; shell Android entrée 133,9 Ko, JS initial 268,0 Ko, total JS 1 736,7 Ko ; plus gros chunk `session-pdf` 447,4 Ko (chargé à la demande). Le plafond « initial ≤ 150 Ko / 250 Ko » n'est pas atteint.
- **Critères d'acceptation** :
  - [ ] JavaScript initial des pages marketing ≤ 150 Ko gzip. Coquille `/app` ≤ 250 Ko gzip.
  - [ ] Les modules lourds sont chargés à la demande, hors du chemin initial :
    - Recharts ;
    - Tesseract (OCR) ;
    - ML Kit / scanner ;
    - génération PDF (`session-pdf.tsx`) ;
    - Dexie, pour les pages marketing.
  - [x] `size-limit` (ou un script équivalent sur `dist/assets`) tourne en CI et fait échouer une PR qui dépasse le budget — **fait** avec une marge de 10 % au-dessus de la mesure courante (`npm run check:bundle -- web|android`, relèvement explicite par `--update`), et non 5 %.

### SPEC-PERF-003 — Réactivité de l'application

- **Priorité** : P1 | **Statut** : partiel
- **Critères d'acceptation** :
  - [ ] Séance active : valider une série met à jour l'interface en moins de 100 ms (optimiste, Zustand). Le minuteur de repos dérive de moins de 1 s sur 5 minutes, y compris avec l'écran verrouillé.
  - [ ] Démarrage à froid de l'application Android jusqu'à l'accueil interactif : ≤ 3 s sur un appareil de milieu de gamme (Android 12, 4 Go de RAM).
  - [ ] Tableau de bord coach et liste de clients : ≤ 2 s pour 100 clients. Aucune requête N+1 : une seule requête GraphQL agrégée par écran, vérifiée dans les tests des hooks.
  - [ ] Recherche d'aliments : premiers résultats locaux (récents et favoris) en moins de 100 ms, résultats Open Food Facts en moins de 1,5 s (p75).

## 2. Disponibilité et déploiement

### SPEC-DISP-001 — Objectif de disponibilité

- **Priorité** : P2 | **Statut** : partiel — sonde GitHub Actions quatre fois par heure sur `/`, `/legal/privacy`, l'authentification, GraphQL et les fonctions, alerte par e-mail (`.github/workflows/uptime.yml`, `scripts/check-uptime.mjs`, test `src/lib/ci/check-uptime.test.ts`). Pannes et déploiements Nhost ratés : réveil de Claude (`workers/nhost-watch`, `scripts/watch-nhost-deploy.mjs`, test `src/lib/ci/nhost-watch.test.ts`, [reparation-nhost.md](../reparation-nhost.md)), à mettre en service. Restent : fréquence de 5 minutes et calcul du taux mensuel (sonde externe), page de statut. Limites : [exploitation.md](../exploitation.md#surveillance).
- **Critères d'acceptation** :
  - [ ] Objectif de 99,5 % par mois pour l'API (Hasura) et le site, mesuré par une sonde externe toutes les 5 minutes sur `/`, `/legal/privacy` et le endpoint GraphQL. Toute indisponibilité déclenche une alerte.
  - [ ] Page ou section « statut » communiquée au support (`support@rcoach.fr`).

### SPEC-DISP-002 — Migrations sans rupture

- **Priorité** : P0 | **Statut** : partiel (règles `.cursor/rules/22-rcoach-hasura-migrations-metadata.mdc` et `23-rcoach-nhost-no-manual-sql.mdc`)
- **Critères d'acceptation** :
  - [ ] Toute migration est additive : colonnes nullables ou avec valeur par défaut, nouvelles tables. Une suppression ou un renommage se fait en deux releases (expand / contract), car des applications Android anciennes restent en circulation.
  - [ ] Chaque migration a un `down.sql` testé.
  - [ ] L'application Android en version N-2 reste fonctionnelle avec le schéma courant. Le contrôle est fait en vérifiant les opérations GraphQL de la version N-2 avec `npm run verify:graphql`.

### SPEC-DISP-003 — Pipeline CI complet

- **Priorité** : P1 | **Statut** : partiel — `.github/workflows/ci.yml` : jobs `verify` (typecheck, lint, Vitest), `build` (web + shell Android + budget de bundle), `secrets` (gitleaks), `android` (APK debug téléphone et montre, tests JVM Wear, cohérence des versions). Restent : prérendu, e2e Playwright, durée Cloudflare Pages.
- **Critères d'acceptation** :
  - [ ] La CI exécute :
    - `npm run lint` (**fait**, bloquant) ;
    - `npm run build:web` (prérendu compris) — seul `vite build` tourne, sans prérendu ni sitemap ;
    - les e2e Playwright sur les parcours critiques ;
    - `./gradlew :app:assembleDebug :wear:assembleDebug` (**fait**, job `android`, avec `:wear:testDebugUnitTest`).
  - [x] (**fait** — `npm run check:android-versions`, `scripts/lib/android-versions.mjs`, tests `src/lib/ci/android-versions.test.ts` ; vérifie aussi le même applicationId, l'absence de numéros codés en dur et le non-chevauchement des plages) Une étape vérifie que le `versionCode` Wear vaut `appVersionCode + 1000000` et que les `versionName` du téléphone et de la montre sont identiques (`android/variables.gradle`).
  - [ ] Le build Cloudflare Pages tient dans la limite de temps de build (cf. commit `a308d29`). Sa durée est suivie.

## 3. Hors ligne

### SPEC-OFF-001 — Garanties de la file de synchronisation

- **Priorité** : P0 | **Statut** : fait pour les séances et la nutrition — `src/lib/graphql/sync-queue.ts`, `usePendingWorkoutSync`, `useNutritionSync`
- **Critères d'acceptation** :
  - [ ] Aucune perte : une mutation mise en file est conservée (Dexie) jusqu'à son acquittement par le serveur, y compris si l'application est tuée ou l'appareil redémarré.
  - [ ] Idempotence : un rejeu ne crée pas de doublon (`client_id`). Test unitaire existant à maintenir.
  - [ ] Après 5 échecs, l'élément passe dans l'écran de récupération (réessayer, exporter, supprimer). Il n'est jamais supprimé en silence. Nutrition : une modification refusée par le serveur est conservée et signalée (`src/lib/graphql/nutrition-sync-queue.ts`, `NutritionSyncFailedBanner.tsx`, test `nutrition-sync-queue-failure.test.ts`).
  - [ ] Une déconnexion avec des éléments en attente avertit l'utilisateur avant d'effacer la base locale. **Fait pour la nutrition** (`src/lib/nutrition/sign-out-pending-nutrition.ts`, e2e `e2e/nutrition/nutrition-sync-safety.spec.ts`) ; à vérifier pour les séances.
  - [x] Les bandeaux « en attente d'envoi » se mettent à jour en direct (`liveQuery` Dexie au lieu d'un scan toutes les 5 s, e2e `e2e/athlete/pending-sync-live.spec.ts`).
  - Extension fonctionnelle : SPEC-ATH-014.

## 4. Observabilité

### SPEC-OBS-001 — Suivi des erreurs

- **Priorité** : P1 | **Statut** : partiel — erreurs non gérées de la SPA et du shell Android collectées sans service tiers (`src/lib/monitoring/`, fonction `client-error`, table `client_errors` en accès admin, carte « Erreurs de l'app » de l'admin, e2e `e2e/public/client-errors.spec.ts` et `e2e/admin/client-errors.spec.ts`). Aucun identifiant utilisateur, même pseudonymisé ; purge à 30 jours. Restent : plantages natifs (Android vitals) et erreurs des fonctions (journaux Nhost).
- **Critères d'acceptation** :
  - [ ] Les erreurs non gérées de la SPA, de l'application Android (crash natif) et des fonctions sont collectées par un outil hébergé dans l'UE, ou auto-hébergé. Il est ajouté au registre des sous-traitants (SPEC-RGPD-007).
  - [ ] Avant l'envoi, sont retirés : email, jetons, corps des requêtes GraphQL, contenu soumis à l'IA. Seul un identifiant utilisateur pseudonymisé est conservé (test unitaire sur la fonction de nettoyage).
  - [ ] Les crashs Play Console (Android vitals) sont suivis à chaque release. Objectifs : taux de crash < 1,09 % et ANR < 0,47 % (seuils Google).

### SPEC-OBS-002 — Journaux structurés des fonctions

- **Priorité** : P2 | **Statut** : à faire
- **Critères d'acceptation** :
  - [ ] Un helper unique `functions/_shared/log.ts` écrit du JSON avec : fonction, `request_id`, durée, statut, code d'erreur. Aucune donnée personnelle (cf. SPEC-SEC-004).
  - [ ] Suivi du coût et de la latence de l'IA : `session_imports` stocke déjà les tokens et la latence. Une alerte se déclenche si le taux d'erreur Anthropic dépasse 10 % sur une heure.

### SPEC-OBS-003 — Mesure d'usage respectueuse de la vie privée

- **Priorité** : P2 | **Statut** : partiel (`src/lib/analytics/track-event.ts` émet des événements locaux sans destinataire)
- **Critères d'acceptation** :
  - [ ] Si une mesure d'audience est branchée, elle est exemptée de consentement au sens de la CNIL (sans cookie tiers, sans recoupement, sans transfert hors UE). Sinon, un bandeau de consentement est ajouté. ⚖️
  - [ ] La liste des événements est documentée. Aucun événement ne contient de donnée de santé.

## 5. Sauvegardes et reprise

### SPEC-BKP-001 — Sauvegardes de la base

- **Priorité** : P0 | **Statut** : partiel — plan Pro : sauvegarde quotidienne, 7 jours, PITR en option payante ; procédures de restauration et d'essai dans [exploitation.md](../exploitation.md#sauvegardes-de-la-base). Restent, hors dépôt : contrôle de la rétention effective, copie externe chiffrée, premier essai de restauration daté.
- **Critères d'acceptation** :
  - [ ] Sauvegardes quotidiennes de Postgres, conservées au moins 7 jours, avec restauration à un instant donné (PITR) si le plan le permet. Le plan Nhost et la rétention effective sont documentés.
  - [ ] Une copie hebdomadaire chiffrée est stockée hors de Nhost (bucket UE), conservée 30 jours, dans la limite de la durée de conservation annoncée (SPEC-RGPD-006).
  - [ ] Test de restauration trimestriel sur un projet Nhost de préproduction. Le compte rendu est daté (durée mesurée, RTO ≤ 4 h, RPO ≤ 24 h).
  - [ ] Un compte supprimé reste présent dans les sauvegardes jusqu'à leur expiration. La politique de confidentialité le mentionne.

### SPEC-BKP-002 — Stockage de fichiers

- **Priorité** : P2 | **Statut** : partiel — documenté : les fichiers ne sont **pas** dans les sauvegardes Nhost ([exploitation.md](../exploitation.md#sauvegardes-de-la-base)). Reste : une copie des avatars et des photos.
- **Critères d'acceptation** :
  - [ ] La politique de sauvegarde des buckets (`avatars`, `feed-photos`, `exercise-illustrations`, `exercise-demos`, `catalog-media`) est documentée. Les médias du catalogue sont reconstructibles à partir du dépôt ou d'une source.

## 6. Sécurité (complément)

Exigences principales : [conformite-stores-et-accessibilite.md §7](conformite-stores-et-accessibilite.md#7-sécurité-owasp-masvs-l1).

### SPEC-NFSEC-001 — Gestion des secrets

- **Priorité** : P0 | **Statut** : partiel
- **Critères d'acceptation** :
  - [ ] Aucun secret dans le dépôt. `.env.android` (versionné) ne contient que des valeurs publiques. Un scan de secrets (gitleaks) tourne en CI — **fait** : job `secrets` (`gitleaks/gitleaks-action` épinglée par SHA, gitleaks 8.30.1, `.gitleaks.toml` = règles par défaut + faux positifs connus). Contrôle manuel du 18/12/2026 sur l'historique complet (motifs Stripe, Anthropic, AWS, Google, GitHub, clés privées, JWT, secrets admin) : aucun secret trouvé ; `.env.android` ne contient que des valeurs publiques.
  - [ ] Une procédure de rotation documentée existe pour : secret admin Nhost, clés Stripe et secret webhook, clé Anthropic, clé Resend, compte de service Play, secret JWT.
  - [ ] Le secret admin Hasura n'est utilisé que côté serveur (`functions/_exercise/hasura.ts`) et n'est jamais préfixé `VITE_`. Test : un grep sur `dist/` après le build ne trouve pas sa valeur.

### SPEC-NFSEC-002 — Revue de sécurité périodique

- **Priorité** : P1 | **Statut** : partiel — dépendances mises à jour chaque semaine (`.github/dependabot.yml`) ; `npm audit` du 28/12/2026 : 74 → 6 alertes, toutes modérées et limitées aux outils de build. Reste : la revue trimestrielle datée.
- **Critères d'acceptation** :
  - [ ] Revue trimestrielle :
    - permissions Hasura (rôle `public` et accès des amis) ;
    - fonctions sans authentification (`open-food-facts`, `auth-access-token`) ;
    - dépendances (`npm audit`).
    
    Le compte rendu est daté dans `docs/`.
  - [ ] Tout nouveau rôle ou nouvelle permission `public` est accompagné d'un test dans `src/lib/permissions`.

## 7. Internationalisation

### SPEC-I18N-001 — Français par défaut, préparation à l'i18n

- **Priorité** : P2 | **Statut** : partiel. L'interface est en français, codé en dur, sans bibliothèque i18n. Seuls les emails d'authentification existent en français et en anglais (`nhost/emails/`).
- **Critères d'acceptation** :
  - [ ] Formats de nombres, dates et unités via `Intl` (déjà en partie : `profiles.unit_system`). Aucun format de date construit à la main.
  - [ ] Avant toute ouverture à d'autres pays :
    - extraction des chaînes (i18next ou Lingui) ;
    - `lang` correct sur `<html>` et `hreflang` sur les pages publiques ;
    - documents légaux traduits et validés ⚖️.
  - [ ] Unités impériales (lb, in) gérées partout où le poids ou les mesures sont saisis ou affichés. Tests unitaires de conversion.

## 8. SEO et GEO (pages publiques)

Ajouté le 18/12/2026 : ces exigences n'existaient pas dans le premier constat. Les pages publiques sont servies prérendues par Cloudflare Pages (`npm run build:pages`).

### SPEC-SEO-001 — Prérendu vérifié et balises uniques

- **Priorité** : P1 | **Statut** : fait — `scripts/prerender-public-routes.mjs`, `scripts/lib/public-routes.mjs`, `public/_redirects`
- **Critères d'acceptation** :
  - [x] Le prérendu échoue si une page publique n'a pas de H1 ou si son canonical ne pointe pas sur elle-même ; un seul `<title>` et un seul H1 par page (blog compris).
  - [x] Pages prérendues servies sans redirection 308 vers le slash final ; anciennes URL légales et `/suppression-compte` en 301 serveur (`public/_redirects`).
  - [x] Pages `/share/*` en `noindex` (`PageMeta noIndex`) avec une image OG décrite par défaut (`src/lib/seo/share-meta.ts`).
  - [x] Sitemap avec `lastmod` des pages statiques (`scripts/generate-sitemap.mjs`, `scripts/lib/static-lastmod.mjs`).

### SPEC-SEO-002 — Contenus citables (données structurées, llms.txt)

- **Priorité** : P1 | **Statut** : fait — `src/lib/seo/json-ld.ts`, `src/lib/seo/serialize-json-ld.ts`, `scripts/generate-sitemap.mjs`
- **Critères d'acceptation** :
  - [x] JSON-LD échappé et conforme : `BlogPosting` (dates d'article), `FAQPage` et `BreadcrumbList` (aide), fiches exercices, calculateurs en `WebApplication` gratuite (`CalculatorToolPage.tsx`), `SoftwareApplication` en français.
  - [x] `llms.txt` (prix, section coach, centres d'aide) et `llms-full.txt` générés au build, avec les tableaux des articles en Markdown et la méthode des calculateurs.
  - [x] Contenus de la nuit : 10 articles de blog dont 3 pour les coachs (`src/content/blog/`), 10 guides athlète et 14 guides coach (`src/content/help/`), section « Comment est-ce calculé ? » des calculateurs (`src/routes/_marketing/outils/`).
  - [x] FAQ des articles affichée en bas de page (`src/components/marketing/BlogFaq.tsx`, source unique `meta.faq`) : le JSON-LD `FAQPage` n'est émis qu'avec la FAQ visible.

### SPEC-SEO-003 — Catalogue public d'exercices complet

- **Priorité** : P2 | **Statut** : fait — `src/routes/_marketing/exercices/`, `src/components/marketing/ExerciseCatalogHub.tsx`, `src/hooks/usePublicExerciseCatalogHub.ts`, `src/lib/seo/exercise-slugs.ts`, `src/lib/seo/exercise-seo.ts`
- **Critères d'acceptation** :
  - [x] Hub paginé et pages de groupe musculaire au-delà de 100 fiches (e2e `e2e/public/exercise-catalog-pagination.spec.ts`).
  - [x] Slugs uniques par groupe musculaire ; canonical des homonymes vers la fiche principale.
  - [x] Fiches citables : description, JSON-LD, maillage interne.

### SPEC-SEO-004 — Robots d'indexation IA autorisés

- **Priorité** : P1 | **Statut** : à faire (réglage hors dépôt)
- **Description** : `public/robots.txt` autorise tous les robots (`User-agent: *`), mais le réglage Cloudflare « Block AI bots » / AI Crawl Control renvoie 403 à PerplexityBot, GPTBot, ClaudeBot et CCBot (constat de `docs/deploiement-securite-2026-12.md`).
- **Critères d'acceptation** :
  - [ ] Au moins PerplexityBot (indexation, pas entraînement) est autorisé dans le tableau de bord Cloudflare. La décision pour les robots d'entraînement est documentée.
  - [ ] Contrôle : `curl -sI -A "PerplexityBot" https://rcoach.fr/` ne renvoie pas 403.
