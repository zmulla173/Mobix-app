export type PhoneArchetype =
  | 'slab-triple'
  | 'monolith-quad'
  | 'fold-dual'
  | 'optical-circle-pro'
  | 'optical-circle-ceramic'
  | 'atelier-dual';

export type CameraPresetId = 'hero' | 'front' | 'rear' | 'side';

export interface Phone3DFinishConfig {
  id: string;
  archetype: PhoneArchetype;
  width: number;
  height: number;
  depth: number;
  cornerRadius: number;
  frameColor: string;
  frameMetalness: number;
  frameRoughness: number;
  frameAnisotropy: number;
  backColor: string;
  backAccentHex: string;
  backMetalness: number;
  backRoughness: number;
  backClearcoat: number;
  backClearcoatRoughness: number;
  backPattern: 'brushed' | 'matte-glass' | 'mineral' | 'ceramic' | 'anodized';
  islandColor: string;
  islandMetalness: number;
  islandRoughness: number;
  lensRingColor: string;
  lensCoatingColor: string;
  accentColor: string;
  screenGradA: string;
  screenGradB: string;
  screenGlow: string;
  screenInk: string;
  clockTime: string;
  brandTag: string;
  modelTag: string;
  specChip: string;
}

/**
 * ACES Filmic-calibrated vivid PBR finish descriptors for all 6 Mobix flagships.
 * Backplates retain distinct saturated color and >= 0.22 roughness separation
 * from brushed metallic perimeter frames so every finish reads unmistakably
 * in both front and rear studio lighting.
 */
