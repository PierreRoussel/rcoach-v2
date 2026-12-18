import { useRef, useState } from 'react'

import { SessionModeSelector } from '@/components/workout/SessionModeSelector'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  DEFAULT_EMOM_INTERVAL_SECONDS,
  DEFAULT_SESSION_MODE,
  type SessionMode,
} from '@/lib/workout/session-mode'
import { describeActionError } from '@/lib/ui/query-error'
import { focusOnOpen } from '@/lib/ui/initial-focus'

export type SessionNameDialogSessionConfig = {
  sessionMode: SessionMode
  emomIntervalSeconds: number
  emomTotalMinutes: number
}

type SessionNameDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  onConfirm: (name: string, sessionConfig?: SessionNameDialogSessionConfig) => Promise<void>
  isPending?: boolean
  title?: string
  description?: string
  placeholder?: string
  confirmLabel?: string
  defaultName?: string
  /** Choix circuit / EMOM à la création (non modifiable ensuite). */
  showSessionMode?: boolean
  /** Récap quota modèles (plan Gratuit). */
  quotaRecap?: { current: number; max: number }
  /**
   * Garde la modale ouverte pendant `onConfirm` : le parent enchaîne lui-même sur
   * l'étape suivante (ex. éditeur de modèle du builder) au lieu de recevoir un
   * `onOpenChange(false)` qui fermerait tout le flux.
   */
  keepOpenOnConfirm?: boolean
}

export function SessionNameDialog({
  open,
  onOpenChange,
  onConfirm,
  isPending = false,
  title = 'Nouvelle séance',
  description = 'Donnez un nom à votre modèle avant de choisir les exercices.',
  placeholder = 'Push A, Upper, Legs…',
  confirmLabel = 'Continuer',
  defaultName = '',
  showSessionMode = false,
  quotaRecap,
  keepOpenOnConfirm = false,
}: SessionNameDialogProps) {
  const [name, setName] = useState(defaultName)
  const [sessionMode, setSessionMode] = useState<SessionMode>(DEFAULT_SESSION_MODE)
  const [emomTotalMinutes, setEmomTotalMinutes] = useState('12')
  const [emomIntervalSeconds, setEmomIntervalSeconds] = useState(
    String(DEFAULT_EMOM_INTERVAL_SECONDS),
  )
  const [error, setError] = useState<string | null>(null)
  /** Bloque un second envoi (Entrée) tant que `onConfirm` n'a pas répondu. */
  const nameInputRef = useRef<HTMLInputElement>(null)
  const submittingRef = useRef(false)
  const isEmom = sessionMode === 'emom'

  // Réinitialise le formulaire à chaque ouverture (ou nouveau nom par défaut),
  // pendant le rendu plutôt que dans un effet (pas de rendu intermédiaire périmé).
  const [resetKey, setResetKey] = useState({ open, defaultName })
  if (resetKey.open !== open || resetKey.defaultName !== defaultName) {
    setResetKey({ open, defaultName })
    if (open) {
      setName(defaultName)
      setSessionMode(DEFAULT_SESSION_MODE)
      setEmomTotalMinutes('12')
      setEmomIntervalSeconds(String(DEFAULT_EMOM_INTERVAL_SECONDS))
      setError(null)
    }
  }

  async function handleConfirm() {
    if (isPending || submittingRef.current) {
      return
    }

    const trimmed = name.trim() || defaultName.trim()
    if (!trimmed) {
      setError('Indiquez un nom pour la séance.')
      return
    }

    let sessionConfig: SessionNameDialogSessionConfig | undefined

    if (showSessionMode) {
      const totalMinutes = Number.parseInt(emomTotalMinutes, 10)
      const intervalSeconds = Number.parseInt(emomIntervalSeconds, 10)

      if (sessionMode === 'emom') {
        if (!Number.isFinite(totalMinutes) || totalMinutes < 1) {
          setError('Indiquez une durée EMOM valide (au moins 1 minute).')
          return
        }

        if (!Number.isFinite(intervalSeconds) || intervalSeconds < 1) {
          setError('Indiquez un intervalle EMOM valide (au moins 1 seconde).')
          return
        }
      }

      sessionConfig = {
        sessionMode,
        emomIntervalSeconds: intervalSeconds || DEFAULT_EMOM_INTERVAL_SECONDS,
        emomTotalMinutes: totalMinutes || 12,
      }
    }

    setError(null)
    submittingRef.current = true
    if (!keepOpenOnConfirm) onOpenChange(false)
    try {
      await onConfirm(trimmed, sessionConfig)
      setName('')
    } catch (confirmError) {
      if (!keepOpenOnConfirm) onOpenChange(true)
      setError(
        describeActionError(confirmError, 'Impossible de créer la séance.'),
      )
    } finally {
      submittingRef.current = false
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent onOpenAutoFocus={focusOnOpen(nameInputRef)} className="rounded-2xl">
        <DialogHeader>
          <DialogTitle className="font-display font-black">{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {quotaRecap ? (
          <p className="rounded-xl bg-muted/50 px-3 py-2 text-center text-sm text-muted-foreground">
            <span className="font-semibold text-foreground">
              {quotaRecap.current}/{quotaRecap.max}
            </span>{' '}
            modèles utilisés
          </p>
        ) : null}
        <div className="space-y-2">
          <Label htmlFor="sessionName">Nom</Label>
          <Input
            id="sessionName"
            placeholder={placeholder}
            value={name}
            onChange={(event) => setName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                void handleConfirm()
              }
            }}
            ref={nameInputRef}
          />
          {error ? (
            <p className="text-sm text-destructive" role="alert">
              {error}
            </p>
          ) : null}
        </div>
        {showSessionMode ? (
          <>
            <SessionModeSelector
              value={sessionMode}
              onChange={setSessionMode}
              disabled={isPending}
            />
            {isEmom ? (
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="createEmomTotalMinutes">Durée totale (minutes)</Label>
                  <Input
                    id="createEmomTotalMinutes"
                    type="number"
                    min={1}
                    inputMode="numeric"
                    value={emomTotalMinutes}
                    onChange={(event) => setEmomTotalMinutes(event.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="createEmomIntervalSeconds">Intervalle (secondes)</Label>
                  <Input
                    id="createEmomIntervalSeconds"
                    type="number"
                    min={1}
                    inputMode="numeric"
                    value={emomIntervalSeconds}
                    onChange={(event) => setEmomIntervalSeconds(event.target.value)}
                  />
                </div>
              </div>
            ) : null}
            <p className="text-xs text-muted-foreground">
              Le type de séance ne pourra pas être modifié par la suite.
            </p>
          </>
        ) : null}
        <DialogFooter className="flex-col gap-2 sm:flex-col sm:justify-stretch">
          <Button
            variant="pill"
            onClick={() => void handleConfirm()}
            disabled={isPending}
          >
            {isPending ? 'Enregistrement…' : confirmLabel}
          </Button>
          <Button variant="soft" onClick={() => onOpenChange(false)}>
            Annuler
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
