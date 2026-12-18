-- Catalogue générique RCoach (aliments de sportifs absents de CIQUAL : whey, caséine…).
-- Migration isolée : une valeur d'enum ajoutée ne peut pas être utilisée dans la même
-- transaction (même schéma que 1742400000000_food_source_ciqual).
ALTER TYPE public.food_source ADD VALUE IF NOT EXISTS 'rcoach';
