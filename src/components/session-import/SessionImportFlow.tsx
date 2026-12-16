import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { ArrowLeft, Camera, Download, FileSpreadsheet, ImagePlus, RotateCw, Sparkles, Type, X } from 'lucide-react'

import { ImportExerciseChoiceSheet } from '@/components/session-import/ImportExerciseChoiceSheet'
import { ImportReviewPanel } from '@/components/session-import/ImportReviewPanel'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { FeedbackMessage } from '@/components/ui/feedback-message'
import { Textarea } from '@/components/ui/textarea'
import { TemplateEditorForm } from '@/components/workout/TemplateEditorForm'
import type { TemplateEditorSessionConfig } from '@/components/workout/TemplateEditorForm'
import { canonicalizeExerciseName } from '@/lib/workout/exercise-canonical-name'
import { toCurrentSchemaEquipment } from '@/lib/workout/exercise-merge-map'
import { useAllExercises, useCreateExercise } from '@/hooks/useExercises'
import { useOnlineStatus } from '@/hooks/useOnlineStatus'
import { AI_IMPORT_QUOTA_KEY, useAiImportQuota, useImportAliases, useSaveImportAliases } from '@/hooks/useSessionImport'
import { Link } from '@tanstack/react-router'
import {
  DEFAULT_GLOBAL_REST_SECONDS,
  type TemplateExerciseDraft,
} from '@/hooks/useWorkoutTemplates'
import { useQueryClient } from '@tanstack/react-query'
import { toCatalogImportError } from '@/lib/catalog/catalog-import-errors'
import type { Exercise } from '@/lib/graphql/operations'
import { useAuth } from '@/lib/nhost/AuthProvider'
import {
  createAiExtractor,
  describeAiImportQuota,
  extractFromTemplateSheet,
  extractFromTextLocally,
  ImportQuotaError,
  sheetToExtractionText,
  type ExtractionInput,
  type ExtractionResult,
} from '@/lib/session-import/extract-session'
import { createSaveOnce } from '@/lib/session-import/save-once'
import { DEFAULT_IMPORT_SCOPE, isImportDraftForScope } from '@/lib/session-import/import-scope'
import {
  deleteImportDraft,
  latestImportDraft,
  purgeExpiredImportDrafts,
  saveImportDraft,
} from '@/lib/session-import/import-draft-store'
import { prepareImage, type PreparedImage } from '@/lib/session-import/prepare-image'
import {
  buildRcoachTemplateCsv,
  readSpreadsheetFile,
  SPREADSHEET_ACCEPT,
  type SpreadsheetSheet,
} from '@/lib/session-import/read-spreadsheet'
import { detectEquipmentHint } from '@/lib/session-import/resolve-exercises'
import {
  IMPORT_MAX_IMAGES,
  IMPORT_MAX_TEXT_LENGTH,
  ImportBoundsError,
  importedSessionSchema,
  type ImportSource,
  type ImportedSession,
} from '@/lib/session-import/schema'
import {
  buildImportedTemplateDraft,
  buildReviewItems,
  collectReviewAlerts,
  hasBlockingAlerts,
  type ReviewDecision,
  type ReviewItem,
} from '@/lib/session-import/to-template-draft'
import { duplicateWorkoutTemplate } from '@/lib/workout/duplicate-workout-template'
import { defaultLineEquipment } from '@/lib/workout/exercise-instance-key'

type Step = 'source' | 'input' | 'analyzing' | 'choose' | 'review' | 'editor'

type PersistedImport = {
  step: Step
  source: ImportSource
  engine: ExtractionResult['engine']
  session: ImportedSession
  decisions: Record<string, ReviewDecision | null>
  /** Texte source (jamais d'image), pour « Améliorer avec l'IA ». */
  sourceText: string | null
  /** Contexte d'origine du brouillon (app athlète, jour de programme coach…). */
  scope?: string
}

export type SessionImportFlowProps = {
  /** Lien de retour affiché au-dessus du titre. */
  backLink: ReactNode
  /** Sous-titre optionnel (ex. jour de programme ciblé). */
  description?: ReactNode
  /** Contexte du brouillon local, voir `isImportDraftForScope`. */
  draftScope?: string
  /** Appelé après création du modèle ; gère la navigation suivante. */
  onSaved: (templateId: string) => Promise<void>
}

