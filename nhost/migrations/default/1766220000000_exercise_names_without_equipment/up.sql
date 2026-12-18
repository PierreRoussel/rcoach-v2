-- Noms d'exercices sans jeton d'équipement + fusion des doublons ainsi révélés.
-- Généré par scripts/generate-exercise-name-cleanup.ts (ne pas éditer à la main :
-- corriger OVERRIDES dans le script puis régénérer).
--
-- « Bicep Curl (Dumbbell) » → « Bicep Curl », « Curl biceps avec haltères » → « Curl biceps ».
-- Deux fiches publiques qui désignent alors le même mouvement (« Deadlift » et
-- « Dumbbell Deadlift ») fusionnent : la plus riche (vidéo, consignes, descriptions)
-- est gardée, les lignes de séance / modèle / programme de l'autre la rejoignent en
-- gardant leur équipement, et exercise_merge_map garde la correspondance pour les
-- brouillons hors ligne. Seul le catalogue public est touché (fiches perso intactes).
-- Idempotente : une fois appliquée, plus aucun ancien nom ne correspond.

-- 0. Verrous d'emblée, dans l'ordre du trafic (lignes puis fiches) : pas d'interblocage
--    avec une écriture en cours. Moins d'une seconde de travail ; si une longue requête
--    tient un verrou, on échoue au bout de 5 s plutôt que de bloquer l'app derrière nous.
--    EXCLUSIVE laisse lire séances, modèles et programmes pendant la migration ; seuls
--    le catalogue et la correspondance (ALTER, clé étrangère retirée) sont fermés.
SET LOCAL lock_timeout = '5s';
LOCK TABLE
  public.program_sessions,
  public.workout_exercises,
  public.workout_template_exercises,
  public.program_exercises,
  public.coach_prescription_exercises,
  public.exercise_import_aliases,
  public.exercise_catalog_changes
IN EXCLUSIVE MODE;
LOCK TABLE
  public.exercise_merge_map,
  public.exercises
IN ACCESS EXCLUSIVE MODE;

