DROP TABLE IF EXISTS public.agent_oauth_auth_codes;
DELETE FROM public.agent_oauth_clients WHERE slug = 'mcp-public';
