-- Harden reconcile after 174492:
-- 1) Use request_hasura_user_id() (same as other RPCs post-174470).
-- 2) Soft-expire: drop premium entitlement without wiping billing linkage
--    (provider / provider_ref) so Stripe portal + Play restore still work.
-- 3) Never touch trial_consumed_at.
-- Migration is CREATE OR REPLACE only — no row rewrite at deploy time.

CREATE OR REPLACE FUNCTION public.reconcile_my_subscription()
RETURNS SETOF public.subscriptions
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid uuid;
BEGIN
  uid := public.request_hasura_user_id();

  IF uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  UPDATE public.subscriptions AS s
  SET
    tier = 'free',
    status = 'canceled',
    updated_at = now()
  WHERE s.user_id = uid
    AND s.tier = 'premium'
    AND s.status IN ('trialing', 'active', 'past_due')
    AND s.current_period_end IS NOT NULL
    AND s.current_period_end <= now();

  RETURN QUERY
  SELECT *
  FROM public.subscriptions
  WHERE user_id = uid
  LIMIT 1;
END;
$$;
