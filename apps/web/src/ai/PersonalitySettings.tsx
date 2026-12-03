import { useState } from 'react'
import { AI_EXTRA_MAX, AI_NAME_MAX, AI_STYLES, type AiStyle } from '@nexus/core'
import { personalityStore, usePersonality } from './personality'

const input = 'rounded-md border border-nx-border bg-nx-surface px-2 py-1.5 outline-none'

/** How NEXUS AI talks: a style, how it calls you, and a wish of your own. Only the way it talks. */
export function PersonalitySettings() {
  const personality = usePersonality()
  const [name, setName] = useState(personality.name)
  const [extra, setExtra] = useState(personality.extra)
  return (
    <fieldset className="space-y-2">
      <legend className="mb-1 font-medium">Persoonlijkheid</legend>
      <p className="text-xs text-nx-muted">Hoe NEXUS AI praat. Het verandert niets aan wat hij mag doen. Geldt voor dit apparaat.</p>
      {(Object.keys(AI_STYLES) as AiStyle[]).map((id) => (
        <label key={id} className="flex items-start gap-2">
          <input type="radio" name="ai-style" checked={personality.style === id} onChange={() => personalityStore.set({ style: id })} className="mt-1 accent-[var(--nx-accent)]" />
          <span>
            <span className="font-medium">{AI_STYLES[id].title}</span>
            <span className="block text-xs text-nx-muted">{AI_STYLES[id].description}</span>
          </span>
        </label>
      ))}
      <label className="flex flex-col gap-1 text-xs text-nx-muted">
        Hoe NEXUS AI je noemt
        <input className={input} value={name} maxLength={AI_NAME_MAX} placeholder="Bv. Ethan" onChange={(e) => setName(e.target.value)} onBlur={() => personalityStore.set({ name })} />
      </label>
      <label className="flex flex-col gap-1 text-xs text-nx-muted">
        Een eigen wens over zijn stijl
        <textarea className={input} rows={2} value={extra} maxLength={AI_EXTRA_MAX} placeholder="Bv. gebruik geen emoji" onChange={(e) => setExtra(e.target.value)} onBlur={() => personalityStore.set({ extra })} />
      </label>
    </fieldset>
  )
}
