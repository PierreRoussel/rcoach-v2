# Déploiement des correctifs de sécurité de décembre 2026

Ce document dit dans quel ordre déployer les correctifs de l'audit de sécurité du 17/12/2026 et de la revue qui a suivi, sans casser l'APK déjà installé.

## Le problème

L'APK Android embarque son front (`dist` copié par Capacitor, sans `server.url`). Après le déploiement, un téléphone qui n'a pas mis l'application à jour continue d'exécuter l'**ancien front** contre la **nouvelle metadata Hasura**.

Les migrations sont additives (colonne nullable, fonctions, trigger) : elles ne cassent rien. La metadata, elle, retire des droits dont l'ancien front a besoin :

| # | Droit retiré | Ce que l'ancien front casse |
|---|---|---|
| R1 | Lecture anonyme du bucket `feed-photos` | Photos du fil (affichées par URL anonyme `<img src>`) |
| R2 | Annuaire des profils (`friend_code` non nul) | Ajout d'un ami par code : « Code ami introuvable » |
| R3 | Lecture anonyme de `workouts`, `workout_exercises`, `sets` par jeton | Page `/share/workout/…` des anciens bundles |

D'où un déploiement en **deux phases**.

## Phase 1 : branche `nightly/review-fixes`

Cette branche est fusionnée dans `chore/nightly-qol-2026-12-18` : la phase 1 correspond à l'état final de cette branche. Procédure complète, avec les migrations du catalogue d'aliments et les actions manuelles : [`docs/release-notes/2026-12-18-nightly.md`](release-notes/2026-12-18-nightly.md).

La metadata garde les droits de compatibilité, réduits au strict nécessaire pour l'ancien front. Chacun porte le commentaire « Compat APK <= version actuelle, retirer en phase 2 ». Le test `security-compat-phase1.test.ts` les figeait jusqu'à la phase 2.

| # | Droit gardé | Restriction |
|---|---|---|
| R1 | `storage.files`, rôle `public` : `feed-photos` | Seulement les fichiers rattachés à une publication du fil (`feed_posts`). Les fichiers orphelins restent privés. |
| R2 | `profiles`, rôle `user` : branche `friend_code _is_null: false` | Aucune possible : l'ancien front filtre lui-même par code. L'annuaire reste ouvert pendant la phase 1. |
| R3 | Rôle `public` sur `workouts`, `workout_exercises`, `sets`, plus les branches « séance partagée » de `exercises` et `profiles` | Seulement les colonnes de l'ancienne requête `GetSharedWorkoutByToken`. Pas de fréquence cardiaque (`workout_heart_rate` reste fermé) ni de `sets.completed_at` : l'ancien front tolère l'échec de sa requête « story ». |

Le nouveau front n'utilise aucun de ces droits. Il passe par `get_shared_workout`, `find_friend_profile` et le téléchargement authentifié des photos. Il fonctionne donc avec la metadata de phase 1 comme avec celle de phase 2.

Les autres correctifs (S1, F12, S2, C1, H3, H4 côté utilisateur connecté…) s'appliquent dès la phase 1.

## Phase 2 : fermeture des droits de compatibilité

Décidée par le propriétaire le 28/12/2026. **Un seul commit** (« phase 2 ») retire R1, R2 et R3 de la metadata. La branche `nightly/security-phase2` est abandonnée. L'état strict est figé par `src/lib/permissions/security-phase2.test.ts`.

**Effet sur les APK antérieures à la 1.3.0**, sans plantage : photos du fil absentes, « Code ami introuvable » à l'ajout d'un ami, anciens liens `/share/workout/…` illisibles dans l'application (ils marchent sur le web). La 1.3.0 et les suivantes n'utilisent aucun de ces droits.

Vérifié sur le front actuel :

- séance partagée (page web, story, aperçu des robots) : `get_shared_workout` ;
- ajout d'ami : `find_friend_profile` ;
- photos du fil : téléchargées avec la session ;
- partage de modèle (`/share/template/…`) : droits `public` sur les modèles, inchangés ;
- pages `/modeles-seance` : elles lisaient une partie des noms d'exercices par le droit R3. Ce droit est remplacé par une règle explicite, limitée aux exercices du catalogue des séances publiées et gratuites.

Effet accepté : dans la revue admin des exercices modifiés et la validation des noms d'aliments, le nom de l'auteur n'apparaît plus s'il n'est ni ami ni client (« Modifié par un utilisateur »).

Retour arrière : annuler ce seul commit (`git revert`) et redéployer la metadata. Aucune migration n'est liée.

