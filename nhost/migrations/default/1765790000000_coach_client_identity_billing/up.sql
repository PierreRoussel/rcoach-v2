-- Fiche client complète (identité) + suivi facturation du coach.
--
-- Identité : saisie et tenue par le coach sur la relation coach_clients (son
-- propre fichier client). Rien n'est ajouté à profiles : ces données ne sont
-- visibles que du coach de la relation et de l'athlète lui-même (droit
-- d'accès RGPD), et disparaissent avec la relation (suppression = effacement).
--
-- Facturation : registre propre au coach (ce que chaque client doit / a payé).
-- Sans lien avec l'abonnement RCoach (table subscriptions, Stripe / Play).

ALTER TABLE public.coach_clients
  ADD COLUMN IF NOT EXISTS first_name TEXT,
  ADD COLUMN IF NOT EXISTS last_name TEXT,
  ADD COLUMN IF NOT EXISTS birth_date DATE,
  ADD COLUMN IF NOT EXISTS phone TEXT,
  ADD COLUMN IF NOT EXISTS contact_email TEXT;

ALTER TABLE public.coach_clients
  ADD CONSTRAINT coach_clients_first_name_len CHECK (first_name IS NULL OR char_length(first_name) <= 100),
  ADD CONSTRAINT coach_clients_last_name_len CHECK (last_name IS NULL OR char_length(last_name) <= 100),
  ADD CONSTRAINT coach_clients_phone_fmt CHECK (phone IS NULL OR phone ~ '^\+?[0-9 .()-]{6,25}$'),
  ADD CONSTRAINT coach_clients_contact_email_fmt CHECK (
    contact_email IS NULL OR (char_length(contact_email) <= 254 AND contact_email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$')
  ),
  ADD CONSTRAINT coach_clients_birth_date_range CHECK (
    birth_date IS NULL OR birth_date >= DATE '1900-01-01'
  );

CREATE TABLE IF NOT EXISTS public.coach_client_charges (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  coach_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  coach_client_id UUID NOT NULL REFERENCES public.coach_clients(id) ON DELETE CASCADE,
  label TEXT NOT NULL CHECK (char_length(btrim(label)) BETWEEN 1 AND 120),
  kind TEXT NOT NULL DEFAULT 'session'
    CHECK (kind IN ('subscription', 'session', 'pack', 'other')),
  amount_cents INT NOT NULL CHECK (amount_cents >= 0 AND amount_cents <= 100000000),
  currency TEXT NOT NULL DEFAULT 'EUR' CHECK (currency ~ '^[A-Z]{3}$'),
  due_date DATE NOT NULL,
  paid_at DATE,
  payment_method TEXT CHECK (payment_method IS NULL OR char_length(payment_method) <= 40),
  notes TEXT CHECK (notes IS NULL OR char_length(notes) <= 1000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS coach_client_charges_coach_due_idx
  ON public.coach_client_charges (coach_id, due_date);
CREATE INDEX IF NOT EXISTS coach_client_charges_client_idx
  ON public.coach_client_charges (coach_client_id, due_date DESC);

-- La ligne doit appartenir au coach de la relation (défense en profondeur,
-- en plus du check Hasura).
CREATE OR REPLACE FUNCTION public.coach_client_charges_guard()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.coach_clients c
    WHERE c.id = NEW.coach_client_id AND c.coach_id = NEW.coach_id
  ) THEN
    RAISE EXCEPTION 'coach_client_charges: relation coach/client invalide';
  END IF;
  NEW.label := btrim(NEW.label);
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS coach_client_charges_guard_trg ON public.coach_client_charges;
CREATE TRIGGER coach_client_charges_guard_trg
  BEFORE INSERT OR UPDATE ON public.coach_client_charges
  FOR EACH ROW
  EXECUTE FUNCTION public.coach_client_charges_guard();
