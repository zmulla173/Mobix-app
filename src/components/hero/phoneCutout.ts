/**
 * Studio smartphone silhouette extractor + high-profile flagship hero lineup.
 * Extracts crisp transparent RGBA cutouts from local studio photography so
 * the MOBIX wordmark, architectural chevrons, contours, and adaptive app colors
 * layer seamlessly behind each flagship device.
 */

export interface HeroSlidePhone {
  id: string;
  collectionLabel: string;
  deviceName: string;
  finishSpec: string;
  priceInr: number;
  headlinePrimary: string;
  headlineSecondary: string;
  themeColor: string;
  tagHex: string;
  swatchHex: string;
  imageUrl: string;
  alt: string;
  tagPrimary: {
    label: string;
    title: string;
    specs: readonly [string, string, string];
  };
  tagSecondary: {
    label: string;
    title: string;
    specs: readonly [string, string, string];
  };
}

export const HERO_SLIDE_PHONES: readonly HeroSlidePhone[] = [
  {
    id: 'flagship-titanium',
    collectionLabel: 'TITANIUM SERIES',
    deviceName: 'iPhone 16 Pro Max',
    finishSpec: '256GB · Grade-5 Titanium',
    priceInr: 134900,
    headlinePrimary: 'Sculpted titanium.',
    headlineSecondary: 'Technology without the noise.',
    themeColor: 'Brushed Titanium',
    tagHex: '#DC2626',
    swatchHex: '#9CA3AF',
    imageUrl: '/src/assets/images/flagship_titanium_pro_1798090254852.jpg',
    alt: 'iPhone 16 Pro Max flagship smartphone in brushed Grade-5 titanium finish',
    tagPrimary: {
      label: 'OPTICS · 01',
      title: 'SAPPHIRE ARRAY',
      specs: ['Triple Periscope Optics', '5x Optical Compression', 'Anti-Reflective Glass'],
    },
    tagSecondary: {
      label: 'CHASSIS · 02',
      title: 'GRADE-5 TITANIUM',
      specs: ['Micro-Blasted Matte Frame', 'Chamfered Rail Geometry', 'IP68 Precision Seal'],
    },
  },
  {
    id: 'flagship-obsidian',
    collectionLabel: 'MONOLITH SERIES',
    deviceName: 'Galaxy S25 Ultra',
    finishSpec: '512GB · Obsidian Monolith',
    priceInr: 129999,
    headlinePrimary: 'Pure monolith.',
    headlineSecondary: 'Technology without the noise.',
    themeColor: 'Obsidian Black',
    tagHex: '#DC2626',
    swatchHex: '#18181B',
    imageUrl: '/src/assets/images/flagship_obsidian_monolith_1798090254850.jpg',
    alt: 'Galaxy S25 Ultra squared matte obsidian flagship smartphone',
    tagPrimary: {
      label: 'OPTICS · 01',
      title: 'QUAD OPTIC RINGS',
      specs: ['Floating Metallic Rings', 'Laser Depth Array', 'Zero-Flare Coating'],
    },
    tagSecondary: {
      label: 'CHASSIS · 02',
      title: 'OBSIDIAN ARCHITECTURE',
      specs: ['Squared Titanium Edge', 'Satin Matte Armor Glass', 'Edge-to-Edge OLED'],
    },
  },
  {
    id: 'flagship-fold',
    collectionLabel: 'FOLDABLE SERIES',
    deviceName: 'Galaxy Z Fold 6',
    finishSpec: '512GB · Cobalt Slate',
    priceInr: 164999,
    headlinePrimary: 'Dual canvas.',
    headlineSecondary: 'Technology without the noise.',
    themeColor: 'Cobalt Blue',
    tagHex: '#1D4ED8',
    swatchHex: '#2563EB',
    imageUrl: '/src/assets/images/flagship_fold_artisan_1798090255533.jpg',
    alt: 'Galaxy Z Fold 6 book-style foldable flagship smartphone in brushed cobalt slate',
    tagPrimary: {
      label: 'DISPLAY · 01',
      title: 'FOLDING OLED',
      specs: ['Dual-Screen Workspace', 'Ultra-Thin Glass Layer', 'Zero-Gap Close Profile'],
    },
    tagSecondary: {
      label: 'HINGE · 02',
      title: 'MACHINED SPINE',
      specs: ['Precision Titanium Spine', 'Anodized Slate Alloy', 'Dual-Axis Torque Hinge'],
    },
  },
  {
    id: 'flagship-bronze',
    collectionLabel: 'OPTICAL SERIES',
    deviceName: 'Xiaomi 15 Ultra',
    finishSpec: '512GB · Mineral & Bronze',
    priceInr: 109999,
    headlinePrimary: 'Crafted optics.',
    headlineSecondary: 'Technology without the noise.',
    themeColor: 'Emerald Green',
    tagHex: '#15803D',
    swatchHex: '#16A34A',
    imageUrl: '/src/assets/images/flagship_bronze_camera_1798090257913.jpg',
    alt: 'Xiaomi 15 Ultra emerald-slate and brushed bronze camera flagship smartphone',
    tagPrimary: {
      label: 'OPTICS · 01',
      title: 'CONCENTRIC BARREL',
      specs: ['Stepped Bronze Optics', '1-Inch Primary Aperture', 'Apodized Periscope'],
    },
    tagSecondary: {
      label: 'CHASSIS · 02',
      title: 'MINERAL & BRONZE',
      specs: ['Tactile Slate Backing', 'Brushed Bronze Titanium', 'Textured Grip Rails'],
    },
  },
  {
    id: 'flagship-ceramic',
    collectionLabel: 'CERAMIC SERIES',
    deviceName: 'OPPO Find X8 Pro',
    finishSpec: '256GB · Porcelain Ceramic',
    priceInr: 99999,
    headlinePrimary: 'Porcelain form.',
    headlineSecondary: 'Technology without the noise.',
    themeColor: 'Champagne Gold',
    tagHex: '#B45309',
    swatchHex: '#D6D3D1',
    imageUrl: '/src/assets/images/flagship_ceramic_white_1798090256337.jpg',
    alt: 'OPPO Find X8 Pro porcelain white ceramic flagship smartphone with polished steel rails',
    tagPrimary: {
      label: 'OPTICS · 01',
      title: 'CIRCULAR ISLAND',
      specs: ['CNC Anodized Ring', 'Symmetrical Triple Array', 'Sapphire Lens Cover'],
    },
    tagSecondary: {
      label: 'CHASSIS · 02',
      title: 'PURE CERAMIC',
      specs: ['Micro-Crystalline Body', 'Surgical Steel Frame', 'Seamless Curved Glass'],
    },
  },
  {
    id: 'flagship-crimson',
    collectionLabel: 'ATELIER SERIES',
    deviceName: 'OnePlus 13 Atelier',
    finishSpec: '256GB · Anodized Crimson',
    priceInr: 74999,
    headlinePrimary: 'Bold silhouette.',
    headlineSecondary: 'Technology without the noise.',
    themeColor: 'Crimson Red',
    tagHex: '#DC2626',
    swatchHex: '#B91C1C',
    imageUrl: '/src/assets/images/phone_pro_crimson_1798011278154.jpg',
    alt: 'OnePlus 13 Atelier anodized crimson flagship smartphone',
    tagPrimary: {
      label: 'OPTICS · 01',
      title: 'DUAL STABILIZED',
      specs: ['Sensor-Shift OIS', 'Precision Glass Elements', 'True-Tone Illumination'],
    },
    tagSecondary: {
      label: 'CHASSIS · 02',
      title: 'ANODIZED CRIMSON',
      specs: ['Deep Crimson Infusion', 'Aerospace Metal Frame', 'Ceramic Glass Shield'],
    },
  },
];

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load ${src}`));
    img.src = src;
  });
}

const cutoutCache = new Map<string, Promise<string>>();

/**
 * Flood-fills exterior uniform studio sweep pixels from all 4 borders so the
 * device's interior metallic & ceramic highlights stay solid while the background
 * becomes transparent. Caches PNG data URLs for flicker-free spatial glides.
 */
export function getPhoneCutoutUrl(phone: HeroSlidePhone): Promise<string> {
  const existing = cutoutCache.get(phone.id);
  if (existing) return existing;

  const promise = (async () => {
    const img = await loadImage(phone.imageUrl);
    const w = 1440;
    const h = 956;

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return phone.imageUrl;

    const imgAspect = img.naturalWidth / Math.max(1, img.naturalHeight);
    const targetH = h * 0.89;
    const targetW = targetH * imgAspect;
    const dx = (w - targetW) * 0.5;
    const dy = (h - targetH) * 0.5 + 14;

    ctx.fillStyle = '#EAEAEA';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, dx, dy, targetW, targetH);

    const imageData = ctx.getImageData(0, 0, w, h);
    const data = imageData.data;

    const bgR = data[0];
    const bgG = data[1];
    const bgB = data[2];
    const bgLuma = 0.299 * bgR + 0.587 * bgG + 0.114 * bgB;

    const visited = new Uint8Array(w * h);
    const exterior = new Uint8Array(w * h);
    const queue = new Int32Array(w * h);
    let head = 0;
    let tail = 0;

    const pushIfBg = (x: number, y: number) => {
      if (x < 0 || x >= w || y < 0 || y >= h) return;
      const idx = y * w + x;
      if (visited[idx]) return;
      visited[idx] = 1;

      const p = idx * 4;
      const r = data[p];
      const g = data[p + 1];
      const b = data[p + 2];
      const luma = 0.299 * r + 0.587 * g + 0.114 * b;
      const chroma = Math.max(r, g, b) - Math.min(r, g, b);
      const diff = Math.abs(r - bgR) + Math.abs(g - bgG) + Math.abs(b - bgB);

      if (chroma <= 18 && diff <= 52 && luma >= Math.min(186, bgLuma - 34)) {
        exterior[idx] = 1;
        queue[tail++] = idx;
      }
    };

    for (let x = 0; x < w; x += 1) {
      pushIfBg(x, 0);
      pushIfBg(x, h - 1);
    }
    for (let y = 0; y < h; y += 1) {
      pushIfBg(0, y);
      pushIfBg(w - 1, y);
    }

    while (head < tail) {
      const cur = queue[head++];
      const cx = cur % w;
      const cy = (cur - cx) / w;
      pushIfBg(cx - 1, cy);
      pushIfBg(cx + 1, cy);
      pushIfBg(cx, cy - 1);
      pushIfBg(cx, cy + 1);
    }

    for (let y = 1; y < h - 1; y += 1) {
      for (let x = 1; x < w - 1; x += 1) {
        const idx = y * w + x;
        if (exterior[idx]) {
          data[idx * 4 + 3] = 0;
          continue;
        }
        const bgNeighbors =
          exterior[idx - 1] +
          exterior[idx + 1] +
          exterior[idx - w] +
          exterior[idx + w];
        if (bgNeighbors > 0) {
          data[idx * 4 + 3] = bgNeighbors >= 2 ? 140 : 215;
        }
      }
    }

    for (let x = 0; x < w; x += 1) {
      data[x * 4 + 3] = 0;
      data[((h - 1) * w + x) * 4 + 3] = 0;
    }
    for (let y = 0; y < h; y += 1) {
      data[y * w * 4 + 3] = 0;
      data[(y * w + (w - 1)) * 4 + 3] = 0;
    }

    ctx.putImageData(imageData, 0, 0);

    // Tightly crop transparent margins so portrait and landscape hero photos
    // render at the same bold visual scale with smaller GPU textures.
    let minX = w;
    let minY = h;
    let maxX = 0;
    let maxY = 0;
    for (let y = 1; y < h - 1; y += 1) {
      for (let x = 1; x < w - 1; x += 1) {
        if (data[(y * w + x) * 4 + 3] > 24) {
          if (x < minX) minX = x;
          if (y < minY) minY = y;
          if (x > maxX) maxX = x;
          if (y > maxY) maxY = y;
        }
      }
    }

    if (maxX > minX + 40 && maxY > minY + 40) {
      const pad = 16;
      const sx = Math.max(0, minX - pad);
      const sy = Math.max(0, minY - pad);
      const sw = Math.min(w - sx, maxX - minX + 1 + pad * 2);
      const sh = Math.min(h - sy, maxY - minY + 1 + pad * 2);
      const cropped = document.createElement('canvas');
      cropped.width = sw;
      cropped.height = sh;
      const cctx = cropped.getContext('2d');
      if (cctx) {
        cctx.drawImage(canvas, sx, sy, sw, sh, 0, 0, sw, sh);
        return cropped.toDataURL('image/png');
      }
    }

    return canvas.toDataURL('image/png');
  })();

  cutoutCache.set(phone.id, promise);
  return promise;
}
