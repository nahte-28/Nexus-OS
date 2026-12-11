import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { Dashboard } from './Dashboard'
import { widgetsOnDevice } from '@nexus/core'
import { profilesStore } from './store'
import { placeKey, weatherStore } from '../weather/store'
import { gradesStore } from '../grades/store'
import { focusStore } from '../study/timer'
import { goalsStore } from '../goals/store'
import { emptyGoals, emptyGrades, newGoal } from '@nexus/core'

const active = () => profilesStore.getSnapshot().active

describe('Workspace Studio 2.0 dashboard', () => {
  afterEach(cleanup)

  it('resizes, moves, hides and adds widgets, and shows a phone preview', () => {
    const id = active().id
    profilesStore.updateProfile(id, { widgets: ['deadlines', 'notes', 'devices'], layout: {} })
    localStorage.setItem('nexus.dashboard.fill', 'off')
    render(<Dashboard onOpenApp={() => {}} />)
    fireEvent.click(screen.getByRole('button', { name: 'Indeling aanpassen' }))

    // Notities starts one wide and two high.
    fireEvent.click(screen.getByRole('button', { name: 'Notities breder' }))
    fireEvent.click(screen.getByRole('button', { name: 'Notities hoger' }))
    expect(active().layout).toEqual({ notes: { w: 2, h: 3 } })
    expect((screen.getByRole('switch', { name: /Lege plekken opvullen/ }) as HTMLInputElement).checked).toBe(false)

    fireEvent.click(screen.getByRole('button', { name: 'Apparaten naar voren' }))
    expect(active().widgets).toEqual(['deadlines', 'devices', 'notes'])

    // Hidden on the computer only; Toevoegen brings it back in its place.
    fireEvent.click(screen.getByRole('button', { name: 'Apparaten verbergen' }))
    expect(widgetsOnDevice(active(), 'pc')).toEqual(['deadlines', 'notes'])
    expect(widgetsOnDevice(active(), 'phone')).toEqual(['deadlines', 'devices', 'notes'])
    fireEvent.click(screen.getByRole('button', { name: '+ Apparaten' }))
    expect(widgetsOnDevice(active(), 'pc')).toEqual(['deadlines', 'devices', 'notes'])

    fireEvent.click(screen.getByRole('radio', { name: 'Gsm' }))
    const phone = screen.getByLabelText('Voorbeeld op de gsm')
    const items = within(phone).getAllByRole('listitem').filter((li) => li.parentElement?.getAttribute('aria-label') === 'Widgets')
    // On the phone everything is one column wide; the height stays.
    expect(items.every((li) => li.style.gridColumn === '1 / span 1')).toBe(true)
    expect(items.some((li) => li.style.gridRow.endsWith('span 3'))).toBe(true)

    fireEvent.click(screen.getByRole('button', { name: 'Klaar' }))
    expect(screen.queryByLabelText('Voorbeeld op de gsm')).toBeNull()
  })

  it('dashboard 2.0: puts the profile back to its standard layout, and can undo that', () => {
    const id = active().id
    profilesStore.updateProfile(id, { widgets: ['clock', 'notes'], layout: { notes: { w: 3, h: 1 } } })
    render(<Dashboard onOpenApp={() => {}} />)
    fireEvent.click(screen.getByRole('button', { name: 'Indeling aanpassen' }))
    fireEvent.click(screen.getByRole('button', { name: 'Standaardindeling' }))
    expect(active().widgets.slice(0, 3)).toEqual(['today', 'agenda_week', 'deadlines'])
    expect(active().layout).toEqual({})
    fireEvent.click(screen.getByRole('button', { name: 'Ongedaan maken' }))
    expect(active().widgets).toEqual(['clock', 'notes'])
    expect(active().layout).toEqual({ notes: { w: 3, h: 1 } })
  })

  it('picks a ready-made layout with one click, and can undo that', () => {
    const id = active().id
    profilesStore.updateProfile(id, { widgets: ['clock', 'notes'], layout: { notes: { w: 3, h: 1 } } })
    render(<Dashboard onOpenApp={() => {}} />)
    fireEvent.click(screen.getByRole('button', { name: 'Indeling aanpassen' }))
    fireEvent.click(screen.getByRole('button', { name: 'Indeling Focus' }))
    expect(active().widgets[0]).toBe('today')
    expect(active().widgets).not.toContain('clock')
    expect(screen.getByRole('status').textContent).toBe('Focus gezet.')
    fireEvent.click(screen.getByRole('button', { name: 'Ongedaan maken' }))
    expect(active().widgets).toEqual(['clock', 'notes'])
    expect(active().layout).toEqual({ notes: { w: 3, h: 1 } })
  })

  it('keeps a different set of widgets on the phone than on the computer', () => {
    profilesStore.updateProfile(active().id, { widgets: ['deadlines', 'clock', 'shortcuts'], layout: {}, hiddenOn: {} })
    const { unmount } = render(<Dashboard onOpenApp={() => {}} />)
    fireEvent.click(screen.getByRole('button', { name: 'Indeling aanpassen' }))
    fireEvent.click(screen.getByRole('radio', { name: 'Gsm' }))
    fireEvent.click(screen.getByRole('button', { name: 'Klok verbergen' }))
    fireEvent.click(screen.getByRole('button', { name: 'Snelkoppelingen verbergen' }))
    expect(screen.getByText('Toevoegen op gsm:')).toBeTruthy()
    expect(widgetsOnDevice(active(), 'phone')).toEqual(['deadlines'])
    expect(widgetsOnDevice(active(), 'pc')).toEqual(['deadlines', 'clock', 'shortcuts'])
    unmount()
    // The phone itself shows only what is left there.
    render(<Dashboard compact onOpenApp={() => {}} />)
    expect(document.querySelector('[data-widget="clock"]')).toBeNull()
    expect(document.querySelector('[data-widget="deadlines"]')).toBeTruthy()
  })

  it('dashboard 2.0: main widgets stand out, side widgets stay calm', () => {
    profilesStore.updateProfile(active().id, { widgets: ['deadlines', 'clock'], layout: {} })
    render(<Dashboard onOpenApp={() => {}} />)
    const tile = (w: string) => document.querySelector(`[data-widget="${w}"] > div > div`)!
    expect(tile('deadlines').className).toContain('nx-glass')
    expect(tile('clock').className).toContain('nx-tile-quiet')
  })

  it('shows the profile card and the new widgets, and saves a quick note', () => {
    const id = active().id
    profilesStore.updateProfile(id, { widgets: ['profile', 'clock', 'quick_note', 'shortcuts'], layout: {} })
    render(<Dashboard onOpenApp={() => {}} />)
    expect(screen.getByText('Actief')).toBeTruthy()
    expect(screen.getByText('Snelkoppelingen')).toBeTruthy()
    fireEvent.change(screen.getByRole('textbox', { name: 'Snelle notitie' }), { target: { value: 'Boeken terugbrengen' } })
    fireEvent.click(screen.getByRole('button', { name: 'Notitie bewaren' }))
    expect(screen.getByText('Bewaard in Notities')).toBeTruthy()
  })

  it('makes an empty widget one row low, and gives it its own height back while arranging', () => {
    profilesStore.updateProfile(active().id, { widgets: ['deadlines', 'clock'], layout: {} })
    render(<Dashboard onOpenApp={() => {}} />)
    const deadlines = () => document.querySelector<HTMLElement>('[data-widget="deadlines"]')!
    // Nothing planned: one row instead of the two it has by default.
    expect(screen.getByText('Niets gepland.')).toBeTruthy()
    expect(deadlines().style.gridRow).toBe('1 / span 1')
    fireEvent.click(screen.getByRole('button', { name: 'Indeling aanpassen' }))
    expect(deadlines().style.gridRow).toBe('1 / span 2')
  })

  it('shows the weather of your first place, and asks for a place when there is none', () => {
    profilesStore.updateProfile(active().id, { widgets: ['weather'], layout: {} })
    weatherStore.update((s) => ({ ...s, places: [], cache: {} }))
    const { unmount } = render(<Dashboard onOpenApp={() => {}} />)
    expect(screen.getByText(/Kies in Weer je plaats/)).toBeTruthy()
    unmount()

    const place = { name: 'Antwerpen', region: 'België', lat: 51.22, lon: 4.4 }
    const start = new Date()
    start.setHours(0, 0, 0, 0)
    const forecast = {
      timezone: 'Europe/Brussels',
      now: { at: Date.now(), temp: 11.6, feels: 9, code: 61, wind: 12, rain: 0.4, day: true },
      hours: [],
      days: [{ at: start.getTime(), code: 61, max: 14.2, min: 7.8, rainChance: 70, sunrise: start.getTime() + 8 * 3_600_000, sunset: start.getTime() + 17 * 3_600_000 }],
    }
    weatherStore.update((s) => ({ ...s, places: [place], selected: 0, cache: { [placeKey(place)]: { at: Date.now(), forecast } } }))
    render(<Dashboard onOpenApp={() => {}} />)
    expect(screen.getByText('Weer in Antwerpen')).toBeTruthy()
    expect(screen.getByText('12°')).toBeTruthy()
    expect(screen.getByText('Lichte regen')).toBeTruthy()
    expect(screen.getByText(/Vandaag 8° tot 14°, 70% kans op regen/)).toBeTruthy()
    weatherStore.update((s) => ({ ...s, places: [], cache: {} }))
  })

  it('shows your average in Cijfers and your semester goals in Doelen', () => {
    profilesStore.updateProfile(active().id, { widgets: ['grades', 'goals'], layout: {} })
    gradesStore.update(() => emptyGrades())
    goalsStore.update(() => emptyGoals())
    const empty = render(<Dashboard onOpenApp={() => {}} />)
    expect(screen.getByText(/Voeg in Cijfers je vakken toe/)).toBeTruthy()
    expect(screen.getByText('Nog geen doelen voor dit semester.')).toBeTruthy()
    empty.unmount()

    const now = Date.now()
    gradesStore.update(() => ({
      revision: 1,
      courses: [{ id: 'c1', name: 'Linux', credits: 4, target: 12, parts: [{ id: 'p1', name: 'Examen', weight: 100, score: 15, max: 20 }], updatedAt: now, deletedAt: null }],
    }))
    const start = new Date(now - 7 * 86_400_000)
    const end = new Date(now + 60 * 86_400_000)
    const key = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    goalsStore.update(() => ({ revision: 1, goals: [newGoal('g1', 'average', now, { start: key(start), end: key(end), target: 14 })] }))
    render(<Dashboard onOpenApp={() => {}} />)
    expect(screen.getAllByText('Linux').length).toBeGreaterThan(0)
    expect(screen.getAllByText(/15\/20/).length).toBeGreaterThan(0)
    expect(screen.getByRole('progressbar')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Doelen openen' })).toBeTruthy()
    gradesStore.update(() => emptyGrades())
    goalsStore.update(() => emptyGoals())
  })

  it('shows the focus minutes of today on the gauge', () => {
    profilesStore.updateProfile(active().id, { widgets: ['focus_meter'], layout: {} })
    localStorage.removeItem('nexus.focus.log')
    const empty = render(<Dashboard onOpenApp={() => {}} />)
    const had = focusStore.getSnapshot().log.reduce((n, e) => n + e.minutes, 0)
    expect(screen.getByRole('img', { name: `${had} van 120 minuten focus vandaag` })).toBeTruthy()
    empty.unmount()
    focusStore.addLog({ at: Date.now() - 1000, minutes: 45, task: '' })
    render(<Dashboard onOpenApp={() => {}} />)
    expect(screen.getByRole('img', { name: `${had + 45} van 120 minuten focus vandaag` })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Focus starten' })).toBeTruthy()
  })

  it('shows the week of the Agenda, open on the dashboard', () => {
    profilesStore.updateProfile(active().id, { widgets: ['agenda_week'], layout: {} })
    render(<Dashboard onOpenApp={() => {}} />)
    expect(screen.getByText('Agenda deze week')).toBeTruthy()
    expect(screen.getByRole('listitem', { name: 'Vandaag' })).toBeTruthy()
    expect(screen.getByRole('listitem', { name: 'Morgen' })).toBeTruthy()
  })

  it('shows Mijn dag as a time line with what is next and where it is now', () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 10, 24, 11, 10))
    const weekday = 2
    profilesStore.update((s) => ({
      ...s,
      calendarEvents: [],
      lessons: [
        { id: 'a', day: weekday, start: '10:25', end: '11:15', subject: 'Frans', room: 'A07' },
        { id: 'b', day: weekday, start: '11:15', end: '12:05', subject: 'Geschiedenis', room: 'B04' },
        { id: 'c', day: weekday, start: '14:55', end: '15:45', subject: 'Engels' },
      ],
    }))
    profilesStore.updateProfile(active().id, { widgets: ['today'], layout: {} })
    render(<Dashboard onOpenApp={() => {}} />)
    const day = screen.getByRole('region', { name: 'Mijn dag' })
    expect(within(day).getByRole('heading', { name: 'Geschiedenis begint over 5 minuten in B04' })).toBeTruthy()
    expect(within(day).getByText('Nog 2 vandaag, klaar om 15:45')).toBeTruthy()
    expect(within(day).getByTestId('nu')).toBeTruthy()
    vi.useRealTimers()
    profilesStore.update((s) => ({ ...s, lessons: [] }))
  })
})
