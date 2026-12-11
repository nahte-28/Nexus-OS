/**
 * Dashboard presets: ready-made arrangements you pick with one click in "Indeling aanpassen", next
 * to the standard one. A preset only returns widgets, sizes and hidden widgets for a profile; the
 * web app saves it (with undo) and nothing changes a dashboard by itself.
 */
import { setSize, type WidgetLayout } from './dashboardLayout'
import { defaultDashboard, type Profile, type ProfileId, type ProfilesState, type WidgetId } from './profiles'

export type DashboardPresetId = 'overzicht' | 'compact' | 'focus'

export interface DashboardPreset {
  id: DashboardPresetId
  label: string
  description: string
}

export const DASHBOARD_PRESETS: readonly DashboardPreset[] = [
  { id: 'overzicht', label: 'Overzicht', description: 'Alles wat nuttig is: je dag, de week, deadlines, weer, doelen en gewoontes' },
  { id: 'compact', label: 'Compact', description: 'Alle widgets klein, zodat je zoveel mogelijk in één blik ziet' },
  { id: 'focus', label: 'Focus', description: 'Alleen je dag, de week, deadlines, focus en gewoontes: weinig afleiding' },
]

type Arrangement = Pick<Profile, 'widgets' | 'layout' | 'hiddenOn'>

/** Widgets Overzicht adds when the profile does not have them yet (the school ones stay with the standard). */
const OVERVIEW_EXTRAS: WidgetId[] = ['weather', 'habits', 'goals', 'focus_meter', 'notifications', 'notes']

/** What Focus keeps, in reading order. */
const FOCUS_WIDGETS: WidgetId[] = ['today', 'agenda_week', 'deadlines', 'next_class', 'focus_meter', 'habits', 'goals', 'quick_note']

/** Compact: one cell each, except the two wide ones that only read well wide. */
const COMPACT_SIZES: Partial<Record<WidgetId, { w: number; h: number }>> = {
  today: { w: 6, h: 1 },
  agenda_week: { w: 3, h: 1 },
  deadlines: { w: 2, h: 1 },
}

function sizesFor(widgets: WidgetId[], profile: ProfileId, size: (id: WidgetId) => { w: number; h: number } | undefined): WidgetLayout {
  let layout: WidgetLayout = {}
  for (const id of widgets) {
    const s = size(id)
    if (s) layout = setSize(layout, id, s, profile)
  }
  return layout
}

/** The widgets, sizes and hidden widgets a preset gives one profile; the profile's own apps decide what shows. */
export function presetDashboard(state: ProfilesState, profile: ProfileId, preset: DashboardPresetId): Arrangement {
  const standard = defaultDashboard(state, profile)
  switch (preset) {
    case 'overzicht': {
      const widgets = [...standard.widgets, ...OVERVIEW_EXTRAS.filter((w) => !standard.widgets.includes(w))]
      return { widgets, layout: {}, hiddenOn: {} }
    }
    case 'compact': {
      const widgets = [...standard.widgets]
      return { widgets, layout: sizesFor(widgets, profile, (id) => COMPACT_SIZES[id] ?? { w: 1, h: 1 }), hiddenOn: {} }
    }
    case 'focus': {
      const widgets = FOCUS_WIDGETS.filter((w) => w !== 'next_class' || standard.widgets.includes(w))
      return { widgets, layout: {}, hiddenOn: {} }
    }
  }
}
