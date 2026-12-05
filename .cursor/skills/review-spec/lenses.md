# Lentilles — review-spec

Complément de `SKILL.md`. Lire **par section** selon focus.

## SpecKit — unit tests for requirements

Checklist exigences (cocher mentalement ; findings si fail) :

- [ ] Chaque user outcome dans Intent a ≥1 Acceptance testable
- [ ] Aucune Acceptance qui dépend d’un terme non défini (Data/UX/Constraints)
- [ ] Non-goals couvrent les dérives évidentes (coach, premium, iOS, admin)
- [ ] Comportement défini si acteur / ressource **absente** (empty)
- [ ] Comportement défini si acteur **non autorisé** (403 / redirect)
- [ ] Comportement défini si **échec réseau** / partial sync
- [ ] Règles numériques bornées (min/max kcal, dates passées, timezone)
- [ ] Concurrent writes / double submit spécifiés ou last-write-wins explicite
- [ ] Plan steps ont `check:` exécutable ; ≤7 steps
- [ ] Flags nhost/design_system/offline alignés au Plan
- [ ] Tests runnable + G/W/T pour chemins P0

Inspiré `/speckit.checklist` + `/speckit.analyze` : findings → **phase propriétaire** :

| Finding type | Section à patcher |
|--------------|-------------------|
| Besoin flou / manquant | Acceptance / Intent |
| Contradiction métier | Constraints + Resolution |
| Trous runtime | Edge-cases + Tests |
| Mauvaise découpe | Plan / split depends_on |
| UI states | UX |
| Invariant durable nouveau | ADR + domain |

---

## UX (RCoach)

Réf. rule `35-rcoach-design-system`, `30-rcoach-react-routing-ui`.

### États obligatoires si `design_system: true` ou route UI

| État | Question |
|------|----------|
| Empty | Premier usage / liste vide — CTA clair FR ? |
| Loading | Skeleton / disabled CTA — pas de flash faux empty ? |
| Error | Message FR actionnable (retry / settings) ? |
| Success | Feedback court (toast/inline) après write ? |
| Partial | Données stale / offline badge si `offline: true` ? |

### Patterns

- Pages : `PageHeader` ; badges : `Pill` ; settings : Card `rounded-2xl border-border`.
- CTA primaire : `Button variant="pill"` ; secondaire soft/outline.
- Textes UI **français** ; pas d’anglais produit.
- Athlète : shell `/app` `max-w-lg` + bottom nav ; ne pas inventer second chrome.
- Writes destructifs (revoke token, delete) : confirm + irreversible callout.
- Forms : validation visible (`FormMessage`) ; submit idempotent si possible.
- Accessibilité minimale : labels, focus, targets touch ≥ zone confortable mobile.

### Heuristiques (signaler en P2 si absentes et UX touchée)

- Undo / revoke path pour actions agent ou sync.
- Progressive disclosure (scopes avancés repliés).
- Show-once secrets ; jamais re-affichables.
- Deep link / back Android ne casse pas le flux (rule `50`).

---

## Competitors (fitness / coaching)

Choisir **2–4** apps selon `domain` SPEC. Preuves = comportement produit connu ou doc publique (`ext`) — pas d’invention marketing.

| Domain | Concurrents typiques |
|--------|----------------------|
| workout | Hevy, Strong, Boostcamp, Caliber |
| nutrition | MyFitnessPal, MacroFactor, Cronometer |
| goals / weight | MacroFactor, Happy Scale, Hevy bodyweight |
| coach | Trainerize, TrueCoach, Everfit |
| social | Hevy feed, Strava kudos |
| auth / platform / agents | Whoop Open, Strava API, Hevy API (si existant), Notion/Linear MCP (patterns connecteurs) |
| pwa / wear | Hevy Wear, Google Fit / Health Connect apps |

Pour chaque pattern concurrent :

1. **Observé** — ce qu’ils font (1 ligne).
2. **Recommandation** — `adopt` (copier) | `adapt` (version RCoach) | `skip` (Non-goal / hors marque).
3. **Où ça vit** — Acceptance / Non-goals / Edge / UX.

Interdit : « ajoutons toutes les features Hevy ». Max 3 recommandations `adopt|adapt` par review.

---

## Edge / bulletproof matrix

Parcourir et émettre un finding si la SPEC est muette **et** le risque est réel pour le domaine.

### Identité & authz

- User A token / session vs données user B (IDOR)
- Rôles `athlete` | `coach` | `both` | admin — self vs clients
- Token révoqué / expiré mid-flight
- Escalade de scope (write sans read, admin bypass)

### Données & sync

- Offline queue / flush partial (`offline: true`)
- Concurrence app ↔ agent ↔ autre device
- Timezone `time_local` / `scheduled_date` vs UTC
- Legacy colonnes / fallback GraphQL déploiement décalé
- Idempotency clés (double tap create)

### Domaine workout

- Template vide ; exercice introuvable ; similarité ambiguë
- Séance active Zustand en cours pendant mutation planning
- Recurrence ABA / catch-up markers

### Domaine nutrition

- Jour vide kcal ; target null ; OFF down
- Food `local-*` non sync

### Platform / agents / API

- Rate limit ; payload oversize ; audit sans PII brute
- Share token ≠ credential privé
- CORS / redirect_uri OAuth mismatch

### Mobile

- Back button ; Custom Tabs kill ; deep link froid
- Permissions refusées (caméra, Health Connect)

### Tests à exiger (P0/P1)

Au moins un G/W/T par case ci-dessus **retenu** dans Edge-cases SPEC.

---

## Exemple finding (format)

```text
P1 — [edge] Similarité exercice ambiguë non spécifiée | src: mind:Acceptance + code:exercise-merge-map.ts
  - gap: find_or_create peut créer un doublon si 2 matchs proches
  - fix: Edge-cases → « plusieurs matchs → erreur outil + ids candidats ; pas de create »
```
