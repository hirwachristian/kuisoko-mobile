import React, { useCallback, useMemo, useState } from 'react';
import { View, Text, FlatList, Pressable, Alert, RefreshControl, TouchableOpacity } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Plus, Trash2, Ticket, ShoppingBag, CalendarClock, Users } from 'lucide-react-native';
import { useAuth } from '../../context/AuthContext';
import { fetchCoupons, deleteCoupon, updateCoupon } from '../../api/admin';
import { Coupon } from '../../types';
import {
  ScreenHeader, Tabs, Badge, EmptyState, LoadingScreen, Button, Switch, ProgressBar, useAdminSurface, Tone, formatRwf,
} from '../../components/admin/ui';
import type { AdminMoreStackParamList } from '../../navigation/AdminNavigator';

type Props = NativeStackScreenProps<AdminMoreStackParamList, 'Coupons'>;
type CouponState = 'active' | 'paused' | 'expired' | 'used-up';

const STATE_META: Record<CouponState, { label: string; tone: Tone }> = {
  active: { label: 'Active', tone: 'green' },
  paused: { label: 'Paused', tone: 'neutral' },
  expired: { label: 'Expired', tone: 'red' },
  'used-up': { label: 'Used up', tone: 'amber' },
};

/** What a shopper would experience right now if they typed this code at checkout. */
export const couponState = (c: Coupon): CouponState => {
  if (c.expiresAt && new Date(c.expiresAt).getTime() < Date.now()) return 'expired';
  if (c.usageLimit !== null && c.usageCount >= c.usageLimit) return 'used-up';
  if (!c.isActive) return 'paused';
  return 'active';
};

const FILTERS: { value: 'all' | CouponState; label: string }[] = [
  { value: 'all', label: 'All coupons' },
  { value: 'active', label: 'Active' },
  { value: 'paused', label: 'Paused' },
  { value: 'used-up', label: 'Used up' },
  { value: 'expired', label: 'Expired' },
];

const shortDate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-GB', { timeZone: 'Africa/Kigali', day: 'numeric', month: 'short', year: 'numeric' });

/** Human countdown for an upcoming expiry: "today", "tomorrow", "in 3 days". */
const expiresIn = (iso: string) => {
  const days = Math.ceil((new Date(iso).getTime() - Date.now()) / 86_400_000);
  if (days <= 0) return 'today';
  if (days === 1) return 'tomorrow';
  if (days < 30) return `in ${days} days`;
  return null;
};

const discountLabel = (type: 'percentage' | 'fixed', value: number) =>
  type === 'percentage' ? `${Number(value)}% off` : `${formatRwf(Number(value))} off`;

