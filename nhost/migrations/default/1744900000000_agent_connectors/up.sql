-- Agent connectors: OAuth clients, PATs, audit, idempotency (user-scoped via Hasura)

CREATE TABLE public.agent_oauth_clients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  redirect_uris text[] NOT NULL DEFAULT '{}',
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.agent_access_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  client_id uuid REFERENCES public.agent_oauth_clients (id) ON DELETE SET NULL,
  label text NOT NULL DEFAULT 'PAT',
  scopes text[] NOT NULL DEFAULT '{}',
  token_hash text NOT NULL UNIQUE,
  token_prefix text NOT NULL,
  expires_at timestamptz,
  revoked_at timestamptz,
  last_used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX agent_access_tokens_user_id_idx ON public.agent_access_tokens (user_id);
CREATE INDEX agent_access_tokens_token_hash_idx ON public.agent_access_tokens (token_hash);

CREATE TABLE public.agent_refresh_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  client_id uuid NOT NULL REFERENCES public.agent_oauth_clients (id) ON DELETE CASCADE,
  access_token_id uuid NOT NULL REFERENCES public.agent_access_tokens (id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX agent_refresh_tokens_user_id_idx ON public.agent_refresh_tokens (user_id);

CREATE TABLE public.agent_audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  access_token_id uuid REFERENCES public.agent_access_tokens (id) ON DELETE SET NULL,
  tool text NOT NULL,
  scopes_used text[] NOT NULL DEFAULT '{}',
  request_id text,
  status text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX agent_audit_logs_user_id_created_at_idx
  ON public.agent_audit_logs (user_id, created_at DESC);

CREATE TABLE public.agent_idempotency_keys (
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  client_request_id text NOT NULL,
  tool text NOT NULL,
  response_json jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, client_request_id)
);

INSERT INTO public.agent_oauth_clients (slug, name, redirect_uris)
VALUES
  ('claude', 'Claude', ARRAY[]::text[]),
  ('chatgpt', 'ChatGPT', ARRAY[]::text[]),
  ('gemini', 'Gemini', ARRAY[]::text[])
ON CONFLICT (slug) DO NOTHING;
