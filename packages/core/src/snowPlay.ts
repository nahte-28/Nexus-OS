/**
 * Playing in the snow (Christmas theme): a pile along the bottom edge that grows, can be shovelled
 * away with the cursor, snowballs that fly and burst, and little snowmen. Pure logic, no DOM: the
 * canvas in the web app only draws what this computes.
 */

/** Pixels of snow per column across the width. */
export const PILE_STEP = 8
/** Seconds for the pile to grow to its full height. */
export const PILE_GROW_SECONDS = 120
/** Seconds a shovelled spot needs to fill up again. */
export const PILE_REFILL_SECONDS = 90

export interface Pile {
  /** Current height of each column, px. */
  cols: number[]
  /** Height each column grows back to, px. */
  target: number[]
}

/** A pile for a width, empty at first (or full, for "reduce motion"). */
export function newPile(width: number, max: number, full = false): Pile {
  const count = Math.max(2, Math.ceil(width / PILE_STEP) + 1)
  const target = Array.from({ length: count }, (_, i) => Math.round(max * (0.72 + 0.28 * Math.sin(i * 0.31) * Math.sin(i * 0.11 + 1)) * 10) / 10)
  return { cols: full ? [...target] : target.map(() => 0), target }
}

/** Grows every column towards its target. Returns true while something is still changing. */
export function growPile(pile: Pile, seconds: number, max: number): boolean {
  let changing = false
  const rate = max / PILE_GROW_SECONDS
  const refill = max / PILE_REFILL_SECONDS
  for (let i = 0; i < pile.cols.length; i++) {
    if (pile.cols[i] < pile.target[i]) {
      pile.cols[i] = Math.min(pile.target[i], pile.cols[i] + (pile.cols[i] === 0 ? rate : refill) * seconds)
      changing = true
    }
  }
  return changing
}

/** Height of the pile at an x position (linear between columns). */
export function pileHeightAt(pile: Pile, x: number): number {
  const f = Math.max(0, x) / PILE_STEP
  const i = Math.min(pile.cols.length - 2, Math.floor(f))
  const t = Math.min(1, f - i)
  return pile.cols[i] * (1 - t) + pile.cols[i + 1] * t
}

/** Shovels away snow around x. Returns how much (in px of column height) was removed. */
export function dig(pile: Pile, x: number, radius: number, depth: number): number {
  let removed = 0
  for (let i = 0; i < pile.cols.length; i++) {
    const d = Math.abs(i * PILE_STEP - x)
    if (d > radius) continue
    const cut = Math.min(pile.cols[i], depth * (1 - d / radius))
    pile.cols[i] -= cut
    removed += cut
  }
  return removed
}

/** Adds snow around x (a snowball that lands), never above `cap`. */
export function heap(pile: Pile, x: number, radius: number, amount: number, cap: number): void {
  for (let i = 0; i < pile.cols.length; i++) {
    const d = Math.abs(i * PILE_STEP - x)
    if (d > radius) continue
    pile.cols[i] = Math.min(cap, pile.cols[i] + amount * (1 - d / radius))
  }
}

export interface Body {
  x: number
  y: number
  vx: number
  vy: number
  /** Radius, px. */
  r: number
  /** Seconds it has existed. */
  age: number
  /** Seconds it may live (bursts); omitted for a snowball. */
  life?: number
}

export const GRAVITY = 1500
const MAX_SPEED = 1700

/** A snowball thrown from `from` along the drag vector (release minus press). */
export function throwBall(from: { x: number; y: number }, dx: number, dy: number): Body {
  const k = 7
  let vx = dx * k
  let vy = dy * k
  const speed = Math.hypot(vx, vy)
  if (speed > MAX_SPEED) {
    vx = (vx / speed) * MAX_SPEED
    vy = (vy / speed) * MAX_SPEED
  }
  return { x: from.x, y: from.y, vx, vy, r: 9, age: 0 }
}

/** Moves a body one step. */
export function stepBody(b: Body, seconds: number): Body {
  const vy = b.vy + GRAVITY * seconds
  return { ...b, x: b.x + b.vx * seconds, y: b.y + vy * seconds, vy, age: b.age + seconds }
}

/** The little bits of snow that fly up when a ball lands or a flake is caught. */
export function burst(x: number, y: number, count: number, seed = 1): Body[] {
  return Array.from({ length: count }, (_, i) => {
    const angle = -Math.PI * (0.1 + 0.8 * (((i * 37 + seed * 11) % 17) / 16))
    const speed = 120 + ((i * 53 + seed * 7) % 23) * 9
    return { x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, r: 2 + (i % 3), age: 0, life: 0.5 + ((i * 29) % 7) / 20 }
  })
}

export interface Snowman {
  x: number
  /** Seconds since it was built (it grows in over the first second). */
  age: number
}

export const MAX_SNOWMEN = 5

/** Builds a snowman at x; the oldest one melts away when there are too many. */
export function buildSnowman(list: Snowman[], x: number): Snowman[] {
  return [...list, { x, age: 0 }].slice(-MAX_SNOWMEN)
}

/** How far a snowman has grown, 0 to 1 (eased). */
export function snowmanScale(s: Snowman): number {
  const t = Math.min(1, s.age / 0.9)
  return 1 - (1 - t) * (1 - t)
}

/** Whether the pointer is near a flake (for catching flakes), distances in px. */
export function nearFlake(px: number, py: number, rect: { left: number; top: number; width: number; height: number }, reach = 16): boolean {
  const cx = rect.left + rect.width / 2
  const cy = rect.top + rect.height / 2
  return Math.hypot(px - cx, py - cy) <= reach + Math.max(rect.width, rect.height) / 2
}
