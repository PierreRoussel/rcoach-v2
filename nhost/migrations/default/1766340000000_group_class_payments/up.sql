-- Lien de paiement du coach et suivi « Payé ». RCoach n'encaisse rien : le coach donne son
-- propre lien ou une consigne, et confirme lui-même les paiements.
-- Migration additive : mêmes noms et mêmes arguments, champs JSON en plus. Une ancienne version
-- de l'app continue de fonctionner et ignore ces champs.

ALTER TABLE public.group_classes
  ADD COLUMN IF NOT EXISTS payment_url text
    CHECK (payment_url ~ '^https://[^[:space:]]+$' AND char_length(payment_url) <= 500),
  ADD COLUMN IF NOT EXISTS payment_note text CHECK (char_length(payment_note) <= 160),
  ADD COLUMN IF NOT EXISTS payment_required boolean NOT NULL DEFAULT false;

-- NULL : rien de signalé. La réservation reprise après une annulation garde cet état.
ALTER TABLE public.group_class_bookings
  ADD COLUMN IF NOT EXISTS payment_status text CHECK (payment_status IN ('declared', 'paid')),
  ADD COLUMN IF NOT EXISTS payment_updated_at timestamptz;

CREATE OR REPLACE FUNCTION public.gc_valid_payment_url(p_url text)
RETURNS boolean
LANGUAGE sql IMMUTABLE AS $$
  SELECT p_url IS NULL OR (p_url ~ '^https://[^[:space:]]+$' AND char_length(p_url) <= 500);
$$;

/* Le coach a donné un moyen de payer : les paiements sont suivis. */
CREATE OR REPLACE FUNCTION public.gc_tracks_payment(c public.group_classes)
RETURNS boolean
LANGUAGE sql IMMUTABLE AS $$
  SELECT c.payment_url IS NOT NULL OR c.payment_note IS NOT NULL;
$$;

CREATE OR REPLACE FUNCTION public.gc_payment_due(c public.group_classes, b public.group_class_bookings)
RETURNS boolean
LANGUAGE sql IMMUTABLE AS $$
  SELECT b.status = 'confirmed' AND b.payment_status IS NULL
    AND (c.payment_url IS NOT NULL OR c.payment_note IS NOT NULL);
$$;

-- ---------------------------------------------------------------------------
-- Fonctions existantes : champs de paiement ajoutés
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.gc_notify(p_kind text, p_bookings uuid[], p_salt text DEFAULT NULL)
RETURNS void
LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path = public AS $$
  INSERT INTO public.group_class_notifications (user_id, kind, payload, dedupe_key, expires_at)
  SELECT
    b.user_id,
    p_kind,
    jsonb_build_object('items', jsonb_agg(jsonb_build_object(
      'session_id', s.id,
      'status', b.status,
      'title', c.title,
      'coach_name', public.gc_coach_name(c.coach_id),
      'share_token', c.share_token,
      'starts_at', s.starts_at,
      'ends_at', s.ends_at,
      'time_zone', s.time_zone,
      'previous_starts_at', s.previous_starts_at,
      'venue', s.venue,
      'venue_address', s.venue_address,
      'online', s.online_url IS NOT NULL,
      'price_label', c.price_label,
      -- Moyens de paiement : inscrits confirmés qui n'ont pas encore payé.
      'payment_direct', public.gc_tracks_payment(c),
      'payment_due', public.gc_payment_due(c, b),
      'payment_url', CASE WHEN public.gc_payment_due(c, b) THEN c.payment_url END,
      'payment_note', CASE WHEN public.gc_payment_due(c, b) THEN c.payment_note END,
      'payment_required', c.payment_required,
      'cancel_reason', s.cancel_reason,
      'free_cancel_until', public.gc_free_cancel_until(b, s, c.cancel_deadline_minutes)
    ) ORDER BY s.starts_at)),
    p_kind || ':' || b.user_id || ':' || md5(string_agg(b.id::text, ',' ORDER BY b.id))
      || ':' || COALESCE(p_salt, txid_current()::text),
    max(s.ends_at)
  FROM public.group_class_bookings b
  JOIN public.group_class_sessions s ON s.id = b.session_id
  JOIN public.group_classes c ON c.id = s.class_id
  WHERE b.id = ANY (p_bookings)
  GROUP BY b.user_id
  ON CONFLICT (dedupe_key) DO NOTHING;
