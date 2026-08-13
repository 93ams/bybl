import React, { useState } from 'react';
import { Modal, View, Text, StyleSheet, TouchableOpacity, Alert, ActivityIndicator } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useDatabase } from '../db/DatabaseContext';
import { reprojectAllEvents } from '../db/repository';
import { useTheme, ThemeMode, AccentColor, ACCENT_CONFIG } from '../theme/ThemeContext';
import { supportedLanguages, changeAppLanguage } from '../i18n/i18n';

interface Props {
  visible: boolean;
  onClose: () => void;
  onOpenLocations: () => void;
  onOpenGoals?: () => void;
  onOpenRatingMetrics?: () => void;
  onOpenStatistics?: () => void;
  onOpenBadges?: () => void;
}

export default function SettingsModal({ visible, onClose, onOpenLocations, onOpenGoals, onOpenRatingMetrics, onOpenStatistics, onOpenBadges }: Props) {
  const { t } = useTranslation();
  const db = useDatabase();
  const { themeMode, setThemeMode, accentColor, setAccentColor, colors } = useTheme();
  const { t, i18n } = useTranslation();
  const [isRebuilding, setIsRebuilding] = useState(false);
  const currentLanguage = i18n.language || 'en';

  const handleReproject = async () => {
    Alert.alert(
      t('settings.reprojectConfirmTitle'),
      t('settings.reprojectConfirmDesc'),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('common.confirm'),
          style: 'destructive',
          onPress: async () => {
            setIsRebuilding(true);
            try {
              await reprojectAllEvents(db);
              Alert.alert(t('common.success'), t('settings.reprojectSuccess'));
            } catch (e) {
              console.error('Re-projection failed', e);
              Alert.alert(t('common.error'), t('settings.reprojectError'));
            } finally {
              setIsRebuilding(false);
            }
          },
        },
      ]
    );
  };

  return (
    <Modal visible={visible} animationType="fade" transparent>
      <View style={styles.overlay}>
        <View style={[styles.container, { backgroundColor: colors.card }]}>
          <View style={styles.header}>
            <Text style={[styles.title, { color: colors.text }]}>{t('settings.title')}</Text>
            <TouchableOpacity onPress={onClose}>
              <Text style={[styles.closeBtn, { color: colors.primary }]}>{t('common.close')}</Text>
            </TouchableOpacity>
          </View>

          {/* Theme Selector */}
          <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>{t('settings.themeAppearance')}</Text>
          <View style={styles.themeRow}>
            {(['light', 'dark', 'oled'] as ThemeMode[]).map((mode) => (
              <TouchableOpacity
                key={mode}
                style={[
                  styles.themeChip,
                  { backgroundColor: themeMode === mode ? colors.primary : colors.inputBg },
                ]}
                onPress={() => setThemeMode(mode)}
              >
                <Text
                  style={{
                    color: themeMode === mode ? '#FFF' : colors.text,
                    fontWeight: '600',
                    textTransform: 'capitalize',
                  }}
                >
                  {t(`settings.${mode}`)}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          {/* Accent Color Selector */}
          <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>{t('components.SettingsModal.accentColor')}</Text>
          <View style={styles.accentRow}>
            {(Object.keys(ACCENT_CONFIG) as AccentColor[]).map((acc) => {
              const cfg = ACCENT_CONFIG[acc];
              const isSelected = accentColor === acc;
              return (
                <TouchableOpacity
                  key={acc}
                  style={[
                    styles.accentChip,
                    { backgroundColor: cfg.primary },
                    isSelected && { borderWidth: 3, borderColor: colors.text },
                  ]}
                  onPress={() => setAccentColor(acc)}
                  activeOpacity={0.8}
                >
                  {isSelected ? <Text style={{ color: '#FFF', fontSize: 10, fontWeight: '900' }}>✓</Text> : null}
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Language Selector */}
          <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>{t('settings.language')}</Text>
          <View style={styles.langGrid}>
            {supportedLanguages.map((lang) => (
              <TouchableOpacity
                key={lang.code}
                style={[
                  styles.langChip,
                  {
                    backgroundColor: currentLanguage.startsWith(lang.code) ? colors.primary : colors.inputBg,
                    borderColor: colors.border,
                  },
                ]}
                onPress={() => changeAppLanguage(lang.code)}
              >
                <Text
                  style={{
                    color: currentLanguage.startsWith(lang.code) ? '#FFF' : colors.text,
                    fontWeight: '600',
                    fontSize: 13,
                  }}
                >
                  {lang.nativeName}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          {/* Library & Reading Habits */}
          <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>{t('settings.libraryAndHabits')}</Text>
          <TouchableOpacity
            style={[styles.menuItem, { backgroundColor: colors.inputBg, borderColor: colors.border }]}
            onPress={() => {
              onClose();
              onOpenLocations();
            }}
          >
            <Text style={[styles.menuText, { color: colors.text }]}>{t('settings.manageLocations')}</Text>
          </TouchableOpacity>

          {onOpenGoals ? (
            <TouchableOpacity
              style={[styles.menuItem, { backgroundColor: colors.inputBg, borderColor: colors.border }]}
              onPress={() => {
                onClose();
                onOpenGoals();
              }}
            >
              <Text style={[styles.menuText, { color: colors.text }]}>{t('settings.readingChallenge')}</Text>
            </TouchableOpacity>
          ) : null}

          {onOpenBadges ? (
            <TouchableOpacity
              style={[styles.menuItem, { backgroundColor: colors.inputBg, borderColor: colors.border }]}
              onPress={() => {
                onClose();
                onOpenBadges();
              }}
            >
              <Text style={[styles.menuText, { color: colors.text }]}>{t('settings.badges', 'Badges & Goals')}</Text>
            </TouchableOpacity>
          ) : null}

          {onOpenRatingMetrics ? (
            <TouchableOpacity
              style={[styles.menuItem, { backgroundColor: colors.inputBg, borderColor: colors.border, marginTop: 8 }]}
              onPress={() => {
                onClose();
                onOpenRatingMetrics();
              }}
            >
              <Text style={[styles.menuText, { color: colors.text }]}>{t('settings.ratingMetrics', 'Rating Metrics')}</Text>
            </TouchableOpacity>
          ) : null}

          {onOpenStatistics ? (
            <TouchableOpacity
              style={[styles.menuItem, { backgroundColor: colors.inputBg, borderColor: colors.border, marginTop: 8 }]}
              onPress={() => {
                onClose();
                onOpenStatistics();
              }}
            >
              <Text style={[styles.menuText, { color: colors.text }]}>{t('settings.statistics', 'Statistics')}</Text>
            </TouchableOpacity>
          ) : null}

          {/* Database Diagnostics */}
          <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>{t('settings.databaseDiagnostics')}</Text>
          <TouchableOpacity
            style={[styles.menuItem, { backgroundColor: colors.inputBg, borderColor: colors.border }]}
            onPress={handleReproject}
            disabled={isRebuilding}
          >
            {isRebuilding ? (
              <ActivityIndicator color={colors.primary} />
            ) : (
              <Text style={[styles.menuText, { color: colors.danger }]}>{t('settings.reprojectEvents')}</Text>
            )}
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    padding: 20,
  },
  container: {
    borderRadius: 16,
    padding: 20,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
  },
  closeBtn: {
    fontSize: 15,
    fontWeight: '600',
  },
  sectionTitle: {
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    marginBottom: 8,
    marginTop: 12,
  },
  themeRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 8,
  },
  themeChip: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 8,
    alignItems: 'center',
  },
  accentRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 8,
  },
  accentChip: {
    width: 32,
    height: 32,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  langGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 8,
  },
  langChip: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
  },
  menuItem: {
    padding: 14,
    borderRadius: 10,
    borderWidth: 1,
    marginBottom: 12,
  },
  menuText: {
    fontSize: 14,
    fontWeight: '600',
  },
});
