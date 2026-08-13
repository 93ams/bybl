import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, TextInput, Modal, Alert } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useDatabase } from '../db/DatabaseContext';
import { BadgeReadModel } from '../domain/types';
import { useTheme } from '../theme/ThemeContext';
import { useTranslation } from 'react-i18next';
import { saveEvent } from '../db/repository';
import { v4 as uuidv4 } from 'uuid';

export default function BadgesScreen() {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const db = useDatabase();
  
  const [badges, setBadges] = useState<BadgeReadModel[]>([]);
  const [addModalVisible, setAddModalVisible] = useState(false);
  
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newTargetType, setNewTargetType] = useState<'BOOKS_READ' | 'PAGES_READ'>('BOOKS_READ');
  const [newTargetValue, setNewTargetValue] = useState('');
  
  // Track total stats to check for unlocks
  const [totalBooksRead, setTotalBooksRead] = useState(0);
  const [totalPagesRead, setTotalPagesRead] = useState(0);

  const fetchBadgesAndStats = useCallback(async () => {
    try {
      const badgesResult = await db.getAllAsync<BadgeReadModel>('SELECT * FROM badges_view ORDER BY createdAt DESC');
      
      const booksResult = await db.getAllAsync<{ id: string }>('SELECT id FROM books_view WHERE readingStatus = "READ"');
      const totalBooks = booksResult.length;
      
      const sessionsResult = await db.getAllAsync<{ pagesRead: number | null }>('SELECT pagesRead FROM reading_sessions_view WHERE pagesRead IS NOT NULL AND pagesRead > 0');
      const totalPages = sessionsResult.reduce((sum, s) => sum + (s.pagesRead || 0), 0);
      
      setTotalBooksRead(totalBooks);
      setTotalPagesRead(totalPages);
      
      // Auto-unlock logic
      let hasUpdates = false;
      for (const badge of badgesResult) {
        if (!badge.unlockedAt) {
          if (badge.targetType === 'BOOKS_READ' && totalBooks >= badge.targetValue) {
            await saveEvent(db, badge.id, 'BadgeUnlocked', { unlockedAt: new Date().toISOString() });
            hasUpdates = true;
          } else if (badge.targetType === 'PAGES_READ' && totalPages >= badge.targetValue) {
            await saveEvent(db, badge.id, 'BadgeUnlocked', { unlockedAt: new Date().toISOString() });
            hasUpdates = true;
          }
        }
      }
      
      if (hasUpdates) {
        const updatedBadges = await db.getAllAsync<BadgeReadModel>('SELECT * FROM badges_view ORDER BY createdAt DESC');
        setBadges(updatedBadges);
      } else {
        setBadges(badgesResult);
      }
      
    } catch (e) {
      console.error(e);
    }
  }, [db]);

  useFocusEffect(
    useCallback(() => {
      fetchBadgesAndStats();
    }, [fetchBadgesAndStats])
  );

  const handleCreateBadge = async () => {
    if (!newName.trim() || !newTargetValue.trim() || isNaN(parseInt(newTargetValue, 10))) {
      Alert.alert(t('common.error'), 'Please fill in all fields with valid data.');
      return;
    }
    
    try {
      const id = uuidv4();
      await saveEvent(db, id, 'BadgeCreated', {
        name: newName.trim(),
        description: newDesc.trim(),
        targetType: newTargetType,
        targetValue: parseInt(newTargetValue, 10),
      });
      
      setNewName('');
      setNewDesc('');
      setNewTargetValue('');
      setAddModalVisible(false);
      fetchBadgesAndStats();
    } catch (e) {
      console.error(e);
      Alert.alert(t('common.error'), 'Failed to create badge');
    }
  };

  const handleDelete = async (id: string) => {
    Alert.alert(t('screens.Badges.alertDeleteGoal'), 'Are you sure you want to delete this custom goal?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: async () => {
        await saveEvent(db, id, 'BadgeDeleted', {});
        fetchBadgesAndStats();
      }}
    ]);
  };

  const renderBadge = ({ item }: { item: BadgeReadModel }) => {
    const isUnlocked = !!item.unlockedAt;
    const progress = item.targetType === 'BOOKS_READ' ? totalBooksRead : totalPagesRead;
    const progressPercent = Math.min(100, Math.round((progress / item.targetValue) * 100));
    
    return (
      <TouchableOpacity 
        style={[styles.badgeCard, { backgroundColor: colors.card, borderColor: isUnlocked ? colors.primary : colors.border, borderWidth: isUnlocked ? 2 : 1 }]}
        onLongPress={() => handleDelete(item.id)}
      >
        <View style={styles.badgeHeader}>
          <Text style={styles.badgeIcon}>{isUnlocked ? '🏆' : '🔒'}</Text>
          <View style={{ flex: 1 }}>
            <Text style={[styles.badgeName, { color: colors.text }]}>{item.name}</Text>
            <Text style={[styles.badgeDesc, { color: colors.textSecondary }]}>{item.description}</Text>
          </View>
        </View>
        
        <View style={styles.progressContainer}>
          <View style={[styles.progressBar, { backgroundColor: colors.inputBg }]}>
            <View style={[styles.progressFill, { backgroundColor: isUnlocked ? colors.primary : colors.textSecondary, width: `${progressPercent}%` }]} />
          </View>
          <Text style={[styles.progressText, { color: colors.textSecondary }]}>
            {progress} / {item.targetValue} {item.targetType === 'BOOKS_READ' ? 'Books' : 'Pages'}
          </Text>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <FlatList
        data={badges}
        keyExtractor={item => item.id}
        renderItem={renderBadge}
        contentContainerStyle={styles.list}
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Text style={[styles.emptyText, { color: colors.textSecondary }]}>{t('screens.Badges.noCustomGoals')}</Text>
          </View>
        }
      />
      
      <TouchableOpacity 
        style={[styles.fab, { backgroundColor: colors.primary }]}
        onPress={() => setAddModalVisible(true)}
      >
        <Text style={styles.fabText}>+</Text>
      </TouchableOpacity>

      <Modal visible={addModalVisible} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { backgroundColor: colors.card }]}>
            <Text style={[styles.modalTitle, { color: colors.text }]}>{t('screens.Badges.newCustomGoal')}</Text>
            
            <TextInput
              style={[styles.input, { color: colors.text, backgroundColor: colors.inputBg, borderColor: colors.border }]}
              placeholder={t('screens.Badges.placeholderName')}
              placeholderTextColor={colors.textSecondary}
              value={newName}
              onChangeText={setNewName}
            />
            
            <TextInput
              style={[styles.input, { color: colors.text, backgroundColor: colors.inputBg, borderColor: colors.border }]}
              placeholder={t('screens.Badges.placeholderDesc')}
              placeholderTextColor={colors.textSecondary}
              value={newDesc}
              onChangeText={setNewDesc}
            />
            
            <View style={styles.typeRow}>
              <TouchableOpacity
                style={[styles.typeBtn, { backgroundColor: newTargetType === 'BOOKS_READ' ? colors.primary : colors.inputBg }]}
                onPress={() => setNewTargetType('BOOKS_READ')}
              >
                <Text style={{ color: newTargetType === 'BOOKS_READ' ? '#FFF' : colors.text, fontWeight: 'bold' }}>{t('screens.Badges.booksRead')}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.typeBtn, { backgroundColor: newTargetType === 'PAGES_READ' ? colors.primary : colors.inputBg }]}
                onPress={() => setNewTargetType('PAGES_READ')}
              >
                <Text style={{ color: newTargetType === 'PAGES_READ' ? '#FFF' : colors.text, fontWeight: 'bold' }}>{t('screens.Badges.pagesRead')}</Text>
              </TouchableOpacity>
            </View>

            <TextInput
              style={[styles.input, { color: colors.text, backgroundColor: colors.inputBg, borderColor: colors.border }]}
              placeholder={t('screens.Badges.placeholderTarget')}
              placeholderTextColor={colors.textSecondary}
              value={newTargetValue}
              onChangeText={setNewTargetValue}
              keyboardType="number-pad"
            />
            
            <View style={styles.modalActions}>
              <TouchableOpacity style={styles.modalBtn} onPress={() => setAddModalVisible(false)}>
                <Text style={{ color: colors.textSecondary, fontWeight: 'bold' }}>{t('common.cancel')}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.modalBtn, { backgroundColor: colors.primary }]} onPress={handleCreateBadge}>
                <Text style={{ color: '#FFF', fontWeight: 'bold' }}>{t('screens.Badges.create')}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  list: {
    padding: 16,
    paddingBottom: 100,
  },
  badgeCard: {
    padding: 16,
    borderRadius: 16,
    marginBottom: 12,
  },
  badgeHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  badgeIcon: {
    fontSize: 32,
    marginRight: 12,
  },
  badgeName: {
    fontSize: 18,
    fontWeight: '700',
  },
  badgeDesc: {
    fontSize: 14,
    marginTop: 2,
  },
  progressContainer: {
    marginTop: 8,
  },
  progressBar: {
    height: 8,
    borderRadius: 4,
    overflow: 'hidden',
    marginBottom: 8,
  },
  progressFill: {
    height: '100%',
  },
  progressText: {
    fontSize: 12,
    fontWeight: '600',
    textAlign: 'right',
  },
  emptyContainer: {
    padding: 40,
    alignItems: 'center',
  },
  emptyText: {
    textAlign: 'center',
    fontSize: 16,
    lineHeight: 24,
  },
  fab: {
    position: 'absolute',
    right: 20,
    bottom: 30,
    width: 56,
    height: 56,
    borderRadius: 28,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 5,
  },
  fabText: {
    color: '#FFF',
    fontSize: 32,
    fontWeight: '300',
    marginTop: -4,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    padding: 20,
  },
  modalContent: {
    padding: 20,
    borderRadius: 16,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    marginBottom: 16,
  },
  input: {
    borderWidth: 1,
    borderRadius: 8,
    padding: 12,
    marginBottom: 12,
    fontSize: 16,
  },
  typeRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 12,
  },
  typeBtn: {
    flex: 1,
    padding: 12,
    borderRadius: 8,
    alignItems: 'center',
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 12,
    marginTop: 16,
  },
  modalBtn: {
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 8,
  }
});
