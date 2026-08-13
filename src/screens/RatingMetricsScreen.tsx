import React, { useState, useCallback } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, TextInput, Alert, Modal, KeyboardAvoidingView, Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useFocusEffect } from '@react-navigation/native';
import { RootStackParamList } from '../navigation/types';
import { RatingMetricReadModel } from '../domain/types';
import { getRatingMetrics, saveRatingMetricEvent } from '../db/repository';
import { useDatabase } from '../db/DatabaseContext';
import { useTheme } from '../theme/ThemeContext';
import { useTranslation } from 'react-i18next';
import { v4 as uuidv4 } from 'uuid';

type RatingMetricsNavigationProp = NativeStackNavigationProp<RootStackParamList, 'RatingMetrics'>;

interface Props {
  navigation: RatingMetricsNavigationProp;
}

export default function RatingMetricsScreen({ navigation }: Props) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const [metrics, setMetrics] = useState<RatingMetricReadModel[]>([]);
  const [addModalVisible, setAddModalVisible] = useState(false);
  const [isSelectionMode, setIsSelectionMode] = useState(false);
  const [selectedMetricIds, setSelectedMetricIds] = useState<string[]>([]);
  
  const [newMetricName, setNewMetricName] = useState('');
  const [newMetricMax, setNewMetricMax] = useState('5');
  const [newMetricGroup, setNewMetricGroup] = useState('');

  const db = useDatabase();

  React.useEffect(() => {
    navigation.setOptions({ title: t('settings.ratingMetrics', 'Rating Metrics') });
  }, [t, navigation]);

  const fetchMetrics = useCallback(async () => {
    try {
      const allMetrics = await getRatingMetrics(db);
      setMetrics(allMetrics);
    } catch (e) {
      console.error('Failed to load rating metrics', e);
    }
  }, [db]);

  useFocusEffect(
    useCallback(() => {
      fetchMetrics();
    }, [fetchMetrics])
  );

  const toggleSelection = (id: string) => {
    if (selectedMetricIds.includes(id)) {
      const newIds = selectedMetricIds.filter(selId => selId !== id);
      setSelectedMetricIds(newIds);
      if (newIds.length === 0) setIsSelectionMode(false);
    } else {
      setSelectedMetricIds([...selectedMetricIds, id]);
    }
  };

  const handlePressMetric = (item: RatingMetricReadModel) => {
    if (isSelectionMode) {
      toggleSelection(item.id);
    } else {
      Alert.alert(t('screens.RatingMetrics.alertMetricInfo'), `Max Score: ${item.maxValue}\nGroup: ${item.groupName || 'None'}`);
    }
  };

  const handleLongPressMetric = (item: RatingMetricReadModel) => {
    if (!isSelectionMode) {
      setIsSelectionMode(true);
      setSelectedMetricIds([item.id]);
    }
  };

  const handleDeleteSelected = () => {
    Alert.alert(
      t('common.delete', 'Delete?'),
      'Are you sure you want to delete the selected metrics? Any ratings associated with these metrics will be lost.',
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('common.delete'),
          style: 'destructive',
          onPress: async () => {
            for (const id of selectedMetricIds) {
              await saveRatingMetricEvent(db, id, 'RatingMetricDeleted', {});
            }
            setIsSelectionMode(false);
            setSelectedMetricIds([]);
            fetchMetrics();
          }
        }
      ]
    );
  };

  const handleAddMetric = async () => {
    if (!newMetricName.trim()) {
      Alert.alert(t('common.error'), 'Metric name is required.');
      return;
    }
    const maxVal = parseInt(newMetricMax, 10);
    if (isNaN(maxVal) || maxVal < 1 || maxVal > 100) {
      Alert.alert(t('common.error'), 'Max value must be between 1 and 100.');
      return;
    }
    
    const newId = uuidv4();
    await saveRatingMetricEvent(db, newId, 'RatingMetricCreated', {
      name: newMetricName.trim(),
      maxValue: maxVal,
      groupName: newMetricGroup.trim() || undefined,
    });
    setNewMetricName('');
    setNewMetricMax('5');
    setNewMetricGroup('');
    setAddModalVisible(false);
    fetchMetrics();
  };

  const renderMetric = ({ item }: { item: RatingMetricReadModel }) => {
    const isSelected = selectedMetricIds.includes(item.id);
    return (
      <TouchableOpacity 
        style={[
          styles.metricItem, 
          { backgroundColor: isSelected ? colors.primaryLight : colors.card, borderColor: isSelected ? colors.primary : colors.border, borderWidth: isSelected ? 1 : 0 }
        ]}
        onPress={() => handlePressMetric(item)}
        onLongPress={() => handleLongPressMetric(item)}
        activeOpacity={0.7}
      >
        <View style={[styles.metricIconContainer, { backgroundColor: colors.inputBg, borderColor: colors.border }]}>
          <Text style={[styles.metricIcon, { color: colors.primary }]}>⭐</Text>
        </View>
        <View style={styles.metricInfo}>
          <Text style={[styles.metricName, { color: colors.text }]}>{item.name}</Text>
          <Text style={{ fontSize: 12, color: colors.textSecondary, marginTop: 4 }}>
            {item.groupName ? `Group: ${item.groupName}  •  ` : ''}Max: {item.maxValue}
          </Text>
        </View>
        {isSelectionMode ? (
          <View style={[styles.checkbox, isSelected && { backgroundColor: colors.primary, borderColor: colors.primary }]}>
            {isSelected && <Text style={styles.checkmark}>✓</Text>}
          </View>
        ) : (
          <Text style={[styles.chevron, { color: colors.textSecondary }]}>›</Text>
        )}
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]} edges={['bottom', 'left', 'right']}>
      
      {isSelectionMode && (
        <View style={[styles.selectionBar, { backgroundColor: colors.card, borderBottomColor: colors.border }]}>
          <Text style={[styles.selectionText, { color: colors.text }]}>
            {selectedMetricIds.length} {t('common.selected', 'selected')}
          </Text>
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <TouchableOpacity onPress={() => { setIsSelectionMode(false); setSelectedMetricIds([]); }}>
              <Text style={{ color: colors.textSecondary, fontSize: 16 }}>{t('common.cancel', 'Cancel')}</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={handleDeleteSelected}>
              <Text style={{ color: '#ef4444', fontSize: 16, fontWeight: 'bold' }}>{t('common.delete', 'Delete')}</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {metrics.length === 0 ? (
        <View style={styles.emptyContainer}>
          <Text style={styles.emptyEmoji}>📏</Text>
          <Text style={[styles.emptyText, { color: colors.textSecondary }]}>{t('screens.RatingMetrics.noMetrics')}</Text>
        </View>
      ) : (
        <FlatList
          data={metrics}
          keyExtractor={item => item.id}
          renderItem={renderMetric}
          contentContainerStyle={styles.listContent}
        />
      )}

      {!isSelectionMode && (
        <TouchableOpacity
          style={[styles.fab, { backgroundColor: colors.primary }]}
          onPress={() => setAddModalVisible(true)}
        >
          <Text style={styles.fabIcon}>+</Text>
        </TouchableOpacity>
      )}

      <Modal visible={addModalVisible} animationType="slide" transparent>
        <KeyboardAvoidingView style={styles.modalOverlay} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <View style={[styles.modalContent, { backgroundColor: colors.card }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>{t('screens.RatingMetrics.addMetric')}</Text>
              <TouchableOpacity onPress={() => setAddModalVisible(false)} style={styles.closeBtn}>
                <Text style={[styles.closeBtnText, { color: colors.textSecondary }]}>✕</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.modalBody}>
              <Text style={[styles.label, { color: colors.textSecondary }]}>{t('screens.RatingMetrics.metricName')}</Text>
              <TextInput
                style={[styles.input, { backgroundColor: colors.inputBg, color: colors.text, borderColor: colors.border }]}
                placeholder={t('screens.RatingMetrics.placeholderName')}
                placeholderTextColor={colors.textSecondary}
                value={newMetricName}
                onChangeText={setNewMetricName}
                autoFocus
              />

              <View style={{ flexDirection: 'row', marginTop: 16, gap: 12 }}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.label, { color: colors.textSecondary }]}>{t('screens.RatingMetrics.maxValue')}</Text>
                  <TextInput
                    style={[styles.input, { backgroundColor: colors.inputBg, color: colors.text, borderColor: colors.border }]}
                    placeholder={t('screens.RatingMetrics.placeholderMax')}
                    placeholderTextColor={colors.textSecondary}
                    value={newMetricMax}
                    onChangeText={setNewMetricMax}
                    keyboardType="number-pad"
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.label, { color: colors.textSecondary }]}>{t('screens.RatingMetrics.groupOpt')}</Text>
                  <TextInput
                    style={[styles.input, { backgroundColor: colors.inputBg, color: colors.text, borderColor: colors.border }]}
                    placeholder={t('screens.RatingMetrics.placeholderGroup')}
                    placeholderTextColor={colors.textSecondary}
                    value={newMetricGroup}
                    onChangeText={setNewMetricGroup}
                  />
                </View>
              </View>
            </View>

            <View style={[styles.modalFooter, { borderTopColor: colors.border }]}>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setAddModalVisible(false)}>
                <Text style={[styles.cancelBtnText, { color: colors.textSecondary }]}>{t('common.cancel', 'Cancel')}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.saveBtn, { backgroundColor: colors.primary }]} onPress={handleAddMetric}>
                <Text style={styles.saveBtnText}>{t('common.save', 'Save')}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  selectionBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 16, borderBottomWidth: 1 },
  selectionText: { fontSize: 16, fontWeight: 'bold' },
  listContent: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 100 },
  metricItem: { flexDirection: 'row', alignItems: 'center', padding: 16, marginBottom: 12, borderRadius: 16, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.1, shadowRadius: 4, elevation: 2 },
  metricIconContainer: { width: 48, height: 48, borderRadius: 24, justifyContent: 'center', alignItems: 'center', borderWidth: 1, marginRight: 16 },
  metricIcon: { fontSize: 24 },
  metricInfo: { flex: 1 },
  metricName: { fontSize: 17, fontWeight: '700' },
  chevron: { fontSize: 24, marginLeft: 8 },
  checkbox: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: '#9ca3af', justifyContent: 'center', alignItems: 'center', marginLeft: 12 },
  checkmark: { color: '#FFF', fontSize: 14, fontWeight: 'bold' },
  fab: { position: 'absolute', bottom: 32, right: 24, width: 60, height: 60, borderRadius: 30, justifyContent: 'center', alignItems: 'center', shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.3, shadowRadius: 6, elevation: 8 },
  fabIcon: { color: '#FFF', fontSize: 32, fontWeight: '300', lineHeight: 34 },
  emptyContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 32 },
  emptyEmoji: { fontSize: 64, marginBottom: 16 },
  emptyText: { fontSize: 18, textAlign: 'center' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  modalContent: { borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingBottom: Platform.OS === 'ios' ? 32 : 16 },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 20 },
  modalTitle: { fontSize: 20, fontWeight: '700' },
  closeBtn: { padding: 4 },
  closeBtnText: { fontSize: 20 },
  modalBody: { padding: 20, paddingTop: 0 },
  label: { fontSize: 14, fontWeight: '600', marginBottom: 8 },
  input: { borderWidth: 1, borderRadius: 12, padding: 14, fontSize: 16 },
  modalFooter: { flexDirection: 'row', borderTopWidth: 1, padding: 20 },
  cancelBtn: { flex: 1, padding: 16, alignItems: 'center' },
  cancelBtnText: { fontSize: 16, fontWeight: '600' },
  saveBtn: { flex: 1, padding: 16, borderRadius: 12, alignItems: 'center' },
  saveBtnText: { color: '#FFF', fontSize: 16, fontWeight: '700' },
});
