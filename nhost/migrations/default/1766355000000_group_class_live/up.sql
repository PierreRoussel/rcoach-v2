-- Cours en live dans RCoach et entrée sans compte.
-- Migration additive : rien n'est renommé ni supprimé, les fonctions existantes gardent leur nom
-- et leurs arguments, les nouveautés passent par des champs JSON facultatifs.
--
-- group_class_bookings.user_id devient facultatif : un invité (group_class_guests) occupe une
-- place comme un inscrit. Les applications déjà publiées désignent un inscrit par sa réservation,
-- jamais par son compte.
--
-- Qui voit qui : seul le coach reçoit la liste, les caméras et les micros. Un participant ne
-- reçoit que l'état du coach. La fonction serveur group-class-live est la seule à parler au
-- prestataire vidéo, et demande ici le droit de chaque piste.

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

ALTER TABLE public.group_classes
  ADD COLUMN IF NOT EXISTS guest_allowed boolean NOT NULL DEFAULT true;

ALTER TABLE public.group_class_sessions
  ADD COLUMN IF NOT EXISTS live_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS live_started_at timestamptz,
  ADD COLUMN IF NOT EXISTS live_ended_at timestamptz,
  -- step : { index, at, paused_at }. arrivals_closed : plus de demande d'entrée sans compte.
  ADD COLUMN IF NOT EXISTS live_state jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS live_gb numeric NOT NULL DEFAULT 0;

ALTER TABLE public.group_class_settings
  -- Renseigné par la tâche planifiée : les identifiants vidéo sont présents sur le serveur.
  ADD COLUMN IF NOT EXISTS live_ready boolean NOT NULL DEFAULT false,
  -- Interrupteur général. Fermé : seul l'administrateur peut publier un live, pour l'essayer.
  ADD COLUMN IF NOT EXISTS live_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS live_monthly_gb integer NOT NULL DEFAULT 900 CHECK (live_monthly_gb >= 0);

ALTER TABLE public.group_class_preferences
  ADD COLUMN IF NOT EXISTS live_rules_accepted_at timestamptz;

CREATE TABLE IF NOT EXISTS public.group_class_guests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL REFERENCES public.group_class_sessions (id) ON DELETE CASCADE,
  first_name text NOT NULL CHECK (char_length(first_name) BETWEEN 1 AND 40),
  email text CHECK (char_length(email) <= 254),
  -- Lien personnel, valable pour cette séance seulement. NULL après effacement.
  token text UNIQUE,
  state text NOT NULL CHECK (state IN ('booked', 'pending', 'admitted', 'refused')),
  rules_accepted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS group_class_guests_session_idx ON public.group_class_guests (session_id);
CREATE UNIQUE INDEX IF NOT EXISTS group_class_guests_email_key
  ON public.group_class_guests (session_id, lower(email)) WHERE email IS NOT NULL;

ALTER TABLE public.group_class_bookings
  ALTER COLUMN user_id DROP NOT NULL,
  ADD COLUMN IF NOT EXISTS guest_id uuid REFERENCES public.group_class_guests (id) ON DELETE CASCADE,
  -- Temps suivi pendant le cours, calculé à la fin du live.
  ADD COLUMN IF NOT EXISTS live_seconds integer,
  ADD COLUMN IF NOT EXISTS live_mic_open boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS live_camera_blocked boolean NOT NULL DEFAULT false;
ALTER TABLE public.group_class_bookings
  DROP CONSTRAINT IF EXISTS group_class_bookings_one_person;
ALTER TABLE public.group_class_bookings
  ADD CONSTRAINT group_class_bookings_one_person CHECK (num_nonnulls(user_id, guest_id) = 1);
CREATE UNIQUE INDEX IF NOT EXISTS group_class_bookings_guest_key
  ON public.group_class_bookings (guest_id) WHERE guest_id IS NOT NULL;
ALTER TABLE public.group_class_bookings
  DROP CONSTRAINT IF EXISTS group_class_bookings_attendance_source_check;
ALTER TABLE public.group_class_bookings
  ADD CONSTRAINT group_class_bookings_attendance_source_check
  CHECK (attendance_source IN ('coach', 'participant', 'qr', 'live'));

ALTER TABLE public.group_class_notifications
  ALTER COLUMN user_id DROP NOT NULL,
  ADD COLUMN IF NOT EXISTS guest_id uuid REFERENCES public.group_class_guests (id) ON DELETE CASCADE;
ALTER TABLE public.group_class_notifications
  DROP CONSTRAINT IF EXISTS group_class_notifications_one_person;
ALTER TABLE public.group_class_notifications
  ADD CONSTRAINT group_class_notifications_one_person CHECK (num_nonnulls(user_id, guest_id) = 1);
CREATE INDEX IF NOT EXISTS group_class_notifications_guest_idx
  ON public.group_class_notifications (guest_id) WHERE guest_id IS NOT NULL;

-- Une ligne par connexion (un appareil, un passage). Effacée après 30 jours.
CREATE TABLE IF NOT EXISTS public.group_class_live_visits (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL REFERENCES public.group_class_sessions (id) ON DELETE CASCADE,
  -- NULL pour le coach.
  booking_id uuid REFERENCES public.group_class_bookings (id) ON DELETE CASCADE,
  user_id uuid REFERENCES public.profiles (id) ON DELETE CASCADE,
  guest_id uuid REFERENCES public.group_class_guests (id) ON DELETE CASCADE,
  joined_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  -- Pendant le cours et aux horaires prévus (présence), puis toute la connexion (débit).
  seconds double precision NOT NULL DEFAULT 0,
  total_seconds double precision NOT NULL DEFAULT 0,
  -- Pistes réellement envoyées, confirmées par l'appareil.
  camera text,
  mic text,
  hand_at timestamptz,
  -- Sessions du prestataire : { camera: {session, track}, mic: {…}, receive: {session} }.
  media jsonb NOT NULL DEFAULT '{}'::jsonb,
  closed_at timestamptz,
  closed_reason text CHECK (closed_reason IN ('left', 'replaced', 'removed', 'ended')),
  CONSTRAINT group_class_live_visits_one_person CHECK (num_nonnulls(user_id, guest_id) = 1)
);
CREATE INDEX IF NOT EXISTS group_class_live_visits_session_idx
  ON public.group_class_live_visits (session_id, last_seen_at);
CREATE INDEX IF NOT EXISTS group_class_live_visits_booking_idx
  ON public.group_class_live_visits (booking_id);
CREATE INDEX IF NOT EXISTS group_class_live_visits_user_idx
  ON public.group_class_live_visits (user_id) WHERE user_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS group_class_live_visits_guest_idx
  ON public.group_class_live_visits (guest_id) WHERE guest_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.group_class_blocks (
  coach_id uuid NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  blocked_by uuid NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (coach_id, user_id, blocked_by),
  CONSTRAINT group_class_blocks_side CHECK (blocked_by IN (coach_id, user_id))
);
CREATE INDEX IF NOT EXISTS group_class_blocks_user_idx ON public.group_class_blocks (user_id);
CREATE INDEX IF NOT EXISTS group_class_blocks_by_idx ON public.group_class_blocks (blocked_by);

CREATE TABLE IF NOT EXISTS public.group_class_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid REFERENCES public.group_class_sessions (id) ON DELETE SET NULL,
  reporter_user_id uuid REFERENCES public.profiles (id) ON DELETE SET NULL,
  reporter_guest_id uuid REFERENCES public.group_class_guests (id) ON DELETE SET NULL,
  -- NULL : c'est le coach qui est signalé.
  target_booking_id uuid REFERENCES public.group_class_bookings (id) ON DELETE SET NULL,
  target_role text NOT NULL CHECK (target_role IN ('coach', 'participant')),
  reason text NOT NULL CHECK (reason IN ('behaviour', 'image', 'fraud', 'other')),
  details text NOT NULL DEFAULT '' CHECK (char_length(details) <= 500),
  handled_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS group_class_reports_session_idx ON public.group_class_reports (session_id);
CREATE INDEX IF NOT EXISTS group_class_reports_user_idx ON public.group_class_reports (reporter_user_id);
CREATE INDEX IF NOT EXISTS group_class_reports_guest_idx ON public.group_class_reports (reporter_guest_id);
CREATE INDEX IF NOT EXISTS group_class_reports_target_idx ON public.group_class_reports (target_booking_id);

-- ---------------------------------------------------------------------------
-- Règles du live (fonctions internes)
-- ---------------------------------------------------------------------------

/* Adresse de compatibilité : les anciennes apps voient « il y a un lien » et ouvrent le navigateur. */
CREATE OR REPLACE FUNCTION public.gc_live_url(p_session uuid)
RETURNS text
LANGUAGE sql IMMUTABLE AS $$
  SELECT 'https://rcoach.fr/live/' || p_session::text;
$$;

CREATE OR REPLACE FUNCTION public.gc_is_live_url(p_url text)
RETURNS boolean
LANGUAGE sql IMMUTABLE AS $$
  SELECT COALESCE(p_url LIKE 'https://rcoach.fr/live/%', false);
