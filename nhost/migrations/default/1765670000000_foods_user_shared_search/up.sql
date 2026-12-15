-- nutrition-shared-user-foods : aliments `source = user` visibles par tous.
-- La visibilité est portée par la permission Hasura (public_foods.yaml).
-- Index trigram partiel dédié à la couche « communauté » (inclut les orphelins user_id NULL).
CREATE INDEX IF NOT EXISTS foods_user_source_search_trgm_idx
  ON public.foods USING gin (search_text gin_trgm_ops)
  WHERE source = 'user';

ANALYZE public.foods;
