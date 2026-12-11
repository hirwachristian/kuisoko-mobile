import React, { useCallback, useState } from 'react';
import { View, Text, ScrollView, Alert, Image, Linking, TouchableOpacity, KeyboardAvoidingView, Platform } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Check, X as XIcon, Mail, Phone, Package, CheckCircle2, XCircle } from 'lucide-react-native';
import { useAuth } from '../../context/AuthContext';
import { fetchReturns, markReturnRead, approveReturn, rejectReturn, fetchOrder } from '../../api/admin';
import { Order, ReturnRequest } from '../../types';
import {
  LoadingScreen, Card, Badge, Avatar, Button, TextField, FieldLabel, EmptyState,
  useAdminSurface, toneColors, formatRwf,
} from '../../components/admin/ui';
import { RETURN_STATUS_META } from './AdminReturnsScreen';
import type { AdminMoreStackParamList } from '../../navigation/AdminNavigator';

type Props = NativeStackScreenProps<AdminMoreStackParamList, 'ReturnDetail'>;

const fullDate = (iso?: string | null) => {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  return d.toLocaleString('en-GB', { timeZone: 'Africa/Kigali', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
};

const AdminReturnDetailScreen: React.FC<Props> = ({ route, navigation }) => {
  const { returnId } = route.params;
  const { token } = useAuth();
  const s = useAdminSurface();
  const insets = useSafeAreaInsets();
  const [item, setItem] = useState<ReturnRequest | null>(null);
  const [order, setOrder] = useState<Order | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [showReject, setShowReject] = useState(false);
  const [note, setNote] = useState('');

  const load = useCallback(async () => {
    if (!token) return;
    const { returnRequests } = await fetchReturns(token);
    const found = returnRequests.find((r) => r.id === returnId) ?? null;
    setItem(found);
    setNotFound(!found);
    if (!found) return;
    navigation.setOptions({ title: `Return · #${found.orderNumber}` });
    if (found.unread) markReturnRead(returnId, token).catch(() => {});
    fetchOrder(found.orderId, token).then(({ order: o }) => setOrder(o)).catch(() => {});
  }, [returnId, token, navigation]);

  useFocusEffect(useCallback(() => { load().catch(() => setNotFound(true)); }, [load]));

  const handleApprove = () => {
    Alert.alert('Approve this return?', 'The order will be marked Returned and its items put back in stock.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Approve', onPress: async () => {
          if (!token) return;
          setIsSaving(true);
          try {
            const { returnRequest } = await approveReturn(returnId, token);
            setItem(returnRequest);
          } catch (e) {
            Alert.alert('Could not approve the return', e instanceof Error ? e.message : 'Please try again.');
          } finally {
            setIsSaving(false);
          }
        },
      },
    ]);
  };

  const handleReject = async () => {
    const text = note.trim();
    if (!token || !text) return;
    setIsSaving(true);
    try {
      const { returnRequest } = await rejectReturn(returnId, text, token);
      setItem(returnRequest);
      setShowReject(false);
      setNote('');
    } catch (e) {
      Alert.alert('Could not reject the return', e instanceof Error ? e.message : 'Please try again.');
    } finally {
      setIsSaving(false);
    }
  };

  if (notFound && !item) {
    return (
      <View style={{ flex: 1, backgroundColor: s.canvas }}>
        <EmptyState icon={XCircle} title="Return request not found" description="It may have been removed." />
      </View>
    );
  }
  if (!item) return <LoadingScreen />;

  const meta = RETURN_STATUS_META[item.status];
  const phone = order?.deliveryAddress?.phoneNumber;
  const green = toneColors('green', s.isDark);
  const red = toneColors('red', s.isDark);
  const amber = toneColors('amber', s.isDark);

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: s.canvas }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 32, gap: 16 }} keyboardShouldPersistTaps="handled">
        {/* Summary */}
        <Card>
          <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 }}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={{ fontSize: 17, fontWeight: '700', color: s.title }}>Order #{item.orderNumber}</Text>
              <Text style={{ fontSize: 12.5, color: s.muted, marginTop: 2 }}>Return requested {fullDate(item.requestedAt)}</Text>
            </View>
            <Badge tone={meta.tone} dot>{meta.label}</Badge>
          </View>

          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 14 }}>
            <Avatar name={item.customerName} size={36} />
            <Text numberOfLines={1} style={{ flex: 1, fontSize: 14, fontWeight: '600', color: s.title }}>{item.customerName}</Text>
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14, marginTop: 10 }}>
            {item.customerEmail ? (
              <TouchableOpacity onPress={() => Linking.openURL(`mailto:${item.customerEmail}`)} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Mail size={14} color={s.muted} />
                <Text style={{ fontSize: 13, color: s.accent }}>{item.customerEmail}</Text>
              </TouchableOpacity>
            ) : null}
            {phone ? (
              <TouchableOpacity onPress={() => Linking.openURL(`tel:${phone}`)} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Phone size={14} color={s.muted} />
                <Text style={{ fontSize: 13, color: s.accent }}>{phone}</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        </Card>

        {/* Reason */}
        <View>
          <Text style={{ fontSize: 12, fontWeight: '600', color: s.muted, marginBottom: 8 }}>Customer's reason</Text>
          <View style={{ backgroundColor: s.card, borderWidth: 1, borderColor: s.border, borderLeftWidth: 4, borderLeftColor: amber.dot, borderRadius: 12, padding: 14 }}>
            <Text style={{ fontSize: 14, lineHeight: 21, color: s.body }}>{item.reason}</Text>
          </View>
        </View>

        {/* Order */}
        <View>
          <Text style={{ fontSize: 12, fontWeight: '600', color: s.muted, marginBottom: 8 }}>Order</Text>
          <Card padded={false}>
            {order?.items?.length ? order.items.map((it, i) => {
              const variant = [it.selectedColor, it.selectedSize].filter(Boolean).join(' / ');
              return (
                <View key={it.id ?? i} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderBottomWidth: 1, borderBottomColor: s.divider }}>
                  {it.images?.[0] ? (
                    <Image source={{ uri: it.images[0] }} style={{ width: 44, height: 44, borderRadius: 8, backgroundColor: s.subtle }} />
                  ) : (
                    <View style={{ width: 44, height: 44, borderRadius: 8, backgroundColor: s.subtle, alignItems: 'center', justifyContent: 'center' }}>
                      <Package size={18} color={s.faint} />
                    </View>
                  )}
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text numberOfLines={1} style={{ fontSize: 14, fontWeight: '500', color: s.title }}>{it.name}</Text>
                    <Text style={{ fontSize: 12, color: s.muted, marginTop: 2 }}>Qty {it.quantity}{variant ? ` · ${variant}` : ''}</Text>
                  </View>
                  <Text style={{ fontSize: 13, color: s.body }}>{formatRwf(it.price * it.quantity)}</Text>
                </View>
              );
            }) : (
              <Text style={{ padding: 12, fontSize: 13, color: s.muted, borderBottomWidth: 1, borderBottomColor: s.divider }}>Order #{item.orderNumber}</Text>
            )}
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', padding: 12 }}>
              <Text style={{ fontSize: 13, color: s.muted }}>Order total</Text>
              <Text style={{ fontSize: 14, fontWeight: '700', color: s.title }}>{formatRwf(item.total)}</Text>
            </View>
          </Card>
        </View>

        {/* Outcome */}
        {item.status === 'approved' && (
          <View style={{ flexDirection: 'row', gap: 10, borderRadius: 12, borderWidth: 1, borderColor: green.border, backgroundColor: green.bg, padding: 14 }}>
            <CheckCircle2 size={18} color={green.fg} />
            <Text style={{ flex: 1, fontSize: 13.5, lineHeight: 20, color: green.fg }}>
              Approved{item.resolvedAt ? ` ${fullDate(item.resolvedAt)}` : ''}. The order is marked Returned and its items are back in stock.
            </Text>
          </View>
        )}
        {item.status === 'rejected' && (
          <View style={{ flexDirection: 'row', gap: 10, borderRadius: 12, borderWidth: 1, borderColor: red.border, backgroundColor: red.bg, padding: 14 }}>
            <XCircle size={18} color={red.fg} />
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 13.5, fontWeight: '600', color: red.fg }}>Rejected{item.resolvedAt ? ` ${fullDate(item.resolvedAt)}` : ''}</Text>
              {item.adminNote ? (
                <Text style={{ fontSize: 13.5, lineHeight: 20, color: red.fg, marginTop: 4 }}>Message to the customer: “{item.adminNote}”</Text>
              ) : null}
            </View>
          </View>
        )}
      </ScrollView>

      {/* Decision footer */}
      {item.status === 'pending' && (
        <View style={{ backgroundColor: s.card, borderTopWidth: 1, borderTopColor: s.border, padding: 16, paddingBottom: 16 + insets.bottom, gap: 12 }}>
          {showReject ? (
            <>
              <FieldLabel hint="The customer will see this.">Why are you rejecting it?</FieldLabel>
              <TextField
                value={note}
                onChangeText={setNote}
                placeholder="e.g. Returns are only accepted for damaged or wrong items."
                multiline
                autoFocus
                editable={!isSaving}
                style={{ minHeight: 84, textAlignVertical: 'top' }}
              />
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <Button label="Cancel" variant="ghost" onPress={() => { setShowReject(false); setNote(''); }} disabled={isSaving} style={{ flex: 1 }} />
                <Button label="Reject return" variant="danger" icon={XIcon} onPress={handleReject} loading={isSaving} disabled={!note.trim()} style={{ flex: 1 }} />
              </View>
            </>
          ) : (
            <>
              <Text style={{ fontSize: 12.5, color: s.muted }}>Approving marks the order Returned and restores stock for its items.</Text>
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <Button label="Reject…" variant="secondary" onPress={() => setShowReject(true)} disabled={isSaving} style={{ flex: 1 }} />
                <Button label="Approve return" icon={Check} onPress={handleApprove} loading={isSaving} style={{ flex: 1 }} />
              </View>
            </>
          )}
        </View>
      )}
    </KeyboardAvoidingView>
  );
};

export default AdminReturnDetailScreen;
