-- Séances collectives : appel, arrivée par QR, séance dans l'historique, ressenti, tâche planifiée.
-- Additif : deux colonnes facultatives sur workouts. Une ancienne app n'envoie ni l'une ni
-- l'autre ; ses séances sont rattachées par horaire.

ALTER TABLE public.workouts
  ADD COLUMN IF NOT EXISTS group_class_session_id uuid
    REFERENCES public.group_class_sessions (id) ON DELETE SET NULL,
  -- group_class_auto : créée par l'appel. group_class_replaced : état interne, le temps d'une
  -- transaction, quand une séance suivie prend la place de la séance automatique.
  ADD COLUMN IF NOT EXISTS source text
    CHECK (source IN ('group_class_auto', 'group_class_replaced'));

CREATE UNIQUE INDEX IF NOT EXISTS workouts_user_group_class_session_key
  ON public.workouts (user_id, group_class_session_id) WHERE group_class_session_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS workouts_group_class_session_idx
  ON public.workouts (group_class_session_id) WHERE group_class_session_id IS NOT NULL;

-- Ressenti : lisible par son auteur seul, d'où une table à part de workouts.
CREATE TABLE IF NOT EXISTS public.workout_feedback (
  workout_id uuid PRIMARY KEY REFERENCES public.workouts (id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  perceived_effort integer NOT NULL CHECK (perceived_effort BETWEEN 1 AND 10),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS workout_feedback_user_idx ON public.workout_feedback (user_id);

-- ---------------------------------------------------------------------------
-- Historique
-- ---------------------------------------------------------------------------

/* Cardio, ressenti et publication passent d'une séance à l'autre (la cible garde les siens). */
CREATE OR REPLACE FUNCTION public.gc_move_workout_extras(p_from uuid, p_to uuid)
RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  UPDATE public.workout_heart_rate SET workout_id = p_to WHERE workout_id = p_from
    AND NOT EXISTS (SELECT 1 FROM public.workout_heart_rate WHERE workout_id = p_to);
  UPDATE public.workout_feedback SET workout_id = p_to WHERE workout_id = p_from
    AND NOT EXISTS (SELECT 1 FROM public.workout_feedback WHERE workout_id = p_to);
  UPDATE public.feed_posts SET workout_id = p_to WHERE workout_id = p_from
    AND NOT EXISTS (SELECT 1 FROM public.feed_posts WHERE workout_id = p_to);
END;
$$;

/* Part du créneau couverte par une séance, de 0 à 1. */
CREATE OR REPLACE FUNCTION public.gc_overlap(
  p_start timestamptz, p_end timestamptz, p_slot_start timestamptz, p_slot_end timestamptz
)
RETURNS double precision
LANGUAGE sql IMMUTABLE AS $$
  SELECT GREATEST(0, extract(epoch FROM LEAST(p_end, p_slot_end) - GREATEST(p_start, p_slot_start)))
    / extract(epoch FROM p_slot_end - p_slot_start);
$$;

/* Présent et cours terminé : rattache une séance déjà enregistrée, sinon en crée une. */
CREATE OR REPLACE FUNCTION public.gc_create_history(p_booking uuid)
RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  b public.group_class_bookings;
  s public.group_class_sessions;
  v_title text;
  v_match uuid;
BEGIN
  -- Le verrou sur la réservation sérialise avec le trigger d'insertion de workouts.
  SELECT * INTO b FROM public.group_class_bookings WHERE id = p_booking FOR UPDATE;
  SELECT * INTO s FROM public.group_class_sessions WHERE id = b.session_id;
  IF b.status <> 'confirmed' OR b.attendance IS DISTINCT FROM 'present' OR b.history_opt_out
    OR b.history_dismissed_at IS NOT NULL OR s.status <> 'scheduled' OR s.ends_at > now()
    OR EXISTS (SELECT 1 FROM public.workouts w WHERE w.user_id = b.user_id AND w.group_class_session_id = s.id)
  THEN
    RETURN;
  END IF;

  SELECT w.id INTO v_match FROM public.workouts w
  WHERE w.user_id = b.user_id AND w.ended_at IS NOT NULL AND w.group_class_session_id IS NULL
    AND w.coach_program_id IS NULL AND w.program_session_id IS NULL AND w.coach_prescription_id IS NULL
    AND w.started_at < s.ends_at AND w.ended_at > s.starts_at
    AND public.gc_overlap(w.started_at, w.ended_at, s.starts_at, s.ends_at) >= 0.5
  ORDER BY public.gc_overlap(w.started_at, w.ended_at, s.starts_at, s.ends_at) DESC, w.id
  LIMIT 1;
  IF v_match IS NOT NULL THEN
    UPDATE public.workouts SET group_class_session_id = s.id WHERE id = v_match;
    RETURN;
  END IF;

  SELECT title INTO v_title FROM public.group_classes WHERE id = s.class_id;
  INSERT INTO public.workouts (user_id, title, started_at, ended_at, group_class_session_id, source)
  VALUES (b.user_id, v_title, s.starts_at, s.ends_at, s.id, 'group_class_auto');
END;
$$;

/*
 * Absent ou séance annulée : la séance automatique disparaît, sauf si la personne l'a enrichie
 * (ressenti, cardio, horaires, publication). Une séance saisie est seulement détachée.
 */
CREATE OR REPLACE FUNCTION public.gc_remove_history(p_user uuid, p_session uuid)
RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  w public.workouts;
  s public.group_class_sessions;
BEGIN
  SELECT * INTO w FROM public.workouts
  WHERE user_id = p_user AND group_class_session_id = p_session FOR UPDATE;
  IF NOT FOUND THEN RETURN; END IF;
  SELECT * INTO s FROM public.group_class_sessions WHERE id = p_session;

  UPDATE public.workouts SET group_class_session_id = NULL, source = NULL WHERE id = w.id;
  IF w.source = 'group_class_auto'
    AND w.started_at = s.starts_at AND w.ended_at = s.ends_at
    AND NOT EXISTS (SELECT 1 FROM public.workout_heart_rate WHERE workout_id = w.id)
    AND NOT EXISTS (SELECT 1 FROM public.workout_feedback WHERE workout_id = w.id)
    AND NOT EXISTS (SELECT 1 FROM public.feed_posts WHERE workout_id = w.id)
  THEN
    DELETE FROM public.workouts WHERE id = w.id;
  END IF;
END;
$$;

/*
 * Arbitre le lien entre une séance envoyée par l'app et un cours, sans jamais refuser :
 * une erreur ici bloquerait la séance sur le téléphone.
 */
CREATE OR REPLACE FUNCTION public.workouts_link_group_class()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_booking public.group_class_bookings;
  v_existing public.workouts;
BEGIN
  IF NEW.source = 'group_class_auto' THEN
    RETURN NEW;
  END IF;
  NEW.source := NULL;

  BEGIN
    IF NEW.group_class_session_id IS NOT NULL THEN
      SELECT b.* INTO v_booking FROM public.group_class_bookings b
      JOIN public.group_class_sessions s ON s.id = b.session_id AND s.status = 'scheduled'
      WHERE b.session_id = NEW.group_class_session_id AND b.user_id = NEW.user_id AND b.status = 'confirmed'
      FOR UPDATE OF b;
    ELSIF NEW.ended_at IS NOT NULL AND NEW.coach_program_id IS NULL
      AND NEW.program_session_id IS NULL AND NEW.coach_prescription_id IS NULL
    THEN
      SELECT b.* INTO v_booking FROM public.group_class_bookings b
      JOIN public.group_class_sessions s ON s.id = b.session_id AND s.status = 'scheduled'
      WHERE b.user_id = NEW.user_id AND b.status = 'confirmed'
        AND b.attendance IS DISTINCT FROM 'absent' AND b.history_dismissed_at IS NULL
        AND s.starts_at < NEW.ended_at AND s.ends_at > NEW.started_at
        AND public.gc_overlap(NEW.started_at, NEW.ended_at, s.starts_at, s.ends_at) >= 0.5
      ORDER BY public.gc_overlap(NEW.started_at, NEW.ended_at, s.starts_at, s.ends_at) DESC, b.id
      LIMIT 1
      FOR UPDATE OF b;
    END IF;

    NEW.group_class_session_id := v_booking.session_id;
    IF v_booking.id IS NOT NULL THEN
      SELECT * INTO v_existing FROM public.workouts
      WHERE user_id = NEW.user_id AND group_class_session_id = v_booking.session_id FOR UPDATE;
      IF v_existing.source = 'group_class_auto' THEN
        UPDATE public.workouts SET group_class_session_id = NULL, source = 'group_class_replaced'
        WHERE id = v_existing.id;
      ELSIF v_existing.id IS NOT NULL THEN
        NEW.group_class_session_id := NULL;
      END IF;
    END IF;
  EXCEPTION WHEN OTHERS THEN
    NEW.group_class_session_id := NULL;
  END;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS workouts_link_group_class ON public.workouts;
CREATE TRIGGER workouts_link_group_class
BEFORE INSERT ON public.workouts
FOR EACH ROW EXECUTE FUNCTION public.workouts_link_group_class();

/* La séance suivie est en place : elle récupère le cardio et le ressenti de l'automatique. */
CREATE OR REPLACE FUNCTION public.workouts_replace_group_class_auto()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_old uuid;
BEGIN
  FOR v_old IN
    SELECT id FROM public.workouts WHERE user_id = NEW.user_id AND source = 'group_class_replaced'
  LOOP
    PERFORM public.gc_move_workout_extras(v_old, NEW.id);
    DELETE FROM public.workouts WHERE id = v_old;
  END LOOP;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS workouts_replace_group_class_auto ON public.workouts;
CREATE TRIGGER workouts_replace_group_class_auto
AFTER INSERT ON public.workouts
FOR EACH ROW WHEN (NEW.group_class_session_id IS NOT NULL AND NEW.source IS NULL)
EXECUTE FUNCTION public.workouts_replace_group_class_auto();

/* Supprimée par la personne : ne jamais la recréer. */
CREATE OR REPLACE FUNCTION public.workouts_dismiss_group_class()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  UPDATE public.group_class_bookings SET history_dismissed_at = now()
  WHERE session_id = OLD.group_class_session_id AND user_id = OLD.user_id;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS workouts_dismiss_group_class ON public.workouts;
CREATE TRIGGER workouts_dismiss_group_class
AFTER DELETE ON public.workouts
FOR EACH ROW WHEN (OLD.group_class_session_id IS NOT NULL)
EXECUTE FUNCTION public.workouts_dismiss_group_class();

-- Le coach du cours vient de faire l'appel : pas d'alerte « séance faite » pour chaque présent.
CREATE OR REPLACE FUNCTION public.workouts_emit_coach_event()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  INSERT INTO public.coach_events (coach_id, athlete_id, kind, workout_id)
  SELECT cc.coach_id, NEW.user_id, 'workout_completed', NEW.id
  FROM public.coach_clients cc
  WHERE cc.athlete_id = NEW.user_id AND cc.status = 'active'
    AND NOT (
      NEW.source IS NOT DISTINCT FROM 'group_class_auto'
      AND cc.coach_id IS NOT DISTINCT FROM (
        SELECT c.coach_id FROM public.group_class_sessions s
        JOIN public.group_classes c ON c.id = s.class_id
        WHERE s.id = NEW.group_class_session_id
      )
    );
  RETURN NEW;
END;
$$;

-- ---------------------------------------------------------------------------
-- Présence
-- ---------------------------------------------------------------------------

/* Appel du coach, de 30 min avant le début à 48 h après la fin. */
CREATE OR REPLACE FUNCTION public.set_group_class_attendance(
  p_session_id uuid,
  p_booking_ids jsonb,
  p_attendance text,
  p_only_pending boolean DEFAULT false
)
RETURNS public.graphql_jsonb_result
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  s public.group_class_sessions;
  b record;
BEGIN
  s := public.gc_lock_coach_session(p_session_id, public.request_hasura_user_id());
  IF s.id IS NULL THEN RETURN public.gc_error('not_found'); END IF;
  IF s.status <> 'scheduled' THEN RETURN public.gc_error('session_cancelled'); END IF;
  IF now() < s.starts_at - interval '30 minutes' THEN RETURN public.gc_error('not_open_yet'); END IF;
  IF now() > s.ends_at + interval '48 hours' THEN RETURN public.gc_error('closed'); END IF;
  IF p_attendance IS NOT NULL AND p_attendance NOT IN ('present', 'absent') THEN
    RETURN public.gc_error('invalid_input');
  END IF;

  FOR b IN
    UPDATE public.group_class_bookings
    SET attendance = p_attendance,
        attendance_source = CASE WHEN p_attendance IS NOT NULL THEN 'coach' END
    WHERE session_id = s.id AND status = 'confirmed'
      AND id IN (SELECT value::uuid FROM jsonb_array_elements_text(p_booking_ids))
      AND (NOT p_only_pending OR attendance IS NULL)
      AND attendance IS DISTINCT FROM p_attendance
    RETURNING id, user_id
  LOOP
    IF p_attendance = 'present' THEN
      PERFORM public.gc_create_history(b.id);
    ELSE
      PERFORM public.gc_remove_history(b.user_id, s.id);
    END IF;
  END LOOP;
  RETURN public.gc_result('{"ok": true}');
EXCEPTION
  WHEN data_exception THEN RETURN public.gc_error('invalid_input');
END;
$$;

/* « Tu y étais ? », pendant 7 jours, tant que le coach n'a pas répondu. */
CREATE OR REPLACE FUNCTION public.confirm_my_attendance(p_session_id uuid, p_present boolean)
RETURNS public.graphql_jsonb_result
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid uuid := public.request_hasura_user_id();
  s public.group_class_sessions;
  v_booking uuid;
BEGIN
  SELECT x.* INTO s FROM public.group_class_sessions x
  WHERE x.id = p_session_id AND x.status = 'scheduled' AND EXISTS (
    SELECT 1 FROM public.group_class_bookings b
    WHERE b.session_id = x.id AND b.user_id = uid AND b.status = 'confirmed')
  FOR UPDATE;
  IF NOT FOUND OR p_present IS NULL THEN RETURN public.gc_error('not_found'); END IF;
  IF now() < s.ends_at THEN RETURN public.gc_error('not_open_yet'); END IF;
  IF now() > s.ends_at + interval '7 days' THEN RETURN public.gc_error('closed'); END IF;

  UPDATE public.group_class_bookings
  SET attendance = CASE WHEN p_present THEN 'present' ELSE 'absent' END, attendance_source = 'participant'
  WHERE session_id = s.id AND user_id = uid
    AND (attendance IS NULL OR attendance_source = 'participant')
  RETURNING id INTO v_booking;
  IF v_booking IS NULL THEN RETURN public.gc_error('already_answered'); END IF;
  IF p_present THEN
    PERFORM public.gc_create_history(v_booking);
  ELSE
    PERFORM public.gc_remove_history(uid, s.id);
  END IF;
  RETURN public.gc_result('{"ok": true}');
END;
$$;

/* Arrivée par QR, même sans réservation et au-delà des places. */
CREATE OR REPLACE FUNCTION public.check_in_with_qr(p_token text)
RETURNS public.graphql_jsonb_result
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid uuid := public.request_hasura_user_id();
  s public.group_class_sessions;
  c public.group_classes;
  v_status text;
  v_attempts integer;
BEGIN
  IF uid IS NULL THEN RETURN public.gc_error('not_authenticated'); END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = uid) THEN
    RETURN public.gc_error('profile_missing');
  END IF;
  SELECT r.count INTO v_attempts FROM public.consume_rate_limit('group-class-qr:' || uid::text, 3600) r;
  IF v_attempts > 30 THEN RETURN public.gc_error('rate_limited'); END IF;

  SELECT * INTO s FROM public.group_class_sessions WHERE check_in_token = p_token FOR UPDATE;
  IF NOT FOUND THEN RETURN public.gc_error('refused'); END IF;
  SELECT * INTO c FROM public.group_classes WHERE id = s.class_id;
  SELECT status INTO v_status FROM public.group_class_bookings WHERE session_id = s.id AND user_id = uid;

  IF c.coach_id IS NULL OR c.coach_id = uid OR v_status = 'removed_by_coach'
    OR (c.access = 'clients' AND v_status IS DISTINCT FROM 'confirmed'
        AND NOT public.gc_is_active_client(c.coach_id, uid))
  THEN
    RETURN public.gc_error('refused');
  END IF;
  IF s.status <> 'scheduled' THEN RETURN public.gc_error('session_cancelled'); END IF;
  IF now() < s.starts_at - interval '30 minutes' OR now() > s.ends_at THEN
    RETURN public.gc_error('outside_window');
  END IF;

  INSERT INTO public.group_class_bookings
    (session_id, user_id, status, booked_at, attendance, attendance_source)
  VALUES (s.id, uid, 'confirmed', now(), 'present', 'qr')
  ON CONFLICT (session_id, user_id) DO UPDATE SET
    status = 'confirmed', cancelled_at = NULL, late_cancel = false,
    attendance = 'present', attendance_source = 'qr';

  RETURN public.gc_result(jsonb_build_object(
    'session_id', s.id, 'title', c.title, 'coach_name', public.gc_coach_name(c.coach_id),
    'starts_at', s.starts_at, 'ends_at', s.ends_at, 'time_zone', s.time_zone, 'venue', s.venue
  ));
END;
$$;

-- ---------------------------------------------------------------------------
-- Historique côté participant
-- ---------------------------------------------------------------------------

/* Séance liée à une réservation, et saisie manuelle du même jour qui lui ressemble. */
CREATE OR REPLACE FUNCTION public.gc_booking_history(
  b public.group_class_bookings, s public.group_class_sessions
)
RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object(
    'workout', (
      SELECT jsonb_build_object(
        'id', w.id, 'auto', w.source IS NOT NULL, 'started_at', w.started_at, 'ended_at', w.ended_at,
        'has_heart_rate', EXISTS (SELECT 1 FROM public.workout_heart_rate h WHERE h.workout_id = w.id))
      FROM public.workouts w WHERE w.user_id = b.user_id AND w.group_class_session_id = s.id
    ),
    -- Une saisie manuelle dure une minute : impossible de la reconnaître par l'horaire.
    'merge_candidate', CASE WHEN b.merge_dismissed_at IS NULL AND s.ends_at > now() - interval '7 days'
      AND EXISTS (SELECT 1 FROM public.workouts w WHERE w.user_id = b.user_id
        AND w.group_class_session_id = s.id AND w.source = 'group_class_auto')
    THEN (
      SELECT jsonb_build_object('id', w.id, 'title', w.title, 'started_at', w.started_at)
      FROM public.workouts w
      WHERE w.user_id = b.user_id AND w.group_class_session_id IS NULL
        AND w.program_session_id IS NULL AND w.coach_prescription_id IS NULL
        AND w.ended_at <= w.started_at + interval '5 minutes'
        AND (w.started_at AT TIME ZONE s.time_zone)::date = (s.starts_at AT TIME ZONE s.time_zone)::date
      ORDER BY w.created_at DESC LIMIT 1
    ) END
  );
$$;

/* Fusionner : la saisie prend la place et les horaires du cours. Sinon, garder les deux. */
CREATE OR REPLACE FUNCTION public.merge_group_class_workout(
  p_session_id uuid, p_workout_id uuid, p_merge boolean
)
RETURNS public.graphql_jsonb_result
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid uuid := public.request_hasura_user_id();
  v_auto public.workouts;
BEGIN
  PERFORM 1 FROM public.group_class_bookings WHERE session_id = p_session_id AND user_id = uid FOR UPDATE;
  IF NOT FOUND THEN RETURN public.gc_error('not_found'); END IF;
  IF p_merge IS NOT TRUE THEN
    UPDATE public.group_class_bookings SET merge_dismissed_at = now()
    WHERE session_id = p_session_id AND user_id = uid;
    RETURN public.gc_result('{"ok": true}');
  END IF;

  SELECT * INTO v_auto FROM public.workouts
  WHERE user_id = uid AND group_class_session_id = p_session_id AND source = 'group_class_auto' FOR UPDATE;
  IF v_auto.id IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.workouts WHERE id = p_workout_id AND user_id = uid AND group_class_session_id IS NULL
  ) THEN
    RETURN public.gc_error('not_found');
  END IF;
  UPDATE public.workouts SET group_class_session_id = NULL WHERE id = v_auto.id;
  UPDATE public.workouts
  SET group_class_session_id = p_session_id, started_at = v_auto.started_at, ended_at = v_auto.ended_at
  WHERE id = p_workout_id;
  PERFORM public.gc_move_workout_extras(v_auto.id, p_workout_id);
  DELETE FROM public.workouts WHERE id = v_auto.id;
  RETURN public.gc_result(jsonb_build_object('workout_id', p_workout_id));
