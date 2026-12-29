-- Les lives, les invités, les blocages et les signalements sont perdus. Les fonctions reviennent
-- à leur version d'avant.
DROP TRIGGER IF EXISTS group_class_sessions_close_live ON public.group_class_sessions;
DROP TRIGGER IF EXISTS group_class_bookings_close_live ON public.group_class_bookings;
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

CREATE OR REPLACE FUNCTION public.gc_cancel_sessions(p_sessions uuid[], p_reason text)
RETURNS integer
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_bookings uuid[];
  v_people integer;
  b record;
BEGIN
  UPDATE public.group_class_sessions
  SET status = 'cancelled', cancelled_at = now(), cancel_reason = NULLIF(public.gc_clean(p_reason, 200), '')
  WHERE id = ANY (p_sessions) AND status = 'scheduled';

  SELECT COALESCE(array_agg(id), '{}'), count(DISTINCT user_id)
  INTO v_bookings, v_people
  FROM public.group_class_bookings
  WHERE session_id = ANY (p_sessions) AND status IN ('confirmed', 'waitlisted');

  UPDATE public.group_class_bookings
  SET status = 'cancelled_by_coach', cancelled_at = now(), attendance = NULL, attendance_source = NULL
  WHERE id = ANY (v_bookings);

  FOR b IN SELECT user_id, session_id FROM public.group_class_bookings WHERE id = ANY (v_bookings) LOOP
    PERFORM public.gc_remove_history(b.user_id, b.session_id);
  END LOOP;

  PERFORM public.gc_notify('cancelled', v_bookings);
  RETURN v_people;
END;
$$;

CREATE OR REPLACE FUNCTION public.gc_insert_sessions(
  p_class uuid, p_series uuid, p_dates date[], p_time time, p_minutes integer, p_zone text,
  p_capacity integer, p_venue text, p_address text, p_online text, p_snapshot jsonb
)
RETURNS void
LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path = public AS $$
  INSERT INTO public.group_class_sessions (
    class_id, series_id, starts_at, ends_at, time_zone, capacity,
    venue, venue_address, online_url, content_snapshot, check_in_token
  )
  SELECT
    p_class, p_series,
    (d + p_time) AT TIME ZONE p_zone,
    ((d + p_time) AT TIME ZONE p_zone) + make_interval(mins => p_minutes),
    p_zone, p_capacity, p_venue, p_address, p_online, p_snapshot, public.gc_new_token()
  FROM unnest(p_dates) AS d;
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

CREATE OR REPLACE FUNCTION public.extend_group_class(p_class_id uuid, p_dates jsonb)
RETURNS public.graphql_jsonb_result
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid uuid := public.request_hasura_user_id();
  c public.group_classes;
  s public.group_class_sessions;
  v_dates date[];
  v_time time;
  v_error text;
BEGIN
  SELECT * INTO c FROM public.group_classes WHERE id = p_class_id AND coach_id = uid FOR UPDATE;
  IF NOT FOUND THEN RETURN public.gc_error('not_found'); END IF;
  IF c.archived_at IS NOT NULL THEN RETURN public.gc_error('archived'); END IF;
  IF NOT public.gc_can_publish(uid) THEN RETURN public.gc_error('not_available'); END IF;

  SELECT * INTO s FROM public.group_class_sessions
  WHERE class_id = p_class_id ORDER BY starts_at DESC LIMIT 1;
  IF NOT FOUND THEN RETURN public.gc_error('not_found'); END IF;

  SELECT array_agg(value::date) INTO v_dates FROM jsonb_array_elements_text(p_dates);
  v_time := (s.starts_at AT TIME ZONE s.time_zone)::time;
  v_error := public.gc_check_dates(uid, v_dates, v_time, s.time_zone);
  IF v_error IS NOT NULL THEN RETURN public.gc_error(v_error); END IF;
  -- Double appui sur « Prolonger » : la même date n'est jamais créée deux fois.
  IF EXISTS (
    SELECT 1 FROM public.group_class_sessions x JOIN unnest(v_dates) d
      ON x.starts_at = (d + v_time) AT TIME ZONE s.time_zone
    WHERE x.class_id = p_class_id AND x.status = 'scheduled'
  ) THEN
    RETURN public.gc_error('date_exists');
  END IF;

  PERFORM public.gc_insert_sessions(
    p_class_id, s.series_id, v_dates, v_time,
    (extract(epoch FROM s.ends_at - s.starts_at) / 60)::integer, s.time_zone, s.capacity,
    s.venue, s.venue_address, s.online_url, s.content_snapshot
  );
  RETURN public.gc_result(jsonb_build_object('added', cardinality(v_dates)));
