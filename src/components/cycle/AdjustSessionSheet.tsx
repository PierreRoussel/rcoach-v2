import { Play, X } from 'lucide-react'
import { useState } from 'react'

import { Button } from '@/components/ui/button'
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from '@/components/ui/drawer'
import type { ActiveExerciseDraft } from '@/lib/db/dexie'
import { getExerciseTrackingKind } from '@/lib/workout/exercise-tracking'
import { emomTargetForLevel, setsForLevel, type SessionLevel } from '@/lib/workout/session-level'
import { cn } from '@/lib/utils'

/** Premier exercice, avec ses valeurs prévues. */
export type AdjustPreview = { line: ActiveExerciseDraft; emom: boolean }

const LABELS: Record<SessionLevel, string> = { planned: 'Comme prévu', light: 'Allégée', easy: 'Douce' }
const LESS: Record<SessionLevel, string> = {
  planned: '',
  light: ', environ 10 % de moins que d’habitude',
  easy: ', environ 20 % de moins que d’habitude',
}
const kg = (value: number) => ` à ${String(value).replace('.', ',')} kg`

function describe({ line, emom }: AdjustPreview, level: SessionLevel) {
  const name = line.exerciseNameFr ?? line.exerciseName
  if (emom) {
    const { targetReps, targetWeightKg } = emomTargetForLevel(line, level)
    return `${name}${targetReps ? ` ${targetReps} reps` : ''}${targetWeightKg ? kg(targetWeightKg) : targetReps ? '' : LESS[level]}`
  }
  const work = setsForLevel(line, line.sets, level).filter((set) => set.setType !== 'warmup')
  const first = work[0]
  if (!first) return name
  const amount = first.reps
    ? `${work.length} × ${first.reps}`
    : first.durationSeconds
      ? `${work.length} × ${first.durationSeconds} s`
      : `${work.length} ${work.length > 1 ? 'séries' : 'série'}`
  const kind = getExerciseTrackingKind({ name: line.exerciseName, equipment: line.equipment, trackingMode: line.trackingMode })
  const loaded = kind === 'weighted' || kind === 'loaded_timed'
  // Charge non renseignée : rien à calculer, on donne le repère.
  const load = first.weightKg ? kg(first.weightKg) : first.targetPercent1rm ? ` à ${first.targetPercent1rm} %` : loaded ? LESS[level] : ''
  return `${name} ${amount}${load}`
}

export function AdjustSessionSheet({
  open, onOpenChange, preview, initial, proposed, completedSets, onConfirm, isPending = false,
  loadFailed = false, onRetry, coachSession = false,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  preview: AdjustPreview | null
  initial: SessionLevel
  proposed?: SessionLevel
  /** Absent avant la séance ; nombre de séries validées pendant. */
  completedSets?: number
  onConfirm: (level: SessionLevel) => void
  isPending?: boolean
  loadFailed?: boolean
  onRetry?: () => void
  coachSession?: boolean
}) {
  const [choice, setChoice] = useState<SessionLevel | null>(null)
  const level = choice ?? initial
  const during = completedSets != null

  function close(next: boolean) {
    if (!next) setChoice(null)
    onOpenChange(next)
  }

  return (
    <Drawer open={open} onOpenChange={close}>
      <DrawerContent className="rounded-t-[24px]! border-0 bg-surface pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <div className="mx-auto flex w-full max-w-lg flex-col gap-3 px-5 pt-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <DrawerTitle className="text-[22px] font-bold tracking-[-0.01em]">
                {completedSets ? 'Changer pour la suite ?' : 'On ajuste ?'}
              </DrawerTitle>
              <DrawerDescription className="mt-1 text-text2">
                {completedSets
                  ? completedSets > 1 ? `Vos ${completedSets} séries validées ne changent pas.` : 'Votre série validée ne change pas.'
                  : `Exemple avec le premier exercice. Les autres suivent.`}
              </DrawerDescription>
            </div>
            <Button size="icon-tonal" variant="ghost" className="text-foreground" aria-label="Fermer" onClick={() => close(false)}>
              <X className="size-5" strokeWidth={1.75} />
            </Button>
          </div>
          <div role="radiogroup" aria-label="Version de la séance" className="flex flex-col gap-2.5">
            {(['planned', 'light', 'easy'] as const).map((value) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={level === value}
                onClick={() => setChoice(value)}
                className={cn(
                  'flex min-h-[68px] items-center gap-3 rounded-2xl border-[1.5px] border-transparent bg-surface2 px-4 py-2.5 text-left outline-none focus-visible:outline-3 focus-visible:outline-focus',
                  level === value && 'border-accent-ui',
                )}
              >
                <span className={cn('flex size-5 shrink-0 items-center justify-center rounded-full border-[1.5px] border-line-strong', level === value && 'border-accent-ui')}>
                  {level === value ? <span className="size-2.5 rounded-full bg-accent-ui" /> : null}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-bold">{LABELS[value]}</span>
                  {preview ? <span className="block text-[13px] text-text2">{describe(preview, value)}</span> : null}
                </span>
                {proposed === value ? <span className="text-xs font-semibold text-text2">Proposée</span> : null}
              </button>
            ))}
          </div>
          {loadFailed ? (
            <div role="alert" className="flex items-center justify-between gap-3 text-sm">
              <span className="font-semibold">Charges indisponibles</span>
              <button type="button" className="-mr-2 min-h-11 px-2 font-semibold text-brand-accent" onClick={onRetry}>Réessayer</button>
            </div>
          ) : null}
          <Button variant="pill" className="mt-1" disabled={isPending || (!during && level !== 'planned' && !preview)} onClick={() => { onConfirm(level); close(false) }}>
            {during ? 'Appliquer' : (
              <>
                <Play className="size-[18px] fill-current" aria-hidden />
                {level === 'planned' ? 'Démarrer la séance' : level === 'light' ? 'Démarrer en version allégée' : 'Démarrer en version douce'}
              </>
            )}
          </Button>
          <p className="m-0 text-center text-[13px] leading-[1.45] text-text2">
            {coachSession
              ? 'Votre coach verra des charges plus basses, sans la raison.'
              : 'Vos amis et votre coach voient les charges faites, pas votre réponse.'}
          </p>
        </div>
      </DrawerContent>
    </Drawer>
  )
}