$$;

/* 'ok', ou la raison du refus. L'administrateur passe avant l'ouverture, pour essayer. */
CREATE OR REPLACE FUNCTION public.gc_live_right(p_user uuid)
RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT CASE
    WHEN NOT x.live_ready THEN 'not_ready'
    WHEN EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = p_user AND p.role = 'admin') THEN 'ok'
    WHEN NOT x.live_enabled THEN 'closed'
    WHEN EXISTS (
      SELECT 1 FROM public.coach_subscriptions u WHERE u.user_id = p_user AND u.status = 'active'
    ) THEN 'ok'
    ELSE 'subscription_required'
  END
  FROM public.group_class_settings x;
$$;

CREATE OR REPLACE FUNCTION public.gc_is_blocked(p_coach uuid, p_user uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.group_class_blocks k WHERE k.coach_id = p_coach AND k.user_id = p_user
  );
$$;

/* Go estimés : 1,7 Mbit/s vers chaque participant et 0,15 Mbit/s de sa vignette vers le coach. */
CREATE OR REPLACE FUNCTION public.gc_live_gb(p_seconds double precision)
RETURNS numeric
LANGUAGE sql IMMUTABLE AS $$
  SELECT round((COALESCE(p_seconds, 0) * 1.85 / 8 / 1000)::numeric, 3);
$$;

CREATE OR REPLACE FUNCTION public.gc_live_month_gb()
RETURNS numeric
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT COALESCE((
    SELECT sum(s.live_gb) FROM public.group_class_sessions s
    WHERE s.live_started_at >= date_trunc('month', now()) AND s.live_ended_at IS NOT NULL
  ), 0) + public.gc_live_gb((
    SELECT sum(v.total_seconds) FROM public.group_class_live_visits v
    JOIN public.group_class_sessions s ON s.id = v.session_id
    WHERE s.live_started_at IS NOT NULL AND s.live_ended_at IS NULL AND v.booking_id IS NOT NULL
  ));
$$;

/*
 * Qui est cette personne pour cette séance, et peut-elle entrer maintenant ?
 * gate : open, too_early, ended, cancelled, external, none, waitlisted, removed, payment, pending, refused.
 */
CREATE OR REPLACE FUNCTION public.gc_live_gate(
  s public.group_class_sessions, p_user uuid, p_guest_token text
)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  c public.group_classes;
  b public.group_class_bookings;
  g public.group_class_guests;
  v_role text;
  v_gate text;
BEGIN
  SELECT * INTO c FROM public.group_classes WHERE id = s.class_id;
  IF p_user IS NOT NULL AND c.coach_id = p_user THEN
    v_role := 'coach';
  ELSE
    IF p_user IS NOT NULL THEN
      SELECT * INTO b FROM public.group_class_bookings WHERE session_id = s.id AND user_id = p_user;
    END IF;
    IF b.id IS NOT NULL THEN
      v_role := 'participant';
    ELSIF COALESCE(p_guest_token, '') <> '' THEN
      SELECT * INTO g FROM public.group_class_guests WHERE token = p_guest_token AND session_id = s.id;
      IF g.id IS NOT NULL THEN
        v_role := 'guest';
        SELECT * INTO b FROM public.group_class_bookings WHERE guest_id = g.id;
      END IF;
    END IF;
  END IF;

  v_gate := CASE
    WHEN s.status <> 'scheduled' THEN 'cancelled'
    WHEN v_role IS NULL THEN 'none'
    WHEN v_role <> 'coach' AND b.id IS NULL AND g.state = 'pending' THEN
      CASE WHEN s.live_ended_at IS NOT NULL OR now() >= s.ends_at THEN 'ended' ELSE 'pending' END
    WHEN v_role <> 'coach' AND b.id IS NULL THEN 'refused'
    WHEN v_role = 'participant' AND public.gc_is_blocked(c.coach_id, p_user) THEN 'removed'
    WHEN b.status = 'removed_by_coach' THEN 'removed'
    WHEN b.status = 'waitlisted' THEN 'waitlisted'
    WHEN v_role <> 'coach' AND b.status <> 'confirmed' THEN 'none'
    WHEN v_role <> 'coach' AND c.payment_required AND b.payment_status IS DISTINCT FROM 'paid' THEN 'payment'
    WHEN NOT s.live_enabled THEN 'external'
    WHEN s.live_ended_at IS NOT NULL OR now() >= s.ends_at + interval '30 minutes' THEN 'ended'
    WHEN v_role = 'coach' THEN
      CASE WHEN now() < s.starts_at - interval '30 minutes' THEN 'too_early' ELSE 'open' END
    WHEN s.live_started_at IS NULL AND now() < s.starts_at - interval '15 minutes' THEN 'too_early'
    -- Après l'heure de fin : on peut revenir si l'on y était, pas arriver.
    WHEN now() >= s.ends_at AND NOT EXISTS (
      SELECT 1 FROM public.group_class_live_visits v WHERE v.booking_id = b.id) THEN 'ended'
    ELSE 'open'
  END;
  RETURN jsonb_build_object('role', v_role, 'gate', v_gate, 'booking_id', b.id, 'guest_id', g.id);
END;
$$;

/* Séance terminée, annulée, ou réservation qui ne tient plus : l'accès tombe aussitôt. */
CREATE OR REPLACE FUNCTION public.group_class_sessions_close_live()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  UPDATE public.group_class_live_visits SET closed_at = now(), closed_reason = 'ended'
  WHERE session_id = NEW.id AND closed_at IS NULL;
  RETURN NULL;
END;
$$;
DROP TRIGGER IF EXISTS group_class_sessions_close_live ON public.group_class_sessions;
CREATE TRIGGER group_class_sessions_close_live
AFTER UPDATE OF status, live_enabled, live_ended_at ON public.group_class_sessions
FOR EACH ROW WHEN (
  (OLD.status = 'scheduled' AND NEW.status <> 'scheduled')
  OR (OLD.live_enabled AND NOT NEW.live_enabled)
  OR (OLD.live_ended_at IS NULL AND NEW.live_ended_at IS NOT NULL)
) EXECUTE FUNCTION public.group_class_sessions_close_live();

CREATE OR REPLACE FUNCTION public.group_class_bookings_close_live()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  UPDATE public.group_class_live_visits SET closed_at = now(), closed_reason = 'removed'
  WHERE booking_id = NEW.id AND closed_at IS NULL;
  RETURN NULL;
END;
$$;
DROP TRIGGER IF EXISTS group_class_bookings_close_live ON public.group_class_bookings;
CREATE TRIGGER group_class_bookings_close_live
AFTER UPDATE OF status ON public.group_class_bookings
FOR EACH ROW WHEN (OLD.status = 'confirmed' AND NEW.status <> 'confirmed')
EXECUTE FUNCTION public.group_class_bookings_close_live();

/*
 * Fin du live : durée suivie par personne, et présence quand elle est encore vide.
 * Présent à partir de la moitié de la durée réelle, bornée aux horaires prévus. Jamais « absent ».
 * La séance doit être verrouillée.
 */
CREATE OR REPLACE FUNCTION public.gc_live_finish(p_session uuid)
RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  s public.group_class_sessions;
  v_length double precision;
  v_booking uuid;
BEGIN
  SELECT * INTO s FROM public.group_class_sessions WHERE id = p_session;
  IF s.live_started_at IS NULL OR s.live_ended_at IS NOT NULL THEN RETURN; END IF;

  UPDATE public.group_class_bookings b SET live_seconds = round(t.seconds)
  FROM (
    SELECT booking_id, sum(seconds) AS seconds FROM public.group_class_live_visits
    WHERE session_id = s.id AND booking_id IS NOT NULL GROUP BY booking_id
  ) t WHERE b.id = t.booking_id;

  UPDATE public.group_class_sessions SET
    live_ended_at = now(),
    live_gb = public.gc_live_gb((
      SELECT sum(total_seconds) FROM public.group_class_live_visits
      WHERE session_id = s.id AND booking_id IS NOT NULL))
  WHERE id = s.id;

  v_length := extract(epoch FROM LEAST(now(), s.ends_at) - GREATEST(s.live_started_at, s.starts_at));
  IF v_length < 60 THEN RETURN; END IF;
  FOR v_booking IN
    UPDATE public.group_class_bookings SET attendance = 'present', attendance_source = 'live'
    WHERE session_id = s.id AND status = 'confirmed' AND attendance IS NULL AND live_seconds >= v_length / 2
    RETURNING id
  LOOP
    PERFORM public.gc_create_history(v_booking);
  END LOOP;
END;
$$;

/* Retire une personne de toutes les séances à venir de ce coach. */
CREATE OR REPLACE FUNCTION public.gc_block(p_coach uuid, p_user uuid, p_by uuid)
RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_sessions uuid[];
  v_id uuid;
