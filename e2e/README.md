# E2E visuels (Playwright)

Suite UI + `toHaveScreenshot`. Vitest reste pour la logique pure (`src/**/*.test.ts`).

## Commandes

```bash
npm run test:e2e          # run + compare baselines
npm run test:e2e:update   # régénère les snapshots
```

Baselines versionnés sous `e2e/**/*-snapshots/`. Générés sous Windows : la CI joue les parcours avec
`--ignore-snapshots`, la comparaison des captures reste locale.

## Auth

Un compte de test, lu dans cet ordre :

1. variables d'environnement `RCOACH_E2E_EMAIL` / `RCOACH_E2E_PASSWORD`. Côté coach,
   `RCOACH_E2E_COACH_EMAIL` / `RCOACH_E2E_COACH_PASSWORD` si elles existent, sinon le même compte ;
2. fichier gitignored `.local/test-account.md` (Email / Mot de passe, et lignes « coach »).

Absent → skip propre des specs auth ; seed public reste vert.

### Aucune écriture réelle

Le compte de test vit dans la vraie base. Les helpers de connexion installent
`helpers/write-guard.ts`, qui arrête toute écriture qu'une spec n'intercepte pas (mutation
GraphQL, fonction serverless, fichier, inscription ou mot de passe). Pour que ce filet voie
tout, un `page.route` finit par `route.fallback()`, jamais `route.continue()`.
`E2E_WRITE_LOG=/tmp/ecritures.log` liste ce qui a été arrêté.

Côté coach, `helpers/coach-portfolio.ts` simule un client actif, son programme et un modèle.

### Paire coach ↔ athlète réelle (audit P0-08)

1. Renseigner dans `.env.local` : `E2E_COACH_EMAIL`, `E2E_COACH_PASSWORD`, `E2E_ATHLETE_EMAIL`,
   `E2E_ATHLETE_PASSWORD` (+ `VITE_NHOST_SUBDOMAIN`, `VITE_NHOST_REGION`, `CODEGEN_HASURA_ADMIN_SECRET`).
2. `node scripts/seed-e2e-coach.mjs` — idempotent : crée/vérifie les comptes, rôle coach, relation
   active, programme « E2E — Programme coach » avec une séance du jour. **Instance de test uniquement.**
3. Ajouter à `.local/test-account.md` :

```
| Email coach | coach@… |
| Mot de passe coach | … |
| Email athlète coaché | athlete@… |
| Mot de passe athlète coaché | … |
```

`e2e/coach/coach-athlete-pair.spec.ts` s'exécute alors sans mock ; sinon il est ignoré.

## Build de production, autres navigateurs

```bash
npx vite build && PLAYWRIGHT_PREVIEW=1 npx playwright test    # vite preview au lieu du serveur dev
npx playwright install firefox webkit
PLAYWRIGHT_CROSS_BROWSER=1 npx playwright test                # Firefox, Safari et iPhone
```

- Une spec qui dépend du serveur de développement (`import('/src/…')`, `?previewRecap`) porte
  `@serveur-dev` dans son titre : elle est exclue du build de production.
- Firefox et WebKit ne jouent que `e2e/cross-browser/` : parcours publics critiques, sans capture.

## CI (`.github/workflows/ci.yml`)

| Job | Contenu |
|-----|---------|
| `e2e` | Chromium, 3 parts, build de production, sans compte ni backend ; rapport en artefact si échec |
| `e2e-compte` | specs authentifiées, seulement si les secrets `RCOACH_E2E_EMAIL` et `RCOACH_E2E_PASSWORD` existent |
| `navigateurs` | `e2e/cross-browser/` sous Firefox et WebKit |
| `migrations` | `scripts/replay-migrations.mjs` : toutes les migrations sur un Postgres vide, puis cohérence de la metadata |

Un test public ne doit donc rien attendre du vrai backend : simuler ses réponses.

## Test de charge

```bash
npx vite build && npm run preview -- --port 4173
node scripts/load-test.mjs --url http://127.0.0.1:4173 --path / --path /tarifs --concurrency 20 --duration 15
```

Requêtes GET publiques seulement ; affiche p50 / p95 / p99 et le taux d'erreur, sort en échec
au-delà de 1 %. Refuse `rcoach.fr` et tout projet Nhost distant sans `--allow-production` :
la production est la seule base, une charge y toucherait de vrais utilisateurs.

## Quand ajouter un scénario

Feature avec Acceptance UX / routes → `e2e/<domaine>/*.spec.ts` + baseline, sauf Non-goals explicites dans la SPEC.
