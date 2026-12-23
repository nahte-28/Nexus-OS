import { useMemo } from 'react'
import { snowflakes } from '@nexus/core'
import { useChristmas } from './christmasSetting'

/**
 * Snow on the desktop (Christmas theme): a few dozen small flakes that fall slowly over the
 * dashboard, under the windows. Only transform moves (CSS animation, see .nx-flake); with "reduce
 * motion" the flakes stand still, like stars.
 */
export function Snow({ quiet = false }: { quiet?: boolean }) {
  const on = useChristmas()
  const flakes = useMemo(() => snowflakes(quiet ? 22 : 46), [quiet])
  if (!on) return null
  return (
    <div aria-hidden data-testid="snow" className="nx-snow">
      {flakes.map((f, i) => (
        <span
          key={i}
          className="nx-flake"
          style={
            {
              left: `${f.x}%`,
              width: f.size,
              height: f.size,
              opacity: f.opacity,
              '--d': `${f.duration}s`,
              '--delay': `${f.delay}s`,
              '--drift': `${f.drift}px`,
              '--y': `${f.y}vh`,
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  )
}
