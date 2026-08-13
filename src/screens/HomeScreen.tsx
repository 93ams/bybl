import React, { useState, useCallback, useEffect } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, TextInput, Image, Modal, KeyboardAvoidingView, Platform, Alert, ActivityIndicator, Switch, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../navigation/types';
import { useSQLiteContext } from 'expo-sqlite';
import { BookReadModel, ReadingStatus, ContactReadModel, LocationReadModel } from '../domain/types';
import { useFocusEffect } from '@react-navigation/native';
import DeleteConfirmationModal from '../components/DeleteConfirmationModal';
import ContactSearchModal from '../components/ContactSearchModal';
import SettingsModal from '../components/SettingsModal';
import LocationManagerModal from '../components/LocationManagerModal';
import ReadingGoalsModal from '../components/ReadingGoalsModal';
import DatePickerInput from '../components/DatePickerInput';
import { saveEvent, getBookByIsbn, getContacts, getLocations, getAllTags, getAllLanguages } from '../db/repository';
import { useDatabase } from '../db/DatabaseContext';
import { fetchBookByISBN } from '../api/books';
import StarRating from '../components/StarRating';
import { useTheme } from '../theme/ThemeContext';
import { useTranslation } from 'react-i18next';
import { getLanguageByCode } from '../components/LanguagePickerModal';
import { v4 as uuidv4 } from 'uuid';
import SafeStorage from '../utils/safeStorage';
import { useRequestQueue } from '../contexts/RequestQueueContext';
import RequestQueueModal from '../components/RequestQueueModal';

type HomeScreenNavigationProp = NativeStackNavigationProp<RootStackParamList, 'Home'>;

interface Props {
  navigation: HomeScreenNavigationProp;
}

