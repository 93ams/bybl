import React, { useState, useEffect, useRef } from 'react';
import { View, Text, StyleSheet, TextInput, TouchableOpacity, Image, ScrollView, ActivityIndicator, Alert, KeyboardAvoidingView, Platform } from 'react-native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RouteProp } from '@react-navigation/native';
import { RootStackParamList } from '../navigation/types';
import { fetchBookByISBN, BookPreview } from '../api/books';
import { saveEvent, getAuthors, saveAuthorEvent } from '../db/repository';
import { useDatabase } from '../db/DatabaseContext';
import { v4 as uuidv4 } from 'uuid';
import DatePickerInput from '../components/DatePickerInput';
import AuthorSearchModal from '../components/AuthorSearchModal';

import StarRating from '../components/StarRating';
import LocationManagerModal from '../components/LocationManagerModal';
import { getLocations } from '../db/repository';
import { ReadingStatus, OriginType, LocationReadModel } from '../domain/types';
import { useTheme } from '../theme/ThemeContext';
import { useTranslation } from 'react-i18next';

type MetadataSelectionScreenNavigationProp = NativeStackNavigationProp<RootStackParamList, 'MetadataSelection'>;
type MetadataSelectionScreenRouteProp = RouteProp<RootStackParamList, 'MetadataSelection'>;

interface Props {
  navigation: MetadataSelectionScreenNavigationProp;
  route: MetadataSelectionScreenRouteProp;
}

