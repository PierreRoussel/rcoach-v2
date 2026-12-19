DROP TABLE IF EXISTS public.roadmap_submissions;
DROP TABLE IF EXISTS public.roadmap_comments;
DROP TABLE IF EXISTS public.roadmap_votes;
DROP TABLE IF EXISTS public.roadmap_item_stats;
DROP FUNCTION IF EXISTS public.roadmap_submissions_before_write();
DROP FUNCTION IF EXISTS public.roadmap_comments_before_insert();
DROP FUNCTION IF EXISTS public.roadmap_comments_count_trg();
DROP FUNCTION IF EXISTS public.roadmap_votes_count_trg();
DROP FUNCTION IF EXISTS public.roadmap_bump_stats(text, integer, integer);
