import { describe, expect, it } from 'vitest'

import {
  answersToRow,
  dashboardNextSteps,
  DISPLAY_NAME_REQUIRED,
  draftKey,
  emptyAnswers,
  hasAssignedClientProgram,
  hasBuiltClientProgram,
  nextStepsProgress,
  firstNameOf,
  formatFromDeliveryModes,
  deliveryModesFromFormat,
  inferStepFromRow,
  initials,
  isOptionalStep,
  markSkipped,
  nextStep,
  nextStepsFor,
  parseDraft,
  previousStep,
  remainingStepsLabel,
  primaryLabel,
  progressFilled,
  resumeStep,
  rowToAnswers,
  shouldShowCoachNextSteps,
  shouldShowCompletionBanner,
  SPECIALTY_MAX,
  SPECIALTY_REQUIRED,
  stepNumber,
  toggleSingle,
  toggleSpecialty,
  toggleTool,
  unmarkSkipped,
  validateStep,
  type CoachProfileRow,
  type OnboardingAnswers,
} from '@/lib/coach/coach-onboarding'

const answers = (patch: Partial<OnboardingAnswers> = {}): OnboardingAnswers => ({
  ...emptyAnswers('Camille Martin'),
  ...patch,
})

describe('étapes', () => {
  it('bienvenue et fin sans numéro ; 5 étapes numérotées', () => {
    expect(stepNumber('bienvenue')).toBeNull()
    expect(stepNumber('fin')).toBeNull()
    expect(['identite', 'metier', 'profil', 'activite', 'source'].map((s) => stepNumber(s as never))).toEqual([
      1, 2, 3, 4, 5,
    ])
    expect(progressFilled('bienvenue')).toBe(0)
    expect(progressFilled('metier')).toBe(2)
    expect(progressFilled('fin')).toBe(5)
  })

  it('navigation avant / arrière bornée', () => {
    expect(previousStep('bienvenue')).toBeNull()
    expect(nextStep('fin')).toBeNull()
    expect(nextStep('source')).toBe('fin')
    expect(previousStep('identite')).toBe('bienvenue')
  })

  it('étapes facultatives et libellés du bouton', () => {
    expect(['profil', 'activite', 'source'].every((s) => isOptionalStep(s as never))).toBe(true)
    expect(isOptionalStep('identite')).toBe(false)
    expect(isOptionalStep('metier')).toBe(false)
    expect(primaryLabel('bienvenue')).toBe('Commencer')
    expect(primaryLabel('metier')).toBe('Continuer')
    expect(primaryLabel('source')).toBe('Terminer')
    expect(primaryLabel('fin')).toBe('Ouvrir mon dashboard')
  })
})

describe('validation', () => {
  it('nom affiché obligatoire (espaces refusés)', () => {
    expect(validateStep('identite', answers({ displayName: '   ' }))).toBe(DISPLAY_NAME_REQUIRED)
    expect(validateStep('identite', answers())).toBeNull()
  })

  it('au moins un métier', () => {
    expect(validateStep('metier', answers())).toBe(SPECIALTY_REQUIRED)
    expect(validateStep('metier', answers({ specialties: ['force'] }))).toBeNull()
  })

  it('les étapes facultatives ne bloquent jamais', () => {
    for (const step of ['profil', 'activite', 'source'] as const) {
      expect(validateStep(step, answers())).toBeNull()
    }
  })
})

