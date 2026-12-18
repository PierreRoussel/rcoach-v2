import { describe, expect, it } from 'vitest'

import {
  analyticsFirstRunCopy,
  coachPortfolioState,
  dashboardFirstRunCopy,
  isFirstRunState,
  isProgramsFirstRun,
  programsFirstRunCopy,
} from '@/lib/coach/coach-first-run'

const base = { loading: false, error: null, activeClients: 0, pendingInvites: 0 }

describe('coachPortfolioState', () => {
  it('chargement et erreur passent avant le vide', () => {
    expect(coachPortfolioState({ ...base, loading: true })).toBe('loading')
    expect(coachPortfolioState({ ...base, error: new Error('x') })).toBe('error')
  })

  it('aucun client ni invitation : vide', () => {
    expect(coachPortfolioState(base)).toBe('empty')
  })

  it('invitations sans client actif : en attente', () => {
    expect(coachPortfolioState({ ...base, pendingInvites: 2 })).toBe('pending')
  })

  it('au moins un client actif : actif, même avec des invitations', () => {
    expect(coachPortfolioState({ ...base, activeClients: 1, pendingInvites: 3 })).toBe('active')
  })

  it('premier lancement = vide ou en attente', () => {
    expect(isFirstRunState('empty')).toBe(true)
    expect(isFirstRunState('pending')).toBe(true)
    expect(isFirstRunState('active')).toBe(false)
    expect(isFirstRunState('loading')).toBe(false)
  })
})

describe('textes du premier lancement', () => {
  it('tableau de bord vide : inviter, avec le code', () => {
    const copy = dashboardFirstRunCopy('empty')
    expect(copy.actionLabel).toBe('Inviter un client')
    expect(copy.body).toContain('code d’invitation')
  })

  it('invitations en attente : accord du nombre', () => {
    expect(dashboardFirstRunCopy('pending', 1).title).toBe('1 invitation en attente')
    expect(dashboardFirstRunCopy('pending', 3).title).toBe('3 invitations en attente')
    expect(dashboardFirstRunCopy('pending', 3).actionLabel).toBe('Voir les invitations')
  })

  it('statistiques : « pas encore de données »', () => {
    expect(analyticsFirstRunCopy('empty').title).toBe('Pas encore de données')
    expect(analyticsFirstRunCopy('pending').body).toContain('accepté votre invitation')
  })
})

describe('programmes au premier lancement', () => {
  const empty = { loading: false, error: null, programCount: 0, templateCount: 0 }

  it('vide seulement une fois chargé, sans programme ni modèle', () => {
    expect(isProgramsFirstRun(empty)).toBe(true)
    expect(isProgramsFirstRun({ ...empty, loading: true })).toBe(false)
    expect(isProgramsFirstRun({ ...empty, error: new Error('x') })).toBe(false)
    expect(isProgramsFirstRun({ ...empty, programCount: 1 })).toBe(false)
    expect(isProgramsFirstRun({ ...empty, templateCount: 1 })).toBe(false)
  })

  it('commence par un modèle de séance, client ou pas', () => {
    expect(programsFirstRunCopy(false).actionLabel).toBe('Créer un modèle de séance')
    expect(programsFirstRunCopy(false).body).toContain('dès qu’il vous aura rejoint')
    expect(programsFirstRunCopy(true).body).toContain('attribuez-le à un client')
  })
})
