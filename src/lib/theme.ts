import { Platform } from 'react-native';

import { themeStore } from './themeStore';

/* ------------------------------------------------------------------ colour maths */

type RGB = [number, number, number];

function hexToRgb(hex: string): RGB {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.replace(/./g, (c) => c + c) : h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function rgbToHex([r, g, b]: RGB) {
  return '#' + [r, g, b].map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('').toUpperCase();
}
/** Mix `a` towards `b` by `t` (0 = a, 1 = b). */
export function mix(a: string, b: string, t: number) {
  const x = hexToRgb(a);
  const y = hexToRgb(b);
  return rgbToHex([x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t]);
}
function luminance(hex: string) {
  const c = hexToRgb(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
/** Contrast of white text on this colour. */
const whiteContrast = (hex: string) => 1.05 / (luminance(hex) + 0.05);

/** Darken until white text stays readable on it (any picked colour works as a button). */
export function readable(hex: string, min = 3.6) {
  let c = hex;
  for (let i = 0; i < 12 && whiteContrast(c) < min; i++) c = mix(c, '#000000', 0.1);
  return c;
}

export function hsl(h: number, s: number, l: number) {
  s /= 100;
  l /= 100;
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return rgbToHex([f(0) * 255, f(8) * 255, f(4) * 255]);
}
export function hueOf(hex: string) {
  const [r, g, b] = hexToRgb(hex).map((v) => v / 255);
  const max = Math.max(r, g, b);
  const d = max - Math.min(r, g, b);
  if (d === 0) return 0;
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return Math.round((h * 60 + 360) % 360);
}

/* ------------------------------------------------------------------ choices */

export type AccentPreset = { id: string; name: string; color: string; partner: string };

/** Hand-picked colour pairs (main colour + its gradient partner). */
export const ACCENTS: AccentPreset[] = [
  { id: 'classic', name: 'Classic', color: '#0B7A5E', partner: '#E8590C' },
  { id: 'emerald', name: 'Emerald', color: '#047857', partner: '#10B981' },
  { id: 'ocean', name: 'Ocean', color: '#0369A1', partner: '#06B6D4' },
  { id: 'royal', name: 'Royal', color: '#4338CA', partner: '#6366F1' },
  { id: 'grape', name: 'Grape', color: '#7C3AED', partner: '#C026D3' },
  { id: 'rose', name: 'Rose', color: '#BE185D', partner: '#F43F5E' },
  { id: 'sunset', name: 'Sunset', color: '#C2410C', partner: '#F59E0B' },
  { id: 'teal', name: 'Teal', color: '#0F766E', partner: '#14B8A6' },
  { id: 'forest', name: 'Forest', color: '#3F6212', partner: '#65A30D' },
  { id: 'cocoa', name: 'Cocoa', color: '#7C4A2D', partner: '#B7791F' },
  { id: 'berry', name: 'Berry', color: '#9D174D', partner: '#7C3AED' },
  { id: 'graphite', name: 'Graphite', color: '#1E293B', partner: '#475569' },
];

export type Background = { id: string; name: string; bg: string; chip: string; line: string };

export const BACKGROUNDS: Background[] = [
  { id: 'pearl', name: 'Pearl', bg: '#F4F5F7', chip: '#EEF1F4', line: '#E5E7EB' },
  { id: 'cream', name: 'Cream', bg: '#FAF6EF', chip: '#F2ECE1', line: '#E9E1D3' },
  { id: 'mint', name: 'Mint', bg: '#EEF6F2', chip: '#E2EFE9', line: '#D5E6DD' },
  { id: 'sky', name: 'Sky', bg: '#EEF3FA', chip: '#E1E9F5', line: '#D6E0EE' },
  { id: 'blush', name: 'Blush', bg: '#FBF0F3', chip: '#F5E3E9', line: '#EED6DE' },
  { id: 'lavender', name: 'Lavender', bg: '#F3F1FB', chip: '#E8E4F7', line: '#DDD8F0' },
  { id: 'tint', name: 'Match', bg: '', chip: '', line: '' }, // tinted with the chosen colour
];

/** `accent` is a preset id or any `#RRGGBB` colour; `bg` is a background id. */
export type ThemeChoice = { accent: string; bg: string };
export const DEFAULT_THEME: ThemeChoice = { accent: 'classic', bg: 'pearl' };

/* ------------------------------------------------------------------ live palette */

export const colors = {
  bg: '#F4F5F7',
  card: '#FFFFFF',
  ink: '#0F172A',
  inkSoft: '#334155',
  muted: '#64748B',
  faint: '#94A3B8',
  line: '#E5E7EB',
  chip: '#EEF1F4',

  // Main accent (buttons, links, highlights). Chosen by the person in Appearance.
  brand: '#0B7A5E',
  brandDark: '#075E48',
  brandSoft: '#E5F3EE',
  brandLine: '#BFE3D6',

  // Second accent (customer hero, gradients).
  primary: '#E8590C',
  primaryDark: '#C2410C',
  primarySoft: '#FFF0E6',

  owner: '#0B7A5E',
  ownerDark: '#075E48',
  ownerSoft: '#E5F3EE',

  open: '#16A34A',
  openSoft: '#DCFCE7',
  closed: '#DC2626',
  closedSoft: '#FEE2E2',
  warn: '#D97706',
  warnSoft: '#FEF3C7',
  white: '#FFFFFF',
};

type Grad = readonly [string, string, ...string[]];
export const gradients: Record<'customer' | 'owner' | 'brand' | 'closedCard' | 'hero' | 'open' | 'closed' | 'night' | 'ownerHero' | 'customerHero', Grad> = {
  customer: ['#FF8A3D', '#FF4E6A'],
  owner: ['#0B7A5E', '#075E48'],
  brand: ['#0D8A6A', '#065A45'],
  closedCard: ['#334155', '#1E293B'],
  hero: ['#1B1F3B', '#3A2D7A', '#FF5F6D'],
  open: ['#1FCB7F', '#0EA968'],
  closed: ['#FF6B6B', '#E5484D'],
  night: ['#0F1226', '#22264A'],
  ownerHero: ['#0D8A6A', '#075E48', '#053D30'],
  customerHero: ['#F97316', '#E8590C', '#BE123C'],
};

let current: ThemeChoice = DEFAULT_THEME;
let version = 0;

export const currentTheme = () => current;

/** Works out every colour of the palette from a choice (also used for live previews). */
export function paletteFor(choice: ThemeChoice) {
  const preset = ACCENTS.find((a) => a.id === choice.accent);
  const raw = preset?.color ?? (/^#[0-9a-f]{6}$/i.test(choice.accent) ? choice.accent : ACCENTS[0].color);
  const brand = readable(raw);
  const partner = preset?.partner ?? readable(hsl((hueOf(raw) + 28) % 360, 78, 50), 3);
  const classic = preset?.id === 'classic';
  const primary = classic ? '#E8590C' : brand;
  const bgPreset = BACKGROUNDS.find((b) => b.id === choice.bg) ?? BACKGROUNDS[0];
  const bg =
    bgPreset.id === 'tint'
      ? { bg: mix(brand, '#FFFFFF', 0.95), chip: mix(brand, '#FFFFFF', 0.91), line: mix(brand, '#FFFFFF', 0.85) }
      : bgPreset;
  const brandDark = mix(brand, '#000000', 0.28);
  return {
    brand,
    brandDark,
    brandSoft: mix(brand, '#FFFFFF', 0.88),
    brandLine: mix(brand, '#FFFFFF', 0.7),
    primary,
    primaryDark: mix(primary, '#000000', 0.18),
    primarySoft: mix(primary, '#FFFFFF', 0.9),
    partner,
    bg: bg.bg,
    chip: bg.chip,
    line: bg.line,
    ownerHero: [mix(brand, '#FFFFFF', 0.08), brandDark, mix(brand, '#000000', 0.5)] as const,
    customerHero: classic
      ? (['#F97316', '#E8590C', '#BE123C'] as const)
      : ([readable(partner, 2.6), brand, brandDark] as const),
  };
}

/** Switches the whole app to a new theme (screens re-render with it on their next mount). */
export function applyTheme(choice: ThemeChoice) {
  const p = paletteFor(choice);
  current = choice;
  Object.assign(colors, {
    brand: p.brand,
    brandDark: p.brandDark,
    brandSoft: p.brandSoft,
    brandLine: p.brandLine,
    owner: p.brand,
    ownerDark: p.brandDark,
    ownerSoft: p.brandSoft,
    primary: p.primary,
    primaryDark: p.primaryDark,
    primarySoft: p.primarySoft,
    bg: p.bg,
    chip: p.chip,
    line: p.line,
  });
  gradients.brand = [mix(p.brand, '#FFFFFF', 0.06), p.brandDark];
  gradients.owner = [p.brand, p.brandDark];
  gradients.customer = [p.customerHero[0], p.customerHero[1]];
  gradients.ownerHero = p.ownerHero;
  gradients.customerHero = p.customerHero;
  version++;
}

export function saveTheme(choice: ThemeChoice) {
  applyTheme(choice);
  themeStore.write(JSON.stringify(choice));
}

// Apply the saved theme before any screen draws.
try {
  const raw = themeStore.read();
  if (raw) applyTheme({ ...DEFAULT_THEME, ...(JSON.parse(raw) as Partial<ThemeChoice>) });
} catch {
  // keep the default theme
}

/**
 * Wraps a module-level style sheet so it follows the theme: styles are rebuilt from the live
 * palette the first time they are read after a theme change.
 */
export function themed<T extends object>(make: () => T): T {
  let cache: T | null = null;
  let seen = -1;
  return new Proxy({} as T, {
    get(_t, key) {
      if (seen !== version || !cache) {
        cache = make();
        seen = version;
      }
      return (cache as Record<string | symbol, unknown>)[key];
    },
  });
}

/* ------------------------------------------------------------------ shape & depth */

export const radius = { sm: 10, md: 16, lg: 22, xl: 30, pill: 999 };

export const shadow = Platform.select({
  ios: {
    shadowColor: '#1B1F3B',
    shadowOpacity: 0.1,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
  },
  android: { elevation: 4 },
  default: { boxShadow: '0 8px 24px rgba(27,31,59,0.10)' },
}) as object;

export const shadowStrong = Platform.select({
  ios: {
    shadowColor: '#1B1F3B',
    shadowOpacity: 0.22,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 12 },
  },
  android: { elevation: 10 },
  default: { boxShadow: '0 12px 32px rgba(27,31,59,0.22)' },
}) as object;

/** Pairs used to give every shop a distinct banner. */
export const shopPalettes: [string, string][] = [
  ['#FF8A3D', '#FF4E6A'],
  ['#00B4DB', '#0083B0'],
  ['#11998E', '#38EF7D'],
  ['#8E2DE2', '#4A00E0'],
  ['#F7971E', '#FFD200'],
  ['#EC008C', '#FC6767'],
  ['#4568DC', '#B06AB3'],
  ['#0BA360', '#3CBA92'],
  ['#E65C00', '#F9D423'],
  ['#355C7D', '#C06C84'],
];

/* ------------------------------------------------------------------ rich screen skins */

export type Skin = {
  /** Gradient behind the top of the screen (header, search, tabs). */
  top: Grad;
  /** Screen background below the header. */
  bg: string;
  /** Text and icons on the header. */
  onTop: string;
  onTopSoft: string;
  /** Translucent chip/button background on the header. */
  glass: string;
};

/**
 * Bold, colourful screen look: warm yellow for customers, rich green for shop owners.
 * With the default (Classic) colours these exact skins are used; any other colour picked in
 * Appearance tints the header with that colour instead.
 */
export function skinFor(role: 'customer' | 'owner'): Skin {
  const classic = currentTheme().accent === 'classic';
  if (role === 'customer') {
    return classic
      ? { top: ['#F8C33A', '#FBD660', '#FFE8A3'], bg: '#FFF7E2', onTop: '#1A1A1A', onTopSoft: 'rgba(26,26,26,0.68)', glass: 'rgba(255,255,255,0.55)' }
      : { top: gradients.customerHero, bg: colors.bg, onTop: '#FFFFFF', onTopSoft: 'rgba(255,255,255,0.82)', glass: 'rgba(255,255,255,0.2)' };
  }
  return classic
    ? { top: ['#12924A', '#0B7A3B', '#086131'], bg: '#EDF6F0', onTop: '#FFFFFF', onTopSoft: 'rgba(255,255,255,0.82)', glass: 'rgba(255,255,255,0.18)' }
    : { top: gradients.ownerHero, bg: colors.bg, onTop: '#FFFFFF', onTopSoft: 'rgba(255,255,255,0.82)', glass: 'rgba(255,255,255,0.2)' };
}
