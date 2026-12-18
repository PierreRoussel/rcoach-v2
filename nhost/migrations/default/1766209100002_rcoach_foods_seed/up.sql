-- Catalogue générique RCoach : aliments courants des sportifs absents de CIQUAL.
--
-- VALEURS NUTRITIONNELLES = MOYENNES GÉNÉRIQUES, pour 100 g, arrondies : ordre de grandeur
-- des étiquettes usuelles du commerce (produits nature, sans marque). Elles ne remplacent
-- pas l'étiquette d'un produit précis (code-barres / Open Food Facts).
-- Contrôle : kcal ≈ 4 × protéines + 4 × glucides + 9 × lipides (± 10 %, fibres et polyols
-- non détaillés). Portion par défaut alignée sur src/lib/nutrition/standard-portions.ts.
--
-- Idempotent : clé `catalog_slug` (index unique partiel) + ON CONFLICT DO NOTHING ; une
-- ligne déjà présente n'est jamais réécrite (les journaux figent leurs macros de toute façon).

INSERT INTO public.foods (
  catalog_slug,
  name,
  calories,
  protein_g,
  carbs_g,
  fat_g,
  sugar_g,
  saturated_fat_g,
  salt_g,
  serving_size_g,
  serving_label,
  source,
  user_id
)
SELECT
  v.catalog_slug,
  v.name,
  v.calories,
  v.protein_g,
  v.carbs_g,
  v.fat_g,
  v.sugar_g,
  v.saturated_fat_g,
  v.salt_g,
  v.serving_size_g,
  v.serving_label,
  'rcoach'::public.food_source,
  NULL::uuid
