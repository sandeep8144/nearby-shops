import { Platform } from 'react-native';

export const colors = {
  bg: '#F4F5F7',
  card: '#FFFFFF',
  ink: '#0F172A',
  inkSoft: '#334155',
  muted: '#64748B',
  faint: '#94A3B8',
  line: '#E5E7EB',
  chip: '#EEF1F4',

  // Brand: deep emerald — trustworthy, local, fresh.
  brand: '#0B7A5E',
  brandDark: '#075E48',
  brandSoft: '#E5F3EE',

  // Customer side keeps a warm accent.
  primary: '#E8590C',
  primaryDark: '#C2410C',
  primarySoft: '#FFF0E6',

  // Shop-owner side uses the brand.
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

export const gradients = {
  customer: ['#FF8A3D', '#FF4E6A'] as const,
  owner: ['#0B7A5E', '#075E48'] as const,
  brand: ['#0D8A6A', '#065A45'] as const,
  closedCard: ['#334155', '#1E293B'] as const,
  hero: ['#1B1F3B', '#3A2D7A', '#FF5F6D'] as const,
  open: ['#1FCB7F', '#0EA968'] as const,
  closed: ['#FF6B6B', '#E5484D'] as const,
  night: ['#0F1226', '#22264A'] as const,
};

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
