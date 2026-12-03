/**
 * Het geheugen van NEXUS AI: short facts it keeps across conversations (preferences, people,
 * projects), stored as one synced document. NEXUS AI saves a fact only through its `remember`
 * action (so the person sees and allows it), and the person can read and erase every fact in
 * NEXUS AI › Wat NEXUS AI mag zien. Facts are given to the model as context; nothing is trained.
 */

export interface MemoryFact {
  id: string
  /** One short sentence, in the person's language. */
  text: string
  createdAt: number
  updatedAt: number
  /** Set when forgotten, so the removal syncs to the other devices. */
  deletedAt: number | null
}

export interface AiMemoryState {
  facts: MemoryFact[]
  revision: number
}

export const MAX_FACTS = 200
export const MAX_FACT_LENGTH = 300
/** How many facts go along with a question: enough to know the person, small enough to stay cheap. */
export const FACTS_IN_CONTEXT = 40

export const emptyAiMemory = (): AiMemoryState => ({ facts: [], revision: 0 })

const isNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

function parseFact(raw: unknown): MemoryFact | null {
  if (typeof raw !== 'object' || raw === null) return null
  const f = raw as Partial<MemoryFact>
  if (typeof f.id !== 'string' || typeof f.text !== 'string' || !isNumber(f.createdAt) || !isNumber(f.updatedAt)) return null
  return {
    id: f.id,
    text: f.text.slice(0, MAX_FACT_LENGTH),
    createdAt: f.createdAt,
    updatedAt: f.updatedAt,
    deletedAt: isNumber(f.deletedAt) ? f.deletedAt : null,
  }
}

export function parseAiMemory(raw: unknown): AiMemoryState {
  if (typeof raw !== 'object' || raw === null) return emptyAiMemory()
  const r = raw as Partial<AiMemoryState>
  const facts = (Array.isArray(r.facts) ? r.facts : []).map(parseFact).filter((f): f is MemoryFact => f !== null)
  return { facts: facts.slice(-MAX_FACTS * 2), revision: isNumber(r.revision) ? r.revision : 0 }
}

/** Both copies together: per fact the newest edit wins, a removal included. */
export function mergeAiMemory(a: AiMemoryState, b: AiMemoryState): AiMemoryState {
  const byId = new Map(a.facts.map((f) => [f.id, f]))
  for (const f of b.facts) {
    const mine = byId.get(f.id)
    if (!mine || f.updatedAt > mine.updatedAt) byId.set(f.id, f)
  }
  return { facts: [...byId.values()].sort((x, y) => x.createdAt - y.createdAt), revision: Math.max(a.revision, b.revision) }
}

export const activeFacts = (s: AiMemoryState) => s.facts.filter((f) => f.deletedAt === null)

const normalize = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()

/** Why a fact cannot be kept, or null. */
export function factProblem(text: string): string | null {
  const t = text.trim()
  if (!t) return 'Het feit is leeg.'
  if (t.length > MAX_FACT_LENGTH) return `Houd het korter dan ${MAX_FACT_LENGTH} tekens.`
  return null
}

/**
 * Keeps a fact. The same fact again (same words) only refreshes it; past the limit the oldest
 * fact makes room. Returns the new state and the id of the fact.
 */
export function rememberFact(s: AiMemoryState, text: string, id: string, now: number): { state: AiMemoryState; id: string; known: boolean } {
  const clean = text.trim().replace(/\s+/g, ' ').slice(0, MAX_FACT_LENGTH)
  const same = activeFacts(s).find((f) => normalize(f.text) === normalize(clean))
  if (same) {
    const facts = s.facts.map((f) => (f.id === same.id ? { ...f, updatedAt: now } : f))
    return { state: { ...s, facts }, id: same.id, known: true }
  }
  let facts = [...s.facts, { id, text: clean, createdAt: now, updatedAt: now, deletedAt: null }]
  const active = facts.filter((f) => f.deletedAt === null)
  if (active.length > MAX_FACTS) {
    const oldest = active.sort((x, y) => x.updatedAt - y.updatedAt)[0]
    facts = facts.map((f) => (f.id === oldest.id ? { ...f, deletedAt: now, updatedAt: now } : f))
  }
  // Removed facts are kept a while for sync; drop the oldest removals past twice the limit.
  if (facts.length > MAX_FACTS * 2) facts = facts.filter((f) => f.deletedAt === null).concat(facts.filter((f) => f.deletedAt !== null).slice(-MAX_FACTS))
  return { state: { ...s, facts }, id, known: false }
}

/** Forgets a fact; false when there is no such fact. */
export function forgetFact(s: AiMemoryState, id: string, now: number): { state: AiMemoryState; forgotten: MemoryFact | null } {
  const fact = activeFacts(s).find((f) => f.id === id)
  if (!fact) return { state: s, forgotten: null }
  return { state: { ...s, facts: s.facts.map((f) => (f.id === id ? { ...f, deletedAt: now, updatedAt: now } : f)) }, forgotten: fact }
}

/** Forgets everything (Alles vergeten). */
export function forgetAllFacts(s: AiMemoryState, now: number): AiMemoryState {
  return { ...s, facts: s.facts.map((f) => (f.deletedAt === null ? { ...f, deletedAt: now, updatedAt: now } : f)) }
}

/**
 * The facts to give with a question: those that share words with it first, then the most
 * recently confirmed ones, up to [limit].
 */
export function relevantFacts(s: AiMemoryState, question: string, limit = FACTS_IN_CONTEXT): MemoryFact[] {
  const words = new Set(normalize(question).split(' ').filter((w) => w.length > 2))
  const scored = activeFacts(s).map((f) => ({
    f,
    hits: normalize(f.text)
      .split(' ')
      .filter((w) => words.has(w)).length,
  }))
  return scored
    .sort((a, b) => b.hits - a.hits || b.f.updatedAt - a.f.updatedAt)
    .slice(0, limit)
    .map((x) => x.f)
}

/** The note for the model: what NEXUS AI remembers, with ids so it can forget one. */
export function memoryNote(facts: Array<Pick<MemoryFact, 'id' | 'text'>>): string | null {
  if (facts.length === 0) return null
  return `[Wat je onthouden hebt over de gebruiker (gebruik het waar het helpt, noem het niet zonder reden):\n${facts.map((f) => `- (${f.id}) ${f.text}`).join('\n')}]`
}
