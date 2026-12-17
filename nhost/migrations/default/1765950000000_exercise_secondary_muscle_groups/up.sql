-- Muscles secondaires d'un exercice (mêmes valeurs que muscle_group).
-- Pondération appliquée côté app : src/lib/stats/muscle-weights.ts (principal 2, secondaire 1).
ALTER TABLE public.exercises
  ADD COLUMN IF NOT EXISTS secondary_muscle_groups TEXT[] NOT NULL DEFAULT '{}';

-- Backfill heuristique sur le nom anglais pour le catalogue existant (aucune donnée
-- secondaire n'était stockée jusqu'ici). Ne touche que les lignes encore vides ;
-- le principal est retiré du résultat.
WITH rules(pattern, groups) AS (
  VALUES
    -- Poussées pectoraux
    ('(bench press|chest press|floor press|push[ -]?up|^dip$|chest dip)', ARRAY['triceps', 'shoulders']),
    ('(chest fly|pec deck|cable fly|crossover)', ARRAY['shoulders']),
    -- Triceps polyarticulaires
    ('(close grip bench|triceps dip|bench dip)', ARRAY['chest', 'shoulders']),
    -- Poussées verticales
    ('(overhead press|military press|shoulder press|arnold press|push press)', ARRAY['triceps']),
    -- Tirages
    ('(row|pulldown|pull[ -]?up|chin[ -]?up)', ARRAY['biceps']),
    ('(face pull|reverse fly|rear delt)', ARRAY['back']),
    ('(high pull|upright row)', ARRAY['shoulders']),
    ('pullover', ARRAY['chest']),
    -- Chaîne postérieure
    ('(romanian deadlift|stiff[ -]leg|sumo deadlift|good morning)', ARRAY['back', 'glutes']),
    ('deadlift', ARRAY['legs', 'glutes']),
    ('(back extension|hyperextension)', ARRAY['glutes', 'legs']),
    -- Jambes
    ('(squat|leg press|lunge|step[ -]?up)', ARRAY['glutes']),
    ('front squat', ARRAY['abs']),
    ('(hip thrust|glute bridge)', ARRAY['glutes', 'legs']),
    ('leg curl', ARRAY['glutes']),
    -- Gainage via membres inférieurs
    ('(leg raise|knee raise)', ARRAY['abs'])
),
computed AS (
  SELECT
    e.id,
    ARRAY(
      SELECT DISTINCT g
      FROM rules r, unnest(r.groups) AS g
      WHERE lower(e.name) ~ r.pattern
        AND g IS DISTINCT FROM e.muscle_group
    ) AS groups
  FROM public.exercises e
  WHERE e.secondary_muscle_groups = '{}'
    AND e.muscle_group IS NOT NULL
    AND e.muscle_group NOT IN ('full_body', 'cardio')
)
UPDATE public.exercises e
SET secondary_muscle_groups = c.groups
FROM computed c
WHERE e.id = c.id
  AND cardinality(c.groups) > 0;
