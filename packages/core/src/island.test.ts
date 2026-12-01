import { describe, expect, it } from 'vitest'
import { enqueueNotice, type IslandNotice } from './island'

const n = (tag: string, title = tag): IslandNotice => ({ tag, title, body: '' })

describe('enqueueNotice', () => {
  it('adds notices in order', () => {
    expect(enqueueNotice([n('a')], n('b')).map((x) => x.tag)).toEqual(['a', 'b'])
  })

  it('replaces a notice with the same tag by the newer one, at the end', () => {
    const q = enqueueNotice([n('a', 'oud'), n('b')], n('a', 'nieuw'))
    expect(q.map((x) => x.title)).toEqual(['b', 'nieuw'])
  })

  it('drops the oldest beyond the maximum', () => {
    const q = [n('a'), n('b'), n('c')].reduce<IslandNotice[]>((acc, x) => enqueueNotice(acc, x, 2), [])
    expect(q.map((x) => x.tag)).toEqual(['b', 'c'])
  })
})
