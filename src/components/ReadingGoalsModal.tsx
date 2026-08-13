import React, { useState, useEffect } from 'react';
import { Modal, View, Text, StyleSheet, TouchableOpacity, TextInput, ScrollView } from 'react-native';
import SafeStorage from '../utils/safeStorage';
import { useTranslation } from 'react-i18next';
import { useDatabase } from '../db/DatabaseContext';
import { BookReadModel } from '../domain/types';
import { useTheme } from '../theme/ThemeContext';

export const READING_GOAL_KEY = '@bukz_reading_goal';
export const READING_GOAL_PERIOD_KEY = '@bukz_reading_goal_period';

export type GoalPeriod = 'ANNUAL' | 'MONTHLY';

interface Props {
  visible: boolean;
  onClose: () => void;
}

export default function ReadingGoalsModal({ visible, onClose }: Props) {
  const db = useDatabase();
  const { colors } = useTheme();
  const { t } = useTranslation();
  const [goalCount, setGoalCount] = useState('24');
  const [period, setPeriod] = useState<GoalPeriod>('ANNUAL');
  const [booksReadCount, setBooksReadCount] = useState(0);

  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonthStr = `${currentYear}-${String(now.getMonth() + 1).padStart(2, '0')}`;

  useEffect(() => {
    if (visible) {
      loadStats(period);
      loadGoal();
    }
  }, [visible, period]);

  const loadGoal = async () => {
    try {
      const savedGoal = await SafeStorage.getItem(READING_GOAL_KEY);
      const savedPeriod = await SafeStorage.getItem(READING_GOAL_PERIOD_KEY);
      if (savedGoal !== null && savedGoal !== '') {
        setGoalCount(savedGoal);
      }
      if (savedPeriod && (savedPeriod === 'ANNUAL' || savedPeriod === 'MONTHLY')) {
        setPeriod(savedPeriod as GoalPeriod);
      }
    } catch (e) {
      console.error('Failed to load reading goal', e);
    }
  };

  const handleGoalChange = (val: string) => {
    const cleanVal = val.replace(/[^0-9]/g, '');
    setGoalCount(cleanVal);
    SafeStorage.setItem(READING_GOAL_KEY, cleanVal).catch((e) => {
      console.error('Failed to save reading goal', e);
    });
  };

  const handlePeriodChange = (newPeriod: GoalPeriod) => {
    setPeriod(newPeriod);
    SafeStorage.setItem(READING_GOAL_PERIOD_KEY, newPeriod).catch((e) => {
      console.error('Failed to save reading goal period', e);
    });
  };

  const loadStats = async (activePeriod: GoalPeriod) => {
    try {
      const rows = await db.getAllAsync<BookReadModel>(
        `SELECT * FROM books_view WHERE readingStatus = 'READ'`
      );
      const matchingBooks = rows.filter((b) => {
        if (!b.finishedReadingDate) return true;
        if (activePeriod === 'MONTHLY') {
          return b.finishedReadingDate.startsWith(currentMonthStr);
        }
        return b.finishedReadingDate.startsWith(currentYear.toString());
      });
      setBooksReadCount(matchingBooks.length);
    } catch (e) {
      console.error('Failed to load reading goal stats', e);
    }
  };

  const targetGoal = parseInt(goalCount, 10) || 1;
  const progressPercent = Math.min(100, Math.round((booksReadCount / targetGoal) * 100));

  // Pace indicator calculation
  let dayOfPeriod = 1;
  let totalDaysInPeriod = 365;

  if (period === 'ANNUAL') {
    const startOfYear = new Date(currentYear, 0, 1);
    dayOfPeriod = Math.floor((now.getTime() - startOfYear.getTime()) / (1000 * 60 * 60 * 24)) + 1;
    const isLeap = (currentYear % 4 === 0 && currentYear % 100 !== 0) || currentYear % 400 === 0;
    totalDaysInPeriod = isLeap ? 366 : 365;
  } else {
    dayOfPeriod = now.getDate();
    totalDaysInPeriod = new Date(currentYear, now.getMonth() + 1, 0).getDate();
  }

  const expectedCount = Math.round((targetGoal / totalDaysInPeriod) * dayOfPeriod);
  const paceDiff = booksReadCount - expectedCount;

  let pacePillText = '🎯 On track';
  let pacePillBg = colors.primaryLight;
  let pacePillColor = colors.primary;

  if (paceDiff > 0) {
    pacePillText = `🚀 Ahead of pace (+${paceDiff})`;
    pacePillBg = '#DCFCE7';
    pacePillColor = '#16A34A';
  } else if (paceDiff < 0) {
    pacePillText = `🐢 Behind schedule (${paceDiff})`;
    pacePillBg = '#FEF2F2';
    pacePillColor = '#DC2626';
  }

  const milestones = [
    { label: '🌱 First Step', desc: 'Read 1 book', achieved: booksReadCount >= 1 },
    { label: '🚀 Quarter Mark', desc: '25% of goal', achieved: progressPercent >= 25 },
    { label: '⭐️ Halfway Badge', desc: '50% of goal', achieved: progressPercent >= 50 },
    { label: '🏆 Goal Achieved', desc: '100% completed', achieved: progressPercent >= 100 },
  ];

  return (
    <Modal visible={visible} animationType="slide" transparent>
      <View style={styles.overlay}>
        <View style={[styles.container, { backgroundColor: colors.card }]}>
          <ScrollView showsVerticalScrollIndicator={false}>
            <Text style={[styles.title, { color: colors.text }]}>
              🏆 {period === 'ANNUAL' ? currentYear : now.toLocaleString('default', { month: 'long' })} {t('readingGoals.title')}
            </Text>

            {/* Period Selector Toggle */}
            <View style={styles.periodRow}>
              {(['ANNUAL', 'MONTHLY'] as GoalPeriod[]).map((p) => (
                <TouchableOpacity
                  key={p}
                  style={[
                    styles.periodTab,
                    { backgroundColor: period === p ? colors.primary : colors.inputBg },
                  ]}
                  onPress={() => handlePeriodChange(p)}
                >
                  <Text style={{ color: period === p ? '#FFF' : colors.text, fontWeight: '700', fontSize: 13 }}>
                    {p === 'ANNUAL' ? '📅 Annual Target' : '📆 Monthly Target'}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            {/* Goal Progress Ring / Bar */}
            <View style={[styles.progressBox, { backgroundColor: colors.inputBg }]}>
              <Text style={[styles.progressCount, { color: colors.primary }]}>
                {booksReadCount} / {targetGoal}
              </Text>
              <Text style={[styles.progressSub, { color: colors.textSecondary }]}>{t('readingGoals.booksGoal')}</Text>

              <View style={[styles.barBg, { backgroundColor: colors.card }]}>
                <View style={[styles.barFill, { width: `${progressPercent}%`, backgroundColor: colors.primary }]} />
              </View>

              <Text style={[styles.percentText, { color: colors.success }]}>{progressPercent}% {t('readingGoals.progress')}</Text>

              {/* Target Pace Badge */}
              <View style={[styles.pacePill, { backgroundColor: pacePillBg }]}>
                <Text style={{ color: pacePillColor, fontWeight: '800', fontSize: 12 }}>{pacePillText}</Text>
              </View>
            </View>

            {/* Milestone Challenge Badges */}
            <Text style={[styles.label, { color: colors.textSecondary }]}>{t('components.ReadingGoalsModal.milestoneChallenges')}</Text>
            <View style={styles.milestoneGrid}>
              {milestones.map((m, idx) => (
                <View
                  key={idx}
                  style={[
                    styles.milestoneCard,
                    { backgroundColor: m.achieved ? colors.primaryLight : colors.inputBg, borderColor: colors.border },
                  ]}
                >
                  <Text style={[styles.milestoneTitle, { color: m.achieved ? colors.primary : colors.textSecondary }]}>
                    {m.label} {m.achieved ? '✅' : '🔒'}
                  </Text>
                  <Text style={[styles.milestoneDesc, { color: colors.textSecondary }]}>{m.desc}</Text>
                </View>
              ))}
            </View>

            {/* Goal Input */}
            <Text style={[styles.label, { color: colors.textSecondary, marginTop: 12 }]}>
              {period === 'ANNUAL' ? t('readingGoals.setAnnualGoal') : 'Set Monthly Goal'}
            </Text>
            <TextInput
              style={[styles.input, { backgroundColor: colors.inputBg, color: colors.text, borderColor: colors.border }]}
              keyboardType="number-pad"
              value={goalCount}
              onChangeText={handleGoalChange}
              placeholder={t('components.ReadingGoalsModal.placeholderTarget')}
              placeholderTextColor={colors.textSecondary}
            />

            <TouchableOpacity style={[styles.closeBtn, { backgroundColor: colors.primary }]} onPress={onClose}>
              <Text style={{ color: '#FFF', fontWeight: '700', textAlign: 'center' }}>{t('common.close')}</Text>
            </TouchableOpacity>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    padding: 20,
  },
  container: {
    borderRadius: 16,
    padding: 20,
    maxHeight: '90%',
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 12,
  },
  periodRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 14,
  },
  periodTab: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 8,
    alignItems: 'center',
  },
  progressBox: {
    padding: 20,
    borderRadius: 12,
    alignItems: 'center',
    marginBottom: 16,
  },
  progressCount: {
    fontSize: 32,
    fontWeight: '900',
  },
  progressSub: {
    fontSize: 13,
    marginTop: 4,
    marginBottom: 12,
  },
  barBg: {
    width: '100%',
    height: 12,
    borderRadius: 6,
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    borderRadius: 6,
  },
  percentText: {
    fontSize: 14,
    fontWeight: '700',
    marginTop: 10,
  },
  pacePill: {
    marginTop: 12,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 12,
  },
  milestoneGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 8,
  },
  milestoneCard: {
    width: '48%',
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
  },
  milestoneTitle: {
    fontSize: 13,
    fontWeight: '700',
  },
  milestoneDesc: {
    fontSize: 11,
    marginTop: 2,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 6,
  },
  input: {
    borderWidth: 1,
    borderRadius: 8,
    padding: 10,
    fontSize: 16,
    textAlign: 'center',
    marginBottom: 16,
  },
  closeBtn: {
    paddingVertical: 12,
    borderRadius: 8,
  },
});
