import type { AeoHowTo } from '@/content/marketing/aeo'
import type { CalculatorExampleInput } from '@/lib/marketing/calculator-method'

export type CalculatorToolId = 'bmr' | 'dej' | 'img'

export type CalculatorToolContent = {
  id: CalculatorToolId
  path: string
  title: string
  metaDescription: string
  keywords: string
  eyebrow: string
  headline: string
  description: string
  faq: Array<{ question: string; answer: string }>
  howTo: AeoHowTo
  method: CalculatorMethodContent
}

/** Section « Comment est-ce calculé ? » : formule réellement appliquée par le formulaire. */
export type CalculatorMethodContent = {
  intro: string
  formulas: Array<{ label: string; expression: string }>
  variables: string[]
  /** Affiche le tableau des coefficients d’activité (lu dans `ACTIVITY_MULTIPLIERS`). */
  showActivityTable: boolean
  /** Profil de l’exemple chiffré ; les valeurs sont calculées avec les fonctions du formulaire. */
  example: CalculatorExampleInput
  limits: string[]
  sources: string[]
  related: Array<{ label: string; to: string }>
}

export const CALCULATORS_HUB = {
  path: '/outils',
  title: 'Calculateurs fitness gratuits',
  metaDescription:
    'Calculateurs en ligne gratuits : métabolisme de base (BMR), dépense énergétique journalière (DEJ / TDEE) et estimation masse grasse (IMG). Sans compte.',
  keywords: 'calculateur fitness, BMR, DEJ, TDEE, masse grasse, métabolisme',
  eyebrow: 'Outils',
  headline: 'Calculateurs nutrition & composition',
  description:
    'Estimez votre métabolisme, vos besoins caloriques et un pourcentage de masse grasse — directement dans le navigateur, sans créer de compte.',
} as const

