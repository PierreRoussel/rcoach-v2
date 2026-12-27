-- Contenu du catalogue : séances officielles pour les 6 catégories + collections éditoriales.
--
-- * Chaque exercice est cherché par son nom dans la bibliothèque publique. S'il en manque un,
--   la séance entière est ignorée (WARNING) plutôt que publiée incomplète.
-- * Une séance ou collection dont le slug existe déjà n'est jamais modifiée.
-- * Aucune charge n'est imposée : reps, fourchettes, RPE et consignes guident le choix.
--
-- Clés JSON des lignes : e = exercice (nom anglais), eq = matériel, m = mode de suivi,
-- ss = superset / circuit, g = groupe EMOM, reps = cible EMOM, note = consigne ;
-- séries : r = reps, rm = reps max, t = durée (s), rest = repos (s), rpe, k = type.

DO $migration$
DECLARE
  sessions jsonb := $seances$[
  {"slug": "full-body-fondations-45", "cat": "musculation", "title": "Full body fondations", "tag": "Les 6 mouvements à maîtriser en salle", "desc": "La séance idéale pour commencer la salle : squat, poussée, tirage, charnière de hanche et gainage. À faire 2 à 3 fois par semaine avec un jour de repos entre deux. Terminer chaque série avec 2 à 3 répétitions en réserve. Quand toutes les séries atteignent le haut de la fourchette, ajouter la plus petite charge possible.", "level": "debutant", "dur": 45, "gear": ["salle"], "zone": "full_body", "goals": ["full_body", "prise_masse"], "sort": 100, "rest": 90, "feat": true, "lines": [
    {"e": "Warm Up", "eq": "bodyweight", "m": "timed", "sets": [{"t": 300, "rest": 0}], "note": "Vélo ou rameur facile, puis 10 squats et 10 rotations d’épaules."},
    {"e": "Goblet Squat", "eq": "dumbbell", "m": "weighted", "sets": [{"k": "warmup", "r": 10, "rest": 60}, {"r": 8, "rest": 90, "rm": 12, "rpe": 7}, {"r": 8, "rest": 90, "rm": 12, "rpe": 7}, {"r": 8, "rest": 90, "rm": 12, "rpe": 7}], "note": "Haltère contre la poitrine, talons au sol."},
    {"e": "Bench Press", "eq": "dumbbell", "m": "weighted", "sets": [{"k": "warmup", "r": 10, "rest": 60}, {"r": 8, "rest": 90, "rm": 12, "rpe": 7}, {"r": 8, "rest": 90, "rm": 12, "rpe": 7}, {"r": 8, "rest": 90, "rm": 12, "rpe": 7}], "note": "Omoplates serrées, coudes à environ 45° du buste."},
    {"e": "Lat Pulldown", "eq": "cable", "m": "weighted", "sets": [{"r": 8, "rest": 90, "rm": 12, "rpe": 7}, {"r": 8, "rest": 90, "rm": 12, "rpe": 7}, {"r": 8, "rest": 90, "rm": 12, "rpe": 7}], "note": "Tirer la barre vers le haut de la poitrine, sans se balancer."},
    {"e": "Romanian Deadlift", "eq": "dumbbell", "m": "weighted", "sets": [{"r": 8, "rest": 90, "rm": 12, "rpe": 7}, {"r": 8, "rest": 90, "rm": 12, "rpe": 7}, {"r": 8, "rest": 90, "rm": 12, "rpe": 7}], "note": "Reculer les hanches, dos plat, haltères près des jambes."},
    {"e": "Shoulder Press", "eq": "dumbbell", "m": "weighted", "sets": [{"r": 8, "rest": 90, "rm": 12, "rpe": 7}, {"r": 8, "rest": 90, "rm": 12, "rpe": 7}], "note": "Assis, dos calé, sans cambrer."},
    {"e": "Front Plank", "eq": "bodyweight", "m": "timed", "sets": [{"t": 30, "rest": 45}, {"t": 30, "rest": 45}, {"t": 30, "rest": 45}], "note": "Fessiers et abdos serrés. Ajouter 5 s par séance."}
  ]},
  {"slug": "premiers-pas-sans-materiel", "cat": "poids-du-corps", "title": "Premiers pas sans matériel", "tag": "25 minutes pour s’y remettre en douceur", "desc": "Pour débuter ou reprendre après une longue pause. Chaque mouvement existe en version facile : mains contre le mur, assise sur une chaise, genoux au sol. Trois séances par semaine suffisent pour sentir la différence en un mois. Une gêne légère va, une douleur non.", "level": "debutant", "dur": 25, "gear": ["aucun"], "zone": "full_body", "goals": ["full_body"], "sort": 101, "rest": 45, "feat": true, "lines": [
    {"e": "Warm Up", "eq": "bodyweight", "m": "timed", "sets": [{"t": 180, "rest": 0}], "note": "Marche sur place, cercles de bras et de hanches."},
    {"e": "Box squat", "eq": "bodyweight", "m": "bodyweight", "sets": [{"r": 8, "rest": 45, "rm": 12, "rpe": 6}, {"r": 8, "rest": 45, "rm": 12, "rpe": 6}, {"r": 8, "rest": 45, "rm": 12, "rpe": 6}], "note": "S’asseoir sur une chaise puis se relever, sans les mains."},
    {"e": "Wall Pushup", "eq": "bodyweight", "m": "bodyweight", "sets": [{"r": 8, "rest": 45, "rm": 12, "rpe": 6}, {"r": 8, "rest": 45, "rm": 12, "rpe": 6}, {"r": 8, "rest": 45, "rm": 12, "rpe": 6}], "note": "Plus dur : mains sur une table, puis au sol sur les genoux."},
    {"e": "Hip Bridge", "eq": "bodyweight", "m": "bodyweight", "sets": [{"r": 10, "rest": 45, "rm": 15, "rpe": 6}, {"r": 10, "rest": 45, "rm": 15, "rpe": 6}, {"r": 10, "rest": 45, "rm": 15, "rpe": 6}], "note": "Pousser dans les talons, pause d’une seconde en haut."},
    {"e": "Bird Dog", "eq": "bodyweight", "m": "bodyweight", "sets": [{"r": 8, "rest": 45, "rpe": 6}, {"r": 8, "rest": 45, "rpe": 6}], "note": "8 de chaque côté en alternant, bassin immobile."},
    {"e": "Side Plank", "eq": "bodyweight", "m": "timed", "sets": [{"t": 15, "rest": 20}, {"t": 15, "rest": 20}, {"t": 15, "rest": 20}, {"t": 15, "rest": 20}], "note": "Une série par côté, en alternant. Genoux au sol."},
    {"e": "Double Leg Calf Raise", "eq": "bodyweight", "m": "bodyweight", "sets": [{"r": 12, "rest": 30, "rm": 15, "rpe": 6}, {"r": 12, "rest": 30, "rm": 15, "rpe": 6}], "note": "Une main sur un mur pour l’équilibre."}
  ]},
  {"slug": "circuit-express-7-minutes", "cat": "hiit", "title": "Circuit express 7 minutes", "tag": "12 exercices, 30 s d’effort, une chaise suffit", "desc": "Le célèbre circuit de 7 minutes publié dans la revue de l’American College of Sports Medicine : 12 exercices de 30 secondes, 10 secondes pour changer de poste. Les muscles alternent (jambes, haut du corps, tronc) pour garder un rythme élevé. Prévoir une chaise stable. Pour aller plus loin : refaire le tour une ou deux fois.", "level": "debutant", "dur": 10, "gear": ["aucun"], "zone": "full_body", "goals": ["cardio", "full_body"], "sort": 102, "rest": 10, "lines": [
    {"e": "Warm Up", "eq": "bodyweight", "m": "timed", "sets": [{"t": 120, "rest": 0}], "note": "Marche sur place, cercles de bras, puis quelques squats lents."},
    {"e": "Jumping Jacks", "eq": "bodyweight", "m": "timed", "sets": [{"t": 30, "rest": 10}], "note": "Version sans impact : un pas de chaque côté."},
    {"e": "Wall-sit", "eq": "bodyweight", "m": "timed", "sets": [{"t": 30, "rest": 10}], "note": "Dos plaqué au mur, cuisses proches de l’horizontale."},
    {"e": "Push Up", "eq": "bodyweight", "m": "timed", "sets": [{"t": 30, "rest": 10}], "note": "Sur les genoux si besoin, corps toujours gainé."},
    {"e": "Abdominal Crunch", "eq": "bodyweight", "m": "timed", "sets": [{"t": 30, "rest": 10}], "note": "Décoller les épaules sans tirer sur la nuque."},
    {"e": "Step-ups", "eq": "bodyweight", "m": "timed", "sets": [{"t": 30, "rest": 10}], "note": "Sur une chaise stable, en alternant les jambes."},
    {"e": "Squat", "eq": "bodyweight", "m": "timed", "sets": [{"t": 30, "rest": 10}], "note": "Talons au sol, genoux dans l’axe des pieds."},
    {"e": "Chair dips", "eq": "bodyweight", "m": "timed", "sets": [{"t": 30, "rest": 10}], "note": "Garder les hanches près de la chaise, descendre sans douleur à l’épaule."},
    {"e": "Front Plank", "eq": "bodyweight", "m": "timed", "sets": [{"t": 30, "rest": 10}], "note": "Fessiers serrés, dos plat."},
    {"e": "High knees", "eq": "bodyweight", "m": "timed", "sets": [{"t": 30, "rest": 10}], "note": "Course sur place, genoux hauts."},
    {"e": "Lunge", "eq": "bodyweight", "m": "timed", "sets": [{"t": 30, "rest": 10}], "note": "Alterner les jambes, buste droit."},
    {"e": "Push-up rotations", "eq": "bodyweight", "m": "timed", "sets": [{"t": 30, "rest": 10}], "note": "Ouvrir un bras vers le plafond après chaque pompe."},
    {"e": "Side Plank", "eq": "bodyweight", "m": "timed", "sets": [{"t": 15, "rest": 5}, {"t": 15, "rest": 5}], "note": "15 s par côté."}
  ]},
  {"slug": "marche-course-debutant", "cat": "cardio", "title": "Marche et course : se lancer", "tag": "1 min de course, 90 s de marche, 8 fois", "desc": "La façon la plus sûre de se mettre à courir : alterner course très lente et marche. Trois sorties par semaine, avec un jour de repos entre chaque. Si finir est facile deux fois de suite, passer à 90 secondes de course. Le bon rythme : pouvoir faire une phrase complète.", "level": "debutant", "dur": 30, "gear": ["aucun"], "zone": "bas", "goals": ["cardio"], "sort": 103, "rest": 90, "feat": true, "lines": [
    {"e": "Walking", "eq": "bodyweight", "m": "cardio", "sets": [{"t": 300, "rest": 0}], "note": "Échauffement : marche rapide."},
    {"e": "Run", "eq": "bodyweight", "m": "cardio", "sets": [{"t": 60, "rest": 90}, {"t": 60, "rest": 90}, {"t": 60, "rest": 90}, {"t": 60, "rest": 90}, {"t": 60, "rest": 90}, {"t": 60, "rest": 90}, {"t": 60, "rest": 90}, {"t": 60, "rest": 0}], "note": "1 min de course lente, puis 90 s de marche pendant le repos."},
    {"e": "Walking", "eq": "bodyweight", "m": "cardio", "sets": [{"t": 300, "rest": 0}], "note": "Retour au calme."}
  ]},
  {"slug": "course-renfo-debutant", "cat": "hybride", "title": "Course + renfo découverte", "tag": "3 tours : courir, pousser, fléchir", "desc": "Le format hybride en version accessible : trois tours de course facile et de renforcement au poids du corps. Se fait au parc, sans aucun matériel. Courir à une allure où parler reste possible, et marcher si besoin : la régularité compte plus que la vitesse.", "level": "debutant", "dur": 40, "gear": ["aucun"], "zone": "full_body", "goals": ["cardio", "full_body"], "sort": 104, "rest": 30, "feat": true, "lines": [
    {"e": "Warm Up", "eq": "bodyweight", "m": "timed", "sets": [{"t": 240, "rest": 0}], "note": "Marche rapide, montées de genoux et talons-fesses."},
    {"e": "Run", "eq": "bodyweight", "m": "cardio", "sets": [{"t": 300, "rest": 30}, {"t": 300, "rest": 30}, {"t": 300, "rest": 30}], "ss": 1, "note": "5 minutes faciles, en aisance respiratoire."},
    {"e": "Squat", "eq": "bodyweight", "m": "bodyweight", "sets": [{"r": 12, "rest": 20, "rm": 15, "rpe": 7}, {"r": 12, "rest": 20, "rm": 15, "rpe": 7}, {"r": 12, "rest": 20, "rm": 15, "rpe": 7}], "ss": 1},
    {"e": "Push Up", "eq": "bodyweight", "m": "bodyweight", "sets": [{"r": 8, "rest": 20, "rm": 12, "rpe": 7}, {"r": 8, "rest": 20, "rm": 12, "rpe": 7}, {"r": 8, "rest": 20, "rm": 12, "rpe": 7}], "ss": 1, "note": "Mains sur un banc pour simplifier."},
    {"e": "Reverse Lunge", "eq": "bodyweight", "m": "bodyweight", "sets": [{"r": 16, "rest": 20, "rpe": 7}, {"r": 16, "rest": 20, "rpe": 7}, {"r": 16, "rest": 20, "rpe": 7}], "ss": 1, "note": "8 de chaque côté, en alternant."},
    {"e": "Front Plank", "eq": "bodyweight", "m": "timed", "sets": [{"t": 30, "rest": 60}, {"t": 30, "rest": 60}, {"t": 30, "rest": 60}], "ss": 1},
    {"e": "Walking", "eq": "bodyweight", "m": "cardio", "sets": [{"t": 180, "rest": 0}], "note": "Retour au calme."}
  ]},
  {"slug": "reveil-en-mouvement", "cat": "mobilite", "title": "Réveil en mouvement", "tag": "10 minutes pour déverrouiller le corps", "desc": "Une routine douce à faire au saut du lit : on part de la colonne, puis des hanches et des épaules, sans jamais forcer. Le matin, les tissus sont raides : chercher la fluidité plutôt que l’amplitude, en respirant par le nez.", "level": "debutant", "dur": 10, "gear": ["aucun"], "zone": "full_body", "goals": ["mobilite"], "sort": 105, "rest": 10, "feat": true, "lines": [
    {"e": "Cat-Cow", "eq": "bodyweight", "m": "timed", "sets": [{"t": 60, "rest": 10}], "note": "Suivre la respiration : inspirer en creusant, expirer en arrondissant."},
    {"e": "Child's pose", "eq": "bodyweight", "m": "timed", "sets": [{"t": 60, "rest": 10}], "note": "Bras loin devant, souffler dans le bas du dos."},
    {"e": "Open Book", "eq": "bodyweight", "m": "timed", "sets": [{"t": 45, "rest": 10}, {"t": 45, "rest": 10}], "note": "Une série par côté. Suivre la main du regard."},
    {"e": "Hip Circles", "eq": "bodyweight", "m": "timed", "sets": [{"t": 30, "rest": 10}, {"t": 30, "rest": 10}], "note": "Une série dans chaque sens."},
    {"e": "Lunge with Twist Stretch", "eq": "bodyweight", "m": "timed", "sets": [{"t": 45, "rest": 10}, {"t": 45, "rest": 10}], "note": "Une série par côté : fente, puis ouvrir le bras vers le plafond."},
    {"e": "Roll Down", "eq": "bodyweight", "m": "timed", "sets": [{"t": 60, "rest": 10}], "note": "Dérouler le dos vertèbre par vertèbre, genoux souples."},
    {"e": "Slow Squat", "eq": "bodyweight", "m": "timed", "sets": [{"t": 45, "rest": 10}], "note": "Quelques squats lents pour terminer, talons au sol."}
  ]},
  {"slug": "full-body-machines", "cat": "musculation", "title": "Full body machines", "tag": "Guidé, rassurant, parfait pour la première semaine", "desc": "Uniquement des machines guidées : le bon choix pour prendre ses marques en salle, reprendre après une pause ou s’entraîner sans pareur. Régler chaque siège avant de charger. Contrôler la descente pendant 2 à 3 secondes et garder 2 à 3 répétitions en réserve.", "level": "debutant", "dur": 45, "gear": ["machines"], "zone": "full_body", "goals": ["full_body", "prise_masse"], "sort": 110, "rest": 75, "lines": [
    {"e": "Warm Up", "eq": "bodyweight", "m": "timed", "sets": [{"t": 300, "rest": 0}], "note": "Vélo ou elliptique à allure facile."},
    {"e": "Leg Press", "eq": "machine", "m": "weighted", "sets": [{"k": "warmup", "r": 12, "rest": 60}, {"r": 10, "rest": 90, "rm": 15, "rpe": 7}, {"r": 10, "rest": 90, "rm": 15, "rpe": 7}, {"r": 10, "rest": 90, "rm": 15, "rpe": 7}], "note": "Bas du dos collé au dossier, ne pas verrouiller les genoux."},
    {"e": "Chest Press", "eq": "machine", "m": "weighted", "sets": [{"r": 10, "rest": 75, "rm": 12, "rpe": 7}, {"r": 10, "rest": 75, "rm": 12, "rpe": 7}, {"r": 10, "rest": 75, "rm": 12, "rpe": 7}], "note": "Poignées à hauteur de poitrine."},
    {"e": "Seated Row", "eq": "cable", "m": "weighted", "sets": [{"r": 10, "rest": 75, "rm": 12, "rpe": 7}, {"r": 10, "rest": 75, "rm": 12, "rpe": 7}, {"r": 10, "rest": 75, "rm": 12, "rpe": 7}], "note": "Tirer les coudes en arrière, épaules basses."},
    {"e": "Leg Curls (sitting)", "eq": "machine", "m": "weighted", "sets": [{"r": 10, "rest": 75, "rm": 15, "rpe": 7}, {"r": 10, "rest": 75, "rm": 15, "rpe": 7}, {"r": 10, "rest": 75, "rm": 15, "rpe": 7}], "note": "Retour lent sur 3 secondes."},
    {"e": "Lat Pulldown", "eq": "cable", "m": "weighted", "sets": [{"r": 10, "rest": 75, "rm": 12, "rpe": 7}, {"r": 10, "rest": 75, "rm": 12, "rpe": 7}]},
    {"e": "3008 Abdominal Crunch", "eq": "machine", "m": "weighted", "sets": [{"r": 12, "rest": 60, "rm": 15, "rpe": 7}, {"r": 12, "rest": 60, "rm": 15, "rpe": 7}], "note": "Enrouler le buste, sans tirer avec les bras."}
  ]},
  {"slug": "dos-solide-mcgill", "cat": "poids-du-corps", "title": "Dos solide : le Big 3", "tag": "3 exercices de gainage qui épargnent les lombaires", "desc": "La routine du professeur Stuart McGill, spécialiste du dos : relevé partiel, gainage latéral et bird dog. Des maintiens de 10 secondes en pyramide descendante (8, 6 puis 4) développent l’endurance du tronc avec peu de contrainte sur la colonne. Peut se faire chaque jour ou en échauffement. En cas de douleur au dos, demander un avis médical.", "level": "debutant", "dur": 20, "gear": ["aucun"], "zone": "gainage", "goals": ["gainage"], "sort": 111, "rest": 30, "new": 7, "lines": [
    {"e": "Cat-Cow", "eq": "bodyweight", "m": "bodyweight", "sets": [{"r": 8, "rest": 15}], "note": "Mouvement doux, sans forcer sur l’amplitude."},
    {"e": "Abdominal Crunch", "eq": "bodyweight", "m": "timed", "sets": [{"t": 80, "rest": 30}, {"t": 60, "rest": 30}, {"t": 40, "rest": 30}], "note": "Version curl-up : une jambe pliée, mains sous les lombaires. Décoller à peine tête et épaules. 8, 6 puis 4 maintiens de 10 s."},
    {"e": "Side Plank", "eq": "bodyweight", "m": "timed", "sets": [{"t": 80, "rest": 20}, {"t": 80, "rest": 20}, {"t": 60, "rest": 20}, {"t": 60, "rest": 20}, {"t": 40, "rest": 20}, {"t": 40, "rest": 20}], "note": "Une série par côté. 8, 6 puis 4 maintiens de 10 s, en reposant la hanche entre chaque."},
    {"e": "Bird Dog", "eq": "bodyweight", "m": "timed", "sets": [{"t": 160, "rest": 30}, {"t": 120, "rest": 30}, {"t": 80, "rest": 30}], "note": "8, 6 puis 4 maintiens de 10 s de chaque côté, poing serré, dos plat."}
  ]},
  {"slug": "tabata-sans-saut", "cat": "hiit", "title": "Tabata sans saut", "tag": "20 s d’effort, 10 s de repos, zéro impact", "desc": "Découvrir le format Tabata (20 secondes d’effort, 10 secondes de repos) sans un seul saut : genoux et voisins tranquilles. Deux blocs de 4 minutes, avec une minute pour souffler entre les deux. Chercher un effort soutenu mais régulier : le dernier tour doit ressembler au premier.", "level": "debutant", "dur": 15, "gear": ["aucun"], "zone": "full_body", "goals": ["cardio", "seche"], "sort": 112, "rest": 10, "lines": [
    {"e": "Warm Up", "eq": "bodyweight", "m": "timed", "sets": [{"t": 240, "rest": 0}], "note": "Marche sur place, cercles de hanches et d’épaules, squats lents."},
    {"e": "Step Jack", "eq": "bodyweight", "m": "timed", "sets": [{"t": 20, "rest": 10}, {"t": 20, "rest": 10}, {"t": 20, "rest": 10}, {"t": 20, "rest": 10}], "ss": 1, "note": "Un pas de chaque côté, bras au-dessus de la tête."},
    {"e": "Squat", "eq": "bodyweight", "m": "timed", "sets": [{"t": 20, "rest": 10}, {"t": 20, "rest": 10}, {"t": 20, "rest": 10}, {"t": 20, "rest": 60}], "ss": 1, "note": "Descendre à une amplitude confortable, rythme régulier."},
    {"e": "Marching High Knees", "eq": "bodyweight", "m": "timed", "sets": [{"t": 20, "rest": 10}, {"t": 20, "rest": 10}, {"t": 20, "rest": 10}, {"t": 20, "rest": 10}], "ss": 2, "note": "Monter les genoux à hauteur de hanches, sans sauter."},
    {"e": "Plank Shoulder Taps", "eq": "bodyweight", "m": "timed", "sets": [{"t": 20, "rest": 10}, {"t": 20, "rest": 10}, {"t": 20, "rest": 10}, {"t": 20, "rest": 10}], "ss": 2, "note": "Pieds écartés pour limiter la rotation du bassin."},
    {"e": "Walking", "eq": "bodyweight", "m": "cardio", "sets": [{"t": 120, "rest": 0}], "note": "Retour au calme : marcher et respirer lentement."}
  ]},
  {"slug": "velo-endurance-douce", "cat": "cardio", "title": "Vélo endurance douce", "tag": "40 minutes faciles, sans choc", "desc": "Du cardio facile, parfait un jour de récupération, en reprise ou en cas de surpoids : aucun impact sur les articulations. Selle à hauteur de hanche, jambe presque tendue en bas. L’effort doit rester confortable : la conversation est possible du début à la fin.", "level": "debutant", "dur": 40, "gear": ["machines"], "zone": "bas", "goals": ["cardio"], "sort": 113, "rest": 0, "lines": [
    {"e": "Stationary Bike", "eq": "other", "m": "cardio", "sets": [{"t": 300, "rest": 0}], "note": "Échauffement, résistance légère."},
    {"e": "Cycling", "eq": "machine", "m": "cardio", "sets": [{"t": 1800, "rest": 0}], "note": "30 min à allure de conversation, 80 à 90 tours par minute."},
    {"e": "Stationary Bike", "eq": "other", "m": "cardio", "sets": [{"t": 300, "rest": 0}], "note": "Retour au calme, relâcher la résistance."}
  ]},
  {"slug": "hyrox-initiation", "cat": "hybride", "title": "Initiation format Hyrox", "tag": "5 courses, 5 ateliers, à son rythme", "desc": "Découvrir le principe d’Hyrox, alterner course et ateliers, sur un volume réduit. Toute la difficulté est de repartir courir avec les jambes lourdes : garder une allure facile sur les premières courses. Ateliers à charge légère, sans chercher le chrono.", "level": "debutant", "dur": 35, "gear": ["salle"], "zone": "full_body", "goals": ["cardio", "full_body"], "sort": 114, "rest": 30, "lines": [
    {"e": "Warm Up", "eq": "bodyweight", "m": "timed", "sets": [{"t": 300, "rest": 0}], "note": "Course facile, squats, fentes et cercles de bras."},
    {"e": "Run", "eq": "other", "m": "cardio", "sets": [{"t": 180, "rest": 20}], "note": "400 à 500 m faciles."},
    {"e": "Ski Machine", "eq": "machine", "m": "cardio", "sets": [{"t": 120, "rest": 30}], "note": "400 à 500 m, tirer avec le buste."},
    {"e": "Run", "eq": "other", "m": "cardio", "sets": [{"t": 180, "rest": 20}], "note": "400 à 500 m faciles."},
    {"e": "Sled Push", "eq": "other", "m": "cardio", "sets": [{"t": 60, "rest": 30}], "note": "25 à 50 m, bras tendus, petits pas."},
    {"e": "Run", "eq": "other", "m": "cardio", "sets": [{"t": 180, "rest": 20}], "note": "400 à 500 m, laisser les jambes se relâcher."},
    {"e": "Indoor Rower", "eq": "machine", "m": "cardio", "sets": [{"t": 120, "rest": 30}], "note": "400 à 500 m, pousser avec les jambes."},
    {"e": "Run", "eq": "other", "m": "cardio", "sets": [{"t": 180, "rest": 20}], "note": "400 à 500 m, même allure que la première."},
    {"e": "Farmer's Carry", "eq": "dumbbell", "m": "loaded_timed", "sets": [{"t": 60, "rest": 30}], "note": "Environ 100 m, épaules basses."},
    {"e": "Run", "eq": "other", "m": "cardio", "sets": [{"t": 180, "rest": 20}], "note": "Dernière course : accélérer si tout va bien."},
    {"e": "Wall balls", "eq": "other", "m": "weighted", "sets": [{"r": 30, "rest": 60, "rpe": 7}], "note": "Ballon léger, à fractionner en 3 × 10."},
    {"e": "Walking", "eq": "bodyweight", "m": "cardio", "sets": [{"t": 180, "rest": 0}], "note": "Retour au calme."}
  ]},
  {"slug": "pause-bureau-nuque-epaules", "cat": "mobilite", "title": "Pause bureau", "tag": "Nuque, épaules et haut du dos en 10 minutes", "desc": "Pour couper une journée devant l’écran, debout ou sur une chaise. Des mouvements lents pour la nuque, le haut du dos et la poitrine. Rien ne doit pincer ni tirer fort : l’effet vient de la répétition, idéalement une fois par jour.", "level": "debutant", "dur": 10, "gear": ["aucun"], "zone": "haut", "goals": ["mobilite"], "sort": 115, "rest": 10, "lines": [
    {"e": "Chin tuck", "eq": "bodyweight", "m": "timed", "sets": [{"t": 45, "rest": 10}], "note": "Rentrer le menton, comme pour faire un double menton. Tenir 3 s, relâcher."},
    {"e": "Head tilts", "eq": "bodyweight", "m": "timed", "sets": [{"t": 30, "rest": 10}, {"t": 30, "rest": 10}], "note": "Une série par côté, épaules basses."},
    {"e": "Backward shoulder rotation", "eq": "bodyweight", "m": "timed", "sets": [{"t": 45, "rest": 10}], "note": "Grands cercles lents vers l’arrière."},
    {"e": "Doorway Pectoral Stretch", "eq": "bodyweight", "m": "timed", "sets": [{"t": 45, "rest": 10}, {"t": 45, "rest": 10}], "note": "Avant-bras contre un encadrement de porte. Une série par côté."},
    {"e": "Wall Angels", "eq": "bodyweight", "m": "timed", "sets": [{"t": 60, "rest": 10}], "note": "Dos au mur, glisser les bras vers le haut sans cambrer."},
    {"e": "Seated Shoulder Extension Stretch", "eq": "bodyweight", "m": "timed", "sets": [{"t": 45, "rest": 10}]},
    {"e": "Side stretch", "eq": "bodyweight", "m": "timed", "sets": [{"t": 30, "rest": 10}, {"t": 30, "rest": 10}], "note": "Une série par côté, grandir avant de s’incliner."},
    {"e": "Deep breathing (standing or seated)", "eq": "bodyweight", "m": "timed", "sets": [{"t": 60, "rest": 10}], "note": "Inspirer 4 s, expirer 6 s."}
  ]},
  {"slug": "full-body-halteres-maison", "cat": "musculation", "title": "Full body haltères à la maison", "tag": "Une paire d’haltères et un bout de sol", "desc": "Tout le corps avec une seule paire d’haltères, sans banc. Si les haltères sont trop légers, ralentir la descente à 3 ou 4 secondes et ajouter des répétitions : proche de l’échec, une charge légère construit aussi du muscle. À faire 2 à 3 fois par semaine.", "level": "debutant", "dur": 40, "gear": ["halteres"], "zone": "full_body", "goals": ["full_body", "prise_masse"], "sort": 120, "rest": 75, "lines": [
    {"e": "Warm Up", "eq": "bodyweight", "m": "timed", "sets": [{"t": 240, "rest": 0}], "note": "Squats sans charge, charnières de hanche, cercles de bras."},
    {"e": "Goblet Squat", "eq": "dumbbell", "m": "weighted", "sets": [{"r": 10, "rest": 75, "rm": 15, "rpe": 7}, {"r": 10, "rest": 75, "rm": 15, "rpe": 7}, {"r": 10, "rest": 75, "rm": 15, "rpe": 7}], "note": "Un haltère tenu contre la poitrine."},
    {"e": "Floor Press", "eq": "dumbbell", "m": "weighted", "sets": [{"r": 10, "rest": 75, "rm": 15, "rpe": 7}, {"r": 10, "rest": 75, "rm": 15, "rpe": 7}, {"r": 10, "rest": 75, "rm": 15, "rpe": 7}], "note": "Allongé au sol, coudes qui touchent doucement avant de repousser."},
    {"e": "Bent Over Row", "eq": "dumbbell", "m": "weighted", "sets": [{"r": 10, "rest": 75, "rm": 15, "rpe": 7}, {"r": 10, "rest": 75, "rm": 15, "rpe": 7}, {"r": 10, "rest": 75, "rm": 15, "rpe": 7}], "note": "Buste penché, dos plat, tirer vers les hanches."},
    {"e": "Romanian Deadlift", "eq": "dumbbell", "m": "weighted", "sets": [{"r": 10, "rest": 75, "rm": 15, "rpe": 7}, {"r": 10, "rest": 75, "rm": 15, "rpe": 7}, {"r": 10, "rest": 75, "rm": 15, "rpe": 7}], "note": "Sentir l’étirement derrière les cuisses, puis remonter avec les fessiers."},
    {"e": "Shoulder Press", "eq": "dumbbell", "m": "weighted", "sets": [{"r": 8, "rest": 75, "rm": 12, "rpe": 7}, {"r": 8, "rest": 75, "rm": 12, "rpe": 7}], "note": "Debout, abdos serrés."},
    {"e": "Deadbug", "eq": "bodyweight", "m": "bodyweight", "sets": [{"r": 8, "rest": 45}, {"r": 8, "rest": 45}], "note": "8 par côté, bas du dos plaqué au sol."}
  ]},
  {"slug": "chambre-hotel-20", "cat": "poids-du-corps", "title": "Séance chambre d’hôtel", "tag": "2 m² et 20 minutes suffisent", "desc": "Une séance silencieuse, sans saut et sans matériel, pour les déplacements et les vacances. Quatre tours de cinq exercices avec peu de repos. Pour durcir : ralentir la descente à 4 secondes plutôt que d’accélérer.", "level": "debutant", "dur": 20, "gear": ["aucun"], "zone": "full_body", "goals": ["full_body", "cardio"], "sort": 121, "rest": 45, "lines": [
    {"e": "Warm Up", "eq": "bodyweight", "m": "timed", "sets": [{"t": 120, "rest": 0}], "note": "Rotations de hanches, d’épaules et squats lents."},
    {"e": "Slow Squat", "eq": "bodyweight", "m": "bodyweight", "sets": [{"r": 12, "rest": 10, "rpe": 7}, {"r": 12, "rest": 10, "rpe": 7}, {"r": 12, "rest": 10, "rpe": 7}, {"r": 12, "rest": 10, "rpe": 7}], "ss": 1, "note": "3 secondes pour descendre."},
    {"e": "Push Up", "eq": "bodyweight", "m": "bodyweight", "sets": [{"r": 8, "rest": 10, "rm": 12, "rpe": 7}, {"r": 8, "rest": 10, "rm": 12, "rpe": 7}, {"r": 8, "rest": 10, "rm": 12, "rpe": 7}, {"r": 8, "rest": 10, "rm": 12, "rpe": 7}], "ss": 1, "note": "Mains sur le bord du lit pour simplifier."},
    {"e": "Alternate back lunges", "eq": "bodyweight", "m": "bodyweight", "sets": [{"r": 16, "rest": 10, "rpe": 7}, {"r": 16, "rest": 10, "rpe": 7}, {"r": 16, "rest": 10, "rpe": 7}, {"r": 16, "rest": 10, "rpe": 7}], "ss": 1, "note": "8 de chaque côté, en alternant."},
    {"e": "Single Leg Glute Bridge", "eq": "bodyweight", "m": "bodyweight", "sets": [{"r": 8, "rest": 10, "rpe": 7}, {"r": 8, "rest": 10, "rpe": 7}, {"r": 8, "rest": 10, "rpe": 7}, {"r": 8, "rest": 10, "rpe": 7}], "ss": 1, "note": "4 à gauche puis 4 à droite, bassin horizontal."},
    {"e": "Front Plank", "eq": "bodyweight", "m": "timed", "sets": [{"t": 30, "rest": 45}, {"t": 30, "rest": 45}, {"t": 30, "rest": 45}, {"t": 30, "rest": 45}], "ss": 1}
  ]},
  {"slug": "emom-15-halteres", "cat": "hiit", "title": "EMOM 15 haltères", "tag": "3 exercices, 15 minutes, une minute à la fois", "desc": "EMOM : au début de chaque minute, faire les répétitions prévues puis récupérer jusqu’à la minute suivante. Trois mouvements complets tournent cinq fois. S’échauffer 5 minutes avant de lancer le chrono et choisir une charge qui laisse au moins 15 secondes de repos par minute. Si le repos disparaît, retirer 2 répétitions.", "level": "intermediaire", "dur": 15, "gear": ["halteres"], "zone": "full_body", "goals": ["cardio", "full_body"], "sort": 122, "rest": 90, "feat": true, "emom": 15, "lines": [
    {"e": "Thruster", "eq": "dumbbell", "m": "weighted", "sets": [], "note": "Squat complet, puis pousser les haltères dans l’élan des jambes.", "reps": 10},
    {"e": "Renegade Row", "eq": "dumbbell", "m": "weighted", "sets": [], "note": "5 tirages par bras, bassin immobile.", "reps": 10},
    {"e": "Reverse Lunge", "eq": "dumbbell", "m": "weighted", "sets": [], "note": "7 par jambe, haltères le long du corps.", "reps": 14}
  ]},
  {"slug": "zone-2-course-45", "cat": "cardio", "title": "Zone 2 : 45 minutes", "tag": "Construire le moteur sans se fatiguer", "desc": "L’endurance fondamentale, socle de tout programme de course. Rester à une intensité où parler en phrases complètes est possible, soit environ 60 à 70 % de la fréquence cardiaque max. Cela paraît souvent trop lent : c’est normal. Marcher dans les côtes si le cœur s’emballe.", "level": "intermediaire", "dur": 45, "gear": ["aucun"], "zone": "bas", "goals": ["cardio"], "sort": 123, "rest": 0, "lines": [
    {"e": "Walking", "eq": "bodyweight", "m": "cardio", "sets": [{"t": 240, "rest": 0}], "note": "Marche rapide puis trot très lent."},
    {"e": "Zone 2 Running", "eq": "bodyweight", "m": "cardio", "sets": [{"t": 2280, "rest": 0}], "note": "38 min en aisance respiratoire, idéalement par le nez."},
    {"e": "Walking", "eq": "bodyweight", "m": "cardio", "sets": [{"t": 180, "rest": 0}], "note": "Retour au calme."}
  ]},
  {"slug": "kettlebell-force-souffle", "cat": "hybride", "title": "Kettlebell force et souffle", "tag": "Une seule kettlebell, tout le corps", "desc": "Une kettlebell suffit pour travailler force, gainage et cardio dans la même séance. D’abord un bloc technique lent, puis un circuit plus dense. Hommes et femmes débutant avec l’outil choisissent souvent 16 kg et 8 à 12 kg : ajuster selon le développé, qui est le mouvement limitant.", "level": "intermediaire", "dur": 30, "gear": ["kettlebell"], "zone": "full_body", "goals": ["full_body", "cardio"], "sort": 124, "rest": 60, "lines": [
    {"e": "Warm Up", "eq": "bodyweight", "m": "timed", "sets": [{"t": 180, "rest": 0}], "note": "Charnières de hanche, squats et rotations d’épaules."},
    {"e": "Halo", "eq": "kettlebell", "m": "weighted", "sets": [{"r": 8, "rest": 30, "rpe": 6}, {"r": 8, "rest": 30, "rpe": 6}], "ss": 1, "note": "8 rotations autour de la tête, changer de sens à mi-série."},
    {"e": "Goblet Squat", "eq": "kettlebell", "m": "weighted", "sets": [{"r": 8, "rest": 45, "rpe": 6}, {"r": 8, "rest": 45, "rpe": 6}], "ss": 1, "note": "Pause de 2 secondes en bas."},
    {"e": "Turkish Get-Up", "eq": "kettlebell", "m": "weighted", "sets": [{"r": 2, "rest": 60, "rpe": 7}, {"r": 2, "rest": 60, "rpe": 7}, {"r": 2, "rest": 60, "rpe": 7}], "note": "2 par côté, lentement, bras toujours vertical."},
    {"e": "Kettlebell Swing", "eq": "kettlebell", "m": "weighted", "sets": [{"r": 15, "rest": 20, "rpe": 8}, {"r": 15, "rest": 20, "rpe": 8}, {"r": 15, "rest": 20, "rpe": 8}, {"r": 15, "rest": 20, "rpe": 8}], "ss": 2, "note": "Hanches explosives, dos plat."},
    {"e": "Single-arm shoulder press", "eq": "kettlebell", "m": "weighted", "sets": [{"r": 6, "rest": 20, "rpe": 8}, {"r": 6, "rest": 20, "rpe": 8}, {"r": 6, "rest": 20, "rpe": 8}, {"r": 6, "rest": 20, "rpe": 8}], "ss": 2, "note": "6 par bras, fessiers serrés."},
    {"e": "Suitcase Carry", "eq": "kettlebell", "m": "loaded_timed", "sets": [{"t": 40, "rest": 60}, {"t": 40, "rest": 60}, {"t": 40, "rest": 60}, {"t": 40, "rest": 60}], "ss": 2, "note": "20 s par main, buste droit malgré la charge."}
  ]},
  {"slug": "hanches-et-bas-du-dos", "cat": "mobilite", "title": "Hanches et bas du dos", "tag": "L’antidote aux longues heures assises", "desc": "Fléchisseurs de hanche, fessiers et colonne : les zones qui se figent en position assise. Chaque étirement se tient 45 secondes, à une tension de 6 sur 10, en relâchant sur l’expiration. En cas de douleur qui descend dans la jambe, s’arrêter et consulter.", "level": "debutant", "dur": 10, "gear": ["aucun"], "zone": "bas", "goals": ["mobilite"], "sort": 125, "rest": 10, "lines": [
    {"e": "Cat-Cow", "eq": "bodyweight", "m": "timed", "sets": [{"t": 60, "rest": 10}]},
    {"e": "Lying Knee to Chest Stretch", "eq": "bodyweight", "m": "timed", "sets": [{"t": 45, "rest": 10}, {"t": 45, "rest": 10}], "note": "Une série par jambe."},
    {"e": "Lying Figure Four Stretch", "eq": "bodyweight", "m": "timed", "sets": [{"t": 45, "rest": 10}, {"t": 45, "rest": 10}], "note": "Une série par côté, cheville sur le genou opposé."},
    {"e": "Hip Flexor Stretch", "eq": "bodyweight", "m": "timed", "sets": [{"t": 45, "rest": 10}, {"t": 45, "rest": 10}, {"t": 45, "rest": 10}, {"t": 45, "rest": 10}], "note": "Deux séries par côté. Serrer le fessier, bassin rentré."},
    {"e": "Butterfly Stretch", "eq": "bodyweight", "m": "timed", "sets": [{"t": 45, "rest": 10}, {"t": 45, "rest": 10}], "note": "Dos long, laisser descendre les genoux."},
    {"e": "Hip Bridge", "eq": "bodyweight", "m": "timed", "sets": [{"t": 45, "rest": 10}], "note": "Ponts lents : réactiver les fessiers après l’étirement."},
    {"e": "Child's pose", "eq": "bodyweight", "m": "timed", "sets": [{"t": 60, "rest": 10}]}
  ]},
  {"slug": "muscu-express-20", "cat": "musculation", "title": "Muscu express 20 minutes", "tag": "2 supersets pour les journées pressées", "desc": "Quand le temps manque, deux supersets suffisent à travailler tout le corps. Enchaîner les deux exercices de chaque paire, puis récupérer : les muscles opposés alternent, le temps est presque divisé par deux. Mieux vaut cette séance courte que pas de séance du tout.", "level": "debutant", "dur": 20, "gear": ["halteres"], "zone": "full_body", "goals": ["full_body"], "sort": 130, "rest": 75, "new": 8, "lines": [
    {"e": "Warm Up", "eq": "bodyweight", "m": "timed", "sets": [{"t": 180, "rest": 0}], "note": "Squats, pompes contre un mur et charnières de hanche."},
    {"e": "Goblet Squat", "eq": "dumbbell", "m": "weighted", "sets": [{"r": 10, "rest": 10, "rm": 12, "rpe": 7}, {"r": 10, "rest": 10, "rm": 12, "rpe": 7}, {"r": 10, "rest": 10, "rm": 12, "rpe": 7}], "ss": 1},
    {"e": "Push Up", "eq": "bodyweight", "m": "bodyweight", "sets": [{"r": 8, "rest": 75, "rm": 12, "rpe": 7}, {"r": 8, "rest": 75, "rm": 12, "rpe": 7}, {"r": 8, "rest": 75, "rm": 12, "rpe": 7}], "ss": 1, "note": "Sur les genoux ou mains surélevées si besoin."},
    {"e": "Romanian Deadlift", "eq": "dumbbell", "m": "weighted", "sets": [{"r": 10, "rest": 10, "rm": 12, "rpe": 7}, {"r": 10, "rest": 10, "rm": 12, "rpe": 7}, {"r": 10, "rest": 10, "rm": 12, "rpe": 7}], "ss": 2},
    {"e": "Bent Over Row", "eq": "dumbbell", "m": "weighted", "sets": [{"r": 10, "rest": 75, "rm": 12, "rpe": 7}, {"r": 10, "rest": 75, "rm": 12, "rpe": 7}, {"r": 10, "rest": 75, "rm": 12, "rpe": 7}], "ss": 2, "note": "Garder la même position de buste que le soulevé de terre roumain."}
  ]},
  {"slug": "objectif-premiere-traction", "cat": "poids-du-corps", "title": "Objectif première traction", "tag": "Suspension, descentes lentes, rowing inversé", "desc": "La progression la plus directe vers la première traction stricte : apprendre à engager les omoplates, puis renforcer la descente, bien plus accessible que la montée. Deux à trois séances par semaine. Quand 5 descentes de 5 secondes passent proprement, tenter une traction en début de séance.", "level": "debutant", "dur": 30, "gear": ["traction"], "zone": "haut", "goals": ["force"], "sort": 131, "rest": 75, "new": 2, "lines": [
    {"e": "Warm Up", "eq": "bodyweight", "m": "timed", "sets": [{"t": 180, "rest": 0}], "note": "Cercles de bras, rotations d’épaules, pompes contre un mur."},
    {"e": "Deadhang", "eq": "bodyweight", "m": "timed", "sets": [{"t": 20, "rest": 60}, {"t": 20, "rest": 60}, {"t": 20, "rest": 60}], "note": "Suspendu, épaules actives. Viser 30 s."},
    {"e": "Scapula Pulls", "eq": "bodyweight", "m": "bodyweight", "sets": [{"r": 6, "rest": 60, "rm": 10, "rpe": 7}, {"r": 6, "rest": 60, "rm": 10, "rpe": 7}, {"r": 6, "rest": 60, "rm": 10, "rpe": 7}], "note": "Bras tendus : seules les omoplates bougent."},
    {"e": "Chin Up", "eq": "bodyweight", "m": "bodyweight", "sets": [{"r": 3, "rest": 90, "rm": 5, "rpe": 8}, {"r": 3, "rest": 90, "rm": 5, "rpe": 8}, {"r": 3, "rest": 90, "rm": 5, "rpe": 8}, {"r": 3, "rest": 90, "rm": 5, "rpe": 8}], "note": "Descentes uniquement : monter avec une chaise, descendre en 5 secondes."},
    {"e": "Inverted Rows", "eq": "bodyweight", "m": "bodyweight", "sets": [{"r": 8, "rest": 75, "rm": 12, "rpe": 8}, {"r": 8, "rest": 75, "rm": 12, "rpe": 8}, {"r": 8, "rest": 75, "rm": 12, "rpe": 8}], "note": "Sous une barre basse ou une table solide, corps gainé."},
    {"e": "Hollow Hold", "eq": "bodyweight", "m": "timed", "sets": [{"t": 20, "rest": 45}, {"t": 20, "rest": 45}, {"t": 20, "rest": 45}], "note": "Genoux pliés pour simplifier."}
  ]},
  {"slug": "hiit-10-x-1-minute", "cat": "hiit", "title": "10 × 1 minute sur vélo", "tag": "Un format court, très étudié et facile à doser", "desc": "Dix efforts d’une minute séparés par une minute très facile : un protocole de laboratoire devenu un classique, efficace sans sprint maximal. Viser un effort dur mais tenable, environ 85 à 90 % de la fréquence cardiaque max sur les dernières répétitions. Fonctionne aussi sur rameur ou elliptique. Débuter avec 6 répétitions si besoin.", "level": "intermediaire", "dur": 30, "gear": ["machines"], "zone": "bas", "goals": ["cardio", "seche"], "sort": 132, "rest": 60, "lines": [
    {"e": "Stationary Bike", "eq": "other", "m": "cardio", "sets": [{"t": 300, "rest": 0}], "note": "Échauffement : pédaler facilement, puis accélérer un peu sur la dernière minute."},
    {"e": "Stationary bike cardio", "eq": "machine", "m": "cardio", "sets": [{"t": 60, "rest": 60}, {"t": 60, "rest": 60}, {"t": 60, "rest": 60}, {"t": 60, "rest": 60}, {"t": 60, "rest": 60}, {"t": 60, "rest": 60}, {"t": 60, "rest": 60}, {"t": 60, "rest": 60}, {"t": 60, "rest": 60}, {"t": 60, "rest": 60}], "note": "1 min dure, puis 1 min très facile pendant le repos. Garder la même puissance sur les 10."},
    {"e": "Stationary Bike", "eq": "other", "m": "cardio", "sets": [{"t": 240, "rest": 0}], "note": "Retour au calme, résistance légère."}
  ]},
  {"slug": "10-20-30-course", "cat": "cardio", "title": "10-20-30", "tag": "Le fractionné danois, ludique et rapide", "desc": "Trente secondes lentes, vingt modérées, dix rapides : cinq fois de suite, sans pause. Dans une étude de l’université de Copenhague, sept semaines de ce format ont amélioré le 5 km de 48 secondes en moyenne, avec moitié moins de kilomètres. Un bloc de 5 minutes = une série. Débuter avec 2 blocs.", "level": "intermediaire", "dur": 30, "gear": ["aucun"], "zone": "bas", "goals": ["cardio"], "sort": 133, "rest": 120, "feat": true, "new": 1, "lines": [
    {"e": "Jogging", "eq": "bodyweight", "m": "cardio", "sets": [{"t": 480, "rest": 0}], "note": "Échauffement progressif, avec deux accélérations de 10 s."},
    {"e": "Run - Interval Training", "eq": "bodyweight", "m": "cardio", "sets": [{"t": 300, "rest": 120}, {"t": 300, "rest": 120}, {"t": 300, "rest": 60}], "note": "5 × (30 s lent, 20 s modéré, 10 s rapide) sans arrêt. Récupérer 2 min en marchant."},
    {"e": "Jogging", "eq": "bodyweight", "m": "cardio", "sets": [{"t": 240, "rest": 0}], "note": "Retour au calme."}
  ]},
  {"slug": "force-puis-moteur", "cat": "hybride", "title": "Force puis moteur", "tag": "Barre d’abord, rameur ensuite", "desc": "Force et endurance dans la même séance, dans l’ordre qui protège la force : la barre en premier, le rameur ensuite. Ne pas viser l’échec sur le bloc de force, il faut garder des jambes pour les intervalles. À faire une à deux fois par semaine.", "level": "intermediaire", "dur": 55, "gear": ["salle"], "zone": "full_body", "goals": ["force", "cardio"], "sort": 134, "rest": 120, "lines": [
    {"e": "Warm Up", "eq": "bodyweight", "m": "timed", "sets": [{"t": 300, "rest": 0}], "note": "Rameur facile, puis squats à vide."},
    {"e": "Front Squat", "eq": "barbell", "m": "weighted", "sets": [{"k": "warmup", "r": 6, "rest": 60}, {"k": "warmup", "r": 4, "rest": 60}, {"r": 5, "rest": 150, "rpe": 8}, {"r": 5, "rest": 150, "rpe": 8}, {"r": 5, "rest": 150, "rpe": 8}, {"r": 5, "rest": 150, "rpe": 8}], "note": "Coudes hauts, buste vertical."},
    {"e": "Overhead Press", "eq": "barbell", "m": "weighted", "sets": [{"k": "warmup", "r": 6, "rest": 60}, {"r": 6, "rest": 120, "rpe": 8}, {"r": 6, "rest": 120, "rpe": 8}, {"r": 6, "rest": 120, "rpe": 8}]},
    {"e": "Pull Up", "eq": "bodyweight", "m": "bodyweight", "sets": [{"r": 5, "rest": 120, "rm": 8, "rpe": 8}, {"r": 5, "rest": 120, "rm": 8, "rpe": 8}, {"r": 5, "rest": 120, "rm": 8, "rpe": 8}]},
    {"e": "Indoor Rower", "eq": "machine", "m": "cardio", "sets": [{"t": 120, "rest": 90}, {"t": 120, "rest": 90}, {"t": 120, "rest": 90}, {"t": 120, "rest": 90}, {"t": 120, "rest": 90}], "note": "2 min soutenues, 22 à 26 coups par minute, puis repos en ramant très doucement."}
  ]},
  {"slug": "jambes-apres-course", "cat": "mobilite", "title": "Jambes légères après la course", "tag": "Mollets, ischios, quadriceps, hanches", "desc": "À faire au calme, après une sortie ou un jour de repos. Ces étirements entretiennent la souplesse et procurent une sensation de détente ; ils ne remplacent ni le sommeil ni la progressivité de l’entraînement. Tension modérée, jamais de rebond.", "level": "debutant", "dur": 10, "gear": ["aucun"], "zone": "bas", "goals": ["mobilite"], "sort": 135, "rest": 10, "lines": [
    {"e": "Leg Swings (Front–Back)", "eq": "bodyweight", "m": "timed", "sets": [{"t": 30, "rest": 10}, {"t": 30, "rest": 10}], "note": "Une série par jambe, amplitude libre."},
    {"e": "Standing Calf Stretch", "eq": "bodyweight", "m": "timed", "sets": [{"t": 45, "rest": 10}, {"t": 45, "rest": 10}], "note": "Une série par jambe, talon arrière au sol, genou tendu."},
    {"e": "Standing Soleus Stretch", "eq": "bodyweight", "m": "timed", "sets": [{"t": 45, "rest": 10}, {"t": 45, "rest": 10}], "note": "Même position, genou arrière fléchi."},
    {"e": "Quad Stretch", "eq": "bodyweight", "m": "timed", "sets": [{"t": 45, "rest": 10}, {"t": 45, "rest": 10}], "note": "Une série par jambe, genoux serrés."},
    {"e": "Single Leg Hamstring Stretch", "eq": "bodyweight", "m": "timed", "sets": [{"t": 45, "rest": 10}, {"t": 45, "rest": 10}], "note": "Une série par jambe, dos plat."},
    {"e": "Runners Lunge Stretch", "eq": "bodyweight", "m": "timed", "sets": [{"t": 45, "rest": 10}, {"t": 45, "rest": 10}], "note": "Une série par côté."},
    {"e": "Lying Figure Four Stretch", "eq": "bodyweight", "m": "timed", "sets": [{"t": 45, "rest": 10}, {"t": 45, "rest": 10}], "note": "Une série par côté."}
  ]},
  {"slug": "push-pectoraux-epaules-triceps", "cat": "musculation", "title": "Push : pecs, épaules, triceps", "tag": "Le jour « poussée » du split Push Pull Legs", "desc": "Du plus lourd au plus léger : développé couché pour la force, incliné pour le haut des pectoraux, puis isolation des épaules et des triceps. Garder 1 à 2 répétitions en réserve sur les mouvements lourds, et n’aller proche de l’échec que sur l’isolation. À combiner avec les séances Pull et Legs.", "level": "intermediaire", "dur": 55, "gear": ["salle"], "zone": "haut", "goals": ["prise_masse", "force"], "sort": 140, "rest": 120, "lines": [
    {"e": "Warm Up", "eq": "bodyweight", "m": "timed", "sets": [{"t": 300, "rest": 0}], "note": "Rotations d’épaules, pompes lentes, élastique ou poulie légère."},
    {"e": "Bench Press", "eq": "barbell", "m": "weighted", "sets": [{"k": "warmup", "r": 10, "rest": 60}, {"k": "warmup", "r": 5, "rest": 60}, {"r": 6, "rest": 150, "rm": 8, "rpe": 8}, {"r": 6, "rest": 150, "rm": 8, "rpe": 8}, {"r": 6, "rest": 150, "rm": 8, "rpe": 8}, {"r": 6, "rest": 150, "rm": 8, "rpe": 8}], "note": "Omoplates serrées, pieds ancrés, barre au bas des pectoraux."},
    {"e": "Incline Bench Press", "eq": "dumbbell", "m": "weighted", "sets": [{"r": 8, "rest": 120, "rm": 10, "rpe": 8}, {"r": 8, "rest": 120, "rm": 10, "rpe": 8}, {"r": 8, "rest": 120, "rm": 10, "rpe": 8}], "note": "Banc à environ 30°."},
    {"e": "Shoulder Press", "eq": "dumbbell", "m": "weighted", "sets": [{"r": 8, "rest": 120, "rm": 10, "rpe": 8}, {"r": 8, "rest": 120, "rm": 10, "rpe": 8}, {"r": 8, "rest": 120, "rm": 10, "rpe": 8}], "note": "Assis, dos calé, sans cambrer."},
    {"e": "Lateral Raise", "eq": "dumbbell", "m": "weighted", "sets": [{"r": 12, "rest": 60, "rm": 15, "rpe": 9}, {"r": 12, "rest": 60, "rm": 15, "rpe": 9}, {"r": 12, "rest": 60, "rm": 15, "rpe": 9}], "note": "Monter jusqu’à l’épaule, sans élan."},
    {"e": "Overhead Triceps Extension", "eq": "dumbbell", "m": "weighted", "sets": [{"r": 10, "rest": 60, "rm": 12, "rpe": 9}, {"r": 10, "rest": 60, "rm": 12, "rpe": 9}, {"r": 10, "rest": 60, "rm": 12, "rpe": 9}], "note": "Coudes serrés, bonne amplitude en bas."},
    {"e": "Tricep Pushdown", "eq": "cable", "m": "weighted", "sets": [{"r": 12, "rest": 60, "rm": 15, "rpe": 9}, {"r": 12, "rest": 60, "rm": 15, "rpe": 9}]}
  ]},
  {"slug": "pompes-cap-sur-30", "cat": "poids-du-corps", "title": "Pompes : cap sur les 30", "tag": "5 variantes pour débloquer son maximum", "desc": "Une séance spécialisée pompes : variantes difficiles d’abord, volume ensuite. S’arrêter 2 répétitions avant l’échec sur les premières séries, puis tout donner sur la dernière. À faire deux fois par semaine pendant 4 à 6 semaines, puis retester son maximum.", "level": "intermediaire", "dur": 30, "gear": ["aucun"], "zone": "haut", "goals": ["force", "prise_masse"], "sort": 141, "rest": 75, "lines": [
    {"e": "Warm Up", "eq": "bodyweight", "m": "timed", "sets": [{"t": 180, "rest": 0}], "note": "Cercles de bras, poignets, puis 10 pompes faciles."},
    {"e": "Decline Pushups", "eq": "bodyweight", "m": "bodyweight", "sets": [{"r": 8, "rest": 75, "rm": 12, "rpe": 8}, {"r": 8, "rest": 75, "rm": 12, "rpe": 8}, {"r": 8, "rest": 75, "rm": 12, "rpe": 8}], "note": "Pieds sur une chaise."},
    {"e": "Diamond push ups", "eq": "bodyweight", "m": "bodyweight", "sets": [{"r": 6, "rest": 75, "rm": 10, "rpe": 8}, {"r": 6, "rest": 75, "rm": 10, "rpe": 8}, {"r": 6, "rest": 75, "rm": 10, "rpe": 8}], "note": "Mains rapprochées, coudes près du corps."},
    {"e": "Pike Push Ups", "eq": "bodyweight", "m": "bodyweight", "sets": [{"r": 6, "rest": 75, "rm": 10, "rpe": 8}, {"r": 6, "rest": 75, "rm": 10, "rpe": 8}], "note": "Hanches hautes, tête vers le sol, entre les mains."},
    {"e": "Push Up", "eq": "bodyweight", "m": "bodyweight", "sets": [{"r": 12, "rest": 60, "rm": 20, "rpe": 9}, {"r": 12, "rest": 60, "rm": 20, "rpe": 9}], "note": "Dernière série : le plus possible, technique propre."},
    {"e": "High plank", "eq": "bodyweight", "m": "timed", "sets": [{"t": 45, "rest": 30}, {"t": 45, "rest": 30}]}
  ]},
  {"slug": "hiit-kettlebell-25", "cat": "hiit", "title": "Kettlebell 30/30", "tag": "Swings et squats pour le souffle et les fessiers", "desc": "Quatre mouvements de kettlebell enchaînés, 30 secondes d’effort puis 30 secondes de repos, pendant cinq tours. Le swing part des hanches, pas des bras : si le dos fatigue avant les fessiers, alléger. Choisir une charge maîtrisée sur le dernier tour.", "level": "intermediaire", "dur": 25, "gear": ["kettlebell"], "zone": "full_body", "goals": ["cardio", "full_body"], "sort": 142, "rest": 30, "new": 5, "lines": [
    {"e": "Warm Up", "eq": "bodyweight", "m": "timed", "sets": [{"t": 240, "rest": 0}], "note": "Charnières de hanche à vide, squats lents, puis 10 swings très légers."},
    {"e": "Kettlebell Swing", "eq": "kettlebell", "m": "loaded_timed", "sets": [{"t": 30, "rest": 30}, {"t": 30, "rest": 30}, {"t": 30, "rest": 30}, {"t": 30, "rest": 30}, {"t": 30, "rest": 30}], "ss": 1, "note": "Projeter les hanches vers l’avant, bras relâchés."},
    {"e": "Goblet Squat", "eq": "kettlebell", "m": "loaded_timed", "sets": [{"t": 30, "rest": 30}, {"t": 30, "rest": 30}, {"t": 30, "rest": 30}, {"t": 30, "rest": 30}, {"t": 30, "rest": 30}], "ss": 1, "note": "Kettlebell contre la poitrine, coudes entre les genoux."},
    {"e": "High Pull", "eq": "kettlebell", "m": "loaded_timed", "sets": [{"t": 30, "rest": 30}, {"t": 30, "rest": 30}, {"t": 30, "rest": 30}, {"t": 30, "rest": 30}, {"t": 30, "rest": 30}], "ss": 1, "note": "Tirer coude haut après l’extension des hanches."},
    {"e": "Mountain climbers", "eq": "bodyweight", "m": "timed", "sets": [{"t": 30, "rest": 30}, {"t": 30, "rest": 30}, {"t": 30, "rest": 30}, {"t": 30, "rest": 30}, {"t": 30, "rest": 30}], "ss": 1, "note": "Épaules au-dessus des mains, bassin bas."}
  ]},
  {"slug": "rameur-5-x-500", "cat": "cardio", "title": "Rameur 5 × 500 m", "tag": "Le test d’allure préféré des rameurs", "desc": "Cinq fois 500 mètres (environ 2 minutes) avec deux minutes de récupération. Le secret : partir sur une allure tenable et finir plus vite que le départ. La poussée vient des jambes, puis le dos, puis les bras, et l’ordre s’inverse au retour.", "level": "intermediaire", "dur": 30, "gear": ["machines"], "zone": "full_body", "goals": ["cardio"], "sort": 143, "rest": 120, "lines": [
    {"e": "Indoor Rower", "eq": "machine", "m": "cardio", "sets": [{"t": 300, "rest": 60}], "note": "Échauffement : ramer facilement, avec 3 × 10 coups plus appuyés."},
    {"e": "Indoor Rower", "eq": "machine", "m": "cardio", "sets": [{"t": 120, "rest": 120}, {"t": 120, "rest": 120}, {"t": 120, "rest": 120}, {"t": 120, "rest": 120}, {"t": 120, "rest": 120}], "note": "500 m par série, 26 à 30 coups par minute. Récupérer en ramant très doucement."},
    {"e": "Indoor Rower", "eq": "machine", "m": "cardio", "sets": [{"t": 240, "rest": 0}], "note": "Retour au calme."}
  ]},
  {"slug": "prepa-militaire", "cat": "hybride", "title": "Prépa physique militaire", "tag": "Course, tractions, pompes, abdos", "desc": "Les fondamentaux des tests d’aptitude physique : endurance, tractions, pompes et gainage. La course vient après le renforcement pour apprendre à courir fatigué. Garder toujours 1 à 2 répétitions en réserve : le volume régulier fait progresser plus vite que les séries à l’échec. Vérifier les épreuves exactes du concours visé.", "level": "intermediaire", "dur": 55, "gear": ["traction"], "zone": "full_body", "goals": ["cardio", "full_body"], "sort": 144, "rest": 90, "new": 6, "lines": [
    {"e": "Warm Up", "eq": "bodyweight", "m": "timed", "sets": [{"t": 300, "rest": 0}], "note": "Course facile, cercles de bras, suspension active."},
    {"e": "Pull Up", "eq": "bodyweight", "m": "bodyweight", "sets": [{"r": 4, "rest": 30, "rm": 8, "rpe": 8}, {"r": 4, "rest": 30, "rm": 8, "rpe": 8}, {"r": 4, "rest": 30, "rm": 8, "rpe": 8}, {"r": 4, "rest": 30, "rm": 8, "rpe": 8}], "ss": 1, "note": "Traction assistée ou descente lente si moins de 4 répétitions."},
    {"e": "Push Up", "eq": "bodyweight", "m": "bodyweight", "sets": [{"r": 12, "rest": 30, "rm": 20, "rpe": 8}, {"r": 12, "rest": 30, "rm": 20, "rpe": 8}, {"r": 12, "rest": 30, "rm": 20, "rpe": 8}, {"r": 12, "rest": 30, "rm": 20, "rpe": 8}], "ss": 1},
    {"e": "Sit-ups", "eq": "bodyweight", "m": "bodyweight", "sets": [{"r": 15, "rest": 90, "rm": 20, "rpe": 8}, {"r": 15, "rest": 90, "rm": 20, "rpe": 8}, {"r": 15, "rest": 90, "rm": 20, "rpe": 8}, {"r": 15, "rest": 90, "rm": 20, "rpe": 8}], "ss": 1},
    {"e": "Walking Lunges", "eq": "bodyweight", "m": "bodyweight", "sets": [{"r": 20, "rest": 60, "rpe": 7}, {"r": 20, "rest": 60, "rpe": 7}], "note": "10 de chaque côté."},
    {"e": "Run", "eq": "bodyweight", "m": "cardio", "sets": [{"t": 180, "rest": 90}, {"t": 180, "rest": 90}, {"t": 180, "rest": 90}, {"t": 180, "rest": 90}], "note": "3 min rapides mais contrôlées, 90 s de marche ou de trot."},
    {"e": "Jogging", "eq": "bodyweight", "m": "cardio", "sets": [{"t": 240, "rest": 0}], "note": "Retour au calme."}
  ]},
  {"slug": "etirements-du-soir", "cat": "mobilite", "title": "Étirements du soir", "tag": "20 minutes pour relâcher tout le corps", "desc": "Un tour complet du corps en étirements tenus une minute, du plus actif au plus relâché. Les travaux récents situent le bénéfice maximal autour de 10 minutes par semaine et par muscle : chaque soir compte. Finir par la respiration, lumières basses.", "level": "debutant", "dur": 20, "gear": ["aucun"], "zone": "full_body", "goals": ["mobilite"], "sort": 145, "rest": 10, "lines": [
    {"e": "Doorway Pectoral Stretch", "eq": "bodyweight", "m": "timed", "sets": [{"t": 60, "rest": 10}, {"t": 60, "rest": 10}], "note": "Une série par côté."},
    {"e": "Hip Flexor Stretch", "eq": "bodyweight", "m": "timed", "sets": [{"t": 60, "rest": 10}, {"t": 60, "rest": 10}], "note": "Une série par côté."},
    {"e": "Pigeon Stretch", "eq": "bodyweight", "m": "timed", "sets": [{"t": 60, "rest": 10}, {"t": 60, "rest": 10}], "note": "Une série par côté. Version allongée si le genou tire."},
    {"e": "Lying Hamstring Stretch", "eq": "bodyweight", "m": "timed", "sets": [{"t": 60, "rest": 10}, {"t": 60, "rest": 10}], "note": "Une série par jambe, serviette autour du pied."},
    {"e": "Butterfly Stretch", "eq": "bodyweight", "m": "timed", "sets": [{"t": 60, "rest": 10}, {"t": 60, "rest": 10}]},
    {"e": "Torso rotation stretch", "eq": "bodyweight", "m": "timed", "sets": [{"t": 60, "rest": 10}, {"t": 60, "rest": 10}], "note": "Une série par côté, épaules au sol."},
    {"e": "Child's pose", "eq": "bodyweight", "m": "timed", "sets": [{"t": 60, "rest": 10}]},
    {"e": "Diaphragmatic Breathing", "eq": "bodyweight", "m": "cardio", "sets": [{"t": 180, "rest": 0}], "note": "Allongé, une main sur le ventre. Expiration deux fois plus longue que l’inspiration."}
  ]},
  {"slug": "pull-dos-biceps", "cat": "musculation", "title": "Pull : dos et biceps", "tag": "Largeur, épaisseur, et des épaules solides", "desc": "Un tirage vertical pour la largeur, un tirage horizontal pour l’épaisseur, puis arrière d’épaule et biceps. Initier chaque tirage par les omoplates, pas par les bras. Les tractions sont trop dures ? Les remplacer par le tirage vertical. À combiner avec les séances Push et Legs.", "level": "intermediaire", "dur": 50, "gear": ["salle"], "zone": "haut", "goals": ["prise_masse", "force"], "sort": 150, "rest": 120, "lines": [
    {"e": "Warm Up", "eq": "bodyweight", "m": "timed", "sets": [{"t": 300, "rest": 0}], "note": "Rameur facile, puis suspension active à la barre et rotations d’épaules."},
    {"e": "Pull Up", "eq": "bodyweight", "m": "bodyweight", "sets": [{"r": 6, "rest": 150, "rm": 10, "rpe": 8}, {"r": 6, "rest": 150, "rm": 10, "rpe": 8}, {"r": 6, "rest": 150, "rm": 10, "rpe": 8}, {"r": 6, "rest": 150, "rm": 10, "rpe": 8}], "note": "Départ bras tendus, menton au-dessus de la barre. Lester au-delà de 10."},
    {"e": "Bent Over Row", "eq": "barbell", "m": "weighted", "sets": [{"k": "warmup", "r": 10, "rest": 60}, {"r": 8, "rest": 120, "rm": 10, "rpe": 8}, {"r": 8, "rest": 120, "rm": 10, "rpe": 8}, {"r": 8, "rest": 120, "rm": 10, "rpe": 8}], "note": "Buste stable, barre vers le nombril."},
    {"e": "Seated Row", "eq": "cable", "m": "weighted", "sets": [{"r": 10, "rest": 90, "rm": 12, "rpe": 8}, {"r": 10, "rest": 90, "rm": 12, "rpe": 8}, {"r": 10, "rest": 90, "rm": 12, "rpe": 8}], "note": "Marquer une seconde omoplates serrées."},
    {"e": "Face Pull", "eq": "cable", "m": "weighted", "sets": [{"r": 12, "rest": 60, "rm": 15, "rpe": 8}, {"r": 12, "rest": 60, "rm": 15, "rpe": 8}, {"r": 12, "rest": 60, "rm": 15, "rpe": 8}], "note": "Tirer la corde vers le front, coudes hauts."},
    {"e": "Incline Curl", "eq": "dumbbell", "m": "weighted", "sets": [{"r": 10, "rest": 60, "rm": 12, "rpe": 9}, {"r": 10, "rest": 60, "rm": 12, "rpe": 9}, {"r": 10, "rest": 60, "rm": 12, "rpe": 9}], "note": "Bras derrière le buste, sans balancer."},
    {"e": "Hammer Curl", "eq": "dumbbell", "m": "weighted", "sets": [{"r": 10, "rest": 60, "rm": 12, "rpe": 9}, {"r": 10, "rest": 60, "rm": 12, "rpe": 9}]}
  ]},
  {"slug": "jambes-sans-materiel", "cat": "poids-du-corps", "title": "Jambes sans matériel", "tag": "L’unilatéral remplace la barre", "desc": "Sans charge, travailler une jambe à la fois est la meilleure façon de rester efficace. Descentes lentes, amplitude complète et courts repos. Le nordic curl demande de caler ses chevilles sous un meuble lourd : freiner la descente, puis repousser le sol avec les mains.", "level": "intermediaire", "dur": 30, "gear": ["aucun"], "zone": "bas", "goals": ["prise_masse", "full_body"], "sort": 151, "rest": 60, "lines": [
    {"e": "Warm Up", "eq": "bodyweight", "m": "timed", "sets": [{"t": 180, "rest": 0}], "note": "Squats, fentes et ponts fessiers sans charge."},
    {"e": "Bulgarian Split Squat", "eq": "bodyweight", "m": "bodyweight", "sets": [{"r": 8, "rest": 60, "rm": 12, "rpe": 8}, {"r": 8, "rest": 60, "rm": 12, "rpe": 8}, {"r": 8, "rest": 60, "rm": 12, "rpe": 8}], "note": "Par jambe, pied arrière sur une chaise."},
    {"e": "Single Leg RDL", "eq": "bodyweight", "m": "bodyweight", "sets": [{"r": 8, "rest": 60, "rpe": 8}, {"r": 8, "rest": 60, "rpe": 8}, {"r": 8, "rest": 60, "rpe": 8}], "note": "8 par jambe, bassin de face, main au mur si besoin."},
    {"e": "Nordic Curl", "eq": "bodyweight", "m": "bodyweight", "sets": [{"r": 3, "rest": 75, "rm": 6, "rpe": 8}, {"r": 3, "rest": 75, "rm": 6, "rpe": 8}, {"r": 3, "rest": 75, "rm": 6, "rpe": 8}], "note": "Freiner la descente le plus longtemps possible."},
    {"e": "Wall-sit", "eq": "bodyweight", "m": "timed", "sets": [{"t": 45, "rest": 45}, {"t": 45, "rest": 45}]},
    {"e": "Calf raises, one legged", "eq": "bodyweight", "m": "bodyweight", "sets": [{"r": 12, "rest": 30, "rm": 15, "rpe": 8}, {"r": 12, "rest": 30, "rm": 15, "rpe": 8}], "note": "Par jambe, sur le bord d’une marche."}
  ]},
  {"slug": "tabata-4-blocs", "cat": "hiit", "title": "Tabata 4 blocs", "tag": "4 × 4 minutes, tout le corps, sans matériel", "desc": "Quatre blocs Tabata de 4 minutes avec une minute de repos entre chaque, la structure mesurée par l’American Council on Exercise : environ 86 % de la fréquence cardiaque max en moyenne. Deux exercices alternent dans chaque bloc. Partir à 8/10 plutôt qu’à fond pour tenir les quatre blocs.", "level": "intermediaire", "dur": 25, "gear": ["aucun"], "zone": "full_body", "goals": ["cardio", "seche"], "sort": 152, "rest": 10, "feat": true, "lines": [
    {"e": "Warm Up", "eq": "bodyweight", "m": "timed", "sets": [{"t": 300, "rest": 0}], "note": "Course sur place légère, squats, fentes et pompes lentes."},
    {"e": "High knees", "eq": "bodyweight", "m": "timed", "sets": [{"t": 20, "rest": 10}, {"t": 20, "rest": 10}, {"t": 20, "rest": 10}, {"t": 20, "rest": 10}], "ss": 1, "note": "Appuis légers sur l’avant du pied."},
    {"e": "Push Up", "eq": "bodyweight", "m": "timed", "sets": [{"t": 20, "rest": 10}, {"t": 20, "rest": 10}, {"t": 20, "rest": 10}, {"t": 20, "rest": 60}], "ss": 1, "note": "Passer sur les genoux avant que le bassin ne s’affaisse."},
    {"e": "Squat Jumps", "eq": "bodyweight", "m": "timed", "sets": [{"t": 20, "rest": 10}, {"t": 20, "rest": 10}, {"t": 20, "rest": 10}, {"t": 20, "rest": 10}], "ss": 2, "note": "Réception souple et silencieuse. Option : squats sans saut."},
    {"e": "Mountain climbers", "eq": "bodyweight", "m": "timed", "sets": [{"t": 20, "rest": 10}, {"t": 20, "rest": 10}, {"t": 20, "rest": 10}, {"t": 20, "rest": 60}], "ss": 2},
    {"e": "4-count burpees", "eq": "bodyweight", "m": "timed", "sets": [{"t": 20, "rest": 10}, {"t": 20, "rest": 10}, {"t": 20, "rest": 10}, {"t": 20, "rest": 10}], "ss": 3, "note": "Option : reculer un pied après l’autre."},
    {"e": "Front Plank", "eq": "bodyweight", "m": "timed", "sets": [{"t": 20, "rest": 10}, {"t": 20, "rest": 10}, {"t": 20, "rest": 10}, {"t": 20, "rest": 60}], "ss": 3},
    {"e": "Alternate back lunges", "eq": "bodyweight", "m": "timed", "sets": [{"t": 20, "rest": 10}, {"t": 20, "rest": 10}, {"t": 20, "rest": 10}, {"t": 20, "rest": 10}], "ss": 4},
    {"e": "Plank Jacks", "eq": "bodyweight", "m": "timed", "sets": [{"t": 20, "rest": 10}, {"t": 20, "rest": 10}, {"t": 20, "rest": 10}, {"t": 20, "rest": 10}], "ss": 4},
    {"e": "Walking", "eq": "bodyweight", "m": "cardio", "sets": [{"t": 120, "rest": 0}], "note": "Retour au calme : marcher jusqu’à retrouver une respiration normale."}
  ]},
  {"slug": "4x4-norvegien", "cat": "cardio", "title": "4 × 4 norvégien", "tag": "La référence pour développer sa VO₂max", "desc": "Quatre efforts de 4 minutes à 90-95 % de la fréquence cardiaque max, avec 3 minutes de récupération active : le protocole de l’équipe norvégienne de Trondheim, l’un des plus étudiés pour la VO₂max. L’effort est dur mais régulier : parler devient impossible, sprinter serait trop. Une à deux fois par semaine, sur terrain plat, en côte ou sur tapis.", "level": "avance", "dur": 45, "gear": ["aucun"], "zone": "bas", "goals": ["cardio"], "sort": 153, "rest": 180, "new": 9, "lines": [
    {"e": "Jogging", "eq": "bodyweight", "m": "cardio", "sets": [{"t": 600, "rest": 0}], "note": "10 min faciles, accélérer légèrement sur la fin."},
    {"e": "Run - Interval Training", "eq": "bodyweight", "m": "cardio", "sets": [{"t": 240, "rest": 180}, {"t": 240, "rest": 180}, {"t": 240, "rest": 180}, {"t": 240, "rest": 180}], "note": "4 min à 90-95 % de FC max. Le cœur met 1 à 2 min à monter : ne pas partir trop vite. Récupérer en trottinant."},
    {"e": "Jogging", "eq": "bodyweight", "m": "cardio", "sets": [{"t": 300, "rest": 0}], "note": "Retour au calme."}
  ]},
  {"slug": "hyrox-demi-simulation", "cat": "hybride", "title": "Demi-simulation Hyrox", "tag": "8 courses, 8 ateliers, la moitié des distances", "desc": "Les huit ateliers dans l’ordre officiel, à moitié distance, avec 500 m de course avant chacun. L’outil idéal pour caler son allure et ses transitions 3 à 6 semaines avant une course. Partir à l’allure visée en compétition, pas plus vite. Le sled pull est remplacé par un tirage horizontal si la salle n’a pas de corde.", "level": "avance", "dur": 50, "gear": ["salle"], "zone": "full_body", "goals": ["cardio", "force"], "sort": 154, "rest": 10, "new": 0, "lines": [
    {"e": "Warm Up", "eq": "bodyweight", "m": "timed", "sets": [{"t": 480, "rest": 0}], "note": "Course progressive, mobilité hanches et épaules, deux accélérations."},
    {"e": "Run", "eq": "other", "m": "cardio", "sets": [{"t": 150, "rest": 10}], "note": "Course 1 sur 8 : 500 m à l’allure visée."},
    {"e": "Ski Machine", "eq": "machine", "m": "cardio", "sets": [{"t": 130, "rest": 10}], "note": "Atelier 1 : 500 m."},
    {"e": "Run", "eq": "other", "m": "cardio", "sets": [{"t": 150, "rest": 10}], "note": "Course 2 sur 8 : 500 m à l’allure visée."},
    {"e": "Sled Push", "eq": "other", "m": "cardio", "sets": [{"t": 75, "rest": 10}], "note": "Atelier 2 : 25 m à la charge de compétition."},
    {"e": "Run", "eq": "other", "m": "cardio", "sets": [{"t": 150, "rest": 10}], "note": "Course 3 sur 8 : 500 m à l’allure visée."},
    {"e": "Seated Row", "eq": "cable", "m": "weighted", "sets": [{"r": 25, "rest": 10, "rpe": 8}], "note": "Atelier 3 : remplace le sled pull (25 m si disponible)."},
    {"e": "Run", "eq": "other", "m": "cardio", "sets": [{"t": 150, "rest": 10}], "note": "Course 4 sur 8 : 500 m à l’allure visée."},
    {"e": "4-count burpees", "eq": "bodyweight", "m": "bodyweight", "sets": [{"r": 20, "rest": 10, "rpe": 8}], "note": "Atelier 4 : 40 m de burpees avec saut en longueur, ou 20 burpees."},
    {"e": "Run", "eq": "other", "m": "cardio", "sets": [{"t": 150, "rest": 10}], "note": "Course 5 sur 8 : 500 m à l’allure visée."},
    {"e": "Indoor Rower", "eq": "machine", "m": "cardio", "sets": [{"t": 125, "rest": 10}], "note": "Atelier 5 : 500 m."},
    {"e": "Run", "eq": "other", "m": "cardio", "sets": [{"t": 150, "rest": 10}], "note": "Course 6 sur 8 : 500 m à l’allure visée."},
    {"e": "Farmer's Carry", "eq": "kettlebell", "m": "loaded_timed", "sets": [{"t": 60, "rest": 10}], "note": "Atelier 6 : 100 m. Repère Open : 2 × 24 kg hommes, 2 × 16 kg femmes."},
    {"e": "Run", "eq": "other", "m": "cardio", "sets": [{"t": 150, "rest": 10}], "note": "Course 7 sur 8 : 500 m à l’allure visée."},
    {"e": "Walking Lunges", "eq": "other", "m": "weighted", "sets": [{"r": 50, "rest": 10, "rpe": 8}], "note": "Atelier 7 : 50 m avec sac. Repère Open : 20 kg hommes, 10 kg femmes."},
    {"e": "Run", "eq": "other", "m": "cardio", "sets": [{"t": 150, "rest": 10}], "note": "Course 8 sur 8 : 500 m à l’allure visée."},
    {"e": "Wall balls", "eq": "other", "m": "weighted", "sets": [{"r": 50, "rest": 60, "rpe": 8}], "note": "Atelier 8. Repère Open : 6 kg hommes, 4 kg femmes."},
    {"e": "Walking", "eq": "bodyweight", "m": "cardio", "sets": [{"t": 300, "rest": 0}], "note": "Retour au calme."}
  ]},
  {"slug": "hanches-ouvertes", "cat": "mobilite", "title": "Hanches ouvertes", "tag": "Vers le squat profond et le grand écart", "desc": "Un travail plus poussé pour gagner durablement en amplitude : des positions actives pour contrôler, des étirements longs pour gagner. Compter 6 à 8 semaines à raison de deux séances. Toujours s’échauffer, et rester loin de la douleur au genou et à l’aine.", "level": "intermediaire", "dur": 25, "gear": ["aucun"], "zone": "bas", "goals": ["mobilite"], "sort": 155, "rest": 15, "new": 4, "lines": [
    {"e": "Warm Up", "eq": "bodyweight", "m": "timed", "sets": [{"t": 180, "rest": 0}], "note": "Marche, squats lents et balancements de jambes."},
    {"e": "Cossack squat", "eq": "bodyweight", "m": "bodyweight", "sets": [{"r": 6, "rest": 45, "rpe": 6}, {"r": 6, "rest": 45, "rpe": 6}], "note": "6 de chaque côté en alternant, talon au sol."},
    {"e": "Frog Stretch", "eq": "bodyweight", "m": "timed", "sets": [{"t": 75, "rest": 15}, {"t": 75, "rest": 15}], "note": "Reculer les hanches doucement, dos plat."},
    {"e": "Shinbox IR Stretch", "eq": "bodyweight", "m": "timed", "sets": [{"t": 60, "rest": 10}, {"t": 60, "rest": 10}], "note": "Une série par côté."},
    {"e": "Pigeon Stretch", "eq": "bodyweight", "m": "timed", "sets": [{"t": 60, "rest": 10}, {"t": 60, "rest": 10}, {"t": 60, "rest": 10}, {"t": 60, "rest": 10}], "note": "Deux séries par côté."},
    {"e": "Rear-foot-elevated Hip Flexor Stretch", "eq": "bodyweight", "m": "timed", "sets": [{"t": 60, "rest": 10}, {"t": 60, "rest": 10}, {"t": 60, "rest": 10}, {"t": 60, "rest": 10}], "note": "Deux séries par côté, coussin sous le genou."},
    {"e": "Seated Pancake Good Morning", "eq": "bodyweight", "m": "bodyweight", "sets": [{"r": 10, "rest": 30, "rpe": 6}, {"r": 10, "rest": 30, "rpe": 6}], "note": "Jambes écartées, basculer le bassin vers l’avant."},
    {"e": "Horse Stance (Side Splits)", "eq": "bodyweight", "m": "timed", "sets": [{"t": 30, "rest": 30}, {"t": 30, "rest": 30}], "note": "Position active : cuisses à l’horizontale, buste droit."}
  ]},
  {"slug": "legs-jambes-completes", "cat": "musculation", "title": "Legs : jambes complètes", "tag": "Quadriceps, ischios, fessiers et mollets", "desc": "Squat, charnière de hanche et travail unilatéral : les trois piliers d’une séance de jambes complète. Récupérer vraiment entre les séries lourdes, la qualité du squat en dépend. Garder 2 répétitions en réserve sur le squat et le soulevé de terre roumain. À combiner avec les séances Push et Pull.", "level": "intermediaire", "dur": 50, "gear": ["salle"], "zone": "bas", "goals": ["prise_masse", "force"], "sort": 160, "rest": 120, "lines": [
    {"e": "Warm Up", "eq": "bodyweight", "m": "timed", "sets": [{"t": 300, "rest": 0}], "note": "Vélo facile, squats sans charge et fentes."},
    {"e": "Squat", "eq": "barbell", "m": "weighted", "sets": [{"k": "warmup", "r": 8, "rest": 60}, {"k": "warmup", "r": 5, "rest": 60}, {"k": "warmup", "r": 3, "rest": 60}, {"r": 6, "rest": 180, "rm": 8, "rpe": 8}, {"r": 6, "rest": 180, "rm": 8, "rpe": 8}, {"r": 6, "rest": 180, "rm": 8, "rpe": 8}, {"r": 6, "rest": 180, "rm": 8, "rpe": 8}], "note": "Genoux dans l’axe des pieds, amplitude maîtrisée."},
    {"e": "Romanian Deadlift", "eq": "barbell", "m": "weighted", "sets": [{"k": "warmup", "r": 8, "rest": 60}, {"r": 8, "rest": 120, "rm": 10, "rpe": 8}, {"r": 8, "rest": 120, "rm": 10, "rpe": 8}, {"r": 8, "rest": 120, "rm": 10, "rpe": 8}], "note": "Dos plat, barre au contact des cuisses."},
    {"e": "Bulgarian Split Squat", "eq": "dumbbell", "m": "weighted", "sets": [{"r": 8, "rest": 90, "rm": 10, "rpe": 8}, {"r": 8, "rest": 90, "rm": 10, "rpe": 8}], "note": "Par jambe, pied arrière sur le banc."},
    {"e": "Leg Curl", "eq": "machine", "m": "weighted", "sets": [{"r": 10, "rest": 75, "rm": 12, "rpe": 9}, {"r": 10, "rest": 75, "rm": 12, "rpe": 9}, {"r": 10, "rest": 75, "rm": 12, "rpe": 9}], "note": "Descente lente sur 3 secondes."},
    {"e": "Calf Raise", "eq": "machine", "m": "weighted", "sets": [{"r": 10, "rest": 60, "rm": 15, "rpe": 9}, {"r": 10, "rest": 60, "rm": 15, "rpe": 9}, {"r": 10, "rest": 60, "rm": 15, "rpe": 9}], "note": "Étirement complet en bas, pause en haut."}
  ]},
  {"slug": "gainage-complet-20", "cat": "poids-du-corps", "title": "Gainage complet", "tag": "Avant, côtés, dos : le tronc à 360°", "desc": "Un tour complet du tronc, avec des maintiens courts et intenses plutôt que de longues minutes passives. Serrer fort, respirer, arrêter dès que la position se dégrade. À placer en fin de séance ou seul, deux à trois fois par semaine.", "level": "intermediaire", "dur": 20, "gear": ["aucun"], "zone": "gainage", "goals": ["gainage"], "sort": 161, "rest": 30, "feat": true, "lines": [
    {"e": "Deadbug", "eq": "bodyweight", "m": "bodyweight", "sets": [{"r": 10, "rest": 30, "rpe": 6}, {"r": 10, "rest": 30, "rpe": 6}], "note": "5 de chaque côté, bas du dos au sol. Sert d’échauffement."},
    {"e": "Hollow Hold", "eq": "bodyweight", "m": "timed", "sets": [{"t": 30, "rest": 30}, {"t": 30, "rest": 30}, {"t": 30, "rest": 30}], "ss": 1},
    {"e": "Reverse Plank", "eq": "bodyweight", "m": "timed", "sets": [{"t": 30, "rest": 45}, {"t": 30, "rest": 45}, {"t": 30, "rest": 45}], "ss": 1, "note": "Hanches hautes, poitrine ouverte."},
    {"e": "Side Plank", "eq": "bodyweight", "m": "timed", "sets": [{"t": 30, "rest": 20}, {"t": 30, "rest": 20}, {"t": 30, "rest": 20}, {"t": 30, "rest": 20}], "note": "Une série par côté, en alternant."},
    {"e": "Plank Reach", "eq": "bodyweight", "m": "timed", "sets": [{"t": 30, "rest": 30}, {"t": 30, "rest": 30}, {"t": 30, "rest": 30}], "note": "Tendre un bras devant sans bouger le bassin."},
    {"e": "Reverse crunch", "eq": "bodyweight", "m": "bodyweight", "sets": [{"r": 10, "rest": 45, "rm": 15, "rpe": 8}, {"r": 10, "rest": 45, "rm": 15, "rpe": 8}, {"r": 10, "rest": 45, "rm": 15, "rpe": 8}], "note": "Enrouler le bassin, redescendre lentement."}
  ]},
  {"slug": "emom-20-poids-du-corps", "cat": "hiit", "title": "EMOM 20 sans matériel", "tag": "100 burpees, pompes et squats sautés à gérer", "desc": "Vingt minutes, quatre exercices, cinq passages chacun. Chaque minute commence par les répétitions prévues, le reste sert à récupérer. S’échauffer 5 minutes avant de lancer le chrono. L’objectif : finir chaque minute en 40 secondes maximum, du premier au dernier tour. Au-delà, retirer 2 à 3 répétitions.", "level": "avance", "dur": 20, "gear": ["aucun"], "zone": "full_body", "goals": ["cardio", "seche"], "sort": 162, "rest": 90, "emom": 20, "lines": [
    {"e": "4-count burpees", "eq": "bodyweight", "m": "bodyweight", "sets": [], "note": "Rythme régulier plutôt que départ rapide.", "reps": 10},
    {"e": "Push Up", "eq": "bodyweight", "m": "bodyweight", "sets": [], "note": "Poitrine près du sol, corps aligné.", "reps": 15},
    {"e": "Squat Jumps", "eq": "bodyweight", "m": "bodyweight", "sets": [], "note": "Réception souple, genoux dans l’axe.", "reps": 15},
    {"e": "Butterfly Sit Up", "eq": "bodyweight", "m": "bodyweight", "sets": [], "note": "Plantes de pieds jointes, dérouler le dos.", "reps": 15}
  ]},
  {"slug": "seuil-3-x-10", "cat": "cardio", "title": "Seuil 3 × 10 minutes", "tag": "Tenir une allure rapide plus longtemps", "desc": "Trois blocs de 10 minutes à une allure « confortablement difficile », proche de celle tenable une heure en course. Quelques mots restent possibles, pas une phrase. Une fois par semaine au maximum, entourée de sorties faciles. La régularité prime : les trois blocs doivent être identiques.", "level": "avance", "dur": 50, "gear": ["aucun"], "zone": "bas", "goals": ["cardio"], "sort": 163, "rest": 120, "lines": [
    {"e": "Jogging", "eq": "bodyweight", "m": "cardio", "sets": [{"t": 600, "rest": 0}], "note": "Échauffement, puis 3 lignes droites progressives."},
    {"e": "Running", "eq": "bodyweight", "m": "cardio", "sets": [{"t": 600, "rest": 120}, {"t": 600, "rest": 120}, {"t": 600, "rest": 60}], "note": "Allure seuil, environ 7 à 8 sur 10. Récupérer 2 min en trottinant."},
    {"e": "Jogging", "eq": "bodyweight", "m": "cardio", "sets": [{"t": 300, "rest": 0}], "note": "Retour au calme."}
  ]},
  {"slug": "upper-haut-du-corps", "cat": "musculation", "title": "Upper : haut du corps", "tag": "Autant de tirage que de poussée", "desc": "La moitié haute d’un programme Upper/Lower : autant de tirage que de poussée pour des épaules équilibrées. Deux séances Upper et deux Lower par semaine permettent d’atteindre facilement 10 séries hebdomadaires par muscle, le repère des recommandations ACSM 2026 pour la prise de muscle.", "level": "intermediaire", "dur": 55, "gear": ["salle"], "zone": "haut", "goals": ["prise_masse"], "sort": 170, "rest": 90, "lines": [
    {"e": "Warm Up", "eq": "bodyweight", "m": "timed", "sets": [{"t": 300, "rest": 0}], "note": "Rotations d’épaules, pompes lentes et tirages légers."},
    {"e": "Bench Press", "eq": "barbell", "m": "weighted", "sets": [{"k": "warmup", "r": 8, "rest": 60}, {"k": "warmup", "r": 4, "rest": 60}, {"r": 6, "rest": 150, "rm": 8, "rpe": 8}, {"r": 6, "rest": 150, "rm": 8, "rpe": 8}, {"r": 6, "rest": 150, "rm": 8, "rpe": 8}]},
    {"e": "Bent Over Row", "eq": "barbell", "m": "weighted", "sets": [{"k": "warmup", "r": 8, "rest": 60}, {"r": 6, "rest": 150, "rm": 8, "rpe": 8}, {"r": 6, "rest": 150, "rm": 8, "rpe": 8}, {"r": 6, "rest": 150, "rm": 8, "rpe": 8}], "note": "Même charge de travail que la poussée : l’équilibre protège les épaules."},
    {"e": "Incline Bench Press", "eq": "dumbbell", "m": "weighted", "sets": [{"r": 8, "rest": 90, "rm": 12, "rpe": 8}, {"r": 8, "rest": 90, "rm": 12, "rpe": 8}]},
    {"e": "Lat Pulldown", "eq": "cable", "m": "weighted", "sets": [{"r": 8, "rest": 90, "rm": 12, "rpe": 8}, {"r": 8, "rest": 90, "rm": 12, "rpe": 8}]},
    {"e": "Lateral Raise", "eq": "dumbbell", "m": "weighted", "sets": [{"r": 12, "rest": 45, "rm": 15, "rpe": 9}, {"r": 12, "rest": 45, "rm": 15, "rpe": 9}, {"r": 12, "rest": 45, "rm": 15, "rpe": 9}], "ss": 1},
    {"e": "Face Pull", "eq": "cable", "m": "weighted", "sets": [{"r": 12, "rest": 60, "rm": 15, "rpe": 9}, {"r": 12, "rest": 60, "rm": 15, "rpe": 9}, {"r": 12, "rest": 60, "rm": 15, "rpe": 9}], "ss": 1},
    {"e": "Bicep Curl", "eq": "dumbbell", "m": "weighted", "sets": [{"r": 10, "rest": 15, "rm": 12, "rpe": 9}, {"r": 10, "rest": 15, "rm": 12, "rpe": 9}], "ss": 2},
    {"e": "Tricep Pushdown", "eq": "cable", "m": "weighted", "sets": [{"r": 10, "rest": 60, "rm": 12, "rpe": 9}, {"r": 10, "rest": 60, "rm": 12, "rpe": 9}], "ss": 2}
  ]},
  {"slug": "full-body-calisthenics", "cat": "poids-du-corps", "title": "Full body calisthenics", "tag": "3 paires d’exercices et un final gainage", "desc": "Inspirée de la routine de référence de la communauté bodyweight : trois paires qui opposent tirage et jambes, poussée et charnière, puis un final gainage. Trois fois par semaine. Quand les 3 séries de 8 passent proprement, choisir une variante plus dure plutôt que d’ajouter des répétitions.", "level": "intermediaire", "dur": 40, "gear": ["traction"], "zone": "full_body", "goals": ["force", "full_body"], "sort": 171, "rest": 75, "lines": [
    {"e": "Warm Up", "eq": "bodyweight", "m": "timed", "sets": [{"t": 300, "rest": 0}], "note": "Mobilité épaules et poignets, squats, suspension active."},
    {"e": "Pull Up", "eq": "bodyweight", "m": "bodyweight", "sets": [{"r": 5, "rest": 60, "rm": 8, "rpe": 8}, {"r": 5, "rest": 60, "rm": 8, "rpe": 8}, {"r": 5, "rest": 60, "rm": 8, "rpe": 8}], "ss": 1},
    {"e": "Split Squat", "eq": "bodyweight", "m": "bodyweight", "sets": [{"r": 8, "rest": 75, "rpe": 8}, {"r": 8, "rest": 75, "rpe": 8}, {"r": 8, "rest": 75, "rpe": 8}], "ss": 1, "note": "8 par jambe, tempo lent. Plus dur : pistol squat."},
    {"e": "Dip", "eq": "bodyweight", "m": "bodyweight", "sets": [{"r": 5, "rest": 60, "rm": 8, "rpe": 8}, {"r": 5, "rest": 60, "rm": 8, "rpe": 8}, {"r": 5, "rest": 60, "rm": 8, "rpe": 8}], "ss": 2, "note": "Barres parallèles ou deux appuis solides."},
    {"e": "Single Leg RDL", "eq": "bodyweight", "m": "bodyweight", "sets": [{"r": 8, "rest": 75, "rpe": 8}, {"r": 8, "rest": 75, "rpe": 8}, {"r": 8, "rest": 75, "rpe": 8}], "ss": 2, "note": "8 par jambe."},
    {"e": "Inverted Rows", "eq": "bodyweight", "m": "bodyweight", "sets": [{"r": 5, "rest": 60, "rm": 8, "rpe": 8}, {"r": 5, "rest": 60, "rm": 8, "rpe": 8}, {"r": 5, "rest": 60, "rm": 8, "rpe": 8}], "ss": 3, "note": "Corps à l’horizontale, pieds surélevés pour durcir."},
    {"e": "Push Up", "eq": "bodyweight", "m": "bodyweight", "sets": [{"r": 5, "rest": 75, "rm": 8, "rpe": 8}, {"r": 5, "rest": 75, "rm": 8, "rpe": 8}, {"r": 5, "rest": 75, "rm": 8, "rpe": 8}], "ss": 3, "note": "Choisir une variante dure : diamant, déclinée ou pseudo planche."},
    {"e": "Hollow Hold", "eq": "bodyweight", "m": "timed", "sets": [{"t": 30, "rest": 45}, {"t": 30, "rest": 45}]}
  ]},
  {"slug": "circuit-metabolique-30", "cat": "hiit", "title": "Circuit métabolique 40/20", "tag": "6 exercices, 4 tours, pour pratiquants réguliers", "desc": "40 secondes d’effort, 20 secondes de repos, six exercices et quatre tours. Le travail alterne jambes, poussée et tronc pour garder le cœur haut sans épuiser un seul muscle. Réservé aux pratiquants réguliers : la technique doit rester propre dans le dernier tour. À placer à 48 heures d’une grosse séance de jambes.", "level": "avance", "dur": 30, "gear": ["aucun"], "zone": "full_body", "goals": ["cardio", "seche"], "sort": 172, "rest": 20, "lines": [
    {"e": "Warm Up", "eq": "bodyweight", "m": "timed", "sets": [{"t": 300, "rest": 0}], "note": "Montées de genoux, squats, fentes avec rotation, pompes lentes."},
    {"e": "4-count burpees", "eq": "bodyweight", "m": "timed", "sets": [{"t": 40, "rest": 20}, {"t": 40, "rest": 20}, {"t": 40, "rest": 20}, {"t": 40, "rest": 20}], "ss": 1},
    {"e": "Lateral Push Off", "eq": "bodyweight", "m": "timed", "sets": [{"t": 40, "rest": 20}, {"t": 40, "rest": 20}, {"t": 40, "rest": 20}, {"t": 40, "rest": 20}], "ss": 1, "note": "Sauts latéraux, stabiliser chaque réception."},
    {"e": "Push Up", "eq": "bodyweight", "m": "timed", "sets": [{"t": 40, "rest": 20}, {"t": 40, "rest": 20}, {"t": 40, "rest": 20}, {"t": 40, "rest": 20}], "ss": 1},
    {"e": "Reverse Lunge", "eq": "bodyweight", "m": "timed", "sets": [{"t": 40, "rest": 20}, {"t": 40, "rest": 20}, {"t": 40, "rest": 20}, {"t": 40, "rest": 20}], "ss": 1, "note": "Alterner les jambes, sans pause en haut."},
    {"e": "Hollow Hold", "eq": "bodyweight", "m": "timed", "sets": [{"t": 40, "rest": 20}, {"t": 40, "rest": 20}, {"t": 40, "rest": 20}, {"t": 40, "rest": 20}], "ss": 1, "note": "Lombaires plaquées au sol. Plier les genoux pour simplifier."},
    {"e": "Mountain climbers", "eq": "bodyweight", "m": "timed", "sets": [{"t": 40, "rest": 20}, {"t": 40, "rest": 20}, {"t": 40, "rest": 20}, {"t": 40, "rest": 20}], "ss": 1, "note": "Terminer le tour en accélérant."}
  ]},
  {"slug": "lower-bas-du-corps", "cat": "musculation", "title": "Lower : bas du corps", "tag": "Soulevé de terre d’abord, quadriceps ensuite", "desc": "La moitié basse d’un programme Upper/Lower. Le soulevé de terre passe en premier, quand le dos est frais, puis la presse prend le relais sans fatiguer les lombaires. Arrêter une série de soulevé de terre dès que le dos s’arrondit.", "level": "intermediaire", "dur": 50, "gear": ["salle"], "zone": "bas", "goals": ["prise_masse", "force"], "sort": 180, "rest": 120, "lines": [
    {"e": "Warm Up", "eq": "bodyweight", "m": "timed", "sets": [{"t": 300, "rest": 0}], "note": "Vélo facile, charnières de hanche et ponts fessiers."},
    {"e": "Deadlift", "eq": "barbell", "m": "weighted", "sets": [{"k": "warmup", "r": 8, "rest": 60}, {"k": "warmup", "r": 5, "rest": 60}, {"k": "warmup", "r": 3, "rest": 60}, {"r": 5, "rest": 180, "rpe": 8}, {"r": 5, "rest": 180, "rpe": 8}, {"r": 5, "rest": 180, "rpe": 8}], "note": "Barre contre les tibias, pousser le sol, dos plat."},
    {"e": "Leg Press", "eq": "machine", "m": "weighted", "sets": [{"k": "warmup", "r": 10, "rest": 60}, {"r": 8, "rest": 120, "rm": 12, "rpe": 8}, {"r": 8, "rest": 120, "rm": 12, "rpe": 8}, {"r": 8, "rest": 120, "rm": 12, "rpe": 8}]},
    {"e": "Walking Lunges", "eq": "dumbbell", "m": "weighted", "sets": [{"r": 10, "rest": 90, "rpe": 8}, {"r": 10, "rest": 90, "rpe": 8}], "note": "10 par jambe, buste droit."},
    {"e": "Leg Curl", "eq": "machine", "m": "weighted", "sets": [{"r": 10, "rest": 75, "rm": 12, "rpe": 9}, {"r": 10, "rest": 75, "rm": 12, "rpe": 9}, {"r": 10, "rest": 75, "rm": 12, "rpe": 9}]},
    {"e": "Hanging Leg Raise", "eq": "bodyweight", "m": "bodyweight", "sets": [{"r": 8, "rest": 60, "rm": 12, "rpe": 8}, {"r": 8, "rest": 60, "rm": 12, "rpe": 8}, {"r": 8, "rest": 60, "rm": 12, "rpe": 8}], "note": "Enrouler le bassin. Genoux fléchis pour simplifier."}
  ]},
  {"slug": "calisthenics-force-avancee", "cat": "poids-du-corps", "title": "Calisthenics force avancée", "tag": "Handstand push-up, front lever, pistol squat", "desc": "Le poids du corps version haute intensité : figures et leviers en premier, quand le système nerveux est frais, puis force. Repos longs, jamais d’échec technique. Prérequis conseillés : 10 tractions strictes, 15 dips et un équilibre contre le mur de 30 secondes.", "level": "avance", "dur": 60, "gear": ["traction"], "zone": "full_body", "goals": ["force"], "sort": 181, "rest": 120, "lines": [
    {"e": "Warm Up", "eq": "bodyweight", "m": "timed", "sets": [{"t": 360, "rest": 0}], "note": "Poignets, épaules, suspension active et équilibre contre le mur."},
    {"e": "Front lever tuck", "eq": "bodyweight", "m": "timed", "sets": [{"t": 12, "rest": 90}, {"t": 12, "rest": 90}, {"t": 12, "rest": 90}, {"t": 12, "rest": 90}], "note": "Bras tendus, dos horizontal. Ouvrir les hanches pour durcir."},
    {"e": "Handstand Push Up", "eq": "bodyweight", "m": "bodyweight", "sets": [{"r": 3, "rest": 150, "rm": 6, "rpe": 8}, {"r": 3, "rest": 150, "rm": 6, "rpe": 8}, {"r": 3, "rest": 150, "rm": 6, "rpe": 8}, {"r": 3, "rest": 150, "rm": 6, "rpe": 8}], "note": "Contre le mur, descente contrôlée."},
    {"e": "Archer Pull Up", "eq": "bodyweight", "m": "bodyweight", "sets": [{"r": 3, "rest": 150, "rm": 5, "rpe": 8}, {"r": 3, "rest": 150, "rm": 5, "rpe": 8}, {"r": 3, "rest": 150, "rm": 5, "rpe": 8}, {"r": 3, "rest": 150, "rm": 5, "rpe": 8}], "note": "Par côté, bras opposé presque tendu."},
    {"e": "Pistol Squat", "eq": "bodyweight", "m": "bodyweight", "sets": [{"r": 5, "rest": 90, "rpe": 8}, {"r": 5, "rest": 90, "rpe": 8}, {"r": 5, "rest": 90, "rpe": 8}], "note": "5 par jambe."},
    {"e": "Dip", "eq": "bodyweight", "m": "bodyweight", "sets": [{"r": 6, "rest": 120, "rm": 10, "rpe": 8}, {"r": 6, "rest": 120, "rm": 10, "rpe": 8}, {"r": 6, "rest": 120, "rm": 10, "rpe": 8}], "note": "Lestés si 10 répétitions passent facilement."},
    {"e": "L-sit", "eq": "bodyweight", "m": "timed", "sets": [{"t": 15, "rest": 60}, {"t": 15, "rest": 60}, {"t": 15, "rest": 60}], "note": "Jambes tendues, épaules basses."}
  ]},
  {"slug": "halteres-bras-epaules", "cat": "musculation", "title": "Bras et épaules en supersets", "tag": "3 supersets, une paire d’haltères, repos courts", "desc": "Trois supersets biceps, triceps et épaules pour compléter une semaine de musculation. Charges modérées, répétitions propres, repos courts : ici, la proximité de l’échec compte plus que le poids. À placer loin d’une grosse séance de développé couché.", "level": "intermediaire", "dur": 30, "gear": ["halteres"], "zone": "haut", "goals": ["prise_masse"], "sort": 190, "rest": 75, "lines": [
    {"e": "Warm Up", "eq": "bodyweight", "m": "timed", "sets": [{"t": 180, "rest": 0}], "note": "Rotations d’épaules et série très légère de chaque mouvement."},
    {"e": "Arnold Press", "eq": "dumbbell", "m": "weighted", "sets": [{"r": 8, "rest": 15, "rm": 12, "rpe": 8}, {"r": 8, "rest": 15, "rm": 12, "rpe": 8}, {"r": 8, "rest": 15, "rm": 12, "rpe": 8}], "ss": 1},
    {"e": "Lateral Raise", "eq": "dumbbell", "m": "weighted", "sets": [{"r": 12, "rest": 75, "rm": 15, "rpe": 9}, {"r": 12, "rest": 75, "rm": 15, "rpe": 9}, {"r": 12, "rest": 75, "rm": 15, "rpe": 9}], "ss": 1},
    {"e": "Hammer Curl", "eq": "dumbbell", "m": "weighted", "sets": [{"r": 8, "rest": 15, "rm": 12, "rpe": 8}, {"r": 8, "rest": 15, "rm": 12, "rpe": 8}, {"r": 8, "rest": 15, "rm": 12, "rpe": 8}], "ss": 2},
    {"e": "Triceps Extension", "eq": "dumbbell", "m": "weighted", "sets": [{"r": 10, "rest": 75, "rm": 12, "rpe": 9}, {"r": 10, "rest": 75, "rm": 12, "rpe": 9}, {"r": 10, "rest": 75, "rm": 12, "rpe": 9}], "ss": 2, "note": "Au-dessus de la tête, coudes fixes."},
    {"e": "Concentration Curl", "eq": "dumbbell", "m": "weighted", "sets": [{"r": 10, "rest": 15, "rm": 12, "rpe": 9}, {"r": 10, "rest": 15, "rm": 12, "rpe": 9}], "ss": 3, "note": "Par bras, montée stricte."},
    {"e": "Tricep Kickback", "eq": "dumbbell", "m": "weighted", "sets": [{"r": 12, "rest": 60, "rm": 15, "rpe": 9}, {"r": 12, "rest": 60, "rm": 15, "rpe": 9}], "ss": 3, "note": "Bras parallèle au sol, extension complète."}
  ]},
  {"slug": "fessiers-ischios-45", "cat": "musculation", "title": "Fessiers et ischios", "tag": "Hip thrust en tête d’affiche", "desc": "Le hip thrust travaille les fessiers en position raccourcie, le soulevé de terre roumain et le squat bulgare en position étirée : ensemble, ils couvrent toute l’amplitude. Marquer une pause d’une seconde en haut de chaque hip thrust, menton rentré, sans cambrer.", "level": "intermediaire", "dur": 45, "gear": ["salle"], "zone": "bas", "goals": ["prise_masse"], "sort": 200, "rest": 90, "new": 3, "lines": [
    {"e": "Warm Up", "eq": "bodyweight", "m": "timed", "sets": [{"t": 240, "rest": 0}], "note": "Ponts fessiers, squats et pas latéraux avec élastique si disponible."},
    {"e": "Hip Thrust", "eq": "barbell", "m": "weighted", "sets": [{"k": "warmup", "r": 12, "rest": 60}, {"k": "warmup", "r": 8, "rest": 60}, {"r": 8, "rest": 120, "rm": 12, "rpe": 8}, {"r": 8, "rest": 120, "rm": 12, "rpe": 8}, {"r": 8, "rest": 120, "rm": 12, "rpe": 8}, {"r": 8, "rest": 120, "rm": 12, "rpe": 8}], "note": "Tibias verticaux en haut, pause d’une seconde."},
    {"e": "Romanian Deadlift", "eq": "dumbbell", "m": "weighted", "sets": [{"r": 8, "rest": 120, "rm": 10, "rpe": 8}, {"r": 8, "rest": 120, "rm": 10, "rpe": 8}, {"r": 8, "rest": 120, "rm": 10, "rpe": 8}]},
    {"e": "Bulgarian Split Squat", "eq": "dumbbell", "m": "weighted", "sets": [{"r": 8, "rest": 90, "rm": 12, "rpe": 8}, {"r": 8, "rest": 90, "rm": 12, "rpe": 8}], "note": "Par jambe, buste légèrement penché pour cibler les fessiers."},
    {"e": "Leg Curl", "eq": "machine", "m": "weighted", "sets": [{"r": 10, "rest": 60, "rm": 15, "rpe": 9}, {"r": 10, "rest": 60, "rm": 15, "rpe": 9}, {"r": 10, "rest": 60, "rm": 15, "rpe": 9}]},
    {"e": "Hip Abduction", "eq": "machine", "m": "weighted", "sets": [{"r": 15, "rest": 45, "rm": 20, "rpe": 9}, {"r": 15, "rest": 45, "rm": 20, "rpe": 9}], "note": "Contrôler le retour."}
  ]},
  {"slug": "force-5x5-seance-a", "cat": "musculation", "title": "Force 5×5 : séance A", "tag": "Squat, développé couché, rowing : l’essentiel", "desc": "Le grand classique de la force : cinq séries de cinq répétitions sur trois mouvements à la barre. Alterner les séances A et B, trois fois par semaine. Si les 25 répétitions passent proprement, ajouter 2,5 kg la fois suivante. Commencer volontairement léger et utiliser les sécurités du rack.", "level": "intermediaire", "dur": 60, "gear": ["barre"], "zone": "full_body", "goals": ["force"], "sort": 210, "rest": 180, "lines": [
    {"e": "Warm Up", "eq": "bodyweight", "m": "timed", "sets": [{"t": 300, "rest": 0}], "note": "Mobilité hanches et chevilles, puis squats à vide."},
    {"e": "Squat", "eq": "barbell", "m": "weighted", "sets": [{"k": "warmup", "r": 8, "rest": 60}, {"k": "warmup", "r": 5, "rest": 60}, {"k": "warmup", "r": 3, "rest": 60}, {"r": 5, "rest": 180, "rpe": 8}, {"r": 5, "rest": 180, "rpe": 8}, {"r": 5, "rest": 180, "rpe": 8}, {"r": 5, "rest": 180, "rpe": 8}, {"r": 5, "rest": 180, "rpe": 8}], "note": "Barres de sécurité réglées juste sous la position basse."},
    {"e": "Bench Press", "eq": "barbell", "m": "weighted", "sets": [{"k": "warmup", "r": 8, "rest": 60}, {"k": "warmup", "r": 4, "rest": 60}, {"r": 5, "rest": 180, "rpe": 8}, {"r": 5, "rest": 180, "rpe": 8}, {"r": 5, "rest": 180, "rpe": 8}, {"r": 5, "rest": 180, "rpe": 8}, {"r": 5, "rest": 180, "rpe": 8}], "note": "Sécurités ou pareur indispensables."},
    {"e": "Bent Over Row", "eq": "barbell", "m": "weighted", "sets": [{"k": "warmup", "r": 6, "rest": 60}, {"r": 5, "rest": 120, "rpe": 8}, {"r": 5, "rest": 120, "rpe": 8}, {"r": 5, "rest": 120, "rpe": 8}, {"r": 5, "rest": 120, "rpe": 8}, {"r": 5, "rest": 120, "rpe": 8}], "note": "Chaque répétition part d’un buste immobile."}
  ]},
  {"slug": "force-5x5-seance-b", "cat": "musculation", "title": "Force 5×5 : séance B", "tag": "Squat, développé militaire, soulevé de terre", "desc": "La seconde moitié du 5×5, à alterner avec la séance A. Le soulevé de terre se limite à une seule série lourde : après cinq séries de squat, elle suffit largement. Ajouter 2,5 kg quand tout passe, et refaire la même charge en cas d’échec.", "level": "intermediaire", "dur": 50, "gear": ["barre"], "zone": "full_body", "goals": ["force"], "sort": 220, "rest": 180, "lines": [
    {"e": "Warm Up", "eq": "bodyweight", "m": "timed", "sets": [{"t": 300, "rest": 0}], "note": "Mobilité hanches et épaules, puis charnières de hanche à vide."},
    {"e": "Squat", "eq": "barbell", "m": "weighted", "sets": [{"k": "warmup", "r": 8, "rest": 60}, {"k": "warmup", "r": 5, "rest": 60}, {"k": "warmup", "r": 3, "rest": 60}, {"r": 5, "rest": 180, "rpe": 8}, {"r": 5, "rest": 180, "rpe": 8}, {"r": 5, "rest": 180, "rpe": 8}, {"r": 5, "rest": 180, "rpe": 8}, {"r": 5, "rest": 180, "rpe": 8}]},
    {"e": "Overhead Press", "eq": "barbell", "m": "weighted", "sets": [{"k": "warmup", "r": 8, "rest": 60}, {"k": "warmup", "r": 4, "rest": 60}, {"r": 5, "rest": 150, "rpe": 8}, {"r": 5, "rest": 150, "rpe": 8}, {"r": 5, "rest": 150, "rpe": 8}, {"r": 5, "rest": 150, "rpe": 8}, {"r": 5, "rest": 150, "rpe": 8}], "note": "Fessiers serrés, passer la tête sous la barre en haut."},
    {"e": "Deadlift", "eq": "barbell", "m": "weighted", "sets": [{"k": "warmup", "r": 5, "rest": 60}, {"k": "warmup", "r": 3, "rest": 60}, {"r": 5, "rest": 180, "rpe": 8}], "note": "Une série lourde et propre. Dos plat du début à la fin."}
  ]},
  {"slug": "force-lourde-bas-du-corps", "cat": "musculation", "title": "Force lourde : squat et terre", "tag": "Triples lourds pour pratiquants confirmés", "desc": "Peu de répétitions, des charges proches de 85 % du maximum et de vrais temps de repos. Pour les pratiquants qui maîtrisent déjà squat et soulevé de terre. Toutes les barres doivent rester rapides : garder 1 à 2 répétitions en réserve et ne jamais chercher l’échec. À faire une fois par semaine, sur 4 à 6 semaines.", "level": "avance", "dur": 55, "gear": ["barre"], "zone": "bas", "goals": ["force"], "sort": 230, "rest": 210, "lines": [
    {"e": "Warm Up", "eq": "bodyweight", "m": "timed", "sets": [{"t": 360, "rest": 0}], "note": "Mobilité hanches et chevilles, squats à vide, sauts légers."},
    {"e": "Squat", "eq": "barbell", "m": "weighted", "sets": [{"k": "warmup", "r": 5, "rest": 60}, {"k": "warmup", "r": 4, "rest": 60}, {"k": "warmup", "r": 3, "rest": 60}, {"k": "warmup", "r": 2, "rest": 60}, {"r": 3, "rest": 210, "rpe": 8}, {"r": 3, "rest": 210, "rpe": 8}, {"r": 3, "rest": 210, "rpe": 8}, {"r": 3, "rest": 210, "rpe": 8}, {"r": 3, "rest": 210, "rpe": 8}], "note": "Environ 80 à 85 % du max, vitesse constante."},
    {"e": "Deadlift", "eq": "barbell", "m": "weighted", "sets": [{"k": "warmup", "r": 4, "rest": 60}, {"k": "warmup", "r": 2, "rest": 60}, {"r": 3, "rest": 210, "rpe": 8}, {"r": 3, "rest": 210, "rpe": 8}, {"r": 3, "rest": 210, "rpe": 8}], "note": "Repositionner le dos avant chaque répétition."},
    {"e": "Front Squat", "eq": "barbell", "m": "weighted", "sets": [{"r": 6, "rest": 150, "rpe": 7}, {"r": 6, "rest": 150, "rpe": 7}], "note": "Plus léger : coudes hauts, buste vertical."},
    {"e": "Front Plank", "eq": "bodyweight", "m": "timed", "sets": [{"t": 40, "rest": 60}, {"t": 40, "rest": 60}, {"t": 40, "rest": 60}], "note": "Plus dur : avancer les coudes et serrer au maximum."}
  ]},
  {"slug": "dos-epais-avance", "cat": "musculation", "title": "Dos épais, volume avancé", "tag": "19 séries de tirage sous tous les angles", "desc": "Une séance spécialisée pour un dos en retard : tractions lestées, rowing lourd puis câbles pour accumuler du volume sans surcharger les lombaires. Utiliser des sangles si la poigne lâche avant le dos. À intégrer 4 à 6 semaines, en réduisant le volume des autres séances de tirage.", "level": "avance", "dur": 55, "gear": ["salle"], "zone": "haut", "goals": ["prise_masse", "force"], "sort": 240, "rest": 120, "lines": [
    {"e": "Warm Up", "eq": "bodyweight", "m": "timed", "sets": [{"t": 300, "rest": 0}], "note": "Rameur facile, suspension active et tirages légers."},
    {"e": "Pull Up", "eq": "bodyweight", "m": "bodyweight", "sets": [{"k": "warmup", "r": 5, "rest": 60}, {"r": 5, "rest": 150, "rm": 8, "rpe": 8}, {"r": 5, "rest": 150, "rm": 8, "rpe": 8}, {"r": 5, "rest": 150, "rm": 8, "rpe": 8}, {"r": 5, "rest": 150, "rm": 8, "rpe": 8}], "note": "Lestées si 8 répétitions passent facilement."},
    {"e": "Pendelay Rows", "eq": "barbell", "m": "weighted", "sets": [{"k": "warmup", "r": 8, "rest": 60}, {"r": 6, "rest": 150, "rm": 8, "rpe": 8}, {"r": 6, "rest": 150, "rm": 8, "rpe": 8}, {"r": 6, "rest": 150, "rm": 8, "rpe": 8}, {"r": 6, "rest": 150, "rm": 8, "rpe": 8}], "note": "Barre posée au sol entre chaque répétition."},
    {"e": "Incline Chest-Supported Row", "eq": "dumbbell", "m": "weighted", "sets": [{"r": 8, "rest": 90, "rm": 12, "rpe": 9}, {"r": 8, "rest": 90, "rm": 12, "rpe": 9}, {"r": 8, "rest": 90, "rm": 12, "rpe": 9}], "note": "Poitrine sur le banc, zéro élan."},
    {"e": "Straight-Arm Pulldown", "eq": "cable", "m": "weighted", "sets": [{"r": 12, "rest": 60, "rm": 15, "rpe": 9}, {"r": 12, "rest": 60, "rm": 15, "rpe": 9}, {"r": 12, "rest": 60, "rm": 15, "rpe": 9}], "ss": 1},
    {"e": "Reverse Fly", "eq": "dumbbell", "m": "weighted", "sets": [{"r": 12, "rest": 75, "rm": 15, "rpe": 9}, {"r": 12, "rest": 75, "rm": 15, "rpe": 9}, {"r": 12, "rest": 75, "rm": 15, "rpe": 9}], "ss": 1},
    {"e": "Shrug", "eq": "dumbbell", "m": "weighted", "sets": [{"r": 10, "rest": 75, "rm": 12, "rpe": 9}, {"r": 10, "rest": 75, "rm": 12, "rpe": 9}]}
  ]}
]$seances$;
  collections jsonb := $collections$[
  {"slug": "bonnes-resolutions", "kicker": "Janvier", "title": "Bonnes résolutions", "subtitle": "9 séances accessibles pour repartir en douceur", "color": "#397059", "starts": null, "ends": "2027-02-01", "sort": 5, "items": ["premiers-pas-sans-materiel", "marche-course-debutant", "full-body-fondations-45", "reveil-en-mouvement", "tabata-sans-saut", "full-body-machines", "velo-endurance-douce", "dos-solide-mcgill", "full-body-halteres-maison"]},
  {"slug": "objectif-hyrox", "kicker": "Objectif course", "title": "En route pour Hyrox", "subtitle": "De l’initiation à la demi-simulation", "color": "#a34b26", "starts": "2027-02-01", "ends": "2027-05-01", "sort": 6, "items": ["hyrox-initiation", "course-renfo-debutant", "4x4-norvegien", "force-puis-moteur", "rameur-5-x-500", "jambes-sans-materiel", "hyrox-demi-simulation"]},
  {"slug": "courir-au-printemps", "kicker": "Printemps", "title": "Courir au printemps", "subtitle": "De la marche-course au seuil", "color": "#8c5b12", "starts": "2027-03-15", "ends": "2027-06-15", "sort": 7, "items": ["marche-course-debutant", "course-renfo-debutant", "zone-2-course-45", "10-20-30-course", "4x4-norvegien", "seuil-3-x-10", "jambes-apres-course"]},
  {"slug": "seances-de-vacances", "kicker": "Été", "title": "Séances de vacances", "subtitle": "Rien à mettre dans la valise", "color": "#3b6899", "starts": "2027-06-15", "ends": "2027-09-01", "sort": 8, "items": ["chambre-hotel-20", "circuit-express-7-minutes", "jambes-sans-materiel", "pompes-cap-sur-30", "tabata-sans-saut", "course-renfo-debutant", "reveil-en-mouvement"]},
  {"slug": "reprise-de-rentree", "kicker": "Rentrée", "title": "Reprendre à la rentrée", "subtitle": "Retrouver le rythme en quelques semaines", "color": "#397059", "starts": "2027-09-01", "ends": "2027-10-15", "sort": 9, "items": ["full-body-machines", "full-body-fondations-45", "muscu-express-20", "velo-endurance-douce", "zone-2-course-45", "gainage-complet-20", "hanches-et-bas-du-dos"]},
  {"slug": "sans-materiel-partout", "kicker": "Partout", "title": "Sans matériel, partout", "subtitle": "À la maison, au parc ou à l’hôtel", "color": "#3b6899", "starts": null, "ends": null, "sort": 20, "items": ["premiers-pas-sans-materiel", "chambre-hotel-20", "gainage-complet-20", "tabata-4-blocs", "jambes-sans-materiel", "pompes-cap-sur-30", "emom-20-poids-du-corps", "etirements-du-soir"]},
  {"slug": "vingt-minutes-chrono", "kicker": "Pressé ?", "title": "20 minutes chrono", "subtitle": "Des séances complètes, 20 minutes au plus", "color": "#a34b26", "starts": null, "ends": null, "sort": 30, "items": ["muscu-express-20", "circuit-express-7-minutes", "emom-15-halteres", "tabata-sans-saut", "chambre-hotel-20", "gainage-complet-20", "pause-bureau-nuque-epaules"]},
  {"slug": "push-pull-legs", "kicker": "Programme", "title": "Le split Push Pull Legs", "subtitle": "3 séances à enchaîner sur la semaine", "color": "#4a3a22", "starts": null, "ends": null, "sort": 40, "items": ["push-pectoraux-epaules-triceps", "pull-dos-biceps", "legs-jambes-completes"]},
  {"slug": "cap-sur-la-force", "kicker": "Force", "title": "Cap sur la force", "subtitle": "Peu de répétitions, de vraies progressions", "color": "#4a3a22", "starts": null, "ends": null, "sort": 50, "items": ["force-5x5-seance-a", "force-5x5-seance-b", "objectif-premiere-traction", "force-lourde-bas-du-corps", "calisthenics-force-avancee", "force-puis-moteur"]},
  {"slug": "recuperer-et-bouger-mieux", "kicker": "Récupération", "title": "Récupérer, bouger mieux", "subtitle": "Souplesse, dos et respiration", "color": "#a24955", "starts": null, "ends": null, "sort": 60, "items": ["reveil-en-mouvement", "hanches-et-bas-du-dos", "dos-solide-mcgill", "jambes-apres-course", "pause-bureau-nuque-epaules", "etirements-du-soir", "hanches-ouvertes"]}
]$collections$;
  session jsonb;
  line jsonb;
  item record;
  missing text;
  template_id uuid;
  line_id uuid;
  published timestamptz := now();