BEGIN
  INSERT INTO public.group_class_blocks (coach_id, user_id, blocked_by) VALUES (p_coach, p_user, p_by)
  ON CONFLICT DO NOTHING;
  SELECT array_agg(l.id) INTO v_sessions FROM (
    SELECT s.id FROM public.group_class_sessions s
    JOIN public.group_classes c ON c.id = s.class_id AND c.coach_id = p_coach
    WHERE s.status = 'scheduled' AND s.ends_at > now() AND EXISTS (
      SELECT 1 FROM public.group_class_bookings b
      WHERE b.session_id = s.id AND b.user_id = p_user AND b.status IN ('confirmed', 'waitlisted'))
    ORDER BY s.id FOR UPDATE OF s
  ) l;
  UPDATE public.group_class_bookings
  SET status = CASE WHEN p_by = p_coach THEN 'removed_by_coach' ELSE 'cancelled_by_user' END,
      cancelled_at = now(), attendance = NULL, attendance_source = NULL
  WHERE session_id = ANY (v_sessions) AND user_id = p_user AND status IN ('confirmed', 'waitlisted');
  FOREACH v_id IN ARRAY COALESCE(v_sessions, '{}') LOOP
    PERFORM public.gc_notify('promoted', public.gc_promote(v_id));
  END LOOP;
END;
$$;

/* Nom affiché au coach : compte ou prénom de l'invité. */
CREATE OR REPLACE FUNCTION public.gc_booking_name(b public.group_class_bookings, p_rank bigint)
RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT CASE WHEN b.id IS NULL THEN NULL ELSE COALESCE(
    (SELECT g.first_name FROM public.group_class_guests g WHERE g.id = b.guest_id),
    public.gc_participant_name(b.user_id, p_rank)
  ) END;
$$;

-- ---------------------------------------------------------------------------
-- Fonctions existantes : live et invités ajoutés
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.gc_notify(p_kind text, p_bookings uuid[], p_salt text DEFAULT NULL)
RETURNS void
LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path = public AS $$
  INSERT INTO public.group_class_notifications (user_id, guest_id, kind, payload, dedupe_key, expires_at)
  SELECT
    b.user_id,
    b.guest_id,
    p_kind,
    jsonb_build_object(
      -- Invité : le message porte son adresse et son lien personnel.
      'guest', (SELECT jsonb_build_object('email', g.email, 'first_name', g.first_name, 'token', g.token)
                FROM public.group_class_guests g WHERE g.id = b.guest_id),
      'items', jsonb_agg(jsonb_build_object(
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
      'live', s.live_enabled,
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
    p_kind || ':' || COALESCE(b.user_id, b.guest_id) || ':' || md5(string_agg(b.id::text, ',' ORDER BY b.id))
      || ':' || COALESCE(p_salt, txid_current()::text),
    max(s.ends_at)
  FROM public.group_class_bookings b
  JOIN public.group_class_sessions s ON s.id = b.session_id
  JOIN public.group_classes c ON c.id = s.class_id
  WHERE b.id = ANY (p_bookings)
    -- Un invité sans email n'a rien à recevoir.
    AND (b.guest_id IS NULL OR EXISTS (
      SELECT 1 FROM public.group_class_guests g WHERE g.id = b.guest_id AND g.email IS NOT NULL))
  GROUP BY b.user_id, b.guest_id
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

  SELECT COALESCE(array_agg(id), '{}'), count(DISTINCT COALESCE(user_id, guest_id))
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
    id, class_id, series_id, starts_at, ends_at, time_zone, capacity,
    venue, venue_address, online_url, live_enabled, content_snapshot, check_in_token
  )
  SELECT
    n.id, p_class, p_series,
    (n.d + p_time) AT TIME ZONE p_zone,
    ((n.d + p_time) AT TIME ZONE p_zone) + make_interval(mins => p_minutes),
    p_zone, p_capacity, p_venue, p_address,
    -- Un live a une adresse par séance.
    CASE WHEN public.gc_is_live_url(p_online) THEN public.gc_live_url(n.id) ELSE p_online END,
    public.gc_is_live_url(p_online), p_snapshot, public.gc_new_token()
  FROM (SELECT gen_random_uuid() AS id, d FROM unnest(p_dates) AS d) n;
$$;

CREATE OR REPLACE FUNCTION public.publish_group_class(p_input jsonb)
RETURNS public.graphql_jsonb_result
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid uuid := public.request_hasura_user_id();
  v_title text := public.gc_clean(p_input ->> 'title', 80);
  v_zone text := COALESCE(NULLIF(p_input ->> 'time_zone', ''), 'Europe/Paris');
  v_online text := NULLIF(btrim(COALESCE(p_input ->> 'online_url', '')), '');
  v_live boolean := COALESCE((p_input ->> 'live')::boolean, false);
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
  IF v_live THEN
    v_error := public.gc_live_right(uid);
    IF v_error <> 'ok' THEN
      RETURN public.gc_error('live_not_available', jsonb_build_object('reason', v_error));
    END IF;
    IF v_capacity > 50 THEN RETURN public.gc_error('live_capacity'); END IF;
    v_online := public.gc_live_url(uid);
  ELSIF public.gc_is_live_url(v_online) THEN
    RETURN public.gc_error('invalid_url');
  END IF;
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
    payment_url, payment_note, payment_required, guest_allowed
  ) VALUES (
    uid, v_template, v_title, public.gc_clean_multiline(p_input ->> 'description', 600),
    NULLIF(p_input ->> 'level', ''), COALESCE(NULLIF(p_input ->> 'access', ''), 'link'), v_token,
    v_deadline, COALESCE((p_input ->> 'waitlist_enabled')::boolean, true),
    NULLIF(public.gc_clean(p_input ->> 'price_label', 40), ''),
    v_payment_url, v_payment_note,
    COALESCE((p_input ->> 'payment_required')::boolean, false)
      AND (v_payment_url IS NOT NULL OR v_payment_note IS NOT NULL),
    COALESCE((p_input ->> 'guest_allowed')::boolean, true)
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

  IF s.live_enabled AND public.gc_live_right(uid) <> 'ok' THEN
    RETURN public.gc_error('live_not_available', jsonb_build_object('reason', public.gc_live_right(uid)));
  END IF;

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
  IF p_changes ? 'guest_allowed' THEN
    c.guest_allowed := (p_changes ->> 'guest_allowed')::boolean;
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
    payment_required = c.payment_required, guest_allowed = c.guest_allowed, archived_at = c.archived_at, share_token = c.share_token,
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
  v_live boolean := (p_changes ->> 'live')::boolean;
  v_session_live boolean;
  v_link text;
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
  -- Une ancienne app renvoie l'adresse du live telle quelle, ou la remplace par un lien externe.
  IF public.gc_is_live_url(v_online) AND v_live IS NOT TRUE
    AND NOT EXISTS (SELECT 1 FROM public.group_class_sessions WHERE id = ANY (v_ids) AND live_enabled)
  THEN
    RETURN public.gc_error('invalid_url');
  END IF;
  IF v_live AND public.gc_live_right(uid) <> 'ok'
    AND EXISTS (SELECT 1 FROM public.group_class_sessions WHERE id = ANY (v_ids) AND NOT live_enabled)
  THEN
    RETURN public.gc_error('live_not_available', jsonb_build_object('reason', public.gc_live_right(uid)));
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.group_class_sessions x
    WHERE x.id = ANY (v_ids) AND COALESCE(v_capacity, x.capacity) > 50
      AND COALESCE(v_live, x.live_enabled AND (
        NOT p_changes ? 'online_url' OR public.gc_is_live_url(v_online)))
  ) THEN
    RETURN public.gc_error('live_capacity');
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
    v_session_live := COALESCE(v_live, s.live_enabled AND (
      NOT p_changes ? 'online_url' OR public.gc_is_live_url(v_online)));
    v_link := CASE
      WHEN v_session_live THEN public.gc_live_url(s.id)
      WHEN p_changes ? 'online_url' THEN v_online
      ELSE s.online_url END;
    IF NOT v_session_live AND public.gc_is_live_url(v_link) THEN v_link := NULL; END IF;

    IF (v_start, v_end, v_venue, v_address) IS DISTINCT FROM (s.starts_at, s.ends_at, s.venue, s.venue_address)
      OR (v_link IS NULL) <> (s.online_url IS NULL)
    THEN
      v_moved := v_moved || s.id;
    END IF;

    UPDATE public.group_class_sessions SET
      starts_at = v_start,
      ends_at = v_end,
      venue = v_venue,
      venue_address = v_address,
      online_url = v_link,
      live_enabled = v_session_live,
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
    'people', (SELECT count(DISTINCT COALESCE(user_id, guest_id)) FROM public.group_class_bookings WHERE id = ANY (v_notified)),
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
  IF public.gc_is_blocked(c.coach_id, uid) THEN RETURN public.gc_error('invalid_link'); END IF;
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
    'live', s.live_enabled,
    'live_on', s.live_enabled AND s.live_started_at IS NOT NULL AND s.live_ended_at IS NULL,
    'live_ended', s.live_ended_at IS NOT NULL,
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
  IF NOT FOUND OR (uid IS NOT NULL AND public.gc_is_blocked(c.coach_id, uid)) THEN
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
    'guest_allowed', c.guest_allowed AND c.access = 'link',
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
          'live_seconds', b.live_seconds,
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
        WHERE s.status = 'scheduled' AND s.starts_at > now() AND NOT public.gc_is_blocked(c.coach_id, uid)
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
    'live', s.live_enabled,
    'live_started_at', s.live_started_at,
    'live_ended_at', s.live_ended_at,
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
    'live_right', public.gc_live_right(uid),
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
    'guest_allowed', c.guest_allowed,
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
          WHERE s.class_id = c.id AND b.user_id IS NOT NULL AND b.attendance = 'present' AND s.ends_at <= now()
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
    'live_right', public.gc_live_right(uid),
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
        'payment_status', a.payment_status, 'guest', a.guest_id IS NOT NULL,
        'live_seconds', a.live_seconds, 'blocked', EXISTS (
          SELECT 1 FROM public.group_class_blocks k
          WHERE k.coach_id = uid AND k.blocked_by = uid AND k.user_id = a.user_id)
      ) ORDER BY lower(a.name), a.id)
      FROM (
        SELECT b.*, public.gc_booking_name(b, row_number() OVER (ORDER BY b.created_at, b.id)) AS name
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
  -- Un invité n'a pas d'historique.
  IF b.user_id IS NULL OR b.status <> 'confirmed' OR b.attendance IS DISTINCT FROM 'present' OR b.history_opt_out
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

  IF c.coach_id IS NULL OR c.coach_id = uid OR public.gc_is_blocked(c.coach_id, uid) OR v_status = 'removed_by_coach'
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
  SET venue = '', venue_address = '', online_url = NULL, live_enabled = false, live_state = '{}'::jsonb,
      check_in_token = public.gc_new_token()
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
        'payment_updated_at', b.payment_updated_at, 'live_seconds', b.live_seconds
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
    'live_visits', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'title', c.title, 'joined_at', v.joined_at, 'last_seen_at', v.last_seen_at,
        'seconds', round(v.total_seconds)
      ) ORDER BY v.joined_at)
      FROM public.group_class_live_visits v
      JOIN public.group_class_sessions s ON s.id = v.session_id
      JOIN public.group_classes c ON c.id = s.class_id WHERE v.user_id = uid
    ), '[]'::jsonb),
    'blocks', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'name', CASE WHEN k.coach_id = uid THEN public.gc_participant_name(k.user_id, 0)
          ELSE public.gc_coach_name(k.coach_id) END,
        'created_at', k.created_at) ORDER BY k.created_at)
      FROM public.group_class_blocks k WHERE k.blocked_by = uid
    ), '[]'::jsonb),
    'reports', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'target', r.target_role, 'reason', r.reason, 'details', r.details, 'created_at', r.created_at
      ) ORDER BY r.created_at)
      FROM public.group_class_reports r WHERE r.reporter_user_id = uid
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
  v_session uuid;
  v_lives integer := 0;
