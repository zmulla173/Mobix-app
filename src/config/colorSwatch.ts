/**
 * Maps real smartphone finish names to subtle CSS swatch colors.
 * Never invents fake variant options; renders strictly from phone.color.
 */
export function resolvePhoneSwatchHex(colorName: string): string {
  const lower = colorName.toLowerCase();
  if (lower.includes('black') || lower.includes('obsidian') || lower.includes('midnight') || lower.includes('graphite')) {
    return '#272B33';
  }
  if (lower.includes('white') || lower.includes('starlight') || lower.includes('porcelain') || lower.includes('cream')) {
    return '#F1F5F9';
  }
  if (lower.includes('silver') || lower.includes('titanium') || lower.includes('natural') || lower.includes('gray') || lower.includes('grey')) {
    return '#9CA3AF';
  }
  if (lower.includes('blue') || lower.includes('bay') || lower.includes('cobalt') || lower.includes('sierra')) {
    return '#3B82F6';
  }
  if (lower.includes('green') || lower.includes('emerald') || lower.includes('sage') || lower.includes('mint')) {
    return '#22C55E';
  }
  if (lower.includes('gold') || lower.includes('yellow') || lower.includes('amber')) {
    return '#F5B800';
  }
  if (lower.includes('red') || lower.includes('crimson') || lower.includes('coral')) {
    return '#DC2626';
  }
  if (lower.includes('pink') || lower.includes('rose')) {
    return '#EC4899';
  }
  if (lower.includes('purple') || lower.includes('violet') || lower.includes('lavender')) {
    return '#8B5CF6';
  }
  return '#64748B';
}

export interface ShowcaseThemePalette {
  id: string;
  label: string;
  bgA: string;
  bgB: string;
  bgDeep: string;
  glow: string;
  ink: string;
  sub: string;
  chipBg: string;
  chipInk: string;
  accent: string;
  ring: string;
  disc: string;
  keyInk: string;
  hexStroke: string;
  isDark: boolean;
}

/**
 * Resolves a smartphone finish name into an accessible showcase stage palette.
 * Every theme guarantees >=4.5:1 text contrast on ink/sub over bgA..bgB.
 */
