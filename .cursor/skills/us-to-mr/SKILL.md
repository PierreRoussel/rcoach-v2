---
name: us-to-mr
description: >-
  Implémente une SPEC accepted de rcoach-mind jusqu’à merge direct sur la
  branche de base (pas de PR) : cadrage, gates, rebase, review agent, test
  navigateur, merge+push, SPEC → done. Le « oui » de validation autorise le
  merge. Pas de JIRA. Use for « us-to-mr », « us-to-pr », « ship »,
  « implémente la spec <id> », « merge direct ».
---

# SPEC (rcoach-mind) → merge direct (`<base>`)

**Source de vérité unique** : `../rcoach-mind` (`C:/Users/leobr/Documents/dev/rcoach-mind`).  
Pas de JIRA. Pas d’issue GitHub comme spec. Un brief chat **n’est pas** une spec : passer par `spec-from-prompt` puis faire accepter (`status: accepted`) avant ce skill.

Contrat mind : `AGENTS.md` + `_schema.md` + rule `06-rcoach-mind`.

**Pas de PR GitHub.** Livraison = merge (squash) de la branche feature dans `<base>` + `git push origin <base>`.

**Contrat d’exécution** : un seul moment interactif (§0). Le « oui » du §0 (ou Accept+ship orchestré) autorise édition code, branche, commit, **merge+push sur `<base>`**, test navigateur, et MAJ mind (`done` en clôture). Ensuite : plus de questions sauf §Arrêts. **Pas** de 2ᵉ validation « Review humaine OK » avant merge.

**Mode orchestré** (`orchestrate-feature`) : si `orchestrated: true` + `answers_resolved: true`, §0 **sans questions**. Lire `## Resolution` de la SPEC comme décisions actées. `auto_confirm` pour nhost/DS. Enchaîner §1 après scratchpad us-to-mr.

**Économie de tokens** :
- État durable : `<scratchpad>/us-to-mr/<id>.md` — le relire, ne pas recharger tout le mind.
- Après « oui » : enchaîner §1 dans le **même** chat.
- Explore / reviews → synthèses courtes. Gates → **erreurs seulement**.
- Modèle fort : §0 + correctifs ambigus. §5 review → modèle léger, jamais le plus lourd.

**Hygiène git (Windows / redirects)** :
- Ne **jamais** écrire `tmp-*.txt` / `tmp-*.md` à la racine du repo.
- Redirects shell → `$TEMP/rcoach/` **ou** `.scratchpad/_out/` (gitignored).
- Préférer stdout/stderr des tools Shell.
- `.scratchpad/` = état skill uniquement.

**Branches** : `<défaut>` via `git symbolic-ref --short refs/remotes/origin/HEAD` (sans `origin/`), sinon HEAD de `git remote show origin` — jamais `main` en dur. `<base>` = `<défaut>` (ou branche d’une SPEC précédente si dépendance). Feature : `feat/<id>` ou `fix/<id>`.

Plusieurs specs → §0 groupé, puis §1–§7 **une spec à la fois** (1 branche + 1 merge par id).

## Entrée

Résoudre **un** `id` kebab-case :

1. Fourni explicitement (`us-to-mr nutrition-barcode-cache`) → cet id.
2. Sinon lire `INDEX.md`, matcher `keywords` / `domain` / titre → un seul `accepted` ; plusieurs → demander lequel ; zéro → §Arrêts (`spec-from-prompt`).

**Garde-fous statut** (avant tout code) :

| status | Action |
|--------|--------|
| `accepted` | OK — seule valeur autorisée pour implémenter |
| `draft` | §Arrêts : proposer revue + passage à `accepted` |
| `done` | §Arrêts : déjà livré |
| `deprecated` | §Arrêts |

Prérequis : chaque `depends_on` = `accepted` ou `done` dans INDEX ; sinon §Arrêts.

## Mode `full` vs `lite`

Noter dans le scratchpad. Déduit du frontmatter SPEC + taille du Plan :

**`lite`** si **tout** est vrai : ≤ 2 steps dans `## Plan` ; `nhost: false` ; `design_system: false` ; pas de `[À CLARIFIER]` restant.

**`full`** sinon.

| Étape | `lite` | `full` |
| --- | --- | --- |
| §0 Explore code | `quick`, ≤ 5 lignes | idem |
| §5 Review | 1 passe légère (Plan × rules, diff) | subagent review, **max 3** tours |
| §6 Browser | scénarios `## Tests` critiques | tous les Given/When/Then de `## Tests` |

## 0. Cadrage (seul point interactif)

En parallèle :

1. **Mind** : `INDEX.md` → `SPEC.md` → `depends_on` (`accepted|done`) + decisions/domains cités. Pas tout le mind.
2. **Explore** `quick` sur `origin/<défaut>` ancré sur `touches` + `## Plan`.

