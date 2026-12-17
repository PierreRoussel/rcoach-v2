# Exigences non fonctionnelles

Constat sur la base `a308d29` (17/12/2026). Conventions : voir [README.md](README.md).

**Contexte technique**

- **Application web** : SPA Vite + React (TanStack Router), PWA (`vite-plugin-pwa`, service worker network-first pour GraphQL, `vite.config.ts`).
- **Hébergement** :
  - site prérendu sur Cloudflare Pages (`npm run build:pages`) ;
  - backend Nhost (Hasura, Postgres, Auth, Storage, Functions Node 22).
- **Applications natives** : Android via Capacitor 8, Wear OS natif (Kotlin).
- **CI** : `.github/workflows/ci.yml` lance uniquement `npm ci`, `typecheck` et `npm test`. Les tests e2e, le lint, le build web et les builds Android ne tournent pas en CI.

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

- **Priorité** : P1 | **Statut** : à faire (ni `manualChunks` ni `size-limit`)
- **Critères d'acceptation** :
  - [ ] JavaScript initial des pages marketing ≤ 150 Ko gzip. Coquille `/app` ≤ 250 Ko gzip.
  - [ ] Les modules lourds sont chargés à la demande, hors du chemin initial :
    - Recharts ;
    - Tesseract (OCR) ;
    - ML Kit / scanner ;
    - génération PDF (`session-pdf.tsx`) ;
    - Dexie, pour les pages marketing.
  - [ ] `size-limit` (ou un script équivalent sur `dist/assets`) tourne en CI et fait échouer une PR qui dépasse le budget de plus de 5 %.

### SPEC-PERF-003 — Réactivité de l'application

- **Priorité** : P1 | **Statut** : partiel
- **Critères d'acceptation** :
  - [ ] Séance active : valider une série met à jour l'interface en moins de 100 ms (optimiste, Zustand). Le minuteur de repos dérive de moins de 1 s sur 5 minutes, y compris avec l'écran verrouillé.
  - [ ] Démarrage à froid de l'application Android jusqu'à l'accueil interactif : ≤ 3 s sur un appareil de milieu de gamme (Android 12, 4 Go de RAM).
  - [ ] Tableau de bord coach et liste de clients : ≤ 2 s pour 100 clients. Aucune requête N+1 : une seule requête GraphQL agrégée par écran, vérifiée dans les tests des hooks.
  - [ ] Recherche d'aliments : premiers résultats locaux (récents et favoris) en moins de 100 ms, résultats Open Food Facts en moins de 1,5 s (p75).

## 2. Disponibilité et déploiement

### SPEC-DISP-001 — Objectif de disponibilité

- **Priorité** : P2 | **Statut** : à faire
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

- **Priorité** : P1 | **Statut** : partiel — `.github/workflows/ci.yml`
- **Critères d'acceptation** :
  - [ ] La CI exécute :
    - `npm run lint` ;
    - `npm run build:web` (prérendu compris) ;
    - les e2e Playwright sur les parcours critiques ;
    - `./gradlew :app:assembleDebug :wear:assembleDebug`.
  - [ ] Une étape vérifie que le `versionCode` Wear vaut `appVersionCode + 1000000` et que les `versionName` du téléphone et de la montre sont identiques (`android/variables.gradle`).
  - [ ] Le build Cloudflare Pages tient dans la limite de temps de build (cf. commit `a308d29`). Sa durée est suivie.

## 3. Hors ligne

### SPEC-OFF-001 — Garanties de la file de synchronisation

- **Priorité** : P0 | **Statut** : existant pour les séances et la nutrition — `src/lib/graphql/sync-queue.ts`, `usePendingWorkoutSync`, `useNutritionSync`
- **Critères d'acceptation** :
  - [ ] Aucune perte : une mutation mise en file est conservée (Dexie) jusqu'à son acquittement par le serveur, y compris si l'application est tuée ou l'appareil redémarré.
  - [ ] Idempotence : un rejeu ne crée pas de doublon (`client_id`). Test unitaire existant à maintenir.
  - [ ] Après 5 échecs, l'élément passe dans l'écran de récupération (réessayer, exporter, supprimer). Il n'est jamais supprimé en silence.
  - [ ] Une déconnexion avec des éléments en attente avertit l'utilisateur avant d'effacer la base locale.
  - Extension fonctionnelle : SPEC-ATH-014.

## 4. Observabilité

### SPEC-OBS-001 — Suivi des erreurs

- **Priorité** : P1 | **Statut** : à faire (aucun Sentry ni équivalent ; 13 `console.*` dans `functions/`)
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

- **Priorité** : P0 | **Statut** : à vérifier (aucune configuration dans le dépôt ; dépend du plan Nhost)
- **Critères d'acceptation** :
  - [ ] Sauvegardes quotidiennes de Postgres, conservées au moins 7 jours, avec restauration à un instant donné (PITR) si le plan le permet. Le plan Nhost et la rétention effective sont documentés.
  - [ ] Une copie hebdomadaire chiffrée est stockée hors de Nhost (bucket UE), conservée 30 jours, dans la limite de la durée de conservation annoncée (SPEC-RGPD-006).
  - [ ] Test de restauration trimestriel sur un projet Nhost de préproduction. Le compte rendu est daté (durée mesurée, RTO ≤ 4 h, RPO ≤ 24 h).
  - [ ] Un compte supprimé reste présent dans les sauvegardes jusqu'à leur expiration. La politique de confidentialité le mentionne.

### SPEC-BKP-002 — Stockage de fichiers

- **Priorité** : P2 | **Statut** : à vérifier
- **Critères d'acceptation** :
  - [ ] La politique de sauvegarde des buckets (`avatars`, `feed-photos`, `exercise-illustrations`, `exercise-demos`, `catalog-media`) est documentée. Les médias du catalogue sont reconstructibles à partir du dépôt ou d'une source.

## 6. Sécurité (complément)

Exigences principales : [conformite-stores-et-accessibilite.md §7](conformite-stores-et-accessibilite.md#7-sécurité-owasp-masvs-l1).

### SPEC-NFSEC-001 — Gestion des secrets

- **Priorité** : P0 | **Statut** : partiel
- **Critères d'acceptation** :
  - [ ] Aucun secret dans le dépôt. `.env.android` (versionné) ne contient que des valeurs publiques. Un scan de secrets (gitleaks) tourne en CI.
  - [ ] Une procédure de rotation documentée existe pour : secret admin Nhost, clés Stripe et secret webhook, clé Anthropic, clé Resend, compte de service Play, secret JWT.
  - [ ] Le secret admin Hasura n'est utilisé que côté serveur (`functions/_exercise/hasura.ts`) et n'est jamais préfixé `VITE_`. Test : un grep sur `dist/` après le build ne trouve pas sa valeur.

### SPEC-NFSEC-002 — Revue de sécurité périodique

- **Priorité** : P1 | **Statut** : à faire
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
