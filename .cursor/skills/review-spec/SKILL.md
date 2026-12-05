---
name: review-spec
description: >-
  Relit une SPEC rcoach-mind façon SpecKit (analyze + checklist exigences) :
  cohérence Acceptance/Plan/Data/UX, UX design-system, benchmark concurrents
  fitness, edge cases bulletproof. Use for « review spec », « analyse SPEC »,
  « /review-spec », « bulletproof la spec », « checklist exigences »,
  « compare concurrents », avant accepted ou us-to-mr.
---

# Review spec (SpecKit-inspired)

Gate **read-only** par défaut : rapport + patches **proposés**.  
N’édite `SPEC.md` / INDEX / ADR **que si** l’humain dit explicitement d’appliquer (`applique`, `patch`, `merge les findings`).

**Mind** : `../rcoach-mind` (`C:/Users/leobr/Documents/dev/rcoach-mind`).  
Schéma : `_schema.md`. Skills liés : `spec-from-prompt` (écrire), `rcoach-mind` (faits courts).  
Lentilles détaillées : [lenses.md](lenses.md).

## 0. Entrée

- Arg : `id` kebab (`platform-agent-connectors`) **ou** chemin `specs/<id>/SPEC.md` **ou** « la spec courante » (dernière citée / draft ouverte).
- Focus optionnel : `ux` | `security` | `offline` | `nhost` | `competitors` | `edge` | `all` (défaut `all`).

## 1. Charger (contrat mind)

1. `INDEX.md` seul → localiser l’entrée.
2. Ouvrir `specs/<id>/SPEC.md` + `depends_on` en `accepted|done` (pas tout le graphe).
3. Si `domain` a un fichier → `domains/<domain>.md` ; ADR cités dans Links.
4. Ancrage code **léger** (Explore `quick` ou Grep) sur `touches` : vérifier que chemins/ops/tables existent. Marquer inventés = `P0`.

## 2. Provenance (SpecKit)

Classer tout finding matériel :

| Tag | Sens |
|-----|------|
| `code` | Preuve repo (path/symbole) |
| `mind` | SPEC/domain/ADR existant |
| `ext` | Concurrent / doc publique (citer produit + comportement observé) |
| `human` | Décision déjà tranchée dans Resolution / chat |
| `assumption` | Défaut silencieux de la spec — impact si faux |
| `unknown` | Besoin clarif / preuve |

Ne pas transformer `assumption`/`unknown` en exigence `[x]` fantôme.

## 3. Lenses (ordre fixe)

Exécuter selon focus ; sinon les 6 :

1. **Completeness** — Intent ↔ Acceptance ↔ Plan ↔ Tests ; Non-goals respectés ; `[À CLARIFIER]` restants.
2. **Consistency** — flags `nhost`/`design_system`/`offline` ↔ Plan ; `related`/`depends_on` ↔ Links/INDEX ; roles vs UX.
3. **UX** — empty/loading/error/success ; PageHeader/Pill/patterns rule `35` ; FR ; mobile + Capacitor back ; undo/révocation si write destructif. Voir [lenses.md](lenses.md) §UX.
4. **Competitors** — 2–4 apps du domaine (map §Competitors) ; noter patterns différenciants **actionnables** (pas de feature-creep : proposer Non-goal ou Acceptance optionnelle).
5. **Edge / bulletproof** — matrice §Edge ; offline, RLS/IDOR, concurrence, timezone, legacy schema, rôles coach/athlete, rate limit, empty catalog.
6. **Testability** — chaque Acceptance a Given/When/Then ou check Plan ; runnable réel.

Sévérité :

| Sev | Critère |
|-----|---------|
| `P0` | Sécu, perte données, IDOR, contradiction bloquante, path/op inventé |
| `P1` | Ambiguïté qui fera coder faux ; edge case métier manquant ; UX failure state absent |
| `P2` | Amélioration UX/concurrent nette, split Plan, dette |
| `P3` | Nice-to-have, polish copy |

## 4. Sortie chat (obligatoire)

```markdown
# Review: <id> (<status>)
Verdict: ready-for-accepted | needs-clarify | needs-patch | split-recommended
Focus: …

## Findings
- P0|P1|P2|P3 — [<lens>] <titre> | src: code:…|mind:…|ext:…|assumption|unknown
  - gap: …
  - fix: section SPEC → bullet proposé (texte prêt à coller)

## UX
- keep: …
- change: … (design-system / pattern)
- skip: … (hors scope / Non-goal)

## Competitors
| App | Pattern | Recommandation (adopt / adapt / skip) | src: ext |

## Edge-cases à ajouter
- [ ] …

## Clarifs (≤4)
1. …

## Patch plan (si apply)
1. SPEC sections …
2. INDEX/liens si besoin
3. ADR seulement si invariant durable nouveau
```

Règles sortie : bullets denses ; **pas** réécrire toute la spec dans le chat ; max ~15 findings (fusionner le bruit).  
Si `split-recommended` : proposer ids `depends_on` (nhost∧DS∧offline ou Plan >7).

## 5. Apply (seulement sur demande)

1. Confirmer liste P0/P1 à merger.
2. Patcher `SPEC.md` : Acceptance / Constraints / Edge-cases / Tests / UX / Resolution (`human|auto` + date).
3. Liens inverses + INDEX si `related` change.
4. **Ne pas** passer `draft` → `accepted` sans ordre explicite.
5. Re-run lenses 1–2 en diff court (« residual »).

## Anti-patterns

- Éditer une spec `accepted|done` sans confirmation.
- Inventer tables/ops GraphQL — `unknown` ou ancrage code.
- Feature-creep concurrent (« ils ont X donc on doit ») sans `adopt/adapt/skip`.
- Auto-cocher Acceptance comme si implémenté (checklist = qualité exigences, pas done code).
- Charger tout `rcoach-mind`.
