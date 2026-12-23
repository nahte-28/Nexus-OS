import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { defaultProfilesState } from '@nexus/core'
import { App } from './App'
import { preloadApps } from './apps/registry'
import { flowsStore } from './flows/store'
import { setFeature } from './features/store'
import { profilesStore } from './profiles/store'
import { getAll } from './state/db'
import { ThemeProvider } from './theme/ThemeContext'
import { setChristmasMode } from './desktop/christmasSetting'

function mockViewport(mobile: boolean) {
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => ({
      matches: mobile,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  )
}

const renderApp = () =>
  render(
    <ThemeProvider>
      <App />
    </ThemeProvider>,
  )

/** All apps are under the NEXUS mark (Start); opening one closes the menu again. */
const startMenu = () => {
  if (!screen.queryByRole('menu', { name: 'Startmenu' })) fireEvent.click(screen.getByRole('button', { name: 'Start' }))
  return within(screen.getByRole('menu', { name: 'Startmenu' }))
}
const closeStart = () => {
  if (screen.queryByRole('menu', { name: 'Startmenu' })) fireEvent.click(screen.getByRole('button', { name: 'Start' }))
}
const startApps = () => within(startMenu().getByRole('group', { name: 'Alle apps' })).getAllByRole('menuitem').map((b) => b.textContent?.trim())

/** Profiles are only switched in the Profielen app. */
const chooseProfile = (name: string) => {
  fireEvent.click(startMenu().getByRole('menuitem', { name: 'Profielen' }))
  const dialog = screen.getByRole('dialog', { name: 'Profielen' })
  fireEvent.click(within(within(dialog).getByRole('list', { name: 'Profielen kiezen' })).getByRole('button', { name: new RegExp(`^${name}`) }))
  fireEvent.click(within(dialog).getByRole('button', { name: 'Sluiten' }))
}

describe('App shell', () => {
  // Apps load their code on first open; load it all up front so each test renders at once.
  beforeAll(preloadApps)

  beforeEach(() => {
    // The Christmas theme (automatic in December) would colour every accent red.
    setChristmasMode('off')
    localStorage.clear()
    // Outside the schedule, so tests do not depend on the clock.
    profilesStore.update(() => ({ ...defaultProfilesState(), schedule: { ...defaultProfilesState().schedule, enabled: false } }))
  })
  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
  })

  it('opens a window from the start menu and closes it', () => {
    mockViewport(false)
    renderApp()
    fireEvent.click(screen.getByRole('button', { name: 'Start' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Notities' }))
    expect(screen.getByRole('dialog', { name: 'Notities' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Sluiten' }))
    expect(screen.queryByRole('dialog', { name: 'Notities' })).toBeNull()
  })

  it('puts the keyboard focus in the window that comes to the front', async () => {
    mockViewport(false)
    renderApp()
    for (const name of ['Notities', 'Rekenmachine']) {
      fireEvent.click(screen.getByRole('button', { name: 'Start' }))
      fireEvent.click(await screen.findByRole('menuitem', { name }))
    }
    const calc = screen.getByRole('dialog', { name: 'Rekenmachine' })
    await waitFor(() => expect(calc.contains(document.activeElement)).toBe(true))
    fireEvent.keyDown(window, { key: '²', code: 'Backquote', altKey: true })
    const notes = screen.getByRole('dialog', { name: 'Notities' })
    await waitFor(() => expect(notes.contains(document.activeElement)).toBe(true))
  })

  it('switches, minimizes and closes windows with the keyboard', async () => {
    mockViewport(false)
    renderApp()
    for (const name of ['Notities', 'Rekenmachine']) {
      fireEvent.click(screen.getByRole('button', { name: 'Start' }))
      fireEvent.click(await screen.findByRole('menuitem', { name }))
    }
    const front = () => within(screen.getByRole('navigation', { name: 'Geopende vensters' })).getByRole('button', { pressed: true }).textContent?.trim()
    expect(front()).toBe('Rekenmachine')
    fireEvent.keyDown(window, { key: '²', code: 'Backquote', altKey: true })
    expect(front()).toBe('Notities')
    fireEvent.keyDown(window, { key: 'ArrowDown', altKey: true, shiftKey: true })
    expect(screen.queryByRole('dialog', { name: 'Notities' })).toBeNull()
    expect(front()).toBe('Rekenmachine')
    fireEvent.keyDown(window, { key: 'W', code: 'KeyW', altKey: true, shiftKey: true })
    expect(screen.queryByRole('dialog', { name: 'Rekenmachine' })).toBeNull()
  })

  it('brings the open windows back after a restart, the front one still in front', async () => {
    mockViewport(false)
    const first = renderApp()
    fireEvent.click(screen.getByRole('button', { name: 'Start' }))
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Notities' }))
    fireEvent.click(screen.getByRole('button', { name: 'Start' }))
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Rekenmachine' }))
    await waitFor(() => expect(localStorage.getItem('nexus.windows.session')).toContain('calculator'))
    first.unmount()

    renderApp()
    expect(await screen.findByRole('dialog', { name: 'Notities' })).toBeTruthy()
    expect(await screen.findByRole('dialog', { name: 'Rekenmachine' })).toBeTruthy()
    const taskbar = within(screen.getByRole('navigation', { name: 'Geopende vensters' }))
    expect(taskbar.getAllByRole('button').map((b) => b.textContent?.trim())).toEqual(['Notities', 'Rekenmachine'])
  })

  it('keeps what you typed when a window is minimized and brought back', async () => {
    mockViewport(false)
    renderApp()
    fireEvent.click(screen.getByRole('button', { name: 'Start' }))
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Rekenmachine' }))
    const sum = (await screen.findByLabelText('Berekening')) as HTMLInputElement
    fireEvent.change(sum, { target: { value: '12+30' } })
    fireEvent.click(within(screen.getByRole('dialog', { name: 'Rekenmachine' })).getByRole('button', { name: 'Minimaliseren' }))
    expect(screen.queryByRole('dialog', { name: 'Rekenmachine' })).toBeNull()
    fireEvent.click(within(screen.getByRole('navigation', { name: 'Geopende vensters' })).getByRole('button', { name: /Rekenmachine/ }))
    const back = within(screen.getByRole('dialog', { name: 'Rekenmachine' })).getByLabelText('Berekening') as HTMLInputElement
    expect(back).toBe(sum)
    expect(back.value).toBe('12+30')
  })

  it('closes a window after a short fade, unless you open it again meanwhile', async () => {
    mockViewport(false)
    renderApp()
    const openCalc = () => {
      fireEvent.click(screen.getByRole('button', { name: 'Start' }))
      fireEvent.click(screen.getByRole('menuitem', { name: 'Rekenmachine' }))
    }
    openCalc()
    const win = await screen.findByRole('dialog', { name: 'Rekenmachine' })
    expect(win.dataset.front).toBe('true')
    fireEvent.click(within(win).getByRole('button', { name: 'Sluiten' }))
    // Fading out: already out of reach, still on screen for a moment.
    expect(screen.queryByRole('dialog', { name: 'Rekenmachine' })).toBeNull()
    expect(win.dataset.leaving).toBe('close')
    openCalc()
    expect(screen.getByRole('dialog', { name: 'Rekenmachine' })).toBe(win)
    await new Promise((r) => setTimeout(r, 250))
    expect(screen.getByRole('dialog', { name: 'Rekenmachine' })).toBe(win)
    fireEvent.click(within(win).getByRole('button', { name: 'Sluiten' }))
    await waitFor(() => expect(win.isConnected).toBe(false))
  })

  it('saves notes to the device database', async () => {
    mockViewport(false)
    renderApp()
    fireEvent.click(screen.getAllByRole('button', { name: 'Notities' })[0])
    fireEvent.click(screen.getByRole('button', { name: 'Nieuw' }))
    fireEvent.change(screen.getByLabelText('Inhoud'), { target: { value: 'Hallo NEXUS' } })
    await waitFor(async () => {
      const stored = await getAll<{ body: string }>('notes')
      expect(stored.map((n) => n.body)).toContain('Hallo NEXUS')
    })
  })

  it('finds a note with Ctrl+K and opens it in Notities', async () => {
    mockViewport(false)
    renderApp()
    fireEvent.click(screen.getAllByRole('button', { name: 'Notities' })[0])
    fireEvent.click(screen.getByRole('button', { name: 'Nieuw' }))
    fireEvent.change(screen.getByLabelText('Inhoud'), { target: { value: 'Wiskunde examen\nhoofdstuk 4' } })
    fireEvent.click(screen.getByRole('button', { name: 'Nieuw' }))
    fireEvent.change(screen.getByLabelText('Inhoud'), { target: { value: 'Boodschappen' } })
    fireEvent.click(screen.getByRole('button', { name: 'Sluiten' }))

    fireEvent.keyDown(document, { key: 'k', ctrlKey: true })
    // The search window loads when it opens for the first time.
    const box = await screen.findByRole('combobox', { name: 'Zoek overal' })
    fireEvent.change(box, { target: { value: 'wiskunde hoofdstuk' } })
    expect(within(screen.getByRole('group', { name: 'Notities' })).getAllByRole('option').map((o) => o.textContent)).toEqual([
      expect.stringContaining('Wiskunde examen'),
    ])
    fireEvent.keyDown(box, { key: 'Enter' })
    expect(screen.queryByRole('dialog', { name: 'Zoeken' })).toBeNull()
    expect((screen.getByLabelText('Inhoud') as HTMLTextAreaElement).value).toContain('Wiskunde examen')

    fireEvent.click(screen.getByRole('button', { name: 'Zoeken (Ctrl+K)' }))
    fireEvent.keyDown(screen.getByRole('combobox', { name: 'Zoek overal' }), { key: 'Escape' })
    expect(screen.queryByRole('dialog', { name: 'Zoeken' })).toBeNull()
  })

  it('turns Ctrl+K into the Launcher: commands with a preview, recent and pinned', async () => {
    mockViewport(false)
    setFeature('launcher', true)
    renderApp()
    fireEvent.keyDown(document, { key: 'k', ctrlKey: true })
    expect(await screen.findByRole('dialog', { name: 'Launcher' })).toBeTruthy()
    expect(screen.getByRole('tab', { name: 'Recent' }).getAttribute('aria-selected')).toBe('true')
    const box = screen.getByRole('combobox', { name: 'Zoek overal' })
    fireEvent.change(box, { target: { value: 'back-up' } })
    expect(within(screen.getByRole('group', { name: 'Instellingen' })).getAllByRole('option')[0].textContent).toContain('Back-up')
    fireEvent.change(box, { target: { value: 'nieuwe notitie' } })
    fireEvent.click(within(screen.getByRole('group', { name: 'Opdrachten' })).getByRole('option', { name: /Nieuwe notitie/ }))
    const form = screen.getByRole('form', { name: 'Nieuwe notitie' })
    fireEvent.change(within(form).getByLabelText(/Titel/), { target: { value: 'Labo 3' } })
    expect(within(form).getByText('Maakt de notitie "Labo 3" en opent ze.')).toBeTruthy()
    fireEvent.click(within(form).getByRole('button', { name: 'Uitvoeren' }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Launcher' })).toBeNull())

    fireEvent.keyDown(document, { key: 'k', ctrlKey: true })
    const recent = screen.getByRole('listbox', { name: 'Resultaten' })
    expect(within(recent).getByRole('option', { name: /Nieuwe notitie/ })).toBeTruthy()
    fireEvent.keyDown(screen.getByRole('combobox', { name: 'Zoek overal' }), { key: 'p', altKey: true })
    fireEvent.click(screen.getByRole('tab', { name: 'Vastgezet' }))
    expect(within(screen.getByRole('listbox', { name: 'Resultaten' })).getByRole('option', { name: /Nieuwe notitie/ })).toBeTruthy()
    fireEvent.click(screen.getByRole('tab', { name: 'Opdrachten' }))
    expect(within(screen.getByRole('listbox', { name: 'Resultaten' })).getByRole('option', { name: /Herinnering zetten/ })).toBeTruthy()
    setFeature('launcher', false)
  })

  it('fills in a snelle opdracht from a plain sentence, and runs it only after Uitvoeren', async () => {
    mockViewport(false)
    setFeature('launcher', true)
    renderApp()
    fireEvent.keyDown(document, { key: 'k', ctrlKey: true })
    const box = await screen.findByRole('combobox', { name: 'Zoek overal' })
    fireEvent.change(box, { target: { value: 'herinner me morgen om 9u aan de bib' } })
    const first = within(screen.getByRole('listbox', { name: 'Resultaten' })).getAllByRole('option')[0]
    expect(first.textContent).toContain('Herinnering "de bib"')
    fireEvent.keyDown(box, { key: 'Enter' })
    const form = screen.getByRole('form', { name: 'Herinnering zetten' })
    expect((within(form).getByLabelText(/Waaraan/) as HTMLInputElement).value).toBe('de bib')
    expect((within(form).getByLabelText(/Wanneer/) as HTMLInputElement).value).toMatch(/T09:00$/)
    fireEvent.click(within(form).getByRole('button', { name: 'Terug' }))

    fireEvent.change(screen.getByRole('combobox', { name: 'Zoek overal' }), { target: { value: 'open de rekenmachine' } })
    fireEvent.keyDown(screen.getByRole('combobox', { name: 'Zoek overal' }), { key: 'Enter' })
    expect(await screen.findByRole('dialog', { name: 'Rekenmachine' })).toBeTruthy()
    setFeature('launcher', false)
  })

  it('explains that sync is local-only until an account is connected', () => {
    mockViewport(false)
    renderApp()
    fireEvent.click(screen.getAllByRole('button', { name: 'Account' })[0])
    expect(screen.getByText(/Synchronisatie is nog niet ingesteld/)).toBeTruthy()
  })

  it('explains that devices and notifications need an account', () => {
    mockViewport(false)
    renderApp()
    fireEvent.click(screen.getAllByRole('button', { name: 'Apparaten' })[0])
    expect(screen.getByText(/werkt met een account/)).toBeTruthy()
    fireEvent.click(screen.getAllByRole('button', { name: 'Meldingen' })[0])
    expect(screen.getByText(/Koppel dit apparaat in Apparaten/)).toBeTruthy()
  })

  it('opens NEXUS AI and plans a reminder from the Herinneringen app', async () => {
    mockViewport(false)
    renderApp()
    fireEvent.click(screen.getByRole('button', { name: 'Start' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'NEXUS AI' }))
    expect(screen.getByText('Meld je eerst aan in de Account-app.')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Start' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Herinneringen' }))
    fireEvent.change(screen.getByRole('textbox', { name: 'Titel' }), { target: { value: 'Verslag inleveren' } })
    fireEvent.click(screen.getByRole('button', { name: 'Plannen' }))
    await waitFor(() => expect(screen.getByRole('list', { name: 'Geplande herinneringen' }).textContent).toContain('Verslag inleveren'))
  })

  it('shows the Developer app only in developer mode', () => {
    mockViewport(false)
    renderApp()
    fireEvent.click(screen.getByRole('button', { name: 'Start' }))
    expect(screen.queryByRole('menuitem', { name: 'Ontwikkelaar' })).toBeNull()
    fireEvent.click(screen.getByRole('menuitem', { name: 'Instellingen' }))
    fireEvent.click(screen.getByRole('switch', { name: /Ontwikkelaarsmodus/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Start' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Ontwikkelaar' }))
    expect(screen.getByText(/NEXUS OS 1\.0/)).toBeTruthy()
  })

  it('shows a blueprint module while it is on and hides it when switched off', () => {
    mockViewport(false)
    renderApp()
    expect(startApps()).toContain('Spaces')
    fireEvent.click(startMenu().getByRole('menuitem', { name: 'Instellingen' }))
    fireEvent.click(screen.getByRole('switch', { name: /^Spaces/ }))
    expect(startApps()).not.toContain('Spaces')
    closeStart()
    fireEvent.click(screen.getByRole('switch', { name: /^Spaces/ }))
    expect(startApps()).toContain('Spaces')
    closeStart()
  })

  it('switches theme and remembers it', () => {
    mockViewport(false)
    renderApp()
    fireEvent.click(screen.getAllByRole('button', { name: 'Instellingen' })[0])
    fireEvent.click(screen.getByRole('radio', { name: /NEXUS Pulse/ }))
    expect(document.documentElement.dataset.theme).toBe('pulse')
    expect(localStorage.getItem('nexus.theme')).toBe('pulse')
  })

  it('shows the app grid on phones and opens apps full screen', () => {
    mockViewport(true)
    renderApp()
    const grid = screen.getByRole('group', { name: 'Apps' })
    expect(within(grid).getByRole('region', { name: 'Planning' })).toBeTruthy()
    fireEvent.click(screen.getAllByRole('button', { name: 'Over NEXUS' })[0])
    expect(screen.getByRole('button', { name: 'Terug' })).toBeTruthy()
    expect(screen.getByText(/^NEXUS OS v\d+\.\d+$/)).toBeTruthy()
  })

  it('shows favourites in the taskbar and on the home screen, and all apps under Start', () => {
    mockViewport(false)
    renderApp()
    expect(screen.queryByRole('complementary')).toBeNull()
    const home = within(screen.getByRole('region', { name: 'Dashboard' })).getByRole('navigation', { name: 'Apps' })
    // Agenda is one of the starting favourites.
    fireEvent.click(within(within(home).getByRole('region', { name: 'Favorieten' })).getByRole('button', { name: 'Agenda' }))
    expect(screen.getByRole('dialog', { name: 'Agenda' })).toBeTruthy()
    expect(within(screen.getByRole('navigation', { name: 'Favorieten' })).getByRole('button', { name: 'Agenda' })).toBeTruthy()
    // What you open shows under Meest gebruikt; the star in Start makes an app a favourite.
    fireEvent.click(startMenu().getByRole('menuitem', { name: 'Gewoontes' }))
    expect(within(within(home).getByRole('region', { name: 'Meest gebruikt' })).getByRole('button', { name: 'Gewoontes' })).toBeTruthy()
    fireEvent.click(startMenu().getByRole('menuitemcheckbox', { name: 'Gewoontes bij je favorieten' }))
    expect(within(screen.getByRole('navigation', { name: 'Favorieten' })).getByRole('button', { name: 'Gewoontes' })).toBeTruthy()
    fireEvent.click(startMenu().getByRole('menuitemcheckbox', { name: 'Gewoontes uit je favorieten' }))
    closeStart()
    expect(within(screen.getByRole('navigation', { name: 'Favorieten' })).queryByRole('button', { name: 'Gewoontes' })).toBeNull()
  })

  it('switches profile, which changes the apps and the theme', () => {
    mockViewport(false)
    renderApp()
    expect(startApps()).toContain('Herinneringen')
    closeStart()
    chooseProfile('Gaming')
    expect(startApps()).not.toContain('Herinneringen')
    expect(startApps()).toContain('Profielen')
    closeStart()
    expect(document.documentElement.dataset.theme).toBe('pulse')
    chooseProfile('Persoonlijk')
    expect(document.documentElement.dataset.theme).toBe('focus')
  })

  it('shows the next class from the timetable on the School dashboard', () => {
    mockViewport(false)
    renderApp()
    chooseProfile('School')
    expect(screen.getByText('Profiel School')).toBeTruthy()
    fireEvent.click(startMenu().getByRole('menuitem', { name: 'Profielen' }))
    fireEvent.click(screen.getByRole('tab', { name: 'Lesrooster' }))
    fireEvent.change(screen.getByLabelText('Vak'), { target: { value: 'Wiskunde' } })
    fireEvent.click(screen.getByRole('button', { name: 'Les toevoegen' }))
    expect(screen.getByRole('list', { name: 'Lesrooster' }).textContent).toContain('Wiskunde')
    expect(screen.getByText('Volgende les').closest('[data-widget]')?.textContent).toContain('Wiskunde')
  })

  it('opens KlasHub as its own app from the sidebar', () => {
    mockViewport(false)
    const open = vi.fn()
    vi.stubGlobal('open', open)
    renderApp()
    chooseProfile('School')
    fireEvent.click(startMenu().getByRole('menuitem', { name: 'KlasHub' }))
    expect(open).toHaveBeenCalledWith('https://klashub.vercel.app', '_blank', 'noopener')
    expect(screen.queryByRole('dialog', { name: 'KlasHub' })).toBeNull()
  })

  const openProfiles = () => fireEvent.click(startMenu().getByRole('menuitem', { name: 'Profielen' }))

  it('picks a profile for one hour from the Profielen app', () => {
    mockViewport(false)
    renderApp()
    openProfiles()
    fireEvent.change(screen.getByLabelText('Hoe lang geldt een keuze met de hand?'), { target: { value: 'hour' } })
    fireEvent.click(within(screen.getByRole('list', { name: 'Profielen kiezen' })).getByRole('button', { name: /Gaming/ }))
    const { override } = profilesStore.getSnapshot().state
    expect(override).toMatchObject({ profile: 'gaming', mode: 'until-time' })
    expect(screen.getAllByText(/Met de hand gekozen, tot \d\d:\d\d/).length).toBeGreaterThan(0)
  })

  it('reorders apps and sets an accent colour per profile', () => {
    mockViewport(false)
    renderApp()
    chooseProfile('Persoonlijk')
    openProfiles()
    fireEvent.click(screen.getByRole('tab', { name: 'Apps & widgets' }))
    fireEvent.click(within(screen.getByRole('list', { name: 'Apps' })).getByRole('button', { name: 'Meldingen omhoog' }))
    // All apps under Start follow the profile's order.
    expect(profilesStore.getSnapshot().state.profiles.personal.apps.slice(8, 11)).toEqual(['insights', 'notifications', 'finance'])
    const order = startApps()
    closeStart()
    expect(order.indexOf('Inzichten')).toBeLessThan(order.indexOf('Meldingen'))
    expect(order.indexOf('Meldingen')).toBeLessThan(order.indexOf('Financiën'))

    fireEvent.click(screen.getByRole('tab', { name: 'Uiterlijk' }))
    fireEvent.click(screen.getByRole('radio', { name: 'Groen' }))
    expect(document.documentElement.style.getPropertyValue('--nx-accent')).toBe('#15803d')
    fireEvent.click(screen.getByRole('radio', { name: 'Van het thema' }))
    expect(document.documentElement.style.getPropertyValue('--nx-accent')).toBe('')
  })

  it('lets chosen apps through in a quiet profile', () => {
    mockViewport(false)
    renderApp()
    openProfiles()
    fireEvent.click(screen.getByRole('tab', { name: 'Meldingen' }))
    fireEvent.change(screen.getByRole('combobox', { name: 'Profiel' }), { target: { value: 'school' } })
    fireEvent.change(screen.getByLabelText('Naam van de app'), { target: { value: 'Smartschool' } })
    fireEvent.click(screen.getByRole('button', { name: 'Toevoegen' }))
    expect(profilesStore.getSnapshot().state.profiles.school.allowApps).toEqual(['Smartschool'])
    expect(screen.getByRole('list', { name: 'Altijd doorlaten' }).textContent).toContain('Smartschool')
  })

  it('builds a flow from a template in Flow Studio, with a dry run and a confirmed delete', () => {
    mockViewport(false)
    renderApp()
    fireEvent.click(startMenu().getByRole('menuitem', { name: 'Flow Studio' }))
    fireEvent.click(screen.getByRole('tab', { name: 'Sjablonen' }))
    const template = within(screen.getByRole('list', { name: 'Sjablonen' })).getByText('School Start').closest('li')!
    fireEvent.click(within(template).getByRole('button', { name: 'Gebruiken' }))
    expect(screen.getByRole('complementary', { name: 'Proefrun' }).textContent).toContain('KlasHub te openen')
    fireEvent.change(screen.getByLabelText('Naam'), { target: { value: '' } })
    expect(screen.getByRole('alert').textContent).toBe('Geef de flow een naam.')
    fireEvent.click(screen.getByRole('button', { name: 'Ongedaan maken' }))
    fireEvent.click(screen.getByRole('button', { name: 'Bewaren' }))
    expect(flowsStore.getSnapshot().flows.map((f) => f.name)).toContain('School Start')

    fireEvent.click(screen.getByRole('tab', { name: 'Mijn flows' }))
    const flows = within(screen.getByRole('list', { name: 'Flows' }))
    expect(flows.getByText('School Start')).toBeTruthy()
    fireEvent.click(flows.getAllByRole('button', { name: 'Verwijderen' })[0])
    fireEvent.click(flows.getByRole('button', { name: 'Ja, verwijderen' }))
    expect(flowsStore.getSnapshot().flows.map((f) => f.name)).not.toContain('School Start')
  })
})
