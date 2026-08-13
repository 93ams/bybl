import React, { useState, useCallback } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, Modal, TextInput, KeyboardAvoidingView, Platform, Alert, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useFocusEffect } from '@react-navigation/native';
import { RootStackParamList } from '../navigation/types';
import { ContactCategoryReadModel } from '../domain/types';
import { getContactCategories, saveContactCategoryEvent } from '../db/repository';
import { useDatabase } from '../db/DatabaseContext';
import { useTheme } from '../theme/ThemeContext';
import { useTranslation } from 'react-i18next';
import { v4 as uuidv4 } from 'uuid';

type ContactCategoryListNavigationProp = NativeStackNavigationProp<RootStackParamList, 'ContactCategoryList'>;

interface Props {
  navigation: ContactCategoryListNavigationProp;
}

export default function ContactCategoriesScreen({ navigation }: Props) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const db = useDatabase();
  
  const PRESET_COLORS = [
    '#ef4444', // Red
    '#f97316', // Orange
    '#eab308', // Yellow
    '#22c55e', // Green
    '#06b6d4', // Cyan
    '#3b82f6', // Blue
    '#8b5cf6', // Violet
    '#d946ef', // Fuchsia
    '#f43f5e', // Rose
    '#64748b', // Slate
  ];
  
  const [categories, setCategories] = useState<ContactCategoryReadModel[]>([]);
  const [modalVisible, setModalVisible] = useState(false);
  const [editingCategory, setEditingCategory] = useState<ContactCategoryReadModel | null>(null);
  
  const [catName, setCatName] = useState('');
  const [catColor, setCatColor] = useState('');

  React.useEffect(() => {
    navigation.setOptions({ title: t('contacts.categories', 'Contact Categories') });
  }, [t, navigation]);

  const fetchCategories = useCallback(async () => {
    try {
      const data = await getContactCategories(db);
      setCategories(data);
    } catch (e) {
      console.error('Failed to load categories', e);
    }
  }, [db]);

  useFocusEffect(
    useCallback(() => {
      fetchCategories();
    }, [fetchCategories])
  );

  const openAddModal = () => {
    setEditingCategory(null);
    setCatName('');
    setCatColor('');
    setModalVisible(true);
  };

  const openEditModal = (category: ContactCategoryReadModel) => {
    setEditingCategory(category);
    setCatName(category.name);
    setCatColor(category.color || '');
    setModalVisible(true);
  };

  const handleSaveCategory = async () => {
    if (!catName.trim()) return;
    try {
      if (editingCategory) {
        await saveContactCategoryEvent(db, editingCategory.id, 'ContactCategoryUpdated', {
          name: catName.trim(),
          color: catColor.trim() || undefined,
        });
      } else {
        await saveContactCategoryEvent(db, uuidv4(), 'ContactCategoryCreated', {
          name: catName.trim(),
          color: catColor.trim() || undefined,
        });
      }
      setModalVisible(false);
      fetchCategories();
    } catch (e) {
      console.error(e);
      Alert.alert(t('common.error'), 'Failed to save category');
    }
  };

  const handleDeleteCategory = (category: ContactCategoryReadModel) => {
    Alert.alert(
      'Delete Category',
      `Are you sure you want to delete ${category.name}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await saveContactCategoryEvent(db, category.id, 'ContactCategoryDeleted', {});
              fetchCategories();
            } catch (e) {
              console.error(e);
              Alert.alert(t('common.error'), 'Failed to delete category');
            }
          }
        }
      ]
    );
  };

  const renderCategory = ({ item }: { item: ContactCategoryReadModel }) => (
    <View style={[styles.itemContainer, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <View style={styles.itemInfo}>
        <View style={[styles.colorDot, { backgroundColor: item.color || colors.primary }]} />
        <Text style={[styles.itemName, { color: colors.text }]}>{item.name}</Text>
      </View>
      <View style={styles.itemActions}>
        <TouchableOpacity style={styles.actionBtn} onPress={() => openEditModal(item)}>
          <Text style={[styles.actionBtnText, { color: colors.primary }]}>{t('common.edit')}</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.actionBtn} onPress={() => handleDeleteCategory(item)}>
          <Text style={[styles.actionBtnText, { color: '#ef4444' }]}>{t('common.delete')}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]} edges={['bottom', 'left', 'right']}>
      <FlatList
        data={categories}
        keyExtractor={item => item.id}
        renderItem={renderCategory}
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={
          <View style={styles.emptyState}>
            <Text style={styles.emptyText}>{t('screens.ContactCategories.noCategories')}</Text>
          </View>
        }
      />
      
      <View style={[styles.bottomBar, { backgroundColor: colors.card, borderTopColor: colors.border }]}>
        <TouchableOpacity style={[styles.addButton, { backgroundColor: colors.primary }]} onPress={openAddModal}>
          <Text style={styles.addButtonText}>{t('screens.ContactCategories.addCategory')}</Text>
        </TouchableOpacity>
      </View>

      <Modal visible={modalVisible} transparent animationType="slide">
        <KeyboardAvoidingView style={[styles.modalOverlay, { flex: 1 }]} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <View style={[styles.modalContent, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.modalTitle, { color: colors.text }]}>
              {editingCategory ? 'Edit Category' : 'New Category'}
            </Text>
            
            <TextInput
              style={[styles.input, { backgroundColor: colors.inputBg, color: colors.text, borderColor: colors.border }]}
              placeholder={t('screens.ContactCategories.placeholderName')}
              placeholderTextColor={colors.textSecondary}
              value={catName}
              onChangeText={setCatName}
              autoFocus
            />

            <Text style={[styles.sectionLabel, { color: colors.textSecondary }]}>{t('screens.ContactCategories.categoryColor')}</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.colorPalette}>
              {PRESET_COLORS.map(color => (
                <TouchableOpacity
                  key={color}
                  style={[
                    styles.colorSwatch,
                    { backgroundColor: color },
                    catColor === color && { borderWidth: 3, borderColor: colors.text }
                  ]}
                  onPress={() => setCatColor(color)}
                />
              ))}
            </ScrollView>

            <View style={styles.modalActions}>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setModalVisible(false)}>
                <Text style={styles.cancelBtnText}>{t('common.cancel')}</Text>
              </TouchableOpacity>
              <TouchableOpacity 
                style={[styles.saveBtn, { backgroundColor: colors.primary }, !catName.trim() && { opacity: 0.5 }]} 
                onPress={handleSaveCategory}
                disabled={!catName.trim()}
              >
                <Text style={styles.saveBtnText}>{t('common.save')}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  listContent: {
    padding: 16,
    paddingBottom: 80,
  },
  itemContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 8,
  },
  itemInfo: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  colorDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    marginRight: 12,
  },
  itemName: {
    fontSize: 16,
    fontWeight: '600',
  },
  itemActions: {
    flexDirection: 'row',
    gap: 16,
  },
  actionBtn: {
    padding: 4,
  },
  actionBtnText: {
    fontSize: 14,
    fontWeight: '600',
  },
  emptyState: {
    paddingTop: 40,
    alignItems: 'center',
  },
  emptyText: {
    color: '#64748b',
    fontSize: 14,
  },
  bottomBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    padding: 16,
    borderTopWidth: 1,
  },
  addButton: {
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
  },
  addButtonText: {
    color: '#090d16',
    fontSize: 16,
    fontWeight: 'bold',
  },
  modalOverlay: {
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center',
    padding: 24,
  },
  modalContent: {
    borderRadius: 20,
    padding: 24,
    borderWidth: 1,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    marginBottom: 20,
  },
  sectionLabel: {
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 10,
    marginTop: 4,
  },
  colorPalette: {
    gap: 12,
    marginBottom: 20,
    paddingBottom: 8,
  },
  colorSwatch: {
    width: 40,
    height: 40,
    borderRadius: 20,
  },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 16,
    fontSize: 16,
    marginBottom: 16,
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 12,
    marginTop: 8,
  },
  cancelBtn: {
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 12,
  },
  cancelBtnText: {
    color: '#94a3b8',
    fontWeight: '600',
    fontSize: 15,
  },
  saveBtn: {
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: 12,
  },
  saveBtnText: {
    color: '#090d16',
    fontWeight: 'bold',
    fontSize: 15,
  },
});
