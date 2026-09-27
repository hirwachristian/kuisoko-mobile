import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Image } from 'react-native';
import { Plus, Trash2, Wand2, Check, PackageX, AlertTriangle } from 'lucide-react-native';
import { ProductVariant } from '../../types';
import { AppColors } from '../../theme';
import { useAppTheme } from '../../context/ThemeContext';
import { Button, TextField } from './ui';

// Matches frontend/constants.ts's AVAILABLE_COLORS exactly - the bulk generator's color palette.
const AVAILABLE_COLORS = ['Red', 'Blue', 'Green', 'Black', 'White', 'Yellow', 'Purple', 'Orange', 'Pink', 'Grey'];

const newId = () => `${Date.now()}-${Math.random().toString(36).slice(2)}`;

interface AdminVariantManagerProps {
  variants: ProductVariant[];
  onChange: (variants: ProductVariant[]) => void;
  /** Already-uploaded product image URLs, offered as the pool to assign a photo from. */
  images: string[];
  /** Maps a variant color to one of `images` - see Product.colorImages. */
  colorImages: Record<string, string>;
  onColorImagesChange: (colorImages: Record<string, string>) => void;
  /** Same idea, keyed by size instead of color - see Product.sizeImages. */
  sizeImages: Record<string, string>;
  onSizeImagesChange: (sizeImages: Record<string, string>) => void;
  /** The product's own overall stock count - variant stock is a breakdown of it, so it can never
   * add up to more than this. */
  productStock: number;
}

