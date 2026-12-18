import { createFileRoute, Link } from '@tanstack/react-router'
import { useQueryClient } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { ArrowRight, Check, Search, Upload } from 'lucide-react'

import { ImportExerciseChoiceSheet } from '@/components/session-import/ImportExerciseChoiceSheet'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { FeedbackMessage } from '@/components/ui/feedback-message'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { PageHeader, Pill } from '@/design-system'
import { useAllExercises, useCreateExercise } from '@/hooks/useExercises'
import { useImportAliases, useSaveImportAliases } from '@/hooks/useSessionImport'
import { useMyWorkoutsInRange } from '@/hooks/useWorkouts'
import { findDuplicateWorkoutIndexes, historyImportRange } from '@/lib/hevy/history-duplicates'
import {
  buildHistoryReviewItems,
  historyChoices,
  historyItemStatus,
  sortHistoryItemsForReview,
  summarizeHistoryReview,
  type HistoryReviewItem,
  type HistoryReviewStatus,
} from '@/lib/hevy/history-review'
import {
  buildHistoryWorkoutInsert,
  collectHistoryExercises,
  parseHistoryCsv,
  type ParsedHistoryCsv,
} from '@/lib/hevy/import'
import { INSERT_WORKOUT, type Exercise } from '@/lib/graphql/operations'
import { graphqlRequest } from '@/lib/graphql/request'
import { countLabel } from '@/lib/i18n/plural'
import { useAuth } from '@/lib/nhost/AuthProvider'
import {
  equipmentForChoice,
  placeholderExerciseInput,
} from '@/lib/session-import/resolve-exercises'
import {
  collectAliasCorrections,
  type ReviewDecision,
} from '@/lib/session-import/to-template-draft'
import { describeActionError } from '@/lib/ui/query-error'
import { formatEquipmentLabel } from '@/lib/workout/exercise-labels'
import { resolveExerciseDisplayName } from '@/lib/workout/translate-exercise-name'

export const Route = createFileRoute('/app/import')({
  component: ImportPage,
})

type ImportReport = {
  imported: number
  emptyWorkouts: number
  /** Séances déjà présentes, non réimportées. */
  skippedDuplicates: number
  ignoredExercises: string[]
  failedAt: number | null
}

const STATUS_PILL: Record<HistoryReviewStatus, { label: string; tone: 'primary' | 'accent' | 'streak' | 'default' }> = {
  ok: { label: 'Reconnu', tone: 'primary' },
  check: { label: 'À vérifier', tone: 'accent' },
  unknown: { label: 'Non reconnu', tone: 'streak' },
  ignored: { label: 'Ignoré', tone: 'default' },
}

