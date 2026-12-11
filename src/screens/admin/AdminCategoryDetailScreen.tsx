import React, { useCallback, useLayoutEffect, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, Alert, ActivityIndicator } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Plus, Trash2, Pencil, Wand2, Layers } from 'lucide-react-native';
import { useAuth } from '../../context/AuthContext';
import { fetchCategories, createSection, updateSection, deleteSection, translateTexts, updateCategory } from '../../api/admin';
import { Category, CategorySection } from '../../types';
import {
  Card, CardHeader, TextField, Button, FieldLabel, EmptyState, Sheet, LoadingScreen, IconButton, useAdminSurface,
} from '../../components/admin/ui';
import type { AdminMoreStackParamList } from '../../navigation/AdminNavigator';

type Props = NativeStackScreenProps<AdminMoreStackParamList, 'CategoryDetail'>;

const splitList = (text: string) => text.split(',').map((i) => i.trim()).filter(Boolean);
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

const AdminCategoryDetailScreen: React.FC<Props> = ({ route, navigation }) => {
  const { categoryId } = route.params;
  const { token } = useAuth();
  const s = useAdminSurface();
  const [category, setCategory] = useState<Category | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  // Section sheet
  const [sectionSheetOpen, setSectionSheetOpen] = useState(false);
  const [editingSection, setEditingSection] = useState<CategorySection | null>(null);
  const [title, setTitle] = useState('');
  const [titleKin, setTitleKin] = useState('');
  const [itemsText, setItemsText] = useState('');
  const [itemsKinText, setItemsKinText] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [isTranslating, setIsTranslating] = useState(false);

  // Rename sheet
  const [renameOpen, setRenameOpen] = useState(false);
  const [renameName, setRenameName] = useState('');
  const [renameKin, setRenameKin] = useState('');
  const [isRenaming, setIsRenaming] = useState(false);

  const load = useCallback(async () => {
    const { categories } = await fetchCategories();
    setCategory(categories.find((c) => c.id === categoryId) ?? null);
  }, [categoryId]);

  useFocusEffect(useCallback(() => { load().catch(() => {}).finally(() => setIsLoading(false)); }, [load]));

  const openRename = useCallback(() => {
    if (!category) return;
    setRenameName(category.name);
    setRenameKin(category.nameKin ?? '');
    setRenameOpen(true);
  }, [category]);

  useLayoutEffect(() => {
    navigation.setOptions({
      title: category?.name ?? 'Category',
      headerRight: category
        ? () => (
          <TouchableOpacity onPress={openRename} hitSlop={8} accessibilityLabel="Rename category" style={{ paddingHorizontal: 4 }}>
            <Text style={{ fontSize: 15, fontWeight: '600', color: s.accent }}>Rename</Text>
          </TouchableOpacity>
        )
        : undefined,
    });
  }, [navigation, category, openRename, s.accent]);

  const handleRename = async () => {
    if (!token || !category) return;
    if (!renameName.trim()) {
      Alert.alert('Name required', 'The category needs a name.');
      return;
    }
    setIsRenaming(true);
    try {
      await updateCategory(category.id, { name: renameName.trim(), nameKin: renameKin.trim() || undefined }, token);
      setRenameOpen(false);
      await load();
    } catch (e) {
      Alert.alert('Could not rename', e instanceof Error ? e.message : 'Please try again.');
    } finally {
      setIsRenaming(false);
    }
  };

  const openNewSection = () => {
    setEditingSection(null);
    setTitle('');
    setTitleKin('');
    setItemsText('');
    setItemsKinText('');
    setSectionSheetOpen(true);
  };

  const openEditSection = (sec: CategorySection) => {
    setEditingSection(sec);
    setTitle(sec.title);
    setTitleKin(sec.titleKin ?? '');
    setItemsText(sec.items.join(', '));
    setItemsKinText((sec.itemsKin ?? []).join(', '));
    setSectionSheetOpen(true);
  };

  // Translates the title + every item in one batch, then lets the admin review before saving
  // (same "suggest, then edit" flow as the website - suggestions are never auto-saved).
  const handleSuggestTranslation = async () => {
    if (!token || !title.trim()) {
      Alert.alert('Enter a title first', 'Type the section title before asking for suggestions.');
      return;
    }
    const items = splitList(itemsText);
    setIsTranslating(true);
    try {
      const { translations } = await translateTexts([title.trim(), ...items], token);
      const [titleTranslation, ...itemTranslations] = translations;
      if (titleTranslation) setTitleKin(titleTranslation);
      if (items.length > 0) setItemsKinText(itemTranslations.map((t, i) => t ?? items[i]).join(', '));
      if (!titleTranslation && itemTranslations.every((t) => !t)) {
        Alert.alert('No suggestions available', 'Please type the Kinyarwanda text yourself.');
      }
    } catch (e) {
      Alert.alert('Could not get suggestions', e instanceof Error ? e.message : 'Please try again.');
    } finally {
      setIsTranslating(false);
    }
  };

  const handleSaveSection = async () => {
    if (!token) return;
    if (!title.trim()) {
      Alert.alert('Title required', 'Give the section a title, e.g. “Gaming Gear”.');
      return;
    }
    const payload = { title: title.trim(), titleKin: titleKin.trim() || undefined, items: splitList(itemsText), itemsKin: splitList(itemsKinText) };
    setIsSaving(true);
    try {
      if (editingSection) await updateSection(categoryId, editingSection.id, payload, token);
      else await createSection(categoryId, payload, token);
      setSectionSheetOpen(false);
      await load();
    } catch (e) {
      Alert.alert('Could not save section', e instanceof Error ? e.message : 'Please try again.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteSection = (sec: CategorySection) => {
    Alert.alert('Delete section?', `"${sec.title}" and its ${plural(sec.items.length, 'sub-category')} will be removed.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete', style: 'destructive', onPress: async () => {
          if (!token) return;
          try {
            await deleteSection(categoryId, sec.id, token);
            await load();
          } catch (e) {
            Alert.alert('Could not delete section', e instanceof Error ? e.message : 'Please try again.');
          }
        },
      },
    ]);
  };

  if (isLoading) return <LoadingScreen />;
  if (!category) {
    return (
      <View style={{ flex: 1, backgroundColor: s.canvas }}>
        <EmptyState icon={Layers} title="Category not found" description="It may have been deleted." />
      </View>
    );
  }

  const totalItems = category.sections.reduce((n, sec) => n + sec.items.length, 0);

  return (
    <>
      <ScrollView style={{ flex: 1, backgroundColor: s.canvas }} contentContainerStyle={{ padding: 16, paddingBottom: 40, gap: 12 }}>
        <Card>
          <Text style={{ fontSize: 18, fontWeight: '700', color: s.title }}>{category.name}</Text>
          {category.nameKin ? <Text style={{ fontSize: 13.5, color: s.muted, marginTop: 2 }}>{category.nameKin}</Text> : null}
          <Text style={{ fontSize: 13, color: s.faint, marginTop: 6 }}>
            {plural(category.sections.length, 'section')} · {plural(totalItems, 'sub-category')}
          </Text>
          <Button label="Add section" icon={Plus} onPress={openNewSection} style={{ marginTop: 14 }} />
        </Card>

        {category.sections.length === 0 ? (
          <Card>
            <EmptyState compact icon={Layers} title="No sections yet" description="Add a section (e.g. “Gaming Gear”) with the sub-categories under it." />
          </Card>
        ) : (
          category.sections.map((sec) => (
            <Card key={sec.id}>
              <CardHeader
                title={sec.title}
                description={[sec.titleKin, plural(sec.items.length, 'sub-category')].filter(Boolean).join(' · ')}
                style={{ marginBottom: sec.items.length ? 12 : 0 }}
                actions={
                  <>
                    <IconButton icon={Pencil} label={`Edit ${sec.title}`} onPress={() => openEditSection(sec)} size={34} />
                    <IconButton icon={Trash2} label={`Delete ${sec.title}`} variant="danger" onPress={() => handleDeleteSection(sec)} size={34} />
                  </>
                }
              />
              {sec.items.length > 0 ? (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                  {sec.items.map((item, i) => (
                    <View key={`${item}-${i}`} style={{ backgroundColor: s.subtle, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 }}>
                      <Text style={{ fontSize: 12.5, color: s.body, fontWeight: '500' }}>{item}</Text>
                    </View>
                  ))}
                </View>
              ) : null}
            </Card>
          ))
        )}
      </ScrollView>

      <Sheet
        visible={sectionSheetOpen}
        onClose={() => setSectionSheetOpen(false)}
        title={editingSection ? 'Edit section' : 'New section'}
        description={`In ${category.name}`}
        footer={
          <>
            <Button label="Cancel" variant="secondary" onPress={() => setSectionSheetOpen(false)} style={{ flex: 1 }} />
            <Button label={editingSection ? 'Save' : 'Add section'} onPress={handleSaveSection} loading={isSaving} style={{ flex: 1 }} />
          </>
        }
      >
        <FieldLabel>Title</FieldLabel>
        <TextField value={title} onChangeText={setTitle} placeholder="e.g. Gaming Gear" />
        <FieldLabel hint="Separate them with commas.">Sub-categories</FieldLabel>
        <TextField value={itemsText} onChangeText={setItemsText} placeholder="Mice, Keyboards, Headsets" multiline style={{ minHeight: 72, textAlignVertical: 'top' }} />

        <View style={{ marginTop: 16, paddingTop: 4, borderTopWidth: 1, borderTopColor: s.divider }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 10 }}>
            <Text style={{ fontSize: 13, fontWeight: '700', color: s.title }}>Kinyarwanda</Text>
            <TouchableOpacity onPress={handleSuggestTranslation} disabled={isTranslating} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, padding: 4 }}>
              {isTranslating ? <ActivityIndicator size="small" color={s.accent} /> : <Wand2 size={14} color={s.accent} />}
              <Text style={{ fontSize: 13, fontWeight: '600', color: s.accent }}>Suggest</Text>
            </TouchableOpacity>
          </View>
          <FieldLabel>Title</FieldLabel>
          <TextField value={titleKin} onChangeText={setTitleKin} placeholder="e.g. Ibikoresho by'Imikino" />
          <FieldLabel hint="Same order as above, separated by commas.">Sub-categories</FieldLabel>
          <TextField value={itemsKinText} onChangeText={setItemsKinText} placeholder="Ikintu cya mbere, Ikintu cya kabiri" multiline style={{ minHeight: 72, textAlignVertical: 'top' }} />
        </View>
      </Sheet>

      <Sheet
        visible={renameOpen}
        onClose={() => setRenameOpen(false)}
        title="Rename category"
        footer={
          <>
            <Button label="Cancel" variant="secondary" onPress={() => setRenameOpen(false)} style={{ flex: 1 }} />
            <Button label="Save" onPress={handleRename} loading={isRenaming} style={{ flex: 1 }} />
          </>
        }
      >
        <FieldLabel>Name</FieldLabel>
        <TextField value={renameName} onChangeText={setRenameName} placeholder="New category name" />
        <FieldLabel hint="Optional">Kinyarwanda name</FieldLabel>
        <TextField value={renameKin} onChangeText={setRenameKin} placeholder="e.g. Ikoranabuhanga" />
      </Sheet>
    </>
  );
};

export default AdminCategoryDetailScreen;