// Ports frontend/components/AdminVariantManager.tsx 1:1: a bulk generator (pick colors + a
// comma-separated size list, expand into the full color x size matrix in one shot) above a
// per-color grouped editor, instead of a flat "add one variant row at a time" list.
const AdminVariantManager: React.FC<AdminVariantManagerProps> = ({ variants, onChange, images, colorImages, onColorImagesChange, sizeImages, onSizeImagesChange, productStock }) => {
  const { colors } = useAppTheme();
  const styles = createStyles(colors);
  const [selectedBulkColors, setSelectedBulkColors] = useState<string[]>([]);
  const [bulkSizes, setBulkSizes] = useState('');
  const [newColorName, setNewColorName] = useState('');
  // Which sizes are checked for the "assign one photo to several sizes at once" tool below -
  // mirrors the Bulk Generate color chips above, but for photo assignment instead of variants.
  const [selectedSizesForPhoto, setSelectedSizesForPhoto] = useState<string[]>([]);

  const toggleBulkColor = (color: string) => {
    setSelectedBulkColors((prev) => (prev.includes(color) ? prev.filter((c) => c !== color) : [...prev, color]));
  };

  // Generates whichever combination the admin actually filled in: both colors and sizes (the
  // full color x size cross product), colors only (one variant per color, no size dimension), or
  // sizes only (one variant per size, no color dimension - falls into the "Sizes without a color"
  // bucket below, same as a manually-added size-only row). Previously this required BOTH to be
  // filled in (an explicit early return otherwise), so a product that only varies by color, or
  // only by size, couldn't use the bulk generator at all.
  const generateVariants = () => {
    const sizes = bulkSizes.split(',').map((s) => s.trim()).filter((s) => s !== '');
    if (selectedBulkColors.length === 0 && sizes.length === 0) return;
    const generated: ProductVariant[] = [];
    if (selectedBulkColors.length > 0 && sizes.length > 0) {
      selectedBulkColors.forEach((color) => {
        sizes.forEach((size) => {
          generated.push({ id: newId(), sku: `${color}-${size}-${Date.now()}`, color, size, price: 0, stock: 0 });
        });
      });
    } else if (selectedBulkColors.length > 0) {
      selectedBulkColors.forEach((color) => {
        generated.push({ id: newId(), sku: `${color}-${Date.now()}`, color, size: '', price: 0, stock: 0 });
      });
    } else {
      sizes.forEach((size) => {
        generated.push({ id: newId(), sku: `${size}-${Date.now()}`, color: '', size, price: 0, stock: 0 });
      });
    }
    onChange([...variants, ...generated]);
    setSelectedBulkColors([]);
    setBulkSizes('');
  };

  // Keyed by variant id (not array index) so removing one row elsewhere, or a grouped-by-color
  // re-render, can never shift which row an edit lands on.
  const updateVariant = (id: string, patch: Partial<ProductVariant>) =>
    onChange(variants.map((v) => (v.id === id ? { ...v, ...patch } : v)));

  const removeVariant = (id: string) => onChange(variants.filter((v) => v.id !== id));

  const addSizeToColor = (color: string) => onChange([...variants, { id: newId(), sku: '', color, size: '', price: 0, stock: 0 }]);

  // A size-only variant (no color at all) - the counterpart to "Add color" below, for a product
  // that varies by size but not color. Lands in the "Sizes without a color" list underneath.
  const addSizeOnlyVariant = () => onChange([...variants, { id: newId(), sku: '', color: '', size: '', price: 0, stock: 0 }]);

  const addNewColor = () => {
    const color = newColorName.trim();
    if (!color) return;
    onChange([...variants, { id: newId(), sku: '', color, size: '', price: 0, stock: 0 }]);
    setNewColorName('');
  };

  const removeColor = (color: string) => {
    onChange(variants.filter((v) => (v.color ?? '') !== color));
    if (colorImages[color]) {
      const rest = { ...colorImages };
      delete rest[color];
      onColorImagesChange(rest);
    }
  };

  const setColorImage = (color: string, url: string) => onColorImagesChange({ ...colorImages, [color]: url });
  const setSizeImage = (size: string, url: string) => onSizeImagesChange({ ...sizeImages, [size]: url });
  const clearSizeImage = (size: string) => {
    const rest = { ...sizeImages };
    delete rest[size];
    onSizeImagesChange(rest);
  };

  const toggleSizeForPhoto = (size: string) => {
    setSelectedSizesForPhoto((prev) => (prev.includes(size) ? prev.filter((s) => s !== size) : [...prev, size]));
  };

  // Assigns one photo to every currently-checked size in one shot - e.g. a size chart photo
  // shared by S, M and L, instead of tapping the same photo three separate times.
  const assignPhotoToSelectedSizes = (url: string) => {
    if (selectedSizesForPhoto.length === 0) return;
    const updated = { ...sizeImages };
    selectedSizesForPhoto.forEach((size) => { updated[size] = url; });
    onSizeImagesChange(updated);
    setSelectedSizesForPhoto([]);
  };

  // Image-stock rows (see AdminImageStockManager) share this same flat array but don't belong
  // here at all - without this filter they'd fall into the "no color" bucket below and render as
  // a bogus empty size/price/stock row.
  const colorSizeVariants = variants.filter((v) => !v.imageUrl);

  // Every distinct size across ALL variants (whichever color, or none at all), in first-appearance
  // order - a size can show up under several different colors, but only needs one photo
  // assignment here, not one per color it happens to appear under.
  const uniqueSizes: string[] = [];
  colorSizeVariants.forEach((v) => {
    const size = (v.size ?? '').trim();
    if (size && !uniqueSizes.includes(size)) uniqueSizes.push(size);
  });

  // Grouped by color, in first-appearance order, so bulk-generated colors don't reshuffle as
  // their rows are edited. Variants with no color (a plain size-only product, or one mid-edit)
  // fall into their own bucket below rather than being lost.
  const colorOrder: string[] = [];
  const grouped = new Map<string, ProductVariant[]>();
  const uncategorized: ProductVariant[] = [];
  colorSizeVariants.forEach((v) => {
    const color = (v.color ?? '').trim();
    if (!color) {
      uncategorized.push(v);
      return;
    }
    if (!grouped.has(color)) {
      grouped.set(color, []);
      colorOrder.push(color);
    }
    grouped.get(color)!.push(v);
  });

  const totalVariantStock = colorSizeVariants.reduce((sum, v) => sum + (v.stock || 0), 0);
  const overAllocated = totalVariantStock > productStock;

  return (
    <View>
      <View style={styles.bulkCard}>
        <View style={styles.bulkHeader}>
          <Wand2 size={15} color={colors.emerald800} />
          <Text style={styles.bulkTitle}>Bulk Generate Variants</Text>
        </View>
        <Text style={styles.bulkHint}>
          Fill in both to generate every color+size combination, or just one side for a product that only varies by color, or only by size.
        </Text>
        <Text style={styles.bulkLabel}>Select Colors (optional)</Text>
        <View style={styles.chipRow}>
          {AVAILABLE_COLORS.map((color) => {
            const selected = selectedBulkColors.includes(color);
            return (
              <TouchableOpacity key={color} style={[styles.colorChip, selected && styles.colorChipSelected]} onPress={() => toggleBulkColor(color)}>
                <Text style={[styles.colorChipText, selected && styles.colorChipTextSelected]}>{color}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
        <Text style={styles.bulkLabel}>Sizes (optional - comma separated: S, M, L or 40, 41)</Text>
        <TextField value={bulkSizes} onChangeText={setBulkSizes} placeholder="e.g., S, M, L" autoCapitalize="characters" />
        <Button
          label="Generate Variants"
          onPress={generateVariants}
          disabled={selectedBulkColors.length === 0 && !bulkSizes.trim()}
          style={{ marginTop: 12 }}
        />
      </View>

      {/* Grouped by color - each card owns its sizes, stock, and representative photo together */}
      <View style={{ marginTop: 20 }}>
        <View style={styles.sectionHeaderRow}>
          <Text style={styles.sectionHeading}>Product Variants</Text>
          {colorSizeVariants.length > 0 && (
            <View style={[styles.stockBadge, overAllocated && styles.stockBadgeError]}>
              {overAllocated && <AlertTriangle size={11} color={colors.rose600} />}
              <Text style={[styles.stockBadgeText, overAllocated && styles.stockBadgeTextError]}>
                {totalVariantStock} / {productStock} stock allocated
              </Text>
            </View>
          )}
        </View>
        {overAllocated && (
          <Text style={styles.overAllocatedHint}>
            Variant stock adds up to more than the product's total stock ({productStock}). Lower some variant stock, or raise the product's total stock above, before saving.
          </Text>
        )}

        {colorOrder.length === 0 && uncategorized.length === 0 && (
          <Text style={styles.emptyHint}>No variants yet - use Bulk Generate above, or add a color below.</Text>
        )}

        {colorOrder.map((color) => {
          const colorVariants = grouped.get(color)!;
          const totalStock = colorVariants.reduce((sum, v) => sum + (v.stock || 0), 0);
          return (
            <View key={color} style={styles.colorCard}>
              <View style={styles.colorCardHeader}>
                <View style={styles.colorCardHeaderLeft}>
                  <Text style={styles.colorName} numberOfLines={1}>{color}</Text>
                  <View style={[styles.inStockBadge, totalStock <= 0 && styles.outStockBadge]}>
                    {totalStock <= 0 && <PackageX size={10} color={colors.rose600} />}
                    <Text style={[styles.inStockBadgeText, totalStock <= 0 && styles.outStockBadgeText]}>
                      {totalStock > 0 ? `${totalStock} in stock` : 'Out of stock'}
                    </Text>
                  </View>
                </View>
                <TouchableOpacity style={styles.removeColorButton} onPress={() => removeColor(color)}>
                  <Trash2 size={13} color={colors.rose500} />
                  <Text style={styles.removeColorText}>Remove color</Text>
                </TouchableOpacity>
              </View>

              {images.length > 0 ? (
                <View style={{ marginTop: 12 }}>
                  <Text style={styles.photoLabel}>Photo shown when a customer picks {color}</Text>
                  <View style={styles.photoRow}>
                    {images.map((url) => {
                      const isSelected = colorImages[color] === url;
                      return (
                        <TouchableOpacity key={url} onPress={() => setColorImage(color, url)} style={[styles.photoThumbWrap, isSelected && styles.photoThumbSelected]}>
                          <Image source={{ uri: url }} style={styles.photoThumb} />
                          {isSelected && (
                            <View style={styles.photoCheckOverlay}>
                              <Check size={16} color={colors.white} strokeWidth={3} />
                            </View>
                          )}
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>
              ) : (
                <Text style={styles.noImagesHint}>Upload product images above to assign one to this color.</Text>
              )}

              <View style={{ marginTop: 12 }}>
                <Text style={styles.photoLabel}>Sizes, price &amp; stock</Text>
                {colorVariants.map((variant) => (
                  <View key={variant.id} style={styles.variantRow}>
                    <TextField style={styles.variantInput} value={variant.size ?? ''} onChangeText={(t) => updateVariant(variant.id, { size: t })} placeholder="Size" />
                    <TextField style={styles.variantInputSmall} value={variant.price ? String(variant.price) : ''} onChangeText={(t) => updateVariant(variant.id, { price: Number(t) || 0 })} placeholder="Price" keyboardType="numeric" />
                    <TextField style={styles.variantInputSmall} value={variant.stock ? String(variant.stock) : ''} onChangeText={(t) => updateVariant(variant.id, { stock: Number(t) || 0 })} placeholder="Stock" keyboardType="numeric" />
                    <TouchableOpacity onPress={() => removeVariant(variant.id)} style={styles.variantRemove}>
                      <Trash2 size={16} color={colors.rose500} />
                    </TouchableOpacity>
                  </View>
                ))}
                <TouchableOpacity style={styles.addSizeButton} onPress={() => addSizeToColor(color)}>
                  <Plus size={14} color={colors.accentText} />
                  <Text style={styles.addSizeText}>Add size</Text>
                </TouchableOpacity>
              </View>
            </View>
          );
        })}

        {/* One photo per distinct size, independent of which color(s) it appears under - mirrors
            the per-color photo picker above, but keyed by size instead. Picking that size on the
            product screen jumps the gallery to it, same as a color's own assigned photo does.
            Sizes are selected in bulk (same chip pattern as Bulk Generate's colors above) so one
            photo - e.g. a size chart - can be assigned to several sizes in a single tap instead of
            repeating the same picker once per size. */}
        {uniqueSizes.length > 0 && (
          <View style={styles.colorCard}>
            <Text style={styles.photoLabel}>Photo per size</Text>
            <Text style={styles.noImagesHint}>
              Select one or more sizes, then tap a photo to assign it to all of them at once - handy when several sizes share the same photo (e.g. a size chart).
            </Text>
            {images.length > 0 ? (
              <>
                <Text style={[styles.photoLabel, { marginTop: 10, marginBottom: 6 }]}>Select sizes</Text>
                <View style={styles.chipRow}>
                  {uniqueSizes.map((size) => {
                    const selected = selectedSizesForPhoto.includes(size);
                    return (
                      <TouchableOpacity key={size} style={[styles.colorChip, selected && styles.colorChipSelected]} onPress={() => toggleSizeForPhoto(size)}>
                        <Text style={[styles.colorChipText, selected && styles.colorChipTextSelected]}>{size}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                <Text style={[styles.photoLabel, { marginTop: 10, marginBottom: 6 }]}>
                  {selectedSizesForPhoto.length > 0
                    ? `Tap a photo to assign it to ${selectedSizesForPhoto.join(', ')}`
                    : 'Select at least one size above, then pick its photo below'}
                </Text>
                <View style={styles.photoRow}>
                  {images.map((url) => {
                    const isSelected = selectedSizesForPhoto.length > 0 && selectedSizesForPhoto.every((s) => sizeImages[s] === url);
                    return (
                      <TouchableOpacity
                        key={url}
                        disabled={selectedSizesForPhoto.length === 0}
                        onPress={() => assignPhotoToSelectedSizes(url)}
                        style={[styles.photoThumbWrap, isSelected && styles.photoThumbSelected, selectedSizesForPhoto.length === 0 && { opacity: 0.4 }]}
                      >
                        <Image source={{ uri: url }} style={styles.photoThumb} />
                        {isSelected && (
                          <View style={styles.photoCheckOverlay}>
                            <Check size={16} color={colors.white} strokeWidth={3} />
                          </View>
                        )}
                      </TouchableOpacity>
                    );
                  })}
                </View>

                <View style={{ marginTop: 12, paddingTop: 10, borderTopWidth: 1, borderTopColor: colors.slate200, gap: 8 }}>
                  <Text style={styles.photoLabel}>Current assignment per size</Text>
                  {uniqueSizes.map((size) => (
                    <View key={size} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                      <Text style={[styles.photoLabel, { width: 40 }]}>{size}</Text>
                      {sizeImages[size] ? (
                        <TouchableOpacity onPress={() => clearSizeImage(size)}>
                          <Image source={{ uri: sizeImages[size] }} style={{ width: 32, height: 32, borderRadius: 6, borderWidth: 1, borderColor: colors.slate200 }} />
                        </TouchableOpacity>
                      ) : (
                        <Text style={[styles.noImagesHint, { fontStyle: 'italic' }]}>No photo assigned</Text>
                      )}
                    </View>
                  ))}
                </View>
              </>
            ) : (
              <Text style={styles.noImagesHint}>Upload product images above to assign one to a size.</Text>
            )}
          </View>
        )}

        {/* Variants with no color set - a plain size-only product, or a row still being filled in.
            "Add size" is the counterpart to "Add color" below, for a product that varies by size
            but not color - each row's own Color field stays blank on purpose. */}
        <View style={{ marginTop: 6 }}>
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.uncategorizedHeading}>Sizes without a color</Text>
            <TouchableOpacity style={styles.addSizeButton} onPress={addSizeOnlyVariant}>
              <Plus size={14} color={colors.accentText} />
              <Text style={styles.addSizeText}>Add size</Text>
            </TouchableOpacity>
          </View>
          {uncategorized.map((variant) => (
            <View key={variant.id} style={styles.variantRow}>
              <TextField style={styles.variantInput} value={variant.color ?? ''} onChangeText={(t) => updateVariant(variant.id, { color: t })} placeholder="Color" />
              <TextField style={styles.variantInput} value={variant.size ?? ''} onChangeText={(t) => updateVariant(variant.id, { size: t })} placeholder="Size" />
              <TextField style={styles.variantInputSmall} value={variant.price ? String(variant.price) : ''} onChangeText={(t) => updateVariant(variant.id, { price: Number(t) || 0 })} placeholder="Price" keyboardType="numeric" />
              <TextField style={styles.variantInputSmall} value={variant.stock ? String(variant.stock) : ''} onChangeText={(t) => updateVariant(variant.id, { stock: Number(t) || 0 })} placeholder="Stock" keyboardType="numeric" />
              <TouchableOpacity onPress={() => removeVariant(variant.id)} style={styles.variantRemove}>
                <Trash2 size={16} color={colors.rose500} />
              </TouchableOpacity>
            </View>
          ))}
        </View>

        <View style={styles.addColorRow}>
          <TextField style={{ flex: 1 }} value={newColorName} onChangeText={setNewColorName} placeholder="New color name (e.g. Maroon)" />
          <TouchableOpacity style={styles.addColorButton} onPress={addNewColor}>
            <Plus size={16} color={colors.slate700} />
            <Text style={styles.addColorButtonText}>Add color</Text>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
};

const createStyles = (colors: AppColors) => StyleSheet.create({
  bulkCard: {
    backgroundColor: colors.emerald50, borderWidth: 1, borderColor: colors.emerald100, borderRadius: 16, padding: 14,
  },
  bulkHeader: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 10 },
  bulkTitle: { fontSize: 13, fontWeight: '800', color: colors.emerald800 },
  bulkHint: { fontSize: 11.5, color: colors.emerald800, lineHeight: 15, marginBottom: 4 },
  bulkLabel: { fontSize: 11.5, fontWeight: '700', color: colors.emerald800, marginBottom: 6, marginTop: 8 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  colorChip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.emerald100 },
  colorChipSelected: { backgroundColor: colors.emerald800, borderColor: colors.emerald800 },
  colorChipText: { fontSize: 11.5, fontWeight: '700', color: colors.emerald800 },
  colorChipTextSelected: { color: colors.white },
  sectionHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 8 },
  sectionHeading: { fontSize: 13, fontWeight: '800', color: colors.slate700 },
  stockBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: colors.slate100, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  stockBadgeError: { backgroundColor: colors.rose50 },
  stockBadgeText: { fontSize: 11, fontWeight: '800', color: colors.slate600 },
  stockBadgeTextError: { color: colors.rose600 },
  overAllocatedHint: { fontSize: 11.5, color: colors.rose600, marginBottom: 10, lineHeight: 16 },
  emptyHint: { fontSize: 12, color: colors.slate600, marginBottom: 8 },
  colorCard: { borderWidth: 1, borderColor: colors.slate200, borderRadius: 16, padding: 14, marginBottom: 12 },
  colorCardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 },
  colorCardHeaderLeft: { flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 },
  colorName: { fontSize: 14, fontWeight: '800', color: colors.slate900, flexShrink: 1 },
  inStockBadge: { flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: colors.emerald50, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 },
  outStockBadge: { backgroundColor: colors.rose50 },
  inStockBadgeText: { fontSize: 9.5, fontWeight: '800', color: colors.accentText },
  outStockBadgeText: { color: colors.rose600 },
  removeColorButton: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  removeColorText: { fontSize: 11.5, fontWeight: '700', color: colors.rose500 },
  photoLabel: { fontSize: 11.5, color: colors.slate600, marginBottom: 8 },
  photoRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  photoThumbWrap: { borderRadius: 10, borderWidth: 2, borderColor: colors.slate200, overflow: 'hidden' },
  photoThumbSelected: { borderColor: colors.emerald600 },
  photoThumb: { width: 44, height: 44, backgroundColor: colors.white },
  photoCheckOverlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(6,95,70,0.4)', alignItems: 'center', justifyContent: 'center' },
  noImagesHint: { fontSize: 11.5, color: colors.amber800, marginTop: 10 },
  variantRow: { flexDirection: 'row', gap: 8, alignItems: 'center', marginBottom: 8 },
  variantInput: { flex: 1 },
  variantInputSmall: { width: 64 },
  variantRemove: { padding: 6 },
  addSizeButton: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', paddingVertical: 4 },
  addSizeText: { fontSize: 12, fontWeight: '800', color: colors.accentText },
  uncategorizedHeading: { fontSize: 11.5, fontWeight: '800', color: colors.slate600, marginBottom: 8, textTransform: 'uppercase', letterSpacing: 0.3 },
  addColorRow: { flexDirection: 'row', gap: 8, marginTop: 4 },
  addColorButton: {
    flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: colors.slate100, borderRadius: 12,
    paddingHorizontal: 14, justifyContent: 'center',
  },
  addColorButtonText: { fontSize: 12.5, fontWeight: '800', color: colors.slate700 },
});

export default AdminVariantManager;
