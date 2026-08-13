import React, { useState, useEffect } from 'react';
import { Modal, View, Text, StyleSheet, TouchableOpacity, ScrollView, Platform, KeyboardAvoidingView } from 'react-native';
import { useTranslation } from 'react-i18next';
import { RatingMetricReadModel } from '../domain/types';
import StarRating from './StarRating';
import { useTheme } from '../theme/ThemeContext';
import { saveEvent } from '../db/repository';
import { useDatabase } from '../db/DatabaseContext';

interface Props {
  visible: boolean;
  bookId: string;
  ratingMetrics: RatingMetricReadModel[];
  currentRatings: { metricId: string, score: number }[];
  onClose: () => void;
  onUpdate: () => void;
}

export default function CustomRatingsModal({ visible, bookId, ratingMetrics, currentRatings, onClose, onUpdate }: Props) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const db = useDatabase();

  const [ratingsState, setRatingsState] = useState<Record<string, number>>({});

  useEffect(() => {
    if (visible) {
      const init: Record<string, number> = {};
      currentRatings.forEach(r => {
        init[r.metricId] = r.score;
      });
      setRatingsState(init);
    }
  }, [visible, currentRatings]);

  const handleRatingChange = async (metricId: string, score: number) => {
    setRatingsState(prev => ({ ...prev, [metricId]: score }));
    try {
      await saveEvent(db, bookId, 'BookCustomRatingUpdated', {
        metricId,
        score
      });
      onUpdate();
    } catch (e) {
      console.error(e);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" transparent>
      <KeyboardAvoidingView style={styles.overlay} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={[styles.container, { backgroundColor: colors.card }]}>
          <View style={styles.header}>
            <Text style={[styles.title, { color: colors.text }]}>{t('settings.ratingMetrics', 'Custom Ratings')}</Text>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Text style={{ color: colors.primary, fontSize: 16, fontWeight: 'bold' }}>{t('common.done', 'Done')}</Text>
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.content} contentContainerStyle={{ paddingBottom: 24 }}>
            {ratingMetrics.length === 0 ? (
              <Text style={{ color: colors.textSecondary, textAlign: 'center', marginTop: 20 }}>
                No custom rating metrics defined. Go to Settings to create them.
              </Text>
            ) : (
              ratingMetrics.map(metric => (
                <View key={metric.id} style={[styles.metricRow, { borderBottomColor: colors.border }]}>
                  <View style={styles.metricInfo}>
                    <Text style={[styles.metricName, { color: colors.text }]}>{metric.name}</Text>
                    {metric.groupName ? (
                      <Text style={[styles.metricGroup, { color: colors.textSecondary }]}>{metric.groupName}</Text>
                    ) : null}
                  </View>
                  <StarRating 
                    rating={ratingsState[metric.id] || 0} 
                    onRatingChange={(score) => handleRatingChange(metric.id, score)} 
                    size={24} 
                    maxStars={Math.min(metric.maxValue, 10)} // Display up to 10 stars directly
                  />
                  {metric.maxValue > 10 && (
                     <Text style={{ color: colors.textSecondary, marginLeft: 8 }}>/ {metric.maxValue}</Text>
                  )}
                </View>
              ))
            )}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  container: { borderTopLeftRadius: 24, borderTopRightRadius: 24, maxHeight: '80%' },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 20, borderBottomWidth: 1, borderBottomColor: 'rgba(150,150,150,0.2)' },
  title: { fontSize: 20, fontWeight: '700' },
  closeBtn: { padding: 4 },
  content: { paddingHorizontal: 20, paddingTop: 10 },
  metricRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 16, borderBottomWidth: 1 },
  metricInfo: { flex: 1, marginRight: 12 },
  metricName: { fontSize: 16, fontWeight: '600' },
  metricGroup: { fontSize: 12, marginTop: 4 },
});
