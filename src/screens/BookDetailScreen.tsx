import React, { useState, useCallback, useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Image, Modal, TextInput, Alert, ScrollView, KeyboardAvoidingView, Platform, ActivityIndicator } from 'react-native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RouteProp, useFocusEffect } from '@react-navigation/native';
import { RootStackParamList } from '../navigation/types';
import { getBookReadModel, saveEvent, getBookReadingStats, getBookAuthors, getBookCustomRatings, getRatingMetrics, getAuthors, saveAuthorEvent } from '../db/repository';
import { useDatabase } from '../db/DatabaseContext';
import { BookReadModel, ReadingStatus, AuthorReadModel, RatingMetricReadModel } from '../domain/types';
import DeleteConfirmationModal from '../components/DeleteConfirmationModal';
import ContactSearchModal from '../components/ContactSearchModal';
import DatePickerInput from '../components/DatePickerInput';
import StarRating from '../components/StarRating';
import BookOriginModal from '../components/BookOriginModal';
import ReadingProgressModal from '../components/ReadingProgressModal';
import LocationManagerModal from '../components/LocationManagerModal';
import BookQuotesSection from '../components/BookQuotesSection';
import ReadingTimerModal from '../components/ReadingTimerModal';
import TagPickerModal from '../components/TagPickerModal';
import LendingHistorySection from '../components/LendingHistorySection';
import { getLocations } from '../db/repository';
import { LocationReadModel } from '../domain/types';
import { useTheme } from '../theme/ThemeContext';
import { useTranslation } from 'react-i18next';
import LanguagePickerModal, { getLanguageByCode } from '../components/LanguagePickerModal';
import ChangeCoverModal from '../components/ChangeCoverModal';
import CustomRatingsModal from '../components/CustomRatingsModal';
import AuthorSearchModal from '../components/AuthorSearchModal';
import { cacheImageLocally, pickCoverImage, verifyAndCacheImageUrl } from '../services/coverCache';
import { scheduleLendingReminder, cancelLendingReminder } from '../services/notificationService';
import { v4 as uuidv4 } from 'uuid';

type BookDetailScreenNavigationProp = NativeStackNavigationProp<RootStackParamList, 'BookDetail'>;
type BookDetailScreenRouteProp = RouteProp<RootStackParamList, 'BookDetail'>;

interface Props {
  navigation: BookDetailScreenNavigationProp;
  route: BookDetailScreenRouteProp;
}

