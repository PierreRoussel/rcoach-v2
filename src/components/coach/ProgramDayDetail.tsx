import { format } from 'date-fns'
import { fr } from 'date-fns/locale'
import { FileInput, Plus, SlidersHorizontal, Trash2 } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  PROGRAM_SESSION_DOT_CLASS,
  formatProgramSessionTime,
  sessionColorToken,
  sessionSnapshotFromRecord,
  sessionTitle,
  toProgramSessionTimeInput,
  type ProgramRecurrenceIntervalWeeks,
  type ProgramSessionRecord,
} from '@/lib/coach/program-builder'

const RECURRENCE_OPTIONS: Array<{
  value: ProgramRecurrenceIntervalWeeks | null
  label: string
  short: string
}> = [
  { value: null, label: 'Une fois', short: 'Une fois' },
  { value: 1, label: 'Chaque semaine', short: 'Hebdo' },
  { value: 2, label: 'Toutes les 2 semaines', short: '2 sem.' },
]

export type ProgramRecurrenceBounds = {
  /** `yyyy-MM-dd`, vide = jour sélectionné. */
  from: string
  /** `yyyy-MM-dd`, vide = fin du programme. */
  until: string
}

type ProgramDayDetailProps = {
  date: Date
  /** Fin de plage quand plusieurs jours sont sélectionnés. */
  rangeEnd?: Date | null
  /** Bornes ISO du programme pour les champs de date. */
  programStartIso: string
  programEndIso: string
  recurrenceBounds: ProgramRecurrenceBounds
  onRecurrenceBoundsChange: (bounds: ProgramRecurrenceBounds) => void
  inRange: boolean
  sessions: ProgramSessionRecord[]
  addRecurrence: ProgramRecurrenceIntervalWeeks | null
  onAddRecurrenceChange: (value: ProgramRecurrenceIntervalWeeks | null) => void
  onOpenSession: (templateId: string) => void
  onRemove: (sessionId: string) => void
  /** Charges de cette séance seulement ; le modèle ne change pas. */
  onAdaptSession: (session: ProgramSessionRecord) => void
  onChangeTime: (sessionId: string, timeLocal: string | null) => void
  onExtendRecurrence: (
    session: ProgramSessionRecord,
    intervalWeeks: ProgramRecurrenceIntervalWeeks,
  ) => void
  /** Mobile: opens the library sheet (the library is not on screen). */
  onAddSession?: () => void
  /** Importer une séance (photo, texte, fichier) directement dans ce jour. */
  onImportSession?: () => void
  /** Date de chaque séance listée (affichée quand une plage est sélectionnée). */
  sessionDates?: Map<string, Date>
}

