import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, Modal, TouchableOpacity, TextInput, FlatList, KeyboardAvoidingView, Platform, Alert } from 'react-native';
import { ContactReadModel } from '../domain/types';
import { searchContacts, saveContactEvent } from '../db/repository';
import { useDatabase } from '../db/DatabaseContext';
import { useTheme } from '../theme/ThemeContext';
import { useTranslation } from 'react-i18next';
import { v4 as uuidv4 } from 'uuid';

interface Props {
  visible: boolean;
  onClose: () => void;
  onSelectContact: (contact: {id: string, name: string}) => void;
}

export default function ContactSearchModal({ visible, onClose, onSelectContact }: Props) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const [contacts, setContacts] = useState<ContactReadModel[]>([]);
  const [isFocused, setIsFocused] = useState(false);

  const db = useDatabase();

  useEffect(() => {
    if (visible) {
      loadContacts();
    } else {
      setQuery('');
      setContacts([]);
    }
  }, [visible, query]);

  const loadContacts = async () => {
    try {
      const results = await searchContacts(db, query);
      setContacts(results);
    } catch (e) {
      console.error(e);
    }
  };

  const handleCreateNew = async () => {
    if (!query.trim()) return;
    const name = query.trim();
    try {
      const id = uuidv4();
      await saveContactEvent(db, id, 'ContactRegistered', { name });
      onSelectContact({ id, name });
    } catch (e) {
      console.error(e);
      Alert.alert(t('common.error'), 'Failed to create contact.');
    }
  };

  const exactMatchExists = contacts.some(c => c.name.toLowerCase() === query.trim().toLowerCase());
  const showCreateOption = query.trim().length > 0 && !exactMatchExists;

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent={true}
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView 
        style={[styles.modalOverlay, { flex: 1 }]} 
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={[styles.modalContent, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={styles.header}>
            <Text style={[styles.title, { color: colors.text }]}>{t('lendReturn.lendTitle')}</Text>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Text style={[styles.closeBtnText, { color: colors.textSecondary }]}>✕</Text>
            </TouchableOpacity>
          </View>
          
          <TextInput
            style={[styles.input, { backgroundColor: colors.inputBg, borderColor: isFocused ? colors.primary : colors.border, color: colors.text }]}
            placeholder={t('contacts.searchPlaceholder')}
            placeholderTextColor={colors.textSecondary}
            value={query}
            onChangeText={setQuery}
            onFocus={() => setIsFocused(true)}
            onBlur={() => setIsFocused(false)}
            autoFocus
          />

          <FlatList
            data={contacts}
            keyExtractor={item => item.id}
            contentContainerStyle={styles.listContent}
            renderItem={({ item }) => (
              <TouchableOpacity style={[styles.contactItem, { borderBottomColor: colors.border }]} onPress={() => onSelectContact({ id: item.id, name: item.name })}>
                <Text style={styles.contactIcon}>👤</Text>
                <Text style={[styles.contactName, { color: colors.text }]}>{item.name}</Text>
              </TouchableOpacity>
            )}
            ListFooterComponent={
              showCreateOption ? (
                <TouchableOpacity style={[styles.createItem, { borderBottomColor: colors.border }]} onPress={handleCreateNew}>
                  <Text style={[styles.createIcon, { color: colors.primary }]}>+</Text>
                  <Text style={[styles.createText, { color: colors.primary }]}>Create new contact: <Text style={styles.createName}>"{query.trim()}"</Text></Text>
                </TouchableOpacity>
              ) : null
            }
          />
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}


const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: '#090d16',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 24,
    height: '75%',
    borderWidth: 1,
    borderColor: '#1f2937',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  title: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#f8fafc',
  },
  closeBtn: {
    padding: 8,
  },
  closeBtnText: {
    fontSize: 20,
    color: '#64748b',
  },
  input: {
    backgroundColor: '#111827',
    borderWidth: 1,
    borderColor: '#1f2937',
    borderRadius: 12,
    padding: 16,
    color: '#f8fafc',
    fontSize: 16,
    marginBottom: 16,
  },
  inputFocused: {
    borderColor: '#0ea5e9',
  },
  listContent: {
    paddingBottom: 40,
  },
  contactItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#1f2937',
  },
  contactIcon: {
    fontSize: 20,
    marginRight: 16,
  },
  contactName: {
    color: '#f8fafc',
    fontSize: 16,
    fontWeight: '500',
  },
  createItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#1f2937',
  },
  createIcon: {
    fontSize: 20,
    marginRight: 16,
    color: '#0ea5e9',
    fontWeight: 'bold',
  },
  createText: {
    color: '#0ea5e9',
    fontSize: 16,
  },
  createName: {
    fontWeight: 'bold',
  },
});