export function resolveShowcaseTheme(colorName: string): ShowcaseThemePalette {
  const lower = colorName.toLowerCase();

  if (lower.includes('red') || lower.includes('crimson') || lower.includes('coral')) {
    return {
      id: 'crimson',
      label: 'Crimson Studio',
      bgA: '#450A0A',
      bgB: '#7F1D1D',
      bgDeep: '#240505',
      glow: '#DC2626',
      ink: '#FFFFFF',
      sub: '#FECACA',
      chipBg: '#DC2626',
      chipInk: '#FFFFFF',
      accent: '#FCA5A5',
      ring: '#DC2626',
      disc: '#F9ECEC',
      keyInk: '#111111',
      hexStroke: '#DC2626',
      isDark: true,
    };
  }

  if (lower.includes('titanium') || lower.includes('natural') || lower.includes('silver') || lower.includes('gray') || lower.includes('grey')) {
    return {
      id: 'titanium',
      label: 'Brushed Titanium',
      bgA: '#D4D6DC',
      bgB: '#F1F2F4',
      bgDeep: '#A9ADB8',
      glow: '#FFFFFF',
      ink: '#111111',
      sub: '#40444F',
      chipBg: '#111111',
      chipInk: '#FFFFFF',
      accent: '#DC2626',
      ring: '#DC2626',
      disc: '#EAECEF',
      keyInk: '#111111',
      hexStroke: '#111111',
      isDark: false,
    };
  }

  if (lower.includes('white') || lower.includes('starlight') || lower.includes('porcelain') || lower.includes('cream')) {
    return {
      id: 'porcelain',
      label: 'Porcelain Ceramic',
      bgA: '#E5E5E0',
      bgB: '#FAFAF7',
      bgDeep: '#C5C5BD',
      glow: '#FFFFFF',
      ink: '#111111',
      sub: '#4A4A45',
      chipBg: '#111111',
      chipInk: '#FFFFFF',
      accent: '#DC2626',
      ring: '#DC2626',
      disc: '#F2F2EE',
      keyInk: '#111111',
      hexStroke: '#111111',
      isDark: false,
    };
  }

  if (lower.includes('blue') || lower.includes('bay') || lower.includes('cobalt') || lower.includes('sierra') || lower.includes('glacier')) {
    return {
      id: 'cobalt',
      label: 'Anodized Slate',
      bgA: '#16243D',
      bgB: '#2A436C',
      bgDeep: '#0C1526',
      glow: '#60A5FA',
      ink: '#F8FAFC',
      sub: '#CBD5E1',
      chipBg: '#0F172A',
      chipInk: '#93C5FD',
      accent: '#60A5FA',
      ring: '#3B82F6',
      disc: '#E8EFF8',
      keyInk: '#111827',
      hexStroke: '#60A5FA',
      isDark: true,
    };
  }

  if (lower.includes('green') || lower.includes('emerald') || lower.includes('sage') || lower.includes('mint') || lower.includes('olive')) {
    return {
      id: 'emerald',
      label: 'Mineral Forest',
      bgA: '#142921',
      bgB: '#244A3B',
      bgDeep: '#0B1813',
      glow: '#4ADE80',
      ink: '#F0FDF4',
      sub: '#BBF7D0',
      chipBg: '#052E16',
      chipInk: '#86EFAC',
      accent: '#4ADE80',
      ring: '#22C55E',
      disc: '#E7F3EC',
      keyInk: '#111827',
      hexStroke: '#4ADE80',
      isDark: true,
    };
  }

  if (lower.includes('gold') || lower.includes('yellow') || lower.includes('amber') || lower.includes('sand')) {
    return {
      id: 'sandstone',
      label: 'Champagne Stone',
      bgA: '#DEC7A7',
      bgB: '#F6EADF',
      bgDeep: '#B5946B',
      glow: '#FFF8ED',
      ink: '#23170D',
      sub: '#573B23',
      chipBg: '#23170D',
      chipInk: '#FDE68A',
      accent: '#B91C1C',
      ring: '#B45309',
      disc: '#F5EDE1',
      keyInk: '#23170D',
      hexStroke: '#23170D',
      isDark: false,
    };
  }

  if (lower.includes('purple') || lower.includes('violet') || lower.includes('lavender') || lower.includes('pink') || lower.includes('rose')) {
    return {
      id: 'plum',
      label: 'Anodized Plum',
      bgA: '#2A1D42',
      bgB: '#48326E',
      bgDeep: '#180F28',
      glow: '#C084FC',
      ink: '#FAF5FF',
      sub: '#E9D5FF',
      chipBg: '#1E1B4B',
      chipInk: '#E9D5FF',
      accent: '#D8B4FE',
      ring: '#A855F7',
      disc: '#F1ECF9',
      keyInk: '#1E1B4B',
      hexStroke: '#C084FC',
      isDark: true,
    };
  }

  // Default: Mobix Obsidian Noir (black + crimson studio)
  return {
    id: 'obsidian',
    label: 'Obsidian Noir',
    bgA: '#111111',
    bgB: '#222224',
    bgDeep: '#050505',
    glow: '#DC2626',
    ink: '#FFFFFF',
    sub: '#D4D4D8',
    chipBg: '#DC2626',
    chipInk: '#FFFFFF',
    accent: '#DC2626',
    ring: '#DC2626',
    disc: '#F2F2F0',
    keyInk: '#111111',
    hexStroke: '#DC2626',
    isDark: true,
  };
}

export interface MatureSurfaceTone {
  bg: string;
  bgHover: string;
  border: string;
  accent: string;
  text: string;
  subtext: string;
  lightTint: string;
  darkTint: string;
  lightBorder: string;
  darkBorder: string;
  lightAccent: string;
}

/**
 * Dual-theme anodized accent tones per smartphone brand (frosted glass friendly).
 */