export const CALCULATOR_TOOLS: CalculatorToolContent[] = [
  {
    id: 'bmr',
    path: '/outils/bmr',
    title: 'Calculateur métabolisme de base (BMR)',
    metaDescription:
      'Calculez votre BMR (métabolisme de base) avec la formule Mifflin-St Jeor. Outil gratuit, résultat instantané, sans compte.',
    keywords: 'calculateur métabolisme de base, BMR, Mifflin-St Jeor',
    eyebrow: 'BMR',
    headline: 'Métabolisme de base (BMR)',
    description:
      'Estimation des calories brûlées au repos, selon Mifflin-St Jeor. Utile pour fixer un point de départ avant d’ajuster selon votre activité.',
    faq: [
      {
        question: 'Qu’est-ce que le BMR ?',
        answer:
          'Le BMR (basal metabolic rate) correspond à l’énergie dépensée au repos pour les fonctions vitales. Ce calculateur utilise Mifflin-St Jeor, une formule courante en nutrition sportive.',
      },
      {
        question: 'BMR et TDEE : quelle différence ?',
        answer:
          'Le BMR ignore l’activité physique. La DEJ (TDEE) multiplie le BMR par un facteur d’activité. Utilisez notre calculateur DEJ pour l’entretien calorique journalier.',
      },
      {
        question: 'Quelle formule utilise ce calculateur BMR ?',
        answer:
          'L’équation de Mifflin-St Jeor : 10 × poids (kg) + 6,25 × taille (cm) − 5 × âge (ans), plus 5 pour un homme ou moins 161 pour une femme. Exemple : un homme de 30 ans, 175 cm et 75 kg obtient environ 1 699 kcal par jour.',
      },
      {
        question: 'Faut-il manger son BMR pour maigrir ?',
        answer:
          'Non. Le BMR ne couvre que le repos. Pour perdre du poids, on part plutôt de la DEJ (BMR × activité) et on retire un déficit modéré, en surveillant l’évolution du poids moyen sur plusieurs semaines.',
      },
    ],
    method: {
      intro:
        'Le calculateur applique l’équation de Mifflin-St Jeor, publiée en 1990. Elle estime la dépense énergétique au repos à partir de quatre données : sexe, âge, taille et poids.',
      formulas: [
        { label: 'Homme', expression: 'BMR = 10 × poids (kg) + 6,25 × taille (cm) − 5 × âge (ans) + 5' },
        { label: 'Femme', expression: 'BMR = 10 × poids (kg) + 6,25 × taille (cm) − 5 × âge (ans) − 161' },
      ],
      variables: [
        'Le résultat est arrondi au kilocalorie près.',
        'Plages acceptées : 15 à 100 ans, 100 à 250 cm, 30 à 300 kg.',
        'C’est la même fonction que celle utilisée dans l’application RCoach pour proposer un objectif calorique.',
      ],
      showActivityTable: false,
      example: { sex: 'male', age: 30, heightCm: 175, weightKg: 75 },
      limits: [
        'La formule ne connaît pas votre composition corporelle : à poids égal, une personne très musclée a souvent un métabolisme de repos plus élevé que l’estimation.',
        'Elle a été établie sur des adultes en bonne santé ; elle est moins adaptée aux adolescents, à la grossesse ou à certaines pathologies.',
        'Le BMR n’inclut ni l’activité physique, ni la digestion : ce n’est pas la quantité de calories à manger par jour.',
      ],
      sources: [
        'Mifflin MD, St Jeor ST et al. « A new predictive equation for resting energy expenditure in healthy individuals ». American Journal of Clinical Nutrition, 1990.',
      ],
      related: [
        { label: 'Calculateur DEJ / TDEE', to: '/outils/dej' },
        { label: 'Calculateur de masse grasse (IMG)', to: '/outils/img' },
        { label: 'Maintien calorique : l’estimer avec ses repas et son poids réels', to: '/blog/maintien-calorique-estimation' },
        { label: 'Combien de protéines par jour en musculation ?', to: '/blog/proteines-par-jour-musculation' },
        { label: 'Calculer ses macros pour la sèche ou la prise de masse', to: '/blog/calculer-macros-seche-prise-de-masse' },
        { label: 'Aide : tenir son journal alimentaire', to: '/help/athlete/journal-alimentaire' },
      ],
    },
    howTo: {
      id: 'calc-bmr',
      name: 'Calculer son métabolisme de base (BMR)',
      description: 'Utiliser le calculateur BMR RCoach avec sexe, âge, taille et poids.',
      steps: [
        { name: 'Renseigner le profil', text: 'Indiquez sexe, âge, taille en cm et poids en kg.' },
        { name: 'Lancer le calcul', text: 'Cliquez sur « Calculer » pour afficher le BMR en kcal/jour.' },
        {
          name: 'Interpréter',
          text: 'Le résultat est une estimation : adaptez ensuite selon votre activité (calculateur DEJ) et vos objectifs.',
        },
      ],
    },
  },
  {
    id: 'dej',
    path: '/outils/dej',
    title: 'Calculateur DEJ / TDEE',
    metaDescription:
      'Calculez votre dépense énergétique journalière (DEJ ou TDEE) : BMR × niveau d’activité. Outil gratuit, sans compte.',
    keywords: 'calculateur DEJ, TDEE, dépense énergétique journalière, calories entretien',
    eyebrow: 'DEJ / TDEE',
    headline: 'Dépense énergétique journalière',
    description:
      'Estimez vos besoins caloriques d’entretien (TDEE) à partir de votre BMR et de votre niveau d’activité physique.',
    faq: [
      {
        question: 'DEJ et TDEE : même chose ?',
        answer:
          'Oui, on parle ici de la dépense énergétique journalière totale (Total Daily Energy Expenditure), souvent notée DEJ ou TDEE en français.',
      },
      {
        question: 'Quel niveau d’activité choisir ?',
        answer:
          'Soyez honnête : la plupart des personnes actives 3–5 fois par semaine se situent entre « Modéré » et « Actif ». En cas de doute, testez plusieurs niveaux.',
      },
      {
        question: 'Comment la DEJ est-elle calculée ?',
        answer:
          'DEJ = BMR (Mifflin-St Jeor) × coefficient d’activité : 1,2 sédentaire, 1,375 léger, 1,55 modéré, 1,725 actif, 1,9 très actif. Le résultat est arrondi au kilocalorie près.',
      },
      {
        question: 'Combien manger pour perdre ou prendre du poids ?',
        answer:
          'Le calculateur donne l’entretien. Dans l’application RCoach, l’objectif « perdre » propose la DEJ moins 500 kcal et l’objectif « prendre » la DEJ plus 300 kcal, sans descendre sous 1 200 kcal (femme) ou 1 500 kcal (homme) ni viser plus de 1 % du poids perdu par semaine. Ajustez ensuite selon l’évolution de votre poids.',
      },
      {
        question: 'Pourquoi mon poids ne bouge pas alors que je mange ma DEJ moins 500 kcal ?',
        answer:
          'La DEJ est une estimation : l’erreur courante est de plusieurs centaines de kilocalories, et le poids varie d’un jour à l’autre avec l’eau et le contenu digestif. Comparez des moyennes hebdomadaires sur 2 à 3 semaines avant d’ajuster.',
      },
    ],
    method: {
      intro:
        'La DEJ est le métabolisme de base (équation de Mifflin-St Jeor) multiplié par un coefficient d’activité. Le résultat correspond à l’entretien : aucun déficit ni surplus n’est appliqué.',
      formulas: [
        { label: 'Étape 1', expression: 'BMR = 10 × poids (kg) + 6,25 × taille (cm) − 5 × âge (ans) + 5 (homme) ou − 161 (femme)' },
        { label: 'Étape 2', expression: 'DEJ = BMR × coefficient d’activité' },
      ],
      variables: [
        'Le BMR n’est pas arrondi avant la multiplication ; seule la DEJ finale est arrondie au kilocalorie près.',
        'Le coefficient dépend du niveau d’activité choisi (tableau ci-dessous).',
      ],
      showActivityTable: true,
      example: { sex: 'male', age: 30, heightCm: 175, weightKg: 75, activityLevel: 'moderate' },
      limits: [
        'Le niveau d’activité est l’hypothèse la plus fragile : un écart d’un cran change le résultat de 10 à 15 %. En cas de doute, partez du niveau inférieur.',
        'Les coefficients additionnent tout (travail, marche, sport) : ne comptez pas une seconde fois les calories affichées par une montre.',
        'La DEJ réelle se vérifie sur 2 à 3 semaines : si le poids moyen reste stable en mangeant ce chiffre, c’est votre entretien.',
      ],
      sources: [
        'Mifflin MD, St Jeor ST et al. « A new predictive equation for resting energy expenditure in healthy individuals ». American Journal of Clinical Nutrition, 1990.',
        'Les coefficients 1,2 à 1,9 sont les facteurs d’activité couramment utilisés en nutrition sportive avec ce type d’équation.',
      ],
      related: [
        { label: 'Calculateur BMR', to: '/outils/bmr' },
        { label: 'Calculateur de masse grasse (IMG)', to: '/outils/img' },
        { label: 'Maintien calorique : l’estimer avec ses repas et son poids réels', to: '/blog/maintien-calorique-estimation' },
        { label: 'Calculer ses macros pour la sèche ou la prise de masse', to: '/blog/calculer-macros-seche-prise-de-masse' },
        { label: 'Objectif poids : méthode progressive', to: '/blog/objectif-poids-methode-progressive' },
        { label: 'Aide : tenir son journal alimentaire', to: '/help/athlete/journal-alimentaire' },
      ],
    },
    howTo: {
      id: 'calc-dej',
      name: 'Calculer sa DEJ (TDEE)',
      description: 'Estimer les calories d’entretien avec le calculateur DEJ RCoach.',
      steps: [
        {
          name: 'Profil et activité',
          text: 'Renseignez sexe, âge, taille, poids et votre niveau d’activité habituel.',
        },
        { name: 'Calculer', text: 'Validez pour voir BMR et DEJ en kcal/jour.' },
        {
          name: 'Objectifs',
          text: 'Pour une perte ou prise de poids, créez un compte RCoach pour ajuster déficit ou surplus avec suivi macros.',
        },
      ],
    },
  },
  {
    id: 'img',
    path: '/outils/img',
    title: 'Calculateur masse grasse (IMG %)',
    metaDescription:
      'Estimez votre pourcentage de masse grasse (IMG) avec la formule Deurenberg (BMI + âge). Gratuit, sans compte — estimation indicative.',
    keywords: 'calculateur masse grasse, IMG, pourcentage graisse corporelle',
    eyebrow: 'IMG',
    headline: 'Indice de masse grasse (estimation)',
    description:
      'Formule Deurenberg : estimation du % de masse grasse à partir du BMI, de l’âge et du sexe (sans tour de taille en v1).',
    faq: [
      {
        question: 'Pourquoi pas la méthode US Navy ?',
        answer:
          'La méthode Navy (tours de taille, cou, hanches) est plus précise mais demande plus de mesures. RCoach v1 utilise Deurenberg pour un premier ordre de grandeur ; des méthodes à mensurations pourront suivre.',
      },
      {
        question: 'Fiabilité de l’IMG estimé ?',
        answer:
          'Toute formule sans imagerie médicale reste approximative. Utilisez ce chiffre comme repère, pas comme diagnostic.',
      },
      {
        question: 'Quelle formule utilise ce calculateur de masse grasse ?',
        answer:
          'La formule de Deurenberg : IMG (%) = 1,2 × IMC + 0,23 × âge − 10,8 × S − 5,4, avec S = 1 pour un homme et 0 pour une femme. Le résultat est borné entre 2 et 75 % puis arrondi.',
      },
      {
        question: 'Pourquoi le résultat est-il trop élevé pour un sportif musclé ?',
        answer:
          'La formule part de l’IMC, qui augmente avec le muscle comme avec la graisse. Chez un pratiquant de musculation, elle surestime donc souvent la masse grasse : suivez plutôt l’évolution du tour de taille et du poids.',
      },
    ],
    method: {
      intro:
        'Le calculateur applique la formule de Deurenberg (1991), qui estime le pourcentage de masse grasse à partir de l’indice de masse corporelle (IMC), de l’âge et du sexe. Aucune mensuration n’est nécessaire.',
      formulas: [
        { label: 'IMC', expression: 'IMC = poids (kg) ÷ taille (m)²' },
        { label: 'IMG', expression: 'IMG (%) = 1,2 × IMC + 0,23 × âge (ans) − 10,8 × S − 5,4' },
      ],
      variables: [
        'S vaut 1 pour un homme et 0 pour une femme.',
        'Le résultat est borné entre 2 % et 75 %, puis arrondi à l’unité.',
      ],
      showActivityTable: false,
      example: { sex: 'male', age: 30, heightCm: 175, weightKg: 75 },
      limits: [
        'La formule part de l’IMC : elle ne distingue pas le muscle de la graisse. Elle surestime souvent la masse grasse des personnes très musclées.',
        'Elle a été établie sur des adultes ; elle est moins fiable chez les adolescents et les personnes âgées.',
        'Pour suivre une évolution, comparez des mesures faites dans les mêmes conditions (poids le matin, tour de taille) plutôt qu’une seule estimation.',
      ],
      sources: [
        'Deurenberg P, Weststrate JA, Seidell JC. « Body mass index as a measure of body fatness: age- and sex-specific prediction formulas ». British Journal of Nutrition, 1991.',
      ],
      related: [
        { label: 'Macros et sèche : garder la performance', to: '/blog/macros-seche-performance' },
        { label: 'Nutrition et prise de masse musculaire', to: '/blog/conseils-nutrition-prise-de-masse' },
        { label: 'Objectif poids : méthode progressive', to: '/blog/objectif-poids-methode-progressive' },
        { label: 'Calculateur DEJ / TDEE', to: '/outils/dej' },
        { label: 'Calculateur métabolisme de base (BMR)', to: '/outils/bmr' },
      ],
    },
    howTo: {
      id: 'calc-img',
      name: 'Estimer son pourcentage de masse grasse',
      description: 'Calculateur IMG Deurenberg sur RCoach (sexe, âge, taille, poids).',
      steps: [
        { name: 'Saisir les données', text: 'Indiquez sexe, âge, taille et poids.' },
        { name: 'Calculer', text: 'Obtenez un IMG % arrondi et le BMI associé.' },
        {
          name: 'Compléter',
          text: 'Pour un suivi dans le temps (poids, macros), enregistrez vos données dans RCoach.',
        },
      ],
    },
  },
]

export function getCalculatorTool(id: CalculatorToolId) {
  const tool = CALCULATOR_TOOLS.find((item) => item.id === id)
  if (!tool) {
    throw new Error(`Unknown calculator: ${id}`)
  }
  return tool
}