## Ordre de déploiement

1. **Migrations SQL** (Nhost) : `health_data_consent`, `friendships_status_guard`, `find_friend_profile`, `get_shared_workout`. Elles sont additives et sans effet sur l'ancien front.
2. **Functions Nhost** : `account-delete`, `coach-invite`, `enrich-exercise-content`, `stripe-checkout`.
3. **Metadata de phase 1, puis front web dans la même fenêtre** (Cloudflare Pages, avec l'edge function OG `functions/_share/workout-og-edge.ts`).
   - Front avant metadata : `find_friend_profile`, `get_shared_workout` et `record_health_data_consent` sont introuvables. Le nouveau front a un repli pour les deux premiers.
   - Metadata avant front : sans effet, grâce aux droits de compatibilité.
4. **APK et Wear** : publication sur le Play Store dès que possible.
5. **Metadata de phase 2** : appliquée au merge sur `main` (voir ci-dessus).

Retour arrière : la metadata de phase 1 se réapplique sans risque. Les migrations ont un `down.sql`, mais il n'y a pas de raison d'y revenir.

## Actions hors code

### Nhost

- **`NHOST_JWT_SECRET` (H3)** : vérifier son `type` en production, avant le déploiement des functions. Le code refuse maintenant une clé asymétrique utilisée comme secret HMAC. Si le projet est en RS256, les functions qui vérifient un jeton renverront 401 tant que la configuration n'est pas corrigée.
- **Nettoyage des données** : à faire par une **migration dédiée**, jamais par du SQL manuel en console. Commencer par un contrôle en lecture, puis écrire la migration de correction si besoin :
  - amitiés `accepted` créées directement par le demandeur (C1) ;
  - exercices `is_public` dont `created_by` n'est pas nul (C2) : `SELECT id, name, created_by FROM exercises WHERE is_public AND created_by IS NOT NULL` ;
  - fiches `foods` Open Food Facts sans `user_id`, créées récemment, sans `barcode` ni `off_product_id` (M2).

### Cloudflare

- **Purge du cache** des URL `feed-photos` après la phase 2, si un cache CDN se trouve devant le stockage Nhost. Contrôler aussi les accès anonymes à ces fichiers dans les logs du stockage.
- **CSP** : la politique ne bloque plus rien d'utile (vérifiée en mode bloquant le 28/12/2026 sur un build local : pages publiques, connexion, espace athlète, scanner, lecture d'étiquette). Elle reste en `Content-Security-Policy-Report-Only` pour une seule raison : Cloudflare injecte dans chaque page un script inline au contenu variable (**JavaScript Detections**, réglages anti-bots). Pour passer en mode bloquant : désactiver cette option dans Cloudflare, vérifier que le HTML servi ne contient plus `challenge-platform`, puis renommer l'en-tête en `Content-Security-Policy`.
- **Robots IA** : le réglage Cloudflare « Block AI bots » / AI Crawl Control renvoie 403 à PerplexityBot, GPTBot, ClaudeBot et CCBot, alors que `robots.txt` les autorise. Autoriser au moins PerplexityBot (indexation, pas entraînement) dans le tableau de bord Cloudflare.

## Points résiduels acceptés

- **Oracle d'existence d'email** : `find_friend_profile` renvoie l'identifiant d'un compte trouvé par email exact. L'existence du compte reste donc déductible, dans la limite de 30 recherches par heure et par compte. Nom, avatar et code ami ne sont plus renvoyés. À mentionner dans le registre RGPD.
- **Modèles de séance partagés** : lus directement par le rôle `public`. À passer par une fonction dédiée, comme les séances, dans une version compatible avec les APK installées.

## Revue adverse du 18/12/2026 (code ajouté après l'audit)

Périmètre : `git diff origin/main...chore/nightly-qol-2026-12-18`, en priorité ce qui a été écrit après l'audit du 17/12 : function `account-delete` (`functions/_account/`), export RGPD, migrations `1766*` et metadata, requêtes coach (rétention, bilan, « Qui a besoin de vous »), import d'historique, rendu de contenu, stockage local.

### Corrigé

