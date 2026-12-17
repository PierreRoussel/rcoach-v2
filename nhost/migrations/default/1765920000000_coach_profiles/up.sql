-- Onboarding coach (web) : profil pro du coach, 1–1 avec profiles.
-- Le propriétaire lit / écrit sa ligne (permissions Hasura `user`). Un athlète lié
-- ne lit que display_name_pro / business_name, via la fonction coach-invite-respond
-- (action `coaches`, requête admin) — pas de select GraphQL direct.
CREATE TABLE IF NOT EXISTS public.coach_profiles (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  display_name_pro text,
  business_name text,
  specialties text[] NOT NULL DEFAULT '{}',
  specialty_other text,
  coach_type text,
  delivery_modes text[] NOT NULL DEFAULT '{}',
  monthly_clients_range text,
  current_tools text[] NOT NULL DEFAULT '{}',
  acquisition_channel text,
  acquisition_other text,
  onboarding_completed_at timestamptz,
  onboarding_skipped_steps text[] NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT coach_profiles_display_name_pro_length
    CHECK (display_name_pro IS NULL OR char_length(display_name_pro) BETWEEN 1 AND 80),
  CONSTRAINT coach_profiles_business_name_length
    CHECK (business_name IS NULL OR char_length(business_name) <= 80),
  CONSTRAINT coach_profiles_specialty_other_length
    CHECK (specialty_other IS NULL OR char_length(specialty_other) <= 80),
  CONSTRAINT coach_profiles_acquisition_other_length
    CHECK (acquisition_other IS NULL OR char_length(acquisition_other) <= 80),
  CONSTRAINT coach_profiles_specialties_valid CHECK (
    cardinality(specialties) <= 3
    AND specialties <@ ARRAY['prep','force','recompo','running','hiit','sante','reath','club','autre']::text[]
  ),
  CONSTRAINT coach_profiles_coach_type_valid CHECK (
    coach_type IS NULL OR coach_type IN ('indep','salle','prep','sante','lance')
  ),
  CONSTRAINT coach_profiles_delivery_modes_valid CHECK (
    delivery_modes <@ ARRAY['presentiel','distance']::text[]
  ),
  CONSTRAINT coach_profiles_monthly_clients_valid CHECK (
    monthly_clients_range IS NULL OR monthly_clients_range IN ('0','1-5','6-15','16-40','40+')
  ),
  CONSTRAINT coach_profiles_current_tools_valid CHECK (
    current_tools <@ ARRAY['excel','whatsapp','app','papier','rien']::text[]
    AND NOT ('rien' = ANY(current_tools) AND cardinality(current_tools) > 1)
  ),
  CONSTRAINT coach_profiles_acquisition_channel_valid CHECK (
    acquisition_channel IS NULL OR acquisition_channel IN
      ('bao','client','instagram','tiktok','youtube','google','blog','salon','autre')
  ),
  CONSTRAINT coach_profiles_skipped_steps_valid CHECK (
    onboarding_skipped_steps <@ ARRAY['profil','activite','source']::text[]
  )
);

COMMENT ON TABLE public.coach_profiles IS
  'Profil pro coach (onboarding web). delivery_modes : presentiel / distance (les deux = hybride).';

CREATE OR REPLACE FUNCTION public.coach_profiles_touch_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS coach_profiles_touch_updated_at ON public.coach_profiles;
CREATE TRIGGER coach_profiles_touch_updated_at
  BEFORE UPDATE ON public.coach_profiles
  FOR EACH ROW EXECUTE FUNCTION public.coach_profiles_touch_updated_at();
