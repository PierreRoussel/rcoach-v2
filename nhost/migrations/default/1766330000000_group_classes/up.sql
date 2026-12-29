-- Séances collectives : un coach publie un cours (fiche), des dates à places limitées, et des
-- participants réservent avec un lien. Migration additive : rien n'est renommé ni supprimé.
--
-- Aucun droit de table pour les rôles user et public : tout passe par les fonctions ci-dessous,
-- car Hasura filtre les lignes mais pas les colonnes selon la personne (visio, QR, inscrits).
-- Les refus attendus sont renvoyés en JSON ({"error": "code"}) : Hasura masque le texte des
-- exceptions Postgres aux utilisateurs.
--
-- Ordre des verrous, partout : séances par id croissant, puis réservations.

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.group_classes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  -- NULL quand le coach supprime son compte : l'historique des participants garde le titre.
  coach_id uuid REFERENCES public.profiles (id) ON DELETE SET NULL,
  workout_template_id uuid REFERENCES public.workout_templates (id) ON DELETE SET NULL,
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  level text CHECK (level IN ('all', 'beginner', 'advanced')),
  access text NOT NULL DEFAULT 'link' CHECK (access IN ('link', 'clients')),
  share_token text NOT NULL UNIQUE,
  cancel_deadline_minutes integer NOT NULL DEFAULT 720
    CHECK (cancel_deadline_minutes BETWEEN 0 AND 10080),
  waitlist_enabled boolean NOT NULL DEFAULT true,
  price_label text CHECK (char_length(price_label) <= 40),
  archived_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT group_classes_title_length CHECK (char_length(title) BETWEEN 1 AND 80),
  CONSTRAINT group_classes_description_length CHECK (char_length(description) <= 600)
);
CREATE INDEX IF NOT EXISTS group_classes_coach_idx ON public.group_classes (coach_id);
CREATE INDEX IF NOT EXISTS group_classes_template_idx ON public.group_classes (workout_template_id);

CREATE TABLE IF NOT EXISTS public.group_class_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id uuid NOT NULL REFERENCES public.group_classes (id) ON DELETE CASCADE,
  series_id uuid NOT NULL,
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  time_zone text NOT NULL DEFAULT 'Europe/Paris',
  capacity integer NOT NULL CHECK (capacity BETWEEN 1 AND 200),
  venue text NOT NULL DEFAULT '' CHECK (char_length(venue) <= 80),
  venue_address text NOT NULL DEFAULT '' CHECK (char_length(venue_address) <= 160),
  online_url text CHECK (online_url ~ '^https://[^[:space:]]+$' AND char_length(online_url) <= 500),
  -- Copie du modèle au format ProgramTemplateSnapshot, figée à la publication.
  content_snapshot jsonb,
  status text NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'cancelled')),
  -- Dernier changement d'horaire ou de lieu, et l'horaire d'avant (affiché aux inscrits).
  rescheduled_at timestamptz,
  previous_starts_at timestamptz,
  cancel_reason text CHECK (char_length(cancel_reason) <= 200),
  cancelled_at timestamptz,
  check_in_token text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT group_class_sessions_order CHECK (ends_at > starts_at)
);
CREATE INDEX IF NOT EXISTS group_class_sessions_class_idx
  ON public.group_class_sessions (class_id, starts_at);
CREATE INDEX IF NOT EXISTS group_class_sessions_series_idx
  ON public.group_class_sessions (series_id, starts_at);
CREATE INDEX IF NOT EXISTS group_class_sessions_starts_idx
  ON public.group_class_sessions (starts_at);

CREATE TABLE IF NOT EXISTS public.group_class_bookings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL REFERENCES public.group_class_sessions (id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  status text NOT NULL CHECK (status IN (
    'confirmed', 'waitlisted', 'cancelled_by_user', 'cancelled_by_coach', 'removed_by_coach', 'expired'
  )),
  -- Dernière réservation (une annulation puis une nouvelle réservation réutilisent la ligne).
  booked_at timestamptz NOT NULL DEFAULT now(),
  queued_at timestamptz,
  promoted_at timestamptz,
  cancelled_at timestamptz,
  late_cancel boolean NOT NULL DEFAULT false,
  attendance text CHECK (attendance IN ('present', 'absent')),
  attendance_source text CHECK (attendance_source IN ('coach', 'participant', 'qr')),
  history_opt_out boolean NOT NULL DEFAULT false,
  -- Séance d'historique supprimée ou détachée par la personne : ne jamais la recréer.
  history_dismissed_at timestamptz,
  -- « Garder les deux » à la question « Est-ce la même séance ? ».
  merge_dismissed_at timestamptz,
  recap_opened_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT group_class_bookings_session_user_key UNIQUE (session_id, user_id),
  CONSTRAINT group_class_bookings_attendance_confirmed CHECK (attendance IS NULL OR status = 'confirmed')
);
CREATE INDEX IF NOT EXISTS group_class_bookings_user_idx ON public.group_class_bookings (user_id);
CREATE INDEX IF NOT EXISTS group_class_bookings_queue_idx
  ON public.group_class_bookings (session_id, queued_at) WHERE status = 'waitlisted';