-- 1. La correspondance doit survivre à la suppression de l'ancienne fiche
--    (l'ON DELETE CASCADE sur old_id effaçait la ligne à peine insérée).
ALTER TABLE public.exercise_merge_map
  DROP CONSTRAINT IF EXISTS exercise_merge_map_old_id_fkey;

-- old_wger_exercise_id : l'import wger ne doit pas recréer une fiche fusionnée.
ALTER TABLE public.exercise_merge_map
  ADD COLUMN IF NOT EXISTS old_equipment text,
  ADD COLUMN IF NOT EXISTS old_tracking_mode text,
  ADD COLUMN IF NOT EXISTS old_wger_exercise_id integer;

-- 2. Plan : ancien nom → nouveau nom, nom FR, équipement et suivi corrigés, fiche qui
--    l'absorbe, suivi à figer dans exercise_merge_map pour les brouillons hors ligne.
DROP TABLE IF EXISTS pg_temp._exercise_name_cleanup;
CREATE TEMP TABLE _exercise_name_cleanup (
  old_name text PRIMARY KEY,
  new_name text NOT NULL,
  new_name_fr text,
  equipment text,
  tracking_mode text,
  merge_into text,
  old_tracking text,
  muscle_group text
);

INSERT INTO _exercise_name_cleanup (old_name, new_name, new_name_fr, equipment, tracking_mode, merge_into, old_tracking, muscle_group) VALUES
  ('1-Arm Half-Kneeling Lat Pulldown (Cable)', '1-Arm Half-Kneeling Lat Pulldown', 'Tirage vertical à un bras, un genou au sol', NULL, NULL, NULL, NULL, NULL),
  ('2 Handed Kettlebell Swing', 'Kettlebell Swing', 'Swings au kettlebell', NULL, NULL, 'Kettlebell Swing', NULL, NULL),
  ('3D lunge warmup (Dumbbell)', '3D lunge warmup', 'Échauffement en fentes 3D', NULL, NULL, NULL, NULL, NULL),
  ('45° lateral raises (Dumbbell)', '45° lateral raises', 'Élévations à 45°', NULL, NULL, NULL, NULL, NULL),
  ('Alternating bicep curls (Dumbbell)', 'Alternating Biceps Curls', 'Curls biceps alternés', NULL, NULL, 'Alternating Biceps Curls With Dumbbell', NULL, NULL),
  ('Alternating Biceps Curls With Dumbbell', 'Alternating Biceps Curls', 'Curls biceps alternés', NULL, NULL, NULL, NULL, NULL),
  ('Alternating dumbbell hammer curl', 'Alternating hammer curl', 'Curl marteau alterné', NULL, NULL, NULL, NULL, NULL),
  ('Alternating High Cable Row', 'Alternating High Row', 'Tirage à la poulie haute en alternance', NULL, NULL, NULL, NULL, NULL),
  ('Alternative DB Gorilla rows (Dumbbell)', 'Alternative Gorilla rows', 'Variante de rowing gorille', NULL, NULL, NULL, NULL, NULL),
  ('Arnold Press (Dumbbell)', 'Arnold Press', 'Développé Arnold', NULL, NULL, NULL, NULL, NULL),
  ('Arnold Shoulder Press (Dumbbell)', 'Arnold Press', 'Développé Arnold', NULL, NULL, 'Arnold Press (Dumbbell)', NULL, NULL),
  ('Assisted Pull-Up (Band)', 'Assisted Pull-Up', 'Traction assistée', NULL, NULL, NULL, NULL, NULL),
  ('Axe Hold (Dumbbell)', 'Axe Hold', 'Maintien bras tendus', NULL, NULL, NULL, NULL, NULL),
  ('Back Extension', 'Back Extension', 'Extension lombaire', NULL, NULL, NULL, NULL, NULL),
  ('Back extensión', 'Back Extension', 'Extension lombaire', NULL, NULL, 'Back Extension', NULL, NULL),
  ('Banded Ankle Mobility', 'Banded Ankle Mobility', 'Mobilité de cheville', NULL, NULL, NULL, NULL, NULL),
  ('Banded Clamshell (Band)', 'Banded Clamshell', 'Coquille à l''élastique', NULL, NULL, NULL, NULL, NULL),
  ('Banded Scapular Retraction (Band)', 'Banded Scapular Retraction', 'Rétraction scapulaire', NULL, NULL, NULL, NULL, NULL),
  ('Banded Shoulder Drills (Band)', 'Banded Shoulder Drills', 'Exercices d''épaules', NULL, NULL, NULL, NULL, NULL),
  ('Barbell Ab Rollout', 'Ab wheel', 'Roue abdominale', NULL, NULL, 'Ab wheel', 'weighted', NULL),
  ('Barbell Clean and press (Dumbbell)', 'Clean and Press', 'Épaulé-développé', NULL, NULL, 'Clean and Press (Barbell)', NULL, NULL),
  ('Barbell Full Squat', 'Full Squat', 'Squat complet', NULL, NULL, NULL, NULL, NULL),
  ('Barbell Hack Squats', 'Barbell Hack Squat', 'Hack squat à la barre', NULL, NULL, NULL, NULL, NULL),
  ('Barbell Hip Thrust', 'Hip Thrust', 'Hip thrust', NULL, NULL, NULL, NULL, NULL),
  ('Barbell Lunges Standing', 'Lunges Standing', 'Fentes debout', NULL, NULL, NULL, NULL, NULL),
  ('Barbell Lunges Walking', 'Walking Lunges', 'Fentes marchées', NULL, NULL, 'Dumbbell Lunges Walking', NULL, NULL),
  ('Barbell Reverse Wrist Curl', 'Reverse Wrist Curl', 'Curl inversé des poignets', NULL, NULL, NULL, NULL, NULL),
  ('Barbell Romanian Deadlift (RDL)', 'Romanian Deadlift', 'Soulevé de terre roumain', NULL, NULL, NULL, NULL, NULL),
  ('Barbell Row (Overhand)', 'Row (Overhand)', 'Rowing en pronation', NULL, NULL, NULL, NULL, NULL),
  ('Barbell Row (Underhand)', 'Row (Underhand)', 'Rowing en supination', NULL, NULL, NULL, NULL, NULL),
  ('Barbell Silverback Shrug', 'Silverback Shrug', 'Haussement d''épaules Silverback', NULL, NULL, NULL, NULL, NULL),
  ('Barbell Step Back Lunge', 'Reverse Lunge', 'Fente arrière', 'bodyweight', NULL, NULL, NULL, NULL),
  ('Barbell Triceps Extension', 'Triceps Extension', 'Extension des triceps', NULL, NULL, 'Dumbbell Triceps Extension', NULL, NULL),
  ('Barbell Wrist Curl', 'Wrist Curl', 'Curl des poignets', NULL, NULL, 'Wrist curl, dumbbells (Dumbbell)', NULL, NULL),
  ('Bear crawl pull through (Dumbbell)', 'Bear crawl pull through', 'Bear crawl avec tirage croisé', NULL, NULL, NULL, NULL, NULL),
  ('Behind the Back Cable Lateral Raise', 'Behind the Back Lateral Raise', 'Élévation latérale derrière le dos', NULL, NULL, NULL, NULL, NULL),
  ('Bench Press (Barbell)', 'Bench Press', 'Développé couché', NULL, NULL, NULL, NULL, NULL),
  ('Bench Press Narrow Grip (Barbell)', 'Close-Grip Bench Press', 'Développé couché prise serrée', NULL, NULL, NULL, NULL, NULL),
  ('Benchpress Dumbbells (Dumbbell)', 'Bench Press', 'Développé couché', NULL, NULL, 'Bench Press (Barbell)', NULL, NULL),
  ('Bent High Pulls (Dumbbell)', 'Bent High Pulls', 'Tirages hauts buste penché', NULL, NULL, NULL, NULL, NULL),
  ('Bent over Cable Flye', 'Bent over Flye', 'Écarté buste penché', NULL, NULL, NULL, NULL, NULL),
  ('Bent Over Dumbbell Rows', 'Bent Over Row', 'Rowing buste penché', NULL, NULL, 'Bent Over Row', NULL, NULL),
  ('Bent Over Row', 'Bent Over Row', 'Rowing buste penché', NULL, NULL, NULL, NULL, NULL),
  ('Bent Over Rowing (Barbell)', 'Bent Over Row', 'Rowing buste penché', NULL, NULL, 'Bent Over Row', NULL, NULL),
  ('Bent Over Rowing Reverse (Barbell)', 'Bent Over Rowing Reverse', 'Rowing penché en supination', NULL, NULL, NULL, NULL, NULL),
  ('Bicep Curl (Dumbbell)', 'Bicep Curl', 'Curl biceps', NULL, NULL, NULL, NULL, NULL),
  ('Biceps Curl Machine', 'Bicep Curl', 'Curl biceps', NULL, NULL, 'Bicep Curl (Dumbbell)', NULL, NULL),
  ('Biceps Curl With Cable', 'Bicep Curl', 'Curl biceps', NULL, NULL, 'Bicep Curl (Dumbbell)', NULL, NULL),
  ('Biceps Curls With Dumbbell', 'Bicep Curl', 'Curl biceps', NULL, NULL, 'Bicep Curl (Dumbbell)', NULL, NULL),
  ('Biceps Curls With SZ-bar', 'Bicep Curl', 'Curl biceps', NULL, NULL, 'Bicep Curl (Dumbbell)', NULL, NULL),
  ('Bizeps Curls Trifecta (Dumbbell)', 'Bizeps Curls Trifecta', 'Curl biceps trifecta', NULL, NULL, NULL, NULL, NULL),
  ('Blaze (Dumbbell)', 'Blaze', 'Blaze', NULL, NULL, NULL, NULL, NULL),
  ('Bodyweight lunge HD', 'Lunge HD', 'Fente HD', NULL, NULL, NULL, NULL, NULL),
  ('Bodyweight Squat HD', 'Squat HD', 'Squat HD', NULL, NULL, NULL, NULL, NULL),
  ('Box Jump', 'Box Jump', 'Box jump', NULL, NULL, NULL, NULL, NULL),
  ('box jumps', 'Box Jump', 'Box jump', NULL, NULL, 'Box Jump', 'cardio', NULL),
  ('Bulgarian Split Squat (Dumbbell)', 'Bulgarian Split Squat', 'Squat bulgare', NULL, NULL, 'Bulgarian Squat with Dumbbells (Dumbbell)', NULL, NULL),
  ('Bulgarian Squat with Dumbbells (Dumbbell)', 'Bulgarian Split Squat', 'Squat bulgare', NULL, NULL, NULL, NULL, 'legs'),
  ('Butterfly', 'Butterfly', 'Butterfly', 'machine', NULL, NULL, NULL, NULL),
  ('Cable Concentration Curl', 'Concentration Curl', 'Curl concentré', NULL, NULL, 'Concentration Curl', NULL, NULL),
  ('Cable Cross-over', 'Cable Cross-over', 'Écarté à la poulie vis-à-vis', NULL, NULL, NULL, NULL, NULL),
  ('Cable Curls', 'Bicep Curl', 'Curl biceps', 'cable', NULL, 'Bicep Curl (Dumbbell)', 'bodyweight', NULL),
  ('Cable External Rotation', 'Shoulder External Rotation', 'Rotation externe de l''épaule', NULL, NULL, 'Shoulder External Rotation with Dumbbell', NULL, NULL),
  ('Cable Fly', 'Chest Fly', 'Écarté', NULL, NULL, 'Chest Fly (Dumbbell)', NULL, NULL),
  ('Cable Fly Lower Chest', 'Fly Lower Chest', 'Écarté pour le bas des pectoraux', NULL, NULL, NULL, NULL, NULL),
  ('Cable Fly Middle Chest', 'Fly Middle Chest', 'Écarté pour le milieu des pectoraux', NULL, NULL, NULL, NULL, NULL),
  ('Cable Fly Upper Chest', 'Fly Upper Chest', 'Écarté pour le haut des pectoraux', NULL, NULL, NULL, NULL, NULL),
  ('Cable Front Raise with a small bar', 'Front Raise with a small bar', 'Élévation frontale avec barre courte', NULL, NULL, NULL, NULL, NULL),
  ('Cable glute extension', 'Glute extension', 'Extension des fessiers', NULL, NULL, NULL, NULL, NULL),
  ('Cable Lateral Raise', 'Lateral Raise', 'Élévations latérales', NULL, NULL, 'Lateral Raise (Dumbbell)', NULL, NULL),
  ('Cable Lateral Raises (Single Arm)', 'Single-Arm Lateral Raise', 'Élévation latérale unilatérale', NULL, NULL, NULL, NULL, NULL),
  ('Cable Press Around', 'Press Around', 'Press around', NULL, NULL, NULL, NULL, NULL),
  ('Cable pull through', 'Pull through', 'Tirage entre les jambes', NULL, NULL, NULL, NULL, NULL),
  ('Cable Rear-Delt Fly (single arm)', 'Single-Arm Rear-Delt Fly', 'Oiseau unilatéral', NULL, NULL, NULL, NULL, NULL),
  ('Cable Shrug-In', 'Shrug-In', 'Shrug-in', NULL, NULL, NULL, NULL, NULL),
  ('Cable Tri Extension - Internal Rotation', 'Tri Extension - Internal Rotation', 'Extension des triceps - rotation interne', NULL, NULL, NULL, NULL, NULL),
  ('Cable Tricep Kickback', 'Tricep Kickback', 'Kickback triceps', NULL, NULL, 'Tricep Dumbbell Kickback', NULL, NULL),
  ('Cable Triceps Press', 'Triceps Press', 'Poussée des triceps', NULL, NULL, NULL, NULL, NULL),
  ('Calf Raise (Machine)', 'Calf Raise', 'Extension des mollets', NULL, NULL, 'Standing Calf Raises', NULL, NULL),
  ('Chest Fly (Dumbbell)', 'Chest Fly', 'Écarté', NULL, NULL, NULL, NULL, NULL),
  ('Chest Press', 'Chest Press', 'Développé poitrine', NULL, NULL, 'Machine Chest Press', NULL, NULL),
  ('Chest-Supported Rear Delt Raise (Dumbbell)', 'Chest-Supported Rear Delt Raise', 'Élévation des deltoïdes postérieurs avec appui sur la poitrine', NULL, NULL, NULL, NULL, NULL),
  ('Clean (Barbell)', 'Clean', 'Épaulé', NULL, NULL, NULL, NULL, NULL),
  ('Clean and Jerk OL (Barbell)', 'Clean and Jerk OL', 'Épaulé-jeté — haltérophilie', NULL, NULL, NULL, NULL, NULL),
  ('Clean and Press (Barbell)', 'Clean and Press', 'Épaulé-développé', NULL, NULL, NULL, NULL, NULL),
  ('Close Grip Bench Press (Barbell)', 'Close-Grip Bench Press', 'Développé couché prise serrée', NULL, NULL, 'Bench Press Narrow Grip (Barbell)', NULL, NULL),
  ('Close-grip Lat Pull Down', 'Close-Grip Lat Pulldown', 'Tirage vertical prise serrée', NULL, NULL, 'Close-grip lat pulldown (Cable)', NULL, NULL),
  ('Close-grip lat pulldown (Cable)', 'Close-Grip Lat Pulldown', 'Tirage vertical prise serrée', NULL, NULL, NULL, NULL, NULL),
  ('Close-grip supinated lat pulldown (Cable)', 'Close-grip supinated lat pulldown', 'Tirage vertical en prise serrée et supination', NULL, NULL, NULL, NULL, NULL),
  ('Concentration Curl', 'Concentration Curl', 'Curl concentré', 'dumbbell', NULL, NULL, NULL, NULL),
  ('Cross-Bench Dumbbell Pullovers', 'Cross-Bench Pullovers', 'Pullover en travers du banc', NULL, NULL, NULL, NULL, NULL),
  ('Cross-Body Cable Y-Raise', 'Cross-Body Y-Raise', 'Élévation en Y croisée', NULL, NULL, NULL, NULL, NULL),
  ('Crunches', 'Crunches', 'Crunchs', 'bodyweight', NULL, NULL, NULL, NULL),
  ('Crunches With Cable', 'Cable Crunch', 'Crunch à la poulie', NULL, NULL, 'Cable Crunch', NULL, NULL),
  ('Curl  - With Shoulder Elevated (Dumbbell)', 'Curl - With Shoulder Elevated', 'Curl - épaule surélevée', NULL, NULL, NULL, NULL, NULL),
  ('Curl De Muñeca Con Barra (Barbell)', 'Wrist Curl', 'Curl des poignets', NULL, NULL, 'Wrist curl, dumbbells (Dumbbell)', NULL, NULL),
  ('Curl with kettlebell two hands', 'Bicep Curl', 'Curl biceps', NULL, NULL, 'Bicep Curl (Dumbbell)', NULL, NULL),
  ('DB Cross Body Hammer Curls (Dumbbell)', 'Cross Body Hammer Curls', 'Curl marteau croisé', NULL, NULL, NULL, NULL, NULL),
  ('DB UCV (Dumbbell)', 'Upper Chest Variation', 'Variante haut des pectoraux', NULL, NULL, 'DB Upper Chest Variation (Dumbbell)', NULL, NULL),
  ('DB Underhand bench press (Dumbbell)', 'Underhand bench press', 'Développé couché en supination', NULL, NULL, NULL, NULL, NULL),
  ('DB Upper Chest Variation (Dumbbell)', 'Upper Chest Variation', 'Variante haut des pectoraux', NULL, NULL, NULL, NULL, NULL),
  ('DB Wrist Extension (Dumbbell)', 'Wrist Extension', 'Extension des poignets', NULL, NULL, NULL, NULL, NULL),
  ('Decline Bench Press (Barbell)', 'Decline Bench Press', 'Développé couché décliné', NULL, NULL, NULL, NULL, NULL),
  ('Decline Bench Press Dumbbell', 'Decline Bench Press', 'Développé couché décliné', NULL, NULL, 'Decline Bench Press (Barbell)', NULL, NULL),
  ('Deficit Deadlift (Barbell)', 'Deficit Deadlift', 'Soulevé de terre en déficit', NULL, NULL, NULL, NULL, NULL),
  ('Devil’s Press (Dumbbell)', 'Devil’s Press', 'Devil''s press', NULL, NULL, NULL, NULL, NULL),
  ('Drag Pushdown (Barbell)', 'Drag Pushdown', 'Extension des triceps en tirant la corde vers soi', NULL, NULL, NULL, NULL, NULL),
  ('Drop Curl (Dumbbell)', 'Drop Curl', 'Drop curl', NULL, NULL, NULL, NULL, NULL),
  ('Dumbbell Bench Press', 'Bench Press', 'Développé couché', NULL, NULL, 'Bench Press (Barbell)', NULL, NULL),
  ('Dumbbell Bent Over Face Pull', 'Bent Over Face Pull', 'Face pull buste penché', NULL, NULL, NULL, NULL, NULL),
  ('Dumbbell bicep curl to press', 'Bicep curl to press', 'Curl biceps à développé', NULL, NULL, NULL, NULL, NULL),
  ('Dumbbell Bradford press', 'Bradford press', 'Développé Bradford', NULL, NULL, NULL, NULL, NULL),
  ('Dumbbell Cheat Curl', 'Cheat Curl', 'Curl triché', NULL, NULL, NULL, NULL, NULL),
  ('Dumbbell close grip bench press', 'Close-Grip Bench Press', 'Développé couché prise serrée', NULL, NULL, 'Bench Press Narrow Grip (Barbell)', NULL, NULL),
  ('Dumbbell Concentration Curl', 'Concentration Curl', 'Curl concentré', NULL, NULL, 'Concentration Curl', NULL, NULL),
  ('Dumbbell Crunches', 'Crunches', 'Crunchs', NULL, NULL, 'Crunches', NULL, NULL),
  ('Dumbbell Curl', 'Bicep Curl', 'Curl biceps', NULL, NULL, 'Bicep Curl (Dumbbell)', NULL, NULL),
  ('Dumbbell Deadlift', 'Deadlift', 'Soulevé de terre', NULL, NULL, 'Deadlift', NULL, NULL),
  ('Dumbbell donkey kick', 'Donkey kick', 'Donkey kick', NULL, NULL, NULL, NULL, NULL),
  ('Dumbbell drag curls', 'Drag curls', 'Drag curls', NULL, NULL, NULL, NULL, NULL),
  ('Dumbbell farmer''s carry', 'Farmer''s Carry', 'Marche du fermier', NULL, NULL, NULL, NULL, NULL),
  ('Dumbbell Floor Press', 'Floor Press', 'Floor press', NULL, NULL, 'Floor Press', NULL, NULL),
  ('Dumbbell Frog Press', 'Frog Press', 'Pont fessier grenouille', NULL, NULL, NULL, NULL, NULL),
  ('Dumbbell Front Squat', 'Front Squat', 'Squat avant', NULL, NULL, 'Front Squat (Barbell)', NULL, NULL),
  ('Dumbbell Goblet Squat', 'Goblet Squat', 'Goblet squat', NULL, NULL, 'Kettlebell Goblet Squat', NULL, NULL),
  ('Dumbbell Hang Power Cleans', 'Hang Power Cleans', 'Épaulés-jetés en puissance depuis la suspension', NULL, NULL, NULL, NULL, NULL),
  ('Dumbbell Hex Press', 'Hex Press', 'Hex press', NULL, NULL, NULL, NULL, NULL),
  ('Dumbbell Hip Thrust', 'Hip Thrust', 'Hip thrust', NULL, NULL, 'Barbell Hip Thrust', NULL, NULL),
  ('Dumbbell Incline Curl', 'Incline Curl', 'Curl incliné', NULL, NULL, NULL, NULL, NULL),
  ('Dumbbell Lunges Standing', 'Lunges Standing', 'Fentes debout', NULL, NULL, 'Barbell Lunges Standing', NULL, NULL),
  ('Dumbbell Lunges Walking', 'Walking Lunges', 'Fentes marchées', NULL, NULL, NULL, NULL, NULL),
  ('Dumbbell Pullover', 'Pullover', 'Pullover', NULL, NULL, 'Pullover (Dumbbell)', NULL, NULL),
  ('Dumbbell Push-Up', 'Push Up', 'Pompes', NULL, NULL, 'Push Up', 'weighted', NULL),
  ('Dumbbell rear delt row', 'Rear delt row', 'Rowing pour deltoïdes postérieurs', NULL, NULL, NULL, NULL, NULL),
  ('Dumbbell Rear Lunge', 'Reverse Lunge', 'Fente arrière', NULL, NULL, 'Barbell Step Back Lunge', NULL, NULL),
  ('Dumbbell Romanian Deadlift', 'Romanian Deadlift', 'Soulevé de terre roumain', NULL, NULL, 'Barbell Romanian Deadlift (RDL)', NULL, NULL),
  ('Dumbbell Scaption', 'Scaption', 'Élévation en scaption', NULL, NULL, NULL, NULL, NULL),
  ('Dumbbell Shoulder Rotations', 'Shoulder Rotations', 'Rotations d''épaule', NULL, NULL, NULL, NULL, NULL),
  ('Dumbbell Shrug', 'Shrug', 'Shrug', NULL, NULL, 'Shrug', NULL, NULL),
  ('Dumbbell Side Bend', 'Side Bend', 'Flexion Latérale', NULL, NULL, NULL, NULL, NULL),
  ('Dumbbell Side Squat', 'Side Squat', 'Squat latéral', NULL, NULL, NULL, NULL, NULL),
  ('Dumbbell Single-leg Hip Thrust (Barbell)', 'Single-leg Hip Thrust', 'Hip thrust sur une jambe', NULL, NULL, NULL, NULL, NULL),
  ('dumbbell snatch', 'Snatch', 'Arraché', NULL, NULL, 'Snatch (Barbell)', NULL, NULL),
  ('Dumbbell Split Squat', 'Split Squat', 'Split squat', NULL, NULL, 'Split Squat (Dumbbell)', NULL, NULL),
  ('Dumbbell sumo deadlift', 'Sumo Deadlift', 'Soulevé de terre sumo', NULL, NULL, 'Sumo Deadlift', NULL, NULL),
  ('Dumbbell Thruster', 'Thruster', 'Thruster', NULL, NULL, 'Thruster', NULL, NULL),
  ('Dumbbell Triceps Extension', 'Triceps Extension', 'Extension des triceps', NULL, NULL, NULL, NULL, NULL),
  ('Dumbbell Underhand Dead Row', 'Underhand Dead Row', 'Rowing en prise supination', NULL, NULL, NULL, NULL, NULL),
  ('Dumbbell wide bicep curls', 'Wide bicep curls', 'Curls biceps larges', NULL, NULL, NULL, NULL, NULL),
  ('Dumbbells on Scott Machine', 'Preacher Curl', 'Curl au pupitre', NULL, NULL, 'Preacher Curls (Barbell)', NULL, NULL),
  ('Dumbell Tate Press (Dumbbell)', 'Tate Press', 'Tate press', NULL, NULL, NULL, NULL, NULL),
  ('Dynamic side hold (Kettlebell)', 'Dynamic side hold', 'Maintien latéral dynamique', NULL, NULL, NULL, NULL, NULL),
  ('Elbows Tucked DB Bench Press (Dumbbell)', 'Elbows Tucked Bench Press', 'Développé couché coudes serrés', NULL, NULL, NULL, NULL, NULL),
  ('Elevación lateral polea', 'Single-Arm Lateral Raise', 'Élévation latérale unilatérale', NULL, NULL, 'Cable Lateral Raises (Single Arm)', NULL, NULL),
  ('Exercise Band Dorsiflexion', 'Ankle Dorsiflexion', 'Dorsiflexion', NULL, NULL, NULL, NULL, NULL),
  ('Exercise Band Plantarflexion', 'Ankle Plantarflexion', 'Flexion plantaire', NULL, NULL, NULL, NULL, NULL),
  ('External Rotation Stretch (Barbell)', 'External Rotation Stretch', 'Étirement en rotation externe', NULL, NULL, NULL, NULL, NULL),
  ('EZ Bar Biceps Curl', 'Bicep Curl', 'Curl biceps', NULL, NULL, 'Bicep Curl (Dumbbell)', NULL, NULL),
  ('Face Pull (Cable)', 'Face Pull', 'Face pull', NULL, NULL, NULL, NULL, NULL),
  ('Face pulls with yellow/green band', 'Face Pull', 'Face pull', NULL, NULL, 'Face Pull (Cable)', NULL, NULL),
  ('Facepull', 'Face Pull', 'Face pull', NULL, NULL, 'Face Pull (Cable)', NULL, NULL),
  ('Farmer Walk (Dumbbell)', 'Farmer''s Carry', 'Marche du fermier', NULL, NULL, 'Dumbbell farmer''s carry', NULL, NULL),
  ('Flat Machine Press', 'Chest Press', 'Développé poitrine', NULL, NULL, 'Machine Chest Press', NULL, NULL),
  ('Floor Press', 'Floor Press', 'Floor press', NULL, NULL, NULL, NULL, NULL),
  ('Floor Skull Crusher (Barbell)', 'Floor Skull Crusher', 'Barre au front au sol', NULL, NULL, NULL, NULL, NULL),
  ('Fly With Cable', 'Chest Fly', 'Écarté', NULL, NULL, 'Chest Fly (Dumbbell)', NULL, NULL),
  ('Fly With Dumbbells (Dumbbell)', 'Chest Fly', 'Écarté', NULL, NULL, 'Chest Fly (Dumbbell)', NULL, NULL),
  ('Fly With Dumbbells, Decline Bench (Dumbbell)', 'Decline Fly', 'Écarté sur banc décliné', NULL, NULL, NULL, NULL, NULL),
  ('Forearm Curls (underhand grip) (Dumbbell)', 'Forearm Curls (underhand grip)', 'Curl des poignets en supination', NULL, NULL, NULL, NULL, NULL),
  ('Front Pull narrow (Barbell)', 'Close-Grip Lat Pulldown', 'Tirage vertical prise serrée', NULL, NULL, 'Close-grip lat pulldown (Cable)', NULL, NULL),
  ('Front pull wide (Barbell)', 'Wide-Grip Lat Pulldown', 'Tirage vertical prise large', NULL, NULL, 'Wide-grip lat pulldown (Cable)', NULL, NULL),
  ('Front Raise (Cable)', 'Front Raise', 'Élévation frontale', NULL, NULL, NULL, NULL, NULL),
  ('Front Squat (Barbell)', 'Front Squat', 'Squat avant', NULL, NULL, NULL, NULL, NULL),
  ('Front Wood Chop', 'Front Wood Chop', 'Bûcheron', NULL, NULL, NULL, NULL, NULL),
  ('Glute Bridge Single-Arm Press (Dumbbell)', 'Glute Bridge Single-Arm Press', 'Pont fessier avec développé d''un bras', NULL, NULL, NULL, NULL, NULL),
  ('Glute Kickback (Machine)', 'Glute Kickback', 'Kickback fessier', NULL, NULL, NULL, NULL, NULL),
  ('Goblet Squat (Dumbbell)', 'Goblet Squat', 'Goblet squat', NULL, NULL, 'Kettlebell Goblet Squat', NULL, NULL),
  ('Good Morning', 'Good Morning', 'Good morning', 'barbell', 'auto', NULL, NULL, NULL),
  ('Good Mornings', 'Good Morning', 'Good morning', NULL, NULL, 'Good Morning', NULL, NULL),
  ('Hack Squat (Machine)', 'Hack Squat', 'Hack squat', NULL, NULL, 'Hack Squats', NULL, NULL),
  ('Hack Squats', 'Hack Squat', 'Hack squat', 'machine', NULL, NULL, NULL, NULL),
  ('Hammer Curl (Dumbbell)', 'Hammer Curl', 'Curl marteau', NULL, NULL, 'Hammer Curls (Dumbbell)', NULL, NULL),
  ('Hammer Curls (Dumbbell)', 'Hammer Curl', 'Curl marteau', NULL, NULL, NULL, NULL, NULL),
  ('Hammercurls on Cable', 'Hammer Curl', 'Curl marteau', NULL, NULL, 'Hammer Curls (Dumbbell)', NULL, NULL),
  ('Hanging Leg Raises', 'Hanging Leg Raise', 'Relevé de jambes suspendu', NULL, NULL, 'Hanging Leg Raise', 'bodyweight', NULL),
  ('Helms Row (Dumbbell)', 'Helms Row', 'Rowing Helms', NULL, NULL, NULL, NULL, NULL),
  ('High Pull', 'High Pull', 'Tirage haut', NULL, NULL, 'Kettlebell High Pull', NULL, NULL),
  ('Hip Airplane (Kettlebell)', 'Hip Airplane', 'Hip Airplane', NULL, NULL, NULL, NULL, NULL),
  ('Hip hinge (Barbell)', 'Hip hinge', 'Charnière de hanche', NULL, NULL, NULL, NULL, NULL),
  ('Hip Thrust (Barbell)', 'Hip Thrust', 'Hip thrust', NULL, NULL, 'Barbell Hip Thrust', NULL, NULL),
  ('Incline Bench Press - Dumbbell', 'Incline Bench Press', 'Développé incliné', 'barbell', NULL, NULL, NULL, NULL),
  ('Incline Bench Press (Barbell)', 'Incline Bench Press', 'Développé incliné', NULL, NULL, 'Incline Bench Press - Dumbbell', NULL, NULL),
  ('Incline bench pulldown (Cable)', 'Incline bench pulldown', 'Tirage vertical allongé sur banc incliné', NULL, NULL, NULL, NULL, NULL),
  ('Incline Bench Reverse Fly (Dumbbell)', 'Incline Bench Reverse Fly', 'Oiseau sur banc incliné', NULL, NULL, NULL, NULL, NULL),
  ('Incline Chest Press DB (Dumbbell)', 'Incline Bench Press', 'Développé incliné', NULL, NULL, 'Incline Bench Press - Dumbbell', NULL, NULL),
  ('Incline Chest-Supported Dumbbell Row', 'Incline Chest-Supported Row', 'Rowing incliné, poitrine soutenue', NULL, NULL, NULL, NULL, NULL),
  ('Incline Close Grip Barbell Bench Press', 'Incline Close Grip Bench Press', 'Développé incliné prise serrée', NULL, NULL, NULL, NULL, NULL),
  ('Incline DB Y-Raise (Dumbbell)', 'Incline Y-Raise', 'Élévation en Y sur banc incliné', NULL, NULL, NULL, NULL, NULL),
  ('Incline Dumbbell Fly', 'Incline Fly', 'Écarté incliné', NULL, NULL, NULL, NULL, NULL),
  ('Incline Dumbbell Press', 'Incline Bench Press', 'Développé incliné', NULL, NULL, 'Incline Bench Press - Dumbbell', NULL, NULL),
  ('Incline Dumbbell Row', 'Incline Row', 'Rowing sur banc incliné', NULL, NULL, NULL, NULL, NULL),
  ('Incline OHP DB (Dumbbell)', 'Incline OHP', 'Développé épaules incliné', NULL, NULL, NULL, NULL, NULL),
  ('Incline Smith Press (Machine)', 'Incline Smith Press', 'Développé incliné à la Smith machine', NULL, NULL, NULL, NULL, NULL),
  ('Incline Static Hold (Dumbbell)', 'Incline Static Hold', 'Maintien statique incliné', NULL, NULL, NULL, NULL, NULL),
  ('Jalón al pecho con agarre ancho', 'Wide-Grip Lat Pulldown', 'Tirage vertical prise large', NULL, NULL, 'Wide-grip lat pulldown (Cable)', NULL, NULL),
  ('Jalon caballero unialteral (Dumbbell)', 'Half-Kneeling Single-Arm Pulldown', 'Tirage vertical unilatéral à genou', 'cable', NULL, NULL, NULL, NULL),
  ('Jerk OL (Barbell)', 'Jerk OL', 'Jeté — haltérophilie', NULL, NULL, NULL, NULL, NULL),
  ('JM Press (Barbell)', 'JM Press', 'JM Press', NULL, NULL, NULL, NULL, NULL),
  ('Kettlebell Around the World', 'Around the World', 'Around the world', NULL, NULL, NULL, NULL, NULL),
  ('Kettlebell Curl', 'Bicep Curl', 'Curl biceps', NULL, NULL, 'Bicep Curl (Dumbbell)', NULL, NULL),
  ('Kettlebell deadlifts', 'Deadlift', 'Soulevé de terre', NULL, NULL, 'Deadlift', NULL, NULL),
  ('Kettlebell Goblet Squat', 'Goblet Squat', 'Goblet squat', 'dumbbell', NULL, NULL, NULL, NULL),
  ('Kettlebell Halo', 'Halo', 'Halo', NULL, NULL, NULL, NULL, NULL),
  ('Kettlebell High Pull', 'High Pull', 'Tirage haut', NULL, NULL, NULL, NULL, NULL),
  ('Kettlebell One Legged Deadlift (Dumbbell)', 'Single-Leg Deadlift', 'Soulevé de terre sur une jambe', NULL, NULL, 'Single-Leg Deadlift with Dumbbell', NULL, NULL),
  ('kettlebell sumo deadlift', 'Sumo Deadlift', 'Soulevé de terre sumo', NULL, NULL, 'Sumo Deadlift', NULL, NULL),
  ('Kettlebell sumo high pull', 'Sumo high pull', 'Tirage haut sumo', NULL, NULL, NULL, NULL, NULL),
  ('Kettlebell Swing', 'Kettlebell Swing', 'Swings au kettlebell', NULL, NULL, NULL, NULL, NULL),
  ('Kettlebell Swings', 'Kettlebell Swing', 'Swings au kettlebell', NULL, NULL, 'Kettlebell Swing', NULL, NULL),
  ('Kickstand RDL (Barbell)', 'Kickstand RDL', 'Soulevé de terre roumain pied décalé', NULL, NULL, NULL, NULL, NULL),
  ('Kneeling Pulldown (band)', 'Kneeling Pulldown', 'Tirage vertical à genoux', NULL, NULL, NULL, NULL, NULL),
  ('Kong Curl (Dumbbell)', 'Kong Curl', 'Kong curl', NULL, NULL, NULL, NULL, NULL),
  ('Kreis Press DB (Dumbbell)', 'Kreis Press', 'Kreis Press', NULL, NULL, NULL, NULL, NULL),
  ('Landmine press (Barbell)', 'Landmine press', 'Développé landmine', NULL, NULL, NULL, NULL, NULL),
  ('Landmine Rotation (Barbell)', 'Landmine Rotation', 'Rotation au landmine', NULL, NULL, NULL, NULL, NULL),
  ('Landmine Squat to Press (Barbell)', 'Landmine Squat to Press', 'Squat-développé au landmine', NULL, NULL, NULL, NULL, NULL),
  ('Larsen Press (Barbell)', 'Larsen Press', 'Larsen press', NULL, NULL, NULL, NULL, NULL),
  ('Lat Pull DB (Dumbbell)', 'Bent-Over Pullover', 'Pull-over buste penché', NULL, NULL, NULL, NULL, NULL),
  ('Lat Pull Down', 'Lat Pulldown', 'Tirage vertical', NULL, NULL, 'Lat Pulldown (Cable)', NULL, NULL),
  ('Lat Pulldown - Cross Body Single Arm (Cable)', 'Lat Pulldown - Cross Body Single Arm', 'Tirage vertical - un bras croisé devant le corps', NULL, NULL, NULL, NULL, NULL),
  ('Lat Pulldown (Cable)', 'Lat Pulldown', 'Tirage vertical', NULL, NULL, NULL, NULL, NULL),
  ('Lateral Raise (Dumbbell)', 'Lateral Raise', 'Élévations latérales', NULL, NULL, NULL, NULL, NULL),
  ('Lateral Raises (Dumbbell)', 'Lateral Raise', 'Élévations latérales', NULL, NULL, 'Lateral Raise (Dumbbell)', NULL, NULL),
  ('Lateral Rows on Cable, One Armed', 'One-Arm Lateral Row', 'Tirage latéral, à un bras', NULL, NULL, NULL, NULL, NULL),
  ('Lateral-to-Front Raises (Dumbbell)', 'Lateral-to-Front Raises', 'Élévations latérales puis frontales', NULL, NULL, NULL, NULL, NULL),
  ('Leg curl with elastic (Band)', 'Leg curl with elastic', 'Leg curl à l''élastique', NULL, NULL, NULL, NULL, NULL),
  ('Leg Press Toe Press (Machine)', 'Leg Press Toe Press', 'Extension des mollets à la presse', NULL, NULL, NULL, NULL, NULL),
  ('Leg raises pull up bar', 'Hanging Leg Raise', 'Relevé de jambes suspendu', NULL, NULL, 'Hanging Leg Raise', 'bodyweight', NULL),
  ('lento avanti seduto (Dumbbell)', 'lento avanti seduto', 'Développé épaules assis', NULL, NULL, NULL, NULL, NULL),
  ('Low Box Squat - Wide Stance (Barbell)', 'Low Box Squat - Wide Stance', 'Box squat bas - position large', NULL, NULL, NULL, NULL, NULL),
  ('Low Pulley Cable Fly', 'Low Pulley Fly', 'Écarté à la poulie basse', NULL, NULL, NULL, NULL, NULL),
  ('Lunge (Dumbbell)', 'Lunge', 'Fentes', 'bodyweight', NULL, NULL, NULL, NULL),
  ('Lunges', 'Lunge', 'Fentes', NULL, NULL, 'Lunge (Dumbbell)', 'bodyweight', NULL),
  ('Lying Dumbbell Curls', 'Lying Curls', 'Curls allongé', NULL, NULL, NULL, NULL, NULL),
  ('LYING DUMBBELL ROW SS SEATED SHRUG', 'Lying Row + Seated Shrug', 'Rowing allongé + shrug assis', NULL, NULL, NULL, NULL, NULL),
  ('Lying Hamstring Stretch with Band', 'Lying Hamstring Stretch', 'Étirement des ischio-jambiers', NULL, NULL, NULL, NULL, NULL),
  ('Lying Rotator Cuff Exercise (Dumbbell)', 'Lying Rotator Cuff Exercise', 'Exercice de coiffe des rotateurs allongé', NULL, NULL, NULL, NULL, NULL),
  ('Lying Triceps Extensions (Barbell)', 'Lying Triceps Extensions', 'Extensions des triceps allongé', NULL, NULL, NULL, NULL, NULL),
  ('Lying Triceps Kickback (Dumbbell)', 'Lying Triceps Kickback', 'Kickback triceps allongé', NULL, NULL, NULL, NULL, NULL),
  ('Machine chest fly', 'Chest Fly', 'Écarté', NULL, NULL, 'Chest Fly (Dumbbell)', NULL, NULL),
  ('Machine Chest Press', 'Chest Press', 'Développé poitrine', NULL, NULL, NULL, NULL, NULL),
  ('Machine Chest Press Exercise', 'Chest Press Exercise', 'Exercice de développé pectoral', NULL, NULL, NULL, NULL, NULL),
  ('Machine glute extension', 'Glute extension', 'Extension des fessiers', NULL, NULL, 'Cable glute extension', NULL, NULL),
  ('Machine Hip Abduction', 'Hip Abduction', 'Abduction des hanches', NULL, NULL, NULL, NULL, NULL),
  ('Machine Lateral Raise', 'Lateral Raise', 'Élévations latérales', NULL, NULL, 'Lateral Raise (Dumbbell)', NULL, NULL),
  ('Machine Side Lateral Raises', 'Lateral Raise', 'Élévations latérales', NULL, NULL, 'Lateral Raise (Dumbbell)', NULL, NULL),
  ('Meadows Row (Barbell)', 'Meadows Row', 'Rowing Meadows', NULL, NULL, NULL, NULL, NULL),
  ('Mentzer Pulldown (Cable)', 'Mentzer Pulldown', 'Tirage Mentzer', NULL, NULL, NULL, NULL, NULL),
  ('Military Press mit SZ-Bar', 'Overhead Press', 'Développé militaire', NULL, NULL, 'Overhead Press', NULL, NULL),
  ('Modified pulldown (Cable)', 'Modified pulldown', 'Tirage vertical sur banc incliné', NULL, NULL, NULL, NULL, NULL),
  ('Neck extension (Barbell)', 'Neck extension', 'Extension triceps unilatérale dos à la poulie haute', NULL, NULL, NULL, NULL, NULL),
  ('Neutral Grip Lat Pulldown (Cable)', 'Neutral Grip Lat Pulldown', 'Tirage vertical prise neutre', NULL, NULL, NULL, NULL, NULL),
  ('Neutral-grip chest pulldown (Cable)', 'Neutral-grip chest pulldown', 'Tirage poitrine en prise neutre', NULL, NULL, NULL, NULL, NULL),
  ('No Leg Drive Dumbbell Chest Press', 'No Leg Drive Chest Press', 'Développé couché sans impulsion des jambes', NULL, NULL, NULL, NULL, NULL),
  ('Omni Cable Cross-over (Barbell)', 'Omni Cable Cross-over', 'Croisé de poulies omni', NULL, NULL, NULL, NULL, NULL),
  ('One Arm Overhead Cable Tricep Extension (Band)', 'One-Arm Overhead Triceps Extension', 'Extension des triceps au-dessus de la tête à un bras', NULL, NULL, NULL, NULL, NULL),
  ('One Arm Triceps Extensions on Cable', 'One Arm Triceps Extensions', 'Extension triceps à un bras', NULL, NULL, NULL, NULL, NULL),
  ('One-Arm Heavy Row (Dumbbell)', 'One-Arm Heavy Row', 'Rowing lourd à un bras', NULL, NULL, NULL, NULL, NULL),
  ('one-handed kettlebell curls', 'one-handed curls', 'Curls à une main', NULL, NULL, NULL, NULL, NULL),
  ('Overhand Cable Curl', 'Reverse Curl', 'Curl en pronation', NULL, NULL, 'Reverse Curl (Barbell)', NULL, NULL),
  ('Overhead Barbell Press', 'Overhead Press', 'Développé militaire', NULL, NULL, 'Overhead Press', NULL, NULL),
  ('Overhead Cable Tricep Extension', 'Overhead Triceps Extension', 'Extension des triceps au-dessus de la tête', NULL, NULL, 'Overhead Triceps Extension (Barbell)', NULL, NULL),
  ('Overhead Triceps Extension (Barbell)', 'Overhead Triceps Extension', 'Extension des triceps au-dessus de la tête', NULL, NULL, NULL, NULL, NULL),
  ('Patadas traseras (Dumbbell)', 'Patadas traseras', 'Extensions des triceps en kickback', NULL, NULL, NULL, NULL, NULL),
  ('Pause Bench (Barbell)', 'Pause Bench', 'Développé couché avec pause', NULL, NULL, NULL, NULL, NULL),
  ('Pec Deck (Machine)', 'Butterfly', 'Butterfly', NULL, NULL, 'Butterfly', NULL, NULL),
  ('Pec deck rear delt fly (Machine)', 'Pec deck rear delt fly', 'Oiseau au pec deck', NULL, NULL, NULL, NULL, NULL),
  ('Pendelay Rows (Barbell)', 'Pendelay Rows', 'Rowing Pendlay', NULL, NULL, NULL, NULL, NULL),
  ('Perpendicular Unilateral Landmine Row (Barbell)', 'Perpendicular Unilateral Landmine Row', 'Rowing landmine unilatéral perpendiculaire', NULL, NULL, NULL, NULL, NULL),
  ('Pin Bench Press BB (Barbell)', 'Pin Bench Press', 'Développé couché aux barres d''arrêt', NULL, NULL, NULL, NULL, NULL),
  ('Pin OHP (Barbell)', 'Pin OHP', 'Développé militaire depuis les barres d''arrêt', NULL, NULL, NULL, NULL, NULL),
  ('Pin Squat (Barbell)', 'Pin Squat', 'Squat aux barres d''arrêt', NULL, NULL, NULL, NULL, NULL),
  ('Plantarflexion Stretch with Band', 'Plantarflexion Stretch', 'Étirement en flexion plantaire', NULL, NULL, NULL, NULL, NULL),
  ('Power Clean (Barbell)', 'Power Clean', 'Power clean', NULL, NULL, NULL, NULL, NULL),
  ('Preacher Curl - Externally Rotated (Dumbbell)', 'Preacher Curl - Externally Rotated', 'Curl au pupitre - rotation externe', NULL, NULL, NULL, NULL, NULL),
  ('Preacher Curl - Internally Rotated (Dumbbell)', 'Preacher Curl - Internally Rotated', 'Curl au pupitre - rotation interne', NULL, NULL, NULL, NULL, NULL),
  ('Preacher Curl (Barbell)', 'Preacher Curl', 'Curl au pupitre', NULL, NULL, 'Preacher Curls (Barbell)', NULL, NULL),
  ('Preacher Curls (Barbell)', 'Preacher Curl', 'Curl au pupitre', NULL, NULL, NULL, NULL, NULL),
  ('Press De Banca Con Mancuernas (Dumbbell)', 'Bench Press', 'Développé couché', NULL, NULL, 'Bench Press (Barbell)', NULL, NULL),
  ('Press Inclinado Con Mancuernas (Dumbbell)', 'Incline Bench Press', 'Développé incliné', NULL, NULL, 'Incline Bench Press - Dumbbell', NULL, NULL),
  ('Pull Ups on Machine', 'Assisted Pull-Up', 'Traction assistée', NULL, NULL, 'Assisted Pull-Up (Band)', 'bodyweight', NULL),
  ('Pullover (Dumbbell)', 'Pullover', 'Pullover', NULL, NULL, NULL, NULL, NULL),
  ('Pullover Machine', 'Pullover', 'Pullover', NULL, NULL, 'Pullover (Dumbbell)', NULL, NULL),
  ('Push OHP (Barbell)', 'Push OHP', 'Développé militaire avec impulsion', NULL, NULL, NULL, NULL, NULL),
  ('Quadruped Hip Abduction (Band)', 'Quadruped Hip Abduction', 'Abduction de hanche à quatre pattes', NULL, NULL, NULL, NULL, NULL),
  ('Rear Delt Raise (Dumbbell)', 'Rear Delt Raises', 'Élévations pour deltoïdes postérieurs', NULL, NULL, 'Rear Delt Raises (Dumbbell)', NULL, NULL),
  ('Rear Delt Raises (Dumbbell)', 'Rear Delt Raises', 'Élévations pour deltoïdes postérieurs', NULL, NULL, NULL, NULL, NULL),
  ('Remo alto polea alta (Barbell)', 'Supported Single-Arm High Cable Row', 'Tirage unilatéral à la poulie haute en appui', 'cable', NULL, NULL, NULL, 'back'),
  ('Remo maquina agarre estrecho', 'Close-Grip Machine Row', 'Rowing à la machine prise serrée', 'machine', NULL, NULL, NULL, NULL),
  ('Remo maquina agarre estrecho supino', 'Close-Grip Underhand Machine Row', 'Rowing à la machine prise serrée en supination', 'machine', NULL, NULL, NULL, NULL),
  ('Renegade Row (Dumbbell)', 'Renegade Row', 'Renegade row', NULL, NULL, NULL, NULL, NULL),
  ('Reverse Bar Curl (Barbell)', 'Reverse Curl', 'Curl en pronation', NULL, NULL, 'Reverse Curl (Barbell)', NULL, NULL),
  ('Reverse Cable Flye', 'Reverse Fly', 'Oiseau', NULL, NULL, 'Reverse Fly (Dumbbell)', NULL, NULL),
  ('Reverse Curl (Barbell)', 'Reverse Curl', 'Curl en pronation', NULL, NULL, NULL, NULL, NULL),
  ('Reverse EZ Bar Cable Curls', 'Reverse Curl', 'Curl en pronation', NULL, NULL, 'Reverse Curl (Barbell)', NULL, NULL),
  ('Reverse Fly (Dumbbell)', 'Reverse Fly', 'Oiseau', NULL, NULL, NULL, NULL, NULL),
  ('Reverse Fly Standing (Band)', 'Reverse Fly Standing', 'Oiseau debout', NULL, NULL, NULL, NULL, NULL),
  ('Reverse Grip Barbell Curls', 'Reverse Grip Curls', 'Curl en prise inversée', NULL, NULL, NULL, NULL, NULL),
  ('Reverse Grip Bench Press (Barbell)', 'Reverse Grip Bench Press', 'Développé couché prise inversée', NULL, NULL, NULL, NULL, NULL),
  ('Reverse lunges', 'Reverse Lunge', 'Fente arrière', NULL, NULL, 'Barbell Step Back Lunge', 'bodyweight', NULL),
  ('Reverse Preacher Curl (Close Grip) (Barbell)', 'Reverse Preacher Curl (Close Grip)', 'Curl au pupitre en pronation prise serrée', NULL, NULL, NULL, NULL, NULL),
  ('Reverse-grip barbell curl (Dumbbell)', 'Reverse Grip Curls', 'Curl en prise inversée', NULL, NULL, 'Reverse Grip Barbell Curls', NULL, NULL),
  ('Rocking Triceps Pushdown (Barbell)', 'Rocking Triceps Pushdown', 'Extension des triceps à la corde avec balancement', NULL, NULL, NULL, NULL, NULL),
  ('Romanian Deadlift (Barbell)', 'Romanian Deadlift', 'Soulevé de terre roumain', NULL, NULL, 'Barbell Romanian Deadlift (RDL)', NULL, NULL),
  ('Rotary Torso Machine', 'Rotary Torso', 'Rotation du buste à la machine', NULL, NULL, NULL, NULL, NULL),
  ('Row (Barbell)', 'Bent Over Row', 'Rowing buste penché', NULL, NULL, 'Bent Over Row', NULL, NULL),
  ('Rowing (Machine)', 'Indoor Rower', 'Rameur', NULL, NULL, NULL, NULL, NULL),
  ('Rowing with TRX band', 'TRX Row', 'Rowing au TRX', NULL, NULL, NULL, NULL, NULL),
  ('rubber band glute kickback', 'Glute Kickback', 'Kickback fessier', NULL, NULL, 'Glute Kickback (Machine)', NULL, NULL),
  ('Russian Twist (Dumbbell)', 'Russian Twist', 'Russian twist', NULL, NULL, NULL, NULL, NULL),
  ('Seated Cable chest fly', 'Seated chest fly', 'Écarté assis', NULL, NULL, NULL, NULL, NULL),
  ('SEATED CABLE MID TRAP SHRUG', 'Seated Mid-Trap Shrug', 'Shrug assis (trapèzes moyens)', NULL, NULL, NULL, NULL, NULL),
  ('Seated Cable Row', 'Seated Row', 'Rowing assis', NULL, NULL, 'Seated Row', NULL, NULL),
  ('Seated Cable Rows', 'Seated Row', 'Rowing assis', NULL, NULL, 'Seated Row', NULL, NULL),
  ('Seated Dumbbell Calf Raise', 'Seated Calf Raise', 'Élévation des mollets assis', NULL, NULL, NULL, NULL, NULL),
  ('Seated Dumbbell Curls', 'Seated Curls', 'Curls assis', NULL, NULL, NULL, NULL, NULL),
  ('Seated Dumbbell Side Lateral', 'Seated Side Lateral', 'Élévations latérales assis', NULL, NULL, NULL, NULL, NULL),
  ('Seated rear delt rise (Dumbbell)', 'Seated rear delt rise', 'Oiseau assis', NULL, NULL, NULL, NULL, NULL),
  ('Seated Row', 'Seated Row', 'Rowing assis', 'cable', NULL, NULL, NULL, NULL),
  ('Seated Triceps Press (Dumbbell)', 'Seated Triceps Press', 'Extension des triceps assis', NULL, NULL, NULL, NULL, NULL),
  ('Seated V-Grip Row (Band)', 'Seated Row', 'Rowing assis', NULL, NULL, 'Seated Row', NULL, NULL),
  ('Seated W Curl (Dumbbell)', 'Seated W Curl', 'Curl en W assis', NULL, NULL, NULL, NULL, NULL),
  ('Shoulder Dumbbell Pendular Exercise', 'Shoulder Pendular Exercise', 'Exercice pendulaire de l''épaule', NULL, NULL, NULL, NULL, NULL),
  ('Shoulder External Rotation (Cable)', 'Shoulder External Rotation', 'Rotation externe de l''épaule', NULL, NULL, 'Shoulder External Rotation with Dumbbell', NULL, NULL),
  ('Shoulder External Rotation with Dumbbell', 'Shoulder External Rotation', 'Rotation externe de l''épaule', NULL, NULL, NULL, NULL, NULL),
  ('Shoulder Internal Rotation (Cable)', 'Shoulder Internal Rotation', 'Rotation interne de l''épaule', NULL, NULL, NULL, NULL, NULL),
  ('Shoulder Press, Barbell', 'Shoulder Press', 'Développé épaules', NULL, NULL, 'Shoulder Press, Dumbbells (Dumbbell)', NULL, NULL),
  ('Shoulder Press, Dumbbells (Dumbbell)', 'Shoulder Press', 'Développé épaules', NULL, NULL, NULL, NULL, NULL),
  ('Shoulder Press, on Machine', 'Shoulder Press', 'Développé épaules', NULL, NULL, 'Shoulder Press, Dumbbells (Dumbbell)', NULL, NULL),
  ('Shoulder Press, on Multi Press', 'Smith Machine Shoulder Press', 'Développé épaules à la Smith machine', 'machine', NULL, 'Smith Press (Machine)', NULL, NULL),
  ('Shoulder Raise (Dumbbell)', 'Shoulder Raise', 'Élévation des épaules', NULL, NULL, NULL, NULL, NULL),
  ('Shoulder Raise Side and Front DB (Dumbbell)', 'Shoulder Raise Side and Front', 'Élévation latérale et frontale', NULL, NULL, NULL, NULL, NULL),
  ('Shoulder Y-pull cable', 'Shoulder Y-pull', 'Tirage en Y', NULL, NULL, NULL, NULL, NULL),
  ('Shrug', 'Shrug', 'Shrug', NULL, NULL, NULL, NULL, NULL),
  ('Shrugs, Barbells (Barbell)', 'Shrug', 'Shrug', NULL, NULL, 'Shrug', NULL, NULL),
  ('Shrugs, Dumbbells (Dumbbell)', 'Shrug', 'Shrug', NULL, NULL, 'Shrug', NULL, NULL),
  ('Side bend (Dumbbell)', 'Side Bend', 'Flexion Latérale', NULL, NULL, 'Dumbbell Side Bend', NULL, NULL),
  ('Side Bends on Machine (Dumbbell)', 'Side Bend', 'Flexion Latérale', NULL, NULL, 'Dumbbell Side Bend', NULL, NULL),
  ('Side Dumbbell Trunk Flexion', 'Side Trunk Flexion', 'Flexion latérale du tronc', NULL, NULL, NULL, NULL, NULL),
  ('Side lateral raise - Back (Cable)', 'Side lateral raise - Back', 'Élévation latérale derrière le corps', NULL, NULL, NULL, NULL, NULL),
  ('Side lateral raise - Front (Cable)', 'Side lateral raise - Front', 'Élévation latérale devant le corps', NULL, NULL, NULL, NULL, NULL),
  ('Side Lateral Raise (Cable)', 'Lateral Raise', 'Élévations latérales', NULL, NULL, 'Lateral Raise (Dumbbell)', NULL, NULL),
  ('Side Straight-Arm Pulldown (Cable)', 'Side Straight-Arm Pulldown', 'Tirage latéral bras tendu', NULL, NULL, NULL, NULL, NULL),
  ('Side-laying interior rotation (Barbell)', 'Side-laying interior rotation', 'Rotation interne en décubitus latéral', NULL, NULL, NULL, NULL, NULL),
  ('Single Arm Plank to Row (Kettlebell)', 'Single Arm Plank to Row', 'Rowing en planche', NULL, NULL, NULL, NULL, NULL),
  ('Single arm row', 'Single-Arm Row', 'Tirage à un bras', NULL, NULL, 'Single-arm cable row', NULL, NULL),
  ('Single-arm cable pushdown', 'Single-arm pushdown', 'Extension triceps unilatérale', NULL, NULL, NULL, NULL, NULL),
  ('Single-arm cable row', 'Single-Arm Row', 'Tirage à un bras', 'cable', 'auto', NULL, NULL, NULL),
  ('Single-arm dumbbell shoulder press', 'Single-arm shoulder press', 'Développé épaules unilatéral', NULL, NULL, NULL, NULL, NULL),
  ('Single-Arm Lat Pulldown (Cable)', 'Single-Arm Lat Pulldown', 'Tirage vertical à un bras', NULL, NULL, NULL, NULL, NULL),
  ('Single-arm Preacher Curl (Dumbbell)', 'Single-arm Preacher Curl', 'Curl au pupitre à un bras', NULL, NULL, NULL, NULL, NULL),
  ('Single-Leg Deadlift with Dumbbell', 'Single-Leg Deadlift', 'Soulevé de terre sur une jambe', NULL, NULL, NULL, NULL, NULL),
  ('Single-Leg Lunge with Kettlebell:', 'Single-Leg Lunge', 'Fente sur une jambe', NULL, NULL, NULL, NULL, NULL),
  ('Skullcrusher (Dumbbell)', 'Skullcrusher', 'Barre au front', NULL, NULL, NULL, NULL, NULL),
  ('Skullcrusher Dumbbells (Dumbbell)', 'Skullcrusher', 'Barre au front', NULL, NULL, 'Skullcrusher (Dumbbell)', NULL, NULL),
  ('Skullcrusher SZ-bar', 'Skullcrusher', 'Barre au front', NULL, NULL, 'Skullcrusher (Dumbbell)', NULL, NULL),
  ('Sliding Lateral Lunge (Barbell)', 'Sliding Lateral Lunge', 'Fente latérale glissée', NULL, NULL, NULL, NULL, NULL),
  ('SMITH MACHINE SLIGHT INCLINE PRESS', 'Smith Machine Slight Incline Press', 'Développé légèrement incliné à la Smith machine', NULL, NULL, NULL, NULL, NULL),
  ('Smith Machine Split Squat (Barbell)', 'Smith Machine Split Squat', 'Split squat à la Smith machine', NULL, NULL, NULL, NULL, NULL),
  ('Smith Press (Machine)', 'Smith Machine Shoulder Press', 'Développé épaules à la Smith machine', NULL, NULL, NULL, NULL, NULL),
  ('Snatch (Barbell)', 'Snatch', 'Arraché', NULL, NULL, NULL, NULL, NULL),
  ('Snatch OL (Barbell)', 'Snatch OL', 'Arraché — haltérophilie', NULL, NULL, NULL, NULL, NULL),
  ('Split Squat (Dumbbell)', 'Split Squat', 'Split squat', NULL, NULL, NULL, NULL, NULL),
  ('Standing Adduction (Cable)', 'Standing Adduction', 'Adduction debout', NULL, NULL, NULL, NULL, NULL),
  ('Standing Bicep Curl (Dumbbell)', 'Standing Bicep Curl', 'Curl biceps debout', NULL, NULL, NULL, NULL, NULL),
  ('Standing Calf Raises', 'Calf Raise', 'Extension des mollets', NULL, NULL, NULL, NULL, NULL),
  ('Standing Dowel Shoulder press (Barbell)', 'Standing Dowel Shoulder press', 'Développé au bâton (mobilité)', NULL, NULL, NULL, NULL, NULL),
  ('Stiff-legged Deadlifts (Barbell)', 'Stiff-legged Deadlifts', 'Soulevé de terre jambes tendues', NULL, NULL, NULL, NULL, NULL),
  ('Straight Bar Cable Front Raise (Barbell)', 'Front Raise', 'Élévation frontale', NULL, NULL, 'Front Raise (Cable)', NULL, NULL),
  ('Straight-arm Pull Down (bar Attachment)', 'Straight-Arm Pulldown', 'Tirage bras tendus', NULL, NULL, 'Straight-Arm Pulldown (Cable)', NULL, NULL),
  ('Straight-Arm Pulldown (Cable)', 'Straight-Arm Pulldown', 'Tirage bras tendus', NULL, NULL, NULL, NULL, NULL),
  ('Suitcase Carry (Dumbbell)', 'Suitcase Carry', 'Marche valise', NULL, NULL, NULL, NULL, NULL),
  ('Sumo Deadlift', 'Sumo Deadlift', 'Soulevé de terre sumo', 'barbell', NULL, NULL, NULL, NULL),
  ('Supine Hip Abduction (Dumbbell)', 'Supine Hip Abduction', 'Abduction de hanche en décubitus dorsal', NULL, NULL, NULL, NULL, NULL),
  ('Supine press (Barbell)', 'Supine press', 'Développé couché prise serrée perpendiculaire', NULL, NULL, NULL, NULL, NULL),
  ('Supino inclinado', 'Incline Bench Press', 'Développé incliné', NULL, NULL, 'Incline Bench Press - Dumbbell', NULL, NULL),
  ('Trap press (Barbell)', 'Trap press', 'Développé trapèzes', NULL, NULL, NULL, NULL, NULL),
  ('Tricep Dumbbell Kickback', 'Tricep Kickback', 'Kickback triceps', NULL, NULL, NULL, NULL, NULL),
  ('Tricep Pushdown on Cable', 'Tricep Pushdown', 'Extension triceps', NULL, NULL, NULL, NULL, NULL),
  ('Triceps Extensions on Cable', 'Triceps Extension', 'Extension des triceps', NULL, NULL, 'Dumbbell Triceps Extension', NULL, NULL),
  ('Triceps Extensions on Cable With Bar', 'Tricep Pushdown', 'Extension triceps', NULL, NULL, 'Tricep Pushdown on Cable', NULL, NULL),
  ('Triceps Overhead (Dumbbell)', 'Overhead Triceps Extension', 'Extension des triceps au-dessus de la tête', NULL, NULL, 'Overhead Triceps Extension (Barbell)', NULL, NULL),
  ('Triceps Pushdown (Cable)', 'Tricep Pushdown', 'Extension triceps', NULL, NULL, 'Tricep Pushdown on Cable', NULL, NULL),
  ('Trunk Rotation With Cable', 'Trunk Rotation', 'Rotation du buste', NULL, NULL, NULL, NULL, NULL),
  ('TRX Rows', 'TRX Row', 'Rowing au TRX', NULL, NULL, 'Rowing with TRX band', 'bodyweight', NULL),
  ('Turkish Get-Up (Dumbbell)', 'Turkish Get-Up', 'Turkish get-up', NULL, NULL, NULL, NULL, NULL),
  ('Unilateral Cable row', 'Unilateral row', 'Rowing unilatéral', NULL, NULL, NULL, NULL, NULL),
  ('unilateral cross body cable pull down', 'unilateral cross body pull down', 'Tirage croisé unilatéral', NULL, NULL, NULL, NULL, NULL),
  ('Upright Row w/ Dumbbells (Dumbbell)', 'Upright Row', 'Tirage menton', NULL, NULL, 'Upright Row, SZ-bar', NULL, NULL),
  ('Upright Row, on Multi Press', 'Smith Machine Upright Row', 'Tirage menton à la Smith machine', 'machine', NULL, NULL, NULL, NULL),
  ('Upright Row, SZ-bar', 'Upright Row', 'Tirage menton', NULL, NULL, NULL, NULL, NULL),
  ('V-Bar Pulldown (Cable)', 'V-Bar Pulldown', 'Tirage vertical poignée en V', NULL, NULL, NULL, NULL, NULL),
  ('Walking Lunges (Band)', 'Walking Lunges', 'Fentes marchées', NULL, NULL, 'Dumbbell Lunges Walking', NULL, NULL),
  ('Weighted Crunch (Dumbbell)', 'Crunch (Weighted)', 'Crunch lesté', NULL, NULL, 'Crunch (Weighted)', NULL, NULL),
  ('Wide-grip lat pulldown (Cable)', 'Wide-Grip Lat Pulldown', 'Tirage vertical prise large', NULL, NULL, NULL, NULL, NULL),
  ('Wide-grip Pulldown (Cable)', 'Wide-Grip Lat Pulldown', 'Tirage vertical prise large', NULL, NULL, 'Wide-grip lat pulldown (Cable)', NULL, NULL),
  ('Wide-grip supinated lat pulldown (Cable)', 'Wide-grip supinated lat pulldown', 'Tirage vertical prise large en supination', NULL, NULL, NULL, NULL, NULL),
  ('Wrist curl, cable', 'Wrist Curl', 'Curl des poignets', NULL, NULL, 'Wrist curl, dumbbells (Dumbbell)', NULL, NULL),
  ('Wrist curl, dumbbells (Dumbbell)', 'Wrist Curl', 'Curl des poignets', NULL, NULL, NULL, NULL, NULL),
  ('YTWL Exercise (Dumbbell)', 'YTWL Exercise', 'Exercice YTWL', NULL, NULL, NULL, NULL, NULL),
  ('Zottman curl (Dumbbell)', 'Zottman curl', 'Curl Zottman', NULL, NULL, NULL, NULL, NULL)
;

-- Lignes en suivi `auto` dont l'affichage changerait (mode repris de la fiche gardée,
-- détection par le nouveau nom) : mode affiché jusqu'ici, par fiche et équipement de ligne.
DROP TABLE IF EXISTS pg_temp._exercise_tracking_freeze;
CREATE TEMP TABLE _exercise_tracking_freeze (
  old_name text,
  equipment text,
  kind text
);

