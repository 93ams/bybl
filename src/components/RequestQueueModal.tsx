import React from 'react';
import { Modal, View, Text, StyleSheet, TouchableOpacity, FlatList, ActivityIndicator } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useTheme } from '../theme/ThemeContext';
import { useRequestQueue, QueueItem } from '../contexts/RequestQueueContext';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../navigation/types';

interface Props {
  visible: boolean;
  onClose: () => void;
}

export default function RequestQueueModal({ visible, onClose }: Props) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { queue, cancel, retry, clearCompleted, clearFailed, clearAll, cancelAll, removeItem, maxConcurrent, setMaxConcurrent } = useRequestQueue();

  const renderItem = ({ item }: { item: QueueItem }) => {
    return (
      <View style={[styles.queueItem, { backgroundColor: colors.inputBg, borderColor: colors.border }]}>
        <View style={styles.itemInfo}>
          <Text style={[styles.itemIsbn, { color: colors.text }]}>ISBN: {item.isbn}</Text>
          <Text style={[styles.itemStatus, { color: getStatusColor(item.status, colors) }]}>
            {item.status} {item.message ? `- ${item.message}` : ''}
          </Text>
        </View>

        <View style={[styles.actions, { borderTopColor: colors.border }]}>
          {item.status === 'PROCESSING' && (
            <ActivityIndicator size="small" color={colors.primary} style={{ marginRight: 8 }} />
          )}
          {(item.status === 'PENDING' || item.status === 'PROCESSING') && (
            <TouchableOpacity style={styles.actionBtn} onPress={() => cancel(item.id)}>
              <Text style={styles.cancelText}>{t('common.cancel', 'Cancel')}</Text>
            </TouchableOpacity>
          )}
          {(item.status === 'FAILED' || item.status === 'CANCELLED') && (
            <>
              <TouchableOpacity style={styles.actionBtn} onPress={() => retry(item.id)}>
                <Text style={styles.retryText}>{t('common.retry', 'Retry')}</Text>
              </TouchableOpacity>
              <TouchableOpacity 
                style={styles.actionBtn} 
                onPress={() => {
                  onClose();
                  navigation.navigate('MetadataSelection', { isbn: item.isbn, skipFetch: true });
                }}
              >
                <Text style={styles.manualText}>{t('queue.manual')}</Text>
              </TouchableOpacity>
            </>
          )}
          {item.status === 'COMPLETED' && item.aggregateId && (
            <TouchableOpacity 
              style={styles.actionBtn} 
              onPress={() => {
                onClose();
                navigation.navigate('BookDetail', { aggregateId: item.aggregateId! });
              }}
            >
              <Text style={styles.editText}>{t('common.edit')}</Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity style={styles.actionBtn} onPress={() => removeItem(item.id)}>
            <Text style={styles.removeText}>{t('common.remove')}</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  const getStatusColor = (status: string, colors: any) => {
    switch (status) {
      case 'PENDING': return colors.textSecondary;
      case 'PROCESSING': return colors.primary;
      case 'COMPLETED': return '#10b981'; // green
      case 'FAILED': return '#ef4444'; // red
      case 'CANCELLED': return '#f59e0b'; // amber
      default: return colors.textSecondary;
    }
  };

  return (
    <Modal visible={visible} animationType="slide" transparent>
      <View style={styles.overlay}>
        <View style={[styles.container, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={styles.header}>
            <Text style={[styles.title, { color: colors.text }]}>{t('queue.title')}</Text>
            <TouchableOpacity onPress={onClose}>
              <Text style={[styles.closeBtn, { color: colors.primary }]}>{t('common.close', 'Close')}</Text>
            </TouchableOpacity>
          </View>
          
          <View style={[styles.settingsContainer, { backgroundColor: colors.inputBg, borderColor: colors.border }]}>
            <View style={styles.settingRow}>
              <Text style={[styles.settingTitle, { color: colors.text }]}>{t('queue.concurrentRequests')}</Text>
              <View style={styles.numberSelector}>
                <TouchableOpacity onPress={() => setMaxConcurrent(Math.max(1, maxConcurrent - 1))}>
                  <Text style={[styles.numberBtn, { color: colors.text }]}>-</Text>
                </TouchableOpacity>
                <Text style={[styles.numberValue, { color: colors.text }]}>{maxConcurrent}</Text>
                <TouchableOpacity onPress={() => setMaxConcurrent(Math.min(10, maxConcurrent + 1))}>
                  <Text style={[styles.numberBtn, { color: colors.text }]}>+</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>

          {queue.length === 0 ? (
            <View style={styles.emptyContainer}>
              <Text style={[styles.emptyText, { color: colors.textSecondary }]}>{t('queue.emptyQueue')}</Text>
            </View>
          ) : (
            <>
              <FlatList
                data={[...queue].reverse()}
                keyExtractor={(item) => item.id}
                renderItem={renderItem}
                contentContainerStyle={{ paddingBottom: 24 }}
              />
              
              <View style={styles.bulkActionsContainer}>
                <View style={styles.bulkActionsRow}>
                  <TouchableOpacity style={[styles.bulkBtn, { backgroundColor: '#10b981' }]} onPress={clearCompleted}>
                    <Text style={styles.bulkBtnText}>{t('queue.clearSuccesses')}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={[styles.bulkBtn, { backgroundColor: '#ef4444' }]} onPress={clearFailed}>
                    <Text style={styles.bulkBtnText}>{t('queue.clearFailures')}</Text>
                  </TouchableOpacity>
                </View>
                <View style={styles.bulkActionsRow}>
                  <TouchableOpacity style={[styles.bulkBtn, { backgroundColor: '#f59e0b' }]} onPress={cancelAll}>
                    <Text style={styles.bulkBtnText}>{t('queue.cancelAll')}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={[styles.bulkBtn, { backgroundColor: colors.border }]} onPress={clearAll}>
                    <Text style={styles.bulkBtnText}>{t('queue.clearAll')}</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'flex-end',
  },
  container: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 24,
    maxHeight: '80%',
    minHeight: '40%',
    borderTopWidth: 1,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  title: {
    fontSize: 20,
    fontWeight: '800',
  },
  closeBtn: {
    fontSize: 16,
    fontWeight: '600',
  },
  queueItem: {
    flexDirection: 'column',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 8,
  },
  itemInfo: {
    flex: 1,
  },
  itemIsbn: {
    fontSize: 15,
    fontWeight: '700',
    marginBottom: 4,
  },
  itemStatus: {
    fontSize: 13,
    fontWeight: '500',
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
  },
  actionBtn: {
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 8,
    backgroundColor: 'rgba(255,255,255,0.1)',
  },
  cancelText: {
    color: '#ef4444',
    fontWeight: '600',
    fontSize: 13,
  },
  retryText: {
    color: '#0ea5e9',
    fontWeight: '600',
    fontSize: 13,
  },
  removeText: {
    color: '#94a3b8',
    fontWeight: '600',
    fontSize: 13,
  },
  manualText: {
    color: '#10b981',
    fontWeight: '600',
    fontSize: 13,
  },
  editText: {
    color: '#f59e0b',
    fontWeight: '600',
    fontSize: 13,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 16,
    fontWeight: '500',
  },
  bulkActionsContainer: {
    marginTop: 12,
    gap: 8,
  },
  bulkActionsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  bulkBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bulkBtnText: {
    color: '#FFF',
    fontSize: 13,
    fontWeight: 'bold',
  },
  settingsContainer: {
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 16,
    gap: 12,
  },
  settingRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  settingTitle: {
    fontSize: 14,
    fontWeight: '600',
  },
  numberSelector: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  numberBtn: {
    fontSize: 20,
    fontWeight: 'bold',
    paddingHorizontal: 8,
  },
  numberValue: {
    fontSize: 16,
    fontWeight: 'bold',
    minWidth: 20,
    textAlign: 'center',
  },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 6,
    borderWidth: 2,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
