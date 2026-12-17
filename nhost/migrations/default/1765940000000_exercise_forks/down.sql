DROP FUNCTION IF EXISTS public.admin_reject_exercise_fork(uuid);
DROP FUNCTION IF EXISTS public.admin_approve_exercise_fork(uuid);
DROP FUNCTION IF EXISTS public._exercise_catalog_snapshot(public.exercises);
DROP TABLE IF EXISTS public.exercise_catalog_changes;
DROP TRIGGER IF EXISTS exercises_fork_guard ON public.exercises;
DROP FUNCTION IF EXISTS public.exercises_fork_guard();
DROP INDEX IF EXISTS public.exercises_fork_status_idx;
DROP INDEX IF EXISTS public.exercises_one_active_fork_per_user;
ALTER TABLE public.exercises DROP CONSTRAINT IF EXISTS exercises_fork_status_valid;
ALTER TABLE public.exercises
  DROP COLUMN IF EXISTS fork_reviewed_at,
  DROP COLUMN IF EXISTS fork_status,
  DROP COLUMN IF EXISTS forked_from_id;
