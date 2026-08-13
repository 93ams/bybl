import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, Dimensions, ActivityIndicator } from 'react-native';
import { BarChart, LineChart } from 'react-native-chart-kit';
import { useFocusEffect } from '@react-navigation/native';
import { useDatabase } from '../db/DatabaseContext';
import { useTheme } from '../theme/ThemeContext';
import { useTranslation } from 'react-i18next';

export default function StatisticsScreen() {
  const { colors, isDark } = useTheme();
  const { t } = useTranslation();
  const db = useDatabase();
  
  const [loading, setLoading] = useState(true);
  const [totalBooks, setTotalBooks] = useState(0);
  const [readBooks, setReadBooks] = useState(0);
  
  const [pagesPerDayData, setPagesPerDayData] = useState<{ labels: string[], data: number[] }>({ labels: [], data: [] });
  const [booksPerMonthData, setBooksPerMonthData] = useState<{ labels: string[], data: number[] }>({ labels: [], data: [] });

  const screenWidth = Dimensions.get('window').width;

  const fetchStats = useCallback(async () => {
    try {
      setLoading(true);
      
      // Totals
      const booksResult = await db.getAllAsync<{ currentStatus: string, readingStatus: string }>('SELECT currentStatus, readingStatus FROM books_view');
      const validBooks = booksResult.filter(b => b.currentStatus !== 'DELETED');
      setTotalBooks(validBooks.length);
      setReadBooks(validBooks.filter(b => b.readingStatus === 'READ').length);
      
      // Pages Per Day (Last 7 Days)
      const sessions = await db.getAllAsync<{ startTime: string, pagesRead: number | null }>('SELECT startTime, pagesRead FROM reading_sessions_view WHERE pagesRead IS NOT NULL AND pagesRead > 0');
      
      const last7Days = Array.from({ length: 7 }).map((_, i) => {
        const d = new Date();
        d.setDate(d.getDate() - (6 - i));
        return d.toISOString().split('T')[0];
      });
      
      const pagesMap: Record<string, number> = {};
      last7Days.forEach(day => pagesMap[day] = 0);
      
      sessions.forEach(s => {
        const day = s.startTime.split('T')[0];
        if (pagesMap[day] !== undefined) {
          pagesMap[day] += (s.pagesRead || 0);
        }
      });
      
      setPagesPerDayData({
        labels: last7Days.map(d => d.slice(5)), // MM-DD
        data: last7Days.map(d => pagesMap[d])
      });
      
      // Books Finished Per Month (Current Year)
      const currentYear = new Date().getFullYear().toString();
      const finishedBooks = await db.getAllAsync<{ finishedReadingDate: string }>('SELECT finishedReadingDate FROM books_view WHERE readingStatus = "READ" AND finishedReadingDate LIKE ?', [`${currentYear}-%`]);
      
      const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      const booksMonthMap: Record<string, number> = {};
      months.forEach(m => booksMonthMap[m] = 0);
      
      finishedBooks.forEach(b => {
        if (b.finishedReadingDate) {
          const monthIndex = parseInt(b.finishedReadingDate.split('-')[1], 10) - 1;
          if (monthIndex >= 0 && monthIndex < 12) {
            booksMonthMap[months[monthIndex]]++;
          }
        }
      });
      
      setBooksPerMonthData({
        labels: months,
        data: months.map(m => booksMonthMap[m])
      });
      
    } catch (e) {
      console.error('Stats error:', e);
    } finally {
      setLoading(false);
    }
  }, [db]);

  useFocusEffect(
    useCallback(() => {
      fetchStats();
    }, [fetchStats])
  );

  const chartConfig = {
    backgroundGradientFrom: colors.card,
    backgroundGradientTo: colors.card,
    color: (opacity = 1) => colors.primary,
    labelColor: (opacity = 1) => colors.textSecondary,
    strokeWidth: 2,
    barPercentage: 0.5,
    useShadowColorFromDataset: false,
    decimalPlaces: 0,
  };

  if (loading) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  return (
    <ScrollView style={[styles.container, { backgroundColor: colors.background }]} contentContainerStyle={styles.content}>
      <View style={styles.statsRow}>
        <View style={[styles.statBox, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[styles.statValue, { color: colors.primary }]}>{totalBooks}</Text>
          <Text style={[styles.statLabel, { color: colors.textSecondary }]}>{t('screens.Statistics.totalBooks')}</Text>
        </View>
        <View style={[styles.statBox, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[styles.statValue, { color: colors.primary }]}>{readBooks}</Text>
          <Text style={[styles.statLabel, { color: colors.textSecondary }]}>{t('screens.Statistics.finished')}</Text>
        </View>
      </View>

      <Text style={[styles.sectionTitle, { color: colors.text }]}>{t('screens.Statistics.pagesRead7d')}</Text>
      <View style={[styles.chartContainer, { backgroundColor: colors.card, borderColor: colors.border }]}>
        {pagesPerDayData.data.length > 0 && Math.max(...pagesPerDayData.data) > 0 ? (
          <LineChart
            data={{
              labels: pagesPerDayData.labels,
              datasets: [{ data: pagesPerDayData.data }]
            }}
            width={screenWidth - 48}
            height={220}
            chartConfig={chartConfig}
            bezier
            style={{ borderRadius: 12, marginVertical: 8 }}
          />
        ) : (
          <View style={styles.emptyChart}>
            <Text style={{ color: colors.textSecondary }}>{t('screens.Statistics.noData7d')}</Text>
          </View>
        )}
      </View>

      <Text style={[styles.sectionTitle, { color: colors.text }]}>Books Finished ({new Date().getFullYear()})</Text>
      <View style={[styles.chartContainer, { backgroundColor: colors.card, borderColor: colors.border }]}>
        {booksPerMonthData.data.length > 0 && Math.max(...booksPerMonthData.data) > 0 ? (
          <BarChart
            data={{
              labels: booksPerMonthData.labels,
              datasets: [{ data: booksPerMonthData.data }]
            }}
            width={screenWidth - 48}
            height={220}
            yAxisLabel=""
            yAxisSuffix=""
            chartConfig={chartConfig}
            style={{ borderRadius: 12, marginVertical: 8 }}
            showValuesOnTopOfBars
          />
        ) : (
          <View style={styles.emptyChart}>
            <Text style={{ color: colors.textSecondary }}>{t('screens.Statistics.noBooksThisYear')}</Text>
          </View>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  container: {
    flex: 1,
  },
  content: {
    padding: 16,
    paddingBottom: 40,
  },
  statsRow: {
    flexDirection: 'row',
    gap: 16,
    marginBottom: 24,
  },
  statBox: {
    flex: 1,
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
  },
  statValue: {
    fontSize: 28,
    fontWeight: '800',
    marginBottom: 4,
  },
  statLabel: {
    fontSize: 14,
    fontWeight: '600',
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 12,
  },
  chartContainer: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 8,
    alignItems: 'center',
    marginBottom: 24,
  },
  emptyChart: {
    height: 180,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
