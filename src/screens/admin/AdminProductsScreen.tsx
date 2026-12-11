import React, { useCallback, useMemo, useState } from 'react';
import { View, Text, FlatList, Pressable, Image, RefreshControl, Alert, ActivityIndicator } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import * as DocumentPicker from 'expo-document-picker';
import * as Sharing from 'expo-sharing';
import { File, Paths } from 'expo-file-system';
import { Plus, Download, Upload, Package, ImageIcon, ChevronRight } from 'lucide-react-native';
import { useAuth } from '../../context/AuthContext';
import { fetchProducts, fetchCategories, exportProductsCsv, importProductsCsv } from '../../api/admin';
import { Product, Category } from '../../types';
import { getProductThumbnail } from '../../utils/productImage';
import {
  ScreenHeader, SearchField, Tabs, SegmentedControl, Badge, EmptyState, LoadingScreen, Button, IconButton,
  useAdminSurface, formatRwf,
} from '../../components/admin/ui';
import type { AdminProductsStackParamList } from '../../navigation/AdminNavigator';

type Props = NativeStackScreenProps<AdminProductsStackParamList, 'ProductsList'>;
type StockFilter = 'all' | 'in' | 'low' | 'out';

/** Same 3 tiers as the website's admin (out / under 10 / in stock). */
const stockTier = (stock: number): 'out' | 'low' | 'in' => (stock <= 0 ? 'out' : stock < 10 ? 'low' : 'in');

const StockBadge: React.FC<{ stock: number }> = ({ stock }) => {
  const tier = stockTier(stock);
  if (tier === 'out') return <Badge tone="red" dot>Out of stock</Badge>;
  if (tier === 'low') return <Badge tone="amber" dot>{`${stock} left`}</Badge>;
  return <Badge tone="green" dot>{`${stock} in stock`}</Badge>;
};

