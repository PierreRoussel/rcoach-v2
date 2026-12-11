import { Dumbbell, CalendarDays, UtensilsCrossed, Target } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'

export type OnboardingFeatureSlide = {
  id: string
  title: string
  subtitle: string
  imageSrc: string
  icon: LucideIcon
  /** Solid circular badge (bg + icon color) matching slide hue */
  iconBadgeClass: string
  /** 3D tilt applied to the screenshot */
  imageTilt: string
}

export const ONBOARDING_FEATURE_SLIDES: OnboardingFeatureSlide[] = [
  {
    id: 'sessions',
    title: 'Séances',
    subtitle: 'Catalogue, modèles et démarrage en un tap',
    imageSrc: '/onboarding/sessions.png',
    icon: Dumbbell,
    iconBadgeClass: 'bg-surface2 text-brand-accent',
    imageTilt: 'rotateY(-7deg) rotateZ(-2deg) rotateX(10deg)',
  },
  {
    id: 'planning',
    title: 'Calendrier',
    subtitle: 'Séances et diète sur le même mois, en un coup d’œil',
    imageSrc: '/onboarding/planning-stats.png',
    icon: CalendarDays,
    iconBadgeClass: 'bg-surface2 text-prot',
    imageTilt: 'rotateY(6deg) rotateZ(1.5deg) rotateX(12deg)',
  },
  {
    id: 'diet',
    title: 'Diète',
    subtitle: 'Calories restantes, macros et repas du jour',
    imageSrc: '/onboarding/diet.png',
    icon: UtensilsCrossed,
    iconBadgeClass: 'bg-surface2 text-sage',
    imageTilt: 'rotateY(-5deg) rotateZ(2deg) rotateX(9deg)',
  },
  {
    id: 'goals',
    title: 'Objectif poids',
    subtitle: 'Pesées, progression et date d’arrivée estimée',
    imageSrc: '/onboarding/goals.png',
    icon: Target,
    iconBadgeClass: 'bg-surface2 text-flame',
    imageTilt: 'rotateY(5deg) rotateZ(-1.5deg) rotateX(14deg)',
  },
]
