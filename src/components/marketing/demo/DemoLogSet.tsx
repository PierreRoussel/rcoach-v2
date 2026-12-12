import { Check, Clock, Dumbbell, Flame, Trophy, TrendingUp } from 'lucide-react'
import { useState } from 'react'

import { bumpWeightKg, formatWeightKg } from '@/components/marketing/demo/demo-math'
import { cn } from '@/lib/utils'

type Phase = 'active' | 'recap'

type SetRow = {
  id: number
  reps: number
  weightKg: number
  lastKg: number
  lastReps: number
  done: boolean
}

const INITIAL_SETS: SetRow[] = [
  { id: 1, reps: 5, weightKg: 140, lastKg: 137.5, lastReps: 5, done: true },
  { id: 2, reps: 5, weightKg: 142.5, lastKg: 140, lastReps: 5, done: false },
  { id: 3, reps: 5, weightKg: 142.5, lastKg: 140, lastReps: 4, done: false },
  { id: 4, reps: 5, weightKg: 142.5, lastKg: 137.5, lastReps: 5, done: false },
]

const RECORDS = [
  { name: 'Squat barre', detail: '142,5 kg × 5', kind: 'Record volume' },
  { name: 'Squat barre', detail: '1RM est. 160 kg', kind: 'Record 1RM' },
] as const

/**
 * Démo fidèle au flux réel : séance active → récap post-séance (sans CTA historique).
 */
export function DemoLogSet() {
  const [phase, setPhase] = useState<Phase>('active')
  const [sets, setSets] = useState(INITIAL_SETS)
  const [suggested, setSuggested] = useState(142.5)
  const [applied, setApplied] = useState(true)
  const [leaving, setLeaving] = useState(false)
  const [popId, setPopId] = useState<number | null>(null)

  const doneCount = sets.filter((set) => set.done).length
  const pending = sets.find((set) => !set.done)
  const activeId = pending?.id ?? null

  function applySuggestion() {
    setApplied(true)
    setSets((prev) =>
      prev.map((set) => (set.done ? set : { ...set, weightKg: suggested, reps: 5 })),
    )
  }

  function bumpSuggestion() {
    const next = bumpWeightKg(suggested)
    setSuggested(next)
    if (applied) {
      setSets((prev) =>
        prev.map((set) => (set.done ? set : { ...set, weightKg: next })),
      )
    }
  }

  function validateSet(id: number) {
    setPopId(id)
    setSets((prev) =>
      prev.map((set) => (set.id === id ? { ...set, done: true, weightKg: suggested } : set)),
    )
    window.setTimeout(() => setPopId((current) => (current === id ? null : current)), 520)
  }

  function finishSession() {
    if (doneCount === 0 && pending) {
      validateSet(pending.id)
    }
    setLeaving(true)
    window.setTimeout(() => {
      setPhase('recap')
      setLeaving(false)
    }, 280)
  }

  function replay() {
    setSets(INITIAL_SETS)
    setSuggested(142.5)
    setApplied(true)
    setPopId(null)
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
                  <span className="shrink-0 rounded-full bg-[color:var(--mkt-demo-accent)] px-2 py-0.5 text-[9px] font-bold text-[color:var(--mkt-demo-cta-fg)]">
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

      <div className="mkt-demo-scroll flex flex-1 flex-col gap-3 px-3 pb-3 pt-3">
        <div className="rounded-[18px] bg-[color:var(--mkt-demo-surface)] p-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[15px] font-bold text-[color:var(--mkt-demo-text)]">Squat barre</p>
              <p className="text-[11px] text-[color:var(--mkt-demo-muted)]">Jambes · Barre</p>
            </div>
            <span className="rounded-full bg-[color:var(--mkt-demo-surface2)] px-2 py-1 text-[10px] font-semibold text-[color:var(--mkt-demo-accent)]">
              Série {Math.min(doneCount + 1, sets.length)}/{sets.length}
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
                className="rounded-full bg-[color:var(--mkt-demo-accent)] px-2.5 py-1.5 text-[10px] font-bold text-[color:var(--mkt-demo-cta-fg)]"
                onClick={applySuggestion}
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
        </div>

        <div className="space-y-1.5" data-testid="demo-set-list">
          <div className="grid grid-cols-[28px_1fr_1fr_40px] gap-1 px-1 text-[9px] font-semibold uppercase tracking-wide text-[color:var(--mkt-demo-muted)]">
            <span>#</span>
            <span>Dernière</span>
            <span>Actuelle</span>
            <span className="text-center">OK</span>
          </div>
          {sets.map((set) => {
            const isActive = set.id === activeId
            const isPopping = popId === set.id
            return (
              <div
                key={set.id}
                className={cn(
                  'mkt-demo-set-row grid grid-cols-[28px_1fr_1fr_40px] items-center gap-1 rounded-xl px-1 py-1.5 text-[11px]',
                  set.done && 'is-done',
                  isActive && 'is-active',
                  isPopping && 'is-pop',
                )}
                data-testid={`demo-set-${set.id}`}
              >
                <span
                  className={cn(
                    'flex size-7 items-center justify-center rounded-full bg-[color:var(--mkt-demo-surface2)] text-[11px] font-bold',
                    set.done
                      ? 'text-[color:var(--mkt-demo-text)]'
                      : 'text-[color:var(--mkt-demo-muted)]',
                  )}
                >
                  {set.id}
                </span>
                <span className="tabular-nums text-[color:var(--mkt-demo-muted)]">
                  {formatWeightKg(set.lastKg)}×{set.lastReps}
                </span>
                <span className="font-semibold tabular-nums text-[color:var(--mkt-demo-text)]">
                  {formatWeightKg(set.weightKg)}×{set.reps}
                </span>
                {set.done ? (
                  <span
                    className={cn(
                      'mkt-demo-check mx-auto flex size-8 items-center justify-center rounded-full bg-[color:var(--mkt-demo-sage)] text-[color:var(--mkt-demo-bg)]',
                      isPopping && 'is-burst',
                    )}
                  >
                    <Check className="size-4" strokeWidth={2.5} aria-hidden />
                  </span>
                ) : (
                  <button
                    type="button"
                    className={cn(
                      'mx-auto flex items-center justify-center rounded-full transition-transform active:scale-90',
                      isActive
                        ? 'size-9 bg-[color:var(--mkt-demo-accent)] text-[color:var(--mkt-demo-cta-fg)]'
                        : 'size-8 border-[1.5px] border-[color:var(--mkt-demo-line-strong)]',
                    )}
                    aria-label={`Valider la série ${set.id}`}
                    onClick={() => validateSet(set.id)}
                    data-testid={isActive ? 'demo-validate-set' : undefined}
                  >
                    {isActive ? <Check className="size-4" strokeWidth={2.5} aria-hidden /> : null}
                  </button>
                )}
              </div>
            )
          })}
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
