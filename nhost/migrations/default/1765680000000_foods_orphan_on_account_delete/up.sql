-- nutrition-shared-user-foods : la suppression de compte ne doit plus échouer
-- quand un aliment du compte est utilisé par d'autres utilisateurs.
-- - aliments utilisés par d'autres → orphelins (user_id NULL), restent dans le catalogue
-- - aliments utilisés seulement par le compte → supprimés (cascade profiles → foods)

-- 1. Un aliment `user` peut devenir orphelin.
ALTER TABLE public.foods
  DROP CONSTRAINT IF EXISTS foods_source_identity_check;

ALTER TABLE public.foods
  ADD CONSTRAINT foods_source_identity_check CHECK (
    (source = 'user')
    OR (
      source = 'open_food_facts'
      AND user_id IS NULL
    )
    OR (
      source = 'ciqual'
      AND user_id IS NULL
      AND ciqual_code IS NOT NULL
    )
  );

-- 2. FK vérifiée en fin de statement : les journaux du compte et ses aliments
--    partent dans la même cascade sans erreur d'ordre. Une suppression directe
--    d'un aliment encore référencé reste refusée.
ALTER TABLE public.meal_log_entries
  DROP CONSTRAINT IF EXISTS meal_log_entries_food_id_fkey;

ALTER TABLE public.meal_log_entries
  ADD CONSTRAINT meal_log_entries_food_id_fkey
  FOREIGN KEY (food_id) REFERENCES public.foods(id) ON DELETE NO ACTION;

-- 3. Avant suppression d'un profil : orpheliner les aliments utilisés par d'autres.
CREATE OR REPLACE FUNCTION public.orphan_shared_foods_before_profile_delete()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.foods f
  SET user_id = NULL
  WHERE f.user_id = OLD.id
    AND f.source = 'user'
    AND EXISTS (
      SELECT 1
      FROM public.meal_log_entries mle
      WHERE mle.food_id = f.id
        AND mle.user_id <> OLD.id
    );

  RETURN OLD;
END;
$$;

REVOKE ALL ON FUNCTION public.orphan_shared_foods_before_profile_delete() FROM PUBLIC;

DROP TRIGGER IF EXISTS profiles_orphan_shared_foods ON public.profiles;

CREATE TRIGGER profiles_orphan_shared_foods
  BEFORE DELETE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.orphan_shared_foods_before_profile_delete();
