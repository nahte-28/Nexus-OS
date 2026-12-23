import { createContext, useCallback, useContext, useEffect, useRef, type ReactNode } from 'react'
import type { ThemeId } from '@nexus/core'
import { profilesStore, useProfiles } from '../profiles/store'
import { writeStorage } from '../state/storage'
import { applyAccent } from './accents'
import { useChristmas } from '../desktop/christmasSetting'
import { listenForThemeClicks, revealTheme } from './reveal'

const STORAGE_KEY = 'nexus.theme'
/** The background of each theme (--nx-bg in index.css), for the browser bar and theme swatches. */
export const THEME_COLORS: Record<ThemeId, string> = { focus: '#e5e9e5', pulse: '#0c1310' }

interface ThemeContextValue {
  theme: ThemeId
  setTheme: (theme: ThemeId) => void
}

const ThemeContext = createContext<ThemeContextValue | null>(null)

export function ThemeProvider({ children }: { children: ReactNode }) {
  // Each profile has its own theme; picking one changes the active profile's.
  const { active } = useProfiles()
  const theme = active.theme
  const setTheme = useCallback((next: ThemeId) => profilesStore.updateProfile(profilesStore.getSnapshot().active.id, { theme: next }), [])

  const christmas = useChristmas()
  const shown = useRef<ThemeId | null>(null)
  useEffect(listenForThemeClicks, [])
  useEffect(() => {
    // Theme and accent change together, so the old picture of the page has the old accent.
    const apply = () => {
      document.documentElement.dataset.theme = theme
      applyAccent(active.accent, theme, document.documentElement, christmas)
    }
    // The first paint takes the theme as it is; a later switch grows in from where you clicked.
    if (shown.current === null || shown.current === theme || document.documentElement.dataset.theme === theme) apply()
    else revealTheme(apply)
    shown.current = theme
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLORS[theme])
    writeStorage(STORAGE_KEY, theme)
  }, [theme, active.accent, christmas])

  return <ThemeContext.Provider value={{ theme, setTheme }}>{children}</ThemeContext.Provider>
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext)
  if (!ctx) throw new Error('useTheme must be used inside ThemeProvider')
  return ctx
}
