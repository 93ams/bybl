import 'react-native-get-random-values';
import './src/i18n/i18n';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { StatusBar } from 'expo-status-bar';

import { initializeDatabase, getDb } from './src/db/init';
import { RootStackParamList } from './src/navigation/types';
import HomeScreen from './src/screens/HomeScreen';
import ScannerScreen from './src/screens/ScannerScreen';
import MetadataSelectionScreen from './src/screens/MetadataSelectionScreen';
import BookDetailScreen from './src/screens/BookDetailScreen';
import ManualAddScreen from './src/screens/ManualAddScreen';
import ContactListScreen from './src/screens/ContactListScreen';
import ContactProfileScreen from './src/screens/ContactProfileScreen';
import ContactCategoriesScreen from './src/screens/ContactCategoriesScreen';
import AuthorsScreen from './src/screens/AuthorsScreen';
import AuthorDetailScreen from './src/screens/AuthorDetailScreen';
import RatingMetricsScreen from './src/screens/RatingMetricsScreen';
import ToReadScreen from './src/screens/ToReadScreen';
import StatisticsScreen from './src/screens/StatisticsScreen';
import BadgesScreen from './src/screens/BadgesScreen';
import React, { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import * as NavigationBar from 'expo-navigation-bar';
import { DatabaseProvider } from './src/db/DatabaseContext';
import { ThemeProvider, useTheme } from './src/theme/ThemeContext';
import { SQLiteDatabase } from 'expo-sqlite';
import SafeStorage from './src/utils/safeStorage';
import { initAppLanguage } from './src/i18n/i18n';
import { RequestQueueProvider } from './src/contexts/RequestQueueContext';

const Stack = createNativeStackNavigator<RootStackParamList>();

function AppNavigator() {
  const { colors } = useTheme();
  const { t } = useTranslation();

  return (
    <Stack.Navigator
      screenOptions={{
        headerStyle: { backgroundColor: colors.card },
        headerTintColor: colors.text,
        contentStyle: { backgroundColor: colors.background },
        headerShadowVisible: false,
      }}
    >
      <Stack.Screen name="Home" component={HomeScreen} options={{ headerShown: false }} />
      <Stack.Screen name="Scanner" component={ScannerScreen} options={{ title: t('scanner.title') }} />
      <Stack.Screen name="MetadataSelection" component={MetadataSelectionScreen} options={{ title: t('manualAdd.title') }} />
      <Stack.Screen name="ManualAdd" component={ManualAddScreen} options={{ headerShown: false }} />
      <Stack.Screen name="BookDetail" component={BookDetailScreen} options={{ title: t('manualAdd.editTitle') }} />
      <Stack.Screen name="ContactList" component={ContactListScreen} options={{ title: t('contacts.title') }} />
      <Stack.Screen name="ContactProfile" component={ContactProfileScreen} options={{ title: t('contacts.borrowerHistory') }} />
      <Stack.Screen name="ContactCategoryList" component={ContactCategoriesScreen} options={{ title: t('contacts.categories', 'Contact Categories') }} />
      <Stack.Screen name="Authors" component={AuthorsScreen} options={{ title: t('authors.title', 'Authors') }} />
      <Stack.Screen name="AuthorDetail" component={AuthorDetailScreen} options={{ title: t('authors.profile', 'Author Profile') }} />
      <Stack.Screen name="RatingMetrics" component={RatingMetricsScreen} options={{ title: t('settings.ratingMetrics', 'Rating Metrics') }} />
      <Stack.Screen name="ToRead" component={ToReadScreen} options={{ title: t('home.upNext', 'Up Next / To Read') }} />
      <Stack.Screen name="Statistics" component={StatisticsScreen} options={{ title: t('settings.statistics', 'Statistics') }} />
      <Stack.Screen name="Badges" component={BadgesScreen} options={{ title: t('settings.badges', 'Badges & Goals') }} />
    </Stack.Navigator>
  );
}

export default function App() {
  const [dbInstance, setDbInstance] = useState<SQLiteDatabase | null>(null);

  useEffect(() => {
    (async () => {
      try {
        if (Platform.OS === 'android') {
          if (typeof NavigationBar?.setVisibilityAsync === 'function') {
            await NavigationBar.setVisibilityAsync('hidden').catch(() => {});
          }
          if (typeof (NavigationBar as any)?.setBehaviorAsync === 'function') {
            await (NavigationBar as any).setBehaviorAsync('overlay-swipe').catch(() => {});
          }
        }
        const db = await getDb();
        await initializeDatabase(db);

        // Preload settings & language before mounting UI to prevent theme/language flash
        await SafeStorage.preload().catch(() => {});
        await initAppLanguage().catch(() => {});

        setDbInstance(db);
      } catch (e) {
        console.error("Database initialization failed", e);
      }
    })();
  }, []);

  if (!dbInstance) {
    return null;
  }

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <ThemeProvider>
        <DatabaseProvider db={dbInstance}>
          <RequestQueueProvider>
            <NavigationContainer>
              <StatusBar style="auto" />
              <AppNavigator />
            </NavigationContainer>
          </RequestQueueProvider>
        </DatabaseProvider>
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}