END;
$$;

CREATE OR REPLACE FUNCTION public.detach_group_class_workout(p_workout_id uuid)
RETURNS public.graphql_jsonb_result
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid uuid := public.request_hasura_user_id();
  v_session uuid;
BEGIN
  SELECT group_class_session_id INTO v_session FROM public.workouts WHERE id = p_workout_id AND user_id = uid;
  IF v_session IS NULL THEN RETURN public.gc_error('not_found'); END IF;
  UPDATE public.group_class_bookings SET history_dismissed_at = now()
  WHERE session_id = v_session AND user_id = uid;
  UPDATE public.workouts SET group_class_session_id = NULL, source = NULL WHERE id = p_workout_id;
  RETURN public.gc_result('{"ok": true}');
END;
$$;

/* Récap d'une séance de cours : contenu prévu, 8 dernières venues, prochaine date ouverte. */
CREATE OR REPLACE FUNCTION public.get_group_class_workout(p_workout_id uuid)
RETURNS public.graphql_jsonb_result
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid uuid := public.request_hasura_user_id();
  w public.workouts;
  s public.group_class_sessions;
  c public.group_classes;
BEGIN
  SELECT * INTO w FROM public.workouts WHERE id = p_workout_id AND user_id = uid;
  IF w.group_class_session_id IS NULL THEN RETURN public.gc_result('{"linked": false}'); END IF;
  SELECT * INTO s FROM public.group_class_sessions WHERE id = w.group_class_session_id;
  SELECT * INTO c FROM public.group_classes WHERE id = s.class_id;

  RETURN public.gc_result(jsonb_build_object(
    'linked', true,
    'session_id', s.id,
    'auto', w.source IS NOT NULL,
    'title', c.title,
    'coach_name', CASE WHEN c.coach_id IS NOT NULL THEN public.gc_coach_name(c.coach_id) END,
    'starts_at', s.starts_at,
    'ends_at', s.ends_at,
    'time_zone', s.time_zone,
    'content_snapshot', s.content_snapshot,
    'perceived_effort', (SELECT perceived_effort FROM public.workout_feedback WHERE workout_id = w.id),
    'visit_count', (
      SELECT count(*) FROM public.workouts v JOIN public.group_class_sessions x ON x.id = v.group_class_session_id
      WHERE v.user_id = uid AND x.class_id = c.id AND v.started_at <= w.started_at
    ),
    -- Uniquement mes séances : la requête de cardio partagée rend aussi celles des clients d'un coach.
    'previous', COALESCE((
      SELECT jsonb_agg(p.item ORDER BY p.started_at DESC) FROM (
        SELECT v.started_at, jsonb_build_object(
          'workout_id', v.id, 'started_at', v.started_at,
          'avg_bpm', h.avg_bpm, 'max_bpm', h.max_bpm, 'per_minute', to_jsonb(h.per_minute),
          'reference_max_bpm', h.reference_max_bpm, 'perceived_effort', f.perceived_effort
        ) AS item
        FROM public.workouts v
        JOIN public.group_class_sessions x ON x.id = v.group_class_session_id AND x.class_id = c.id
        LEFT JOIN public.workout_heart_rate h ON h.workout_id = v.id
        LEFT JOIN public.workout_feedback f ON f.workout_id = v.id
        WHERE v.user_id = uid AND v.started_at < w.started_at
        -- Les venues avec cardio d'abord : une longue période sans montre ne les cache pas.
        ORDER BY h.avg_bpm IS NULL, v.started_at DESC LIMIT 8
      ) p
    ), '[]'::jsonb),
    'last_visit_at', (
      SELECT max(v.started_at) FROM public.workouts v
      JOIN public.group_class_sessions x ON x.id = v.group_class_session_id AND x.class_id = c.id
      WHERE v.user_id = uid AND v.started_at < w.started_at
    ),
    'next', CASE WHEN c.archived_at IS NULL AND c.coach_id IS NOT NULL
      AND (c.access = 'link' OR public.gc_is_active_client(c.coach_id, uid))
    THEN (
      SELECT public.gc_public_session(n, uid) || jsonb_build_object('share_token', c.share_token)
      FROM public.group_class_sessions n
      WHERE n.class_id = c.id AND n.status = 'scheduled' AND n.starts_at > now()
      ORDER BY n.starts_at LIMIT 1
    ) END
  ));
