CREATE TABLE public.coach_prescriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  coach_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  athlete_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  workout_template_id UUID REFERENCES public.workout_templates(id) ON DELETE SET NULL,
  program_day_id UUID REFERENCES public.program_days(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  starts_on DATE,
  duration_weeks INT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX coach_prescriptions_coach_idx
  ON public.coach_prescriptions (coach_id, created_at DESC);

CREATE INDEX coach_prescriptions_athlete_idx
  ON public.coach_prescriptions (athlete_id, created_at DESC)
  WHERE athlete_id IS NOT NULL;

CREATE TABLE public.coach_prescription_exercises (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  prescription_id UUID NOT NULL
    REFERENCES public.coach_prescriptions(id) ON DELETE CASCADE,
  sort_order INT NOT NULL DEFAULT 0,
  exercise_id UUID NOT NULL REFERENCES public.exercises(id) ON DELETE RESTRICT,
  template_exercise_id UUID REFERENCES public.workout_template_exercises(id) ON DELETE SET NULL,
  coach_comment TEXT,
  illustration_file_id UUID,
  illustration_source TEXT
    CHECK (
      illustration_source IS NULL
      OR illustration_source IN ('catalog_demo', 'catalog_poster', 'coach_upload')
    )
);

CREATE INDEX coach_prescription_exercises_prescription_idx
  ON public.coach_prescription_exercises (prescription_id, sort_order);

CREATE TABLE public.coach_prescription_sets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  prescription_exercise_id UUID NOT NULL
    REFERENCES public.coach_prescription_exercises(id) ON DELETE CASCADE,
  set_index INT NOT NULL,
  weight_kg NUMERIC(6, 2),
  reps INT,
  rest_seconds INT NOT NULL DEFAULT 90,
  set_type TEXT NOT NULL DEFAULT 'normal'
    CHECK (set_type IN ('normal', 'warmup', 'failure')),
  target_rpe NUMERIC(3, 1)
);

CREATE UNIQUE INDEX coach_prescription_sets_exercise_set_idx
  ON public.coach_prescription_sets (prescription_exercise_id, set_index);