-- File d'envoi des emails. Pas de clé étrangère vers la séance : le message part même si elle disparaît.
CREATE TABLE IF NOT EXISTS public.group_class_notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('booked', 'promoted', 'reminder', 'changed', 'cancelled', 'removed')),
  payload jsonb NOT NULL,
  dedupe_key text NOT NULL UNIQUE,
  send_after timestamptz NOT NULL DEFAULT now(),
  -- Au-delà, le message n'a plus de sens (cours commencé) : il est abandonné.
  expires_at timestamptz,
  locked_until timestamptz,
  sent_at timestamptz,
  attempts integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS group_class_notifications_pending_idx
  ON public.group_class_notifications (send_after) WHERE sent_at IS NULL;
CREATE INDEX IF NOT EXISTS group_class_notifications_user_idx
  ON public.group_class_notifications (user_id);

CREATE TABLE IF NOT EXISTS public.group_class_preferences (
  user_id uuid PRIMARY KEY REFERENCES public.profiles (id) ON DELETE CASCADE,
  reminders_enabled boolean NOT NULL DEFAULT true,
  -- Dernière visite de la page « Cours » (compteur de nouvelles réservations du coach).
  coach_seen_at timestamptz
);

-- Ouverture progressive : quelques coachs d'abord, puis tous. Réglé dans l'admin.
CREATE TABLE IF NOT EXISTS public.group_class_settings (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  open_to_all boolean NOT NULL DEFAULT false
);
INSERT INTO public.group_class_settings (id) VALUES (true) ON CONFLICT DO NOTHING;

