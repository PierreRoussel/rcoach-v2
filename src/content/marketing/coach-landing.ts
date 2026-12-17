/**
 * Landing de conversion affichée aux comptes non-coach qui ouvrent `/coach`.
 * Les tarifs sont la source unique de cette page : à aligner sur la facturation
 * coach dès qu'elle existe.
 */

export type CoachPlanId = 'starter' | 'pro'

export type CoachPlan = {
  id: CoachPlanId
  name: string
  tagline: string
  monthlyPriceCents: number
  /** Prix annuel facturé en une fois (0 = gratuit). */
  annualPriceCents: number
  /** `null` = illimité. */
  maxClients: number | null
  highlighted: boolean
  cta: string
  features: string[]
}

export const COACH_PLANS: CoachPlan[] = [
  {
    id: 'starter',
    name: 'Starter',
    tagline: 'Pour lancer votre activité ou tester avec vos premiers clients.',
    monthlyPriceCents: 0,
    annualPriceCents: 0,
    maxClients: 3,
    highlighted: false,
    cta: 'Commencer gratuitement',
    features: [
      'Jusqu’à 3 clients actifs',
      'Programmes multi-semaines et bibliothèque de modèles',
      'Prescriptions avec commentaires et RPE cibles',
      'Dashboard classé par score de décrochage',
      'Fiche client complète avec suivi de facturation',
      'App athlète gratuite pour vos clients',
    ],
  },
  {
    id: 'pro',
    name: 'Pro',
    tagline: 'Pour les coachs qui vivent de leur accompagnement.',
    monthlyPriceCents: 2900,
    annualPriceCents: 29000,
    maxClients: null,
    highlighted: true,
    cta: 'Activer mon espace Pro',
    features: [
      'Clients illimités — aucun palier, aucun surcoût',
      'Tout Starter, plus :',
      'Analytics prévu vs réalisé par programme',
      'Volume par groupe musculaire et tonnage dans le temps',
      'Export PDF des séances à votre nom',
      'Nouveautés coach incluses sans surcoût',
    ],
  },
]

export const COACH_LANDING_REASSURANCE = [
  'Sans carte bancaire',
  'Sans engagement',
  'Vos clients ne paient rien',
] as const

export const COACH_LANDING_PAINS = [
  {
    title: 'Le dimanche soir dans un tableur',
    description:
      'Vous recopiez des programmes, ajustez des charges à la main et renvoyez des PDF que personne n’ouvre.',
  },
  {
    title: 'Les retours perdus dans WhatsApp',
    description:
      '« J’ai fait 3×8 à 80 kg je crois » — au milieu de 40 messages. Impossible de suivre une vraie progression.',
  },
  {
    title: 'Le client qui décroche en silence',
    description:
      'Vous l’apprenez quand il résilie. Trop tard pour relancer, trop tard pour ajuster.',
  },
] as const

export type CoachLandingFeature = {
  id: string
  eyebrow: string
  title: string
  description: string
  bullets: string[]
}

