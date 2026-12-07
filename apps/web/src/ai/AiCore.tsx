import { useEffect, useRef } from 'react'
import type { AiCoreState } from '@nexus/core'
import { meterVoice } from './voiceMeter'

const ANGLES = [0, 60, 120, 180, 240, 300]
const at = (deg: number, r: number) => {
  const a = ((deg - 90) * Math.PI) / 180
  return { x: Math.round(Math.cos(a) * r * 100) / 100, y: Math.round(Math.sin(a) * r * 100) / 100 }
}

function calm(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/**
 * AI-kern: NEXUS AI as a small circuit board around a copper heart. It rests when idle, its traces
 * turn while it thinks, the heart beats while it reads aloud and grows with your voice while it
 * listens. Decoration only: the status line next to it says the same in words.
 */
export function AiCore({
  state,
  size = 40,
  className = '',
  meter = false,
}: {
  state: AiCoreState
  size?: number
  className?: string
  /** Let the heart follow your voice. Opens a second tap on the microphone, which can silence the browser's own recognition on a phone, so only one core asks for it and only with an engine that allows it. */
  meter?: boolean
}) {
  const ref = useRef<SVGSVGElement>(null)

  useEffect(() => {
    const el = ref.current
    if (!el || !meter || state !== 'listening' || calm()) return
    return meterVoice((level) => el.style.setProperty('--nx-level', String(level)))
  }, [state, meter])

  return (
    <svg
      ref={ref}
      viewBox="-50 -50 100 100"
      width={size}
      height={size}
      className={`nx-core shrink-0 ${className}`}
      data-state={state}
      aria-hidden="true"
    >
      <circle className="nx-core-glow" r="20" />
      <g className="nx-core-outer">
        <circle r="44" className="nx-core-ring" strokeDasharray="20 5 4 5" />
        {ANGLES.map((deg) => {
          const p = at(deg, 44)
          return <circle key={deg} cx={p.x} cy={p.y} r="2.6" className="nx-core-node" />
        })}
      </g>
      <g className="nx-core-inner">
        <circle r="31" className="nx-core-ring" strokeDasharray="2 5" />
        {ANGLES.map((deg) => {
          const a = at(deg + 30, 19)
          const b = at(deg + 30, 31)
          return <line key={deg} x1={a.x} y1={a.y} x2={b.x} y2={b.y} className="nx-core-trace" />
        })}
      </g>
      <circle className="nx-core-heart" r="12" />
    </svg>
  )
}