EXCEPTION
  WHEN data_exception THEN RETURN public.gc_error('invalid_input');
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

CREATE OR REPLACE FUNCTION public.update_group_class_sessions(
  p_session_id uuid,
  p_scope text,
  p_changes jsonb DEFAULT '{}'::jsonb,
  p_cancel boolean DEFAULT false
)
RETURNS public.graphql_jsonb_result
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid uuid := public.request_hasura_user_id();
  v_ref public.group_class_sessions;
  s public.group_class_sessions;
  v_ids uuid[];
  v_blocked jsonb;
  v_local timestamp;
  v_start timestamptz;
  v_end timestamptz;
  v_minutes integer := (p_changes ->> 'duration_minutes')::integer;
  v_capacity integer := (p_changes ->> 'capacity')::integer;
  v_time time := NULLIF(p_changes ->> 'local_time', '')::time;
  v_date date := NULLIF(p_changes ->> 'date', '')::date;
  v_venue text;
  v_address text;
  v_online text := NULLIF(btrim(COALESCE(p_changes ->> 'online_url', '')), '');
  v_moved uuid[] := '{}';
  v_promoted uuid[] := '{}';
  v_notified uuid[];
BEGIN
  SELECT x.* INTO v_ref FROM public.group_class_sessions x
  JOIN public.group_classes c ON c.id = x.class_id
  WHERE x.id = p_session_id AND c.coach_id = uid;
  IF NOT FOUND THEN RETURN public.gc_error('not_found'); END IF;
  IF p_scope NOT IN ('one', 'following') OR (v_date IS NOT NULL AND p_scope <> 'one') THEN
    RETURN public.gc_error('invalid_input');
  END IF;

  SELECT array_agg(locked.id) INTO v_ids FROM (
    SELECT x.id FROM public.group_class_sessions x
    WHERE x.status = 'scheduled'
      AND (x.id = p_session_id OR (
        p_scope = 'following' AND x.series_id = v_ref.series_id
        AND x.starts_at >= v_ref.starts_at AND x.starts_at > now()
      ))
    ORDER BY x.id
    FOR UPDATE
  ) locked;
  IF v_ids IS NULL THEN RETURN public.gc_error('already_cancelled'); END IF;

  IF p_cancel THEN
    IF v_ref.ends_at <= now() THEN RETURN public.gc_error('session_over'); END IF;
    RETURN public.gc_result(jsonb_build_object(
      'sessions', cardinality(v_ids),
      'people', public.gc_cancel_sessions(v_ids, p_changes ->> 'reason')
    ));
  END IF;

  IF EXISTS (SELECT 1 FROM public.group_class_sessions WHERE id = ANY (v_ids) AND starts_at <= now()) THEN
    RETURN public.gc_error('session_started');
  END IF;
  IF v_minutes IS NOT NULL AND v_minutes NOT BETWEEN 15 AND 240 THEN
    RETURN public.gc_error('invalid_duration');
  END IF;
  IF v_online IS NOT NULL AND (v_online !~ '^https://[^[:space:]]+$' OR char_length(v_online) > 500) THEN
    RETURN public.gc_error('invalid_url');
  END IF;
  IF v_capacity IS NOT NULL THEN
    IF v_capacity NOT BETWEEN 1 AND 200 THEN RETURN public.gc_error('invalid_capacity'); END IF;
    SELECT jsonb_agg(jsonb_build_object(
      'session_id', x.id, 'starts_at', x.starts_at, 'time_zone', x.time_zone,
      'confirmed', public.gc_confirmed_count(x.id)
    ) ORDER BY x.starts_at) INTO v_blocked
    FROM public.group_class_sessions x
    WHERE x.id = ANY (v_ids) AND public.gc_confirmed_count(x.id) > v_capacity;
    IF v_blocked IS NOT NULL THEN
      RETURN public.gc_error('capacity_too_low', jsonb_build_object('sessions', v_blocked));
    END IF;
  END IF;

  -- D'abord vérifier toutes les dates, ensuite écrire.
  FOR s IN SELECT * FROM public.group_class_sessions WHERE id = ANY (v_ids) LOOP
    v_local := s.starts_at AT TIME ZONE s.time_zone;
    v_start := (COALESCE(v_date, v_local::date) + COALESCE(v_time, v_local::time)) AT TIME ZONE s.time_zone;
    IF v_start <= now() THEN RETURN public.gc_error('date_in_past'); END IF;
    IF v_start > now() + interval '18 months' THEN RETURN public.gc_error('date_too_far'); END IF;
  END LOOP;

  FOR s IN SELECT * FROM public.group_class_sessions WHERE id = ANY (v_ids) ORDER BY id LOOP
    v_local := s.starts_at AT TIME ZONE s.time_zone;
    v_start := (COALESCE(v_date, v_local::date) + COALESCE(v_time, v_local::time)) AT TIME ZONE s.time_zone;
    v_end := v_start + COALESCE(make_interval(mins => v_minutes), s.ends_at - s.starts_at);
    v_venue := CASE WHEN p_changes ? 'venue' THEN public.gc_clean(p_changes ->> 'venue', 80) ELSE s.venue END;
    v_address := CASE WHEN p_changes ? 'venue_address'
      THEN public.gc_clean(p_changes ->> 'venue_address', 160) ELSE s.venue_address END;
    IF NOT p_changes ? 'online_url' THEN v_online := s.online_url; END IF;

    IF (v_start, v_end, v_venue, v_address) IS DISTINCT FROM (s.starts_at, s.ends_at, s.venue, s.venue_address)
      OR (v_online IS NULL) <> (s.online_url IS NULL)
    THEN
      v_moved := v_moved || s.id;
    END IF;

    UPDATE public.group_class_sessions SET
      starts_at = v_start,
      ends_at = v_end,
      venue = v_venue,
      venue_address = v_address,
      online_url = v_online,
      capacity = COALESCE(v_capacity, capacity),
      rescheduled_at = CASE WHEN s.id = ANY (v_moved) THEN clock_timestamp() ELSE rescheduled_at END,
      previous_starts_at = CASE
        WHEN v_start <> s.starts_at THEN s.starts_at
        WHEN s.id = ANY (v_moved) THEN NULL
        ELSE previous_starts_at END
    WHERE id = s.id;
  END LOOP;

  -- Prévenir avant de promouvoir : une personne promue reçoit directement le nouvel horaire.
  SELECT COALESCE(array_agg(id), '{}') INTO v_notified FROM public.group_class_bookings
  WHERE session_id = ANY (v_moved) AND status IN ('confirmed', 'waitlisted');
  PERFORM public.gc_notify('changed', v_notified);

  FOR s IN SELECT * FROM public.group_class_sessions WHERE id = ANY (v_ids) ORDER BY id LOOP
    v_promoted := v_promoted || public.gc_promote(s.id);
  END LOOP;
  PERFORM public.gc_notify('promoted', v_promoted);

  RETURN public.gc_result(jsonb_build_object(
    'sessions', cardinality(v_ids),
    'people', (SELECT count(DISTINCT user_id) FROM public.group_class_bookings WHERE id = ANY (v_notified)),
    'promoted', cardinality(v_promoted)
  ));
