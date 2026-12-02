import { describe, expect, it, vi } from 'vitest'
import { fullAiContext } from '@nexus/core'
import type { PcApi } from '../platform/pc'
import { AssistantSession, type Transport } from './session'
import { TOOL_SPECS, type ToolContext } from './tools'

function fakePc(windows = true): PcApi & { calls: string[] } {
  const calls: string[] = []
  return {
    calls,
    windows,
    apps: async () => [
      { name: 'Spotify', id: 'C:\\menu\\Spotify.lnk' },
      { name: 'Visual Studio Code', id: 'code' },
      { name: 'Visual Studio 2026', id: 'vs' },
    ],
    openApp: async (id) => void calls.push(`open-app ${id}`),
    searchFiles: async (query, folder) => {
      calls.push(`search ${query} ${folder ?? '-'}`)
      return { hits: [{ path: 'C:\\Users\\e\\Documents\\Verslag.docx', name: 'Verslag.docx', folder: false, size: 10, modified: 0 }], complete: true, roots: [] }
    },
    openFile: async (path) => {
      calls.push(`open-file ${path}`)
      return path
    },
    volume: async ({ percent, muted }) => {
      calls.push(`volume ${percent ?? '-'} ${muted ?? '-'}`)
      return { percent: percent ?? 50, muted: muted ?? false }
    },
    listWindows: async () => [
      { id: '1', title: 'Verslag.docx - Word' },
      { id: '2', title: 'YouTube - Google Chrome' },
      { id: '3', title: 'Gmail - Google Chrome' },
    ],
    window: async (id, action) => void calls.push(`window ${id} ${action}`),
  }
}

const ctxWith = (pc: PcApi | null) => ({ pc, now: Date.now }) as unknown as ToolContext

describe('pc actions of NEXUS AI', () => {
  it('starts one program, and asks instead of guessing between several', async () => {
    const pc = fakePc()
    const ctx = ctxWith(pc)
    expect(TOOL_SPECS.pc_open_app.describe({ name: 'Spotify' })).toBe('"Spotify" starten op deze pc.')
    expect(await TOOL_SPECS.pc_open_app.run({ name: 'spotify' }, ctx)).toBe('"Spotify" gestart.')
    expect(await TOOL_SPECS.pc_open_app.run({ name: 'visual studio' }, ctx)).toMatch(/niets gestart: meerdere/)
    expect(await TOOL_SPECS.pc_open_app.run({ name: 'photoshop' }, ctx)).toMatch(/Geen programma/)
    expect(pc.calls).toEqual(['open-app C:\\menu\\Spotify.lnk'])
  })

  it('searches files and opens a document, but never a program file', async () => {
    const pc = fakePc()
    const ctx = ctxWith(pc)
    expect(TOOL_SPECS.pc_search_files.validate({ query: 'verslag', folder: 'tmp' }, ctx)).toMatch(/folder/)
    expect(JSON.parse(await TOOL_SPECS.pc_search_files.run({ query: ' verslag ', folder: 'documents' }, ctx)).hits[0].path).toContain('Verslag.docx')
    expect(TOOL_SPECS.pc_open_file.validate({ path: 'C:\\Users\\e\\Downloads\\setup.exe' }, ctx)).toMatch(/\.exe/)
    expect(TOOL_SPECS.pc_open_file.describe({ path: 'C:\\Users\\e\\Documents\\Verslag.docx' })).toMatch(/^"Verslag\.docx" openen/)
    await TOOL_SPECS.pc_open_file.run({ path: 'C:\\Users\\e\\Documents\\Verslag.docx' }, ctx)
    expect(pc.calls).toEqual(['search verslag documents', 'open-file C:\\Users\\e\\Documents\\Verslag.docx'])
  })

  it('sets the volume and says what it will do', async () => {
    const pc = fakePc()
    const ctx = ctxWith(pc)
    expect(TOOL_SPECS.pc_volume.describe({ percent: 30 })).toBe('Het volume op 30% zetten.')
    expect(TOOL_SPECS.pc_volume.describe({ muted: true })).toBe('Het geluid dempen.')
    expect(TOOL_SPECS.pc_volume.validate({ percent: 300 }, ctx)).toMatch(/0 en 100/)
    expect(await TOOL_SPECS.pc_volume.run({ percent: 30 }, ctx)).toBe('Volume 30%.')
  })

  it('acts on one window and warns that closing lets the program ask to save', async () => {
    const pc = fakePc()
    const ctx = ctxWith(pc)
    expect(TOOL_SPECS.pc_window.describe({ title: 'Word', action: 'close' })).toMatch(/sluiten\. Het programma vraagt zelf/)
    expect(await TOOL_SPECS.pc_window.run({ title: 'verslag', action: 'minimize' }, ctx)).toBe('Venster "Verslag.docx - Word": minimaliseren.')
    expect(await TOOL_SPECS.pc_window.run({ title: 'chrome', action: 'close' }, ctx)).toMatch(/niets gebeurd: meerdere/)
    expect(pc.calls).toEqual(['window 1 minimize'])
  })

  it('explains that the browser cannot reach the pc', () => {
    expect(TOOL_SPECS.pc_open_app.validate({ name: 'Spotify' }, ctxWith(null))).toMatch(/Windows- of Linux-app/)
    expect(TOOL_SPECS.pc_window.validate({ title: 'x', action: 'focus' }, ctxWith(fakePc(false)))).toMatch(/alleen op Windows/)
  })
})

