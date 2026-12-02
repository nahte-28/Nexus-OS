import { describe, expect, it } from 'vitest'
import { matchApps, openProblem, parseVolume, pickApp, pickWindow, type PcApp } from './pc'

const apps: PcApp[] = [
  { name: 'Spotify', id: 'a' },
  { name: 'Microsoft Word', id: 'b' },
  { name: 'Word Online', id: 'c' },
  { name: 'Visual Studio Code', id: 'd' },
  { name: 'Visual Studio 2026', id: 'e' },
  { name: 'Rekenmachine', id: 'f' },
  { name: 'Spotify', id: 'g' },
]

describe('programs by name', () => {
  it('ranks an exact name, then the start, then a word', () => {
    expect(matchApps(apps, 'spotify').map((a) => a.id)).toEqual(['a', 'g'])
    expect(matchApps(apps, 'word').map((a) => a.id)).toEqual(['c', 'b'])
    expect(matchApps(apps, 'code').map((a) => a.id)).toEqual(['d'])
    expect(matchApps(apps, 'photoshop')).toEqual([])
  })

  it('starts one program, treats two shortcuts with the same name as one, and asks when unclear', () => {
    expect(pickApp(apps, 'Spotify')).toEqual({ app: apps[0] })
    expect(pickApp(apps, 'rekenmach')).toEqual({ app: apps[5] })
    expect(pickApp(apps, 'visual studio')).toEqual({ options: [apps[4], apps[3]] })
    expect(pickApp(apps, 'photoshop')).toEqual({ options: [] })
  })

  it('ignores accents and punctuation', () => {
    expect(pickApp([{ name: 'Paint 3D', id: 'p' }], 'paint-3d')).toEqual({ app: { name: 'Paint 3D', id: 'p' } })
    expect(matchApps([{ name: 'Café Ölmüller', id: 'x' }], 'cafe olm')).toHaveLength(1)
  })
})

describe('windows by title', () => {
  const windows = [
    { id: '1', title: 'Verslag.docx - Word' },
    { id: '2', title: 'NEXUS OS' },
    { id: '3', title: 'YouTube - Google Chrome' },
    { id: '4', title: 'Gmail - Google Chrome' },
  ]
  it('finds one window or asks between several', () => {
    expect(pickWindow(windows, 'verslag')).toEqual({ window: windows[0] })
    expect(pickWindow(windows, 'chrome')).toEqual({ options: [windows[2], windows[3]] })
    expect(pickWindow(windows, 'teams')).toEqual({ options: [] })
  })
})

describe('what NEXUS AI may open', () => {
  it('opens documents and folders but never files that run code', () => {
    expect(openProblem('C:\\Users\\ethan\\Documents\\Verslag.docx')).toBeNull()
    expect(openProblem('/home/ethan/Downloads')).toBeNull()
    expect(openProblem('C:\\Users\\ethan\\Downloads\\setup.EXE')).toMatch(/\.exe/)
    expect(openProblem('/home/ethan/run.sh')).toMatch(/\.sh/)
    expect(openProblem('C:\\Users\\ethan\\Desktop\\Spotify.lnk')).toMatch(/pc_open_app/)
    expect(openProblem('')).toMatch(/pad/)
  })
})

describe('volume', () => {
  it('rounds a percentage and checks the input', () => {
    expect(parseVolume({ percent: 42.6 })).toEqual({ percent: 43 })
    expect(parseVolume({ muted: true })).toEqual({ muted: true })
    expect(parseVolume({})).toEqual({})
    expect(parseVolume({ percent: 120 })).toMatch(/0 en 100/)
    expect(parseVolume({ muted: 'ja' })).toMatch(/true of false/)
  })
})
