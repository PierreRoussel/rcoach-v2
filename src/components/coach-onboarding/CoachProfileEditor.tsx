import { useState } from 'react'

import {
  ActivityFields,
  ChannelField,
  CoachTypeField,
  DeliveryField,
  IdentityFields,
  SpecialtyField,
} from '@/components/coach-onboarding/fields'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { FeedbackMessage } from '@/components/ui/feedback-message'
import { useMyCoachProfile, useUpsertCoachProfile } from '@/hooks/useCoachProfile'
import { useMyProfile } from '@/hooks/useProfile'
import {
  answersToRow,
  emptyAnswers,
  rowToAnswers,
  validateStep,
  type OnboardingAnswers,
} from '@/lib/coach/coach-onboarding'

export function CoachProfileEditor() {
  const { data: profile } = useMyProfile()
  const { data: row, isLoading, isError } = useMyCoachProfile()

  if (isError) {
    return <FeedbackMessage variant="error">Impossible de charger votre profil pro.</FeedbackMessage>
  }
  if (isLoading || !profile) return <p className="text-sm text-text2">Chargement...</p>
  const initial = row ? rowToAnswers(row, profile.display_name) : emptyAnswers(profile.display_name)
  return <CoachProfileForm initial={initial} />
}

function CoachProfileForm({ initial }: { initial: OnboardingAnswers }) {
  const upsert = useUpsertCoachProfile()
  const [answers, setAnswers] = useState<OnboardingAnswers>(initial)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)

  const update = (patch: Partial<OnboardingAnswers>) => {
    setAnswers((current) => ({ ...current, ...patch }))
    setError(null)
    setSaved(false)
  }

  async function save() {
    const message = validateStep('identite', answers) ?? validateStep('metier', answers)
    if (message) {
      setError(message)
      return
    }
    try {
      await upsert.mutateAsync(answersToRow(answers))
      setSaved(true)
    } catch {
      setError('Enregistrement impossible. Vérifiez votre connexion puis réessayez.')
    }
  }

  const section = 'rounded-[20px] p-5 space-y-4'
  const title = 'text-base font-bold'
  return (
    <div className="space-y-4" data-testid="coach-pro-editor">
      <Card className={section}>
        <h2 className={title}>Identité pro</h2>
        <IdentityFields answers={answers} update={update} />
      </Card>
      <Card className={section}>
        <h2 className={title}>Cœur de métier</h2>
        <SpecialtyField answers={answers} update={update} onError={setError} />
      </Card>
      <Card className={section}>
        <h2 className={title}>Comment vous vous définissez</h2>
        <CoachTypeField answers={answers} update={update} />
        <DeliveryField answers={answers} update={update} />
      </Card>
      <Card className={section}>
        <h2 className={title}>Votre activité</h2>
        <ActivityFields answers={answers} update={update} />
      </Card>
      <Card className={section}>
        <h2 className={title}>Comment avez-vous connu RCoach ?</h2>
        <ChannelField answers={answers} update={update} />
      </Card>
      {error ? <FeedbackMessage variant="error">{error}</FeedbackMessage> : null}
      {saved ? <FeedbackMessage variant="success">Profil pro enregistré.</FeedbackMessage> : null}
      <Button variant="pill" onClick={() => void save()} disabled={upsert.isPending}>
        {upsert.isPending ? 'Enregistrement…' : 'Enregistrer'}
      </Button>
    </div>
  )
}
