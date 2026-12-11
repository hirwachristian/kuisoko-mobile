import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, ScrollView, RefreshControl, TouchableOpacity, Image, Alert, ActivityIndicator } from 'react-native';
import { Picker } from '@react-native-picker/picker';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  Users as UsersIcon, Package, Wallet, ShoppingBag, FileText, ChevronLeft, ChevronRight, ArrowRight, Clock,
  AlertTriangle, PackageX, RotateCcw, Mail, MessageCircle, CheckCircle2, Boxes, TrendingUp,
} from 'lucide-react-native';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { useAuth } from '../../context/AuthContext';
import { useAdminNotifications } from '../../context/AdminNotificationsContext';
import { fetchProducts, fetchUsers, fetchOrders, fetchCategories, fetchReturns } from '../../api/admin';
import { Product, Order, User, Category } from '../../types';
import {
  Card, CardHeader, StatCard, SegmentedControl, EmptyState, OrderStatusBadge, LinkButton, IconChip, Badge, Tone,
  LoadingScreen, ORDER_STATUS_HEX, useAdminSurface, formatRwf,
} from '../../components/admin/ui';
import NotificationBell from '../../components/admin/NotificationBell';

const SPARKLINE_DAYS = 14;
const REVENUE_CHART_DAYS = 30;
const INVENTORY_PER_PAGE = 5;
const STATUSES = ['Pending', 'Processing', 'Shipped', 'Delivered', 'Cancelled', 'Returned'];

// Direct ports of frontend/components/AdminDashboardContent.tsx's buildDailySeries /
// computeTrendPercent - same bucketing and "second half vs first half" comparison, so the
// sparklines and trend arrows mean exactly the same thing as on the website.
function buildDailySeries(records: { date: string; value?: number }[], days = SPARKLINE_DAYS): number[] {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const series = new Array(days).fill(0);
  for (const r of records) {
    const d = new Date(r.date);
    if (isNaN(d.getTime())) continue;
    d.setHours(0, 0, 0, 0);
    const diffDays = Math.round((today.getTime() - d.getTime()) / 86400000);
    const idx = days - 1 - diffDays;
    if (idx >= 0 && idx < days) series[idx] += r.value ?? 1;
  }
  return series;
}
function computeTrendPercent(series: number[]): number | null {
  const half = Math.floor(series.length / 2);
  const recent = series.slice(half).reduce((a, b) => a + b, 0);
  const prior = series.slice(0, half).reduce((a, b) => a + b, 0);
  if (prior === 0) return null;
  return ((recent - prior) / prior) * 100;
}

const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
};
const shortDay = (d: Date) => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
const compactRwf = (n: number) =>
  n >= 1_000_000 ? `RWF ${(n / 1_000_000).toFixed(1).replace(/\.0$/, '')}M` : n >= 10_000 ? `RWF ${Math.round(n / 1000)}K` : formatRwf(n);

// Collapses the 4-tier scale (out/low/medium/high) into the 3 an admin actually restocks against.
const stockTier = (stock: number): 'out' | 'low' | 'in' => (stock <= 0 ? 'out' : stock < 10 ? 'low' : 'in');