| Gravité | Constat | Correctif |
|---|---|---|
| Moyenne | `rcoach:health_data_consent_at` (consentement aux données de santé, RGPD art. 9) n'est ni propre au compte ni purgé à la déconnexion. Sur un appareil partagé, le compte suivant en hérite, et l'horodatage d'autrui part dans **son** export RGPD (`local_health_data_consent_at`). L'historique de recherche d'aliments (`food-search-history:<id>`) et la décision d'objectif adaptatif (`adaptive-calorie-target:<id>`) restaient aussi sur l'appareil. | Clés ajoutées à la purge de `src/lib/auth/sign-out.ts` (déconnexion et suppression de compte). Test : `sign-out.test.ts`. |
| Basse | `feed_posts.photo_file_id` n'était pas contrôlé à l'insertion. Un ami qui voit une photo connaît son identifiant ; il la rattache à sa propre publication, et la règle de lecture de `storage.files` l'ouvre alors à **ses** amis (et en anonyme tant que la compat R1 de phase 1 existe). | Check d'insertion : fichier du bucket `feed-photos` téléversé par l'auteur (relation manuelle `photo_file` vers `storage.files`, metadata additive). Ancien et nouveau front téléversent toujours la photo avant de publier. Test : `feed-posts-permissions.test.ts`. |
| Basse | Coach, « Restaurer » un client parti : l'athlète restait rattaché à la relation repassée en attente. | Migration `1766300100000_coach_client_restore_guard` : l'athlète est détaché et doit accepter de nouveau. Aucune donnée existante modifiée. Test : `coach-restore-guard.test.ts`. |

### Laissé, à traiter

| Gravité | Constat | Piste |
|---|---|---|
| Basse | **`account-delete` sans ré-authentification.** Un jeton d'accès valide (XSS, téléphone déverrouillé) suffit à supprimer le compte définitivement. C'était déjà le cas avec la mutation `delete_my_account`. | Exiger un jeton récent (`iat` < 5 min) dans la function, après une reconnexion ou une confirmation par email côté client. Retirer ensuite `delete_my_account` du rôle `user`, en phase 2 (l'ancien APK l'appelle). |
| Basse | **Export RGPD sur Android.** L'archive reste dans `cache/exports` jusqu'à l'export suivant, même après la déconnexion. Le dossier est privé à l'application et le cache est exclu des sauvegardes. | Méthode `clear` dans `CacheFilePlugin`, appelée par `clearLocalUserData`. |
| Info | Hors périmètre de la nuit (préexistant) : `foods`, select `user` avec `source IN (…, user)`. Les aliments personnels de tous les comptes sont lisibles par tous, avec leur `user_id`. | Branche `user_id = moi` pour `source = user`. Il faut d'abord vérifier ce que la recherche « communauté » doit montrer. |

### Vérifié sans problème

- **`account-delete`** :
  - Le JWT est vérifié. L'utilisateur vient du jeton, jamais du corps de la requête.
  - `delete_my_account` est appelée avec le jeton de l'utilisateur : on ne supprime que soi-même.
  - `subscriptions.provider_ref` n'est modifiable par aucun rôle client : impossible de faire résilier l'abonnement Stripe d'un autre compte.
  - Ordre des opérations : résiliation programmée, puis suppression, puis résiliation immédiate. Un échec de suppression annule la résiliation programmée.
  - Les messages d'erreur sont fixes et en français. Le détail ne va que dans les journaux serveur.
  - Rejeu sans effet. CORS sans credentials : le jeton bearer exclut le CSRF.
- **Export RGPD** :
  - Chaque requête filtre sur l'`id` de la session : aucune donnée d'athlète, d'ami ou de coach.
  - Noms de fichiers fixes dans le ZIP.
  - Cellules CSV neutralisées contre l'injection de formule.
  - Le plugin Android assainit le nom du fichier : pas de traversée de chemin.
- **Migrations `1766*`** :
  - Elles sont additives.
  - Les fonctions `SECURITY DEFINER` ont `SET search_path = public` et un `REVOKE … FROM PUBLIC`.
  - Le trigger `friendships` n'est pas contournable par le rôle `user`.
  - Le catalogue `rcoach` n'est pas insérable par un utilisateur : `catalog_slug` n'est pas une colonne permise.
  - L'ancien front ne lit jamais la source `rcoach`.
- **Requêtes coach** (rétention, bilan de la semaine, « Qui a besoin de vous ») : les filtres côté client ne sont qu'un confort. Hasura limite séances, repas et programmes aux relations `active`.
- **Import d'historique** : `exercise_import_aliases` est limité à l'utilisateur. La copie locale est purgée à la déconnexion.
- **Rendu** :
  - Le JSON-LD est échappé (`serializeJsonLd`).
  - Aucun `dangerouslySetInnerHTML` sur un contenu utilisateur.
  - Le MDX d'aide et du blog vient du dépôt.
  - Les noms d'aliments et d'exercices passent par React.