$$;

CREATE OR REPLACE FUNCTION public.group_classes_before_profile_delete()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_ids uuid[];
  v_id uuid;
BEGIN
  SELECT array_agg(l.id) INTO v_ids FROM (
    SELECT s.id FROM public.group_class_sessions s JOIN public.group_classes c ON c.id = s.class_id
    WHERE c.coach_id = OLD.id AND s.status = 'scheduled' AND s.ends_at > now()
    ORDER BY s.id FOR UPDATE OF s
  ) l;
  IF v_ids IS NOT NULL THEN
    PERFORM public.gc_cancel_sessions(v_ids, 'Le coach a fermé son compte.');
  END IF;
  UPDATE public.group_class_sessions s
  SET venue = '', venue_address = '', online_url = NULL, check_in_token = public.gc_new_token()
  FROM public.group_classes c WHERE c.id = s.class_id AND c.coach_id = OLD.id;
  UPDATE public.group_classes
  SET description = '', price_label = NULL, payment_url = NULL, payment_note = NULL,
      payment_required = false, archived_at = COALESCE(archived_at, now()),
      share_token = public.gc_new_token(), coach_id = NULL
  WHERE coach_id = OLD.id;

  SELECT array_agg(l.id) INTO v_ids FROM (
    SELECT s.id FROM public.group_class_sessions s
    WHERE s.starts_at > now() AND EXISTS (
      SELECT 1 FROM public.group_class_bookings b WHERE b.session_id = s.id AND b.user_id = OLD.id)
    ORDER BY s.id FOR UPDATE OF s
  ) l;
  DELETE FROM public.group_class_bookings WHERE user_id = OLD.id;
  FOREACH v_id IN ARRAY COALESCE(v_ids, '{}') LOOP
    PERFORM public.gc_notify('promoted', public.gc_promote(v_id));
  END LOOP;
  RETURN OLD;
END;
$$;

CREATE OR REPLACE FUNCTION public.publish_group_class(p_input jsonb)
RETURNS public.graphql_jsonb_result
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid uuid := public.request_hasura_user_id();
  v_title text := public.gc_clean(p_input ->> 'title', 80);
  v_zone text := COALESCE(NULLIF(p_input ->> 'time_zone', ''), 'Europe/Paris');
  v_online text := NULLIF(btrim(COALESCE(p_input ->> 'online_url', '')), '');
  v_payment_url text := NULLIF(btrim(COALESCE(p_input ->> 'payment_url', '')), '');
  v_payment_note text := NULLIF(public.gc_clean(p_input ->> 'payment_note', 160), '');
  v_snapshot jsonb := NULLIF(p_input -> 'content_snapshot', 'null'::jsonb);
  v_time time;
  v_minutes integer;
  v_capacity integer;
  v_deadline integer;
  v_template uuid;
  v_dates date[];
  v_error text;
  v_class uuid;
  v_token text;