/** Uniquement des capacités livrées dans l’ERP `/coach` et l’app athlète. */
export const COACH_LANDING_FEATURES: CoachLandingFeature[] = [
  {
    id: 'programs',
    eyebrow: 'Programmation',
    title: 'Construisez un cycle complet en quelques minutes',
    description:
      'Modèles jour / exercice ou programmes multi-semaines, posés sur un calendrier multi-mois et assignés à un client en un clic.',
    bullets: [
      'Bibliothèque de modèles réutilisables',
      'Calendrier multi-mois du cycle',
      'Duplication de séances en un clic',
    ],
  },
  {
    id: 'prescriptions',
    eyebrow: 'Individualisation',
    title: 'Une prescription par athlète, pas un PDF générique',
    description:
      'Chaque séance porte vos consignes : commentaires, illustrations et RPE cibles. Votre client les voit au moment exact où il soulève.',
    bullets: [
      'Commentaires et illustrations par exercice',
      'RPE cibles et séries de travail',
      'Prescription ouverte directement en séance active',
    ],
  },
  {
    id: 'dashboard',
    eyebrow: 'Suivi',
    title: 'Voyez qui décroche avant qu’il ne parte',
    description:
      'Le dashboard classe vos clients par score de décrochage, de « Décroche » à « Engagé », avec l’activité des 8 dernières semaines et la diète des 7 derniers jours. Vous relancez au bon moment.',
    bullets: [
      'Score de décrochage de 0 à 100 par client',
      'Assiduité au programme et diète sur 7 jours',
      'Invitations en attente à relancer',
    ],
  },
  {
    id: 'analytics',
    eyebrow: 'Analytics',
    title: 'Le prévu face au réalisé, enfin mesurable',
    description:
      'Comparez ce que vous avez prescrit à ce que votre athlète a réellement fait. Ajustez sur des chiffres, pas sur des impressions.',
    bullets: [
      'Séries par groupe musculaire et par semaine',
      'Tonnage dans le temps',
      'Volume et activité de tout le portefeuille',
    ],
  },
  {
    id: 'athlete-app',
    eyebrow: 'Côté client',
    title: 'Une app que vos clients ont vraiment envie d’ouvrir',
    description:
      'Vos athlètes loguent leurs séances et leur nutrition dans la même app RCoach, gratuite, sur Android, Wear OS et le web — même sans réseau en salle.',
    bullets: [
      'Supersets, circuits et suggestions de charge',
      'Journal macros avec scan code-barres',
      'Fonctionne hors ligne, synchronisé ensuite',
    ],
  },
  {
    id: 'export',
    eyebrow: 'Image pro',
    title: 'Des documents à la hauteur de votre tarif',
    description:
      'Exportez une séance en PDF propre, avec illustrations, pour les clients en présentiel ou ceux qui aiment le papier.',
    bullets: [
      'Export PDF de séance',
      'Illustrations d’exercices incluses',
      'Prêt à imprimer ou à envoyer',
    ],
  },
]

export type CoachShowcaseShot = {
  /** Nom de fichier sous `/marketing/coach/` (sans extension ni suffixe `-dark`). */
  image: string
  alt: string
  width: number
  height: number
}

export type CoachShowcaseFeature = {
  id: string
  eyebrow: string
  title: string
  description: string
  bullets: string[]
  shot: CoachShowcaseShot
  /** Capture en bandeau pleine largeur sous le texte (captures très larges). */
  wide?: boolean
}

/**
 * Fonctionnalités vitrines, une capture réelle chacune (données de démonstration fictives).
 * Ordre = ordre de valeur : rétention, vue 360, programmation, bibliothèque, facturation.
 */
