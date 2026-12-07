// Knop- en schakelaareffecten (Dashboard 2.0, fase 5): wat je voelt als je op een knop drukt of een
// schakelaar omzet. Eén effect tegelijk, per toestel gekozen; pure keuzelogica, de stijl zit in de web-app.

export const BUTTON_EFFECTS = [
  { id: 'magnetic', label: 'Magnetisch', group: 'Hover' },
  { id: 'liquid', label: 'Vloeiend vullen', group: 'Hover' },
  { id: 'press', label: '3D indrukken', group: 'Hover' },
  { id: 'morph', label: 'Vormen', group: 'Beweging' },
  { id: 'elastic', label: 'Veerkrachtig', group: 'Beweging' },
  { id: 'chase', label: 'Lopende rand', group: 'Beweging' },
  { id: 'roll', label: 'Tekst rollen', group: 'Onthullen' },
  { id: 'ripple', label: 'Rimpel', group: 'Onthullen' },
  { id: 'split', label: 'Openklappen', group: 'Onthullen' },
  { id: 'spotlight', label: 'Spotlight', group: 'Feedback' },
  { id: 'progress', label: 'Voortgang', group: 'Feedback' },
  { id: 'success', label: 'Gelukt', group: 'Feedback' },
] as const

export const SWITCH_EFFECTS = [
  { id: 'elastic', label: 'Veerkrachtig' },
  { id: 'liquid', label: 'Vloeiend' },
  { id: 'rocker', label: '3D wip' },
] as const

export type ButtonEffect = (typeof BUTTON_EFFECTS)[number]['id']
export type SwitchEffect = (typeof SWITCH_EFFECTS)[number]['id']

export interface FxSettings {
  /** Applies to the main (accent) buttons; null = no effect. */
  button: ButtonEffect | null
  /** Applies to every switch; null = no effect. */
  toggle: SwitchEffect | null
}

export const DEFAULT_FX: FxSettings = { button: 'press', toggle: 'elastic' }

export const isButtonEffect = (v: unknown): v is ButtonEffect => BUTTON_EFFECTS.some((e) => e.id === v)
export const isSwitchEffect = (v: unknown): v is SwitchEffect => SWITCH_EFFECTS.some((e) => e.id === v)

/** Tolerant of old or broken data: unknown values fall back to the default, "off" is kept as null. */
export function parseFx(raw: unknown): FxSettings {
  if (typeof raw !== 'object' || raw === null) return { ...DEFAULT_FX }
  const r = raw as Record<string, unknown>
  const pick = <T>(v: unknown, ok: (x: unknown) => x is T, fallback: T | null): T | null => (v === null || v === 'off' ? null : ok(v) ? v : fallback)
  return { button: pick(r.button, isButtonEffect, DEFAULT_FX.button), toggle: pick(r.toggle, isSwitchEffect, DEFAULT_FX.toggle) }
}
