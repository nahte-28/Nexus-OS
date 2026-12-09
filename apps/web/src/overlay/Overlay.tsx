import { useEffect } from 'react'
import { explainActive } from '@nexus/core'
import { useProfiles } from '../profiles/store'
import { PROFILE_ICONS } from '../profiles/ui'
import { useMinute } from '../state/useNow'

/**
 * The little window on top of other windows (overlay.html): the active profile and why it is
 * active. A click brings NEXUS to the front; the cross hides the overlay.
 */
export function Overlay({ onOpen, onClose }: { onOpen: () => void; onClose: () => void }) {
  const { state, active, reason } = useProfiles()
  const now = useMinute()
  const Icon = PROFILE_ICONS[active.id]
  useEffect(() => {
    document.documentElement.dataset.theme = active.theme
  }, [active.theme])
  return (
    <div className="flex h-screen items-center gap-1 border border-nx-border bg-nx-surface text-nx-text">
      <button
        type="button"
        onClick={onOpen}
        aria-label={`Profiel ${active.name}: NEXUS openen`}
        data-trace="left"
        className="flex min-w-0 flex-1 items-center gap-2 px-3 py-1.5 text-left"
      >
        <Icon className="h-5 w-5 shrink-0" aria-hidden />
        <span className="min-w-0">
          <span className="block truncate text-sm font-medium">{active.name}</span>
          <span className="block truncate text-xs text-nx-muted">{explainActive(state, now, reason)}</span>
        </span>
      </button>
      <button type="button" onClick={onClose} aria-label="Overlay verbergen" className="mr-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-md hover:bg-nx-surface-2">
        <span aria-hidden>×</span>
      </button>
    </div>
  )
}
