import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, Modal, TouchableOpacity, TextInput, KeyboardAvoidingView, Platform, Alert } from 'react-native';
import { useDatabase } from '../db/DatabaseContext';
import { saveContactEvent, updateContactAndLoans } from '../db/repository';
import { useTheme } from '../theme/ThemeContext';
import { useTranslation } from 'react-i18next';
import { v4 as uuidv4 } from 'uuid';
import { ContactReadModel, ContactCategoryReadModel } from '../domain/types';
import { getContactCategories } from '../db/repository';

interface Props {
  visible: boolean;
  onClose: () => void;
  onContactSaved: () => void;
  initialContact?: ContactReadModel | null;
}

export default function ContactModal({ visible, onClose, onContactSaved, initialContact }: Props) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const [name, setName] = useState('');
  const [section, setSection] = useState('General');
  const [categories, setCategories] = useState<ContactCategoryReadModel[]>([]);
  const db = useDatabase();

  useEffect(() => {
    if (visible) {
      if (initialContact) {
        setName(initialContact.name);
        setSection(initialContact.section || 'General');
      } else {
        setName('');
        setSection('General');
      }
    }
  }, [visible, initialContact]);

  useEffect(() => {
    if (visible) {
      getContactCategories(db).then(setCategories).catch(console.error);
    }
  }, [visible, db]);

  const handleSave = async () => {
    if (!name.trim()) return;
    try {
      if (initialContact) {
        await updateContactAndLoans(
          db,
          initialContact.id,
          initialContact.name,
          name.trim(),
          section.trim() || 'General'
        );
      } else {
        await saveContactEvent(db, uuidv4(), 'ContactRegistered', { 
          name: name.trim(),
          section: section.trim() || 'General',
        });
      }
      onContactSaved();
      onClose();
    } catch (e) {
      console.error(e);
      Alert.alert(t('common.error'), 'Failed to save contact.');
    }
  };

  const presetSections = categories.map(c => c.name);
  if (presetSections.length === 0) {
    presetSections.push('General', 'Friends', 'Family', 'Work', 'Book Club');
  }
  const isEditing = !!initialContact;

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent={true}
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView 
        style={[styles.modalOverlay, { flex: 1 }]} 
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <View style={[styles.modalContent, { backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1 }]}>
          <Text style={[styles.modalTitle, { color: colors.text }]}>
            {isEditing ? t('contacts.editContact', 'Edit Contact') : t('contacts.addContact')}
          </Text>
          <Text style={[styles.modalSubtitle, { color: colors.textSecondary }]}>
            {isEditing ? 'Update contact profile and section.' : 'Create a new contact profile and section.'}
          </Text>
          
          <TextInput
            style={[styles.input, { backgroundColor: colors.inputBg, color: colors.text, borderColor: colors.border }]}
            placeholder={t('contacts.contactName')}
            placeholderTextColor={colors.textSecondary}
            value={name}
            onChangeText={setName}
            autoFocus
          />

          <Text style={{ color: colors.textSecondary, fontSize: 12, fontWeight: '600', marginBottom: 6 }}>{t('components.ContactModal.sectionCategory')}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
            {presetSections.map((s) => (
              <TouchableOpacity
                key={s}
                style={{
                  paddingHorizontal: 10,
                  paddingVertical: 5,
                  borderRadius: 12,
                  backgroundColor: section === s ? colors.primary : colors.inputBg,
                  borderWidth: 1,
                  borderColor: section === s ? colors.primary : colors.border,
                }}
                onPress={() => setSection(section === s ? 'General' : s)}
              >
                <Text style={{ color: section === s ? '#FFF' : colors.textSecondary, fontSize: 12, fontWeight: '600' }}>{s}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <View style={styles.actions}>
            <TouchableOpacity 
              style={styles.cancelButton} 
              onPress={() => {
                onClose();
              }}
            >
              <Text style={styles.cancelText}>{t('common.cancel')}</Text>
            </TouchableOpacity>
            <TouchableOpacity 
              style={[styles.saveButton, !name.trim() && styles.saveButtonDisabled]} 
              onPress={handleSave}
              disabled={!name.trim()}
            >
              <Text style={styles.saveText}>{t('common.save')}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalOverlay: {
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center',
    padding: 24,
  },
  modalContent: {
    backgroundColor: '#1e293b',
    borderRadius: 20,
    padding: 24,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#f8fafc',
    marginBottom: 4,
  },
  modalSubtitle: {
    fontSize: 14,
    color: '#94a3b8',
    marginBottom: 20,
  },
  input: {
    backgroundColor: '#0f172a',
    borderWidth: 1,
    borderColor: '#334155',
    borderRadius: 12,
    padding: 16,
    color: '#f8fafc',
    fontSize: 16,
    marginBottom: 24,
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 12,
  },
  cancelButton: {
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 12,
  },
  cancelText: {
    color: '#94a3b8',
    fontWeight: '600',
    fontSize: 15,
  },
  saveButton: {
    backgroundColor: '#0ea5e9',
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: 12,
  },
  saveButtonDisabled: {
    opacity: 0.5,
  },
  saveText: {
    color: '#090d16',
    fontWeight: 'bold',
    fontSize: 15,
  },
});