BEGIN
  IF uid IS NULL THEN RETURN public.gc_error('not_authenticated'); END IF;
  IF NOT public.gc_can_publish(uid) THEN RETURN public.gc_error('not_available'); END IF;

  v_time := NULLIF(p_input ->> 'local_time', '')::time;
  v_minutes := (p_input ->> 'duration_minutes')::integer;
  v_capacity := (p_input ->> 'capacity')::integer;
  v_deadline := COALESCE((p_input ->> 'cancel_deadline_minutes')::integer, 720);
  v_template := NULLIF(p_input ->> 'workout_template_id', '')::uuid;
  SELECT array_agg(value::date) INTO v_dates FROM jsonb_array_elements_text(p_input -> 'dates');

  IF v_title = '' THEN RETURN public.gc_error('title_required'); END IF;
  IF v_minutes IS NULL OR v_minutes NOT BETWEEN 15 AND 240 THEN RETURN public.gc_error('invalid_duration'); END IF;
  IF v_capacity IS NULL OR v_capacity NOT BETWEEN 1 AND 200 THEN RETURN public.gc_error('invalid_capacity'); END IF;
  IF v_online IS NOT NULL AND (v_online !~ '^https://[^[:space:]]+$' OR char_length(v_online) > 500) THEN
    RETURN public.gc_error('invalid_url');
  END IF;
  IF NOT public.gc_valid_payment_url(v_payment_url) THEN RETURN public.gc_error('invalid_payment_url'); END IF;
  IF NOT public.gc_valid_snapshot(v_snapshot) THEN RETURN public.gc_error('invalid_input'); END IF;
  v_error := public.gc_check_dates(uid, v_dates, v_time, v_zone);
  IF v_error IS NOT NULL THEN RETURN public.gc_error(v_error); END IF;

  -- Un modèle supprimé entre-temps n'empêche pas de publier : le contenu est déjà copié.
  SELECT t.id INTO v_template FROM public.workout_templates t WHERE t.id = v_template AND t.user_id = uid;

  v_token := public.gc_new_token();
  INSERT INTO public.group_classes (
    coach_id, workout_template_id, title, description, level, access, share_token,
    cancel_deadline_minutes, waitlist_enabled, price_label,
    payment_url, payment_note, payment_required
  ) VALUES (
    uid, v_template, v_title, public.gc_clean_multiline(p_input ->> 'description', 600),
    NULLIF(p_input ->> 'level', ''), COALESCE(NULLIF(p_input ->> 'access', ''), 'link'), v_token,
    v_deadline, COALESCE((p_input ->> 'waitlist_enabled')::boolean, true),
    NULLIF(public.gc_clean(p_input ->> 'price_label', 40), ''),
    v_payment_url, v_payment_note,
    COALESCE((p_input ->> 'payment_required')::boolean, false)
      AND (v_payment_url IS NOT NULL OR v_payment_note IS NOT NULL)
  ) RETURNING id INTO v_class;

  PERFORM public.gc_insert_sessions(
    v_class, gen_random_uuid(), v_dates, v_time, v_minutes, v_zone, v_capacity,
    public.gc_clean(p_input ->> 'venue', 80), public.gc_clean(p_input ->> 'venue_address', 160),
    v_online, v_snapshot
  );

  RETURN public.gc_result(jsonb_build_object('class_id', v_class, 'share_token', v_token));
EXCEPTION
  WHEN data_exception OR check_violation OR not_null_violation THEN
    RETURN public.gc_error('invalid_input');
END;
$$;

CREATE OR REPLACE FUNCTION public.update_group_class(p_class_id uuid, p_changes jsonb)
RETURNS public.graphql_jsonb_result
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid uuid := public.request_hasura_user_id();
  c public.group_classes;
  v_archive boolean := (p_changes ->> 'archived')::boolean;
