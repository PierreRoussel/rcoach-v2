import { format } from 'date-fns'
import { fr } from 'date-fns/locale'
import { Trash2 } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  PROGRAM_SESSION_DOT_CLASS,
  formatProgramSessionTime,
  sessionColorToken,
  sessionTitle,
  toProgramSessionTimeInput,
  type ProgramSessionRecord,
} from '@/lib/coach/program-builder'

type ProgramDayDetailProps = {
  date: Date
  inRange: boolean
  sessions: ProgramSessionRecord[]
  onOpenSession: (templateId: string) => void
  onRemove: (sessionId: string) => void
  onChangeTime: (sessionId: string, timeLocal: string | null) => void
}

export function ProgramDayDetail({
  date,
  inRange,
  sessions,
  onOpenSession,
  onRemove,
  onChangeTime,
}: ProgramDayDetailProps) {
  const heading = format(date, 'EEEE d MMMM', { locale: fr })

  return (
    <section className="space-y-3 rounded-[20px] bg-surface p-4" aria-label="Séances du jour">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.12em] text-brand-accent">
          Jour sélectionné
        </p>
        <h2 className="mt-1 text-base font-bold capitalize text-text">{heading}</h2>
      </div>

      {!inRange ? (
        <p className="text-sm text-text2">
          Ce jour est hors de la durée du programme. Changez la date de début ou la durée pour y
          poser une séance.
        </p>
      ) : null}

      {inRange && sessions.length === 0 ? (
        <p className="text-sm text-text2">
          Aucune séance. Choisissez un modèle à gauche, puis appuyez sur +.
        </p>
      ) : null}

      <ul className="space-y-3">
        {sessions.map((session) => {
          const token = sessionColorToken(session.workout_template_id)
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
                    {formatProgramSessionTime(session.time_local) ?? 'Sans heure'}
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
            </li>
          )
        })}
      </ul>
    </section>
  )
}
