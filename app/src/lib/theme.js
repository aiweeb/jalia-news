// ألوان Material 3 بستايل تطبيقات Google
import { useEffect, useState } from 'react';
import { useColorScheme } from 'react-native';
import { FONT_STEPS } from './constants';
import { useSettings } from './settings';
import { isNight } from './sun';

export const palettes = {
  light: {
    bg: '#FFFFFF', surface: '#F0F4F9', surfaceHigh: '#E9EEF6', card: '#FFFFFF',
    text: '#1F1F1F', muted: '#444746', faint: '#747775',
    primary: '#0B57D0', onPrimary: '#FFFFFF', primaryContainer: '#D3E3FD', onPrimaryContainer: '#041E49',
    outline: '#C4C7C5', divider: '#E1E3E1', success: '#146C2E', warning: '#8C5000',
  },
  dark: {
    bg: '#131314', surface: '#1E1F20', surfaceHigh: '#282A2C', card: '#1E1F20',
    text: '#E3E3E3', muted: '#C4C7C5', faint: '#8E918F',
    primary: '#A8C7FA', onPrimary: '#062E6F', primaryContainer: '#0842A0', onPrimaryContainer: '#D3E3FD',
    outline: '#444746', divider: '#2D2F31', success: '#6DD58C', warning: '#FFB869',
  },
};

export const fonts = {
  regular: 'NotoSansArabic_400Regular',
  medium: 'NotoSansArabic_600SemiBold',
  bold: 'NotoSansArabic_700Bold',
};

// كيرجع واش التطبيق داكن دابا، وكيعاود يحسب كل دقيقة (باش يتبدل مع غروب الشمس)
export function useIsDark() {
  const system = useColorScheme();
  const { settings } = useSettings();
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    if (settings.themeMode !== 'sunset') return undefined;
    const t = setInterval(() => setNow(new Date()), 60000);
    return () => clearInterval(t);
  }, [settings.themeMode]);

  switch (settings.themeMode) {
    case 'dark': return true;
    case 'light': return false;
    case 'system': return system === 'dark';
    default: return isNight(now, settings.location);
  }
}

export function useAppTheme() {
  const dark = useIsDark();
  const { settings } = useSettings();
  return { dark, c: dark ? palettes.dark : palettes.light, scale: FONT_STEPS[settings.fontStep] ?? 1 };
}
