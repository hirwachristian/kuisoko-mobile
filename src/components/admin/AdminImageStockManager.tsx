import React, { useState } from 'react';
import { View, Text, Image, StyleSheet, TouchableOpacity } from 'react-native';
import { AlertTriangle, Plus, Check } from 'lucide-react-native';
import { AppColors } from '../../theme';
import { useAppTheme } from '../../context/ThemeContext';
import { ProductVariant } from '../../types';
import { TextField } from './ui';

const newId = () => `${Date.now()}-${Math.random().toString(36).slice(2)}`;

interface AdminImageStockManagerProps {
  images: string[];
  /** The product's full variant list - filtered internally to just this product's image-stock
   * rows (imageUrl set); color/size rows are passed straight through untouched on every change,
   * so this and AdminVariantManager can safely share one flat array. */
  variants: ProductVariant[];
  onChange: (variants: ProductVariant[]) => void;
  /** The product's own overall stock count - image stock is a breakdown of it, same rule as
   * color/size variants. */
  productStock: number;
}

// Ports frontend/components/AdminImageStockManager.tsx 1:1 - an alternative to color/size
// variants for a product that isn't meant to vary by either, but still has several photos worth
// stocking separately. Picking a photo on the product page is the "selection", UNLESS a given
// photo also has sizes checked under it (below), in which case that one photo comes in more than
// one size, each with its own stock.
const AdminImageStockManager: React.FC<AdminImageStockManagerProps> = ({ images, variants, onChange, productStock }) => {
  const { colors } = useAppTheme();
  const styles = createStyles(colors);
  const [newSizeName, setNewSizeName] = useState('');
  const [newSizeStock, setNewSizeStock] = useState('');
  const [newSizeError, setNewSizeError] = useState('');
  // A size not yet checked on ANY photo has no variant row to live on yet - held here purely so
  // it shows up as a checkbox (with its intended starting stock) before its first photo is picked.
  const [pendingSizes, setPendingSizes] = useState<{ name: string; stock: number }[]>([]);

  if (images.length === 0) return null;

  // A row only belongs to this per-image-stock system when it's PURELY that - imageUrl set with
  // no color and no size at all (a photo's own base stock/price). A row that also has a size (a
  // size checked for this specific photo, below) stays alongside it, keyed by the same imageUrl.
  const otherVariants = variants.filter((v) => !v.imageUrl || (v.color ?? '').trim());
  const imageVariants = variants.filter((v) => v.imageUrl && !(v.color ?? '').trim());
  const baseVariants = imageVariants.filter((v) => !(v.size ?? '').trim());
  const baseVariantForImage = (url: string) => baseVariants.find((v) => v.imageUrl === url);

  // Every distinct size checked on any photo, in first-appearance order - shared across all
  // photos, so a size only needs to be created once and can then be checked on several photos,
  // each getting its own independent stock (see togglePhotoSize below).
  const uniqueSizes: string[] = [];
  imageVariants.forEach((v) => {
    const size = (v.size ?? '').trim();
    if (size && !uniqueSizes.includes(size)) uniqueSizes.push(size);
  });
  const allSizeNames = [...uniqueSizes, ...pendingSizes.map((p) => p.name).filter((n) => !uniqueSizes.includes(n))];

  const photoSizeVariants = (url: string) => imageVariants.filter((v) => v.imageUrl === url && (v.size ?? '').trim());

  const setImageStock = (url: string, stock: number) => {
    const existing = baseVariantForImage(url);
    const updated = existing
      ? imageVariants.map((v) => (v.id === existing.id ? { ...v, stock } : v))
      : [...imageVariants, { id: newId(), sku: '', color: '', size: '', imageUrl: url, price: 0, stock }];
    onChange([...otherVariants, ...updated]);
  };

  // A photo left at price 0 means "no override - use the product's own price", same convention as
  // AdminVariantManager's color/size price - not that the photo is free.
  const setImagePrice = (url: string, price: number) => {
    const existing = baseVariantForImage(url);
    const updated = existing
      ? imageVariants.map((v) => (v.id === existing.id ? { ...v, price } : v))
      : [...imageVariants, { id: newId(), sku: '', color: '', size: '', imageUrl: url, price, stock: 0 }];
    onChange([...otherVariants, ...updated]);
  };

  const updateSizeVariant = (id: string, stock: number) => {
    onChange(variants.map((v) => (v.id === id ? { ...v, stock } : v)));
  };

  // Creates a brand-new size, not yet checked on any photo - the counterpart to
  // AdminVariantManager's addSizeWithStock, for a product using per-image stock instead of
  // colors/sizes. It only becomes real stock once checked on a photo below.
  const addNewSize = () => {
    const size = newSizeName.trim();
    if (!size) return;
    if (uniqueSizes.includes(size)) {
      setNewSizeError(`"${size}" already exists below - check it on a photo instead.`);
      return;
    }
    setNewSizeError('');
    setNewSizeName('');
    const stock = newSizeStock.trim() === '' ? 0 : parseInt(newSizeStock, 10) || 0;
    setNewSizeStock('');
    setPendingSizes((prev) => [...prev, { name: size, stock }]);
  };

  // Checking a size for a photo creates its own independently-stocked row for that (photo, size)
  // pair; unchecking removes just that row. Once a photo has one or more sizes checked, its own
  // "Stock for this photo" becomes a cap those sizes' stock can't exceed, rather than being itself
  // directly sellable - a shopper must then pick one of its sizes to buy it.
  const togglePhotoSize = (size: string, url: string) => {
    const existing = imageVariants.find((v) => v.imageUrl === url && (v.size ?? '').trim() === size);
    if (existing) {
      onChange(variants.filter((v) => v.id !== existing.id));
      return;
    }
    const pending = pendingSizes.find((p) => p.name === size);
    onChange([...variants, { id: newId(), sku: '', color: '', size, imageUrl: url, price: 0, stock: pending?.stock ?? 0 }]);
    if (pending) setPendingSizes((prev) => prev.filter((p) => p.name !== size));
  };

  const totalImageStock = baseVariants.reduce((sum, v) => sum + (v.stock || 0), 0);
  const overAllocated = imageVariants.length > 0 && totalImageStock > productStock;

  return (
    <View>
      <View style={styles.headerRow}>
        <Text style={styles.hint}>
          Use this instead of colors/sizes above if this product isn't meant to vary by either, but each photo should still have its own stock and, if you want, its own price - and, optionally, its own sizes too (a photo can come in more than one size, each independently stocked). Leave stock at 0 to skip a photo; leave price at 0 to use the product's own price for that photo.
        </Text>
        {imageVariants.length > 0 && (
          <View style={[styles.stockBadge, overAllocated && styles.stockBadgeError]}>
            {overAllocated && <AlertTriangle size={11} color={colors.rose600} />}
            <Text style={[styles.stockBadgeText, overAllocated && styles.stockBadgeTextError]}>
              {totalImageStock} / {productStock} stock allocated
            </Text>
          </View>
        )}
      </View>
      {overAllocated && (
        <Text style={styles.overAllocatedHint}>
          Per-image stock adds up to more than the product's total stock ({productStock}). Lower some image stock, or raise the product's total stock above, before saving.
        </Text>
      )}

      <View style={styles.addSizeRow}>
        <TextField
          style={{ flex: 1 }}
          value={newSizeName}
          onChangeText={(t) => { setNewSizeName(t); setNewSizeError(''); }}
          placeholder="New size (optional), e.g. 40 or L"
        />
        <TextField style={styles.newSizeStockInput} value={newSizeStock} onChangeText={setNewSizeStock} placeholder="Stock" keyboardType="numeric" />
        <TouchableOpacity style={styles.addSizeButton} onPress={addNewSize}>
          <Plus size={16} color={colors.slate700} />
          <Text style={styles.addSizeButtonText}>Add size</Text>
        </TouchableOpacity>
      </View>
      {!!newSizeError && <Text style={styles.overAllocatedHint}>{newSizeError}</Text>}

      {images.map((url) => {
        const base = baseVariantForImage(url);
        const stock = base?.stock ?? 0;
        const price = base?.price ?? 0;
        const sizesHere = photoSizeVariants(url);
        const hasSizes = sizesHere.length > 0;
        const allocated = sizesHere.reduce((sum, v) => sum + (v.stock || 0), 0);
        const photoOverAllocated = hasSizes && allocated > stock;
        return (
          <View key={url} style={styles.card}>
            <View style={styles.row}>
              <Image source={{ uri: url }} style={styles.thumb} />
              <View style={{ flex: 1, gap: 6, flexDirection: 'row' }}>
                <View style={{ flex: 1, gap: 6 }}>
                  <Text style={styles.fieldLabel}>{hasSizes ? 'Stock for this photo (cap for its sizes)' : 'Stock for this photo'}</Text>
                  <TextField
                    value={stock ? String(stock) : ''}
                    onChangeText={(t) => setImageStock(url, Number(t) || 0)}
                    placeholder="0"
                    keyboardType="numeric"
                  />
                  {!hasSizes && stock > 0 && <Text style={styles.customBadge}>{stock} in stock</Text>}
                  {hasSizes && (
                    <Text style={[styles.customBadge, photoOverAllocated && styles.customBadgeError]}>
                      {allocated} / {stock} allocated to sizes
                    </Text>
                  )}
                </View>
                <View style={{ flex: 1, gap: 6 }}>
                  <Text style={styles.fieldLabel}>Price for this photo</Text>
                  <TextField
                    value={price ? String(price) : ''}
                    onChangeText={(t) => setImagePrice(url, Number(t) || 0)}
                    placeholder="Same as product"
                    keyboardType="numeric"
                  />
                  {price > 0 && <Text style={styles.customBadge}>overrides base price</Text>}
                </View>
              </View>
            </View>

            {photoOverAllocated && (
              <Text style={styles.photoOverAllocatedHint}>
                This photo's sizes add up to more than its own stock ({stock}) above. Lower a size's stock, or raise this photo's stock, before saving.
              </Text>
            )}

            {allSizeNames.length > 0 && (
              <View style={styles.sizeCheckboxWrap}>
                {allSizeNames.map((size) => {
                  const variant = sizesHere.find((v) => (v.size ?? '').trim() === size);
                  const checked = !!variant;
                  return (
                    <View key={size} style={styles.sizeCheckboxRow}>
                      <TouchableOpacity style={styles.sizeCheckboxTouchable} onPress={() => togglePhotoSize(size, url)}>
                        <View style={[styles.sizeCheckbox, checked && styles.sizeCheckboxChecked]}>
                          {checked && <Check size={12} color={colors.white} strokeWidth={3} />}
                        </View>
                        <Text style={styles.sizeCheckboxLabel}>{size}</Text>
                      </TouchableOpacity>
                      {checked && variant && (
                        <TextField
                          style={styles.sizeStockInput}
                          value={variant.stock ? String(variant.stock) : ''}
                          onChangeText={(t) => updateSizeVariant(variant.id, Number(t) || 0)}
                          placeholder="0"
                          keyboardType="numeric"
                        />
                      )}
                    </View>
                  );
                })}
              </View>
            )}
          </View>
        );
      })}
    </View>
  );
};