INSERT INTO _exercise_tracking_freeze (old_name, equipment, kind) VALUES
  ('Barbell Ab Rollout', 'barbell', 'weighted'),
  ('Barbell Ab Rollout', 'dumbbell', 'weighted'),
  ('Barbell Ab Rollout', 'cable', 'weighted'),
  ('Barbell Ab Rollout', 'machine', 'weighted'),
  ('Barbell Ab Rollout', 'kettlebell', 'weighted'),
  ('Barbell Ab Rollout', 'other', 'weighted'),
  ('Barbell Ab Rollout', '', 'weighted'),
  ('box jumps', 'barbell', 'cardio'),
  ('box jumps', 'dumbbell', 'cardio'),
  ('box jumps', 'cable', 'cardio'),
  ('box jumps', 'machine', 'cardio'),
  ('box jumps', 'bodyweight', 'cardio'),
  ('box jumps', 'kettlebell', 'cardio'),
  ('box jumps', 'band', 'cardio'),
  ('box jumps', 'other', 'cardio'),
  ('box jumps', '', 'cardio'),
  ('Cable Curls', 'barbell', 'bodyweight'),
  ('Cable Curls', 'dumbbell', 'bodyweight'),
  ('Cable Curls', 'cable', 'bodyweight'),
  ('Cable Curls', 'machine', 'bodyweight'),
  ('Cable Curls', 'kettlebell', 'bodyweight'),
  ('Cable Curls', 'band', 'bodyweight'),
  ('Cable Curls', 'other', 'bodyweight'),
  ('Cable Curls', '', 'bodyweight'),
  ('Chest Press', 'other', 'weighted'),
  ('Chest Press', '', 'weighted'),
  ('Dumbbell Push-Up', 'barbell', 'weighted'),
  ('Dumbbell Push-Up', 'dumbbell', 'weighted'),
  ('Dumbbell Push-Up', 'cable', 'weighted'),
  ('Dumbbell Push-Up', 'machine', 'weighted'),
  ('Dumbbell Push-Up', 'kettlebell', 'weighted'),
  ('Dumbbell Push-Up', 'other', 'weighted'),
  ('Dumbbell Push-Up', '', 'weighted'),
  ('Good Morning', 'barbell', 'bodyweight'),
  ('Good Morning', 'dumbbell', 'bodyweight'),
  ('Good Morning', 'cable', 'bodyweight'),
  ('Good Morning', 'machine', 'bodyweight'),
  ('Good Morning', 'kettlebell', 'bodyweight'),
  ('Good Morning', 'band', 'bodyweight'),
  ('Good Morning', 'other', 'bodyweight'),
  ('Good Morning', '', 'bodyweight'),
  ('Hanging Leg Raises', 'barbell', 'bodyweight'),
  ('Hanging Leg Raises', 'dumbbell', 'bodyweight'),
  ('Hanging Leg Raises', 'cable', 'bodyweight'),
  ('Hanging Leg Raises', 'machine', 'bodyweight'),
  ('Hanging Leg Raises', 'kettlebell', 'bodyweight'),
  ('Hanging Leg Raises', 'band', 'bodyweight'),
  ('Leg raises pull up bar', 'barbell', 'bodyweight'),
  ('Leg raises pull up bar', 'dumbbell', 'bodyweight'),
  ('Leg raises pull up bar', 'cable', 'bodyweight'),
  ('Leg raises pull up bar', 'machine', 'bodyweight'),
  ('Leg raises pull up bar', 'kettlebell', 'bodyweight'),
  ('Leg raises pull up bar', 'band', 'bodyweight'),
  ('Lunges', 'barbell', 'bodyweight'),
  ('Lunges', 'dumbbell', 'bodyweight'),
  ('Lunges', 'cable', 'bodyweight'),
  ('Lunges', 'machine', 'bodyweight'),
  ('Lunges', 'kettlebell', 'bodyweight'),
  ('Lunges', 'band', 'bodyweight'),
  ('Pull Ups on Machine', 'barbell', 'bodyweight'),
  ('Pull Ups on Machine', 'dumbbell', 'bodyweight'),
  ('Pull Ups on Machine', 'cable', 'bodyweight'),
  ('Pull Ups on Machine', 'machine', 'bodyweight'),
  ('Pull Ups on Machine', 'kettlebell', 'bodyweight'),
  ('Pull Ups on Machine', 'band', 'bodyweight'),
  ('Pull Ups on Machine', 'other', 'bodyweight'),
  ('Pull Ups on Machine', '', 'bodyweight'),
  ('Reverse lunges', 'barbell', 'bodyweight'),
  ('Reverse lunges', 'dumbbell', 'bodyweight'),
  ('Reverse lunges', 'cable', 'bodyweight'),
  ('Reverse lunges', 'machine', 'bodyweight'),
  ('Reverse lunges', 'kettlebell', 'bodyweight'),
  ('Reverse lunges', 'band', 'bodyweight'),
  ('Rowing (Machine)', 'barbell', 'weighted'),
  ('Rowing (Machine)', 'dumbbell', 'weighted'),
  ('Rowing (Machine)', 'cable', 'weighted'),
  ('Rowing (Machine)', 'machine', 'weighted'),
  ('Rowing (Machine)', 'kettlebell', 'weighted'),
  ('Rowing (Machine)', 'other', 'weighted'),
  ('Rowing (Machine)', '', 'weighted'),
  ('Single-arm cable row', 'barbell', 'bodyweight'),
  ('Single-arm cable row', 'dumbbell', 'bodyweight'),
  ('Single-arm cable row', 'cable', 'bodyweight'),
  ('Single-arm cable row', 'machine', 'bodyweight'),
  ('Single-arm cable row', 'kettlebell', 'bodyweight'),
  ('Single-arm cable row', 'band', 'bodyweight'),
  ('Single-arm cable row', 'other', 'bodyweight'),
  ('Single-arm cable row', '', 'bodyweight')
