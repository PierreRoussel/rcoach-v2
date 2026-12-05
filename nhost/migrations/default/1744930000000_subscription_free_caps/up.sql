-- Server-side free caps (mirror src/lib/subscription/entitlements.ts):
-- FREE_WORKOUT_TEMPLATES = 6, FREE_ACTIVE_PROGRAMS = 1.

CREATE OR REPLACE FUNCTION public.user_has_active_premium(p_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.subscriptions AS s
    WHERE s.user_id = p_user_id
      AND public.subscription_is_premium_active(s.tier, s.status, s.current_period_end)
  );
$$;

CREATE OR REPLACE FUNCTION public.enforce_free_workout_template_cap()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  template_count integer;
BEGIN
  IF public.user_has_active_premium(NEW.user_id) THEN
    RETURN NEW;
  END IF;

  SELECT count(*)::integer
  INTO template_count
  FROM public.workout_templates
  WHERE user_id = NEW.user_id;

  IF template_count >= 6 THEN
    RAISE EXCEPTION 'free_template_cap_reached'
      USING ERRCODE = 'P0001',
            HINT = 'Premium requis pour plus de 6 modèles de séance.';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_free_workout_template_cap ON public.workout_templates;
CREATE TRIGGER trg_enforce_free_workout_template_cap
  BEFORE INSERT ON public.workout_templates
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_free_workout_template_cap();

CREATE OR REPLACE FUNCTION public.enforce_free_active_program_cap()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  active_count integer;
BEGIN
  IF NEW.is_active IS NOT TRUE THEN
    RETURN NEW;
  END IF;

  IF public.user_has_active_premium(NEW.user_id) THEN
    RETURN NEW;
  END IF;

  SELECT count(*)::integer
  INTO active_count
  FROM public.scheduled_sessions
  WHERE user_id = NEW.user_id
    AND is_active = true
    AND (TG_OP = 'INSERT' OR id <> NEW.id);

  IF active_count >= 1 THEN
    RAISE EXCEPTION 'free_active_program_cap_reached'
      USING ERRCODE = 'P0001',
            HINT = 'Premium requis pour plus d’un programme actif.';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_free_active_program_cap ON public.scheduled_sessions;
CREATE TRIGGER trg_enforce_free_active_program_cap
  BEFORE INSERT OR UPDATE OF is_active ON public.scheduled_sessions
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_free_active_program_cap();