BEGIN
  SELECT * INTO c FROM public.group_classes WHERE id = p_class_id AND coach_id = uid FOR UPDATE;
  IF NOT FOUND THEN RETURN public.gc_error('not_found'); END IF;

  IF p_changes ? 'title' THEN c.title := public.gc_clean(p_changes ->> 'title', 80); END IF;
  IF c.title = '' THEN RETURN public.gc_error('title_required'); END IF;
  IF p_changes ? 'description' THEN
    c.description := public.gc_clean_multiline(p_changes ->> 'description', 600);
  END IF;
  IF p_changes ? 'level' THEN c.level := NULLIF(p_changes ->> 'level', ''); END IF;
  IF p_changes ? 'access' THEN c.access := p_changes ->> 'access'; END IF;
  IF p_changes ? 'cancel_deadline_minutes' THEN
    c.cancel_deadline_minutes := (p_changes ->> 'cancel_deadline_minutes')::integer;
  END IF;
  IF p_changes ? 'waitlist_enabled' THEN
    c.waitlist_enabled := (p_changes ->> 'waitlist_enabled')::boolean;
  END IF;
  IF p_changes ? 'price_label' THEN
    c.price_label := NULLIF(public.gc_clean(p_changes ->> 'price_label', 40), '');
  END IF;
  IF p_changes ? 'payment_url' THEN
    c.payment_url := NULLIF(btrim(COALESCE(p_changes ->> 'payment_url', '')), '');
    IF NOT public.gc_valid_payment_url(c.payment_url) THEN
      RETURN public.gc_error('invalid_payment_url');
    END IF;
  END IF;
  IF p_changes ? 'payment_note' THEN
    c.payment_note := NULLIF(public.gc_clean(p_changes ->> 'payment_note', 160), '');
  END IF;
  IF p_changes ? 'payment_required' THEN
    c.payment_required := (p_changes ->> 'payment_required')::boolean;
  END IF;
  -- Sans moyen de payer, personne ne pourrait entrer.
  c.payment_required := c.payment_required AND public.gc_tracks_payment(c);
  IF v_archive AND c.archived_at IS NULL THEN
    c.archived_at := now();
  ELSIF NOT v_archive AND c.archived_at IS NOT NULL THEN
    c.archived_at := NULL;
    c.share_token := public.gc_new_token();
  END IF;

  UPDATE public.group_classes SET
    title = c.title, description = c.description, level = c.level, access = c.access,
    cancel_deadline_minutes = c.cancel_deadline_minutes, waitlist_enabled = c.waitlist_enabled,
    price_label = c.price_label, payment_url = c.payment_url, payment_note = c.payment_note,
    payment_required = c.payment_required, archived_at = c.archived_at, share_token = c.share_token,
    updated_at = now()
  WHERE id = p_class_id;
  RETURN public.gc_result(jsonb_build_object('share_token', c.share_token));
EXCEPTION
  WHEN data_exception OR check_violation OR not_null_violation THEN
    RETURN public.gc_error('invalid_input');
END;
$$;

CREATE OR REPLACE FUNCTION public.get_group_class(p_class_id uuid)
RETURNS public.graphql_jsonb_result
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid uuid := public.request_hasura_user_id();
  c public.group_classes;
BEGIN
  SELECT * INTO c FROM public.group_classes WHERE id = p_class_id AND coach_id = uid;
  IF NOT FOUND THEN RETURN public.gc_error('not_found'); END IF;
  RETURN public.gc_result(jsonb_build_object(
    'id', c.id, 'title', c.title, 'description', c.description, 'level', c.level, 'access', c.access,
    'share_token', c.share_token, 'cancel_deadline_minutes', c.cancel_deadline_minutes,
    'waitlist_enabled', c.waitlist_enabled, 'price_label', c.price_label,
    'payment_url', c.payment_url, 'payment_note', c.payment_note, 'payment_required', c.payment_required,
    'workout_template_id', c.workout_template_id, 'archived_at', c.archived_at,
    'sessions', COALESCE((
      SELECT jsonb_agg(public.gc_coach_session(s) ORDER BY s.starts_at)
      FROM public.group_class_sessions s WHERE s.class_id = c.id
    ), '[]'::jsonb),
    'regulars', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('name', r.name, 'visits', r.visits) ORDER BY r.visits DESC, r.name)
      FROM (
        SELECT public.gc_participant_name(v.user_id, row_number() OVER (ORDER BY v.first_at)) AS name, v.visits
        FROM (
          SELECT b.user_id, count(*) AS visits, min(b.created_at) AS first_at
          FROM public.group_class_bookings b JOIN public.group_class_sessions s ON s.id = b.session_id
          WHERE s.class_id = c.id AND b.attendance = 'present' AND s.ends_at <= now()
          GROUP BY b.user_id
        ) v
      ) r WHERE r.visits >= 2
    ), '[]'::jsonb)
  ));
