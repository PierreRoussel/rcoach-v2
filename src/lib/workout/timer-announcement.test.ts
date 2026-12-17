import { describe, expect, it } from 'vitest'

import { timerEndAnnouncement, timerMilestoneAnnouncement } from './timer-announcement'

describe('timerMilestoneAnnouncement', () => {
  it('annonce la durée au démarrage et reste stable jusqu’au palier de 30 s', () => {
    const at = (secondsLeft: number) =>
      timerMilestoneAnnouncement({ kind: 'rest', secondsLeft, targetSeconds: 90 })
    expect(at(90)).toBe('Repos : 90 secondes')
    expect(at(45)).toBe('Repos : 90 secondes')
    expect(at(31)).toBe('Repos : 90 secondes')
  })

  it('change de texte uniquement aux paliers 30 s et 10 s', () => {
    const at = (secondsLeft: number) =>
      timerMilestoneAnnouncement({ kind: 'rest', secondsLeft, targetSeconds: 90 })
    expect(at(30)).toBe('30 secondes de repos restantes')
    expect(at(11)).toBe('30 secondes de repos restantes')
    expect(at(10)).toBe('10 secondes de repos restantes')
    expect(at(1)).toBe('10 secondes de repos restantes')
    expect(at(0)).toBe('10 secondes de repos restantes')
  })

  it('n’annonce pas un palier supérieur ou égal à la durée cible', () => {
    expect(timerMilestoneAnnouncement({ kind: 'rest', secondsLeft: 20, targetSeconds: 20 })).toBe(
      'Repos : 20 secondes',
    )
    expect(timerMilestoneAnnouncement({ kind: 'rest', secondsLeft: 10, targetSeconds: 20 })).toBe(
      '10 secondes de repos restantes',
    )
    expect(timerMilestoneAnnouncement({ kind: 'rest', secondsLeft: 10, targetSeconds: 10 })).toBe(
      'Repos : 10 secondes',
    )
  })

  it('suit l’ajustement de la durée cible (+15 s)', () => {
    expect(timerMilestoneAnnouncement({ kind: 'rest', secondsLeft: 100, targetSeconds: 105 })).toBe(
      'Repos : 105 secondes',
    )
  })

  it('formule le maintien et le singulier', () => {
    expect(timerMilestoneAnnouncement({ kind: 'hold', secondsLeft: 45, targetSeconds: 45 })).toBe(
      'Maintien : 45 secondes',
    )
    expect(timerMilestoneAnnouncement({ kind: 'hold', secondsLeft: 1, targetSeconds: 1 })).toBe(
      'Maintien : 1 seconde',
    )
    expect(timerMilestoneAnnouncement({ kind: 'hold', secondsLeft: 9, targetSeconds: 60 })).toBe(
      '10 secondes de maintien restantes',
    )
  })
})

describe('timerEndAnnouncement', () => {
  it('annonce la série suivante en fin de repos', () => {
    expect(timerEndAnnouncement('rest', 'Squat — série 2')).toBe(
      'Repos terminé. Série suivante : Squat — série 2.',
    )
    expect(timerEndAnnouncement('rest', null)).toBe('Repos terminé.')
    expect(timerEndAnnouncement('rest', '  ')).toBe('Repos terminé.')
  })

  it('annonce la fin du maintien', () => {
    expect(timerEndAnnouncement('hold')).toBe('Maintien terminé.')
  })
})
