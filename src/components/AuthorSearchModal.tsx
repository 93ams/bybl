import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, Modal, TouchableOpacity, TextInput, FlatList, KeyboardAvoidingView, Platform, Alert } from 'react-native';
import { AuthorReadModel } from '../domain/types';
import { getAuthors, saveAuthorEvent } from '../db/repository';
import { useDatabase } from '../db/DatabaseContext';
import { useTheme } from '../theme/ThemeContext';
import { useTranslation } from 'react-i18next';
import { v4 as uuidv4 } from 'uuid';

interface Props {
  visible: boolean;
  onClose: () => void;
  onSelectAuthor: (author: {id: string, name: string}) => void;
}

export default function AuthorSearchModal({ visible, onClose, onSelectAuthor }: Props) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const [authors, setAuthors] = useState<AuthorReadModel[]>([]);
  const [filteredAuthors, setFilteredAuthors] = useState<AuthorReadModel[]>([]);
  const [isFocused, setIsFocused] = useState(false);

  const db = useDatabase();

  useEffect(() => {
    if (visible) {
      loadAuthors();
    } else {
      setQuery('');
      setAuthors([]);
      setFilteredAuthors([]);
    }
  }, [visible]);

  useEffect(() => {
    if (query.trim() === '') {
      setFilteredAuthors(authors);
    } else {
      const q = query.toLowerCase();
      setFilteredAuthors(authors.filter(a => a.name.toLowerCase().includes(q)));
    }
  }, [query, authors]);

  const loadAuthors = async () => {
    try {
      const results = await getAuthors(db);
      setAuthors(results);
      setFilteredAuthors(results);
    } catch (e) {
      console.error(e);
    }
  };

  const handleCreateNew = async () => {
    if (!query.trim()) return;
    const name = query.trim();
    try {
      const id = uuidv4();
      await saveAuthorEvent(db, id, 'AuthorRegistered', { name });
      onSelectAuthor({ id, name });
    } catch (e) {
      console.error(e);
      Alert.alert(t('common.error'), 'Failed to create author.');
    }
  };

  const exactMatchExists = authors.some(a => a.name.toLowerCase() === query.trim().toLowerCase());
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
            <Text style={[styles.title, { color: colors.text }]}>{t('authors.searchPlaceholder', 'Search Authors')}</Text>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Text style={[styles.closeBtnText, { color: colors.textSecondary }]}>✕</Text>
            </TouchableOpacity>
          </View>
          
          <TextInput
            style={[styles.input, { backgroundColor: colors.inputBg, borderColor: isFocused ? colors.primary : colors.border, color: colors.text }]}
            placeholder={t('authors.searchPlaceholder', 'Search authors...')}
            placeholderTextColor={colors.textSecondary}
            value={query}
            onChangeText={setQuery}
            onFocus={() => setIsFocused(true)}
            onBlur={() => setIsFocused(false)}
            autoFocus
          />

          <FlatList
            data={filteredAuthors}
            keyExtractor={item => item.id}
            contentContainerStyle={styles.listContent}
            renderItem={({ item }) => (
              <TouchableOpacity style={[styles.authorItem, { borderBottomColor: colors.border }]} onPress={() => onSelectAuthor({ id: item.id, name: item.name })}>
                <Text style={styles.authorIcon}>✍️</Text>
                <Text style={[styles.authorName, { color: colors.text }]}>{item.name}</Text>
              </TouchableOpacity>
            )}
            ListFooterComponent={
              showCreateOption ? (
                <TouchableOpacity style={[styles.createItem, { borderBottomColor: colors.border }]} onPress={handleCreateNew}>
                  <Text style={[styles.createIcon, { color: colors.primary }]}>+</Text>
                  <Text style={[styles.createText, { color: colors.primary }]}>Create new author: <Text style={styles.createName}>"{query.trim()}"</Text></Text>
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
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' },
  modalContent: { borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24, height: '75%', borderWidth: 1 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 },
  title: { fontSize: 20, fontWeight: 'bold' },
  closeBtn: { padding: 8 },
  closeBtnText: { fontSize: 20 },
  input: { borderWidth: 1, borderRadius: 12, padding: 14, fontSize: 16, marginBottom: 16 },
  listContent: { paddingBottom: 24 },
  authorItem: { flexDirection: 'row', alignItems: 'center', paddingVertical: 16, borderBottomWidth: 1 },
  authorIcon: { fontSize: 24, marginRight: 16 },
  authorName: { fontSize: 16, fontWeight: '500' },
  createItem: { flexDirection: 'row', alignItems: 'center', paddingVertical: 16, borderBottomWidth: 1 },
  createIcon: { fontSize: 24, marginRight: 16, fontWeight: 'bold' },
  createText: { fontSize: 16, fontWeight: '500' },
  createName: { fontWeight: 'bold' },
});