export default function MetadataSelectionScreen({ navigation, route }: Props) {
  const { isbn, skipFetch, bypassCache } = route.params;
  const { colors } = useTheme();
  const { t } = useTranslation();
  const [loading, setLoading] = useState(!skipFetch);
  const abortControllerRef = useRef<AbortController | null>(null);

  const [bookData, setBookData] = useState<BookPreview | null>(null);
  const [title, setTitle] = useState('');
  const [selectedAuthors, setSelectedAuthors] = useState<{id: string, name: string}[]>([]);
  const [authorSearchVisible, setAuthorSearchVisible] = useState(false);
  const [purchaseDate, setPurchaseDate] = useState('');
  const [rating, setRating] = useState(0);
  const [readingStatus, setReadingStatus] = useState<ReadingStatus>('UNREAD');
  const [notes, setNotes] = useState('');
  const [originType, setOriginType] = useState<OriginType>('PURCHASED');
  const [purchaseLocation, setPurchaseLocation] = useState('');
  const [purchasePrice, setPurchasePrice] = useState('');
  const [giftedByName, setGiftedByName] = useState('');
  const [locationId, setLocationId] = useState<string | undefined>();
  const [subLocation, setSubLocation] = useState<string | undefined>();
  const [locationModalVisible, setLocationModalVisible] = useState(false);
  const [locationsList, setLocationsList] = useState<LocationReadModel[]>([]);
  
  const db = useDatabase();

  useEffect(() => {
    getLocations(db).then(setLocationsList).catch(console.error);
  }, [db]);

  useEffect(() => {
    navigation.setOptions({ title: t('manualAdd.title') });
  }, [t, navigation]);

  
  // Input focus states for premium visual feedback
  const [focusedInput, setFocusedInput] = useState<string | null>(null);

  useEffect(() => {
    const loadBook = async () => {
      if (skipFetch) {
        setTitle('');
        setSelectedAuthors([]);
        setPurchaseDate(new Date().toISOString().split('T')[0]);
        setLoading(false);
        return;
      }
      
      setLoading(true);
      abortControllerRef.current = new AbortController();
      
      try {
        const data = await fetchBookByISBN(isbn, abortControllerRef.current.signal, bypassCache);
        if (data) {
          setBookData(data);
          setTitle(data.title);
          
          const allAuthors = await getAuthors(db);
          const resolvedAuthors = [];
          for (const aName of data.authors) {
             const existing = allAuthors.find(a => a.name.toLowerCase() === aName.toLowerCase());
             if (existing) {
               resolvedAuthors.push({ id: existing.id, name: existing.name });
             } else {
               resolvedAuthors.push({ id: `NEW-${uuidv4()}`, name: aName });
             }
          }
          setSelectedAuthors(resolvedAuthors);
        } else {
          setTitle('');
          setSelectedAuthors([]);
        }
      } catch (e: any) {
        // If aborted or failed, fallback to manual entry
        navigation.replace('ManualAdd', { initialIsbn: isbn });
        return;
      } finally {
        const today = new Date().toISOString().split('T')[0];
        setPurchaseDate(today);
        setLoading(false);
        abortControllerRef.current = null;
      }
    };
    loadBook();
    
    return () => {
      abortControllerRef.current?.abort();
    };
  }, [isbn, skipFetch]);

  const handleSave = async () => {
    if (!title.trim()) {
      Alert.alert(t('alerts.validationError'), t('alerts.titleRequired'));
      return;
    }

    try {
      const aggregateId = uuidv4();
      const today = new Date().toISOString().split('T')[0];
      const authorNames = selectedAuthors.length > 0 ? selectedAuthors.map(a => a.name) : ['Unknown Author'];
      
      await saveEvent(db, aggregateId, 'BookRegistered', {
        isbn,
        selectedMetadata: {
          title: title.trim(),
          authors: authorNames,
          coverUrl: bookData?.coverUrl,
          language: bookData?.language,
        },
        customMetadata: {
          purchaseDate: purchaseDate.trim() || undefined,
          rating: rating > 0 ? rating : undefined,
          notes: notes.trim() || undefined,
          readingStatus,
          startedReadingDate: (readingStatus === 'READING' || readingStatus === 'READ') ? today : undefined,
          finishedReadingDate: readingStatus === 'READ' ? today : undefined,
          originType,
          purchaseLocation: originType === 'PURCHASED' ? purchaseLocation.trim() || undefined : undefined,
          purchasePrice: originType === 'PURCHASED' && purchasePrice.trim() ? parseFloat(purchasePrice.trim()) : undefined,
          giftedByName: originType === 'GIFT' ? giftedByName.trim() || undefined : undefined,
          locationId,
          subLocation,
        }
      });

      for (const author of selectedAuthors) {
        let authorId = author.id;
        if (authorId.startsWith('NEW-')) {
          authorId = authorId.replace('NEW-', '');
          await saveAuthorEvent(db, authorId, 'AuthorRegistered', { name: author.name });
        }
        await saveEvent(db, aggregateId, 'BookAuthorLinked', { authorId });
      }

      navigation.navigate('Home');
    } catch (e) {
      Alert.alert(t('common.error'), t('alerts.failedToSaveBook'));
      console.error(e);
    }
  };

  if (loading) {
    return (
      <View style={[styles.centered, { backgroundColor: colors.background }]}>
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={[styles.loadingText, { color: colors.textSecondary }]}>{t('scanner.searching')}</Text>
        <TouchableOpacity
          style={{ marginTop: 24, paddingVertical: 12, paddingHorizontal: 24, backgroundColor: colors.card, borderRadius: 12, borderWidth: 1, borderColor: colors.border }}
          onPress={() => {
            abortControllerRef.current?.abort();
            navigation.replace('ManualAdd', { initialIsbn: isbn });
          }}
        >
          <Text style={{ color: colors.text, fontWeight: 'bold' }}>{t('common.cancel')} & Type Manually</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView 
      style={{ flex: 1, backgroundColor: colors.background }} 
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 100 : 0}
    >
      <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>

          
          {/* Header Preview of Google Book Metadata */}
          <View style={styles.previewContainer}>
            {bookData?.coverUrl ? (
              <Image source={{ uri: bookData.coverUrl }} style={styles.cover} resizeMode="contain" />
            ) : (
              <View style={styles.coverPlaceholder}>
                <Text style={styles.placeholderEmoji}>📖</Text>
                <Text style={styles.placeholderText}>{t('screens.MetadataSelection.noCoverPreview')}</Text>
              </View>
            )}
            <View style={styles.isbnChip}>
              <Text style={styles.isbnChipLabel}>{t('screens.MetadataSelection.isbn')}</Text>
              <Text style={styles.isbnChipVal}>{isbn}</Text>
            </View>
          </View>

          <Text style={[styles.sectionTitle, { color: colors.text }]}>{t('manualAdd.editTitle')}</Text>
          <Text style={[styles.sectionSubtitle, { color: colors.textSecondary }]}>{t('manualAdd.subtitle')}</Text>

          {/* Form Fields */}
          <View style={styles.formGroup}>
            <Text style={[styles.label, { color: colors.textSecondary }]}>{t('manualAdd.bookTitle')}</Text>
            <TextInput
              testID="metadata-title-input"
              style={[styles.input, { backgroundColor: colors.inputBg, color: colors.text, borderColor: focusedInput === 'title' ? colors.primary : colors.border }]}
              value={title}
              onChangeText={setTitle}
              placeholder={t('manualAdd.titlePlaceholder')}
              placeholderTextColor={colors.textSecondary}
              onFocus={() => setFocusedInput('title')}
              onBlur={() => setFocusedInput(null)}
            />
          </View>

          <View style={styles.formGroup}>
            <Text style={[styles.label, { color: colors.textSecondary }]}>{t('manualAdd.author')}</Text>
            {selectedAuthors.length > 0 ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
                {selectedAuthors.map((a, idx) => (
                  <View key={idx} style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: colors.inputBg, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 16, borderWidth: 1, borderColor: colors.border }}>
                    <Text style={{ color: colors.text, fontSize: 14 }}>{a.name}</Text>
                    <TouchableOpacity onPress={() => setSelectedAuthors(selectedAuthors.filter((_, i) => i !== idx))} style={{ marginLeft: 6 }}>
                      <Text style={{ color: colors.textSecondary, fontSize: 14, fontWeight: 'bold' }}>✕</Text>
                    </TouchableOpacity>
                  </View>
                ))}
              </View>
            ) : (
              <Text style={{ color: colors.textSecondary, marginBottom: 8 }}>{t('screens.MetadataSelection.noAuthors')}</Text>
            )}
            <TouchableOpacity style={{ alignSelf: 'flex-start' }} onPress={() => setAuthorSearchVisible(true)}>
              <Text style={{ color: colors.primary, fontWeight: 'bold' }}>{t('screens.MetadataSelection.addAuthor')}</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.formGroup}>
            <Text style={[styles.label, { color: colors.textSecondary }]}>{t('bookDetail.rating')}</Text>
            <StarRating rating={rating} onRatingChange={setRating} size={28} showText testIDPrefix="add-rating" />
          </View>

          <View style={styles.formGroup}>
            <Text style={[styles.label, { color: colors.textSecondary }]}>{t('bookDetail.readingStatus')}</Text>
            <View style={styles.statusChipsRow}>
              <TouchableOpacity
                style={[styles.statusChip, { backgroundColor: readingStatus === 'UNREAD' ? colors.primary : colors.inputBg, borderColor: readingStatus === 'UNREAD' ? colors.primary : colors.border }]}
                onPress={() => setReadingStatus('UNREAD')}
              >
                <Text style={{ color: readingStatus === 'UNREAD' ? '#FFF' : colors.textSecondary, fontWeight: '600' }}>📖 {t('home.unread')}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.statusChip, { backgroundColor: readingStatus === 'READING' ? colors.primary : colors.inputBg, borderColor: readingStatus === 'READING' ? colors.primary : colors.border }]}
                onPress={() => setReadingStatus('READING')}
              >
                <Text style={{ color: readingStatus === 'READING' ? '#FFF' : colors.textSecondary, fontWeight: '600' }}>⏳ {t('bookDetail.reading')}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.statusChip, { backgroundColor: readingStatus === 'READ' ? colors.primary : colors.inputBg, borderColor: readingStatus === 'READ' ? colors.primary : colors.border }]}
                onPress={() => setReadingStatus('READ')}
              >
                <Text style={{ color: readingStatus === 'READ' ? '#FFF' : colors.textSecondary, fontWeight: '600' }}>✅ {t('bookDetail.finished')}</Text>
              </TouchableOpacity>
            </View>
          </View>

          <View style={styles.formGroup}>
            <Text style={[styles.label, { color: colors.textSecondary }]}>{t('bookDetail.notes')}</Text>
            <TextInput
              testID="metadata-notes-input"
              style={[styles.input, { backgroundColor: colors.inputBg, color: colors.text, minHeight: 80, borderColor: focusedInput === 'notes' ? colors.primary : colors.border }]}
              value={notes}
              onChangeText={setNotes}
              placeholder={t('manualAdd.notesPlaceholder')}
              placeholderTextColor={colors.textSecondary}
              multiline={true}
              onFocus={() => setFocusedInput('notes')}
              onBlur={() => setFocusedInput(null)}
            />
          </View>

          <View style={styles.formGroup}>
            <Text style={[styles.label, { color: colors.textSecondary }]}>{t('manualAdd.acquisitionOrigin')}</Text>
            <View style={styles.statusChipsRow}>
              {(['PURCHASED', 'GIFT', 'OTHER'] as OriginType[]).map((type) => (
                <TouchableOpacity
                  key={type}
                  style={[styles.statusChip, { backgroundColor: originType === type ? colors.primary : colors.inputBg, borderColor: originType === type ? colors.primary : colors.border }]}
                  onPress={() => setOriginType(type)}
                >
                  <Text style={{ color: originType === type ? '#FFF' : colors.textSecondary, fontWeight: '600' }}>
                    {type === 'PURCHASED' ? t('origin.purchased') : type === 'GIFT' ? t('origin.gift') : t('origin.other')}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>


          {originType === 'PURCHASED' ? (
            <View style={{ flexDirection: 'row', gap: 12 }}>
              <View style={[{ flex: 1 }, styles.formGroup]}>
                <Text style={[styles.label, { color: colors.textSecondary }]}>{t('manualAdd.storeLocation')}</Text>
                <TextInput
                  style={[styles.input, { backgroundColor: colors.inputBg, color: colors.text, borderColor: colors.border }]}
                  placeholder={t('screens.MetadataSelection.placeholderStore')}
                  placeholderTextColor={colors.textSecondary}
                  value={purchaseLocation}
                  onChangeText={setPurchaseLocation}
                />
              </View>
              <View style={[{ width: 100 }, styles.formGroup]}>
                <Text style={[styles.label, { color: colors.textSecondary }]}>{t('manualAdd.price')}</Text>
                <TextInput
                  style={[styles.input, { backgroundColor: colors.inputBg, color: colors.text, borderColor: colors.border }]}
                  placeholder={t('screens.MetadataSelection.placeholderPrice')}
                  placeholderTextColor={colors.textSecondary}
                  keyboardType="numeric"
                  value={purchasePrice}
                  onChangeText={setPurchasePrice}
                />
              </View>
            </View>
          ) : originType === 'GIFT' ? (
            <View style={styles.formGroup}>
              <Text style={[styles.label, { color: colors.textSecondary }]}>{t('manualAdd.giftedBy')}</Text>
              <TextInput
                style={[styles.input, { backgroundColor: colors.inputBg, color: colors.text, borderColor: colors.border }]}
                placeholder={t('screens.MetadataSelection.placeholderGift')}
                placeholderTextColor={colors.textSecondary}
                value={giftedByName}
                onChangeText={setGiftedByName}
              />
            </View>
          ) : null}

          <View style={styles.formGroup}>
            <Text style={[styles.label, { color: colors.textSecondary }]}>{t('bookDetail.physicalLocation')}</Text>
            <TouchableOpacity
              style={[styles.input, { backgroundColor: colors.inputBg, borderColor: colors.border, justifyContent: 'center' }]}
              onPress={() => setLocationModalVisible(true)}
            >
              <Text style={{ color: locationId ? colors.primary : colors.textSecondary, fontWeight: locationId ? '700' : '400' }}>
                {(() => {
                  const loc = locationsList.find((l) => l.id === locationId);
                  return loc ? `📍 ${loc.name}${subLocation ? ` (${subLocation})` : ''}` : `📍 ${t('bookDetail.editLocation')}`;
                })()}
              </Text>
            </TouchableOpacity>
          </View>

          <View style={styles.formGroup}>
            <Text style={[styles.label, { color: colors.textSecondary }]}>{t('manualAdd.purchaseDate')}</Text>
            <DatePickerInput
              testID="metadata-date-input"
              style={[styles.input, focusedInput === 'date' && styles.inputActive]}
              value={purchaseDate}
              onChange={setPurchaseDate}
              placeholder={t('screens.MetadataSelection.placeholderDate')}
            />
          </View>

          <TouchableOpacity 
            testID="save-book-button"
            style={[styles.saveButton, { backgroundColor: colors.primary }]}
            activeOpacity={0.8}
            onPress={handleSave}
          >
            <Text style={styles.saveButtonText}>{t('manualAdd.saveBook')}</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>

      <LocationManagerModal
        visible={locationModalVisible}
        selectedLocationId={locationId}
        onClose={() => setLocationModalVisible(false)}
        onSelectLocation={(locId: string) => {
          setLocationId(locId);
          setSubLocation(undefined);
        }}
      />
      <AuthorSearchModal 
        visible={authorSearchVisible} 
        onClose={() => setAuthorSearchVisible(false)}
        onSelectAuthor={(author) => {
          if (!selectedAuthors.some(a => a.id === author.id)) {
            setSelectedAuthors([...selectedAuthors, author]);
          }
          setAuthorSearchVisible(false);
        }}
      />
    </KeyboardAvoidingView>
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
  scrollContent: {
    padding: 24,
    flexGrow: 1,
  },
  loadingText: {
    color: '#94a3b8',
    marginTop: 16,
    fontSize: 15,
    fontWeight: '500',
    textAlign: 'center',
  },
  card: {
    backgroundColor: '#111827',
    borderWidth: 1,
    borderColor: '#1f2937',
    margin: 16,
    padding: 24,
    borderRadius: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.2,
    shadowRadius: 10,
    elevation: 4,
  },
  previewContainer: {
    alignItems: 'center',
    marginBottom: 24,
  },
  cover: {
    width: 140,
    height: 200,
    borderRadius: 12,
    backgroundColor: '#090d16',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
  },
  coverPlaceholder: {
    width: 140,
    height: 200,
    backgroundColor: '#090d16',
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#1f2937',
  },
  placeholderEmoji: {
    fontSize: 48,
    marginBottom: 8,
  },
  placeholderText: {
    color: '#64748b',
    fontSize: 12,
    fontWeight: '600',
  },
  isbnChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1f2937',
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 4,
    marginTop: 16,
    borderWidth: 1,
    borderColor: '#334155',
  },
  isbnChipLabel: {
    color: '#0ea5e9',
    fontSize: 10,
    fontWeight: '800',
    marginRight: 6,
    textTransform: 'uppercase',
  },
  isbnChipVal: {
    color: '#f8fafc',
    fontSize: 12,
    fontWeight: '600',
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#f8fafc',
    marginBottom: 4,
  },
  sectionSubtitle: {
    fontSize: 13,
    color: '#64748b',
    marginBottom: 20,
    lineHeight: 18,
  },
  formGroup: {
    marginBottom: 16,
  },
  label: {
    color: '#94a3b8',
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 6,
    marginLeft: 2,
  },
  input: {
    backgroundColor: '#090d16',
    color: '#f8fafc',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 12,
    fontSize: 16,
    borderWidth: 1,
    borderColor: '#1f2937',
  },
  inputActive: {
    borderColor: '#0ea5e9',
    shadowColor: '#0ea5e9',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.15,
    shadowRadius: 6,
  },
  saveButton: {
    backgroundColor: '#0ea5e9',
    paddingVertical: 16,
    borderRadius: 14,
    alignItems: 'center',
    marginTop: 24,
    shadowColor: '#0ea5e9',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
  saveButtonText: {
    color: '#090d16',
    fontSize: 16,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  statusChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 6,
  },
  statusChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: '#090d16',
    borderWidth: 1,
    borderColor: '#1f2937',
  },
  statusChipActive: {
    borderColor: '#0ea5e9',
    backgroundColor: 'rgba(14, 165, 233, 0.15)',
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
});
