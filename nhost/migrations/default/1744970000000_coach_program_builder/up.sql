ALTER TABLE public.programs
  ADD COLUMN IF NOT EXISTS athlete_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS duration_weeks INT,
  ADD COLUMN IF NOT EXISTS start_date DATE,
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'draft';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'programs_status_check'
  ) THEN
    ALTER TABLE public.programs
      ADD CONSTRAINT programs_status_check
      CHECK (status IN ('draft', 'active', 'completed'));
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.program_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  program_id UUID NOT NULL REFERENCES public.programs(id) ON DELETE CASCADE,
  week_index INT NOT NULL,
  day_of_week INT NOT NULL,
  workout_template_id UUID NOT NULL REFERENCES public.workout_templates(id) ON DELETE RESTRICT,
  sort_order INT NOT NULL DEFAULT 0,
  template_snapshot JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT program_sessions_day_of_week_check
    CHECK (day_of_week >= 0 AND day_of_week <= 6)
);

CREATE INDEX IF NOT EXISTS program_sessions_program_week_idx
  ON public.program_sessions (program_id, week_index, day_of_week);

CREATE UNIQUE INDEX IF NOT EXISTS program_sessions_slot_unique_idx
  ON public.program_sessions (program_id, week_index, day_of_week, sort_order);

ALTER TABLE public.workout_template_sets
  ADD COLUMN IF NOT EXISTS target_rpe NUMERIC(3, 1);

ALTER TABLE public.workouts
  ADD COLUMN IF NOT EXISTS coach_program_id UUID REFERENCES public.programs(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS program_session_id UUID REFERENCES public.program_sessions(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS workouts_coach_program_idx
  ON public.workouts (coach_program_id);

CREATE INDEX IF NOT EXISTS workouts_program_session_idx
  ON public.workouts (program_session_id);