import React, { useState, useCallback } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, TextInput, Alert, Modal, KeyboardAvoidingView, Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useFocusEffect } from '@react-navigation/native';
import { RootStackParamList } from '../navigation/types';
import { AuthorReadModel } from '../domain/types';
import { getAuthors, saveAuthorEvent } from '../db/repository';
import { useDatabase } from '../db/DatabaseContext';
import { useTheme } from '../theme/ThemeContext';
import { useTranslation } from 'react-i18next';
import { v4 as uuidv4 } from 'uuid';

type AuthorsNavigationProp = NativeStackNavigationProp<RootStackParamList, 'Authors'>;

interface Props {
  navigation: AuthorsNavigationProp;
}

export default function AuthorsScreen({ navigation }: Props) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const [authors, setAuthors] = useState<AuthorReadModel[]>([]);
  const [search, setSearch] = useState('');
  const [addModalVisible, setAddModalVisible] = useState(false);
  const [isSelectionMode, setIsSelectionMode] = useState(false);
  const [selectedAuthorIds, setSelectedAuthorIds] = useState<string[]>([]);
  
  const [newAuthorName, setNewAuthorName] = useState('');
  const [newAuthorBio, setNewAuthorBio] = useState('');

  const db = useDatabase();

  React.useEffect(() => {
    navigation.setOptions({ title: t('authors.title', 'Authors') });
  }, [t, navigation]);

  const fetchAuthors = useCallback(async () => {
    try {
      const allAuthors = await getAuthors(db);
      if (search.trim()) {
        const lowerSearch = search.toLowerCase();
        setAuthors(allAuthors.filter(a => a.name.toLowerCase().includes(lowerSearch)));
      } else {
        setAuthors(allAuthors);
      }
    } catch (e) {
      console.error('Failed to load authors', e);
    }
  }, [search, db]);

  useFocusEffect(
    useCallback(() => {
      fetchAuthors();
    }, [fetchAuthors])
  );

  const toggleSelection = (id: string) => {
    if (selectedAuthorIds.includes(id)) {
      const newIds = selectedAuthorIds.filter(selId => selId !== id);
      setSelectedAuthorIds(newIds);
      if (newIds.length === 0) setIsSelectionMode(false);
    } else {
      setSelectedAuthorIds([...selectedAuthorIds, id]);
    }
  };

  const handlePressAuthor = (item: AuthorReadModel) => {
    if (isSelectionMode) {
      toggleSelection(item.id);
    } else {
      navigation.navigate('AuthorDetail', { authorId: item.id });
    }
  };

  const handleLongPressAuthor = (item: AuthorReadModel) => {
    if (!isSelectionMode) {
      setIsSelectionMode(true);
      setSelectedAuthorIds([item.id]);
    }
  };

  const handleDeleteSelected = () => {
    Alert.alert(
      t('authors.deleteTitle', 'Delete Authors?'),
      t('authors.deleteConfirmMultiple', 'Are you sure you want to delete the selected authors? They will be unlinked from all books.'),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('common.delete'),
          style: 'destructive',
          onPress: async () => {
            for (const id of selectedAuthorIds) {
              await saveAuthorEvent(db, id, 'AuthorDeleted', {});
            }
            setIsSelectionMode(false);
            setSelectedAuthorIds([]);
            fetchAuthors();
          }
        }
      ]
    );
  };

  const handleAddAuthor = async () => {
    if (!newAuthorName.trim()) {
      Alert.alert(t('common.error'), t('authors.nameRequired', 'Author name is required.'));
      return;
    }
    const newId = uuidv4();
    await saveAuthorEvent(db, newId, 'AuthorRegistered', {
      name: newAuthorName.trim(),
      biography: newAuthorBio.trim() || undefined,
    });
    setNewAuthorName('');
    setNewAuthorBio('');
    setAddModalVisible(false);
    fetchAuthors();
  };

  const renderAuthor = ({ item }: { item: AuthorReadModel }) => {
    const isSelected = selectedAuthorIds.includes(item.id);
    return (
      <TouchableOpacity 
        style={[
          styles.authorItem, 
          { backgroundColor: isSelected ? colors.primaryLight : colors.card, borderColor: isSelected ? colors.primary : colors.border, borderWidth: isSelected ? 1 : 0 }
        ]}
        onPress={() => handlePressAuthor(item)}
        onLongPress={() => handleLongPressAuthor(item)}
        activeOpacity={0.7}
      >
        <View style={[styles.authorIconContainer, { backgroundColor: colors.inputBg, borderColor: colors.border }]}>
          <Text style={[styles.authorIcon, { color: colors.primary }]}>✍️</Text>
        </View>
        <View style={styles.authorInfo}>
          <Text style={[styles.authorName, { color: colors.text }]}>{item.name}</Text>
          {item.bookCount !== undefined && item.bookCount > 0 ? (
            <Text style={{ fontSize: 12, color: colors.primary, marginTop: 4 }}>
              {item.bookCount} {item.bookCount === 1 ? t('authors.book', 'book') : t('authors.books', 'books')}
            </Text>
          ) : null}
        </View>
        {isSelectionMode ? (
          <View style={[styles.checkbox, isSelected && { backgroundColor: colors.primary, borderColor: colors.primary }]}>
            {isSelected && <Text style={styles.checkmark}>✓</Text>}
          </View>
        ) : (
          <Text style={[styles.chevron, { color: colors.textSecondary }]}>›</Text>
        )}
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]} edges={['bottom', 'left', 'right']}>
      
      {isSelectionMode && (
        <View style={[styles.selectionBar, { backgroundColor: colors.card, borderBottomColor: colors.border }]}>
          <Text style={[styles.selectionText, { color: colors.text }]}>
            {selectedAuthorIds.length} {t('common.selected', 'selected')}
          </Text>
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <TouchableOpacity onPress={() => { setIsSelectionMode(false); setSelectedAuthorIds([]); }}>
              <Text style={{ color: colors.textSecondary, fontSize: 16 }}>{t('common.cancel', 'Cancel')}</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={handleDeleteSelected}>
              <Text style={{ color: '#ef4444', fontSize: 16, fontWeight: 'bold' }}>{t('common.delete', 'Delete')}</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      <View style={styles.header}>
        <TextInput
          style={[styles.searchInput, { backgroundColor: colors.inputBg, color: colors.text, borderColor: colors.border }]}
          placeholder={t('authors.searchPlaceholder', 'Search authors...')}
          placeholderTextColor={colors.textSecondary}
          value={search}
          onChangeText={setSearch}
        />
      </View>

      {authors.length === 0 ? (
        <View style={styles.emptyContainer}>
          <Text style={styles.emptyEmoji}>🖋️</Text>
          <Text style={[styles.emptyText, { color: colors.textSecondary }]}>{t('authors.empty', 'No authors found.')}</Text>
        </View>
      ) : (
        <FlatList
          data={authors}
          keyExtractor={item => item.id}
          renderItem={renderAuthor}
          contentContainerStyle={styles.listContent}
        />
      )}

      {!isSelectionMode && (
        <TouchableOpacity
          style={[styles.fab, { backgroundColor: colors.primary }]}
          onPress={() => setAddModalVisible(true)}
        >
          <Text style={styles.fabIcon}>+</Text>
        </TouchableOpacity>
      )}

      <Modal visible={addModalVisible} animationType="slide" transparent>
        <KeyboardAvoidingView style={styles.modalOverlay} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <View style={[styles.modalContent, { backgroundColor: colors.card }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>{t('authors.addTitle', 'Add New Author')}</Text>
              <TouchableOpacity onPress={() => setAddModalVisible(false)} style={styles.closeBtn}>
                <Text style={[styles.closeBtnText, { color: colors.textSecondary }]}>✕</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.modalBody}>
              <Text style={[styles.label, { color: colors.textSecondary }]}>{t('authors.nameLabel', 'Author Name *')}</Text>
              <TextInput
                style={[styles.input, { backgroundColor: colors.inputBg, color: colors.text, borderColor: colors.border }]}
                placeholder={t('screens.Authors.placeholderAuthor')}
                placeholderTextColor={colors.textSecondary}
                value={newAuthorName}
                onChangeText={setNewAuthorName}
                autoFocus
              />

              <Text style={[styles.label, { color: colors.textSecondary, marginTop: 16 }]}>{t('authors.bioLabel', 'Biography (Optional)')}</Text>
              <TextInput
                style={[styles.input, styles.textArea, { backgroundColor: colors.inputBg, color: colors.text, borderColor: colors.border }]}
                placeholder={t('authors.bioPlaceholder', 'Brief biography...')}
                placeholderTextColor={colors.textSecondary}
                value={newAuthorBio}
                onChangeText={setNewAuthorBio}
                multiline
                numberOfLines={3}
              />
            </View>

            <View style={[styles.modalFooter, { borderTopColor: colors.border }]}>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setAddModalVisible(false)}>
                <Text style={[styles.cancelBtnText, { color: colors.textSecondary }]}>{t('common.cancel', 'Cancel')}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.saveBtn, { backgroundColor: colors.primary }]} onPress={handleAddAuthor}>
                <Text style={styles.saveBtnText}>{t('common.save', 'Save')}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  selectionBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    borderBottomWidth: 1,
  },
  selectionText: {
    fontSize: 16,
    fontWeight: 'bold',
  },
  header: {
    padding: 16,
    paddingTop: 8,
  },
  searchInput: {
    height: 44,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 16,
    fontSize: 16,
  },
  listContent: {
    paddingHorizontal: 16,
    paddingBottom: 100,
  },
  authorItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    marginBottom: 12,
    borderRadius: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  authorIconContainer: {
    width: 48,
    height: 48,
    borderRadius: 24,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    marginRight: 16,
  },
  authorIcon: {
    fontSize: 24,
  },
  authorInfo: {
    flex: 1,
  },
  authorName: {
    fontSize: 17,
    fontWeight: '700',
  },
  chevron: {
    fontSize: 24,
    marginLeft: 8,
  },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#9ca3af',
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 12,
  },
  checkmark: {
    color: '#FFF',
    fontSize: 14,
    fontWeight: 'bold',
  },
  fab: {
    position: 'absolute',
    bottom: 32,
    right: 24,
    width: 60,
    height: 60,
    borderRadius: 30,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 6,
    elevation: 8,
  },
  fabIcon: {
    color: '#FFF',
    fontSize: 32,
    fontWeight: '300',
    lineHeight: 34,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32,
  },
  emptyEmoji: {
    fontSize: 64,
    marginBottom: 16,
  },
  emptyText: {
    fontSize: 18,
    textAlign: 'center',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingBottom: Platform.OS === 'ios' ? 32 : 16,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: '700',
  },
  closeBtn: {
    padding: 4,
  },
  closeBtnText: {
    fontSize: 20,
  },
  modalBody: {
    padding: 20,
    paddingTop: 0,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 8,
  },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 14,
    fontSize: 16,
  },
  textArea: {
    height: 80,
    textAlignVertical: 'top',
  },
  modalFooter: {
    flexDirection: 'row',
    borderTopWidth: 1,
    padding: 20,
  },
  cancelBtn: {
    flex: 1,
    padding: 16,
    alignItems: 'center',
  },
  cancelBtnText: {
    fontSize: 16,
    fontWeight: '600',
  },
  saveBtn: {
    flex: 1,
    padding: 16,
    borderRadius: 12,
    alignItems: 'center',
  },
  saveBtnText: {
    color: '#FFF',
    fontSize: 16,
    fontWeight: '700',
  },
});
