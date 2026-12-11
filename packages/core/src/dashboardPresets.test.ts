import { describe, expect, it } from 'vitest'
import { DASHBOARD_PRESETS, presetDashboard } from './dashboardPresets'
import { defaultDashboard, parseProfilesState, PROFILE_IDS } from './profiles'
import { WIDGET_IDS, parseLayout, sizeOf } from './dashboardLayout'

const state = parseProfilesState(null)

describe('dashboard presets', () => {
  it('has three presets with a label and a description', () => {
    expect(DASHBOARD_PRESETS.map((p) => p.id)).toEqual(['overzicht', 'compact', 'focus'])
    for (const p of DASHBOARD_PRESETS) expect(p.label && p.description).toBeTruthy()
  })

  it('only uses known widgets, once each, for every profile', () => {
    for (const profile of PROFILE_IDS) {
      for (const { id } of DASHBOARD_PRESETS) {
        const { widgets, layout } = presetDashboard(state, profile, id)
        expect(widgets.every((w) => WIDGET_IDS.includes(w))).toBe(true)
        expect(new Set(widgets).size).toBe(widgets.length)
        expect(parseLayout(layout)).toEqual(layout)
      }
    }
  })

  it('Overzicht keeps the standard widgets and adds the useful extras', () => {
    const standard = defaultDashboard(state, 'personal')
    const { widgets } = presetDashboard(state, 'personal', 'overzicht')
    expect(widgets.slice(0, standard.widgets.length)).toEqual(standard.widgets)
    expect(widgets).toContain('weather')
    expect(widgets).toContain('goals')
  })

  it('Compact makes every widget one cell, except the wide ones', () => {
    const { widgets, layout } = presetDashboard(state, 'personal', 'compact')
    for (const id of widgets) {
      const size = sizeOf(layout, id, 'personal')
      if (id === 'today') expect(size).toEqual({ w: 6, h: 1 })
      else if (id === 'agenda_week') expect(size).toEqual({ w: 3, h: 1 })
      else if (id === 'deadlines') expect(size).toEqual({ w: 2, h: 1 })
      else expect(size).toEqual({ w: 1, h: 1 })
    }
  })

  it('Focus keeps a short list and starts with your day', () => {
    const { widgets } = presetDashboard(state, 'personal', 'focus')
    expect(widgets[0]).toBe('today')
    expect(widgets.length).toBeLessThanOrEqual(8)
    expect(widgets).not.toContain('finance')
  })

  it('Focus leaves out the lesson widget for someone who works', () => {
    const working = { ...state, about: { ...state.about, role: 'werk' as never } }
    expect(presetDashboard(working, 'school', 'focus').widgets).not.toContain('next_class')
  })
})