export const COACH_SHOWCASE_FEATURES: CoachShowcaseFeature[] = [
  {
    id: 'risk',
    eyebrow: 'Score de décrochage',
    title: 'Sachez qui va lâcher, avant qu’il ne le sache lui-même',
    description:
      'Chaque client reçoit un score de 0 à 100, recalculé à partir de ses séances, de son assiduité au programme et de sa diète. Le dashboard les classe du plus fragile au plus engagé : vous savez qui relancer en ouvrant l’app.',
    bullets: [
      'Clients classés de « Décroche » à « Engagé »',
      'Signaux expliqués : inactivité, séances manquées, fréquence en baisse, diète non saisie',
      'Assiduité au programme et fréquence comparée aux semaines précédentes',
    ],
    shot: {
      image: 'risk',
      alt: 'Fiche client avec un score de décrochage de 100 et ses signaux détaillés',
      width: 2264,
      height: 424,
    },
    wide: true,
  },
  {
    id: 'client-360',
    eyebrow: 'Fiche client 360°',
    title: 'Tout votre client sur une seule page',
    description:
      'Le programme en cours sur un calendrier où chaque séance est marquée faite, manquée ou prévue. Juste en dessous : sa diète, ses créneaux d’entraînement favoris, son poids et ses muscles travaillés.',
    bullets: [
      'Calendrier du programme : fait, manqué, prévu',
      'Diète sur 28 jours face à sa cible calorique',
      'Heatmap des créneaux où il s’entraîne vraiment',
    ],
    shot: {
      image: 'calendar',
      alt: 'Calendrier du programme en cours dans la fiche client',
      width: 2264,
      height: 980,
    },
  },
  {
    id: 'habits',
    eyebrow: 'Habitudes',
    title: 'Des chiffres pour ajuster, pas des impressions',
    description:
      'Calories, macros et régularité des saisies : vous voyez en un coup d’œil si l’écart vient de l’assiette ou de l’entraînement.',
    bullets: [
      'Moyenne kcal/jour et écart à la cible',
      'Répartition protéines, glucides, lipides',
      'Créneau favori détecté automatiquement',
    ],
    shot: {
      image: 'habits',
      alt: 'Diète sur 28 jours et heatmap des créneaux d’entraînement',
      width: 2264,
      height: 444,
    },
    wide: true,
  },
  {
    id: 'programming',
    eyebrow: 'Programmation',
    title: 'Quatre mois de programme sur un seul écran',
    description:
      'Glissez un modèle de séance sur un jour, choisissez « Hebdo » ou « 2 sem. » : la séance se répète jusqu’à la fin du cycle. Les calendriers mensuels côte à côte montrent tout le bloc d’un coup.',
    bullets: [
      'Calendriers multi-mois côte à côte',
      'Récurrence hebdomadaire ou toutes les 2 semaines',
      'Bibliothèque de modèles à glisser-déposer',
    ],
    shot: {
      image: 'editor',
      alt: 'Éditeur de programme avec calendriers multi-mois et récurrence hebdomadaire',
      width: 2296,
      height: 1400,
    },
  },
  {
    id: 'library',
    eyebrow: 'Programmes',
    title: 'Tous vos programmes et vos séances types au même endroit',
    description:
      'Chaque programme en cours affiche sa semaine et sa progression. Vos séances types forment une bibliothèque réutilisable d’un client à l’autre.',
    bullets: [
      'Progression de chaque client en un coup d’œil',
      'Bibliothèque de séances types rangées par dossier',
      'Nouveau programme ou nouvelle séance en un clic',
    ],
    shot: {
      image: 'hub',
      alt: 'Hub des programmes avec la progression de chaque client',
      width: 2296,
      height: 1280,
    },
  },
  {
    id: 'billing',
    eyebrow: 'Facturation',
    title: 'Les impayés ne vous échappent plus',
    description:
      'Abonnements, packs de séances, paiements ponctuels : notez ce que chaque client vous doit. Les retards ressortent seuls et l’encaissé se calcule pour vous.',
    bullets: [
      'Reste dû, en retard et encaissé par client',
      'Abonnement, pack ou séance à l’unité',
      'Identité et coordonnées sur la même fiche',
    ],
    shot: {
      image: 'billing',
      alt: 'Fiche client avec identité et suivi de facturation',
      width: 2264,
      height: 952,
    },
  },
]

export const COACH_LANDING_STEPS = [
  {
    title: 'Activez votre espace',
    description: 'Un clic. Votre compte athlète reste intact, vous gagnez le cockpit coach.',
  },
  {
    title: 'Invitez vos clients',
    description: 'Par email. Ils installent l’app gratuite et rejoignent votre suivi.',
  },
  {
    title: 'Assignez et suivez',
    description:
      'Programme assigné, chaque séance remonte dans votre dashboard dès qu’elle est terminée.',
  },
] as const

/** `true` = oui, `false` = non, string = nuance affichée telle quelle. */
export type ComparisonCell = boolean | string

export type CoachComparisonRow = {
  label: string
  rcoach: ComparisonCell
  usApps: ComparisonCell
  spreadsheet: ComparisonCell
}

