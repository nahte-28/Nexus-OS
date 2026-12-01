/** A notification shown for a moment in the taskbar island (web shell/island.ts). */
export interface IslandNotice {
  title: string
  body: string
  /** Same tag as the system notification: a newer notice with it replaces the older one. */
  tag: string
}

/** How long one notice stays open in the island. */
export const ISLAND_MS = 6000
/** Notices waiting beyond this many are dropped (oldest first): the island is not an inbox. */
export const ISLAND_MAX = 3

/** The queue after a new notice arrives: replaces one with the same tag, keeps at most `max`. */
export function enqueueNotice(queue: readonly IslandNotice[], notice: IslandNotice, max = ISLAND_MAX): IslandNotice[] {
  const rest = queue.filter((n) => n.tag !== notice.tag)
  return [...rest, notice].slice(-max)
}
