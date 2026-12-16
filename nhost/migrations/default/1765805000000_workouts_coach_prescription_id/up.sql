-- Audit P0-04 : lien séance réalisée ↔ prescription coach.
ALTER TABLE public.workouts
  ADD COLUMN IF NOT EXISTS coach_prescription_id UUID
    REFERENCES public.coach_prescriptions(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS workouts_coach_prescription_idx
  ON public.workouts (coach_prescription_id)
  WHERE coach_prescription_id IS NOT NULL;
