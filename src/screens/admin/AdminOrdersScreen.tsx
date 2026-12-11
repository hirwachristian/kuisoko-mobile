import React, { useCallback, useMemo, useState } from 'react';
import { View, Text, FlatList, Pressable, RefreshControl } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { ShoppingBag, ChevronRight } from 'lucide-react-native';
import { useAuth } from '../../context/AuthContext';
import { fetchOrders } from '../../api/admin';
import { Order, OrderStatus } from '../../types';
import {
  ScreenHeader, SearchField, Tabs, SegmentedControl, OrderStatusBadge, PaymentStatusBadge, Badge, EmptyState, LoadingScreen, Button,
  useAdminSurface, ORDER_STATUS_HEX, formatRwf,
} from '../../components/admin/ui';
import type { AdminOrdersStackParamList } from '../../navigation/AdminNavigator';

type Props = NativeStackScreenProps<AdminOrdersStackParamList, 'OrdersList'>;
type Filter = OrderStatus | 'All';
type Sort = 'newest' | 'oldest' | 'total';

const STATUSES: Filter[] = ['All', 'Pending', 'Processing', 'Shipped', 'Delivered', 'Cancelled', 'Returned'];

/** "9 Sep 2026 · 14:05" in Kigali time, same as the website's order rows. */
const rowDate = (iso: string) => {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  const day = d.toLocaleDateString('en-GB', { timeZone: 'Africa/Kigali', day: 'numeric', month: 'short', year: 'numeric' });
  const time = d.toLocaleTimeString('en-GB', { timeZone: 'Africa/Kigali', hour: '2-digit', minute: '2-digit' });
  return `${day} · ${time}`;
};