describe('offering pc actions', () => {
  async function toolsSent(pc: PcApi | null): Promise<string[]> {
    let tools: string[] = []
    const transport: Transport = async (_messages, onEvent, sent) => {
      tools = sent ?? []
      onEvent({ type: 'done', message: { role: 'assistant', content: [{ type: 'text', text: 'Ok' }] as never, stop_reason: 'end_turn', model: 'm', usage: { input_tokens: 1, output_tokens: 1 } } })
    }
    const s = new AssistantSession(transport, () => ctxWith(pc), { context: () => fullAiContext(), log: vi.fn() })
    await s.send('Hallo')
    return tools
  }

  it('offers them only where NEXUS runs as an app, and window actions only on Windows', async () => {
    expect(await toolsSent(null)).not.toContain('pc_open_app')
    const linux = await toolsSent(fakePc(false))
    expect(linux).toContain('pc_open_app')
    expect(linux).not.toContain('pc_window')
    expect(await toolsSent(fakePc(true))).toContain('pc_window')
  })
})

describe('opening NEXUS apps and JARVIS', () => {
  const apps = [
    { id: 'agenda', title: 'Agenda' },
    { id: 'notes', title: 'Notities' },
    { id: 'jarvis', title: 'JARVIS' },
  ]

  it('opens the NEXUS app the person names, instead of reading its content', async () => {
    const opened: string[] = []
    const ctx = { nexusApps: { list: () => apps, open: (id: string) => (opened.push(id), true) } } as unknown as ToolContext
    expect(TOOL_SPECS.open_nexus_app.describe({ name: 'agenda' })).toBe('De NEXUS-app "agenda" openen.')
    expect(await TOOL_SPECS.open_nexus_app.run({ name: 'mijn agenda' }, ctx)).toBe('Agenda geopend.')
    expect(await TOOL_SPECS.open_nexus_app.run({ name: 'agenda' }, ctx)).toBe('Agenda geopend.')
    expect(await TOOL_SPECS.open_nexus_app.run({ name: 'notities' }, ctx)).toBe('Notities geopend.')
    expect(await TOOL_SPECS.open_nexus_app.run({ name: 'spotify' }, ctx)).toMatch(/Beschikbaar: Agenda, Notities, JARVIS/)
    expect(opened).toEqual(['agenda', 'agenda', 'notes'])
  })

  it('starts JARVIS from the chosen folder, and says where to choose one', async () => {
    const started: string[] = []
    const jarvis = (folder: string | null) => ({ folder: () => folder, start: async (f: string) => void started.push(f) })
    const ctx = { pc: fakePc(), jarvis: jarvis('C:\\Users\\e\\JARVIS') } as unknown as ToolContext
    expect(TOOL_SPECS.pc_start_jarvis.validate({}, ctx)).toBeNull()
    expect(await TOOL_SPECS.pc_start_jarvis.run({}, ctx)).toMatch(/JARVIS wordt gestart/)
    expect(started).toEqual(['C:\\Users\\e\\JARVIS'])
    expect(TOOL_SPECS.pc_start_jarvis.validate({}, { pc: fakePc(), jarvis: jarvis(null) } as unknown as ToolContext)).toMatch(/JARVIS-app/)
    expect(TOOL_SPECS.pc_start_jarvis.available!({ pc: null } as unknown as ToolContext)).toBe(false)
  })
})
