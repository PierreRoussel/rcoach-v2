-- Corrige des name_fr issus de wger : traductions littérales (« Squat » → « Accroupi »)
-- ou rattachées au mauvais exercice. Seules les lignes catalogue (non copiées)
-- portant encore la mauvaise valeur sont touchées. Le même mapping est appliqué
-- à l'import : functions/_exercise/exercise-translation-build.ts.
UPDATE public.exercises e
SET name_fr = f.good
FROM (VALUES
    ('Squat', 'Accroupi', 'Squat'),
    ('Calf Raise (Machine)', 'Squat gainé (Machine)', 'Extension des mollets (Machine)'),
    ('Chest Fly (Dumbbell)', 'Fentes latérales droites (Haltères)', 'Écarté (Haltères)'),
    ('Dip', 'Élévations latérales buste penché', 'Dips'),
    ('Lat Pulldown (Cable)', 'Burpees avec pompes (Poulie)', 'Tirage vertical (Poulie)'),
    ('Overhead Press', 'Rotations du tronc à la poulie', 'Développé militaire'),
    ('Pull Up', 'Adduction de hanche assise', 'Traction'),
    ('Dumbbell Bench Press', 'Développé épaules en diagonale', 'Développé couché aux haltères'),
    ('Lateral Raise (Dumbbell)', 'Élévations frontales (Haltères)', 'Élévations latérales (Haltères)'),
    ('Kettlebell deadlifts', 'Haltères de kettlebell', 'Soulevé de terre à la kettlebell'),
    ('Bicep Curl (Dumbbell)', 'Curl biceps à la barre (Haltères)', 'Curl biceps (Haltères)'),
    ('Triceps Pushdown (Cable)', 'Crunchs à la machine (Poulie)', 'Extension triceps (Poulie)'),
    ('Tricep Dumbbell Kickback', 'Extension des avant-bras avec haltère', 'Kickback triceps à l''haltère'),
    ('Seated W Curl (Dumbbell)', 'Curl incliné avec haltères (Haltères)', 'Curl en W assis (Haltères)'),
    ('Calf raises, one legged', 'Lever du mollet gauche', 'Extension des mollets sur une jambe'),
    ('Dumbbell Concentration Curl', 'Curl biceps avec haltère', 'Curl concentré à l''haltère'),
    ('Plank', 'Planche pour les avant-bras', 'Gainage'),
    ('Side Plank', 'Planche latérale gauche', 'Gainage latéral'),
    ('Pistol Squat', 'Pistol squats gauches', 'Pistol squat'),
    ('Crunches', 'Abdominaux', 'Crunchs'),
    ('Deadlift', 'Soulevés de terre', 'Soulevé de terre'),
    ('Squat Thrust', 'Poussées de squat', 'Squat thrust'),
    ('Step-ups', 'Marches', 'Step-ups'),
    ('Mountain climbers', 'Escaladeurs de montagne', 'Mountain climbers'),
    ('Jumping Jacks', 'Sauts en étoile', 'Jumping jacks'),
    ('Kneeling kickbacks', 'Extensions de la hanche', 'Kickbacks fessiers à genoux'),
    ('Facepull', 'Tirage à la face', 'Face pull'),
    ('Battle Ropes', 'Cordes ondulatoires', 'Battle ropes'),
    ('Ball Slams', 'Slams de ballon', 'Ball slams')
) AS f(name, bad, good)
WHERE e.name = f.name
  AND e.name_fr = f.bad
  AND e.forked_from_id IS NULL;