const AdminOrdersScreen: React.FC<Props> = ({ navigation }) => {
  const { token } = useAuth();
  const s = useAdminSurface();
  const [orders, setOrders] = useState<Order[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [filter, setFilter] = useState<Filter>('All');
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<Sort>('newest');

  const load = useCallback(async () => {
    if (!token) return;
    const { orders: fetched } = await fetchOrders(token);
    setOrders(fetched);
  }, [token]);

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

  // Orders matching the search only - the tab counts come from this, so each tab shows how many
  // results it would give for the current search (same as the website).
  const searched = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return orders;
    return orders.filter((o) =>
      (o.orderNumber || o.id).toLowerCase().includes(q) ||
      (o.customerName || '').toLowerCase().includes(q) ||
      (o.deliveryAddress?.phoneNumber || '').toLowerCase().includes(q) ||
      (o.deliveryAddress?.email || '').toLowerCase().includes(q) ||
      o.items.some((i) => i.name.toLowerCase().includes(q))
    );
  }, [orders, query]);

  const counts = useMemo(() => {
    const c: Record<string, number> = { All: searched.length };
    for (const o of searched) c[o.status] = (c[o.status] ?? 0) + 1;
    return c;
  }, [searched]);

  const visible = useMemo(() => {
    const list = filter === 'All' ? [...searched] : searched.filter((o) => o.status === filter);
    list.sort((a, b) => {
      if (sort === 'total') return b.total - a.total;
      const diff = new Date(a.date).getTime() - new Date(b.date).getTime();
      return sort === 'oldest' ? diff : -diff;
    });
    return list;
  }, [searched, filter, sort]);

  const pendingCount = orders.filter((o) => o.status === 'Pending').length;
  const unpaidOpen = orders.filter((o) => o.paymentStatus !== 'paid' && o.status !== 'Cancelled' && o.status !== 'Returned').length;

  if (isLoading) return <LoadingScreen />;

  const filtered = !!query.trim() || filter !== 'All';

  return (
    <View style={{ flex: 1, backgroundColor: s.canvas }}>
      <FlatList
        data={visible}
        keyExtractor={(o) => o.id}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={{ paddingBottom: 24 }}
        refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={handleRefresh} tintColor={s.primary} />}
        ListHeaderComponent={
          <>
            <ScreenHeader description={`${orders.length} orders · ${pendingCount} waiting to be processed · ${unpaidOpen} open unpaid`}>
              <SearchField value={query} onChangeText={setQuery} placeholder="Search order #, customer, phone or product" />
              <Tabs
                value={filter}
                onChange={setFilter}
                items={STATUSES.map((st) => ({
                  value: st,
                  label: st === 'All' ? 'All orders' : st,
                  count: counts[st] ?? 0,
                  dot: st === 'All' ? undefined : ORDER_STATUS_HEX[st],
                  highlight: st === 'Pending',
                }))}
              />
            </ScreenHeader>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingHorizontal: 16, paddingTop: 14, paddingBottom: 8 }}>
              <Text style={{ fontSize: 12.5, color: s.muted }}>
                {visible.length} {visible.length === 1 ? 'order' : 'orders'}
              </Text>
              <SegmentedControl
                value={sort}
                onChange={setSort}
                options={[
                  { value: 'newest', label: 'Newest' },
                  { value: 'oldest', label: 'Oldest' },
                  { value: 'total', label: 'Highest' },
                ]}
              />
            </View>
          </>
        }
        ListEmptyComponent={
          <EmptyState
            icon={ShoppingBag}
            title={filtered ? 'No orders match' : 'No orders yet'}
            description={filtered ? 'Try a different search or status.' : 'Orders will appear here as soon as customers check out.'}
            action={filtered ? <Button size="sm" variant="secondary" label="Clear filters" onPress={() => { setQuery(''); setFilter('All'); }} /> : undefined}
          />
        }
        renderItem={({ item }) => {
          // Matches the website: an order still unread OR still Pending is flagged "New" until the
          // admin opens it (the detail screen marks it read and moves Pending -> Processing).
          const isNew = item.unread || item.status === 'Pending';
          const itemCount = item.items.reduce((n, i) => n + i.quantity, 0);
          return (
            <Pressable
              onPress={() => navigation.navigate('OrderDetail', { orderId: item.id })}
              style={({ pressed }) => ({
                marginHorizontal: 16,
                marginBottom: 10,
                backgroundColor: s.card,
                borderRadius: 14,
                borderWidth: 1,
                borderColor: isNew ? (s.isDark ? '#78350f' : '#fde68a') : s.border,
                padding: 14,
                opacity: pressed ? 0.85 : 1,
              })}
              accessibilityRole="button"
              accessibilityLabel={`Order ${item.orderNumber ?? item.id}, ${item.status}`}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 }}>
                  <Text style={{ fontSize: 15, fontWeight: '700', color: s.title, flexShrink: 1 }} numberOfLines={1}>
                    #{item.orderNumber ?? item.id.slice(0, 8)}
                  </Text>
                  {isNew ? <Badge tone="amber">New</Badge> : null}
                </View>
                <OrderStatusBadge status={item.status} />
              </View>
              <Text style={{ marginTop: 6, fontSize: 14, color: s.body }} numberOfLines={2}>
                {item.customerName || item.deliveryAddress?.fullName}
                <Text style={{ color: s.muted }}> · {itemCount} {itemCount === 1 ? 'item' : 'items'}</Text>
              </Text>
              <Text style={{ marginTop: 2, fontSize: 12.5, color: s.muted }}>{rowDate(item.date)}</Text>
              <View style={{ marginTop: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: s.divider, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <PaymentStatusBadge status={item.paymentStatus} />
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <Text style={{ fontSize: 15, fontWeight: '700', color: s.title, fontVariant: ['tabular-nums'] }}>{formatRwf(item.total)}</Text>
                  <ChevronRight size={16} color={s.faint} />
                </View>
              </View>
            </Pressable>
          );
        }}
      />
    </View>
  );
};

export default AdminOrdersScreen;