Scratchpad depuis la SPEC : `id`, `title`, `mode`, flags, Acceptance, Plan, Edge-cases, Tests, ancres `fichier:ligne`, branche `feat/<id>|fix/<id>`.

Si `orchestrated: true` + `answers_resolved: true` : **skip** questions et « oui » ; enchaîner §1.

Sinon — ≤ 4 questions si besoin (`[À CLARIFIER]`, nhost/DS rule `05`, Figma, plan). Sinon : seulement « oui » go (= autorise merge final).

Après « oui » (ou skip orchestré) : clarifs dans SPEC → §1.

## 1. Démarrage

- Relire scratchpad (+ SPEC si `[À REFETCH]`).
- `git fetch origin && git switch -c <branche> origin/<base>`. Arbre sale → §Arrêts.

## 2. Développement

- Suivre `## Plan` step by step. Écarts → scratchpad.
- Runnable `## Tests` : red → green si bugfix.
- Cocher Acceptance scratchpad avec `fichier:ligne`.

## 3. Gate locale

Erreurs + exit code seulement :

```bash
npm run typecheck
npm run lint
npm test
npm run test:e2e
npm run build
```

- **Nouvelle feature** : unit (`src/**/*.test.ts`) **et** e2e (`e2e/**`) dans la même PR — rule `80-rcoach-tests` (exceptions documentées seulement).
- `nhost: true` → `npm run verify:graphql`
- nouvelle route → `npm run verify:routes`

Corriger jusqu’au vert. Échec déjà sur `<base>` hors diff → noter scratchpad, ne pas bloquer.

## 4. Rebase + commit (+ push feature optionnel)

- `git fetch origin && git rebase origin/<base>` ; conflit → résoudre + §3.
- Cohérence `git diff --name-only origin/<base>...HEAD` ↔ Acceptance / Plan ; hors périmètre → retirer.
- Commit : `feat: <id> - <title>` ou `fix: <id> - …` (pas de mention d’IA / `Co-Authored-By`).
- `git push -u origin <branche>` **recommandé** (backup / reprise) — **pas** de `gh pr create`.

## 5. Boucle review (max 3)

### `full`

1. Subagent **neuf**, modèle **léger** : diff branche vs `origin/<base>` × rules + SPEC. Sortie : À corriger ou `AUCUN RETOUR`.
2. `AUCUN RETOUR` → §6.
3. Sinon : corriger, §3, commit `fix: <id> - retours de review`, push feature. Retour faux → ignorer + noter scratchpad.
4. Tour 3 encore sale → §Arrêts.

### `lite`

Une passe chat : diff × Plan × rules. Corriger + §3 si besoin.

## 6. Test navigateur

- `e2e` Playwright peut remplacer le parcours manuel si couvre Acceptance UX.
- Sinon `npm run dev` (5173) + `.local/test-account.md` si présent.
- Dérouler `## Tests` ; fix + re-§5 si échec.

## 7. Clôture — merge direct (obligatoire)

Le go §0 / Accept+ship **suffit** : **merger sans re-demander**.

1. `git fetch origin && git rebase origin/<base>` sur la feature ; conflit → résoudre + §3.
2. `git switch <base> && git pull --ff-only origin <base>`.
3. `git merge --squash <branche>` puis commit avec le même message feat/fix (ou message `feat: <id> - <title>`).
4. `git push origin <base>`.
5. Nettoyage : `git branch -d <branche>` ; `git push origin --delete <branche>` si la feature avait été poussée.
6. Confirmer : `merged: origin/<base> @ <sha>` dans scratchpad.
7. **Mind (obligatoire)** :
   1. SPEC : `status: done`, `updated: YYYY-MM-DD` ; cocher Acceptance livrés.
   2. `INDEX.md` : `status: done`.
   3. Invariants nouveaux → `domains/` si besoin.
8. Sortie courte :
   1. `merged` + branche + mode + gates + tours review
   2. Acceptance ✅ (`fichier:ligne`)
   3. Écarts / browser
   4. `mind: specs/<id>/SPEC.md` → `done`
   5. **`## À tester (humain)`** (post-merge, info seule — **pas** un gate) :

```markdown
## À tester (humain)
1. …
2. …
```

## Arrêts

- Pas d’id / spec absente → `spec-from-prompt`
- `status` ≠ `accepted`
- `depends_on` non `accepted|done`
- Arbre git sale
- Push `origin/<base>` KO (auth git / protections branche)
- Session browser sans compte et sans autorisation §0
- `design_system` / `nhost` non confirmés alors que flag true (hors orchestré / Accept+ship)
- Bug non reproductible
- 3 tours review sans convergence
- Contradiction vs SPEC en cours de dev
- Merge/rebase conflit non résoluble

Message court + scratchpad à jour pour reprise.