const ANALYSIS_STEPS = ['Lecture du document', 'Reconnaissance des exercices', 'Vérification']

function describeError(error: unknown) {
  if (error instanceof ImportBoundsError || error instanceof ImportQuotaError) return error.message
  if (error instanceof Error) {
    if (error.name === 'ZodError') return 'Réponse d’analyse invalide. Réessayez.'
    return error.message
  }
  return 'Analyse impossible. Réessayez.'
}

async function withOneRetry<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run()
  } catch (error) {
    if (error instanceof ImportQuotaError || error instanceof ImportBoundsError) throw error
    return run()
  }
}

function downloadTemplateCsv() {
  const blob = new Blob([buildRcoachTemplateCsv()], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = 'gabarit-seance-rcoach.csv'
  link.click()
  URL.revokeObjectURL(url)
}

export function SessionImportFlow({
  backLink,
  description,
  draftScope = DEFAULT_IMPORT_SCOPE,
  onSaved,
}: SessionImportFlowProps) {
  const queryClient = useQueryClient()
  const { nhost, user } = useAuth()
  const isOnline = useOnlineStatus()
  const { data: catalogData } = useAllExercises()
  const [createdExercises, setCreatedExercises] = useState<Exercise[]>([])
  const catalog = useMemo(() => {
    const base = catalogData ?? []
    const known = new Set(base.map((exercise) => exercise.id))
    return [...base, ...createdExercises.filter((exercise) => !known.has(exercise.id))]
  }, [catalogData, createdExercises])
  const { data: aliases = [] } = useImportAliases()
  const saveAliases = useSaveImportAliases()
  const createExercise = useCreateExercise()
  const aiExtract = useMemo(() => createAiExtractor(nhost), [nhost])
  const { data: aiQuota } = useAiImportQuota()
  const aiQuotaExhausted = aiQuota ? aiQuota.remaining <= 0 : false

  const [step, setStep] = useState<Step>('source')
  const [source, setSource] = useState<ImportSource>('text')
  const [text, setText] = useState('')
  const [images, setImages] = useState<Array<{ file: File; rotation: number; preview: string }>>([])
  const [preparedImages, setPreparedImages] = useState<PreparedImage[]>([])
  const [sheets, setSheets] = useState<SpreadsheetSheet[]>([])
  const [error, setError] = useState<string | null>(null)
  const [analysisIndex, setAnalysisIndex] = useState(0)
  const [candidates, setCandidates] = useState<ImportedSession[]>([])
  const [result, setResult] = useState<PersistedImport | null>(null)
  const [choiceKey, setChoiceKey] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)
  const saveOnceRef = useRef(createSaveOnce<string>())
  const draftIdRef = useRef<string>(crypto.randomUUID())
  const abortRef = useRef<{ cancelled: boolean } | null>(null)

  // Reprise d'un brouillon (passage en arrière-plan Android).
  useEffect(() => {
    if (!user?.id) return
    void purgeExpiredImportDrafts()
    void latestImportDraft(user.id).then((draft) => {
      if (!draft) return
      const payload = draft.payload as PersistedImport | null
      const parsed = importedSessionSchema.safeParse(payload?.session)
      if (!payload || !parsed.success || !isImportDraftForScope(payload, draftScope)) return
      draftIdRef.current = draft.id
      setSource(payload.source)
      setResult({ ...payload, session: parsed.data, step: payload.step === 'editor' ? 'editor' : 'review' })
      setStep(payload.step === 'editor' ? 'editor' : 'review')
    })
  }, [draftScope, user?.id])

  useEffect(() => {
    if (!user?.id || !result) return
    void saveImportDraft({
      id: draftIdRef.current,
      userId: user.id,
      source: result.source,
      payload: { ...result, step, scope: draftScope },
    })
  }, [draftScope, result, step, user?.id])

  useEffect(() => {
    if (step !== 'analyzing') return
    const timer = window.setInterval(
      () => setAnalysisIndex((index) => Math.min(index + 1, ANALYSIS_STEPS.length - 1)),
      3500,
    )
    return () => window.clearInterval(timer)
  }, [step])

  const catalogById = useMemo(() => new Map(catalog.map((exercise) => [exercise.id, exercise])), [catalog])

  const items: ReviewItem[] = useMemo(() => {
    if (!result) return []
    return buildReviewItems(result.session, catalog, aliases).map((item) =>
      item.key in result.decisions ? { ...item, decision: result.decisions[item.key] ?? null } : item,
    )
  }, [aliases, catalog, result])

  const alerts = useMemo(
    () => (result ? collectReviewAlerts(result.session, items) : []),
    [items, result],
  )
  const blocked = hasBlockingAlerts(alerts)
  const choiceItem = items.find((item) => item.key === choiceKey) ?? null

  const draft = useMemo(
    () => (result ? buildImportedTemplateDraft(result.session, items, catalog) : null),
    [catalog, items, result],
  )

  function chooseSource(next: ImportSource) {
    setSource(next)
    setError(null)
    setStep('input')
  }

  function acceptResult(extraction: ExtractionResult, sourceText: string | null) {
    if (extraction.sessions.length === 0) {
      setError(
        source === 'image'
          ? 'Nous n’avons pas trouvé de séance sur cette photo. Essayez avec plus de lumière, cadrée bien à plat.'
          : 'Aucune séance trouvée dans cette source.',
      )
      setStep('input')
      return
    }
    if (extraction.sessions.length > 1) {
      setCandidates(extraction.sessions)
      setResult({ step: 'choose', source, engine: extraction.engine, session: extraction.sessions[0]!, decisions: {}, sourceText })
      setStep('choose')
      return
    }
    setResult({ step: 'review', source, engine: extraction.engine, session: extraction.sessions[0]!, decisions: {}, sourceText })
    setStep('review')
  }

  async function runAi(input: ExtractionInput, fallback: ExtractionResult | null, sourceText: string | null) {
    const token = { cancelled: false }
    abortRef.current = token
    setAnalysisIndex(0)
    setStep('analyzing')
    try {
      const extraction = await withOneRetry(() => aiExtract(input))
      if (extraction.quota) queryClient.setQueryData([AI_IMPORT_QUOTA_KEY, user?.id], extraction.quota)
      if (token.cancelled) return
      acceptResult(extraction, sourceText)
    } catch (caught) {
      if (caught instanceof ImportQuotaError) void queryClient.invalidateQueries({ queryKey: [AI_IMPORT_QUOTA_KEY] })
      if (token.cancelled) return
      if (fallback && fallback.sessions.length > 0 && !(caught instanceof ImportBoundsError)) {
        acceptResult(fallback, sourceText)
        setError(`${describeError(caught)} Résultat de la lecture locale affiché.`)
        return
      }
      setError(describeError(caught))
      setStep('input')
    }
  }

  async function analyzeText() {
    setError(null)
    const value = text.trim()
    if (!value) return
    let local: ExtractionResult
    try {
      local = extractFromTextLocally(value)
    } catch (caught) {
      setError(describeError(caught))
      return
    }
    // Parseur local d'abord (gratuit) : si tout est compris, pas d'appel IA.
    const fullyParsed = local.sessions.length > 0 && local.sessions.every((s) => s.unparsed_lines.length === 0)
    if (fullyParsed || !isOnline || aiQuotaExhausted) {
      acceptResult(local, value)
      return
    }
    await runAi({ source: 'text', text: value }, local, value)
  }

  async function analyzeImages() {
    setError(null)
    if (images.length === 0) return
    setAnalysisIndex(0)
    setStep('analyzing')
    try {
      const prepared = await Promise.all(images.map((image) => prepareImage(image.file, image.rotation)))
      setPreparedImages(prepared)
      await runAi({ source: 'image', images: prepared.map((image) => image.base64) }, null, null)
    } catch (caught) {
      setError(describeError(caught))
      setStep('input')
    }
  }

  async function analyzeSheet(sheet: SpreadsheetSheet) {
    setError(null)
    try {
      const local = extractFromTemplateSheet(sheet)
      if (local) {
        acceptResult(local, null)
        return
      }
    } catch (caught) {
      setError(describeError(caught))
      return
    }
    if (!isOnline) {
      setError('Connexion requise pour un fichier au format libre. Le gabarit RCoach reste importable hors ligne.')
      return
    }
    const markdown = sheetToExtractionText(sheet)
    await runAi({ source: 'table', text: markdown.slice(0, IMPORT_MAX_TEXT_LENGTH * 2) }, null, markdown)
  }

  async function handleSpreadsheet(file: File | undefined) {
    if (!file) return
    setError(null)
    try {
      const read = await readSpreadsheetFile(file)
      if (read.length === 0) {
        setError('Fichier vide.')
        return
      }
      setSheets(read)
      if (read.length === 1) await analyzeSheet(read[0]!)
    } catch (caught) {
      setError(describeError(caught))
    }
  }

  function addImages(files: FileList | null) {
    if (!files) return
    const next = [...images]
    for (const file of Array.from(files)) {
      if (next.length >= IMPORT_MAX_IMAGES) break
      if (!file.type.startsWith('image/')) continue
      next.push({ file, rotation: 0, preview: URL.createObjectURL(file) })
    }
    setImages(next)
  }

  function cancelAnalysis() {
    if (abortRef.current) abortRef.current.cancelled = true
    setStep('input')
  }

  function setDecision(itemKey: string, decision: ReviewDecision | null) {
    setResult((current) =>
      current ? { ...current, decisions: { ...current.decisions, [itemKey]: decision } } : current,
    )
    setChoiceKey(null)
  }

  function pickExercise(exercise: Exercise) {
    if (!choiceItem) return
    const hint = detectEquipmentHint(choiceItem.imported.raw_name)
    const options = exercise.equipment_options ?? []
    const equipment = hint && options.includes(hint) ? hint : defaultLineEquipment(exercise)
    setDecision(choiceItem.key, { kind: 'catalog', exerciseId: exercise.id, equipment })
  }

  async function createPersonalExercise(name: string) {
    if (!choiceItem) return
    try {
      // Placeholder : mouvement nu (« Dumbbell Curl » → « Curl »), l'équipement va sur la ligne.
      const canonical = canonicalizeExerciseName(name)
      // Base actuelle : pas de barre EZ / guidée / trap bar sur un exercice créé.
      const equipment = toCurrentSchemaEquipment(
        choiceItem.imported.equipment_hint ?? detectEquipmentHint(name) ?? 'other',
      )
      const created = await createExercise.mutateAsync({
        name: (canonical.protected ? name : canonical.name || name).trim().slice(0, 120),
        muscle_group: 'other',
        equipment,
        is_public: false,
      })
      if (!created) throw new Error('Création impossible.')
      await queryClient.invalidateQueries({ queryKey: ['exercises'] })
      setCreatedExercises((current) => [...current, created])
      setDecision(choiceItem.key, { kind: 'catalog', exerciseId: created.id, equipment })
    } catch (caught) {
      setError(describeError(caught))
    }
  }

  function updateUnparsed(line: string, asNote: boolean) {
    setResult((current) => {
      if (!current) return current
      const session = structuredClone(current.session)
      session.unparsed_lines = session.unparsed_lines.filter((entry) => entry !== line)
      if (asNote) {
        const lastBlock = session.blocks.at(-1)
        const last = lastBlock?.exercises.at(-1)
        if (last) last.notes = [last.notes, line].filter(Boolean).join(' · ').slice(0, 500)
      }
      return { ...current, session }
    })
  }

  async function improveWithAi() {
    if (!result?.sourceText) return
    await runAi(
      { source: result.source === 'table' ? 'table' : 'text', text: result.sourceText },
      { sessions: [result.session], engine: result.engine },
      result.sourceText,
    )
  }

  async function handleSave(
    name: string,
    exercises: TemplateExerciseDraft[],
    folderName: string | null,
    config: TemplateEditorSessionConfig,
  ) {
    if (!result) return
    setIsSaving(true)
    setError(null)
    try {
      await saveOnceRef.current.run(async () => {
        const created = await duplicateWorkoutTemplate(nhost, {
          name,
          folderName,
          defaultRestSeconds: result.session.global_rest_seconds ?? DEFAULT_GLOBAL_REST_SECONDS,
          sessionMode: config.sessionMode,
          emomIntervalSeconds: config.emomIntervalSeconds,
          emomTotalMinutes: config.emomTotalMinutes,
          exercises,
        })

        // Apprentissage : seules les corrections manuelles deviennent des alias.
        const corrections = items.flatMap((item) => {
          const decision = item.decision
          if (decision?.kind !== 'catalog' || item.resolution.via === 'alias') return []
          const changed =
            item.resolution.status !== 'sure' || item.resolution.exercise?.id !== decision.exerciseId
          return changed
            ? [{ rawName: item.imported.raw_name, exerciseId: decision.exerciseId, equipment: decision.equipment }]
            : []
        })
        void saveAliases.mutateAsync(corrections).catch(() => undefined)

        await deleteImportDraft(draftIdRef.current)
        await queryClient.invalidateQueries({ queryKey: ['workout-templates'] })
        return created.id
      }, onSaved)
    } catch (caught) {
      const message = toCatalogImportError(caught).message
      setError(
        saveOnceRef.current.saved()
          ? `La séance est enregistrée dans vos modèles, mais l’étape suivante a échoué (${message}). Réessayez : elle ne sera pas recréée.`
          : message,
      )
      throw caught
    } finally {
      setIsSaving(false)
    }
  }

  async function restart() {
    saveOnceRef.current.reset()
    await deleteImportDraft(draftIdRef.current)
    draftIdRef.current = crypto.randomUUID()
    setResult(null)
    setCandidates([])
    setSheets([])
    setImages([])
    setPreparedImages([])
    setError(null)
    setStep('source')
  }

  return (
    <div className="space-y-4">
      <div className="space-y-4">
        {backLink}
        <h1 className="m-0 text-[28px] font-bold leading-[1.15] tracking-[-0.01em]">
          Importer une séance
        </h1>
        {description ? <p className="text-sm text-text2">{description}</p> : null}
      </div>

      <FeedbackMessage role="alert">{error}</FeedbackMessage>

      {step === 'source' ? (
        <div className="grid gap-3 sm:grid-cols-3" data-testid="import-source-tiles">
          {(
            [
              { value: 'image', label: 'Photo', hint: 'Carnet, tableau, écran', Icon: Camera },
              { value: 'text', label: 'Texte', hint: 'WhatsApp, Notes, mail', Icon: Type },
              { value: 'table', label: 'Fichier Excel / CSV', hint: '.xlsx ou .csv, 2 Mo max', Icon: FileSpreadsheet },
            ] as const
          ).map(({ value, label, hint, Icon }) => {
            const needsNetwork = value === 'image' && !isOnline
            return (
              <button
                key={value}
                type="button"
                disabled={needsNetwork}
                onClick={() => chooseSource(value)}
                className="flex items-center gap-4 rounded-[20px] bg-surface p-5 text-left disabled:opacity-50 sm:flex-col sm:items-start"
              >
                <span className="flex size-11 items-center justify-center rounded-full bg-surface2">
                  <Icon className="size-5" />
                </span>
                <span>
                  <span className="block text-base font-bold">{label}</span>
                  <span className="block text-sm text-text2">
                    {needsNetwork ? 'Connexion requise pour l’import' : hint}
                  </span>
                </span>
              </button>
            )
          })}
        </div>
      ) : null}

      {step === 'input' && aiQuota ? (
        <div
          data-testid="ai-import-quota"
          className={`rounded-[20px] p-4 text-sm ${aiQuotaExhausted ? 'bg-surface2' : 'bg-surface'}`}
        >
          <p className={aiQuotaExhausted ? 'font-semibold' : 'text-text2'}>
            <Sparkles className="mr-1 inline size-4" />
            {describeAiImportQuota(aiQuota)}
          </p>
          {aiQuotaExhausted && source !== 'image' ? (
            <p className="mt-1 text-text2">
              {source === 'text'
                ? 'Le texte reste lu par le parseur local, sans IA.'
                : 'Le gabarit RCoach reste lu sans IA, en illimité.'}
            </p>
          ) : null}
          {aiQuotaExhausted && !aiQuota.isPremium ? (
            <Button variant="pill" size="sm" className="mt-3" asChild>
              <Link to="/app/premium" data-testid="ai-import-upsell">
                Passer Premium
              </Link>
            </Button>
          ) : null}
        </div>
      ) : null}

      {step === 'input' && source === 'text' ? (
        <Card className="rounded-[20px] p-5">
          <h2 className="text-base font-bold">Collez votre séance</h2>
          <p className="text-sm text-text2">Ex. « Squat 4x8 @80kg repos 2 min », « A1 Tractions 3xAMRAP ».</p>
          <Textarea
            className="mt-3 min-h-48"
            value={text}
            maxLength={IMPORT_MAX_TEXT_LENGTH}
            onChange={(event) => setText(event.target.value)}
            aria-label="Texte de la séance"
            data-testid="import-text-input"
          />
          <p className="mt-1 text-right text-xs text-text3 tabular-nums">
            {text.length}/{IMPORT_MAX_TEXT_LENGTH}
          </p>
          <Button variant="pill" className="mt-3 w-full" disabled={!text.trim()} onClick={() => void analyzeText()}>
            Analyser
          </Button>
        </Card>
      ) : null}

      {step === 'input' && source === 'image' ? (
        <Card className="rounded-[20px] p-5">
          <h2 className="text-base font-bold">Photos de la séance (1 à {IMPORT_MAX_IMAGES})</h2>
          <p className="text-sm text-text2">
            Ne photographiez que le programme : pas de données de santé ou d’identité sans rapport.
          </p>
          <div className="mt-3 grid grid-cols-2 gap-3">
            {images.map((image, index) => (
              <div key={image.preview} className="relative overflow-hidden rounded-[12px] bg-surface2">
                <img
                  src={image.preview}
                  alt={`Page ${index + 1}`}
                  className="aspect-[3/4] w-full object-cover"
                  style={{ transform: `rotate(${image.rotation}deg)` }}
                />
                <div className="absolute inset-x-0 bottom-0 flex justify-between p-1">
                  <Button
                    size="icon"
                    variant="soft"
                    aria-label="Pivoter"
                    onClick={() =>
                      setImages(images.map((entry, i) => (i === index ? { ...entry, rotation: (entry.rotation + 90) % 360 } : entry)))
                    }
                  >
                    <RotateCw className="size-4" />
                  </Button>
                  <Button
                    size="icon"
                    variant="soft"
                    aria-label="Retirer"
                    onClick={() => setImages(images.filter((_, i) => i !== index))}
                  >
                    <X className="size-4" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
          {images.length < IMPORT_MAX_IMAGES ? (
            <div className="mt-3 flex flex-wrap gap-2">
              <Button variant="tonal" asChild>
                <label>
                  <Camera className="size-4" />
                  Prendre une photo
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    className="sr-only"
                    onChange={(event) => addImages(event.target.files)}
                  />
                </label>
              </Button>
              <Button variant="tonal" asChild>
                <label>
                  <ImagePlus className="size-4" />
                  Galerie
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    className="sr-only"
                    onChange={(event) => addImages(event.target.files)}
                  />
                </label>
              </Button>
            </div>
          ) : null}
          <Button variant="pill" className="mt-4 w-full" disabled={images.length === 0 || aiQuotaExhausted} onClick={() => void analyzeImages()}>
            Analyser
          </Button>
        </Card>
      ) : null}

      {step === 'input' && source === 'table' ? (
        <Card className="rounded-[20px] p-5">
          <h2 className="text-base font-bold">Fichier Excel ou CSV</h2>
          <p className="text-sm text-text2">
            Le gabarit RCoach est lu instantanément, même hors ligne. Les autres formats sont analysés en ligne.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button variant="tonal" asChild>
              <label>
                <FileSpreadsheet className="size-4" />
                Choisir un fichier
                <input
                  type="file"
                  accept={SPREADSHEET_ACCEPT}
                  className="sr-only"
                  data-testid="import-file-input"
                  onChange={(event) => void handleSpreadsheet(event.target.files?.[0])}
                />
              </label>
            </Button>
            <Button variant="ghost" onClick={downloadTemplateCsv}>
              <Download className="size-4" />
              Télécharger le gabarit
            </Button>
          </div>
          {sheets.length > 1 ? (
            <div className="mt-4 space-y-2">
              <p className="text-sm font-semibold">Quel onglet importer ?</p>
              {sheets.map((sheet) => (
                <Button key={sheet.name} variant="soft" className="w-full justify-start" onClick={() => void analyzeSheet(sheet)}>
                  {sheet.name}
                </Button>
              ))}
            </div>
          ) : null}
        </Card>
      ) : null}

      {step === 'analyzing' ? (
        <Card className="rounded-[20px] p-5" data-testid="import-analyzing">
          <h2 className="text-base font-bold">Analyse en cours…</h2>
          <ol className="mt-3 space-y-2 text-sm">
            {ANALYSIS_STEPS.map((label, index) => (
              <li key={label} className={index <= analysisIndex ? 'font-semibold' : 'text-text3'}>
                {index < analysisIndex ? '✓ ' : index === analysisIndex ? '… ' : '○ '}
                {label}
              </li>
            ))}
          </ol>
          <Button variant="ghost" className="mt-3" onClick={cancelAnalysis}>
            Annuler
          </Button>
        </Card>
      ) : null}

      {step === 'choose' ? (
        <Card className="rounded-[20px] p-5">
          <h2 className="text-base font-bold">Plusieurs séances détectées</h2>
          <p className="text-sm text-text2">Choisissez celle à importer (une par passage).</p>
          <div className="mt-3 space-y-2">
            {candidates.map((candidate, index) => (
              <Button
                key={index}
                variant="soft"
                className="w-full justify-start"
                onClick={() => {
                  setResult((current) => (current ? { ...current, session: candidate, decisions: {} } : current))
                  setStep('review')
                }}
              >
                {candidate.title ?? `Séance ${index + 1}`} ·{' '}
                {candidate.blocks.reduce((total, block) => total + block.exercises.length, 0)} exercices
              </Button>
            ))}
          </div>
        </Card>
      ) : null}

      {step === 'review' && result ? (
        <>
          {result.engine === 'local' && result.sourceText && isOnline && result.source !== 'image' ? (
            <Button variant="soft" size="sm" onClick={() => void improveWithAi()}>
              <Sparkles className="size-4" />
              Améliorer avec l’IA
            </Button>
          ) : null}
          <ImportReviewPanel
            session={result.session}
            items={items}
            alerts={alerts}
            catalogById={catalogById}
            sourceImages={preparedImages.map((image) => image.dataUrl)}
            onOpenChoice={setChoiceKey}
            onUnparsedToNote={(line) => updateUnparsed(line, true)}
            onUnparsedIgnore={(line) => updateUnparsed(line, false)}
          />
          <div className="flex flex-col gap-2">
            <Button
              variant="pill"
              disabled={blocked || !draft || draft.exercises.length === 0}
              onClick={() => setStep('editor')}
              data-testid="import-continue"
            >
              Continuer vers l’éditeur
            </Button>
            <Button variant="ghost" onClick={() => void restart()}>
              Recommencer
            </Button>
          </div>
          <ImportExerciseChoiceSheet
            item={choiceItem}
            catalog={catalog}
            isCreating={createExercise.isPending}
            onClose={() => setChoiceKey(null)}
            onPick={pickExercise}
            onCreate={(name) => void createPersonalExercise(name)}
            onIgnore={() => choiceItem && setDecision(choiceItem.key, { kind: 'ignore' })}
          />
        </>
      ) : null}

      {step === 'editor' && result && draft ? (
        <>
          <Button variant="soft" size="sm" onClick={() => setStep('review')}>
            <ArrowLeft className="size-4" />
            Revenir à la revue
          </Button>
          <TemplateEditorForm
            initialName={draft.name}
            initialFolderName={draft.folderName}
            initialExercises={draft.exercises}
            initialSessionMode={draft.sessionMode}
            initialEmomIntervalSeconds={draft.emomIntervalSeconds}
            initialEmomTotalMinutes={draft.emomTotalMinutes}
            isSaving={isSaving}
            onSave={handleSave}
          />
        </>
      ) : null}
    </div>
  )
}
