import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { useTranslation } from 'react-i18next';

interface StarRatingProps {
  rating: number; // 0 to 5
  onRatingChange?: (rating: number) => void;
  size?: number;
  readOnly?: boolean;
  showText?: boolean;
  testIDPrefix?: string;
}

export default function StarRating({
  rating = 0,
  onRatingChange,
  size = 24,
  readOnly = false,
  showText = false,
  testIDPrefix = 'star-rating',
}: StarRatingProps) {
  const { t } = useTranslation();
  const stars = [1, 2, 3, 4, 5];

  const handlePress = (starIndex: number) => {
    if (readOnly || !onRatingChange) return;
    if (rating === starIndex) {
      onRatingChange(0); // Clear rating on tap again
    } else {
      onRatingChange(starIndex);
    }
  };

  return (
    <View style={styles.container} testID={testIDPrefix}>
      <View style={styles.starsRow}>
        {stars.map((star) => {
          const filled = star <= rating;
          return (
            <TouchableOpacity
              key={star}
              disabled={readOnly}
              onPress={() => handlePress(star)}
              style={styles.starTouch}
              testID={`${testIDPrefix}-star-${star}`}
              activeOpacity={readOnly ? 1 : 0.6}
            >
              <Text
                style={[
                  styles.starText,
                  { fontSize: size },
                  filled ? styles.filledStar : styles.emptyStar,
                ]}
              >
                {filled ? '★' : '☆'}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
      {showText && (
        <Text style={styles.ratingText}>
          {rating > 0 ? `${rating}/5` : t('bookDetail.notRated')}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  starsRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  starTouch: {
    paddingHorizontal: 2,
    paddingVertical: 2,
  },
  starText: {
    fontWeight: 'bold',
  },
  filledStar: {
    color: '#fbbf24',
  },
  emptyStar: {
    color: '#475569',
  },
  ratingText: {
    color: '#94a3b8',
    fontSize: 13,
    marginLeft: 4,
    fontWeight: '500',
  },
});
