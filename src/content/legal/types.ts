export type LegalSectionLink = {
  label: string
  /** Chemin public d'une autre page légale (`LEGAL_PATHS`). */
  path: string
}

export type LegalSection = {
  id?: string
  title: string
  paragraphs: string[]
  /** Liens affichés sous les paragraphes (ex. page détaillée Health Connect). */
  links?: LegalSectionLink[]
}

export type LegalDocument = {
  title: string
  description: string
  sections: LegalSection[]
}