function ImportPage() {
  const { nhost } = useAuth()
  const queryClient = useQueryClient()
  const { data: catalogData, isLoading: isCatalogLoading } = useAllExercises()
  const { data: aliases = [] } = useImportAliases()
  const saveAliases = useSaveImportAliases()
  const createExercise = useCreateExercise()
  const [createdExercises, setCreatedExercises] = useState<Exercise[]>([])
  const catalog = useMemo(() => {
    const base = catalogData ?? []
    const known = new Set(base.map((exercise) => exercise.id))
    return [...base, ...createdExercises.filter((exercise) => !known.has(exercise.id))]
  }, [catalogData, createdExercises])
  const catalogById = useMemo(() => new Map(catalog.map((exercise) => [exercise.id, exercise])), [catalog])

  const [fileName, setFileName] = useState<string | null>(null)
  const [parsed, setParsed] = useState<ParsedHistoryCsv | null>(null)
  const [items, setItems] = useState<HistoryReviewItem[]>([])
  const [choiceKey, setChoiceKey] = useState<string | null>(null)
  const [progress, setProgress] = useState<string | null>(null)
  const [report, setReport] = useState<ImportReport | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [isImporting, setIsImporting] = useState(false)
  const [includeDuplicates, setIncludeDuplicates] = useState(false)

  // Séances déjà enregistrées sur la plage du fichier : un réimport ne les duplique pas.
  const importRange = useMemo(() => (parsed ? historyImportRange(parsed.workouts) : null), [parsed])
  const existingQuery = useMyWorkoutsInRange(importRange)
  const duplicateIndexes = useMemo(
    () =>
      parsed && existingQuery.data
        ? findDuplicateWorkoutIndexes(parsed.workouts, existingQuery.data)
        : new Set<number>(),
    [parsed, existingQuery.data],
  )
  const isCheckingDuplicates = Boolean(importRange) && existingQuery.isPending && !existingQuery.isError
  const duplicateCount = duplicateIndexes.size
  const skippedDuplicateCount = includeDuplicates ? 0 : duplicateCount

  const summary = summarizeHistoryReview(items)
  const choiceItem = items.find((item) => item.key === choiceKey) ?? null
  const workoutCount = parsed?.workouts.length ?? 0
  const workoutsToImport = workoutCount - skippedDuplicateCount

  function reset() {
    setFileName(null)
    setParsed(null)
    setItems([])
    setChoiceKey(null)
    setProgress(null)
    setReport(null)
    setError(null)
    setIncludeDuplicates(false)
  }

  async function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file || catalog.length === 0) {
      return
    }

    reset()
    setFileName(file.name)
    try {
      const result = parseHistoryCsv(await file.text())
      if (result.workouts.length === 0) {
        setError('Aucune séance lisible dans ce fichier.')
        return
      }
      setParsed(result)
      setItems(
        sortHistoryItemsForReview(
          buildHistoryReviewItems(collectHistoryExercises(result.workouts), catalog, aliases),
        ),
      )
    } catch (parseError) {
      setError(describeActionError(parseError, 'Fichier illisible.'))
    }
  }

  function setDecision(key: string, decision: ReviewDecision | null) {
    setItems((current) =>
      current.map((item) => (item.key === key ? { ...item, decision, confirmed: true } : item)),
    )
    setChoiceKey(null)
  }

  function pickExercise(item: HistoryReviewItem, exercise: Exercise) {
    setDecision(item.key, {
      kind: 'catalog',
      exerciseId: exercise.id,
      equipment: equipmentForChoice(exercise, item.imported.raw_name),
    })
  }

  async function createPersonalExercise(item: HistoryReviewItem) {
    try {
      const input = placeholderExerciseInput(item.imported.raw_name)
      const created = await createExercise.mutateAsync(input)
      if (!created) throw new Error('Création impossible.')
      await queryClient.invalidateQueries({ queryKey: ['exercises'] })
      setCreatedExercises((current) => [...current, created])
      setDecision(item.key, { kind: 'catalog', exerciseId: created.id, equipment: input.equipment })
    } catch (createError) {
      setError(describeActionError(createError, 'Création impossible.'))
    }
  }

  async function runImport() {
    if (!parsed || summary.unknown > 0 || isCheckingDuplicates) return
    setIsImporting(true)
    setError(null)
    // Les correspondances choisies ou validées servent aux imports suivants (local + compte).
    const corrections = collectAliasCorrections(items.filter((item) => item.confirmed))
    void saveAliases.mutateAsync(corrections).catch(() => undefined)

    const choose = historyChoices(items)
    const ignoredExercises = items
      .filter((item) => item.decision?.kind === 'ignore')
      .map((item) => item.imported.raw_name)
    const toImport = parsed.workouts.filter((_, index) => includeDuplicates || !duplicateIndexes.has(index))
    const skippedDuplicates = parsed.workouts.length - toImport.length
    let imported = 0
    let emptyWorkouts = 0
    try {
      for (const [index, workout] of toImport.entries()) {
        setProgress(`Import ${index + 1}/${toImport.length} — ${workout.title}`)
        const { object } = buildHistoryWorkoutInsert(workout, choose)
        if (!object) {
          emptyWorkouts += 1
          continue
        }
        await graphqlRequest(nhost, INSERT_WORKOUT, { object })
        imported += 1
      }
      setReport({ imported, emptyWorkouts, skippedDuplicates, ignoredExercises, failedAt: null })
    } catch (importError) {
      setReport({
        imported,
        emptyWorkouts,
        skippedDuplicates,
        ignoredExercises,
        failedAt: imported + emptyWorkouts + 1,
      })
      setError(describeActionError(importError, 'Import interrompu.'))
    } finally {
      setIsImporting(false)
      setProgress(null)
      await queryClient.invalidateQueries({ queryKey: ['workouts'] })
    }
  }

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Migration"
        title="Importer un historique"
        description="Export CSV Hevy ou Strong. Vous vérifiez la correspondance des exercices avant l’import."
      />

      {!parsed ? (
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <div>
                <CardTitle className="font-display font-bold">Fichier CSV</CardTitle>
                <CardDescription>
                  Hevy : Profil → Paramètres → Exporter les données. Strong : Paramètres → Exporter les données.
                </CardDescription>
              </div>
              <Pill tone="primary">
                <Upload className="size-3" />
                Hevy · Strong
              </Pill>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl bg-surface2 px-4 py-8 text-center transition-colors hover:bg-surface2/80">
              <Upload className="mb-2 size-6 text-brand-accent" />
              <span className="text-sm font-semibold text-foreground">Choisir un fichier CSV</span>
              <span className="mt-1 text-xs text-muted-foreground">
                {isCatalogLoading ? 'Chargement du catalogue…' : 'Cliquez pour parcourir'}
              </span>
              <input
                type="file"
                accept=".csv,text/csv"
                disabled={catalog.length === 0}
                className="sr-only"
                data-testid="history-import-file"
                onChange={(event) => void handleFileChange(event)}
              />
            </label>
            {fileName ? <p className="font-data text-sm text-muted-foreground">Fichier : {fileName}</p> : null}
            {error ? <FeedbackMessage>{error}</FeedbackMessage> : null}
          </CardContent>
        </Card>
      ) : null}

      {parsed && !report ? (
        <div className="animate-in fade-in slide-in-from-top-2 space-y-4 duration-300 motion-reduce:animate-none">
          <Card className="rounded-[20px] p-5" data-testid="history-import-summary">
            <p className="text-base font-bold">
              {countLabel(workoutCount, 'séance', 'séances')}, {countLabel(items.length, 'exercice', 'exercices')}{' '}
              ({parsed.format === 'strong' ? 'Strong' : 'Hevy'}).
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              <Pill tone="primary">{summary.ok} reconnu{summary.ok > 1 ? 's' : ''}</Pill>
              {summary.check > 0 ? <Pill tone="accent">{summary.check} à vérifier</Pill> : null}
              {summary.unknown > 0 ? (
                <Pill tone="streak">
                  {summary.unknown} non reconnu{summary.unknown > 1 ? 's' : ''}
                </Pill>
              ) : null}
              {summary.ignored > 0 ? (
                <Pill>
                  {summary.ignored} ignoré{summary.ignored > 1 ? 's' : ''}
                </Pill>
              ) : null}
            </div>
            <p className="mt-3 text-sm text-text2">
              {summary.unknown > 0
                ? 'Choisissez un exercice pour chaque nom non reconnu, ou ignorez-le explicitement.'
                : 'Vos choix sont retenus pour vos prochains imports.'}
            </p>
            {parsed.invalidDateCount > 0 ? (
              <FeedbackMessage variant="info" className="mt-2">
                {countLabel(parsed.invalidDateCount, 'séance sans date lisible ne sera pas importée.', 'séances sans date lisible ne seront pas importées.')}
              </FeedbackMessage>
            ) : null}
            {isCheckingDuplicates ? (
              <p className="mt-2 text-sm text-muted-foreground" aria-live="polite">
                Recherche des séances déjà présentes…
              </p>
            ) : null}
            {existingQuery.isError ? (
              <FeedbackMessage variant="info" className="mt-2">
                Impossible de vérifier les séances déjà présentes : tout le fichier sera importé.
              </FeedbackMessage>
            ) : null}
            {duplicateCount > 0 ? (
              <div className="mt-3 rounded-xl bg-surface2 p-3" data-testid="history-import-duplicates">
                <p className="text-sm font-semibold">
                  {includeDuplicates
                    ? countLabel(duplicateCount, 'séance déjà présente sera importée à nouveau.', 'séances déjà présentes seront importées à nouveau.')
                    : countLabel(duplicateCount, 'séance déjà présente sera ignorée.', 'séances déjà présentes seront ignorées.')}
                </p>
                <p className="mt-1 text-xs text-text2">Même heure de début, à la minute près.</p>
                <div className="mt-2 flex items-center justify-between gap-3">
                  <Label htmlFor="history-include-duplicates" className="text-sm font-normal">
                    Les importer quand même
                  </Label>
                  <Switch
                    id="history-include-duplicates"
                    checked={includeDuplicates}
                    disabled={isImporting}
                    onCheckedChange={setIncludeDuplicates}
                    data-testid="history-include-duplicates"
                  />
                </div>
              </div>
            ) : null}
          </Card>

          <ul className="space-y-3">
            {items.map((item) => (
              <HistoryReviewRow
                key={item.key}
                item={item}
                catalogById={catalogById}
                onPick={(exercise) => pickExercise(item, exercise)}
                onConfirm={() => setDecision(item.key, item.decision)}
                onOpenChoice={() => setChoiceKey(item.key)}
              />
            ))}
          </ul>

          {error ? <FeedbackMessage>{error}</FeedbackMessage> : null}
          {progress ? (
            <p className="text-sm text-secondary-foreground" aria-live="polite">
              {progress}
            </p>
          ) : null}
          <div className="flex flex-col gap-2">
            <Button
              variant="pill"
              disabled={summary.unknown > 0 || isImporting || isCheckingDuplicates || workoutsToImport === 0}
              onClick={() => void runImport()}
              data-testid="history-import-submit"
            >
              {isImporting ? 'Import en cours…' : `Importer ${countLabel(workoutsToImport, 'séance', 'séances')}`}
            </Button>
            <Button variant="ghost" disabled={isImporting} onClick={reset}>
              Changer de fichier
            </Button>
          </div>

          <ImportExerciseChoiceSheet
            item={choiceItem}
            catalog={catalog}
            isCreating={createExercise.isPending}
            ignoreLabel="Ignorer cet exercice"
            onClose={() => setChoiceKey(null)}
            onPick={(exercise) => choiceItem && pickExercise(choiceItem, exercise)}
            onCreate={() => choiceItem && void createPersonalExercise(choiceItem)}
            onIgnore={() => choiceItem && setDecision(choiceItem.key, { kind: 'ignore' })}
          />
        </div>
      ) : null}

      {report ? (
        <Card className="animate-in fade-in zoom-in-95 rounded-[20px] p-5 duration-300 motion-reduce:animate-none" data-testid="history-import-report">
          <p className="text-base font-bold">
            {report.failedAt ? 'Import interrompu : ' : 'Terminé : '}
            {countLabel(report.imported, 'séance importée', 'séances importées')}.
          </p>
          {report.skippedDuplicates > 0 ? (
            <p className="mt-1 text-sm text-text2">
              {countLabel(report.skippedDuplicates, 'séance déjà présente ignorée.', 'séances déjà présentes ignorées.')}
            </p>
          ) : null}
          {report.emptyWorkouts > 0 ? (
            <p className="mt-1 text-sm text-text2">
              {countLabel(report.emptyWorkouts, 'séance non importée : tous ses exercices étaient ignorés.', 'séances non importées : tous leurs exercices étaient ignorés.')}
            </p>
          ) : null}
          {report.ignoredExercises.length > 0 ? (
            <p className="mt-1 text-sm text-text2">
              Exercices ignorés : {report.ignoredExercises.join(', ')}.
            </p>
          ) : null}
          {error ? <FeedbackMessage className="mt-2">{error}</FeedbackMessage> : null}
          <div className="mt-4 flex flex-col gap-2">
            <Button variant="pill" asChild>
              <Link to="/app/workouts">
                Voir mon historique
                <ArrowRight className="size-4" />
              </Link>
            </Button>
            <Button variant="ghost" onClick={reset}>
              Importer un autre fichier
            </Button>
          </div>
        </Card>
      ) : null}
    </div>
  )
}

