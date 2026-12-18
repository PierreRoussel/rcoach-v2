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

La metadata garde les droits de compatibilité, réduits au strict nécessaire pour l'ancien front. Chacun porte le commentaire « Compat APK <= version actuelle, retirer en phase 2 ». Le test `src/lib/permissions/security-compat-phase1.test.ts` les fige.

| # | Droit gardé | Restriction |
|---|---|---|
| R1 | `storage.files`, rôle `public` : `feed-photos` | Seulement les fichiers rattachés à une publication du fil (`feed_posts`). Les fichiers orphelins restent privés. |
| R2 | `profiles`, rôle `user` : branche `friend_code _is_null: false` | Aucune possible : l'ancien front filtre lui-même par code. L'annuaire reste ouvert pendant la phase 1. |
| R3 | Rôle `public` sur `workouts`, `workout_exercises`, `sets`, plus les branches « séance partagée » de `exercises` et `profiles` | Seulement les colonnes de l'ancienne requête `GetSharedWorkoutByToken`. Pas de fréquence cardiaque (`workout_heart_rate` reste fermé) ni de `sets.completed_at` : l'ancien front tolère l'échec de sa requête « story ». |

Le nouveau front n'utilise aucun de ces droits. Il passe par `get_shared_workout`, `find_friend_profile` et le téléchargement authentifié des photos. Il fonctionne donc avec la metadata de phase 1 comme avec celle de phase 2.

Les autres correctifs (S1, F12, S2, C1, H3, H4 côté utilisateur connecté…) s'appliquent dès la phase 1.

## Phase 2 : branche `nightly/security-phase2`

Un seul commit, qui retire les droits de compatibilité et le test associé. C'est l'état strict visé par l'audit.

À déployer **quelques semaines après** la publication de la nouvelle APK, quand la Play Console montre que la grande majorité des installations actives a la nouvelle version. Les APK restées en arrière perdent alors les photos du fil, l'ajout d'ami par code et l'ancienne page de partage. Ils ne plantent pas.

## Ordre de déploiement

1. **Migrations SQL** (Nhost) : `health_data_consent`, `friendships_status_guard`, `find_friend_profile`, `get_shared_workout`. Elles sont additives et sans effet sur l'ancien front.
2. **Functions Nhost** : `account-delete`, `coach-invite`, `enrich-exercise-content`, `stripe-checkout`.
3. **Metadata de phase 1, puis front web dans la même fenêtre** (Cloudflare Pages, avec l'edge function OG `functions/_share/workout-og-edge.ts`).
   - Front avant metadata : `find_friend_profile`, `get_shared_workout` et `record_health_data_consent` sont introuvables. Le nouveau front a un repli pour les deux premiers.
   - Metadata avant front : sans effet, grâce aux droits de compatibilité.
4. **APK et Wear** : publication sur le Play Store dès que possible.
5. **Quelques semaines plus tard : metadata de phase 2** (`nightly/security-phase2`).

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
- **CSP** : `public/_headers` l'envoie en `Content-Security-Policy-Report-Only`, sans `report-uri`, donc sans effet visible. Ajouter un point de collecte (`report-to`), observer une à deux semaines (web et APK), puis passer en `Content-Security-Policy`.
- **Robots IA** : le réglage Cloudflare « Block AI bots » / AI Crawl Control renvoie 403 à PerplexityBot, GPTBot, ClaudeBot et CCBot, alors que `robots.txt` les autorise. Autoriser au moins PerplexityBot (indexation, pas entraînement) dans le tableau de bord Cloudflare.

## Points résiduels acceptés

- **Oracle d'existence d'email** : `find_friend_profile` renvoie l'identifiant d'un compte trouvé par email exact. L'existence du compte reste donc déductible, dans la limite de 30 recherches par heure et par compte. Nom, avatar et code ami ne sont plus renvoyés. À mentionner dans le registre RGPD.
- **Phase 1** : l'annuaire des profils (R2) et les photos du fil rattachées à une publication (R1) restent lisibles comme avant le correctif, jusqu'à la phase 2.
