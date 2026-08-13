import React, { useState, useCallback } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, Image, Alert, Modal, TextInput, KeyboardAvoidingView, Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RouteProp, useFocusEffect } from '@react-navigation/native';
import { RootStackParamList } from '../navigation/types';
import { BookReadModel, AuthorReadModel } from '../domain/types';
import { getAuthorReadModel, getBooksByAuthorName, saveAuthorEvent } from '../db/repository';
import { useDatabase } from '../db/DatabaseContext';
import { useTheme } from '../theme/ThemeContext';
import { useTranslation } from 'react-i18next';

type AuthorDetailNavigationProp = NativeStackNavigationProp<RootStackParamList, 'AuthorDetail'>;
type AuthorDetailRouteProp = RouteProp<RootStackParamList, 'AuthorDetail'>;

interface Props {
  navigation: AuthorDetailNavigationProp;
  route: AuthorDetailRouteProp;
}

export default function AuthorDetailScreen({ navigation, route }: Props) {
  const { authorId } = route.params;
  const { colors } = useTheme();
  const { t } = useTranslation();
  const [author, setAuthor] = useState<AuthorReadModel | null>(null);
  const [books, setBooks] = useState<BookReadModel[]>([]);
  const [editModalVisible, setEditModalVisible] = useState(false);

  const [editName, setEditName] = useState('');
  const [editBio, setEditBio] = useState('');

  const db = useDatabase();

  React.useEffect(() => {
    navigation.setOptions({ title: author?.name || t('authors.profile', 'Author Profile') });
  }, [author?.name, t, navigation]);

  const fetchProfileData = useCallback(async () => {
    try {
      const authorData = await getAuthorReadModel(db, authorId);
      if (authorData) {
        setAuthor(authorData);
        setEditName(authorData.name);
        setEditBio(authorData.biography || '');
        const authorBooks = await getBooksByAuthorName(db, authorData.name);
        setBooks(authorBooks);
      }
    } catch (e) {
      console.error('Failed to load author profile', e);
    }
  }, [authorId, db]);

  useFocusEffect(
    useCallback(() => {
      fetchProfileData();
    }, [fetchProfileData])
  );

  const handleSaveEdit = async () => {
    if (!editName.trim()) {
      Alert.alert(t('common.error'), t('authors.nameLabel', 'Author Name is required'));
      return;
    }
    
    await saveAuthorEvent(db, authorId, 'AuthorUpdated', {
      name: editName.trim(),
      biography: editBio.trim() || undefined
    });
    
    setEditModalVisible(false);
    fetchProfileData();
  };

  const handleDeleteAuthor = () => {
    Alert.alert(
      t('authors.deleteTitle', 'Delete Author?'),
      `Are you sure you want to delete ${author?.name || 'this author'}?`,
      [
        { text: t('common.cancel', 'Cancel'), style: 'cancel' },
        {
          text: t('common.delete', 'Delete'),
          style: 'destructive',
          onPress: async () => {
            if (!author) return;
            await saveAuthorEvent(db, author.id, 'AuthorDeleted', {});
            navigation.goBack();
          }
        }
      ]
    );
  };

  const renderBook = ({ item }: { item: BookReadModel }) => (
    <TouchableOpacity 
      style={[styles.bookCard, { backgroundColor: colors.card, borderColor: colors.border }]}
      onPress={() => navigation.navigate('BookDetail', { aggregateId: item.id })}
      activeOpacity={0.8}
    >
      <View style={styles.bookCoverContainer}>
        {item.coverUrl ? (
          <Image source={{ uri: item.coverUrl }} style={styles.bookCover} resizeMode="cover" />
        ) : (
          <View style={[styles.bookCoverPlaceholder, { backgroundColor: colors.inputBg }]}>
            <Text style={styles.bookCoverEmoji}>📖</Text>
          </View>
        )}
      </View>
      <View style={styles.bookInfo}>
        <Text style={[styles.bookTitle, { color: colors.text }]} numberOfLines={2}>{item.title}</Text>
        <Text style={[styles.bookAuthor, { color: colors.textSecondary }]} numberOfLines={1}>{item.authorSearch}</Text>
      </View>
      <Text style={[styles.chevron, { color: colors.textSecondary }]}>›</Text>
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]} edges={['bottom', 'left', 'right']}>

      <View style={[styles.headerProfile, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <View style={[styles.profileIconContainer, { backgroundColor: colors.inputBg, borderColor: colors.border }]}>
          <Text style={[styles.profileIcon, { color: colors.primary }]}>✍️</Text>
        </View>
        <Text style={[styles.profileName, { color: colors.text }]}>{author?.name}</Text>
        {author?.biography ? (
          <Text style={[styles.profileBio, { color: colors.textSecondary }]} numberOfLines={3}>
            {author.biography}
          </Text>
        ) : null}
        
        <View style={{ flexDirection: 'row', gap: 12, marginTop: 16 }}>
          <TouchableOpacity style={[styles.editButton, { backgroundColor: colors.primaryLight, borderColor: colors.primary }]} onPress={() => setEditModalVisible(true)}>
            <Text style={[styles.editButtonText, { color: colors.primary }]}>{t('common.edit', 'Edit')}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.deleteButton} onPress={handleDeleteAuthor}>
            <Text style={styles.deleteButtonText}>{t('common.delete', 'Delete')}</Text>
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.sectionHeader}>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>{t('home.books', 'Books')}</Text>
        <View style={[styles.badge, { backgroundColor: colors.primaryLight }]}>
          <Text style={[styles.badgeText, { color: colors.primary }]}>{books.length}</Text>
        </View>
      </View>

      {books.length === 0 ? (
        <View style={styles.emptyState}>
          <Text style={styles.emptyEmoji}>📚</Text>
          <Text style={styles.emptyText}>{t('common.noBooks', 'No books found.')}</Text>
        </View>
      ) : (
        <FlatList
          data={books}
          keyExtractor={item => item.id}
          renderItem={renderBook}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
        />
      )}

      <Modal visible={editModalVisible} animationType="slide" transparent>
        <KeyboardAvoidingView style={styles.modalOverlay} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <View style={[styles.modalContent, { backgroundColor: colors.card }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>{t('common.edit', 'Edit Author')}</Text>
              <TouchableOpacity onPress={() => setEditModalVisible(false)} style={styles.closeBtn}>
                <Text style={[styles.closeBtnText, { color: colors.textSecondary }]}>✕</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.modalBody}>
              <Text style={[styles.label, { color: colors.textSecondary }]}>{t('authors.nameLabel', 'Author Name *')}</Text>
              <TextInput
                style={[styles.input, { backgroundColor: colors.inputBg, color: colors.text, borderColor: colors.border }]}
                placeholder={t('screens.AuthorDetail.placeholderAuthor')}
                placeholderTextColor={colors.textSecondary}
                value={editName}
                onChangeText={setEditName}
              />

              <Text style={[styles.label, { color: colors.textSecondary, marginTop: 16 }]}>{t('authors.bioLabel', 'Biography (Optional)')}</Text>
              <TextInput
                style={[styles.input, styles.textArea, { backgroundColor: colors.inputBg, color: colors.text, borderColor: colors.border }]}
                placeholder={t('authors.bioPlaceholder', 'Brief biography...')}
                placeholderTextColor={colors.textSecondary}
                value={editBio}
                onChangeText={setEditBio}
                multiline
                numberOfLines={4}
              />
            </View>

            <View style={[styles.modalFooter, { borderTopColor: colors.border }]}>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setEditModalVisible(false)}>
                <Text style={[styles.cancelBtnText, { color: colors.textSecondary }]}>{t('common.cancel', 'Cancel')}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.saveBtn, { backgroundColor: colors.primary }]} onPress={handleSaveEdit}>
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
  headerProfile: {
    alignItems: 'center',
    paddingVertical: 32,
    paddingHorizontal: 24,
    borderBottomWidth: 1,
  },
  profileIconContainer: {
    width: 80,
    height: 80,
    borderRadius: 40,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  profileIcon: {
    fontSize: 40,
  },
  profileName: {
    fontSize: 24,
    fontWeight: 'bold',
    marginBottom: 8,
    textAlign: 'center',
  },
  profileBio: {
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
    paddingHorizontal: 16,
  },
  editButton: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
  },
  editButtonText: {
    fontSize: 14,
    fontWeight: '600',
  },
  deleteButton: {
    backgroundColor: 'rgba(239, 68, 68, 0.1)',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.3)',
  },
  deleteButtonText: {
    color: '#ef4444',
    fontSize: 14,
    fontWeight: '600',
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 24,
    paddingBottom: 12,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    marginRight: 8,
  },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 12,
  },
  badgeText: {
    fontSize: 12,
    fontWeight: 'bold',
  },
  listContent: {
    paddingHorizontal: 16,
    paddingBottom: 24,
  },
  bookCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 16,
    padding: 12,
    marginBottom: 12,
    borderWidth: 1,
  },
  bookCoverContainer: {
    width: 60,
    height: 80,
    borderRadius: 8,
    overflow: 'hidden',
    marginRight: 16,
  },
  bookCover: {
    width: '100%',
    height: '100%',
  },
  bookCoverPlaceholder: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bookCoverEmoji: {
    fontSize: 24,
  },
  bookInfo: {
    flex: 1,
    justifyContent: 'center',
  },
  bookTitle: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 4,
  },
  bookAuthor: {
    fontSize: 14,
  },
  chevron: {
    fontSize: 24,
    marginLeft: 12,
  },
  emptyState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 40,
  },
  emptyEmoji: {
    fontSize: 48,
    marginBottom: 16,
  },
  emptyText: {
    fontSize: 16,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(9, 13, 22, 0.8)',
    justifyContent: 'center',
    padding: 24,
  },
  modalContent: {
    borderRadius: 24,
    overflow: 'hidden',
    elevation: 5,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: 'bold',
  },
  closeBtn: {
    padding: 4,
  },
  closeBtnText: {
    fontSize: 20,
    fontWeight: 'bold',
  },
  modalBody: {
    padding: 20,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 8,
  },
  input: {
    borderRadius: 12,
    padding: 16,
    fontSize: 16,
    borderWidth: 1,
  },
  textArea: {
    minHeight: 100,
    textAlignVertical: 'top',
  },
  modalFooter: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    padding: 20,
    borderTopWidth: 1,
    gap: 12,
  },
  cancelBtn: {
    paddingVertical: 12,
    paddingHorizontal: 20,
    justifyContent: 'center',
  },
  cancelBtnText: {
    fontSize: 15,
    fontWeight: '700',
  },
  saveBtn: {
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 12,
    justifyContent: 'center',
  },
  saveBtnText: {
    color: '#090d16',
    fontSize: 15,
    fontWeight: '800',
  },
});