export const COACH_COMPARISON_COLUMNS = {
  rcoach: { title: 'RCoach', subtitle: 'Espace coach' },
  usApps: {
    title: 'Apps coach US',
    subtitle: 'Trainerize, TrueCoach, Everfit…',
  },
  spreadsheet: {
    title: 'Tableur + messagerie',
    subtitle: 'Excel, Sheets, WhatsApp',
  },
} as const

export const COACH_COMPARISON_ROWS: CoachComparisonRow[] = [
  {
    label: 'Pensé et rédigé en français',
    rcoach: true,
    usApps: 'Traduction partielle',
    spreadsheet: '—',
  },
  {
    label: 'Prix en euros, sans palier par nombre de clients',
    rcoach: true,
    usApps: 'Paliers en $ selon le nombre de clients',
    spreadsheet: true,
  },
  {
    label: 'Entraînement et nutrition dans la même app athlète',
    rcoach: true,
    usApps: 'Souvent via add-on ou app tierce',
    spreadsheet: false,
  },
  {
    label: 'Suggestions de charge automatiques',
    rcoach: true,
    usApps: 'Rarement',
    spreadsheet: false,
  },
  {
    label: 'Prévu vs réalisé par groupe musculaire',
    rcoach: true,
    usApps: 'Selon l’offre',
    spreadsheet: 'À la main',
  },
  {
    label: 'App athlète utilisable hors ligne en salle',
    rcoach: true,
    usApps: 'Variable',
    spreadsheet: false,
  },
  {
    label: 'Gratuit pour démarrer',
    rcoach: '3 clients offerts',
    usApps: 'Essai limité dans le temps',
    spreadsheet: true,
  },
]

export const COACH_LANDING_FAQ = [
  {
    question: 'Mes clients doivent-ils payer quelque chose ?',
    answer:
      'Non. L’app athlète RCoach est gratuite pour vos clients. Ils peuvent passer Premium pour leurs propres besoins, mais rien n’est requis pour suivre votre programme.',
  },
  {
    question: 'Est-ce que je garde mon compte athlète ?',
    answer:
      'Oui. L’activation passe votre profil en rôle coach + athlète : vous continuez à loguer vos séances et votre nutrition, et vous gagnez le cockpit coach.',
  },
  {
    question: 'Que se passe-t-il au-delà de 3 clients en Starter ?',
    answer:
      'Vous passez en Pro quand vous le décidez. Vos programmes, prescriptions et historiques sont conservés tels quels.',
  },
  {
    question: 'Puis-je arrêter quand je veux ?',
    answer: 'Oui, sans engagement. En annuel, vous économisez deux mois par rapport au mensuel.',
  },
] as const

export function formatCoachPrice(cents: number): string {
  if (cents === 0) return '0 €'
  const euros = cents / 100
  return Number.isInteger(euros) ? `${euros} €` : `${euros.toFixed(2).replace('.', ',')} €`
}

/** Équivalent mensuel d'un abonnement annuel, arrondi à l'euro inférieur. */
export function coachAnnualMonthlyEquivalentCents(plan: CoachPlan): number {
  return Math.floor(plan.annualPriceCents / 12 / 100) * 100
}

/** Nombre de mois offerts en annuel par rapport au mensuel (0 si aucun gain). */
export function coachAnnualFreeMonths(plan: CoachPlan): number {
  if (plan.monthlyPriceCents === 0) return 0
  const saved = plan.monthlyPriceCents * 12 - plan.annualPriceCents
  return Math.max(0, Math.round(saved / plan.monthlyPriceCents))
}

/** Capture du cockpit coach selon le thème (`/marketing/coach/<image>[-dark].webp`). */
export function coachShotSrc(image: string, colorMode: 'light' | 'dark'): string {
  return `/marketing/coach/${image}${colorMode === 'dark' ? '-dark' : ''}.webp`
}
