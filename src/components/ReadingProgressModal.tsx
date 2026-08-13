import React, { useState } from 'react';
import { Modal, View, Text, StyleSheet, TouchableOpacity, TextInput, Alert } from 'react-native';
import { useDatabase } from '../db/DatabaseContext';
import { saveEvent } from '../db/repository';
import { useTheme } from '../theme/ThemeContext';
import { useTranslation } from 'react-i18next';

interface Props {
  visible: boolean;
  bookId: string;
  initialCurrentPage?: number;
  initialTotalPages?: number;
  onClose: () => void;
  onSaved: () => void;
}

export default function ReadingProgressModal({
  visible,
  bookId,
  initialCurrentPage = 0,
  initialTotalPages = 0,
  onClose,
  onSaved,
}: Props) {
  const db = useDatabase();
  const { colors } = useTheme();
  const { t } = useTranslation();
  const [currentPage, setCurrentPage] = useState(initialCurrentPage.toString());
  const [totalPages, setTotalPages] = useState(initialTotalPages.toString());
  const [isSaving, setIsSaving] = useState(false);

  React.useEffect(() => {
    if (visible) {
      setCurrentPage((initialCurrentPage || 0).toString());
      setTotalPages((initialTotalPages || 0).toString());
    }
  }, [visible, initialCurrentPage, initialTotalPages]);


  const handleSave = async () => {
    const current = parseInt(currentPage.trim(), 10) || 0;
    const total = parseInt(totalPages.trim(), 10) || 0;

    if (current < 0 || total < 0) {
      Alert.alert(t('alerts.validationError'), t('alerts.pageNumberError'));
      return;
    }

    if (total > 0 && current > total) {
      Alert.alert(t('alerts.validationError'), t('alerts.pageExceedError'));
      return;
    }

    setIsSaving(true);
    try {
      await saveEvent(db, bookId, 'BookReadingProgressUpdated', {
        currentPage: current,
        totalPages: total,
      });
      onSaved();
      onClose();
    } catch (e) {
      Alert.alert(t('common.error'), t('readingProgress.updateProgress'));
    } finally {
      setIsSaving(false);
    }
  };

  const percentage =
    parseInt(totalPages, 10) > 0
      ? Math.min(100, Math.round(((parseInt(currentPage, 10) || 0) / parseInt(totalPages, 10)) * 100))
      : 0;

  return (
    <Modal visible={visible} animationType="slide" transparent>
      <View style={styles.overlay}>
        <View style={[styles.container, { backgroundColor: colors.card }]}>
          <Text style={[styles.title, { color: colors.text }]}>{t('readingProgress.updateProgress')}</Text>

          <View style={styles.inputRow}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.label, { color: colors.textSecondary }]}>{t('readingProgress.pagesRead')}</Text>
              <TextInput
                style={[styles.input, { backgroundColor: colors.inputBg, color: colors.text, borderColor: colors.border }]}
                keyboardType="number-pad"
                value={currentPage}
                onChangeText={(val) => setCurrentPage(val.replace(/[^0-9]/g, ''))}
                placeholder={t('components.ReadingProgressModal.placeholderCurrent')}
                placeholderTextColor={colors.textSecondary}
              />
            </View>

            <Text style={[styles.separator, { color: colors.textSecondary }]}>/</Text>

            <View style={{ flex: 1 }}>
              <Text style={[styles.label, { color: colors.textSecondary }]}>{t('readingProgress.totalPages')}</Text>
              <TextInput
                style={[styles.input, { backgroundColor: colors.inputBg, color: colors.text, borderColor: colors.border }]}
                keyboardType="number-pad"
                value={totalPages}
                onChangeText={(val) => setTotalPages(val.replace(/[^0-9]/g, ''))}
                placeholder={t('components.ReadingProgressModal.placeholderTotal')}
                placeholderTextColor={colors.textSecondary}
              />
            </View>

          </View>

          {parseInt(totalPages, 10) > 0 ? (
            <View style={styles.progressContainer}>
              <View style={[styles.progressBarBg, { backgroundColor: colors.inputBg }]}>
                <View style={[styles.progressBarFill, { width: `${percentage}%`, backgroundColor: colors.primary }]} />
              </View>
              <Text style={[styles.progressText, { color: colors.primary }]}>{percentage}% {t('readingProgress.percentage')}</Text>
            </View>
          ) : null}

          <View style={styles.buttonRow}>
            <TouchableOpacity style={[styles.btn, { backgroundColor: colors.inputBg }]} onPress={onClose}>
              <Text style={{ color: colors.text }}>{t('common.cancel')}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.btn, { backgroundColor: colors.primary }]}
              onPress={handleSave}
              disabled={isSaving}
            >
              <Text style={{ color: '#FFF', fontWeight: '600' }}>{t('readingProgress.saveProgress')}</Text>
            </TouchableOpacity>
          </View>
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
  title: {
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 16,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 6,
  },
  input: {
    borderWidth: 1,
    borderRadius: 8,
    padding: 10,
    fontSize: 16,
    textAlign: 'center',
  },
  separator: {
    fontSize: 16,
    fontWeight: '600',
    marginTop: 18,
  },
  progressContainer: {
    marginTop: 16,
    alignItems: 'center',
  },
  progressBarBg: {
    width: '100%',
    height: 10,
    borderRadius: 5,
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    borderRadius: 5,
  },
  progressText: {
    fontSize: 13,
    fontWeight: '700',
    marginTop: 6,
  },
  buttonRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 12,
    marginTop: 20,
  },
  btn: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 8,
  },
});
