import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, ScrollView, Alert, Image, Linking, Pressable } from 'react-native';
import { Picker } from '@react-native-picker/picker';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import {
  Truck, MapPin, Package, FileText, Trash2, User as UserIcon, Phone, Mail, CreditCard, CheckCircle2, Download, Send, Clock,
} from 'lucide-react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useAuth } from '../../context/AuthContext';
import { useAdminNotifications } from '../../context/AdminNotificationsContext';
import { fetchOrder, updateOrderStatus, confirmOrderPayment, assignOrderRider, deleteOrder, fetchUsers, sendInvoice, markOrderRead } from '../../api/admin';
import { buildInvoiceHtml } from '../../utils/invoice';
import { Order, OrderStatus, User } from '../../types';
import {
  Card, CardHeader, Button, LinkButton, OrderStatusBadge, PaymentStatusBadge, Tabs, InfoRow, LoadingScreen, Badge,
  useAdminSurface, ORDER_STATUS_HEX, formatRwf,
} from '../../components/admin/ui';
import type { AdminOrdersStackParamList } from '../../navigation/AdminNavigator';

type Props = NativeStackScreenProps<AdminOrdersStackParamList, 'OrderDetail'>;

const STATUSES: OrderStatus[] = ['Pending', 'Processing', 'Shipped', 'Delivered', 'Cancelled', 'Returned'];

