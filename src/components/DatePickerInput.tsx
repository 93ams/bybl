import React, { useState } from 'react';
import { View, Text, TouchableOpacity, Platform, Modal, StyleSheet } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { useTheme } from '../theme/ThemeContext';
import { useTranslation } from 'react-i18next';

interface Props {
  value: string; // YYYY-MM-DD
  onChange: (date: string) => void;
  placeholder?: string;
  style?: any;
  testID?: string;
}

export default function DatePickerInput({ value, onChange, placeholder, style, testID }: Props) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [show, setShow] = useState(false);

  // Safely parse date or fallback to today
  let dateObj = new Date();
  if (value && !isNaN(Date.parse(value))) {
    dateObj = new Date(value);
  }

  const handleValueChange = (event: any, selectedDate?: Date) => {
    if (Platform.OS === 'android') {
      setShow(false);
    }
    if (selectedDate) {
      onChange(selectedDate.toISOString().split('T')[0]);
    }
  };

  const handleDismiss = () => {
    setShow(false);
  };

  return (
    <View>
      <TouchableOpacity 
        testID={testID}
        style={style} 
        activeOpacity={0.8}
        onPress={() => setShow(true)}
      >
        <Text style={{ color: value ? colors.text : colors.textSecondary, fontSize: 16 }}>
          {value || placeholder || t('components.DatePickerInput.placeholderDate')}
        </Text>
      </TouchableOpacity>

      {Platform.OS === 'ios' ? (
        <Modal visible={show} transparent animationType="slide">
          <View style={styles.modalOverlay}>
            <View style={[styles.pickerContainer, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <View style={[styles.pickerHeader, { borderBottomColor: colors.border }]}>
                <TouchableOpacity onPress={() => setShow(false)}>
                  <Text style={[styles.doneText, { color: colors.primary }]}>{t('components.DatePickerInput.done')}</Text>
                </TouchableOpacity>
              </View>
              <DateTimePicker
                value={dateObj}
                mode="date"
                display="spinner"
                onValueChange={handleValueChange}
                onDismiss={handleDismiss}
                textColor={colors.text}
              />
            </View>
          </View>
        </Modal>
      ) : (
        show && (
          <DateTimePicker
            value={dateObj}
            mode="date"
            display="default"
            onValueChange={handleValueChange}
            onDismiss={handleDismiss}
          />
        )
      )}
    </View>
  );
}


const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0,0,0,0.5)'
  },
  pickerContainer: {
    backgroundColor: '#111827',
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    paddingBottom: 24,
  },
  pickerHeader: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#1f2937'
  },
  doneText: {
    color: '#0ea5e9',
    fontWeight: 'bold',
    fontSize: 16,
  }
});
