-- RS-P0-01 : enregistrement de séance idempotent.
-- `client_id` est généré par l'app au démarrage de la séance et conservé dans le
-- brouillon et la file hors ligne. Unicité par utilisateur : un rejeu (réponse
-- perdue après un insert réussi) échoue sur la contrainte au lieu de dupliquer
-- la séance, et l'identifiant d'un autre utilisateur n'interfère jamais.
ALTER TABLE public.workouts
  ADD COLUMN IF NOT EXISTS client_id UUID;

ALTER TABLE public.workouts
  ADD CONSTRAINT workouts_user_client_id_key UNIQUE (user_id, client_id);
