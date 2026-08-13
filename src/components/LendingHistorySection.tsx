import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { useDatabase } from '../db/DatabaseContext';
import { getLendingHistoryForBook, LendingHistoryItem } from '../db/repository';
import { useTheme } from '../theme/ThemeContext';
import { useTranslation } from 'react-i18next';

interface Props {
  bookId: string;
}

export default function LendingHistorySection({ bookId }: Props) {
  const db = useDatabase();
  const { colors } = useTheme();
  const { t } = useTranslation();
  const [history, setHistory] = useState<LendingHistoryItem[]>([]);
  const [isCollapsed, setIsCollapsed] = useState(true);

  useEffect(() => {
    loadHistory();
  }, [bookId]);

  const loadHistory = async () => {
    try {
      const items = await getLendingHistoryForBook(db, bookId);
      setHistory(items);
    } catch (e) {
      console.error('Failed to load lending history', e);
    }
  };

  if (history.length === 0) {
    return null;
  }

  return (
    <View style={styles.container}>
      <TouchableOpacity
        style={styles.headerRow}
        onPress={() => setIsCollapsed(!isCollapsed)}
        activeOpacity={0.7}
      >
        <Text style={[styles.sectionLabel, { color: colors.textSecondary }]}>
          📜 {t('contacts.borrowerHistory')} ({history.length})
        </Text>
        <Text style={{ color: colors.primary, fontSize: 13, fontWeight: '600' }}>
          {isCollapsed ? 'Show ▼' : 'Hide ▲'}
        </Text>
      </TouchableOpacity>

      {!isCollapsed ? (
        <View style={[styles.timelineBox, { backgroundColor: colors.card, borderColor: colors.border }]}>
          {history.map((item, index) => {
            const isLent = item.eventType === 'BookLent';
            const isReturned = item.eventType === 'BookReturned';
            return (
              <View
                key={item.id}
                style={[
                  styles.timelineItem,
                  index < history.length - 1 && { borderBottomWidth: 1, borderBottomColor: colors.border },
                ]}
              >
                <View style={styles.badgeRow}>
                  <Text style={{ fontSize: 13, fontWeight: '700', color: isLent ? colors.warning : colors.success }}>
                    {isLent ? `👤 ${t('home.filterLent')}` : isReturned ? `✅ ${t('bookDetail.available')}` : '🔄 Reversed'}
                  </Text>
                  <Text style={[styles.dateText, { color: colors.textSecondary }]}>
                    {new Date(item.createdAt).toLocaleDateString()}
                  </Text>
                </View>

                {item.borrowerName ? (
                  <Text style={[styles.detailText, { color: colors.text }]}>{t('bookDetail.borrowedBy')}: {item.borrowerName}</Text>
                ) : null}

                {item.dueDate ? (
                  <Text style={[styles.detailText, { color: colors.primary }]}>{t('bookDetail.dueDate')}: {item.dueDate}</Text>
                ) : null}

                {item.conditionNote ? (
                  <Text style={[styles.detailText, { color: colors.textSecondary, fontStyle: 'italic' }]}>
                    📝 Condition: {item.conditionNote}
                  </Text>
                ) : null}
              </View>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}


const styles = StyleSheet.create({
  container: {
    marginTop: 16,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  sectionLabel: {
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
  },

  timelineBox: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
  },
  timelineItem: {
    paddingVertical: 10,
  },
  badgeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  dateText: {
    fontSize: 11,
  },
  detailText: {
    fontSize: 13,
    marginTop: 2,
  },
});
