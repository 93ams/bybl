import React, { useState } from 'react';
import { View, Text, StyleSheet, TextInput, TouchableOpacity, KeyboardAvoidingView, Platform, Alert, ScrollView, Image, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RouteProp } from '@react-navigation/native';
import { RootStackParamList } from '../navigation/types';
import { saveEvent, saveAuthorEvent, getAuthors } from '../db/repository';
import { useDatabase } from '../db/DatabaseContext';
import { v4 as uuidv4 } from 'uuid';

import StarRating from '../components/StarRating';
import LocationManagerModal from '../components/LocationManagerModal';
import { getLocations } from '../db/repository';
import { ReadingStatus, OriginType, LocationReadModel } from '../domain/types';
import { useTheme } from '../theme/ThemeContext';
import { useTranslation } from 'react-i18next';
import { pickCoverImage, cacheImageLocally, verifyAndCacheImageUrl } from '../services/coverCache';
import OCRScannerModal from '../components/OCRScannerModal';
import AuthorSearchModal from '../components/AuthorSearchModal';
import { fetchBookByQuery } from '../api/books';

type ManualAddScreenNavigationProp = NativeStackNavigationProp<RootStackParamList, 'ManualAdd'>;
type ManualAddScreenRouteProp = RouteProp<RootStackParamList, 'ManualAdd'>;

interface Props {
  navigation: ManualAddScreenNavigationProp;
  route: ManualAddScreenRouteProp;
}

