-- FC max pour les zones cardio du récap : année de naissance (220 − âge)
-- et saisie manuelle optionnelle (prioritaire). Colonnes nullables.
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS birth_year integer NULL;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS max_heart_rate_override integer NULL;

ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_birth_year_range;
ALTER TABLE public.profiles ADD CONSTRAINT profiles_birth_year_range
  CHECK (birth_year IS NULL OR birth_year BETWEEN 1900 AND 2100);

ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_max_heart_rate_override_range;
ALTER TABLE public.profiles ADD CONSTRAINT profiles_max_heart_rate_override_range
  CHECK (max_heart_rate_override IS NULL OR max_heart_rate_override BETWEEN 100 AND 240);
