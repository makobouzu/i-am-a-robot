/** Original pictograms for the image grid (drawn here; no photos, no third-party assets). */

const S = { fill: "none", stroke: "currentColor", strokeWidth: 3.2, strokeLinecap: "round", strokeLinejoin: "round" } as const;

export const ICONS: Record<string, () => React.ReactElement> = {
  light: () => (
    <g>
      <rect x="38" y="14" width="24" height="56" rx="5" {...S} />
      <circle cx="50" cy="27" r="6" fill="currentColor" />
      <circle cx="50" cy="42" r="6" {...S} />
      <circle cx="50" cy="57" r="6" {...S} />
      <line x1="50" y1="70" x2="50" y2="90" {...S} />
    </g>
  ),
  bike: () => (
    <g>
      <circle cx="28" cy="64" r="15" {...S} />
      <circle cx="72" cy="64" r="15" {...S} />
      <path d="M28 64 L44 40 L62 40 L72 64 M44 40 L52 64 L62 40 M40 32 L50 32 M62 40 L60 30 L68 30" {...S} />
    </g>
  ),
  car: () => (
    <g>
      <path d="M14 62 L18 46 Q22 38 32 38 L64 38 Q72 38 78 46 L86 54 Q90 56 90 62 L90 66 L14 66 Z" {...S} />
      <path d="M30 38 L34 48 L70 48 L66 38" {...S} />
      <circle cx="30" cy="68" r="8" fill="currentColor" />
      <circle cx="72" cy="68" r="8" fill="currentColor" />
    </g>
  ),
  tree: () => (
    <g>
      <path d="M50 14 L74 50 L60 50 L78 72 L22 72 L40 50 L26 50 Z" {...S} />
      <line x1="50" y1="72" x2="50" y2="88" {...S} />
    </g>
  ),
  house: () => (
    <g>
      <path d="M18 48 L50 20 L82 48" {...S} />
      <path d="M26 42 L26 82 L74 82 L74 42" {...S} />
      <rect x="44" y="58" width="12" height="24" {...S} />
    </g>
  ),
  hydrant: () => (
    <g>
      <path d="M38 34 Q38 20 50 20 Q62 20 62 34 Z" {...S} />
      <rect x="34" y="34" width="32" height="8" {...S} />
      <path d="M38 42 L38 80 L62 80 L62 42" {...S} />
      <path d="M38 54 L30 54 L30 62 L38 62 M62 54 L70 54 L70 62 L62 62" {...S} />
      <line x1="30" y1="84" x2="70" y2="84" {...S} />
    </g>
  ),
  boat: () => (
    <g>
      <path d="M16 62 L84 62 L74 78 L26 78 Z" {...S} />
      <path d="M50 18 L50 62 M50 22 L74 54 L50 54" {...S} />
      <path d="M12 86 Q22 82 32 86 T52 86 T72 86 T92 86" {...S} />
    </g>
  ),
  bench: () => (
    <g>
      <line x1="16" y1="46" x2="84" y2="46" {...S} />
      <line x1="16" y1="58" x2="84" y2="58" {...S} />
      <path d="M24 46 L24 82 M76 46 L76 82 M16 66 L84 66" {...S} />
    </g>
  ),
};

/** upright-sensitive figure for the rotation test: a person under a tree on the ground */
export function UprightFigure() {
  return (
    <g>
      <line x1="10" y1="84" x2="90" y2="84" {...S} />
      <path d="M70 84 L70 52 M70 18 L84 46 L56 46 Z" {...S} />
      <circle cx="32" cy="34" r="7" {...S} />
      <path d="M32 41 L32 62 M32 62 L24 84 M32 62 L40 84 M20 50 L44 50" {...S} />
    </g>
  );
}