;
DELETE FROM _exercise_tracking_freeze WHERE old_name IS NULL;

-- 2b. Gel du suivi, avant tout déplacement de ligne.
UPDATE public.workout_exercises l
SET tracking_mode = f.kind
FROM _exercise_tracking_freeze f
JOIN public.exercises e ON e.name = f.old_name AND e.is_public
WHERE l.exercise_id = e.id
  AND (l.tracking_mode IS NULL OR l.tracking_mode = 'auto')
  AND COALESCE(l.equipment, '') = f.equipment;

UPDATE public.workout_template_exercises l
SET tracking_mode = f.kind
FROM _exercise_tracking_freeze f
JOIN public.exercises e ON e.name = f.old_name AND e.is_public
WHERE l.exercise_id = e.id
  AND (l.tracking_mode IS NULL OR l.tracking_mode = 'auto')
  AND COALESCE(l.equipment, '') = f.equipment;

UPDATE public.program_exercises l
SET tracking_mode = f.kind
FROM _exercise_tracking_freeze f
JOIN public.exercises e ON e.name = f.old_name AND e.is_public
WHERE l.exercise_id = e.id
  AND (l.tracking_mode IS NULL OR l.tracking_mode = 'auto')
  AND COALESCE(l.equipment, '') = f.equipment;

