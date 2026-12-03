import { afterEach, describe, expect, it, vi } from 'vitest'
import { listenForThemeClicks, revealTheme } from './reveal'

const vt = document as unknown as { startViewTransition?: unknown }

function fakeTransition() {
  const animate = vi.fn()
  document.documentElement.animate = animate as never
  const start = vi.fn((update: () => void) => {
    update()
    return { ready: Promise.resolve(), finished: Promise.resolve() }
  })
  vt.startViewTransition = start
  return { start, animate }
}

function motion(reduce: boolean) {
  window.matchMedia = ((q: string) => ({ matches: reduce && q.includes('reduce'), media: q })) as never
}

describe('revealTheme', () => {
  afterEach(() => {
    delete vt.startViewTransition
  })

  it('grows the new theme as a circle from the last click', async () => {
    motion(false)
    const { start, animate } = fakeTransition()
    listenForThemeClicks()
    window.dispatchEvent(new PointerEvent('pointerdown', { clientX: 10, clientY: 20 }))
    const apply = vi.fn()
    expect(revealTheme(apply)).toBe(true)
    expect(start).toHaveBeenCalledOnce()
    expect(apply).toHaveBeenCalledOnce()
    await Promise.resolve()
    await Promise.resolve()
    const [frames, options] = animate.mock.calls[0]
    expect(frames.clipPath[0]).toBe('circle(0px at 10px 20px)')
    expect(options).toMatchObject({ pseudoElement: '::view-transition-new(root)' })
  })

  it('starts in the middle when the switch did not come from a click', async () => {
    motion(false)
    const { animate } = fakeTransition()
    revealTheme(() => {}, Date.now() + 60_000)
    await Promise.resolve()
    await Promise.resolve()
    expect(animate.mock.calls[0][0].clipPath[0]).toBe(`circle(0px at ${window.innerWidth / 2}px ${window.innerHeight / 2}px)`)
  })

  it('switches at once with less motion or without View Transitions', () => {
    motion(true)
    const { start } = fakeTransition()
    const apply = vi.fn()
    expect(revealTheme(apply)).toBe(false)
    expect(start).not.toHaveBeenCalled()
    expect(apply).toHaveBeenCalledOnce()

    motion(false)
    delete vt.startViewTransition
    const later = vi.fn()
    expect(revealTheme(later)).toBe(false)
    expect(later).toHaveBeenCalledOnce()
  })
})
