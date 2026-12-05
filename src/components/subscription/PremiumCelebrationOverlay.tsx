import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import {
  BarChart3,
  Check,
  Crown,
  Lightbulb,
  Palette,
  Sparkles,
  Target,
  TrendingUp,
} from 'lucide-react'

import {
  DetailedStatsMockup,
  GoalCoachingMockup,
  GoalProjectionMockup,
  NutritionHintMockup,
  OverloadAdviceMockup,
} from '@/components/subscription/PremiumFeatureMockups'
import { Button } from '@/components/ui/button'
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  type CarouselApi,
} from '@/components/ui/carousel'
import { Pill } from '@/design-system'
import { markPremiumHomeCelebrationPending } from '@/lib/subscription/premium-home-celebration'
import { cn } from '@/lib/utils'

export type PremiumCelebrationVariant = 'trial' | 'paid'

type PremiumCelebrationOverlayProps = {
  open: boolean
  onClose: () => void
  variant?: PremiumCelebrationVariant
}

type FeatureSlide = {
  id: string
  eyebrow: string
  title: string
  description: string
  ctaLabel: string
  cta: { to: string; search?: Record<string, string> }
  icon: typeof TrendingUp
  mockup: ReactNode
}

const FEATURE_SLIDES: FeatureSlide[] = [
  {
    id: 'overload',
    eyebrow: 'En séance',
    title: 'Ne stagnez plus sur les charges',
    description:
      'À chaque série, Premium propose la prochaine charge ou les reps à viser. Un tap pour appliquer — plus de doute entre deux sets.',
    ctaLabel: 'Voir mes séances',
    cta: { to: '/app/sessions' },
    icon: TrendingUp,
    mockup: <OverloadAdviceMockup />,
  },
  {
    id: 'stats',
    eyebrow: 'Progression',
    title: 'Voyez enfin où vous avancez',
    description:
      'Historique illimité, stats avancées et lecture musculaire : ce que le plan Gratuit masquait devient lisible.',
    ctaLabel: 'Ouvrir les stats',
    cta: { to: '/app/sessions', search: { tab: 'stats' } },
    icon: BarChart3,
    mockup: <DetailedStatsMockup />,
  },
  {
    id: 'goal_projection',
    eyebrow: 'Objectif',
    title: 'Une date d’arrivée, pas un espoir',
    description:
      'Projetez votre poids cible selon votre rythme actuel. Motivez-vous avec une échéance concrète.',
    ctaLabel: 'Voir mon objectif',
    cta: { to: '/app/goals' },
    icon: Target,
    mockup: <GoalProjectionMockup />,
  },
  {
    id: 'goal_coaching',
    eyebrow: 'Coach',
    title: 'Anti-stagnation automatique',
    description:
      'Si le poids stagne, Premium ouvre un parcours guidé : analyse diète + ajustement calorique proposé.',
    ctaLabel: 'Aller aux objectifs',
    cta: { to: '/app/goals' },
    icon: Sparkles,
    mockup: <GoalCoachingMockup />,
  },
  {
    id: 'nutrition_hint',
    eyebrow: 'Nutrition',
    title: 'Des conseils qui collent à votre journal',
    description:
      'Recommandations personnalisées dans la diète — pas un article générique, un feedback sur vos apports.',
    ctaLabel: 'Ouvrir la diète',
    cta: { to: '/app/diet' },
    icon: Lightbulb,
    mockup: <NutritionHintMockup />,
  },
  {
    id: 'themes',
    eyebrow: 'Identité',
    title: 'Badge Pro & couleurs Premium',
    description:
      'Votre avatar affiche le badge, et les accents Premium sont débloqués dans les réglages.',
    ctaLabel: 'Personnaliser',
    cta: { to: '/app/profile/settings' },
    icon: Palette,
    mockup: (
      <div className="rounded-[20px] bg-surface p-5 text-left">
        <p className="text-[12px] font-semibold uppercase tracking-[0.12em] text-brand-accent">
          Profil
        </p>
        <div className="mt-3 flex items-center gap-3">
          <span className="flex size-12 items-center justify-center rounded-full bg-surface2 text-brand-accent">
            <Crown className="size-5" aria-hidden />
          </span>
          <div>
            <p className="text-base font-bold text-text">Vous · Premium</p>
            <p className="text-sm text-text2">Badge Pro visible par vos amis</p>
          </div>
        </div>
      </div>
    ),
  },
]