const createStyles = (colors: AppColors) => StyleSheet.create({
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8, marginBottom: 8 },
  hint: { fontSize: 11.5, color: colors.slate600, flex: 1, lineHeight: 16 },
  stockBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: colors.slate100, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  stockBadgeError: { backgroundColor: colors.rose50 },
  stockBadgeText: { fontSize: 11, fontWeight: '800', color: colors.slate600 },
  stockBadgeTextError: { color: colors.rose600 },
  overAllocatedHint: { fontSize: 11.5, color: colors.rose600, marginBottom: 10, lineHeight: 16 },
  addSizeRow: { flexDirection: 'row', gap: 8, marginBottom: 6 },
  newSizeStockInput: { width: 64 },
  addSizeButton: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: colors.slate100, borderRadius: 12, paddingHorizontal: 12, justifyContent: 'center' },
  addSizeButtonText: { fontSize: 12.5, fontWeight: '800', color: colors.slate700 },
  card: { borderWidth: 1, borderColor: colors.slate200, borderRadius: 14, padding: 10, marginBottom: 10, gap: 10 },
  row: { flexDirection: 'row', gap: 10 },
  thumb: { width: 52, height: 52, borderRadius: 10, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.slate100 },
  fieldLabel: { fontSize: 10, fontWeight: '700', color: colors.slate600 },
  customBadge: { fontSize: 10, fontWeight: '800', color: colors.accentText },
  customBadgeError: { color: colors.rose600 },
  photoOverAllocatedHint: { fontSize: 10, color: colors.rose600, lineHeight: 14 },
  sizeCheckboxWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, paddingTop: 8, borderTopWidth: 1, borderTopColor: colors.slate100 },
  sizeCheckboxRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  sizeCheckboxTouchable: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  sizeCheckbox: { width: 18, height: 18, borderRadius: 4, borderWidth: 1.5, borderColor: colors.slate200, alignItems: 'center', justifyContent: 'center' },
  sizeCheckboxChecked: { backgroundColor: colors.accentText, borderColor: colors.accentText },
  sizeCheckboxLabel: { fontSize: 12, fontWeight: '700', color: colors.slate700 },
  sizeStockInput: { width: 50 },
});

export default AdminImageStockManager;
