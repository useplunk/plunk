import {ink, tint} from '../lib/tone';

// Ink and its pale tint. A short, hand-picked list rather than any hue on the wheel, so no account
// ends up neon or muddy.
const TONES = [
  ['#2563eb', '#e8efff'],
  ['#0d9488', '#e0f4f1'],
  ['#16a34a', '#e6f5ea'],
  ['#ca8a04', '#fbf3dc'],
  ['#ea580c', '#fdeee4'],
  ['#dc2626', '#fde9e9'],
  ['#db2777', '#fce8f1'],
  ['#9333ea', '#f3e9fd'],
  ['#4f46e5', '#ebeafd'],
  ['#0891b2', '#e1f3f8'],
  ['#525252', '#efefef'],
] as const;

// Dot opacities, light to dark. A few fixed steps read as deliberate shading; a continuous ramp
// reads as blur.
const SHADES = [0.14, 0.3, 0.5, 0.72, 1];

/** FNV-1a: a stable 32-bit hash, so a seed always draws the same avatar. */
function hash(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** xorshift32: a small seeded generator, so the shape is the same on every render. */
function random(seed: number) {
  let x = seed || 1;
  return () => {
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    return (x >>> 0) / 4294967296;
  };
}

/**
 * A smooth field over the unit square: three soft blobs (the last one sometimes carved out) and a
 * gentle slope, placed by the seed. Dots sample it, so the same shape appears however dense the
 * grid is.
 */
function field(h: number) {
  const r = random(h);
  const blobs = Array.from({length: 3}, (_, i) => ({
    x: 0.15 + r() * 0.7,
    y: 0.15 + r() * 0.7,
    radius: 0.18 + r() * 0.25,
    weight: i === 2 && r() < 0.5 ? -0.8 : 0.6 + r() * 0.5,
  }));
  const angle = r() * Math.PI * 2;
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);

  return (x: number, y: number) => {
    let v = ((x - 0.5) * dx + (y - 0.5) * dy) * 0.5 + 0.15;
    for (const blob of blobs) {
      const d = Math.hypot(x - blob.x, y - blob.y) / blob.radius;
      v += blob.weight * Math.exp(-d * d);
    }
    return v;
  };
}

/**
 * A generated avatar in the halftone style: a grid of small dots in shades of one colour on a pale
 * tint of it, drawing a soft shape derived from the seed (an email). Every account gets a stable,
 * distinct picture without storing one.
 */
export function Avatar({seed, size, className}: {seed: string; size: number; className?: string}) {
  const h = hash(seed);
  const [tone, paleTone] = TONES[h % TONES.length] ?? TONES[0];
  const sample = field(h >>> 3);

  // Fewer, larger dots when small, so the sidebar avatar stays a texture rather than a smudge.
  const count = size <= 24 ? 7 : size <= 36 ? 11 : size <= 64 ? 13 : 17;
  const pitch = 100 / count;
  // Dots stay well inside the circle: this also drops the lone dot an odd grid leaves at the
  // top, bottom and sides, so the outline reads as round.
  const limit = 50 - pitch * 0.8;

  const points: {cx: number; cy: number; value: number}[] = [];
  for (let row = 0; row < count; row++) {
    for (let col = 0; col < count; col++) {
      const cx = (col + 0.5) * pitch;
      const cy = (row + 0.5) * pitch;
      if (Math.hypot(cx - 50, cy - 50) > limit) continue;
      points.push({cx, cy, value: sample(cx / 100, cy / 100)});
    }
  }

  // Shades go by rank, not by value: every avatar uses each shade on an equal share of its dots,
  // so none comes out all dark or all faint.
  const ranks = new Map(
    points
      .map((point, index) => [index, point.value] as const)
      .sort((a, b) => a[1] - b[1])
      .map(([index], rank) => [index, rank]),
  );

  const dots = points.map(({cx, cy}, index) => {
    const level = Math.floor(((ranks.get(index) ?? 0) / points.length) * SHADES.length);
    const t = level / (SHADES.length - 1);
    // As in print halftone, darker dots are also larger.
    return (
      <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r={pitch * (0.2 + 0.16 * t)} fill={ink(tone)} fillOpacity={SHADES[level]} />
    );
  });

  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden className={className} style={{flexShrink: 0}}>
      <circle cx="50" cy="50" r="50" fill={tint(tone, paleTone)} />
      {dots}
    </svg>
  );
}
