/**
 * Couleurs primaires (CTA / accent) — Sports-Candy.
 * Free : champagne. Premium : coral, lilac, aqua, rose, lime.
 * Hex only here ; runtime via `data-accent` + `accents.css`.
 */
export type AccentId =
  | 'champagne'
  | 'coral'
  | 'lilac'
  | 'aqua'
  | 'rose'
  | 'lime'

export type AccentDefinition = {
  id: AccentId
  label: string
  description: string
  /** Swatch / CTA fill (dark-mode reference from design). */
  preview: string
  premium: boolean
}

export const accents: Record<AccentId, AccentDefinition> = {
  champagne: {
    id: 'champagne',
    label: 'Champagne',
    description: 'Accent par défaut.',
    preview: '#d8b26e',
    premium: false,
  },
  coral: {
    id: 'coral',
    label: 'Corail',
    description: 'Chaud et énergique.',
    preview: '#ff8868',
    premium: true,
  },
  lilac: {
    id: 'lilac',
    label: 'Lilas',
    description: 'Doux et distinctif.',
    preview: '#b4a2f2',
    premium: true,
  },
  aqua: {
    id: 'aqua',
    label: 'Aqua',
    description: 'Frais et clair.',
    preview: '#74cede',
    premium: true,
  },
  rose: {
    id: 'rose',
    label: 'Rose',
    description: 'Léger et accueillant.',
    preview: '#e9a4bb',
    premium: true,
  },
  lime: {
    id: 'lime',
    label: 'Citron',
    description: 'Vif et sportif.',
    preview: '#dcda6f',
    premium: true,
  },
}

export const defaultAccentId: AccentId = 'champagne'

export const accentIds = Object.keys(accents) as AccentId[]

export function isAccentId(value: unknown): value is AccentId {
  return typeof value === 'string' && accentIds.includes(value as AccentId)
}

export function isPremiumAccent(accentId: AccentId): boolean {
  return accents[accentId].premium
}