-- 2c. Contenu faux ou resté en espagnol. Chaque mise à jour vise une fiche par son id et
--     ne s'applique que si le texte fautif est encore là (jamais sur une fiche déjà reprise).
--     « Bent Over Row » décrivait un rowing à un bras à la poulie : elle reprend le texte de
--     « Bent Over Rowing (Barbell) », qu'elle absorbe à l'étape 3.
UPDATE public.exercises target
SET description_fr = source.description_fr,
    description_en = source.description_en,
    coaching_cues = source.coaching_cues
FROM public.exercises source
WHERE target.id = '674ef9e6-3cb7-4523-99f7-42835ce33317'
  AND source.id = '3f743c85-05af-43e2-a110-4093f91d300f'
  AND target.description_en = 'One arm bent over row on cable with a machine';

UPDATE public.exercises
SET description_fr = $txt$Un genou au sol face à une poulie haute, tirez la poignée d'un seul bras vers le flanc en serrant l'omoplate, puis remontez le bras en contrôlant.$txt$,
    description_en = $txt$Half-kneeling in front of a high pulley, pull the handle down to your side with one arm while squeezing the shoulder blade, then let the arm rise under control.$txt$,
    coaching_cues = coaching_cues
      || jsonb_build_object(
        'setup', $txt$Un genou au sol face à une poulie haute, poignée dans la main du côté du genou au sol, bras tendu.$txt$,
        'summary', $txt$Un genou au sol face à une poulie haute, tirez la poignée d'un seul bras vers le flanc en serrant l'omoplate, puis remontez le bras en contrôlant.$txt$,
        'execution', $txt$Tirez la poignée vers le flanc, coude le long du corps, puis laissez remonter le bras lentement.$txt$
      )
