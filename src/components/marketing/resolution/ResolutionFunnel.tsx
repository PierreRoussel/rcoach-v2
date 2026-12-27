import { useNavigate } from '@tanstack/react-router'
import { format, startOfDay } from 'date-fns'
import { ArrowLeft, Check } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'

import { NumberStepField } from '@/components/marketing/resolution/NumberStepField'
import { ResolutionResult } from '@/components/marketing/resolution/ResolutionResult'
import { Button } from '@/components/ui/button'
import { ChoiceCard, SegmentedProgress } from '@/design-system'
import { usePrefersReducedMotion } from '@/hooks/usePrefersReducedMotion'
import { trackEvent } from '@/lib/analytics/track-event'
import {
  campaignTitle,
  initialStepValue,
  presetAnswersFromSearch,
  type ResolutionAnswers,
  type ResolutionCampaign,
} from '@/lib/marketing/resolution-campaigns'
import {
  buildResolutionOAuthMetadata,
  extractUtm,
  readResolutionLead,
  storeResolutionLead,
} from '@/lib/marketing/resolution-lead'
import { tapFeedback } from '@/lib/marketing/tap-feedback'
import { useAuth } from '@/lib/nhost/AuthProvider'
import { cn } from '@/lib/utils'

type Phase =
  | { type: 'intro' }
  | { type: 'step'; index: number }
  | { type: 'calculating' }
  | { type: 'result' }

type ResolutionFunnelProps = {
  campaign: ResolutionCampaign
  search: Record<string, unknown>
}

const CALC_MS = 2100
const CALC_MS_REDUCED = 500
const CHOICE_ADVANCE_MS = 260

/**
 * Parcours simulateur d'une campagne : accroche → 3 à 5 questions (une par écran) → calcul
 * animé → date d'arrivée, courbe, étapes et inscription. Pensé mobile, une main.
 */
