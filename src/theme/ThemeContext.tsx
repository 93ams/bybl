import React, { createContext, useContext, useState, useEffect } from 'react';
import { useColorScheme } from 'react-native';
import SafeStorage from '../utils/safeStorage';

export type ThemeMode = 'light' | 'dark' | 'oled';
export type AccentColor = 'sky' | 'emerald' | 'purple' | 'rose' | 'amber';

export const THEME_KEY = '@bukz_app_theme';
export const ACCENT_KEY = '@bukz_accent_color';

export interface ThemeColors {
  background: string;
  card: string;
  text: string;
  textSecondary: string;
  primary: string;
  primaryLight: string;
  border: string;
  inputBg: string;
  danger: string;
  success: string;
  warning: string;
  shadow: string;
}

export const ACCENT_CONFIG: Record<AccentColor, { label: string; primary: string; primaryLightDark: string; primaryLightLight: string }> = {
  sky: { label: 'Sky Blue', primary: '#0EA5E9', primaryLightDark: '#0C4A6E', primaryLightLight: '#E0F2FE' },
  emerald: { label: 'Emerald', primary: '#10B981', primaryLightDark: '#064E3B', primaryLightLight: '#D1FAE5' },
  purple: { label: 'Purple', primary: '#8B5CF6', primaryLightDark: '#4C1D95', primaryLightLight: '#EDE9FE' },
  rose: { label: 'Rose', primary: '#F43F5E', primaryLightDark: '#881337', primaryLightLight: '#FFE4E6' },
  amber: { label: 'Amber', primary: '#F59E0B', primaryLightDark: '#78350F', primaryLightLight: '#FEF3C7' },
};

const baseLightColors: ThemeColors = {
  background: '#F1F5F9',
  card: '#FFFFFF',
  text: '#0F172A',
  textSecondary: '#475569',
  primary: '#0EA5E9',
  primaryLight: '#E0F2FE',
  border: '#CBD5E1',
  inputBg: '#F8FAFC',
  danger: '#DC2626',
  success: '#16A34A',
  warning: '#D97706',
  shadow: '#000000',
};

const baseDarkColors: ThemeColors = {
  background: '#0F172A',
  card: '#1E293B',
  text: '#F8FAFC',
  textSecondary: '#94A3B8',
  primary: '#38BDF8',
  primaryLight: '#0C4A6E',
  border: '#334155',
  inputBg: '#1E293B',
  danger: '#F87171',
  success: '#34D399',
  warning: '#FBBF24',
  shadow: '#000000',
};

const baseOledColors: ThemeColors = {
  background: '#000000',
  card: '#121212',
  text: '#FFFFFF',
  textSecondary: '#A3A3A3',
  primary: '#38BDF8',
  primaryLight: '#0C4A6E',
  border: '#262626',
  inputBg: '#171717',
  danger: '#EF4444',
  success: '#10B981',
  warning: '#F59E0B',
  shadow: '#000000',
};

interface ThemeContextType {
  themeMode: ThemeMode;
  setThemeMode: (mode: ThemeMode) => void;
  accentColor: AccentColor;
  setAccentColor: (accent: AccentColor) => void;
  colors: ThemeColors;
  isDark: boolean;
}

const ThemeContext = createContext<ThemeContextType>({
  themeMode: 'light',
  setThemeMode: () => {},
  accentColor: 'sky',
  setAccentColor: () => {},
  colors: baseLightColors,
  isDark: false,
});

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const systemScheme = useColorScheme();
  const [themeMode, setThemeModeState] = useState<ThemeMode>(() => {
    const savedTheme = SafeStorage.getItemSync(THEME_KEY);
    if (savedTheme && ['light', 'dark', 'oled'].includes(savedTheme)) {
      return savedTheme as ThemeMode;
    }
    return systemScheme === 'dark' ? 'dark' : 'light';
  });

  const [accentColor, setAccentColorState] = useState<AccentColor>(() => {
    const savedAccent = SafeStorage.getItemSync(ACCENT_KEY);
    if (savedAccent && Object.keys(ACCENT_CONFIG).includes(savedAccent)) {
      return savedAccent as AccentColor;
    }
    return 'sky';
  });

  useEffect(() => {
    SafeStorage.getItem(THEME_KEY)
      .then((savedTheme) => {
        if (savedTheme && ['light', 'dark', 'oled'].includes(savedTheme)) {
          setThemeModeState(savedTheme as ThemeMode);
        }
      })
      .catch((err) => console.error('Failed to load saved theme preference', err));

    SafeStorage.getItem(ACCENT_KEY)
      .then((savedAccent) => {
        if (savedAccent && Object.keys(ACCENT_CONFIG).includes(savedAccent)) {
          setAccentColorState(savedAccent as AccentColor);
        }
      })
      .catch((err) => console.error('Failed to load saved accent preference', err));
  }, []);

  const setThemeMode = (mode: ThemeMode) => {
    setThemeModeState(mode);
    SafeStorage.setItem(THEME_KEY, mode).catch((err) => {
      console.error('Failed to persist theme preference', err);
    });
  };

  const setAccentColor = (accent: AccentColor) => {
    setAccentColorState(accent);
    SafeStorage.setItem(ACCENT_KEY, accent).catch((err) => {
      console.error('Failed to persist accent preference', err);
    });
  };

  const isDark = themeMode === 'dark' || themeMode === 'oled';
  const rawColors = themeMode === 'oled' ? baseOledColors : themeMode === 'dark' ? baseDarkColors : baseLightColors;

  const accentDef = ACCENT_CONFIG[accentColor] || ACCENT_CONFIG.sky;
  const colors: ThemeColors = {
    ...rawColors,
    primary: accentDef.primary,
    primaryLight: isDark ? accentDef.primaryLightDark : accentDef.primaryLightLight,
  };

  return (
    <ThemeContext.Provider value={{ themeMode, setThemeMode, accentColor, setAccentColor, colors, isDark }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}
