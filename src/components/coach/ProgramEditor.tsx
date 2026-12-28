import { Link, useBlocker } from '@tanstack/react-router'
import { useMemo, useRef, useState, type ReactNode } from 'react'
import { ArrowLeft } from 'lucide-react'

import { CoachClientCombobox } from '@/components/coach/CoachClientCombobox'
import {
  ProgramBuilderWorkspace,
  type ProgramBuilderWorkspaceProps,
} from '@/components/coach/ProgramBuilderWorkspace'
import { Button } from '@/components/ui/button'
import { FeedbackMessage } from '@/components/ui/feedback-message'
import { FieldError } from '@/components/ui/field-error'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Pill } from '@/design-system'
import { useCoachClients } from '@/hooks/useCoach'
import {
  PROGRAM_BUILDER_MAX_WIDTH_CLASS,
  PROGRAM_DURATION_PRESETS,
  durationPresetFromWeeks,
  isCustomWeeksOutOfRange,
  localTodayIso,
  resolveDurationWeeks,
  type ProgramDurationPresetId,
} from '@/lib/coach/program-builder'
import {
  changedProgramHeaderFields,
  programHeaderLeaveDescription,
  programNameError,
} from '@/lib/coach/program-editor-form'
import { fieldErrorProps } from '@/lib/ui/field-error'
import { requestConfirm } from '@/lib/ui/confirm-store'
import { cn } from '@/lib/utils'

/** Durée choisie : contour 2 px accent-ui (rule 36 « Actif »), pas une 2ᵉ CTA pleine. */
const DURATION_ACTIVE_CLASS = 'font-bold text-text ring-2 ring-inset ring-accent-ui'

export type ProgramEditorHeaderValues = {
  name: string
  athleteId: string
  durationWeeks: number
  startDate: string
}

type ProgramEditorProps = {
  mode: 'create' | 'edit'
  initialValues?: Partial<ProgramEditorHeaderValues>
  /** Actions secondaires à droite du titre (ex. Analytics). */
  headerActions?: ReactNode
  submitLabel: string
  submitPendingLabel: string
  submitPending: boolean
  /** Bandeau d'information sous l'en-tête (ex. conversion d'un ancien programme). */
  notice?: string | null
  /** Erreur de validation ou d'API renvoyée par la page. */
  error?: string | null
  onSubmit: (values: ProgramEditorHeaderValues) => void
  workspace: Omit<ProgramBuilderWorkspaceProps, 'athleteId' | 'programName' | 'startDate' | 'durationWeeks'>
}

/**
 * Écran unique de création / modification d'un programme client :
 * en-tête compact (nom, client, durée, début) + bibliothèque + calendriers.
 */
