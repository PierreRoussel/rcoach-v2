-- Coach invitations: one live (non-archived) relation per (coach, normalized email),
-- invitation email tracking, archive timestamp.

ALTER TABLE public.coach_clients
  ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS last_invited_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS invite_count INT NOT NULL DEFAULT 0;

-- Normalize stored emails (the UI already lowercases, older rows may not).
UPDATE public.coach_clients
SET invited_email = lower(btrim(invited_email))
WHERE invited_email IS NOT NULL
  AND invited_email <> lower(btrim(invited_email));

UPDATE public.coach_clients
SET invited_email = NULL
WHERE invited_email = '';

-- Existing duplicates: keep one live row per (coach, email), archive the others.
-- Nothing is deleted. Kept row: active first, then linked to an athlete, then oldest.
WITH ranked AS (
  SELECT
    id,
    row_number() OVER (
      PARTITION BY coach_id, invited_email
      ORDER BY
        (status = 'active') DESC,
        (athlete_id IS NOT NULL) DESC,
        created_at ASC,
        id ASC
    ) AS rn
  FROM public.coach_clients
  WHERE invited_email IS NOT NULL
    AND status <> 'archived'
)
UPDATE public.coach_clients AS c
SET status = 'archived',
    archived_at = COALESCE(c.archived_at, now())
FROM ranked
WHERE ranked.id = c.id
  AND ranked.rn > 1;

UPDATE public.coach_clients
SET archived_at = COALESCE(archived_at, created_at)
WHERE status = 'archived' AND archived_at IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS coach_clients_coach_email_live_uidx
  ON public.coach_clients (coach_id, lower(btrim(invited_email)))
  WHERE invited_email IS NOT NULL AND status <> 'archived';

-- Keep invited_email normalized and archived_at in sync with status.
CREATE OR REPLACE FUNCTION public.coach_clients_normalize()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.invited_email IS NOT NULL THEN
    NEW.invited_email := NULLIF(lower(btrim(NEW.invited_email)), '');
  END IF;

  IF NEW.status = 'archived' AND NEW.archived_at IS NULL THEN
    NEW.archived_at := now();
  ELSIF NEW.status <> 'archived' THEN
    NEW.archived_at := NULL;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS coach_clients_normalize_trg ON public.coach_clients;
CREATE TRIGGER coach_clients_normalize_trg
  BEFORE INSERT OR UPDATE ON public.coach_clients
  FOR EACH ROW
  EXECUTE FUNCTION public.coach_clients_normalize();
