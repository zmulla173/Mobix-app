import * as THREE from 'three';
import type { Phone3DFinishConfig } from './types.ts';

function configureTexture(
  canvas: HTMLCanvasElement,
  anisotropy: number,
  isColor: boolean
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = Math.max(1, anisotropy);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates an editorial high-resolution OLED lockscreen wallpaper texture
 * tailored to each flagship's colorway and camera cutout archetype.
 */
export function createOledScreenTexture(
  config: Phone3DFinishConfig,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const w = config.archetype === 'fold-dual' ? 768 : 512;
  const h = config.archetype === 'fold-dual' ? 920 : 1056;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return configureTexture(canvas, maxAnisotropy, true);

  // Base vertical gradient
  const bg = ctx.createLinearGradient(0, 0, w * 0.4, h);
  bg.addColorStop(0, config.screenGradA);
  bg.addColorStop(0.55, config.screenGradB);
  bg.addColorStop(1, config.screenGradA);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Sculpted studio light ribbons across OLED glass
  const orb1 = ctx.createRadialGradient(
    w * 0.25,
    h * 0.46,
    w * 0.04,
    w * 0.25,
    h * 0.46,
    w * 0.72
  );
  orb1.addColorStop(0, `${config.screenGlow}66`);
  orb1.addColorStop(0.45, `${config.screenGlow}20`);
  orb1.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = orb1;
  ctx.fillRect(0, 0, w, h);

  const orb2 = ctx.createRadialGradient(
    w * 0.82,
    h * 0.74,
    w * 0.05,
    w * 0.82,
    h * 0.74,
    w * 0.65
  );
  orb2.addColorStop(0, `${config.accentColor}44`);
  orb2.addColorStop(0.5, `${config.accentColor}12`);
  orb2.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = orb2;
  ctx.fillRect(0, 0, w, h);

  // Minimalist diagonal satin arcs evoking industrial glass hardware
  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 6; i += 1) {
    ctx.beginPath();
    ctx.ellipse(
      w * 0.5,
      h * 0.72,
      w * (0.28 + i * 0.13),
      h * (0.2 + i * 0.085),
      -0.32,
      0,
      Math.PI * 2
    );
    ctx.stroke();
  }
  ctx.restore();

  // Subtle metallic fold seam for the dual OLED foldable
  if (config.archetype === 'fold-dual') {
    const seam = ctx.createLinearGradient(w * 0.485, 0, w * 0.515, 0);
    seam.addColorStop(0, 'rgba(0,0,0,0)');
    seam.addColorStop(0.5, 'rgba(0,0,0,0.34)');
    seam.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = seam;
    ctx.fillRect(w * 0.485, 0, w * 0.03, h);
  }

  // Soft bottom vignette for crisp legibility
  const vig = ctx.createLinearGradient(0, h * 0.75, 0, h);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(0,0,0,0.45)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, h * 0.75, w, h * 0.25);

  // Top status bar
  ctx.fillStyle = `${config.screenInk}cc`;
  ctx.font = `600 ${Math.round(w * 0.036)}px "IBM Plex Mono", monospace`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText('5G', w * 0.075, h * 0.052);

  // Battery glyph top right
  const bw = w * 0.085;
  const bh = h * 0.02;
  const bx = w - w * 0.075 - bw;
  const by = h * 0.052 - bh * 0.5;
  ctx.strokeStyle = `${config.screenInk}cc`;
  ctx.lineWidth = 2;
  ctx.strokeRect(bx, by, bw, bh);
  ctx.fillStyle = config.screenInk;
  ctx.fillRect(bx + 3, by + 3, (bw - 6) * 0.86, bh - 6);
  ctx.fillRect(bx + bw + 2, by + bh * 0.28, 3, bh * 0.44);

  // Camera cutout
  ctx.fillStyle = '#050608';
  if (config.archetype === 'slab-triple') {
    const pillW = w * 0.28;
    const pillH = h * 0.032;
    const px = (w - pillW) * 0.5;
    const py = h * 0.036;
    ctx.beginPath();
    ctx.roundRect(px, py, pillW, pillH, pillH * 0.5);
    ctx.fill();
  } else {
    const cx = config.archetype === 'fold-dual' ? w * 0.75 : w * 0.5;
    ctx.beginPath();
    ctx.arc(cx, h * 0.048, w * 0.021, 0, Math.PI * 2);
    ctx.fill();
  }

  // Editorial Lockscreen Date & Time
  ctx.textAlign = 'center';
  ctx.fillStyle = `${config.screenInk}aa`;
  ctx.font = `600 ${Math.round(w * 0.033)}px "IBM Plex Mono", monospace`;
  ctx.fillText(config.brandTag, w * 0.5, h * 0.165);

  ctx.fillStyle = config.screenInk;
  ctx.font = `700 ${Math.round(w * 0.21)}px "Unbounded", system-ui, sans-serif`;
  ctx.fillText(config.clockTime, w * 0.5, h * 0.285);

  // Subtle hardware readout line
  ctx.fillStyle = `${config.screenInk}c8`;
  ctx.font = `600 ${Math.round(w * 0.034)}px "DM Sans", system-ui, sans-serif`;
  ctx.fillText(config.modelTag, w * 0.5, h * 0.375);

  // Clean minimalist floating widget card (non-blur)
  const cw = w * 0.76;
  const ch = h * 0.095;
  const cx = (w - cw) * 0.5;
  const cy = h * 0.74;
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(cx, cy, cw, ch, 22);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = config.accentColor;
  ctx.beginPath();
  ctx.arc(cx + 34, cy + ch * 0.5, 8, 0, Math.PI * 2);
  ctx.fill();

  ctx.textAlign = 'left';
  ctx.fillStyle = config.screenInk;
  ctx.font = `600 ${Math.round(w * 0.03)}px "IBM Plex Mono", monospace`;
  ctx.fillText('MOBIX CERTIFIED', cx + 56, cy + ch * 0.38);
  ctx.fillStyle = `${config.screenInk}99`;
  ctx.font = `500 ${Math.round(w * 0.027)}px "IBM Plex Mono", monospace`;
  ctx.fillText(config.specChip, cx + 56, cy + ch * 0.66);

  // Home gesture bar
  const hw = w * 0.34;
  ctx.fillStyle = `${config.screenInk}cc`;
  ctx.beginPath();
  ctx.roundRect((w - hw) * 0.5, h * 0.945, hw, 6, 3);
  ctx.fill();

  return configureTexture(canvas, maxAnisotropy, true);
}

