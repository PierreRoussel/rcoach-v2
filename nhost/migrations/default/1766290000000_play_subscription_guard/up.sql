-- Google Play : un purchaseToken n'active qu'un seul compte.
-- Pas d'index UNIQUE : des doublons peuvent déjà exister en prod et feraient échouer la migration.
-- La garde est un verrou consultatif par token, tenu jusqu'à la fin de la transaction.
-- apply_billing_subscription est inchangée (signature et corps).

CREATE INDEX IF NOT EXISTS subscriptions_play_provider_ref_idx
  ON public.subscriptions (provider_ref)
  WHERE provider = 'play';

-- Renvoie la ligne enregistrée, ou AUCUNE ligne si le token (ou celui qu'il remplace,
-- linkedPurchaseToken) est lié à un autre compte. Un compte supprimé libère son token (cascade).
CREATE OR REPLACE FUNCTION public.apply_play_subscription(
  p_user_id uuid,
  p_tier text,
  p_status text,
  p_billing_period text,
  p_current_period_end timestamptz,
  p_purchase_token text,
  p_linked_purchase_token text DEFAULT NULL
) RETURNS SETOF public.subscriptions
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_token text;
  v_own_ref text;
BEGIN
  IF p_user_id IS NULL OR COALESCE(p_purchase_token, '') = '' THEN
    RAISE EXCEPTION 'invalid_play_purchase' USING ERRCODE = 'check_violation';
  END IF;

  -- Ordre fixe : deux appels croisés (ancien / nouveau token) ne s'interbloquent pas.
  FOR v_token IN
    SELECT DISTINCT t
    FROM unnest(ARRAY[p_purchase_token, p_linked_purchase_token]) AS t
    WHERE t IS NOT NULL AND t <> ''
    ORDER BY t
  LOOP
    PERFORM pg_advisory_xact_lock(hashtextextended('play_purchase:' || v_token, 0));
  END LOOP;

  SELECT s.provider_ref INTO v_own_ref
  FROM public.subscriptions AS s
  WHERE s.user_id = p_user_id AND s.provider = 'play';

  -- Un compte qui détient déjà le token le garde (doublons antérieurs à cette garde).
  IF v_own_ref IS DISTINCT FROM p_purchase_token THEN
    IF EXISTS (
      SELECT 1 FROM public.subscriptions AS s
      WHERE s.provider = 'play'
        AND s.provider_ref = p_purchase_token
        AND s.user_id <> p_user_id
    ) THEN
      RETURN;
    END IF;

    IF COALESCE(p_linked_purchase_token, '') <> ''
      AND v_own_ref IS DISTINCT FROM p_linked_purchase_token
      AND EXISTS (
        SELECT 1 FROM public.subscriptions AS s
        WHERE s.provider = 'play'
          AND s.provider_ref = p_linked_purchase_token
          AND s.user_id <> p_user_id
      ) THEN
      RETURN;
    END IF;
  END IF;

  PERFORM public.apply_billing_subscription(
    p_user_id,
    p_tier,
    p_status,
    p_billing_period,
    p_current_period_end,
    'play',
    p_purchase_token
  );

  RETURN QUERY
  SELECT * FROM public.subscriptions AS s WHERE s.user_id = p_user_id;
END;
$$;

REVOKE ALL ON FUNCTION public.apply_play_subscription(uuid, text, text, text, timestamptz, text, text) FROM PUBLIC;
