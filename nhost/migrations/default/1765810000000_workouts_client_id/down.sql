ALTER TABLE public.workouts DROP CONSTRAINT IF EXISTS workouts_user_client_id_key;
ALTER TABLE public.workouts DROP COLUMN IF EXISTS client_id;
