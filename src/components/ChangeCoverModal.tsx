import React, { useState } from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  Image,
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { useTheme } from '../theme/ThemeContext';
import { pickCoverImage, verifyAndCacheImageUrl, cacheImageLocally } from '../services/coverCache';

interface Props {
  visible: boolean;
  currentCoverUrl?: string;
  onClose: () => void;
  onSelectCover: (coverUrl: string | null) => Promise<void>;
}

export default function ChangeCoverModal({
  visible,
  currentCoverUrl,
  onClose,
  onSelectCover,
}: Props) {
  const { colors } = useTheme();
  const { t } = useTranslation();

  const [imageUrlInput, setImageUrlInput] = useState('');
  const [showUrlInput, setShowUrlInput] = useState(false);
  const [isVerifyingImage, setIsVerifyingImage] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);

  const handleResetState = () => {
    setImageUrlInput('');
    setShowUrlInput(false);
    setIsVerifyingImage(false);
    setIsProcessing(false);
  };

  const handleClose = () => {
    handleResetState();
    onClose();
  };

  const handlePick = async (useCamera: boolean) => {
    setIsProcessing(true);
    try {
      const uri = await pickCoverImage(useCamera);
      if (uri) {
        const cached = await cacheImageLocally(uri);
        await onSelectCover(cached || uri);
        handleClose();
      }
    } catch (e) {
      console.error(e);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleVerifyUrl = async () => {
    if (!imageUrlInput.trim()) return;
    setIsVerifyingImage(true);
    try {
      const res = await verifyAndCacheImageUrl(imageUrlInput.trim());
      if (res.valid && res.localUri) {
        await onSelectCover(res.localUri);
        handleClose();
      } else {
        Alert.alert(t('common.error'), t('manualAdd.invalidImageUrl'));
      }
    } catch (e) {
      Alert.alert(t('common.error'), t('manualAdd.invalidImageUrl'));
    } finally {
      setIsVerifyingImage(false);
    }
  };

  const handleRemove = async () => {
    setIsProcessing(true);
    try {
      await onSelectCover(null);
      handleClose();
    } catch (e) {
      console.error(e);
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <Modal
      visible={visible}
      animationType="fade"
      transparent={true}
      onRequestClose={handleClose}
    >
      <KeyboardAvoidingView
        style={[styles.modalOverlay, { flex: 1 }]}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View
          style={[
            styles.modalContent,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          <Text style={[styles.modalTitle, { color: colors.text }]}>
            🖼️ {t('manualAdd.changeCover')}
          </Text>

          {currentCoverUrl ? (
            <View style={styles.previewRow}>
              <Image
                source={{ uri: currentCoverUrl }}
                style={[styles.previewImage, { backgroundColor: colors.inputBg }]}
                resizeMode="cover"
              />
              <Text style={{ color: colors.textSecondary, fontSize: 13, flex: 1 }}>
                {t('manualAdd.customCover')}
              </Text>
            </View>
          ) : null}

          {isProcessing ? (
            <View style={{ paddingVertical: 20, alignItems: 'center' }}>
              <ActivityIndicator size="large" color={colors.primary} />
            </View>
          ) : (
            <View style={styles.buttonStack}>
              <TouchableOpacity
                style={[
                  styles.optionBtn,
                  { backgroundColor: colors.inputBg, borderColor: colors.border },
                ]}
                onPress={() => handlePick(false)}
                activeOpacity={0.7}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
                  <Text style={{ fontSize: 16, lineHeight: 20 }}>🖼️</Text>
                  <Text style={[styles.optionBtnText, { color: colors.text }]}>
                    {t('manualAdd.gallery')}
                  </Text>
                </View>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.optionBtn,
                  { backgroundColor: colors.inputBg, borderColor: colors.border },
                ]}
                onPress={() => handlePick(true)}
                activeOpacity={0.7}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
                  <Text style={{ fontSize: 16, lineHeight: 20 }}>📷</Text>
                  <Text style={[styles.optionBtnText, { color: colors.text }]}>
                    {t('manualAdd.takePhoto')}
                  </Text>
                </View>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.optionBtn,
                  {
                    backgroundColor: showUrlInput ? colors.primary : colors.inputBg,
                    borderColor: showUrlInput ? colors.primary : colors.border,
                  },
                ]}
                onPress={() => setShowUrlInput(!showUrlInput)}
                activeOpacity={0.7}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
                  <Text style={{ fontSize: 16, lineHeight: 20 }}>🔗</Text>
                  <Text
                    style={[
                      styles.optionBtnText,
                      { color: showUrlInput ? '#FFFFFF' : colors.text },
                    ]}
                  >
                    {t('manualAdd.addByUrl')}
                  </Text>
                </View>
              </TouchableOpacity>

              {showUrlInput && (
                <View style={styles.urlRow}>
                  <TextInput
                    style={[
                      styles.input,
                      {
                        flex: 1,
                        backgroundColor: colors.inputBg,
                        color: colors.text,
                        borderColor: colors.border,
                      },
                    ]}
                    value={imageUrlInput}
                    onChangeText={setImageUrlInput}
                    placeholder={t('components.ChangeCoverModal.placeholderUrl')}
                    placeholderTextColor={colors.textSecondary}
                    autoCapitalize="none"
                    keyboardType="url"
                  />
                  <TouchableOpacity
                    style={[
                      styles.verifyBtn,
                      { backgroundColor: colors.primary, borderColor: colors.primary },
                    ]}
                    onPress={handleVerifyUrl}
                    disabled={isVerifyingImage || !imageUrlInput.trim()}
                  >
                    {isVerifyingImage ? (
                      <ActivityIndicator color="#FFF" size="small" />
                    ) : (
                      <Text style={styles.verifyBtnText}>{t('components.ChangeCoverModal.verify')}</Text>
                    )}
                  </TouchableOpacity>
                </View>
              )}

              {currentCoverUrl ? (
                <TouchableOpacity
                  style={styles.removeBtn}
                  onPress={handleRemove}
                  activeOpacity={0.7}
                >
                  <Text style={[styles.removeBtnText, { color: colors.danger }]}>
                    ❌ {t('manualAdd.removeCover')}
                  </Text>
                </TouchableOpacity>
              ) : null}
            </View>
          )}

          <TouchableOpacity
            style={[styles.cancelBtn, { backgroundColor: colors.inputBg }]}
            onPress={handleClose}
            activeOpacity={0.7}
          >
            <Text style={[styles.cancelBtnText, { color: colors.textSecondary }]}>
              {t('common.cancel')}
            </Text>
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalOverlay: {
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.6)',
    padding: 20,
  },
  modalContent: {
    width: '100%',
    maxWidth: 400,
    borderRadius: 16,
    borderWidth: 1,
    padding: 20,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 16,
    textAlign: 'center',
  },
  previewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 16,
    justifyContent: 'center',
  },
  previewImage: {
    width: 50,
    height: 75,
    borderRadius: 6,
  },
  buttonStack: {
    gap: 10,
    marginBottom: 16,
  },
  optionBtn: {
    width: '100%',
    height: 44,
    borderRadius: 10,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  optionBtnText: {
    fontSize: 14,
    fontWeight: '600',
  },
  urlRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 4,
  },
  input: {
    height: 48,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 14,
  },
  verifyBtn: {
    height: 48,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  verifyBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 13,
  },
  removeBtn: {
    alignSelf: 'center',
    paddingVertical: 6,
    marginTop: 4,
  },
  removeBtnText: {
    fontSize: 13,
    fontWeight: '600',
  },
  cancelBtn: {
    width: '100%',
    height: 44,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  cancelBtnText: {
    fontSize: 14,
    fontWeight: '600',
  },
});