BEGIN
  UPDATE public.group_class_bookings b SET status = 'expired'
  FROM public.group_class_sessions s
  WHERE s.id = b.session_id AND b.status = 'waitlisted' AND s.starts_at <= now();
  GET DIAGNOSTICS v_expired = ROW_COUNT;

  -- Live oublié : fermé 30 minutes après l'heure de fin prévue.
  FOR v_session IN
    SELECT id FROM public.group_class_sessions
    WHERE live_enabled AND live_started_at IS NOT NULL AND live_ended_at IS NULL
      AND ends_at <= now() - interval '30 minutes'
    ORDER BY id FOR UPDATE SKIP LOCKED
  LOOP
    PERFORM public.gc_live_finish(v_session);
    v_lives := v_lives + 1;
  END LOOP;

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
      AND b.status = 'confirmed' AND b.attendance = 'present' AND b.user_id IS NOT NULL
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
  -- Connexions et identité des invités : 30 jours après le cours. Demandes sans suite : 1 jour.
  DELETE FROM public.group_class_live_visits WHERE last_seen_at < now() - interval '30 days';
  UPDATE public.group_class_guests g SET first_name = 'Invité', email = NULL, token = NULL
  FROM public.group_class_sessions s
  WHERE s.id = g.session_id AND s.ends_at < now() - interval '30 days' AND g.token IS NOT NULL;
  DELETE FROM public.group_class_guests g USING public.group_class_sessions s
  WHERE s.id = g.session_id AND s.ends_at < now() - interval '1 day' AND g.state IN ('pending', 'refused');
  DELETE FROM public.group_class_reports WHERE handled_at < now() - interval '12 months';
  DELETE FROM public.group_class_bookings b USING public.group_class_sessions s
  WHERE s.id = b.session_id AND s.ends_at < now() - interval '24 months';

  RETURN public.gc_result(jsonb_build_object(
    'expired', v_expired, 'reminders', v_reminders, 'history', v_history, 'lives_closed', v_lives));
END;
$$;

-- ---------------------------------------------------------------------------
-- Live : état, commandes (rôles user et public)
-- ---------------------------------------------------------------------------

/*
 * Appelée toutes les 3 secondes par chaque appareil, et une première fois sans connexion pour la
 * page d'attente. Compte la durée et renvoie ce que cette personne a le droit de savoir.
 */
CREATE OR REPLACE FUNCTION public.gc_live(
  p_session_id uuid,
  p_guest_token text DEFAULT NULL,
  p_connection_id uuid DEFAULT NULL,
  p_report jsonb DEFAULT '{}'::jsonb
)
RETURNS public.graphql_jsonb_result
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid uuid := public.request_hasura_user_id();
  s public.group_class_sessions;
  c public.group_classes;
  b public.group_class_bookings;
  g public.group_class_guests;
  v public.group_class_live_visits;
  v_gate jsonb;
  v_role text;
  v_state jsonb;
  v_connection text;
  v_from timestamptz;
