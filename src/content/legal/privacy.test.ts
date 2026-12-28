import { describe, expect, it } from 'vitest'

import { privacyPolicyDocument } from '@/content/legal/privacy'

function section(id: string) {
  const found = privacyPolicyDocument.sections.find((entry) => entry.id === id)
  if (!found) throw new Error(`section ${id} absente`)
  return found.paragraphs.join('\n')
}

describe('privacy policy — AI processing (audit P0-06)', () => {
  it('lists the AI provider among processors with purpose, data, retention and region', () => {
    const processors = section('sous-traitants')
    expect(processors).toMatch(/Anthropic/)
    expect(processors).toMatch(/import de séance/i)
    expect(processors).toMatch(/repas/i)
    expect(processors).toMatch(/États-Unis/)
    expect(processors).toMatch(/entraîner/)
    expect(processors).toMatch(/ne conserve pas les photos/)
  })

  it('declares AI inputs among collected data', () => {
    expect(section('donnees')).toMatch(/Fonctions IA/)
    expect(section('donnees')).toMatch(/photo d’un repas/)
    expect(section('finalites')).toMatch(/pris en photo/)
    expect(section('sous-traitants')).toMatch(/photos de séance ou de repas/)
  })
})

describe('privacy policy — corrections factuelles (SPEC-RGPD-007 / 011)', () => {
  it('liste Resend, utilisé pour les emails transactionnels coach', () => {
    expect(section('sous-traitants')).toMatch(/Resend/)
  })

  it('liste wger, consulté par les functions pour enrichir les exercices', () => {
    expect(section('sous-traitants')).toMatch(/wger/)
  })

  it('liste Gravatar, image de profil par défaut attribuée par Nhost Auth', () => {
    const processors = section('sous-traitants')
    expect(processors).toMatch(/Gravatar/)
    expect(processors).toMatch(/hachage MD5/)
  })

  it('déclare la mesure d’audience Cloudflare Web Analytics, active en production', () => {
    expect(section('donnees')).toMatch(/Cloudflare Web Analytics/)
    expect(section('donnees')).toMatch(/ni cookie ni stockage local/)
    expect(section('finalites')).toMatch(/Cloudflare Web Analytics/)
    expect(section('sous-traitants')).toMatch(/static\.cloudflareinsights\.com/)
    expect(section('conservation')).toMatch(/Cloudflare Web Analytics\) : mesures détaillées conservées 7 jours/)
  })

  it('mentionne les données saisies par le coach', () => {
    const data = section('donnees')
    expect(data).toMatch(/date de naissance/)
    expect(data).toMatch(/téléphone/)
  })

  it('décrit la visibilité coach soumise à l’opt-in de l’athlète', () => {
    const data = section('donnees')
    expect(data).toMatch(/fréquence cardiaque/)
    expect(data).toMatch(/partage des mesures/)
    expect(data).toMatch(/partage de la nutrition/)
    expect(data).not.toMatch(/consulte vos séances, votre journal alimentaire et votre poids/)
  })
})