END;
$$;

CREATE OR REPLACE FUNCTION public.list_group_class_attendees(p_session_id uuid)
RETURNS public.graphql_jsonb_result
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid uuid := public.request_hasura_user_id();
  s public.group_class_sessions;
  c public.group_classes;
BEGIN
  SELECT x.* INTO s FROM public.group_class_sessions x WHERE x.id = p_session_id;
  SELECT x.* INTO c FROM public.group_classes x WHERE x.id = s.class_id AND x.coach_id = uid;
  IF c.id IS NULL THEN RETURN public.gc_error('not_found'); END IF;
  RETURN public.gc_result(public.gc_coach_session(s) || jsonb_build_object(
    'title', c.title,
    'share_token', c.share_token,
    'archived', c.archived_at IS NOT NULL,
    'payment_tracked', public.gc_tracks_payment(c),
    'payment_required', c.payment_required,
    'check_in_token', s.check_in_token,
    -- Portée « celle-ci et les suivantes ».
    'following', (
      SELECT jsonb_build_object('count', count(*), 'last_starts_at', max(f.starts_at))
      FROM public.group_class_sessions f
      WHERE f.series_id = s.series_id AND f.status = 'scheduled'
        AND f.starts_at >= s.starts_at AND f.starts_at > now()
    ),
    'attendees', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'booking_id', a.id, 'name', a.name, 'status', a.status, 'booked_at', a.booked_at,
        'queued_at', a.queued_at, 'promoted_at', a.promoted_at, 'cancelled_at', a.cancelled_at,
        'late_cancel', a.late_cancel, 'attendance', a.attendance, 'attendance_source', a.attendance_source,
        'payment_status', a.payment_status
      ) ORDER BY lower(a.name), a.id)
      FROM (
        SELECT b.*, public.gc_participant_name(b.user_id, row_number() OVER (ORDER BY b.created_at, b.id)) AS name
        FROM public.group_class_bookings b WHERE b.session_id = s.id
      ) a
    ), '[]'::jsonb)
  ));
END;
$$;

