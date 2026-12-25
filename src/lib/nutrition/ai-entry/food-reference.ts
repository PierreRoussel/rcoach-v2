/**
 * Référentiel commun texte / photo : l'IA choisit une clé, l'app charge l'aliment
 * du catalogue correspondant. À clé et poids égaux, les kcal sont identiques.
 * Partagé avec les fonctions Nhost : module pur, aucun import `@/`.
 *
 * Les kcal affichées viennent toujours de la ligne `foods` ; les valeurs attendues
 * (`food-reference.expected.json`) ne servent qu'aux tests et à
 * `scripts/check-food-reference.ts`.
 */
export type FoodReferenceGroup =
  | 'feculent'
  | 'pain'
  | 'petit_dejeuner'
  | 'proteine'
  | 'laitier'
  | 'legume'
  | 'fruit'
  | 'matiere_grasse'
  | 'sauce'
  | 'encas'
  | 'plat'
  | 'boisson'

export type FoodPortionSize = 'petite' | 'normale' | 'grande'

export type FoodReference = {
  key: string
  /** Exactement un des deux identifiants. */
  ciqualCode?: string
  catalogSlug?: string
  /** Libellé de recherche : alternatives, et secours si la ligne manque en base. */
  canonicalQuery: string
  /** Poids d'une unité (1 œuf = 50 g), null si l'aliment ne se compte pas. */
  unitG: number | null
  /** Petite, normale, grande (g). */
  portionsG: readonly [number, number, number]
  group: FoodReferenceGroup
}

/** Huile ajoutée depuis la revue (« Huile ou beurre ajouté ? »). */
export const OIL_REFERENCE_KEY = 'huile'

