import { Link } from '@tanstack/react-router'
import { addWeeks, format } from 'date-fns'
import { fr } from 'date-fns/locale'
import { Check, Mail, RotateCcw } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

import { GoogleSignInButton } from '@/components/auth/GoogleSignInButton'
import { CampaignFeatureList } from '@/components/marketing/resolution/CampaignFeatureList'
import { ResolutionChart } from '@/components/marketing/resolution/ResolutionChart'
import { Button } from '@/components/ui/button'
import { EstimateNotice } from '@/design-system'
import { useCountUp } from '@/hooks/useCountUp'
import { LEGAL_PATHS } from '@/lib/legal/config'
import type { ResolutionAnswers, ResolutionCampaign } from '@/lib/marketing/resolution-campaigns'
import type { ResolutionSimulation } from '@/lib/marketing/resolution-simulator'
import { cn } from '@/lib/utils'

type ResolutionResultProps = {
  campaign: ResolutionCampaign
  answers: ResolutionAnswers
  simulation: ResolutionSimulation
  startDate: Date
  authenticated: boolean
  onEmailSignup: () => void
  /** Lu au clic Google : trace l'événement et renvoie l'attribution du compte. */
  getGoogleMetadata: () => Record<string, unknown> | undefined
  onRestart: () => void
}

function formatDay(date: Date) {
  return format(date, 'd MMMM yyyy', { locale: fr })
}

function formatShortDay(date: Date) {
  return format(date, 'd MMM', { locale: fr })
}

function formatValue(value: number, unit: string) {
  const rounded = Math.round(value * 10) / 10
  return `${String(rounded).replace('.', ',')} ${unit}`
}