CREATE OR REPLACE FUNCTION public.get_my_group_class_bookings()
RETURNS public.graphql_jsonb_result
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $$
DECLARE uid uuid := public.request_hasura_user_id();
BEGIN
  IF uid IS NULL THEN RETURN public.gc_error('not_authenticated'); END IF;
  RETURN public.gc_result(jsonb_build_object(
    'reminders_enabled', COALESCE(
      (SELECT reminders_enabled FROM public.group_class_preferences WHERE user_id = uid), true),
    'bookings', COALESCE((
      SELECT jsonb_agg(
        public.gc_public_session(s, uid) || jsonb_build_object(
          'title', c.title,
          'coach_name', public.gc_coach_name(c.coach_id),
          'price_label', c.price_label,
          'share_token', CASE WHEN c.archived_at IS NULL AND c.coach_id IS NOT NULL THEN c.share_token END,
          'position', CASE WHEN b.status = 'waitlisted' THEN public.gc_position(s.id, uid) END,
          'promoted', b.promoted_at IS NOT NULL,
          'late_cancel', b.late_cancel,
          'free_cancel_until', public.gc_free_cancel_until(b, s, c.cancel_deadline_minutes),
          -- Horaire ou lieu changé depuis ma réservation.
          'changed_at', CASE WHEN s.rescheduled_at > COALESCE(b.promoted_at, b.booked_at)
            THEN s.rescheduled_at END,
          'previous_starts_at', s.previous_starts_at,
          -- Paiement demandé pour entrer : pas de lien avant la validation du coach.
          'online_url', CASE WHEN b.status = 'confirmed' AND s.status = 'scheduled'
            AND (NOT c.payment_required OR b.payment_status IS NOT DISTINCT FROM 'paid')
            THEN s.online_url END,
          'payment_tracked', public.gc_tracks_payment(c),
          'payment_required', c.payment_required,
          'payment_status', b.payment_status,
          'payment_url', CASE WHEN b.status = 'confirmed' AND s.status = 'scheduled' THEN c.payment_url END,
          'payment_note', CASE WHEN b.status = 'confirmed' AND s.status = 'scheduled' THEN c.payment_note END,
          'content_snapshot', CASE WHEN b.status = 'confirmed' AND s.status = 'scheduled'
            THEN s.content_snapshot END,
          'attendance', b.attendance,
          'attendance_source', b.attendance_source,
          'history_opt_out', b.history_opt_out,
          'history_dismissed', b.history_dismissed_at IS NOT NULL,
          'recap_opened', b.recap_opened_at IS NOT NULL
        ) || public.gc_booking_history(b, s)
        ORDER BY s.starts_at)
      FROM public.group_class_bookings b
      JOIN public.group_class_sessions s ON s.id = b.session_id
      JOIN public.group_classes c ON c.id = s.class_id
      WHERE b.user_id = uid AND s.starts_at > now() - interval '60 days'
    ), '[]'::jsonb),
    'available', COALESCE((
      SELECT jsonb_agg(public.gc_public_session(a.s, uid) || jsonb_build_object(
        'title', a.title, 'coach_name', a.coach_name, 'share_token', a.share_token
      ) ORDER BY (a.s).starts_at)
      FROM (
        SELECT s, c.title, c.share_token, public.gc_coach_name(c.coach_id) AS coach_name
        FROM public.group_class_sessions s
        JOIN public.group_classes c ON c.id = s.class_id AND c.archived_at IS NULL
        JOIN public.coach_clients cc ON cc.coach_id = c.coach_id
          AND cc.athlete_id = uid AND cc.status = 'active'
        WHERE s.status = 'scheduled' AND s.starts_at > now()
          AND NOT EXISTS (
            SELECT 1 FROM public.group_class_bookings b
            WHERE b.session_id = s.id AND b.user_id = uid
              AND b.status IN ('confirmed', 'waitlisted', 'removed_by_coach'))
        ORDER BY s.starts_at LIMIT 20
      ) a
    ), '[]'::jsonb)
  ));
END;
$$;

CREATE OR REPLACE FUNCTION public.get_public_group_class(p_token text, p_session_id uuid DEFAULT NULL)
RETURNS public.public_catalog_jsonb_result
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid uuid := public.request_hasura_user_id();
  c public.group_classes;
  result public.public_catalog_jsonb_result;
  v_is_coach boolean;
