-- Catalogue de modèles de séance v2 : catégories, collections éditoriales (bannières),
-- visuels, facettes (matériel, zone) et favoris. Tout est géré depuis le dashboard admin.

INSERT INTO storage.buckets (id, max_upload_file_size, cache_control)
VALUES ('catalog-media', 8388608, 'public, max-age=604800')
ON CONFLICT (id) DO UPDATE
SET
  max_upload_file_size = EXCLUDED.max_upload_file_size,
  cache_control = EXCLUDED.cache_control;

CREATE TABLE public.catalog_categories (
  slug text PRIMARY KEY CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title_fr text NOT NULL CHECK (btrim(title_fr) <> ''),
  subtitle_fr text,
  emoji text,
  color text NOT NULL DEFAULT '#397059' CHECK (color ~ '^#[0-9a-fA-F]{6}$'),
  banner_file_id uuid,
  is_published boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.catalog_categories (slug, title_fr, subtitle_fr, emoji, color, sort_order) VALUES
  ('hiit', 'HIIT', 'Intervalles courts et intenses', '🔥', '#a34b26', 10),
  ('musculation', 'Musculation', 'Force, hypertrophie, splits', '🏋️', '#4a3a22', 20),
  ('hybride', 'Hybride', 'Course + renforcement', '⚡', '#397059', 30),
  ('poids-du-corps', 'Poids du corps', 'Sans matériel, partout', '🤸', '#3b6899', 40),
  ('mobilite', 'Mobilité', 'Souplesse et récupération', '🧘', '#a24955', 50),
  ('cardio', 'Cardio', 'Endurance et fractionné', '🏃', '#8c5b12', 60);

ALTER TABLE public.catalog_session_templates
  ADD COLUMN category_slug text
    REFERENCES public.catalog_categories (slug) ON UPDATE CASCADE ON DELETE SET NULL,
  ADD COLUMN tagline_fr text,
  ADD COLUMN equipment text[] NOT NULL DEFAULT '{}',
  ADD COLUMN focus_area text
    CHECK (focus_area IS NULL OR focus_area IN ('haut', 'bas', 'full_body', 'gainage')),
  ADD COLUMN cover_file_id uuid,
  ADD COLUMN is_featured boolean NOT NULL DEFAULT false,
  ADD COLUMN published_at timestamptz;

UPDATE public.catalog_session_templates
SET published_at = COALESCE(published_at, created_at)
WHERE is_published;

CREATE INDEX catalog_session_templates_category_idx
  ON public.catalog_session_templates (category_slug, sort_order);

CREATE TABLE public.catalog_collections (
  slug text PRIMARY KEY CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title_fr text NOT NULL CHECK (btrim(title_fr) <> ''),
  subtitle_fr text,
  kicker_fr text,
  cta_label_fr text,
  color text NOT NULL DEFAULT '#a34b26' CHECK (color ~ '^#[0-9a-fA-F]{6}$'),
  banner_file_id uuid,
  starts_at timestamptz,
  ends_at timestamptz,
  is_published boolean NOT NULL DEFAULT false,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (ends_at IS NULL OR starts_at IS NULL OR ends_at > starts_at)
);

CREATE TABLE public.catalog_collection_items (
  collection_slug text NOT NULL
    REFERENCES public.catalog_collections (slug) ON UPDATE CASCADE ON DELETE CASCADE,
  template_slug text NOT NULL
    REFERENCES public.catalog_session_templates (slug) ON UPDATE CASCADE ON DELETE CASCADE,
  sort_order integer NOT NULL DEFAULT 0,
  PRIMARY KEY (collection_slug, template_slug)
);

CREATE TABLE public.catalog_favorites (
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  template_slug text NOT NULL
    REFERENCES public.catalog_session_templates (slug) ON UPDATE CASCADE ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, template_slug)
);

-- Date de première publication : alimente le rail « Nouveautés ».
CREATE OR REPLACE FUNCTION public.catalog_session_templates_set_published_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.is_published AND NEW.published_at IS NULL THEN
    NEW.published_at := now();
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER catalog_session_templates_published_at
BEFORE INSERT OR UPDATE OF is_published ON public.catalog_session_templates
FOR EACH ROW EXECUTE FUNCTION public.catalog_session_templates_set_published_at();
