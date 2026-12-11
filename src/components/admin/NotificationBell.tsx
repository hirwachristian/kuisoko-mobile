import React, { useCallback, useMemo, useState } from 'react';
import { View, Text, TouchableOpacity, Modal, SectionList, Alert, RefreshControl } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  Bell, BellOff, X, ShoppingCart, User as UserIcon, Star, Mail, MapPinOff, PackageCheck, AlertTriangle, RotateCcw,
  CheckCheck, CheckSquare, Square, Trash2, ListChecks, ChevronRight,
} from 'lucide-react-native';
import { useAuth } from '../../context/AuthContext';
import { useAdminNotifications } from '../../context/AdminNotificationsContext';
import {
  fetchOrders, fetchUsers, fetchProducts, fetchReturns, fetchReviews, fetchSubscribers,
  markOrderRead, markUserRead, markReviewRead, markSubscriberRead, markReturnRead,
  acknowledgeRiderStop, acknowledgeDelivery, fetchDismissedNotificationIds, dismissNotifications,
  markAllNotificationsRead,
} from '../../api/admin';
import SwipeableRow from './SwipeableRow';
import { SegmentedControl, Tone, toneColors, useAdminSurface, timeAgo, dayGroup, formatRwf } from './ui';

const LOW_STOCK_THRESHOLD = 10;

type NotifType = 'order' | 'user' | 'review' | 'subscriber' | 'rider-stopped' | 'delivered' | 'low-stock' | 'return-request';

interface Notif {
  id: string;
  type: NotifType;
  title: string;
  body: string;
  /** Epoch ms of when the event happened; 0 when it has no time (stock alerts). */
  time: number;
  unread: boolean;
  actionLabel: string;
  markRead: () => Promise<unknown> | void;
  go: () => void;
}

const STYLES: Record<NotifType, { icon: any; tone: Tone }> = {
  order: { icon: ShoppingCart, tone: 'green' },
  user: { icon: UserIcon, tone: 'violet' },
  review: { icon: Star, tone: 'amber' },
  subscriber: { icon: Mail, tone: 'blue' },
  'rider-stopped': { icon: MapPinOff, tone: 'red' },
  delivered: { icon: PackageCheck, tone: 'green' },
  'low-stock': { icon: AlertTriangle, tone: 'orange' },
  'return-request': { icon: RotateCcw, tone: 'violet' },
};

const epoch = (iso?: string | null) => {
  if (!iso) return 0;
  const t = new Date(iso).getTime();
  return isNaN(t) ? 0 : t;
};