END;
$$;

/* Export RGPD : mes réservations, mes cours si je suis coach (sans le nom des inscrits). */
CREATE OR REPLACE FUNCTION public.export_my_group_class_data()
RETURNS public.graphql_jsonb_result
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $$
DECLARE uid uuid := public.request_hasura_user_id();
BEGIN
  IF uid IS NULL THEN RETURN public.gc_error('not_authenticated'); END IF;
  RETURN public.gc_result(jsonb_build_object(
    'bookings', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'title', c.title, 'starts_at', s.starts_at, 'ends_at', s.ends_at, 'venue', s.venue,
        'status', b.status, 'booked_at', b.booked_at, 'queued_at', b.queued_at,
        'promoted_at', b.promoted_at, 'cancelled_at', b.cancelled_at, 'late_cancel', b.late_cancel,
        'attendance', b.attendance, 'attendance_source', b.attendance_source,
        'history_opt_out', b.history_opt_out
      ) ORDER BY s.starts_at)
      FROM public.group_class_bookings b
      JOIN public.group_class_sessions s ON s.id = b.session_id
      JOIN public.group_classes c ON c.id = s.class_id
      WHERE b.user_id = uid
    ), '[]'::jsonb),
    'feedback', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'workout_id', f.workout_id, 'perceived_effort', f.perceived_effort, 'created_at', f.created_at
      ) ORDER BY f.created_at)
      FROM public.workout_feedback f WHERE f.user_id = uid
    ), '[]'::jsonb),
    'classes', COALESCE((
      SELECT jsonb_agg(to_jsonb(c) - 'coach_id' || jsonb_build_object('sessions', (
        SELECT COALESCE(jsonb_agg(to_jsonb(s) - 'check_in_token' ORDER BY s.starts_at), '[]'::jsonb)
        FROM public.group_class_sessions s WHERE s.class_id = c.id
      )) ORDER BY c.created_at)
      FROM public.group_classes c WHERE c.coach_id = uid
    ), '[]'::jsonb)
  ));
