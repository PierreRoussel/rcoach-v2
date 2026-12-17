import { useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useState } from 'react'

import { useMyCoachProfile, useUpsertCoachProfile } from '@/hooks/useCoachProfile'
import { useMyProfile, useUpdateProfile } from '@/hooks/useProfile'
import { coachActivationRole } from '@/lib/coach/coach-access'
import {
  answersToRow,
  draftKey,
  DRAFT_VERSION,
  emptyAnswers,
  inferStepFromRow,
  isOptionalStep,
  markSkipped,
  nextStep,
  type OnboardingAnswers,
  type OnboardingDraft,
  type OnboardingStep,
  parseDraft,
  previousStep,
  resumeStep,
  rowToAnswers,
  unmarkSkipped,
  validateStep,
} from '@/lib/coach/coach-onboarding'
import { coachProfileQueryKey, completeMyCoachOnboarding } from '@/lib/coach/coach-profile-request'
import { useAuth } from '@/lib/nhost/AuthProvider'

export type SaveState = 'idle' | 'saving' | 'saved' | 'local'

function readDraft(userId: string): OnboardingDraft | null {
  try {
    return parseDraft(localStorage.getItem(draftKey(userId)), userId)
  } catch {
    return null
  }
}

function writeDraft(draft: OnboardingDraft) {
  try {
    localStorage.setItem(draftKey(draft.userId), JSON.stringify(draft))
  } catch {
    // Stockage indisponible : la sauvegarde serveur reste la source.
  }
}

export function clearCoachOnboardingDraft(userId: string) {
  try {
    localStorage.removeItem(draftKey(userId))
  } catch {
    // ignore
  }
}

/**
 * État du parcours : étape courante, réponses, brouillon local (reprise hors ligne) et
 * upsert serveur à chaque étape validée. Le rôle `both` n'est posé qu'à `finish()`.
 */
export function useCoachOnboarding() {
  const { nhost, user } = useAuth()
  const userId = user?.id
  const queryClient = useQueryClient()
  const { data: profile, isLoading: profileLoading } = useMyProfile()
  const { data: row, isLoading: rowLoading, isError: rowError } = useMyCoachProfile()
  const upsert = useUpsertCoachProfile()
  const updateProfile = useUpdateProfile()

  const [ready, setReady] = useState(false)
  const [step, setStep] = useState<OnboardingStep>('bienvenue')
  const [dir, setDir] = useState<1 | -1>(1)
  const [answers, setAnswers] = useState<OnboardingAnswers>(emptyAnswers())
  const [error, setError] = useState<string | null>(null)
  const [saveState, setSaveState] = useState<SaveState>('idle')
  const [finishing, setFinishing] = useState(false)
  const [finishError, setFinishError] = useState<string | null>(null)
  const [startedAt, setStartedAt] = useState(0)

  // Hydratation (pendant le rendu, une seule fois) : brouillon local > ligne serveur >
  // défauts (nom pré-rempli). Ajustement d'état au rendu plutôt qu'effet en cascade.
  const canHydrate = !ready && Boolean(userId) && !profileLoading && (!rowLoading || rowError)
  if (canHydrate && userId) {
    const draft = readDraft(userId)
    const fallbackName = profile?.display_name || user?.displayName || ''
    if (draft) {
      const restored = { ...draft.answers, displayName: draft.answers.displayName || fallbackName }
      setAnswers(restored)
      setStep(resumeStep(draft.step, restored))
      setStartedAt(draft.startedAt)
    } else if (row) {
      const restored = rowToAnswers(row, fallbackName)
      setAnswers(restored)
      setStep(resumeStep(inferStepFromRow(row), restored))
    } else {
      setAnswers(emptyAnswers(fallbackName))
    }
    setReady(true)
  }

  // Brouillon local à chaque changement.
  useEffect(() => {
    if (!ready || !userId) return
    writeDraft({ v: DRAFT_VERSION, userId, step, answers, startedAt: startedAt || Date.now() })
  }, [ready, userId, step, answers, startedAt])

  const update = useCallback((patch: Partial<OnboardingAnswers>) => {
    setAnswers((current) => ({ ...current, ...patch }))
    setError(null)
  }, [])

  const save = useCallback(
    async (next: OnboardingAnswers) => {
      if (!next.displayName.trim()) return
      setSaveState('saving')
      try {
        await upsert.mutateAsync(answersToRow(next))
        setSaveState('saved')
      } catch {
        // Hors ligne / erreur : le brouillon local garde les réponses.
        setSaveState('local')
      }
    },
    [upsert],
  )

  const goTo = useCallback((target: OnboardingStep, direction: 1 | -1) => {
    setDir(direction)
    setError(null)
    setStep(target)
  }, [])

  const next = useCallback(() => {
    const message = validateStep(step, answers)
    if (message) {
      setError(message)
      return false
    }
    const target = nextStep(step)
    if (!target) return false
    const updated = isOptionalStep(step) ? unmarkSkipped(answers, step) : answers
    if (updated !== answers) setAnswers(updated)
    if (step !== 'bienvenue') void save(updated)
    goTo(target, 1)
    return true
  }, [answers, goTo, save, step])

  const skip = useCallback(() => {
    if (!isOptionalStep(step)) return
    const updated = markSkipped(answers, step)
    setAnswers(updated)
    void save(updated)
    const target = nextStep(step)
    if (target) goTo(target, 1)
  }, [answers, goTo, save, step])

  const back = useCallback(() => {
    const target = previousStep(step)
    if (target) goTo(target, -1)
  }, [goTo, step])

  /** Fin : `onboarding_completed_at` puis rôle `both` (si athlète). */
  const finish = useCallback(async () => {
    if (!userId || !profile) return false
    setFinishing(true)
    setFinishError(null)
    try {
      await upsert.mutateAsync(answersToRow(answers))
      const completed = await completeMyCoachOnboarding(nhost, userId)
      queryClient.setQueryData(coachProfileQueryKey(userId), completed)
      const nextRole = coachActivationRole(profile.role)
      if (nextRole) {
        await updateProfile.mutateAsync({ profileId: profile.id, changes: { role: nextRole } })
        await queryClient.invalidateQueries({ queryKey: ['profile', 'me'] })
      }
      clearCoachOnboardingDraft(userId)
      return true
    } catch {
      setFinishError('Impossible de finaliser pour le moment. Vérifiez votre connexion puis réessayez.')
      return false
    } finally {
      setFinishing(false)
    }
  }, [answers, nhost, profile, queryClient, updateProfile, upsert, userId])

  return {
    ready,
    profile,
    step,
    dir,
    answers,
    error,
    setError,
    saveState,
    finishing,
    finishError,
    update,
    next,
    skip,
    back,
    finish,
  }
}
