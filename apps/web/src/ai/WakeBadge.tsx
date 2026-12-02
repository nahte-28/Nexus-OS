import { useSyncExternalStore } from 'react'
import { MicIcon } from '../apps/icons'
import { wakeStore } from './wake'

const TEXT = {
  loading: '"Hey NEXUS" start op…',
  listening: 'Luistert naar "Hey NEXUS" (op dit toestel). Klik om uit te zetten.',
  paused: '"Hey NEXUS" even gepauzeerd. Klik om uit te zetten.',
} as const

/** Shows that "Hey NEXUS" has the microphone; one click turns it off. Nothing when it is off. */
export function WakeBadge({ className = 'size-8' }: { className?: string }) {
  const wake = useSyncExternalStore(wakeStore.subscribe, wakeStore.getSnapshot)
  if (!wake.enabled || wake.status === 'off') return null
  const label = wake.status === 'error' ? `"Hey NEXUS" werkt niet: ${wake.error ?? 'onbekende fout'}. Klik om uit te zetten.` : TEXT[wake.status]
  const tone = wake.status === 'error' ? 'text-nx-danger' : wake.status === 'listening' ? 'text-nx-accent' : 'text-nx-muted'
  return (
    <button
      type="button"
      onClick={() => wakeStore.setEnabled(false)}
      aria-label={label}
      title={label}
      className={`relative grid place-items-center rounded-md hover:bg-nx-surface hover:text-nx-text ${tone} ${className}`}
    >
      <MicIcon className="size-[18px]" aria-hidden="true" />
      {wake.status === 'listening' && <span aria-hidden="true" className="absolute top-1 right-1 size-1.5 rounded-full bg-nx-accent motion-safe:animate-pulse" />}
    </button>
  )
}
