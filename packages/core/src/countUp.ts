/** How long a number on the dashboard counts up to its value (see web ui/CountUp.tsx). */
export const COUNT_UP_MS = 600

/**
 * The number to show `elapsed` ms into counting from `from` to `to`: eases out (fast start, calm
 * landing), stays a whole number when both ends are, and lands exactly on `to`.
 */
export function countUpValue(from: number, to: number, elapsed: number, duration = COUNT_UP_MS): number {
  if (duration <= 0 || elapsed >= duration || from === to) return to
  const t = Math.max(0, elapsed) / duration
  const eased = 1 - (1 - t) ** 3
  const value = from + (to - from) * eased
  return Number.isInteger(from) && Number.isInteger(to) ? Math.round(value) : value
}
