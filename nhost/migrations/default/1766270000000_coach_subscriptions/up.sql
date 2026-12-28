-- Abonnement Coach Pro (Stripe, web). Additif : table séparée de `subscriptions`, qui
-- porte le Premium athlète (une ligne par utilisateur) et reste inchangée. Un coach peut
-- donc avoir Premium et Coach Pro. Écriture réservée aux functions (rôle admin).
CREATE TABLE IF NOT EXISTS public.coach_subscriptions (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  status text NOT NULL
    CHECK (status IN ('active', 'trialing', 'past_due', 'canceled')),
  billing_period text CHECK (billing_period IN ('monthly', 'annual')),
  current_period_end timestamptz,
  stripe_subscription_id text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
