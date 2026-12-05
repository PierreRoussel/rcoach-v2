-- MCP OAuth authorization codes + public MCP client seed

CREATE TABLE public.agent_oauth_auth_codes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code_hash text NOT NULL UNIQUE,
  client_id uuid NOT NULL REFERENCES public.agent_oauth_clients (id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  scopes text[] NOT NULL DEFAULT '{}',
  redirect_uri text NOT NULL,
  code_challenge text NOT NULL,
  code_challenge_method text NOT NULL DEFAULT 'S256',
  expires_at timestamptz NOT NULL,
  used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX agent_oauth_auth_codes_user_id_idx ON public.agent_oauth_auth_codes (user_id);
CREATE INDEX agent_oauth_auth_codes_code_hash_idx ON public.agent_oauth_auth_codes (code_hash);

INSERT INTO public.agent_oauth_clients (slug, name, redirect_uris, is_active)
VALUES (
  'mcp-public',
  'RCoach MCP (Claude / ChatGPT / Cursor)',
  ARRAY[
    'https://claude.ai/api/mcp/auth_callback',
    'https://claude.com/api/mcp/auth_callback',
    'http://127.0.0.1:*',
    'http://localhost:*',
    'cursor://anysphere.cursor-mcp/oauth/callback',
    'https://chat.openai.com/aip/oauth/callback',
    'https://chatgpt.com/aip/oauth/callback'
  ]::text[],
  true
)
ON CONFLICT (slug) DO UPDATE
SET
  name = EXCLUDED.name,
  redirect_uris = EXCLUDED.redirect_uris,
  is_active = true,
  updated_at = now();
