-- Calories d'un repas par photo (SPEC-ATH-022). Additif uniquement : les anciennes apps
-- continuent d'utiliser reserve_ai_usage_event et GetAiUsageToday sans changement.
-- Ne contient jamais la photo, la note ni la réponse de l'IA.

ALTER TABLE public.ai_usage_events
  DROP CONSTRAINT IF EXISTS ai_usage_events_feature_check;
ALTER TABLE public.ai_usage_events
  ADD CONSTRAINT ai_usage_events_feature_check
    CHECK (feature IN ('meal_text', 'label', 'meal_photo'));

ALTER TABLE public.ai_usage_events
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'success'
    CHECK (status IN ('pending', 'success', 'empty', 'error')),
  ADD COLUMN IF NOT EXISTS model text,
  ADD COLUMN IF NOT EXISTS input_tokens integer,
  ADD COLUMN IF NOT EXISTS output_tokens integer,
  ADD COLUMN IF NOT EXISTS latency_ms integer,
  ADD COLUMN IF NOT EXISTS cost_micro_usd bigint NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS ai_usage_events_feature_created_idx
  ON public.ai_usage_events (feature, created_at DESC);

-- Réserve une photo avant l'appel payant : quota de l'utilisateur, essais du mois et
-- plafond global de dépense. Ne renvoie aucune ligne si une des trois barrières bloque.
-- p_reserved_cost = coût maximal de l'appel, remplacé ensuite par le coût réel.
CREATE OR REPLACE FUNCTION public.reserve_ai_meal_photo(
  p_user_id uuid,
  p_since timestamptz,          -- NULL = à vie
  p_limit integer,
  p_attempt_limit integer,
  p_reserved_cost bigint,       -- micro-dollars
  p_budget bigint               -- micro-dollars
) RETURNS SETOF public.ai_usage_events
LANGUAGE plpgsql VOLATILE AS $$
DECLARE
  v_month timestamptz := date_trunc('month', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC';
  v_used integer;
  v_attempts integer;
  v_spent bigint;
BEGIN
  -- Verrou commun : le plafond global doit être exact entre utilisateurs.
  PERFORM pg_advisory_xact_lock(hashtext('ai_meal_photo_budget'));

  SELECT count(*) INTO v_used FROM public.ai_usage_events
  WHERE user_id = p_user_id AND feature = 'meal_photo'
    AND (p_since IS NULL OR created_at >= p_since)
    AND (status = 'success'
      OR (status = 'pending' AND created_at > now() - interval '15 minutes'));

  SELECT count(*) INTO v_attempts FROM public.ai_usage_events
  WHERE user_id = p_user_id AND feature = 'meal_photo' AND created_at >= v_month;

  SELECT coalesce(sum(cost_micro_usd), 0) INTO v_spent FROM public.ai_usage_events
  WHERE feature = 'meal_photo' AND created_at >= v_month;

  IF v_used >= p_limit OR v_attempts >= p_attempt_limit
     OR v_spent + p_reserved_cost > p_budget THEN
    RETURN;
  END IF;

  RETURN QUERY
    INSERT INTO public.ai_usage_events (user_id, feature, status, cost_micro_usd)
    VALUES (p_user_id, 'meal_photo', 'pending', p_reserved_cost)
    RETURNING *;
END;
$$;

-- Aliments de base absents des catalogues, utilisés par src/lib/nutrition/ai-entry/food-reference.ts.
-- VALEURS NUTRITIONNELLES = MOYENNES GÉNÉRIQUES pour 100 g (voir 1766209100002_rcoach_foods_seed).
INSERT INTO public.foods (
  catalog_slug, name, calories, protein_g, carbs_g, fat_g,
  serving_size_g, serving_label, source, user_id
)
SELECT
  v.catalog_slug, v.name, v.calories, v.protein_g, v.carbs_g, v.fat_g,
  100, '100 g', 'rcoach'::public.food_source, NULL::uuid
FROM (
  VALUES
    -- slug, nom, kcal, protéines, glucides, lipides
    ('avocat', 'Avocat, pulpe, cru', 205, 1.6, 2, 20.6),
    ('huile-olive', 'Huile d''olive', 900, 0, 0, 100),
    ('baguette', 'Baguette, pain courant français', 280, 9, 57, 1.3),
    ('comte', 'Comté', 415, 27, 0.5, 34),
    ('orange', 'Orange, pulpe, crue', 46, 0.9, 9.5, 0.3),
    ('champignon-cuit', 'Champignon, cuit, sans matière grasse', 28, 3, 2.8, 0.4)
) AS v(catalog_slug, name, calories, protein_g, carbs_g, fat_g)
-- Après un down partiel (aliment déjà journalisé, conservé) : pas de doublon.
WHERE NOT EXISTS (
  SELECT 1 FROM public.foods existing
  WHERE existing.source = 'rcoach' AND existing.name = v.name
)
ON CONFLICT (catalog_slug) WHERE catalog_slug IS NOT NULL DO NOTHING;