/**
 * Generates paired subtle surface color & bump maps for backplates
 * (brushed metal grain, mineral pebble texture, porcelain luster, matte frosted glass).
 */
export function createBackplateTextures(
  config: Phone3DFinishConfig,
  maxAnisotropy: number
): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const size = 512;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cctx = colorCanvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bctx = bumpCanvas.getContext('2d');

  if (cctx && bctx) {
    // Base tonal gradient
    const g = cctx.createLinearGradient(0, 0, size, size);
    g.addColorStop(0, config.backColor);
    g.addColorStop(0.5, config.backAccentHex);
    g.addColorStop(1, config.backColor);
    cctx.fillStyle = g;
    cctx.fillRect(0, 0, size, size);

    bctx.fillStyle = '#808080';
    bctx.fillRect(0, 0, size, size);

    // Deterministic pseudo-random grain so renders stay consistent across loads
    let seed = 1337;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    if (config.backPattern === 'brushed') {
      for (let y = 0; y < size; y += 2) {
        const shade = Math.round(118 + (rand() - 0.5) * 28);
        bctx.fillStyle = `rgb(${shade},${shade},${shade})`;
        bctx.fillRect(0, y, size, 1);

        cctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.03)';
        cctx.fillRect(0, y, size, 1);
      }
    } else if (config.backPattern === 'mineral') {
      // Tactile leather/mineral grain
      for (let i = 0; i < 6500; i += 1) {
        const x = rand() * size;
        const y = rand() * size;
        const r = 1 + rand() * 2.1;
        const v = Math.round(92 + rand() * 74);
        bctx.fillStyle = `rgba(${v},${v},${v},0.45)`;
        bctx.beginPath();
        bctx.arc(x, y, r, 0, Math.PI * 2);
        bctx.fill();

        cctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.032)' : 'rgba(0,0,0,0.045)';
        cctx.beginPath();
        cctx.arc(x, y, r * 0.85, 0, Math.PI * 2);
        cctx.fill();
      }
    } else if (config.backPattern === 'ceramic') {
      // Subtle pearlescent glaze variation
      const swirl = cctx.createRadialGradient(size * 0.3, size * 0.25, 20, size * 0.5, size * 0.5, size * 0.85);
      swirl.addColorStop(0, 'rgba(255,255,255,0.34)');
      swirl.addColorStop(0.55, 'rgba(255,255,255,0.0)');
      swirl.addColorStop(1, 'rgba(0,0,0,0.06)');
      cctx.fillStyle = swirl;
      cctx.fillRect(0, 0, size, size);
    } else {
      // Satin micro-blasted glass / anodized aluminum
      for (let i = 0; i < 4200; i += 1) {
        const x = rand() * size;
        const y = rand() * size;
        const v = Math.round(115 + rand() * 26);
        bctx.fillStyle = `rgba(${v},${v},${v},0.35)`;
        bctx.fillRect(x, y, 2, 2);
        cctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.022)' : 'rgba(0,0,0,0.024)';
        cctx.fillRect(x, y, 2, 2);
      }
    }

    // Minimalist Mobix geometric mark on rear center-lower area
    cctx.save();
    cctx.translate(size * 0.5, size * 0.62);
    cctx.strokeStyle =
      config.backPattern === 'ceramic'
        ? 'rgba(17,17,17,0.22)'
        : 'rgba(255,255,255,0.34)';
    cctx.lineWidth = 4.5;
    cctx.beginPath();
    cctx.moveTo(-20, -20);
    cctx.lineTo(20, 20);
    cctx.moveTo(20, -20);
    cctx.lineTo(-20, 20);
    cctx.stroke();

    cctx.font = '700 22px "Unbounded", system-ui, sans-serif';
    cctx.fillStyle =
      config.backPattern === 'ceramic'
        ? 'rgba(17,17,17,0.24)'
        : 'rgba(255,255,255,0.36)';
    cctx.textAlign = 'center';
    cctx.fillText('MOBIX', 0, 58);
    cctx.restore();

    // Subtle magnetic wireless ring accent on rear center
    cctx.save();
    cctx.strokeStyle =
      config.backPattern === 'ceramic'
        ? 'rgba(180,140,80,0.22)'
        : 'rgba(255,255,255,0.12)';
    cctx.lineWidth = 3;
    cctx.beginPath();
    cctx.arc(size * 0.5, size * 0.56, 78, 0, Math.PI * 2);
    cctx.stroke();
    cctx.restore();
  }

  return {
    map: configureTexture(colorCanvas, maxAnisotropy, true),
    bumpMap: configureTexture(bumpCanvas, maxAnisotropy, false),
  };
}

