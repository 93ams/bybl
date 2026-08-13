import React, { useState, useCallback } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, Image, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RouteProp, useFocusEffect } from '@react-navigation/native';
import { RootStackParamList } from '../navigation/types';
import { BookReadModel, ContactReadModel } from '../domain/types';
import { getContactByName, getBooksLentToContact, saveEvent, saveContactEvent } from '../db/repository';
import { useDatabase } from '../db/DatabaseContext';
import { useTheme } from '../theme/ThemeContext';
import { useTranslation } from 'react-i18next';
import ContactModal from '../components/ContactModal';

type ContactProfileNavigationProp = NativeStackNavigationProp<RootStackParamList, 'ContactProfile'>;
type ContactProfileRouteProp = RouteProp<RootStackParamList, 'ContactProfile'>;

interface Props {
  navigation: ContactProfileNavigationProp;
  route: ContactProfileRouteProp;
}

export default function ContactProfileScreen({ navigation, route }: Props) {
  const { contactId } = route.params;
  const { colors } = useTheme();
  const { t } = useTranslation();
  const [contact, setContact] = useState<ContactReadModel | null>(null);
  const [lentBooks, setLentBooks] = useState<BookReadModel[]>([]);
  const [editModalVisible, setEditModalVisible] = useState(false);


  const db = useDatabase();

  React.useEffect(() => {
    navigation.setOptions({ title: contact?.name || t('contacts.borrowerHistory') });
  }, [contact?.name, t, navigation]);

  const fetchProfileData = useCallback(async () => {
    try {
      const allContacts = await db.getAllAsync<ContactReadModel>('SELECT * FROM contacts_view WHERE id = ?', [contactId]);
      const contactData = allContacts.length > 0 ? allContacts[0] : null;
      if (contactData) {
        setContact(contactData);
        const books = await getBooksLentToContact(db, contactData.id, contactData.name);
        setLentBooks(books);
      }
    } catch (e) {
      console.error('Failed to load profile', e);
    }
  }, [contactId, db]);

  useFocusEffect(
    useCallback(() => {
      fetchProfileData();
    }, [fetchProfileData])
  );

  const handleDeleteContact = () => {
    Alert.alert(
      'Delete Contact?',
      `Are you sure you want to delete ${contact?.name || 'this contact'}? This will return ${lentBooks.length} book(s) currently lent to them.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            if (!contact) return;
            const dateOnly = new Date().toISOString().split('T')[0];
            
            // 1. Reverse loans
            for (const book of lentBooks) {
              await saveEvent(db, book.id, 'BookLoanReversed', {
                reason: 'Contact deleted',
                reversedDate: dateOnly
              });
            }

            // 2. Delete contact
            await saveContactEvent(db, contact.id, 'ContactDeleted', {});

            // 3. Go back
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
          <Text style={[styles.profileIcon, { color: colors.primary }]}>👤</Text>
        </View>
        <Text style={[styles.profileName, { color: colors.text }]}>{contact?.name}</Text>
        {contact && (
          <Text style={[styles.profileMeta, { color: colors.textSecondary }]}>
            Added {new Date(contact.createdAt).toLocaleDateString()}
          </Text>
        )}
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <TouchableOpacity style={[styles.deleteButton, { backgroundColor: colors.inputBg, borderColor: colors.border }]} onPress={() => setEditModalVisible(true)}>
            <Text style={[styles.deleteButtonText, { color: colors.text }]}>{t('common.edit')}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.deleteButton} onPress={handleDeleteContact}>
            <Text style={styles.deleteButtonText}>{t('common.delete')}</Text>
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.sectionHeader}>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>{t('contacts.activeLoans')}</Text>
        <View style={[styles.badge, { backgroundColor: colors.primaryLight }]}>
          <Text style={[styles.badgeText, { color: colors.primary }]}>{lentBooks.length}</Text>
        </View>
      </View>


      {lentBooks.length === 0 ? (
        <View style={styles.emptyState}>
          <Text style={styles.emptyEmoji}>📚</Text>
          <Text style={styles.emptyText}>{t('contacts.noContactsFound')}</Text>
        </View>
      ) : (
        <FlatList
          data={lentBooks}
          keyExtractor={item => item.id}
          renderItem={renderBook}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
        />
      )}

      <ContactModal
        visible={editModalVisible}
        onClose={() => setEditModalVisible(false)}
        onContactSaved={() => {
          setEditModalVisible(false);
          fetchProfileData();
        }}
        initialContact={contact}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#090d16',
  },
  headerProfile: {
    alignItems: 'center',
    paddingVertical: 32,
    backgroundColor: '#111827',
    borderBottomWidth: 1,
    borderBottomColor: '#1e293b',
  },
  profileIconContainer: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: '#334155',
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
    color: '#f8fafc',
    marginBottom: 8,
  },
  profileMeta: {
    fontSize: 14,
    color: '#64748b',
    marginBottom: 16,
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
    color: '#f8fafc',
    marginRight: 8,
  },
  badge: {
    backgroundColor: '#3b82f6',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 12,
  },
  badgeText: {
    color: '#ffffff',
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
    backgroundColor: '#1e293b',
    borderRadius: 16,
    padding: 12,
    marginBottom: 12,
  },
  bookCoverContainer: {
    width: 60,
    height: 80,
    borderRadius: 8,
    overflow: 'hidden',
    backgroundColor: '#334155',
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
    color: '#f8fafc',
    marginBottom: 4,
  },
  bookAuthor: {
    fontSize: 14,
    color: '#94a3b8',
  },
  chevron: {
    fontSize: 24,
    color: '#64748b',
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
    color: '#64748b',
  },
});
