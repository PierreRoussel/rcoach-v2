# Spécifications RCoach v2

Ces documents décrivent ce que RCoach v2 doit faire et respecter. Ils couvrent deux espaces : l'espace **athlète** (mobile, PWA + Android Capacitor + Wear OS) et l'espace **coach** (web, entièrement utilisable sur mobile).

Ils servent à trois choses :

- donner l'état réel du code, constaté le 17/12/2026 sur la base `a308d29` ;
- lister les écarts de conformité, chacun avec une priorité ;
- prioriser les fonctionnalités à venir à partir de critères vérifiables.

| Document | Contenu |
|----------|---------|
| [conformite-rgpd-donnees-sante.md](conformite-rgpd-donnees-sante.md) | RGPD, données de santé, registre des traitements, durées de conservation, droits, sous-traitants, HDS, relation coach/athlète, mineurs |
| [conformite-stores-et-accessibilite.md](conformite-stores-et-accessibilite.md) | Google Play (Health apps, Health Connect, Data safety, suppression de compte, abonnements), Wear OS, accessibilité (RGAA / WCAG 2.1 AA / EAA), allégations, mentions légales, CGV, sécurité (MASVS L1) |
| [fonctionnel-athlete.md](fonctionnel-athlete.md) | Espace athlète : ce qui existe et ce qui reste à faire |
| [fonctionnel-coach.md](fonctionnel-coach.md) | Espace coach : ce qui existe et ce qui reste à faire |
| [non-fonctionnel.md](non-fonctionnel.md) | Performance, disponibilité, hors ligne, observabilité, sauvegardes, sécurité, i18n |

Ces specs complètent les documents existants sans les remplacer :

- [`docs/play-store-compliance.md`](../play-store-compliance.md) : checklist opérationnelle Play Console ;
- [`docs/wear-os-testing.md`](../wear-os-testing.md) : procédure de test de la montre ;
- [`docs/deploiement-securite-2026-12.md`](../deploiement-securite-2026-12.md) : ordre de déploiement des correctifs de sécurité (phases 1 et 2, actions Nhost et Cloudflare) ;
- les règles d'implémentation dans [`.cursor/rules/`](../../.cursor/rules/).

## Conventions

### Identifiant

Chaque exigence porte un identifiant de la forme `SPEC-<DOMAINE>-NNN`, numéroté à partir de 001 dans chaque domaine. **Un identifiant n'est jamais réutilisé.** Une exigence abandonnée garde son numéro et passe au statut ~~barré~~ avec sa raison.

| Domaine | Fichier |
|---------|---------|
| `RGPD` | conformite-rgpd-donnees-sante.md |
| `STORE`, `WEAR`, `A11Y`, `LEGAL`, `SEC` | conformite-stores-et-accessibilite.md |
| `ATH` | fonctionnel-athlete.md |
| `COACH` | fonctionnel-coach.md |
| `PERF`, `DISP`, `OFF`, `OBS`, `BKP`, `NFSEC`, `I18N` | non-fonctionnel.md |

### Statut (constaté dans le code)

| Statut | Signification |
|--------|---------------|
| **existant** | Implémenté. Le chemin de fichier est cité. |
| **partiel** | Une partie existe. L'écart est décrit. |
| **à faire** | Rien dans le code. |

### Priorité

| Priorité | Signification |
|----------|---------------|
| **P0** | Bloquant : non-conformité légale ou store, risque de sécurité, ou perte de données. À traiter avant toute nouvelle publication en production. |
| **P1** | Important : forte valeur produit, ou conformité attendue à court terme (moins de 3 mois). |
| **P2** | Souhaitable : amélioration, ou conformité « bonne pratique ». |

### Format d'une exigence

```markdown
### SPEC-XXX-NNN — Titre court
- **Priorité** : P0 | **Statut** : partiel — `chemin/vers/fichier.ts`
- **Description** : ce que le système doit faire.
- **Critères d'acceptation** :
  - [ ] critère vérifiable (test unitaire, e2e, contrôle manuel décrit)
```

Une exigence doit être testable. Si aucun critère vérifiable ne peut être écrit, ce n'est pas une exigence : c'est une intention, et elle n'a pas sa place ici.

### Mention juridique

La mention **⚖️ À valider par un juriste / DPO** signale un point juridique. Ces documents ne remplacent pas un avis juridique. Ils indiquent ce que le code fait et ce qu'il faudrait vraisemblablement faire.

## Maintenance

- Une PR qui implémente une exigence met à jour son statut et le chemin de fichier.
- Une PR qui ajoute une nouvelle donnée personnelle (colonne, table, appel à un tiers) met à jour le registre des traitements ([conformite-rgpd-donnees-sante.md §3](conformite-rgpd-donnees-sante.md#3-registre-des-traitements)) et, si besoin, la politique de confidentialité `src/content/legal/privacy.ts`.
- Une PR qui ajoute un sous-traitant met à jour le §6 (sous-traitants) du même fichier, la politique de confidentialité et le formulaire Data safety.
