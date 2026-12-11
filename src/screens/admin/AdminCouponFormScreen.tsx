import React, { useEffect, useLayoutEffect, useState } from 'react';
import { View, Text, ScrollView, Alert, Platform, KeyboardAvoidingView, Pressable } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { CalendarClock, Trash2, X } from 'lucide-react-native';
import { useAuth } from '../../context/AuthContext';
import { fetchCoupons, createCoupon, updateCoupon, deleteCoupon } from '../../api/admin';
import {
  Card, CardHeader, FieldLabel, TextField, Button, LinkButton, SegmentedControl, ToggleRow, LoadingScreen, useAdminSurface, useTone, formatRwf,
} from '../../components/admin/ui';
import type { AdminMoreStackParamList } from '../../navigation/AdminNavigator';

type Props = NativeStackScreenProps<AdminMoreStackParamList, 'CouponForm'>;

/** The picked day is the last day the code works: it expires at the end of that day, Kigali time. */
const endOfKigaliDay = (d: Date) => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return new Date(`${y}-${m}-${day}T23:59:59+02:00`);
};
/** Turn a stored expiry back into a local date for the picker (the Kigali calendar day it ends on). */
const kigaliDayOf = (iso: string) => {
  const parts = new Date(iso).toLocaleDateString('en-CA', { timeZone: 'Africa/Kigali' }).split('-').map(Number);
  return new Date(parts[0], parts[1] - 1, parts[2], 12);
};
const longDate = (d: Date) => d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });

