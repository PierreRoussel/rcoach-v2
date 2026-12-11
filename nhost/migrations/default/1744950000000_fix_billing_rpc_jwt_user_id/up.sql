-- start_my_premium_trial / cancel_my_subscription still read only
-- request.jwt.claims->>'x-hasura-user-id'. On Nhost the session lives in
-- hasura.user (passed as $1 by Hasura), so uid was NULL → P0001 Not authenticated.
-- Align with reconcile_my_subscription / ensure_user_profile (request_hasura_user_id).

CREATE OR REPLACE FUNCTION public.start_my_premium_trial(p_billing_period TEXT)
RETURNS public.subscriptions
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid uuid;
  existing public.subscriptions;
  trial_end timestamptz;
  result public.subscriptions;
BEGIN
  uid := public.request_hasura_user_id();

  IF uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  IF p_billing_period IS NULL OR p_billing_period NOT IN ('monthly', 'annual') THEN
    RAISE EXCEPTION 'invalid_billing_period';
  END IF;

  SELECT * INTO existing
  FROM public.subscriptions
  WHERE user_id = uid
  LIMIT 1;

  IF existing.id IS NOT NULL THEN
    IF public.subscription_is_premium_active(existing.tier, existing.status, existing.current_period_end) THEN
      RAISE EXCEPTION 'premium_already_active';
    END IF;

    IF existing.trial_consumed_at IS NOT NULL THEN
      RAISE EXCEPTION 'trial_already_consumed'
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;

  trial_end := now() + interval '7 days';

  INSERT INTO public.subscriptions (
    user_id,
    tier,
    status,
    billing_period,
    current_period_end,
    provider,
    provider_ref,
    trial_consumed_at
  )
  VALUES (
    uid,
    'premium',
    'trialing',
    p_billing_period,
    trial_end,
    'none',
    NULL,
    now()
  )
  ON CONFLICT (user_id) DO UPDATE
  SET
    tier = 'premium',
    status = 'trialing',
    billing_period = EXCLUDED.billing_period,
    current_period_end = EXCLUDED.current_period_end,
    provider = 'none',
    provider_ref = NULL,
    trial_consumed_at = COALESCE(public.subscriptions.trial_consumed_at, now()),
    updated_at = now();

  SELECT * INTO result
  FROM public.subscriptions
  WHERE user_id = uid
  LIMIT 1;

  RETURN result;
END;
$$;

CREATE OR REPLACE FUNCTION public.cancel_my_subscription()
RETURNS public.subscriptions
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid uuid;
  existing public.subscriptions;
  result public.subscriptions;
BEGIN
  uid := public.request_hasura_user_id();

  IF uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT * INTO existing
  FROM public.subscriptions
  WHERE user_id = uid
  LIMIT 1;

  IF existing.id IS NULL THEN
    RAISE EXCEPTION 'subscription_not_found';
  END IF;

  IF existing.provider IN ('play', 'stripe') AND existing.status IN ('active', 'past_due', 'trialing') THEN
    RAISE EXCEPTION 'managed_by_billing_provider';
  END IF;

  UPDATE public.subscriptions
  SET
    tier = 'free',
    status = 'canceled',
    billing_period = NULL,
    current_period_end = NULL,
    provider = 'none',
    provider_ref = NULL,
    updated_at = now()
  WHERE user_id = uid;

  SELECT * INTO result
  FROM public.subscriptions
  WHERE user_id = uid
  LIMIT 1;

  RETURN result;
END;
$$;