FROM (
  VALUES
    -- slug, nom, kcal, protéines, glucides, lipides, sucres, AG saturés, sel, portion (g),
    -- libellé de la portion (nom court : l'app affiche « dose (30 g) »)
    -- Protéines en poudre
    ('whey-concentree-nature', 'Whey concentrée, poudre nature (protéine de lactosérum)', 390, 75, 8, 6, 6, 3.5, 0.5, 30, 'dose'),
    ('whey-concentree-aromatisee', 'Whey concentrée, poudre aromatisée (protéine de lactosérum)', 385, 74, 9, 6, 6, 3.5, 0.5, 30, 'dose'),
    ('whey-isolat', 'Whey isolat, poudre nature (protéine de lactosérum)', 370, 88, 3, 1, 2, 0.5, 0.5, 30, 'dose'),
    ('caseine-micellaire', 'Caséine micellaire, poudre nature', 360, 80, 5, 1.5, 4, 1, 0.6, 30, 'dose'),
    ('proteine-pois-isolat', 'Protéine de pois (isolat), poudre nature', 380, 80, 2, 6, 0.5, 1.2, 2, 30, 'dose'),
    ('proteine-soja-isolat', 'Protéine de soja (isolat), poudre nature', 375, 88, 2, 2, 0.5, 0.5, 2.5, 30, 'dose'),
    ('collagene-hydrolyse', 'Collagène hydrolysé (peptides), poudre', 360, 90, 0, 0, 0, 0, 0.5, 10, 'dose'),
    ('gainer', 'Gainer, poudre (glucides et protéines)', 380, 20, 70, 2.5, 15, 1, 0.4, 100, 'dose'),
    ('boisson-recuperation-poudre', 'Boisson de récupération sportive, poudre à diluer', 370, 25, 60, 2.5, 30, 1, 0.8, 50, 'dose'),
    -- Céréales et féculents du sportif
    ('creme-de-riz', 'Crème de riz, poudre (farine de riz précuite)', 365, 7, 80, 1, 0.5, 0.3, 0, 50, 'portion'),
    ('flocons-avoine-instantanes', 'Flocons d''avoine fins instantanés, crus', 370, 13, 60, 7, 1, 1.3, 0, 40, 'portion'),
    ('son-avoine', 'Son d''avoine', 340, 17, 49, 7, 1.5, 1.3, 0, 30, 'portion'),
    ('farine-avoine', 'Farine d''avoine (flocons mixés), crue', 380, 13, 62, 7.5, 1, 1.3, 0, 40, 'portion'),
    ('porridge-lait-demi-ecreme', 'Porridge de flocons d''avoine, préparé au lait demi-écrémé', 95, 4.5, 13, 2.5, 4.5, 1.2, 0.1, 250, 'bol'),
    ('galette-riz', 'Galette de riz soufflé, nature', 385, 8, 81, 3, 0.5, 0.6, 0.1, 8, 'galette'),
    ('galette-mais', 'Galette de maïs soufflé, nature', 385, 8, 80, 3, 0.5, 0.5, 0.1, 8, 'galette'),
    ('pates-lentilles-corail', 'Pâtes de lentilles corail, crues', 340, 25, 50, 2, 2, 0.3, 0, 80, 'portion crue'),
    ('pates-pois-chiches', 'Pâtes de pois chiches, crues', 350, 21, 54, 6, 2.5, 0.7, 0, 80, 'portion crue'),
    -- Oléagineux en purée (100 % fruits à coque, sans sucre ni huile ajoutés)
    ('beurre-cacahuete-100', 'Beurre de cacahuète 100 %, sans sucre ajouté', 610, 26, 12, 50, 5, 9, 0, 15, 'c. à soupe'),
    ('beurre-cacahuete-poudre', 'Beurre de cacahuète en poudre (dégraissé)', 440, 45, 35, 12, 8, 2, 0.5, 15, 'portion'),
    ('puree-amande-complete', 'Purée d''amande complète 100 %', 630, 22, 8, 55, 4, 4.5, 0, 15, 'c. à soupe'),
    ('puree-noisette', 'Purée de noisette 100 %', 650, 15, 7, 61, 4, 4.5, 0, 15, 'c. à soupe'),
    ('puree-cajou', 'Purée de noix de cajou 100 %', 600, 18, 25, 48, 6, 9, 0, 15, 'c. à soupe'),
    -- Produits laitiers et œufs
    ('skyr-nature', 'Skyr nature, 0 % MG', 62, 11, 4, 0.2, 4, 0.1, 0.1, 150, 'pot'),
    ('skyr-fruits', 'Skyr aux fruits, 0 % MG', 80, 9, 10, 0.2, 9.5, 0.1, 0.1, 150, 'pot'),
    ('fromage-blanc-0', 'Fromage blanc nature, 0 % MG', 47, 7.5, 4, 0.1, 4, 0.1, 0.1, 100, 'pot'),
    ('yaourt-grec-0', 'Yaourt à la grecque nature, 0 % MG', 57, 10, 4, 0.2, 4, 0.1, 0.1, 125, 'pot'),
    ('blanc-oeuf-liquide', 'Blanc d''œuf liquide, pasteurisé', 48, 10.5, 0.7, 0.2, 0.7, 0, 0.4, 30, 'blanc d''œuf'),
    ('boisson-lactee-proteinee', 'Boisson lactée protéinée, prête à boire', 55, 8, 5, 0.3, 5, 0.2, 0.2, 250, 'bouteille 250 ml'),
    ('dessert-lacte-proteine', 'Dessert lacté protéiné (type pudding)', 80, 10, 6, 1.5, 5, 1, 0.2, 200, 'pot'),
    -- Snacks protéinés
    ('barre-proteinee', 'Barre protéinée', 370, 32, 35, 12, 5, 6, 0.6, 60, 'barre'),
    ('cookie-proteine', 'Cookie protéiné', 420, 25, 45, 16, 15, 6, 0.8, 60, 'cookie'),
    ('pate-tartiner-proteinee', 'Pâte à tartiner protéinée, cacao noisette', 520, 20, 30, 35, 5, 5, 0.3, 15, 'c. à soupe'),
    -- Nutrition de l'effort
    ('barre-energetique', 'Barre énergétique (effort)', 370, 6, 70, 7, 30, 2, 0.3, 40, 'barre'),
    ('gel-energetique', 'Gel énergétique (effort)', 270, 0, 67, 0, 30, 0, 0.3, 40, 'gel'),
    ('boisson-isotonique-poudre', 'Boisson isotonique, poudre à diluer', 380, 0, 94, 0, 50, 0, 1.5, 35, 'dose'),
    ('boisson-isotonique-prete', 'Boisson isotonique, prête à boire', 26, 0, 6.5, 0, 6, 0, 0.12, 500, 'bidon 500 ml'),
    ('maltodextrine', 'Maltodextrine, poudre', 380, 0, 95, 0, 5, 0, 0, 30, 'dose'),
    ('dextrose', 'Dextrose (glucose), poudre', 365, 0, 91, 0, 91, 0, 0, 30, 'dose'),
    -- Compléments sans apport énergétique
    ('creatine-monohydrate', 'Créatine monohydrate, poudre', 0, 0, 0, 0, 0, 0, 0, 5, 'dose')
) AS v(
  catalog_slug,
  name,
  calories,
  protein_g,
  carbs_g,
  fat_g,
  sugar_g,
  saturated_fat_g,
  salt_g,
  serving_size_g,
  serving_label
)
-- Après un down partiel (aliment déjà journalisé, donc conservé sans slug) : pas de doublon.
WHERE NOT EXISTS (
  SELECT 1
  FROM public.foods existing
  WHERE existing.source = 'rcoach'
    AND existing.name = v.name
)
ON CONFLICT (catalog_slug) WHERE catalog_slug IS NOT NULL DO NOTHING;