export default function ManualAddScreen({ navigation, route }: Props) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  
  const initialIsbn = route.params?.initialIsbn || '';

  const [title, setTitle] = useState('');
  const [selectedAuthors, setSelectedAuthors] = useState<{id: string, name: string}[]>([]);
  const [authorSearchVisible, setAuthorSearchVisible] = useState(false);
  const [isbn, setIsbn] = useState(initialIsbn);
  const [coverUrl, setCoverUrl] = useState('');
  const [rating, setRating] = useState(0);
  const [readingStatus, setReadingStatus] = useState<ReadingStatus>('UNREAD');
  const [notes, setNotes] = useState('');
  const [totalPages, setTotalPages] = useState('');
  const [originType, setOriginType] = useState<OriginType>('PURCHASED');
  const [purchaseLocation, setPurchaseLocation] = useState('');
  const [purchasePrice, setPurchasePrice] = useState('');
  const [giftedByName, setGiftedByName] = useState('');
  const [locationId, setLocationId] = useState<string | undefined>();
  const [subLocation, setSubLocation] = useState<string | undefined>();
  const [locationModalVisible, setLocationModalVisible] = useState(false);
  const [locationsList, setLocationsList] = useState<LocationReadModel[]>([]);

  const [titleFocused, setTitleFocused] = useState(false);
  const [authorsFocused, setAuthorsFocused] = useState(false);

  const [ocrModalVisible, setOcrModalVisible] = useState(false);
  const [isExtractingDetails, setIsExtractingDetails] = useState(false);

  const db = useDatabase();

  const [imageUrlInput, setImageUrlInput] = useState('');
  const [showUrlInput, setShowUrlInput] = useState(false);
  const [isVerifyingImage, setIsVerifyingImage] = useState(false);

  React.useEffect(() => {
    getLocations(db).then(setLocationsList).catch(console.error);
  }, [db]);

  const handlePickCover = async (useCamera: boolean) => {
    try {
      const pickedUri = await pickCoverImage(useCamera);
      if (pickedUri) {
        const cached = await cacheImageLocally(pickedUri);
        if (cached) setCoverUrl(cached);
      }
    } catch (e) {
      console.error(e);
    }
  };

  const handleUrlVerify = async () => {
    if (!imageUrlInput.trim()) return;
    setIsVerifyingImage(true);
    try {
      const res = await verifyAndCacheImageUrl(imageUrlInput.trim());
      if (res.valid && res.localUri) {
        setCoverUrl(res.localUri);
        setImageUrlInput('');
        setShowUrlInput(false);
      } else {
        Alert.alert(t('common.error'), t('manualAdd.invalidImageUrl'));
      }
    } catch (e) {
      Alert.alert(t('common.error'), t('manualAdd.invalidImageUrl'));
    } finally {
      setIsVerifyingImage(false);
    }
  };

  const handleSave = async () => {
    if (!title.trim()) {
      Alert.alert(t('alerts.validationError'), t('alerts.titleRequired'));
      return;
    }
    
    const finalIsbn = isbn.trim() || `MANUAL-${uuidv4().slice(0, 8)}`;
    const authorNames = selectedAuthors.length > 0 ? selectedAuthors.map(a => a.name) : ['Unknown Author'];
    const today = new Date().toISOString().split('T')[0];

    try {
      const aggregateId = uuidv4();
      const cachedCover = coverUrl.trim() ? await cacheImageLocally(coverUrl.trim()) : undefined;
      await saveEvent(db, aggregateId, 'BookRegistered', {
        isbn: finalIsbn,
        selectedMetadata: {
          title: title.trim(),
          authors: authorNames,
          coverUrl: cachedCover,
        },
        customMetadata: {
          rating: rating > 0 ? rating : undefined,
          notes: notes.trim() || undefined,
          readingStatus,
          startedReadingDate: (readingStatus === 'READING' || readingStatus === 'READ') ? today : undefined,
          finishedReadingDate: readingStatus === 'READ' ? today : undefined,
          totalPages: totalPages.trim() ? parseInt(totalPages.trim(), 10) : undefined,
          originType,
          purchaseLocation: originType === 'PURCHASED' ? purchaseLocation.trim() || undefined : undefined,
          purchasePrice: originType === 'PURCHASED' && purchasePrice.trim() ? parseFloat(purchasePrice.trim()) : undefined,
          giftedByName: originType === 'GIFT' ? giftedByName.trim() || undefined : undefined,
          locationId,
          subLocation,
        }
      });

      for (const author of selectedAuthors) {
        await saveEvent(db, aggregateId, 'BookAuthorLinked', { authorId: author.id });
      }

      Alert.alert(t('common.success'), t('alerts.bookAddedSuccess'), [
        { text: 'OK', onPress: () => navigation.navigate('Home') }
      ]);
    } catch (e) {
      console.error(e);
      Alert.alert(t('common.error'), t('alerts.failedToSaveBook'));
    }
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]} edges={['top', 'bottom']}>

      <KeyboardAvoidingView 
        style={{ flex: 1 }} 
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 100 : 0}
      >
        <ScrollView contentContainerStyle={styles.scrollContent}>
          <View style={styles.header}>
            <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
              <Text style={[styles.backButtonText, { color: colors.primary }]}>← {t('common.back')}</Text>
            </TouchableOpacity>
            <Text style={[styles.headerTitle, { color: colors.text }]}>{t('manualAdd.title')}</Text>
          </View>
          
          <Text style={[styles.instruction, { color: colors.textSecondary }]}>{t('manualAdd.instruction')}</Text>
          <View style={styles.form}>
            <TouchableOpacity 
              style={[styles.statusChip, { width: '100%', backgroundColor: colors.primaryLight, borderColor: colors.primary, minHeight: 44, justifyContent: 'center', alignItems: 'center', marginBottom: 16 }]}
              onPress={() => setOcrModalVisible(true)}
              disabled={isExtractingDetails}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
                {isExtractingDetails ? (
                  <ActivityIndicator size="small" color={colors.primary} />
                ) : (
                  <Text style={{ fontSize: 16, lineHeight: 20 }}>✨</Text>
                )}
                <Text style={{ color: colors.primary, fontWeight: 'bold', fontSize: 14 }}>
                  {isExtractingDetails ? 'Finding Book Details...' : 'Scan Cover for Details'}
                </Text>
              </View>
            </TouchableOpacity>

            <Text style={[styles.label, { color: colors.textSecondary }]}>{t('manualAdd.bookTitle')} <Text style={styles.required}>*</Text></Text>
            <TextInput
              style={[styles.input, { backgroundColor: colors.inputBg, color: colors.text, borderColor: titleFocused ? colors.primary : colors.border }]}
              value={title}
              onChangeText={setTitle}
              placeholder={t('manualAdd.titlePlaceholder')}
              placeholderTextColor={colors.textSecondary}
              onFocus={() => setTitleFocused(true)}
              onBlur={() => setTitleFocused(false)}
            />
            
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
              <Text style={{ color: colors.textSecondary, marginBottom: 8 }}>No authors selected</Text>
            )}
            <TouchableOpacity style={{ alignSelf: 'flex-start' }} onPress={() => setAuthorSearchVisible(true)}>
              <Text style={{ color: colors.primary, fontWeight: 'bold' }}>+ Add Author</Text>
            </TouchableOpacity>

            <Text style={[styles.label, { color: colors.textSecondary }]}>🖼️ {t('manualAdd.customCover')}</Text>
            
            {coverUrl ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 12 }}>
                <Image source={{ uri: coverUrl }} style={{ width: 55, height: 80, borderRadius: 6, backgroundColor: colors.inputBg }} resizeMode="cover" />
                <View style={{ flex: 1, gap: 6 }}>
                  <View style={{ flexDirection: 'column', gap: 6 }}>
                    <TouchableOpacity
                      style={[styles.statusChip, { width: '100%', backgroundColor: colors.inputBg, borderColor: colors.border, minHeight: 40, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 12 }]}
                      onPress={() => handlePickCover(false)}
                    >
                      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
                        <Text style={{ fontSize: 15, lineHeight: 18 }}>🖼️</Text>
                        <Text style={{ color: colors.text, fontWeight: '600', fontSize: 13 }}>{t('manualAdd.gallery')}</Text>
                      </View>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.statusChip, { width: '100%', backgroundColor: colors.inputBg, borderColor: colors.border, minHeight: 40, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 12 }]}
                      onPress={() => handlePickCover(true)}
                    >
                      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
                        <Text style={{ fontSize: 15, lineHeight: 18 }}>📷</Text>
                        <Text style={{ color: colors.text, fontWeight: '600', fontSize: 13 }}>{t('manualAdd.takePhoto')}</Text>
                      </View>
                    </TouchableOpacity>
                  </View>
                  <TouchableOpacity
                    style={{ alignSelf: 'flex-start', marginTop: 4 }}
                    onPress={() => setCoverUrl('')}
                  >
                    <Text style={{ color: colors.danger, fontSize: 12, fontWeight: '600' }}>❌ {t('manualAdd.removeCover')}</Text>
                  </TouchableOpacity>
                </View>
              </View>
            ) : (
              <View style={{ marginBottom: 12, gap: 8 }}>
                <View style={{ flexDirection: 'column', gap: 8 }}>
                  <TouchableOpacity
                    style={[styles.statusChip, { width: '100%', backgroundColor: colors.inputBg, borderColor: colors.border, minHeight: 44, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 12 }]}
                    onPress={() => handlePickCover(false)}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
                      <Text style={{ fontSize: 16, lineHeight: 20 }}>🖼️</Text>
                      <Text style={{ color: colors.text, fontWeight: '600', fontSize: 13 }}>{t('manualAdd.gallery')}</Text>
                    </View>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.statusChip, { width: '100%', backgroundColor: colors.inputBg, borderColor: colors.border, minHeight: 44, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 12 }]}
                    onPress={() => handlePickCover(true)}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
                      <Text style={{ fontSize: 16, lineHeight: 20 }}>📷</Text>
                      <Text style={{ color: colors.text, fontWeight: '600', fontSize: 13 }}>{t('manualAdd.takePhoto')}</Text>
                    </View>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.statusChip, { width: '100%', backgroundColor: showUrlInput ? colors.primary : colors.inputBg, borderColor: showUrlInput ? colors.primary : colors.border, minHeight: 44, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 12 }]}
                    onPress={() => setShowUrlInput(!showUrlInput)}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
                      <Text style={{ fontSize: 16, lineHeight: 20 }}>🔗</Text>
                      <Text style={{ color: showUrlInput ? '#FFF' : colors.text, fontWeight: '600', fontSize: 13 }}>{t('manualAdd.addByUrl')}</Text>
                    </View>
                  </TouchableOpacity>
                </View>

                {showUrlInput && (
                  <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
                    <TextInput
                      style={[styles.input, { flex: 1, backgroundColor: colors.inputBg, color: colors.text, borderColor: colors.border }]}
                      value={imageUrlInput}
                      onChangeText={setImageUrlInput}
                      placeholder={t('screens.ManualAdd.placeholderUrl')}
                      placeholderTextColor={colors.textSecondary}
                      autoCapitalize="none"
                      keyboardType="url"
                    />
                    <TouchableOpacity
                      style={[styles.statusChip, { backgroundColor: colors.primary, borderColor: colors.primary, height: 48, paddingHorizontal: 14, justifyContent: 'center', alignItems: 'center' }]}
                      onPress={handleUrlVerify}
                      disabled={isVerifyingImage || !imageUrlInput.trim()}
                    >
                      {isVerifyingImage ? (
                        <ActivityIndicator color="#FFF" size="small" />
                      ) : (
                        <Text style={{ color: '#FFF', fontWeight: '700', fontSize: 13 }}>{t('screens.ManualAdd.verify')}</Text>
                      )}
                    </TouchableOpacity>
                  </View>
                )}
              </View>
            )}

            <Text style={[styles.label, { color: colors.textSecondary }]}>{t('bookDetail.rating')}</Text>
            <StarRating rating={rating} onRatingChange={setRating} size={28} showText testIDPrefix="manual-rating" />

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

            <Text style={[styles.label, { color: colors.textSecondary }]}>{t('readingProgress.totalPages')}</Text>
            <TextInput
              style={[styles.input, { backgroundColor: colors.inputBg, color: colors.text, borderColor: colors.border }]}
              value={totalPages}
              onChangeText={(val) => setTotalPages(val.replace(/[^0-9]/g, ''))}
              placeholder={t('screens.ManualAdd.placeholderPages')}
              placeholderTextColor={colors.textSecondary}
              keyboardType="number-pad"
            />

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

            {originType === 'PURCHASED' ? (
              <View style={{ flexDirection: 'row', gap: 12 }}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.label, { color: colors.textSecondary }]}>{t('manualAdd.storeLocation')}</Text>
                  <TextInput
                    style={[styles.input, { backgroundColor: colors.inputBg, color: colors.text, borderColor: colors.border }]}
                    placeholder={t('screens.ManualAdd.placeholderStore')}
                    placeholderTextColor={colors.textSecondary}
                    value={purchaseLocation}
                    onChangeText={setPurchaseLocation}
                  />
                </View>
                <View style={{ width: 100 }}>
                  <Text style={[styles.label, { color: colors.textSecondary }]}>{t('manualAdd.price')}</Text>
                  <TextInput
                    style={[styles.input, { backgroundColor: colors.inputBg, color: colors.text, borderColor: colors.border }]}
                    placeholder={t('screens.ManualAdd.placeholderPrice')}
                    placeholderTextColor={colors.textSecondary}
                    keyboardType="numeric"
                    value={purchasePrice}
                    onChangeText={setPurchasePrice}
                  />
                </View>
              </View>
            ) : originType === 'GIFT' ? (
              <View>
                <Text style={[styles.label, { color: colors.textSecondary }]}>{t('manualAdd.giftedBy')}</Text>
                <TextInput
                  style={[styles.input, { backgroundColor: colors.inputBg, color: colors.text, borderColor: colors.border }]}
                  placeholder={t('screens.ManualAdd.placeholderGift')}
                  placeholderTextColor={colors.textSecondary}
                  value={giftedByName}
                  onChangeText={setGiftedByName}
                />
              </View>
            ) : null}

            <Text style={[styles.label, { color: colors.textSecondary }]}>{t('bookDetail.physicalLocation')}</Text>
            <TouchableOpacity
              style={[styles.input, { backgroundColor: colors.inputBg, borderColor: colors.border, justifyContent: 'center' }]}
              onPress={() => setLocationModalVisible(true)}
            >
              <Text style={{ color: locationId ? colors.primary : colors.textSecondary, fontWeight: locationId ? '700' : '400' }}>
                {(() => {
                  if (!locationId) return `📍 ${t('bookDetail.editLocation')}`;
                  const path: string[] = [];
                  let cur: LocationReadModel | undefined = locationsList.find((l) => l.id === locationId);
                  while (cur) {
                    path.unshift(cur.name);
                    cur = cur.parentId ? locationsList.find((l) => l.id === cur!.parentId) : undefined;
                  }
                  return `📍 ${path.join(' ➔ ')}`;
                })()}
              </Text>
            </TouchableOpacity>

            <Text style={[styles.label, { color: colors.textSecondary }]}>{t('bookDetail.notes')}</Text>
            <TextInput
              style={[styles.input, { backgroundColor: colors.inputBg, color: colors.text, borderColor: colors.border, minHeight: 80 }]}
              value={notes}
              onChangeText={setNotes}
              placeholder={t('manualAdd.notesPlaceholder')}
              placeholderTextColor={colors.textSecondary}
              multiline={true}
            />
            
            <Text style={[styles.label, { color: colors.textSecondary }]}>{t('manualAdd.isbn')}</Text>
            <TextInput
              style={[styles.input, { backgroundColor: colors.inputBg, color: colors.text, borderColor: colors.border }]}
              value={isbn}
              onChangeText={(val) => setIsbn(val.replace(/[^0-9]/g, ''))}
              placeholder={t('manualAdd.isbnPlaceholder')}
              placeholderTextColor={colors.textSecondary}
              keyboardType="number-pad"
            />
          </View>

        </ScrollView>
        
        <LocationManagerModal
          visible={locationModalVisible}
          selectedLocationId={locationId}
          onClose={() => setLocationModalVisible(false)}
          onSelectLocation={(id) => {
            setLocationId(id);
            setLocationModalVisible(false);
          }}
        />

        <OCRScannerModal
          visible={ocrModalVisible}
          onClose={() => setOcrModalVisible(false)}
          onTextExtracted={async (text) => {
            const lines = text.split('\n').map(l => l.trim()).filter(l => l.length > 2);
            if (lines.length > 0) {
              const query = lines.slice(0, 3).join(' '); // Use first few lines as query
              setIsExtractingDetails(true);
              const bookData = await fetchBookByQuery(query);
              setIsExtractingDetails(false);
              
              if (bookData) {
                setTitle(bookData.title);
                if (bookData.authors.length > 0) {
                  const allAuthors = await getAuthors(db);
                  const resolvedAuthors = [];
                  for (const aName of bookData.authors) {
                    const existing = allAuthors.find(a => a.name.toLowerCase() === aName.toLowerCase());
                    if (existing) {
                      resolvedAuthors.push({ id: existing.id, name: existing.name });
                    } else {
                      const newId = uuidv4();
                      await saveAuthorEvent(db, newId, 'AuthorRegistered', { name: aName });
                      resolvedAuthors.push({ id: newId, name: aName });
                    }
                  }
                  setSelectedAuthors(resolvedAuthors);
                }
                if (bookData.isbn) setIsbn(bookData.isbn);
                if (bookData.coverUrl) setCoverUrl(bookData.coverUrl);
              } else {
                setTitle(lines[0]);
                if (lines.length > 1) {
                  const aName = lines[1];
                  const allAuthors = await getAuthors(db);
                  const existing = allAuthors.find(a => a.name.toLowerCase() === aName.toLowerCase());
                  if (existing) {
                    setSelectedAuthors([{ id: existing.id, name: existing.name }]);
                  } else {
                    const newId = uuidv4();
                    await saveAuthorEvent(db, newId, 'AuthorRegistered', { name: aName });
                    setSelectedAuthors([{ id: newId, name: aName }]);
                  }
                }
              }
            }
          }}
        />
        
        <View style={[styles.footer, { backgroundColor: colors.background, borderTopColor: colors.border }]}>
          <TouchableOpacity 
            style={[styles.saveButton, { backgroundColor: colors.primary }, !title.trim() && styles.saveButtonDisabled]} 
            activeOpacity={0.8}
            onPress={handleSave}
            disabled={!title.trim()}
          >
            <Text style={[styles.saveButtonText, { color: '#FFFFFF' }]}>{t('manualAdd.saveBook')}</Text>
          </TouchableOpacity>
        </View>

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
    </SafeAreaView>
  );

}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#090d16',
  },
  scrollContent: {
    padding: 24,
    flexGrow: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 24,
  },
  backButton: {
    marginRight: 16,
    padding: 8,
  },
  backButtonText: {
    color: '#0ea5e9',
    fontSize: 16,
    fontWeight: '600',
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#f8fafc',
  },
  instruction: {
    fontSize: 15,
    color: '#94a3b8',
    marginBottom: 32,
    lineHeight: 22,
  },
  form: {
    gap: 16,
  },
  label: {
    color: '#cbd5e1',
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 8,
  },
  required: {
    color: '#ef4444',
  },
  input: {
    backgroundColor: '#111827',
    borderWidth: 1,
    borderColor: '#1f2937',
    borderRadius: 12,
    padding: 16,
    color: '#f8fafc',
    fontSize: 16,
  },
  inputFocused: {
    borderColor: '#0ea5e9',
    backgroundColor: '#0f172a',
  },
  footer: {
    padding: 24,
    borderTopWidth: 1,
    borderTopColor: '#1f2937',
    backgroundColor: '#090d16',
  },
  saveButton: {
    backgroundColor: '#0ea5e9',
    paddingVertical: 16,
    borderRadius: 14,
    alignItems: 'center',
  },
  saveButtonDisabled: {
    backgroundColor: '#0284c7',
    opacity: 0.5,
  },
  saveButtonText: {
    color: '#090d16',
    fontSize: 16,
    fontWeight: '800',
  },
  statusChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 6,
    marginBottom: 16,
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
