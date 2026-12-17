-- RS-P2-02 : fin de séance cohérente (jamais avant le début, au plus 24 h après).
-- NOT VALID : les lignes historiques ne sont pas revalidées, seules les nouvelles
-- écritures sont contrôlées (le client borne déjà endedAt, active-store).
ALTER TABLE public.workouts
  DROP CONSTRAINT IF EXISTS workouts_duration_bounds;
ALTER TABLE public.workouts
  ADD CONSTRAINT workouts_duration_bounds
    CHECK (
      ended_at IS NULL
      OR (ended_at >= started_at AND ended_at <= started_at + interval '24 hours')
    ) NOT VALID;
