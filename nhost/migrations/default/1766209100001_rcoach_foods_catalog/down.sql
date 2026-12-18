DROP INDEX IF EXISTS public.foods_rcoach_name_prefix_idx;
DROP INDEX IF EXISTS public.foods_rcoach_search_trgm_idx;
DROP INDEX IF EXISTS public.foods_catalog_slug_unique_idx;

-- Contrainte d'avant (1765680000000). NOT VALID : des aliments `rcoach` encore
-- référencés par des journaux (FK) peuvent subsister après le down du seed.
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
  ) NOT VALID;

ALTER TABLE public.foods DROP COLUMN IF EXISTS catalog_slug;