EXCEPTION
  WHEN data_exception OR check_violation THEN RETURN public.gc_error('invalid_input');
END;
$$;

CREATE OR REPLACE FUNCTION public.book_group_class(
  p_token text,
  p_session_ids jsonb,
  p_history_opt_out boolean DEFAULT false
)
RETURNS public.graphql_jsonb_result
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid uuid := public.request_hasura_user_id();
  c public.group_classes;
  s public.group_class_sessions;
  b public.group_class_bookings;
  v_ids uuid[];
  v_attempts integer;
  v_status text;
  v_booking uuid;
  v_changed uuid[] := '{}';
  v_results jsonb := '[]'::jsonb;
BEGIN
  IF uid IS NULL THEN RETURN public.gc_error('not_authenticated'); END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = uid) THEN
    RETURN public.gc_error('profile_missing');
  END IF;
  SELECT array_agg(DISTINCT value::uuid) INTO v_ids FROM jsonb_array_elements_text(p_session_ids);
  IF v_ids IS NULL OR cardinality(v_ids) > 26 THEN RETURN public.gc_error('invalid_input'); END IF;

  SELECT r.count INTO v_attempts FROM public.consume_rate_limit('group-class-book:' || uid::text, 3600) r;
  IF v_attempts > 30 THEN RETURN public.gc_error('rate_limited'); END IF;

  -- FOR SHARE : une archive ou un changement d'accès simultané attend ou passe avant.
  SELECT * INTO c FROM public.group_classes
  WHERE share_token = p_token AND archived_at IS NULL AND coach_id IS NOT NULL FOR SHARE;
  IF NOT FOUND THEN RETURN public.gc_error('invalid_link'); END IF;
  IF c.coach_id = uid THEN RETURN public.gc_error('own_class'); END IF;
  IF c.access = 'clients' AND NOT public.gc_is_active_client(c.coach_id, uid) THEN
    RETURN public.gc_error('clients_only');
  END IF;

  PERFORM 1 FROM public.group_class_sessions
  WHERE class_id = c.id AND id = ANY (v_ids) ORDER BY id FOR UPDATE;

  FOR s IN
    SELECT * FROM public.group_class_sessions
    WHERE class_id = c.id AND id = ANY (v_ids) ORDER BY starts_at
  LOOP
    SELECT * INTO b FROM public.group_class_bookings
    WHERE session_id = s.id AND user_id = uid FOR UPDATE;

    IF s.status = 'cancelled' THEN v_status := 'session_cancelled';
    ELSIF s.starts_at <= clock_timestamp() THEN v_status := 'session_started';
    ELSIF b.status = 'removed_by_coach' THEN v_status := 'removed';
    ELSIF b.status = 'confirmed' THEN v_status := 'confirmed';
    ELSE
      IF public.gc_confirmed_count(s.id) < s.capacity THEN v_status := 'confirmed';
      ELSIF b.status = 'waitlisted' THEN v_status := 'waitlisted';
      ELSIF c.waitlist_enabled THEN v_status := 'waitlisted';
      ELSE v_status := 'full';
      END IF;

      IF v_status <> 'full' AND b.status IS DISTINCT FROM v_status THEN
        INSERT INTO public.group_class_bookings AS x
          (session_id, user_id, status, booked_at, queued_at, history_opt_out)
        VALUES (
          s.id, uid, v_status, clock_timestamp(),
          CASE WHEN v_status = 'waitlisted' THEN clock_timestamp() END, p_history_opt_out
        )
        ON CONFLICT (session_id, user_id) DO UPDATE SET
          status = EXCLUDED.status, booked_at = EXCLUDED.booked_at, queued_at = EXCLUDED.queued_at,
          history_opt_out = EXCLUDED.history_opt_out, promoted_at = NULL, cancelled_at = NULL,
          late_cancel = false, attendance = NULL, attendance_source = NULL,
          history_dismissed_at = NULL
        RETURNING x.id INTO v_booking;
        v_changed := v_changed || v_booking;
      END IF;
    END IF;

    v_results := v_results || jsonb_build_object(
      'session_id', s.id,
      'status', v_status,
      'position', CASE WHEN v_status = 'waitlisted' THEN public.gc_position(s.id, uid) END
    );
  END LOOP;

  PERFORM public.gc_notify('booked', v_changed);
  RETURN public.gc_result(jsonb_build_object('results', v_results));
