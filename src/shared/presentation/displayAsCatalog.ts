export type DisplayAsType =
  | 'default'
  | 'switch'
  | 'outlet'
  | 'light'
  | 'fan'
  | 'refrigerator'
  | 'curtain'
  | 'rice_cooker'
  | 'computer'
  | 'heater'
  | 'television'
  | 'air_conditioner';

export interface DisplayAsOption {
  id: DisplayAsType;
  labelEs: string;
  labelEn: string;
  badgeBgHex: string;
  iconColorHex: string;
}

export const DISPLAY_AS_OPTIONS: readonly DisplayAsOption[] = [
  {
    id: 'default',
    labelEs: 'Predeterminado',
    labelEn: 'Default',
    badgeBgHex: '#EEF0FF',
    iconColorHex: '#7A82FF'
  },
  {
    id: 'switch',
    labelEs: 'Interruptor',
    labelEn: 'Switch',
    badgeBgHex: '#E1F4FF',
    iconColorHex: '#20A4F3'
  },
  {
    id: 'outlet',
    labelEs: 'Tomacorriente',
    labelEn: 'Outlet',
    badgeBgHex: '#E2F0FF',
    iconColorHex: '#2185FF'
  },
  {
    id: 'light',
    labelEs: 'Luz',
    labelEn: 'Light',
    badgeBgHex: '#E4F3FF',
    iconColorHex: '#339AF0'
  },
  {
    id: 'fan',
    labelEs: 'Ventilador',
    labelEn: 'Fan',
    badgeBgHex: '#FFF3DC',
    iconColorHex: '#F59F00'
  },
  {
    id: 'refrigerator',
    labelEs: 'Refrigerador',
    labelEn: 'Refrigerator',
    badgeBgHex: '#DFF9EB',
    iconColorHex: '#12B886'
  },
  {
    id: 'curtain',
    labelEs: 'Cortina',
    labelEn: 'Curtain',
    badgeBgHex: '#E4F1FF',
    iconColorHex: '#3B82F6'
  },
  {
    id: 'rice_cooker',
    labelEs: 'Arrocera',
    labelEn: 'Rice cooker',
    badgeBgHex: '#DFF9EB',
    iconColorHex: '#12B886'
  },
  {
    id: 'computer',
    labelEs: 'Computadora',
    labelEn: 'Computer',
    badgeBgHex: '#E0FBF0',
    iconColorHex: '#12B886'
  },
  {
    id: 'heater',
    labelEs: 'Calentador eléctrico',
    labelEn: 'Electric heater',
    badgeBgHex: '#F6E8FF',
    iconColorHex: '#AE3EC9'
  },
  {
    id: 'television',
    labelEs: 'Televisión',
    labelEn: 'Television',
    badgeBgHex: '#DFF9EE',
    iconColorHex: '#12B886'
  },
  {
    id: 'air_conditioner',
    labelEs: 'Aire acondicionado',
    labelEn: 'Air conditioner',
    badgeBgHex: '#E1F5FE',
    iconColorHex: '#0EA5E9'
  }
];

export function normalizeDisplayAs(raw?: string | null): DisplayAsType {
  const clean = (raw ?? '')
    .trim()
    .toLowerCase()
    .replace(/-/g, '_')
    .replace(/\s+/g, '_');
  if (clean === 'electric_heater') return 'heater';
  if (clean === 'tv') return 'television';
  if (clean === 'ac') return 'air_conditioner';
  const match = DISPLAY_AS_OPTIONS.find((opt) => opt.id === clean);
  return match ? match.id : 'switch';
}

export function getDisplayAsOption(
  raw?: string | null,
  fallback: DisplayAsType = 'switch'
): DisplayAsOption {
  if (!raw || !raw.trim()) {
    return DISPLAY_AS_OPTIONS.find((opt) => opt.id === fallback) ?? DISPLAY_AS_OPTIONS[1];
  }
  const normalized = normalizeDisplayAs(raw);
  return DISPLAY_AS_OPTIONS.find((opt) => opt.id === normalized) ?? DISPLAY_AS_OPTIONS[1];
}