export function ProgramDayDetail({
  date,
  rangeEnd = null,
  programStartIso,
  programEndIso,
  recurrenceBounds,
  onRecurrenceBoundsChange,
  inRange,
  sessions,
  addRecurrence,
  onAddRecurrenceChange,
  onOpenSession,
  onRemove,
  onAdaptSession,
  onChangeTime,
  onExtendRecurrence,
  onAddSession,
  onImportSession,
  sessionDates,
}: ProgramDayDetailProps) {
  const isRange = rangeEnd != null && rangeEnd.getTime() !== date.getTime()
  const heading = isRange
    ? `Du ${format(date, 'EEE d MMM', { locale: fr })} au ${format(rangeEnd, 'EEE d MMM', { locale: fr })}`
    : format(date, 'EEEE d MMMM', { locale: fr })

  return (
    <section className="space-y-3 rounded-[20px] bg-surface p-4" aria-label="Séances du jour">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.12em] text-brand-accent">
          {isRange ? 'Plage sélectionnée' : 'Jour sélectionné'}
        </p>
        <h2 className={cn('mt-1 text-base font-bold text-text', !isRange && 'capitalize')}>{heading}</h2>
      </div>

      {!inRange ? (
        <p className="text-sm text-text2">
          Ce jour est hors de la durée du programme. Changez la date de début ou la durée pour y
          poser une séance.
        </p>
      ) : null}

      {inRange ? (
        <div className="space-y-2.5" data-testid="program-recurrence">
          <p className="text-[13px] font-semibold text-text2">Répétition à l’ajout</p>
          <div
            role="radiogroup"
            aria-label="Répétition à l’ajout"
            className="grid grid-cols-3 gap-1 rounded-[14px] bg-surface2 p-1"
          >
            {RECURRENCE_OPTIONS.map((option) => {
              const active = addRecurrence === option.value
              return (
                <button
                  key={option.label}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  aria-label={option.label}
                  onClick={() => onAddRecurrenceChange(option.value)}
                  className={cn(
                    'min-h-9 rounded-[10px] px-2 text-[13px] font-semibold text-text2 transition-colors focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-focus',
                    active ? 'bg-cta text-cta-fg' : 'hover:bg-surface hover:text-text',
                  )}
                >
                  {option.short}
                </button>
              )
            })}
          </div>
          {addRecurrence != null ? (
            <div className="space-y-1.5" data-testid="program-recurrence-bounds">
              <div className="flex items-center gap-2">
                <label htmlFor="recurrence-from" className="sr-only">
                  Début de la récurrence
                </label>
                <span aria-hidden className="w-6 shrink-0 text-[13px] text-text2">Du</span>
                <Input
                  id="recurrence-from"
                  type="date"
                  className="h-9 min-w-0 flex-1 rounded-[10px] px-2.5 text-[13px]"
                  min={programStartIso}
                  max={programEndIso}
                  value={recurrenceBounds.from || format(date, 'yyyy-MM-dd')}
                  onChange={(event) =>
                    onRecurrenceBoundsChange({ ...recurrenceBounds, from: event.target.value })
                  }
                />
                <label htmlFor="recurrence-until" className="sr-only">
                  Fin de la récurrence
                </label>
                <span aria-hidden className="shrink-0 text-[13px] text-text2">au</span>
                <Input
                  id="recurrence-until"
                  type="date"
                  className="h-9 min-w-0 flex-1 rounded-[10px] px-2.5 text-[13px]"
                  min={programStartIso}
                  max={programEndIso}
                  value={recurrenceBounds.until || programEndIso}
                  onChange={(event) =>
                    onRecurrenceBoundsChange({ ...recurrenceBounds, until: event.target.value })
                  }
                />
              </div>
              <p className="text-[12px] text-text3">
                {isRange
                  ? 'Chaque jour de la plage est répété sur cette période.'
                  : 'Le même jour de la semaine est répété sur cette période.'}
              </p>
            </div>
          ) : null}
        </div>
      ) : null}

      {inRange && sessions.length === 0 ? (
        <p className="text-sm text-text2">
          {onAddSession
            ? 'Aucune séance. Ajoutez-en une depuis la bibliothèque.'
            : 'Aucune séance. Glissez un modèle ici ou appuyez sur + dans la bibliothèque.'}
        </p>
      ) : null}

      {inRange && onAddSession ? (
        <Button type="button" variant="tonal" className="w-full" onClick={onAddSession}>
          <Plus className="size-4" />
          Ajouter une séance
        </Button>
      ) : null}

      {inRange && onImportSession ? (
        <Button type="button" variant="soft" className="w-full" onClick={onImportSession}>
          <FileInput className="size-4" />
          Importer une séance
        </Button>
      ) : null}

      <ul className="space-y-3">
        {sessions.map((session) => {
          const token = sessionColorToken(session.workout_template_id)
          const snapshot = sessionSnapshotFromRecord(session)
          const timeValue = toProgramSessionTimeInput(session.time_local)

          return (
            <li key={session.id} className="space-y-2 rounded-[12px] bg-surface2 p-3">
              <div className="flex items-start gap-2">
                <span className={`${PROGRAM_SESSION_DOT_CLASS[token]} mt-1.5 size-2.5 shrink-0`} />
                <button
                  type="button"
                  className="min-w-0 flex-1 text-left"
                  onClick={() => onOpenSession(session.workout_template_id)}
                >
                  <span className="block text-sm font-bold text-text">
                    {sessionTitle(session)}
                  </span>
                  <span className="block text-[13px] text-text2">
                    {isRange && sessionDates?.get(session.id)
                      ? `${format(sessionDates.get(session.id)!, 'EEE d MMM', { locale: fr })} · `
                      : ''}
                    {formatProgramSessionTime(session.time_local) ?? 'Sans heure'}
                    {snapshot?.adjusted ? ' · Charges adaptées' : ''}
                  </span>
                </button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="Retirer la séance"
                  onClick={() => onRemove(session.id)}
                >
                  <Trash2 className="size-4" />
                </Button>
              </div>
              {snapshot && snapshot.sessionMode !== 'emom' ? (
                <Button
                  type="button"
                  variant="soft"
                  size="sm"
                  className="min-h-11 w-full bg-surface"
                  onClick={() => onAdaptSession(session)}
                >
                  <SlidersHorizontal className="size-4" />
                  Adapter cette séance
                </Button>
              ) : null}
              <div className="space-y-1">
                <Label htmlFor={`session-time-${session.id}`}>Heure</Label>
                <Input
                  id={`session-time-${session.id}`}
                  type="time"
                  className="h-11"
                  value={timeValue}
                  onChange={(event) => {
                    const next = event.target.value
                    onChangeTime(session.id, next ? `${next}:00` : null)
                  }}
                />
              </div>
              {inRange ? (
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="soft"
                    className="w-auto"
                    onClick={() => onExtendRecurrence(session, 1)}
                  >
                    Répéter chaque semaine
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="soft"
                    className="w-auto"
                    onClick={() => onExtendRecurrence(session, 2)}
                  >
                    Répéter toutes les 2 sem.
                  </Button>
                </div>
              ) : null}
            </li>
          )
        })}
      </ul>
    </section>
  )
}
