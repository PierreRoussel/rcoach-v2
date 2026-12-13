import type { AeoHowTo } from '@/content/marketing/aeo'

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
    ],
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
    ],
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
    ],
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