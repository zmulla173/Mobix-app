/**
 * Procedural topographic contour line generator (1440×900 SVG):
 * - 3-octave deterministic value-noise field (scales 260, 120, 55 px; weights .65/.25/.10)
 * - 12 px marching-squares grid across iso levels 0.30..0.80 step 0.03
 * - Edge-weighted transparency keeping the center crisp and edges denser (#9AA0A6)
 */

const W = 1440;
const H = 900;
const STEP = 12;

function hash2D(ix: number, iy: number): number {
  const n = Math.sin(ix * 127.1 + iy * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function smoothstep(t: number): number {
  return t * t * (3 - 2 * t);
}

function valueNoise(x: number, y: number, scale: number): number {
  const gx = x / scale;
  const gy = y / scale;
  const x0 = Math.floor(gx);
  const y0 = Math.floor(gy);
  const sx = smoothstep(gx - x0);
  const sy = smoothstep(gy - y0);

  const n00 = hash2D(x0, y0);
  const n10 = hash2D(x0 + 1, y0);
  const n01 = hash2D(x0, y0 + 1);
  const n11 = hash2D(x0 + 1, y0 + 1);

  const nx0 = n00 + (n10 - n00) * sx;
  const nx1 = n01 + (n11 - n01) * sx;
  return nx0 + (nx1 - nx0) * sy;
}

function fieldNoise(x: number, y: number): number {
  return (
    valueNoise(x, y, 260) * 0.65 +
    valueNoise(x, y, 120) * 0.25 +
    valueNoise(x, y, 55) * 0.1
  );
}

function interp(
  x1: number,
  y1: number,
  v1: number,
  x2: number,
  y2: number,
  v2: number,
  iso: number
): [number, number] {
  const denom = v2 - v1;
  const t = Math.abs(denom) < 1e-6 ? 0.5 : (iso - v1) / denom;
  return [x1 + (x2 - x1) * t, y1 + (y2 - y1) * t];
}

// Lookup of edge pairs per marching-squares 4-bit case (TL=8, TR=4, BR=2, BL=1)
// Edges: 0=top, 1=right, 2=bottom, 3=left
const MS_TABLE: ReadonlyArray<ReadonlyArray<[number, number]>> = [
  [],
  [[3, 2]],
  [[2, 1]],
  [[3, 1]],
  [[0, 1]],
  [[0, 3], [2, 1]],
  [[0, 2]],
  [[3, 0]],
  [[3, 0]],
  [[0, 2]],
  [[0, 1], [3, 2]],
  [[0, 1]],
  [[3, 1]],
  [[2, 1]],
  [[3, 2]],
  [],
];

let cachedDataUrl: string | null = null;

export function getContourSvgDataUrl(): string {
  if (cachedDataUrl) return cachedDataUrl;

  const cols = Math.floor(W / STEP) + 1;
  const rows = Math.floor(H / STEP) + 1;
  const grid = new Float32Array(cols * rows);

  for (let r = 0; r < rows; r += 1) {
    const y = r * STEP;
    for (let c = 0; c < cols; c += 1) {
      grid[r * cols + c] = fieldNoise(c * STEP, y);
    }
  }

  const buckets: [string[], string[], string[], string[]] = [[], [], [], []];

  for (let lvlIdx = 0; lvlIdx <= 16; lvlIdx += 1) {
    const iso = 0.3 + lvlIdx * 0.03;
    for (let r = 0; r < rows - 1; r += 1) {
      const y0 = r * STEP;
      const y1 = y0 + STEP;
      for (let c = 0; c < cols - 1; c += 1) {
        const x0 = c * STEP;
        const x1 = x0 + STEP;

        const tl = grid[r * cols + c];
        const tr = grid[r * cols + c + 1];
        const br = grid[(r + 1) * cols + c + 1];
        const bl = grid[(r + 1) * cols + c];

        const code =
          (tl >= iso ? 8 : 0) |
          (tr >= iso ? 4 : 0) |
          (br >= iso ? 2 : 0) |
          (bl >= iso ? 1 : 0);

        const segs = MS_TABLE[code];
        if (!segs || segs.length === 0) continue;

        const edgePoint = (edge: number): [number, number] => {
          if (edge === 0) return interp(x0, y0, tl, x1, y0, tr, iso);
          if (edge === 1) return interp(x1, y0, tr, x1, y1, br, iso);
          if (edge === 2) return interp(x0, y1, bl, x1, y1, br, iso);
          return interp(x0, y0, tl, x0, y1, bl, iso);
        };

        for (const [eA, eB] of segs) {
          const [ax, ay] = edgePoint(eA);
          const [bx, by] = edgePoint(eB);
          const mx = (ax + bx) * 0.5;
          const my = (ay + by) * 0.5;
          const dx = (mx - W * 0.5) / (W * 0.5);
          const dy = (my - H * 0.5) / (H * 0.5);
          const raw = (Math.max(Math.abs(dx) * 1.05, Math.abs(dy) * 0.6) - 0.35) / 0.5;
          const w = Math.max(0, Math.min(1, raw));
          if (w <= 0.05) continue;

          const bucketIdx = w < 0.28 ? 0 : w < 0.52 ? 1 : w < 0.76 ? 2 : 3;
          buckets[bucketIdx].push(
            `M${ax.toFixed(1)} ${ay.toFixed(1)}L${bx.toFixed(1)} ${by.toFixed(1)}`
          );
        }
      }
    }
  }

  const opacities = ['0.18', '0.36', '0.55', '0.75'] as const;
  const groups = buckets
    .map(
      (paths, idx) =>
        `<g stroke-opacity="${opacities[idx]}"><path d="${paths.join('')}"/></g>`
    )
    .join('');

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1440 900" preserveAspectRatio="none" fill="none" stroke="#9AA0A6" stroke-width="1" stroke-linecap="round">${groups}</svg>`;

  if (typeof window !== 'undefined' && typeof window.btoa === 'function') {
    cachedDataUrl = `data:image/svg+xml;base64,${window.btoa(svg)}`;
  } else {
    cachedDataUrl = `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
  }
  return cachedDataUrl;
}