export default function HomeScreen({ navigation }: Props) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const [books, setBooks] = useState<BookReadModel[]>([]);
  const [search, setSearch] = useState('');
  const [selectedBookIds, setSelectedBookIds] = useState<Set<string>>(new Set());
  const [isSelectionMode, setIsSelectionMode] = useState(false);
  const [deleteModalVisible, setDeleteModalVisible] = useState(false);
  const [contactSearchVisible, setContactSearchVisible] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [readingStreak, setReadingStreak] = useState(0);

  // Ergonomic Filter States
  const [filterModalVisible, setFilterModalVisible] = useState(false);
  const [selectedReadingStatuses, setSelectedReadingStatuses] = useState<ReadingStatus[]>([]);
  const [lendingFilterMode, setLendingFilterMode] = useState<'ALL' | 'AVAILABLE' | 'LENT' | 'BORROWER'>('ALL');
  const [selectedBorrowers, setSelectedBorrowers] = useState<{id: string, name: string}[]>([]);
  const [allContacts, setAllContacts] = useState<ContactReadModel[]>([]);
  type SortCriterion = { factor: 'updatedAt' | 'title' | 'authorSearch' | 'rating' | 'progress' | 'createdAt', direction: 'ASC' | 'DESC' };
  const [sortCriteria, setSortCriteria] = useState<SortCriterion[]>([]);

  // Advanced Multi-Factor Filters
  const [minRatingFilter, setMinRatingFilter] = useState<number>(0);
  const [maxRatingFilter, setMaxRatingFilter] = useState<number>(5);
  const [startedReadingDateMin, setStartedReadingDateMin] = useState<string>('');
  const [startedReadingDateMax, setStartedReadingDateMax] = useState<string>('');
  const [finishedReadingDateMin, setFinishedReadingDateMin] = useState<string>('');
  const [finishedReadingDateMax, setFinishedReadingDateMax] = useState<string>('');
  const [selectedTagsFilter, setSelectedTagsFilter] = useState<string[]>([]);
  const [selectedLocationIdFilter, setSelectedLocationIdFilter] = useState<string | null>(null);
  const [selectedLanguagesFilter, setSelectedLanguagesFilter] = useState<string[]>([]);
  const [allLocationsList, setAllLocationsList] = useState<LocationReadModel[]>([]);
  const [allAvailableTagsList, setAllAvailableTagsList] = useState<string[]>([]);
  const [allAvailableLanguagesList, setAllAvailableLanguagesList] = useState<string[]>([]);

  const [headerMenuVisible, setHeaderMenuVisible] = useState(false);
  const [addMenuVisible, setAddMenuVisible] = useState(false);
  const [isbnModalVisible, setIsbnModalVisible] = useState(false);
  const [manualIsbn, setManualIsbn] = useState('');
  const [isQuickAddMode, setIsQuickAddMode] = useState(false);
  const [settingsModalVisible, setSettingsModalVisible] = useState(false);
  const [locationModalVisible, setLocationModalVisible] = useState(false);
  const [goalsModalVisible, setGoalsModalVisible] = useState(false);
  const [queueModalVisible, setQueueModalVisible] = useState(false);
  const [bypassCache, setBypassCache] = useState(false);

  const { enqueue } = useRequestQueue();

  const db = useDatabase();

  useEffect(() => {
    if (filterModalVisible) {
      getContacts(db).then(setAllContacts).catch(console.error);
      getLocations(db).then(setAllLocationsList).catch(console.error);
      getAllTags(db).then(setAllAvailableTagsList).catch(console.error);
      getAllLanguages(db).then(setAllAvailableLanguagesList).catch(console.error);
    }
  }, [filterModalVisible, db]);

  useEffect(() => {
    SafeStorage.getItem('sortCriteria').then(val => {
      if (val) {
        try {
          const parsed = JSON.parse(val);
          if (Array.isArray(parsed)) {
            setSortCriteria(parsed);
          }
        } catch (e) {}
      }
    });
  }, []);

  const toggleSort = (factor: SortCriterion['factor']) => {
    setSortCriteria(prev => {
      const existingIndex = prev.findIndex(c => c.factor === factor);
      const defaultDir = ['title', 'authorSearch'].includes(factor) ? 'ASC' : 'DESC';

      let newCriteria = prev;
      if (existingIndex >= 0) {
        const existing = prev[existingIndex];
        
        if (existing.direction === defaultDir) {
          // Change to the opposite direction
          newCriteria = [...prev];
          newCriteria[existingIndex] = { ...existing, direction: defaultDir === 'ASC' ? 'DESC' : 'ASC' };
        } else {
          // Remove it entirely
          newCriteria = prev.filter((_, i) => i !== existingIndex);
        }
      } else {
        // Add it with default direction
        newCriteria = [...prev, { factor, direction: defaultDir }];
      }

      SafeStorage.setItem('sortCriteria', JSON.stringify(newCriteria));
      return newCriteria;
    });
  };

  const fetchBooks = useCallback(async () => {
    try {
      let query = 'SELECT * FROM books_view';
      const params: any[] = [];
      const conditions: string[] = [];

      if (search.trim()) {
        const term = search.trim();
        const ftsQuery = '"' + term.replace(/"/g, '""') + '"*';
        const likeTerm = `%${term}%`;
        
        conditions.push(`(
          id IN (SELECT id FROM books_fts WHERE books_fts MATCH ?) 
          OR 
          id IN (SELECT bookId FROM quotes_fts WHERE quotes_fts MATCH ?)
          OR 
          isbn LIKE ? 
          OR 
          currentBorrowerName LIKE ?
        )`);
        params.push(ftsQuery, ftsQuery, likeTerm, likeTerm);
      }

      if (selectedReadingStatuses.length > 0) {
        const placeholders = selectedReadingStatuses.map(() => '?').join(',');
        conditions.push(`readingStatus IN (${placeholders})`);
        params.push(...selectedReadingStatuses);
      }

      if (lendingFilterMode === 'AVAILABLE') {
        conditions.push("currentStatus = 'AVAILABLE'");
      } else if (lendingFilterMode === 'LENT') {
        conditions.push("currentStatus = 'LENT'");
      } else if (lendingFilterMode === 'BORROWER' && selectedBorrowers.length > 0) {
        const placeholders = selectedBorrowers.map(() => '?').join(',');
        conditions.push(`currentStatus = 'LENT' AND currentBorrowerId IN (${placeholders})`);
        params.push(...selectedBorrowers.map(b => b.id));
      }

      if (minRatingFilter > 0 || maxRatingFilter < 5) {
        conditions.push('rating >= ? AND rating <= ?');
        params.push(minRatingFilter, maxRatingFilter);
      }

      if (startedReadingDateMin.trim()) {
        conditions.push('startedReadingDate >= ?');
        params.push(startedReadingDateMin.trim());
      }
      if (startedReadingDateMax.trim()) {
        conditions.push('startedReadingDate <= ?');
        params.push(startedReadingDateMax.trim());
      }

      if (finishedReadingDateMin.trim()) {
        conditions.push('finishedReadingDate >= ?');
        params.push(finishedReadingDateMin.trim());
      }
      if (finishedReadingDateMax.trim()) {
        conditions.push('finishedReadingDate <= ?');
        params.push(finishedReadingDateMax.trim());
      }

      if (selectedTagsFilter.length > 0) {
        for (const tag of selectedTagsFilter) {
          conditions.push('tags LIKE ?');
          params.push(`%"${tag}"%`);
        }
      }

      if (selectedLanguagesFilter.length > 0) {
        const langPlaceholders = selectedLanguagesFilter.map(() => '?').join(',');
        conditions.push(`language IN (${langPlaceholders})`);
        params.push(...selectedLanguagesFilter);
      }

      if (selectedLocationIdFilter) {
        // Recursive helper to get all descendants at any level
        const getDescendants = (rootId: string, locs: LocationReadModel[]): { ids: string[]; names: string[] } => {
          const ids: string[] = [rootId];
          const names: string[] = [];
          const recurse = (parentId: string) => {
            const children = locs.filter(l => l.parentId === parentId);
            for (const child of children) {
              ids.push(child.id);
              names.push(child.name);
              recurse(child.id);
            }
          };
          recurse(rootId);
          return { ids, names };
        };

        const { ids, names } = getDescendants(selectedLocationIdFilter, allLocationsList);
        const locPlaceholders = ids.map(() => '?').join(',');

        if (names.length > 0) {
          const subPlaceholders = names.map(() => '?').join(',');
          conditions.push(`(locationId IN (${locPlaceholders}) OR subLocation IN (${subPlaceholders}))`);
          params.push(...ids, ...names);
        } else {
          conditions.push(`locationId IN (${locPlaceholders})`);
          params.push(...ids);
        }
      }

      if (conditions.length > 0) {
        query += ' WHERE ' + conditions.join(' AND ');
      }
      
      const orderClauses = sortCriteria.map(c => {
        const expr = c.factor === 'progress' ? '(CAST(currentPage AS REAL) / NULLIF(totalPages, 0))' : c.factor;
        return `${expr} ${c.direction}`;
      });
      const orderByString = orderClauses.length > 0 ? orderClauses.join(', ') : 'updatedAt DESC';
      
      query += ` ORDER BY ${orderByString}`;

      const results = await db.getAllAsync<BookReadModel>(query, params);
      setBooks(results);
    } catch (e) {
      console.error('Failed to load books', e);
    } finally {
      setIsLoading(false);
    }
  }, [
    search, 
    selectedReadingStatuses, 
    lendingFilterMode, 
    selectedBorrowers, 
    minRatingFilter, 
    maxRatingFilter,
    startedReadingDateMin, 
    startedReadingDateMax, 
    finishedReadingDateMin, 
    finishedReadingDateMax, 
    selectedTagsFilter, 
    selectedLocationIdFilter, 
    selectedLanguagesFilter,
    allLocationsList, 
    sortCriteria,
    db
  ]);



  useFocusEffect(
    useCallback(() => {
      fetchBooks();
      fetchStreak();
    }, [fetchBooks, bypassCache]));

  const fetchStreak = async () => {
    try {
      const result = await db.getAllAsync<{ readDate: string }>(
        `SELECT DISTINCT date(startTime) as readDate FROM reading_sessions_view ORDER BY readDate DESC`
      );
      
      let streak = 0;
      let today = new Date();
      today.setHours(0, 0, 0, 0);
      let yesterday = new Date(today);
      yesterday.setDate(yesterday.getDate() - 1);

      if (result.length > 0) {
        let currentDate = new Date(result[0].readDate);
        currentDate.setHours(0, 0, 0, 0);
        
        // If the most recent read is today or yesterday, we might have a streak
        if (currentDate.getTime() === today.getTime() || currentDate.getTime() === yesterday.getTime()) {
          streak = 1;
          for (let i = 1; i < result.length; i++) {
            const prevDate = new Date(result[i].readDate);
            prevDate.setHours(0, 0, 0, 0);
            
            // Check if it's exactly 1 day before the currentDate
            const diffTime = Math.abs(currentDate.getTime() - prevDate.getTime());
            const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
            
            if (diffDays === 1) {
              streak++;
              currentDate = prevDate;
            } else {
              break;
            }
          }
        }
      }
      setReadingStreak(streak);
    } catch (e) {
      console.error('Failed to fetch streak', e);
    }
  };

  const handleLongPress = (id: string) => {
    if (!isSelectionMode) {
      setIsSelectionMode(true);
      setSelectedBookIds(new Set([id]));
    }
  };

  const handlePress = (id: string) => {
    if (isSelectionMode) {
      const newSelection = new Set(selectedBookIds);
      if (newSelection.has(id)) {
        newSelection.delete(id);
      } else {
        newSelection.add(id);
      }
      setSelectedBookIds(newSelection);
      if (newSelection.size === 0) {
        setIsSelectionMode(false);
      }
    } else {
      navigation.navigate('BookDetail', { aggregateId: id });
    }
  };

  const handleCancelSelection = () => {
    setIsSelectionMode(false);
    setSelectedBookIds(new Set());
  };

  const handleConfirmDelete = async () => {
    setDeleteModalVisible(false);
    for (const id of selectedBookIds) {
      await saveEvent(db, id, 'BookDeleted', {});
    }
    setIsSelectionMode(false);
    setSelectedBookIds(new Set());
    await fetchBooks();
  };

  const handleBulkLend = async (contactName: string) => {
    setContactSearchVisible(false);
    const lentDate = new Date().toISOString().split('T')[0];
    for (const id of selectedBookIds) {
      await saveEvent(db, id, 'BookLent', { borrowerName: contactName, lentDate });
    }
    setIsSelectionMode(false);
    setSelectedBookIds(new Set());
    await fetchBooks();
  };



  const handleManualIsbnSubmit = (action: 'queue' | 'search') => {
    const isbn = manualIsbn.trim();
    if (!isbn) return;
    setIsbnModalVisible(false);
    setManualIsbn('');
    if (action === 'queue') {
      enqueue(isbn, bypassCache);
    } else {
      navigation.navigate('MetadataSelection', { isbn, bypassCache });
    }
  };

  const hasActiveFilters =
    selectedReadingStatuses.length > 0 ||
    lendingFilterMode !== 'ALL' ||
    minRatingFilter > 0 ||
    maxRatingFilter < 5 ||
    startedReadingDateMin.length > 0 ||
    startedReadingDateMax.length > 0 ||
    finishedReadingDateMin.length > 0 ||
    finishedReadingDateMax.length > 0 ||
    selectedTagsFilter.length > 0 ||
    selectedLocationIdFilter !== null ||
    selectedLanguagesFilter.length > 0;

  const activeFilterCount =
    selectedReadingStatuses.length +
    (lendingFilterMode !== 'ALL' ? 1 : 0) +
    (minRatingFilter > 0 ? 1 : 0) +
    (maxRatingFilter < 5 ? 1 : 0) +
    (startedReadingDateMin ? 1 : 0) +
    (startedReadingDateMax ? 1 : 0) +
    (finishedReadingDateMin ? 1 : 0) +
    (finishedReadingDateMax ? 1 : 0) +
    selectedTagsFilter.length +
    (selectedLocationIdFilter !== null ? 1 : 0) +
    selectedLanguagesFilter.length;

  const clearAllFilters = () => {
    setSelectedReadingStatuses([]);
    setLendingFilterMode('ALL');
    setSelectedBorrowers([]);
    setMinRatingFilter(0);
    setMaxRatingFilter(5);
    setStartedReadingDateMin('');
    setStartedReadingDateMax('');
    setFinishedReadingDateMin('');
    setFinishedReadingDateMax('');
    setSelectedTagsFilter([]);
    setSelectedLocationIdFilter(null);
    setSelectedLanguagesFilter([]);
  };

  const toggleLanguageFilter = (lang: string) => {
    setSelectedLanguagesFilter((prev) =>
      prev.includes(lang) ? prev.filter((l) => l !== lang) : [...prev, lang]
    );
  };


  const toggleTagFilter = (tag: string) => {
    setSelectedTagsFilter((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  const toggleReadingStatusFilter = (status: ReadingStatus) => {
    setSelectedReadingStatuses(prev => 
      prev.includes(status) ? prev.filter(s => s !== status) : [...prev, status]
    );
  };

  const setAvailableLendingFilter = () => {
    if (lendingFilterMode === 'AVAILABLE') {
      setLendingFilterMode('ALL');
    } else {
      setLendingFilterMode('AVAILABLE');
    }
    setSelectedBorrowers([]);
  };

  const setLentOutLendingFilter = () => {
    if (lendingFilterMode === 'LENT') {
      setLendingFilterMode('ALL');
    } else {
      setLendingFilterMode('LENT');
    }
    setSelectedBorrowers([]);
  };

  const setBorrowerLendingFilter = (contact: {id: string, name: string}) => {
    setLendingFilterMode('BORROWER');
    setSelectedBorrowers(prev => {
      if (prev.some(b => b.id === contact.id)) {
        const next = prev.filter(b => b.id !== contact.id);
        if (next.length === 0) setLendingFilterMode('ALL');
        return next;
      }
      return [...prev, contact];
    });
  };


  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]} edges={['top', 'left', 'right']}>

      {/* Custom Premium Header */}
      <View style={styles.headerContainer}>
        <View style={styles.logoContainer}>
          <Text style={styles.logoEmoji}>📚</Text>
          <View>
            <Text style={[styles.appName, { color: colors.text }]}>{t('screens.Home.bukz')}</Text>
            <Text style={[styles.appSubtitle, { color: colors.textSecondary }]}>{t('home.smartInventory')}</Text>
          </View>
        </View>
        <View style={styles.statsRow}>
          {readingStreak > 0 && (
            <View style={[styles.contactsBtn, { backgroundColor: 'rgba(251, 146, 60, 0.1)', borderColor: '#fb923c', paddingHorizontal: 12 }]}>
              <Text style={[styles.contactsBtnText, { color: '#fb923c' }]}>🔥 {readingStreak}</Text>
            </View>
          )}
          <TouchableOpacity 
            style={[styles.contactsBtn, { marginLeft: 8, backgroundColor: colors.inputBg, borderColor: colors.border }]}
            onPress={() => setHeaderMenuVisible(true)}
          >
            <Text style={[styles.contactsBtnText, { color: colors.text, fontSize: 16 }]}>☰</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Styled Search Bar */}
      <View style={[styles.searchSection, { flexDirection: 'row', alignItems: 'center' }]}>
        <View style={[styles.searchWrapper, { backgroundColor: colors.card, borderColor: colors.border, flex: 1 }]}>
          <Text style={styles.searchIcon}>🔍</Text>
          <TextInput
            testID="search-input"
            style={[styles.searchInput, { color: colors.text, flex: 1 }]}
            placeholder={t('home.searchPlaceholder')}
            placeholderTextColor={colors.textSecondary}
            value={search}
            onChangeText={setSearch}
            autoCapitalize="none"
          />
          {search.length > 0 && (
            <TouchableOpacity onPress={() => setSearch('')} style={styles.clearButton}>
              <Text style={[styles.clearButtonText, { color: colors.textSecondary }]}>✕</Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity 
            style={{ marginLeft: 8, padding: 4, backgroundColor: hasActiveFilters ? colors.primaryLight : 'transparent', borderRadius: 8, borderWidth: 1, borderColor: hasActiveFilters ? colors.primary : 'transparent' }}
            onPress={() => setFilterModalVisible(true)}
          >
            <Text style={{ fontSize: 18, color: hasActiveFilters ? colors.primary : colors.textSecondary, fontWeight: 'bold' }}>⋮</Text>
          </TouchableOpacity>
        </View>
      </View>


      {/* Ergonomic Filter Pills Bar */}
      <View style={styles.filterSection}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterContainer}>

          {/* Active Reading Status Pills (Only rendered when active) */}
          {selectedReadingStatuses.map(status => (
            <TouchableOpacity
              key={`active-reading-${status}`}
              testID={`filter-${status.toLowerCase()}`}
              style={[styles.filterChip, { backgroundColor: colors.primaryLight, borderColor: colors.primary }]}
              onPress={() => toggleReadingStatusFilter(status)}
            >
              <Text style={{ color: colors.primary, fontWeight: '700', fontSize: 13 }}>
                {status === 'UNREAD' ? `📖 ${t('home.unread')} ✕` : status === 'READING' ? `⏳ ${t('bookDetail.reading')} ✕` : `✅ ${t('bookDetail.finished')} ✕`}
              </Text>
            </TouchableOpacity>
          ))}

          {/* Active Lending Status Pills (Only rendered when active) */}
          {lendingFilterMode === 'AVAILABLE' && (
            <TouchableOpacity
              testID="filter-available"
              style={[styles.filterChip, { backgroundColor: colors.primaryLight, borderColor: colors.primary }]}
              onPress={setAvailableLendingFilter}
            >
              <Text style={{ color: colors.primary, fontWeight: '700', fontSize: 13 }}>🟢 {t('home.filterAvailable')} ✕</Text>
            </TouchableOpacity>
          )}

          {lendingFilterMode === 'LENT' && (
            <TouchableOpacity
              testID="filter-lent"
              style={[styles.filterChip, { backgroundColor: colors.primaryLight, borderColor: colors.primary }]}
              onPress={setLentOutLendingFilter}
            >
              <Text style={{ color: colors.primary, fontWeight: '700', fontSize: 13 }}>👤 {t('home.filterLent')} ✕</Text>
            </TouchableOpacity>
          )}

          {lendingFilterMode === 'BORROWER' && selectedBorrowers.map(b => (
            <TouchableOpacity
              key={`active-borrower-${b.id}`}
              style={[styles.filterChip, { backgroundColor: colors.primaryLight, borderColor: colors.primary }]}
              onPress={() => setBorrowerLendingFilter(b)}
            >
              <Text style={{ color: colors.primary, fontWeight: '700', fontSize: 13 }}>👤 {t('bookDetail.borrowedBy')}: {b.name} ✕</Text>
            </TouchableOpacity>
          ))}

          {/* Active Language Filter Pills */}
          {selectedLanguagesFilter.map((lang) => {
            const langInfo = getLanguageByCode(lang);
            return (
              <TouchableOpacity
                key={`active-lang-${lang}`}
                style={[styles.filterChip, { backgroundColor: colors.primaryLight, borderColor: colors.primary }]}
                onPress={() => toggleLanguageFilter(lang)}
              >
                <Text style={{ color: colors.primary, fontWeight: '700', fontSize: 13 }}>
                  {langInfo ? `${langInfo.flag} ${langInfo.name}` : `🌐 ${lang.toUpperCase()}`} ✕
                </Text>
              </TouchableOpacity>
            );
          })}

          {hasActiveFilters && (
            <TouchableOpacity testID="filter-all" style={styles.clearAllBtn} onPress={clearAllFilters}>
              <Text style={{ color: colors.danger, fontWeight: '700', fontSize: 13 }}>{t('home.clearAll')} ✕</Text>
            </TouchableOpacity>
          )}
        </ScrollView>
      </View>



      {/* Book Grid/List */}
      <FlatList
        data={books}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContainer}
        showsVerticalScrollIndicator={false}
        renderItem={({ item }) => (
          <TouchableOpacity 
            testID={`book-card-${item.id}`}
            style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }, selectedBookIds.has(item.id) && styles.cardSelected]}
            activeOpacity={0.7}
            onLongPress={() => handleLongPress(item.id)}
            onPress={() => handlePress(item.id)}
          >
            {isSelectionMode && (
              <View style={styles.selectionOverlay}>
                <View style={[styles.checkbox, selectedBookIds.has(item.id) && styles.checkboxSelected]}>
                  {selectedBookIds.has(item.id) && <Text style={styles.checkmark}>✓</Text>}
                </View>
              </View>
            )}
            <View style={[styles.coverWrapper, { backgroundColor: colors.inputBg }]}>
              {item.coverUrl ? (
                <Image source={{ uri: item.coverUrl }} style={styles.cover} resizeMode="cover" />
              ) : (
                <View style={[styles.coverPlaceholder, { backgroundColor: colors.inputBg }]}>
                  <Text style={styles.placeholderEmoji}>📖</Text>
                  <Text style={[styles.placeholderText, { color: colors.textSecondary }]} numberOfLines={1}>{item.title}</Text>
                </View>
              )}
            </View>

            <View style={styles.infoContainer}>
              <View>
                <Text style={[styles.title, { color: colors.text }]} numberOfLines={2}>{item.title}</Text>
                <Text style={[styles.author, { color: colors.textSecondary }]} numberOfLines={1}>by {item.authorSearch || 'Unknown Author'}</Text>
              </View>


              {/* Side-by-Side Horizontal Tags Row */}
              <View style={styles.cardTagsRow}>
                {item.currentStatus === 'LENT' && (
                  <View style={styles.pillLent} testID={`book-status-${item.id}`}>
                    <Text style={styles.pillLentText} numberOfLines={1}>
                      👤 {item.currentBorrowerName ? `${t('bookDetail.borrowedBy')} ${item.currentBorrowerName}` : t('bookDetail.lent')}
                    </Text>
                  </View>
                )}
              </View>

            </View>
          </TouchableOpacity>

        )}
        ListEmptyComponent={() => {
          if (isLoading) {
            return (
              <View style={{ paddingVertical: 60, alignItems: 'center' }}>
                <ActivityIndicator size="large" color="#0ea5e9" />
              </View>
            );
          }
          return (
            <View testID="empty-state" style={styles.emptyContainer}>
              <Text style={styles.emptyIllustration}>📚🔍</Text>
              <Text style={styles.emptyTitle}>{t('home.noBooksFound')}</Text>
              <Text style={styles.emptyText}>{t('home.noBooksSub')}</Text>
            </View>
          );
        }}
      />

      {/* Floating Action Bar for Selection */}
      {isSelectionMode && (
        <View style={styles.selectionBar}>
          <TouchableOpacity onPress={handleCancelSelection} style={styles.cancelSelectionBtn}>
            <Text style={styles.cancelSelectionText}>{t('common.cancel')}</Text>
          </TouchableOpacity>
          <Text style={styles.selectionCountText}>{selectedBookIds.size} Selected</Text>
          <View style={styles.selectionActions}>
            <TouchableOpacity 
              onPress={() => setContactSearchVisible(true)}
              style={styles.lendSelectionBtn}
              disabled={selectedBookIds.size === 0}
            >
              <Text style={styles.lendSelectionText}>{t('screens.Home.lend')}</Text>
            </TouchableOpacity>
            <TouchableOpacity 
              onPress={() => setDeleteModalVisible(true)}
              style={styles.deleteSelectionBtn}
              disabled={selectedBookIds.size === 0}
            >
              <Text style={styles.deleteSelectionText}>{t('common.delete')}</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* Floating Action Button (FAB) */}
      {!isSelectionMode && (
        <TouchableOpacity 
          testID="add-button"
          style={[styles.fab, { backgroundColor: colors.primary }]}
          activeOpacity={0.8}
          onPress={() => setAddMenuVisible(true)}
        >
          <Text style={{ color: '#FFFFFF', fontSize: 24, fontWeight: 'bold' }}>+</Text>
        </TouchableOpacity>
      )}

      <DeleteConfirmationModal
        visible={deleteModalVisible}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteModalVisible(false)}
        count={selectedBookIds.size}
      />

      <ContactSearchModal
        visible={contactSearchVisible}
        onClose={() => setContactSearchVisible(false)}
        onSelectContact={handleBulkLend}
      />

      {/* Add Book Menu Modal */}
      <Modal
        visible={addMenuVisible}
        transparent={true}
        animationType="slide"
        onRequestClose={() => setAddMenuVisible(false)}
      >
        <TouchableOpacity style={styles.menuOverlay} activeOpacity={1} onPress={() => setAddMenuVisible(false)}>
          <View style={[styles.menuContent, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={[styles.menuHandle, { backgroundColor: colors.border }]} />
            <Text style={[styles.menuTitle, { color: colors.text }]}>{t('home.addBook')} {t('common.options')}</Text>
            
            <TouchableOpacity 
              testID="scan-button"
              style={[styles.menuOption, { borderBottomColor: colors.border }]} 
              onPress={() => { setAddMenuVisible(false); navigation.navigate('Scanner'); }}
            >
              <Text style={styles.menuOptionIcon}>📷</Text>
              <View>
                <Text style={[styles.menuOptionTitle, { color: colors.text }]}>{t('home.scanBarcode')}</Text>
              </View>
            </TouchableOpacity>

            <TouchableOpacity 
              testID="isbn-button"
              style={[styles.menuOption, { borderBottomColor: colors.border }]} 
              onPress={() => { setAddMenuVisible(false); setIsbnModalVisible(true); }}
            >
              <Text style={styles.menuOptionIcon}>🔢</Text>
              <View>
                <Text style={[styles.menuOptionTitle, { color: colors.text }]}>{t('scanner.manualIsbn')}</Text>
              </View>
            </TouchableOpacity>

            <TouchableOpacity 
              style={[styles.menuOption, { borderBottomColor: colors.border }]} 
              onPress={() => { setAddMenuVisible(false); setQueueModalVisible(true); }}
            >
              <Text style={styles.menuOptionIcon}>📋</Text>
              <View>
                <Text style={[styles.menuOptionTitle, { color: colors.text }]}>{t('queue.viewQueue')}</Text>
              </View>
            </TouchableOpacity>

            <TouchableOpacity 
              style={[styles.menuOption, { borderBottomColor: colors.border }]} 
              onPress={() => { setAddMenuVisible(false); navigation.navigate('ManualAdd'); }}
            >
              <Text style={styles.menuOptionIcon}>✍️</Text>
              <View>
                <Text style={[styles.menuOptionTitle, { color: colors.text }]}>{t('home.manualEntry')}</Text>
              </View>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>

      {/* Header Menu Modal */}
      <Modal
        visible={headerMenuVisible}
        transparent={true}
        animationType="slide"
        onRequestClose={() => setHeaderMenuVisible(false)}
      >
        <TouchableOpacity style={styles.menuOverlay} activeOpacity={1} onPress={() => setHeaderMenuVisible(false)}>
          <View style={[styles.menuContent, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={[styles.menuHandle, { backgroundColor: colors.border }]} />
            <Text style={[styles.menuTitle, { color: colors.text }]}>{t('common.menu', 'Menu')}</Text>
            
            <TouchableOpacity 
              style={[styles.menuOption, { borderBottomColor: colors.border }]} 
              onPress={() => { setHeaderMenuVisible(false); navigation.navigate('ContactList'); }}
            >
              <Text style={styles.menuOptionIcon}>👥</Text>
              <View>
                <Text style={[styles.menuOptionTitle, { color: colors.text }]}>{t('home.contacts')}</Text>
              </View>
            </TouchableOpacity>

            <TouchableOpacity 
              style={[styles.menuOption, { borderBottomColor: colors.border }]} 
              onPress={() => { setHeaderMenuVisible(false); navigation.navigate('Authors'); }}
            >
              <Text style={styles.menuOptionIcon}>✍️</Text>
              <View>
                <Text style={[styles.menuOptionTitle, { color: colors.text }]}>{t('authors.title', 'Authors')}</Text>
              </View>
            </TouchableOpacity>

            <TouchableOpacity 
              style={[styles.menuOption, { borderBottomColor: colors.border }]} 
              onPress={() => { setHeaderMenuVisible(false); navigation.navigate('ToRead'); }}
            >
              <Text style={styles.menuOptionIcon}>📚</Text>
              <View>
                <Text style={[styles.menuOptionTitle, { color: colors.text }]}>{t('home.upNext', 'Up Next Queue')}</Text>
              </View>
            </TouchableOpacity>

            <TouchableOpacity 
              style={[styles.menuOption, { borderBottomColor: colors.border }]} 
              onPress={() => { setHeaderMenuVisible(false); setLocationModalVisible(true); }}
            >
              <Text style={styles.menuOptionIcon}>📍</Text>
              <View>
                <Text style={[styles.menuOptionTitle, { color: colors.text }]}>{t('settings.locations', 'Locations')}</Text>
              </View>
            </TouchableOpacity>

            <TouchableOpacity 
              style={[styles.menuOption, { borderBottomColor: colors.border }]} 
              onPress={() => { setHeaderMenuVisible(false); setGoalsModalVisible(true); }}
            >
              <Text style={styles.menuOptionIcon}>🎯</Text>
              <View>
                <Text style={[styles.menuOptionTitle, { color: colors.text }]}>{t('settings.challenges', 'Challenges')}</Text>
              </View>
            </TouchableOpacity>

            <TouchableOpacity 
              style={[styles.menuOption, { borderBottomColor: colors.border }]} 
              onPress={() => { setHeaderMenuVisible(false); navigation.navigate('Badges'); }}
            >
              <Text style={styles.menuOptionIcon}>🏅</Text>
              <View>
                <Text style={[styles.menuOptionTitle, { color: colors.text }]}>{t('settings.badges', 'Badges & Goals')}</Text>
              </View>
            </TouchableOpacity>

            <TouchableOpacity 
              style={[styles.menuOption, { borderBottomColor: colors.border }]} 
              onPress={() => { setHeaderMenuVisible(false); navigation.navigate('RatingMetrics'); }}
            >
              <Text style={styles.menuOptionIcon}>⭐</Text>
              <View>
                <Text style={[styles.menuOptionTitle, { color: colors.text }]}>{t('settings.ratingMetrics', 'Rating Metrics')}</Text>
              </View>
            </TouchableOpacity>

            <TouchableOpacity 
              style={[styles.menuOption, { borderBottomColor: colors.border }]} 
              onPress={() => { setHeaderMenuVisible(false); navigation.navigate('Statistics'); }}
            >
              <Text style={styles.menuOptionIcon}>📊</Text>
              <View>
                <Text style={[styles.menuOptionTitle, { color: colors.text }]}>{t('settings.statistics', 'Statistics')}</Text>
              </View>
            </TouchableOpacity>

            <TouchableOpacity 
              style={[styles.menuOption, { borderBottomColor: colors.border }]} 
              onPress={() => { setHeaderMenuVisible(false); setSettingsModalVisible(true); }}
            >
              <Text style={styles.menuOptionIcon}>⚙️</Text>
              <View>
                <Text style={[styles.menuOptionTitle, { color: colors.text }]}>{t('settings.title', 'Settings')}</Text>
              </View>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>

      {/* ISBN Input Modal */}
      <Modal
        visible={isbnModalVisible}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setIsbnModalVisible(false)}
      >
        <KeyboardAvoidingView style={[styles.modalOverlay, { flex: 1 }]} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <View style={[styles.modalCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={styles.modalHeaderRow}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>{t('scanner.manualIsbn')}</Text>
            </View>
            <TextInput
              testID="manual-isbn-input"
              style={[styles.isbnInput, { backgroundColor: colors.inputBg, color: colors.text, borderColor: colors.border }]}
              placeholder={t('screens.Home.placeholderIsbn')}
              placeholderTextColor={colors.textSecondary}
              keyboardType="number-pad"
              value={manualIsbn}
              onChangeText={(val) => setManualIsbn(val.replace(/[^0-9]/g, ''))}
              autoFocus
            />
            <View style={{ flexDirection: 'column', gap: 12, marginTop: 16 }}>
              <View style={[styles.quickAddToggle, { justifyContent: 'space-between', width: '100%' }]}>
                <Text style={[styles.quickAddLabel, { color: colors.textSecondary }]}>{t('queue.quickAdd')}</Text>
                <Switch
                  value={isQuickAddMode}
                  onValueChange={setIsQuickAddMode}
                  trackColor={{ false: colors.border, true: colors.primary }}
                  thumbColor={Platform.OS === 'ios' ? '#fff' : (isQuickAddMode ? '#fff' : '#f4f3f4')}
                />
              </View>
              <View style={[styles.quickAddToggle, { justifyContent: 'space-between', width: '100%' }]}>
                <Text style={[styles.quickAddLabel, { color: colors.textSecondary }]}>{t('queue.bypassCache')}</Text>
                <Switch
                  value={bypassCache}
                  onValueChange={setBypassCache}
                  trackColor={{ false: colors.border, true: colors.primary }}
                  thumbColor={Platform.OS === 'ios' ? '#fff' : (bypassCache ? '#fff' : '#f4f3f4')}
                />
              </View>
            </View>
            <View style={[styles.modalActions, { marginTop: 24, gap: 8 }]}>
              <TouchableOpacity style={[styles.modalCancel, { backgroundColor: colors.inputBg }]} onPress={() => { setIsbnModalVisible(false); setManualIsbn(''); }}>
                <Text style={[styles.modalCancelText, { color: colors.textSecondary }]}>{t('common.cancel')}</Text>
              </TouchableOpacity>
              <TouchableOpacity 
                style={[styles.modalConfirm, { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.primary }]} 
                onPress={() => handleManualIsbnSubmit('search')}
              >
                <Text style={[styles.modalConfirmText, { color: colors.primary }]}>{t('common.search')}</Text>
              </TouchableOpacity>
              <TouchableOpacity 
                style={[styles.modalConfirm, { backgroundColor: colors.primary }]} 
                onPress={() => handleManualIsbnSubmit('queue')}
              >
                <Text style={styles.modalConfirmText}>{t('queue.queue')}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>


      {/* Comprehensive Ergonomic Filter Modal */}
      <Modal
        visible={filterModalVisible}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setFilterModalVisible(false)}
      >
        <KeyboardAvoidingView 
          style={[styles.modalOverlay, { flex: 1 }]} 
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <View style={[styles.filterSheetContent, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={styles.filterSheetHeader}>
              <Text style={[styles.filterSheetTitle, { color: colors.text }]}>{t('screens.Home.options')}</Text>
              <TouchableOpacity onPress={() => setFilterModalVisible(false)} style={styles.closeBtn}>
                <Text style={[styles.closeBtnText, { color: colors.textSecondary }]}>✕</Text>
              </TouchableOpacity>
            </View>

            <ScrollView style={{ flex: 1 }} showsVerticalScrollIndicator={false}>
              {/* Sort Section */}
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <Text style={[styles.filterSectionTitle, { color: colors.textSecondary, marginBottom: 0 }]}>{t('screens.Home.sortBy')}</Text>
              </View>
              
              <View style={styles.filterOptionGroup}>
                {[
                  { value: 'updatedAt', label: 'Date Updated', icon: '🕒' },
                  { value: 'createdAt', label: 'Date Added', icon: '📅' },
                  { value: 'title', label: 'Title', icon: '📚' },
                  { value: 'authorSearch', label: 'Author', icon: '👤' },
                  { value: 'rating', label: 'Rating', icon: '⭐' },
                  { value: 'progress', label: 'Progress', icon: '📖' },
                ].map((sortOption) => {
                  const criterionIndex = sortCriteria.findIndex(c => c.factor === sortOption.value);
                  const isActive = criterionIndex >= 0;
                  const criterion = isActive ? sortCriteria[criterionIndex] : null;
                  const showPriority = sortCriteria.length > 1 && isActive;

                  return (
                    <TouchableOpacity
                      key={sortOption.value}
                      style={[
                        styles.filterOptionChip,
                        {
                          backgroundColor: isActive ? colors.primaryLight : colors.inputBg,
                          borderColor: isActive ? colors.primary : colors.border,
                        },
                      ]}
                      onPress={() => toggleSort(sortOption.value as any)}
                    >
                      <Text style={{ color: isActive ? colors.primary : colors.textSecondary, fontWeight: isActive ? '700' : '500', fontSize: 13 }}>
                        {sortOption.icon} {sortOption.label}
                        {isActive && (
                          <Text style={{ fontWeight: '900' }}> {criterion?.direction === 'ASC' ? '↑' : '↓'}</Text>
                        )}
                        {showPriority && (
                          <Text style={{ fontSize: 10 }}> ({criterionIndex + 1})</Text>
                        )}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <View style={{ height: 1, backgroundColor: colors.border, marginVertical: 16 }} />

              {/* Reading Status Section */}
              <Text style={[styles.filterSectionTitle, { color: colors.textSecondary }]}>Filter: {t('bookDetail.readingStatus')}</Text>
              <View style={styles.filterOptionGroup}>
                <TouchableOpacity
                  style={[
                    styles.filterOptionChip,
                    {
                      backgroundColor: selectedReadingStatuses.includes('UNREAD') ? colors.primaryLight : colors.inputBg,
                      borderColor: selectedReadingStatuses.includes('UNREAD') ? colors.primary : colors.border,
                    },
                  ]}
                  onPress={() => toggleReadingStatusFilter('UNREAD')}
                >
                  <Text style={{ color: selectedReadingStatuses.includes('UNREAD') ? colors.primary : colors.textSecondary, fontWeight: selectedReadingStatuses.includes('UNREAD') ? '700' : '500', fontSize: 13 }}>
                    📖 {t('home.unread')} {selectedReadingStatuses.includes('UNREAD') ? '✓' : ''}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.filterOptionChip,
                    {
                      backgroundColor: selectedReadingStatuses.includes('READING') ? colors.primaryLight : colors.inputBg,
                      borderColor: selectedReadingStatuses.includes('READING') ? colors.primary : colors.border,
                    },
                  ]}
                  onPress={() => toggleReadingStatusFilter('READING')}
                >
                  <Text style={{ color: selectedReadingStatuses.includes('READING') ? colors.primary : colors.textSecondary, fontWeight: selectedReadingStatuses.includes('READING') ? '700' : '500', fontSize: 13 }}>
                    ⏳ {t('bookDetail.reading')} {selectedReadingStatuses.includes('READING') ? '✓' : ''}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.filterOptionChip,
                    {
                      backgroundColor: selectedReadingStatuses.includes('READ') ? colors.primaryLight : colors.inputBg,
                      borderColor: selectedReadingStatuses.includes('READ') ? colors.primary : colors.border,
                    },
                  ]}
                  onPress={() => toggleReadingStatusFilter('READ')}
                >
                  <Text style={{ color: selectedReadingStatuses.includes('READ') ? colors.primary : colors.textSecondary, fontWeight: selectedReadingStatuses.includes('READ') ? '700' : '500', fontSize: 13 }}>
                    ✅ {t('bookDetail.finished')} {selectedReadingStatuses.includes('READ') ? '✓' : ''}
                  </Text>
                </TouchableOpacity>
              </View>

              {/* Lending Status Section */}
              <Text style={[styles.filterSectionTitle, { color: colors.textSecondary }]}>{t('bookDetail.status')}</Text>
              <View style={styles.filterOptionGroup}>
                <TouchableOpacity
                  style={[
                    styles.filterOptionChip,
                    {
                      backgroundColor: lendingFilterMode === 'AVAILABLE' ? colors.primaryLight : colors.inputBg,
                      borderColor: lendingFilterMode === 'AVAILABLE' ? colors.primary : colors.border,
                    },
                  ]}
                  onPress={setAvailableLendingFilter}
                >
                  <Text style={{ color: lendingFilterMode === 'AVAILABLE' ? colors.primary : colors.textSecondary, fontWeight: lendingFilterMode === 'AVAILABLE' ? '700' : '500', fontSize: 13 }}>
                    🟢 {t('home.filterAvailable')} {lendingFilterMode === 'AVAILABLE' ? '✓' : ''}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.filterOptionChip,
                    {
                      backgroundColor: lendingFilterMode === 'LENT' ? colors.primaryLight : colors.inputBg,
                      borderColor: lendingFilterMode === 'LENT' ? colors.primary : colors.border,
                    },
                  ]}
                  onPress={setLentOutLendingFilter}
                >
                  <Text style={{ color: lendingFilterMode === 'LENT' ? colors.primary : colors.textSecondary, fontWeight: lendingFilterMode === 'LENT' ? '700' : '500', fontSize: 13 }}>
                    👤 {t('home.filterLent')} {lendingFilterMode === 'LENT' ? '✓' : ''}
                  </Text>
                </TouchableOpacity>
              </View>

              {/* Filter By Contacts Section */}
              <Text style={[styles.filterSectionTitle, { color: colors.textSecondary }]}>{t('contacts.title')}</Text>
              {allContacts.length === 0 ? (
                <Text style={[styles.filterNoContactsText, { color: colors.textSecondary }]}>{t('contacts.noContactsFound')}</Text>
              ) : (
                <View style={styles.filterOptionGroup}>
                  {allContacts.map(c => {
                    const isSelected = lendingFilterMode === 'BORROWER' && selectedBorrowers.some(b => b.id === c.id);
                    return (
                      <TouchableOpacity
                        key={`contact-filter-${c.id}`}
                        style={[
                          styles.filterOptionChip,
                          {
                            backgroundColor: isSelected ? colors.primaryLight : colors.inputBg,
                            borderColor: isSelected ? colors.primary : colors.border,
                          },
                        ]}
                        onPress={() => setBorrowerLendingFilter({ id: c.id, name: c.name })}
                      >
                        <Text style={{ color: isSelected ? colors.primary : colors.textSecondary, fontWeight: isSelected ? '700' : '500', fontSize: 13 }}>
                          👤 {t('bookDetail.borrowedBy')}: {c.name} {isSelected ? '✓' : ''}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              )}


              {/* Rating Range Filter */}
              <Text style={[styles.filterSectionTitle, { color: colors.textSecondary }]}>{t('bookDetail.rating')}</Text>
              <View style={{ marginBottom: 12 }}>
                <Text style={{ fontSize: 12, fontWeight: '600', color: colors.textSecondary, marginBottom: 4 }}>{t('filters.minimumRating')}</Text>
                <View style={styles.filterOptionGroup}>
                  {[0, 1, 2, 3, 4, 5].map((stars) => (
                    <TouchableOpacity
                      key={`min-rating-${stars}`}
                      style={[
                        styles.filterOptionChip,
                        {
                          backgroundColor: minRatingFilter === stars ? colors.primaryLight : colors.inputBg,
                          borderColor: minRatingFilter === stars ? colors.primary : colors.border,
                        },
                      ]}
                      onPress={() => setMinRatingFilter(stars)}
                    >
                      <Text style={{ color: minRatingFilter === stars ? colors.primary : colors.textSecondary, fontWeight: '700', fontSize: 12 }}>
                        {stars === 0 ? t('filters.anyMin') : `${stars} ★`}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                <Text style={{ fontSize: 12, fontWeight: '600', color: colors.textSecondary, marginVertical: 4 }}>{t('filters.maximumRating')}</Text>
                <View style={styles.filterOptionGroup}>
                  {[1, 2, 3, 4, 5].map((stars) => (
                    <TouchableOpacity
                      key={`max-rating-${stars}`}
                      style={[
                        styles.filterOptionChip,
                        {
                          backgroundColor: maxRatingFilter === stars ? colors.primaryLight : colors.inputBg,
                          borderColor: maxRatingFilter === stars ? colors.primary : colors.border,
                        },
                      ]}
                      onPress={() => setMaxRatingFilter(stars)}
                    >
                      <Text style={{ color: maxRatingFilter === stars ? colors.primary : colors.textSecondary, fontWeight: '700', fontSize: 12 }}>
                        {stars} ★
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>


              {/* Started Reading Date Range */}
              <Text style={[styles.filterSectionTitle, { color: colors.textSecondary }]}>{t('bookDetail.startDate')}</Text>
              <View style={{ flexDirection: 'row', gap: 12, marginBottom: 12 }}>
                <View style={{ flex: 1 }}>
                  <DatePickerInput
                    value={startedReadingDateMin}
                    onChange={setStartedReadingDateMin}
                    placeholder={t('filters.minimum')}
                    style={{ backgroundColor: colors.inputBg, borderWidth: 1, borderColor: colors.border, borderRadius: 10, padding: 10 }}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <DatePickerInput
                    value={startedReadingDateMax}
                    onChange={setStartedReadingDateMax}
                    placeholder={t('filters.maximum')}
                    style={{ backgroundColor: colors.inputBg, borderWidth: 1, borderColor: colors.border, borderRadius: 10, padding: 10 }}
                  />
                </View>
              </View>

              {/* Finished Reading Date Range */}
              <Text style={[styles.filterSectionTitle, { color: colors.textSecondary }]}>{t('bookDetail.finishDate')}</Text>
              <View style={{ flexDirection: 'row', gap: 12, marginBottom: 12 }}>
                <View style={{ flex: 1 }}>
                  <DatePickerInput
                    value={finishedReadingDateMin}
                    onChange={setFinishedReadingDateMin}
                    placeholder={t('filters.minimum')}
                    style={{ backgroundColor: colors.inputBg, borderWidth: 1, borderColor: colors.border, borderRadius: 10, padding: 10 }}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <DatePickerInput
                    value={finishedReadingDateMax}
                    onChange={setFinishedReadingDateMax}
                    placeholder={t('filters.maximum')}
                    style={{ backgroundColor: colors.inputBg, borderWidth: 1, borderColor: colors.border, borderRadius: 10, padding: 10 }}
                  />
                </View>
              </View>

              {/* Tags & Genres Filter */}
              <Text style={[styles.filterSectionTitle, { color: colors.textSecondary }]}>{t('bookDetail.tags')}</Text>
              {allAvailableTagsList.length === 0 ? (
                <Text style={[styles.filterNoContactsText, { color: colors.textSecondary }]}>{t('screens.Home.noTags')}</Text>
              ) : (
                <View style={styles.filterOptionGroup}>
                  {allAvailableTagsList.map((t) => {
                    const isSelected = selectedTagsFilter.includes(t);
                    return (
                      <TouchableOpacity
                        key={`tag-filter-${t}`}
                        style={[
                          styles.filterOptionChip,
                          {
                            backgroundColor: isSelected ? colors.primaryLight : colors.inputBg,
                            borderColor: isSelected ? colors.primary : colors.border,
                          },
                        ]}
                        onPress={() => toggleTagFilter(t)}
                      >
                        <Text style={{ color: isSelected ? colors.primary : colors.textSecondary, fontWeight: isSelected ? '700' : '500', fontSize: 13 }}>
                          #{t} {isSelected ? '✓' : ''}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              )}

              {/* Physical Location Filter (Includes Subsections) */}
              <Text style={[styles.filterSectionTitle, { color: colors.textSecondary }]}>{t('bookDetail.physicalLocation')}</Text>
              {allLocationsList.length === 0 ? (
                <Text style={[styles.filterNoContactsText, { color: colors.textSecondary }]}>{t('screens.Home.noLocations')}</Text>
              ) : (
                <View style={styles.filterOptionGroup}>
                  {allLocationsList.map((loc) => {
                    const isSelected = selectedLocationIdFilter === loc.id;
                    const subCount = allLocationsList.filter((l) => l.parentId === loc.id).length;
                    return (
                      <TouchableOpacity
                        key={`location-filter-${loc.id}`}
                        style={[
                          styles.filterOptionChip,
                          {
                            backgroundColor: isSelected ? colors.primaryLight : colors.inputBg,
                            borderColor: isSelected ? colors.primary : colors.border,
                          },
                        ]}
                        onPress={() => setSelectedLocationIdFilter(isSelected ? null : loc.id)}
                      >
                        <Text style={{ color: isSelected ? colors.primary : colors.textSecondary, fontWeight: isSelected ? '700' : '500', fontSize: 13 }}>
                          📍 {loc.name} {subCount > 0 ? `(+${subCount} sub-sections)` : ''} {isSelected ? '✓' : ''}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              )}

              {/* Book Language Filter */}
              <Text style={[styles.filterSectionTitle, { color: colors.textSecondary }]}>{t('settings.language')}</Text>
              {allAvailableLanguagesList.length === 0 ? (
                <Text style={[styles.filterNoContactsText, { color: colors.textSecondary }]}>{t('screens.Home.noLanguage')}</Text>
              ) : (
                <View style={styles.filterOptionGroup}>
                  {allAvailableLanguagesList.map((lang) => {
                    const isSelected = selectedLanguagesFilter.includes(lang);
                    const langInfo = getLanguageByCode(lang);
                    return (
                      <TouchableOpacity
                        key={`lang-filter-${lang}`}
                        style={[
                          styles.filterOptionChip,
                          {
                            backgroundColor: isSelected ? colors.primaryLight : colors.inputBg,
                            borderColor: isSelected ? colors.primary : colors.border,
                          },
                        ]}
                        onPress={() => toggleLanguageFilter(lang)}
                      >
                        <Text style={{ color: isSelected ? colors.primary : colors.textSecondary, fontWeight: isSelected ? '700' : '500', fontSize: 13 }}>
                          {langInfo ? `${langInfo.flag} ${langInfo.name}` : `🌐 ${lang.toUpperCase()}`} {isSelected ? '✓' : ''}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              )}

            </ScrollView>

            <View style={styles.filterSheetFooter}>
              <TouchableOpacity style={styles.filterResetBtn} onPress={clearAllFilters}>
                <Text style={[styles.filterResetText, { color: colors.textSecondary }]}>{t('home.clearAll')}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.filterApplyBtn, { backgroundColor: colors.primary }]} onPress={() => setFilterModalVisible(false)}>
                <Text style={styles.filterApplyText}>{t('common.confirm')} {activeFilterCount > 0 ? `(${activeFilterCount})` : ''}</Text>
              </TouchableOpacity>
            </View>
          </View>

        </KeyboardAvoidingView>
      </Modal>




      <SettingsModal
        visible={settingsModalVisible}
        onClose={() => setSettingsModalVisible(false)}
        onOpenLocations={() => {
          setSettingsModalVisible(false);
          setLocationModalVisible(true);
        }}
        onOpenGoals={() => {
          setSettingsModalVisible(false);
          setGoalsModalVisible(true);
        }}
        onOpenRatingMetrics={() => {
          setSettingsModalVisible(false);
          navigation.navigate('RatingMetrics');
        }}
        onOpenStatistics={() => {
          setSettingsModalVisible(false);
          navigation.navigate('Statistics');
        }}
        onOpenBadges={() => {
          setSettingsModalVisible(false);
          navigation.navigate('Badges');
        }}
      />

      <LocationManagerModal
        visible={locationModalVisible}
        onClose={() => setLocationModalVisible(false)}
      />

      <ReadingGoalsModal
        visible={goalsModalVisible}
        onClose={() => setGoalsModalVisible(false)}
      />
      <RequestQueueModal 
        visible={queueModalVisible} 
        onClose={() => setQueueModalVisible(false)} 
      />
    </SafeAreaView>


  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#090d16',
  },
  headerContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 8,
  },
  logoContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  logoEmoji: {
    fontSize: 32,
    marginRight: 10,
  },
  appName: {
    fontSize: 24,
    fontWeight: '900',
    color: '#ffffff',
    letterSpacing: 1.5,
  },
  appSubtitle: {
    fontSize: 12,
    color: '#64748b',
    fontWeight: '500',
  },
  statsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    flexShrink: 1,
  },
  contactsBtn: {
    backgroundColor: 'rgba(59, 130, 246, 0.1)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(59, 130, 246, 0.3)',
    justifyContent: 'center',
  },
  contactsBtnText: {
    color: '#3b82f6',
    fontSize: 12,
    fontWeight: 'bold',
  },
  statChip: {
    backgroundColor: '#1e293b',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#334155',
    alignItems: 'center',
  },
  statChipLent: {
    borderColor: 'rgba(245, 158, 11, 0.3)',
    backgroundColor: 'rgba(245, 158, 11, 0.05)',
  },
  statLabel: {
    fontSize: 10,
    color: '#94a3b8',
    fontWeight: '600',
    textTransform: 'uppercase',
  },
  statLabelLent: {
    fontSize: 10,
    color: '#fbbf24',
    fontWeight: '600',
    textTransform: 'uppercase',
  },
  statVal: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#f8fafc',
  },
  statValLent: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#fbbf24',
  },
  searchSection: {
    paddingHorizontal: 20,
    paddingVertical: 12,
  },
  searchWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#111827',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#1f2937',
    paddingHorizontal: 14,
  },
  searchIcon: {
    fontSize: 16,
    marginRight: 8,
  },
  searchInput: {
    flex: 1,
    color: '#f8fafc',
    paddingVertical: 12,
    fontSize: 16,
  },
  clearButton: {
    padding: 4,
  },
  clearButtonText: {
    color: '#64748b',
    fontSize: 14,
    fontWeight: 'bold',
  },
  upNextBtn: {
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  upNextBtnText: {
    color: '#FFF',
    fontSize: 16,
    fontWeight: '700',
  },
  listContainer: {
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 250,
  },
  card: {
    flexDirection: 'row',
    backgroundColor: '#111827',
    borderRadius: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#1f2937',
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 3,
  },
  coverWrapper: {
    width: 90,
    height: 135,
    backgroundColor: '#1f2937',
  },
  cover: {
    width: '100%',
    height: '100%',
    backgroundColor: '#1f2937',
  },
  coverPlaceholder: {
    width: '100%',
    height: '100%',
    backgroundColor: '#1f2937',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 8,
  },

  placeholderEmoji: {
    fontSize: 28,
    marginBottom: 6,
  },
  placeholderText: {
    color: '#64748b',
    fontSize: 9,
    textAlign: 'center',
    fontWeight: '600',
  },
  infoContainer: {
    flex: 1,
    padding: 12,
    justifyContent: 'space-between',
  },
  title: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#f8fafc',
    lineHeight: 20,
  },
  author: {
    fontSize: 13,
    color: '#64748b',
    marginTop: 2,
    marginBottom: 6,
  },
  borrowerBadge: {
    backgroundColor: 'rgba(245, 158, 11, 0.08)',
    borderRadius: 8,
    paddingVertical: 4,
    paddingHorizontal: 8,
    alignSelf: 'flex-start',
    marginBottom: 8,
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.15)',
  },
  borrowerText: {
    fontSize: 11,
    color: '#fbbf24',
    fontWeight: '600',
  },
  borrowerNameHighlight: {
    fontWeight: 'bold',
    textDecorationLine: 'underline',
  },
  badgeRow: {
    flexDirection: 'row',
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 20,
    borderWidth: 1,
  },
  badgeAvailable: {
    backgroundColor: 'rgba(16, 185, 129, 0.1)',
    borderColor: 'rgba(16, 185, 129, 0.25)',
  },
  badgeLent: {
    backgroundColor: 'rgba(245, 158, 11, 0.1)',
    borderColor: 'rgba(245, 158, 11, 0.25)',
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginRight: 6,
  },
  dotAvailable: {
    backgroundColor: '#10b981',
  },
  dotLent: {
    backgroundColor: '#fbbf24',
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  badgeTextAvailable: {
    color: '#34d399',
  },
  badgeTextLent: {
    color: '#fbbf24',
  },
  emptyContainer: {
    paddingTop: 80,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
  },
  emptyIllustration: {
    fontSize: 64,
    marginBottom: 16,
    textAlign: 'center',
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#f8fafc',
    marginBottom: 8,
  },
  emptyText: {
    color: '#64748b',
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
  },
  fab: {
    position: 'absolute',
    bottom: 24,
    right: 24,
    backgroundColor: '#0ea5e9',
    justifyContent: 'center',
    alignItems: 'center',
    width: 60,
    height: 60,
    borderRadius: 30,
    shadowColor: '#0ea5e9',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.4,
    shadowRadius: 12,
    elevation: 6,
  },
  fabIcon: {
    fontSize: 16,
    color: '#090d16',
    marginRight: 8,
    fontWeight: 'bold',
  },
  fabText: {
    color: '#090d16',
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  cardSelected: {
    borderColor: '#0ea5e9',
    backgroundColor: '#0f172a',
  },
  selectionOverlay: {
    position: 'absolute',
    top: 12,
    right: 12,
    zIndex: 10,
  },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#334155',
    backgroundColor: 'rgba(15, 23, 42, 0.6)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxSelected: {
    backgroundColor: '#0ea5e9',
    borderColor: '#0ea5e9',
  },
  checkmark: {
    color: '#fff',
    fontSize: 14,
    fontWeight: 'bold',
  },
  selectionBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: '#1e293b',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 24,
    paddingTop: 16,
    paddingBottom: 32, // for safe area
    borderTopWidth: 1,
    borderTopColor: '#334155',
  },
  cancelSelectionBtn: {
    padding: 8,
  },
  cancelSelectionText: {
    color: '#94a3b8',
    fontSize: 16,
    fontWeight: '600',
  },
  selectionCountText: {
    color: '#f8fafc',
    fontSize: 16,
    fontWeight: '700',
  },
  deleteSelectionBtn: {
    backgroundColor: '#ef4444',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 8,
  },
  deleteSelectionText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: 'bold',
  },
  selectionActions: {
    flexDirection: 'row',
    gap: 12,
  },
  lendSelectionBtn: {
    backgroundColor: '#0ea5e9',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 12,
  },
  lendSelectionText: {
    color: '#090d16',
    fontWeight: '700',
    fontSize: 15,
  },
  menuOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'flex-end',
  },
  menuContent: {
    backgroundColor: '#111827',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 24,
    borderTopWidth: 1,
    borderTopColor: '#1f2937',
  },
  menuHandle: {
    width: 40,
    height: 4,
    backgroundColor: '#334155',
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: 20,
  },
  menuTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#f8fafc',
    marginBottom: 20,
  },
  menuOption: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#1f2937',
  },
  menuOptionIcon: {
    fontSize: 24,
    marginRight: 16,
  },
  menuOptionTitle: {
    color: '#f8fafc',
    fontSize: 16,
    fontWeight: '600',
  },
  menuOptionDesc: {
    color: '#64748b',
    fontSize: 13,
    marginTop: 2,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  modalCard: {
    backgroundColor: '#111827',
    width: '100%',
    borderRadius: 20,
    padding: 24,
    borderWidth: 1,
    borderColor: '#1f2937',
  },
  modalHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#f8fafc',
  },
  quickAddToggle: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  quickAddLabel: {
    color: '#f8fafc',
    fontSize: 14,
    fontWeight: '600',
    marginRight: 8,
  },
  isbnInput: {
    backgroundColor: '#090d16',
    borderWidth: 1,
    borderColor: '#1f2937',
    borderRadius: 12,
    padding: 16,
    color: '#f8fafc',
    fontSize: 18,
    marginBottom: 24,
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 12,
  },
  modalCancel: {
    paddingVertical: 12,
    paddingHorizontal: 20,
  },
  modalCancelText: {
    color: '#64748b',
    fontSize: 15,
    fontWeight: '700',
  },
  modalConfirm: {
    backgroundColor: '#0ea5e9',
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 12,
  },
  modalConfirmText: {
    color: '#090d16',
    fontSize: 15,
    fontWeight: '800',
  },
  loadingOverlay: {
    ...(StyleSheet.absoluteFill as any),
    backgroundColor: 'rgba(9, 13, 22, 0.8)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 1000,
  },
  loadingText: {
    color: '#f8fafc',
    marginTop: 16,
    fontSize: 16,
    fontWeight: '600',
  },
  filterSection: {
    paddingHorizontal: 16,
    marginBottom: 8,
  },
  filterContainer: {
    gap: 8,
    paddingVertical: 4,
  },
  filterChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: '#111827',
    borderWidth: 1,
    borderColor: '#1f2937',
  },
  filterChipActive: {
    backgroundColor: 'rgba(14, 165, 233, 0.15)',
    borderColor: '#0ea5e9',
  },
  filterChipText: {
    color: '#94a3b8',
    fontSize: 13,
    fontWeight: '600',
  },
  filterChipTextActive: {
    color: '#38bdf8',
    fontSize: 13,
    fontWeight: '800',
  },
  filterDivider: {
    width: 1,
    height: 24,
    backgroundColor: '#1f2937',
    alignSelf: 'center',
    marginHorizontal: 4,
  },
  cardTagsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 6,
  },
  statusPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
  },
  pillReading: {
    backgroundColor: 'rgba(234, 179, 8, 0.15)',
    borderColor: '#eab308',
  },
  pillRead: {
    backgroundColor: 'rgba(34, 197, 94, 0.15)',
    borderColor: '#22c55e',
  },
  statusPillText: {
    color: '#f8fafc',
    fontSize: 11,
    fontWeight: '700',
  },
  pillLent: {
    backgroundColor: 'rgba(239, 68, 68, 0.15)',
    borderColor: '#ef4444',
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  pillLentText: {
    color: '#f87171',
    fontSize: 11,
    fontWeight: '700',
  },
  addFilterBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: '#111827',
    borderWidth: 1,
    borderColor: '#0ea5e9',
  },
  addFilterBtnActive: {
    backgroundColor: '#0ea5e9',
  },
  addFilterBtnText: {
    color: '#38bdf8',
    fontSize: 13,
    fontWeight: '800',
  },
  addFilterBtnTextActive: {
    color: '#090d16',
  },
  clearAllBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: 'rgba(239, 68, 68, 0.15)',
    borderWidth: 1,
    borderColor: '#ef4444',
  },
  clearAllText: {
    color: '#f87171',
    fontSize: 13,
    fontWeight: '800',
  },
  filterSheetContent: {
    backgroundColor: '#090d16',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 24,
    maxHeight: '80%',
    borderWidth: 1,
    borderColor: '#1f2937',
  },
  filterSheetHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  filterSheetTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#f8fafc',
  },
  filterSectionTitle: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#64748b',
    marginTop: 16,
    marginBottom: 10,
    letterSpacing: 0.8,
  },
  filterOptionGroup: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  filterOptionChip: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: '#111827',
    borderWidth: 1,
    borderColor: '#1f2937',
  },
  filterOptionChipActive: {
    backgroundColor: 'rgba(14, 165, 233, 0.15)',
    borderColor: '#0ea5e9',
  },
  filterOptionText: {
    color: '#94a3b8',
    fontSize: 14,
    fontWeight: '600',
  },
  filterOptionTextActive: {
    color: '#38bdf8',
    fontSize: 14,
    fontWeight: '800',
  },
  filterNoContactsText: {
    color: '#64748b',
    fontSize: 14,
    fontStyle: 'italic',
  },
  filterSheetFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 24,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: '#1f2937',
  },
  filterResetBtn: {
    paddingVertical: 12,
    paddingHorizontal: 16,
  },
  filterResetText: {
    color: '#64748b',
    fontSize: 15,
    fontWeight: '700',
  },
  filterApplyBtn: {
    backgroundColor: '#0ea5e9',
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 12,
  },
  filterApplyText: {
    color: '#090d16',
    fontSize: 15,
    fontWeight: '900',
  },
});
