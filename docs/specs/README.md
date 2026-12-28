# Spécifications RCoach v2

Ces documents décrivent ce que RCoach v2 doit faire et respecter. Ils couvrent deux espaces : l'espace **athlète** (mobile, PWA + Android Capacitor + Wear OS) et l'espace **coach** (web, entièrement utilisable sur mobile).

Ils servent à trois choses :

- donner l'état réel du code. Premier constat le 17/12/2026 sur `a308d29` (main) ; **mise à jour le 18/12/2026 sur `chore/nightly-qol-2026-12-18` (`c31a86e8`, branches fusionnées jusqu'à `nightly/domains` comprise)**, statuts vérifiés dans le code et non d'après les messages de commit ;
- lister les écarts de conformité, chacun avec une priorité ;
- prioriser les fonctionnalités à venir à partir de critères vérifiables.

| Document | Contenu |
|----------|---------|
| [conformite-rgpd-donnees-sante.md](conformite-rgpd-donnees-sante.md) | RGPD, données de santé, registre des traitements, durées de conservation, droits, sous-traitants, HDS, relation coach/athlète, mineurs |
| [conformite-stores-et-accessibilite.md](conformite-stores-et-accessibilite.md) | Google Play (Health apps, Health Connect, Data safety, suppression de compte, abonnements), Wear OS, accessibilité (RGAA / WCAG 2.1 AA / EAA), allégations, mentions légales, CGV, sécurité (MASVS L1, audit de décembre 2026) |
| [fonctionnel-athlete.md](fonctionnel-athlete.md) | Espace athlète : ce qui existe et ce qui reste à faire |
| [fonctionnel-coach.md](fonctionnel-coach.md) | Espace coach : ce qui existe et ce qui reste à faire |
| [non-fonctionnel.md](non-fonctionnel.md) | Performance, disponibilité, hors ligne, observabilité, sauvegardes, sécurité, i18n, SEO / GEO |
| [affiliation-materiel.md](affiliation-materiel.md) | Pages matériel et liens affiliés : page rack, règles des pages suivantes |

Ces specs complètent les documents existants sans les remplacer :

- [`docs/play-store-compliance.md`](../play-store-compliance.md) : checklist opérationnelle Play Console ;
- [`docs/wear-os-testing.md`](../wear-os-testing.md) : procédure de test de la montre ;
- [`docs/deploiement-securite-2026-12.md`](../deploiement-securite-2026-12.md) : ordre de déploiement des correctifs de sécurité (phases 1 et 2, actions Nhost et Cloudflare) et revue adverse du 18/12 ;
- [`docs/release-notes/2026-12-18-nightly.md`](../release-notes/2026-12-18-nightly.md) : notes de version de la nuit du 17 au 18/12/2026 et procédure de déploiement ;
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
| `PERF`, `DISP`, `OFF`, `OBS`, `BKP`, `NFSEC`, `I18N`, `SEO` | non-fonctionnel.md |
| `AFF` | affiliation-materiel.md |

### Statut (constaté dans le code)

| Statut | Signification |
|--------|---------------|
| **fait** | Implémenté. Le chemin de fichier ou la route est cité. |
| **partiel** | Une partie existe. L'écart est décrit. |
| **à faire** | Rien dans le code. |

Dans les critères d'acceptation, `[x]` signale un critère vérifié dans le code, `[ ]` un critère qui reste à faire.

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

## Livré dans la nuit du 17 au 18/12/2026

Vérifié dans le code de `chore/nightly-qol-2026-12-18`. Détail et déploiement : [notes de version](../release-notes/2026-12-18-nightly.md).

