import { describe, expect, it } from 'vitest'

import { SOCIAL_PROOF, socialProofItems } from '@/content/marketing/social-proof'

describe('preuve sociale de l’accueil', () => {
  it('reste masquée tant que les vrais chiffres ne sont pas renseignés', () => {
    expect(SOCIAL_PROOF).toEqual({ playRating: null, playReviewCount: null, userCount: null })
    expect(socialProofItems()).toEqual([])
  })

  it('affiche la note Google Play et le nombre d’utilisateurs au format français', () => {
    expect(socialProofItems({ playRating: 4.6, playReviewCount: 1234, userCount: 12500 })).toEqual([
      { id: 'play-rating', value: '4,6 / 5', label: 'sur Google Play (1\u202f234 avis)' },
      { id: 'users', value: '12\u202f500', label: 'utilisateurs' },
    ])
  })

  it('ignore une valeur absente, nulle ou hors bornes', () => {
    expect(socialProofItems({ playRating: 6, playReviewCount: null, userCount: 0 })).toEqual([])
    expect(socialProofItems({ playRating: 4, playReviewCount: null, userCount: null })).toEqual([
      { id: 'play-rating', value: '4,0 / 5', label: 'sur Google Play' },
    ])
  })
})
