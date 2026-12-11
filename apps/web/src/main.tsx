import { lazy, StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import { App } from './App'
import { preloadApps } from './apps/registry'
import { watchGlobalErrors } from './devtools/report'
import { startEventSources } from './events/sources'
import { ConnectProvider } from './connect/ConnectContext'
import { ErrorBoundary } from './devtools/ErrorBoundary'
import { openCaptureFromUrl } from './capture/open'
import { openJoinFromUrl } from './teams/joinLink'
import { openFriendFromUrl } from './friends/link'
import { isDesktopApp } from './platform/desktop'
import { CONSENT_PATH, hasPendingConsent } from './oauth/pending'
import { CHECK_EVERY_MS, connectServiceWorker, updateReady } from './shell/swUpdate'
import { startProfileClock } from './profiles/store'
import { startFx } from './ui/fx'
import { SyncProvider } from './sync/SyncContext'
import { ThemeProvider } from './theme/ThemeContext'
import './index.css'

// The Windows app ships its files with it; the offline service worker is only for the browser.
// A new version waits until you choose "Bijwerken" in the popup, so nothing reloads under your hands.
if (!isDesktopApp) {
  connectServiceWorker(
    registerSW({
      immediate: true,
      onNeedRefresh: updateReady,
      onRegisteredSW: (_url, registration) => {
        if (registration) setInterval(() => void registration.update(), CHECK_EVERY_MS)
      },
    }),
  )
}
// School Mode and the other profiles follow their schedule while NEXUS runs.
startProfileClock()
startFx()

watchGlobalErrors()
startEventSources()

// Snelle notitie from the phone's app shortcut or share sheet.
openCaptureFromUrl()
// An invitation link (/join/<code>) opens Teams with the code filled in.
openJoinFromUrl()
// A friend link (/vriend/<code>) opens Vrienden with the code filled in.
openFriendFromUrl()
// Signed in after an assistant asked to connect (NEXUS MCP-server): back to its consent screen.
if (hasPendingConsent()) void import('./oauth/pending').then((m) => m.resumePendingConsent())
// Windows/Linux app: nexus:// links from a browser, a shortcut or another program.
if (isDesktopApp) void import('./platform/deepLinks').then((m) => m.startDeepLinks())
// Windows app: the overlay on top of other windows comes back when it was on.
if (isDesktopApp) void import('./platform/overlay').then((m) => m.restoreOverlay())
if (isDesktopApp) void import('./platform/mica').then((m) => m.restoreMica())
// Back from logging in to Spotify (/spotify?code=…): finish the link and show Instellingen.
if (window.location.pathname === '/spotify') {
  void Promise.all([import('./spotify/spotify'), import('./shell/openApp')]).then(([{ finishSpotifyLogin }, { openApp }]) =>
    finishSpotifyLogin().then(() => {
      let tries = 40
      const open = () => {
        if (!openApp('settings') && --tries > 0) setTimeout(open, 250)
      }
      open()
    }),
  )
}

// An assistant asks to use NEXUS (MCP-server): only the consent screen, not the desktop.
const consent = window.location.pathname === CONSENT_PATH
const OAuthConsent = lazy(() => import('./oauth/OAuthConsent').then((m) => ({ default: m.OAuthConsent })))

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider>
      {consent ? (
        <Suspense fallback={null}>
          <OAuthConsent />
        </Suspense>
      ) : (
        <SyncProvider>
          <ConnectProvider>
            <ErrorBoundary name="NEXUS">
              <App />
            </ErrorBoundary>
          </ConnectProvider>
        </SyncProvider>
      )}
    </ThemeProvider>
  </StrictMode>,
)

// Syncing, reminders and notices start right after the first screen; they are not needed to draw it.
const startBackground = () => void import('./background')
// Nothing of that runs on the consent screen.
if (!consent) {
  if (typeof window.requestIdleCallback === 'function') window.requestIdleCallback(startBackground, { timeout: 1500 })
  else setTimeout(startBackground, 200)
  // Once NEXUS has started, fetch the apps' code in the background so opening one is instant.
  window.setTimeout(() => void preloadApps(), 4000)
}