CREATE TABLE IF NOT EXISTS public.group_class_pilots (
  coach_id uuid PRIMARY KEY REFERENCES public.profiles (id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------------
-- Fonctions internes (aucune n'est exposée)
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.gc_result(p_value jsonb)
RETURNS public.graphql_jsonb_result
LANGUAGE plpgsql IMMUTABLE AS $$
DECLARE result public.graphql_jsonb_result;
BEGIN
  result.value := p_value;
  RETURN result;
END;
$$;

CREATE OR REPLACE FUNCTION public.gc_error(p_code text, p_extra jsonb DEFAULT '{}'::jsonb)
RETURNS public.graphql_jsonb_result
LANGUAGE sql IMMUTABLE AS $$
  SELECT public.gc_result(jsonb_build_object('error', p_code) || p_extra);
$$;

/* Jeton d'URL, 96 bits. gen_random_uuid() est cryptographique et sans extension. */
CREATE OR REPLACE FUNCTION public.gc_new_token()
RETURNS text
LANGUAGE sql VOLATILE AS $$
  SELECT translate(
    encode(decode(substr(md5(gen_random_uuid()::text || gen_random_uuid()::text), 1, 24), 'hex'), 'base64'),
    '+/=', '-_'
  );
$$;

CREATE OR REPLACE FUNCTION public.gc_clean(p_text text, p_max integer)
RETURNS text
LANGUAGE sql IMMUTABLE AS $$
  SELECT left(btrim(regexp_replace(COALESCE(p_text, ''), '[[:cntrl:]]+', ' ', 'g')), p_max);
$$;

/* Description : les retours à la ligne sont gardés. */
CREATE OR REPLACE FUNCTION public.gc_clean_multiline(p_text text, p_max integer)
RETURNS text
LANGUAGE sql IMMUTABLE AS $$
  SELECT left(btrim(regexp_replace(
    replace(COALESCE(p_text, ''), E'\r', ''), '[\x01-\x09\x0b-\x1f\x7f]+', ' ', 'g')), p_max);
$$;

CREATE OR REPLACE FUNCTION public.gc_can_publish(p_user uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = p_user
      AND (
        p.role = 'admin'
        OR (p.role IN ('coach', 'both') AND (
          (SELECT s.open_to_all FROM public.group_class_settings s)
          OR EXISTS (SELECT 1 FROM public.group_class_pilots g WHERE g.coach_id = p.id)
        ))
      )
  );
$$;

CREATE OR REPLACE FUNCTION public.gc_coach_name(p_coach uuid)
RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT COALESCE(
    (SELECT NULLIF(btrim(c.display_name_pro), '') FROM public.coach_profiles c WHERE c.user_id = p_coach),
    (SELECT NULLIF(btrim(p.display_name), '') FROM public.profiles p WHERE p.id = p_coach),
    'Votre coach'
  );
$$;

CREATE OR REPLACE FUNCTION public.gc_is_active_client(p_coach uuid, p_user uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.coach_clients cc
    WHERE cc.coach_id = p_coach AND cc.athlete_id = p_user AND cc.status = 'active'
  );
$$;

CREATE OR REPLACE FUNCTION public.gc_confirmed_count(p_session uuid)
RETURNS integer
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT count(*)::integer FROM public.group_class_bookings b
  WHERE b.session_id = p_session AND b.status = 'confirmed';
$$;

CREATE OR REPLACE FUNCTION public.gc_waitlist_count(p_session uuid)
RETURNS integer
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT count(*)::integer FROM public.group_class_bookings b
  WHERE b.session_id = p_session AND b.status = 'waitlisted';
$$;

/* Jusqu'à quand la personne peut annuler sans mention « tardive ». */
CREATE OR REPLACE FUNCTION public.gc_free_cancel_until(
  b public.group_class_bookings,
  s public.group_class_sessions,
  p_deadline_minutes integer
)
RETURNS timestamptz
LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE
    WHEN s.rescheduled_at > COALESCE(b.promoted_at, b.booked_at) THEN s.starts_at
    WHEN b.promoted_at IS NOT NULL THEN
      GREATEST(s.starts_at - make_interval(mins => p_deadline_minutes), s.starts_at - interval '2 hours')
    ELSE s.starts_at - make_interval(mins => p_deadline_minutes)
  END;
$$;

/* Donne les places libres aux premiers de la file. La séance doit être verrouillée. */
CREATE OR REPLACE FUNCTION public.gc_promote(p_session uuid)
RETURNS uuid[]
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  s public.group_class_sessions;
  v_free integer;
  v_ids uuid[];
BEGIN
  SELECT * INTO s FROM public.group_class_sessions WHERE id = p_session;
  -- Gel à 2 h : personne ne découvre une place juste avant le cours.
  IF s.status <> 'scheduled' OR now() >= s.starts_at - interval '2 hours' THEN
    RETURN '{}';
  END IF;
  v_free := s.capacity - public.gc_confirmed_count(p_session);
  IF v_free <= 0 THEN
    RETURN '{}';
  END IF;

  WITH next AS (
    SELECT id FROM public.group_class_bookings
    WHERE session_id = p_session AND status = 'waitlisted'
    ORDER BY queued_at, id
    LIMIT v_free
    FOR UPDATE
  ), promoted AS (
    UPDATE public.group_class_bookings b
    SET status = 'confirmed', promoted_at = clock_timestamp()
    FROM next WHERE b.id = next.id
    RETURNING b.id
  )
  SELECT COALESCE(array_agg(id), '{}') INTO v_ids FROM promoted;
  RETURN v_ids;
END;
$$;

/* Un seul email par personne, avec toutes ses dates. Le texte complet est figé dans la file. */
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

/* Annule des séances déjà verrouillées et prévient tout le monde. */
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

/* Verrouille la séance si elle appartient au coach. */
CREATE OR REPLACE FUNCTION public.gc_lock_coach_session(p_session uuid, p_coach uuid)
RETURNS public.group_class_sessions
LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path = public AS $$
  SELECT s.* FROM public.group_class_sessions s
  JOIN public.group_classes c ON c.id = s.class_id
  WHERE s.id = p_session AND c.coach_id = p_coach
  FOR UPDATE OF s;
$$;

/* Dates locales + heure locale : 19 h reste 19 h au changement d'heure. */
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

/* Contrôles communs à la publication et à la prolongation. NULL si tout va bien. */
CREATE OR REPLACE FUNCTION public.gc_check_dates(p_coach uuid, p_dates date[], p_time time, p_zone text)
RETURNS text
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $$
DECLARE v_count integer := COALESCE(cardinality(p_dates), 0);
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_timezone_names WHERE name = p_zone) THEN
    RETURN 'invalid_time_zone';
  END IF;
  IF v_count = 0 OR p_time IS NULL OR (SELECT count(DISTINCT d) FROM unnest(p_dates) d) <> v_count THEN
    RETURN 'invalid_dates';
  END IF;
  IF v_count > 26 THEN
    RETURN 'too_many_dates';
  END IF;
  IF EXISTS (SELECT 1 FROM unnest(p_dates) d WHERE ((d + p_time) AT TIME ZONE p_zone) <= now()) THEN
    RETURN 'date_in_past';
  END IF;
  IF EXISTS (SELECT 1 FROM unnest(p_dates) d WHERE d > (now() + interval '18 months')::date) THEN
    RETURN 'date_too_far';
  END IF;
  -- Sérialise les publications d'un même coach pour que le plafond tienne.
  PERFORM pg_advisory_xact_lock(hashtextextended('group-class:' || p_coach::text, 0));
  IF v_count + (
    SELECT count(*) FROM public.group_class_sessions s
    JOIN public.group_classes c ON c.id = s.class_id
    WHERE c.coach_id = p_coach AND s.status = 'scheduled' AND s.starts_at > now()
  ) > 200 THEN
    RETURN 'too_many_sessions';
  END IF;
  RETURN NULL;
END;
$$;

CREATE OR REPLACE FUNCTION public.gc_valid_snapshot(p_snapshot jsonb)
RETURNS boolean
LANGUAGE sql IMMUTABLE AS $$
  SELECT p_snapshot IS NULL OR jsonb_typeof(p_snapshot) = 'null' OR (
    jsonb_typeof(p_snapshot) = 'object'
    AND jsonb_typeof(p_snapshot -> 'exercises') = 'array'
    AND octet_length(p_snapshot::text) <= 200000
  );
$$;

-- ---------------------------------------------------------------------------
-- Coach : publier et gérer
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.publish_group_class(p_input jsonb)
RETURNS public.graphql_jsonb_result
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid uuid := public.request_hasura_user_id();
  v_title text := public.gc_clean(p_input ->> 'title', 80);
  v_zone text := COALESCE(NULLIF(p_input ->> 'time_zone', ''), 'Europe/Paris');
  v_online text := NULLIF(btrim(COALESCE(p_input ->> 'online_url', '')), '');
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
  IF NOT public.gc_valid_snapshot(v_snapshot) THEN RETURN public.gc_error('invalid_input'); END IF;
  v_error := public.gc_check_dates(uid, v_dates, v_time, v_zone);
  IF v_error IS NOT NULL THEN RETURN public.gc_error(v_error); END IF;

  -- Un modèle supprimé entre-temps n'empêche pas de publier : le contenu est déjà copié.
  SELECT t.id INTO v_template FROM public.workout_templates t WHERE t.id = v_template AND t.user_id = uid;

  v_token := public.gc_new_token();
  INSERT INTO public.group_classes (
    coach_id, workout_template_id, title, description, level, access, share_token,
    cancel_deadline_minutes, waitlist_enabled, price_label
  ) VALUES (
    uid, v_template, v_title, public.gc_clean_multiline(p_input ->> 'description', 600),
    NULLIF(p_input ->> 'level', ''), COALESCE(NULLIF(p_input ->> 'access', ''), 'link'), v_token,
    v_deadline, COALESCE((p_input ->> 'waitlist_enabled')::boolean, true),
    NULLIF(public.gc_clean(p_input ->> 'price_label', 40), '')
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

/* Ajoute des dates à la dernière série, avec les réglages de sa dernière séance. */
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

/* Fiche du cours. Archiver coupe le lien ; rouvrir en crée un nouveau. */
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
  IF v_archive AND c.archived_at IS NULL THEN
    c.archived_at := now();
  ELSIF NOT v_archive AND c.archived_at IS NOT NULL THEN
    c.archived_at := NULL;
    c.share_token := public.gc_new_token();
  END IF;

  UPDATE public.group_classes SET
    title = c.title, description = c.description, level = c.level, access = c.access,
    cancel_deadline_minutes = c.cancel_deadline_minutes, waitlist_enabled = c.waitlist_enabled,
    price_label = c.price_label, archived_at = c.archived_at, share_token = c.share_token,
    updated_at = now()
  WHERE id = p_class_id;
  RETURN public.gc_result(jsonb_build_object('share_token', c.share_token));
EXCEPTION
  WHEN data_exception OR check_violation OR not_null_violation THEN
    RETURN public.gc_error('invalid_input');
END;
$$;

CREATE OR REPLACE FUNCTION public.rotate_group_class_link(p_class_id uuid)
RETURNS public.graphql_jsonb_result
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $$
DECLARE v_token text;
BEGIN
  UPDATE public.group_classes SET share_token = public.gc_new_token(), updated_at = now()
  WHERE id = p_class_id AND coach_id = public.request_hasura_user_id() AND archived_at IS NULL
  RETURNING share_token INTO v_token;
  IF v_token IS NULL THEN RETURN public.gc_error('not_found'); END IF;
  RETURN public.gc_result(jsonb_build_object('share_token', v_token));
END;
$$;

CREATE OR REPLACE FUNCTION public.rotate_group_class_check_in(p_session_id uuid)
RETURNS public.graphql_jsonb_result
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $$
DECLARE v_token text;
BEGIN
  UPDATE public.group_class_sessions s SET check_in_token = public.gc_new_token()
  FROM public.group_classes c
  WHERE s.id = p_session_id AND c.id = s.class_id AND c.coach_id = public.request_hasura_user_id()
  RETURNING s.check_in_token INTO v_token;
  IF v_token IS NULL THEN RETURN public.gc_error('not_found'); END IF;
  RETURN public.gc_result(jsonb_build_object('check_in_token', v_token));
END;
$$;

/* Remplace le contenu des séances à venir par l'état actuel du modèle. */
CREATE OR REPLACE FUNCTION public.refresh_group_class_content(p_class_id uuid, p_snapshot jsonb)
RETURNS public.graphql_jsonb_result
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $$
DECLARE v_count integer;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.group_classes
    WHERE id = p_class_id AND coach_id = public.request_hasura_user_id()
  ) THEN
    RETURN public.gc_error('not_found');
  END IF;
  IF p_snapshot IS NULL OR NOT public.gc_valid_snapshot(p_snapshot) THEN
    RETURN public.gc_error('invalid_input');
  END IF;
  UPDATE public.group_class_sessions SET content_snapshot = p_snapshot
  WHERE class_id = p_class_id AND status = 'scheduled' AND starts_at > now();
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN public.gc_result(jsonb_build_object('updated', v_count));
END;
$$;

/*
 * Modifier ou annuler « cette séance » (one) ou « celle-ci et les suivantes » (following).
 * Seuls les champs présents dans p_changes sont touchés. Tout ou rien.
 */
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

CREATE OR REPLACE FUNCTION public.remove_group_class_participant(p_booking_id uuid)
RETURNS public.graphql_jsonb_result
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid uuid := public.request_hasura_user_id();
  s public.group_class_sessions;
  v_session uuid;
BEGIN
  SELECT session_id INTO v_session FROM public.group_class_bookings WHERE id = p_booking_id;
  s := public.gc_lock_coach_session(v_session, uid);
  IF s.id IS NULL THEN RETURN public.gc_error('not_found'); END IF;
  IF s.status <> 'scheduled' OR s.ends_at <= now() THEN RETURN public.gc_error('session_over'); END IF;

  UPDATE public.group_class_bookings
  SET status = 'removed_by_coach', cancelled_at = now(), attendance = NULL, attendance_source = NULL
  WHERE id = p_booking_id AND status IN ('confirmed', 'waitlisted');
  IF NOT FOUND THEN RETURN public.gc_error('not_found'); END IF;

  PERFORM public.gc_notify('removed', ARRAY[p_booking_id]);
  PERFORM public.gc_notify('promoted', public.gc_promote(s.id));
  RETURN public.gc_result('{"ok": true}');
END;
$$;

-- ---------------------------------------------------------------------------
-- Participant : réserver, annuler
-- ---------------------------------------------------------------------------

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

/* Rang sur la liste d'attente, à partir de 1. */
CREATE OR REPLACE FUNCTION public.gc_position(p_session uuid, p_user uuid)
RETURNS integer
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT count(*)::integer FROM public.group_class_bookings o
  JOIN public.group_class_bookings me ON me.session_id = o.session_id AND me.user_id = p_user
  WHERE o.session_id = p_session AND o.status = 'waitlisted' AND me.status = 'waitlisted'
    AND (o.queued_at, o.id) <= (me.queued_at, me.id);
$$;

CREATE OR REPLACE FUNCTION public.cancel_group_class_booking(p_session_id uuid)
RETURNS public.graphql_jsonb_result
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid uuid := public.request_hasura_user_id();
  s public.group_class_sessions;
  b public.group_class_bookings;
  v_deadline integer;
  v_late boolean;
BEGIN
  SELECT x.* INTO s FROM public.group_class_sessions x
  WHERE x.id = p_session_id
    AND EXISTS (SELECT 1 FROM public.group_class_bookings m WHERE m.session_id = x.id AND m.user_id = uid)
  FOR UPDATE;
  IF NOT FOUND THEN RETURN public.gc_error('not_found'); END IF;
  SELECT * INTO b FROM public.group_class_bookings
  WHERE session_id = p_session_id AND user_id = uid FOR UPDATE;

  IF b.status = 'cancelled_by_user' THEN
    RETURN public.gc_result(jsonb_build_object('late', b.late_cancel));
  END IF;
  IF b.status NOT IN ('confirmed', 'waitlisted') OR s.status <> 'scheduled' THEN
    RETURN public.gc_error('not_found');
  END IF;
  IF s.starts_at <= now() THEN RETURN public.gc_error('session_started'); END IF;

  SELECT cancel_deadline_minutes INTO v_deadline FROM public.group_classes WHERE id = s.class_id;
  v_late := b.status = 'confirmed' AND now() > public.gc_free_cancel_until(b, s, v_deadline);

  UPDATE public.group_class_bookings
  SET status = 'cancelled_by_user', cancelled_at = now(), late_cancel = v_late,
      attendance = NULL, attendance_source = NULL
  WHERE id = b.id;
  PERFORM public.gc_notify('promoted', public.gc_promote(s.id));
  RETURN public.gc_result(jsonb_build_object('late', v_late));
END;
$$;

CREATE OR REPLACE FUNCTION public.set_group_class_booking_options(p_session_id uuid, p_options jsonb)
RETURNS public.graphql_jsonb_result
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $$
DECLARE uid uuid := public.request_hasura_user_id();
BEGIN
  UPDATE public.group_class_bookings SET
    history_opt_out = COALESCE((p_options ->> 'history_opt_out')::boolean, history_opt_out),
    recap_opened_at = CASE WHEN (p_options ->> 'recap_opened')::boolean
      THEN COALESCE(recap_opened_at, now()) ELSE recap_opened_at END
  WHERE session_id = p_session_id AND user_id = uid;
  IF NOT FOUND THEN RETURN public.gc_error('not_found'); END IF;
  RETURN public.gc_result('{"ok": true}');
EXCEPTION
  WHEN data_exception THEN RETURN public.gc_error('invalid_input');
END;
$$;

CREATE OR REPLACE FUNCTION public.set_group_class_reminders(p_enabled boolean)
RETURNS public.graphql_jsonb_result
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $$
DECLARE uid uuid := public.request_hasura_user_id();
BEGIN
  IF uid IS NULL OR p_enabled IS NULL THEN RETURN public.gc_error('invalid_input'); END IF;
  INSERT INTO public.group_class_preferences (user_id, reminders_enabled) VALUES (uid, p_enabled)
  ON CONFLICT (user_id) DO UPDATE SET reminders_enabled = EXCLUDED.reminders_enabled;
  RETURN public.gc_result(jsonb_build_object('reminders_enabled', p_enabled));
END;
$$;

-- ---------------------------------------------------------------------------
-- Lectures
-- ---------------------------------------------------------------------------

/* Ce qu'une personne extérieure peut voir d'une séance : ni inscrits, ni lien de visio. */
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

/* Mes réservations (60 jours passés et à venir) et les cours ouverts de mon coach. */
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
          'online_url', CASE WHEN b.status = 'confirmed' AND s.status = 'scheduled' THEN s.online_url END,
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

/* Nom affiché au coach ; « Participant 7 » si la personne n'a pas de nom. */
CREATE OR REPLACE FUNCTION public.gc_participant_name(p_user uuid, p_rank bigint)
RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT COALESCE(
    (SELECT NULLIF(btrim(p.display_name), '') FROM public.profiles p WHERE p.id = p_user),
    'Participant ' || p_rank
  );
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

/* Page « Cours » du coach : séances d'un intervalle, cours, nouvelles réservations. */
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

CREATE OR REPLACE FUNCTION public.mark_group_classes_seen()
RETURNS public.graphql_jsonb_result
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $$
DECLARE uid uuid := public.request_hasura_user_id();
BEGIN
  IF uid IS NULL THEN RETURN public.gc_error('not_authenticated'); END IF;
  INSERT INTO public.group_class_preferences (user_id, coach_seen_at) VALUES (uid, now())
  ON CONFLICT (user_id) DO UPDATE SET coach_seen_at = now();
  RETURN public.gc_result('{"ok": true}');
END;
$$;

/* Fiche du cours : toutes ses dates, chiffres et habitués. Aucun cardio. */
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
        'late_cancel', a.late_cancel, 'attendance', a.attendance, 'attendance_source', a.attendance_source
      ) ORDER BY lower(a.name), a.id)
      FROM (
        SELECT b.*, public.gc_participant_name(b.user_id, row_number() OVER (ORDER BY b.created_at, b.id)) AS name
        FROM public.group_class_bookings b WHERE b.session_id = s.id
      ) a
    ), '[]'::jsonb)
  ));
