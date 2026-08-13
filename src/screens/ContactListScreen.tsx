import React, { useState, useCallback } from 'react';
import { View, Text, StyleSheet, SectionList, TouchableOpacity, TextInput, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useFocusEffect } from '@react-navigation/native';
import { RootStackParamList } from '../navigation/types';
import { ContactReadModel } from '../domain/types';
import { getContacts, getBooksLentToContact, saveEvent, saveContactEvent } from '../db/repository';
import { useDatabase } from '../db/DatabaseContext';
import ContactModal from '../components/ContactModal';
import { useTheme } from '../theme/ThemeContext';
import { useTranslation } from 'react-i18next';

type ContactListNavigationProp = NativeStackNavigationProp<RootStackParamList, 'ContactList'>;

interface Props {
  navigation: ContactListNavigationProp;
}

export default function ContactListScreen({ navigation }: Props) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const [contacts, setContacts] = useState<ContactReadModel[]>([]);
  const [search, setSearch] = useState('');
  const [addModalVisible, setAddModalVisible] = useState(false);
  const [isSelectionMode, setIsSelectionMode] = useState(false);
  const [selectedContactIds, setSelectedContactIds] = useState<string[]>([]);

  const db = useDatabase();

  React.useEffect(() => {
    navigation.setOptions({ title: t('contacts.title') });
  }, [t, navigation]);

  const fetchContacts = useCallback(async () => {
    try {
      const allContacts = await getContacts(db);
      if (search.trim()) {
        const lowerSearch = search.toLowerCase();
        setContacts(allContacts.filter(c => c.name.toLowerCase().includes(lowerSearch)));
      } else {
        setContacts(allContacts);
      }
    } catch (e) {
      console.error('Failed to load contacts', e);
    }
  }, [search, db]);

  useFocusEffect(
    useCallback(() => {
      fetchContacts();
    }, [fetchContacts])
  );

  const toggleSelection = (id: string) => {
    if (selectedContactIds.includes(id)) {
      const newIds = selectedContactIds.filter(selId => selId !== id);
      setSelectedContactIds(newIds);
      if (newIds.length === 0) setIsSelectionMode(false);
    } else {
      setSelectedContactIds([...selectedContactIds, id]);
    }
  };

  const handlePressContact = (item: ContactReadModel) => {
    if (isSelectionMode) {
      toggleSelection(item.id);
    } else {
      navigation.navigate('ContactProfile', { contactId: item.id });
    }
  };

  const handleLongPressContact = (item: ContactReadModel) => {
    if (!isSelectionMode) {
      setIsSelectionMode(true);
      setSelectedContactIds([item.id]);
    }
  };

  const handleDeleteSelected = () => {
    Alert.alert(
      t('contacts.deleteTitle', 'Delete Contacts?'),
      t('contacts.deleteConfirmMultiple', 'Are you sure you want to delete the selected contacts? Any books lent to them will be returned.'),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('common.delete'),
          style: 'destructive',
          onPress: async () => {
            const dateOnly = new Date().toISOString().split('T')[0];
            
            for (const id of selectedContactIds) {
              const contact = contacts.find(c => c.id === id);
              if (!contact) continue;
              
              const lentBooks = await getBooksLentToContact(db, contact.id, contact.name);
              for (const book of lentBooks) {
                await saveEvent(db, book.id, 'BookLoanReversed', {
                  reason: 'Contact deleted',
                  reversedDate: dateOnly
                });
              }
              await saveContactEvent(db, id, 'ContactDeleted', {});
            }
            setIsSelectionMode(false);
            setSelectedContactIds([]);
            fetchContacts();
          }
        }
      ]
    );
  };

  const renderContact = ({ item }: { item: ContactReadModel }) => {
    const isSelected = selectedContactIds.includes(item.id);
    return (
      <TouchableOpacity 
        style={[
          styles.contactItem, 
          { backgroundColor: isSelected ? colors.primaryLight : colors.card, borderColor: isSelected ? colors.primary : colors.border, borderWidth: isSelected ? 1 : 0 }
        ]}
        onPress={() => handlePressContact(item)}
        onLongPress={() => handleLongPressContact(item)}
        activeOpacity={0.7}
      >
        <View style={[styles.contactIconContainer, { backgroundColor: colors.inputBg, borderColor: colors.border }]}>
          <Text style={[styles.contactIcon, { color: colors.primary }]}>👤</Text>
        </View>
        <View style={styles.contactInfo}>
          <Text style={[styles.contactName, { color: colors.text }]}>{item.name}</Text>
          {item.lentBooksCount ? (
            <Text style={{ fontSize: 12, color: colors.primary, marginTop: 4 }}>
              {item.lentBooksCount} {item.lentBooksCount === 1 ? 'book' : 'books'} borrowed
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

  const sectionsMap: { [key: string]: ContactReadModel[] } = {};
  contacts.forEach((c) => {
    const sec = c.section || 'General';
    if (!sectionsMap[sec]) sectionsMap[sec] = [];
    sectionsMap[sec].push(c);
  });
  const sectionsData = Object.keys(sectionsMap).map((sec) => ({
    title: sec,
    data: sectionsMap[sec],
  }));

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]} edges={['bottom', 'left', 'right']}>

      <View style={[styles.searchContainer, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Text style={styles.searchIcon}>🔍</Text>
        <TextInput
          style={[styles.searchInput, { color: colors.text }]}
          placeholder={t('contacts.searchPlaceholder')}
          placeholderTextColor={colors.textSecondary}
          value={search}
          onChangeText={setSearch}
        />
      </View>

      <View style={{ paddingHorizontal: 16, marginBottom: 8, flexDirection: 'row', justifyContent: 'flex-end' }}>
        <TouchableOpacity 
          style={{ paddingVertical: 6, paddingHorizontal: 12, backgroundColor: colors.inputBg, borderRadius: 12, borderWidth: 1, borderColor: colors.border }}
          onPress={() => navigation.navigate('ContactCategoryList')}
        >
          <Text style={{ color: colors.textSecondary, fontSize: 13, fontWeight: '600' }}>{t('screens.ContactList.manageCategories')}</Text>
        </TouchableOpacity>
      </View>
      
      {contacts.length === 0 ? (
        <View style={styles.emptyState}>
          <Text style={styles.emptyEmoji}>👥</Text>
          <Text style={[styles.emptyText, { color: colors.textSecondary }]}>{t('contacts.noContactsFound')}</Text>
        </View>
      ) : (
        <SectionList
          sections={sectionsData}
          keyExtractor={item => item.id}
          renderSectionHeader={({ section: { title } }) => (
            <View style={{ backgroundColor: colors.background, paddingVertical: 6, paddingHorizontal: 4, marginTop: 8 }}>
              <Text style={{ fontSize: 12, fontWeight: '700', color: colors.primary, textTransform: 'uppercase', letterSpacing: 0.5 }}>
                📁 {title} ({sectionsMap[title].length})
              </Text>
            </View>
          )}
          renderItem={renderContact}
          contentContainerStyle={styles.listContent}
        />
      )}


      {isSelectionMode ? (
        <View style={[styles.bottomActionBar, { backgroundColor: colors.card, borderTopColor: colors.border }]}>
          <TouchableOpacity style={styles.actionButton} onPress={() => { setIsSelectionMode(false); setSelectedContactIds([]); }}>
            <Text style={[styles.actionButtonText, { color: colors.textSecondary }]}>{t('common.cancel')}</Text>
          </TouchableOpacity>
          <Text style={{ color: colors.text }}>{selectedContactIds.length} selected</Text>
          <TouchableOpacity style={styles.actionButton} onPress={handleDeleteSelected}>
            <Text style={[styles.actionButtonText, { color: '#ef4444' }]}>{t('common.delete')}</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <TouchableOpacity 
          style={[styles.fab, { backgroundColor: colors.primary }]}
          activeOpacity={0.8}
          onPress={() => setAddModalVisible(true)}
        >
          <Text style={{ color: '#FFFFFF', fontSize: 24, fontWeight: 'bold' }}>+</Text>
        </TouchableOpacity>
      )}

      <ContactModal 
        visible={addModalVisible}
        onClose={() => setAddModalVisible(false)}
        onContactSaved={fetchContacts}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#090d16',
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1e293b',
    margin: 16,
    borderRadius: 12,
    paddingHorizontal: 12,
  },
  searchIcon: {
    fontSize: 16,
    marginRight: 8,
  },
  searchInput: {
    flex: 1,
    paddingVertical: 12,
    color: '#f8fafc',
    fontSize: 16,
  },
  listContent: {
    paddingHorizontal: 16,
    paddingBottom: 24,
  },
  contactItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1e293b',
    padding: 16,
    borderRadius: 16,
    marginBottom: 12,
  },
  contactIconContainer: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#334155',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 16,
  },
  contactIcon: {
    fontSize: 24,
  },
  contactInfo: {
    flex: 1,
  },
  contactName: {
    fontSize: 18,
    fontWeight: '600',
    color: '#f8fafc',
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
  },
  emptyEmoji: {
    fontSize: 64,
    marginBottom: 16,
  },
  emptyText: {
    fontSize: 18,
    color: '#64748b',
  },
  fab: {
    position: 'absolute',
    bottom: 32,
    right: 24,
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#0ea5e9',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 5,
  },
  fabIcon: {
    fontSize: 32,
    color: '#090d16',
    fontWeight: '300',
    marginTop: -4,
  },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#64748b',
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 12,
  },
  checkmark: {
    color: '#fff',
    fontSize: 14,
    fontWeight: 'bold',
  },
  bottomActionBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderTopWidth: 1,
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
  },
  actionButton: {
    padding: 8,
  },
  actionButtonText: {
    fontSize: 16,
    fontWeight: '600',
  },
});
