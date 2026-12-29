import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'

import {
  defaultAccentId,
  isAccentId,
  type AccentId,
} from '@/design-system/accents'
import {
  defaultThemeId,
  migrateLegacyThemeId,
  themes,
  themeSupportsColorModePreference,
  type ThemeId,
} from '@/design-system/themes'
import { syncPwaChromeColor } from '@/lib/pwa/sync-pwa-chrome-color'

export type ColorModePreference = 'light' | 'dark' | 'system'
export type ResolvedColorMode = 'light' | 'dark'

type ThemeContextValue = {
  themeId: ThemeId
  accentId: AccentId
  colorModePreference: ColorModePreference
  colorMode: ResolvedColorMode
  setThemeId: (themeId: ThemeId) => void
  setAccentId: (accentId: AccentId) => void
  setColorModePreference: (mode: ColorModePreference) => void
  setColorMode: (mode: ResolvedColorMode) => void
  toggleColorMode: () => void
  /**
   * Accent imposé temporairement (ex. site marketing en champagne) sans toucher
   * à la préférence enregistrée. `null` = accent choisi par l'utilisateur.
   */
  setForcedAccentId: (accentId: AccentId | null) => void
  /** Écran toujours sombre (ex. un live), sans toucher à la préférence enregistrée. */
  setForcedDark: (forced: boolean) => void
  availableThemes: typeof themes
}

const STORAGE_KEY = 'rcoach-theme'

type StoredThemePreferences = {
  themeId: ThemeId
  accentId: AccentId
  colorModePreference: ColorModePreference
}

function resolveColorMode(preference: ColorModePreference): ResolvedColorMode {
  if (preference === 'system') {
    return window.matchMedia('(prefers-color-scheme: dark)').matches
      ? 'dark'
      : 'light'
  }

  return preference
}

const ThemeContext = createContext<ThemeContextValue | null>(null)

function readStoredPreferences(): StoredThemePreferences {
  if (typeof window === 'undefined') {
    return {
      themeId: defaultThemeId,
      accentId: defaultAccentId,
      colorModePreference: 'light',
    }
  }

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) {
      return {
        themeId: defaultThemeId,
        accentId: defaultAccentId,
        colorModePreference: 'light',
      }
    }

    const parsed = JSON.parse(raw) as Partial<
      StoredThemePreferences & {
        colorMode?: ResolvedColorMode
        themeId?: string
      }
    >

    const migrated = migrateLegacyThemeId(parsed.themeId)
    const themeId = migrated.themeId

    let accentId: AccentId = defaultAccentId
    if (isAccentId(parsed.accentId)) {
      accentId = parsed.accentId
    } else if (migrated.accentHint) {
      accentId = migrated.accentHint
    }

    const legacyColorMode = parsed.colorMode
    const colorModePreference =
      parsed.colorModePreference === 'dark' ||
      parsed.colorModePreference === 'system'
        ? parsed.colorModePreference
        : legacyColorMode === 'dark'
          ? 'dark'
          : 'light'

    return { themeId, accentId, colorModePreference }
  } catch {
    return {
      themeId: defaultThemeId,
      accentId: defaultAccentId,
      colorModePreference: 'light',
    }
  }
}

function applyThemeToDocument(
  themeId: ThemeId,
  accentId: AccentId,
  colorMode: ResolvedColorMode,
) {
  const root = document.documentElement
  root.dataset.theme = themeId
  root.dataset.accent = accentId
  root.classList.toggle('dark', colorMode === 'dark')
  root.style.colorScheme = colorMode
  syncPwaChromeColor(colorMode)
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [preferences, setPreferences] = useState<StoredThemePreferences>(
    readStoredPreferences,
  )
  const [resolvedColorMode, setResolvedColorMode] = useState<ResolvedColorMode>(
    () => resolveColorMode(preferences.colorModePreference),
  )
  const [forcedAccentId, setForcedAccentId] = useState<AccentId | null>(null)
  const [forcedDark, setForcedDark] = useState(false)
  const appliedAccentId = forcedAccentId ?? preferences.accentId

  useEffect(() => {
    const nextColorMode = forcedDark ? 'dark' : resolveColorMode(preferences.colorModePreference)
    setResolvedColorMode(nextColorMode)
    applyThemeToDocument(preferences.themeId, appliedAccentId, nextColorMode)
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(preferences))

    if (forcedDark || preferences.colorModePreference !== 'system') {
      return
    }

    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)')
    const handleChange = () => {
      const systemColorMode = resolveColorMode('system')
      setResolvedColorMode(systemColorMode)
      applyThemeToDocument(
        preferences.themeId,
        appliedAccentId,
        systemColorMode,
      )
    }

    mediaQuery.addEventListener('change', handleChange)
    return () => mediaQuery.removeEventListener('change', handleChange)
  }, [preferences, appliedAccentId, forcedDark])

  const value = useMemo<ThemeContextValue>(
    () => ({
      themeId: preferences.themeId,
      accentId: preferences.accentId,
      colorModePreference: preferences.colorModePreference,
      colorMode: resolvedColorMode,
      setThemeId: (themeId) => {
        setPreferences((current) => ({
          ...current,
          themeId,
          ...(themes[themeId].defaultColorModePreference
            ? {
                colorModePreference:
                  themes[themeId].defaultColorModePreference!,
              }
            : {}),
        }))
      },
      setAccentId: (accentId) => {
        setPreferences((current) => ({ ...current, accentId }))
      },
      setColorModePreference: (colorModePreference) => {
        if (!themeSupportsColorModePreference(preferences.themeId)) {
          return
        }

        setPreferences((current) => ({ ...current, colorModePreference }))
      },
      setColorMode: (colorMode) => {
        if (!themeSupportsColorModePreference(preferences.themeId)) {
          return
        }

        setPreferences((current) => ({
          ...current,
          colorModePreference: colorMode,
        }))
      },
      toggleColorMode: () => {
        if (!themeSupportsColorModePreference(preferences.themeId)) {
          return
        }

        setPreferences((current) => ({
          ...current,
          colorModePreference:
            resolvedColorMode === 'dark' ? 'light' : 'dark',
        }))
      },
      setForcedAccentId,
      setForcedDark,
      availableThemes: themes,
    }),
    [preferences, resolvedColorMode],
  )

  return (
    <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
  )
}

export function useTheme() {
  const context = useContext(ThemeContext)
  if (!context) {
    throw new Error('useTheme must be used within ThemeProvider')
  }
  return context
}