/**
 * Generates an internal battery + copper wireless charging coil decal
 * visible during Exploded View inspection.
 */
export function createInternalsTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 512;
  const h = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Matte dark graphite PCB substrate
    ctx.fillStyle = '#14191d';
    ctx.fillRect(0, 0, w, h);

    // Subtle PCB trace grid
    ctx.strokeStyle = 'rgba(148,163,184,0.12)';
    ctx.lineWidth = 2;
    for (let x = 40; x < w; x += 36) {
      ctx.beginPath();
      ctx.moveTo(x, 40);
      ctx.lineTo(x, h - 40);
      ctx.stroke();
    }
    for (let y = 40; y < h; y += 44) {
      ctx.beginPath();
      ctx.moveTo(40, y);
      ctx.lineTo(w - 40, y);
      ctx.stroke();
    }

    // Upper logic board copper shield
    ctx.fillStyle = '#1d2730';
    ctx.beginPath();
    ctx.roundRect(42, 60, w - 84, 240, 22);
    ctx.fill();
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Processor SoC die
    ctx.fillStyle = '#263340';
    ctx.fillRect(w * 0.52, 118, 120, 120);
    ctx.strokeStyle = '#d97706';
    ctx.lineWidth = 3;
    ctx.strokeRect(w * 0.52, 118, 120, 120);
    ctx.fillStyle = '#f5b700';
    ctx.font = '700 22px "IBM Plex Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText('SoC', w * 0.52 + 60, 172);
    ctx.font = '500 14px "IBM Plex Mono", monospace';
    ctx.fillStyle = '#cbd5e1';
    ctx.fillText('3NM', w * 0.52 + 60, 198);

    // Lower battery cell housing
    ctx.fillStyle = '#1b2025';
    ctx.beginPath();
    ctx.roundRect(52, 336, w - 104, 520, 24);
    ctx.fill();
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Brushed copper wireless charging coil ring centered on battery
    ctx.save();
    const cx = w * 0.5;
    const cy = 590;
    for (let i = 0; i < 9; i += 1) {
      ctx.strokeStyle = i % 2 === 0 ? 'rgba(217, 148, 72, 0.85)' : 'rgba(180, 112, 48, 0.72)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(cx, cy, 88 + i * 8, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = '#f5b700';
    ctx.font = '600 16px "IBM Plex Mono", monospace';
    ctx.fillText('LI-ION CELL', cx, 420);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '500 14px "IBM Plex Mono", monospace';
    ctx.fillText('MAG-COIL ARRAY', cx, 780);
    ctx.restore();

    // Bottom haptic engine & speaker chamber
    ctx.fillStyle = '#202830';
    ctx.beginPath();
    ctx.roundRect(52, 878, w - 104, 86, 16);
    ctx.fill();
  }

  return configureTexture(canvas, maxAnisotropy, true);
}

