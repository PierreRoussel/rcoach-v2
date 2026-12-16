-- Bibliothèque coach : un modèle de séance « coach » sert à construire des programmes
-- et n'apparaît pas dans les séances perso de l'app athlète.
ALTER TABLE public.workout_templates
  ADD COLUMN IF NOT EXISTS scope TEXT NOT NULL DEFAULT 'personal';

ALTER TABLE public.workout_templates
  DROP CONSTRAINT IF EXISTS workout_templates_scope_check;
ALTER TABLE public.workout_templates
  ADD CONSTRAINT workout_templates_scope_check CHECK (scope IN ('personal', 'coach'));

-- Les modèles déjà posés dans un programme coach rejoignent la bibliothèque coach
-- s'ils n'ont jamais servi à une séance perso de leur auteur.
UPDATE public.workout_templates wt
SET scope = 'coach'
WHERE wt.scope = 'personal'
  AND EXISTS (
    SELECT 1
    FROM public.program_sessions ps
    JOIN public.programs p ON p.id = ps.program_id
    WHERE ps.workout_template_id = wt.id
      AND p.coach_id = wt.user_id
  )
  AND NOT EXISTS (
    SELECT 1 FROM public.workouts w
    WHERE w.workout_template_id = wt.id AND w.user_id = wt.user_id
  );

CREATE INDEX IF NOT EXISTS workout_templates_user_scope_idx
  ON public.workout_templates (user_id, scope, updated_at DESC);
