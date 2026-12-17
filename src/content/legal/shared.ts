import {
  formatLegalSiren,
  formatLegalSiret,
  LEGAL_ACTIVITY,
  LEGAL_COMPANY_FORM,
  LEGAL_FOUNDED_AT,
  LEGAL_HOSTING,
  LEGAL_PUBLISHER_ADDRESS,
  LEGAL_PUBLISHER_NAME,
  LEGAL_VAT_NUMBER,
  SUPPORT_EMAIL,
  legalUrl,
  type LegalHost,
  type LegalMediator,
} from '@/lib/legal/config'

export const publisherLines = [
  `Éditeur : ${LEGAL_PUBLISHER_NAME}`,
  `Forme juridique : ${LEGAL_COMPANY_FORM}`,
  `Adresse du siège : ${LEGAL_PUBLISHER_ADDRESS}`,
  `SIREN : ${formatLegalSiren()}`,
  `SIRET du siège social : ${formatLegalSiret()}`,
  `Numéro de TVA intracommunautaire : ${LEGAL_VAT_NUMBER}`,
  `Date de création : ${LEGAL_FOUNDED_AT}`,
  `Activité (NAF / APE) : ${LEGAL_ACTIVITY}`,
  `Contact support : ${SUPPORT_EMAIL}`,
  `Hébergement : ${LEGAL_HOSTING}`,
]

export const privacyContactLine = `Pour exercer vos droits ou poser une question : ${SUPPORT_EMAIL}`

export const privacyPolicyUrl = legalUrl('/legal/privacy')

export function buildPublicationDirectorLines(director: string | null): string[] {
  return director ? [`Directeur de la publication : ${director}`] : []
}

export function buildHostLines(hosts: LegalHost[]): string[] {
  return hosts.map((host) =>
    [host.name, host.service, host.address, host.phone ? `Tél. ${host.phone}` : null]
      .filter(Boolean)
      .join(' — '),
  )
}

export function buildMediatorLines(mediator: LegalMediator | null): string[] {
  if (!mediator) {
    return []
  }
  return [
    `Conformément aux articles L611-1 et suivants du Code de la consommation, vous pouvez recourir gratuitement au médiateur de la consommation suivant, après une réclamation écrite préalable auprès de ${SUPPORT_EMAIL} restée sans solution :`,
    [mediator.name, mediator.address, mediator.url].filter(Boolean).join(' — '),
  ]
}
