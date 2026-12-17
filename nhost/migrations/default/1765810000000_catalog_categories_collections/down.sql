DROP TRIGGER IF EXISTS catalog_session_templates_published_at ON public.catalog_session_templates;
DROP FUNCTION IF EXISTS public.catalog_session_templates_set_published_at();
DROP TABLE IF EXISTS public.catalog_favorites;
DROP TABLE IF EXISTS public.catalog_collection_items;
DROP TABLE IF EXISTS public.catalog_collections;
DROP INDEX IF EXISTS public.catalog_session_templates_category_idx;
ALTER TABLE public.catalog_session_templates
  DROP COLUMN IF EXISTS category_slug,
  DROP COLUMN IF EXISTS tagline_fr,
  DROP COLUMN IF EXISTS equipment,
  DROP COLUMN IF EXISTS focus_area,
  DROP COLUMN IF EXISTS cover_file_id,
  DROP COLUMN IF EXISTS is_featured,
  DROP COLUMN IF EXISTS published_at;
DROP TABLE IF EXISTS public.catalog_categories;
DELETE FROM storage.buckets WHERE id = 'catalog-media';
