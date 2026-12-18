# RCoach v2

PWA coach / athlete app backed by [Nhost Cloud](https://nhost.io).

## Prerequisites

- Node.js 20+
- Nhost Cloud project (subdomain + region)
- Optional: Nhost CLI for deployments (`npx nhost-cli-preview`)

## Setup

```bash
cp .env.example .env.local
# Edit VITE_NHOST_SUBDOMAIN and VITE_NHOST_REGION

npm install
npm run dev
```

## Nhost backend

Database migrations and Hasura metadata live in [`nhost/`](nhost/).

**Note:** `nhost/config.yaml` (Hasura CLI, `version: 3`) is required for Git deploys. Service config (`nhost.toml`) stays on Nhost Cloud unless you pull it with `nhost config pull`.

Deploy by pushing to the Git branch linked to your Nhost project, or:

```bash
nhost login
nhost deployments new --subdomain <subdomain> --ref HEAD --follow
```

## GraphQL Codegen

```bash
# Set CODEGEN_HASURA_ADMIN_SECRET in .env.local
npm run codegen
```

## Phase 0 scope

- Auth (register / login)
- Shells `/app` (mobile) and `/coach` (desktop)
- Public exercises library via GraphQL
- Postgres schema + Hasura permissions

## Phase 1 scope

- PWA installable (`vite-plugin-pwa`, manifest, service worker network-first GraphQL)
- Routes athlete : `/app/stats`, `/app/profile`, `/app/workouts`, `/app/workout/active`, `/app/import`
- Seance active (Zustand + timer repos + persistance Dexie)
- Import CSV Hevy (PapaParse)
- Statistiques volume hebdomadaire (Recharts)
- File de sync offline Dexie pour les mutations workout

## Design system

All UI tokens, theme switching, and shared layout components are centralized in [`src/design-system/`](src/design-system/).

```tsx
import { ThemeProvider, useTheme, PageHeader, Pill } from '@/design-system'
```

- **Theme entry point:** wrap the app with `ThemeProvider` (already done in `main.tsx`)
- **Switch theme later:** call `setThemeId()` from `useTheme()` after registering a new theme in `src/design-system/themes/`
- **UI primitives:** shadcn components in [`src/components/ui/`](src/components/ui/) styled with Sports Candy tokens from the Figma Make export

## Phase 2 scope

### Athlete — builder de seance

- Catalogue exercices complet (`/app/exercises`) avec filtres muscle/equipement
- Creation d exercices personnels
- Seance active ergonomique : picker, drag & drop, types de serie (normal/warmup/failure)
- Rappel performance seance precedente par exercice
- Suggestions de surcharge progressive adaptees au type d exercice (charge, poids du corps, cardio, tempo)
- Catalogue de seances (`/app/sessions`) : modeles reutilisables (nom + exercices ordonnes), creation sans demarrer
- Historique detaille (`/app/workouts/$id`) avec redirection depuis l ancien index

### Coach ERP

- Role coach/both configurable dans le profil
- Gestion clients (`/coach/clients`) : invitation par email, activation/archivage
- Programmes templates (`/coach/programs`) : jours + exercices cibles
- Analytics (`/coach/analytics`) : volume par client, seances recentes

## Fonctionnalités actuelles (au-delà des phases 0–2)

### Coach v2

- Invitation par email avec consentement de l'athlète (`coach-invite`, `coach-invite-respond`) ;
  « Restaurer » renvoie l'email ; bannière d'invitation sur l'accueil et pendant l'onboarding.
- Fiche client (`/coach/clients/$athleteId`) : séances, FC, prescriptions, programmes, actions.
- Programmes assignés (`programs`, `program_sessions`) et prescriptions (`coach_prescriptions`),
  visibles côté athlète dans le planning, l'accueil et le calendrier.
- Notifications in-app du coach (`coach_events` : acceptation, départ, séance faite).
- Fin de relation : programmes actifs clôturés, l'athlète garde ses séances
  (migrations `coach_relation_end_cleanup`, `account_deletion_coach_relations`).
- Matrice de permissions testée depuis la metadata Hasura (`src/lib/permissions`).

### Import IA de séances

- Photo, texte ou tableau → `functions/session-import` (Claude), quota atomique
  (gratuit : 1 à vie, Premium : 30/mois) via `reserve_session_import`.
- Corpus d'évaluation : `npm run eval:session-import` (nécessite `ANTHROPIC_API_KEY`).
- Saisie de repas assistée IA : `functions/analyze-meal-text` (3/jour, `reserve_ai_usage_event`).

### Montre (Wear OS)

- Application `android/wear`, synchronisation par snapshots / commandes
  (`src/lib/wear/workout-sync-protocol.ts`), commandes ciblées par séance et exercice.
- Voir `docs/wear-os-testing.md`.

### Billing

- Premium via Stripe (web) et Google Play (Android) : `functions/_billing`, essai gratuit,
  `apply_billing_subscription`.
- Conformité Play Store / Data safety : `docs/play-store-compliance.md`.

### Séance hors ligne

- File Dexie (`src/lib/graphql/sync-queue.ts`) avec `client_id` idempotent, bannière
  « en attente d'envoi » et écran de récupération (réessayer / exporter / supprimer).

## Déploiement web (SEO)

Le site public doit être déployé **prérendu**, sinon chaque URL sert la coquille vide de la SPA
(pas de H1, pas de données structurées, invisible pour les robots sans JavaScript).

- Commande de build Cloudflare Pages : `npm run build:pages` (installe Chromium, build, sitemap,
  `llms.txt`, prérendu). Variables requises au build : `VITE_NHOST_SUBDOMAIN`, `VITE_NHOST_REGION`,
  `CODEGEN_HASURA_ADMIN_SECRET` (fiches exercices et modèles de séance).
- Le prérendu échoue si une page publique n'a pas de H1 ou un canonical qui ne pointe pas sur elle-même.
- Contrôle après déploiement : `curl -s https://rcoach.fr/tarifs | grep -c "<h1"` doit renvoyer 1.
- Image de partage : `npm run generate:og-image` (`public/og-share-default.png`).

## Tests

```bash
npm test                 # vitest (src + functions/_*)
npx tsc -b               # 0 erreur attendue (CI : .github/workflows/ci.yml)
node scripts/seed-e2e-coach.mjs  # comptes e2e coach/athlète locaux (voir e2e/README.md)
```

### Intégration continue

`.github/workflows/ci.yml` tourne sur chaque PR et chaque push sur `main` :

- **verify** : `npm run typecheck`, `npm run lint` (0 erreur), `npm test`.
- **build** : `vite build` web puis shell Android (`--mode android`, contrôlé par `scripts/verify-android-shell-dist.mjs`), chacun suivi du budget de bundle gzip `npm run check:bundle -- web|android`. Les plafonds sont dans `bundle-budgets.json` (mesure + 10 %). Un dépassement fait échouer la CI : alléger le bundle, ou relever le plafond explicitement avec `npm run check:bundle -- web --update` après un build et le justifier en revue.
- **secrets** : gitleaks sur les commits de la PR, configuration `.gitleaks.toml` (règles par défaut + faux positifs connus). Un secret détecté se révoque d'abord ; ne jamais l'ajouter à la liste blanche.
- **android** : JDK 17, `npm run check:android-versions` (versionCode montre = téléphone + `wearVersionCodeOffset`, même versionName, source unique `android/variables.gradle`), `npm run build:android`, puis `./gradlew :app:assembleDebug :wear:assembleDebug :wear:testDebugUnitTest`.

Le prérendu (`build:web`) et les e2e Playwright ne tournent pas encore en CI.

## Verification

```bash
npm run typecheck
npm run verify:routes   # build + HTTP 200 sur toutes les routes
npm run verify:graphql  # schema Hasura deploye
```