export function resolveBrandAccent(brandName: string): MatureSurfaceTone {
  const b = brandName.toLowerCase();
  if (b.includes('apple')) {
    return {
      bg: '#161D26',
      bgHover: '#1E2733',
      border: '#2B3644',
      accent: '#CBD5E1',
      text: '#F8FAFC',
      subtext: '#94A3B8',
      lightTint: 'rgba(148, 163, 184, 0.14)',
      darkTint: 'rgba(203, 213, 225, 0.1)',
      lightBorder: 'rgba(12, 30, 40, 0.12)',
      darkBorder: 'rgba(226, 240, 248, 0.16)',
      lightAccent: '#334155',
    };
  }
  if (b.includes('samsung')) {
    return {
      bg: '#131C2B',
      bgHover: '#1A2840',
      border: '#263854',
      accent: '#60A5FA',
      text: '#F8FAFC',
      subtext: '#93C5FD',
      lightTint: 'rgba(59, 130, 246, 0.1)',
      darkTint: 'rgba(96, 165, 250, 0.11)',
      lightBorder: 'rgba(37, 99, 235, 0.2)',
      darkBorder: 'rgba(96, 165, 250, 0.22)',
      lightAccent: '#1D4ED8',
    };
  }
  if (b.includes('google')) {
    return {
      bg: '#12211C',
      bgHover: '#183028',
      border: '#234237',
      accent: '#4ADE80',
      text: '#F0FDF4',
      subtext: '#86EFAC',
      lightTint: 'rgba(22, 163, 74, 0.09)',
      darkTint: 'rgba(74, 222, 128, 0.1)',
      lightBorder: 'rgba(21, 128, 61, 0.2)',
      darkBorder: 'rgba(74, 222, 128, 0.2)',
      lightAccent: '#15803D',
    };
  }
  if (b.includes('oneplus')) {
    return {
      bg: '#231618',
      bgHover: '#301C20',
      border: '#4A282D',
      accent: '#F87171',
      text: '#FFF1F2',
      subtext: '#FDA4AF',
      lightTint: 'rgba(220, 38, 38, 0.08)',
      darkTint: 'rgba(248, 113, 113, 0.1)',
      lightBorder: 'rgba(185, 28, 28, 0.18)',
      darkBorder: 'rgba(248, 113, 113, 0.2)',
      lightAccent: '#B91C1C',
    };
  }
  if (b.includes('xiaomi')) {
    return {
      bg: '#221B14',
      bgHover: '#2E2318',
      border: '#4A3823',
      accent: '#F5B700',
      text: '#FFFBEB',
      subtext: '#FDE68A',
      lightTint: 'rgba(217, 119, 6, 0.1)',
      darkTint: 'rgba(245, 183, 0, 0.11)',
      lightBorder: 'rgba(180, 83, 9, 0.2)',
      darkBorder: 'rgba(245, 183, 0, 0.22)',
      lightAccent: '#B45309',
    };
  }
  return {
    bg: '#171E26',
    bgHover: '#1F2833',
    border: '#2A3542',
    accent: '#F5B700',
    text: '#F8FAFC',
    subtext: '#94A3B8',
    lightTint: 'rgba(12, 30, 40, 0.06)',
    darkTint: 'rgba(226, 240, 248, 0.08)',
    lightBorder: 'rgba(12, 30, 40, 0.12)',
    darkBorder: 'rgba(226, 240, 248, 0.16)',
    lightAccent: '#A36900',
  };
}

/**
 * Refined dual-theme ink & tint tones for condition/listing-type indicators.
 */
export function resolveListingTypeTone(type: 'new' | 'used' | 'refurbished'): {
  label: string;
  dotColor: string;
  textColor: string;
  lightTextColor: string;
  surfaceTint: string;
  borderTint: string;
} {
  if (type === 'new') {
    return {
      label: 'New',
      dotColor: '#22C55E',
      textColor: '#86EFAC',
      lightTextColor: '#15803D',
      surfaceTint: 'rgba(34, 197, 94, 0.12)',
      borderTint: 'rgba(74, 222, 128, 0.28)',
    };
  }
  if (type === 'refurbished') {
    return {
      label: 'Refurbished',
      dotColor: '#3B82F6',
      textColor: '#93C5FD',
      lightTextColor: '#1D4ED8',
      surfaceTint: 'rgba(59, 130, 246, 0.12)',
      borderTint: 'rgba(96, 165, 250, 0.28)',
    };
  }
  return {
    label: 'Used',
    dotColor: '#F5B700',
    textColor: '#FDE68A',
    lightTextColor: '#A36900',
    surfaceTint: 'rgba(245, 183, 0, 0.12)',
    borderTint: 'rgba(245, 183, 0, 0.28)',
  };
}
