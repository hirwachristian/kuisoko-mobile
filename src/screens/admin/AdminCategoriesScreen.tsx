import React, { useCallback, useState } from 'react';
import { View, Text, FlatList, Pressable, Alert, ActivityIndicator, TouchableOpacity, RefreshControl } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Plus, ChevronRight, Trash2, Wand2, FolderTree } from 'lucide-react-native';
import { useAuth } from '../../context/AuthContext';
import { fetchCategories, createCategory, deleteCategory, translateTexts } from '../../api/admin';
import { Category } from '../../types';
import {
  ScreenHeader, EmptyState, TextField, Button, FieldLabel, Sheet, LoadingScreen, IconChip, useAdminSurface,
} from '../../components/admin/ui';
import type { AdminMoreStackParamList } from '../../navigation/AdminNavigator';

type Props = NativeStackScreenProps<AdminMoreStackParamList, 'Categories'>;

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

const AdminCategoriesScreen: React.FC<Props> = ({ navigation }) => {
  const { token } = useAuth();
  const s = useAdminSurface();
  const [categories, setCategories] = useState<Category[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newNameKin, setNewNameKin] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [isTranslating, setIsTranslating] = useState(false);

  const load = useCallback(async () => {
    const { categories: fetched } = await fetchCategories();
    setCategories(fetched);
  }, []);

  useFocusEffect(useCallback(() => { load().catch(() => {}).finally(() => setIsLoading(false)); }, [load]));

  const handleRefresh = async () => {
    setIsRefreshing(true);
    await load().catch(() => {});
    setIsRefreshing(false);
  };

  const closeSheet = () => {
    setSheetOpen(false);
    setNewName('');
    setNewNameKin('');
  };

  const handleCreate = async () => {
    if (!token) return;
    if (!newName.trim()) {
      Alert.alert('Name required', 'Give the category a name first.');
      return;
    }
    setIsSaving(true);
    try {
      await createCategory({ name: newName.trim(), nameKin: newNameKin.trim() || undefined }, token);
      closeSheet();
      await load();
    } catch (e) {
      Alert.alert('Could not create category', e instanceof Error ? e.message : 'Please try again.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleSuggestTranslation = async () => {
    if (!token || !newName.trim()) {
      Alert.alert('Enter a name first', 'Type the category name before asking for a suggestion.');
      return;
    }
    setIsTranslating(true);
    try {
      const { translations } = await translateTexts([newName.trim()], token);
      if (translations[0]) setNewNameKin(translations[0]);
      else Alert.alert('No suggestion available', 'Please type the Kinyarwanda name yourself.');
    } catch (e) {
      Alert.alert('Could not get a suggestion', e instanceof Error ? e.message : 'Please try again.');
    } finally {
      setIsTranslating(false);
    }
  };

  const handleDelete = (cat: Category) => {
    Alert.alert(
      'Delete category?',
      `"${cat.name}" and its ${plural(cat.sections.length, 'section')} will be removed from the shop menu. Products keep their data.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete', style: 'destructive', onPress: async () => {
            if (!token) return;
            try {
              await deleteCategory(cat.id, token);
              await load();
            } catch (e) {
              Alert.alert('Could not delete category', e instanceof Error ? e.message : 'Please try again.');
            }
          },
        },
      ]
    );
  };

  if (isLoading) return <LoadingScreen />;

  const totalSections = categories.reduce((n, c) => n + c.sections.length, 0);
  const totalItems = categories.reduce((n, c) => n + c.sections.reduce((m, sec) => m + sec.items.length, 0), 0);

  return (
    <View style={{ flex: 1, backgroundColor: s.canvas }}>
      <FlatList
        data={categories}
        keyExtractor={(c) => c.id}
        contentContainerStyle={{ paddingBottom: 24 }}
        refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={handleRefresh} tintColor={s.primary} />}
        ListHeaderComponent={
          <View style={{ marginBottom: 14 }}>
            <ScreenHeader description={`${plural(categories.length, 'category')} · ${plural(totalSections, 'section')} · ${plural(totalItems, 'sub-category')} shoppers can browse`}>
              <Button label="Add category" icon={Plus} onPress={() => setSheetOpen(true)} />
            </ScreenHeader>
          </View>
        }
        ListEmptyComponent={
          <EmptyState
            icon={FolderTree}
            title="No categories yet"
            description="Categories group your products in the shop menu. Add your first one to get started."
          />
        }
        renderItem={({ item }) => {
          const itemCount = item.sections.reduce((n, sec) => n + sec.items.length, 0);
          return (
            <Pressable
              onPress={() => navigation.navigate('CategoryDetail', { categoryId: item.id })}
              style={({ pressed }) => ({
                marginHorizontal: 16,
                marginBottom: 10,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 12,
                backgroundColor: s.card,
                borderRadius: 14,
                borderWidth: 1,
                borderColor: s.border,
                padding: 14,
                opacity: pressed ? 0.85 : 1,
              })}
              accessibilityRole="button"
              accessibilityLabel={`Open ${item.name}`}
            >
              <IconChip icon={FolderTree} tone="green" size={38} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={{ fontSize: 15, fontWeight: '600', color: s.title }}>{item.name}</Text>
                {item.nameKin ? <Text style={{ fontSize: 12.5, color: s.muted, marginTop: 1 }}>{item.nameKin}</Text> : null}
                <Text style={{ fontSize: 12.5, color: s.faint, marginTop: 3 }}>
                  {plural(item.sections.length, 'section')} · {plural(itemCount, 'sub-category')}
                </Text>
              </View>
              <TouchableOpacity onPress={() => handleDelete(item)} hitSlop={8} style={{ padding: 6 }} accessibilityLabel={`Delete ${item.name}`}>
                <Trash2 size={17} color={s.faint} />
              </TouchableOpacity>
              <ChevronRight size={17} color={s.faint} />
            </Pressable>
          );
        }}
      />

      <Sheet
        visible={sheetOpen}
        onClose={closeSheet}
        title="New category"
        description="It appears in the shop menu once it has products."
        footer={
          <>
            <Button label="Cancel" variant="secondary" onPress={closeSheet} style={{ flex: 1 }} />
            <Button label="Create" onPress={handleCreate} loading={isSaving} style={{ flex: 1 }} />
          </>
        }
      >
        <FieldLabel>Name</FieldLabel>
        <TextField value={newName} onChangeText={setNewName} placeholder="Category name" autoFocus />
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' }}>
          <FieldLabel hint="Optional. Shown when the shop is in Kinyarwanda.">Kinyarwanda name</FieldLabel>
          <TouchableOpacity
            onPress={handleSuggestTranslation}
            disabled={isTranslating}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 5, borderRadius: 8, marginBottom: 6 }}
          >
            {isTranslating ? <ActivityIndicator size="small" color={s.accent} /> : <Wand2 size={14} color={s.accent} />}
            <Text style={{ fontSize: 13, fontWeight: '600', color: s.accent }}>Suggest</Text>
          </TouchableOpacity>
        </View>
        <TextField value={newNameKin} onChangeText={setNewNameKin} placeholder="e.g. Ikoranabuhanga" />
      </Sheet>
    </View>
  );
};

export default AdminCategoriesScreen;