BEGIN
  SELECT * INTO s FROM public.group_class_sessions WHERE id = p_session_id;
  IF NOT FOUND THEN RETURN public.gc_error('not_found'); END IF;
  SELECT * INTO c FROM public.group_classes WHERE id = s.class_id;
  v_gate := public.gc_live_gate(s, uid, p_guest_token);
  v_role := v_gate ->> 'role';
  SELECT * INTO b FROM public.group_class_bookings WHERE id = (v_gate ->> 'booking_id')::uuid;
  SELECT * INTO g FROM public.group_class_guests WHERE id = (v_gate ->> 'guest_id')::uuid;

  IF p_connection_id IS NOT NULL AND v_role IS NOT NULL THEN
    SELECT * INTO v FROM public.group_class_live_visits
    WHERE id = p_connection_id AND session_id = s.id
      AND ((v_role = 'coach' AND user_id = uid AND booking_id IS NULL) OR booking_id = b.id)
    FOR UPDATE;
    IF v.id IS NULL THEN
      v_connection := 'missing';
    ELSIF v.closed_at IS NOT NULL THEN
      v_connection := v.closed_reason;
    ELSIF v_gate ->> 'gate' <> 'open' THEN
      UPDATE public.group_class_live_visits SET closed_at = now(), closed_reason = 'ended' WHERE id = v.id;
      v_connection := 'ended';
    ELSE
      v_connection := 'ok';
      -- Un ping perdu ne coûte rien, une longue absence n'est pas comptée : 30 secondes au plus.
      v_from := GREATEST(v.last_seen_at, s.live_started_at, s.starts_at);
      UPDATE public.group_class_live_visits SET
        seconds = seconds + CASE WHEN s.live_started_at IS NULL THEN 0 ELSE
          LEAST(30, GREATEST(0, extract(epoch FROM LEAST(now(), s.ends_at) - v_from))) END,
        total_seconds = total_seconds + LEAST(30, extract(epoch FROM now() - v.last_seen_at)),
        last_seen_at = now(),
        camera = CASE WHEN media #>> '{camera,track}' = p_report ->> 'camera' THEN p_report ->> 'camera' END,
        mic = CASE WHEN media #>> '{mic,track}' = p_report ->> 'mic' THEN p_report ->> 'mic' END
      WHERE id = v.id;
    END IF;
  END IF;

  v_state := jsonb_build_object(
    'gate', v_gate ->> 'gate',
    'role', v_role,
    'connection', v_connection,
    'server_now', clock_timestamp(),
    'session', jsonb_build_object(
      'id', s.id, 'title', c.title, 'coach_name', public.gc_coach_name(c.coach_id),
      'starts_at', s.starts_at, 'ends_at', s.ends_at, 'time_zone', s.time_zone,
      'capacity', s.capacity, 'status', s.status, 'cancel_reason', s.cancel_reason,
      'live', s.live_enabled
    ),
    'started_at', s.live_started_at,
    'ended_at', s.live_ended_at,
    'step', s.live_state -> 'step',
    'share_token', CASE WHEN c.archived_at IS NULL THEN c.share_token END,
    -- La page d'entrée propose « Demander à entrer » seulement si une demande peut aboutir.
    'guest_entry', s.live_enabled AND s.status = 'scheduled' AND c.guest_allowed AND c.access = 'link'
  );

  IF v_role IS NULL THEN RETURN public.gc_result(v_state); END IF;

  IF p_connection_id IS NULL AND (v_role = 'coach' OR b.status = 'confirmed') THEN
    v_state := v_state || jsonb_build_object('program', s.content_snapshot);
  END IF;

  IF v_role = 'coach' THEN
    RETURN public.gc_result(v_state || jsonb_build_object(
      'online_url', CASE WHEN NOT s.live_enabled THEN s.online_url END,
      'arrivals_open', NOT COALESCE((s.live_state ->> 'arrivals_closed')::boolean, false),
      'payment_tracked', public.gc_tracks_payment(c),
      'requests', COALESCE((
        SELECT jsonb_agg(jsonb_build_object('guest_id', x.id, 'name', x.first_name, 'asked_at', x.created_at)
          ORDER BY x.created_at)
        FROM public.group_class_guests x
        WHERE x.session_id = s.id AND x.state = 'pending' AND v_gate ->> 'gate' = 'open'
      ), '[]'::jsonb),
      'people', COALESCE((
        SELECT jsonb_agg(jsonb_build_object(
          'booking_id', p.id, 'name', p.name, 'guest', p.guest_id IS NOT NULL,
          'payment_status', p.payment_status, 'attendance', p.attendance,
          'attendance_source', p.attendance_source,
          'seconds', COALESCE(p.live_seconds, round(p.seconds)),
          'mic_open', p.live_mic_open, 'camera_blocked', p.live_camera_blocked,
          'connection_id', p.connection_id, 'camera', p.camera, 'mic', p.mic, 'hand_at', p.hand_at
        ) ORDER BY p.created_at, p.id)
        FROM (
          SELECT x.*, t.seconds, o.id AS connection_id, o.camera, o.mic, o.hand_at,
            public.gc_booking_name(x, row_number() OVER (ORDER BY x.created_at, x.id)) AS name
          FROM public.group_class_bookings x
          LEFT JOIN LATERAL (
            SELECT sum(y.seconds) AS seconds FROM public.group_class_live_visits y WHERE y.booking_id = x.id
          ) t ON true
          LEFT JOIN LATERAL (
            SELECT y.* FROM public.group_class_live_visits y
            WHERE y.booking_id = x.id AND y.closed_at IS NULL AND y.last_seen_at > now() - interval '15 seconds'
            ORDER BY y.joined_at DESC LIMIT 1
          ) o ON true
          WHERE x.session_id = s.id AND x.status = 'confirmed'
        ) p
      ), '[]'::jsonb)
    ));
  END IF;

  RETURN public.gc_result(v_state || jsonb_build_object(
    'me', jsonb_build_object(
      'name', COALESCE(g.first_name, public.gc_participant_name(uid, 0)),
      'rules_accepted', COALESCE(
        g.rules_accepted_at,
        (SELECT p.live_rules_accepted_at FROM public.group_class_preferences p WHERE p.user_id = b.user_id)
      ) IS NOT NULL,
      'mic_open', COALESCE(b.live_mic_open, false) OR s.capacity = 1,
      'camera_blocked', COALESCE(b.live_camera_blocked, false),
      'hand', v.hand_at IS NOT NULL,
      'seconds', b.live_seconds,
      'attendance', b.attendance,
      'booking_status', b.status,
      'price_label', c.price_label,
      'payment_tracked', public.gc_tracks_payment(c),
      'payment_required', c.payment_required,
      'payment_status', b.payment_status,
      'payment_url', CASE WHEN b.status = 'confirmed' AND s.status = 'scheduled' THEN c.payment_url END,
      'payment_note', CASE WHEN b.status = 'confirmed' AND s.status = 'scheduled' THEN c.payment_note END
    ),
    'online_url', CASE WHEN v_gate ->> 'gate' = 'external' THEN s.online_url END,
    'coach', (
      SELECT jsonb_build_object(
        'connection_id', o.id, 'camera', o.camera, 'mic', o.mic)
      FROM public.group_class_live_visits o
      WHERE v_gate ->> 'gate' = 'open' AND s.live_started_at IS NOT NULL
        AND o.session_id = s.id AND o.booking_id IS NULL
        AND o.closed_at IS NULL AND o.last_seen_at > now() - interval '15 seconds'
      ORDER BY o.joined_at DESC LIMIT 1
    )
  ));
EXCEPTION
  WHEN data_exception THEN RETURN public.gc_error('invalid_input');
END;
$$;

/* Toutes les actions du live qui ne touchent pas à la vidéo. */
CREATE OR REPLACE FUNCTION public.gc_live_act(
  p_session_id uuid,
  p_action text,
  p_input jsonb DEFAULT '{}'::jsonb,
  p_guest_token text DEFAULT NULL
)
RETURNS public.graphql_jsonb_result
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid uuid := public.request_hasura_user_id();
  s public.group_class_sessions;
  c public.group_classes;
  b public.group_class_bookings;
  g public.group_class_guests;
  v_gate jsonb;
  v_coach boolean;
  v_open boolean;
  v_step jsonb;
  v_url text;
  v_attempts integer;
