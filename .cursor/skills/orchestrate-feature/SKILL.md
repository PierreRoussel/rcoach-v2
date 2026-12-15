---
name: orchestrate-feature
description: >-
  Orchestrateur bout-en-bout : sujet → mind (rcoach-mind) → spec si besoin
  (spec-from-prompt) → us-to-mr jusqu’à merge direct sur la branche de base
  (pas de PR). Auto-répond depuis le mind ; questions humaines seulement pour
  infos vraiment nouvelles + Accept+ship. Use for « orchestrate », « ship »,
  « livre cette feature », « de bout en bout depuis le mind ».
---

# Orchestrate feature — mind → merge direct

Chef d’orchestre. Les skills enfants font le travail ; celui-ci **décide**, **résout**, **économise**, et **n’interrompt l’humain que pour du nouveau**.

| Skill | Quand |
|-------|--------|
| `rcoach-mind` | Lire / capturer faits courts |
| `spec-from-prompt` | Créer ou densifier une SPEC (max 1 appel / run) |
| `us-to-mr` | SPEC `accepted` → code → **merge+push `<base>`** → `done` (pas de PR) |

**Mind** : `../rcoach-mind` (`C:/Users/leobr/Documents/dev/rcoach-mind`).  
**État** : `<scratchpad>/orchestrate/<slug>.md` — seule source de reprise.

**Hygiène git** : pas de `tmp-*` à la racine. Redirects → `$TEMP/rcoach/` ou `.scratchpad/_out/`. Même règle que `us-to-mr`.

## Budgets (durs)

| Budget | Plafond | Au-delà |
|--------|---------|---------|
| `spec-from-prompt` | **1** / run | §Arrêts « shrink le sujet » |
| Tour questions humaines | **1** (≤ 4 Q) | pas de 2ᵉ tour ; Arrêt si encore bloquant |
| Explore `quick` | **1** (sauf `[À REFETCH]`) | réutiliser ancres scratchpad |
| Steps `## Plan` | **≤ 7** ; et pas `nhost`+`design_system`+`offline` tous true | **split forcé** (§Split) avant code |
| Densification SPEC | **1** passe | pas de boucle « améliorer la spec » |

## Contrat interactif

**Deux** cas seulement :

1. **`NEED_HUMAN`** dans la matrice → 1 tour ≤ 4 questions fermées.
2. **Accept+ship** → **obligatoire** si `spec_created_this_run: true` **ou** promotion `draft→accepted` dans ce run. Une question unique : « Accept + ship `<id>` ? » (scope en 3 bullets).  
   Sur **oui** : `accepted` + INDEX + enchaîner §C ; le oui **autorise le merge final** (pas de 2ᵉ validation).  
   Si SPEC déjà `accepted` au bootstrap → **pas** de go cosmétique ; enchaîner §C.

**Supprimé** : « Review humaine OK ? » / gate PR. `us-to-mr` §7 merge dès que les gates sont vertes.

Confirmations rule `05` (`nhost` / `design_system`) :
- Déjà `true` sur SPEC **déjà** `accepted` + Plan justifie → `auto_confirm`.
- Spec neuve / draft dans ce run → inclus dans le go « Accept + ship ».

## Économie

- INDEX.md **une fois** ; chemins matchés seulement.
- Subagents : synthèses ≤ 5–10 lignes.
- Modèle fort : matrice, split, contradictions, accept. Léger : Explore, gates, review §5.
- Capture humaine → mind **avant** suite.

## A. Bootstrap

1. Entrée = sujet / id / « ship \<id\> ».
2. Scratchpad slug ; flags : `spec_created_this_run: false`, `promoted_this_run: false`.
3. `INDEX.md` → match.
4. Classer :

| Hit | Suite |
|-----|--------|
| 1× `accepted` | Matrice légère (STALE_MIND) → **C** si verte |
| 1× `draft` | **B** + go Accept+ship |
| 1× `done` | Arrêt sauf évolution → nouvelle spec |
| plusieurs | Tie keywords ; sinon 1 Q id |
| 0 | **B** + `spec-from-prompt` (compte budget 1) |

Explore `quick` en parallèle si écriture/implémentation prévue.

## B. Résoudre (mind-first)

1. Créer/densifier SPEC si besoin (`spec-from-prompt` ≤ 1) → `spec_created_this_run: true`.
2. Ouvrir SPEC + `depends_on` ok + domain/decisions cités.
3. **§Split** si Plan > 7 steps **ou** (`nhost` ∧ `design_system` ∧ `offline`) :
   - Découper en 2+ specs `depends_on`, MAJ INDEX, garder la 1ʳᵉ shippable dans ce run.
   - Trop large sans découpe claire → Arrêt « shrink ».
4. Matrice (scratchpad + **persistance SPEC `## Resolution`**).
5. `NEED_HUMAN` → 1 tour ≤ 4 Q → capturer mind/SPEC.
6. Persister `## Resolution` **avant** §C.
7. **Go Accept+ship** si requis. Sur oui : `status: accepted` + INDEX, `promoted_this_run: true`. Sur non → Arrêt.
8. SPEC déjà `accepted` : pas de step 7.

## C. Implémenter (`us-to-mr` orchestré)

Préconditions : `accepted` ; matrice sans `NEED_HUMAN`/`STALE_MIND` ouverts ; `## Resolution` à jour ; `answers_resolved: true` ; `auto_confirm` rempli ; go obtenu si requis §B.7.

Exécuter `us-to-mr` mode orchestré (`orchestrated: true`) :
- Pas de re-questions §0 ; lire `## Resolution` comme décisions actées.
- Réutiliser Explore sauf `[À REFETCH]`.
- Gates tests **obligatoires** (rule `80-rcoach-tests`) : `npm test` **et** `npm run test:e2e` — unit + e2e livrés avec le code.
- §5 léger ; §7 → **merge squash + push `<base>`** + SPEC `done` + checklist humaine (info).
- **Ne pas** créer de PR ; **ne pas** re-demander validation avant merge.

Même chat. Pas de roman.

## D. Multi-specs

Ordre topo `depends_on`. §B lot (≤ 4 Q fusionnées + un Accept+ship par spec **nouvelle**). §C séquentiel 1 merge / id.

## E. Sortie

```
orchestrate: <slug>
spec: <id> (→ done|accepted|…)
merged: origin/<base>@<sha>|pending|failed
matrix: auto=N human=M stale=K
split: [ids…] | none
accept_go: skipped|yes
mind: captures […]
browser: ok|partial|skip (<raison>)
```

### `## À tester (humain)` — obligatoire (post-merge, pas un gate)

```markdown
## À tester (humain)
1. …
```

## Arrêts

- Budgets dépassés / sujet à shrink.
- `STALE_MIND` non tranché.
- Tie INDEX ; `done` sans évolution ; `depends_on` KO.
- Refus Accept+ship ; `NEED_HUMAN` sans réponse.
- Arrêts techniques `us-to-mr` (dont push `<base>` KO).

Reprise : scratchpad orchestrate uniquement (+ SPEC `## Resolution` si besoin).
