import React, { useState, useEffect, useCallback, useRef } from 'react';
import { StyleSheet, Text, View, TouchableOpacity, TextInput, KeyboardAvoidingView, Platform, ScrollView, Alert, ActivityIndicator, Switch, Modal } from 'react-native';
import { Camera, CameraView } from 'expo-camera';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useFocusEffect } from '@react-navigation/native';
import { RootStackParamList } from '../navigation/types';
import { getBookByIsbn, saveEvent } from '../db/repository';
import { useDatabase } from '../db/DatabaseContext';
import { fetchBookByISBN } from '../api/books';
import { useTheme } from '../theme/ThemeContext';
import { useTranslation } from 'react-i18next';
import { v4 as uuidv4 } from 'uuid';
import { useRequestQueue } from '../contexts/RequestQueueContext';
import RequestQueueModal from '../components/RequestQueueModal';
import SafeStorage from '../utils/safeStorage';
import { isValidISBN } from '../utils/isbnUtils';

type ScannerScreenNavigationProp = NativeStackNavigationProp<RootStackParamList, 'Scanner'>;

interface Props {
  navigation: ScannerScreenNavigationProp;
}

export default function ScannerScreen({ navigation }: Props) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const [hasPermission, setHasPermission] = useState<boolean | null>(null);

  const [scanned, setScanned] = useState(false);
  const [isQuickAddMode, setIsQuickAddMode] = useState(false);
  const [enableTorch, setEnableTorch] = useState(false);
  const [enableAutoFocus, setEnableAutoFocus] = useState(true);
  const [settingsModalVisible, setSettingsModalVisible] = useState(false);
  const [queueModalVisible, setQueueModalVisible] = useState(false);
  const [manualIsbnModalVisible, setManualIsbnModalVisible] = useState(false);
  const [manualIsbn, setManualIsbn] = useState('');
  const [bypassCache, setBypassCache] = useState(false);
  
  const { enqueue, queue } = useRequestQueue();
  const abortControllerRef = useRef<AbortController | null>(null);

  const db = useDatabase();

  useEffect(() => {
    const getCameraPermissions = async () => {
      const { status } = await Camera.requestCameraPermissionsAsync();
      setHasPermission(status === 'granted');
    };

    getCameraPermissions();
  }, []);

  useEffect(() => {
    navigation.setOptions({ title: t('scanner.title') });
  }, [t, navigation]);

  useEffect(() => {
    SafeStorage.getItem('scannerQuickAdd').then(val => {
      if (val === 'true') setIsQuickAddMode(true);
    });
    SafeStorage.getItem('scannerBypassCache').then(val => {
      if (val === 'true') setBypassCache(true);
    });
  }, []);

  const handleSetQuickAdd = (val: boolean) => {
    setIsQuickAddMode(val);
    SafeStorage.setItem('scannerQuickAdd', val.toString());
  };

  const handleSetBypassCache = (val: boolean) => {
    setBypassCache(val);
    SafeStorage.setItem('scannerBypassCache', val.toString());
  };

  useFocusEffect(
    useCallback(() => {
      setScanned(false);
    }, [])
  );

  const resumeScanning = () => {
    setTimeout(() => setScanned(false), 2000);
  };

  const quickAdd = async (isbn: string, bypassCache?: boolean) => {
    enqueue(isbn, bypassCache);
    resumeScanning();
  };

  const processIsbn = async (isbn: string) => {
    const existingBook = await getBookByIsbn(db, isbn);
    if (existingBook) {
      Alert.alert(
        t('alerts.bookAlreadyExistsTitle'),
        t('alerts.bookAlreadyExistsMsg', { title: existingBook.title }),
        [
          { text: t('common.cancel'), style: 'cancel', onPress: resumeScanning },
          { text: isQuickAddMode ? t('alerts.quickAddAnyway') : t('alerts.addAnyway'), onPress: () => isQuickAddMode ? quickAdd(isbn, bypassCache) : navigateToMetadata(isbn, false, bypassCache) }
        ]
      );
    } else {
      if (isQuickAddMode) {
        quickAdd(isbn, bypassCache);
      } else {
        navigateToMetadata(isbn, false, bypassCache);
      }
    }
  };

  const navigateToMetadata = (isbn: string, skipFetch: boolean = false, bypassCache?: boolean) => {
    navigation.navigate('MetadataSelection', { isbn, skipFetch, bypassCache });
  };

  const handleManualSubmit = (action: 'queue' | 'search') => {
    const isbn = manualIsbn.trim();
    if (!isbn) return;

    if (!isValidISBN(isbn)) {
      Alert.alert(
        t('alerts.invalidIsbnTitle', 'Invalid ISBN'),
        t('alerts.invalidIsbnMsg', 'The entered ISBN is not valid.')
      );
      return;
    }
    
    setManualIsbnModalVisible(false);
    setManualIsbn('');

    if (action === 'queue') {
      quickAdd(isbn, bypassCache);
    } else {
      navigateToMetadata(isbn, false, bypassCache);
    }
  };

  const handleBarCodeScanned = ({ type, data }: { type: string; data: string }) => {
    if (scanned) return;
    setScanned(true);
    processIsbn(data);
  };



  const requestPermissionAgain = async () => {
    const { status } = await Camera.requestCameraPermissionsAsync();
    setHasPermission(status === 'granted');
  };

  if (hasPermission === null) {
    return (
      <View style={[styles.centeredContainer, { backgroundColor: colors.background }]}>
        <Text style={styles.permissionEmoji}>📷</Text>
        <Text style={[styles.text, { color: colors.text }]}>{t('screens.Scanner.requestingPermission')}</Text>
      </View>
    );
  }
  if (hasPermission === false) {
    return (
      <View style={[styles.centeredContainer, { backgroundColor: colors.background }]}>
        <View style={[styles.permissionCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={styles.permissionEmoji}>🔒</Text>
          <Text style={[styles.permissionTitle, { color: colors.text }]}>{t('screens.Scanner.denied')}</Text>
          <Text style={[styles.permissionText, { color: colors.textSecondary }]}>
            Bukz needs access to your camera to scan book barcodes. You can enable it in system settings or input the ISBN manually below.
          </Text>

          <TouchableOpacity
            style={[styles.permissionButton, { backgroundColor: colors.primary }]}
            activeOpacity={0.7}
            onPress={requestPermissionAgain}
          >
            <Text style={styles.permissionButtonText}>{t('screens.Scanner.grant')}</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }


  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>

      <View style={styles.cameraWrapper}>
          {Platform.OS === 'web' && (
            <View style={styles.webWarning}>
              <Text style={styles.webWarningText}>
                ⚠️ Camera scanning is experimental on Web. Please enter the ISBN manually below if it fails.
              </Text>
            </View>
          )}
          <View style={{ flex: 1 }}>
            <CameraView
              style={styles.camera}
              onBarcodeScanned={scanned ? undefined : handleBarCodeScanned}
              autofocus={enableAutoFocus ? 'on' : 'off'}
              enableTorch={enableTorch}
            />
            <View style={[StyleSheet.absoluteFill, styles.overlay]}>
              <View style={styles.scanFrameContainer}>
                {/* Corners styling */}
                <View style={[styles.corner, styles.topLeftCorner]} />
                <View style={[styles.corner, styles.topRightCorner]} />
                <View style={[styles.corner, styles.bottomLeftCorner]} />
                <View style={[styles.corner, styles.bottomRightCorner]} />

                <View style={styles.scanFrame} />
                <View style={styles.scanLine} />
              </View>

              <Text style={styles.instructionText}>{t('scanner.scanPrompt')}</Text>
            </View>
          </View>
        </View>
        <TouchableOpacity 
          style={styles.settingsFab} 
          activeOpacity={0.8}
          onPress={() => setSettingsModalVisible(true)}
        >
          <Text style={styles.settingsFabIcon}>⚙️</Text>
        </TouchableOpacity>

        <TouchableOpacity 
          style={[styles.settingsFab, { top: Platform.OS === 'ios' ? 116 : 96 }]} 
          activeOpacity={0.8}
          onPress={() => setManualIsbnModalVisible(true)}
        >
          <Text style={styles.settingsFabIcon}>⌨️</Text>
        </TouchableOpacity>

        {(queue.length > 0 || isQuickAddMode) && (
          <TouchableOpacity 
            style={[styles.settingsFab, { right: undefined, left: 24, width: 'auto', paddingHorizontal: 16 }]} 
            activeOpacity={0.8}
            onPress={() => setQueueModalVisible(true)}
          >
            <Text style={[styles.settingsFabIcon, { fontSize: 16, fontWeight: '700' }]}>
              Queue {queue.length > 0 ? `(${queue.length})` : ''}
            </Text>
          </TouchableOpacity>
        )}



      <Modal
        visible={settingsModalVisible}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setSettingsModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>{t('scanner.settings')}</Text>
              <TouchableOpacity onPress={() => setSettingsModalVisible(false)}>
                <Text style={[styles.modalCloseText, { color: colors.primary }]}>{t('common.close')}</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.settingRow}>
              <View style={styles.settingRowText}>
                <Text style={[styles.settingTitle, { color: colors.text }]}>{t('home.addBook')}</Text>
                <Text style={[styles.settingDesc, { color: colors.textSecondary }]}>{t('scanner.subtitle')}</Text>
              </View>
              <View style={styles.switchContainer}>
                <Switch
                  value={isQuickAddMode}
                  onValueChange={handleSetQuickAdd}
                  trackColor={{ false: colors.border, true: colors.primary }}
                  thumbColor={Platform.OS === 'ios' ? '#fff' : (isQuickAddMode ? '#fff' : '#f4f3f4')}
                />
              </View>
            </View>

            <View style={styles.settingRow}>
              <View style={styles.settingRowText}>
                <Text style={[styles.settingTitle, { color: colors.text }]}>{t('queue.bypassApiCache')}</Text>
                <Text style={[styles.settingDesc, { color: colors.textSecondary }]}>{t('queue.bypassCacheDesc')}</Text>
              </View>
              <View style={styles.switchContainer}>
                <Switch
                  value={bypassCache}
                  onValueChange={handleSetBypassCache}
                  trackColor={{ false: colors.border, true: colors.primary }}
                  thumbColor={Platform.OS === 'ios' ? '#fff' : (bypassCache ? '#fff' : '#f4f3f4')}
                />
              </View>
            </View>

            <View style={styles.settingRow}>
              <View style={styles.settingRowText}>
                <Text style={[styles.settingTitle, { color: colors.text }]}>{t('scanner.autoTorch')}</Text>
                <Text style={[styles.settingDesc, { color: colors.textSecondary }]}>{t('scanner.flashOn')}</Text>
              </View>
              <View style={styles.switchContainer}>
                <Switch
                  value={enableTorch}
                  onValueChange={setEnableTorch}
                  trackColor={{ false: colors.border, true: colors.primary }}
                  thumbColor={Platform.OS === 'ios' ? '#fff' : (enableTorch ? '#fff' : '#f4f3f4')}
                />
              </View>
            </View>

            <View style={styles.settingRow}>
              <View style={styles.settingRowText}>
                <Text style={[styles.settingTitle, { color: colors.text }]}>{t('scanner.scanPrompt')}</Text>
                <Text style={[styles.settingDesc, { color: colors.textSecondary }]}>{t('scanner.scanPrompt')}</Text>
              </View>
              <View style={styles.switchContainer}>
                <Switch
                  value={enableAutoFocus}
                  onValueChange={setEnableAutoFocus}
                  trackColor={{ false: colors.border, true: colors.primary }}
                  thumbColor={Platform.OS === 'ios' ? '#fff' : (enableAutoFocus ? '#fff' : '#f4f3f4')}
                />
              </View>
            </View>
          </View>
        </View>
      </Modal>

      <Modal
        visible={manualIsbnModalVisible}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setManualIsbnModalVisible(false)}
      >
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.modalOverlay}>
          <View style={[styles.modalContent, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>{t('queue.manualIsbn')}</Text>
            </View>
            <TextInput
              style={[styles.textInput, { backgroundColor: colors.inputBg, color: colors.text, borderColor: colors.border }]}
              placeholder={t('queue.enterIsbn')}
              placeholderTextColor={colors.textSecondary}
              value={manualIsbn}
              onChangeText={setManualIsbn}
              keyboardType="numeric"
              autoFocus
            />
            <View style={{ flexDirection: 'column', gap: 12, marginTop: 16 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
                <Text style={[styles.settingDesc, { color: colors.textSecondary }]}>{t('queue.quickAdd')}</Text>
                <Switch
                  value={isQuickAddMode}
                  onValueChange={setIsQuickAddMode}
                  trackColor={{ false: colors.border, true: colors.primary }}
                  thumbColor={Platform.OS === 'ios' ? '#fff' : (isQuickAddMode ? '#fff' : '#f4f3f4')}
                />
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
                <Text style={[styles.settingDesc, { color: colors.textSecondary }]}>{t('queue.bypassCache')}</Text>
                <Switch
                  value={bypassCache}
                  onValueChange={setBypassCache}
                  trackColor={{ false: colors.border, true: colors.primary }}
                  thumbColor={Platform.OS === 'ios' ? '#fff' : (bypassCache ? '#fff' : '#f4f3f4')}
                />
              </View>
            </View>
            <View style={{ marginTop: 24, gap: 8 }}>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <TouchableOpacity 
                  style={[styles.permissionButton, { flex: 1, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.primary }]}
                  onPress={() => handleManualSubmit('search')}
                >
                  <Text style={[styles.permissionButtonText, { color: colors.primary }]}>{t('common.search', 'Search')}</Text>
                </TouchableOpacity>
                <TouchableOpacity 
                  style={[styles.permissionButton, { flex: 1, backgroundColor: colors.primary }]}
                  onPress={() => handleManualSubmit('queue')}
                >
                  <Text style={styles.permissionButtonText}>{t('queue.queue')}</Text>
                </TouchableOpacity>
              </View>
              <TouchableOpacity 
                style={[styles.permissionButton, { backgroundColor: colors.inputBg }]}
                onPress={() => { setManualIsbnModalVisible(false); setManualIsbn(''); }}
              >
                <Text style={[styles.permissionButtonText, { color: colors.textSecondary }]}>{t('common.cancel', 'Cancel')}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <RequestQueueModal 
        visible={queueModalVisible} 
        onClose={() => setQueueModalVisible(false)} 
      />

    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#090d16',
  },
  centeredContainer: {
    flex: 1,
    backgroundColor: '#090d16',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  permissionEmoji: {
    fontSize: 64,
    marginBottom: 16,
  },
  text: {
    color: '#94a3b8',
    textAlign: 'center',
    fontSize: 16,
    fontWeight: '500',
  },
  permissionCard: {
    backgroundColor: '#111827',
    borderWidth: 1,
    borderColor: '#1f2937',
    borderRadius: 20,
    padding: 24,
    width: '100%',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.3,
    shadowRadius: 15,
    elevation: 8,
  },
  permissionTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#f8fafc',
    marginTop: 12,
    marginBottom: 8,
  },
  permissionText: {
    color: '#64748b',
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 24,
  },
  permissionButton: {
    backgroundColor: '#0ea5e9',
    paddingVertical: 14,
    paddingHorizontal: 28,
    borderRadius: 12,
    width: '100%',
    alignItems: 'center',
  },
  permissionButtonText: {
    color: '#090d16',
    fontWeight: 'bold',
    fontSize: 16,
  },
  manualEntryNoPermission: {
    marginTop: 32,
    width: '100%',
  },
  manualLabel: {
    color: '#94a3b8',
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 10,
    textAlign: 'center',
  },
  manualRow: {
    flexDirection: 'row',
    gap: 8,
  },
  manualInput: {
    flex: 1,
    backgroundColor: '#111827',
    borderWidth: 1,
    borderColor: '#1f2937',
    borderRadius: 10,
    paddingHorizontal: 16,
    paddingVertical: 12,
    color: '#f8fafc',
    fontSize: 16,
  },
  manualSubmit: {
    backgroundColor: '#334155',
    justifyContent: 'center',
    paddingHorizontal: 20,
    borderRadius: 10,
  },
  manualSubmitText: {
    color: '#f8fafc',
    fontWeight: 'bold',
  },
  cameraWrapper: {
    flex: 1,
    height: 450,
  },
  camera: {
    flex: 1,
  },
  webWarning: {
    backgroundColor: '#3b0764', // Purple-900
    padding: 12,
    borderBottomWidth: 1,
    borderColor: '#7e22ce', // Purple-600
  },
  webWarningText: {
    color: '#f3e8ff', // Purple-100
    fontSize: 14,
    fontWeight: '600',
    textAlign: 'center',
    lineHeight: 20,
  },
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(9, 13, 22, 0.65)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  scanFrameContainer: {
    position: 'relative',
    width: 260,
    height: 160,
    justifyContent: 'center',
    alignItems: 'center',
  },
  scanFrame: {
    width: 250,
    height: 150,
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.3)',
    backgroundColor: 'rgba(56, 189, 248, 0.03)',
    borderRadius: 12,
  },
  corner: {
    position: 'absolute',
    width: 20,
    height: 20,
    borderColor: '#0ea5e9',
  },
  topLeftCorner: {
    top: 0,
    left: 0,
    borderLeftWidth: 3,
    borderTopWidth: 3,
    borderTopLeftRadius: 12,
  },
  topRightCorner: {
    top: 0,
    right: 0,
    borderRightWidth: 3,
    borderTopWidth: 3,
    borderTopRightRadius: 12,
  },
  bottomLeftCorner: {
    bottom: 0,
    left: 0,
    borderLeftWidth: 3,
    borderBottomWidth: 3,
    borderBottomLeftRadius: 12,
  },
  bottomRightCorner: {
    bottom: 0,
    right: 0,
    borderRightWidth: 3,
    borderBottomWidth: 3,
    borderBottomRightRadius: 12,
  },
  scanLine: {
    position: 'absolute',
    left: 10,
    right: 10,
    height: 2,
    backgroundColor: '#f43f5e',
    opacity: 0.8,
    shadowColor: '#f43f5e',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.8,
    shadowRadius: 4,
    elevation: 4,
  },
  instructionText: {
    color: '#ffffff',
    marginTop: 24,
    fontSize: 14,
    fontWeight: '700',
    backgroundColor: 'rgba(9, 13, 22, 0.85)',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    letterSpacing: 0.5,
    borderWidth: 1,
    borderColor: '#1f2937',
  },
  settingsFab: {
    position: 'absolute',
    top: Platform.OS === 'ios' ? 60 : 40,
    right: 20,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(15, 23, 42, 0.7)',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },
  settingsFabIcon: {
    fontSize: 24,
  },
  quickAddingOverlay: {
    ...(StyleSheet.absoluteFill as any),
    backgroundColor: 'rgba(9, 13, 22, 0.8)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 1000,
  },
  quickAddingText: {
    color: '#f8fafc',
    marginTop: 16,
    fontSize: 16,
    fontWeight: '600',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  modalContent: {
    backgroundColor: '#111827',
    width: '100%',
    borderRadius: 20,
    padding: 24,
    borderWidth: 1,
    borderColor: '#1f2937',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 24,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#f8fafc',
  },
  modalCloseText: {
    color: '#0ea5e9',
    fontSize: 16,
    fontWeight: '600',
  },
  settingRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#1f2937',
  },
  settingRowText: {
    flex: 1,
    paddingRight: 16,
  },
  switchContainer: {
    alignItems: 'flex-end',
    justifyContent: 'center',
    minWidth: 52,
  },
  settingTitle: {
    color: '#f8fafc',
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 4,
  },
  settingDesc: {
    color: '#64748b',
    fontSize: 13,
  },
});
