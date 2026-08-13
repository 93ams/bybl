import React, { useState } from 'react';
import { Modal, View, Text, StyleSheet, TouchableOpacity, ActivityIndicator, Image, Alert } from 'react-native';
import TextRecognition from '@react-native-ml-kit/text-recognition';
import * as ImagePicker from 'expo-image-picker';
import { useTheme } from '../theme/ThemeContext';
import { useTranslation } from 'react-i18next';

interface Props {
  visible: boolean;
  onClose: () => void;
  onTextExtracted: (text: string) => void;
}

export default function OCRScannerModal({ visible, onClose, onTextExtracted }: Props) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const [imageUri, setImageUri] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);

  const handlePickImage = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert(t('common.error'), 'Permission to access media library is required.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      quality: 1,
    });
    if (!result.canceled && result.assets && result.assets.length > 0) {
      setImageUri(result.assets[0].uri);
    }
  };

  const handleCaptureImage = async () => {
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert(t('common.error'), 'Permission to access camera is required.');
      return;
    }
    const result = await ImagePicker.launchCameraAsync({
      allowsEditing: true,
      quality: 1,
    });
    if (!result.canceled && result.assets && result.assets.length > 0) {
      setImageUri(result.assets[0].uri);
    }
  };

  const processImage = async () => {
    if (!imageUri) return;
    setIsProcessing(true);
    try {
      const result = await TextRecognition.recognize(imageUri);
      if (result && result.text) {
        onTextExtracted(result.text);
        handleClose();
      } else {
        Alert.alert(t('components.OCRScannerModal.alertNoText'), 'Could not detect any text in the image.');
      }
    } catch (e) {
      console.error(e);
      Alert.alert(t('components.OCRScannerModal.alertOcrFailed'), 'An error occurred while processing the image.');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleClose = () => {
    setImageUri(null);
    setIsProcessing(false);
    onClose();
  };

  return (
    <Modal visible={visible} animationType="slide" transparent>
      <View style={styles.overlay}>
        <View style={[styles.container, { backgroundColor: colors.card }]}>
          <View style={styles.header}>
            <Text style={[styles.title, { color: colors.text }]}>{t('components.OCRScannerModal.ocrScanner')}</Text>
            <TouchableOpacity onPress={handleClose}>
              <Text style={{ color: colors.primary, fontSize: 16, fontWeight: 'bold' }}>{t('common.close', 'Close')}</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.content}>
            {imageUri ? (
              <View style={styles.imageContainer}>
                <Image source={{ uri: imageUri }} style={styles.image} resizeMode="contain" />
                {isProcessing && (
                  <View style={styles.processingOverlay}>
                    <ActivityIndicator size="large" color={colors.primary} />
                    <Text style={{ color: '#FFF', marginTop: 12, fontWeight: 'bold' }}>{t('components.OCRScannerModal.extractingText')}</Text>
                  </View>
                )}
              </View>
            ) : (
              <View style={styles.placeholderContainer}>
                <Text style={[styles.placeholderText, { color: colors.textSecondary }]}>
                  Take a photo of a book cover or page to extract text automatically.
                </Text>
              </View>
            )}

            <View style={styles.actions}>
              {!imageUri ? (
                <>
                  <TouchableOpacity style={[styles.btn, { backgroundColor: colors.primary }]} onPress={handleCaptureImage}>
                    <Text style={styles.btnText}>{t('components.OCRScannerModal.takePhoto')}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={[styles.btn, { backgroundColor: colors.inputBg, borderColor: colors.border, borderWidth: 1 }]} onPress={handlePickImage}>
                    <Text style={[styles.btnText, { color: colors.text }]}>{t('components.OCRScannerModal.chooseGallery')}</Text>
                  </TouchableOpacity>
                </>
              ) : (
                <>
                  <TouchableOpacity style={[styles.btn, { backgroundColor: colors.primary }]} onPress={processImage} disabled={isProcessing}>
                    <Text style={styles.btnText}>{isProcessing ? 'Processing...' : '✨ Extract Text'}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={[styles.btn, { backgroundColor: colors.inputBg, borderColor: colors.border, borderWidth: 1 }]} onPress={() => setImageUri(null)} disabled={isProcessing}>
                    <Text style={[styles.btnText, { color: colors.text }]}>{t('components.OCRScannerModal.retake')}</Text>
                  </TouchableOpacity>
                </>
              )}
            </View>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'center', padding: 20 },
  container: { borderRadius: 16, overflow: 'hidden' },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 20, borderBottomWidth: 1, borderBottomColor: 'rgba(150,150,150,0.2)' },
  title: { fontSize: 18, fontWeight: '700' },
  content: { padding: 20 },
  imageContainer: { width: '100%', height: 300, borderRadius: 12, overflow: 'hidden', position: 'relative', marginBottom: 20, backgroundColor: '#000' },
  image: { width: '100%', height: '100%' },
  processingOverlay: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', alignItems: 'center' },
  placeholderContainer: { height: 200, justifyContent: 'center', alignItems: 'center', marginBottom: 20, padding: 20 },
  placeholderText: { textAlign: 'center', fontSize: 16 },
  actions: { gap: 12 },
  btn: { padding: 16, borderRadius: 12, alignItems: 'center' },
  btnText: { color: '#FFF', fontSize: 16, fontWeight: '600' },
});
