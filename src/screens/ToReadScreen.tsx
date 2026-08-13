import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Image } from 'react-native';
import DraggableFlatList, { RenderItemParams } from 'react-native-draggable-flatlist';
import { useFocusEffect } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../navigation/types';
import { useDatabase } from '../db/DatabaseContext';
import { BookReadModel } from '../domain/types';
import { useTheme } from '../theme/ThemeContext';
import { useTranslation } from 'react-i18next';
import { saveEvent } from '../db/repository';

type ToReadScreenNavigationProp = NativeStackNavigationProp<RootStackParamList, 'ToRead'>;

interface Props {
  navigation: ToReadScreenNavigationProp;
}

export default function ToReadScreen({ navigation }: Props) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const db = useDatabase();
  const [books, setBooks] = useState<BookReadModel[]>([]);

  const fetchToReadBooks = useCallback(async () => {
    try {
      const results = await db.getAllAsync<BookReadModel>(
        `SELECT * FROM books_view WHERE readingStatus = 'UNREAD' ORDER BY COALESCE(toReadPosition, 999999) ASC, createdAt DESC`
      );
      setBooks(results);
    } catch (e) {
      console.error(e);
    }
  }, [db]);

  useFocusEffect(
    useCallback(() => {
      fetchToReadBooks();
    }, [fetchToReadBooks])
  );

  const handleDragEnd = async ({ data }: { data: BookReadModel[] }) => {
    // Optimistically update the UI
    setBooks(data);
    
    // Process all updates in a single transaction if possible, or just fire off the events
    try {
      for (let i = 0; i < data.length; i++) {
        const book = data[i];
        if (book.toReadPosition !== i) {
          // Emit the position update event
          await saveEvent(db, book.id, 'BookToReadPositionUpdated', {
            positionIndex: i,
          });
        }
      }
      // Re-fetch to guarantee consistency, but visually it's already updated
    } catch (e) {
      console.error('Failed to save toRead positions', e);
      // Re-fetch to revert changes on error
      fetchToReadBooks();
    }
  };

  const renderItem = ({ item, drag, isActive }: RenderItemParams<BookReadModel>) => {
    return (
      <TouchableOpacity
        style={[
          styles.itemContainer,
          { backgroundColor: isActive ? colors.primaryLight : colors.card, borderColor: colors.border },
        ]}
        activeOpacity={0.8}
        onLongPress={drag}
        onPress={() => navigation.navigate('BookDetail', { aggregateId: item.id })}
      >
        <Text style={[styles.dragHandle, { color: colors.textSecondary }]}>☰</Text>
        {item.coverUrl ? (
          <Image source={{ uri: item.coverUrl }} style={styles.cover} resizeMode="cover" />
        ) : (
          <View style={[styles.coverPlaceholder, { backgroundColor: colors.inputBg }]}>
            <Text style={{ color: colors.textSecondary, fontSize: 10 }}>{t('screens.ToRead.noCover')}</Text>
          </View>
        )}
        <View style={styles.itemInfo}>
          <Text style={[styles.itemTitle, { color: colors.text }]} numberOfLines={1}>{item.title}</Text>
          <Text style={[styles.itemAuthor, { color: colors.textSecondary }]} numberOfLines={1}>by {item.authorSearch}</Text>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {books.length === 0 ? (
        <View style={styles.emptyContainer}>
          <Text style={[styles.emptyText, { color: colors.textSecondary }]}>
            You don't have any unread books yet. Add some to build your reading queue!
          </Text>
        </View>
      ) : (
        <DraggableFlatList
          data={books}
          onDragEnd={handleDragEnd}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          contentContainerStyle={{ padding: 16, paddingBottom: 100 }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32,
  },
  emptyText: {
    fontSize: 16,
    textAlign: 'center',
    lineHeight: 24,
  },
  itemContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    marginBottom: 8,
    borderRadius: 12,
    borderWidth: 1,
  },
  dragHandle: {
    fontSize: 24,
    marginRight: 12,
    fontWeight: '300',
  },
  cover: {
    width: 40,
    height: 60,
    borderRadius: 4,
    marginRight: 12,
  },
  coverPlaceholder: {
    width: 40,
    height: 60,
    borderRadius: 4,
    marginRight: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  itemInfo: {
    flex: 1,
    justifyContent: 'center',
  },
  itemTitle: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 4,
  },
  itemAuthor: {
    fontSize: 14,
  },
});
