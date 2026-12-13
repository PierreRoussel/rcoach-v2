CREATE OR REPLACE FUNCTION public.guard_subscription_user_update()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF current_setting('rcoach.billing_sync', true) = '1' THEN
    RETURN NEW;
  END IF;

  IF NEW.provider IN ('play', 'stripe')
    AND (TG_OP = 'INSERT' OR OLD.provider IS DISTINCT FROM NEW.provider) THEN
    RAISE EXCEPTION 'billing_provider_readonly'
      USING ERRCODE = 'check_violation';
  END IF;

  IF NEW.tier = 'premium'
    AND NEW.status IN ('active', 'past_due')
    AND COALESCE(NEW.provider, 'none') = 'none'
    AND (
      TG_OP = 'INSERT'
      OR OLD.tier IS DISTINCT FROM NEW.tier
      OR OLD.status IS DISTINCT FROM NEW.status
      OR OLD.provider IS DISTINCT FROM NEW.provider
    ) THEN
    RAISE EXCEPTION 'billing_required'
      USING ERRCODE = 'check_violation';
  END IF;

  RETURN NEW;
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

-- Cannot restore CHECK while rows with provider = 'apple' exist.
UPDATE public.subscriptions
SET provider = 'none'
WHERE provider = 'apple';

ALTER TABLE public.subscriptions
  DROP CONSTRAINT IF EXISTS subscriptions_provider_check;

ALTER TABLE public.subscriptions
  ADD CONSTRAINT subscriptions_provider_check
  CHECK (provider IN ('none', 'play', 'stripe', 'revenuecat'));
