import { describe, expect, it } from 'vitest'
import { addVisit, newMatch, parseDarts, undoVisit, type DartsMatch } from './darts'
import { dartValue, highFinishes, judgeProof, liveLoose, mergeLoose, newLooseFinish, parsePhotoReading, photoVisit, readLooseFinish, setLooseFinish, validFinish, withoutProof, withProof } from './dartsPhoto'

const ok = (m: DartsMatch | { error: string }): DartsMatch => {
  if ('error' in m) throw new Error(m.error)
  return m
}

/** Ethan finishes 121 in a 301 leg, Remo is on 241. */
function finished121(): DartsMatch {
  let m = ok(newMatch('p', ['Ethan', 'Remo'], { mode: 301, legsToWin: 2, doubleOut: true }, 0))
  m = ok(addVisit(m, 180, 1))
  m = ok(addVisit(m, 60, 1))
  return ok(addVisit(m, 121, 2, 3))
}

describe('checkout proof', () => {
  it('knows the high finishes, not those of the bot', () => {
    const m = finished121()
    expect(highFinishes(m)).toEqual([{ leg: 0, side: 0, finish: 121, darts: 3 }])
    expect(highFinishes({ ...m, bot: { side: 0, level: 'pro' } })).toEqual([])
  })

  it('reads the answer of NEXUS AI and judges it', () => {
    expect(dartValue('T20')).toBe(60)
    expect(dartValue('D14')).toBe(28)
    expect(dartValue('Bull')).toBe(50)
    expect(dartValue('T25')).toBeNull()
    const reading = parsePhotoReading('Hier: {"darts": ["t20", "S11", "d25"], "note": "Duidelijk"}')
    expect(reading).toEqual({ darts: ['T20', '11', 'Bull'], note: 'Duidelijk' })
    expect(judgeProof(reading!, 121, 3)).toBe('ok')
    expect(judgeProof({ darts: ['T20', 'T11', 'D14'], note: '' }, 121, 3)).toBe('ok')
    expect(judgeProof({ darts: ['T20', 'T20', '1'], note: '' }, 121, 3)).toBe('nok') // ends on a single
    expect(judgeProof({ darts: ['T20', 'T20', 'D1'], note: '' }, 121, 3)).toBe('nok') // 122
    expect(judgeProof({ darts: ['T20', 'T11', 'D14'], note: '' }, 121, 2)).toBe('nok') // three darts, two noted
    expect(judgeProof({ darts: [], note: 'Geen pijlen te zien' }, 121, 3)).toBe('unclear')
  })

  it('counts the visit on a photo', () => {
    expect(photoVisit({ darts: ['T20', '5', 'T20'], note: '' })).toEqual({ total: 125, darts: 3 })
    expect(photoVisit({ darts: ['T20', 'D20', 'Mis'], note: '' })).toEqual({ total: 100, darts: 2 })
    expect(photoVisit({ darts: [], note: '' })).toEqual({ total: 0, darts: 1 })
  })

  it('keeps the proof with the match, through a sync, and drops it on undo', () => {
    let m = withProof(finished121(), { leg: 0, at: 5, verdict: 'ok', darts: ['T20', 'T11', 'D14'] }, 5)
    const synced = parseDarts({ matches: [m] }).matches[0]
    expect(synced.proofs).toEqual([{ leg: 0, at: 5, verdict: 'ok', darts: ['T20', 'T11', 'D14'] }])
    expect(parseDarts({ matches: [{ ...m, proofs: [{ leg: 9, at: 1, verdict: 'ok' }] }] }).matches[0].proofs).toBeUndefined()
    expect(withoutProof(m, 0, 6).proofs).toBeUndefined()
    m = undoVisit(m, 7)
    expect(m.proofs).toBeUndefined()
  })
})

describe('loose finishes', () => {
  const reading = { darts: ['T20', 'T20', 'D10'], note: '' }

  it('takes the total of the darts as finish and judges it', () => {
    const f = readLooseFinish(newLooseFinish('a', 1), reading, true, 2)
    expect(f).toEqual({ id: 'a', at: 1, updatedAt: 2, deletedAt: null, finish: 140, verdict: 'ok', darts: ['T20', 'T20', 'D10'] })
    expect(readLooseFinish(newLooseFinish('b', 1), { darts: ['T20', 'T20', '20'], note: '' }, true, 2).verdict).toBe('nok')
    expect(readLooseFinish(newLooseFinish('c', 1), { darts: [], note: 'Wazig' }, true, 2)).toMatchObject({ finish: null, verdict: 'unclear', note: 'Wazig' })
  })

  it('checks the darts against a finish the person typed', () => {
    const typed = setLooseFinish(newLooseFinish('a', 1), 121, true, 2)
    expect(typed).toMatchObject({ finish: 121, verdict: null })
    expect(readLooseFinish(typed, reading, true, 3)).toMatchObject({ finish: 121, verdict: 'nok' })
    const read = readLooseFinish(newLooseFinish('b', 1), reading, true, 2)
    expect(setLooseFinish(read, 120, true, 3).verdict).toBe('nok')
    expect(setLooseFinish(read, 140, true, 4).verdict).toBe('ok')
    expect(setLooseFinish(read, 999, true, 5)).toMatchObject({ finish: null, verdict: 'unclear' })
    expect(validFinish(170)).toBe(true)
    expect(validFinish(171)).toBe(false)
  })

  it('syncs: parses, merges by updatedAt and keeps deletions', () => {
    const a = readLooseFinish(newLooseFinish('a', 1), reading, true, 2)
    const state = parseDarts({ loose: [a, { id: 'b', at: 5, finish: 'x', darts: ['T99', 'D16'], verdict: 'maybe' }, { at: 3 }] })
    expect(state.loose).toEqual([a, { id: 'b', at: 5, updatedAt: 5, deletedAt: null, finish: null, verdict: null, darts: ['D16'] }])
    const gone = { ...a, deletedAt: 9, updatedAt: 9 }
    expect(mergeLoose([a], [gone])).toEqual([gone])
    expect(mergeLoose([gone], [a])).toEqual([gone])
    expect(liveLoose(mergeLoose([gone], state.loose)).map((f) => f.id)).toEqual(['b'])
    expect(parseDarts({}).loose).toEqual([])
  })
})