END;
$$;

-- ---------------------------------------------------------------------------
-- Tâche planifiée et file d'envoi (secret admin uniquement)
-- ---------------------------------------------------------------------------

/* Toutes les 15 minutes. Rejouable : chaque étape ne touche que ce qui reste à faire. */
CREATE OR REPLACE FUNCTION public.process_group_class_jobs()
RETURNS public.graphql_jsonb_result
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_booking uuid;
  v_starts timestamptz;
  v_expired integer;
  v_reminders integer := 0;
  v_history integer := 0;
BEGIN
  UPDATE public.group_class_bookings b SET status = 'expired'
  FROM public.group_class_sessions s
  WHERE s.id = b.session_id AND b.status = 'waitlisted' AND s.starts_at <= now();
  GET DIAGNOSTICS v_expired = ROW_COUNT;

  -- Rappel la veille, sauf place prise moins de 24 h avant.
  FOR v_booking, v_starts IN
    SELECT b.id, s.starts_at FROM public.group_class_bookings b
    JOIN public.group_class_sessions s ON s.id = b.session_id
    LEFT JOIN public.group_class_preferences p ON p.user_id = b.user_id
    WHERE b.status = 'confirmed' AND s.status = 'scheduled'
      AND s.starts_at > now() + interval '2 hours' AND s.starts_at <= now() + interval '24 hours'
      AND COALESCE(b.promoted_at, b.booked_at) < s.starts_at - interval '24 hours'
      AND COALESCE(p.reminders_enabled, true)
  LOOP
    PERFORM public.gc_notify('reminder', ARRAY[v_booking], extract(epoch FROM v_starts)::bigint::text);
    v_reminders := v_reminders + 1;
  END LOOP;

  FOR v_booking IN
    SELECT b.id FROM public.group_class_bookings b
    JOIN public.group_class_sessions s ON s.id = b.session_id
    WHERE s.ends_at <= now() AND s.ends_at > now() - interval '8 days' AND s.status = 'scheduled'
      AND b.status = 'confirmed' AND b.attendance = 'present'
      AND NOT b.history_opt_out AND b.history_dismissed_at IS NULL
      AND NOT EXISTS (
        SELECT 1 FROM public.workouts w WHERE w.user_id = b.user_id AND w.group_class_session_id = s.id)
    ORDER BY b.id LIMIT 500
  LOOP
    BEGIN
      PERFORM public.gc_create_history(v_booking);
      v_history := v_history + 1;
    EXCEPTION WHEN OTHERS THEN
      -- Une ligne en échec ne prive pas les autres participants de leur séance.
      RAISE WARNING 'group class history % : %', v_booking, SQLERRM;
    END;
  END LOOP;

  DELETE FROM public.group_class_notifications WHERE created_at < now() - interval '30 days';
  DELETE FROM public.group_class_bookings b USING public.group_class_sessions s
  WHERE s.id = b.session_id AND s.ends_at < now() - interval '24 months';

  RETURN public.gc_result(jsonb_build_object(
    'expired', v_expired, 'reminders', v_reminders, 'history', v_history));
