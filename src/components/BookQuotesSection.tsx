import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, TextInput, FlatList, Alert } from 'react-native';
import { useDatabase } from '../db/DatabaseContext';
import { getQuotesForBook, addQuoteToBook, deleteQuoteFromBook } from '../db/repository';
import { BookQuoteReadModel } from '../domain/types';
import { useTheme } from '../theme/ThemeContext';
import { useTranslation } from 'react-i18next';
import { pickCoverImage } from '../services/coverCache';
import { Image } from 'react-native';
import OCRScannerModal from './OCRScannerModal';

interface Props {
  bookId: string;
}

export default function BookQuotesSection({ bookId }: Props) {
  const db = useDatabase();
  const { colors } = useTheme();
  const { t } = useTranslation();
  const [quotes, setQuotes] = useState<BookQuoteReadModel[]>([]);
  const [newQuote, setNewQuote] = useState('');
  const [pageNumber, setPageNumber] = useState('');
  const [lineNumber, setLineNumber] = useState('');
  const [notes, setNotes] = useState('');
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [isAdding, setIsAdding] = useState(false);
  const [ocrModalVisible, setOcrModalVisible] = useState(false);

  useEffect(() => {
    loadQuotes();
  }, [bookId]);

  const loadQuotes = async () => {
    try {
      const list = await getQuotesForBook(db, bookId);
      setQuotes(list);
    } catch (e) {
      console.error('Failed to load quotes', e);
    }
  };

  const handleAddQuote = async () => {
    if (!newQuote.trim()) {
      Alert.alert(t('alerts.validationError'), t('alerts.quoteEmpty'));
      return;
    }
    const page = pageNumber.trim() ? parseInt(pageNumber.trim(), 10) : undefined;
    const line = lineNumber.trim() ? parseInt(lineNumber.trim(), 10) : undefined;
    try {
      await addQuoteToBook(db, bookId, newQuote.trim(), page, line, notes.trim() || undefined, photoUrl || undefined);
      setNewQuote('');
      setPageNumber('');
      setLineNumber('');
      setNotes('');
      setPhotoUrl(null);
      setIsAdding(false);
      await loadQuotes();
    } catch (e) {
      Alert.alert(t('common.error'), t('bookDetail.addQuote'));
    }
  };

  const handlePickImage = async () => {
    const url = await pickCoverImage();
    if (url) {
      setPhotoUrl(url);
    }
  };

  const handleDeleteQuote = async (quoteId: string) => {
    Alert.alert(t('alerts.deleteQuoteTitle'), t('alerts.deleteQuoteMsg'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.delete'),
        style: 'destructive',
        onPress: async () => {
          await deleteQuoteFromBook(db, bookId, quoteId);
          await loadQuotes();
        },
      },
    ]);
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>{t('bookDetail.quotes')} ({quotes.length})</Text>
        {!isAdding ? (
          <TouchableOpacity onPress={() => setIsAdding(true)}>
            <Text style={[styles.addBtnText, { color: colors.primary }]}>{t('bookDetail.addQuote')}</Text>
          </TouchableOpacity>
        ) : null}
      </View>

      {isAdding ? (
        <View style={[styles.addBox, { backgroundColor: colors.inputBg, borderColor: colors.border }]}>
          <TextInput
            style={[styles.input, { color: colors.text }]}
            placeholder={t('manualAdd.notesPlaceholder')}
            placeholderTextColor={colors.textSecondary}
            multiline
            value={newQuote}
            onChangeText={setNewQuote}
          />
          <TextInput
            style={[styles.input, { color: colors.text, minHeight: 40, marginTop: 8 }]}
            placeholder={t('components.BookQuotesSection.placeholderNotes')}
            placeholderTextColor={colors.textSecondary}
            multiline
            value={notes}
            onChangeText={setNotes}
          />
          {photoUrl ? (
             <View style={{ position: 'relative', marginTop: 12 }}>
                <Image source={{ uri: photoUrl }} style={{ width: '100%', height: 150, borderRadius: 8 }} resizeMode="cover" />
                <TouchableOpacity style={{ position: 'absolute', top: 8, right: 8, backgroundColor: 'rgba(0,0,0,0.5)', padding: 6, borderRadius: 12 }} onPress={() => setPhotoUrl(null)}>
                  <Text style={{ color: '#FFF', fontSize: 12 }}>✕</Text>
                </TouchableOpacity>
             </View>
          ) : null}
          <View style={styles.addFooter}>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <TextInput
                style={[styles.pageInput, { backgroundColor: colors.card, color: colors.text, borderColor: colors.border }]}
                placeholder={t('bookDetail.page')}
                placeholderTextColor={colors.textSecondary}
                keyboardType="number-pad"
                value={pageNumber}
                onChangeText={(val) => setPageNumber(val.replace(/[^0-9]/g, ''))}
              />
              <TextInput
                style={[styles.pageInput, { backgroundColor: colors.card, color: colors.text, borderColor: colors.border }]}
                placeholder={t('components.BookQuotesSection.placeholderLine')}
                placeholderTextColor={colors.textSecondary}
                keyboardType="number-pad"
                value={lineNumber}
                onChangeText={(val) => setLineNumber(val.replace(/[^0-9]/g, ''))}
              />

            </View>
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 8, flexWrap: 'wrap', justifyContent: 'space-between' }}>
              <TouchableOpacity style={[styles.smallBtn, { backgroundColor: colors.primaryLight, width: '48%' }]} onPress={() => setOcrModalVisible(true)}>
                <Text style={{ color: colors.primary, textAlign: 'center' }}>{t('components.BookQuotesSection.scanText')}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.smallBtn, { backgroundColor: colors.primaryLight, width: '48%' }]} onPress={handlePickImage}>
                <Text style={{ color: colors.primary, textAlign: 'center' }}>{t('components.BookQuotesSection.photo')}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.smallBtn, { width: '48%' }]} onPress={() => setIsAdding(false)}>
                <Text style={{ color: colors.textSecondary, textAlign: 'center' }}>{t('common.cancel')}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.smallBtn, { backgroundColor: colors.primary, width: '48%' }]} onPress={handleAddQuote}>
                <Text style={{ color: '#FFF', fontWeight: '600', textAlign: 'center' }}>{t('common.save')}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      ) : null}

      {quotes.length === 0 && !isAdding ? (
        <Text style={[styles.emptyText, { color: colors.textSecondary }]}>{t('components.BookQuotesSection.noQuotesYet')}</Text>
      ) : (
        quotes.map((item) => (
          <View key={item.id} style={[styles.quoteCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.quoteText, { color: colors.text }]}>"{item.quote}"</Text>
            {item.notes ? (
              <Text style={{ color: colors.textSecondary, marginTop: 8, fontStyle: 'italic', fontSize: 14 }}>{item.notes}</Text>
            ) : null}
            {item.photoUrl ? (
              <Image source={{ uri: item.photoUrl }} style={{ width: '100%', height: 180, borderRadius: 8, marginTop: 12 }} resizeMode="cover" />
            ) : null}
            <View style={styles.quoteFooter}>
              {item.pageNumber || item.lineNumber ? (
                <Text style={[styles.pageTag, { color: colors.primary }]}>
                  {item.pageNumber ? `Page ${item.pageNumber}` : ''}
                  {item.pageNumber && item.lineNumber ? `, ` : ''}
                  {item.lineNumber ? `Line ${item.lineNumber}` : ''}
                </Text>
              ) : (
                <View />
              )}
              <TouchableOpacity onPress={() => handleDeleteQuote(item.id)}>
                <Text style={{ color: colors.danger, fontSize: 12 }}>{t('common.delete')}</Text>
              </TouchableOpacity>
            </View>
          </View>
        ))
      )}

      <OCRScannerModal
        visible={ocrModalVisible}
        onClose={() => setOcrModalVisible(false)}
        onTextExtracted={(text) => {
          setNewQuote((prev) => (prev ? prev + '\n' + text : text));
        }}
      />
    </View>
  );

}

const styles = StyleSheet.create({
  container: {
    marginTop: 20,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  addBtnText: {
    fontSize: 14,
    fontWeight: '600',
  },
  addBox: {
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    marginBottom: 14,
  },
  input: {
    minHeight: 60,
    textAlignVertical: 'top',
    fontSize: 14,
  },
  addFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 10,
  },
  pageInput: {
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
    width: 80,
    fontSize: 13,
    textAlign: 'center',
  },
  smallBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 6,
  },
  emptyText: {
    fontSize: 13,
    fontStyle: 'italic',
  },
  quoteCard: {
    padding: 14,
    borderRadius: 10,
    borderWidth: 1,
    marginBottom: 10,
  },
  quoteText: {
    fontSize: 14,
    fontStyle: 'italic',
    lineHeight: 20,
  },
  quoteFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 10,
  },
  pageTag: {
    fontSize: 12,
    fontWeight: '600',
  },
});
