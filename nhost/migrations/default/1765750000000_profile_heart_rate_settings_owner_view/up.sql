-- Confidentialité : birth_year / max_heart_rate_override ne sont plus exposés via
-- public.profiles (lisible par amis, coach, friend_code). Hasura ne sait pas
-- restreindre des colonnes par ligne pour un même rôle → vue dédiée, filtrée
-- sur le propriétaire dans les metadata. Vue simple = auto-updatable (UPDATE).
CREATE OR REPLACE VIEW public.profile_heart_rate_settings AS
  SELECT id, birth_year, max_heart_rate_override
  FROM public.profiles;
