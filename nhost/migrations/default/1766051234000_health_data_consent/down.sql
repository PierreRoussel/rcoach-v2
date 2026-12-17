DROP FUNCTION IF EXISTS public.record_health_data_consent(boolean);

ALTER TABLE public.profiles
  DROP COLUMN IF EXISTS health_data_consent_at;
