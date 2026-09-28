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
  /** Same idea, keyed by size instead of color, but a size can point at more than one photo
   * (unlike a color) - see Product.sizeImages. */
  sizeImages: Record<string, string[]>;
  onSizeImagesChange: (sizeImages: Record<string, string[]>) => void;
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
  const [newSizeOnlyName, setNewSizeOnlyName] = useState('');
  const [newSizeOnlyStock, setNewSizeOnlyStock] = useState('');
  const [newSizeOnlyError, setNewSizeOnlyError] = useState('');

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

  // Same as addSizeOnlyVariant, but with the size name and stock filled in up front - lets a size
  // (and its stock) be created directly from the Photo per size card below, instead of having to
  // first generate it via Bulk Generate above and only then find its row to set stock on. Blocked
  // when the size already exists anywhere (colored or not) so this can never create a confusing
  // second, disconnected row for the same size.
  const addSizeWithStock = () => {
    const size = newSizeOnlyName.trim();
    if (!size) return;
    if (uniqueSizes.includes(size)) {
      setNewSizeOnlyError(`"${size}" already exists above - edit its stock there instead.`);
      return;
    }
    const stock = newSizeOnlyStock.trim() === '' ? 0 : parseInt(newSizeOnlyStock, 10);
    onChange([...variants, { id: newId(), sku: '', color: '', size, price: 0, stock: isNaN(stock) ? 0 : stock }]);
    setNewSizeOnlyName('');
    setNewSizeOnlyStock('');
    setNewSizeOnlyError('');
  };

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

  // A size's checkbox toggles independently on every photo - checking it here never affects
  // whether it's also checked on some other photo, and one photo can likewise have any number of
  // its size boxes checked at once. Both directions are genuinely many-to-many.
  const toggleSizeForImage = (size: string, url: string) => {
    const current = sizeImages[size] ?? [];
    const next = current.includes(url) ? current.filter((u) => u !== url) : [...current, url];
    if (next.length === 0) {
      const rest = { ...sizeImages };
      delete rest[size];
      onSizeImagesChange(rest);
    } else {
      onSizeImagesChange({ ...sizeImages, [size]: next });
    }
  };

  // Pure per-image-stock rows (see AdminImageStockManager - imageUrl set, no color, no size) share
  // this same flat array but don't belong here at all. A row with a color and/or size DOES belong
  // here even if it also carries its own imageUrl (a solo size with more than one photo, each
  // independently stocked - see togglePhotoForSize below) - that's just an attribute of the row,
  // not a sign it belongs to the unrelated per-image-stock system.
  const colorSizeVariants = variants.filter((v) => (v.color ?? '').trim() || (v.size ?? '').trim());

  // Every distinct size across ALL variants (whichever color, or none at all), in first-appearance
  // order - a size can show up under several different colors, but only needs one photo
  // assignment here, not one per color it happens to appear under.
  const uniqueSizes: string[] = [];
  colorSizeVariants.forEach((v) => {
    const size = (v.size ?? '').trim();
    if (size && !uniqueSizes.includes(size)) uniqueSizes.push(size);
  });

  // Total stock for a size across every color/row it appears under - shown next to its checkbox
  // below purely for reference while assigning photos, not something edited from here.
  const stockForSize = (size: string) =>
    colorSizeVariants.filter((v) => v.size === size).reduce((sum, v) => sum + (v.stock || 0), 0);

  // True when a size has no color association at all - only such a size can have each of its
  // checked photos independently stocked (splitting stock per photo AND per color at once isn't
  // supported). A size split across colors keeps one shared photo and one combined stock number,
  // shown read-only below; its stock stays edited on the rows above.
  const isSoloSize = (size: string) => colorSizeVariants.filter((v) => (v.size ?? '').trim() === size).every((v) => !(v.color ?? '').trim());

  // Every row for a solo size - normally just one, or more than one once a second (or later)
  // photo has been checked for it, each with its own stock.
  const soloVariantsForSize = (size: string) => colorSizeVariants.filter((v) => !(v.color ?? '').trim() && (v.size ?? '').trim() === size);

  // Checking a photo for a solo size creates (or tags) its own stock-bearing row - unlike a
  // colored size's checkbox, which only ever toggles which of `sizeImages` a size points at for
  // display, with one shared stock number regardless of how many photos are checked. The first
  // photo checked just tags whatever bare (no-photo-yet) row already exists, preserving its
  // stock; unchecking it goes back to bare rather than deleting the row, for the same reason. A
  // second (or later) photo always gets a brand new row, since it's now a genuinely separate
  // stock line, not just another name for the same one - and unchecking one of several removes
  // only that row.
  const togglePhotoForSize = (size: string, url: string) => {
    const matches = soloVariantsForSize(size);
    const existing = matches.find((v) => v.imageUrl === url);
    if (existing) {
      if (matches.length === 1) {
        onChange(variants.map((v) => (v.id === existing.id ? { ...v, imageUrl: undefined } : v)));
      } else {
        onChange(variants.filter((v) => v.id !== existing.id));
      }
      return;
    }
    const bare = matches.find((v) => !v.imageUrl);
    if (bare) {
      onChange(variants.map((v) => (v.id === bare.id ? { ...v, imageUrl: url } : v)));
    } else {
      onChange([...variants, { id: newId(), sku: '', color: '', size, imageUrl: url, price: 0, stock: 0 }]);
    }
  };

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

        {/* One or more photos per distinct size, independent of which color(s) it appears under -
            mirrors the per-color photo picker above, but keyed by size instead. Picking that size
            on the product screen jumps the gallery to it, same as a color's own assigned photo
            does. Laid out photo-first (each photo on the left, every size as a checkbox on its
            right) so one photo can be checked for several sizes at once - e.g. a single
            size-chart photo covering S, M and L - and a size can likewise be checked on more than
            one photo, fully independent in both directions. Always shown (not just once sizes
            already exist) so a size can be created here directly, with its own stock, instead of
            only ever being reachable after Bulk Generate above has already produced it. */}
        <View style={styles.colorCard}>
          <Text style={styles.photoLabel}>Photo per size</Text>
          <Text style={styles.noImagesHint}>
            For each photo, check off every size it should represent - a photo can stand for more than one size, and a size can appear on more than one photo.
          </Text>

          <View style={styles.addColorRow}>
            <TextField style={{ flex: 1 }} value={newSizeOnlyName} onChangeText={(t) => { setNewSizeOnlyName(t); setNewSizeOnlyError(''); }} placeholder="New size (no color), e.g. 40 or L" />
            <TextField style={styles.newSizeStockInput} value={newSizeOnlyStock} onChangeText={setNewSizeOnlyStock} placeholder="Stock" keyboardType="numeric" />
            <TouchableOpacity style={styles.addColorButton} onPress={addSizeWithStock}>
              <Plus size={16} color={colors.slate700} />
              <Text style={styles.addColorButtonText}>Add size</Text>
            </TouchableOpacity>
          </View>
          {!!newSizeOnlyError && <Text style={styles.overAllocatedHint}>{newSizeOnlyError}</Text>}
          <Text style={styles.noImagesHint}>
            Its stock counts toward this product's total stock ({productStock}) - currently {totalVariantStock} allocated across every size and color, same as the colored rows above.
          </Text>

          {/* A colored size's stock is one shared number belonging to the size itself, not to any
              photo it's checked on - shown once here, separately from its plain checkboxes below.
              A solo size with just one photo (or none yet) works the same way. A solo size with
              more than one photo is different on purpose now: each photo is its own stock-bearing
              item, so there's no single number to show here - it's edited per photo in the grid
              below instead. */}
          {uniqueSizes.length > 0 && (
            <View style={styles.sizeStockStrip}>
              {uniqueSizes.map((size) => {
                if (isSoloSize(size)) {
                  const rows = soloVariantsForSize(size);
                  if (rows.length > 1) {
                    const total = rows.reduce((sum, v) => sum + (v.stock || 0), 0);
                    return (
                      <View key={size} style={styles.sizeStockStripRow}>
                        <Text style={styles.sizeCheckboxLabel}>{size}:</Text>
                        <Text style={styles.noImagesHint}>{total} total - stock set per photo below</Text>
                      </View>
                    );
                  }
                  const v = rows[0];
                  if (!v) return null;
                  return (
                    <View key={size} style={styles.sizeStockStripRow}>
                      <Text style={styles.sizeCheckboxLabel}>{size} stock:</Text>
                      <TextField
                        style={styles.sizeStockInput}
                        value={v.stock ? String(v.stock) : ''}
                        onChangeText={(t) => updateVariant(v.id, { stock: Number(t) || 0 })}
                        placeholder="0"
                        keyboardType="numeric"
                      />
                    </View>
                  );
                }
                return (
                  <View key={size} style={styles.sizeStockStripRow}>
                    <Text style={styles.sizeCheckboxLabel}>{size} stock:</Text>
                    <Text style={styles.noImagesHint}>{stockForSize(size)} (split across colors above)</Text>
                  </View>
                );
              })}
            </View>
          )}

          {uniqueSizes.length > 0 && (
            images.length > 0 ? (
              <View style={{ marginTop: 10, gap: 10 }}>
                {images.map((url) => (
                  <View key={url} style={styles.sizePhotoRow}>
                    <Image source={{ uri: url }} style={styles.sizePhotoThumb} />
                    <View style={styles.sizeCheckboxWrap}>
                      {uniqueSizes.map((size) => {
                        if (isSoloSize(size)) {
                          const rows = soloVariantsForSize(size);
                          const variant = rows.find((v) => v.imageUrl === url);
                          const checked = !!variant;
                          const showInlineStock = checked && rows.length > 1 && variant;
                          return (
                            <View key={size} style={styles.sizeCheckboxRow}>
                              <TouchableOpacity style={styles.sizeCheckboxTouchable} onPress={() => togglePhotoForSize(size, url)}>
                                <View style={[styles.sizeCheckbox, checked && styles.sizeCheckboxChecked]}>
                                  {checked && <Check size={12} color={colors.white} strokeWidth={3} />}
                                </View>
                                <Text style={styles.sizeCheckboxLabel}>{size}</Text>
                              </TouchableOpacity>
                              {showInlineStock && variant && (
                                <TextField
                                  style={styles.sizeStockInput}
                                  value={variant.stock ? String(variant.stock) : ''}
                                  onChangeText={(t) => updateVariant(variant.id, { stock: Number(t) || 0 })}
                                  placeholder="0"
                                  keyboardType="numeric"
                                />
                              )}
                            </View>
                          );
                        }
                        const checked = (sizeImages[size] ?? []).includes(url);
                        return (
                          <TouchableOpacity key={size} style={styles.sizeCheckboxRow} onPress={() => toggleSizeForImage(size, url)}>
                            <View style={[styles.sizeCheckbox, checked && styles.sizeCheckboxChecked]}>
                              {checked && <Check size={12} color={colors.white} strokeWidth={3} />}
                            </View>
                            <Text style={styles.sizeCheckboxLabel}>{size}</Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  </View>
                ))}
              </View>
            ) : (
              <Text style={styles.noImagesHint}>Upload product images above to assign one to a size.</Text>
            )
          )}
        </View>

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
  sizePhotoRow: { flexDirection: 'row', gap: 12, padding: 10, borderRadius: 12, backgroundColor: colors.slate50 },
  sizePhotoThumb: { width: 56, height: 56, borderRadius: 10, backgroundColor: colors.white },
  sizeCheckboxWrap: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 12, alignContent: 'flex-start' },
  sizeCheckboxRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  sizeCheckboxTouchable: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  sizeCheckbox: { width: 18, height: 18, borderRadius: 4, borderWidth: 1.5, borderColor: colors.slate200, alignItems: 'center', justifyContent: 'center' },
  sizeCheckboxChecked: { backgroundColor: colors.accentText, borderColor: colors.accentText },
  sizeCheckboxLabel: { fontSize: 12, fontWeight: '700', color: colors.slate700 },
  sizeStockStrip: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, paddingTop: 10, marginTop: 4, borderTopWidth: 1, borderTopColor: colors.slate100 },
  sizeStockStripRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  sizeStockInput: { width: 50 },
  newSizeStockInput: { width: 64 },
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
