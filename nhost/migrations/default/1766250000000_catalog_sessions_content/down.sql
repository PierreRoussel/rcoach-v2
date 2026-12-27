-- Retire les séances et collections ajoutées ; les copies déjà importées par les utilisateurs restent.
DELETE FROM public.catalog_collections WHERE slug IN (
  'bonnes-resolutions',
  'objectif-hyrox',
  'courir-au-printemps',
  'seances-de-vacances',
  'reprise-de-rentree',
  'sans-materiel-partout',
  'vingt-minutes-chrono',
  'push-pull-legs',
  'cap-sur-la-force',
  'recuperer-et-bouger-mieux'
);

CREATE TEMP TABLE removed_catalog_sources AS
SELECT source_workout_template_id AS id
FROM public.catalog_session_templates
WHERE slug IN (
  'full-body-fondations-45',
  'premiers-pas-sans-materiel',
  'circuit-express-7-minutes',
  'marche-course-debutant',
  'course-renfo-debutant',
  'reveil-en-mouvement',
  'full-body-machines',
  'dos-solide-mcgill',
  'tabata-sans-saut',
  'velo-endurance-douce',
  'hyrox-initiation',
  'pause-bureau-nuque-epaules',
  'full-body-halteres-maison',
  'chambre-hotel-20',
  'emom-15-halteres',
  'zone-2-course-45',
  'kettlebell-force-souffle',
  'hanches-et-bas-du-dos',
  'muscu-express-20',
  'objectif-premiere-traction',
  'hiit-10-x-1-minute',
  '10-20-30-course',
  'force-puis-moteur',
  'jambes-apres-course',
  'push-pectoraux-epaules-triceps',
  'pompes-cap-sur-30',
  'hiit-kettlebell-25',
  'rameur-5-x-500',
  'prepa-militaire',
  'etirements-du-soir',
  'pull-dos-biceps',
  'jambes-sans-materiel',
  'tabata-4-blocs',
  '4x4-norvegien',
  'hyrox-demi-simulation',
  'hanches-ouvertes',
  'legs-jambes-completes',
  'gainage-complet-20',
  'emom-20-poids-du-corps',
  'seuil-3-x-10',
  'upper-haut-du-corps',
  'full-body-calisthenics',
  'circuit-metabolique-30',
  'lower-bas-du-corps',
  'calisthenics-force-avancee',
  'halteres-bras-epaules',
  'fessiers-ischios-45',
  'force-5x5-seance-a',
  'force-5x5-seance-b',
  'force-lourde-bas-du-corps',
  'dos-epais-avance'
);

DELETE FROM public.catalog_session_templates
WHERE source_workout_template_id IN (SELECT id FROM removed_catalog_sources);

DELETE FROM public.workout_templates
WHERE user_id IS NULL AND id IN (SELECT id FROM removed_catalog_sources);

DROP TABLE removed_catalog_sources;
