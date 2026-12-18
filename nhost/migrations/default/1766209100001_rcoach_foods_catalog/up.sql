-- Catalogue générique RCoach : schéma (additif uniquement).
-- - colonne nullable `catalog_slug` (identifiant stable du seed, clé d'idempotence) ;
-- - contrainte d'identité élargie : nouvelle branche `rcoach`, branches existantes inchangées ;
-- - index partiels dédiés (recherche, unicité du slug).

ALTER TABLE public.foods
  ADD COLUMN IF NOT EXISTS catalog_slug text;

-- Même nom de contrainte (les migrations futures la remplacent par DROP IF EXISTS).
-- NOT VALID : pas de relecture de toute la table sous verrou ; les lignes existantes
-- respectaient déjà l'ancienne contrainte, strictement incluse dans celle-ci. Les
-- nouvelles écritures sont contrôlées normalement.
ALTER TABLE public.foods
  DROP CONSTRAINT IF EXISTS foods_source_identity_check;

ALTER TABLE public.foods
  ADD CONSTRAINT foods_source_identity_check CHECK (
    (source = 'user')
    OR (
      source = 'open_food_facts'
      AND user_id IS NULL
    )
    OR (
      source = 'ciqual'
      AND user_id IS NULL
      AND ciqual_code IS NOT NULL
    )
    OR (
      source = 'rcoach'
      AND user_id IS NULL
      AND catalog_slug IS NOT NULL
    )
  ) NOT VALID;

CREATE UNIQUE INDEX IF NOT EXISTS foods_catalog_slug_unique_idx
  ON public.foods (catalog_slug)
  WHERE catalog_slug IS NOT NULL;

CREATE INDEX IF NOT EXISTS foods_rcoach_search_trgm_idx
  ON public.foods USING gin (search_text gin_trgm_ops)
  WHERE source = 'rcoach';

CREATE INDEX IF NOT EXISTS foods_rcoach_name_prefix_idx
  ON public.foods (name text_pattern_ops)
  WHERE source = 'rcoach';
