import { useMemo } from 'react';
import { useColorScheme } from 'react-native';
import { useStore } from './store';

export const ACCENTS = {
  green: '#2BB24C',
  blue: '#2F7DE1',
  purple: '#7C5CFA',
  orange: '#F28C28',
  pink: '#E5457D',
};

const light = {
  bg: '#F4F5F7',
  card: '#FFFFFF',
  text: '#16191D',
  sub: '#69717D',
  border: '#ECEEF1',
  outline: '#D3D8DE',
  chip: '#F0F2F5',
  sheet: '#FFFFFF',
  sheetChip: '#F0F2F5',
  scrim: 'rgba(12,16,20,0.45)',
  danger: '#C4372D',
  dangerSoft: 'rgba(196,55,45,0.09)',
  dangerLine: 'rgba(196,55,45,0.22)',
};

const dark = {
  bg: '#0E1012',
  card: '#16191C',
  text: '#ECEFF2',
  sub: '#99A1AB',
  border: '#22272B',
  outline: '#3A4249',
  chip: '#1F2428',
  sheet: '#242A30',
  sheetChip: '#313941',
  scrim: 'rgba(0,0,0,0.62)',
  danger: '#F0766C',
  dangerSoft: 'rgba(240,118,108,0.13)',
  dangerLine: 'rgba(240,118,108,0.28)',
};

export const radius = { sm: 12, md: 18, lg: 24, pill: 999 };

export function useTheme() {
  const system = useColorScheme();
  const mode = useStore((s) => s.settings.theme);
  const accentKey = useStore((s) => s.settings.accent);
  const isDark = mode === 'system' ? system === 'dark' : mode === 'dark';
  const accent = ACCENTS[accentKey] || ACCENTS.green;
  return useMemo(() => ({ isDark, accent, colors: { ...(isDark ? dark : light), accent } }), [isDark, accent]);
}