const AdminProductsScreen: React.FC<Props> = ({ navigation }) => {
  const { token } = useAuth();
  const s = useAdminSurface();
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [query, setQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<string>('__all');
  const [stockFilter, setStockFilter] = useState<StockFilter>('all');
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [isImporting, setIsImporting] = useState(false);

  const load = useCallback(async () => {
    const [{ products: fetched }, { categories: fetchedCategories }] = await Promise.all([fetchProducts(), fetchCategories()]);
    setProducts(fetched);
    setCategories(fetchedCategories);
  }, []);

  useFocusEffect(
    useCallback(() => {
      load().catch(() => {}).finally(() => setIsLoading(false));
    }, [load])
  );

  const handleRefresh = async () => {
    setIsRefreshing(true);
    await load().catch(() => {});
    setIsRefreshing(false);
  };

  const handleExportCsv = async () => {
    if (!token) return;
    setIsExporting(true);
    try {
      const csv = await exportProductsCsv(token);
      const file = new File(Paths.cache, `kuisoko-products-${Date.now()}.csv`);
      file.write(csv);
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(file.uri, { mimeType: 'text/csv', dialogTitle: 'Products export' });
      }
    } catch (e) {
      Alert.alert('Could not export', e instanceof Error ? e.message : 'Please try again.');
    } finally {
      setIsExporting(false);
    }
  };

  const handleImportCsv = async () => {
    if (!token) return;
    const result = await DocumentPicker.getDocumentAsync({ type: ['text/csv', 'text/comma-separated-values', '*/*'], copyToCacheDirectory: true });
    if (result.canceled) return;
    const asset = result.assets[0];
    setIsImporting(true);
    try {
      const summary = await importProductsCsv(asset.uri, asset.name, token);
      const errorText = summary.errors.length > 0
        ? `\n\n${summary.errors.length} row(s) had errors:\n${summary.errors.slice(0, 5).map((e) => `Row ${e.row}: ${e.message}`).join('\n')}`
        : '';
      Alert.alert('CSV import results', `${summary.created} created · ${summary.updated} updated${errorText}`);
      await load();
    } catch (e) {
      Alert.alert('Could not import', e instanceof Error ? e.message : 'Please try again.');
    } finally {
      setIsImporting(false);
    }
  };

  const stats = useMemo(() => {
    let low = 0, out = 0;
    for (const p of products) {
      const t = stockTier(p.stock);
      if (t === 'low') low++;
      else if (t === 'out') out++;
    }
    return { low, out };
  }, [products]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return products.filter((p) => {
      if (activeCategory !== '__all' && p.category !== activeCategory) return false;
      if (stockFilter !== 'all' && stockTier(p.stock) !== stockFilter) return false;
      if (q && !(
        p.name.toLowerCase().includes(q) ||
        (p.subCategory || '').toLowerCase().includes(q) ||
        p.id.toLowerCase().includes(q)
      )) return false;
      return true;
    });
  }, [products, activeCategory, stockFilter, query]);

  if (isLoading) return <LoadingScreen />;

  const filtered = !!query.trim() || activeCategory !== '__all' || stockFilter !== 'all';

  return (
    <View style={{ flex: 1, backgroundColor: s.canvas }}>
      <FlatList
        data={visible}
        keyExtractor={(p) => p.id}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={{ paddingBottom: 24 }}
        refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={handleRefresh} tintColor={s.primary} />}
        ListHeaderComponent={
          <>
            <ScreenHeader
              description={`${products.length} products · ${stats.low} low on stock · ${stats.out} out of stock`}
              actions={
                <>
                  <IconButton icon={isExporting ? () => <ActivityIndicator size="small" color={s.body} /> : Download} label="Export products as CSV" onPress={handleExportCsv} disabled={isExporting} />
                  <IconButton icon={isImporting ? () => <ActivityIndicator size="small" color={s.body} /> : Upload} label="Import products from CSV" onPress={handleImportCsv} disabled={isImporting} />
                </>
              }
            >
              <Button label="Add product" icon={Plus} onPress={() => navigation.navigate('ProductForm', {})} />
              <SearchField value={query} onChangeText={setQuery} placeholder="Search by name, sub-category or SKU" />
              {categories.length > 0 ? (
                <Tabs
                  value={activeCategory}
                  onChange={setActiveCategory}
                  items={['__all', ...categories.map((c) => c.name)].map((c) => ({
                    value: c,
                    label: c === '__all' ? 'All products' : c,
                    count: c === '__all' ? products.length : products.filter((p) => p.category === c).length,
                  }))}
                />
              ) : null}
            </ScreenHeader>
            <View style={{ paddingHorizontal: 16, paddingTop: 14, paddingBottom: 8, gap: 8 }}>
              <SegmentedControl
                stretch
                value={stockFilter}
                onChange={setStockFilter}
                options={[
                  { value: 'all', label: 'All stock' },
                  { value: 'in', label: 'In stock' },
                  { value: 'low', label: 'Low', count: stats.low, countColor: '#f59e0b' },
                  { value: 'out', label: 'Out', count: stats.out, countColor: '#f43f5e' },
                ]}
              />
              <Text style={{ fontSize: 12.5, color: s.muted }}>{visible.length} {visible.length === 1 ? 'product' : 'products'}</Text>
            </View>
          </>
        }
        ListEmptyComponent={
          <EmptyState
            icon={Package}
            title={filtered ? 'No products match' : 'No products yet'}
            description={filtered ? 'Try another category, stock filter or search.' : 'Add your first product to start selling.'}
            action={
              filtered
                ? <Button size="sm" variant="secondary" label="Clear filters" onPress={() => { setQuery(''); setActiveCategory('__all'); setStockFilter('all'); }} />
                : <Button size="sm" label="Add product" icon={Plus} onPress={() => navigation.navigate('ProductForm', {})} />
            }
          />
        }
        renderItem={({ item }) => {
          const discount = item.discount || 0;
          const thumb = item.images?.length ? getProductThumbnail(item) ?? item.images[0] : null;
          const colorsCount = new Set((item.variants || []).map((v) => v.color).filter(Boolean)).size;
          const sizesCount = new Set((item.variants || []).map((v) => v.size).filter(Boolean)).size;
          const variantText = [colorsCount ? `${colorsCount} colour${colorsCount === 1 ? '' : 's'}` : '', sizesCount ? `${sizesCount} size${sizesCount === 1 ? '' : 's'}` : ''].filter(Boolean).join(' · ');
          return (
            <Pressable
              onPress={() => navigation.navigate('ProductForm', { productId: item.id })}
              style={({ pressed }) => ({
                marginHorizontal: 16,
                marginBottom: 10,
                flexDirection: 'row',
                gap: 12,
                backgroundColor: s.card,
                borderRadius: 14,
                borderWidth: 1,
                borderColor: s.border,
                padding: 12,
                opacity: pressed ? 0.85 : 1,
              })}
              accessibilityRole="button"
              accessibilityLabel={`Edit ${item.name}`}
            >
              <View style={{ width: 64, height: 64, borderRadius: 12, backgroundColor: s.canvas, borderWidth: 1, borderColor: s.divider, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
                {thumb ? <Image source={{ uri: thumb }} style={{ width: 60, height: 60 }} resizeMode="contain" /> : <ImageIcon size={20} color={s.faint} />}
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={{ fontSize: 14, fontWeight: '600', color: s.title }} numberOfLines={2}>{item.name}</Text>
                <Text style={{ fontSize: 12.5, color: s.muted, marginTop: 2 }}>
                  {[item.category, item.subCategory].filter(Boolean).join(' · ')}
                  {variantText ? ` · ${variantText}` : ''}
                </Text>
                <View style={{ marginTop: 8, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
                  <Text style={{ fontSize: 14.5, fontWeight: '700', color: s.title, fontVariant: ['tabular-nums'] }}>{formatRwf(item.price * (1 - discount / 100))}</Text>
                  {discount > 0 ? (
                    <Text style={{ fontSize: 12, color: s.faint, textDecorationLine: 'line-through' }}>{formatRwf(item.price)}</Text>
                  ) : null}
                  {discount > 0 ? <Text style={{ fontSize: 12, fontWeight: '600', color: s.danger }}>−{discount}%</Text> : null}
                </View>
                <View style={{ marginTop: 6 }}><StockBadge stock={item.stock} /></View>
              </View>
              <ChevronRight size={16} color={s.faint} style={{ alignSelf: 'center' }} />
            </Pressable>
          );
        }}
      />
    </View>
  );
};

export default AdminProductsScreen;
