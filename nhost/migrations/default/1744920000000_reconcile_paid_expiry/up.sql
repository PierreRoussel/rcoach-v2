-- Expire trial + paid (active/past_due) when current_period_end has passed.
-- Admin indefinite grants (provider=none, current_period_end NULL) are untouched
-- because the UPDATE requires current_period_end IS NOT NULL.

CREATE OR REPLACE FUNCTION public.reconcile_my_subscription()
RETURNS SETOF public.subscriptions
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid uuid;
BEGIN
  uid := (NULLIF(current_setting('request.jwt.claims', true), '')::json ->> 'x-hasura-user-id')::uuid;

  IF uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  UPDATE public.subscriptions AS s
  SET
    tier = 'free',
    status = 'canceled',
    billing_period = NULL,
    current_period_end = NULL,
    provider = 'none',
    provider_ref = NULL,
    updated_at = now()
  WHERE s.user_id = uid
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
