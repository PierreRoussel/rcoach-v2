import { describe, expect, it } from 'vitest'

import {
  ageFromBirthDate,
  clientFullName,
  heldIdentityLines,
  identityCompleteness,
  identityToForm,
  validateIdentityForm,
} from './client-identity'

const NOW = new Date(2026, 11, 16)

describe('validateIdentityForm', () => {
  it('nettoie les champs et transforme les vides en null', () => {
    const res = validateIdentityForm(
      { firstName: '  Léa ', lastName: 'Martin  Dupont', birthDate: '', phone: ' ', email: ' Lea@Mail.FR ' },
      NOW,
    )
    expect(res).toEqual({
      ok: true,
      value: {
        first_name: 'Léa',
        last_name: 'Martin Dupont',
        birth_date: null,
        phone: null,
        contact_email: 'lea@mail.fr',
      },
    })
  })

  it('refuse email, téléphone et date invalides', () => {
    const res = validateIdentityForm(
      { firstName: '', lastName: '', birthDate: '2027-01-01', phone: 'abc', email: 'pas-un-mail' },
      NOW,
    )
    expect(res.ok).toBe(false)
    if (!res.ok) {
      expect(Object.keys(res.errors).sort()).toEqual(['birthDate', 'email', 'phone'])
    }
    const bad = validateIdentityForm({ ...identityToForm(null), birthDate: '2001-02-30' }, NOW)
    expect(bad.ok).toBe(false)
  })

  it('accepte les formats de téléphone usuels', () => {
    for (const phone of ['06 12 34 56 78', '+33 6 12 34 56 78', '06.12.34.56.78']) {
      expect(validateIdentityForm({ ...identityToForm(null), phone }, NOW).ok).toBe(true)
    }
  })
})

describe('helpers identité', () => {
  it('calcule l’âge selon l’anniversaire', () => {
    expect(ageFromBirthDate('1990-12-16', NOW)).toBe(36)
    expect(ageFromBirthDate('1990-12-17', NOW)).toBe(35)
    expect(ageFromBirthDate(null, NOW)).toBeNull()
  })

  it('préfère prénom + nom au pseudo', () => {
    expect(clientFullName({ first_name: 'Léa', last_name: 'Martin' }, 'lea92')).toBe('Léa Martin')
    expect(clientFullName({ first_name: null, last_name: null }, 'lea92')).toBe('lea92')
  })

  it('préremplit l’email avec celui de l’invitation', () => {
    expect(identityToForm({ contact_email: null }, 'a@b.fr').email).toBe('a@b.fr')
    expect(identityCompleteness({ first_name: 'A', phone: '0600000000' })).toBe(2)
  })
})

describe('heldIdentityLines', () => {
  it("liste l'identité détenue par le coach, sans lignes vides", () => {
    expect(
      heldIdentityLines({
        firstName: 'Ana',
        lastName: null,
        birthDate: '1990-05-02',
        phone: null,
        contactEmail: 'ana@example.test',
      }),
    ).toEqual(['Nom : Ana', 'Naissance : 2 mai 1990', 'Email de contact : ana@example.test'])
    expect(heldIdentityLines(undefined)).toEqual([])
  })
})