const AdminDashboardScreen: React.FC = () => {
  const { token, user } = useAuth();
  const s = useAdminSurface();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<any>();
  const { chatUnreadCount, enquiryUnreadCount } = useAdminNotifications();
  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [pendingReturns, setPendingReturns] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isGeneratingReport, setIsGeneratingReport] = useState(false);
  const [timeRange, setTimeRange] = useState<'all' | 'thisMonth'>('all');
  const [stockFilter, setStockFilter] = useState<'all' | 'out' | 'low' | 'in'>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [inventoryPage, setInventoryPage] = useState(1);
  // Bumped on every refresh and used as a `key` on the stat cards so their count-up and sparkline
  // animations replay, the RN equivalent of the website's refresh reloading the page.
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => { setInventoryPage(1); }, [stockFilter, categoryFilter]);

  const load = useCallback(async () => {
    if (!token) return;
    const [p, o, u, c] = await Promise.all([fetchProducts(), fetchOrders(token), fetchUsers(token), fetchCategories()]);
    setProducts(p.products);
    setOrders(o.orders);
    setUsers(u.users);
    setCategories(c.categories);
    fetchReturns(token)
      .then(({ returnRequests }) => setPendingReturns(returnRequests.filter((r) => r.status === 'pending').length))
      .catch(() => {});
  }, [token]);

  useFocusEffect(useCallback(() => { load().catch(() => {}).finally(() => setIsLoading(false)); }, [load]));

  const handleRefresh = async () => {
    setIsRefreshing(true);
    await load().catch(() => {});
    setIsRefreshing(false);
    setRefreshKey((k) => k + 1);
  };

  const d = useMemo(() => {
    const now = new Date();
    const paid = orders.filter((o) => o.paymentStatus === 'paid');
    const rangeOrders = timeRange === 'all'
      ? orders
      : orders.filter((o) => {
        const od = new Date(o.date);
        return od.getMonth() === now.getMonth() && od.getFullYear() === now.getFullYear();
      });
    const rangePaid = rangeOrders.filter((o) => o.paymentStatus === 'paid');
    const rangeRevenue = rangePaid.reduce((sum, o) => sum + o.total, 0);
    const totalRevenue = paid.reduce((sum, o) => sum + o.total, 0);

    const usersSeries = buildDailySeries(users.filter((u) => u.registrationDate).map((u) => ({ date: u.registrationDate! })));
    const ordersSeries = buildDailySeries(orders.map((o) => ({ date: o.date })));
    const revenueSeries = buildDailySeries(paid.map((o) => ({ date: o.date, value: o.total })));

    const rev30 = buildDailySeries(paid.map((o) => ({ date: o.date, value: o.total })), REVENUE_CHART_DAYS);
    const count30 = buildDailySeries(orders.map((o) => ({ date: o.date })), REVENUE_CHART_DAYS);

    const productCategory = new Map(products.map((p) => [p.id, p.category]));
    const catTotals = new Map<string, number>();
    const prodTotals = new Map<string, { name: string; image?: string; revenue: number; units: number }>();
    orders.forEach((o) => o.items.forEach((item) => {
      const value = item.price * item.quantity;
      const cat = (item.productId && productCategory.get(item.productId)) || 'Other';
      catTotals.set(cat, (catTotals.get(cat) ?? 0) + value);
      const key = item.productId ?? item.name;
      const p = prodTotals.get(key) ?? { name: item.name, image: item.images?.[0], revenue: 0, units: 0 };
      p.revenue += value;
      p.units += item.quantity;
      prodTotals.set(key, p);
    }));
    const revenueByCategory = [...catTotals.entries()].map(([name, value]) => ({ name, value })).filter((c) => c.value > 0).sort((a, b) => b.value - a.value);
    const topProducts = [...prodTotals.values()].filter((p) => p.revenue > 0).sort((a, b) => b.revenue - a.revenue);

    return {
      rangeOrders, rangePaid, rangeRevenue, totalRevenue,
      avgOrder: rangePaid.length ? rangeRevenue / rangePaid.length : 0,
      usersSeries, ordersSeries, revenueSeries,
      newUsersThisWeek: usersSeries.slice(-7).reduce((a, b) => a + b, 0),
      rev30, count30, revenueLast30: rev30.reduce((a, b) => a + b, 0),
      revenueByCategory, categoryTotal: revenueByCategory.reduce((a, c) => a + c.value, 0),
      topProducts,
      rangeStatusCounts: STATUSES.map((st) => ({ status: st, count: rangeOrders.filter((o) => o.status === st).length })).filter((x) => x.count > 0),
      allStatusCounts: STATUSES.map((st) => ({ status: st, count: orders.filter((o) => o.status === st).length })),
      recentOrders: [...orders].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()).slice(0, 6),
      pendingOrders: orders.filter((o) => o.status === 'Pending').length,
      totalStock: products.reduce((sum, p) => sum + p.stock, 0),
      totalSections: categories.reduce((sum, c) => sum + c.sections.length, 0),
      productsByCategory: categories.map((c) => ({ name: c.name, count: products.filter((p) => p.category === c.name).length })).sort((a, b) => b.count - a.count),
      lowCount: products.filter((p) => stockTier(p.stock) === 'low').length,
      outCount: products.filter((p) => stockTier(p.stock) === 'out').length,
    };
  }, [orders, users, products, categories, timeRange]);

  if (isLoading) return <LoadingScreen />;

  const rangeLabel = timeRange === 'all' ? 'all time' : 'this month';

  const goOrders = () => navigation.navigate('Orders', { screen: 'OrdersList' });
  const goProducts = () => navigation.navigate('Products', { screen: 'ProductsList' });
  const goMore = (screen: string) => navigation.navigate('More', { screen, initial: false });

  const attention: { count: number; label: string; icon: any; tone: Tone; onPress: () => void }[] = [
    { count: d.pendingOrders, label: 'Orders waiting to be processed', icon: Clock, tone: 'amber' as Tone, onPress: goOrders },
    { count: d.outCount, label: 'Products out of stock', icon: PackageX, tone: 'red' as Tone, onPress: goProducts },
    { count: d.lowCount, label: 'Products running low', icon: AlertTriangle, tone: 'amber' as Tone, onPress: goProducts },
    { count: pendingReturns, label: 'Return requests to review', icon: RotateCcw, tone: 'blue' as Tone, onPress: () => goMore('Returns') },
    { count: chatUnreadCount, label: 'Unread customer messages', icon: MessageCircle, tone: 'blue' as Tone, onPress: () => goMore('Messages') },
    { count: enquiryUnreadCount, label: 'New contact enquiries', icon: Mail, tone: 'blue' as Tone, onPress: () => goMore('Enquiries') },
  ].filter((a) => a.count > 0);

  // Inventory: stock chips are counted within the chosen category.
  const scoped = categoryFilter === 'all' ? products : products.filter((p) => p.category === categoryFilter);
  const stockCounts = { all: scoped.length, in: 0, low: 0, out: 0 };
  scoped.forEach((p) => { stockCounts[stockTier(p.stock)]++; });
  const filteredInventory = stockFilter === 'all' ? scoped : scoped.filter((p) => stockTier(p.stock) === stockFilter);
  const totalPages = Math.max(1, Math.ceil(filteredInventory.length / INVENTORY_PER_PAGE));
  const inventoryRows = filteredInventory.slice((inventoryPage - 1) * INVENTORY_PER_PAGE, inventoryPage * INVENTORY_PER_PAGE);

  const maxRev30 = Math.max(...d.rev30, 1);
  const maxCatCount = Math.max(...d.productsByCategory.map((c) => c.count), 1);
  const today = new Date();

  const handleDownloadReport = async () => {
    setIsGeneratingReport(true);
    try {
      const html = buildReportHtml({
        adminName: user?.name ?? 'Admin', adminEmail: user?.email ?? '',
        totalUsers: users.length, totalProducts: products.length, totalStock: d.totalStock, totalCategories: categories.length,
        totalSections: d.totalSections, totalOrders: orders.length, totalRevenue: d.totalRevenue,
        revenueByCategory: d.revenueByCategory, categoryTotal: d.categoryTotal,
        topProducts: d.topProducts.slice(0, 10),
        statusCounts: d.allStatusCounts,
      });
      const { uri } = await Print.printToFileAsync({ html, base64: false });
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(uri, { mimeType: 'application/pdf', dialogTitle: 'Store summary report' });
      }
    } catch (e) {
      Alert.alert('Could not create the report', e instanceof Error ? e.message : 'Please try again.');
    } finally {
      setIsGeneratingReport(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: s.canvas }}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: 32 }}
        refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={handleRefresh} tintColor={s.primary} />}
      >
        {/* Header */}
        <View style={{ backgroundColor: s.card, borderBottomWidth: 1, borderBottomColor: s.border, paddingTop: insets.top + 12, paddingHorizontal: 16, paddingBottom: 14, gap: 12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text numberOfLines={1} style={{ fontSize: 20, fontWeight: '700', color: s.title }}>
                {greeting()}, {(user?.name || 'Admin').split(' ')[0]}
              </Text>
              <Text style={{ fontSize: 13, color: s.muted, marginTop: 2 }}>
                Here's what's happening · {today.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}
              </Text>
            </View>
            <NotificationBell />
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <SegmentedControl
              value={timeRange}
              onChange={setTimeRange}
              options={[{ value: 'all', label: 'All time' }, { value: 'thisMonth', label: 'This month' }]}
            />
            <TouchableOpacity
              onPress={handleDownloadReport}
              disabled={isGeneratingReport}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 6, height: 38, paddingHorizontal: 14, borderRadius: 10, backgroundColor: s.primary }}
            >
              {isGeneratingReport ? <ActivityIndicator size="small" color="#ffffff" /> : <FileText size={15} color="#ffffff" />}
              <Text style={{ color: '#ffffff', fontSize: 13.5, fontWeight: '600' }}>Report</Text>
            </TouchableOpacity>
          </View>
        </View>

        <View style={{ padding: 16, gap: 16 }}>
          {/* KPIs */}
          <View style={{ gap: 10 }}>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <StatCard
                key={`rev-${refreshKey}`}
                style={{ flex: 1 }}
                label={`Revenue · ${rangeLabel}`}
                value={d.rangeRevenue}
                formatValue={compactRwf}
                icon={Wallet}
                sparkline={d.revenueSeries}
                trendPercent={computeTrendPercent(d.revenueSeries)}
                hint={d.rangePaid.length ? `Avg. order ${compactRwf(d.avgOrder)}` : 'Confirmed payments only'}
              />
              <StatCard
                key={`ord-${refreshKey}`}
                style={{ flex: 1 }}
                label={`Orders · ${rangeLabel}`}
                value={d.rangeOrders.length}
                icon={ShoppingBag}
                sparkline={d.ordersSeries}
                trendPercent={computeTrendPercent(d.ordersSeries)}
                hint={`${d.rangePaid.length} paid · ${d.pendingOrders} pending`}
              />
            </View>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <StatCard
                key={`cus-${refreshKey}`}
                style={{ flex: 1 }}
                label="Customers"
                value={users.length}
                icon={UsersIcon}
                sparkline={d.usersSeries}
                trendPercent={computeTrendPercent(d.usersSeries)}
                hint={`${d.newUsersThisWeek} new in 7 days`}
              />
              <StatCard
                key={`prd-${refreshKey}`}
                style={{ flex: 1 }}
                label="Products"
                value={products.length}
                icon={Package}
                hint={`${d.totalStock.toLocaleString()} units · ${categories.length} categories`}
              />
            </View>
          </View>

          {/* Needs attention */}
          <Card padded={false}>
            <View style={{ padding: 16, paddingBottom: attention.length ? 4 : 16 }}>
              <CardHeader title="Needs attention" description="Things waiting on you right now" style={{ marginBottom: attention.length ? 8 : 0 }} />
              {attention.length === 0 ? (
                <EmptyState compact icon={CheckCircle2} title="You're all caught up" description="No pending orders, stock alerts or unread messages." />
              ) : null}
            </View>
            {attention.map((a, i) => (
              <TouchableOpacity
                key={a.label}
                activeOpacity={0.7}
                onPress={a.onPress}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 11, borderTopWidth: i === 0 ? 0 : 1, borderTopColor: s.divider }}
              >
                <IconChip icon={a.icon} tone={a.tone} size={34} />
                <Text style={{ flex: 1, fontSize: 14, color: s.body }}>{a.label}</Text>
                <Text style={{ fontSize: 15, fontWeight: '700', color: s.title, fontVariant: ['tabular-nums'] }}>{a.count}</Text>
                <ArrowRight size={15} color={s.faint} />
              </TouchableOpacity>
            ))}
            {attention.length ? <View style={{ height: 6 }} /> : null}
          </Card>

          {/* Revenue, last 30 days */}
          <Card>
            <CardHeader
              title="Revenue"
              description="Confirmed payments per day, last 30 days"
              actions={
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={{ fontSize: 15, fontWeight: '700', color: s.title }}>{compactRwf(d.revenueLast30)}</Text>
                  <Text style={{ fontSize: 11.5, color: s.faint }}>last 30 days</Text>
                </View>
              }
            />
            {d.revenueLast30 === 0 ? (
              <EmptyState compact icon={TrendingUp} title="No confirmed revenue in the last 30 days" description="Paid orders will show up here day by day." />
            ) : (
              <>
                <View style={{ height: 120, flexDirection: 'row', alignItems: 'flex-end', gap: 2, borderBottomWidth: 1, borderBottomColor: s.divider }}>
                  {d.rev30.map((v, i) => (
                    <View
                      key={i}
                      style={{
                        flex: 1,
                        height: v > 0 ? Math.max(3, (v / maxRev30) * 116) : 2,
                        borderTopLeftRadius: 2, borderTopRightRadius: 2,
                        backgroundColor: v > 0 ? (i === d.rev30.length - 1 ? '#059669' : '#34d399') : s.subtle,
                      }}
                    />
                  ))}
                </View>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 }}>
                  <Text style={{ fontSize: 11, color: s.faint }}>{shortDay(new Date(today.getTime() - 29 * 86400000))}</Text>
                  <Text style={{ fontSize: 11, color: s.faint }}>{shortDay(new Date(today.getTime() - 15 * 86400000))}</Text>
                  <Text style={{ fontSize: 11, color: s.faint }}>Today</Text>
                </View>
                <Text style={{ fontSize: 12, color: s.muted, marginTop: 8 }}>
                  {d.count30.reduce((a, b) => a + b, 0)} orders placed · best day {compactRwf(maxRev30)}
                </Text>
              </>
            )}
          </Card>

          {/* Recent orders */}
          <Card padded={false}>
            <View style={{ padding: 16, paddingBottom: 4 }}>
              <CardHeader
                title="Recent orders"
                description="The latest orders placed in your store"
                actions={<LinkButton label="View all" icon={ArrowRight} onPress={goOrders} />}
                style={{ marginBottom: d.recentOrders.length ? 8 : 0 }}
              />
              {d.recentOrders.length === 0 ? (
                <EmptyState compact icon={ShoppingBag} title="No orders yet" description="New orders appear here as soon as customers check out." />
              ) : null}
            </View>
            {d.recentOrders.map((o, i) => (
              <TouchableOpacity
                key={o.id}
                activeOpacity={0.7}
                onPress={() => navigation.navigate('Orders', { screen: 'OrderDetail', params: { orderId: o.id }, initial: false })}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 11, borderTopWidth: i === 0 ? 0 : 1, borderTopColor: s.divider }}
              >
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={{ fontSize: 14, fontWeight: '600', color: s.title }}>#{o.orderNumber ?? o.id.slice(0, 8)}</Text>
                  <Text numberOfLines={1} style={{ fontSize: 12.5, color: s.muted, marginTop: 2 }}>
                    {shortDay(new Date(o.date))} · {o.customerName || o.deliveryAddress?.fullName} · {o.items.length} item{o.items.length === 1 ? '' : 's'}
                  </Text>
                </View>
                <View style={{ alignItems: 'flex-end', gap: 4 }}>
                  <OrderStatusBadge status={o.status} />
                  <Text style={{ fontSize: 13, fontWeight: '600', color: s.title }}>{formatRwf(o.total)}</Text>
                </View>
              </TouchableOpacity>
            ))}
            {d.recentOrders.length ? <View style={{ height: 6 }} /> : null}
          </Card>

          {/* Orders by status */}
          <Card>
            <CardHeader title="Orders by status" description={`${d.rangeOrders.length} order${d.rangeOrders.length === 1 ? '' : 's'} · ${rangeLabel}`} />
            {d.rangeOrders.length === 0 ? (
              <EmptyState compact title="No orders in this period" />
            ) : (
              <>
                <View style={{ flexDirection: 'row', height: 10, borderRadius: 5, overflow: 'hidden', gap: 2 }}>
                  {d.rangeStatusCounts.map((x) => (
                    <View key={x.status} style={{ flex: x.count, backgroundColor: ORDER_STATUS_HEX[x.status] }} />
                  ))}
                </View>
                <View style={{ marginTop: 12, gap: 8 }}>
                  {d.rangeStatusCounts.map((x) => (
                    <View key={x.status} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <View style={{ width: 9, height: 9, borderRadius: 3, backgroundColor: ORDER_STATUS_HEX[x.status] }} />
                      <Text style={{ flex: 1, fontSize: 13.5, color: s.body }}>{x.status}</Text>
                      <Text style={{ fontSize: 13.5, fontWeight: '600', color: s.title, fontVariant: ['tabular-nums'] }}>{x.count}</Text>
                      <Text style={{ width: 40, textAlign: 'right', fontSize: 12.5, color: s.faint, fontVariant: ['tabular-nums'] }}>
                        {((x.count / d.rangeOrders.length) * 100).toFixed(0)}%
                      </Text>
                    </View>
                  ))}
                </View>
              </>
            )}
          </Card>

          {/* Top-selling products */}
          <Card>
            <CardHeader title="Top-selling products" description="Ranked by revenue, all time" actions={<LinkButton label="All" icon={ArrowRight} onPress={goProducts} />} />
            {d.topProducts.length === 0 ? (
              <EmptyState compact icon={Package} title="No sales yet" />
            ) : (
              <View style={{ gap: 14 }}>
                {d.topProducts.slice(0, 5).map((p, i) => (
                  <View key={p.name + i} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    <Text style={{ width: 16, fontSize: 12.5, fontWeight: '600', color: s.faint, textAlign: 'center' }}>{i + 1}</Text>
                    {p.image
                      ? <Image source={{ uri: p.image }} style={{ width: 38, height: 38, borderRadius: 8, backgroundColor: s.subtle }} />
                      : <View style={{ width: 38, height: 38, borderRadius: 8, backgroundColor: s.subtle }} />}
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                        <Text numberOfLines={1} style={{ flex: 1, fontSize: 13.5, fontWeight: '500', color: s.title }}>{p.name}</Text>
                        <Text style={{ fontSize: 13, fontWeight: '600', color: s.title }}>{compactRwf(p.revenue)}</Text>
                      </View>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 }}>
                        <View style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: s.subtle, overflow: 'hidden' }}>
                          <View style={{ width: `${(p.revenue / d.topProducts[0].revenue) * 100}%`, height: 6, borderRadius: 3, backgroundColor: '#10b981' }} />
                        </View>
                        <Text style={{ fontSize: 11.5, color: s.faint }}>{p.units} sold</Text>
                      </View>
                    </View>
                  </View>
                ))}
              </View>
            )}
          </Card>

          {/* Revenue by category */}
          <Card>
            <CardHeader title="Revenue by category" description="Share of all ordered value, all time" />
            {d.revenueByCategory.length === 0 ? (
              <EmptyState compact icon={Boxes} title="No sales yet" />
            ) : (
              <View style={{ gap: 12 }}>
                {d.revenueByCategory.slice(0, 6).map((c) => {
                  const pct = d.categoryTotal ? (c.value / d.categoryTotal) * 100 : 0;
                  return (
                    <View key={c.name}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                        <Text numberOfLines={1} style={{ flex: 1, fontSize: 13.5, color: s.body }}>{c.name}</Text>
                        <Text style={{ fontSize: 13, fontWeight: '600', color: s.title }}>{compactRwf(c.value)}</Text>
                        <Text style={{ width: 46, textAlign: 'right', fontSize: 12, color: s.faint }}>{pct.toFixed(1)}%</Text>
                      </View>
                      <View style={{ height: 6, borderRadius: 3, backgroundColor: s.subtle, overflow: 'hidden' }}>
                        <View style={{ width: `${Math.max(pct, 1)}%`, height: 6, borderRadius: 3, backgroundColor: '#10b981' }} />
                      </View>
                    </View>
                  );
                })}
              </View>
            )}
          </Card>

          {/* Catalog by category */}
          <Card>
            <CardHeader
              title="Catalog by category"
              description={`${products.length} products across ${categories.length} categories and ${d.totalSections} sub-sections`}
              actions={<LinkButton label="Manage" icon={ArrowRight} onPress={() => goMore('Categories')} />}
            />
            {d.productsByCategory.length === 0 ? (
              <EmptyState compact icon={Boxes} title="No categories yet" />
            ) : (
              <View style={{ gap: 10 }}>
                {d.productsByCategory.map((c) => (
                  <View key={c.name} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    <Text numberOfLines={1} style={{ width: 96, fontSize: 12.5, color: s.body }}>{c.name}</Text>
                    <View style={{ flex: 1, height: 8, borderRadius: 4, backgroundColor: s.subtle, overflow: 'hidden' }}>
                      <View style={{ width: `${(c.count / maxCatCount) * 100}%`, height: 8, borderRadius: 4, backgroundColor: '#059669' }} />
                    </View>
                    <Text style={{ width: 28, textAlign: 'right', fontSize: 12.5, fontWeight: '600', color: s.title }}>{c.count}</Text>
                  </View>
                ))}
              </View>
            )}
          </Card>

          {/* Inventory */}
          <Card padded={false}>
            <View style={{ padding: 16, gap: 10 }}>
              <CardHeader title="Inventory" description="Stock levels across your catalog" style={{ marginBottom: 0 }} />
              <SegmentedControl
                stretch
                value={stockFilter}
                onChange={setStockFilter}
                options={[
                  { value: 'all', label: 'All', count: stockCounts.all },
                  { value: 'in', label: 'In', count: stockCounts.in },
                  { value: 'low', label: 'Low', count: stockCounts.low, countColor: stockCounts.low ? '#d97706' : undefined },
                  { value: 'out', label: 'Out', count: stockCounts.out, countColor: stockCounts.out ? '#e11d48' : undefined },
                ]}
              />
              {categories.length > 0 ? (
                <View style={{ borderWidth: 1, borderColor: s.inputBorder, borderRadius: 10, backgroundColor: s.canvas, overflow: 'hidden' }}>
                  <Picker selectedValue={categoryFilter} onValueChange={setCategoryFilter} mode="dropdown" style={{ color: s.title }} dropdownIconColor={s.muted}>
                    <Picker.Item label="All categories" value="all" />
                    {categories.map((c) => <Picker.Item key={c.id} label={c.name} value={c.name} />)}
                  </Picker>
                </View>
              ) : null}
            </View>
            {inventoryRows.length === 0 ? (
              <EmptyState compact icon={Package} title="No products match this filter" />
            ) : (
              inventoryRows.map((p) => {
                const tier = stockTier(p.stock);
                return (
                  <TouchableOpacity
                    key={p.id}
                    activeOpacity={0.7}
                    onPress={() => navigation.navigate('Products', { screen: 'ProductForm', params: { productId: p.id }, initial: false })}
                    style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 11, borderTopWidth: 1, borderTopColor: s.divider }}
                  >
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text numberOfLines={1} style={{ fontSize: 13.5, fontWeight: '500', color: s.title }}>{p.name}</Text>
                      <Text numberOfLines={1} style={{ fontSize: 12, color: s.muted, marginTop: 2 }}>{p.category} · {formatRwf(p.price)}</Text>
                    </View>
                    <Badge tone={tier === 'out' ? 'red' : tier === 'low' ? 'amber' : 'green'} dot>
                      {tier === 'out' ? 'Out of stock' : tier === 'low' ? `Low · ${p.stock}` : `${p.stock} in stock`}
                    </Badge>
                  </TouchableOpacity>
                );
              })
            )}
            {filteredInventory.length > 0 ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 10, borderTopWidth: 1, borderTopColor: s.divider }}>
                <Text style={{ fontSize: 12.5, color: s.muted }}>
                  {`${(inventoryPage - 1) * INVENTORY_PER_PAGE + 1}–${Math.min(filteredInventory.length, inventoryPage * INVENTORY_PER_PAGE)} of ${filteredInventory.length}`}
                </Text>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  {[
                    { icon: ChevronLeft, disabled: inventoryPage === 1, onPress: () => setInventoryPage((pg) => pg - 1), label: 'Previous page' },
                    { icon: ChevronRight, disabled: inventoryPage === totalPages, onPress: () => setInventoryPage((pg) => pg + 1), label: 'Next page' },
                  ].map(({ icon: Icon, disabled, onPress, label }) => (
                    <TouchableOpacity
                      key={label}
                      accessibilityLabel={label}
                      disabled={disabled}
                      onPress={onPress}
                      style={{ width: 34, height: 34, borderRadius: 8, borderWidth: 1, borderColor: s.border, alignItems: 'center', justifyContent: 'center', opacity: disabled ? 0.4 : 1 }}
                    >
                      <Icon size={16} color={s.body} />
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            ) : null}
          </Card>
        </View>
      </ScrollView>
    </View>
  );
};

