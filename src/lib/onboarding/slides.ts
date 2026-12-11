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
    subtitle: 'Enregistrez vos séries, suivez votre séance en direct',
    imageSrc: '/onboarding/sessions.png',
    icon: Dumbbell,
    iconBadgeClass: 'bg-surface2 text-brand-accent',
    imageTilt: 'rotateY(-7deg) rotateZ(-2deg) rotateX(10deg)',
  },
  {
    id: 'planning',
    title: 'Planification et statistiques',
    subtitle: 'Planifiez vos entraînements et visualisez vos progrès',
    imageSrc: '/onboarding/planning-stats.png',
    icon: CalendarDays,
    iconBadgeClass: 'bg-surface2 text-prot',
    imageTilt: 'rotateY(6deg) rotateZ(1.5deg) rotateX(12deg)',
  },
  {
    id: 'diet',
    title: 'Diète',
    subtitle: 'Suivez vos repas et vos macros au quotidien',
    imageSrc: '/onboarding/diet.png',
    icon: UtensilsCrossed,
    iconBadgeClass: 'bg-surface2 text-sage',
    imageTilt: 'rotateY(-5deg) rotateZ(2deg) rotateX(9deg)',
  },
  {
    id: 'goals',
    title: 'Objectif',
    subtitle: 'Fixez un objectif de poids et suivez votre trajectoire',
    imageSrc: '/onboarding/goals.png',
    icon: Target,
    iconBadgeClass: 'bg-surface2 text-flame',
    imageTilt: 'rotateY(5deg) rotateZ(-1.5deg) rotateX(14deg)',
  },
]
