import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '../index.css'
import { openMainFromOverlay, setOverlay } from '../platform/overlay'
import { startProfileClock } from '../profiles/store'
import { Overlay } from './Overlay'

// Follows the profile while the main window works (same storage, so it hears its changes).
startProfileClock()
const root = document.getElementById('root')
if (root) {
  createRoot(root).render(
    <StrictMode>
      <Overlay onOpen={() => void openMainFromOverlay()} onClose={() => void setOverlay(false)} />
    </StrictMode>,
  )
}