function HistoryReviewRow({
  item,
  catalogById,
  onPick,
  onConfirm,
  onOpenChoice,
}: {
  item: HistoryReviewItem
  catalogById: Map<string, Exercise>
  onPick: (exercise: Exercise) => void
  onConfirm: () => void
  onOpenChoice: () => void
}) {
  const status = historyItemStatus(item)
  const pill = STATUS_PILL[status]
  const chosen = item.decision?.kind === 'catalog' ? catalogById.get(item.decision.exerciseId) : null
  const equipment = item.decision?.kind === 'catalog' ? formatEquipmentLabel(item.decision.equipment) : null
  const suggestions =
    status === 'unknown' || status === 'check'
      ? item.resolution.candidates.map((candidate) => candidate.exercise).filter((exercise) => exercise.id !== chosen?.id)
      : []

  return (
    <li>
      <Card
        className={`rounded-[20px] p-4 transition-opacity ${status === 'ignored' ? 'opacity-60' : ''}`}
        data-testid="history-review-item"
        data-status={status}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="truncate text-base font-bold">{item.imported.raw_name}</h2>
            <p className="text-xs text-text2">
              {countLabel(item.workoutCount, 'séance', 'séances')} · {countLabel(item.setCount, 'série', 'séries')}
            </p>
          </div>
          <Pill tone={pill.tone}>{pill.label}</Pill>
        </div>

        {chosen ? (
          <p className="mt-2 text-sm">
            <ArrowRight className="mr-1 inline size-3.5 text-text2" aria-hidden />
            <span className="font-semibold">{resolveExerciseDisplayName(chosen, 'fr')}</span>
            {equipment ? <span className="text-text2"> · {equipment}</span> : null}
          </p>
        ) : null}

        {suggestions.length > 0 ? (
          <div className="mt-3">
            <p className="text-xs font-semibold text-text2">
              {status === 'unknown' ? 'Suggestions' : 'Autres possibilités'}
            </p>
            <div className="mt-1 flex flex-wrap gap-2">
              {suggestions.map((exercise) => (
                <Button
                  key={exercise.id}
                  variant="soft"
                  size="sm"
                  onClick={() => onPick(exercise)}
                  data-testid="history-suggestion"
                >
                  {resolveExerciseDisplayName(exercise, 'fr')}
                </Button>
              ))}
            </div>
          </div>
        ) : null}

        <div className="mt-3 flex flex-wrap gap-2">
          {status === 'check' ? (
            <Button variant="tonal" size="sm" onClick={onConfirm} data-testid="history-confirm">
              <Check className="size-4" />
              C’est le bon
            </Button>
          ) : null}
          <Button variant="ghost" size="sm" onClick={onOpenChoice}>
            <Search className="size-4" />
            {status === 'unknown' ? 'Rechercher ou créer' : 'Changer'}
          </Button>
        </div>
      </Card>
    </li>
  )
}