export const PHONE_3D_CONFIGS: Record<string, Phone3DFinishConfig> = {
  'flagship-titanium': {
    id: 'flagship-titanium',
    archetype: 'slab-triple',
    width: 1.56,
    height: 3.22,
    depth: 0.2,
    cornerRadius: 0.26,
    frameColor: '#d4a679',
    frameMetalness: 0.9,
    frameRoughness: 0.24,
    frameAnisotropy: 0.85,
    backColor: '#c99666',
    backAccentHex: '#e8c49b',
    backMetalness: 0.28,
    backRoughness: 0.52,
    backClearcoat: 0.28,
    backClearcoatRoughness: 0.4,
    backPattern: 'brushed',
    islandColor: '#d9b086',
    islandMetalness: 0.52,
    islandRoughness: 0.3,
    lensRingColor: '#f6e8d5',
    lensCoatingColor: '#38bdf8',
    accentColor: '#f5b700',
    screenGradA: '#24180f',
    screenGradB: '#593c24',
    screenGlow: '#f5c080',
    screenInk: '#fffaf3',
    clockTime: '10:09',
    brandTag: 'DESERT TITANIUM',
    modelTag: '16 Pro Max',
    specChip: 'GRADE-5 TI · 5X',
  },
  'flagship-obsidian': {
    id: 'flagship-obsidian',
    archetype: 'monolith-quad',
    width: 1.58,
    height: 3.28,
    depth: 0.2,
    cornerRadius: 0.08,
    frameColor: '#7691bd',
    frameMetalness: 0.9,
    frameRoughness: 0.24,
    frameAnisotropy: 0.8,
    backColor: '#2c446e',
    backAccentHex: '#436299',
    backMetalness: 0.26,
    backRoughness: 0.54,
    backClearcoat: 0.24,
    backClearcoatRoughness: 0.44,
    backPattern: 'matte-glass',
    islandColor: '#25395c',
    islandMetalness: 0.34,
    islandRoughness: 0.42,
    lensRingColor: '#e2e8f0',
    lensCoatingColor: '#f87171',
    accentColor: '#f87171',
    screenGradA: '#0e1726',
    screenGradB: '#263a61',
    screenGlow: '#60a5fa',
    screenInk: '#f8fafc',
    clockTime: '10:09',
    brandTag: 'TITANIUM INDIGO',
    modelTag: 'S25 Ultra',
    specChip: '200MP · QUAD',
  },
  'flagship-fold': {
    id: 'flagship-fold',
    archetype: 'fold-dual',
    width: 2.38,
    height: 2.94,
    depth: 0.15,
    cornerRadius: 0.14,
    frameColor: '#5e8ee0',
    frameMetalness: 0.9,
    frameRoughness: 0.22,
    frameAnisotropy: 0.85,
    backColor: '#255bb5',
    backAccentHex: '#3f7de0',
    backMetalness: 0.32,
    backRoughness: 0.5,
    backClearcoat: 0.26,
    backClearcoatRoughness: 0.38,
    backPattern: 'anodized',
    islandColor: '#173770',
    islandMetalness: 0.65,
    islandRoughness: 0.26,
    lensRingColor: '#dbeafe',
    lensCoatingColor: '#38bdf8',
    accentColor: '#60a5fa',
    screenGradA: '#0f254a',
    screenGradB: '#24529c',
    screenGlow: '#93c5fd',
    screenInk: '#f8fafc',
    clockTime: '10:09',
    brandTag: 'ROYAL COBALT',
    modelTag: 'Z Fold 6',
    specChip: '7.6" DUAL OLED',
  },
  'flagship-bronze': {
    id: 'flagship-bronze',
    archetype: 'optical-circle-pro',
    width: 1.56,
    height: 3.24,
    depth: 0.215,
    cornerRadius: 0.22,
    frameColor: '#dbb06b',
    frameMetalness: 0.91,
    frameRoughness: 0.23,
    frameAnisotropy: 0.9,
    backColor: '#1c6b4e',
    backAccentHex: '#2f946f',
    backMetalness: 0.12,
    backRoughness: 0.74,
    backClearcoat: 0.08,
    backClearcoatRoughness: 0.72,
    backPattern: 'mineral',
    islandColor: '#1d2629',
    islandMetalness: 0.68,
    islandRoughness: 0.28,
    lensRingColor: '#f0ca86',
    lensCoatingColor: '#4ade80',
    accentColor: '#4ade80',
    screenGradA: '#0b291f',
    screenGradB: '#1d5e45',
    screenGlow: '#4ade80',
    screenInk: '#f0fdf4',
    clockTime: '10:09',
    brandTag: 'EMERALD BRONZE',
    modelTag: '15 Ultra',
    specChip: '1" SENSOR · F1.6',
  },
  'flagship-ceramic': {
    id: 'flagship-ceramic',
    archetype: 'optical-circle-ceramic',
    width: 1.55,
    height: 3.2,
    depth: 0.2,
    cornerRadius: 0.24,
    frameColor: '#e2c598',
    frameMetalness: 0.94,
    frameRoughness: 0.16,
    frameAnisotropy: 0.72,
    backColor: '#f5f0e6',
    backAccentHex: '#ffffff',
    backMetalness: 0.06,
    backRoughness: 0.42,
    backClearcoat: 0.85,
    backClearcoatRoughness: 0.14,
    backPattern: 'ceramic',
    islandColor: '#1f2937',
    islandMetalness: 0.7,
    islandRoughness: 0.26,
    lensRingColor: '#e5b970',
    lensCoatingColor: '#60a5fa',
    accentColor: '#d97706',
    screenGradA: '#2b2016',
    screenGradB: '#70553b',
    screenGlow: '#fde68a',
    screenInk: '#fffbeb',
    clockTime: '10:09',
    brandTag: 'PEARL CERAMIC',
    modelTag: 'Find X8 Pro',
    specChip: 'PORCELAIN BODY',
  },
  'flagship-crimson': {
    id: 'flagship-crimson',
    archetype: 'atelier-dual',
    width: 1.55,
    height: 3.22,
    depth: 0.2,
    cornerRadius: 0.22,
    frameColor: '#626978',
    frameMetalness: 0.9,
    frameRoughness: 0.22,
    frameAnisotropy: 0.85,
    backColor: '#bd262e',
    backAccentHex: '#e3444c',
    backMetalness: 0.34,
    backRoughness: 0.5,
    backClearcoat: 0.32,
    backClearcoatRoughness: 0.3,
    backPattern: 'anodized',
    islandColor: '#26171a',
    islandMetalness: 0.72,
    islandRoughness: 0.24,
    lensRingColor: '#f1f5f9',
    lensCoatingColor: '#fb7185',
    accentColor: '#fb7185',
    screenGradA: '#360b0f',
    screenGradB: '#851d24',
    screenGlow: '#fb7185',
    screenInk: '#fff1f2',
    clockTime: '10:09',
    brandTag: 'CRIMSON RUBY',
    modelTag: 'OnePlus 13',
    specChip: 'OIS · ATELIER',
  },
};

export interface CameraPresetTarget {
  position: readonly [number, number, number];
  target: readonly [number, number, number];
}

export const CAMERA_PRESETS: Record<CameraPresetId, CameraPresetTarget> = {
  hero: { position: [2.55, 0.45, 5.05], target: [0, 0.0, 0] },
  front: { position: [0.0, 0.06, 5.85], target: [0, 0.0, 0] },
  rear: { position: [-0.95, 0.2, -5.35], target: [0, 0.0, 0] },
  side: { position: [5.15, 0.22, 1.25], target: [0, 0.0, 0] },
};

export function getPhone3DConfig(id: string): Phone3DFinishConfig {
  return PHONE_3D_CONFIGS[id] ?? PHONE_3D_CONFIGS['flagship-titanium'];
}