export function ProgramEditor({
  mode,
  initialValues,
  headerActions,
  submitLabel,
  submitPendingLabel,
  submitPending,
  error,
  notice,
  onSubmit,
  workspace,
}: ProgramEditorProps) {
  const { data: clients } = useCoachClients()
  const clientOptions = useMemo(
    () =>
      (clients ?? [])
        // Un client « actif » peut ne pas encore avoir de compte athlète lié
        // (statut passé à actif côté coach) : on l'affiche, désactivé, plutôt
        // que de le masquer et laisser croire que la liste est vide.
        .filter((client) => client.status === 'active')
        .map((client) => ({
          id: client.id,
          athleteId: client.athlete_id ?? '',
          label: client.athlete?.display_name ?? client.invited_email ?? 'Client',
          secondary: client.athlete?.display_name ? client.invited_email : null,
          disabledReason: client.athlete_id
            ? null
            : 'Compte athlète non lié : le client doit accepter l’invitation',
        })),
    [clients],
  )

  const initialWeeks = initialValues?.durationWeeks ?? PROGRAM_DURATION_PRESETS['3m'].weeks
  const [name, setName] = useState(initialValues?.name ?? '')
  const [athleteId, setAthleteId] = useState(initialValues?.athleteId ?? '')
  const [preset, setPreset] = useState<ProgramDurationPresetId>(() =>
    durationPresetFromWeeks(initialWeeks),
  )
  const [customWeeks, setCustomWeeks] = useState(String(initialWeeks))
  const [startDate, setStartDate] = useState(
    () => initialValues?.startDate ?? localTodayIso(),
  )

  const durationWeeks = resolveDurationWeeks(
    preset,
    preset === 'custom' ? Number.parseInt(customWeeks, 10) : undefined,
  )

  const customWeeksInvalid = preset === 'custom' && isCustomWeeksOutOfRange(customWeeks)
  const values: ProgramEditorHeaderValues = { name, athleteId, durationWeeks, startDate }
  const changedFields = changedProgramHeaderFields(
    {
      name: initialValues?.name ?? '',
      athleteId: initialValues?.athleteId ?? '',
      durationWeeks: initialWeeks,
      startDate: initialValues?.startDate ?? '',
    },
    values,
  )
  const dirty = mode === 'create' || Boolean(notice) || changedFields.length > 0
  const nameInputRef = useRef<HTMLInputElement>(null)
  const [nameError, setNameError] = useState<string | null>(null)

  // Modification : l'en-tête n'est enregistré qu'au clic, avertir avant de perdre les changements.
  // (La création a sa propre garde : les séances posées vivent en mémoire.)
  useBlocker({
    shouldBlockFn: async ({ current, next }) => {
      if (mode !== 'edit' || changedFields.length === 0 || submitPending) return false
      if (current.pathname === next.pathname) return false
      const leave = await requestConfirm({
        title: 'Quitter sans enregistrer ?',
        description: programHeaderLeaveDescription(changedFields),
        confirmLabel: 'Quitter',
        cancelLabel: 'Rester',
        destructive: true,
      })
      return !leave
    },
    enableBeforeUnload: () => mode === 'edit' && changedFields.length > 0,
  })

  function handleSubmit() {
    const error = programNameError(name)
    setNameError(error)
    if (error) {
      nameInputRef.current?.focus()
      return
    }
    onSubmit(values)
  }

  const submitButton = (
    <Button
      variant="pill"
      className="w-full md:min-h-11 md:w-auto md:px-6"
      disabled={submitPending || !dirty}
      onClick={handleSubmit}
    >
      {submitPending ? submitPendingLabel : submitLabel}
    </Button>
  )

  return (
    <div className={cn(PROGRAM_BUILDER_MAX_WIDTH_CLASS, 'space-y-4')}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <Button variant="ghost" size="icon" asChild aria-label="Programmes">
            <Link to="/coach/programs">
              <ArrowLeft className="size-4" />
            </Link>
          </Button>
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-brand-accent">
              {mode === 'create' ? 'Coach' : 'Programme client'}
            </p>
            <h1 className="truncate font-display text-xl font-black text-text md:text-2xl">
              {mode === 'create' ? 'Nouveau programme' : name.trim() || 'Programme'}
            </h1>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {headerActions}
          <div className="hidden md:block">{submitButton}</div>
        </div>
      </div>

      <div
        className="grid gap-3 rounded-[20px] bg-surface p-4 md:grid-cols-2 xl:grid-cols-[minmax(220px,1.4fr)_minmax(200px,1fr)_auto_180px] xl:items-end"
        data-testid="program-editor-header"
      >
        <div className="space-y-1.5">
          <Label htmlFor="programName">Nom</Label>
          <Input
            ref={nameInputRef}
            id="programName"
            value={name}
            onChange={(event) => {
              setName(event.target.value)
              if (nameError) setNameError(programNameError(event.target.value))
            }}
            placeholder="Préparation force 12 semaines"
            {...fieldErrorProps('programName', nameError)}
          />
          <FieldError fieldId="programName">{nameError}</FieldError>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="athlete">
            Client <span className="font-normal text-text2">(optionnel)</span>
          </Label>
          <CoachClientCombobox
            id="athlete"
            clients={clientOptions}
            value={athleteId}
            onChange={setAthleteId}
            emptyLabel={clientOptions.length === 0 ? 'Aucun client actif' : 'Aucun résultat'}
          />
        </div>

        <div className="space-y-1.5">
          <Label>
            Durée{' '}
            <Pill tone="default" className="ml-1 align-middle">
              {durationWeeks} sem.
            </Pill>
          </Label>
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              Object.keys(PROGRAM_DURATION_PRESETS) as Array<
                Exclude<ProgramDurationPresetId, 'custom'>
              >
            ).map((id) => (
              <Button
                key={id}
                type="button"
                variant="soft"
                size="sm"
                aria-pressed={preset === id}
                className={cn('min-h-10 w-auto', preset === id && DURATION_ACTIVE_CLASS)}
                onClick={() => setPreset(id)}
              >
                {PROGRAM_DURATION_PRESETS[id].label}
              </Button>
            ))}
            <Button
              type="button"
              variant="soft"
              size="sm"
              aria-pressed={preset === 'custom'}
              className={cn('min-h-10 w-auto', preset === 'custom' && DURATION_ACTIVE_CLASS)}
              onClick={() => setPreset('custom')}
            >
              Personnalisée
            </Button>
            {preset === 'custom' ? (
              <Input
                type="number"
                inputMode="numeric"
                min={1}
                max={52}
                aria-label="Nombre de semaines"
                aria-describedby={customWeeksInvalid ? 'customWeeksHint' : undefined}
                value={customWeeks}
                onChange={(event) => setCustomWeeks(event.target.value)}
                className="w-20"
              />
            ) : null}
          </div>
          {customWeeksInvalid ? (
            <p id="customWeeksHint" className="text-[13px] text-text2" role="status">
              Entre 1 et 52 semaines : le programme durera {durationWeeks} sem.
            </p>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="startDate">Date de début</Label>
          <Input
            id="startDate"
            type="date"
            value={startDate}
            onChange={(event) => setStartDate(event.target.value)}
          />
        </div>
      </div>

      {notice ? <FeedbackMessage variant="info">{notice}</FeedbackMessage> : null}

      {error ? <FeedbackMessage variant="error">{error}</FeedbackMessage> : null}

      <ProgramBuilderWorkspace
        {...workspace}
        athleteId={athleteId}
        programName={name.trim() || 'Programme'}
        startDate={startDate}
        durationWeeks={durationWeeks}
      />

      {/* Mobile : dock au-dessus de CoachBottomNav (rule 31). */}
      <div className="sticky bottom-[calc(4.5rem+var(--safe-area-inset-bottom,env(safe-area-inset-bottom,0px)))] z-30 -mx-4 bg-background px-4 py-3 md:hidden">
        {submitButton}
      </div>
    </div>
  )
}
