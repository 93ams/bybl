import React, { useState, useEffect } from 'react';
import { Modal, View, Text, StyleSheet, TouchableOpacity, FlatList, TextInput, Alert } from 'react-native';
import { useDatabase } from '../db/DatabaseContext';
import { getLocations, saveLocationEvent } from '../db/repository';
import { LocationReadModel } from '../domain/types';
import { v4 as uuidv4 } from 'uuid';
import { useTheme } from '../theme/ThemeContext';
import { useTranslation } from 'react-i18next';

interface Props {
  visible: boolean;
  onClose: () => void;
  onSelectLocation?: (locationId: string) => void;
  selectedLocationId?: string;
}

export default function LocationManagerModal({
  visible,
  onClose,
  onSelectLocation,
  selectedLocationId,
}: Props) {
  const db = useDatabase();
  const { colors } = useTheme();
  const { t } = useTranslation();
  const [locations, setLocations] = useState<LocationReadModel[]>([]);
  const [isAdding, setIsAdding] = useState(false);
  const [newLocationName, setNewLocationName] = useState('');
  const [selectedParentId, setSelectedParentId] = useState<string | null>(null);

  useEffect(() => {
    if (visible) {
      loadLocations();
    }
  }, [visible]);

  const loadLocations = async () => {
    try {
      const list = await getLocations(db);
      setLocations(list);
    } catch (e) {
      console.error('Failed to load locations', e);
    }
  };

  const getLocationPath = (locationId: string, allLocs: LocationReadModel[]): string => {
    const path: string[] = [];
    let current: LocationReadModel | undefined = allLocs.find((l) => l.id === locationId);
    while (current) {
      path.unshift(current.name);
      current = current.parentId ? allLocs.find((l) => l.id === current!.parentId) : undefined;
    }
    return path.join(' ➔ ');
  };

  const handleAddLocation = async () => {
    if (!newLocationName.trim()) {
      Alert.alert(t('alerts.validationError'), t('locations.locationName'));
      return;
    }
    try {
      const aggregateId = uuidv4();
      await saveLocationEvent(db, aggregateId, 'LocationRegistered', {
        name: newLocationName.trim(),
        parentId: selectedParentId,
      });
      setNewLocationName('');
      setIsAdding(false);
      setSelectedParentId(null);
      await loadLocations();
    } catch (e) {
      Alert.alert(t('common.error'), t('locations.addLocation'));
    }
  };

  const handleDeleteLocation = async (id: string, name: string) => {
    Alert.alert(t('alerts.deleteLocationTitle'), t('alerts.deleteLocationMsg', { name }), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.delete'),
        style: 'destructive',
        onPress: async () => {
          await saveLocationEvent(db, id, 'LocationDeleted', {});
          await loadLocations();
        },
      },
    ]);
  };

  return (
    <Modal visible={visible} animationType="slide" transparent>
      <View style={styles.overlay}>
        <View style={[styles.modalContainer, { backgroundColor: colors.card }]}>
          <View style={styles.header}>
            <Text style={[styles.title, { color: colors.text }]}>📍 {t('locations.title')}</Text>
            <TouchableOpacity onPress={onClose}>
              <Text style={[styles.closeBtn, { color: colors.primary }]}>{t('common.close')}</Text>
            </TouchableOpacity>
          </View>

          {isAdding ? (
            <View style={styles.addForm}>
              <Text style={[styles.label, { color: colors.textSecondary }]}>{t('locations.locationName')}</Text>
              <TextInput
                style={[styles.input, { backgroundColor: colors.inputBg, color: colors.text, borderColor: colors.border }]}
                placeholder={t('locations.locationName')}
                placeholderTextColor={colors.textSecondary}
                value={newLocationName}
                onChangeText={setNewLocationName}
              />

              <Text style={[styles.label, { color: colors.textSecondary }]}>{t('locations.shelfName')}</Text>
              <FlatList
                horizontal
                showsHorizontalScrollIndicator={false}
                data={[{ id: '', name: t('common.none') }, ...locations]}
                keyExtractor={(item) => item.id}
                renderItem={({ item }) => {
                  const isSelectedParent = selectedParentId === (item.id || null);
                  const displayLabel = item.id ? getLocationPath(item.id, locations) : t('common.none');
                  return (
                    <TouchableOpacity
                      style={[
                        styles.chip,
                        { backgroundColor: isSelectedParent ? colors.primary : colors.inputBg, borderColor: isSelectedParent ? colors.primary : colors.border },
                      ]}
                      onPress={() => setSelectedParentId(item.id || null)}
                    >
                      <Text
                        style={{
                          color: isSelectedParent ? '#FFF' : colors.text,
                          fontSize: 13,
                          fontWeight: isSelectedParent ? '700' : '500',
                        }}
                      >
                        {displayLabel}
                      </Text>
                    </TouchableOpacity>
                  );
                }}
              />

              <View style={styles.formButtons}>
                <TouchableOpacity
                  style={[styles.btn, { backgroundColor: colors.inputBg }]}
                  onPress={() => setIsAdding(false)}
                >
                  <Text style={{ color: colors.text }}>{t('common.cancel')}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.btn, { backgroundColor: colors.primary }]}
                  onPress={handleAddLocation}
                >
                  <Text style={{ color: '#FFF', fontWeight: '600' }}>{t('components.LocationManagerModal.saveLocation')}</Text>
                </TouchableOpacity>
              </View>
            </View>
          ) : (
            <>
              <TouchableOpacity
                style={[styles.addBtn, { backgroundColor: colors.primaryLight }]}
                onPress={() => setIsAdding(true)}
              >
                <Text style={{ color: colors.primary, fontWeight: '600' }}>+ {t('locations.addLocation')}</Text>
              </TouchableOpacity>

              <FlatList
                data={locations}
                keyExtractor={(item) => item.id}
                style={{ maxHeight: 350 }}
                renderItem={({ item }) => {
                  const isSelected = selectedLocationId === item.id;
                  const fullPath = getLocationPath(item.id, locations);
                  const subCount = locations.filter(l => l.parentId === item.id).length;
                  return (
                    <TouchableOpacity
                      style={[
                        styles.locationItem,
                        { borderColor: isSelected ? colors.primary : colors.border, backgroundColor: isSelected ? colors.primaryLight : colors.card },
                      ]}
                      onPress={() => {
                        if (onSelectLocation) {
                          onSelectLocation(item.id);
                        }
                        onClose();
                      }}
                    >
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.locationName, { color: colors.text, fontWeight: '700' }]}>📍 {item.name}</Text>
                        <Text style={[styles.subText, { color: colors.textSecondary, marginTop: 2 }]}>
                          Path: {fullPath} {subCount > 0 ? `(${subCount} sub-locations)` : ''}
                        </Text>
                      </View>
                      <TouchableOpacity onPress={() => handleDeleteLocation(item.id, item.name)}>
                        <Text style={{ color: colors.danger, fontSize: 13 }}>{t('common.delete')}</Text>
                      </TouchableOpacity>
                    </TouchableOpacity>
                  );
                }}
              />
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
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  modalContainer: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
    maxHeight: '85%',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
  },
  closeBtn: {
    fontSize: 15,
    fontWeight: '600',
  },
  addBtn: {
    padding: 12,
    borderRadius: 8,
    alignItems: 'center',
    marginBottom: 16,
  },
  locationItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 14,
    borderRadius: 8,
    borderWidth: 1,
    marginBottom: 8,
  },
  locationName: {
    fontSize: 15,
    fontWeight: '600',
  },
  subText: {
    fontSize: 12,
    marginTop: 2,
  },
  addForm: {
    marginVertical: 8,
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
    marginBottom: 12,
    fontSize: 14,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    marginRight: 8,
    marginBottom: 12,
  },
  formButtons: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 12,
    marginTop: 12,
  },
  btn: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 8,
  },
});
