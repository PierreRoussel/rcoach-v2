import { useNavigate } from '@tanstack/react-router'
import { ArrowLeft, ArrowRight, ChartLine, ClipboardList, Clock, Users } from 'lucide-react'
import { useEffect, useRef, type ReactNode } from 'react'

import {
  ActivityFields,
  ChannelField,
  CoachTypeField,
  DeliveryField,
  IdentityFields,
  SpecialtyField,
} from '@/components/coach-onboarding/fields'
import { NextStepsList } from '@/components/coach-onboarding/NextStepsList'
import { PreviewPanel } from '@/components/coach-onboarding/PreviewPanel'
import { Button } from '@/components/ui/button'
import { BrandLogo, DrawCheck, Pill, SegmentedProgress } from '@/design-system'
import { useCoachOnboarding, type SaveState } from '@/hooks/useCoachOnboarding'
import {
  ACQUISITION_CHANNELS,
  COACH_TYPES,
  firstNameOf,
  initials,
  isOptionalStep,
  NUMBERED_STEP_COUNT,
  nextStepsFor,
  type OnboardingStep,
  primaryLabel,
  progressFilled,
  SPECIALTIES,
  stepNumber,
  toggleSingle,
  toggleSpecialty,
} from '@/lib/coach/coach-onboarding'
import { cn } from '@/lib/utils'

const STEP_TITLES: Record<OnboardingStep, string> = {
  bienvenue: 'Bienvenue',
  identite: 'Comment vos clients vous verront',
  metier: 'Quel est votre cœur de métier ?',
  profil: 'Comment vous définissez-vous ?',
  activite: 'Votre activité aujourd’hui',
  source: 'Comment avez-vous connu RCoach ?',
  fin: 'Votre espace est prêt.',
}

const SAVE_LABELS: Record<SaveState, string> = {
  idle: 'Enregistré automatiquement',
  saving: 'Enregistrement…',
  saved: 'Enregistré automatiquement',
  local: 'Enregistré sur cet appareil',
}

function isTypingTarget(target: EventTarget | null) {
  return target instanceof HTMLElement && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')
}

function isActionTarget(target: EventTarget | null) {
  return (
    target instanceof HTMLElement &&
    Boolean(target.closest('button,a,[role="radio"],[role="checkbox"]'))
  )
}