| Fonction | Exigence | Statut |
|----------|----------|--------|
| Import Hevy / Strong avec revue des exercices et doublons ignorés | SPEC-ATH-003 | fait |
| Objectif calorique adaptatif (carte « Ajuster mon objectif ») | SPEC-ATH-015 | partiel (envoi au coach) |
| Export RGPD en libre-service (ZIP JSON + CSV) | SPEC-RGPD-004, SPEC-ATH-012 | fait (restes listés) |
| Suppression de compte complète (Stripe, fichiers) + page publique | SPEC-RGPD-005, SPEC-STORE-005, SPEC-ATH-021 | partiel / fait |
| Consentement explicite aux données de santé (Health Connect) | SPEC-RGPD-002 | partiel |
| Centre d'aide athlète (`/help/athlete`) | SPEC-ATH-019 | fait |
| Centre d'aide coach (`/help/coach`) et liens « ? » | SPEC-COACH-009 | fait |
| Catalogue générique RCoach d'aliments du sportif | SPEC-ATH-020 | fait |
| Calories d'un repas par photo (ajouté le 22/12/2026) | SPEC-ATH-022 | fait (précision réelle à mesurer) |
| Stats au poids du corps et max de reps (ajouté le 25/12/2026) | SPEC-ATH-024 | fait |
| Récap de la semaine à partager (ajouté le 28/12/2026) | SPEC-ATH-025 | fait, sauf le contrôle sur un appareil Android réel |
| Annonce plein écran du métabolisme estimé (ajouté le 28/12/2026) | SPEC-ATH-026 | fait |
| Bloc « Qui a besoin de vous » (watchlist coach) | SPEC-COACH-011 | partiel (sans alertes envoyées) |
| Bilan de la semaine sur la fiche client et vue « Bilans de la semaine » multi-clients | SPEC-COACH-010 | partiel (pas de commentaire envoyé à l'athlète) |
| Section Rétention des statistiques coach | SPEC-COACH-015 | partiel (CA, cohortes) |
| App montre : robustesse, accessibilité, confort | SPEC-ATH-009, SPEC-WEAR-001 | partiel |
| Correctifs de l'audit sécurité, phase 1 | SPEC-SEC-005 | partiel (phase 2 à déployer) |
| Accessibilité (contrastes, focus, graphiques, cibles 44 px, `jsx-a11y` en erreur) | SPEC-A11Y-002 | partiel |
| Audit axe-core WCAG 2.1 AA des pages clés et parcours critiques (clair/sombre, desktop/mobile) | SPEC-A11Y-001 | fait |
| Mention « estimation » à côté des chiffres calculés (objectif calorique, masse grasse, estimation IA d'un repas, projection de poids) | SPEC-LEGAL-004 | fait |
| Garde-fous santé des objectifs : plancher 1 200 kcal (femme) / 1 500 kcal (homme **et sexe inconnu**, changement de comportement), perte ≤ 1 % du poids par semaine, objectif sous IMC 18,5 refusé | SPEC-LEGAL-004 | fait |
| Page publique `/legal/health-connect`, `READ_EXERCISE` retirée, inventaire des permissions testé | SPEC-STORE-001, SPEC-STORE-002 | fait (STORE-001 : reste le test manuel de refus) |
| Liste blanche des domaines tiers (unitaire + e2e), Gravatar et wger déclarés dans la politique | SPEC-RGPD-007 | partiel (région Nhost, DPA, Data safety, Gravatar à désactiver) |
| CI : budget de bundle gzip (`bundle-budgets.json`) | SPEC-PERF-002 | partiel (plafonds 150 / 250 Ko non atteints) |
| CI : scan de secrets gitleaks | SPEC-NFSEC-001 | partiel (procédure de rotation) |
| CI : job Android (APK debug téléphone et montre, tests Wear, cohérence des `versionCode`) | SPEC-DISP-003 | partiel (e2e et prérendu hors CI) |
| Programmes coach : duplication en brouillon, saisie rapide « séries × reps », Monter / Descendre, validation du nom | SPEC-COACH-005 | fait |
| Premier lancement guidé (coach sans client, athlète sur compte neuf) | SPEC-COACH-001, SPEC-ATH-001 | fait (exigences déjà faites, compléments non détaillés dans la spec) |
| Séance active : pré-remplissage des séries suivantes, ±2,5 kg / ±1 rep, repos visible hors de l'écran, « Séance reprise », récap hors ligne | SPEC-ATH-002 | fait (idem) |
| Journal alimentaire : macros restantes, « Copier le repas d'hier », quantité modifiée confirmée | SPEC-ATH-005 | fait (idem) |
| Démarrage athlète allégé ; jauge `Progress` à 3:1 | SPEC-PERF-003, SPEC-A11Y-002 | partiel |
| Prérendu avec cache Nhost et échec explicite ; FAQ des articles visible ; 3 articles pour les coachs | SPEC-SEO-001, SPEC-SEO-002 | fait |
| Modale du dessus qui ne ferme plus celle du dessous (`src/lib/ui/outside-dismiss.ts`) | — | correctif |
| SEO / GEO (prérendu vérifié, JSON-LD, llms.txt, catalogue, calculateurs, blog) | SPEC-SEO-001 à 003 | fait |

## Reste à faire, par priorité

Liste consolidée des exigences `partiel` ou `à faire`, avec l'écart principal. Le détail est dans chaque fichier.

### P0 — avant la prochaine publication en production

| Exigence | Ce qui manque |
|----------|---------------|
| SPEC-SEC-005 | Déployer la phase 1, puis la phase 2 (`nightly/security-phase2`, remise à jour à 3 h, à re-fusionner avec l'état final avant déploiement) après adoption de la nouvelle APK. Ré-authentification avant `account-delete` ; « Restaurer » un client archivé rouvre son profil au coach. |
| SPEC-RGPD-002 | Consentement santé seulement pour Health Connect : rien pour le poids et la nutrition, pas de table versionnée, pas de contrôle dans les permissions `insert`. |
| SPEC-RGPD-005 | Règle pour l'identité saisie par le coach (`coach_clients`), liste des données conservées (facturation), test « aucune ligne résiduelle ». |
| SPEC-RGPD-007 | Région Nhost exacte dans la politique, DPA archivés, Data safety (Resend). Liste blanche des domaines et tests unit/e2e faits. Validation DPO de Gravatar, wger et ML Kit (ML Kit cité nulle part) ; désactiver Gravatar dans Nhost Auth et vider les `avatar_url` existants par migration ; Cloudflare Web Analytics à déclarer s'il est actif, sinon à retirer de la CSP avec Google Fonts. |
| SPEC-RGPD-009 | FC visible du coach sans opt-in, nutrition lisible par les amis, FC publiée sur le lien de partage sans option. |
| SPEC-RGPD-011 | Art. 9 non nommé, durées non chiffrées, pas de contact vie privée dédié. |
| SPEC-STORE-001, 003, 004 | Test manuel du refus de permission Health Connect, formulaires Health apps et Data safety dans la Play Console, FC dans le fil et sur le lien public (SPEC-RGPD-009). Tableau des permissions, retrait de `READ_EXERCISE` et page `/legal/health-connect` faits. |
| SPEC-STORE-005 | Renseigner `https://rcoach.fr/legal/suppression-compte` dans la Play Console (action manuelle). |
| SPEC-STORE-006 | Notifications temps réel Google Play (RTDN) absentes. |
| SPEC-LEGAL-001, 002 | Variables `VITE_LEGAL_*` (directeur, hébergeurs, médiateur) à renseigner au build ; identité de l'EI ; prix et case de renonciation à la rétractation. ⚖️ |
| SPEC-SEC-001 | Refresh token toujours en clair dans les Preferences (seule l'exclusion des sauvegardes est faite). |
| SPEC-DISP-002 | `down.sql` testés, contrôle des opérations GraphQL de l'APK N-2. |
| SPEC-BKP-001 | Sauvegardes Nhost à vérifier et documenter. |
| SPEC-NFSEC-001 | Procédure de rotation (dont `NHOST_JWT_SECRET`), contrôle que le secret admin n'est pas dans `dist/`. Scan gitleaks en CI fait. |

### P1 — sous 3 mois

| Exigence | Ce qui manque |
|----------|---------------|
| SPEC-RGPD-001, 003, 006, 008, 010, 012, 013, 014 | Registre, versions des CGU, purges planifiées (aucun cron trigger), garde-fous HDS, DPA coach, âge à l'inscription, procédure de violation, AIPD. ⚖️ |
| SPEC-STORE-008 | Agents : scopes santé en clair et journal visible. |
| SPEC-WEAR-001 | Mode ambiant, captures store, test sur vraie montre. |
| SPEC-A11Y-002 | Information portée par la couleur à auditer (niveau de risque client, statut de facturation) ; audit exhaustif des cibles tactiles de 44 px. |
| SPEC-SEC-002, 003, 004 | CSP à passer en mode bloquant (avec `report-to`), HSTS `includeSubDomains`, CORS en liste blanche, contrôles MASVS restants. |
| SPEC-PERF-001, 002, 003 | Lighthouse CI ; JS initial ≤ 150 Ko (marketing) et ≤ 250 Ko (`/app`) non atteint (budget en CI fait) ; mesures de réactivité. |
| SPEC-DISP-003 | e2e Playwright et prérendu en CI, suivi de la durée du build Cloudflare Pages. Builds Gradle et contrôle des `versionCode` faits. |
| SPEC-OBS-001, SPEC-NFSEC-002 | Suivi des erreurs, revue de sécurité périodique datée. |
| SPEC-ATH-013, 014, 017 | Rappels intelligents, hors ligne complet, check-in hebdomadaire. |
| SPEC-COACH-010, 011, 013, 014 | Commentaire du coach envoyé avec le bilan, alertes envoyées et configurables, messagerie, check-ins. |
| SPEC-COACH-018 | Colonnes `equipment` / `tracking_mode` des lignes de prescription (migration, permissions, trigger de fusion), choix de l'équipement dans l'éditeur, badge « Équipement changé ». Le client est prêt. |
| SPEC-SEO-004 | Robots IA bloqués par Cloudflare (AI Crawl Control) alors que `robots.txt` les autorise (action manuelle). |

### P2 — souhaitable

SPEC-ATH-015 (envoi de la proposition au coach), SPEC-ATH-016, SPEC-ATH-018, SPEC-COACH-012, SPEC-COACH-015 (chiffre d'affaires, cohortes), SPEC-COACH-016, SPEC-COACH-017, SPEC-A11Y-003, SPEC-LEGAL-003, SPEC-DISP-001, SPEC-OBS-002, SPEC-OBS-003, SPEC-BKP-002, SPEC-I18N-001.

## Maintenance

- Une PR qui implémente une exigence met à jour son statut et le chemin de fichier.
- Une PR qui ajoute une nouvelle donnée personnelle (colonne, table, appel à un tiers) met à jour le registre des traitements ([conformite-rgpd-donnees-sante.md §3](conformite-rgpd-donnees-sante.md#3-registre-des-traitements)) et, si besoin, la politique de confidentialité `src/content/legal/privacy.ts`.
- Une PR qui ajoute un sous-traitant met à jour le §6 (sous-traitants) du même fichier, la politique de confidentialité et le formulaire Data safety.
