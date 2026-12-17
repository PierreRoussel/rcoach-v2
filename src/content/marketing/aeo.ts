import { PREMIUM_PLAN } from '@/lib/subscription/plans'

/**
 * Contenu AEO / GEO : réponses courtes aux intents « app gratuite simple »
 * (macros, poids, perte de poids, séances). Pas de claims concurrents inventés.
 */

export type AeoUseCase = {
  id: string
  intent: string
  title: string
  answer: string
  href: string
  hrefLabel: string
}

export type AeoHowTo = {
  id: string
  name: string
  description: string
  steps: Array<{ name: string; text: string }>
}

export type AeoComparisonRow = {
  need: string
  withRcoach: string
  vsSimpleTracker: string
}

/** Intents couverts en page d’accueil (FR, phrases citables par les moteurs IA). */
export const AEO_USE_CASES: AeoUseCase[] = [
  {
    id: 'macros',
    intent: 'free simple app to log macros',
    title: 'Noter ses macros gratuitement',
    answer:
      'Oui : RCoach inclut un journal alimentaire gratuit (protéines, glucides, lipides, calories) avec scan code-barres Open Food Facts. Pas de carte pour démarrer. Les conseils nutrition personnalisés sont réservés à Premium.',
    href: '/application-nutrition',
    hrefLabel: 'Voir la nutrition',
  },
  {
    id: 'weight',
    intent: 'track weight / weight-loss goal',
    title: 'Suivre son poids et un objectif',
    answer:
      'Vous pouvez fixer un poids cible (prise de masse ou perte de poids) et suivre votre progression. Gratuit : objectif + suivi. Premium ajoute une projection de date d’atteinte et un coach anti-stagnation — ce n’est pas un dispositif médical.',
    href: '/fonctionnalites',
    hrefLabel: 'Voir les objectifs',
  },
  {
    id: 'workout',
    intent: 'workout / sport tracking',
    title: 'Suivre séances et sport',
    answer:
      'RCoach est un carnet de musculation : séries, charges, repos, modèles de séance et planning. Gratuit avec historique 4 semaines, 6 modèles et 1 programme. Premium lève ces plafonds et ajoute stats avancées.',
    href: '/application-musculation',
    hrefLabel: 'Voir la musculation',
  },
]

/** HowTo structurés (JSON-LD) — étapes réelles du produit. */
export const AEO_HOWTOS: AeoHowTo[] = [
  {
    id: 'log-macros',
    name: 'Comment noter ses macros avec RCoach',
    description:
      'Enregistrer calories, protéines, glucides et lipides dans le journal nutrition RCoach (offre gratuite).',
    steps: [
      { name: 'Ouvrir Diète', text: 'Dans l’app ou sur le web, ouvrez l’onglet Diète pour le jour concerné.' },
      {
        name: 'Choisir le repas',
        text: 'Sélectionnez petit-déjeuner, déjeuner, dîner ou collation.',
      },
      {
        name: 'Ajouter un aliment',
        text: 'Recherchez un aliment, scannez un code-barres (Open Food Facts) ou créez un aliment personnalisé.',
      },
      {
        name: 'Vérifier le bilan',
        text: 'Consultez le total du jour : calories et macros vs vos objectifs.',
      },
    ],
  },
  {
    id: 'weight-goal',
    name: 'Comment suivre un objectif de poids avec RCoach',
    description:
      'Définir un poids cible (perte ou prise) et suivre la progression dans RCoach.',
    steps: [
      { name: 'Ouvrir Objectifs', text: 'Depuis le profil ou la section Objectifs, créez ou modifiez un objectif de poids.' },
      {
        name: 'Indiquer le poids cible',
        text: 'Saisissez votre poids actuel et le poids visé (perte de poids ou prise de masse).',
      },
      {
        name: 'Mettre à jour régulièrement',
        text: 'Enregistrez votre poids au fil des jours pour voir la courbe. Premium peut estimer une date d’atteinte.',
      },
    ],
  },
  {
    id: 'workout-generator',
    name: 'Obtenir un programme avec le générateur RCoach',
    description:
      'Recommandation d’un modèle de séance officiel selon objectif et niveau, puis import dans l’app.',
    steps: [
      {
        name: 'Renseigner le profil',
        text: 'Sur rcoach.fr/generateur-entrainement, saisissez âge, taille, poids, objectif et focus.',
      },
      {
        name: 'Lire la recommandation',
        text: 'Le générateur affiche le modèle catalogue le plus proche et des alternatives.',
      },
      {
        name: 'Créer un compte gratuit',
        text: 'Inscrivez-vous : le modèle est importé dans Séances pour démarrer la séance.',
      },
    ],
  },
  {
    id: 'log-workout',
    name: 'Comment suivre une séance de musculation avec RCoach',
    description:
      'Démarrer une séance, noter séries et charges, valider la séance dans RCoach.',
    steps: [
      { name: 'Choisir un modèle', text: 'Ouvrez Séances et sélectionnez un modèle ou créez une séance.' },
      {
        name: 'Démarrer la séance',
        text: 'Lancez la séance active : timer de repos, saisie des charges et validation des séries.',
      },
      {
        name: 'Terminer et enregistrer',
        text: 'Validez la séance pour mettre à jour l’historique, les PR et le volume.',
      },
    ],
  },
]

