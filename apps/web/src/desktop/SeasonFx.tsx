import { useMemo } from 'react'
import { particles } from '@nexus/core'
import { SnowPlay } from './SnowPlay'
import { useSeason } from './seasonSetting'

/**
 * The shapes of the season's theme on the desktop: snow at Christmas, hearts at Valentine, eggs at
 * Easter and so on. Snow also piles up along the bottom edge, growing for a couple of minutes after you open NEXUS. They fall (or rise) slowly over the dashboard, under the windows. Only
 * transform moves (CSS animation, see .nx-flake); with "reduce motion" they stand still, like stars.
 */
export function SeasonFx({ quiet = false }: { quiet?: boolean }) {
  const season = useSeason()
  const id = season?.id
  const items = useMemo(() => (season ? particles(season, quiet ? Math.ceil(season.count / 2) : season.count) : []), [id, quiet]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!season) return null
  return (
    <>
      <div aria-hidden data-testid="season-fx" data-season={season.id} data-quiet={quiet ? 'true' : undefined} className="nx-snow">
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
        {season.pile && quiet && (
          <svg className="nx-pile" data-testid="season-pile" viewBox="0 0 1000 40" preserveAspectRatio="none" focusable="false">
            <path d="M0 40 L0 22 Q60 8 120 20 T240 18 T360 22 T480 16 T600 21 T720 17 T840 22 T960 18 L1000 20 L1000 40 Z" vectorEffect="non-scaling-stroke" />
          </svg>
        )}
      </div>
      {season.pile && !quiet && <SnowPlay />}
    </>
  )
}
