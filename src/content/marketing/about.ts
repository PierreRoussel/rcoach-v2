import { COACH_PLANS, formatCoachPrice } from '@/content/marketing/coach-landing'
import {
  PREMIUM_ANNUAL_PRICE_CENTS,
  PREMIUM_MONTHLY_PRICE_CENTS,
} from '@/lib/admin/subscription-mrr-cents'

/**
 * Page « À propos » : c'est elle qu'un moteur (Google, moteurs génératifs)
 * consulte pour décrire l'entité RCoach. Uniquement des faits vérifiables dans
 * le produit ou les mentions légales ; les prix viennent des constantes de
 * facturation, pour ne jamais dériver de la page Tarifs.
 */

export const ABOUT_META = {
  title: 'À propos de RCoach : l’app française de musculation et nutrition',
  description:
    'RCoach est une application française de musculation et de nutrition pour sportifs et coachs : séances, macros, poids. Android, Wear OS et web.',
} as const

export const ABOUT_SUMMARY =
  'RCoach est une application française qui réunit le carnet de musculation et le journal nutrition : séances, charges, macros et poids au même endroit. Elle est gratuite pour démarrer, sur Android (avec une application Wear OS) et sur le web, et propose un espace dédié aux coachs pour suivre leurs athlètes.'

function formatEuros(cents: number): string {
  return `${(cents / 100).toFixed(2).replace('.', ',')} €`
}

const coachPro = COACH_PLANS.find((plan) => plan.id === 'pro')
const coachStarter = COACH_PLANS.find((plan) => plan.id === 'starter')

export type AboutFact = { label: string; value: string }

export const ABOUT_FACTS: AboutFact[] = [
  { label: 'Plateformes', value: 'Android (Google Play), Wear OS et web' },
  { label: 'Langue', value: 'Français' },
  {
    label: 'Prix athlète',
    value: `Gratuit ; Premium à ${formatEuros(PREMIUM_MONTHLY_PRICE_CENTS)} par mois ou ${formatEuros(PREMIUM_ANNUAL_PRICE_CENTS)} par an`,
  },
  {
    label: 'Prix coach',
    value: coachPro
      ? `Starter gratuit (jusqu’à ${coachStarter?.maxClients ?? 3} clients) ; Pro à ${formatCoachPrice(coachPro.monthlyPriceCents)} par mois, clients illimités`
      : 'Starter gratuit',
  },
  {
    label: 'Données alimentaires',
    value: 'Open Food Facts (produits et codes-barres) et table Ciqual de l’Anses (aliments génériques)',
  },
]

export type AboutSection = { id: string; title: string; paragraphs: string[] }

export const ABOUT_SECTIONS: AboutSection[] = [
  {
    id: 'mission',
    title: 'Notre mission',
    paragraphs: [
      'Progresser en musculation demande deux carnets : ce que l’on soulève et ce que l’on mange. RCoach les réunit pour que chaque séance et chaque repas servent la même décision : ajouter une répétition, une série ou quelques grammes de protéines.',
      'L’application reste simple à l’usage, même en salle sans réseau : les séances et le journal se remplissent hors ligne et se synchronisent ensuite.',
    ],
  },
  {
    id: 'athletes',
    title: 'Pour les sportifs',
    paragraphs: [
      'Carnet de séances (séries, charges, repos, records), suggestion de surcharge progressive, modèles de séance prêts à l’emploi et générateur d’entraînement.',
      'Journal nutrition avec scan de code-barres, calories et macros du jour, objectif de poids et calculateurs (métabolisme de base, dépense énergétique journalière, indice de masse grasse).',
    ],
  },
  {
    id: 'coachs',
    title: 'Pour les coachs',
    paragraphs: [
      'Un espace web pour programmer sur plusieurs semaines, prescrire des séances avec RPE cibles, comparer le prévu et le réalisé, et repérer les athlètes qui décrochent.',
      'Les athlètes utilisent l’application RCoach gratuite : pas de compte payant à leur imposer.',
    ],
  },
  {
    id: 'principes',
    title: 'Nos principes',
    paragraphs: [
      'Vos données vous appartiennent : vous pouvez les exporter (JSON et CSV) et supprimer votre compte depuis l’application. Les données sont hébergées dans l’Union européenne (Nhost Cloud, région UE).',
      'RCoach n’est pas un dispositif médical. Les estimations (calories, macros, charges) sont des repères d’entraînement, pas un avis médical ou diététique.',
    ],
  },
]
