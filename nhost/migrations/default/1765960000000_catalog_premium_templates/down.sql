CREATE OR REPLACE FUNCTION public.import_catalog_template(p_slug text)
RETURNS public.workout_templates
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid uuid;
  catalog_row public.catalog_session_templates;
BEGIN
  uid := public.request_hasura_user_id();
  IF uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;
  SELECT * INTO catalog_row
  FROM public.catalog_session_templates AS c
  WHERE c.slug = p_slug AND c.is_published = true;
  IF catalog_row.id IS NULL THEN
    RAISE EXCEPTION 'catalog_template_not_found';
  END IF;
  RETURN public._copy_workout_template(catalog_row.source_workout_template_id, uid, catalog_row.title_fr);
END;
$$;

ALTER TABLE public.catalog_session_templates DROP COLUMN IF EXISTS is_premium;