BEGIN
  SELECT * INTO s FROM public.group_class_sessions WHERE id = p_session_id FOR UPDATE;
  IF NOT FOUND THEN RETURN public.gc_error('not_found'); END IF;
  v_gate := public.gc_live_gate(s, uid, p_guest_token);
  IF v_gate ->> 'role' IS NULL THEN RETURN public.gc_error('not_found'); END IF;
  v_coach := v_gate ->> 'role' = 'coach';
  v_open := v_gate ->> 'gate' = 'open';
  SELECT * INTO c FROM public.group_classes WHERE id = s.class_id;

  -- Une personne visée par le coach est désignée par sa réservation, dans cette séance.
  IF v_coach AND p_input ? 'booking_id' THEN
    SELECT * INTO b FROM public.group_class_bookings
    WHERE id = (p_input ->> 'booking_id')::uuid AND session_id = s.id FOR UPDATE;
    IF NOT FOUND THEN RETURN public.gc_error('not_found'); END IF;
  ELSIF NOT v_coach THEN
    SELECT * INTO b FROM public.group_class_bookings WHERE id = (v_gate ->> 'booking_id')::uuid FOR UPDATE;
  END IF;

  -- Coach ou participant ------------------------------------------------------
  IF p_action = 'report' THEN
    SELECT r.count INTO v_attempts FROM public.consume_rate_limit(
      'group-class-report:' || COALESCE(uid::text, v_gate ->> 'guest_id'), 86400) r;
    IF v_attempts > 10 THEN RETURN public.gc_error('rate_limited'); END IF;
    IF v_coach AND b.id IS NULL THEN RETURN public.gc_error('invalid_input'); END IF;
    INSERT INTO public.group_class_reports (
      session_id, reporter_user_id, reporter_guest_id, target_booking_id, target_role, reason, details)
    VALUES (
      s.id, CASE WHEN v_gate ->> 'guest_id' IS NULL THEN uid END, (v_gate ->> 'guest_id')::uuid,
      CASE WHEN v_coach THEN b.id END, CASE WHEN v_coach THEN 'participant' ELSE 'coach' END,
      p_input ->> 'reason', public.gc_clean_multiline(p_input ->> 'details', 500));
    RETURN public.gc_result('{"ok": true}');
  END IF;

  IF NOT v_coach THEN
    IF p_action = 'hand' THEN
      UPDATE public.group_class_live_visits
      SET hand_at = CASE WHEN (p_input ->> 'up')::boolean THEN COALESCE(hand_at, now()) END
      WHERE booking_id = b.id AND closed_at IS NULL;
    ELSIF p_action = 'leave' THEN
      UPDATE public.group_class_live_visits SET closed_at = now(), closed_reason = 'left'
      WHERE id = (p_input ->> 'connection_id')::uuid AND booking_id = b.id AND closed_at IS NULL;
    ELSIF p_action = 'declare_payment' THEN
      IF b.status IS DISTINCT FROM 'confirmed' OR NOT public.gc_tracks_payment(c) THEN
        RETURN public.gc_error('not_found');
      END IF;
      UPDATE public.group_class_bookings
      SET payment_status = CASE WHEN (p_input ->> 'declared')::boolean THEN 'declared' END,
          payment_updated_at = now()
      WHERE id = b.id AND payment_status IS DISTINCT FROM 'paid';
    ELSIF p_action = 'block_coach' AND b.user_id IS NOT NULL AND c.coach_id IS NOT NULL THEN
      PERFORM public.gc_block(c.coach_id, uid, uid);
    ELSE
      RETURN public.gc_error('invalid_input');
    END IF;
    RETURN public.gc_result('{"ok": true}');
  END IF;

  -- Coach ---------------------------------------------------------------------
  IF p_action = 'leave' THEN
    UPDATE public.group_class_live_visits SET closed_at = now(), closed_reason = 'left'
    WHERE id = (p_input ->> 'connection_id')::uuid AND user_id = uid AND closed_at IS NULL;

  ELSIF p_action = 'fallback' THEN
    -- Panne ou plafond : un lien externe remplace le live, même pendant le cours.
    v_url := btrim(COALESCE(p_input ->> 'url', ''));
    IF v_url !~ '^https://[^[:space:]]+$' OR char_length(v_url) > 500 OR public.gc_is_live_url(v_url) THEN
      RETURN public.gc_error('invalid_url');
    END IF;
    IF s.status <> 'scheduled' OR now() >= s.ends_at + interval '30 minutes' OR s.live_ended_at IS NOT NULL THEN
      RETURN public.gc_error('session_over');
    END IF;
    -- Pas de présence automatique : la suite du cours se passe ailleurs.
    UPDATE public.group_class_sessions SET
      live_enabled = false, online_url = v_url,
      live_ended_at = CASE WHEN live_started_at IS NOT NULL THEN now() END,
      live_gb = public.gc_live_gb((SELECT sum(total_seconds) FROM public.group_class_live_visits
        WHERE session_id = s.id AND booking_id IS NOT NULL))
    WHERE id = s.id;

  ELSIF p_action = 'unblock' THEN
    DELETE FROM public.group_class_blocks
    WHERE coach_id = uid AND blocked_by = uid AND user_id = b.user_id;

  ELSIF p_action = 'remove' THEN
    IF s.status <> 'scheduled' OR now() >= s.ends_at + interval '30 minutes' THEN
      RETURN public.gc_error('session_over');
    END IF;
    IF b.id IS NULL THEN RETURN public.gc_error('invalid_input'); END IF;
    UPDATE public.group_class_bookings
    SET status = 'removed_by_coach', cancelled_at = now(), attendance = NULL, attendance_source = NULL
    WHERE id = b.id AND status IN ('confirmed', 'waitlisted');
    IF FOUND THEN
      PERFORM public.gc_notify('removed', ARRAY[b.id]);
      PERFORM public.gc_notify('promoted', public.gc_promote(s.id));
    END IF;
    IF (p_input ->> 'block')::boolean AND b.user_id IS NOT NULL THEN
      PERFORM public.gc_block(uid, b.user_id, uid);
    END IF;

  ELSIF NOT v_open THEN
    RETURN public.gc_error('live_closed');

  ELSIF p_action = 'start' THEN
    IF s.live_started_at IS NULL THEN
      IF public.gc_live_month_gb() >= (SELECT live_monthly_gb FROM public.group_class_settings)
        OR NOT (SELECT live_ready FROM public.group_class_settings) THEN
        RETURN public.gc_error('live_unavailable');
      END IF;
      UPDATE public.group_class_sessions SET
        live_started_at = now(),
        live_state = live_state || jsonb_build_object(
          'step', jsonb_build_object('index', 0, 'at', now() + interval '3 seconds'))
      WHERE id = s.id;
    END IF;

  ELSIF p_action = 'end' THEN
    IF s.live_started_at IS NULL THEN RETURN public.gc_error('invalid_input'); END IF;
    PERFORM public.gc_live_finish(s.id);

  ELSIF p_action = 'step' THEN
    -- Trois secondes d'avance : chaque appareil connaît l'étape avant qu'elle commence.
    IF s.live_started_at IS NULL OR (p_input ->> 'index')::integer NOT BETWEEN 0 AND 200 THEN
      RETURN public.gc_error('invalid_input');
    END IF;
    UPDATE public.group_class_sessions SET live_state = live_state || jsonb_build_object(
      'step', jsonb_build_object('index', (p_input ->> 'index')::integer, 'at', now() + interval '3 seconds'))
    WHERE id = s.id;

  ELSIF p_action = 'pause' THEN
    v_step := s.live_state -> 'step';
    IF v_step IS NULL THEN RETURN public.gc_error('invalid_input'); END IF;
    IF (p_input ->> 'paused')::boolean THEN
      IF v_step ->> 'paused_at' IS NULL THEN
        v_step := v_step || jsonb_build_object('paused_at', GREATEST(now(), (v_step ->> 'at')::timestamptz));
      END IF;
    ELSIF v_step ->> 'paused_at' IS NOT NULL THEN
      v_step := jsonb_build_object('index', v_step -> 'index',
        'at', (v_step ->> 'at')::timestamptz + (now() - (v_step ->> 'paused_at')::timestamptz));
    END IF;
    UPDATE public.group_class_sessions SET live_state = live_state || jsonb_build_object('step', v_step)
    WHERE id = s.id;

  ELSIF p_action = 'arrivals' THEN
    UPDATE public.group_class_sessions SET live_state = live_state
      || jsonb_build_object('arrivals_closed', NOT (p_input ->> 'open')::boolean)
    WHERE id = s.id;

  ELSIF p_action IN ('admit', 'refuse') THEN
    SELECT * INTO g FROM public.group_class_guests
    WHERE id = (p_input ->> 'guest_id')::uuid AND session_id = s.id FOR UPDATE;
    IF NOT FOUND THEN RETURN public.gc_error('not_found'); END IF;
    IF g.state = 'pending' THEN
      IF p_action = 'admit' THEN
        IF public.gc_confirmed_count(s.id) >= s.capacity THEN RETURN public.gc_error('full'); END IF;
        INSERT INTO public.group_class_bookings (session_id, guest_id, status, history_opt_out)
        VALUES (s.id, g.id, 'confirmed', true);
      END IF;
      UPDATE public.group_class_guests
      SET state = CASE WHEN p_action = 'admit' THEN 'admitted' ELSE 'refused' END WHERE id = g.id;
    END IF;

  ELSIF p_action = 'mic' AND b.id IS NOT NULL THEN
    UPDATE public.group_class_bookings SET live_mic_open = (p_input ->> 'open')::boolean WHERE id = b.id;
    -- La demande est traitée : la main se baisse.
    UPDATE public.group_class_live_visits SET hand_at = NULL WHERE booking_id = b.id AND closed_at IS NULL;

  ELSIF p_action = 'camera' AND b.id IS NOT NULL THEN
    UPDATE public.group_class_bookings SET live_camera_blocked = (p_input ->> 'blocked')::boolean WHERE id = b.id;

  ELSIF p_action = 'lower_hand' AND b.id IS NOT NULL THEN
    UPDATE public.group_class_live_visits SET hand_at = NULL WHERE booking_id = b.id AND closed_at IS NULL;

  ELSE
    RETURN public.gc_error('invalid_input');
  END IF;
  RETURN public.gc_result('{"ok": true}');
EXCEPTION
  WHEN data_exception OR check_violation OR not_null_violation THEN
    RETURN public.gc_error('invalid_input');
END;
$$;

-- Exposées au rôle public : leur type de retour doit être lisible sans compte, ce que
-- graphql_jsonb_result (fonctions d'administration comprises) ne doit pas devenir.
CREATE OR REPLACE FUNCTION public.group_class_live(
  p_session_id uuid,
  p_guest_token text DEFAULT NULL,
  p_connection_id uuid DEFAULT NULL,
  p_report jsonb DEFAULT '{}'::jsonb
)
RETURNS public.public_catalog_jsonb_result
LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path = public AS $$
  SELECT r.value FROM public.gc_live(p_session_id, p_guest_token, p_connection_id, p_report) r;
$$;

CREATE OR REPLACE FUNCTION public.group_class_live_act(
  p_session_id uuid,
  p_action text,
  p_input jsonb DEFAULT '{}'::jsonb,
  p_guest_token text DEFAULT NULL
)
RETURNS public.public_catalog_jsonb_result
LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path = public AS $$
  SELECT r.value FROM public.gc_live_act(p_session_id, p_action, p_input, p_guest_token) r;
$$;

/* Compte créé après coup : la réservation de l'invité rejoint le compte, puis son historique. */
CREATE OR REPLACE FUNCTION public.claim_group_class_guest(p_guest_token text)
RETURNS public.graphql_jsonb_result
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid uuid := public.request_hasura_user_id();
  g public.group_class_guests;
  c public.group_classes;
  v_booking uuid;
BEGIN
  IF uid IS NULL THEN RETURN public.gc_error('not_authenticated'); END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = uid) THEN
    RETURN public.gc_error('profile_missing');
  END IF;
  SELECT * INTO g FROM public.group_class_guests WHERE token = p_guest_token;
  IF NOT FOUND THEN RETURN public.gc_error('not_found'); END IF;
  PERFORM 1 FROM public.group_class_sessions WHERE id = g.session_id FOR UPDATE;
  SELECT x.* INTO c FROM public.group_classes x
  JOIN public.group_class_sessions s ON s.class_id = x.id WHERE s.id = g.session_id;
  IF c.coach_id = uid OR public.gc_is_blocked(c.coach_id, uid) OR EXISTS (
    SELECT 1 FROM public.group_class_bookings WHERE session_id = g.session_id AND user_id = uid
  ) THEN
    RETURN public.gc_error('refused');
  END IF;

  UPDATE public.group_class_bookings SET user_id = uid, guest_id = NULL, history_opt_out = false
  WHERE guest_id = g.id AND status = 'confirmed' RETURNING id INTO v_booking;
  IF v_booking IS NULL THEN RETURN public.gc_error('not_found'); END IF;
  UPDATE public.group_class_live_visits SET user_id = uid, guest_id = NULL WHERE guest_id = g.id;
  UPDATE public.group_class_reports SET reporter_user_id = uid, reporter_guest_id = NULL
  WHERE reporter_guest_id = g.id;
  UPDATE public.group_class_notifications SET user_id = uid, guest_id = NULL
  WHERE guest_id = g.id AND sent_at IS NULL;
  DELETE FROM public.group_class_guests WHERE id = g.id;
  PERFORM public.gc_create_history(v_booking);
  RETURN public.gc_result(jsonb_build_object('session_id', g.session_id));