const fullDate = (iso: string) => {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  return d.toLocaleString('en-GB', { timeZone: 'Africa/Kigali', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
};

const AdminOrderDetailScreen: React.FC<Props> = ({ route, navigation }) => {
  const { orderId } = route.params;
  const { token, user: currentUser } = useAuth();
  const s = useAdminSurface();
  const { refresh: refreshAdminNotifications } = useAdminNotifications();
  const [order, setOrder] = useState<Order | null>(null);
  const [riders, setRiders] = useState<User[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  const [isConfirmingPayment, setIsConfirmingPayment] = useState(false);
  const [isGeneratingInvoice, setIsGeneratingInvoice] = useState(false);
  const [isSendingInvoice, setIsSendingInvoice] = useState(false);

  // Same as the website's handleViewDetails: opening an order marks it read (clears the bell), and
  // a still-Pending order moves to Processing - that status change is what lowers the Orders tab
  // badge (which counts Pending orders).
  const load = useCallback(async () => {
    if (!token) return;
    const [{ order: o }, { users }] = await Promise.all([fetchOrder(orderId, token), fetchUsers(token)]);
    setRiders(users.filter((u) => u.role === 'rider'));
    markOrderRead(orderId, token).catch(() => {});
    if (o.status === 'Pending') {
      const { order: updated } = await updateOrderStatus(orderId, 'Processing', token);
      setOrder(updated);
    } else {
      setOrder(o);
    }
    refreshAdminNotifications();
  }, [orderId, token, refreshAdminNotifications]);

  useEffect(() => {
    load().catch((e) => Alert.alert('Could not load order', e instanceof Error ? e.message : 'Please try again.'));
  }, [load]);

  const handleStatusChange = async (status: OrderStatus) => {
    if (!token || !order || status === order.status) return;
    const previous = order;
    setOrder({ ...order, status }); // instant feedback; rolled back below if the save fails
    setIsSaving(true);
    try {
      const { order: updated } = await updateOrderStatus(order.id, status, token);
      setOrder(updated);
      refreshAdminNotifications();
    } catch (e) {
      setOrder(previous);
      Alert.alert('Could not update status', e instanceof Error ? e.message : 'Please try again.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleConfirmPayment = () => {
    if (!order) return;
    Alert.alert(
      'Confirm payment received?',
      `Only do this once you've actually received ${formatRwf(order.total)} for #${order.orderNumber ?? order.id.slice(0, 8)}.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Confirm',
          onPress: async () => {
            if (!token) return;
            setIsConfirmingPayment(true);
            try {
              const { order: updated } = await confirmOrderPayment(order.id, token);
              setOrder(updated);
            } catch (e) {
              Alert.alert('Could not confirm payment', e instanceof Error ? e.message : 'Please try again.');
            } finally {
              setIsConfirmingPayment(false);
            }
          },
        },
      ]
    );
  };

  const handleAssignRider = async (riderId: string | null) => {
    if (!token || !order || (order.riderId ?? null) === riderId) return;
    setIsSaving(true);
    try {
      const { order: updated } = await assignOrderRider(order.id, riderId, token);
      setOrder(updated);
    } catch (e) {
      Alert.alert('Could not assign rider', e instanceof Error ? e.message : 'Please try again.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDownloadInvoice = async () => {
    if (!order) return;
    setIsGeneratingInvoice(true);
    try {
      const html = await buildInvoiceHtml(order, currentUser?.name ?? 'Admin', currentUser?.email ?? 'admin@example.com');
      const { uri } = await Print.printToFileAsync({ html, base64: false });
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(uri, { mimeType: 'application/pdf', dialogTitle: `Invoice-${order.orderNumber ?? order.id}` });
      }
    } catch (e) {
      Alert.alert('Could not create invoice', e instanceof Error ? e.message : 'Please try again.');
    } finally {
      setIsGeneratingInvoice(false);
    }
  };

  const handleSendInvoice = async () => {
    if (!token || !order) return;
    setIsSendingInvoice(true);
    try {
      const html = await buildInvoiceHtml(order, currentUser?.name ?? 'Admin', currentUser?.email ?? 'admin@example.com');
      const { base64 } = await Print.printToFileAsync({ html, base64: true });
      if (!base64) throw new Error('Could not generate invoice PDF.');
      await sendInvoice(order.id, base64, token);
      Alert.alert('Invoice sent', `Emailed to ${order.deliveryAddress.email}.`);
    } catch (e) {
      Alert.alert('Could not send invoice', e instanceof Error ? e.message : 'Please try again.');
    } finally {
      setIsSendingInvoice(false);
    }
  };

  const handleDelete = () => {
    Alert.alert('Delete order?', 'This permanently removes the order and cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete', style: 'destructive', onPress: async () => {
          if (!token || !order) return;
          try {
            await deleteOrder(order.id, token);
            refreshAdminNotifications();
            navigation.goBack();
          } catch (e) {
            Alert.alert('Could not delete order', e instanceof Error ? e.message : 'Please try again.');
          }
        },
      },
    ]);
  };

  if (!order) return <LoadingScreen />;

  const addr = order.deliveryAddress;
  const itemsSubtotal = order.items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const label = { fontSize: 12, fontWeight: '600' as const, color: s.muted, marginBottom: 8 };
  const line = { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 8, paddingVertical: 3 };
  const lineText = { fontSize: 14, color: s.body, flexShrink: 1 };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: s.canvas }} contentContainerStyle={{ padding: 16, paddingBottom: 40, gap: 14 }}>
      {/* Summary */}
      <Card>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
          <Text style={{ fontSize: 19, fontWeight: '700', color: s.title }}>Order #{order.orderNumber ?? order.id.slice(0, 8)}</Text>
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
          <OrderStatusBadge status={order.status} />
          <PaymentStatusBadge status={order.paymentStatus} />
        </View>
        <Text style={{ marginTop: 8, fontSize: 13, color: s.muted }}>Placed {fullDate(order.date)}</Text>
        <View style={{ height: 1, backgroundColor: s.divider, marginVertical: 14 }} />
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12 }}>
          <View>
            <Text style={{ fontSize: 12, color: s.muted }}>Total</Text>
            <Text style={{ fontSize: 22, fontWeight: '700', color: s.title, fontVariant: ['tabular-nums'] }}>{formatRwf(order.total)}</Text>
          </View>
          <Text style={{ fontSize: 13, color: s.muted }}>
            {order.items.reduce((n, i) => n + i.quantity, 0)} item{order.items.reduce((n, i) => n + i.quantity, 0) === 1 ? '' : 's'}
          </Text>
        </View>
        {order.paymentStatus !== 'paid' ? (
          <Button label="Confirm payment received" icon={CheckCircle2} variant="secondary" onPress={handleConfirmPayment} loading={isConfirmingPayment} style={{ marginTop: 14 }} />
        ) : null}
      </Card>

      {/* Status */}
      <Card>
        <CardHeader title="Status" description={isSaving ? 'Saving…' : 'Tap to move this order along. The customer is notified.'} />
        <Tabs
          value={order.status}
          onChange={handleStatusChange}
          items={STATUSES.map((st) => ({ value: st, label: st, dot: ORDER_STATUS_HEX[st] }))}
        />
      </Card>

      {/* Rider */}
      <Card>
        <CardHeader
          title="Delivery rider"
          description={riders.length === 0 ? 'No rider accounts yet. Create one under Users with the Rider role.' : 'Assigned riders see this order in their app.'}
          actions={order.riderId ? <Badge tone="green" dot>Assigned</Badge> : <Badge>Not assigned</Badge>}
        />
        {riders.length > 0 ? (
          <View style={{ borderWidth: 1, borderColor: s.inputBorder, borderRadius: 10, overflow: 'hidden', backgroundColor: s.card }}>
            <Picker
              selectedValue={order.riderId ?? ''}
              onValueChange={(v) => handleAssignRider(v ? String(v) : null)}
              enabled={!isSaving}
              mode="dropdown"
              dropdownIconColor={s.muted}
              style={{ color: s.title }}
              itemStyle={{ color: s.title, fontSize: 16 }}
            >
              <Picker.Item label="Not assigned" value="" />
              {riders.map((r) => <Picker.Item key={r.id} label={r.name} value={r.id} />)}
            </Picker>
          </View>
        ) : null}
      </Card>

      {/* Customer & delivery */}
      <Card>
        <Text style={label}>Customer</Text>
        <View style={line}>
          <UserIcon size={15} color={s.faint} />
          <Text style={[lineText, { fontWeight: '600', color: s.title }]}>{order.customerName || addr?.fullName}</Text>
        </View>
        {addr?.phoneNumber ? (
          <Pressable style={line} onPress={() => Linking.openURL(`tel:${addr.phoneNumber}`)} accessibilityRole="link">
            <Phone size={15} color={s.faint} />
            <Text style={[lineText, { color: s.accent }]}>{addr.phoneNumber}</Text>
          </Pressable>
        ) : null}
        {addr?.email ? (
          <Pressable style={line} onPress={() => Linking.openURL(`mailto:${addr.email}`)} accessibilityRole="link">
            <Mail size={15} color={s.faint} />
            <Text style={[lineText, { color: s.accent }]} numberOfLines={1}>{addr.email}</Text>
          </Pressable>
        ) : null}

        <View style={{ height: 1, backgroundColor: s.divider, marginVertical: 12 }} />
        <Text style={label}>Delivery address</Text>
        {addr ? (
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <MapPin size={15} color={s.faint} style={{ marginTop: 2 }} />
            <View style={{ flex: 1 }}>
              <Text style={lineText}>{addr.streetAddress}{addr.houseBuildingNumber ? `, ${addr.houseBuildingNumber}` : ''}</Text>
              <Text style={lineText}>{[addr.cityTown, addr.district].filter(Boolean).join(', ')}</Text>
              {addr.country ? <Text style={lineText}>{addr.country}</Text> : null}
              {addr.additionalInfo ? <Text style={{ marginTop: 6, fontSize: 13, color: s.muted, fontStyle: 'italic' }}>“{addr.additionalInfo}”</Text> : null}
            </View>
          </View>
        ) : (
          <Text style={{ fontSize: 14, color: s.muted }}>Not provided</Text>
        )}

        <View style={{ height: 1, backgroundColor: s.divider, marginVertical: 12 }} />
        <Text style={label}>Payment</Text>
        <View style={line}>
          <CreditCard size={15} color={s.faint} />
          <Text style={lineText}>{order.paymentMethod || 'Not specified'}</Text>
        </View>
        {order.riderId ? (
          <>
            <View style={{ height: 1, backgroundColor: s.divider, marginVertical: 12 }} />
            <Text style={label}>Rider</Text>
            <View style={line}>
              <Truck size={15} color={s.faint} />
              <Text style={[lineText, { fontWeight: '600', color: s.title }]}>{order.riderName || 'Assigned'}</Text>
            </View>
          </>
        ) : null}
      </Card>

      {/* Items */}
      <Card>
        <CardHeader title={`Items (${order.items.length})`} />
        {order.items.map((item, i) => {
          const img = (item as any).selectedImage || item.images?.[0];
          return (
            <View
              key={`${item.id}-${i}`}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderTopWidth: i === 0 ? 0 : 1, borderTopColor: s.divider }}
            >
              <View style={{ width: 48, height: 48, borderRadius: 10, backgroundColor: s.subtle, borderWidth: 1, borderColor: s.divider, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
                {img ? <Image source={{ uri: img }} style={{ width: 44, height: 44 }} resizeMode="contain" /> : <Package size={18} color={s.faint} />}
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={{ fontSize: 14, fontWeight: '600', color: s.title }} numberOfLines={2}>{item.name}</Text>
                <Text style={{ fontSize: 12.5, color: s.muted, marginTop: 2 }}>
                  {[item.selectedSize && `Size ${item.selectedSize}`, item.selectedColor, `Qty ${item.quantity}`, `${formatRwf(item.price)} each`].filter(Boolean).join(' · ')}
                </Text>
              </View>
              <Text style={{ fontSize: 14, fontWeight: '700', color: s.title, fontVariant: ['tabular-nums'] }}>{formatRwf(item.price * item.quantity)}</Text>
            </View>
          );
        })}
        <View style={{ marginTop: 10, borderRadius: 12, backgroundColor: s.canvas, paddingHorizontal: 12, paddingVertical: 4 }}>
          <InfoRow label="Subtotal" value={formatRwf(order.subtotal ?? itemsSubtotal)} />
          <InfoRow label={`Delivery${order.shippingZone ? ` · ${order.shippingZone}` : ''}`} value={formatRwf(order.shippingFee ?? 0)} />
          {order.discountAmount ? (
            <InfoRow
              label={`Discount${order.couponCode ? ` · ${order.couponCode}` : ''}`}
              value={<Text style={{ fontSize: 13.5, fontWeight: '600', color: s.accent }}>−{formatRwf(order.discountAmount)}</Text>}
            />
          ) : null}
          <InfoRow label="Total" value={formatRwf(order.total)} strong last />
        </View>
      </Card>

      {/* Tracking */}
      {order.trackingHistory && order.trackingHistory.length > 0 ? (
        <Card>
          <CardHeader title="Tracking history" />
          {[...order.trackingHistory]
            .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
            .map((t, i, arr) => (
              <View key={t.id ?? i} style={{ flexDirection: 'row', gap: 12 }}>
                <View style={{ alignItems: 'center', width: 12 }}>
                  <View style={{ width: 10, height: 10, borderRadius: 5, marginTop: 4, backgroundColor: ORDER_STATUS_HEX[t.status] ?? (i === 0 ? '#10b981' : s.faint) }} />
                  {i < arr.length - 1 ? <View style={{ flex: 1, width: 2, backgroundColor: s.divider, marginVertical: 2 }} /> : null}
                </View>
                <View style={{ flex: 1, paddingBottom: i < arr.length - 1 ? 14 : 0 }}>
                  <Text style={{ fontSize: 14, fontWeight: '600', color: s.title }}>{t.status}</Text>
                  {t.description ? <Text style={{ fontSize: 13, color: s.body, marginTop: 1 }}>{t.description}</Text> : null}
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 3 }}>
                    <Clock size={11} color={s.faint} />
                    <Text style={{ fontSize: 12, color: s.muted }}>{fullDate(t.date)}</Text>
                  </View>
                </View>
              </View>
            ))}
        </Card>
      ) : null}

      {/* Invoice */}
      <Card>
        <CardHeader title="Invoice" description={addr?.email ? `Send a PDF invoice to ${addr.email}, or save it to your phone.` : 'Save a PDF invoice to your phone.'} />
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Button label="Download" icon={Download} variant="secondary" onPress={handleDownloadInvoice} loading={isGeneratingInvoice} style={{ flex: 1 }} />
          <Button label="Email it" icon={Send} onPress={handleSendInvoice} loading={isSendingInvoice} disabled={!addr?.email} style={{ flex: 1 }} />
        </View>
      </Card>

      <View style={{ alignItems: 'center', marginTop: 4 }}>
        <LinkButton label="Delete this order" icon={Trash2} tone="danger" onPress={handleDelete} />
      </View>
    </ScrollView>
  );
};

export default AdminOrderDetailScreen;
