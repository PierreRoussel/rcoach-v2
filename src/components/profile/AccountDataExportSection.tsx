import { useState } from 'react'
import { Download, RotateCcw } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { FeedbackMessage } from '@/components/ui/feedback-message'
import { Progress } from '@/components/ui/progress'
import type { ExportProgress } from '@/lib/legal/data-export/fetch-export-data'
import {
  dataExportErrorMessage,
  runMyDataExport,
  type DataExportResult,
} from '@/lib/legal/data-export/run-data-export'
import { useAuth } from '@/lib/nhost/AuthProvider'

type ExportState =
  | { status: 'idle' }
  | { status: 'running'; progress: ExportProgress | null }
  | { status: 'done'; result: DataExportResult }
  | { status: 'error'; message: string }

function progressPercent(progress: ExportProgress | null) {
  if (!progress || progress.totalSteps === 0) {
    return 0
  }
  return Math.round((progress.completedSteps / progress.totalSteps) * 100)
}

function successMessage(result: DataExportResult) {
  const summary = `${result.workouts} séance${result.workouts > 1 ? 's' : ''}, ${result.mealLogEntries} aliment${result.mealLogEntries > 1 ? 's' : ''} du journal`
  if (result.outcome === 'cancelled') {
    return `Archive prête (${summary}). Partage annulé : relancez l'export pour l'enregistrer.`
  }
  if (result.outcome === 'shared') {
    return `Archive prête (${summary}). Choisissez où l'enregistrer.`
  }
  return `Archive ${result.filename} téléchargée (${summary}).`
}

/** Portabilité RGPD (art. 15 et 20) : archive ZIP générée sur l'appareil. */
export function AccountDataExportSection() {
  const { nhost, user } = useAuth()
  const [state, setState] = useState<ExportState>({ status: 'idle' })
  const isRunning = state.status === 'running'

  async function handleExport() {
    if (!user) {
      return
    }
    setState({ status: 'running', progress: null })
    try {
      const result = await runMyDataExport({
        nhost,
        user,
        onProgress: (progress) => setState({ status: 'running', progress }),
      })
      setState({ status: 'done', result })
    } catch (error) {
      if (import.meta.env.DEV) {
        console.warn('[data-export]', error)
      }
      setState({ status: 'error', message: dataExportErrorMessage(error) })
    }
  }

  const percent = state.status === 'running' ? progressPercent(state.progress) : 0

  return (
    <div className="rounded-[12px] bg-surface2 p-4" data-testid="account-data-export">
      <h3 className="text-sm font-semibold">Exporter mes données</h3>
      <p className="mt-1 text-sm text-text2">
        Téléchargez une archive ZIP de toutes vos données : profil, objectifs, mesures, séances
        et séries, fréquence cardiaque, journal alimentaire, aliments créés, modèles et amis. Les
        fichiers JSON et CSV s&apos;ouvrent dans un tableur ou se réimportent ailleurs.
      </p>

      {state.status === 'running' ? (
        <div className="mt-3 space-y-1.5" role="status" aria-live="polite">
          <Progress
            value={percent}
            aria-label="Progression de l'export"
            aria-valuetext={`${percent} %`}
          />
          <p className="text-xs text-text2">
            {state.progress ? `${state.progress.label}… ${percent} %` : 'Préparation…'}
          </p>
        </div>
      ) : null}

      {state.status === 'done' ? (
        <FeedbackMessage variant="success" className="mt-3">
          {successMessage(state.result)}
        </FeedbackMessage>
      ) : null}

      {state.status === 'error' ? (
        <FeedbackMessage variant="error" className="mt-3">
          {state.message}
        </FeedbackMessage>
      ) : null}

      <Button
        variant="soft"
        size="sm"
        className="mt-3 bg-surface"
        disabled={isRunning || !user}
        onClick={() => void handleExport()}
      >
        {state.status === 'error' ? (
          <RotateCcw className="size-4" aria-hidden />
        ) : (
          <Download className="size-4" aria-hidden />
        )}
        {isRunning
          ? 'Export en cours…'
          : state.status === 'error'
            ? 'Réessayer'
            : 'Exporter mes données'}
      </Button>
    </div>
  )
}