/**
 * Generates high-contrast radial sapphire camera lens reflection texture so
 * every rear optic reads crisply even on dark or angled studio shots.
 */
export function createLensTexture(coatingHex: string, maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const cx = size * 0.5;
    const cy = size * 0.5;

    ctx.fillStyle = '#070a10';
    ctx.fillRect(0, 0, size, size);

    // Machined metallic outer step ring inside barrel
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(cx, cy, 116, 0, Math.PI * 2);
    ctx.stroke();

    // Concentric optical baffle grooves
    for (let r = 104; r >= 34; r -= 11) {
      ctx.strokeStyle = r % 22 === 0 ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.06)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Vivid anti-reflective multi-coated sapphire glass dome bloom
    const coat = ctx.createRadialGradient(cx - 20, cy - 22, 6, cx, cy, 86);
    coat.addColorStop(0, '#ffffffcc');
    coat.addColorStop(0.24, coatingHex);
    coat.addColorStop(0.55, '#132a4a');
    coat.addColorStop(0.85, `${coatingHex}66`);
    coat.addColorStop(1, '#04060b');
    ctx.fillStyle = coat;
    ctx.beginPath();
    ctx.arc(cx, cy, 86, 0, Math.PI * 2);
    ctx.fill();

    // Inner aperture iris
    ctx.fillStyle = '#030508';
    ctx.beginPath();
    ctx.arc(cx, cy, 28, 0, Math.PI * 2);
    ctx.fill();

    // Dual crisp studio catchlights
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.beginPath();
    ctx.ellipse(cx - 20, cy - 24, 15, 8, -0.52, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.beginPath();
    ctx.ellipse(cx + 22, cy + 20, 9, 5, -0.52, 0, Math.PI * 2);
    ctx.fill();
  }

  return configureTexture(canvas, maxAnisotropy, true);
}

/**
 * Soft elliptical ground contact shadow directly under the handset.
 * Replaces any circular glass halo with grounded studio depth.
 */
export function createContactShadowTexture(): THREE.CanvasTexture {
  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, w, h);
    const grad = ctx.createRadialGradient(w * 0.5, h * 0.5, 8, w * 0.5, h * 0.5, w * 0.46);
    grad.addColorStop(0, 'rgba(0,0,0,0.48)');
    grad.addColorStop(0.45, 'rgba(0,0,0,0.22)');
    grad.addColorStop(0.8, 'rgba(0,0,0,0.05)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.save();
    ctx.translate(w * 0.5, h * 0.5);
    ctx.scale(1, 0.42);
    ctx.translate(-w * 0.5, -h * 0.5);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}
