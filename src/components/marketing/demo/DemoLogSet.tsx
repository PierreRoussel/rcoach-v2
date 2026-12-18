import { Check, Clock, Dumbbell, Flame, Trophy, TrendingUp } from 'lucide-react'
import { useState } from 'react'

import { bumpWeightKg, formatWeightKg } from '@/components/marketing/demo/demo-math'
import { cn } from '@/lib/utils'

type Phase = 'active' | 'recap'

type Ripple = { id: number; x: number; y: number; size: number }

const RECORDS = [
  { name: 'Squat barre', detail: '142,5 kg × 5', kind: 'Record volume' },
  { name: 'Squat barre', detail: '1RM est. 160 kg', kind: 'Record 1RM' },
] as const

/**
 * Démo compacte : surcharge + validation (sans liste de séries qui déborde) → récap.
 */
export function DemoLogSet() {
  const [phase, setPhase] = useState<Phase>('active')
  const [suggested, setSuggested] = useState(142.5)
  const [validated, setValidated] = useState(false)
  const [bursting, setBursting] = useState(false)
  const [leaving, setLeaving] = useState(false)
  const [ripples, setRipples] = useState<Ripple[]>([])

  function bumpSuggestion() {
    setSuggested((weight) => bumpWeightKg(weight))
    setValidated(false)
  }

  function spawnRipple(event: React.PointerEvent<HTMLButtonElement>) {
    if (validated) {
      return
    }
    const rect = event.currentTarget.getBoundingClientRect()
    const size = Math.max(rect.width, rect.height) * 2
    const ripple: Ripple = {
      id: Date.now() + Math.random(),
      x: event.clientX - rect.left - size / 2,
      y: event.clientY - rect.top - size / 2,
      size,
    }
    setRipples((current) => [...current, ripple])
    window.setTimeout(() => {
      setRipples((current) => current.filter((item) => item.id !== ripple.id))
    }, 650)
  }

  function validateSet() {
    if (validated) {
      return
    }
    setValidated(true)
    setBursting(true)
    window.setTimeout(() => setBursting(false), 520)
  }

  function finishSession() {
    if (!validated) {
      validateSet()
    }
    setLeaving(true)
    window.setTimeout(() => {
      setPhase('recap')
      setLeaving(false)
    }, 280)
  }

  function replay() {
    setSuggested(142.5)
    setValidated(false)
    setBursting(false)
    setPhase('active')
  }

  if (phase === 'recap') {
    return (
      <div
        className="mkt-demo mkt-demo-recap flex h-full flex-col"
        data-testid="demo-recap"
        onClick={replay}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            replay()
          }
        }}
        role="button"
        tabIndex={0}
        aria-label="Récap séance — toucher pour rejouer"
      >
        <div className="mkt-demo-scroll flex flex-1 flex-col gap-3 px-3 pb-5 pt-5">
          <div className="mkt-demo-trophy mx-auto flex size-14 items-center justify-center rounded-full bg-[color:var(--mkt-demo-surface)] text-[color:var(--mkt-demo-accent)]">
            <Trophy className="size-7" strokeWidth={1.75} aria-hidden />
          </div>
          <div className="text-center">
            <p className="font-display text-xl font-bold text-[color:var(--mkt-demo-text)]">
              2 nouveaux records !
            </p>
            <p className="mt-1 text-[12px] leading-snug text-[color:var(--mkt-demo-muted)]">
              Performance exceptionnelle, tu progresses à vue d’œil.
            </p>
            <p className="mt-2 text-sm font-bold text-[color:var(--mkt-demo-text)]">
              Haut du corps
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <RecapStat
              icon={<Clock className="size-3.5" strokeWidth={1.75} aria-hidden />}
              value="48 min"
              label="Durée"
            />
            <RecapStat
              icon={<Flame className="size-3.5" strokeWidth={1.75} aria-hidden />}
              value="312 kcal"
              label="Dépense est."
            />
            <RecapStat
              icon={<Dumbbell className="size-3.5" strokeWidth={1.75} aria-hidden />}
              value="2 850 kg"
              label="Tonnage"
            />
            <RecapStat
              icon={<Trophy className="size-3.5" strokeWidth={1.75} aria-hidden />}
              value="2"
              label="Records"
            />
          </div>

          <div className="flex items-start gap-2 rounded-[16px] bg-[color:var(--mkt-demo-surface)] px-3 py-2.5">
            <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-xl bg-[color:var(--mkt-demo-surface2)] text-[color:var(--mkt-demo-flame)]">
              <Flame className="size-3.5" strokeWidth={1.75} aria-hidden />
            </span>
            <p className="text-[11px] leading-snug text-[color:var(--mkt-demo-text)]">
              <span className="font-semibold">Vous avancez vers votre objectif !</span> 312 kcal ≈
              35 g de gras brûlé !
            </p>
          </div>

          <p className="text-center text-[11px] tabular-nums text-[color:var(--mkt-demo-muted)]">
            4 séries validées
          </p>

          <div className="space-y-2">
            <p className="text-[12px] font-semibold text-[color:var(--mkt-demo-text)]">
              Nouveaux records
            </p>
            <ul className="space-y-1.5">
              {RECORDS.map((record, index) => (
                <li
                  key={`${record.name}-${record.kind}`}
                  className="mkt-demo-record flex items-start justify-between gap-2 rounded-2xl bg-[color:var(--mkt-demo-surface)] px-2.5 py-2"
                  style={{ animationDelay: `${120 + index * 90}ms` }}
                >
                  <div className="min-w-0">
                    <p className="truncate text-[12px] font-bold text-[color:var(--mkt-demo-text)]">
                      {record.name}
                    </p>
                    <p className="text-[10px] tabular-nums text-[color:var(--mkt-demo-muted)]">
                      {record.detail}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-full bg-[color:var(--mkt-demo-cta-bg)] px-2 py-0.5 text-[9px] font-bold text-[color:var(--mkt-demo-cta-fg)]">
                    {record.kind}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div
      className={cn('mkt-demo flex h-full flex-col', leaving && 'mkt-demo-leaving')}
      data-testid="demo-active"
    >
      <header className="mkt-demo-top">
        <p className="mkt-demo-kicker">Séance active</p>
        <p className="mkt-demo-title">Haut du corps</p>
      </header>

      <div className="flex flex-1 flex-col gap-3 px-3 pb-3 pt-3">
        <div
          className={cn(
            'mkt-demo-set-row rounded-[18px] bg-[color:var(--mkt-demo-surface)] p-3',
            validated && 'is-done',
            bursting && 'is-pop',
          )}
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[15px] font-bold text-[color:var(--mkt-demo-text)]">Squat barre</p>
              <p className="text-[11px] text-[color:var(--mkt-demo-muted)]">Jambes · Barre</p>
            </div>
            <span className="rounded-full bg-[color:var(--mkt-demo-surface2)] px-2 py-1 text-[10px] font-semibold text-[color:var(--mkt-demo-accent)]">
              Série 2/4
            </span>
          </div>

          <div className="mt-3 rounded-[14px] bg-[color:var(--mkt-demo-surface2)] p-2.5">
            <p className="flex items-center gap-1.5 text-[10px] font-semibold text-[color:var(--mkt-demo-muted)]">
              <TrendingUp className="size-3.5 text-[color:var(--mkt-demo-accent)]" aria-hidden />
              Séance précédente (5 déc.)
            </p>
            <p className="mt-1 text-[13px] font-bold tabular-nums text-[color:var(--mkt-demo-text)]">
              140 kg × 5 @ 8
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <button
                type="button"
                className="rounded-full bg-[color:var(--mkt-demo-cta-bg)] px-2.5 py-1.5 text-[10px] font-bold text-[color:var(--mkt-demo-cta-fg)]"
                onClick={() => setSuggested(142.5)}
                data-testid="demo-apply-overload"
              >
                Essaie {formatWeightKg(suggested)} kg × 5
              </button>
              <button
                type="button"
                className="rounded-full bg-[color:var(--mkt-demo-surface)] px-2.5 py-1.5 text-[10px] font-semibold text-[color:var(--mkt-demo-text)]"
                onClick={bumpSuggestion}
              >
                +2,5 kg
              </button>
            </div>
            <p className="mt-1.5 text-[9px] italic text-[color:var(--mkt-demo-muted)]">
              Appliqué aux séries de travail uniquement.
            </p>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2">
            <div className="rounded-[14px] bg-[color:var(--mkt-demo-surface2)] px-2.5 py-2 text-center">
              <p className="text-[10px] text-[color:var(--mkt-demo-muted)]">Charge</p>
              <p className="font-display text-lg font-bold tabular-nums text-[color:var(--mkt-demo-text)]">
                {formatWeightKg(suggested)}
              </p>
              <p className="text-[10px] text-[color:var(--mkt-demo-muted)]">kg</p>
            </div>
            <div className="rounded-[14px] bg-[color:var(--mkt-demo-surface2)] px-2.5 py-2 text-center">
              <p className="text-[10px] text-[color:var(--mkt-demo-muted)]">Reps</p>
              <p className="font-display text-lg font-bold tabular-nums text-[color:var(--mkt-demo-text)]">
                5
              </p>
              <p className="text-[10px] text-[color:var(--mkt-demo-muted)]">cibles</p>
            </div>
          </div>

          <div className="relative mt-3">
            {/* Halo d'invitation hors du bouton (overflow masqué pour le ripple), animé en transform/opacity. */}
            {!validated ? <span className="mkt-demo-validate-halo" aria-hidden /> : null}
            <button
              type="button"
              className={cn(
                'mkt-demo-validate relative flex w-full items-center justify-center gap-2 overflow-hidden rounded-[22px] py-3 text-[13px] font-bold transition-transform active:scale-[0.98]',
                validated
                  ? 'bg-[color:var(--mkt-demo-sage)] text-[color:var(--mkt-demo-bg)]'
                  : 'bg-[color:var(--mkt-demo-cta-bg)] text-[color:var(--mkt-demo-cta-fg)]',
              )}
              onPointerDown={spawnRipple}
              onClick={validateSet}
              disabled={validated}
              data-testid="demo-validate-set"
            >
              {ripples.map((ripple) => (
                <span
                  key={ripple.id}
                  className="mkt-demo-ripple"
                  style={{ left: ripple.x, top: ripple.y, width: ripple.size, height: ripple.size }}
                  aria-hidden
                />
              ))}
              <span
                className={cn(
                  'mkt-demo-check flex size-7 items-center justify-center rounded-full',
                  validated
                    ? 'bg-[color:color-mix(in_srgb,var(--mkt-demo-bg)_18%,transparent)]'
                    : 'bg-[color:color-mix(in_srgb,var(--mkt-demo-cta-fg)_12%,transparent)]',
                  bursting && 'is-burst',
                )}
              >
                <Check className="size-4" strokeWidth={2.5} aria-hidden />
              </span>
              {validated ? 'Série validée' : 'Valider la série'}
            </button>
          </div>
        </div>
      </div>

      <div className="border-t border-[color:var(--mkt-demo-line)] px-3 py-3">
        <button
          type="button"
          className="mkt-demo-btn-cta"
          onClick={finishSession}
          data-testid="demo-finish-session"
        >
          Terminer la séance
        </button>
      </div>
    </div>
  )
}

function RecapStat({
  icon,
  value,
  label,
}: {
  icon: React.ReactNode
  value: string
  label: string
}) {
  return (
    <div className="rounded-[16px] bg-[color:var(--mkt-demo-surface)] p-2.5">
      <div className="mb-1.5 flex size-7 items-center justify-center rounded-lg bg-[color:var(--mkt-demo-surface2)] text-[color:var(--mkt-demo-accent)]">
        {icon}
      </div>
      <p className="text-[15px] font-bold tabular-nums leading-none text-[color:var(--mkt-demo-text)]">
        {value}
      </p>
      <p className="mt-1 text-[10px] font-semibold text-[color:var(--mkt-demo-muted)]">{label}</p>
    </div>
  )
}