END;
$$;

-- ---------------------------------------------------------------------------
-- Appelées par les fonctions serveur seulement (admin secret)
-- ---------------------------------------------------------------------------

/* Invité : réserver (book), demander à entrer (request), annuler (cancel). */
CREATE OR REPLACE FUNCTION public.group_class_guest(p_action text, p_input jsonb)
RETURNS public.graphql_jsonb_result
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  s public.group_class_sessions;
  c public.group_classes;
  g public.group_class_guests;
  b public.group_class_bookings;
  v_name text := public.gc_clean(p_input ->> 'first_name', 40);
  v_email text := lower(btrim(COALESCE(p_input ->> 'email', '')));
  v_attempts integer;
  v_late boolean;
BEGIN
  IF p_action = 'cancel' THEN
    SELECT * INTO g FROM public.group_class_guests WHERE token = p_input ->> 'guest_token';
    IF NOT FOUND THEN RETURN public.gc_error('not_found'); END IF;
    SELECT * INTO s FROM public.group_class_sessions WHERE id = g.session_id FOR UPDATE;
    SELECT * INTO b FROM public.group_class_bookings WHERE guest_id = g.id FOR UPDATE;
    IF b.status IS DISTINCT FROM 'confirmed' OR s.status <> 'scheduled' THEN
      RETURN public.gc_error('not_found');
    END IF;
    IF s.starts_at <= now() THEN RETURN public.gc_error('session_started'); END IF;
    SELECT now() > public.gc_free_cancel_until(b, s, x.cancel_deadline_minutes) INTO v_late
    FROM public.group_classes x WHERE x.id = s.class_id;
    UPDATE public.group_class_bookings
    SET status = 'cancelled_by_user', cancelled_at = now(), late_cancel = v_late WHERE id = b.id;
    PERFORM public.gc_notify('promoted', public.gc_promote(s.id));
    RETURN public.gc_result(jsonb_build_object('late', v_late));
  END IF;

  IF p_action NOT IN ('book', 'request') THEN RETURN public.gc_error('invalid_input'); END IF;
  IF v_name = '' THEN RETURN public.gc_error('name_required'); END IF;
  SELECT * INTO s FROM public.group_class_sessions WHERE id = (p_input ->> 'session_id')::uuid FOR UPDATE;
  SELECT * INTO c FROM public.group_classes WHERE id = s.class_id;
  IF c.id IS NULL OR c.archived_at IS NOT NULL OR c.coach_id IS NULL
    OR (p_action = 'book' AND c.share_token IS DISTINCT FROM p_input ->> 'share_token') THEN
    RETURN public.gc_error('invalid_link');
  END IF;
  IF NOT s.live_enabled OR NOT c.guest_allowed OR c.access <> 'link' THEN
    RETURN public.gc_error('account_required');
  END IF;
  IF s.status <> 'scheduled' THEN RETURN public.gc_error('session_cancelled'); END IF;
  SELECT r.count INTO v_attempts FROM public.consume_rate_limit('group-class-guest:' || s.id::text, 3600) r;
  IF v_attempts > 200 THEN RETURN public.gc_error('rate_limited'); END IF;

  IF p_action = 'request' THEN
    IF s.live_ended_at IS NOT NULL OR now() >= s.ends_at THEN RETURN public.gc_error('session_over'); END IF;
    IF s.live_started_at IS NULL AND now() < s.starts_at - interval '15 minutes' THEN
      RETURN public.gc_error('not_open_yet');
    END IF;
    IF COALESCE((s.live_state ->> 'arrivals_closed')::boolean, false) THEN
      RETURN public.gc_error('arrivals_closed');
    END IF;
    IF public.gc_confirmed_count(s.id) >= s.capacity THEN RETURN public.gc_error('full'); END IF;
    IF (SELECT count(*) FROM public.group_class_guests WHERE session_id = s.id AND state = 'pending') >= 20 THEN
      RETURN public.gc_error('rate_limited');
    END IF;
    INSERT INTO public.group_class_guests (session_id, first_name, token, state)
    VALUES (s.id, v_name, public.gc_new_token() || public.gc_new_token(), 'pending') RETURNING * INTO g;
    RETURN public.gc_result(jsonb_build_object('status', 'pending', 'guest_token', g.token));
  END IF;

  IF v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' OR char_length(v_email) > 254 THEN
    RETURN public.gc_error('invalid_email');
  END IF;
  IF s.starts_at <= now() THEN RETURN public.gc_error('session_started'); END IF;
  SELECT * INTO g FROM public.group_class_guests WHERE session_id = s.id AND lower(email) = v_email FOR UPDATE;
  IF FOUND THEN
    SELECT * INTO b FROM public.group_class_bookings WHERE guest_id = g.id FOR UPDATE;
    IF b.status = 'removed_by_coach' THEN RETURN public.gc_error('guest_refused'); END IF;
    IF b.status = 'confirmed' THEN
      -- Le lien n'est jamais montré à qui connaît seulement l'adresse : il repart par email.
      SELECT r.count INTO v_attempts FROM public.consume_rate_limit('group-class-guest-mail:' || g.id::text, 3600) r;
      IF v_attempts <= 3 THEN
        PERFORM public.gc_notify('booked', ARRAY[b.id], gen_random_uuid()::text);
      END IF;
      RETURN public.gc_result('{"status": "already"}');
    END IF;
  END IF;
  IF public.gc_confirmed_count(s.id) >= s.capacity THEN RETURN public.gc_error('full'); END IF;
  IF g.id IS NOT NULL THEN
    -- Revient après une annulation : nouveau lien, l'ancien ne marche plus.
    UPDATE public.group_class_guests
    SET first_name = v_name, token = public.gc_new_token() || public.gc_new_token(), state = 'booked'
    WHERE id = g.id RETURNING * INTO g;
    UPDATE public.group_class_bookings SET status = 'confirmed', booked_at = clock_timestamp(),
      cancelled_at = NULL, late_cancel = false WHERE guest_id = g.id RETURNING * INTO b;
  ELSE
    INSERT INTO public.group_class_guests (session_id, first_name, email, token, state)
    VALUES (s.id, v_name, v_email, public.gc_new_token() || public.gc_new_token(), 'booked') RETURNING * INTO g;
    INSERT INTO public.group_class_bookings (session_id, guest_id, status, history_opt_out)
    VALUES (s.id, g.id, 'confirmed', true) RETURNING * INTO b;
  END IF;
  PERFORM public.gc_notify('booked', ARRAY[b.id]);
  RETURN public.gc_result(jsonb_build_object('status', 'confirmed', 'guest_token', g.token));
EXCEPTION
  WHEN data_exception THEN RETURN public.gc_error('invalid_input');
END;
$$;

/*
 * Droits vidéo, un par un. op :
 *   join     entre, coupe les autres appareils de la même personne ;
 *   publish  peut-elle envoyer cette piste (camera, mic) ? ;
 *   save     mémorise la session du prestataire ;
 *   targets  parmi les pistes demandées, celles qu'elle a le droit de recevoir ;
 *   cut      sessions vidéo dont l'accès est tombé, à fermer chez le prestataire.
 */
CREATE OR REPLACE FUNCTION public.group_class_live_media(p_op text, p_input jsonb)
RETURNS public.graphql_jsonb_result
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_user uuid := NULLIF(p_input ->> 'user_id', '')::uuid;
  s public.group_class_sessions;
  b public.group_class_bookings;
  v public.group_class_live_visits;
  v_gate jsonb;
  v_coach boolean;
  v_kind text := p_input ->> 'kind';
  v_cut jsonb;