const STEP_COUNT = 2 + FEATURE_SLIDES.length

export function PremiumCelebrationOverlay({
  open,
  onClose,
  variant = 'paid',
}: PremiumCelebrationOverlayProps) {
  const navigate = useNavigate()
  const [api, setApi] = useState<CarouselApi>()
  const [selectedIndex, setSelectedIndex] = useState(0)

  const heroCopy = useMemo(() => {
    if (variant === 'trial') {
      return {
        pill: 'Essai Premium',
        title: 'C’est parti — vous êtes Premium',
        body: 'Profitez de tout ce qui était verrouillé. Glissez pour découvrir chaque déblocage, puis lancez-vous.',
      }
    }

    return {
      pill: 'Premium activé',
      title: 'Bienvenue dans le club',
      body: 'Vous venez d’investir dans votre progression. Voici exactement ce que vous débloquez — un écran à la fois.',
    }
  }, [variant])

  const closingCopy = useMemo(() => {
    if (variant === 'trial') {
      return {
        title: 'Votre essai est prêt',
        body: 'Annulable à tout moment depuis l’abonnement. Le meilleur moment pour tester : votre prochaine séance.',
      }
    }

    return {
      title: 'Tout est à vous',
      body: 'Commencez par ce qui vous freinait le plus : charges en séance, stats, ou projection d’objectif.',
    }
  }, [variant])

  const finishAndGoHome = useCallback(() => {
    markPremiumHomeCelebrationPending()
    onClose()
    void navigate({ to: '/app' })
  }, [navigate, onClose])

  useEffect(() => {
    if (!api) {
      return
    }

    const onSelect = () => {
      setSelectedIndex(api.selectedScrollSnap())
    }

    onSelect()
    api.on('select', onSelect)

    return () => {
      api.off('select', onSelect)
    }
  }, [api])

  useEffect(() => {
    if (!open) {
      return
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && selectedIndex === STEP_COUNT - 1) {
        finishAndGoHome()
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [finishAndGoHome, open, selectedIndex])

  if (!open) {
    return null
  }

  const isLastStep = selectedIndex === STEP_COUNT - 1
  const currentFeature = FEATURE_SLIDES[selectedIndex - 1]

  return (
    <div
      className={cn(
        'fixed inset-0 z-[70] flex flex-col bg-bg',
        'animate-workout-celebration-enter',
      )}
      role="dialog"
      aria-modal="true"
      aria-label="Bienvenue en Premium"
    >
      <div className="relative flex min-h-0 flex-1 flex-col px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-[max(1.5rem,env(safe-area-inset-top))]">
        <Carousel
          key="premium-celebration"
          setApi={setApi}
          opts={{ align: 'start', loop: false }}
          className="flex min-h-0 w-full flex-1 flex-col justify-center"
        >
          <CarouselContent className="ml-0 h-full items-stretch">
            <CarouselItem className="flex basis-full flex-col justify-center pl-0">
              <div className="mx-auto flex w-full max-w-sm flex-col items-center text-center">
                <div className="cele-pop relative mb-8 flex size-[120px] items-center justify-center rounded-full bg-surface2">
                  <span
                    className="cele-pulse pointer-events-none absolute inset-2 rounded-full border-[1.5px] border-dashed border-brand-accent"
                    aria-hidden
                  />
                  <Crown className="size-11 text-brand-accent" aria-hidden />
                  <span className="absolute -bottom-1 -right-1 flex size-8 items-center justify-center rounded-full bg-sage text-bg">
                    <Check className="size-4" strokeWidth={2.5} aria-hidden />
                  </span>
                </div>

                <Pill tone="solid-primary" className="gap-1">
                  <Sparkles className="size-3.5" aria-hidden />
                  {heroCopy.pill}
                </Pill>

                <h2 className="cele-rise mt-4 text-[28px] font-bold leading-tight text-text">
                  {heroCopy.title}
                </h2>
                <p className="cele-rise mt-3 max-w-xs text-sm leading-relaxed text-text2">
                  {heroCopy.body}
                </p>
              </div>
            </CarouselItem>

            {FEATURE_SLIDES.map((slide) => {
              const Icon = slide.icon

              return (
                <CarouselItem
                  key={slide.id}
                  className="flex basis-full flex-col justify-center pl-0"
                >
                  <div className="mx-auto w-full max-w-sm space-y-5">
                    <div className="text-center">
                      <p className="text-[12px] font-semibold uppercase tracking-[0.12em] text-brand-accent">
                        {slide.eyebrow}
                      </p>
                      <span className="mx-auto mt-3 mb-3 flex size-12 items-center justify-center rounded-[12px] bg-surface2 text-brand-accent">
                        <Icon className="size-6" aria-hidden />
                      </span>
                      <h3 className="text-xl font-bold text-text">{slide.title}</h3>
                      <p className="mt-2 text-sm leading-relaxed text-text2">
                        {slide.description}
                      </p>
                    </div>
                    {slide.mockup}
                  </div>
                </CarouselItem>
              )
            })}

            <CarouselItem className="flex basis-full flex-col justify-center pl-0">
              <div className="mx-auto w-full max-w-sm space-y-5 text-center">
                <div className="cele-pop mx-auto flex size-[88px] items-center justify-center rounded-full bg-surface2">
                  <Crown className="size-9 text-brand-accent" aria-hidden />
                </div>
                <div className="space-y-2">
                  <h3 className="text-xl font-bold text-text">{closingCopy.title}</h3>
                  <p className="text-sm leading-relaxed text-text2">{closingCopy.body}</p>
                </div>
                <ul className="space-y-2 rounded-[20px] bg-surface p-4 text-left">
                  {[
                    'Suggestions de charge illimitées',
                    'Stats & historique complets',
                    'Projection + coach anti-stagnation',
                    'Badge Pro & accents Premium',
                  ].map((item) => (
                    <li key={item} className="flex items-start gap-2 text-sm text-text">
                      <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-sage/15 text-sage">
                        <Check className="size-3" strokeWidth={2.5} aria-hidden />
                      </span>
                      {item}
                    </li>
                  ))}
                </ul>
                <Button variant="pill" className="w-full" onClick={finishAndGoHome}>
                  Commencer maintenant
                </Button>
                <Button variant="tonal" className="w-full" asChild>
                  <Link to="/app/profile/subscription" onClick={onClose}>
                    Gérer mon abonnement
                  </Link>
                </Button>
              </div>
            </CarouselItem>
          </CarouselContent>
        </Carousel>

        <div className="relative z-10 mt-6 flex flex-col items-center gap-4">
          <div className="flex items-center justify-center gap-2" role="tablist" aria-label="Étapes">
            {Array.from({ length: STEP_COUNT }).map((_, index) => (
              <button
                key={index}
                type="button"
                className={cn(
                  'h-2 rounded-full transition-all duration-200',
                  index === selectedIndex ? 'w-6 bg-brand-accent' : 'w-2 bg-surface2',
                )}
                aria-label={`Étape ${index + 1}`}
                aria-current={index === selectedIndex ? 'step' : undefined}
                onClick={() => api?.scrollTo(index)}
              />
            ))}
          </div>

          {!isLastStep ? (
            <div className="flex w-full max-w-sm flex-col gap-3">
              {currentFeature ? (
                <Button
                  type="button"
                  variant="tonal"
                  className="w-full"
                  onClick={() => {
                    markPremiumHomeCelebrationPending()
                    onClose()
                    void navigate({
                      to: currentFeature.cta.to,
                      search: currentFeature.cta.search,
                    })
                  }}
                >
                  {currentFeature.ctaLabel}
                </Button>
              ) : null}
              <Button
                type="button"
                variant="pill"
                className="w-full"
                onClick={() => api?.scrollNext()}
              >
                {selectedIndex === 0 ? 'Découvrir mes déblocages' : 'Suivant'}
              </Button>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  )
}
