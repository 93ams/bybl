import React from 'react';
import { render, fireEvent, screen, waitFor } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ThemeProvider, useTheme, THEME_KEY } from '../src/theme/ThemeContext';
import { changeAppLanguage, LANGUAGE_KEY } from '../src/i18n/i18n';
import { READING_GOAL_KEY } from '../src/components/ReadingGoalsModal';
import { Text, Button } from 'react-native';

describe('Settings Persistence', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    jest.clearAllMocks();
  });

  describe('Theme persistence', () => {
    const TestComponent = () => {
      const { themeMode, setThemeMode, isDark } = useTheme();
      return (
        <>
          <Text testID="theme-mode">{themeMode}</Text>
          <Text testID="is-dark">{isDark ? 'true' : 'false'}</Text>
          <Button title="Set Dark" onPress={() => setThemeMode('dark')} />
          <Button title="Set OLED" onPress={() => setThemeMode('oled')} />
        </>
      );
    };

    it('should default to light/system mode when no theme is saved', async () => {
      await render(
        <ThemeProvider>
          <TestComponent />
        </ThemeProvider>
      );
      expect(screen.getByTestId('theme-mode').props.children).toBe('light');
    });

    it('should load saved theme from AsyncStorage on mount', async () => {
      await AsyncStorage.setItem(THEME_KEY, 'oled');

      await render(
        <ThemeProvider>
          <TestComponent />
        </ThemeProvider>
      );

      await waitFor(() => {
        expect(screen.getByTestId('theme-mode').props.children).toBe('oled');
        expect(screen.getByTestId('is-dark').props.children).toBe('true');
      });
    });

    it('should save theme mode to AsyncStorage when updated', async () => {
      await render(
        <ThemeProvider>
          <TestComponent />
        </ThemeProvider>
      );

      fireEvent.press(screen.getByText('Set OLED'));

      await waitFor(async () => {
        expect(screen.getByTestId('theme-mode').props.children).toBe('oled');
        const savedTheme = await AsyncStorage.getItem(THEME_KEY);
        expect(savedTheme).toBe('oled');
      });
    });
  });

  describe('Language persistence', () => {
    it('should save language to AsyncStorage when changeAppLanguage is called', async () => {
      await changeAppLanguage('pt');
      const savedLanguage = await AsyncStorage.getItem(LANGUAGE_KEY);
      expect(savedLanguage).toBe('pt');
    });
  });

  describe('Reading Goal persistence', () => {
    it('should define the correct AsyncStorage key for reading goal', () => {
      expect(READING_GOAL_KEY).toBe('@bukz_reading_goal');
    });
  });
});
