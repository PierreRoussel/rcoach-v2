-- Index sur les clés étrangères utiles : filtres fréquents, permissions Hasura et
-- suppressions (Postgres n'indexe pas le côté enfant d'une clé étrangère).
-- Additif, rejouable. Sans CONCURRENTLY : une migration s'exécute dans une transaction.
-- Volontairement non indexées : clés de tables minuscules ou jamais filtrées (relectures
-- admin, journaux du connecteur, feedback de résiliation, support…).

-- Contenu des séances : jointures et permissions (amis, coach), suppression d'une séance.
CREATE INDEX IF NOT EXISTS workout_exercises_workout_sort_idx
  ON public.workout_exercises (workout_id, sort_order);
CREATE INDEX IF NOT EXISTS workout_exercises_exercise_idx
  ON public.workout_exercises (exercise_id);

-- Permission de lecture des exercices (« présent dans mes modèles »), suppression d'un exercice.
CREATE INDEX IF NOT EXISTS workout_template_exercises_exercise_idx
  ON public.workout_template_exercises (exercise_id);
CREATE INDEX IF NOT EXISTS exercises_created_by_idx
  ON public.exercises (created_by)
  WHERE created_by IS NOT NULL;

-- Relation coach vue depuis l'athlète : dans presque toutes les permissions. L'index unique
-- existant commence par coach_id.
CREATE INDEX IF NOT EXISTS coach_clients_athlete_idx
  ON public.coach_clients (athlete_id, status)
  WHERE athlete_id IS NOT NULL;

-- Programmes coach : listes par coach ou athlète, contenu, cascades.
CREATE INDEX IF NOT EXISTS programs_coach_idx
  ON public.programs (coach_id);
CREATE INDEX IF NOT EXISTS programs_athlete_idx
  ON public.programs (athlete_id)
  WHERE athlete_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS program_days_program_idx
  ON public.program_days (program_id, sort_order);
CREATE INDEX IF NOT EXISTS program_exercises_program_day_idx
  ON public.program_exercises (program_day_id, sort_order);
CREATE INDEX IF NOT EXISTS workouts_program_day_idx
  ON public.workouts (program_day_id)
  WHERE program_day_id IS NOT NULL;

-- Suppression d'un modèle de séance (chaque table liée est contrôlée) et recherche des
-- programmes qui l'utilisent.
CREATE INDEX IF NOT EXISTS workouts_workout_template_idx
  ON public.workouts (workout_template_id)
  WHERE workout_template_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS program_sessions_workout_template_idx
  ON public.program_sessions (workout_template_id);
CREATE INDEX IF NOT EXISTS scheduled_sessions_workout_template_idx
  ON public.scheduled_sessions (workout_template_id)
  WHERE workout_template_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS scheduled_sessions_workout_template_b_idx
  ON public.scheduled_sessions (workout_template_id_b)
  WHERE workout_template_id_b IS NOT NULL;
CREATE INDEX IF NOT EXISTS coach_prescriptions_workout_template_idx
  ON public.coach_prescriptions (workout_template_id)
  WHERE workout_template_id IS NOT NULL;

-- Suppression ou fusion d'un aliment.
CREATE INDEX IF NOT EXISTS meal_log_entries_food_idx
  ON public.meal_log_entries (food_id)
  WHERE food_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS food_favorites_food_idx
  ON public.food_favorites (food_id);

-- Encouragements envoyés (écran Social), interrogés par expéditeur.
CREATE INDEX IF NOT EXISTS friend_motivations_sender_idx
  ON public.friend_motivations (sender_id, created_at DESC);
