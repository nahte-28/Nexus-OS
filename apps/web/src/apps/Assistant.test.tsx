import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { ThemeProvider } from '../theme/ThemeContext'

vi.mock('../sync/SyncContext', () => ({ useSync: () => ({ state: { status: 'synced', pending: 0 } }) }))
vi.mock('../ai/runtime', async () => {
  const { AssistantSession } = await import('../ai/session')
  const assistant = new AssistantSession(
    async (_messages, onEvent) => {
      onEvent({ type: 'text', text: 'Hallo' })
      onEvent({
        type: 'done',
        message: { role: 'assistant', model: 'm', stop_reason: 'end_turn', usage: { input_tokens: 1, output_tokens: 1 }, content: [{ type: 'text', text: 'Hallo', citations: null }] },
      })
    },
    () => ({ now: Date.now }) as never,
  )
  return { assistant, bindTheme: () => {} }
})

const { Assistant } = await import('./Assistant')

describe('Assistant', () => {
  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
  })

  it('keeps working when scrollIntoView returns a Promise, as in newer browsers', async () => {
    Element.prototype.scrollIntoView = vi.fn(() => Promise.resolve()) as never
    render(
      <ThemeProvider>
        <Assistant />
      </ThemeProvider>,
    )
    fireEvent.click(screen.getByRole('button', { name: /Herinner me/ }))
    await waitFor(() => expect(screen.getByText('Hallo')).toBeTruthy())
    expect(screen.getByRole('textbox', { name: 'Bericht aan NEXUS AI' })).toBeTruthy()
  })

  it('shows what NEXUS AI may see and lets you switch a module off', () => {
    render(
      <ThemeProvider>
        <Assistant />
      </ThemeProvider>,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Wat NEXUS AI mag zien' }))
    const notes = screen.getByRole('switch', { name: /Notities/ }) as HTMLInputElement
    expect(notes.checked).toBe(true)
    fireEvent.click(notes)
    expect(notes.checked).toBe(false)
    expect(screen.getByText('Geschiedenis van goedkeuringen')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Terug naar het gesprek' }))
    expect(screen.getByRole('textbox', { name: 'Bericht aan NEXUS AI' })).toBeTruthy()
  })

  it('lets every action on the pc run without asking, once the person allows the pc', async () => {
    const { alwaysAllowedList } = await import('../ai/session')
    render(
      <ThemeProvider>
        <Assistant />
      </ThemeProvider>,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Wat NEXUS AI mag zien' }))
    expect(screen.queryByRole('switch', { name: /Je pc zonder vragen/ })).toBeNull()
    fireEvent.click(screen.getByRole('switch', { name: /^Je pc/ }))
    const all = screen.getByRole('switch', { name: /Je pc zonder vragen/ }) as HTMLInputElement
    expect(all.checked).toBe(false)
    fireEvent.click(all)
    expect(all.checked).toBe(true)
    expect(alwaysAllowedList()).toEqual(expect.arrayContaining(['open_nexus_app', 'pc_open_app', 'pc_open_file', 'pc_start_jarvis', 'pc_volume', 'pc_window']))
    expect(screen.getByRole('button', { name: 'Programma starten weer vragen' })).toBeTruthy()
    fireEvent.click(all)
    expect(alwaysAllowedList()).not.toContain('pc_window')
  })

  it('switches NEXUS AI to Ollama on this computer and says so in the chat', async () => {
    const { localAiStore } = await import('../ai/local')
    render(
      <ThemeProvider>
        <Assistant />
      </ThemeProvider>,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Wat NEXUS AI mag zien' }))
    const local = screen.getByRole('switch', { name: /Alleen lokaal/ }) as HTMLInputElement
    expect(local.checked).toBe(false)
    fireEvent.click(local)
    expect(localAiStore.getSnapshot().on).toBe(true)
    fireEvent.change(screen.getByRole('textbox', { name: 'Adres van Ollama' }), { target: { value: 'http://192.168.0.2:11434' } })
    expect(screen.getByText(/Alleen een Ollama op deze computer kan/)).toBeTruthy()
    expect((screen.getByRole('button', { name: 'Verbinding testen' }) as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'Terug naar het gesprek' }))
    expect(screen.getByText(/denkt nu op deze computer/)).toBeTruthy()
    localAiStore.set({ on: false })
  })

  it('lets you speak a question: the microphone fills in the message', async () => {
    class Recognition {
      lang = ''
      continuous = false
      interimResults = false
      onresult: ((e: unknown) => void) | null = null
      onerror = null
      onend: (() => void) | null = null
      start() {}
      stop() {
        this.onresult?.({ results: [Object.assign([{ transcript: 'wat staat er morgen' }], { isFinal: true })] })
        this.onend?.()
      }
    }
    const { speechStore } = await import('../ai/speech')
    speechStore.set({ engine: 'browser' })
    vi.stubGlobal('webkitSpeechRecognition', Recognition)
    render(
      <ThemeProvider>
        <Assistant />
      </ThemeProvider>,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Inspreken' }))
    expect(await screen.findByText(/Ik luister/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Stoppen met luisteren' }))
    await waitFor(() => expect((screen.getByRole('textbox', { name: 'Bericht aan NEXUS AI' }) as HTMLTextAreaElement).value).toBe('wat staat er morgen'))
    vi.unstubAllGlobals()
    speechStore.set({ engine: 'whisper' })
  })
  it('Ctrl+Alt+Space listens, and the second press sends what you said', async () => {
    class Recognition {
      lang = ''
      continuous = false
      interimResults = false
      onresult: ((e: unknown) => void) | null = null
      onerror = null
      onend: (() => void) | null = null
      start() {}
      stop() {
        this.onresult?.({ results: [Object.assign([{ transcript: 'wat staat er morgen' }], { isFinal: true })] })
        this.onend?.()
      }
    }
    const { speechStore } = await import('../ai/speech')
    const { requestVoice } = await import('../ai/voiceShortcut')
    speechStore.set({ engine: 'browser' })
    vi.stubGlobal('webkitSpeechRecognition', Recognition)
    // Pressed before the window was open: NEXUS AI starts listening as soon as it shows.
    requestVoice()
    render(
      <ThemeProvider>
        <Assistant />
      </ThemeProvider>,
    )
    expect(await screen.findByText(/Ik luister/)).toBeTruthy()
    requestVoice()
    // Sent right away: it shows as your message, not in the text box.
    expect(await screen.findByText('wat staat er morgen')).toBeTruthy()
    expect((screen.getByRole('textbox', { name: 'Bericht aan NEXUS AI' }) as HTMLTextAreaElement).value).toBe('')
    vi.unstubAllGlobals()
    speechStore.set({ engine: 'whisper' })
  })
  it('lets "Hey NEXUS" release the microphone before the mic button starts listening', async () => {
    let busyAtStart: boolean | null = null
    const { speechStore } = await import('../ai/speech')
    const { voiceBusy } = await import('../ai/voiceShortcut')
    class Recognition {
      lang = ''
      continuous = false
      interimResults = false
      onresult = null
      onerror = null
      onend: (() => void) | null = null
      start() {
        busyAtStart = voiceBusy.getSnapshot()
      }
      stop() {
        this.onend?.()
      }
    }
    speechStore.set({ engine: 'browser' })
    vi.stubGlobal('webkitSpeechRecognition', Recognition)
    render(
      <ThemeProvider>
        <Assistant />
      </ThemeProvider>,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Inspreken' }))
    await waitFor(() => expect(busyAtStart).not.toBeNull())
    expect(busyAtStart).toBe(true)
    vi.unstubAllGlobals()
    speechStore.set({ engine: 'whisper' })
  })
  it('says what the browser reported when it heard nothing', async () => {
    const { speechStore } = await import('../ai/speech')
    class Recognition {
      lang = ''
      continuous = false
      interimResults = false
      onresult = null
      onerror = null
      onaudiostart: (() => void) | null = null
      onend: (() => void) | null = null
      start() {
        this.onaudiostart?.()
      }
      stop() {
        this.onend?.()
      }
    }
    speechStore.set({ engine: 'browser' })
    vi.stubGlobal('webkitSpeechRecognition', Recognition)
    render(
      <ThemeProvider>
        <Assistant />
      </ThemeProvider>,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Inspreken' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Stoppen met luisteren' }))
    expect(await screen.findByText(/microfoon open: ja, geluid: nee, spraak: nee/)).toBeTruthy()
    vi.unstubAllGlobals()
    speechStore.set({ engine: 'whisper' })
  })
  it('by voice it stops by itself when you stop talking, and sends', async () => {
    class Recognition {
      lang = ''
      continuous = true
      interimResults = false
      onresult: ((e: unknown) => void) | null = null
      onerror = null
      onend: (() => void) | null = null
      start() {
        // Like Chrome without continuous: ends after one sentence.
        expect(this.continuous).toBe(false)
        setTimeout(() => {
          this.onresult?.({ results: [Object.assign([{ transcript: 'hoe laat is het' }], { isFinal: true })] })
          this.onend?.()
        }, 20)
      }
      stop() {}
    }
    const { speechStore } = await import('../ai/speech')
    const { requestVoice, voiceBusy } = await import('../ai/voiceShortcut')
    speechStore.set({ engine: 'browser' })
    vi.stubGlobal('webkitSpeechRecognition', Recognition)
    requestVoice()
    render(
      <ThemeProvider>
        <Assistant />
      </ThemeProvider>,
    )
    expect(await screen.findByText('hoe laat is het')).toBeTruthy()
    await waitFor(() => expect(voiceBusy.getSnapshot()).toBe(false))
    vi.unstubAllGlobals()
    speechStore.set({ engine: 'whisper' })
  })
})