BEGIN
  IF p_op = 'cut' THEN
    WITH closed AS (
      SELECT x.id, x.media FROM public.group_class_live_visits x
      WHERE x.closed_at IS NOT NULL AND x.media <> '{}'::jsonb
        AND (p_input ->> 'session_id' IS NULL OR x.session_id = (p_input ->> 'session_id')::uuid)
      LIMIT 200 FOR UPDATE SKIP LOCKED
    ), cleared AS (
      UPDATE public.group_class_live_visits y SET media = '{}'::jsonb FROM closed WHERE y.id = closed.id
    )
    SELECT COALESCE(jsonb_agg(media), '[]'::jsonb) INTO v_cut FROM closed;
    RETURN public.gc_result(jsonb_build_object('media', v_cut));
  END IF;

  SELECT * INTO s FROM public.group_class_sessions WHERE id = (p_input ->> 'session_id')::uuid;
  IF NOT FOUND THEN RETURN public.gc_error('not_found'); END IF;
  v_gate := public.gc_live_gate(s, v_user, p_input ->> 'guest_token');
  IF v_gate ->> 'gate' <> 'open' THEN
    RETURN public.gc_error('live_closed', jsonb_build_object('gate', v_gate ->> 'gate'));
  END IF;
  v_coach := v_gate ->> 'role' = 'coach';
  SELECT * INTO b FROM public.group_class_bookings WHERE id = (v_gate ->> 'booking_id')::uuid;

  IF p_op = 'join' THEN
    IF NOT v_coach THEN
      IF (p_input ->> 'accept_rules')::boolean THEN
        IF b.guest_id IS NOT NULL THEN
          UPDATE public.group_class_guests SET rules_accepted_at = COALESCE(rules_accepted_at, now())
          WHERE id = b.guest_id;
        ELSE
          INSERT INTO public.group_class_preferences (user_id, live_rules_accepted_at) VALUES (v_user, now())
          ON CONFLICT (user_id) DO UPDATE SET live_rules_accepted_at =
            COALESCE(group_class_preferences.live_rules_accepted_at, now());
        END IF;
      ELSIF NOT EXISTS (
        SELECT 1 FROM public.group_class_guests x WHERE x.id = b.guest_id AND x.rules_accepted_at IS NOT NULL
        UNION ALL
        SELECT 1 FROM public.group_class_preferences x
        WHERE x.user_id = b.user_id AND x.live_rules_accepted_at IS NOT NULL
      ) THEN
        RETURN public.gc_error('rules_required');
      END IF;
    END IF;
    -- Le dernier appareil l'emporte.
    PERFORM pg_advisory_xact_lock(hashtextextended(
      'group-class-live:' || s.id::text || COALESCE(b.id, v_user)::text, 0));
    UPDATE public.group_class_live_visits SET closed_at = now(), closed_reason = 'replaced'
    WHERE session_id = s.id AND closed_at IS NULL
      AND ((v_coach AND booking_id IS NULL) OR booking_id = b.id);
    INSERT INTO public.group_class_live_visits (session_id, booking_id, user_id, guest_id)
    VALUES (s.id, b.id, CASE WHEN v_coach THEN v_user ELSE b.user_id END, b.guest_id) RETURNING * INTO v;
    RETURN public.gc_result(jsonb_build_object('connection_id', v.id, 'role', v_gate ->> 'role'));
  END IF;

  SELECT * INTO v FROM public.group_class_live_visits
  WHERE id = (p_input ->> 'connection_id')::uuid AND session_id = s.id AND closed_at IS NULL
    AND ((v_coach AND booking_id IS NULL AND user_id = v_user) OR booking_id = b.id)
  FOR UPDATE;
  IF NOT FOUND THEN RETURN public.gc_error('live_closed', '{"gate": "replaced"}'); END IF;

  IF p_op = 'publish' THEN
    IF v_kind NOT IN ('camera', 'mic') OR v_kind IS NULL THEN RETURN public.gc_error('invalid_input'); END IF;
    IF NOT v_coach AND (
      s.live_started_at IS NULL
      OR (v_kind = 'camera' AND b.live_camera_blocked)
      OR (v_kind = 'mic' AND NOT b.live_mic_open AND s.capacity <> 1)
    ) THEN
      RETURN public.gc_error('not_allowed');
    END IF;

  ELSIF p_op = 'save' THEN
    IF v_kind NOT IN ('camera', 'mic', 'receive') OR v_kind IS NULL THEN
      RETURN public.gc_error('invalid_input');
    END IF;
    UPDATE public.group_class_live_visits SET
      media = media || jsonb_build_object(v_kind, p_input -> 'value'),
      camera = CASE WHEN v_kind = 'camera' THEN NULL ELSE camera END,
      mic = CASE WHEN v_kind = 'mic' THEN NULL ELSE mic END
    WHERE id = v.id;

  ELSIF p_op = 'targets' THEN
    IF NOT v_coach AND s.live_started_at IS NULL THEN RETURN public.gc_error('not_allowed'); END IF;
    RETURN public.gc_result(jsonb_build_object(
      'receive', v.media #>> '{receive,session}',
      'tracks', COALESCE((
        SELECT jsonb_agg(jsonb_build_object(
          'connection_id', o.id, 'kind', q.kind, 'track', q.track,
          'session', o.media #>> ARRAY[q.kind, 'session']))
        FROM jsonb_to_recordset(p_input -> 'tracks') AS q(connection_id uuid, kind text, track text)
        JOIN public.group_class_live_visits o ON o.id = q.connection_id AND o.session_id = s.id
          AND o.closed_at IS NULL AND q.kind IN ('camera', 'mic')
          AND o.media #>> ARRAY[q.kind, 'track'] = q.track
        -- La règle qui protège les participants : le coach reçoit tout le monde, eux le coach seul.
        WHERE (v_coach AND o.booking_id IS NOT NULL) OR (NOT v_coach AND o.booking_id IS NULL)
      ), '[]'::jsonb)
    ));
  ELSIF p_op <> 'check' THEN
    RETURN public.gc_error('invalid_input');
  END IF;
  RETURN public.gc_result(jsonb_build_object(
    'ok', true, 'role', v_gate ->> 'role', 'receive', v.media #>> '{receive,session}'));
EXCEPTION
  WHEN data_exception THEN RETURN public.gc_error('invalid_input');
END;
$$;

/* Tâche planifiée : dit si les identifiants vidéo sont là. */
CREATE OR REPLACE FUNCTION public.set_group_class_live_ready(p_ready boolean)
RETURNS public.graphql_jsonb_result
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  UPDATE public.group_class_settings SET live_ready = p_ready WHERE live_ready IS DISTINCT FROM p_ready;
  RETURN public.gc_result(jsonb_build_object(
    'month_gb', public.gc_live_month_gb(),
    'limit_gb', (SELECT live_monthly_gb FROM public.group_class_settings)));
END;
$$;

/* Admin : interrupteur, consommation du mois, signalements. */
CREATE OR REPLACE FUNCTION public.admin_group_class_live(p_input jsonb DEFAULT '{}'::jsonb)
RETURNS public.graphql_jsonb_result
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.is_request_admin() THEN RETURN public.gc_error('forbidden'); END IF;
  IF p_input ? 'enabled' THEN
    UPDATE public.group_class_settings SET live_enabled = (p_input ->> 'enabled')::boolean;
  END IF;
  IF p_input ? 'handled_report' THEN
    UPDATE public.group_class_reports SET handled_at = now()
    WHERE id = (p_input ->> 'handled_report')::uuid AND handled_at IS NULL;
  END IF;
  RETURN public.gc_result((
    SELECT jsonb_build_object('ready', x.live_ready, 'enabled', x.live_enabled,
      'month_gb', round(public.gc_live_month_gb(), 1), 'limit_gb', x.live_monthly_gb)
    FROM public.group_class_settings x
  ) || jsonb_build_object('reports', COALESCE((
    SELECT jsonb_agg(jsonb_build_object(
      'id', r.id, 'reason', r.reason, 'details', r.details, 'created_at', r.created_at,
      'target_role', r.target_role, 'class_title', c.title, 'starts_at', s.starts_at,
      'time_zone', s.time_zone, 'coach_name', public.gc_coach_name(c.coach_id),
      'coach_email', p.email,
      'reporter', COALESCE(public.gc_booking_name(rb, 0), public.gc_coach_name(r.reporter_user_id)),
      'target', CASE WHEN r.target_role = 'participant' AND tb.id IS NOT NULL
        THEN public.gc_booking_name(tb, 0) END
    ) ORDER BY r.created_at DESC)
    FROM public.group_class_reports r
    LEFT JOIN public.group_class_sessions s ON s.id = r.session_id
    LEFT JOIN public.group_classes c ON c.id = s.class_id
    LEFT JOIN public.profiles p ON p.id = c.coach_id
    LEFT JOIN public.group_class_bookings tb ON tb.id = r.target_booking_id
    LEFT JOIN public.group_class_bookings rb ON rb.session_id = r.session_id AND r.target_role = 'coach'
      AND (rb.user_id = r.reporter_user_id OR rb.guest_id = r.reporter_guest_id)
    WHERE r.handled_at IS NULL
  ), '[]'::jsonb)));
EXCEPTION
  WHEN data_exception THEN RETURN public.gc_error('invalid_input');
END;
$$;

-- ---------------------------------------------------------------------------
-- Droits : aucune fonction exécutable hors du rôle propriétaire (Hasura).
-- ---------------------------------------------------------------------------

DO $$
DECLARE f regprocedure;
BEGIN
  FOR f IN
    SELECT p.oid::regprocedure FROM pg_proc p
    WHERE p.pronamespace = 'public'::regnamespace
      AND (p.proname LIKE 'gc\_%' OR p.proname LIKE '%group\_class%')
  LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', f);
  END LOOP;
END;
$$;
