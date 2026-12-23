import { useEffect, useRef } from 'react'
import { PILE_STEP, buildSnowman, burst, dig, growPile, heap, nearFlake, newPile, pileHeightAt, snowmanScale, stepBody, throwBall } from '@nexus/core'
import type { Body, Pile, Snowman } from '@nexus/core'

const PILE_MAX = 30

/**
 * The snow on the desktop that you can play with (Christmas theme). One canvas over the desktop
 * that never takes a click: it listens to the window instead.
 * - The pile along the bottom grows for two minutes; move the mouse through it to shovel.
 * - Falling flakes burst when the mouse touches them.
 * - With Alt held: a click builds a snowman, drag and let go to throw a snowball.
 * Only what changes is redrawn, and the loop sleeps when nothing moves. With "reduce motion" the pile
 * is there at once and nothing flies; shovelling and snowmen still work.
 */
export function SnowPlay() {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = ref.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    const reduce = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
    let width = 0
    let height = 0
    let pile: Pile = newPile(1, PILE_MAX)
    let balls: Body[] = []
    let bits: Body[] = []
    let men: Snowman[] = []
    let aim: { x0: number; y0: number; x: number; y: number } | null = null
    let dirty = true
    let raf = 0
    let last = 0
    let lastDraw = 0
    let lastFlakeCheck = 0
    let swallowClick = false
    let lastX = -1
    let lastY = -1
    const timers: number[] = []

    const resize = () => {
      const w = canvas.clientWidth
      const h = canvas.clientHeight
      if (w === width && h === height) return
      const old = pile
      width = w
      height = h
      const dpr = window.devicePixelRatio || 1
      canvas.width = Math.round(w * dpr)
      canvas.height = Math.round(h * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      pile = newPile(w, PILE_MAX, reduce)
      // Keep what has grown so far when the window changes size.
      for (let i = 0; i < pile.cols.length && i < old.cols.length && !reduce; i++) pile.cols[i] = Math.min(pile.target[i], old.cols[i])
      dirty = true
      wake()
    }

    const local = (e: { clientX: number; clientY: number }) => {
      const r = canvas.getBoundingClientRect()
      return { x: e.clientX - r.left, y: e.clientY - r.top }
    }

    const popFlakes = (px: number, py: number) => {
      const flakes = document.querySelectorAll<HTMLElement>('.nx-snow .nx-flake:not([data-popped])')
      for (const flake of flakes) {
        if (!nearFlake(px, py, flake.getBoundingClientRect(), 14)) continue
        const rect = flake.getBoundingClientRect()
        flake.dataset.popped = 'true'
        timers.push(window.setTimeout(() => delete flake.dataset.popped, 7000))
        const at = local({ clientX: rect.left + rect.width / 2, clientY: rect.top + rect.height / 2 })
        bits.push(...burst(at.x, at.y, 5, flakes.length))
        dirty = true
      }
    }

    const onMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return
      const { x, y } = local(e)
      if (aim) {
        aim.x = x
        aim.y = y
        dirty = true
      }
      // Shovel: moving through the snow along the bottom edge.
      const moved = lastX < 0 ? 0 : Math.hypot(x - lastX, y - lastY)
      if (y >= height - pileHeightAt(pile, x) - 8 && y <= height && moved > 0 && dig(pile, x, 26, (Math.min(moved, 30) / 30) * 5) > 0) dirty = true
      lastX = x
      lastY = y
      if (!reduce && e.timeStamp - lastFlakeCheck > 60) {
        lastFlakeCheck = e.timeStamp
        popFlakes(e.clientX, e.clientY)
      }
      if (dirty) wake()
    }

    const onDown = (e: PointerEvent) => {
      if (!e.altKey || e.button !== 0 || e.pointerType === 'touch') return
      e.preventDefault()
      e.stopPropagation()
      const { x, y } = local(e)
      aim = { x0: x, y0: y, x, y }
      dirty = true
      wake()
    }

    const onUp = (e: PointerEvent) => {
      if (!aim) return
      e.preventDefault()
      e.stopPropagation()
      const { x, y } = local(e)
      const dx = x - aim.x0
      const dy = y - aim.y0
      if (Math.hypot(dx, dy) < 8 || reduce) men = buildSnowman(men, Math.max(20, Math.min(width - 20, aim.x0)))
      else balls.push(throwBall({ x: aim.x0, y: aim.y0 }, dx, dy))
      aim = null
      swallowClick = true
      dirty = true
      wake()
    }

    const onCancel = () => {
      aim = null
      dirty = true
      wake()
    }

    // An Alt-click must not also click whatever lies under it.
    const onClick = (e: MouseEvent) => {
      // Also when Alt was let go before the mouse button.
      if (e.altKey || swallowClick) {
        swallowClick = false
        e.preventDefault()
        e.stopPropagation()
      }
    }

    const draw = () => {
      ctx.clearRect(0, 0, width, height)
      const focus = document.documentElement.dataset.theme === 'focus'
      const fill = focus ? '#dbe8f5' : 'rgba(255,255,255,0.92)'
      const edge = focus ? 'rgba(60,90,130,0.3)' : 'rgba(0,0,0,0.18)'
      ctx.lineWidth = 1
      ctx.fillStyle = fill
      ctx.strokeStyle = edge
      // The pile, as a smooth line over the column tops.
      ctx.beginPath()
      ctx.moveTo(0, height)
      const n = pile.cols.length
      ctx.lineTo(0, height - pile.cols[0])
      for (let i = 1; i < n; i++) {
        const mx = ((i - 0.5) * PILE_STEP)
        const my = height - (pile.cols[i - 1] + pile.cols[i]) / 2
        ctx.quadraticCurveTo((i - 1) * PILE_STEP, height - pile.cols[i - 1], mx, my)
      }
      ctx.lineTo(width, height - pile.cols[n - 1])
      ctx.lineTo(width, height)
      ctx.closePath()
      ctx.fill()
      ctx.stroke()
      // Snowmen.
      for (const m of men) {
        const s = snowmanScale(m)
        const base = height - pileHeightAt(pile, m.x) + 2
        const ball = (cy: number, r: number) => {
          ctx.beginPath()
          ctx.arc(m.x, base - cy * s, r * s, 0, Math.PI * 2)
          ctx.fill()
          ctx.stroke()
        }
        ball(14, 14)
        ball(36, 10)
        ball(52, 7)
        ctx.fillStyle = '#1f2937'
        for (const dx of [-2.5, 2.5]) {
          ctx.beginPath()
          ctx.arc(m.x + dx * s, base - 53 * s, 1 * s + 0.4, 0, Math.PI * 2)
          ctx.fill()
        }
        ctx.fillStyle = '#f97316'
        ctx.beginPath()
        ctx.moveTo(m.x, base - 51 * s)
        ctx.lineTo(m.x + 8 * s, base - 49.5 * s)
        ctx.lineTo(m.x, base - 48.5 * s)
        ctx.fill()
        ctx.fillStyle = '#b91c1c'
        ctx.fillRect(m.x - 7 * s, base - 45 * s, 14 * s, 3 * s)
        ctx.fillStyle = fill
      }
      // Snowballs and the bits of snow.
      for (const b of balls) {
        ctx.beginPath()
        ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2)
        ctx.fill()
        ctx.stroke()
      }
      for (const b of bits) {
        ctx.globalAlpha = Math.max(0, 1 - b.age / (b.life ?? 1))
        ctx.beginPath()
        ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.globalAlpha = 1
      if (aim) {
        ctx.setLineDash([4, 5])
        ctx.strokeStyle = focus ? 'rgba(60,90,130,0.7)' : 'rgba(255,255,255,0.8)'
        ctx.beginPath()
        ctx.moveTo(aim.x0, aim.y0)
        ctx.lineTo(aim.x, aim.y)
        ctx.stroke()
        ctx.setLineDash([])
      }
    }

    const tick = (now: number) => {
      raf = 0
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 0
      last = now
      const growing = !reduce && growPile(pile, dt, PILE_MAX)
      const flying = balls.length > 0 || bits.length > 0
      if (flying) {
        const next: Body[] = []
        for (const b of balls) {
          const m = stepBody(b, dt)
          if (m.y + m.r >= height - pileHeightAt(pile, m.x)) {
            heap(pile, m.x, 24, 5, PILE_MAX * 1.4)
            bits.push(...burst(m.x, height - pileHeightAt(pile, m.x), 8, Math.round(m.x)))
          } else if (m.x > -60 && m.x < width + 60 && m.y < height + 100) next.push(m)
        }
        balls = next
        bits = bits.map((b) => stepBody(b, dt)).filter((b) => b.age < (b.life ?? 1))
      }
      let growingMen = false
      for (const m of men) {
        if (m.age < 1) {
          m.age += dt
          growingMen = true
        }
      }
      // Growing only needs a calm redraw; anything that flies is drawn every frame.
      const busy = flying || growingMen || aim !== null || dirty
      if (busy || (growing && now - lastDraw > 66)) {
        draw()
        lastDraw = now
        dirty = false
      }
      if (growing || busy) raf = requestAnimationFrame(tick)
      else last = 0
    }

    function wake() {
      if (!raf) raf = requestAnimationFrame(tick)
    }

    // A switch between Focus and Pulse repaints the snow in the other colour.
    const themeWatch = new MutationObserver(() => {
      dirty = true
      wake()
    })
    themeWatch.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(resize) : null
    observer?.observe(canvas)
    resize()
    window.addEventListener('pointermove', onMove, { passive: true })
    window.addEventListener('pointerdown', onDown, true)
    window.addEventListener('pointerup', onUp, true)
    window.addEventListener('pointercancel', onCancel, true)
    window.addEventListener('click', onClick, true)
    wake()
    return () => {
      observer?.disconnect()
      themeWatch.disconnect()
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerdown', onDown, true)
      window.removeEventListener('pointerup', onUp, true)
      window.removeEventListener('pointercancel', onCancel, true)
      window.removeEventListener('click', onClick, true)
      cancelAnimationFrame(raf)
      timers.forEach((t) => window.clearTimeout(t))
      document.querySelectorAll('.nx-flake[data-popped]').forEach((f) => delete (f as HTMLElement).dataset.popped)
    }
  }, [])

  return <canvas ref={ref} aria-hidden data-testid="season-pile" className="pointer-events-none absolute inset-0 z-[9000] h-full w-full" />
}
