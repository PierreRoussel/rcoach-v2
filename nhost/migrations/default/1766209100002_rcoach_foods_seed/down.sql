-- Retire le catalogue générique RCoach, sauf les aliments déjà utilisés dans un journal
-- (clé étrangère meal_log_entries.food_id : leur suppression échouerait). Les favoris
-- partent en cascade.
DELETE FROM public.foods f
WHERE f.source = 'rcoach'
  AND f.catalog_slug IS NOT NULL
  AND NOT EXISTS (
    SELECT 1
    FROM public.meal_log_entries mle
    WHERE mle.food_id = f.id
  );