function buildReportHtml(data: {
  adminName: string; adminEmail: string; totalUsers: number; totalProducts: number; totalStock: number;
  totalCategories: number; totalSections: number; totalOrders: number; totalRevenue: number;
  revenueByCategory: { name: string; value: number }[]; categoryTotal: number;
  topProducts: { name: string; revenue: number; units: number }[];
  statusCounts: { status: string; count: number }[];
}): string {
  const esc = (v: string) => v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const td = 'padding:8px 4px 8px 0;font-size:14px;border-bottom:1px solid #eee;';
  const th = 'padding-bottom:8px;font-size:13px;border-bottom:1px solid #ccc;';
  const h2 = 'font-size:18px;font-weight:800;border-bottom:2px solid #1a1a1a;padding-bottom:10px;margin:0 0 16px;';
  const rows = (pairs: [string, string][]) =>
    pairs.map(([l, v]) => `<tr><td style="${td}color:#555;">${esc(l)}</td><td style="${td}text-align:right;font-weight:700;">${esc(v)}</td></tr>`).join('');
  return `<!DOCTYPE html><html><head><meta charset="utf-8" /></head><body style="margin:0;">
    <div style="padding:32px;color:#1a1a1a;background:#fff;font-family:sans-serif;">
      <h1 style="font-size:26px;font-weight:900;margin:0 0 6px;">Store Summary Report</h1>
      <p style="font-size:14px;color:#666;margin:0 0 32px;">Generated ${new Date().toLocaleDateString()} ${new Date().toLocaleTimeString()}</p>
      <h2 style="${h2}">Overview</h2>
      <table style="width:100%;border-collapse:collapse;margin-bottom:32px;"><tbody>${rows([
        ['Total Users', String(data.totalUsers)],
        ['Total Products', String(data.totalProducts)],
        ['Total Stock Across All Products', String(data.totalStock)],
        ['Total Categories', String(data.totalCategories)],
        ['Total Sub-Sections', String(data.totalSections)],
        ['Total Orders', String(data.totalOrders)],
        ['Total Revenue (confirmed payments)', formatRwf(data.totalRevenue)],
      ])}</tbody></table>
      <h2 style="${h2}">Revenue by Category</h2>
      <table style="width:100%;border-collapse:collapse;margin-bottom:32px;">
        <thead><tr><th style="${th}text-align:left;">Category</th><th style="${th}text-align:right;">Revenue</th><th style="${th}text-align:right;">Share</th></tr></thead>
        <tbody>${data.revenueByCategory.length === 0
          ? `<tr><td colspan="3" style="${td}color:#888;">No revenue recorded yet.</td></tr>`
          : data.revenueByCategory.map((c) => `<tr><td style="${td}">${esc(c.name)}</td><td style="${td}text-align:right;">${formatRwf(c.value)}</td><td style="${td}text-align:right;">${data.categoryTotal ? ((c.value / data.categoryTotal) * 100).toFixed(1) : '0'}%</td></tr>`).join('')}</tbody>
      </table>
      <h2 style="${h2}">Top-Selling Products</h2>
      <table style="width:100%;border-collapse:collapse;margin-bottom:32px;">
        <thead><tr><th style="${th}text-align:left;">Product</th><th style="${th}text-align:right;">Units Sold</th><th style="${th}text-align:right;">Revenue</th></tr></thead>
        <tbody>${data.topProducts.length === 0
          ? `<tr><td colspan="3" style="${td}color:#888;">No sales yet.</td></tr>`
          : data.topProducts.map((p) => `<tr><td style="${td}">${esc(p.name)}</td><td style="${td}text-align:right;">${p.units}</td><td style="${td}text-align:right;">${formatRwf(p.revenue)}</td></tr>`).join('')}</tbody>
      </table>
      <h2 style="${h2}">Orders by Status</h2>
      <table style="width:100%;border-collapse:collapse;margin-bottom:32px;"><tbody>${rows(data.statusCounts.map((x) => [x.status, String(x.count)]))}</tbody></table>
      <div style="margin-top:40px;font-size:13px;color:#666;">
        <p><strong>Issued by:</strong> ${esc(data.adminName)}</p>
        ${data.adminEmail ? `<p><strong>Email:</strong> ${esc(data.adminEmail)}</p>` : ''}
      </div>
      <div style="margin-top:48px;padding-top:28px;border-top:2px solid #0B5D3B;text-align:center;">
        <p style="font-size:20px;font-weight:900;margin:0 0 4px;color:#0B5D3B;">KuISOKO</p>
        <p style="font-size:13px;margin:0;color:#888;">Generated by the KuISOKO Admin Dashboard.</p>
      </div>
    </div>
  </body></html>`;
}

export default AdminDashboardScreen;