export function ResolutionFunnel({ campaign, search }: ResolutionFunnelProps) {
  const navigate = useNavigate()
  const { isAuthenticated } = useAuth()
  const reducedMotion = usePrefersReducedMotion()
  const preset = useMemo(() => presetAnswersFromSearch(campaign, search), [campaign, search])
  const utm = useMemo(() => extractUtm(search), [search])
  const [startDate] = useState(() => startOfDay(new Date()))
  const [phase, setPhase] = useState<Phase>({ type: 'intro' })
  const [direction, setDirection] = useState<'forward' | 'back'>('forward')
  const [answers, setAnswers] = useState<ResolutionAnswers>(preset)
  const advanceTimer = useRef<number | null>(null)

  const totalSteps = campaign.steps.length
  const simulation = useMemo(
    () => (phase.type === 'result' ? campaign.simulate(answers, startDate) : null),
    [answers, campaign, phase.type, startDate],
  )

  useEffect(() => {
    trackEvent('resolution_view', { campaign: campaign.slug, ...utm })
  }, [campaign.slug, utm])

  useEffect(() => {
    if (phase.type !== 'calculating') return
    const timer = window.setTimeout(() => setPhase({ type: 'result' }), reducedMotion ? CALC_MS_REDUCED : CALC_MS)
    return () => window.clearTimeout(timer)
  }, [phase.type, reducedMotion])

  useEffect(() => {
    if (phase.type !== 'result' || !simulation) return
    tapFeedback(30)
    trackEvent('resolution_result', { campaign: campaign.slug, weeks: simulation.weeks })
    storeResolutionLead({
      campaign: campaign.slug,
      answers,
      weeks: simulation.weeks,
      targetDate: format(simulation.targetDate, 'yyyy-MM-dd'),
      utm,
      createdAt: Date.now(),
    })
  }, [answers, campaign.slug, phase.type, simulation, utm])

  useEffect(() => {
    window.scrollTo({ top: 0 })
  }, [phase])

  useEffect(
    () => () => {
      if (advanceTimer.current != null) window.clearTimeout(advanceTimer.current)
    },
    [],
  )

  function clearAdvance() {
    if (advanceTimer.current != null) {
      window.clearTimeout(advanceTimer.current)
      advanceTimer.current = null
    }
  }

  function goToStep(index: number, dir: 'forward' | 'back') {
    clearAdvance()
    setDirection(dir)
    if (index >= totalSteps) {
      trackEvent('resolution_calculate', { campaign: campaign.slug })
      setPhase({ type: 'calculating' })
      return
    }
    if (index < 0) {
      setPhase({ type: 'intro' })
      return
    }
    const step = campaign.steps[index]!
    setAnswers((prev) => {
      const value = initialStepValue(step, prev)
      return value === undefined ? prev : { ...prev, [step.key]: value }
    })
    setPhase({ type: 'step', index })
  }

  function handleEmailSignup() {
    if (isAuthenticated) {
      void navigate({ to: '/app' })
      return
    }
    trackEvent('resolution_signup_click', { campaign: campaign.slug, method: 'email', ...utm })
    void navigate({ to: '/auth/register' })
  }

  function googleSignupMetadata() {
    trackEvent('resolution_signup_click', { campaign: campaign.slug, method: 'google', ...utm })
    return buildResolutionOAuthMetadata(readResolutionLead())
  }

  if (phase.type === 'result') {
    if (!simulation) {
      return (
        <FunnelFrame>
          <div className="flex flex-col items-center gap-4 py-16 text-center" role="alert">
            <h1 className="text-2xl font-bold">Objectif trop lointain pour une estimation fiable</h1>
            <p className="text-text2">Essaie un objectif plus progressif : on avance par étapes.</p>
            <Button variant="pill" onClick={() => goToStep(0, 'back')}>
              Modifier mes réponses
            </Button>
          </div>
        </FunnelFrame>
      )
    }
    return (
      <FunnelFrame>
        <ResolutionResult
          campaign={campaign}
          answers={answers}
          simulation={simulation}
          startDate={startDate}
          authenticated={isAuthenticated}
          onEmailSignup={handleEmailSignup}
          getGoogleMetadata={googleSignupMetadata}
          onRestart={() => goToStep(0, 'back')}
        />
      </FunnelFrame>
    )
  }

  if (phase.type === 'calculating') {
    return (
      <FunnelFrame>
        <CalculatingScreen lines={campaign.calculating} durationMs={reducedMotion ? CALC_MS_REDUCED : CALC_MS} />
      </FunnelFrame>
    )
  }

  if (phase.type === 'intro') {
    return (
      <FunnelFrame>
        <div className="ob-step flex min-h-[calc(100svh-140px)] flex-col justify-center gap-6 py-8">
          <p className="text-sm font-semibold text-text2">{campaign.eyebrow}</p>
          <h1 className="text-[34px] leading-[1.08] font-bold tracking-tight text-balance sm:text-5xl">
            {campaignTitle(campaign, preset)}
          </h1>
          <p className="text-lg text-text2 text-pretty">{campaign.subtitle}</p>
          <TeaserCard />
          <Button
            variant="pill"
            className="w-full"
            onClick={() => {
              tapFeedback()
              trackEvent('resolution_start', { campaign: campaign.slug })
              goToStep(0, 'forward')
            }}
            data-testid="resolution-start"
          >
            {campaign.startLabel}
          </Button>
          <p className="text-center text-xs font-semibold text-text3">
            Gratuit · Sans inscription · Résultat immédiat
          </p>
        </div>
      </FunnelFrame>
    )
  }

  const step = campaign.steps[phase.index]!
  const value = answers[step.key]

  return (
    <FunnelFrame>
      <div className="flex items-center gap-3 pt-1">
        <Button
          type="button"
          size="icon"
          aria-label="Question précédente"
          onClick={() => goToStep(phase.index - 1, 'back')}
        >
          <ArrowLeft className="size-5" />
        </Button>
        <SegmentedProgress
          className="flex-1"
          total={totalSteps}
          filled={phase.index + 1}
          valueText={`Question ${phase.index + 1} sur ${totalSteps}`}
        />
      </div>

      <section
        key={step.key}
        data-dir={direction}
        className="ob-step flex flex-col gap-6 pt-8"
        aria-labelledby={`step-${step.key}`}
        data-testid={`resolution-step-${step.key}`}
      >
        <header>
          <p className="text-sm font-semibold text-text2">
            Question {phase.index + 1} sur {totalSteps}
          </p>
          <h1 id={`step-${step.key}`} className="mt-2 text-[28px] leading-tight font-bold text-balance">
            {step.title}
          </h1>
          {step.hint ? <p className="mt-2 text-text2">{step.hint}</p> : null}
        </header>

        {step.kind === 'choice' ? (
          <div role="radiogroup" aria-labelledby={`step-${step.key}`} className="flex flex-col gap-2.5">
            {step.options.map((option, optionIndex) => (
              <ChoiceCard
                key={option.value}
                role="radio"
                label={option.label}
                hint={option.hint}
                shortcut={optionIndex + 1}
                selected={value === option.value}
                onToggle={() => {
                  tapFeedback()
                  setAnswers((prev) => ({ ...prev, [step.key]: option.value }))
                  clearAdvance()
                  advanceTimer.current = window.setTimeout(
                    () => goToStep(phase.index + 1, 'forward'),
                    CHOICE_ADVANCE_MS,
                  )
                }}
              />
            ))}
          </div>
        ) : (
          <>
            <NumberStepField
              step={step}
              value={Number(value ?? step.defaultValue)}
              onChange={(next) => setAnswers((prev) => ({ ...prev, [step.key]: next }))}
            />
            <Button
              variant="pill"
              className="mt-2 w-full"
              onClick={() => goToStep(phase.index + 1, 'forward')}
              data-testid="resolution-next"
            >
              {phase.index + 1 === totalSteps ? 'Voir mon résultat' : 'Continuer'}
            </Button>
          </>
        )}
      </section>
    </FunnelFrame>
  )
}