const AdminCouponsScreen: React.FC<Props> = ({ navigation }) => {
  const { token } = useAuth();
  const s = useAdminSurface();
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [filter, setFilter] = useState<'all' | CouponState>('all');
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const load = useCallback(async () => {
    if (!token) return;
    const { coupons: fetched } = await fetchCoupons(token);
    setCoupons(fetched);
  }, [token]);

  useFocusEffect(useCallback(() => { load().catch(() => {}).finally(() => setIsLoading(false)); }, [load]));

  const handleRefresh = async () => {
    setIsRefreshing(true);
    await load().catch(() => {});
    setIsRefreshing(false);
  };

  const handleToggleActive = async (coupon: Coupon) => {
    if (!token) return;
    const next = !coupon.isActive;
    setCoupons((prev) => prev.map((c) => (c.id === coupon.id ? { ...c, isActive: next } : c)));
    try {
      await updateCoupon(coupon.id, { isActive: next }, token);
    } catch (e) {
      setCoupons((prev) => prev.map((c) => (c.id === coupon.id ? { ...c, isActive: !next } : c)));
      Alert.alert('Could not update coupon', e instanceof Error ? e.message : 'Please try again.');
    }
  };

  const handleDelete = (coupon: Coupon) => {
    Alert.alert('Delete coupon?', `"${coupon.code}" will stop working at checkout immediately. This cannot be undone.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete', style: 'destructive', onPress: async () => {
          if (!token) return;
          try {
            await deleteCoupon(coupon.id, token);
            setCoupons((prev) => prev.filter((c) => c.id !== coupon.id));
          } catch (e) {
            Alert.alert('Could not delete coupon', e instanceof Error ? e.message : 'Please try again.');
          }
        },
      },
    ]);
  };

  const counts = useMemo(() => {
    const c: Record<'all' | CouponState, number> = { all: coupons.length, active: 0, paused: 0, expired: 0, 'used-up': 0 };
    coupons.forEach((x) => { c[couponState(x)] += 1; });
    return c;
  }, [coupons]);
  const totalRedemptions = useMemo(() => coupons.reduce((sum, c) => sum + Number(c.usageCount || 0), 0), [coupons]);
  const visible = filter === 'all' ? coupons : coupons.filter((c) => couponState(c) === filter);

  if (isLoading) return <LoadingScreen />;

  const row = { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 8 };
  const rowText = { fontSize: 13.5, color: s.body, flexShrink: 1 };

  return (
    <View style={{ flex: 1, backgroundColor: s.canvas }}>
      <FlatList
        data={visible}
        keyExtractor={(c) => c.id}
        contentContainerStyle={{ paddingBottom: 24 }}
        refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={handleRefresh} tintColor={s.primary} />}
        ListHeaderComponent={
          <View style={{ marginBottom: 14 }}>
            <ScreenHeader description={`${counts.active} active of ${counts.all} · used ${totalRedemptions} time${totalRedemptions === 1 ? '' : 's'} at checkout`}>
              <Button label="New coupon" icon={Plus} onPress={() => navigation.navigate('CouponForm', {})} />
              <Tabs value={filter} onChange={setFilter} items={FILTERS.map((f) => ({ value: f.value, label: f.label, count: counts[f.value] }))} />
            </ScreenHeader>
          </View>
        }
        ListEmptyComponent={
          <EmptyState
            icon={Ticket}
            title={coupons.length === 0 ? 'No coupons yet' : 'No coupons in this view'}
            description={coupons.length === 0
              ? 'Create a promo code customers can enter at checkout, e.g. 10% off for new shoppers.'
              : 'Pick another tab to see the rest of your coupons.'}
            action={coupons.length === 0
              ? <Button size="sm" label="New coupon" icon={Plus} onPress={() => navigation.navigate('CouponForm', {})} />
              : <Button size="sm" variant="secondary" label="Show all coupons" onPress={() => setFilter('all')} />}
          />
        }
        renderItem={({ item }) => {
          const state = couponState(item);
          const limit = item.usageLimit;
          const used = Number(item.usageCount || 0);
          const pct = limit ? Math.min(100, Math.round((used / limit) * 100)) : 0;
          const soon = item.expiresAt && state !== 'expired' ? expiresIn(item.expiresAt) : null;
          return (
            <View style={{ marginHorizontal: 16, marginBottom: 12, backgroundColor: s.card, borderRadius: 16, borderWidth: 1, borderColor: s.border, opacity: state === 'active' ? 1 : 0.85, overflow: 'hidden' }}>
              {/* Ticket head: code + discount */}
              <Pressable
                onPress={() => navigation.navigate('CouponForm', { couponId: item.id })}
                style={({ pressed }) => ({ padding: 16, paddingBottom: 14, flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, opacity: pressed ? 0.85 : 1 })}
                accessibilityRole="button"
                accessibilityLabel={`Edit coupon ${item.code}`}
              >
                <View style={{ flex: 1, minWidth: 0 }}>
                  <View style={{ alignSelf: 'flex-start', borderWidth: 1, borderStyle: 'dashed', borderColor: s.isDark ? '#334155' : '#cbd5e1', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 5 }}>
                    <Text style={{ fontFamily: 'Courier', fontSize: 14, fontWeight: '700', letterSpacing: 1.2, color: s.title }} numberOfLines={1}>{item.code}</Text>
                  </View>
                  <Text style={{ marginTop: 10, fontSize: 22, fontWeight: '700', letterSpacing: -0.3, color: s.title }}>{discountLabel(item.discountType, item.discountValue)}</Text>
                </View>
                <Badge tone={STATE_META[state].tone} dot>{STATE_META[state].label}</Badge>
              </Pressable>

              {/* Perforation */}
              <View style={{ height: 0, borderTopWidth: 1, borderStyle: 'dashed', borderColor: s.isDark ? '#1e293b' : '#e2e8f0' }}>
                <View style={{ position: 'absolute', left: -8, top: -8, width: 16, height: 16, borderRadius: 8, backgroundColor: s.canvas, borderWidth: 1, borderColor: s.border }} />
                <View style={{ position: 'absolute', right: -8, top: -8, width: 16, height: 16, borderRadius: 8, backgroundColor: s.canvas, borderWidth: 1, borderColor: s.border }} />
              </View>

              <View style={{ padding: 16, paddingTop: 14, gap: 9 }}>
                <View style={row}>
                  <ShoppingBag size={15} color={s.faint} />
                  <Text style={rowText}>{Number(item.minOrderAmount) > 0 ? `Orders from ${formatRwf(Number(item.minOrderAmount))}` : 'Any order amount'}</Text>
                </View>
                <View style={row}>
                  <CalendarClock size={15} color={s.faint} />
                  <Text style={rowText}>
                    {item.expiresAt ? `${state === 'expired' ? 'Expired' : 'Ends'} ${shortDate(item.expiresAt)}` : 'No end date'}
                    {soon ? <Text style={{ color: s.isDark ? '#fbbf24' : '#d97706' }}> · {soon}</Text> : null}
                  </Text>
                </View>
                <View style={row}>
                  <Users size={15} color={s.faint} />
                  <Text style={rowText}>
                    Used <Text style={{ fontWeight: '700', color: s.title }}>{used}</Text>
                    {limit !== null ? ` of ${limit}` : ' times · no limit'}
                  </Text>
                </View>
                {limit !== null ? (
                  <View style={{ marginLeft: 23 }}>
                    <ProgressBar percent={pct} color={pct >= 100 ? '#f59e0b' : '#10b981'} />
                  </View>
                ) : null}
              </View>

              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 10, borderTopWidth: 1, borderTopColor: s.divider, backgroundColor: s.isDark ? 'rgba(2,6,23,0.4)' : 'rgba(248,250,252,0.6)' }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Switch value={item.isActive} onValueChange={() => handleToggleActive(item)} accessibilityLabel={item.isActive ? `Pause ${item.code}` : `Switch ${item.code} on`} />
                  <Text style={{ fontSize: 13, fontWeight: '500', color: s.body }}>{item.isActive ? 'On' : 'Off'}</Text>
                </View>
                <TouchableOpacity onPress={() => handleDelete(item)} hitSlop={8} style={{ padding: 6 }} accessibilityLabel={`Delete ${item.code}`}>
                  <Trash2 size={17} color={s.faint} />
                </TouchableOpacity>
              </View>
            </View>
          );
        }}
      />
    </View>
  );
};

export default AdminCouponsScreen;
