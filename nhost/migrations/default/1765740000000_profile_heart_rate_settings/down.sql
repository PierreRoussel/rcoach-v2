ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_max_heart_rate_override_range;
ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_birth_year_range;
ALTER TABLE public.profiles DROP COLUMN IF EXISTS max_heart_rate_override;
ALTER TABLE public.profiles DROP COLUMN IF EXISTS birth_year;