BEGIN
  FOR session IN SELECT value FROM jsonb_array_elements(sessions) LOOP
    CONTINUE WHEN EXISTS (
      SELECT 1 FROM public.catalog_session_templates WHERE slug = session ->> 'slug'
    );

    SELECT string_agg(DISTINCT l.value ->> 'e', ', ')
    INTO missing
    FROM jsonb_array_elements(session -> 'lines') AS l
    WHERE NOT EXISTS (
      SELECT 1 FROM public.exercises AS x
      WHERE x.is_public = true AND x.created_by IS NULL AND x.name = l.value ->> 'e'
    );

    IF missing IS NOT NULL THEN
      RAISE WARNING 'catalog session % skipped, missing exercises: %', session ->> 'slug', missing;
      CONTINUE;
    END IF;

    INSERT INTO public.workout_templates (
      user_id, name, default_rest_seconds, session_mode, emom_interval_seconds, emom_total_minutes
    )
    VALUES (
      NULL,
      session ->> 'title',
      (session ->> 'rest')::int,
      CASE WHEN session ? 'emom' THEN 'emom' ELSE 'circuit' END,
      CASE WHEN session ? 'emom' THEN 60 END,
      (session ->> 'emom')::int
    )
    RETURNING id INTO template_id;

    FOR item IN
      SELECT value, ordinality FROM jsonb_array_elements(session -> 'lines') WITH ORDINALITY
    LOOP
      line := item.value;

      INSERT INTO public.workout_template_exercises (
        template_id, exercise_id, sort_order, superset_id, default_rest_seconds,
        target_reps, emom_group_id, equipment, tracking_mode, notes
      )
      SELECT
        template_id,
        x.id,
        item.ordinality::int - 1,
        (line ->> 'ss')::int,
        COALESCE(
          -- Repos des séries de travail, pas celui des séries d'échauffement.
          (
            SELECT (s.value ->> 'rest')::int
            FROM jsonb_array_elements(line -> 'sets') WITH ORDINALITY AS s
            WHERE COALESCE(s.value ->> 'k', 'normal') <> 'warmup'
            ORDER BY s.ordinality
            LIMIT 1
          ),
          (session ->> 'rest')::int
        ),
        (line ->> 'reps')::int,
        (line ->> 'g')::int,
        line ->> 'eq',
        line ->> 'm',
        line ->> 'note'
      FROM public.exercises AS x
      WHERE x.is_public = true AND x.created_by IS NULL AND x.name = line ->> 'e'
      ORDER BY x.id
      LIMIT 1
      RETURNING id INTO line_id;

      INSERT INTO public.workout_template_sets (
        template_exercise_id, set_index, reps, reps_max, duration_seconds,
        rest_seconds, target_rpe, set_type
      )
      SELECT
        line_id,
        s.ordinality::int - 1,
        (s.value ->> 'r')::int,
        (s.value ->> 'rm')::int,
        (s.value ->> 't')::int,
        (s.value ->> 'rest')::int,
        (s.value ->> 'rpe')::numeric,
        COALESCE(s.value ->> 'k', 'normal')
      FROM jsonb_array_elements(line -> 'sets') WITH ORDINALITY AS s;
    END LOOP;

    -- Quelques secondes d'écart : le rail « Nouveautés » ouvre sur une sélection variée
    -- (`new`), puis suit l'ordre du catalogue, au lieu d'un ordre arbitraire.
    INSERT INTO public.catalog_session_templates (
      slug, title_fr, tagline_fr, description_fr, level, duration_minutes, goal_tags,
      source_workout_template_id, is_published, sort_order, category_slug, equipment,
      focus_area, is_featured, published_at
    )
    VALUES (
      session ->> 'slug',
      session ->> 'title',
      session ->> 'tag',
      session ->> 'desc',
      session ->> 'level',
      (session ->> 'dur')::int,
      ARRAY(SELECT jsonb_array_elements_text(session -> 'goals')),
      template_id,
      true,
      (session ->> 'sort')::int,
      -- Catégorie renommée ou supprimée depuis l'admin : séance publiée sans catégorie.
      (SELECT c.slug FROM public.catalog_categories AS c WHERE c.slug = session ->> 'cat'),
      ARRAY(SELECT jsonb_array_elements_text(session -> 'gear')),
      session ->> 'zone',
      COALESCE((session ->> 'feat')::boolean, false),
      published - make_interval(secs => COALESCE((session ->> 'new')::int, (session ->> 'sort')::int))
    );
  END LOOP;

  FOR session IN SELECT value FROM jsonb_array_elements(collections) LOOP
    CONTINUE WHEN EXISTS (
      SELECT 1 FROM public.catalog_collections WHERE slug = session ->> 'slug'
    );

    INSERT INTO public.catalog_collections (
      slug, title_fr, subtitle_fr, kicker_fr, color, starts_at, ends_at, is_published, sort_order
    )
    VALUES (
      session ->> 'slug',
      session ->> 'title',
      session ->> 'subtitle',
      session ->> 'kicker',
      session ->> 'color',
      (session ->> 'starts')::timestamp AT TIME ZONE 'Europe/Paris',
      (session ->> 'ends')::timestamp AT TIME ZONE 'Europe/Paris',
      true,
      (session ->> 'sort')::int
    );

    INSERT INTO public.catalog_collection_items (collection_slug, template_slug, sort_order)
    SELECT session ->> 'slug', i.value, i.ordinality::int * 10
    FROM jsonb_array_elements_text(session -> 'items') WITH ORDINALITY AS i
    JOIN public.catalog_session_templates AS c ON c.slug = i.value;
  END LOOP;
END;
$migration$;

-- Les deux premières séances officielles : seulement ce que l'admin n'a pas déjà renseigné.
UPDATE public.catalog_session_templates
SET
  category_slug = COALESCE(
    category_slug,
    (SELECT slug FROM public.catalog_categories WHERE slug = 'musculation')
  ),
  equipment = CASE WHEN equipment = '{}' THEN ARRAY['halteres'] ELSE equipment END,
  focus_area = COALESCE(
    focus_area,
    CASE slug WHEN 'full-body-debutant-30' THEN 'full_body' ELSE 'haut' END
  ),
  tagline_fr = COALESCE(
    tagline_fr,
    CASE slug
      WHEN 'full-body-debutant-30' THEN '3 mouvements pour reprendre avec des haltères'
      ELSE 'Épaules, dos et bras aux haltères'
    END
  )
WHERE slug IN ('full-body-debutant-30', 'haut-du-corps-intermediaire-40');
