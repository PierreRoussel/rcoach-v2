DROP INDEX IF EXISTS public.workouts_coach_prescription_idx;
ALTER TABLE public.workouts DROP COLUMN IF EXISTS coach_prescription_id;
