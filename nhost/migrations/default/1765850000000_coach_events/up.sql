-- P1-12 : notifications in-app du coach (acceptation, fin de relation, séance faite).
-- Alimentées par triggers ; le coach lit et marque comme lues (read_at).
CREATE TABLE IF NOT EXISTS public.coach_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  coach_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  athlete_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('accepted', 'relation_ended', 'workout_completed')),
  workout_id UUID REFERENCES public.workouts(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  read_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS coach_events_coach_unread_idx
  ON public.coach_events (coach_id, created_at DESC)
  WHERE read_at IS NULL;

CREATE OR REPLACE FUNCTION public.coach_clients_emit_event()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.athlete_id IS NOT NULL
     AND OLD.status <> 'active' AND NEW.status = 'active' THEN
    INSERT INTO public.coach_events (coach_id, athlete_id, kind)
    VALUES (NEW.coach_id, NEW.athlete_id, 'accepted');
  ELSIF TG_OP = 'UPDATE' AND OLD.status = 'active' AND NEW.status <> 'active'
     AND OLD.athlete_id IS NOT NULL THEN
    INSERT INTO public.coach_events (coach_id, athlete_id, kind)
    VALUES (OLD.coach_id, OLD.athlete_id, 'relation_ended');
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS coach_clients_events ON public.coach_clients;
CREATE TRIGGER coach_clients_events
AFTER UPDATE OF status, athlete_id ON public.coach_clients
FOR EACH ROW
EXECUTE FUNCTION public.coach_clients_emit_event();

CREATE OR REPLACE FUNCTION public.workouts_emit_coach_event()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  INSERT INTO public.coach_events (coach_id, athlete_id, kind, workout_id)
  SELECT cc.coach_id, NEW.user_id, 'workout_completed', NEW.id
  FROM public.coach_clients cc
  WHERE cc.athlete_id = NEW.user_id AND cc.status = 'active';
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS workouts_coach_events ON public.workouts;
CREATE TRIGGER workouts_coach_events
AFTER INSERT ON public.workouts
FOR EACH ROW
EXECUTE FUNCTION public.workouts_emit_coach_event();
