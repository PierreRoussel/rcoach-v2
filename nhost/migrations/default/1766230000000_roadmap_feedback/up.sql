-- Roadmap publique (/roadmap) : j'aime, commentaires, idées et bugs.
-- Le contenu des cartes vit dans le dépôt (src/content/roadmap) ; la base ne garde
-- que les interactions, référencées par le slug de la carte.
-- Migration purement additive : aucune table ni permission existante n'est touchée.

CREATE TABLE public.roadmap_item_stats (
  item_slug text PRIMARY KEY CHECK (item_slug ~ '^[a-z0-9-]{1,80}$'),
  vote_count integer NOT NULL DEFAULT 0,
  comment_count integer NOT NULL DEFAULT 0
);

CREATE TABLE public.roadmap_votes (
  item_slug text NOT NULL CHECK (item_slug ~ '^[a-z0-9-]{1,80}$'),
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (item_slug, user_id)
);
CREATE INDEX roadmap_votes_user_idx ON public.roadmap_votes (user_id);

CREATE TABLE public.roadmap_comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  item_slug text NOT NULL CHECK (item_slug ~ '^[a-z0-9-]{1,80}$'),
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  author_name text NOT NULL DEFAULT '',
  author_is_team boolean NOT NULL DEFAULT false,
  body text NOT NULL CHECK (char_length(btrim(body)) BETWEEN 1 AND 1000),
  is_hidden boolean NOT NULL DEFAULT false,
  is_pinned boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX roadmap_comments_item_idx ON public.roadmap_comments (item_slug, created_at);

CREATE TABLE public.roadmap_submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('idea', 'bug')),
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 3 AND 120),
  description text NOT NULL DEFAULT '' CHECK (char_length(description) <= 2000),
  expected text NOT NULL DEFAULT '' CHECK (char_length(expected) <= 2000),
  category text NOT NULL DEFAULT 'application'
    CHECK (category IN ('musculation', 'nutrition', 'coach', 'suivi', 'application')),
  screen text NOT NULL DEFAULT '' CHECK (char_length(screen) <= 200),
  platform text NOT NULL DEFAULT '' CHECK (char_length(platform) <= 200),
  app_version text NOT NULL DEFAULT '' CHECK (char_length(app_version) <= 40),
  status text NOT NULL DEFAULT 'received'
    CHECK (status IN ('received', 'published', 'merged', 'rejected', 'in_progress', 'fixed')),
  response text NOT NULL DEFAULT '' CHECK (char_length(response) <= 1000),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX roadmap_submissions_user_idx ON public.roadmap_submissions (user_id, created_at DESC);
CREATE INDEX roadmap_submissions_status_idx ON public.roadmap_submissions (kind, status, created_at DESC);

-- Compteurs publics tenus à jour par trigger (lecture sans agrégat).
CREATE OR REPLACE FUNCTION public.roadmap_bump_stats(p_slug text, p_votes integer, p_comments integer)
RETURNS void LANGUAGE sql AS $$
  INSERT INTO public.roadmap_item_stats (item_slug, vote_count, comment_count)
  VALUES (p_slug, GREATEST(p_votes, 0), GREATEST(p_comments, 0))
  ON CONFLICT (item_slug) DO UPDATE SET
    vote_count = GREATEST(public.roadmap_item_stats.vote_count + p_votes, 0),
    comment_count = GREATEST(public.roadmap_item_stats.comment_count + p_comments, 0);
$$;

CREATE OR REPLACE FUNCTION public.roadmap_votes_count_trg()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    PERFORM public.roadmap_bump_stats(NEW.item_slug, 1, 0);
    RETURN NEW;
  END IF;
  PERFORM public.roadmap_bump_stats(OLD.item_slug, -1, 0);
  RETURN OLD;
END $$;
CREATE TRIGGER roadmap_votes_count AFTER INSERT OR DELETE ON public.roadmap_votes
  FOR EACH ROW EXECUTE FUNCTION public.roadmap_votes_count_trg();

CREATE OR REPLACE FUNCTION public.roadmap_comments_count_trg()
RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  old_visible integer := 0;
  new_visible integer := 0;
BEGIN
  IF TG_OP IN ('UPDATE', 'DELETE') AND NOT OLD.is_hidden THEN old_visible := 1; END IF;
  IF TG_OP IN ('UPDATE', 'INSERT') AND NOT NEW.is_hidden THEN new_visible := 1; END IF;
  IF TG_OP = 'DELETE' THEN
    PERFORM public.roadmap_bump_stats(OLD.item_slug, 0, -old_visible);
    RETURN OLD;
  END IF;
  IF new_visible <> old_visible THEN
    PERFORM public.roadmap_bump_stats(NEW.item_slug, 0, new_visible - old_visible);
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER roadmap_comments_count AFTER INSERT OR UPDATE OF is_hidden OR DELETE
  ON public.roadmap_comments FOR EACH ROW EXECUTE FUNCTION public.roadmap_comments_count_trg();

-- Commentaire : prénom de l'auteur copié depuis le profil, badge équipe pour les admins,
-- limite de 10 commentaires par heure. Seul un admin peut épingler.
CREATE OR REPLACE FUNCTION public.roadmap_comments_before_insert()
RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  v_name text;
  v_role text;
BEGIN
  SELECT p.display_name, p.role::text INTO v_name, v_role
  FROM public.profiles p WHERE p.id = NEW.user_id;
  NEW.author_name := COALESCE(NULLIF(split_part(btrim(COALESCE(v_name, '')), ' ', 1), ''), 'Membre');
  NEW.author_is_team := COALESCE(v_role = 'admin', false);
  IF NOT NEW.author_is_team THEN
    NEW.is_pinned := false;
  END IF;
  NEW.body := btrim(NEW.body);
  IF (SELECT count(*) FROM public.roadmap_comments c
      WHERE c.user_id = NEW.user_id AND c.created_at > now() - interval '1 hour') >= 10 THEN
    RAISE EXCEPTION 'Trop de commentaires en peu de temps, réessaie dans une heure.';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER roadmap_comments_before_insert BEFORE INSERT ON public.roadmap_comments
  FOR EACH ROW EXECUTE FUNCTION public.roadmap_comments_before_insert();

-- Idées et bugs : 5 de chaque par jour et par utilisateur.
CREATE OR REPLACE FUNCTION public.roadmap_submissions_before_write()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.title := btrim(NEW.title);
    NEW.status := 'received';
    IF (SELECT count(*) FROM public.roadmap_submissions s
        WHERE s.user_id = NEW.user_id AND s.kind = NEW.kind
          AND s.created_at > now() - interval '1 day') >= 5 THEN
      RAISE EXCEPTION 'Limite de 5 envois par jour atteinte, merci de réessayer demain.';
    END IF;
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END $$;
CREATE TRIGGER roadmap_submissions_before_write BEFORE INSERT OR UPDATE ON public.roadmap_submissions
  FOR EACH ROW EXECUTE FUNCTION public.roadmap_submissions_before_write();
