import React, { useCallback, useState } from 'react';
import { View, Text, ScrollView, Alert, RefreshControl } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Plus, Trash2, Pencil, Truck, Gift } from 'lucide-react-native';
import { useAuth } from '../../context/AuthContext';
import {
  fetchShippingZones, createShippingZone, updateShippingZone, deleteShippingZone,
  fetchFreeShippingThreshold, updateFreeShippingThreshold,
} from '../../api/admin';
import { ShippingZone } from '../../types';
import {
  ScreenHeader, LoadingScreen, Card, CardHeader, FieldLabel, TextField, Button, IconButton, EmptyState,
  Badge, ToggleRow, Sheet, LinkButton, useAdminSurface, formatRwf,
} from '../../components/admin/ui';

const AdminStoreConfigScreen: React.FC = () => {
  const { token } = useAuth();
  const s = useAdminSurface();
  const [zones, setZones] = useState<ShippingZone[]>([]);
  const [threshold, setThreshold] = useState('0');
  const [savedThreshold, setSavedThreshold] = useState('0');
  const [isLoading, setIsLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [isSavingThreshold, setIsSavingThreshold] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editingZone, setEditingZone] = useState<ShippingZone | null>(null);
  const [name, setName] = useState('');
  const [districts, setDistricts] = useState('');
  const [fee, setFee] = useState('');
  const [isDefault, setIsDefault] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const load = useCallback(async () => {
    const [{ zones: fetchedZones }, { freeShippingThreshold }] = await Promise.all([
      fetchShippingZones(),
      fetchFreeShippingThreshold(),
    ]);
    // Default zone first, then alphabetical - same order the website shows.
    setZones([...fetchedZones].sort((a, b) => Number(b.isDefault) - Number(a.isDefault) || a.name.localeCompare(b.name)));
    setThreshold(String(freeShippingThreshold));
    setSavedThreshold(String(freeShippingThreshold));
  }, []);

  useFocusEffect(useCallback(() => { load().catch(() => {}).finally(() => setIsLoading(false)); }, [load]));

  const onRefresh = async () => {
    setRefreshing(true);
    await load().catch(() => {});
    setRefreshing(false);
  };

  const handleSaveThreshold = async () => {
    if (!token) return;
    const value = Number(threshold);
    if (isNaN(value) || value < 0) {
      Alert.alert('Check the amount', 'Enter 0 or a positive number.');
      return;
    }
    setIsSavingThreshold(true);
    try {
      await updateFreeShippingThreshold(value, token);
      setSavedThreshold(String(value));
      setThreshold(String(value));
    } catch (e) {
      Alert.alert('Could not save the threshold', e instanceof Error ? e.message : 'Please try again.');
    } finally {
      setIsSavingThreshold(false);
    }
  };

  const openZone = (z: ShippingZone | null) => {
    setEditingZone(z);
    setName(z?.name ?? '');
    setDistricts(z ? z.districts.join(', ') : '');
    setFee(z ? String(z.fee) : '');
    setIsDefault(z?.isDefault ?? zones.length === 0);
    setSheetOpen(true);
  };

  const feeNumber = Number(fee);
  const zoneValid = !!name.trim() && fee.trim() !== '' && !isNaN(feeNumber) && feeNumber >= 0;

  const handleSaveZone = async () => {
    if (!token || !zoneValid) return;
    setIsSaving(true);
    const payload = { name: name.trim(), districts: districts.split(',').map((d) => d.trim()).filter(Boolean), fee: feeNumber, isDefault };
    try {
      if (editingZone) await updateShippingZone(editingZone.id, payload, token);
      else await createShippingZone(payload, token);
      setSheetOpen(false);
      await load();
    } catch (e) {
      Alert.alert('Could not save the zone', e instanceof Error ? e.message : 'Please try again.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteZone = (z: ShippingZone) => {
    Alert.alert('Delete this zone?', `“${z.name}” will be removed. Customers in its districts will pay the default zone's fee.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete', style: 'destructive', onPress: async () => {
          if (!token) return;
          try {
            await deleteShippingZone(z.id, token);
            setSheetOpen(false);
            await load();
          } catch (e) {
            Alert.alert('Could not delete the zone', e instanceof Error ? e.message : 'Please try again.');
          }
        },
      },
    ]);
  };

  const handleMakeDefault = async (z: ShippingZone) => {
    if (!token) return;
    setZones((prev) => prev.map((x) => ({ ...x, isDefault: x.id === z.id })));
    try {
      await updateShippingZone(z.id, { name: z.name, districts: z.districts, fee: z.fee, isDefault: true }, token);
      await load();
    } catch (e) {
      Alert.alert('Could not change the default zone', e instanceof Error ? e.message : 'Please try again.');
      load().catch(() => {});
    }
  };

  if (isLoading) return <LoadingScreen />;

  const thresholdNumber = Number(savedThreshold) || 0;
  const thresholdDirty = threshold.trim() !== savedThreshold;

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: s.canvas }}
      contentContainerStyle={{ paddingBottom: 40 }}
      keyboardShouldPersistTaps="handled"
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={s.primary} />}
    >
      <ScreenHeader description="Shipping zones and the free-shipping amount customers see at checkout." />

      <View style={{ padding: 16, gap: 16 }}>
        <Card>
          <CardHeader
            title="Shipping zones"
            description="A flat fee per set of districts. Districts not listed in any zone use the default zone's fee."
            actions={<IconButton icon={Plus} label="Add zone" variant="primary" size={36} onPress={() => openZone(null)} />}
          />
          {zones.length === 0 ? (
            <EmptyState compact icon={Truck} title="No shipping zones yet" description="Add a zone so checkout can charge delivery."
              action={<Button label="Add zone" icon={Plus} size="sm" onPress={() => openZone(null)} />} />
          ) : (
            <View style={{ borderWidth: 1, borderColor: s.border, borderRadius: 12, overflow: 'hidden' }}>
              {zones.map((z, i) => (
                <View key={z.id} style={{ padding: 12, borderTopWidth: i === 0 ? 0 : 1, borderTopColor: s.divider, gap: 8 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <Text style={{ fontSize: 14, fontWeight: '600', color: s.title }}>{z.name}</Text>
                        {z.isDefault ? <Badge tone="green">Default</Badge> : null}
                      </View>
                      <Text style={{ fontSize: 12.5, color: s.muted, marginTop: 3, lineHeight: 17 }}>
                        {z.districts.length > 0 ? z.districts.join(', ') : 'Fallback for any unlisted district'}
                      </Text>
                    </View>
                    <Text style={{ fontSize: 14, fontWeight: '700', color: s.title }}>{z.fee === 0 ? 'Free' : formatRwf(z.fee)}</Text>
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    {!z.isDefault ? <LinkButton label="Make default" onPress={() => handleMakeDefault(z)} /> : null}
                    <View style={{ flex: 1 }} />
                    <IconButton icon={Pencil} label={`Edit ${z.name}`} size={32} onPress={() => openZone(z)} />
                    <IconButton icon={Trash2} label={`Delete ${z.name}`} variant="danger" size={32} onPress={() => handleDeleteZone(z)} />
                  </View>
                </View>
              ))}
            </View>
          )}
        </Card>

        <Card>
          <CardHeader
            title="Free shipping"
            description="Orders with a subtotal at or above this amount ship free, whatever the zone. Use 0 to turn it off."
          />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 12 }}>
            <Gift size={16} color={thresholdNumber > 0 ? s.accent : s.faint} />
            <Text style={{ flex: 1, fontSize: 13, color: thresholdNumber > 0 ? s.accent : s.muted }}>
              {thresholdNumber > 0 ? `Free shipping from ${formatRwf(thresholdNumber)}` : 'Free shipping is off'}
            </Text>
          </View>
          <FieldLabel>Minimum order (RWF)</FieldLabel>
          <TextField value={threshold} onChangeText={setThreshold} keyboardType="numeric" placeholder="0 = off" />
          <Button label="Save threshold" onPress={handleSaveThreshold} loading={isSavingThreshold} disabled={!thresholdDirty} style={{ marginTop: 12 }} />
        </Card>
      </View>

      <Sheet
        visible={sheetOpen}
        onClose={() => setSheetOpen(false)}
        title={editingZone ? 'Edit zone' : 'New zone'}
        description="Customers in these districts pay this delivery fee."
        footer={
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button label="Cancel" variant="secondary" onPress={() => setSheetOpen(false)} style={{ flex: 1 }} />
            <Button label={editingZone ? 'Save zone' : 'Add zone'} onPress={handleSaveZone} loading={isSaving} disabled={!zoneValid} style={{ flex: 1 }} />
          </View>
        }
      >
        <FieldLabel>Zone name</FieldLabel>
        <TextField value={name} onChangeText={setName} placeholder="e.g. Northern Province" />
        <FieldLabel hint="Comma separated">Districts</FieldLabel>
        <TextField value={districts} onChangeText={setDistricts} placeholder="e.g. Musanze, Gicumbi" />
        <FieldLabel hint="0 = free delivery">Fee (RWF)</FieldLabel>
        <TextField value={fee} onChangeText={setFee} keyboardType="numeric" placeholder="0" />
        <ToggleRow
          label="Default zone"
          description="Used for any district that isn't in another zone."
          value={isDefault}
          onToggle={() => setIsDefault((v) => !v)}
        />
        {editingZone ? (
          <View style={{ marginTop: 4 }}>
            <LinkButton label="Delete this zone" tone="danger" icon={Trash2} onPress={() => handleDeleteZone(editingZone)} />
          </View>
        ) : null}
      </Sheet>
    </ScrollView>
  );
};

export default AdminStoreConfigScreen;