END;
$$;

/*
 * Réserve des messages avant envoi : deux exécutions simultanées n'obtiennent jamais la même ligne.
 * Abandon après 5 essais ou quand le cours est terminé.
 */
CREATE OR REPLACE FUNCTION public.claim_group_class_notifications(p_id uuid DEFAULT NULL)
RETURNS SETOF public.group_class_notifications
LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path = public AS $$
  UPDATE public.group_class_notifications n
  SET locked_until = now() + interval '5 minutes', attempts = n.attempts + 1
  WHERE n.id IN (
    SELECT q.id FROM public.group_class_notifications q
    WHERE (p_id IS NULL OR q.id = p_id)
      AND q.sent_at IS NULL AND q.attempts < 5 AND q.send_after <= now()
      AND (q.expires_at IS NULL OR q.expires_at > now())
      AND (q.locked_until IS NULL OR q.locked_until < now())
    ORDER BY q.created_at LIMIT 50
    FOR UPDATE SKIP LOCKED
  )
  RETURNING n.*;
$$;

-- ---------------------------------------------------------------------------
-- Droits : aucune fonction exécutable hors du rôle propriétaire (Hasura).
-- ---------------------------------------------------------------------------

DO $$
DECLARE f regprocedure;
BEGIN
  FOR f IN
    SELECT p.oid::regprocedure FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND (
      p.proname LIKE 'gc\_%' OR p.proname LIKE '%group\_class%'
      OR p.proname IN ('confirm_my_attendance', 'check_in_with_qr')
    )
  LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', f);
  END LOOP;
END;
$$;
