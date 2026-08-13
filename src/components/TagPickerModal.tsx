import React, { useState, useEffect } from 'react';
import { Modal, View, Text, StyleSheet, TouchableOpacity, TextInput, FlatList, Alert } from 'react-native';
import { useDatabase } from '../db/DatabaseContext';
import { saveEvent, getAllTags } from '../db/repository';
import { useTheme } from '../theme/ThemeContext';
import { useTranslation } from 'react-i18next';

interface Props {
  visible: boolean;
  bookId: string;
  initialTags?: string[];
  onClose: () => void;
  onSaved: () => void;
}

export default function TagPickerModal({
  visible,
  bookId,
  initialTags = [],
  onClose,
  onSaved,
}: Props) {
  const db = useDatabase();
  const { colors } = useTheme();
  const { t } = useTranslation();
  const [selectedTags, setSelectedTags] = useState<string[]>(initialTags);
  const [newTagText, setNewTagText] = useState('');
  const [allExistingTags, setAllExistingTags] = useState<string[]>([]);

  useEffect(() => {
    if (visible) {
      setSelectedTags(initialTags);
      getAllTags(db).then(setAllExistingTags).catch(console.error);
    }
  }, [visible, initialTags, db]);

  const toggleTag = (tag: string) => {
    if (selectedTags.includes(tag)) {
      setSelectedTags(selectedTags.filter((t) => t !== tag));
    } else {
      setSelectedTags([...selectedTags, tag]);
    }
  };

  const handleAddNewTag = () => {
    const trimmed = newTagText.trim().replace(/^#/, '');
    if (!trimmed) return;
    if (!selectedTags.includes(trimmed)) {
      setSelectedTags([...selectedTags, trimmed]);
    }
    if (!allExistingTags.includes(trimmed)) {
      setAllExistingTags([...allExistingTags, trimmed]);
    }
    setNewTagText('');
  };

  const handleSave = async () => {
    try {
      await saveEvent(db, bookId, 'BookTagsUpdated', { tags: selectedTags });
      onSaved();
      onClose();
    } catch (e) {
      Alert.alert(t('common.error'), 'Failed to save tags.');
    }
  };

  return (
    <Modal visible={visible} animationType="slide" transparent>
      <View style={styles.overlay}>
        <View style={[styles.container, { backgroundColor: colors.card }]}>
          <Text style={[styles.title, { color: colors.text }]}>🏷️ {t('tags.title')}</Text>

          {/* New Tag Input */}
          <View style={styles.addTagRow}>
            <TextInput
              style={[styles.input, { backgroundColor: colors.inputBg, color: colors.text, borderColor: colors.border }]}
              placeholder={t('tags.addTag')}
              placeholderTextColor={colors.textSecondary}
              value={newTagText}
              onChangeText={setNewTagText}
              onSubmitEditing={handleAddNewTag}
            />
            <TouchableOpacity style={[styles.addBtn, { backgroundColor: colors.primary }]} onPress={handleAddNewTag}>
              <Text style={{ color: '#FFF', fontWeight: '700' }}>+ {t('common.add')}</Text>
            </TouchableOpacity>
          </View>

          {/* Tags List */}
          <Text style={[styles.label, { color: colors.textSecondary }]}>{t('components.TagPickerModal.availableTags')}</Text>
          <FlatList
            data={Array.from(new Set([...allExistingTags, ...selectedTags]))}
            keyExtractor={(item) => item}
            numColumns={3}
            style={{ maxHeight: 200, marginVertical: 8 }}
            renderItem={({ item }) => {
              const isSelected = selectedTags.includes(item);
              return (
                <TouchableOpacity
                  style={[
                    styles.tagChip,
                    { backgroundColor: isSelected ? colors.primary : colors.inputBg },
                  ]}
                  onPress={() => toggleTag(item)}
                >
                  <Text style={{ color: isSelected ? '#FFF' : colors.text, fontSize: 13, fontWeight: '600' }}>
                    #{item}
                  </Text>
                </TouchableOpacity>
              );
            }}
          />

          <View style={styles.buttonRow}>
            <TouchableOpacity style={[styles.btn, { backgroundColor: colors.inputBg }]} onPress={onClose}>
              <Text style={{ color: colors.text }}>{t('common.cancel')}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.btn, { backgroundColor: colors.primary }]} onPress={handleSave}>
              <Text style={{ color: '#FFF', fontWeight: '600' }}>{t('components.TagPickerModal.saveTags')}</Text>
            </TouchableOpacity>
          </View>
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
    maxHeight: '80%',
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 16,
  },
  addTagRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 16,
  },
  input: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 8,
    padding: 10,
    fontSize: 14,
  },
  addBtn: {
    paddingHorizontal: 16,
    justifyContent: 'center',
    borderRadius: 8,
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 6,
  },
  tagChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    margin: 4,
  },
  buttonRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 12,
    marginTop: 16,
  },
  btn: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 8,
  },
});
