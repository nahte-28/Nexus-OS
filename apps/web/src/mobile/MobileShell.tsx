import { lazy, Suspense, useCallback, useEffect, useState, type ReactNode } from 'react'
import { SeasonFx } from '../desktop/SeasonFx'
import { WakeBadge } from '../ai/WakeBadge'
import { useWakeWord } from '../ai/wake'
import { groupApps, type AppId } from '@nexus/core'
import { getApp, useVisibleApps } from '../apps/registry'
import { CircuitFlow } from '../desktop/CircuitFlow'
import { setAppOpener } from '../shell/openApp'
import { OfflineBanner } from '../shell/OfflineBanner'
import { UpdatePrompt } from '../shell/UpdatePrompt'
import { StorageNotice } from '../shell/StorageNotice'
import { AskName } from '../shell/AskName'
import { AppView } from '../apps/AppView'
import { BackIcon, GridIcon } from '../apps/icons'
import { ErrorBoundary } from '../devtools/ErrorBoundary'
import { Dashboard } from '../profiles/Dashboard'
import { CaptureButton, QuickCaptureHost, useCaptureShortcut } from '../capture/QuickCaptureHost'
import { Tour } from '../onboarding/Tour'
import { SearchButton, useSearchShortcut } from '../search/SearchButton'
import { NexusMark } from '../shell/NexusMark'
import { usageStore } from '../apps/usage'

// Loads when you open it, not with the app grid.
// After an update; it carries the whole changelog, so it loads after the first screen.
const WhatsNew = lazy(() => import('../shell/WhatsNew').then((m) => ({ default: m.WhatsNew })))
const SearchPalette = lazy(() => import('../search/SearchPalette').then((m) => ({ default: m.SearchPalette })))

/** Phone layout: app grid, full-screen apps and a bottom navigation bar. */
export function MobileShell() {
  const [openId, setOpenId] = useState<AppId | null>(null)
  const app = openId ? getApp(openId) : null
  const apps = useVisibleApps()
  const [searching, setSearching] = useState(false)
  const openSearch = useCallback(() => setSearching(true), [])
  useSearchShortcut(openSearch)
  useCaptureShortcut()
  useWakeWord()

  // Android back button / gesture returns to the app grid instead of leaving NEXUS.
  useEffect(() => {
    const onPop = () => setOpenId(null)
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  const open = (id: AppId) => {
    usageStore.record(id)
    const launch = getApp(id).launch
    if (launch) return launch()
    history.pushState({ app: id }, '')
    setOpenId(id)
  }
  // Switching between apps replaces the current entry so one back press always returns home.
  const switchTo = (id: AppId) => {
    if (openId === id) return
    const launch = getApp(id).launch
    if (launch) return launch()
    if (openId) setOpenId(id)
    else open(id)
  }
  // Deep links from other apps (the Inbox) land here.
  useEffect(() => {
    setAppOpener(switchTo)
    return () => setAppOpener(null)
  })
  const goHome = () => {
    if (openId) history.back()
  }

  return (
    <div className="nx-wallpaper relative flex h-full flex-col">
      <CircuitFlow quiet />
      <SeasonFx quiet />
      <header className="nx-glass nx-safe-top relative flex h-14 shrink-0 items-center gap-2 border-b border-nx-border px-2">
        {app ? (
          <button type="button" aria-label="Terug" onClick={goHome} className="grid size-11 place-items-center rounded-lg">
            <BackIcon />
          </button>
        ) : (
          <NexusMark className="pl-2" />
        )}
        <h1 className="min-w-0 flex-1 truncate font-medium">{app?.title ?? ''}</h1>
        <WakeBadge className="size-11" />
        <CaptureButton className="size-11" />
        <SearchButton onClick={openSearch} className="size-11" />
      </header>
      {searching && (
        <Suspense fallback={null}>
          <SearchPalette onClose={() => setSearching(false)} onOpenApp={switchTo} />
        </Suspense>
      )}
      <Tour onOpenApp={switchTo} />
      <QuickCaptureHost />
      <OfflineBanner bottom={80} />
      <UpdatePrompt bottom={80} />
      <StorageNotice bottom={80} />
      <Suspense fallback={null}>
        <WhatsNew bottom={80} />
      </Suspense>
      <AskName top={72} />

      <main className="relative min-h-0 flex-1 overflow-auto">
        {app ? (
          <div className="nx-glass h-full">
            <ErrorBoundary key={app.id} name={app.title}>
              <AppView app={app} />
            </ErrorBoundary>
          </div>
        ) : (
          <>
            <Dashboard compact onOpenApp={open} />
            <div className="space-y-4 p-5" aria-label="Apps" role="group">
              {groupApps(apps).map((group) => (
                <section key={group.id} aria-label={group.title}>
                  <h2 className="mb-2 text-xs font-semibold text-nx-muted">{group.title}</h2>
                  <ul className="grid grid-cols-4 gap-y-5">
                    {group.apps.map((a) => (
                      <li key={a.id}>
                        <button type="button" onClick={() => open(a.id)} className="flex w-full flex-col items-center gap-2 text-xs">
                          <span className="nx-glass grid size-14 place-items-center rounded-xl border border-nx-border text-nx-accent">
                            <a.icon />
                          </span>
                          {a.title}
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          </>
        )}
      </main>

      <nav aria-label="Navigatie" className="nx-glass nx-safe-bottom relative flex shrink-0 justify-around border-t border-nx-border">
        <NavButton label="Apps" active={!app} onClick={goHome}>
          <GridIcon />
        </NavButton>
        {apps.slice(0, 2).map((a) => (
          <NavButton key={a.id} label={a.title} active={openId === a.id} onClick={() => switchTo(a.id)}>
            <a.icon />
          </NavButton>
        ))}
      </nav>
    </div>
  )
}

function NavButton({
  label,
  active,
  onClick,
  children,
}: {
  label: string
  active: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? 'page' : undefined}
      data-trace="bottom"
      data-on={active}
      className={`flex h-16 flex-1 flex-col items-center justify-center gap-1 text-xs ${active ? 'font-semibold text-nx-text [&>svg]:text-nx-accent' : 'text-nx-muted'}`}
    >
      {children}
      {label}
    </button>
  )
}
