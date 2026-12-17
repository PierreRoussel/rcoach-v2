DROP TABLE IF EXISTS public.coach_notification_settings;
ALTER TABLE public.coach_events DROP COLUMN IF EXISTS emailed_at;