EXCEPTION
  WHEN data_exception THEN RETURN public.gc_error('invalid_input');
END;
$$;

CREATE OR REPLACE FUNCTION public.gc_public_session(s public.group_class_sessions, p_user uuid)
RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object(
    'id', s.id,
    'starts_at', s.starts_at,
    'ends_at', s.ends_at,
    'time_zone', s.time_zone,
    'capacity', s.capacity,
    'confirmed', public.gc_confirmed_count(s.id),
    'waitlisted', public.gc_waitlist_count(s.id),
    'venue', s.venue,
    'venue_address', s.venue_address,
    'online', s.online_url IS NOT NULL,
    'status', s.status,
    'cancel_reason', s.cancel_reason,
    'my_status', (SELECT b.status FROM public.group_class_bookings b
                  WHERE b.session_id = s.id AND b.user_id = p_user)
  );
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

CREATE OR REPLACE FUNCTION public.gc_coach_session(s public.group_class_sessions)
RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object(
    'id', s.id,
    'class_id', s.class_id,
    'series_id', s.series_id,
    'starts_at', s.starts_at,
    'ends_at', s.ends_at,
    'time_zone', s.time_zone,
    'capacity', s.capacity,
    'venue', s.venue,
    'venue_address', s.venue_address,
    'online_url', s.online_url,
    'status', s.status,
    'cancel_reason', s.cancel_reason,
    'confirmed', count(*) FILTER (WHERE b.status = 'confirmed'),
    'waitlisted', count(*) FILTER (WHERE b.status = 'waitlisted'),
    'present', count(*) FILTER (WHERE b.attendance = 'present'),
    'present_qr', count(*) FILTER (WHERE b.attendance = 'present' AND b.attendance_source = 'qr'),
    'absent', count(*) FILTER (WHERE b.attendance = 'absent'),
    'late_cancels', count(*) FILTER (WHERE b.status = 'cancelled_by_user' AND b.late_cancel)
  )
  FROM public.group_class_bookings b WHERE b.session_id = s.id;