const AdminCouponFormScreen: React.FC<Props> = ({ route, navigation }) => {
  const { couponId } = route.params;
  const isEditing = !!couponId;
  const { token } = useAuth();
  const s = useAdminSurface();
  const green = useTone('green');
  const red = useTone('red');

  const [code, setCode] = useState('');
  const [discountType, setDiscountType] = useState<'percentage' | 'fixed'>('percentage');
  const [discountValue, setDiscountValue] = useState('');
  const [minOrderAmount, setMinOrderAmount] = useState('');
  const [usageLimit, setUsageLimit] = useState('');
  const [expiryDay, setExpiryDay] = useState<Date | null>(null);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [isActive, setIsActive] = useState(true);
  const [usageCount, setUsageCount] = useState(0);
  const [isLoading, setIsLoading] = useState(isEditing);
  const [isSaving, setIsSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useLayoutEffect(() => {
    navigation.setOptions({ title: isEditing ? 'Edit coupon' : 'New coupon' });
  }, [navigation, isEditing]);

  useEffect(() => {
    if (!couponId || !token) return;
    fetchCoupons(token)
      .then(({ coupons }) => {
        const c = coupons.find((x) => x.id === couponId);
        if (c) {
          setCode(c.code);
          setDiscountType(c.discountType);
          setDiscountValue(String(Number(c.discountValue)));
          setMinOrderAmount(Number(c.minOrderAmount) > 0 ? String(Number(c.minOrderAmount)) : '');
          setUsageLimit(c.usageLimit ? String(c.usageLimit) : '');
          setExpiryDay(c.expiresAt ? kigaliDayOf(c.expiresAt) : null);
          setIsActive(c.isActive);
          setUsageCount(Number(c.usageCount || 0));
        }
      })
      .catch(() => Alert.alert('Could not load coupon', 'Please go back and try again.'))
      .finally(() => setIsLoading(false));
  }, [couponId, token]);

  const handleSave = async () => {
    if (!token) return;
    setFormError(null);
    const value = parseFloat(discountValue);
    if (!code.trim()) return setFormError('Code is required.');
    if (isNaN(value) || value <= 0) return setFormError('Discount value must be greater than 0.');
    if (discountType === 'percentage' && value > 100) return setFormError('A percentage discount cannot exceed 100.');
    setIsSaving(true);
    const payload = {
      code: code.trim().toUpperCase(),
      discountType,
      discountValue: value,
      minOrderAmount: minOrderAmount ? parseFloat(minOrderAmount) || 0 : 0,
      usageLimit: usageLimit ? parseInt(usageLimit, 10) : null,
      expiresAt: expiryDay ? endOfKigaliDay(expiryDay).toISOString() : null,
      isActive,
    };
    try {
      if (isEditing) await updateCoupon(couponId!, payload, token);
      else await createCoupon(payload, token);
      navigation.goBack();
    } catch (e) {
      setFormError(e instanceof Error ? e.message : 'Could not save coupon.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = () => {
    Alert.alert('Delete coupon?', `"${code}" will stop working at checkout immediately. This cannot be undone.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete', style: 'destructive', onPress: async () => {
          if (!token || !couponId) return;
          try {
            await deleteCoupon(couponId, token);
            navigation.goBack();
          } catch (e) {
            Alert.alert('Could not delete coupon', e instanceof Error ? e.message : 'Please try again.');
          }
        },
      },
    ]);
  };

  if (isLoading) return <LoadingScreen />;

  // Plain-language summary of the coupon being typed, same as the website's preview line.
  const previewValue = parseFloat(discountValue);
  const discountText = discountType === 'percentage' ? `${previewValue}% off` : `${formatRwf(previewValue)} off`;
  const previewText = !isNaN(previewValue) && previewValue > 0
    ? [
      `Shoppers get ${discountText}`,
      parseFloat(minOrderAmount) > 0 ? `on orders of ${formatRwf(parseFloat(minOrderAmount))} or more` : 'on any order',
      usageLimit ? `· first ${parseInt(usageLimit, 10)} uses only` : '',
      expiryDay ? `· until ${longDate(expiryDay)}` : '',
    ].filter(Boolean).join(' ')
    : null;

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={90}>
      <ScrollView style={{ flex: 1, backgroundColor: s.canvas }} contentContainerStyle={{ padding: 16, paddingBottom: 40, gap: 14 }} keyboardShouldPersistTaps="handled">
        <Card>
          <CardHeader title="Code & discount" description="A promo code shoppers type at checkout." style={{ marginBottom: 0 }} />
          <FieldLabel hint="Letters and numbers, e.g. SAVE20. Saved in capitals.">Code</FieldLabel>
          <TextField value={code} onChangeText={(t) => setCode(t.toUpperCase())} placeholder="SAVE20" autoCapitalize="characters" autoCorrect={false} style={{ fontFamily: 'Courier', letterSpacing: 1.2, fontWeight: '700' }} />

          <FieldLabel>Discount type</FieldLabel>
          <SegmentedControl
            stretch
            value={discountType}
            onChange={setDiscountType}
            options={[
              { value: 'percentage', label: 'Percentage (%)' },
              { value: 'fixed', label: 'Fixed amount (RWF)' },
            ]}
          />
          <FieldLabel>{discountType === 'percentage' ? 'Discount (%)' : 'Discount (RWF)'}</FieldLabel>
          <TextField value={discountValue} onChangeText={setDiscountValue} placeholder={discountType === 'percentage' ? '20' : '5000'} keyboardType="numeric" />
        </Card>

        <Card>
          <CardHeader title="Limits" description="All optional." style={{ marginBottom: 0 }} />
          <FieldLabel hint="Leave blank to allow any order amount.">Minimum order (RWF)</FieldLabel>
          <TextField value={minOrderAmount} onChangeText={setMinOrderAmount} placeholder="0" keyboardType="numeric" />
          <FieldLabel hint={isEditing ? `Used ${usageCount} time${usageCount === 1 ? '' : 's'} so far. Leave blank for unlimited.` : 'Leave blank for unlimited.'}>Usage limit</FieldLabel>
          <TextField value={usageLimit} onChangeText={setUsageLimit} placeholder="Unlimited" keyboardType="numeric" />

          <FieldLabel hint="The code works until the end of this day (Kigali time).">Last day</FieldLabel>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Pressable
              onPress={() => setShowDatePicker((v) => !v)}
              style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderColor: s.inputBorder, borderRadius: 10, paddingHorizontal: 12, height: 46, backgroundColor: s.card }}
              accessibilityRole="button"
              accessibilityLabel="Choose the last day"
            >
              <CalendarClock size={16} color={s.faint} />
              <Text style={{ fontSize: 15, color: expiryDay ? s.title : s.faint }}>{expiryDay ? longDate(expiryDay) : 'No end date'}</Text>
            </Pressable>
            {expiryDay ? (
              <Pressable
                onPress={() => { setExpiryDay(null); setShowDatePicker(false); }}
                style={{ width: 46, height: 46, borderRadius: 10, borderWidth: 1, borderColor: s.inputBorder, alignItems: 'center', justifyContent: 'center' }}
                accessibilityLabel="Remove end date"
              >
                <X size={16} color={s.muted} />
              </Pressable>
            ) : null}
          </View>
          {showDatePicker ? (
            <DateTimePicker
              value={expiryDay ?? new Date()}
              mode="date"
              minimumDate={new Date()}
              display={Platform.OS === 'ios' ? 'inline' : 'default'}
              themeVariant={s.isDark ? 'dark' : 'light'}
              accentColor="#059669"
              onChange={(event, date) => {
                if (Platform.OS !== 'ios') setShowDatePicker(false);
                if (event.type === 'set' && date) setExpiryDay(date);
              }}
            />
          ) : null}

          <View style={{ marginTop: 8, borderTopWidth: 1, borderTopColor: s.divider }}>
            <ToggleRow
              label="Coupon is on"
              description={isActive ? 'Shoppers can use this code.' : 'Paused: the code is rejected at checkout.'}
              value={isActive}
              onToggle={() => setIsActive((v) => !v)}
            />
          </View>
        </Card>

        {previewText ? (
          <View style={{ borderRadius: 12, backgroundColor: green.bg, borderWidth: 1, borderColor: green.border, padding: 12 }}>
            <Text style={{ fontSize: 13.5, color: green.fg, lineHeight: 19 }}>{previewText}.</Text>
          </View>
        ) : null}
        {formError ? (
          <View style={{ borderRadius: 12, backgroundColor: red.bg, borderWidth: 1, borderColor: red.border, padding: 12 }}>
            <Text style={{ fontSize: 13.5, color: red.fg }}>{formError}</Text>
          </View>
        ) : null}

        <Button label={isEditing ? 'Save changes' : 'Create coupon'} onPress={handleSave} loading={isSaving} />
        {isEditing ? (
          <View style={{ alignItems: 'center' }}>
            <LinkButton label="Delete this coupon" icon={Trash2} tone="danger" onPress={handleDelete} />
          </View>
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

export default AdminCouponFormScreen;
