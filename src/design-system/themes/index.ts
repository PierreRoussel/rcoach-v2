export type ThemeId = 'sports-candy'

export type ThemeColorModePreference = 'light' | 'dark' | 'system'

export type ThemeDefinition = {
  id: ThemeId
  label: string
  description: string
  preview: {
    background: string
    primary: string
    secondary: string
    accent: string
  }
  defaultColorModePreference?: ThemeColorModePreference
  supportsColorModePreference?: boolean
}

export const themes: Record<ThemeId, ThemeDefinition> = {
  'sports-candy': {
    id: 'sports-candy',
    label: 'RCoach',
    description: 'Obsidienne / Crème — thème athlète validé.',
    preview: {
      background: '#F2ECDF',
      primary: '#D8B26E',
      secondary: '#397059',
      accent: '#6F5423',
    },
  },
}

export const defaultThemeId: ThemeId = 'sports-candy'

export const themeIds = Object.keys(themes) as ThemeId[]

export function themeSupportsColorModePreference(themeId: ThemeId) {
  return themes[themeId].supportsColorModePreference !== false
}

/** Ancien thème `pro` → Sports-Candy + accent corail (migration localStorage). */
export function migrateLegacyThemeId(raw: unknown): {
  themeId: ThemeId
  accentHint?: 'coral'
} {
  if (raw === 'pro') {
    return { themeId: defaultThemeId, accentHint: 'coral' }
  }

  if (raw === 'sports-candy') {
    return { themeId: 'sports-candy' }
  }

  return { themeId: defaultThemeId }
}