export function ResolutionResult({
  campaign,
  answers,
  simulation,
  startDate,
  authenticated,
  onEmailSignup,
  getGoogleMetadata,
  onRestart,
}: ResolutionResultProps) {
  const weeks = Math.round(useCountUp(simulation.weeks, 1100))
  const signupRef = useRef<HTMLDivElement>(null)
  const [signupVisible, setSignupVisible] = useState(false)

  useEffect(() => {
    const node = signupRef.current
    if (!node || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(([entry]) => setSignupVisible(Boolean(entry?.isIntersecting)), {
      threshold: 0.2,
    })
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  const isPercent = simulation.unit === '%'
  const startLabel = isPercent ? 'Aujourd’hui' : `Aujourd’hui · ${formatValue(simulation.startValue, simulation.unit)}`
  const endLabel = isPercent
    ? formatShortDay(simulation.targetDate)
    : `${formatShortDay(simulation.targetDate)} · ${formatValue(simulation.targetValue, simulation.unit)}`

  return (
    <div className="flex flex-col gap-4 pb-4" data-testid="resolution-result">
      <section className="pt-2 text-center">
        <p className="rs-rise text-sm font-semibold text-text2">{campaign.resultLead(answers)}</p>
        <h1
          className="rs-reveal mt-1 text-[40px] leading-[1.05] font-bold tracking-tight text-balance sm:text-5xl"
          style={{ animationDelay: '120ms' }}
          data-testid="resolution-date"
        >
          {formatDay(simulation.targetDate)}
        </h1>
        <p className="rs-rise mt-2 text-base text-text2 tabular-nums" style={{ animationDelay: '260ms' }}>
          soit dans <strong className="font-bold text-foreground">{weeks} semaines</strong>
        </p>
      </section>

      <section className="rs-rise rounded-[20px] bg-surface p-5" style={{ animationDelay: '200ms' }}>
        <ResolutionChart simulation={simulation} startLabel={startLabel} endLabel={endLabel} />
        <dl className="mt-4 divide-y divide-line border-t border-line">
          {simulation.stats.map((stat) => (
            <div key={stat.label} className="flex items-baseline justify-between gap-3 py-3 last:pb-0">
              <dt className="text-sm text-text2">{stat.label}</dt>
              <dd className="text-lg font-bold tabular-nums">{stat.value}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="rounded-[20px] bg-surface p-5" aria-labelledby="resolution-steps-title">
        <h2 id="resolution-steps-title" className="text-base font-bold">
          Tes étapes
        </h2>
        <ol className="mt-3 flex flex-col">
          {simulation.milestones.map((milestone, index) => {
            const last = index === simulation.milestones.length - 1
            return (
              <li
                key={`${milestone.week}-${milestone.label}`}
                className="rs-rise relative flex gap-3.5 pb-4 last:pb-0"
                style={{ animationDelay: `${700 + index * 160}ms` }}
              >
                {!last ? <span aria-hidden className="absolute top-7 bottom-0 left-[13px] w-0.5 bg-line" /> : null}
                <span
                  aria-hidden
                  className={cn(
                    'relative grid size-7 flex-none place-items-center rounded-full bg-surface2 text-xs font-bold',
                    last && 'bg-accent-fill text-cta-fg',
                  )}
                >
                  {last ? <Check className="size-4" strokeWidth={3} /> : index + 1}
                </span>
                <span className="min-w-0 pt-0.5">
                  <span className="block text-[15px] font-semibold">{milestone.label}</span>
                  <span className="block text-sm text-text3 tabular-nums">
                    Semaine {milestone.week} · {formatShortDay(addWeeks(startDate, milestone.week))}
                  </span>
                </span>
              </li>
            )
          })}
        </ol>
      </section>

      <CampaignFeatureList features={campaign.features} />

      <div ref={signupRef} id="resolution-signup" className="rounded-[20px] bg-surface p-5">
        <h2 className="text-xl font-bold text-balance">Atteins-le avec RCoach, gratuitement</h2>
        <p className="mt-1 text-sm text-text2">Ton plan est prêt, il ne reste qu’à le lancer.</p>
        <div className="mt-5 flex flex-col gap-3">
          {authenticated ? (
            <Button type="button" variant="pill" className="w-full" onClick={onEmailSignup}>
              Ouvrir l’app
            </Button>
          ) : (
            <>
              <GoogleSignInButton
                emphasis="primary"
                showDivider={false}
                getMetadata={getGoogleMetadata}
                testId="resolution-google"
              />
              <p className="text-center text-xs font-semibold text-text3">
                1 clic · Gratuit · Sans carte bancaire
              </p>
              <div className="flex items-center gap-3 text-[13px] text-text2" aria-hidden>
                <span className="h-px flex-1 bg-line" />
                ou
                <span className="h-px flex-1 bg-line" />
              </div>
              <Button
                type="button"
                variant="tonal"
                className="min-h-[52px] w-full rounded-[26px] text-[15px]"
                onClick={onEmailSignup}
                data-testid="resolution-signup-email"
              >
                <Mail className="size-[18px]" aria-hidden />
                Continuer avec mon e-mail
              </Button>
              <p className="text-center text-xs text-text3">
                En continuant, tu acceptes les{' '}
                <a href={LEGAL_PATHS.terms} className="underline underline-offset-2">
                  CGU
                </a>{' '}
                et la{' '}
                <a href={LEGAL_PATHS.privacy} className="underline underline-offset-2">
                  politique de confidentialité
                </a>
                .
              </p>
            </>
          )}
        </div>
        {authenticated ? null : (
          <p className="mt-4 text-center text-sm text-text2">
            Déjà un compte ?{' '}
            <Link to="/auth/login" className="font-semibold text-brand-accent">
              Se connecter
            </Link>
          </p>
        )}
      </div>

      <EstimateNotice className="px-1 text-center" />

      <button
        type="button"
        onClick={onRestart}
        className="mx-auto inline-flex h-11 items-center gap-2 rounded-full px-4 text-sm font-semibold text-text2"
      >
        <RotateCcw className="size-4" aria-hidden />
        Refaire la simulation
      </button>

      <div
        className={cn(
          'fixed inset-x-0 bottom-0 z-30 bg-background/95 px-5 pt-3 pb-[max(12px,env(safe-area-inset-bottom))] backdrop-blur-md transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]',
          signupVisible && 'translate-y-full',
        )}
        aria-hidden={signupVisible}
      >
        <Button
          type="button"
          variant="pill"
          className="mx-auto flex w-full max-w-md"
          tabIndex={signupVisible ? -1 : 0}
          onClick={() => {
            signupRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
          }}
        >
          Atteindre mon objectif · gratuit
        </Button>
      </div>
    </div>
  )
}
