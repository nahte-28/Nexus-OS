import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'

/** One tab: a plain string is both its id and its label. */
export type TabItem<T extends string> = T | { id: T; label: ReactNode }

const idOf = <T extends string>(t: TabItem<T>): T => (typeof t === 'string' ? t : t.id)
const labelOf = <T extends string>(t: TabItem<T>): ReactNode => (typeof t === 'string' ? t : t.label)

/**
 * The tab bar every NEXUS app uses: a strip under the title bar (variant "bar") or a row inside
 * the content (variant "inline"). The active tab gets the copper trace. Arrow keys, Home and End
 * move between tabs (WAI-ARIA tabs pattern, automatic activation); only the active tab is in the
 * Tab order.
 */
export function Tabs<T extends string>({
  tabs,
  value,
  onChange,
  label,
  variant = 'bar',
  className = '',
}: {
  tabs: readonly TabItem<T>[]
  value: T
  onChange: (id: T) => void
  /** What the tabs switch between, for screen readers (e.g. the app's name). */
  label: string
  variant?: 'bar' | 'inline'
  className?: string
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  const ids = tabs.map(idOf)
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const i = ids.indexOf(value)
    const next =
      e.key === 'ArrowRight' ? (i + 1) % ids.length
      : e.key === 'ArrowLeft' ? (i - 1 + ids.length) % ids.length
      : e.key === 'Home' ? 0
      : e.key === 'End' ? ids.length - 1
      : -1
    if (next < 0) return
    e.preventDefault()
    onChange(ids[next])
    refs.current[next]?.focus()
  }
  const strip = variant === 'bar' ? 'shrink-0 overflow-x-auto border-b border-nx-border px-3 py-2' : 'flex-wrap'
  const box = useRef<HTMLDivElement>(null)
  // A bar wider than its window (Agenda on a phone) scrolls sideways: the edge with more tabs
  // behind it fades out, and the active tab is scrolled into view.
  const [more, setMore] = useState({ left: false, right: false })
  const measure = () => {
    const el = box.current
    if (!el || variant !== 'bar') return
    const left = el.scrollLeft > 1
    const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 1
    setMore((m) => (m.left === left && m.right === right ? m : { left, right }))
  }
  useEffect(() => {
    const el = box.current
    const tab = refs.current[ids.indexOf(value)]
    if (el && tab && variant === 'bar') {
      if (tab.offsetLeft < el.scrollLeft) el.scrollLeft = tab.offsetLeft - 12
      else if (tab.offsetLeft + tab.offsetWidth > el.scrollLeft + el.clientWidth) el.scrollLeft = tab.offsetLeft + tab.offsetWidth - el.clientWidth + 12
    }
    measure()
  }, [value]) // only when the active tab changes
  useEffect(() => {
    if (variant !== 'bar') return
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [variant]) // measure reads only refs
  const fade = 'transparent, black 1.5rem'
  const mask =
    more.left || more.right
      ? `linear-gradient(to right, ${more.left ? fade : 'black, black'}, ${more.right ? 'black calc(100% - 1.5rem), transparent' : 'black'})`
      : undefined
  return (
    <div
      ref={box}
      role="tablist"
      aria-label={label}
      onKeyDown={onKeyDown}
      onScroll={variant === 'bar' ? measure : undefined}
      style={mask ? { maskImage: mask, WebkitMaskImage: mask } : undefined}
      className={`flex gap-1 ${strip} ${className}`}
    >
      {tabs.map((t, i) => {
        const id = idOf(t)
        const on = id === value
        return (
          <button
            key={id}
            ref={(el) => {
              refs.current[i] = el
            }}
            type="button"
            role="tab"
            aria-selected={on}
            tabIndex={on ? 0 : -1}
            data-trace="bottom"
            data-on={on}
            onClick={() => onChange(id)}
            className={`shrink-0 rounded-md px-3 py-1 text-sm ${on ? 'bg-nx-surface-2 font-medium text-nx-text' : 'text-nx-muted hover:bg-nx-surface-2 hover:text-nx-text'}`}
          >
            {labelOf(t)}
          </button>
        )
      })}
    </div>
  )
}
