import { useMemo } from 'react'
import { particles } from '@nexus/core'
import { useSeason } from './seasonSetting'

/**
 * The shapes of the season's theme on the desktop: snow at Christmas, hearts at Valentine, eggs at
 * Easter and so on. They fall (or rise) slowly over the dashboard, under the windows. Only
 * transform moves (CSS animation, see .nx-flake); with "reduce motion" they stand still, like stars.
 */
export function SeasonFx({ quiet = false }: { quiet?: boolean }) {
  const season = useSeason()
  const id = season?.id
  const items = useMemo(() => (season ? particles(season, quiet ? Math.ceil(season.count / 2) : season.count) : []), [id, quiet]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!season) return null
  return (
    <div aria-hidden data-testid="season-fx" data-season={season.id} className="nx-snow">
      {items.map((p, i) => (
        <span
          key={i}
          className="nx-flake"
          data-shape={season.shape}
          data-rise={season.rise ? 'true' : undefined}
          data-pale={p.color === '#ffffff' ? 'true' : undefined}
          style={
            {
              left: `${p.x}%`,
              width: p.size,
              height: season.shape === 'egg' ? Math.round(p.size * 1.3) : season.shape === 'confetti' ? Math.round(p.size * 0.5) : p.size,
              opacity: p.opacity,
              '--c': p.color,
              '--d': `${p.duration}s`,
              '--delay': `${p.delay}s`,
              '--drift': `${p.drift}px`,
              '--spin': `${p.spin}deg`,
              '--y': `${p.y}vh`,
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  )
}