/** Onboarding coach plein écran : colonne de questions + aperçu en direct (≥1024 px). */
export function CoachOnboardingFlow() {
  const flow = useCoachOnboarding()
  const navigate = useNavigate()
  const headingRef = useRef<HTMLHeadingElement>(null)
  const firstRender = useRef(true)
  const { step, answers } = flow

  async function primary() {
    if (step === 'fin') {
      if (await flow.finish()) await navigate({ to: '/coach' })
      return
    }
    flow.next()
  }

  // Focus : titre de l'étape (lecteur d'écran), champ nom sur l'identité.
  useEffect(() => {
    if (!flow.ready) return
    if (firstRender.current) {
      firstRender.current = false
      return
    }
    if (step === 'identite') {
      document.getElementById('ob-display-name')?.focus({ preventScroll: true })
    } else {
      headingRef.current?.focus({ preventScroll: true })
    }
    window.scrollTo({ top: 0 })
  }, [step, flow.ready])

  // Clavier : Entrée = continuer, Échap = retour, chiffres = choix.
  const handlers = useRef({ primary, flow })
  useEffect(() => {
    handlers.current = { primary, flow }
  })
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const { primary: go, flow: f } = handlers.current
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return
      if (event.key === 'Enter' && !isActionTarget(event.target)) {
        event.preventDefault()
        void go()
        return
      }
      if (event.key === 'Escape') {
        event.preventDefault()
        f.back()
        return
      }
      if (isTypingTarget(event.target) || !/^[1-9]$/.test(event.key)) return
      const index = Number(event.key) - 1
      if (f.step === 'metier') {
        const item = SPECIALTIES[index]
        if (!item) return
        const result = toggleSpecialty(f.answers.specialties, item.id)
        f.update({ specialties: result.value })
        f.setError(result.error)
      } else if (f.step === 'profil') {
        const item = COACH_TYPES[index]
        if (item) f.update({ coachType: toggleSingle(f.answers.coachType, item.id) })
      } else if (f.step === 'source') {
        const item = ACQUISITION_CHANNELS[index]
        if (item) f.update({ channel: toggleSingle(f.answers.channel, item.id) })
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  if (!flow.ready) {
    return <div className="min-h-svh bg-background" aria-busy="true" />
  }

  const number = stepNumber(step)
  const firstName = firstNameOf(flow.profile?.display_name) || firstNameOf(answers.displayName)
  const optional = isOptionalStep(step)

  const heading = (text: ReactNode) => (
    <h1
      ref={headingRef}
      tabIndex={-1}
      className="text-[28px] leading-[1.1] font-extrabold tracking-[-0.025em] text-balance outline-none sm:text-[34px]"
    >
      {text}
    </h1>
  )
  const lede = (text: string) => (
    <p className="mt-2.5 max-w-[48ch] text-[15px] text-pretty text-text2 sm:text-base">{text}</p>
  )
  const block = 'mt-6 sm:mt-[30px]'

  let body: ReactNode
  switch (step) {
    case 'bienvenue':
      body = (
        <>
          <div className="mb-[22px] inline-flex items-center gap-2.5 rounded-full bg-surface py-1.5 pr-3.5 pl-1.5 text-[13.5px] font-semibold text-text2 shadow-[inset_0_0_0_1px_var(--line)]">
            <span className="grid size-7 place-items-center rounded-full bg-accent-fill text-xs font-extrabold text-cta-fg">
              {initials(answers.displayName || firstName)}
            </span>
            Connecté·e en tant que {firstName || 'vous'}
          </div>
          {heading(`Bienvenue dans votre espace coach${firstName ? `, ${firstName}` : ''}`)}
          {lede('Quelques questions pour préparer un tableau de bord à votre image.')}
          <ul className="mt-6 grid gap-2.5 sm:mt-[30px]">
            {[
              [Users, 'Tous vos clients au même endroit', 'Séances, nutrition et ressentis, sans tableur.'],
              [ClipboardList, 'Des programmes en quelques clics', 'Modèles réutilisables, envoyés directement dans l’app.'],
              [ChartLine, 'Une vision claire de la progression', 'Alertes et tendances pour agir au bon moment.'],
            ].map(([Icon, title, text]) => {
              const I = Icon as typeof Users
              return (
                <li
                  key={title as string}
                  className="flex items-center gap-3.5 rounded-[20px] bg-surface px-[18px] py-4 shadow-[inset_0_0_0_1px_var(--line)]"
                >
                  <span className="grid size-10 flex-none place-items-center rounded-[13px] bg-soft-accent text-brand-accent">
                    <I className="size-[19px]" aria-hidden />
                  </span>
                  <div>
                    <b className="block text-[15.5px]">{title as string}</b>
                    <span className="text-sm text-text2">{text as string}</span>
                  </div>
                </li>
              )
            })}
          </ul>
        </>
      )
      break
    case 'identite':
      body = (
        <>
          {heading(STEP_TITLES.identite)}
          {lede('C’est le nom qui s’affiche dans l’app de vos clients.')}
          <div className={block}>
            <IdentityFields answers={answers} update={flow.update} invalid={Boolean(flow.error)} />
          </div>
        </>
      )
      break
    case 'metier':
      body = (
        <>
          {heading(STEP_TITLES.metier)}
          {lede('Jusqu’à 3 choix. On adapte vos exemples et suggestions.')}
          <div className={block}>
            <SpecialtyField answers={answers} update={flow.update} onError={flow.setError} shortcuts />
          </div>
        </>
      )
      break
    case 'profil':
      body = (
        <>
          {heading(STEP_TITLES.profil)}
          <div className={block}>
            <CoachTypeField answers={answers} update={flow.update} shortcuts />
          </div>
          <div className={block}>
            <DeliveryField answers={answers} update={flow.update} />
          </div>
        </>
      )
      break
    case 'activite':
      body = (
        <>
          {heading(STEP_TITLES.activite)}
          {lede('Pour dimensionner votre espace, rien de plus.')}
          <div className={block}>
            <ActivityFields answers={answers} update={flow.update} />
          </div>
        </>
      )
      break
    case 'source':
      body = (
        <>
          {heading(STEP_TITLES.source)}
          {lede('Ça nous aide à savoir où parler de nous.')}
          <div className={block}>
            <ChannelField answers={answers} update={flow.update} shortcuts />
          </div>
        </>
      )
      break
    case 'fin':
      body = (
        <>
          <DrawCheck className="mb-6" />
          {heading(STEP_TITLES.fin)}
          {lede(
            `Voici par où commencer${firstName ? `, ${firstName}` : ''}. Ces étapes vous attendront aussi sur votre dashboard.`,
          )}
          <NextStepsList steps={nextStepsFor(answers)} animated className="mt-7" />
        </>
      )
      break
  }

  const error = flow.error ?? (step === 'fin' ? flow.finishError : null)

  return (
    <div className="min-h-svh bg-background text-foreground lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(440px,40%)]">
      <div className="flex min-h-svh min-w-0 flex-col">
        <header className="grid grid-cols-[auto_1fr_auto] items-center gap-3.5 px-5 py-3.5 sm:grid-cols-[1fr_auto_1fr] sm:gap-6 sm:px-10 sm:py-[22px]">
          <div className="flex items-center gap-2.5">
            <BrandLogo compact imageClassName="size-[30px] rounded-[9px]" />
            <span className="hidden text-[17px] font-extrabold tracking-tight sm:inline">RCoach</span>
            <Pill tone="accent" className="hidden px-[9px] text-[11px] font-bold tracking-[0.12em] uppercase sm:inline-flex">
              Espace coach
            </Pill>
          </div>
          <SegmentedProgress
            total={NUMBERED_STEP_COUNT}
            filled={progressFilled(step)}
            className={cn('w-auto sm:w-[280px]', step === 'bienvenue' && 'invisible')}
          />
          <div className="flex items-center gap-2 justify-self-end text-[13px] text-text3" aria-live="polite">
            <span
              className={cn(
                'size-1.5 rounded-full bg-sage',
                flow.saveState === 'local' && 'bg-accent-ui',
                flow.saveState === 'saving' && 'animate-pulse',
              )}
              aria-hidden
            />
            <span className="hidden sm:inline" data-testid="coach-onboarding-save-state">
              {SAVE_LABELS[flow.saveState]}
            </span>
          </div>
        </header>

        <main className="flex flex-1 justify-center px-5 pt-5 pb-36 sm:px-10 sm:pt-[5vh] sm:pb-6">
          <div className="relative w-full max-w-[560px]">
            <p className="sr-only" aria-live="polite" aria-atomic="true">
              {number ? `Étape ${number} sur ${NUMBERED_STEP_COUNT} : ` : ''}
              {STEP_TITLES[step]}
            </p>
            <section
              key={step}
              data-dir={flow.dir < 0 ? 'back' : undefined}
              data-testid={`coach-onboarding-step-${step}`}
              aria-label={STEP_TITLES[step]}
              className="ob-step"
            >
              {number ? (
                <p className="mb-3.5 flex items-center gap-2.5 text-xs font-bold tracking-[0.12em] text-brand-accent uppercase">
                  Étape {number} sur {NUMBERED_STEP_COUNT}
                  {optional ? (
                    <span className="rounded-full bg-surface2 px-2 py-[3px] text-xs font-semibold tracking-[0.06em] text-text3 normal-case">
                      Facultatif
                    </span>
                  ) : null}
                </p>
              ) : null}
              {body}

              <p
                id="ob-error"
                role="alert"
                className={cn(
                  'mt-2.5 min-h-5 text-[13.5px] text-flame transition-[opacity,transform] duration-200',
                  error ? 'opacity-100' : '-translate-y-1 opacity-0',
                )}
              >
                {error ?? ''}
              </p>

              <div
                className={cn(
                  'fixed inset-x-0 bottom-0 z-10 flex items-center gap-2.5 bg-background/95 px-5 pt-3 pb-[calc(16px+env(safe-area-inset-bottom))] backdrop-blur sm:static sm:mt-6 sm:bg-transparent sm:p-0 sm:backdrop-blur-none',
                  step === 'bienvenue' && 'sm:justify-start',
                )}
              >
                {step !== 'bienvenue' ? (
                  <Button
                    type="button"
                    variant="ghost"
                    className="h-12 flex-none rounded-3xl px-3 text-[15px] text-text2 sm:px-4"
                    onClick={flow.back}
                    aria-label="Retour"
                  >
                    <ArrowLeft className="size-[18px]" aria-hidden />
                    <span className="hidden sm:inline">Retour</span>
                  </Button>
                ) : null}
                {step !== 'bienvenue' ? <span className="hidden flex-1 sm:block" /> : null}
                {optional ? (
                  <Button
                    type="button"
                    variant="ghost"
                    className="h-12 flex-none rounded-3xl px-3 text-[15px] text-text2 sm:px-4"
                    onClick={flow.skip}
                  >
                    Passer
                  </Button>
                ) : null}
                <Button
                  type="button"
                  variant="default"
                  size="lg"
                  className="h-14 min-w-0 flex-1 px-[18px] sm:flex-none sm:px-7"
                  onClick={() => void primary()}
                  disabled={flow.finishing}
                  data-testid="coach-onboarding-primary"
                >
                  {flow.finishing ? 'Activation…' : primaryLabel(step)}
                  <ArrowRight className="size-[18px]" aria-hidden />
                </Button>
                {step === 'bienvenue' ? (
                  <kbd className="ml-1.5 hidden rounded-md bg-surface px-1.5 py-0.5 font-body text-[11px] font-bold text-text2 shadow-[inset_0_0_0_1px_var(--line)] sm:inline">
                    Entrée ↵
                  </kbd>
                ) : null}
              </div>

              {step === 'bienvenue' ? (
                <p className="mt-3.5 flex items-center gap-2 text-[13.5px] text-text3">
                  <Clock className="size-[15px]" aria-hidden />
                  1 minute, tout est modifiable ensuite.
                </p>
              ) : null}
            </section>
          </div>
        </main>
      </div>

      <aside className="sticky top-0 hidden h-svh flex-col py-4 pr-4 lg:flex" aria-hidden>
        <PreviewPanel step={step} answers={answers} />
      </aside>
    </div>
  )
}
