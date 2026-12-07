import { useSyncExternalStore } from 'react'
import { DEFAULT_FX, parseFx, type FxSettings } from '@nexus/core'
import { readStorage, writeStorage } from '../state/storage'

const KEY = 'nexus.fx'
const listeners = new Set<() => void>()

function load(): FxSettings {
  const raw = readStorage(KEY)
  if (!raw) return { ...DEFAULT_FX }
  try {
    return parseFx(JSON.parse(raw))
  } catch {
    return { ...DEFAULT_FX }
  }
}

let current = load()

/** Writes the choice on <html>; the CSS (index.css) reads `data-btn-fx` and `data-sw-fx`. */
export function applyFx(s: FxSettings = current): void {
  if (typeof document === 'undefined') return
  const root = document.documentElement
  if (s.button) root.dataset.btnFx = s.button
  else delete root.dataset.btnFx
  if (s.toggle) root.dataset.swFx = s.toggle
  else delete root.dataset.swFx
}

export const fxSettings = () => current

export function setFx(patch: Partial<FxSettings>): void {
  current = { ...current, ...patch }
  writeStorage(KEY, JSON.stringify(current))
  applyFx()
  listeners.forEach((l) => l())
}

export const useFx = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => current,
  )

const TARGET = '[data-fx], button.bg-nx-accent'

/** The effect that is active on [el]: its own, or the one chosen for all main buttons. */
const effectOf = (el: HTMLElement) => el.dataset.fx ?? (el.matches('button.bg-nx-accent') ? document.documentElement.dataset.btnFx : undefined)

const targetOf = (e: Event) => (e.target instanceof Element ? e.target.closest<HTMLElement>(TARGET) : null)

/**
 * The few effects CSS cannot do alone: where the cursor is (magnetic, spotlight), where you pressed
 * (ripple) and the text for the roll. One set of listeners on the page, only touching buttons that
 * have an effect. Returns the cleanup.
 */
export function startFx(): () => void {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return () => {}
  applyFx()
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)')
  let frame = 0
  let last: PointerEvent | null = null
  const move = () => {
    frame = 0
    const e = last
    const el = e ? targetOf(e) : null
    if (!e || !el) return
    const box = el.getBoundingClientRect()
    const fx = effectOf(el)
    if (fx === 'magnetic') {
      const dx = (e.clientX - (box.left + box.width / 2)) / box.width
      const dy = (e.clientY - (box.top + box.height / 2)) / box.height
      el.style.setProperty('--fx-x', `${Math.max(-1, Math.min(1, dx * 2)) * 5}px`)
      el.style.setProperty('--fx-y', `${Math.max(-1, Math.min(1, dy * 2)) * 4}px`)
    } else if (fx === 'spotlight') {
      el.style.setProperty('--fx-px', `${e.clientX - box.left}px`)
      el.style.setProperty('--fx-py', `${e.clientY - box.top}px`)
    }
  }
  const onMove = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse' || calm.matches) return
    const el = targetOf(e)
    if (!el) return
    const fx = effectOf(el)
    if (fx !== 'magnetic' && fx !== 'spotlight') return
    last = e
    if (!frame) frame = requestAnimationFrame(move)
  }
  const onOver = (e: PointerEvent) => {
    const el = targetOf(e)
    if (el && effectOf(el) === 'roll') el.dataset.label = (el.textContent ?? '').trim()
  }
  const onOut = (e: PointerEvent) => {
    const el = targetOf(e)
    if (el && effectOf(el) === 'magnetic') {
      el.style.removeProperty('--fx-x')
      el.style.removeProperty('--fx-y')
    }
  }
  const onDown = (e: PointerEvent) => {
    const el = targetOf(e)
    if (!el || effectOf(el) !== 'ripple' || calm.matches) return
    const box = el.getBoundingClientRect()
    el.style.setProperty('--fx-px', `${e.clientX - box.left}px`)
    el.style.setProperty('--fx-py', `${e.clientY - box.top}px`)
    el.style.setProperty('--fx-r', String(Math.ceil(Math.max(box.width, box.height) / 4)))
    el.removeAttribute('data-rip')
    void el.offsetWidth
    el.setAttribute('data-rip', '')
    window.setTimeout(() => el.removeAttribute('data-rip'), 560)
  }
  document.addEventListener('pointermove', onMove, { passive: true })
  document.addEventListener('pointerover', onOver, { passive: true })
  document.addEventListener('pointerout', onOut, { passive: true })
  document.addEventListener('pointerdown', onDown, { passive: true })
  return () => {
    document.removeEventListener('pointermove', onMove)
    document.removeEventListener('pointerover', onOver)
    document.removeEventListener('pointerout', onOut)
    document.removeEventListener('pointerdown', onDown)
    if (frame) cancelAnimationFrame(frame)
  }
}