export default function BookDetailScreen({ navigation, route }: Props) {
  const { aggregateId } = route.params;
  const { colors } = useTheme();
  const { t } = useTranslation();
  const [book, setBook] = useState<BookReadModel | null>(null);
  const [readingStats, setReadingStats] = useState<{ totalTimeMinutes: number, averagePagesPerHour: number } | null>(null);
  const [registeredAuthors, setRegisteredAuthors] = useState<AuthorReadModel[]>([]);
  const [customRatings, setCustomRatings] = useState<{ metricId: string, score: number }[]>([]);
  const [ratingMetrics, setRatingMetrics] = useState<RatingMetricReadModel[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const [lendModalVisible, setLendModalVisible] = useState(false);
  const [returnModalVisible, setReturnModalVisible] = useState(false);
  const [editModalVisible, setEditModalVisible] = useState(false);
  const [deleteModalVisible, setDeleteModalVisible] = useState(false);
  const [contactSearchVisible, setContactSearchVisible] = useState(false);
  const [notesModalVisible, setNotesModalVisible] = useState(false);
  const [originModalVisible, setOriginModalVisible] = useState(false);
  const [progressModalVisible, setProgressModalVisible] = useState(false);
  const [locationModalVisible, setLocationModalVisible] = useState(false);
  const [timerModalVisible, setTimerModalVisible] = useState(false);
  const [tagModalVisible, setTagModalVisible] = useState(false);
  const [languagePickerVisible, setLanguagePickerVisible] = useState(false);
  const [coverModalVisible, setCoverModalVisible] = useState(false);
  const [customRatingsVisible, setCustomRatingsVisible] = useState(false);
  const [locationsList, setLocationsList] = useState<LocationReadModel[]>([]);



  const [borrowerName, setBorrowerName] = useState('');
  const [borrowerId, setBorrowerId] = useState<string | undefined>(undefined);
  const [lendDate, setLendDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [lendDueDate, setLendDueDate] = useState('');
  const [lentCondition, setLentCondition] = useState('');
  const [returnDate, setReturnDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [returnCondition, setReturnCondition] = useState('');
  
  const [editTitle, setEditTitle] = useState('');
  const [editAuthors, setEditAuthors] = useState('');
  const [editIsbn, setEditIsbn] = useState('');
  const [editLanguage, setEditLanguage] = useState('');
  const [editCoverUrl, setEditCoverUrl] = useState('');
  const [editNotesText, setEditNotesText] = useState('');

  const [inputFocused, setInputFocused] = useState(false);

  const db = useDatabase();

  const loadBook = useCallback(async () => {
    try {
      const loadedBook = await getBookReadModel(db, aggregateId);
      setBook(loadedBook);
      if (loadedBook?.coverUrl) {
        cacheImageLocally(loadedBook.coverUrl).then((cachedUri) => {
          if (cachedUri && cachedUri !== loadedBook.coverUrl) {
            setBook((prev) => (prev ? { ...prev, coverUrl: cachedUri } : prev));
          }
        });
      }
      
      const stats = await getBookReadingStats(db, aggregateId);
      setReadingStats(stats);

      const allAuthors = await getAuthors(db);
      setRegisteredAuthors(allAuthors);

      const cRatings = await getBookCustomRatings(db, aggregateId);
      setCustomRatings(cRatings);

      const metrics = await getRatingMetrics(db);
      setRatingMetrics(metrics);

      const locs = await getLocations(db);
      setLocationsList(locs);
    } catch (e) {
      console.error(e);
    } finally {
      setIsLoading(false);
    }
  }, [aggregateId, db]);

  const [coverUrlInput, setCoverUrlInput] = useState('');
  const [showCoverUrlInput, setShowCoverUrlInput] = useState(false);
  const [isVerifyingCoverImage, setIsVerifyingCoverImage] = useState(false);

  const handleUpdateCoverUrl = async (newCoverUrl: string) => {
    if (!book) return;
    try {
      const cached = newCoverUrl.trim() ? await cacheImageLocally(newCoverUrl.trim()) : undefined;
      await saveEvent(db, aggregateId, 'BookMetadataUpdated', {
        title: book.title,
        authors: book.authorSearch.split(', ').map(a => a.trim()).filter(a => a),
        coverUrl: cached !== undefined ? cached : (newCoverUrl.trim() ? newCoverUrl.trim() : ''),
      });
      await loadBook();
    } catch (e) {
      Alert.alert(t('common.error'), 'Failed to update cover image.');
    }
  };

  const handlePickCoverImage = async (useCamera: boolean) => {
    try {
      const uri = await pickCoverImage(useCamera);
      if (uri) {
        await handleUpdateCoverUrl(uri);
      }
    } catch (e) {
      console.error(e);
    }
  };

  const handleVerifyCoverUrl = async () => {
    if (!coverUrlInput.trim()) return;
    setIsVerifyingCoverImage(true);
    try {
      const res = await verifyAndCacheImageUrl(coverUrlInput.trim());
      if (res.valid && res.localUri) {
        await handleUpdateCoverUrl(res.localUri);
        setCoverUrlInput('');
        setShowCoverUrlInput(false);
      } else {
        Alert.alert(t('common.error'), t('manualAdd.invalidImageUrl'));
      }
    } catch (e) {
      Alert.alert(t('common.error'), t('manualAdd.invalidImageUrl'));
    } finally {
      setIsVerifyingCoverImage(false);
    }
  };

  const handleSelectLocation = async (locationId: string, subLocation?: string) => {
    try {
      await saveEvent(db, aggregateId, 'BookLocationUpdated', {
        locationId,
        subLocation: subLocation?.trim() || undefined,
      });
      await loadBook();
    } catch (e) {
      Alert.alert(t('common.error'), t('bookDetail.editLocation'));
    }
  };


  useEffect(() => {
    navigation.setOptions({ title: book?.title || t('manualAdd.editTitle') });
  }, [t, navigation, book?.title]);

  useFocusEffect(
    useCallback(() => {
      loadBook();
    }, [loadBook])
  );

  const handleRatingChange = async (newRating: number) => {
    try {
      await saveEvent(db, aggregateId, 'BookRatingUpdated', { rating: newRating });
      await loadBook();
    } catch (e) {
      Alert.alert(t('common.error'), t('bookDetail.rating'));
      console.error(e);
    }
  };

  const handleReadingStatusChange = async (status: ReadingStatus) => {
    try {
      let started = book?.startedReadingDate || null;
      let finished = book?.finishedReadingDate || null;

      if (status === 'UNREAD') {
        started = null;
        finished = null;
      } else if (status === 'READING') {
        finished = null;
      }

      await saveEvent(db, aggregateId, 'BookReadingStatusUpdated', {
        readingStatus: status,
        startedReadingDate: started,
        finishedReadingDate: finished,
      });

      if (status === 'READ' && book && book.totalPages && book.totalPages > 0) {
        if (book.currentPage !== book.totalPages) {
          await saveEvent(db, aggregateId, 'BookReadingProgressUpdated', {
            currentPage: book.totalPages,
            totalPages: book.totalPages,
          });
        }
      }

      await loadBook();
    } catch (e) {
      Alert.alert(t('common.error'), t('bookDetail.readingStatus'));
      console.error(e);
    }
  };

  const handleStartedDateChange = async (dateStr: string) => {
    if (!book) return;
    try {
      await saveEvent(db, aggregateId, 'BookReadingStatusUpdated', {
        readingStatus: book.readingStatus || 'UNREAD',
        startedReadingDate: dateStr.trim() ? dateStr.trim() : null,
        finishedReadingDate: book.finishedReadingDate,
      });
      await loadBook();
    } catch (e) {
      Alert.alert(t('common.error'), t('bookDetail.startDate'));
      console.error(e);
    }
  };

  const handleFinishedDateChange = async (dateStr: string) => {
    if (!book) return;
    try {
      await saveEvent(db, aggregateId, 'BookReadingStatusUpdated', {
        readingStatus: book.readingStatus || 'UNREAD',
        startedReadingDate: book.startedReadingDate,
        finishedReadingDate: dateStr.trim() ? dateStr.trim() : null,
      });
      await loadBook();
    } catch (e) {
      Alert.alert(t('common.error'), t('bookDetail.finishDate'));
      console.error(e);
    }
  };

  const openNotesModal = () => {
    setEditNotesText(book?.notes || '');
    setNotesModalVisible(true);
  };

  const handleSaveNotes = async () => {
    try {
      await saveEvent(db, aggregateId, 'BookNotesUpdated', { notes: editNotesText.trim() });
      setNotesModalVisible(false);
      await loadBook();
    } catch (e) {
      Alert.alert(t('common.error'), t('bookDetail.notes'));
      console.error(e);
    }
  };

  const handleLend = async () => {
    if (!borrowerName.trim()) {
      Alert.alert(t('alerts.validationError'), t('contacts.contactName'));
      return;
    }
    if (!lendDate.trim()) {
      Alert.alert(t('alerts.validationError'), t('bookDetail.borrowDate'));
      return;
    }
    try {
      const dueDateVal = lendDueDate.trim() || undefined;
      await saveEvent(db, aggregateId, 'BookLent', {
        borrowerId: borrowerId,
        borrowerName: borrowerName.trim(),
        lentDate: new Date(lendDate).toISOString(),
        dueDate: dueDateVal,
        conditionNote: lentCondition.trim() || undefined,
      });

      if (dueDateVal && book) {
        await scheduleLendingReminder(aggregateId, book.title, borrowerName.trim(), dueDateVal);
      }

      setLendModalVisible(false);
      setBorrowerName('');
      setBorrowerId(undefined);
      setLendDueDate('');
      setLentCondition('');
      setLendDate(new Date().toISOString().split('T')[0]);
      await loadBook();
    } catch (e) {
      Alert.alert(t('common.error'), t('bookDetail.lendBook'));
      console.error(e);
    }
  };

  const handleReturn = async () => {
    if (!returnDate.trim()) {
      Alert.alert(t('alerts.validationError'), t('bookDetail.dueDate'));
      return;
    }
    try {
      await saveEvent(db, aggregateId, 'BookReturned', {
        returnedDate: new Date(returnDate).toISOString(),
        conditionNote: returnCondition.trim() || undefined,
      });
      await cancelLendingReminder(aggregateId);

      setReturnModalVisible(false);
      setReturnCondition('');
      setReturnDate(new Date().toISOString().split('T')[0]);
      await loadBook();
    } catch (e) {
      Alert.alert(t('common.error'), t('bookDetail.returnBook'));
      console.error(e);
    }
  };

  const openEditModal = () => {
    if (book) {
      setEditTitle(book.title);
      setEditAuthors(book.authorSearch);
      setEditIsbn(book.isbn || '');
      setEditLanguage(book.language || '');
      setEditModalVisible(true);
    }
  };

  const handleEdit = async () => {
    if (!editTitle.trim() || !editAuthors.trim()) {
      Alert.alert(t('alerts.validationError'), t('alerts.titleRequired'));
      return;
    }
    try {
      await saveEvent(db, aggregateId, 'BookMetadataUpdated', {
        title: editTitle.trim(),
        authors: editAuthors.split(',').map(a => a.trim()).filter(a => a),
        isbn: editIsbn.trim() || undefined,
      });
      setEditModalVisible(false);
      await loadBook();
    } catch (e) {
      Alert.alert(t('common.error'), t('manualAdd.editTitle'));
      console.error(e);
    }
  };

  const handleDelete = async () => {
    try {
      await saveEvent(db, aggregateId, 'BookDeleted', {});
      setDeleteModalVisible(false);
      navigation.goBack();
    } catch (e) {
      Alert.alert(t('common.error'), t('bookDetail.deleteBook'));
      console.error(e);
    }
  };

  if (isLoading) {
    return (
      <View style={[styles.centered, { backgroundColor: colors.background }]}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  if (!book) {
    return (
      <View style={[styles.centered, { backgroundColor: colors.background }]}>
        <Text style={styles.errorEmoji}>❌</Text>
        <Text style={[styles.errorText, { color: colors.text }]}>{t('screens.BookDetail.bookNotFound')}</Text>
      </View>
    );
  }

  const currentReadingStatus = book.readingStatus || 'UNREAD';

  return (
    <ScrollView style={[styles.container, { backgroundColor: colors.background }]} contentContainerStyle={{ paddingBottom: 120 }} showsVerticalScrollIndicator={false}>
      <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>

        
        {/* Cover Art Preview */}
        <View style={styles.coverSection}>
          {book.coverUrl ? (
            <Image source={{ uri: book.coverUrl }} style={styles.cover} resizeMode="contain" />
          ) : (
            <View style={[styles.coverPlaceholder, { backgroundColor: colors.inputBg }]}>
              <Text style={styles.placeholderEmoji}>📖</Text>
              <Text style={[styles.placeholderText, { color: colors.textSecondary }]}>{t('manualAdd.customCover')}</Text>
            </View>
          )}

          <View style={{ marginTop: 12, width: '100%' }}>
            <TouchableOpacity
              style={[
                styles.statusChip,
                {
                  width: '100%',
                  backgroundColor: colors.inputBg,
                  borderColor: colors.border,
                  height: 40,
                  justify: 'center',
                  alignItems: 'center',
                },
              ]}
              onPress={() => setCoverModalVisible(true)}
            >
              <Text style={{ color: colors.primary, fontWeight: '700', fontSize: 13 }}>
                ✏️ {t('manualAdd.changeCover')}
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Title, Author, ISBN & Status */}
        <View style={styles.titleSection}>
          <Text style={[styles.title, { color: colors.text }]}>{book.title}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', marginTop: 12, gap: 8 }}>
            {book.authorSearch ? book.authorSearch.split(/[,;]/).map(a => a.trim()).filter(a => a).map((authorName, index) => {
              const registered = registeredAuthors.find(ra => ra.name.toLowerCase() === authorName.toLowerCase());
              if (registered) {
                return (
                  <TouchableOpacity 
                    key={index}
                    style={[styles.badge, { backgroundColor: colors.inputBg, borderColor: colors.border }]}
                    onPress={() => navigation.navigate('Authors')}
                  >
                    <Text style={{ color: colors.textSecondary, fontSize: 13, fontWeight: '600' }}>✍️ {registered.name}</Text>
                  </TouchableOpacity>
                );
              } else {
                return (
                  <TouchableOpacity 
                    key={index}
                    style={[styles.badge, { backgroundColor: colors.primaryLight, borderColor: colors.primary }]}
                    onPress={() => {
                      Alert.alert(
                        t('authors.addTitle', 'Add New Author'),
                        `Add "${authorName}" to your managed authors?`,
                        [
                          { text: t('common.cancel'), style: 'cancel' },
                          { text: t('common.add', 'Add'), onPress: async () => {
                            const newId = uuidv4();
                            await saveAuthorEvent(db, newId, 'AuthorRegistered', { name: authorName });
                            loadBook();
                          }}
                        ]
                      );
                    }}
                  >
                    <Text style={{ color: colors.primary, fontSize: 13, fontWeight: 'bold' }}>+ {authorName}</Text>
                  </TouchableOpacity>
                );
              }
            }) : (
              <Text style={{ color: colors.textSecondary, fontSize: 13 }}>{t('bookDetail.unknownAuthor', 'Unknown Author')}</Text>
            )}
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12, marginTop: 10 }}>
            <Text style={{ color: colors.textSecondary, fontSize: 13, fontWeight: '600' }}>ISBN: {book.isbn}</Text>
            <View 
              testID="book-status"
              style={[
                styles.badge, 
                book.currentStatus === 'AVAILABLE' ? styles.badgeAvailable : styles.badgeLent
              ]}
            >
              <View style={[
                styles.statusDot, 
                book.currentStatus === 'AVAILABLE' ? styles.dotAvailable : styles.dotLent
              ]} />
              <Text style={[
                styles.badgeText, 
                book.currentStatus === 'AVAILABLE' ? styles.badgeTextAvailable : styles.badgeTextLent
              ]}>
                {book.currentStatus === 'AVAILABLE' ? t('bookDetail.available') : t('bookDetail.lent')}
              </Text>
            </View>
          </View>
        </View>

        {/* Rating Section */}
        <View style={[styles.ratingBox, { backgroundColor: colors.inputBg, borderColor: colors.border }]}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', width: '100%', marginBottom: 12 }}>
            <Text style={[styles.sectionLabel, { color: colors.textSecondary, marginBottom: 0 }]}>{t('bookDetail.yourRating')}</Text>
            <TouchableOpacity onPress={() => setCustomRatingsVisible(true)}>
               <Text style={{ color: colors.primary, fontSize: 13, fontWeight: '600' }}>{t('settings.ratingMetrics', 'Custom Ratings')}</Text>
            </TouchableOpacity>
          </View>
          <StarRating
            rating={book.rating || 0}
            onRatingChange={handleRatingChange}
            size={28}
            showText
            testIDPrefix="detail-rating"
          />
          
          {customRatings.length > 0 && (
            <View style={{ width: '100%', marginTop: 16, paddingTop: 16, borderTopWidth: 1, borderTopColor: colors.border }}>
               {customRatings.map(cr => {
                 const metric = ratingMetrics.find(m => m.id === cr.metricId);
                 if (!metric) return null;
                 return (
                   <View key={cr.metricId} style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 }}>
                     <Text style={{ color: colors.text, fontSize: 14 }}>{metric.name}</Text>
                     <Text style={{ color: colors.primary, fontSize: 14, fontWeight: 'bold' }}>⭐ {cr.score} <Text style={{color: colors.textSecondary, fontSize: 12, fontWeight: 'normal'}}>/ {metric.maxValue}</Text></Text>
                   </View>
                 );
               })}
            </View>
          )}
        </View>

        {/* Reading Status & Dates */}
        <View style={[styles.readingStatusBox, { backgroundColor: colors.inputBg, borderColor: colors.border }]}>
          <Text style={[styles.sectionLabel, { color: colors.textSecondary }]}>{t('bookDetail.readingStatus')}</Text>
          <View style={styles.statusChipsRow}>
            <TouchableOpacity
              testID="status-unread-chip"
              style={[
                styles.statusChip,
                {
                  backgroundColor: currentReadingStatus === 'UNREAD' ? colors.primaryLight : colors.card,
                  borderColor: currentReadingStatus === 'UNREAD' ? colors.primary : colors.border,
                },
              ]}
              onPress={() => handleReadingStatusChange('UNREAD')}
            >
              <Text style={{ color: currentReadingStatus === 'UNREAD' ? colors.primary : colors.textSecondary, fontWeight: '700' }}>
                📖 {t('home.unread')}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              testID="status-reading-chip"
              style={[
                styles.statusChip,
                {
                  backgroundColor: currentReadingStatus === 'READING' ? colors.primaryLight : colors.card,
                  borderColor: currentReadingStatus === 'READING' ? colors.primary : colors.border,
                },
              ]}
              onPress={() => handleReadingStatusChange('READING')}
            >
              <Text style={{ color: currentReadingStatus === 'READING' ? colors.primary : colors.textSecondary, fontWeight: '700' }}>
                ⏳ {t('bookDetail.reading')}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              testID="status-read-chip"
              style={[
                styles.statusChip,
                {
                  backgroundColor: currentReadingStatus === 'READ' ? colors.primaryLight : colors.card,
                  borderColor: currentReadingStatus === 'READ' ? colors.primary : colors.border,
                },
              ]}
              onPress={() => handleReadingStatusChange('READ')}
            >
              <Text style={{ color: currentReadingStatus === 'READ' ? colors.primary : colors.textSecondary, fontWeight: '700' }}>
                ✅ {t('bookDetail.finished')}
              </Text>
            </TouchableOpacity>
          </View>

          {/* Reading Dates Inputs & Progress - Only show for READING or READ */}
          {(currentReadingStatus === 'READING' || currentReadingStatus === 'READ') && (
            <View style={{ marginTop: 16 }}>
              <View style={{ flexDirection: 'row', gap: 12, marginBottom: 12 }}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>{t('bookDetail.startDate')}</Text>
                  <DatePickerInput
                    value={book.startedReadingDate || ''}
                    onChange={handleStartedDateChange}
                    placeholder={t('screens.BookDetail.placeholderDate')}
                  />
                </View>
                {currentReadingStatus === 'READ' && (
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>{t('bookDetail.finishDate')}</Text>
                    <DatePickerInput
                      value={book.finishedReadingDate || ''}
                      onChange={handleFinishedDateChange}
                      placeholder={t('screens.BookDetail.placeholderDate')}
                    />
                  </View>
                )}
              </View>

              {/* Reading Progress Trigger */}
              <TouchableOpacity
                style={[styles.progressButton, { backgroundColor: colors.card, borderColor: colors.border }]}
                onPress={() => setProgressModalVisible(true)}
              >
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text style={[styles.progressButtonTitle, { color: colors.text, flexShrink: 1 }]}>
                    📖 {t('bookDetail.readingProgress')}: <Text style={{ color: colors.primary, fontWeight: '700' }}>{book.currentPage || 0}</Text> / {book.totalPages || '?'} {t('bookDetail.pages')}
                  </Text>
                  <Text style={[styles.progressPercent, { color: colors.primary, marginLeft: 8 }]}>
                    {book.totalPages ? `${Math.min(100, Math.round(((book.currentPage || 0) / book.totalPages) * 100))}%` : '0%'}
                  </Text>
                </View>

                {book.totalPages && book.totalPages > 0 ? (
                  <View style={[styles.progressTrack, { backgroundColor: colors.inputBg }]}>
                    <View
                      style={[
                        styles.progressFill,
                        {
                          width: `${Math.min(100, Math.round(((book.currentPage || 0) / book.totalPages) * 100))}%`,
                          backgroundColor: colors.primary,
                        },
                      ]}
                    />
                  </View>
                ) : null}
              </TouchableOpacity>

              {/* Reading Timer Trigger */}
              <TouchableOpacity
                style={[styles.progressButton, { backgroundColor: colors.card, borderColor: colors.border, marginTop: 12 }]}
                onPress={() => setTimerModalVisible(true)}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Text style={{ fontSize: 16 }}>⏱️</Text>
                  <Text style={[styles.progressButtonTitle, { color: colors.text }]}>
                    {t('bookDetail.readingTimer', 'Reading Timer')}
                  </Text>
                </View>
              </TouchableOpacity>

              {readingStats && readingStats.averagePagesPerHour > 0 && book.totalPages && book.totalPages > 0 && book.currentPage !== undefined && book.currentPage < book.totalPages ? (
                <View style={{ marginTop: 8, paddingHorizontal: 4 }}>
                  <Text style={{ color: colors.textSecondary, fontSize: 13, fontStyle: 'italic' }}>
                    Estimated time remaining: {Math.ceil(((book.totalPages - book.currentPage) / readingStats.averagePagesPerHour) * 60)} minutes
                  </Text>
                </View>
              ) : null}
            </View>
          )}
        </View>

        {/* Tags Section */}
        <View style={[styles.notesBox, { backgroundColor: colors.inputBg, borderColor: colors.border }]}>
          <View style={styles.notesHeader}>
            <Text style={[styles.sectionLabel, { color: colors.textSecondary }]}>{t('bookDetail.tags')}</Text>
            <TouchableOpacity onPress={() => setTagModalVisible(true)}>
              <Text style={[styles.editNotesLink, { color: colors.primary }]}>🏷️ {t('bookDetail.editTags')}</Text>
            </TouchableOpacity>
          </View>
          {(() => {
            try {
              const parsed = JSON.parse(book.tags || '[]');
              if (Array.isArray(parsed) && parsed.length > 0) {
                return (
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
                    {parsed.map((t: string) => (
                      <View key={t} style={{ backgroundColor: colors.primaryLight, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12, borderWidth: 1, borderColor: colors.primary }}>
                        <Text style={{ color: colors.primary, fontSize: 12, fontWeight: '600' }}>#{t}</Text>
                      </View>
                    ))}
                  </View>
                );
              }
            } catch {}
            return <Text style={[styles.notesPlaceholder, { color: colors.textSecondary }]}>{t('bookDetail.noTags')}</Text>;
          })()}
        </View>

        {/* Language Section */}
        <View style={[styles.notesBox, { backgroundColor: colors.inputBg, borderColor: colors.border }]}>
          <View style={styles.notesHeader}>
            <Text style={[styles.sectionLabel, { color: colors.textSecondary }]}>{t('settings.language')}</Text>
            <TouchableOpacity onPress={() => { setEditLanguage(book.language || ''); setLanguagePickerVisible(true); }}>
              <Text style={[styles.editNotesLink, { color: colors.primary }]}>✏️ {t('common.edit')}</Text>
            </TouchableOpacity>
          </View>
          {(() => {
            const lang = getLanguageByCode(book.language || '');
            if (lang) {
              return (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 4 }}>
                  <Text style={{ fontSize: 24 }}>{lang.flag}</Text>
                  <View>
                    <Text style={{ color: colors.text, fontWeight: '700', fontSize: 15 }}>{lang.name}</Text>
                    <Text style={{ color: colors.textSecondary, fontSize: 12 }}>{lang.native} · {lang.code.toUpperCase()}</Text>
                  </View>
                </View>
              );
            }
            if (book.language) {
              return <Text style={[styles.notesBody, { color: colors.text }]}>🌐 {book.language.toUpperCase()}</Text>;
            }
            return <Text style={[styles.notesPlaceholder, { color: colors.textSecondary }]}>{t('bookDetail.noLanguage')}</Text>;
          })()}
        </View>

        {/* Acquisition & Origin Section */}
        <View style={[styles.notesBox, { backgroundColor: colors.inputBg, borderColor: colors.border }]}>
          <View style={styles.notesHeader}>
            <Text style={[styles.sectionLabel, { color: colors.textSecondary }]}>{t('manualAdd.acquisitionOrigin')}</Text>
            <TouchableOpacity onPress={() => setOriginModalVisible(true)}>
              <Text style={[styles.editNotesLink, { color: colors.primary }]}>✏️ {t('bookDetail.editOrigin')}</Text>
            </TouchableOpacity>
          </View>
          <Text style={book.originType ? [styles.notesBody, { color: colors.text }] : [styles.notesPlaceholder, { color: colors.textSecondary }]}>
            {book.originType === 'PURCHASED'
              ? `${t('origin.purchased')} ${book.purchaseLocation ? `@ ${book.purchaseLocation}` : ''} ${book.purchasePrice ? `(${book.purchaseCurrency || '$'}${book.purchasePrice})` : ''} ${book.purchaseDate ? `(${book.purchaseDate})` : ''}`
              : book.originType === 'GIFT'
              ? `${t('origin.gift')} ${book.giftedByName ? `(${book.giftedByName})` : ''} ${book.purchaseDate ? `(${book.purchaseDate})` : ''}`
              : book.originType === 'OTHER'
              ? `${t('origin.other')} ${book.purchaseDate ? `(${book.purchaseDate})` : ''}`
              : t('bookDetail.noOrigin')}
          </Text>
        </View>

        {/* Physical Location Section */}
        <View style={[styles.notesBox, { backgroundColor: colors.inputBg, borderColor: colors.border }]}>
          <View style={styles.notesHeader}>
            <Text style={[styles.sectionLabel, { color: colors.textSecondary }]}>{t('bookDetail.physicalLocation')}</Text>
            <TouchableOpacity onPress={() => setLocationModalVisible(true)}>
              <Text style={[styles.editNotesLink, { color: colors.primary }]}>📍 {t('bookDetail.editLocation')}</Text>
            </TouchableOpacity>
          </View>
          {(() => {
            if (!book.locationId) {
              return (
                <Text style={[styles.notesPlaceholder, { color: colors.textSecondary }]}>
                  {t('bookDetail.noLocation')}
                </Text>
              );
            }
            const path: string[] = [];
            let cur: LocationReadModel | undefined = locationsList.find((l) => l.id === book.locationId);
            while (cur) {
              path.unshift(cur.name);
              cur = cur.parentId ? locationsList.find((l) => l.id === cur!.parentId) : undefined;
            }
            return (
              <Text style={[styles.notesBody, { color: colors.text, fontWeight: '600' }]}>
                📍 {path.join(' ➔ ')}
              </Text>
            );
          })()}
        </View>


        {/* Book Notes Section */}
        <View style={[styles.notesBox, { backgroundColor: colors.inputBg, borderColor: colors.border }]}>
          <View style={styles.notesHeader}>
            <Text style={[styles.sectionLabel, { color: colors.textSecondary }]}>{t('bookDetail.notes')}</Text>
            <TouchableOpacity testID="edit-notes-button" onPress={openNotesModal}>
              <Text style={[styles.editNotesLink, { color: colors.primary }]}>✏️ {t('common.edit')}</Text>
            </TouchableOpacity>
          </View>
          <Text style={book.notes ? [styles.notesBody, { color: colors.text }] : [styles.notesPlaceholder, { color: colors.textSecondary }]}>
            {book.notes ? book.notes : t('bookDetail.noNotes')}
          </Text>
        </View>


        {/* Borrower Information Card */}
        {book.currentStatus === 'LENT' && book.currentBorrowerName && (
          <TouchableOpacity 
            style={[styles.borrowerBox, { backgroundColor: colors.inputBg, borderColor: colors.border }]}
            activeOpacity={0.7}
            onPress={() => navigation.navigate('ContactProfile', { contactName: book.currentBorrowerName! })}
          >
            <View style={styles.borrowerHeader}>
              <Text style={styles.borrowerIcon}>👤</Text>
              <Text style={[styles.borrowerLabel, { color: colors.textSecondary }]}>{t('bookDetail.currentlyLentTo')}</Text>
            </View>
            <Text style={[styles.borrowerName, { color: colors.primary }]}>{book.currentBorrowerName}</Text>
          </TouchableOpacity>
        )}

        {/* Collapsible Lending Audit History Timeline */}
        <LendingHistorySection key={book.updatedAt} bookId={aggregateId} />

        {/* Quotes & Highlights Section */}
        <BookQuotesSection bookId={aggregateId} />


        {/* Action Buttons */}
        <View style={styles.actionsContainer}>
          <TouchableOpacity 
            testID="edit-book-button"
            style={styles.actionButtonEdit} 
            activeOpacity={0.8}
            onPress={openEditModal}
          >
            <Text style={styles.actionButtonTextEdit}>{t('manualAdd.editTitle')}</Text>
          </TouchableOpacity>

          {book.currentStatus === 'AVAILABLE' ? (
            <TouchableOpacity 
              testID="lend-book-button"
              style={styles.actionButtonLend} 
              activeOpacity={0.8}
              onPress={() => setLendModalVisible(true)}
            >
              <Text style={styles.actionButtonTextLend}>{t('bookDetail.lendBook')}</Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity 
              testID="return-book-button"
              style={styles.actionButtonReturn} 
              activeOpacity={0.8}
              onPress={() => setReturnModalVisible(true)}
            >
              <Text style={styles.actionButtonTextReturn}>{t('bookDetail.returnBook')}</Text>
            </TouchableOpacity>
          )}
        </View>

        <TouchableOpacity 
          style={styles.actionButtonDelete} 
          activeOpacity={0.8}
          onPress={() => setDeleteModalVisible(true)}
        >
          <Text style={styles.actionButtonTextDelete}>{t('bookDetail.deleteBook')}</Text>
        </TouchableOpacity>
      </View>

      {/* Edit Notes Modal */}
      <Modal
        visible={notesModalVisible}
        animationType="fade"
        transparent={true}
        onRequestClose={() => setNotesModalVisible(false)}
      >
        <KeyboardAvoidingView
          style={[styles.modalOverlay, { flex: 1 }]}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View style={[styles.modalContent, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.modalTitle, { color: colors.text }]}>{t('bookDetail.notes')}</Text>
            <Text style={[styles.modalSubtitle, { color: colors.textSecondary }]}>{t('bookDetail.notesPlaceholder')}</Text>

            <TextInput
              testID="notes-input"
              style={[styles.input, styles.notesTextInput, { backgroundColor: colors.inputBg, color: colors.text, borderColor: colors.border }]}
              value={editNotesText}
              onChangeText={setEditNotesText}
              placeholder={t('bookDetail.notesPlaceholder')}
              placeholderTextColor={colors.textSecondary}
              multiline={true}
              numberOfLines={6}
              textAlignVertical="top"
            />

            <View style={styles.modalActions}>
              <TouchableOpacity
                testID="modal-cancel-notes"
                style={[styles.modalCancel, { backgroundColor: colors.inputBg }]}
                onPress={() => setNotesModalVisible(false)}
              >
                <Text style={[styles.modalCancelText, { color: colors.textSecondary }]}>{t('common.cancel')}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                testID="modal-save-notes"
                style={[styles.modalConfirm, { backgroundColor: colors.primary }]}
                onPress={handleSaveNotes}
              >
                <Text style={[styles.modalConfirmText, { color: '#FFFFFF' }]}>{t('common.save')}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Lend Book Modal */}
      <Modal
        visible={lendModalVisible}
        animationType="fade"
        transparent={true}
        onRequestClose={() => setLendModalVisible(false)}
      >
        <KeyboardAvoidingView 
          style={[styles.modalOverlay, { flex: 1 }]}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View style={[styles.modalContent, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.modalTitle, { color: colors.text }]}>{t('lendReturn.lendTitle')}</Text>
            <Text style={[styles.modalSubtitle, { color: colors.textSecondary }]}>{t('lendReturn.lendSubtitle')}</Text>
            
            <TouchableOpacity 
              testID="select-contact-button"
              style={[styles.input, styles.contactSelectBtn, { backgroundColor: colors.inputBg, borderColor: colors.border }]}
              onPress={() => setContactSearchVisible(true)}
            >
              <Text style={{ color: borrowerName ? colors.primary : colors.textSecondary, fontSize: 16, fontWeight: borrowerName ? '700' : '400' }}>
                {borrowerName ? `👤 Contact: ${borrowerName}` : `👥 ${t('contacts.addContact')}`}
              </Text>
            </TouchableOpacity>

            <DatePickerInput
              testID="lend-date-input"
              style={[styles.input, { backgroundColor: colors.inputBg, color: colors.text, borderColor: colors.border }]}
              value={lendDate}
              onChange={setLendDate}
              placeholder={t('screens.BookDetail.placeholderDate')}
            />

            <Text style={[styles.datePickerLabel, { color: colors.textSecondary, marginTop: 8 }]}>{t('screens.BookDetail.dueDate')}</Text>
            <DatePickerInput
              testID="lend-duedate-input"
              style={[styles.input, { backgroundColor: colors.inputBg, color: colors.text, borderColor: colors.border }]}
              value={lendDueDate}
              onChange={setLendDueDate}
              placeholder={t('screens.BookDetail.placeholderDueDate')}
            />

            <TextInput
              testID="lend-condition-input"
              style={[styles.input, { backgroundColor: colors.inputBg, color: colors.text, borderColor: colors.border, marginTop: 8 }]}
              value={lentCondition}
              onChangeText={setLentCondition}
              placeholder={t('screens.BookDetail.placeholderCondition')}
              placeholderTextColor={colors.textSecondary}
            />

            <View style={styles.modalActions}>
              <TouchableOpacity 
                testID="modal-cancel-button"
                style={[styles.modalCancel, { backgroundColor: colors.inputBg }]} 
                activeOpacity={0.7}
                onPress={() => {
                  setLendModalVisible(false);
                  setBorrowerName('');
                  setLendDueDate('');
                  setLentCondition('');
                  setLendDate(new Date().toISOString().split('T')[0]);
                }}
              >
                <Text style={[styles.modalCancelText, { color: colors.textSecondary }]}>{t('common.cancel')}</Text>
              </TouchableOpacity>
              <TouchableOpacity 
                testID="modal-confirm-button"
                style={[styles.modalConfirm, { backgroundColor: colors.primary }]} 
                activeOpacity={0.8}
                onPress={handleLend}
              >
                <Text style={[styles.modalConfirmText, { color: '#FFFFFF' }]}>{t('lendReturn.confirmLend')}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Return Book Modal */}
      <Modal
        visible={returnModalVisible}
        animationType="fade"
        transparent={true}
        onRequestClose={() => setReturnModalVisible(false)}
      >
        <KeyboardAvoidingView 
          style={[styles.modalOverlay, { flex: 1 }]}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View style={[styles.modalContent, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.modalTitle, { color: colors.text }]}>{t('lendReturn.returnTitle')}</Text>
            <Text style={[styles.modalSubtitle, { color: colors.textSecondary }]}>{t('lendReturn.returnSubtitle')}</Text>

            <DatePickerInput
              testID="return-date-input"
              style={[styles.input, { backgroundColor: colors.inputBg, color: colors.text, borderColor: colors.border }]}
              value={returnDate}
              onChange={setReturnDate}
              placeholder={t('screens.BookDetail.placeholderDate')}
            />

            <TextInput
              testID="return-condition-input"
              style={[styles.input, { backgroundColor: colors.inputBg, color: colors.text, borderColor: colors.border, marginTop: 8 }]}
              value={returnCondition}
              onChangeText={setReturnCondition}
              placeholder={t('screens.BookDetail.placeholderReturnCondition')}
              placeholderTextColor={colors.textSecondary}
            />

            <View style={styles.modalActions}>
              <TouchableOpacity 
                testID="modal-cancel-return"
                style={[styles.modalCancel, { backgroundColor: colors.inputBg }]} 
                activeOpacity={0.7}
                onPress={() => {
                  setReturnModalVisible(false);
                  setReturnDate(new Date().toISOString().split('T')[0]);
                }}
              >
                <Text style={[styles.modalCancelText, { color: colors.textSecondary }]}>{t('common.cancel')}</Text>
              </TouchableOpacity>
              <TouchableOpacity 
                testID="modal-confirm-return"
                style={[styles.modalConfirm, { backgroundColor: colors.primary }]} 
                activeOpacity={0.8}
                onPress={handleReturn}
              >
                <Text style={[styles.modalConfirmText, { color: '#FFFFFF' }]}>{t('lendReturn.confirmReturn')}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Edit Book Modal */}
      <Modal
        visible={editModalVisible}
        animationType="fade"
        transparent={true}
        onRequestClose={() => setEditModalVisible(false)}
      >
        <KeyboardAvoidingView 
          style={[styles.modalOverlay, { flex: 1 }]}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View style={[styles.modalContent, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.modalTitle, { color: colors.text }]}>{t('manualAdd.editTitle')}</Text>
            
            <TextInput
              testID="edit-title-input"
              style={[styles.input, { backgroundColor: colors.inputBg, color: colors.text, borderColor: colors.border }, inputFocused && styles.inputActive]}
              value={editTitle}
              onChangeText={setEditTitle}
              placeholder={t('manualAdd.bookTitle')}
              placeholderTextColor={colors.textSecondary}
              onFocus={() => setInputFocused(true)}
              onBlur={() => setInputFocused(false)}
            />

            <TextInput
              testID="edit-authors-input"
              style={[styles.input, { backgroundColor: colors.inputBg, color: colors.text, borderColor: colors.border }]}
              value={editAuthors}
              onChangeText={setEditAuthors}
              placeholder={t('manualAdd.author')}
              placeholderTextColor={colors.textSecondary}
            />

            <TextInput
              testID="edit-isbn-input"
              style={[styles.input, { backgroundColor: colors.inputBg, color: colors.text, borderColor: colors.border, marginTop: 12 }]}
              value={editIsbn}
              onChangeText={setEditIsbn}
              placeholder={t('screens.BookDetail.placeholderIsbn')}
              placeholderTextColor={colors.textSecondary}
              keyboardType="number-pad"
            />

            <View style={styles.modalActions}>
              <TouchableOpacity 
                testID="modal-cancel-edit"
                style={[styles.modalCancel, { backgroundColor: colors.inputBg }]} 
                activeOpacity={0.7}
                onPress={() => setEditModalVisible(false)}
              >
                <Text style={[styles.modalCancelText, { color: colors.textSecondary }]}>{t('common.cancel')}</Text>
              </TouchableOpacity>
              <TouchableOpacity 
                testID="modal-confirm-edit"
                style={[styles.modalConfirm, { backgroundColor: colors.primary }]} 
                activeOpacity={0.8}
                onPress={handleEdit}
              >
                <Text style={[styles.modalConfirmText, { color: '#FFFFFF' }]}>{t('common.save')}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <ChangeCoverModal
        visible={coverModalVisible}
        currentCoverUrl={book.coverUrl}
        onClose={() => setCoverModalVisible(false)}
        onSelectCover={async (newUrl) => {
          await handleUpdateCoverUrl(newUrl || '');
        }}
      />


      <DeleteConfirmationModal
        visible={deleteModalVisible}
        onConfirm={handleDelete}
        onCancel={() => setDeleteModalVisible(false)}
        count={1}
      />

      <ContactSearchModal
        visible={contactSearchVisible}
        onClose={() => setContactSearchVisible(false)}
        onSelectContact={(contact) => {
          setBorrowerName(contact.name);
          setBorrowerId(contact.id);
          setContactSearchVisible(false);
        }}
      />

      <BookOriginModal
        visible={originModalVisible}
        bookId={aggregateId}
        initialOriginType={book.originType}
        initialPurchaseLocation={book.purchaseLocation}
        initialPurchasePrice={book.purchasePrice}
        initialPurchaseCurrency={book.purchaseCurrency}
        initialPurchaseDate={book.purchaseDate}
        initialGiftedByContactId={book.giftedByContactId}
        initialGiftedByName={book.giftedByName}
        initialGiftOccasion={book.giftOccasion}
        onClose={() => setOriginModalVisible(false)}
        onSaved={loadBook}
      />

      <ReadingProgressModal
        visible={progressModalVisible}
        bookId={aggregateId}
        initialCurrentPage={book.currentPage || 0}
        initialTotalPages={book.totalPages || 0}
        onClose={() => setProgressModalVisible(false)}
        onSaved={loadBook}
      />

      <ReadingTimerModal
        visible={timerModalVisible}
        bookId={aggregateId}
        initialCurrentPage={book.currentPage || 0}
        initialTotalPages={book.totalPages || 0}
        onClose={() => setTimerModalVisible(false)}
        onSaved={loadBook}
      />

      <TagPickerModal
        visible={tagModalVisible}
        bookId={aggregateId}
        initialTags={(() => {
          try {
            return JSON.parse(book.tags || '[]');
          } catch {
            return [];
          }
        })()}
        onClose={() => setTagModalVisible(false)}
        onSaved={loadBook}
      />

      <LanguagePickerModal
        visible={languagePickerVisible}
        selectedCode={editLanguage}
        onSelect={async (code) => {
          setEditLanguage(code);
          if (code !== (book?.language || '')) {
            try {
              await saveEvent(db, aggregateId, 'BookLanguageUpdated', { language: code });
              await loadBook();
            } catch (e) {
              Alert.alert(t('common.error'), 'Failed to update language.');
            }
          }
        }}
        onClose={() => setLanguagePickerVisible(false)}
      />

      <LocationManagerModal
        visible={locationModalVisible}
            selectedLocationId={book.locationId}
        onClose={() => setLocationModalVisible(false)}
        onSelectLocation={handleSelectLocation}
      />

      <CustomRatingsModal
        visible={customRatingsVisible}
        onClose={() => setCustomRatingsVisible(false)}
        bookId={aggregateId}
        ratingMetrics={ratingMetrics}
        currentRatings={customRatings}
        onUpdate={loadBook}
      />



    </ScrollView>



  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#090d16',
  },
  centered: {
    flex: 1,
    backgroundColor: '#090d16',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32,
  },
  errorEmoji: {
    fontSize: 48,
    marginBottom: 16,
  },
  errorText: {
    color: '#ef4444',
    fontSize: 18,
    fontWeight: 'bold',
  },
  card: {
    backgroundColor: '#111827',
    borderWidth: 1,
    borderColor: '#1f2937',
    margin: 16,
    padding: 24,
    borderRadius: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.3,
    shadowRadius: 15,
    elevation: 6,
  },
  coverSection: {
    alignItems: 'center',
    marginBottom: 24,
  },
  cover: {
    width: '100%',
    height: 280,
    borderRadius: 16,
    backgroundColor: '#090d16',
  },
  coverPlaceholder: {
    width: '100%',
    height: 280,
    backgroundColor: '#090d16',
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#1f2937',
  },
  placeholderEmoji: {
    fontSize: 64,
    marginBottom: 12,
  },
  placeholderText: {
    color: '#64748b',
    fontSize: 16,
    fontWeight: '600',
  },
  titleSection: {
    marginBottom: 20,
    alignItems: 'flex-start',
  },
  title: {
    fontSize: 24,
    fontWeight: '900',
    color: '#f8fafc',
    marginBottom: 8,
    lineHeight: 32,
  },
  author: {
    fontSize: 18,
    fontWeight: '500',
    color: '#64748b',
  },
  ratingBox: {
    backgroundColor: '#090d16',
    borderWidth: 1,
    borderColor: '#1f2937',
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
  },
  sectionLabel: {
    color: '#64748b',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1,
    marginBottom: 8,
  },
  readingStatusBox: {
    backgroundColor: '#090d16',
    borderWidth: 1,
    borderColor: '#1f2937',
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
  },
  statusChipsRow: {
    flexDirection: 'row',
    gap: 8,
    flexWrap: 'wrap',
    marginBottom: 8,
  },
  statusChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: '#111827',
    borderWidth: 1,
    borderColor: '#1f2937',
  },
  statusChipActive: {
    backgroundColor: 'rgba(14, 165, 233, 0.15)',
    borderColor: '#0ea5e9',
  },
  statusChipText: {
    color: '#94a3b8',
    fontSize: 13,
    fontWeight: '600',
  },
  statusChipTextActive: {
    color: '#38bdf8',
    fontSize: 13,
    fontWeight: '800',
  },
  datesRow: {
    marginTop: 12,
    gap: 12,
  },
  datePickerContainer: {
    marginBottom: 4,
  },
  datePickerLabel: {
    color: '#94a3b8',
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 4,
  },
  dateInput: {
    backgroundColor: '#111827',
    marginBottom: 0,
  },
  notesBox: {
    backgroundColor: '#090d16',
    borderWidth: 1,
    borderColor: '#1f2937',
    borderRadius: 16,
    padding: 16,
    marginBottom: 20,
  },
  notesHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  editNotesLink: {
    color: '#38bdf8',
    fontSize: 13,
    fontWeight: '700',
  },
  notesBody: {
    color: '#f8fafc',
    fontSize: 14,
    lineHeight: 22,
  },
  notesPlaceholder: {
    color: '#64748b',
    fontSize: 14,
    fontStyle: 'italic',
  },
  notesTextInput: {
    minHeight: 120,
    maxHeight: 200,
  },
  detailsList: {
    backgroundColor: '#090d16',
    borderWidth: 1,
    borderColor: '#1f2937',
    borderRadius: 16,
    padding: 16,
    marginBottom: 24,
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#1f2937',
  },
  detailLabel: {
    color: '#94a3b8',
    fontSize: 14,
    fontWeight: '600',
  },
  detailValue: {
    color: '#f8fafc',
    fontSize: 15,
    fontWeight: '600',
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 6,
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
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: 8,
  },
  dotAvailable: {
    backgroundColor: '#10b981',
  },
  dotLent: {
    backgroundColor: '#fbbf24',
  },
  badgeText: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  badgeTextAvailable: {
    color: '#34d399',
  },
  badgeTextLent: {
    color: '#fbbf24',
  },
  borrowerBox: {
    backgroundColor: 'rgba(245, 158, 11, 0.05)',
    borderLeftWidth: 4,
    borderLeftColor: '#fbbf24',
    padding: 16,
    borderRadius: 12,
    marginBottom: 24,
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.1)',
  },
  borrowerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 6,
  },
  borrowerIcon: {
    fontSize: 14,
    marginRight: 6,
  },
  borrowerLabel: {
    color: '#fbbf24',
    fontSize: 13,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  borrowerName: {
    color: '#f8fafc',
    fontSize: 18,
    fontWeight: 'bold',
    marginLeft: 20,
  },
  actionsContainer: {
    marginTop: 12,
    gap: 12,
  },
  actionButtonEdit: {
    backgroundColor: '#3b82f6',
    paddingVertical: 16,
    borderRadius: 14,
    alignItems: 'center',
    shadowColor: '#3b82f6',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
  actionButtonTextEdit: {
    color: '#ffffff',
    fontSize: 17,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  actionButtonLend: {
    backgroundColor: '#0ea5e9',
    paddingVertical: 16,
    borderRadius: 14,
    alignItems: 'center',
    shadowColor: '#0ea5e9',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
  actionButtonTextLend: {
    color: '#090d16',
    fontSize: 17,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  actionButtonReturn: {
    backgroundColor: '#10b981',
    paddingVertical: 16,
    borderRadius: 14,
    alignItems: 'center',
    shadowColor: '#10b981',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
  actionButtonTextReturn: {
    color: '#ffffff',
    fontSize: 17,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(9, 13, 22, 0.8)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  modalContent: {
    backgroundColor: '#111827',
    borderWidth: 1,
    borderColor: '#1f2937',
    width: '100%',
    padding: 24,
    borderRadius: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.3,
    shadowRadius: 15,
    elevation: 8,
  },
  modalTitle: {
    color: '#f8fafc',
    fontSize: 22,
    fontWeight: 'bold',
    marginBottom: 8,
  },
  modalSubtitle: {
    color: '#64748b',
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 20,
  },
  input: {
    backgroundColor: '#090d16',
    color: '#f8fafc',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderRadius: 12,
    fontSize: 16,
    borderWidth: 1,
    borderColor: '#1f2937',
    marginBottom: 24,
  },
  inputActive: {
    borderColor: '#0ea5e9',
    shadowColor: '#0ea5e9',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.2,
    shadowRadius: 6,
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 12,
  },
  modalCancel: {
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 12,
    justifyContent: 'center',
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
    justifyContent: 'center',
    shadowColor: '#0ea5e9',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
  },
  modalConfirmText: {
    color: '#090d16',
    fontSize: 15,
    fontWeight: '800',
  },
  actionButtonDelete: {
    backgroundColor: 'rgba(239, 68, 68, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.3)',
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 12,
  },
  actionButtonTextDelete: {
    color: '#ef4444',
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  contactSelectBtn: {
    justifyContent: 'center',
  },
  contactPlaceholderText: {
    color: '#64748b',
    fontSize: 16,
  },
  contactSelectedText: {
    color: '#f8fafc',
    fontSize: 16,
  },
});
