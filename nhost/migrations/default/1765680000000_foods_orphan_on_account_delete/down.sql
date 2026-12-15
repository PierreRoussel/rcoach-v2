DROP TRIGGER IF EXISTS profiles_orphan_shared_foods ON public.profiles;
DROP FUNCTION IF EXISTS public.orphan_shared_foods_before_profile_delete();

ALTER TABLE public.meal_log_entries
  DROP CONSTRAINT IF EXISTS meal_log_entries_food_id_fkey;

ALTER TABLE public.meal_log_entries
  ADD CONSTRAINT meal_log_entries_food_id_fkey
  FOREIGN KEY (food_id) REFERENCES public.foods(id) ON DELETE RESTRICT;

-- Les orphelins (source user, user_id NULL) violeraient l'ancienne contrainte :
-- ils sont conservés et la contrainte est recréée en NOT VALID.
ALTER TABLE public.foods
  DROP CONSTRAINT IF EXISTS foods_source_identity_check;

ALTER TABLE public.foods
  ADD CONSTRAINT foods_source_identity_check CHECK (
    (
      source = 'user'
      AND user_id IS NOT NULL
    )
    OR (
      source = 'open_food_facts'
      AND user_id IS NULL
    )
    OR (
      source = 'ciqual'
      AND user_id IS NULL
      AND ciqual_code IS NOT NULL
    )
  ) NOT VALID;