BEGIN
  SELECT * INTO c FROM public.group_classes
  WHERE share_token = p_token AND archived_at IS NULL AND coach_id IS NOT NULL;
  IF NOT FOUND THEN
    result.value := '{"error": "invalid_link"}';
    RETURN result;
  END IF;
  v_is_coach := c.coach_id = uid;

  IF c.access = 'clients' AND v_is_coach IS NOT TRUE
    AND (uid IS NULL OR NOT public.gc_is_active_client(c.coach_id, uid))
  THEN
    result.value := jsonb_build_object(
      'restricted', true, 'title', c.title, 'coach_name', public.gc_coach_name(c.coach_id)
    );
    RETURN result;
  END IF;

  result.value := jsonb_build_object(
    'restricted', false,
    'title', c.title,
    'description', c.description,
    'level', c.level,
    'price_label', c.price_label,
    -- Ni le lien ni la consigne : ils sont réservés aux inscrits confirmés.
    'payment_direct', public.gc_tracks_payment(c),
    'payment_required', c.payment_required,
    'coach_name', public.gc_coach_name(c.coach_id),
    'waitlist_enabled', c.waitlist_enabled,
    'cancel_deadline_minutes', c.cancel_deadline_minutes,
    'is_coach', COALESCE(v_is_coach, false),
    -- La date du lien, même passée ou annulée ; NULL si elle n'est pas de ce cours.
    'requested', (SELECT public.gc_public_session(s, uid) FROM public.group_class_sessions s
                  WHERE s.id = p_session_id AND s.class_id = c.id),
    'sessions', COALESCE((
      SELECT jsonb_agg(public.gc_public_session(n, uid) ORDER BY n.starts_at)
      FROM (
        SELECT * FROM public.group_class_sessions s
        WHERE s.class_id = c.id AND s.status = 'scheduled' AND s.starts_at > now()
        ORDER BY s.starts_at LIMIT 12
      ) n
    ), '[]'::jsonb)
  );
  RETURN result;
END;
$$;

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
        'history_opt_out', b.history_opt_out, 'payment_status', b.payment_status,
        'payment_updated_at', b.payment_updated_at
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
-- Nouvelles fonctions
-- ---------------------------------------------------------------------------

/* Participant : « J'ai payé », ou correction de cet appui. Ne donne jamais l'état « payé ». */
CREATE OR REPLACE FUNCTION public.declare_group_class_payment(p_session_id uuid, p_declared boolean)
RETURNS public.graphql_jsonb_result
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid uuid := public.request_hasura_user_id();
  b public.group_class_bookings;
BEGIN
  SELECT x.* INTO b
  FROM public.group_class_bookings x
  JOIN public.group_class_sessions s ON s.id = x.session_id
  JOIN public.group_classes c ON c.id = s.class_id
  WHERE x.session_id = p_session_id AND x.user_id = uid AND x.status = 'confirmed'
    AND s.status = 'scheduled' AND public.gc_tracks_payment(c)
  FOR UPDATE OF x;
  IF NOT FOUND OR p_declared IS NULL THEN RETURN public.gc_error('not_found'); END IF;

  IF b.payment_status IS DISTINCT FROM 'paid' AND p_declared <> (b.payment_status IS NOT NULL) THEN
    UPDATE public.group_class_bookings
    SET payment_status = CASE WHEN p_declared THEN 'declared' END, payment_updated_at = now()
    WHERE id = b.id;
  END IF;
  RETURN public.gc_result('{"ok": true}');
END;
$$;

/* Coach du cours : payé, ou retour à « à payer » (erreur, paiement non reçu, remboursement). */
CREATE OR REPLACE FUNCTION public.set_group_class_payment(p_booking_id uuid, p_paid boolean)
RETURNS public.graphql_jsonb_result
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $$
DECLARE uid uuid := public.request_hasura_user_id();
BEGIN
  IF p_paid IS NULL THEN RETURN public.gc_error('invalid_input'); END IF;
  UPDATE public.group_class_bookings b
  SET payment_status = CASE WHEN p_paid THEN 'paid' END, payment_updated_at = now()
  FROM public.group_class_sessions s
  JOIN public.group_classes c ON c.id = s.class_id
  WHERE b.id = p_booking_id AND s.id = b.session_id AND c.coach_id = uid;
  IF NOT FOUND THEN RETURN public.gc_error('not_found'); END IF;
  RETURN public.gc_result('{"ok": true}');
END;
$$;

DO $$
DECLARE f regprocedure;
BEGIN
  FOR f IN
    SELECT p.oid::regprocedure FROM pg_proc p
    WHERE p.pronamespace = 'public'::regnamespace AND p.proname IN (
      'gc_valid_payment_url', 'gc_tracks_payment', 'gc_payment_due',
      'declare_group_class_payment', 'set_group_class_payment')
  LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', f);
  END LOOP;
END;
$$;