describe('règles de sélection', () => {
  it('3 métiers maximum, avec message doux', () => {
    const three = toggleSpecialty(['force', 'prep'], 'hiit')
    expect(three).toEqual({ value: ['force', 'prep', 'hiit'], error: null })
    const fourth = toggleSpecialty(three.value, 'running')
    expect(fourth).toEqual({ value: three.value, error: SPECIALTY_MAX })
    expect(toggleSpecialty(three.value, 'prep').value).toEqual(['force', 'hiit'])
  })

  it('« Rien » est exclusif', () => {
    expect(toggleTool(['excel', 'whatsapp'], 'rien')).toEqual(['rien'])
    expect(toggleTool(['rien'], 'papier')).toEqual(['papier'])
    expect(toggleTool(['rien'], 'rien')).toEqual([])
    expect(toggleTool(['excel'], 'papier')).toEqual(['excel', 'papier'])
  })

  it('choix unique désélectionnable', () => {
    expect(toggleSingle(null, 'indep')).toBe('indep')
    expect(toggleSingle('indep', 'indep')).toBeNull()
    expect(toggleSingle('indep', 'salle')).toBe('salle')
  })

  it('format de suivi : choix unique ↔ delivery_modes', () => {
    expect(deliveryModesFromFormat('both')).toEqual(['presentiel', 'distance'])
    expect(deliveryModesFromFormat('distance')).toEqual(['distance'])
    expect(deliveryModesFromFormat(null)).toEqual([])
    expect(formatFromDeliveryModes(['distance', 'presentiel'])).toBe('both')
    expect(formatFromDeliveryModes(['presentiel'])).toBe('presentiel')
    expect(formatFromDeliveryModes([])).toBeNull()
  })

  it('passer une étape la marque, y répondre la démarque', () => {
    const skipped = markSkipped(answers(), 'activite')
    expect(skipped.skippedSteps).toEqual(['activite'])
    expect(markSkipped(skipped, 'activite')).toBe(skipped)
    expect(unmarkSkipped(skipped, 'activite').skippedSteps).toEqual([])
  })
})