export const FOOD_REFERENCES: readonly FoodReference[] = [
  { key: 'riz_blanc', ciqualCode: '9104', canonicalQuery: 'riz blanc cuit', unitG: null, portionsG: [100, 150, 250], group: 'feculent' },
  { key: 'riz_complet', ciqualCode: '9103', canonicalQuery: 'riz complet cuit', unitG: null, portionsG: [100, 150, 250], group: 'feculent' },
  { key: 'pates', ciqualCode: '9811', canonicalQuery: 'pâtes sèches cuites', unitG: null, portionsG: [120, 200, 300], group: 'feculent' },
  { key: 'pates_completes', ciqualCode: '9871', canonicalQuery: 'pâtes blé complet cuites', unitG: null, portionsG: [120, 200, 300], group: 'feculent' },
  { key: 'quinoa', ciqualCode: '9341', canonicalQuery: 'quinoa cuit', unitG: null, portionsG: [100, 150, 250], group: 'feculent' },
  { key: 'semoule', ciqualCode: '9683', canonicalQuery: 'semoule couscous cuite', unitG: null, portionsG: [100, 150, 250], group: 'feculent' },
  { key: 'nouilles_sautees', ciqualCode: '9085', canonicalQuery: 'nouilles asiatiques cuisinées', unitG: null, portionsG: [200, 300, 400], group: 'plat' },
  { key: 'pomme_de_terre', ciqualCode: '4048', canonicalQuery: 'pomme de terre cuite', unitG: 150.0, portionsG: [100, 200, 300], group: 'feculent' },
  { key: 'puree', ciqualCode: '4047', canonicalQuery: 'purée de pomme de terre', unitG: null, portionsG: [120, 200, 300], group: 'feculent' },
  { key: 'frites', ciqualCode: '4032', canonicalQuery: 'frites', unitG: null, portionsG: [80, 150, 220], group: 'feculent' },
  { key: 'pommes_de_terre_sautees', ciqualCode: '4015', canonicalQuery: 'pomme de terre poêlée', unitG: null, portionsG: [100, 200, 300], group: 'feculent' },
  { key: 'patate_douce', ciqualCode: '4102', canonicalQuery: 'patate douce cuite', unitG: 150.0, portionsG: [100, 200, 300], group: 'feculent' },
  { key: 'gnocchi', ciqualCode: '25510', canonicalQuery: 'gnocchi pomme de terre cuit', unitG: null, portionsG: [120, 200, 300], group: 'feculent' },
  { key: 'lentilles', ciqualCode: '20360', canonicalQuery: 'lentille cuite', unitG: null, portionsG: [100, 150, 250], group: 'feculent' },
  { key: 'pois_chiches', ciqualCode: '20532', canonicalQuery: 'pois chiche', unitG: null, portionsG: [60, 120, 200], group: 'feculent' },
  { key: 'haricots_rouges', ciqualCode: '20524', canonicalQuery: 'haricot rouge', unitG: null, portionsG: [60, 120, 200], group: 'feculent' },
  { key: 'mais', ciqualCode: '20066', canonicalQuery: 'maïs doux', unitG: null, portionsG: [40, 80, 140], group: 'feculent' },
  { key: 'pain', ciqualCode: '7000', canonicalQuery: 'pain', unitG: 40.0, portionsG: [40, 60, 100], group: 'pain' },
  { key: 'baguette', catalogSlug: 'baguette', canonicalQuery: 'baguette', unitG: 250.0, portionsG: [40, 60, 125], group: 'pain' },
  { key: 'pain_complet', ciqualCode: '7110', canonicalQuery: 'pain complet', unitG: 40.0, portionsG: [40, 60, 100], group: 'pain' },
  { key: 'pain_de_mie', ciqualCode: '7200', canonicalQuery: 'pain de mie', unitG: 25.0, portionsG: [25, 50, 75], group: 'pain' },
  { key: 'pain_burger', ciqualCode: '7259', canonicalQuery: 'pain burger', unitG: 80.0, portionsG: [60, 80, 100], group: 'pain' },
  { key: 'flocons_avoine', ciqualCode: '32140', canonicalQuery: 'flocons d\'avoine', unitG: null, portionsG: [30, 40, 80], group: 'petit_dejeuner' },
  { key: 'porridge', ciqualCode: '9313', canonicalQuery: 'flocons d\'avoine cuits à l\'eau', unitG: null, portionsG: [150, 250, 350], group: 'petit_dejeuner' },
  { key: 'muesli', ciqualCode: '32004', canonicalQuery: 'muesli', unitG: null, portionsG: [30, 45, 80], group: 'petit_dejeuner' },
  { key: 'croissant', ciqualCode: '7615', canonicalQuery: 'croissant', unitG: 50.0, portionsG: [40, 50, 70], group: 'petit_dejeuner' },
  { key: 'pain_au_chocolat', ciqualCode: '7730', canonicalQuery: 'pain au chocolat', unitG: 65.0, portionsG: [50, 65, 80], group: 'petit_dejeuner' },
  { key: 'crepe', ciqualCode: '23799', canonicalQuery: 'crêpe nature', unitG: 40.0, portionsG: [40, 80, 120], group: 'petit_dejeuner' },
  { key: 'poulet_blanc', ciqualCode: '36018', canonicalQuery: 'poulet filet grillé', unitG: 120.0, portionsG: [80, 120, 180], group: 'proteine' },
  { key: 'poulet_cuisse', ciqualCode: '36006', canonicalQuery: 'poulet cuisse cuite', unitG: 130.0, portionsG: [90, 130, 200], group: 'proteine' },
  { key: 'dinde', ciqualCode: '36306', canonicalQuery: 'dinde escalope grillée', unitG: 120.0, portionsG: [80, 120, 180], group: 'proteine' },
  { key: 'steak_hache', ciqualCode: '6255', canonicalQuery: 'steak haché 15% cuit', unitG: 100.0, portionsG: [80, 100, 150], group: 'proteine' },
  { key: 'steak_hache_5', ciqualCode: '6251', canonicalQuery: 'steak haché 5% cuit', unitG: 100.0, portionsG: [80, 100, 150], group: 'proteine' },
  { key: 'boeuf_steak', ciqualCode: '6200', canonicalQuery: 'steak bifteck grillé', unitG: 130.0, portionsG: [90, 130, 200], group: 'proteine' },
  { key: 'porc', ciqualCode: '28301', canonicalQuery: 'porc rôti cuit', unitG: 120.0, portionsG: [80, 120, 180], group: 'proteine' },
  { key: 'veau', ciqualCode: '6520', canonicalQuery: 'veau escalope cuite', unitG: 120.0, portionsG: [80, 120, 180], group: 'proteine' },
  { key: 'saucisse', ciqualCode: '30005', canonicalQuery: 'chipolata cuite', unitG: 60.0, portionsG: [60, 120, 180], group: 'proteine' },
  { key: 'jambon_blanc', ciqualCode: '28900', canonicalQuery: 'jambon cuit supérieur', unitG: 40.0, portionsG: [40, 80, 120], group: 'proteine' },
  { key: 'jambon_cru', ciqualCode: '28800', canonicalQuery: 'jambon cru', unitG: 20.0, portionsG: [20, 40, 80], group: 'proteine' },
  { key: 'blanc_de_dinde_tranche', ciqualCode: '28964', canonicalQuery: 'blanc de dinde en tranche', unitG: 40.0, portionsG: [40, 80, 120], group: 'proteine' },
  { key: 'bacon_lardons', ciqualCode: '28725', canonicalQuery: 'lardon fumé cuit', unitG: null, portionsG: [30, 50, 80], group: 'proteine' },
  { key: 'nuggets', ciqualCode: '36027', canonicalQuery: 'nuggets poulet', unitG: 18.0, portionsG: [70, 110, 160], group: 'proteine' },
  { key: 'saumon', ciqualCode: '25996', canonicalQuery: 'saumon cuit', unitG: 130.0, portionsG: [90, 130, 180], group: 'proteine' },
  { key: 'saumon_fume', ciqualCode: '26037', canonicalQuery: 'saumon fumé', unitG: 35.0, portionsG: [35, 70, 105], group: 'proteine' },
  { key: 'thon_naturel', ciqualCode: '26039', canonicalQuery: 'thon au naturel', unitG: null, portionsG: [55, 110, 160], group: 'proteine' },
  { key: 'poisson_blanc', ciqualCode: '26249', canonicalQuery: 'poisson blanc cuit', unitG: 130.0, portionsG: [90, 130, 200], group: 'proteine' },
  { key: 'crevettes', ciqualCode: '10101', canonicalQuery: 'crevette cuite', unitG: 8.0, portionsG: [50, 100, 160], group: 'proteine' },
  { key: 'oeuf_dur', ciqualCode: '22010', canonicalQuery: 'oeuf dur', unitG: 50.0, portionsG: [50, 100, 150], group: 'proteine' },
  { key: 'oeuf_au_plat', ciqualCode: '22505', canonicalQuery: 'oeuf au plat', unitG: 50.0, portionsG: [50, 100, 150], group: 'proteine' },
  { key: 'oeufs_brouilles', ciqualCode: '22502', canonicalQuery: 'oeuf brouillé', unitG: 50.0, portionsG: [60, 110, 170], group: 'proteine' },
  { key: 'omelette', ciqualCode: '22500', canonicalQuery: 'omelette nature', unitG: null, portionsG: [80, 120, 180], group: 'proteine' },
  { key: 'tofu', ciqualCode: '20904', canonicalQuery: 'tofu nature', unitG: null, portionsG: [60, 100, 150], group: 'proteine' },
  { key: 'falafel', ciqualCode: '25590', canonicalQuery: 'falafel', unitG: 20.0, portionsG: [60, 100, 160], group: 'proteine' },
  { key: 'emmental', ciqualCode: '12118', canonicalQuery: 'emmental râpé', unitG: null, portionsG: [15, 30, 50], group: 'laitier' },
  { key: 'comte', catalogSlug: 'comte', canonicalQuery: 'comté', unitG: null, portionsG: [20, 30, 50], group: 'laitier' },
  { key: 'mozzarella', ciqualCode: '19590', canonicalQuery: 'mozzarella', unitG: 125.0, portionsG: [40, 60, 125], group: 'laitier' },
  { key: 'feta', ciqualCode: '12066', canonicalQuery: 'feta', unitG: null, portionsG: [25, 40, 70], group: 'laitier' },
  { key: 'parmesan', ciqualCode: '12120', canonicalQuery: 'parmesan', unitG: null, portionsG: [5, 10, 20], group: 'laitier' },
  { key: 'camembert', ciqualCode: '12007', canonicalQuery: 'camembert', unitG: 30.0, portionsG: [20, 30, 60], group: 'laitier' },
  { key: 'fromage_chevre', ciqualCode: '12805', canonicalQuery: 'fromage de chèvre frais', unitG: null, portionsG: [20, 35, 60], group: 'laitier' },
  { key: 'fromage_blanc', ciqualCode: '19646', canonicalQuery: 'fromage blanc nature 2-3%', unitG: 100.0, portionsG: [100, 150, 250], group: 'laitier' },
  { key: 'yaourt_nature', ciqualCode: '19593', canonicalQuery: 'yaourt nature', unitG: 125.0, portionsG: [125, 125, 250], group: 'laitier' },
  { key: 'yaourt_grec', ciqualCode: '19860', canonicalQuery: 'yaourt à la grecque nature', unitG: 150.0, portionsG: [100, 150, 250], group: 'laitier' },
  { key: 'skyr', catalogSlug: 'skyr-nature', canonicalQuery: 'skyr nature', unitG: 150.0, portionsG: [100, 150, 250], group: 'laitier' },
  { key: 'lait_demi_ecreme', ciqualCode: '19041', canonicalQuery: 'lait demi-écrémé', unitG: null, portionsG: [100, 200, 300], group: 'laitier' },
  { key: 'salade_verte', ciqualCode: '20031', canonicalQuery: 'laitue crue', unitG: null, portionsG: [30, 60, 100], group: 'legume' },
  { key: 'tomate', ciqualCode: '20276', canonicalQuery: 'tomate crue', unitG: 100.0, portionsG: [60, 100, 200], group: 'legume' },
  { key: 'concombre', ciqualCode: '20019', canonicalQuery: 'concombre cru', unitG: null, portionsG: [50, 100, 150], group: 'legume' },
  { key: 'carottes_crues', ciqualCode: '20009', canonicalQuery: 'carotte crue', unitG: 80.0, portionsG: [50, 80, 150], group: 'legume' },
  { key: 'carottes_cuites', ciqualCode: '20353', canonicalQuery: 'carotte cuite', unitG: null, portionsG: [80, 150, 220], group: 'legume' },
  { key: 'haricots_verts', ciqualCode: '20030', canonicalQuery: 'haricot vert cuit', unitG: null, portionsG: [80, 150, 220], group: 'legume' },
  { key: 'brocoli', ciqualCode: '20351', canonicalQuery: 'brocoli cuit', unitG: null, portionsG: [80, 150, 220], group: 'legume' },
  { key: 'courgette', ciqualCode: '20021', canonicalQuery: 'courgette cuite', unitG: null, portionsG: [80, 150, 220], group: 'legume' },
  { key: 'aubergine', ciqualCode: '20002', canonicalQuery: 'aubergine cuite', unitG: null, portionsG: [80, 150, 220], group: 'legume' },
  { key: 'poivron', ciqualCode: '19999', canonicalQuery: 'poivron cuit', unitG: null, portionsG: [50, 100, 150], group: 'legume' },
  { key: 'epinards', ciqualCode: '20027', canonicalQuery: 'épinard cuit', unitG: null, portionsG: [80, 150, 220], group: 'legume' },
  { key: 'petits_pois', ciqualCode: '20037', canonicalQuery: 'petits pois cuits', unitG: null, portionsG: [60, 120, 200], group: 'legume' },
  { key: 'champignons', catalogSlug: 'champignon-cuit', canonicalQuery: 'champignon cuit', unitG: null, portionsG: [40, 80, 150], group: 'legume' },
  { key: 'oignon', ciqualCode: '20035', canonicalQuery: 'oignon cuit', unitG: null, portionsG: [20, 40, 80], group: 'legume' },
  { key: 'ratatouille', ciqualCode: '25018', canonicalQuery: 'ratatouille', unitG: null, portionsG: [100, 180, 280], group: 'legume' },
  { key: 'banane', ciqualCode: '13005', canonicalQuery: 'banane', unitG: 120.0, portionsG: [90, 120, 150], group: 'fruit' },
  { key: 'pomme', ciqualCode: '13039', canonicalQuery: 'pomme crue', unitG: 150.0, portionsG: [120, 150, 200], group: 'fruit' },
  { key: 'poire', ciqualCode: '13037', canonicalQuery: 'poire crue', unitG: 150.0, portionsG: [120, 150, 200], group: 'fruit' },
  { key: 'orange', catalogSlug: 'orange', canonicalQuery: 'orange', unitG: 150.0, portionsG: [120, 150, 200], group: 'fruit' },
  { key: 'fraises', ciqualCode: '13014', canonicalQuery: 'fraise crue', unitG: 15.0, portionsG: [80, 150, 250], group: 'fruit' },
  { key: 'myrtilles', ciqualCode: '13028', canonicalQuery: 'myrtille crue', unitG: null, portionsG: [40, 80, 150], group: 'fruit' },
  { key: 'raisin', ciqualCode: '13395', canonicalQuery: 'raisin cru', unitG: null, portionsG: [60, 120, 200], group: 'fruit' },
  { key: 'ananas', ciqualCode: '13002', canonicalQuery: 'ananas cru', unitG: null, portionsG: [80, 120, 200], group: 'fruit' },
  { key: 'avocat', catalogSlug: 'avocat', canonicalQuery: 'avocat', unitG: 150.0, portionsG: [50, 75, 150], group: 'fruit' },
  { key: 'huile', catalogSlug: 'huile-olive', canonicalQuery: 'huile d\'olive', unitG: null, portionsG: [5, 10, 20], group: 'matiere_grasse' },
  { key: 'beurre', ciqualCode: '16400', canonicalQuery: 'beurre doux', unitG: null, portionsG: [5, 10, 20], group: 'matiere_grasse' },
  { key: 'creme', ciqualCode: '19410', canonicalQuery: 'crème 30% épaisse', unitG: null, portionsG: [15, 30, 60], group: 'matiere_grasse' },
  { key: 'mayonnaise', ciqualCode: '11054', canonicalQuery: 'mayonnaise', unitG: null, portionsG: [10, 20, 40], group: 'matiere_grasse' },
  { key: 'vinaigrette', ciqualCode: '11110', canonicalQuery: 'vinaigrette', unitG: null, portionsG: [10, 20, 40], group: 'matiere_grasse' },
  { key: 'pesto', ciqualCode: '11179', canonicalQuery: 'pesto', unitG: null, portionsG: [15, 30, 60], group: 'matiere_grasse' },
  { key: 'ketchup', ciqualCode: '11008', canonicalQuery: 'ketchup', unitG: null, portionsG: [10, 20, 40], group: 'sauce' },
  { key: 'sauce_soja', ciqualCode: '11104', canonicalQuery: 'sauce soja', unitG: null, portionsG: [5, 10, 20], group: 'sauce' },
  { key: 'houmous', ciqualCode: '25621', canonicalQuery: 'houmous', unitG: null, portionsG: [25, 50, 100], group: 'sauce' },
  { key: 'guacamole', ciqualCode: '25620', canonicalQuery: 'guacamole', unitG: null, portionsG: [25, 50, 100], group: 'sauce' },
  { key: 'amandes', ciqualCode: '15042', canonicalQuery: 'amande grillée', unitG: 1.2, portionsG: [15, 30, 50], group: 'encas' },
  { key: 'noix', ciqualCode: '15005', canonicalQuery: 'noix cerneau', unitG: 5.0, portionsG: [15, 30, 50], group: 'encas' },
  { key: 'cacahuetes', ciqualCode: '15053', canonicalQuery: 'cacahuète grillée', unitG: null, portionsG: [15, 30, 60], group: 'encas' },
  { key: 'beurre_de_cacahuete', ciqualCode: '15202', canonicalQuery: 'beurre de cacahuète', unitG: null, portionsG: [10, 20, 40], group: 'encas' },
  { key: 'chocolat_noir', ciqualCode: '31074', canonicalQuery: 'chocolat noir 70%', unitG: 10.0, portionsG: [10, 20, 40], group: 'encas' },
  { key: 'chips', ciqualCode: '4004', canonicalQuery: 'chips', unitG: null, portionsG: [25, 50, 100], group: 'encas' },
  { key: 'miel', ciqualCode: '31008', canonicalQuery: 'miel', unitG: null, portionsG: [7, 15, 30], group: 'encas' },
  { key: 'confiture', ciqualCode: '31024', canonicalQuery: 'confiture de fraise', unitG: null, portionsG: [10, 20, 40], group: 'encas' },
  { key: 'pates_bolognaise', ciqualCode: '25085', canonicalQuery: 'pâtes à la bolognaise', unitG: null, portionsG: [200, 300, 450], group: 'plat' },
  { key: 'pates_carbonara', ciqualCode: '25135', canonicalQuery: 'pâtes à la carbonara', unitG: null, portionsG: [200, 300, 450], group: 'plat' },
  { key: 'lasagnes', ciqualCode: '25081', canonicalQuery: 'lasagnes à la viande', unitG: null, portionsG: [200, 300, 450], group: 'plat' },
  { key: 'hachis_parmentier', ciqualCode: '25009', canonicalQuery: 'hachis parmentier', unitG: null, portionsG: [200, 300, 450], group: 'plat' },
  { key: 'pizza_margherita', ciqualCode: '25404', canonicalQuery: 'pizza margherita', unitG: 350.0, portionsG: [120, 230, 350], group: 'plat' },
  { key: 'pizza', ciqualCode: '25516', canonicalQuery: 'pizza', unitG: 400.0, portionsG: [130, 260, 400], group: 'plat' },
  { key: 'burger', ciqualCode: '25413', canonicalQuery: 'hamburger', unitG: 220.0, portionsG: [150, 220, 320], group: 'plat' },
  { key: 'cheeseburger', ciqualCode: '25414', canonicalQuery: 'cheeseburger', unitG: 230.0, portionsG: [150, 230, 330], group: 'plat' },
  { key: 'kebab', ciqualCode: '25428', canonicalQuery: 'kebab pita', unitG: 350.0, portionsG: [250, 350, 450], group: 'plat' },
  { key: 'wrap_poulet', ciqualCode: '25647', canonicalQuery: 'wrap poulet', unitG: 200.0, portionsG: [150, 200, 300], group: 'plat' },
  { key: 'sandwich_jambon_beurre', ciqualCode: '25517', canonicalQuery: 'sandwich jambon beurre', unitG: 200.0, portionsG: [130, 200, 280], group: 'plat' },
  { key: 'sandwich_poulet_crudites', ciqualCode: '25476', canonicalQuery: 'sandwich poulet crudités', unitG: 230.0, portionsG: [150, 230, 320], group: 'plat' },
  { key: 'croque_monsieur', ciqualCode: '25547', canonicalQuery: 'croque-monsieur', unitG: 150.0, portionsG: [150, 200, 300], group: 'plat' },
  { key: 'quiche_lorraine', ciqualCode: '25405', canonicalQuery: 'quiche lorraine', unitG: null, portionsG: [100, 150, 220], group: 'plat' },
  { key: 'salade_cesar', ciqualCode: '25628', canonicalQuery: 'salade césar', unitG: null, portionsG: [180, 280, 400], group: 'plat' },
  { key: 'couscous_viande', ciqualCode: '25152', canonicalQuery: 'couscous à la viande', unitG: null, portionsG: [250, 400, 550], group: 'plat' },
  { key: 'chili_con_carne', ciqualCode: '25111', canonicalQuery: 'chili con carne', unitG: null, portionsG: [200, 300, 450], group: 'plat' },
  { key: 'poulet_curry', ciqualCode: '25174', canonicalQuery: 'poulet au curry', unitG: null, portionsG: [150, 250, 350], group: 'plat' },
  { key: 'riz_cantonais', ciqualCode: '25088', canonicalQuery: 'riz cantonais', unitG: null, portionsG: [150, 250, 350], group: 'plat' },
  { key: 'risotto', ciqualCode: '25187', canonicalQuery: 'risotto légumes', unitG: null, portionsG: [180, 280, 400], group: 'plat' },
  { key: 'sushi', ciqualCode: '25456', canonicalQuery: 'sushi maki', unitG: 25.0, portionsG: [150, 250, 350], group: 'plat' },
  { key: 'gratin_dauphinois', ciqualCode: '25056', canonicalQuery: 'gratin dauphinois', unitG: null, portionsG: [120, 200, 300], group: 'plat' },
  { key: 'tartiflette', ciqualCode: '25137', canonicalQuery: 'tartiflette', unitG: null, portionsG: [200, 300, 450], group: 'plat' },
  { key: 'soupe', ciqualCode: '25969', canonicalQuery: 'soupe', unitG: null, portionsG: [200, 300, 400], group: 'plat' },
  { key: 'jus_orange', ciqualCode: '2070', canonicalQuery: 'jus d\'orange', unitG: null, portionsG: [150, 200, 330], group: 'boisson' },
  { key: 'cola', ciqualCode: '18018', canonicalQuery: 'cola sucré', unitG: null, portionsG: [200, 330, 500], group: 'boisson' },
  { key: 'biere', ciqualCode: '5001', canonicalQuery: 'bière', unitG: null, portionsG: [250, 330, 500], group: 'boisson' },
  { key: 'vin_rouge', ciqualCode: '5214', canonicalQuery: 'vin rouge', unitG: null, portionsG: [100, 125, 200], group: 'boisson' },]

const REFERENCES_BY_KEY = new Map(FOOD_REFERENCES.map((reference) => [reference.key, reference]))

export function findFoodReference(key: string | null | undefined): FoodReference | null {
  return (key && REFERENCES_BY_KEY.get(key)) || null
}

export function referencePortionGrams(reference: FoodReference, size: FoodPortionSize | null | undefined) {
  const index = size === 'petite' ? 0 : size === 'grande' ? 2 : 1
  return reference.portionsG[index]
}
