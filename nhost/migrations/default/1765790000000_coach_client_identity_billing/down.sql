DROP TABLE IF EXISTS public.coach_client_charges;
DROP FUNCTION IF EXISTS public.coach_client_charges_guard();
ALTER TABLE public.coach_clients
  DROP CONSTRAINT IF EXISTS coach_clients_first_name_len,
  DROP CONSTRAINT IF EXISTS coach_clients_last_name_len,
  DROP CONSTRAINT IF EXISTS coach_clients_phone_fmt,
  DROP CONSTRAINT IF EXISTS coach_clients_contact_email_fmt,
  DROP CONSTRAINT IF EXISTS coach_clients_birth_date_range,
  DROP COLUMN IF EXISTS contact_email,
  DROP COLUMN IF EXISTS phone,
  DROP COLUMN IF EXISTS birth_date,
  DROP COLUMN IF EXISTS last_name,
  DROP COLUMN IF EXISTS first_name;