describe('prochaines étapes', () => {
  const ids = (a: Partial<OnboardingAnswers>) => nextStepsFor(answers(a)).map((s) => s.id)

  it('toujours 3, inviter en premier, compléments dans l’ordre', () => {
    expect(ids({})).toEqual(['invite', 'assign', 'profile'])
    expect(ids({ specialties: ['running'], monthlyClients: '1-5' })).toEqual([
      'invite',
      'assign',
      'profile',
    ])
  })

  it.each(['force', 'hiit', 'prep'] as const)('modèle de séance pour %s', (spec) => {
    expect(ids({ specialties: [spec] })).toEqual(['invite', 'template', 'assign'])
  })

  it('aucune étape ne pointe vers le dashboard lui-même', () => {
    const all = [
      ...nextStepsFor(answers({})),
      ...nextStepsFor(answers({ specialties: ['force'], monthlyClients: '6-15' })),
    ]
    expect(all.every((step) => step.to !== '/coach')).toBe(true)
    expect(nextStepsFor(answers({})).find((s) => s.id === 'assign')?.to).toBe('/coach/programs/new')
  })

  it('toujours une étape d’assignation de programme', () => {
    for (const a of [{}, { specialties: ['force'] as const }, { monthlyClients: '6-15' as const }]) {
      const stepIds = ids(a as Partial<OnboardingAnswers>)
      expect(stepIds.includes('assign') || stepIds.includes('program')).toBe(true)
    }
  })

  it('programme à partir de 6 clients', () => {
    expect(ids({ monthlyClients: '6-15' })).toEqual(['invite', 'program', 'profile'])
    expect(ids({ monthlyClients: '40+', specialties: ['force'] })).toEqual([
      'invite',
      'template',
      'program',
    ])
    const program = nextStepsFor(answers({ monthlyClients: '16-40' })).find((s) => s.id === 'program')
    expect(program?.why).toBe('16-40 clients')
  })

  it('raison contextuelle du modèle', () => {
    const template = nextStepsFor(answers({ specialties: ['hiit', 'force'] }))[1]
    expect(template?.why).toBe('Muscu / HIIT')
  })

  it('dashboard : défauts sans ligne', () => {
    expect(dashboardNextSteps(null).map((s) => s.id)).toEqual(['invite', 'assign', 'profile'])
  })

  it('dashboard : état « fait » dérivé de l’avancement', () => {
    const steps = dashboardNextSteps(row({ specialties: ['force'] }), {
      invited: true,
      hasTemplate: false,
      hasAssignedProgram: false,
    })
    expect(steps.map((s) => [s.id, s.done])).toEqual([
      ['invite', true],
      ['template', false],
      ['assign', false],
    ])
    expect(dashboardNextSteps(null)[0]?.done).toBeUndefined()
  })

  it('dashboard : « Construire un programme » fait dès un brouillon, sans attendre l’assignation', () => {
    const answers = row({ specialties: ['force'], monthly_clients_range: '6-15' })
    const progress = { invited: false, hasTemplate: true, hasAssignedProgram: false }
    expect(dashboardNextSteps(answers, progress).map((s) => [s.id, s.done])).toEqual([
      ['invite', false],
      ['template', true],
      ['program', false],
    ])
    expect(
      dashboardNextSteps(answers, { ...progress, hasProgram: true }).find((s) => s.id === 'program')?.done,
    ).toBe(true)
    // L'étape « assigner » reste liée à l'assignation réelle.
    expect(
      dashboardNextSteps(null, { ...progress, hasProgram: true }).find((s) => s.id === 'assign')?.done,
    ).toBe(false)
  })

  it('dashboard : ordre logique inviter → modèle → programme', () => {
    const steps = dashboardNextSteps(row({ specialties: ['hiit'], monthly_clients_range: '16-40' }))
    expect(steps.map((s) => s.id)).toEqual(['invite', 'template', 'program'])
  })

  it('programme construit : brouillon ou assigné, jamais un modèle ni un programme perso', () => {
    const coach = 'coach-1'
    expect(hasBuiltClientProgram([], coach)).toBe(false)
    expect(hasBuiltClientProgram([{ is_template: true, athlete_id: null, coach_id: coach }], coach)).toBe(false)
    expect(hasBuiltClientProgram([{ is_template: false, athlete_id: coach, coach_id: null }], coach)).toBe(false)
    expect(hasBuiltClientProgram([{ is_template: false, athlete_id: 'a', coach_id: 'other' }], coach)).toBe(false)
    expect(hasBuiltClientProgram([{ is_template: false, athlete_id: null, coach_id: coach }], coach)).toBe(true)
    expect(hasBuiltClientProgram([{ is_template: false, athlete_id: 'a', coach_id: coach }], coach)).toBe(true)
    expect(hasBuiltClientProgram([{ is_template: false, athlete_id: null, coach_id: coach }], null)).toBe(false)
  })

  it('progression des étapes', () => {
    expect(nextStepsProgress([{ done: false }, { done: false }, { done: false }])).toEqual({
      done: 0,
      total: 3,
      label: '0 étape faite sur 3',
    })
    expect(nextStepsProgress([{ done: true }, { done: true }, { done: false }]).label).toBe(
      '2 étapes faites sur 3',
    )
  })

  it('programme assigné : seulement un programme client du coach', () => {
    const coach = 'coach-1'
    expect(hasAssignedClientProgram([], coach)).toBe(false)
    expect(hasAssignedClientProgram([{ is_template: true, athlete_id: 'a', coach_id: coach }], coach)).toBe(false)
    expect(hasAssignedClientProgram([{ is_template: false, athlete_id: coach, coach_id: coach }], coach)).toBe(false)
    expect(hasAssignedClientProgram([{ is_template: false, athlete_id: 'a', coach_id: 'other' }], coach)).toBe(false)
    expect(hasAssignedClientProgram([{ is_template: false, athlete_id: null, coach_id: coach }], coach)).toBe(false)
    expect(hasAssignedClientProgram([{ is_template: false, athlete_id: 'a', coach_id: coach }], coach)).toBe(true)
    expect(hasAssignedClientProgram([{ is_template: false, athlete_id: 'a', coach_id: coach }], null)).toBe(false)
  })

  it('étapes restantes au singulier et au pluriel', () => {
    expect(remainingStepsLabel(2, 3)).toBe('Plus que 2 étapes sur 3.')
    expect(remainingStepsLabel(1, 3)).toBe('Plus que 1 étape sur 3.')
  })

  it('carte « Pour bien démarrer » jusqu’au premier programme assigné', () => {
    const base = { loading: false, dismissed: false, hasAssignedProgram: false }
    expect(shouldShowCoachNextSteps(base)).toBe(true)
    expect(shouldShowCoachNextSteps({ ...base, loading: true })).toBe(false)
    expect(shouldShowCoachNextSteps({ ...base, dismissed: true })).toBe(false)
    expect(shouldShowCoachNextSteps({ ...base, hasAssignedProgram: true })).toBe(false)
  })
})

const row = (patch: Partial<CoachProfileRow> = {}): CoachProfileRow => ({
  display_name_pro: 'Camille Martin',
  business_name: null,
  specialties: [],
  specialty_other: null,
  coach_type: null,
  delivery_modes: [],
  monthly_clients_range: null,
  current_tools: [],
  acquisition_channel: null,
  acquisition_other: null,
  onboarding_completed_at: null,
  onboarding_skipped_steps: [],
  ...patch,
})