END;
$$;

-- ---------------------------------------------------------------------------
-- Admin : ouverture progressive
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.admin_group_class_access(
  p_open_to_all boolean DEFAULT NULL,
  p_email text DEFAULT NULL,
  p_allowed boolean DEFAULT true
)
RETURNS public.graphql_jsonb_result
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $$
DECLARE v_coach uuid;
BEGIN
  IF NOT public.is_request_admin() THEN RETURN public.gc_error('forbidden'); END IF;
  IF p_open_to_all IS NOT NULL THEN
    UPDATE public.group_class_settings SET open_to_all = p_open_to_all;
  END IF;
  IF NULLIF(btrim(COALESCE(p_email, '')), '') IS NOT NULL THEN
    SELECT id INTO v_coach FROM public.profiles
    WHERE lower(email) = lower(btrim(p_email)) AND role IN ('coach', 'both', 'admin');
    IF v_coach IS NULL THEN RETURN public.gc_error('coach_not_found'); END IF;
    IF p_allowed THEN
      INSERT INTO public.group_class_pilots (coach_id) VALUES (v_coach) ON CONFLICT DO NOTHING;
    ELSE
      DELETE FROM public.group_class_pilots WHERE coach_id = v_coach;
    END IF;
  END IF;
  RETURN public.gc_result(jsonb_build_object(
    'open_to_all', (SELECT open_to_all FROM public.group_class_settings),
    'pilots', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('email', p.email, 'name', public.gc_coach_name(p.id)) ORDER BY g.created_at)
      FROM public.group_class_pilots g JOIN public.profiles p ON p.id = g.coach_id
    ), '[]'::jsonb)
  ));