WHERE id = '11490a38-15db-4f56-b7ce-fd6db0283472'
  AND description_en LIKE '%knight''s stance%';

UPDATE public.exercises
SET secondary_muscle_groups = CASE
      WHEN 'shoulders' = ANY (secondary_muscle_groups) THEN secondary_muscle_groups
      ELSE array_append(secondary_muscle_groups, 'shoulders')
    END,
    coaching_cues = coaching_cues
      || jsonb_build_object(
        'setup', $txt$Face à une poulie haute, poignée dans une main, bras tendu, buste en appui légèrement incliné en arrière.$txt$,
        'execution', $txt$Tirez la poignée vers le haut de la poitrine en gardant le coude haut, serrez l'omoplate, puis revenez bras tendu.$txt$
      )
WHERE id = 'bef20c6a-ee15-4d35-bbe3-4b35a66202b7'
  AND coaching_cues ->> 'setup' LIKE '%avec une barre%';

UPDATE public.exercises
SET description_en = $txt$Machine row with a close-grip bar: pull toward your stomach while squeezing your shoulder blades.$txt$
WHERE id = 'c7a50be2-aa4a-430f-a35f-a7f9341971e8'
  AND description_en = 'Remo en máquina con barra en agarre estrecho';

UPDATE public.exercises
SET description_en = $txt$Machine or cable row with a close underhand grip: pull toward your stomach while squeezing your shoulder blades.$txt$
WHERE id = '3717c4c2-7d33-4034-8415-a718c9761e9d'
  AND description_en = 'Remo en máquina o polea con agarre cerrado supino';