$$;

CREATE OR REPLACE FUNCTION public.get_my_group_classes(p_from timestamptz, p_to timestamptz)
RETURNS public.graphql_jsonb_result
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid uuid := public.request_hasura_user_id();
  v_seen timestamptz;
BEGIN
  IF uid IS NULL THEN RETURN public.gc_error('not_authenticated'); END IF;
  SELECT coach_seen_at INTO v_seen FROM public.group_class_preferences WHERE user_id = uid;
  RETURN public.gc_result(jsonb_build_object(
    'can_publish', public.gc_can_publish(uid),
    'new_bookings', (
      SELECT count(*) FROM public.group_class_bookings b
      JOIN public.group_class_sessions s ON s.id = b.session_id
      JOIN public.group_classes c ON c.id = s.class_id
      WHERE c.coach_id = uid AND b.status IN ('confirmed', 'waitlisted')
        AND s.starts_at > now() AND b.booked_at > COALESCE(v_seen, '-infinity')
    ),
    'classes', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'id', c.id, 'title', c.title, 'share_token', c.share_token,
        'archived', c.archived_at IS NOT NULL,
        'next_starts_at', (SELECT min(s.starts_at) FROM public.group_class_sessions s
          WHERE s.class_id = c.id AND s.status = 'scheduled' AND s.starts_at > now())
      ) ORDER BY c.archived_at IS NOT NULL, c.title)
      FROM public.group_classes c WHERE c.coach_id = uid
    ), '[]'::jsonb),
    'sessions', COALESCE((
      SELECT jsonb_agg(public.gc_coach_session(s) || jsonb_build_object('title', c.title)
        ORDER BY s.starts_at)
      FROM public.group_class_sessions s JOIN public.group_classes c ON c.id = s.class_id
      WHERE c.coach_id = uid AND s.starts_at >= p_from AND s.starts_at < LEAST(p_to, p_from + interval '62 days')
    ), '[]'::jsonb)
  ));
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

