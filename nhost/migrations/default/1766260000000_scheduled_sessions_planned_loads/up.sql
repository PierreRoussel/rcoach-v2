-- Charges prévues par date d'une séance planifiée : { "2027-01-08": { version, templateId, exercises } }.
-- Additif : les anciennes apps n'envoient ni ne lisent la colonne (valeur par défaut {}).
ALTER TABLE public.scheduled_sessions
  ADD COLUMN IF NOT EXISTS planned_loads JSONB NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE public.scheduled_sessions
  DROP CONSTRAINT IF EXISTS scheduled_sessions_planned_loads_object;
ALTER TABLE public.scheduled_sessions
  ADD CONSTRAINT scheduled_sessions_planned_loads_object
  CHECK (jsonb_typeof(planned_loads) = 'object');