UPDATE public.exercises
SET secondary_muscle_groups = array_append(COALESCE(secondary_muscle_groups, '{}'), 'glutes')
WHERE id = '069c4439-54b1-4250-b436-c832b7a83385'
  AND muscle_group = 'glutes'
  AND NOT ('glutes' = ANY (COALESCE(secondary_muscle_groups, '{}')));

-- 3. Fusions.
DO $$
DECLARE
  pair record;
  ref record;
BEGIN
  -- Les copies perso suivent leur base : le trigger exercises_fork_guard l'autorise ainsi.
  PERFORM set_config('rcoach.fork_review', 'on', true);

  FOR pair IN
    SELECT
      loser.id AS loser_id,
      survivor.id AS survivor_id,
      COALESCE(c.equipment, NULLIF(NULLIF(trim(loser.equipment), ''), 'other')) AS loser_equipment,
      NULLIF(loser.tracking_mode, 'auto') AS loser_tracking,
      c.old_tracking AS frozen_tracking,
      c.equipment AS override_equipment,
      loser.wger_exercise_id AS loser_wger
    FROM _exercise_name_cleanup c
    JOIN public.exercises loser ON loser.name = c.old_name AND loser.is_public
    JOIN public.exercises survivor ON survivor.name = c.merge_into AND survivor.is_public
    WHERE c.merge_into IS NOT NULL
      AND loser.id <> survivor.id
  LOOP
    INSERT INTO public.exercise_merge_map (old_id, new_id, old_equipment, old_tracking_mode, old_wger_exercise_id)
    VALUES (pair.loser_id, pair.survivor_id, pair.loser_equipment, pair.frozen_tracking, pair.loser_wger)
    ON CONFLICT (old_id) DO UPDATE SET
      new_id = EXCLUDED.new_id,
      old_equipment = EXCLUDED.old_equipment,
      old_tracking_mode = EXCLUDED.old_tracking_mode,
      old_wger_exercise_id = EXCLUDED.old_wger_exercise_id;

    -- Fusions antérieures vers la fiche absorbée : elles pointent désormais la survivante.
    UPDATE public.exercise_merge_map
    SET new_id = pair.survivor_id
    WHERE new_id = pair.loser_id;

    -- Lignes avec équipement / suivi : l'équipement de l'ancienne fiche est figé
    -- sur la ligne s'il n'y en avait pas de choisi (règle de mergedLineValues côté app).
    UPDATE public.workout_exercises
    SET exercise_id = pair.survivor_id,
        equipment = CASE WHEN equipment IS NULL OR trim(equipment) IN ('', 'other')
          THEN COALESCE(pair.loser_equipment, equipment) ELSE equipment END,
        tracking_mode = CASE WHEN tracking_mode IS NULL OR tracking_mode = 'auto'
          THEN COALESCE(pair.loser_tracking, tracking_mode) ELSE tracking_mode END
    WHERE exercise_id = pair.loser_id;

    UPDATE public.workout_template_exercises
    SET exercise_id = pair.survivor_id,
        equipment = CASE WHEN equipment IS NULL OR trim(equipment) IN ('', 'other')
          THEN COALESCE(pair.loser_equipment, equipment) ELSE equipment END,
        tracking_mode = CASE WHEN tracking_mode IS NULL OR tracking_mode = 'auto'
          THEN COALESCE(pair.loser_tracking, tracking_mode) ELSE tracking_mode END
    WHERE exercise_id = pair.loser_id;

    UPDATE public.program_exercises
    SET exercise_id = pair.survivor_id,
        equipment = CASE WHEN equipment IS NULL OR trim(equipment) IN ('', 'other')
          THEN COALESCE(pair.loser_equipment, equipment) ELSE equipment END,
        tracking_mode = CASE WHEN tracking_mode IS NULL OR tracking_mode = 'auto'
          THEN COALESCE(pair.loser_tracking, tracking_mode) ELSE tracking_mode END
    WHERE exercise_id = pair.loser_id;

    UPDATE public.exercise_import_aliases
    SET exercise_id = pair.survivor_id,
        equipment = COALESCE(equipment, pair.loser_equipment)
    WHERE exercise_id = pair.loser_id;

    -- Historique admin du catalogue : rattaché à la fiche gardée.
    UPDATE public.exercise_catalog_changes
    SET exercise_id = pair.survivor_id
    WHERE exercise_id = pair.loser_id;

    -- Copies perso : toutes suivent la fiche gardée. Laissées sur l'ancienne, la suppression
    -- les détacherait (ON DELETE SET NULL) et une copie en attente resterait sans base à relire.
    UPDATE public.exercises fork
    SET forked_from_id = pair.survivor_id
    WHERE fork.forked_from_id = pair.loser_id;

    -- Toute autre référence (coach_prescription_exercises, prescribed_exercise_id, futures tables).
    -- Pas d'EXCEPTION : une contrainte violée annule toute la migration.
    FOR ref IN
      SELECT c.conrelid::regclass AS tbl, a.attname AS col
      FROM pg_constraint c
      JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = c.conkey[1]
      WHERE c.contype = 'f'
        AND c.confrelid = 'public.exercises'::regclass
        AND array_length(c.conkey, 1) = 1
        AND c.conrelid NOT IN (
          'public.exercises'::regclass,
          'public.exercise_merge_map'::regclass,
          'public.exercise_catalog_changes'::regclass
        )
    LOOP
      EXECUTE format('UPDATE %s SET %I = $1 WHERE %I = $2', ref.tbl, ref.col, ref.col)
        USING pair.survivor_id, pair.loser_id;
    END LOOP;

    -- La fiche gardée propose aussi les équipements de l'absorbée.
    UPDATE public.exercises survivor
    SET equipment_options = (
      SELECT COALESCE(array_agg(DISTINCT opt ORDER BY opt), ARRAY['other']::text[])
      FROM (
        SELECT unnest(survivor.equipment_options) AS opt
        UNION
        -- Équipement corrigé à la main : il remplace celui, erroné, de la fiche absorbée.
        SELECT unnest(CASE WHEN pair.override_equipment IS NOT NULL THEN ARRAY[pair.override_equipment]
          ELSE loser.equipment_options || COALESCE(NULLIF(trim(loser.equipment), ''), 'other') END)
      ) options
      WHERE opt = ANY (ARRAY['barbell', 'dumbbell', 'cable', 'machine', 'bodyweight', 'kettlebell', 'band', 'other'])
        AND (opt <> 'other' OR opt = survivor.equipment OR cardinality(survivor.equipment_options) = 0)
    )
    FROM public.exercises loser
    WHERE survivor.id = pair.survivor_id AND loser.id = pair.loser_id;

    UPDATE public.exercises SET wger_exercise_id = NULL WHERE id = pair.loser_id;
    UPDATE public.exercises
    SET wger_exercise_id = pair.loser_wger
    WHERE id = pair.survivor_id AND wger_exercise_id IS NULL AND pair.loser_wger IS NOT NULL;

    DELETE FROM public.exercises WHERE id = pair.loser_id;
  END LOOP;