DROP FUNCTION IF EXISTS public.group_class_sessions_close_live();
DROP FUNCTION IF EXISTS public.group_class_bookings_close_live();
DROP FUNCTION IF EXISTS public.group_class_live(uuid, text, uuid, jsonb);
DROP FUNCTION IF EXISTS public.group_class_live_act(uuid, text, jsonb, text);
DROP FUNCTION IF EXISTS public.gc_live(uuid, text, uuid, jsonb);
DROP FUNCTION IF EXISTS public.gc_live_act(uuid, text, jsonb, text);
DROP FUNCTION IF EXISTS public.claim_group_class_guest(text);
DROP FUNCTION IF EXISTS public.group_class_guest(text, jsonb);
DROP FUNCTION IF EXISTS public.group_class_live_media(text, jsonb);
DROP FUNCTION IF EXISTS public.set_group_class_live_ready(boolean);
DROP FUNCTION IF EXISTS public.admin_group_class_live(jsonb);
DROP FUNCTION IF EXISTS public.gc_block(uuid, uuid, uuid);
DROP FUNCTION IF EXISTS public.gc_live_finish(uuid);
DROP FUNCTION IF EXISTS public.gc_live_gate(public.group_class_sessions, uuid, text);
DROP FUNCTION IF EXISTS public.gc_live_month_gb();
DROP FUNCTION IF EXISTS public.gc_live_gb(double precision);
DROP FUNCTION IF EXISTS public.gc_is_blocked(uuid, uuid);
DROP FUNCTION IF EXISTS public.gc_live_right(uuid);
DROP FUNCTION IF EXISTS public.gc_live_url(uuid);
DROP FUNCTION IF EXISTS public.gc_is_live_url(text);
DROP FUNCTION IF EXISTS public.gc_booking_name(public.group_class_bookings, bigint);

DROP TABLE IF EXISTS public.group_class_reports;
DROP TABLE IF EXISTS public.group_class_blocks;
DROP TABLE IF EXISTS public.group_class_live_visits;
DELETE FROM public.group_class_notifications WHERE guest_id IS NOT NULL;
DELETE FROM public.group_class_bookings WHERE guest_id IS NOT NULL;
-- L'adresse d'un live ne mène plus nulle part.
UPDATE public.group_class_sessions SET online_url = NULL WHERE live_enabled;
UPDATE public.group_class_bookings SET attendance_source = 'coach' WHERE attendance_source = 'live';
ALTER TABLE public.group_class_notifications
  DROP CONSTRAINT IF EXISTS group_class_notifications_one_person,
  DROP COLUMN IF EXISTS guest_id,
  ALTER COLUMN user_id SET NOT NULL;
ALTER TABLE public.group_class_bookings
  DROP CONSTRAINT IF EXISTS group_class_bookings_one_person,
  DROP CONSTRAINT IF EXISTS group_class_bookings_attendance_source_check,
  DROP COLUMN IF EXISTS guest_id,
  DROP COLUMN IF EXISTS live_seconds,
  DROP COLUMN IF EXISTS live_mic_open,
  DROP COLUMN IF EXISTS live_camera_blocked,
  ALTER COLUMN user_id SET NOT NULL,
  ADD CONSTRAINT group_class_bookings_attendance_source_check
    CHECK (attendance_source IN ('coach', 'participant', 'qr'));
DROP TABLE IF EXISTS public.group_class_guests;
ALTER TABLE public.group_class_preferences DROP COLUMN IF EXISTS live_rules_accepted_at;
ALTER TABLE public.group_class_settings
  DROP COLUMN IF EXISTS live_ready, DROP COLUMN IF EXISTS live_enabled, DROP COLUMN IF EXISTS live_monthly_gb;
ALTER TABLE public.group_class_sessions
  DROP COLUMN IF EXISTS live_enabled, DROP COLUMN IF EXISTS live_started_at,
  DROP COLUMN IF EXISTS live_ended_at, DROP COLUMN IF EXISTS live_state, DROP COLUMN IF EXISTS live_gb;
ALTER TABLE public.group_classes DROP COLUMN IF EXISTS guest_allowed;
