# E2E visuels (Playwright)

Suite UI + `toHaveScreenshot`. Vitest reste pour la logique pure (`src/**/*.test.ts`).

## Commandes

```bash
npm run test:e2e          # run + compare baselines
npm run test:e2e:update   # régénère les snapshots
```

Baselines versionnés sous `e2e/**/*-snapshots/`. Générés sur la machine locale (pas de CI v1).

## Auth

Specs athlète : fichier gitignored `.local/test-account.md` (Email / Mot de passe).  
Absent → skip propre des specs auth ; seed public reste vert.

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

## Quand ajouter un scénario

Feature avec Acceptance UX / routes → `e2e/<domaine>/*.spec.ts` + baseline, sauf Non-goals explicites dans la SPEC.
