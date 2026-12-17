-- P1-12 : email au coach quand un client accepte ou quitte (event trigger
-- Hasura → fonction coach-event-notify). Les séances faites restent en badge
-- in-app (trop fréquentes pour un email). Push : pas d'infra FCM (voir
-- src/lib/notifications/push-infra.ts).

-- Idempotence : l'event trigger peut rejouer ; un email par événement.
ALTER TABLE public.coach_events
  ADD COLUMN IF NOT EXISTS emailed_at timestamptz;

-- Préférence du coach (pas de ligne = emails activés).
CREATE TABLE IF NOT EXISTS public.coach_notification_settings (
  coach_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  email_enabled boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now()
);
