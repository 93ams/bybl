import React, { useState, useEffect } from 'react';
import { Modal, View, Text, StyleSheet, TouchableOpacity, TextInput, FlatList, Alert, ScrollView, KeyboardAvoidingView, Platform } from 'react-native';
import { useDatabase } from '../db/DatabaseContext';
import { saveEvent, getContacts } from '../db/repository';
import { ContactReadModel, OriginType } from '../domain/types';
import { useTheme } from '../theme/ThemeContext';
import { useTranslation } from 'react-i18next';

import DatePickerInput from './DatePickerInput';

interface Props {
  visible: boolean;
  bookId: string;
  initialOriginType?: OriginType;
  initialPurchaseLocation?: string;
  initialPurchasePrice?: number;
  initialPurchaseCurrency?: string;
  initialPurchaseDate?: string;
  initialGiftedByContactId?: string;
  initialGiftedByName?: string;
  initialGiftOccasion?: string;
  onClose: () => void;
  onSaved: () => void;
}

export default function BookOriginModal({
  visible,
  bookId,
  initialOriginType = 'PURCHASED',
  initialPurchaseLocation = '',
  initialPurchasePrice,
  initialPurchaseCurrency = 'USD',
  initialPurchaseDate = '',
  initialGiftedByContactId,
  initialGiftedByName = '',
  initialGiftOccasion = '',
  onClose,
  onSaved,
}: Props) {
  const db = useDatabase();
  const { colors } = useTheme();
  const { t } = useTranslation();
  const [originType, setOriginType] = useState<OriginType>(initialOriginType);
  const [purchaseLocation, setPurchaseLocation] = useState(initialPurchaseLocation);
  const [purchasePrice, setPurchasePrice] = useState(initialPurchasePrice ? initialPurchasePrice.toString() : '');
  const [purchaseCurrency, setPurchaseCurrency] = useState(initialPurchaseCurrency);
  const [purchaseDate, setPurchaseDate] = useState(initialPurchaseDate);
  const [giftedByName, setGiftedByName] = useState(initialGiftedByName);
  const [giftedByContactId, setGiftedByContactId] = useState<string | undefined>(initialGiftedByContactId);
  const [giftOccasion, setGiftOccasion] = useState(initialGiftOccasion);
  const [contacts, setContacts] = useState<ContactReadModel[]>([]);

  useEffect(() => {
    if (visible) {
      getContacts(db).then(setContacts).catch(console.error);
    }
  }, [visible, db]);

  const handleSave = async () => {
    try {
      await saveEvent(db, bookId, 'BookOriginUpdated', {
        originType,
        purchaseLocation: originType === 'PURCHASED' ? purchaseLocation.trim() : undefined,
        purchasePrice: originType === 'PURCHASED' && purchasePrice.trim() ? parseFloat(purchasePrice.trim()) : undefined,
        purchaseCurrency: originType === 'PURCHASED' ? purchaseCurrency.trim() : undefined,
        purchaseDate: purchaseDate.trim() || undefined,
        giftedByContactId: originType === 'GIFT' ? giftedByContactId : undefined,
        giftedByName: originType === 'GIFT' ? giftedByName.trim() : undefined,
        giftOccasion: originType === 'GIFT' ? giftOccasion.trim() : undefined,
      });
      onSaved();
      onClose();
    } catch (e) {
      Alert.alert(t('common.error'), 'Failed to update book origin.');
    }
  };


  return (
    <Modal visible={visible} animationType="slide" transparent>
      <KeyboardAvoidingView style={styles.overlay} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <View style={[styles.container, { backgroundColor: colors.card }]}>
          <ScrollView keyboardShouldPersistTaps="handled">
            <Text style={[styles.title, { color: colors.text }]}>{t('manualAdd.acquisitionOrigin')}</Text>

            <View style={styles.typeSelector}>
              {(['PURCHASED', 'GIFT', 'OTHER'] as OriginType[]).map((type) => (
                <TouchableOpacity
                  key={type}
                  style={[
                    styles.typeChip,
                    { backgroundColor: originType === type ? colors.primary : colors.inputBg },
                  ]}
                  onPress={() => setOriginType(type)}
                >
                  <Text
                    style={{
                      color: originType === type ? '#FFF' : colors.text,
                      fontWeight: '600',
                      fontSize: 13,
                    }}
                  >
                    {type === 'PURCHASED' ? t('origin.purchased') : type === 'GIFT' ? t('origin.gift') : t('origin.other')}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            {originType === 'PURCHASED' ? (
              <View>
                <Text style={[styles.label, { color: colors.textSecondary }]}>{t('components.BookOriginModal.purchaseStore')}</Text>
                <TextInput
                  style={[styles.input, { backgroundColor: colors.inputBg, color: colors.text, borderColor: colors.border }]}
                  placeholder={t('components.BookOriginModal.placeholderStore')}
                  placeholderTextColor={colors.textSecondary}
                  value={purchaseLocation}
                  onChangeText={setPurchaseLocation}
                />

                <View style={{ flexDirection: 'row', gap: 12 }}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.label, { color: colors.textSecondary }]}>{t('components.BookOriginModal.price')}</Text>
                    <TextInput
                      style={[styles.input, { backgroundColor: colors.inputBg, color: colors.text, borderColor: colors.border }]}
                      keyboardType="numeric"
                      placeholder={t('components.BookOriginModal.placeholderPrice')}
                      placeholderTextColor={colors.textSecondary}
                      value={purchasePrice}
                      onChangeText={setPurchasePrice}
                    />
                  </View>
                  <View style={{ width: 80 }}>
                    <Text style={[styles.label, { color: colors.textSecondary }]}>{t('components.BookOriginModal.currency')}</Text>
                    <TextInput
                      style={[styles.input, { backgroundColor: colors.inputBg, color: colors.text, borderColor: colors.border }]}
                      placeholder={t('components.BookOriginModal.placeholderCurrency')}
                      placeholderTextColor={colors.textSecondary}
                      value={purchaseCurrency}
                      onChangeText={setPurchaseCurrency}
                    />
                  </View>
                </View>
              </View>
            ) : originType === 'GIFT' ? (
              <View>
                <Text style={[styles.label, { color: colors.textSecondary }]}>{t('components.BookOriginModal.giftedBy')}</Text>
                <TextInput
                  style={[styles.input, { backgroundColor: colors.inputBg, color: colors.text, borderColor: colors.border }]}
                  placeholder={t('components.BookOriginModal.placeholderGifted')}
                  placeholderTextColor={colors.textSecondary}
                  value={giftedByName}
                  onChangeText={setGiftedByName}
                />

                {contacts.length > 0 ? (
                  <View style={{ marginBottom: 12 }}>
                    <Text style={[styles.label, { color: colors.textSecondary }]}>{t('components.BookOriginModal.orPickContact')}</Text>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                      {contacts.map((c) => (
                        <TouchableOpacity
                          key={c.id}
                          style={[
                            styles.chip,
                            { backgroundColor: giftedByContactId === c.id ? colors.primary : colors.inputBg },
                          ]}
                          onPress={() => {
                            setGiftedByContactId(c.id);
                            setGiftedByName(c.name);
                          }}
                        >
                          <Text style={{ color: giftedByContactId === c.id ? '#FFF' : colors.text, fontSize: 13 }}>
                            {c.name}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </ScrollView>
                  </View>
                ) : null}

                <Text style={[styles.label, { color: colors.textSecondary }]}>{t('components.BookOriginModal.occasion')}</Text>
                <TextInput
                  style={[styles.input, { backgroundColor: colors.inputBg, color: colors.text, borderColor: colors.border }]}
                  placeholder={t('components.BookOriginModal.placeholderOccasion')}
                  placeholderTextColor={colors.textSecondary}
                  value={giftOccasion}
                  onChangeText={setGiftOccasion}
                />
              </View>
            ) : null}

            <View style={{ marginTop: 8 }}>
              <Text style={[styles.label, { color: colors.textSecondary }]}>{t('components.BookOriginModal.acquisitionDate')}</Text>
              <DatePickerInput
                style={[styles.input, { backgroundColor: colors.inputBg, color: colors.text, borderColor: colors.border }]}
                value={purchaseDate}
                onChange={setPurchaseDate}
                placeholder={t('components.BookOriginModal.placeholderDate')}
              />
            </View>

            <View style={styles.buttonRow}>
              <TouchableOpacity style={[styles.btn, { backgroundColor: colors.inputBg }]} onPress={onClose}>
                <Text style={{ color: colors.text }}>{t('common.cancel')}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.btn, { backgroundColor: colors.primary }]} onPress={handleSave}>
                <Text style={{ color: '#FFF', fontWeight: '600' }}>{t('components.BookOriginModal.saveOrigin')}</Text>
              </TouchableOpacity>
            </View>

          </ScrollView>
        </View>
      </KeyboardAvoidingView>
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
    maxHeight: '80%',
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 16,
  },
  typeSelector: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 16,
  },
  typeChip: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 8,
    alignItems: 'center',
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 6,
  },
  input: {
    borderWidth: 1,
    borderRadius: 8,
    padding: 10,
    marginBottom: 12,
    fontSize: 14,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    marginRight: 8,
    marginBottom: 8,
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
