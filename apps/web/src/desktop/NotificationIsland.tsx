import { isFeatureOn } from '../features/store'
import { openFromRef } from '../integration/notificationLinks'
import { BellIcon } from '../apps/icons'
import { dismissNotice, holdNotice, useIsland } from '../shell/island'

/**
 * The pill in the taskbar that unfolds when a notification arrives: title and text for a few
 * seconds, then it folds back. Clicking it opens what the notification is about, when NEXUS knows.
 */
export function NotificationIsland({ onOpenNotifications }: { onOpenNotifications: () => void }) {
  const notice = useIsland()
  return (
    <div role="status" aria-live="polite" className="flex min-w-0 shrink justify-end">
      {notice && (
        <div
          key={`${notice.tag}:${notice.title}:${notice.body}`}
          className="nx-island flex h-9 max-w-[min(26rem,40cqw)] min-w-0 items-center gap-1 rounded-full border bg-nx-surface-2 pr-1 pl-1"
          onPointerEnter={() => holdNotice(true)}
          onPointerLeave={() => holdNotice(false)}
          onFocus={() => holdNotice(true)}
          onBlur={() => holdNotice(false)}
        >
          <button
            type="button"
            onClick={() => {
              if (!openFromRef(notice.tag, () => isFeatureOn('integration'))) onOpenNotifications()
              dismissNotice()
            }}
            className="flex min-w-0 flex-1 items-center gap-2 rounded-full py-1 pr-2 text-left"
          >
            <span aria-hidden className="grid size-7 shrink-0 place-items-center rounded-full bg-nx-accent text-nx-accent-text">
              <BellIcon className="size-4" />
            </span>
            <span className="min-w-0 truncate text-[13px]">
              <span className="font-semibold text-nx-text">{notice.title}</span>
              {notice.body && <span className="text-nx-muted"> · {notice.body}</span>}
            </span>
          </button>
          <button
            type="button"
            aria-label="Melding sluiten"
            onClick={dismissNotice}
            className="grid size-7 shrink-0 place-items-center rounded-full text-nx-muted hover:bg-nx-surface hover:text-nx-text"
          >
            <svg aria-hidden viewBox="0 0 24 24" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <path d="M7 7l10 10M17 7 7 17" />
            </svg>
          </button>
        </div>
      )}
    </div>
  )
}
