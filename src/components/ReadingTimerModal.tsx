import React, { useState, useEffect, useRef } from 'react';
import { Modal, View, Text, StyleSheet, TouchableOpacity, TextInput, Alert, AppState, AppStateStatus } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useKeepAwake } from 'expo-keep-awake';
import { v4 as uuidv4 } from 'uuid';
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

export default function ReadingTimerModal({
  visible,
  bookId,
  initialCurrentPage = 0,
  initialTotalPages = 0,
  onClose,
  onSaved,
}: Props) {
  const { t } = useTranslation();
  const db = useDatabase();
  const { colors } = useTheme();

  const [seconds, setSeconds] = useState(0);
  const [isRunning, setIsRunning] = useState(false);
  const [startPage, setStartPage] = useState(initialCurrentPage.toString());
  const [endPage, setEndPage] = useState(initialCurrentPage.toString());
  const [sessionStartTime, setSessionStartTime] = useState<string | null>(null);

  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const timerKey = `@reading_session_${bookId}`;

  useKeepAwake(isRunning ? 'reading-timer' : undefined);

  useEffect(() => {
    AsyncStorage.getItem(timerKey).then(val => {
      if (val) {
        setSessionStartTime(val);
        setIsRunning(true);
      }
    });

    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active' && isRunning) {
        updateTimer();
      }
    });
    return () => sub.remove();
  }, [timerKey]);

  const updateTimer = () => {
    if (sessionStartTime) {
      const now = new Date().getTime();
      const start = new Date(sessionStartTime).getTime();
      setSeconds(Math.floor((now - start) / 1000));
    }
  };

  useEffect(() => {
    if (visible && !sessionStartTime) {
      setSeconds(0);
      setIsRunning(false);
      setStartPage(initialCurrentPage.toString());
      setEndPage(initialCurrentPage.toString());
    }
  }, [visible, initialCurrentPage]);

  useEffect(() => {
    if (isRunning) {
      updateTimer();
      timerRef.current = setInterval(updateTimer, 1000);
    } else {
      if (timerRef.current) clearInterval(timerRef.current);
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [isRunning, sessionStartTime]);

  const toggleTimer = async () => {
    if (!isRunning) {
      const now = new Date().toISOString();
      setSessionStartTime(now);
      await AsyncStorage.setItem(timerKey, now);
      setIsRunning(true);
    } else {
      // Pause not fully supported with start/end time persistence yet
      setIsRunning(false);
    }
  };

  const handleFinishSession = async () => {
    const start = parseInt(startPage, 10) || 0;
    const end = parseInt(endPage, 10) || 0;

    if (end < start) {
      Alert.alert(t('components.ReadingTimerModal.alertValTitle'), t('components.ReadingTimerModal.alertValLess'));
      return;
    }

    if (initialTotalPages > 0 && end > initialTotalPages) {
      Alert.alert(t('components.ReadingTimerModal.alertValTitle'), t('components.ReadingTimerModal.alertValExceed', { total: initialTotalPages }));
      return;
    }

    try {
      if (end !== start) {
        await saveEvent(db, bookId, 'BookReadingProgressUpdated', {
          currentPage: end,
          totalPages: initialTotalPages,
        });
      }

      if (sessionStartTime) {
        await saveEvent(db, bookId, 'BookReadingSessionLogged', {
          sessionId: uuidv4(),
          startTime: sessionStartTime,
          endTime: new Date().toISOString(),
          pagesRead: Math.max(0, end - start),
          notes: undefined,
        });
        await AsyncStorage.removeItem(timerKey);
        setSessionStartTime(null);
        setSeconds(0);
        setIsRunning(false);
      }

      onSaved();
      onClose();
    } catch (e) {
      Alert.alert(t('components.ReadingTimerModal.alertErrTitle'), t('components.ReadingTimerModal.alertErrMsg'));
    }
  };

  const formatTime = (secs: number) => {
    const mins = Math.floor(secs / 60);
    const s = secs % 60;
    const hrs = Math.floor(mins / 60);
    const m = mins % 60;
    if (hrs > 0) {
      return `${hrs}h ${m < 10 ? '0' : ''}${m}m ${s < 10 ? '0' : ''}${s}s`;
    }
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  const pagesRead = Math.max(0, (parseInt(endPage, 10) || 0) - (parseInt(startPage, 10) || 0));
  const hoursRead = seconds / 3600;
  const speed = hoursRead > 0 && pagesRead > 0 ? Math.round(pagesRead / hoursRead) : 0;

  return (
    <Modal visible={visible} animationType="slide" transparent>
      <View style={styles.overlay}>
        <View style={[styles.container, { backgroundColor: colors.card }]}>
          <Text style={[styles.title, { color: colors.text }]}>{t('components.ReadingTimerModal.activeSession')}</Text>

          {/* Stopwatch Display */}
          <View style={[styles.timerBox, { backgroundColor: colors.inputBg }]}>
            <Text style={[styles.timerText, { color: colors.primary }]}>{formatTime(seconds)}</Text>
            <TouchableOpacity
              style={[styles.playBtn, { backgroundColor: isRunning ? colors.warning : colors.primary }]}
              onPress={toggleTimer}
            >
              <Text style={{ color: '#FFF', fontWeight: '700', fontSize: 16 }}>
                {isRunning ? t('components.ReadingTimerModal.pause') : seconds > 0 ? t('components.ReadingTimerModal.resume') : t('components.ReadingTimerModal.startReading')}
              </Text>
            </TouchableOpacity>
          </View>

          {/* Page Inputs */}
          <View style={styles.pageRow}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.label, { color: colors.textSecondary }]}>{t('components.ReadingTimerModal.startPage')}</Text>
              <TextInput
                style={[styles.input, { backgroundColor: colors.inputBg, color: colors.text, borderColor: colors.border }]}
                keyboardType="number-pad"
                value={startPage}
                onChangeText={(val) => setStartPage(val.replace(/[^0-9]/g, ''))}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.label, { color: colors.textSecondary }]}>{t('components.ReadingTimerModal.endPage')}</Text>
              <TextInput
                style={[styles.input, { backgroundColor: colors.inputBg, color: colors.text, borderColor: colors.border }]}
                keyboardType="number-pad"
                value={endPage}
                onChangeText={(val) => setEndPage(val.replace(/[^0-9]/g, ''))}
              />

            </View>
          </View>

          {/* Stats summary */}
          <View style={styles.statsSummary}>
            <Text style={[styles.summaryText, { color: colors.text }]}>
              {t('components.ReadingTimerModal.pagesRead')}<Text style={{ color: colors.primary, fontWeight: '700' }}>{pagesRead}</Text>
            </Text>
            {speed > 0 ? (
              <Text style={[styles.summaryText, { color: colors.text }]}>
                {t('components.ReadingTimerModal.readingSpeed')}<Text style={{ color: colors.success, fontWeight: '700' }}>{speed}{t('components.ReadingTimerModal.speedUnit')}</Text>
              </Text>
            ) : null}
          </View>

          <View style={styles.buttonRow}>
            <TouchableOpacity style={[styles.btn, { backgroundColor: colors.inputBg }]} onPress={async () => {
              if (sessionStartTime) {
                 await AsyncStorage.removeItem(timerKey);
                 setSessionStartTime(null);
                 setSeconds(0);
                 setIsRunning(false);
              }
              onClose();
            }}>
              <Text style={{ color: colors.text }}>{t('components.ReadingTimerModal.discard')}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.btn, { backgroundColor: colors.primary }]}
              onPress={handleFinishSession}
            >
              <Text style={{ color: '#FFF', fontWeight: '600' }}>{t('components.ReadingTimerModal.completeSave')}</Text>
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
  timerBox: {
    alignItems: 'center',
    padding: 20,
    borderRadius: 12,
    marginBottom: 16,
  },
  timerText: {
    fontSize: 36,
    fontWeight: '900',
    marginBottom: 12,
    fontVariant: ['tabular-nums'],
  },
  playBtn: {
    paddingHorizontal: 24,
    paddingVertical: 10,
    borderRadius: 20,
  },
  pageRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 12,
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
  statsSummary: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginVertical: 8,
  },
  summaryText: {
    fontSize: 13,
  },
  buttonRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 12,
    marginTop: 16,
  },
  btn: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 8,
  },
});