describe('mapping base', () => {
  it('nettoie les textes et ne garde « autre » que si choisi', () => {
    const out = answersToRow(
      answers({
        displayName: '  Camille  ',
        businessName: ' ',
        specialties: ['force'],
        specialtyOther: 'Yoga',
        channel: 'instagram',
        channelOther: 'x',
        tools: ['excel', 'rien'],
        deliveryFormat: 'both',
      }),
    )
    expect(out.display_name_pro).toBe('Camille')
    expect(out.business_name).toBeNull()
    expect(out.specialty_other).toBeNull()
    expect(out.acquisition_other).toBeNull()
    expect(out.current_tools).toEqual(['rien'])
    expect(out.delivery_modes).toEqual(['presentiel', 'distance'])
  })

  it('aller-retour ligne ↔ réponses, valeurs inconnues ignorées', () => {
    const back = rowToAnswers(
      row({
        specialties: ['force', 'bogus', 'autre'],
        specialty_other: 'Yoga',
        coach_type: 'lance',
        delivery_modes: ['distance'],
        monthly_clients_range: '6-15',
        acquisition_channel: 'nope',
        onboarding_skipped_steps: ['source', 'x'],
      }),
    )
    expect(back.specialties).toEqual(['force', 'autre'])
    expect(back.coachType).toBe('lance')
    expect(back.deliveryFormat).toBe('distance')
    expect(back.channel).toBeNull()
    expect(back.skippedSteps).toEqual(['source'])
  })
})

describe('reprise', () => {
  it('brouillon : parse tolérant et lié à l’utilisateur', () => {
    const draft = {
      v: 1,
      userId: 'u1',
      step: 'activite',
      startedAt: 5,
      answers: { ...answers({ specialties: ['force'] }), tools: ['rien', 'zzz'] },
    }
    const parsed = parseDraft(JSON.stringify(draft), 'u1')
    expect(parsed?.step).toBe('activite')
    expect(parsed?.answers.tools).toEqual(['rien'])
    expect(parseDraft(JSON.stringify(draft), 'u2')).toBeNull()
    expect(parseDraft('{oops', 'u1')).toBeNull()
    expect(parseDraft(JSON.stringify({ ...draft, step: 'nope' }), 'u1')?.step).toBe('bienvenue')
    expect(draftKey('u1')).toContain('u1')
  })

  it('ne reprend jamais après une étape obligatoire invalide', () => {
    expect(resumeStep('source', answers())).toBe('metier')
    expect(resumeStep('source', answers({ specialties: ['force'] }))).toBe('source')
    expect(resumeStep('identite', answers({ displayName: '' }))).toBe('identite')
  })

  it('étape déduite de la ligne serveur', () => {
    expect(inferStepFromRow(null)).toBe('bienvenue')
    expect(inferStepFromRow(row({ display_name_pro: null }))).toBe('identite')
    expect(inferStepFromRow(row())).toBe('metier')
    expect(inferStepFromRow(row({ specialties: ['force'] }))).toBe('profil')
    expect(inferStepFromRow(row({ specialties: ['force'], onboarding_skipped_steps: ['profil'] }))).toBe(
      'activite',
    )
    expect(inferStepFromRow(row({ specialties: ['force'], coach_type: 'indep', monthly_clients_range: '0' }))).toBe(
      'source',
    )
  })
})

describe('bandeau dashboard', () => {
  it('visible tant que l’onboarding n’est pas terminé, masquable', () => {
    expect(shouldShowCompletionBanner({ loading: false, row: null, dismissed: false })).toBe(true)
    expect(shouldShowCompletionBanner({ loading: true, row: null, dismissed: false })).toBe(false)
    expect(shouldShowCompletionBanner({ loading: false, row: null, dismissed: true })).toBe(false)
    expect(
      shouldShowCompletionBanner({
        loading: false,
        row: { onboarding_completed_at: '2026-12-17T00:00:00Z' },
        dismissed: false,
      }),
    ).toBe(false)
  })
})

describe('libellés', () => {
  it('initiales et prénom', () => {
    expect(initials('Camille Martin')).toBe('CM')
    expect(initials('  ')).toBe('?')
    expect(firstNameOf(' Camille Martin')).toBe('Camille')
    expect(firstNameOf(null)).toBe('')
  })
})