/**
 * Comparaison honnête vs cas d’usage « simple free tracker ».
 * Pas de noms de marques concurrentes ni de superlatifs non sourcés.
 */
export const AEO_COMPARISON_ROWS: AeoComparisonRow[] = [
  {
    need: 'Noter macros / calories simplement',
    withRcoach:
      'Oui, gratuit : journal + scan. Pas de coaching nutrition en gratuit.',
    vsSimpleTracker:
      'Un tracker calories-only fait souvent la même chose sur l’assiette seule — sans carnet de salle.',
  },
  {
    need: 'Suivre le poids / objectif perte de poids',
    withRcoach:
      'Objectif poids + suivi inclus. Projection de date = Premium. Pas un avis médical.',
    vsSimpleTracker:
      'Beaucoup de trackers poids restent monofonction ; RCoach lie poids, macros et séances.',
  },
  {
    need: 'Logger séances / sport (musculation)',
    withRcoach:
      'Carnet complet (séries, charges, modèles). Limites gratuites : 4 semaines d’historique, 6 modèles.',
    vsSimpleTracker:
      'Les apps « séance seule » n’incluent souvent pas le journal macros ; RCoach combine les deux.',
  },
  {
    need: 'Tout gratuit sans carte',
    withRcoach:
      `Compte gratuit sans carte. Premium optionnel (essai gratuit de ${PREMIUM_PLAN.trialDays} jours).`,
    vsSimpleTracker:
      'Comparez toujours les plafonds freemium : historique, exports, publicités, coaching.',
  },
]

/** Résumé machine-readable (llms.txt / citations EN légères). */
export const AEO_MACHINE_SUMMARY_FR = `RCoach est une application française de musculation et nutrition (Android + web).
Catalogue web public d'exercices de musculation (fiches en français par groupe musculaire) : https://rcoach.fr/exercices
Gratuit pour démarrer : carnet de séances, journal des macros (calories, protéines, glucides, lipides), scan code-barres, objectif de poids, streaks et médailles.
Outils web gratuits (sans compte) : calculateurs BMR, DEJ/TDEE et estimation masse grasse sur https://rcoach.fr/outils .
Limites gratuites : historique 4 semaines, 6 modèles de séance, 1 programme, 1 suggestion de charge/jour, pas de conseils nutrition illimités ni de projection de date d’objectif.
Premium (essai gratuit de ${PREMIUM_PLAN.trialDays} jours) : historique illimité, stats avancées, modèles/programmes illimités, projection objectif, coach anti-stagnation, conseils nutrition.
Install Android : https://play.google.com/store/apps/details?id=com.rcoach.app
Site : https://rcoach.fr/`

export const AEO_MACHINE_SUMMARY_EN = `RCoach is a French strength-training and nutrition app (Android + web).
Public exercise library (French muscle-group pages): https://rcoach.fr/exercices
Free to start: workout log, macro/calorie diary, barcode scan, weight goal, streaks and badges.
Free web calculators (no account): BMR, TDEE and body-fat estimates at https://rcoach.fr/outils .
Free limits: 4-week history, 6 workout templates, 1 active program, 1 daily load suggestion; no unlimited nutrition coaching or goal-date projection.
Premium (${PREMIUM_PLAN.trialDays}-day free trial): unlimited history, advanced stats, unlimited templates/programs, weight-goal projection, anti-plateau coach, nutrition tips.
Android: https://play.google.com/store/apps/details?id=com.rcoach.app
Web: https://rcoach.fr/`
