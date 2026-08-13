import React, { useState, useEffect, useRef } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, AppState, AppStateStatus, Modal, TextInput } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useKeepAwake } from 'expo-keep-awake';
import { useTheme } from '../theme/ThemeContext';
import { useTranslation } from 'react-i18next';
import { v4 as uuidv4 } from 'uuid';
import { saveEvent } from '../db/repository';
import { useDatabase } from '../db/DatabaseContext';
import { BookReadModel } from '../domain/types';

interface Props {
  book: BookReadModel;
  onSessionLogged?: () => void;
}

export default function ReadingTimer({ book, onSessionLogged }: Props) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const db = useDatabase();
  
  const [isReading, setIsReading] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [modalVisible, setModalVisible] = useState(false);
  const [pagesRead, setPagesRead] = useState('');
  const [notes, setNotes] = useState('');
  
  const sessionStartTimeRef = useRef<string | null>(null);
  const intervalRef = useRef<NodeJS.Timeout | null>(null);

  const timerKey = `@reading_session_${book.id}`;

  useKeepAwake(isReading ? 'reading-timer' : undefined);

  useEffect(() => {
    // Check if there's an ongoing session
    AsyncStorage.getItem(timerKey).then((storedStartTime) => {
      if (storedStartTime) {
        sessionStartTimeRef.current = storedStartTime;
        setIsReading(true);
        updateTimer();
      }
    });

    const subscription = AppState.addEventListener('change', handleAppStateChange);
    return () => {
      subscription.remove();
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, []);

  useEffect(() => {
    if (isReading) {
      intervalRef.current = setInterval(updateTimer, 1000);
    } else {
      if (intervalRef.current) clearInterval(intervalRef.current);
    }
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [isReading]);

  const updateTimer = () => {
    if (sessionStartTimeRef.current) {
      const start = new Date(sessionStartTimeRef.current).getTime();
      const now = new Date().getTime();
      setElapsedSeconds(Math.floor((now - start) / 1000));
    }
  };

  const handleAppStateChange = (nextAppState: AppStateStatus) => {
    if (nextAppState === 'active' && isReading) {
      updateTimer();
    }
  };

  const startReading = async () => {
    const now = new Date().toISOString();
    sessionStartTimeRef.current = now;
    await AsyncStorage.setItem(timerKey, now);
    setIsReading(true);
    updateTimer();
  };

  const stopReading = () => {
    setModalVisible(true);
  };

  const cancelReading = async () => {
    await AsyncStorage.removeItem(timerKey);
    setIsReading(false);
    setElapsedSeconds(0);
    sessionStartTimeRef.current = null;
    setModalVisible(false);
  };

  const logSession = async () => {
    if (!sessionStartTimeRef.current) return;
    const endTime = new Date().toISOString();
    
    await saveEvent(db, book.id, 'BookReadingSessionLogged', {
      sessionId: uuidv4(),
      startTime: sessionStartTimeRef.current,
      endTime,
      pagesRead: pagesRead ? parseInt(pagesRead, 10) : undefined,
      notes: notes ? notes.trim() : undefined,
    });

    await AsyncStorage.removeItem(timerKey);
    setIsReading(false);
    setElapsedSeconds(0);
    sessionStartTimeRef.current = null;
    setModalVisible(false);
    setPagesRead('');
    setNotes('');

    if (onSessionLogged) {
      onSessionLogged();
    }
  };

  const formatTime = (totalSeconds: number) => {
    const hrs = Math.floor(totalSeconds / 3600);
    const mins = Math.floor((totalSeconds % 3600) / 60);
    const secs = totalSeconds % 60;
    
    if (hrs > 0) {
      return `${hrs}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
    }
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.card, borderColor: colors.border }]}>
      {!isReading ? (
        <TouchableOpacity style={[styles.startButton, { backgroundColor: colors.primary }]} onPress={startReading}>
          <Text style={styles.startButtonText}>{t('components.ReadingTimer.startSession')}</Text>
        </TouchableOpacity>
      ) : (
        <View style={styles.activeTimerContainer}>
          <Text style={[styles.timerText, { color: colors.text }]}>{formatTime(elapsedSeconds)}</Text>
          <TouchableOpacity style={[styles.stopButton, { backgroundColor: colors.error }]} onPress={stopReading}>
            <Text style={styles.stopButtonText}>{t('components.ReadingTimer.stopLog')}</Text>
          </TouchableOpacity>
        </View>
      )}

      <Modal visible={modalVisible} transparent={true} animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.modalTitle, { color: colors.text }]}>{t('components.ReadingTimer.logSession')}</Text>
            <Text style={[styles.modalSubtitle, { color: colors.textSecondary }]}>Time read: {formatTime(elapsedSeconds)}</Text>
            
            <TextInput
              style={[styles.input, { backgroundColor: colors.inputBg, color: colors.text, borderColor: colors.border }]}
              placeholder={t('components.ReadingTimer.placeholderPages')}
              placeholderTextColor={colors.textSecondary}
              keyboardType="numeric"
              value={pagesRead}
              onChangeText={setPagesRead}
            />
            
            <TextInput
              style={[styles.input, styles.notesInput, { backgroundColor: colors.inputBg, color: colors.text, borderColor: colors.border }]}
              placeholder={t('components.ReadingTimer.placeholderNotes')}
              placeholderTextColor={colors.textSecondary}
              multiline
              value={notes}
              onChangeText={setNotes}
            />

            <View style={styles.modalActions}>
              <TouchableOpacity style={[styles.actionButton, { backgroundColor: colors.primary }]} onPress={logSession}>
                <Text style={styles.actionButtonText}>{t('components.ReadingTimer.saveSession')}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.actionButton, { backgroundColor: 'transparent', borderWidth: 1, borderColor: colors.border }]} onPress={() => setModalVisible(false)}>
                <Text style={[styles.actionButtonText, { color: colors.text }]}>{t('components.ReadingTimer.resume')}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.actionButton, { backgroundColor: 'transparent' }]} onPress={cancelReading}>
                <Text style={[styles.actionButtonText, { color: colors.error }]}>{t('components.ReadingTimer.discard')}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
    marginHorizontal: 16,
    marginBottom: 16,
  },
  startButton: {
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
  },
  startButtonText: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 16,
  },
  activeTimerContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  timerText: {
    fontSize: 32,
    fontWeight: 'bold',
    fontVariant: ['tabular-nums'],
  },
  stopButton: {
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: 8,
  },
  stopButtonText: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 14,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 24,
    borderWidth: 1,
    borderBottomWidth: 0,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    marginBottom: 4,
  },
  modalSubtitle: {
    fontSize: 14,
    marginBottom: 20,
  },
  input: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
    marginBottom: 16,
  },
  notesInput: {
    height: 80,
    textAlignVertical: 'top',
  },
  modalActions: {
    gap: 12,
    marginTop: 8,
  },
  actionButton: {
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
  },
  actionButtonText: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 16,
  },
});