END $$;

-- 4. Renommages (fiches gardées, fusionnées ou non).
UPDATE public.exercises e
SET name = c.new_name,
    name_fr = c.new_name_fr,
    equipment = COALESCE(c.equipment, e.equipment),
    tracking_mode = COALESCE(c.tracking_mode, e.tracking_mode),
    muscle_group = COALESCE(c.muscle_group, e.muscle_group),
    equipment_options = CASE
      WHEN c.equipment IS NULL OR c.equipment = ANY (e.equipment_options) THEN e.equipment_options
      ELSE array_append(array_remove(e.equipment_options, 'other'), c.equipment)
    END
FROM _exercise_name_cleanup c
WHERE e.is_public
  AND e.name = c.old_name
  AND c.merge_into IS NULL;

DROP TABLE pg_temp._exercise_name_cleanup;
DROP TABLE pg_temp._exercise_tracking_freeze;

-- 5. Anciennes versions de l'app (APK 1.2.9, onglet resté ouvert, file de synchro hors ligne) :
--    elles peuvent encore envoyer l'id d'une fiche fusionnée. Avant l'insertion, on le remplace
--    par celui de la fiche gardée (le BEFORE passe avant la vérification de clé étrangère),
--    avec l'équipement figé de l'ancienne fiche si la ligne n'en a pas.
CREATE OR REPLACE FUNCTION public.resolve_merged_exercise_id(p_exercise_id uuid)
RETURNS uuid
LANGUAGE plpgsql
STABLE
AS $$
DECLARE
  v_id uuid := p_exercise_id;
  v_next uuid;
BEGIN
  IF p_exercise_id IS NULL THEN
    RETURN NULL;
  END IF;
  -- Chaînes A → B → C, garde anti-cycle (même borne que resolveMergeRoot côté app).
  FOR hop IN 1..16 LOOP
    SELECT new_id INTO v_next FROM public.exercise_merge_map WHERE old_id = v_id;
    EXIT WHEN v_next IS NULL OR v_next = p_exercise_id;
    v_id := v_next;
  END LOOP;
  RETURN v_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.remap_merged_exercise_refs()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_map public.exercise_merge_map%ROWTYPE;
BEGIN
  IF NEW.exercise_id IS NOT NULL THEN
    SELECT * INTO v_map FROM public.exercise_merge_map WHERE old_id = NEW.exercise_id;
    IF FOUND THEN
      NEW.exercise_id := public.resolve_merged_exercise_id(NEW.exercise_id);

      IF TG_TABLE_NAME IN ('workout_exercises', 'workout_template_exercises', 'program_exercises') THEN
        IF NEW.equipment IS NULL OR trim(NEW.equipment) IN ('', 'other') THEN
          NEW.equipment := COALESCE(v_map.old_equipment, NEW.equipment);
        END IF;
        IF NEW.tracking_mode IS NULL OR NEW.tracking_mode = 'auto' THEN
          NEW.tracking_mode := COALESCE(v_map.old_tracking_mode, NEW.tracking_mode);
        END IF;
      ELSIF TG_TABLE_NAME = 'exercise_import_aliases' THEN
        NEW.equipment := COALESCE(NEW.equipment, v_map.old_equipment);
      END IF;
    END IF;
  END IF;

  -- IF imbriqués : PL/pgSQL évalue toute la condition, et seule cette table a la colonne.
  IF TG_TABLE_NAME = 'workout_exercises' THEN
    IF NEW.prescribed_exercise_id IS NOT NULL THEN
      NEW.prescribed_exercise_id := public.resolve_merged_exercise_id(NEW.prescribed_exercise_id);
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS remap_merged_exercise_refs ON public.workout_exercises;
CREATE TRIGGER remap_merged_exercise_refs
  BEFORE INSERT OR UPDATE OF exercise_id, prescribed_exercise_id ON public.workout_exercises
  FOR EACH ROW EXECUTE FUNCTION public.remap_merged_exercise_refs();

DROP TRIGGER IF EXISTS remap_merged_exercise_refs ON public.workout_template_exercises;
CREATE TRIGGER remap_merged_exercise_refs
  BEFORE INSERT OR UPDATE OF exercise_id ON public.workout_template_exercises
  FOR EACH ROW EXECUTE FUNCTION public.remap_merged_exercise_refs();

DROP TRIGGER IF EXISTS remap_merged_exercise_refs ON public.program_exercises;
CREATE TRIGGER remap_merged_exercise_refs
  BEFORE INSERT OR UPDATE OF exercise_id ON public.program_exercises
  FOR EACH ROW EXECUTE FUNCTION public.remap_merged_exercise_refs();

DROP TRIGGER IF EXISTS remap_merged_exercise_refs ON public.coach_prescription_exercises;
CREATE TRIGGER remap_merged_exercise_refs
  BEFORE INSERT OR UPDATE OF exercise_id ON public.coach_prescription_exercises
  FOR EACH ROW EXECUTE FUNCTION public.remap_merged_exercise_refs();

DROP TRIGGER IF EXISTS remap_merged_exercise_refs ON public.exercise_import_aliases;
CREATE TRIGGER remap_merged_exercise_refs
  BEFORE INSERT OR UPDATE OF exercise_id ON public.exercise_import_aliases
  FOR EACH ROW EXECUTE FUNCTION public.remap_merged_exercise_refs();

-- 6. Séances programmées : leur copie figée du modèle (template_snapshot, sans clé
--    étrangère) garde l'id de la fiche. Sans remappage, le suivi coach compare l'exercice
--    réalisé (fiche gardée) à celui prescrit (fiche fusionnée) et le croit sauté.
CREATE OR REPLACE FUNCTION public.remap_merged_snapshot_exercises(p_snapshot jsonb)
RETURNS jsonb
LANGUAGE sql
STABLE
AS $$
  SELECT CASE
    WHEN jsonb_typeof(p_snapshot -> 'exercises') IS DISTINCT FROM 'array' THEN p_snapshot
    WHEN NOT EXISTS (
      SELECT 1
      FROM jsonb_array_elements(p_snapshot -> 'exercises') AS x(item)
      JOIN public.exercise_merge_map m ON m.old_id::text = x.item ->> 'exerciseId'
    ) THEN p_snapshot
    ELSE jsonb_set(
      p_snapshot,
      '{exercises}',
      (
        -- Comme le remap côté app : équipement et suivi figés de l'ancienne fiche, posés
        -- seulement sur une clé présente et non choisie (null / '' / other, auto).
        SELECT jsonb_agg(
          CASE WHEN m.old_id IS NULL THEN t.item
            ELSE t.item
              || jsonb_build_object('exerciseId', public.resolve_merged_exercise_id(m.old_id)::text)
              || CASE
                   WHEN t.item ? 'equipment' AND m.old_equipment IS NOT NULL
                     AND COALESCE(t.item ->> 'equipment', '') IN ('', 'other')
                   THEN jsonb_build_object('equipment', m.old_equipment)
                   ELSE '{}'::jsonb
                 END
              || CASE
                   WHEN t.item ? 'trackingMode' AND m.old_tracking_mode IS NOT NULL
                     AND COALESCE(t.item ->> 'trackingMode', '') IN ('', 'auto')
                   THEN jsonb_build_object('trackingMode', m.old_tracking_mode)
                   ELSE '{}'::jsonb
                 END
          END
          ORDER BY t.ord
        )
        FROM jsonb_array_elements(p_snapshot -> 'exercises') WITH ORDINALITY AS t(item, ord)
        LEFT JOIN public.exercise_merge_map m ON m.old_id::text = t.item ->> 'exerciseId'
      )
    )
  END
$$;

CREATE OR REPLACE FUNCTION public.remap_merged_program_session_snapshot()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.template_snapshot := public.remap_merged_snapshot_exercises(NEW.template_snapshot);
  RETURN NEW;
END;
$$;

-- Contenu figé des séances réalisées : seul ce remappage (même mouvement, autre id)
-- passe, comme rcoach.fork_review pour exercises_fork_guard.
CREATE OR REPLACE FUNCTION public.program_sessions_protect_done()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
BEGIN
  -- Cascade depuis programs / profiles : déclenchée par un trigger RI (profondeur > 1).
  IF pg_trigger_depth() > 1 THEN
    RETURN COALESCE(NEW, OLD);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.workouts w WHERE w.program_session_id = OLD.id) THEN
    RETURN COALESCE(NEW, OLD);
  END IF;

  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'program_session_done: séance déjà réalisée, suppression impossible'
      USING ERRCODE = 'check_violation';
  END IF;

  IF current_setting('rcoach.exercise_merge_remap', true) = 'on'
     AND NEW.workout_template_id IS NOT DISTINCT FROM OLD.workout_template_id
     AND NEW.template_snapshot IS NOT DISTINCT FROM public.remap_merged_snapshot_exercises(OLD.template_snapshot) THEN
    RETURN NEW;
  END IF;

  IF NEW.workout_template_id IS DISTINCT FROM OLD.workout_template_id
     OR NEW.template_snapshot IS DISTINCT FROM OLD.template_snapshot THEN
    RAISE EXCEPTION 'program_session_done: séance déjà réalisée, contenu non modifiable'
      USING ERRCODE = 'check_violation';
  END IF;

  RETURN NEW;
END;
$function$;

SELECT set_config('rcoach.exercise_merge_remap', 'on', true);
UPDATE public.program_sessions
SET template_snapshot = public.remap_merged_snapshot_exercises(template_snapshot)
WHERE template_snapshot IS DISTINCT FROM public.remap_merged_snapshot_exercises(template_snapshot);
SELECT set_config('rcoach.exercise_merge_remap', 'off', true);

DROP TRIGGER IF EXISTS remap_merged_exercise_refs ON public.program_sessions;
CREATE TRIGGER remap_merged_exercise_refs
  BEFORE INSERT OR UPDATE OF template_snapshot ON public.program_sessions
  FOR EACH ROW EXECUTE FUNCTION public.remap_merged_program_session_snapshot();