END;
$$;

-- ---------------------------------------------------------------------------
-- Comptes : rôle coach et suppression
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.profiles_guard_group_class_downgrade()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF OLD.role IN ('coach', 'both') AND NEW.role = 'athlete' AND EXISTS (
    SELECT 1 FROM public.group_class_sessions s JOIN public.group_classes c ON c.id = s.class_id
    WHERE c.coach_id = NEW.id AND s.status = 'scheduled' AND s.ends_at > now()
  ) THEN
    RAISE EXCEPTION 'coach_has_group_classes: annulez vos cours à venir avant de quitter l''espace coach'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS profiles_guard_group_class_downgrade ON public.profiles;
CREATE TRIGGER profiles_guard_group_class_downgrade
BEFORE UPDATE OF role ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.profiles_guard_group_class_downgrade();

/*
 * Coach : prévenir les inscrits et annuler les séances à venir, puis anonymiser les cours.
 * Participant : libérer ses places et promouvoir le suivant.
 */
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
  SET description = '', price_label = NULL, archived_at = COALESCE(archived_at, now()),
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

DROP TRIGGER IF EXISTS profiles_group_classes_cleanup ON public.profiles;
CREATE TRIGGER profiles_group_classes_cleanup
BEFORE DELETE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.group_classes_before_profile_delete();