function FunnelFrame({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto w-full max-w-md px-5 pb-8">{children}</div>
}

/** Aperçu « date masquée » de l'accroche : donne envie de connaître la sienne. */
function TeaserCard() {
  return (
    <div className="rounded-[20px] bg-surface p-5" aria-hidden>
      <p className="text-xs font-semibold text-text3">Ta date d’arrivée</p>
      <p className="mt-1 text-2xl font-bold tracking-tight text-text3 blur-[5px] select-none">14 mars 2027</p>
      <svg viewBox="0 0 280 60" className="mt-3 h-14 w-full">
        <path
          d="M4 52 C 60 50, 90 40, 130 30 S 220 10, 276 8"
          fill="none"
          stroke="var(--brand-accent)"
          strokeWidth={3}
          strokeLinecap="round"
          strokeDasharray="2 7"
        />
        <circle cx={276} cy={8} r={5} fill="var(--brand-accent)" />
      </svg>
    </div>
  )
}

function CalculatingScreen({ lines, durationMs }: { lines: string[]; durationMs: number }) {
  const [done, setDone] = useState(0)

  useEffect(() => {
    const interval = durationMs / (lines.length + 0.5)
    const timers = lines.map((_, index) =>
      window.setTimeout(() => {
        setDone(index + 1)
        tapFeedback()
      }, interval * (index + 1)),
    )
    return () => timers.forEach((timer) => window.clearTimeout(timer))
  }, [durationMs, lines])

  return (
    <div
      className="flex min-h-[calc(100svh-140px)] flex-col justify-center gap-8 py-10"
      role="status"
      aria-live="polite"
      data-testid="resolution-calculating"
    >
      <h1 className="text-[28px] leading-tight font-bold">On calcule ton parcours…</h1>
      <div
        className="rs-calc-bar h-2 overflow-hidden rounded-full bg-line"
        style={{ '--rs-calc-ms': `${durationMs}ms` } as React.CSSProperties}
      >
        <i className="bg-foreground" />
      </div>
      <ul className="flex flex-col gap-4">
        {lines.map((line, index) => {
          const checked = index < done
          return (
            <li
              key={line}
              className="rs-calc-line flex items-center gap-3 text-[17px] font-semibold"
              style={{ animationDelay: `${index * 120}ms` }}
            >
              <span
                aria-hidden
                className={cn(
                  'grid size-7 place-items-center rounded-full bg-surface2 text-cta-fg transition-colors duration-200',
                  checked && 'bg-accent-fill',
                )}
              >
                <Check
                  className={cn('size-4 transition-[opacity,transform] duration-200', checked ? 'scale-100 opacity-100' : 'scale-50 opacity-0')}
                  strokeWidth={3}
                />
              </span>
              <span className={checked ? 'text-foreground' : 'text-text3'}>{line}</span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