// Ports frontend/components/NotificationPanel.tsx: the feed is built client-side from data the
// existing endpoints already expose (there's no notifications table), sorted newest first and
// grouped by day, with live stock alerts in their own section underneath. Shown as a full-screen
// modal - the natural phone equivalent of the website's slide-out panel.
const NotificationBell: React.FC = () => {
  const { token } = useAuth();
  const s = useAdminSurface();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<any>();
  const { refresh: refreshAdminNotifications } = useAdminNotifications();
  const [visible, setVisible] = useState(false);
  const [notifications, setNotifications] = useState<Notif[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const close = () => {
    setVisible(false);
    setSelectMode(false);
    setSelectedIds(new Set());
  };

  const load = useCallback(async () => {
    if (!token) return;
    const [ordersRes, usersRes, productsRes, returnsRes, reviewsRes, subsRes, dismissedRes] = await Promise.all([
      fetchOrders(token), fetchUsers(token), fetchProducts(), fetchReturns(token),
      fetchReviews(token).catch(() => ({ reviews: [] })),
      fetchSubscribers(token).catch(() => ({ subscribers: [] })),
      fetchDismissedNotificationIds(token).catch(() => ({ ids: [] as string[] })),
    ]);
    const dismissed = new Set(dismissedRes.ids);
    const toOrder = (orderId: string) => () => navigation.navigate('Orders', { screen: 'OrderDetail', params: { orderId }, initial: false });

    const list: Notif[] = [
      ...ordersRes.orders.map((o): Notif => ({
        id: `order-${o.id}`,
        type: 'order',
        title: 'New order received',
        body: `#${o.orderNumber || o.id} from ${o.customerName} · ${formatRwf(o.total)}`,
        time: epoch(o.date),
        unread: o.unread ?? true,
        actionLabel: 'View order',
        markRead: () => markOrderRead(o.id, token),
        go: toOrder(o.id),
      })),
      ...usersRes.users.map((u): Notif => ({
        id: `user-${u.id}`,
        type: 'user',
        title: 'New customer sign-up',
        body: `${u.name} just joined KuISOKO.`,
        time: epoch(u.registrationDate),
        unread: u.unread ?? true,
        actionLabel: 'View user',
        markRead: () => markUserRead(u.id, token),
        go: () => navigation.navigate('Users', { screen: 'UserForm', params: { userId: u.id }, initial: false }),
      })),
      ...reviewsRes.reviews.map((r): Notif => ({
        id: `review-${r.id}`,
        type: 'review',
        title: 'New product review',
        body: `${r.userName} rated “${r.productName}” ${r.rating}★${r.comment ? `: “${r.comment}”` : ''}`,
        time: epoch(r.date),
        unread: r.unread,
        actionLabel: 'Mark as read',
        markRead: () => markReviewRead(r.id, token),
        go: () => {},
      })),
      ...subsRes.subscribers.map((sub): Notif => ({
        id: `subscriber-${sub.id}`,
        type: 'subscriber',
        title: 'New newsletter subscriber',
        body: `${sub.email} joined the inner circle.`,
        time: epoch(sub.subscribedAt),
        unread: sub.unread,
        actionLabel: 'Send announcement',
        markRead: () => markSubscriberRead(sub.id, token),
        go: () => navigation.navigate('More', { screen: 'Business', initial: false }),
      })),
      ...ordersRes.orders.filter((o) => o.riderStopAlertAt).map((o): Notif => ({
        id: `rider-stop-${o.id}`,
        type: 'rider-stopped',
        title: o.riderName ? `${o.riderName} stopped sharing location` : 'Rider stopped sharing location',
        body: `${o.riderName ?? 'The rider'} stopped sharing their location for #${o.orderNumber ?? o.id} before it was delivered.`,
        time: epoch(o.riderStopAlertAt),
        unread: o.riderStopAlertUnread ?? false,
        actionLabel: 'View order',
        markRead: () => acknowledgeRiderStop(o.id, token),
        go: toOrder(o.id),
      })),
      ...ordersRes.orders.filter((o) => o.deliveryConfirmedAt).map((o): Notif => ({
        id: `delivered-${o.id}`,
        type: 'delivered',
        title: 'Order delivered',
        body: `#${o.orderNumber ?? o.id} for ${o.customerName} was delivered by ${o.riderName ?? 'the rider'} · ${formatRwf(o.total)}`,
        time: epoch(o.deliveryConfirmedAt),
        unread: o.deliveryConfirmedUnread ?? false,
        actionLabel: 'View order',
        markRead: () => acknowledgeDelivery(o.id, token),
        go: toOrder(o.id),
      })),
      ...productsRes.products.filter((p) => p.stock < LOW_STOCK_THRESHOLD).map((p): Notif => ({
        id: `low-stock-${p.id}`,
        type: 'low-stock',
        title: p.stock <= 0 ? 'Out of stock' : 'Low stock',
        body: p.stock <= 0 ? `“${p.name}” is out of stock.` : `“${p.name}” has only ${p.stock} left.`,
        time: 0,
        unread: false,
        actionLabel: 'Manage stock',
        markRead: () => {},
        go: () => navigation.navigate('Products', { screen: 'ProductForm', params: { productId: p.id }, initial: false }),
      })),
      ...returnsRes.returnRequests.map((rr): Notif => ({
        id: `return-request-${rr.id}`,
        type: 'return-request',
        title: rr.status === 'pending' ? 'New return request' : `Return request ${rr.status === 'approved' ? 'approved' : 'rejected'}`,
        body: `${rr.customerName} on #${rr.orderNumber}: “${rr.reason}”`,
        time: epoch(rr.requestedAt),
        unread: rr.unread,
        actionLabel: 'View request',
        markRead: () => markReturnRead(rr.id, token),
        go: () => navigation.navigate('More', { screen: 'ReturnDetail', params: { returnId: rr.id }, initial: false }),
      })),
    ]
      .filter((n) => !dismissed.has(n.id))
      // Newest first, by when each event actually happened.
      .sort((a, b) => b.time - a.time);

    setNotifications(list);
  }, [token, navigation]);

  // Keeps the bell's count fresh whenever the dashboard comes back into view.
  useFocusEffect(useCallback(() => { load().catch(() => {}); }, [load]));

  const openPanel = async () => {
    setVisible(true);
    setIsLoading(true);
    await load().catch(() => {});
    setIsLoading(false);
  };

  const unreadCount = notifications.filter((n) => n.unread).length;

  const sections = useMemo(() => {
    const timed = notifications.filter((n) => n.type !== 'low-stock' && (!unreadOnly || n.unread));
    const stock = notifications.filter((n) => n.type === 'low-stock');
    const out: { key: string; title: string; stock?: boolean; data: Notif[] }[] = [];
    timed.forEach((n) => {
      const label = dayGroup(n.time);
      const last = out[out.length - 1];
      if (last && last.title === label) last.data.push(n);
      else out.push({ key: label, title: label, data: [n] });
    });
    if (stock.length) out.push({ key: 'stock', title: `Stock alerts · ${stock.length}`, stock: true, data: stock });
    return out;
  }, [notifications, unreadOnly]);

  const handleOpen = (n: Notif) => {
    if (n.unread) {
      Promise.resolve(n.markRead()).then(() => refreshAdminNotifications()).catch(() => {});
      setNotifications((prev) => prev.map((x) => (x.id === n.id ? { ...x, unread: false } : x)));
    }
    if (n.type === 'review') return; // no review screen in the app yet - opening just marks it read
    close();
    n.go();
  };

  const handleMarkAllRead = async () => {
    if (!token) return;
    const before = notifications;
    setNotifications((prev) => prev.map((n) => ({ ...n, unread: false })));
    try {
      await markAllNotificationsRead(token);
      refreshAdminNotifications();
    } catch (e) {
      setNotifications(before);
      Alert.alert('Could not mark everything read', e instanceof Error ? e.message : 'Please try again.');
    }
  };

  // Dismissal is stored server-side (POST /notifications/dismissed) against the same composite ids
  // the website builds, so dismissing here also hides it on the website and vice versa.
  const handleDismissOne = (id: string) => {
    setNotifications((prev) => prev.filter((n) => n.id !== id));
    if (token) dismissNotifications([id], token).catch(() => {});
  };

  const toggleSelected = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleDismissSelected = () => {
    const ids = Array.from(selectedIds);
    if (!ids.length) return;
    setNotifications((prev) => prev.filter((n) => !selectedIds.has(n.id)));
    setSelectMode(false);
    setSelectedIds(new Set());
    if (token) dismissNotifications(ids, token).catch(() => {});
  };

  const renderRow = (n: Notif) => {
    const { icon: Icon, tone } = STYLES[n.type];
    const c = toneColors(tone, s.isDark);
    const selected = selectedIds.has(n.id);
    const row = (
      <TouchableOpacity
        activeOpacity={0.7}
        onPress={() => (selectMode ? toggleSelected(n.id) : handleOpen(n))}
        style={{
          flexDirection: 'row', gap: 12, paddingHorizontal: 16, paddingVertical: 13,
          backgroundColor: selected ? toneColors('green', s.isDark).bg : s.card,
          borderBottomWidth: 1, borderBottomColor: s.divider,
        }}
      >
        {selectMode ? (
          selected ? <CheckSquare size={20} color={s.primary} style={{ marginTop: 8 }} /> : <Square size={20} color={s.faint} style={{ marginTop: 8 }} />
        ) : null}
        <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: c.bg, alignItems: 'center', justifyContent: 'center' }}>
          <Icon size={16} color={c.fg} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Text numberOfLines={1} style={{ flex: 1, fontSize: 14, fontWeight: n.unread ? '700' : '500', color: n.unread ? s.title : s.body }}>{n.title}</Text>
            {n.time ? (
              <Text style={{ fontSize: 11.5, color: n.unread ? s.accent : s.faint, fontWeight: n.unread ? '600' : '400' }}>{timeAgo(n.time)}</Text>
            ) : null}
          </View>
          <Text numberOfLines={2} style={{ fontSize: 12.5, lineHeight: 17, color: n.unread ? s.body : s.muted, marginTop: 2 }}>{n.body}</Text>
          {!selectMode ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2, marginTop: 5 }}>
              <Text style={{ fontSize: 12, fontWeight: '600', color: s.accent }}>{n.actionLabel}</Text>
              <ChevronRight size={13} color={s.accent} />
            </View>
          ) : null}
        </View>
        {n.unread && !selectMode ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: '#10b981', marginTop: 6 }} /> : null}
      </TouchableOpacity>
    );
    if (selectMode) return row;
    return <SwipeableRow flush deleteLabel="Dismiss" onDelete={() => handleDismissOne(n.id)}>{row}</SwipeableRow>;
  };

  const linkStyle = { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 5, paddingHorizontal: 8, paddingVertical: 6 };

  return (
    <>
      <TouchableOpacity
        onPress={openPanel}
        accessibilityLabel={unreadCount ? `Notifications, ${unreadCount} unread` : 'Notifications'}
        style={{ width: 40, height: 40, borderRadius: 10, backgroundColor: s.card, borderWidth: 1, borderColor: s.border, alignItems: 'center', justifyContent: 'center' }}
      >
        <Bell size={19} color={s.body} />
        {unreadCount > 0 ? (
          <View style={{ position: 'absolute', top: -5, right: -5, minWidth: 18, height: 18, borderRadius: 9, backgroundColor: '#f43f5e', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4, borderWidth: 2, borderColor: s.canvas }}>
            <Text style={{ color: '#ffffff', fontSize: 9.5, fontWeight: '700' }}>{unreadCount > 99 ? '99+' : unreadCount}</Text>
          </View>
        ) : null}
      </TouchableOpacity>

      <Modal visible={visible} animationType="slide" onRequestClose={close} presentationStyle="fullScreen">
        <View style={{ flex: 1, backgroundColor: s.canvas, paddingTop: insets.top }}>
          {/* Header */}
          <View style={{ backgroundColor: s.card, borderBottomWidth: 1, borderBottomColor: s.border, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 10, gap: 10 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 18, fontWeight: '700', color: s.title }}>Notifications</Text>
                <Text style={{ fontSize: 12.5, color: s.muted, marginTop: 1 }}>
                  {unreadCount > 0 ? `${unreadCount} unread · newest first` : 'You’re all caught up · newest first'}
                </Text>
              </View>
              <TouchableOpacity onPress={close} accessibilityLabel="Close notifications" style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: s.subtle, alignItems: 'center', justifyContent: 'center' }}>
                <X size={18} color={s.body} />
              </TouchableOpacity>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <SegmentedControl
                value={unreadOnly ? 'unread' : 'all'}
                onChange={(v) => setUnreadOnly(v === 'unread')}
                options={[
                  { value: 'all', label: 'All' },
                  { value: 'unread', label: 'Unread', count: unreadCount || undefined, countColor: '#059669' },
                ]}
              />
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                {selectMode ? (
                  <>
                    <TouchableOpacity onPress={handleDismissSelected} disabled={!selectedIds.size} style={[linkStyle, { opacity: selectedIds.size ? 1 : 0.4 }]}>
                      <Trash2 size={14} color={s.danger} />
                      <Text style={{ fontSize: 13, fontWeight: '600', color: s.danger }}>Dismiss{selectedIds.size ? ` ${selectedIds.size}` : ''}</Text>
                    </TouchableOpacity>
                    <TouchableOpacity onPress={() => { setSelectMode(false); setSelectedIds(new Set()); }} style={linkStyle}>
                      <Text style={{ fontSize: 13, fontWeight: '600', color: s.body }}>Done</Text>
                    </TouchableOpacity>
                  </>
                ) : (
                  <>
                    {unreadCount > 0 ? (
                      <TouchableOpacity onPress={handleMarkAllRead} style={linkStyle}>
                        <CheckCheck size={14} color={s.accent} />
                        <Text style={{ fontSize: 13, fontWeight: '600', color: s.accent }}>Mark all read</Text>
                      </TouchableOpacity>
                    ) : null}
                    {notifications.length > 0 ? (
                      <TouchableOpacity onPress={() => setSelectMode(true)} style={linkStyle}>
                        <ListChecks size={14} color={s.body} />
                        <Text style={{ fontSize: 13, fontWeight: '600', color: s.body }}>Select</Text>
                      </TouchableOpacity>
                    ) : null}
                  </>
                )}
              </View>
            </View>
          </View>

          <SectionList
            sections={sections}
            keyExtractor={(n) => n.id}
            stickySectionHeadersEnabled
            refreshControl={<RefreshControl refreshing={isLoading} onRefresh={() => { setIsLoading(true); load().catch(() => {}).finally(() => setIsLoading(false)); }} tintColor={s.primary} />}
            contentContainerStyle={{ paddingBottom: 16, flexGrow: 1 }}
            renderSectionHeader={({ section }) => (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 16, paddingTop: 14, paddingBottom: 6, backgroundColor: s.canvas }}>
                {section.stock ? <AlertTriangle size={12} color={toneColors('orange', s.isDark).fg} /> : null}
                <Text style={{ fontSize: 12, fontWeight: '600', color: section.stock ? toneColors('orange', s.isDark).fg : s.muted }}>{section.title}</Text>
              </View>
            )}
            renderItem={({ item }) => renderRow(item)}
            ListEmptyComponent={
              <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32, paddingVertical: 80 }}>
                <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: s.subtle, alignItems: 'center', justifyContent: 'center', marginBottom: 12 }}>
                  <BellOff size={24} color={s.faint} />
                </View>
                <Text style={{ fontSize: 15, fontWeight: '600', color: s.title }}>{unreadOnly ? 'No unread notifications' : 'You’re all caught up'}</Text>
                <Text style={{ fontSize: 13, color: s.muted, textAlign: 'center', marginTop: 4, lineHeight: 18 }}>
                  New orders, returns, reviews and sign-ups will show up here as they happen.
                </Text>
              </View>
            }
            ListFooterComponent={
              sections.length > 0 && !selectMode ? (
                <Text style={{ fontSize: 11.5, color: s.faint, textAlign: 'center', paddingTop: 14 }}>Swipe a notification left to dismiss it</Text>
              ) : undefined
            }
          />

          {/* Labeled close bar - an unmissable way out, as on the website. */}
          <View style={{ backgroundColor: s.card, borderTopWidth: 1, borderTopColor: s.border, paddingHorizontal: 16, paddingTop: 10, paddingBottom: 10 + insets.bottom }}>
            <TouchableOpacity onPress={close} style={{ height: 44, borderRadius: 10, borderWidth: 1, borderColor: s.border, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 6 }}>
              <X size={16} color={s.body} />
              <Text style={{ fontSize: 14, fontWeight: '600', color: s.body }}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </>
  );
};

export default NotificationBell;
