import React, { useCallback, useMemo, useState } from 'react';
import { View, Text, FlatList, TouchableOpacity, RefreshControl } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { CheckCircle2, Inbox } from 'lucide-react-native';
import { useAuth } from '../../context/AuthContext';
import { fetchReturns } from '../../api/admin';
import { ReturnRequest } from '../../types';
import {
  ScreenHeader, LoadingScreen, Tabs, Badge, Avatar, EmptyState, Button, Tone,
  useAdminSurface, timeAgo, formatRwf,
} from '../../components/admin/ui';
import type { AdminMoreStackParamList } from '../../navigation/AdminNavigator';

type Props = NativeStackScreenProps<AdminMoreStackParamList, 'Returns'>;
type Status = ReturnRequest['status'];
type Tab = Status | 'all';

export const RETURN_STATUS_META: Record<Status, { label: string; tone: Tone }> = {
  pending: { label: 'Needs review', tone: 'amber' },
  approved: { label: 'Approved', tone: 'green' },
  rejected: { label: 'Rejected', tone: 'red' },
};

const TABS: { value: Tab; label: string }[] = [
  { value: 'pending', label: 'Needs review' },
  { value: 'approved', label: 'Approved' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'all', label: 'All' },
];

const AdminReturnsScreen: React.FC<Props> = ({ navigation }) => {
  const { token } = useAuth();
  const s = useAdminSurface();
  const [requests, setRequests] = useState<ReturnRequest[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [tab, setTab] = useState<Tab>('pending');

  const load = useCallback(async () => {
    if (!token) return;
    const { returnRequests } = await fetchReturns(token);
    setRequests(returnRequests);
  }, [token]);

  useFocusEffect(useCallback(() => {
    load().catch(() => {}).finally(() => setIsLoading(false));
  }, [load]));

  const onRefresh = async () => {
    setRefreshing(true);
    await load().catch(() => {});
    setRefreshing(false);
  };

  const counts = useMemo(() => {
    const c: Record<Tab, number> = { pending: 0, approved: 0, rejected: 0, all: requests.length };
    requests.forEach((r) => { c[r.status] += 1; });
    return c;
  }, [requests]);

  const visible = useMemo(() => {
    const list = tab === 'all' ? requests : requests.filter((r) => r.status === tab);
    return [...list].sort((a, b) => new Date(b.requestedAt).getTime() - new Date(a.requestedAt).getTime());
  }, [requests, tab]);

  if (isLoading) return <LoadingScreen />;

  const description = counts.pending
    ? `${counts.pending} request${counts.pending === 1 ? '' : 's'} waiting for your decision · approving marks the order Returned and restocks its items`
    : 'Customers can ask to return Delivered orders. Approving marks the order Returned and restocks its items.';

  return (
    <View style={{ flex: 1, backgroundColor: s.canvas }}>
      <FlatList
        data={visible}
        keyExtractor={(r) => r.id}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={s.primary} />}
        contentContainerStyle={{ paddingBottom: 32 }}
        ListHeaderComponent={
          <ScreenHeader description={description}>
            <Tabs
              value={tab}
              onChange={setTab}
              items={TABS.map((t) => ({ value: t.value, label: t.label, count: counts[t.value], highlight: t.value === 'pending' }))}
            />
          </ScreenHeader>
        }
        ListEmptyComponent={
          <EmptyState
            icon={tab === 'pending' ? CheckCircle2 : Inbox}
            title={tab === 'pending' ? 'All caught up' : requests.length === 0 ? 'No return requests yet' : 'Nothing here'}
            description={tab === 'pending'
              ? 'No return requests are waiting for a decision.'
              : requests.length === 0 ? 'When a customer asks to return a delivered order, it shows up here.' : 'No requests with this status.'}
            action={tab !== 'all' && requests.length > 0
              ? <Button label="View all requests" size="sm" variant="secondary" onPress={() => setTab('all')} />
              : undefined}
          />
        }
        renderItem={({ item: r }) => {
          const meta = RETURN_STATUS_META[r.status];
          return (
            <TouchableOpacity
              activeOpacity={0.7}
              onPress={() => {
                setRequests((prev) => prev.map((x) => (x.id === r.id ? { ...x, unread: false } : x)));
                navigation.navigate('ReturnDetail', { returnId: r.id });
              }}
              style={{
                flexDirection: 'row', gap: 12, paddingHorizontal: 16, paddingVertical: 14,
                backgroundColor: s.card, borderBottomWidth: 1, borderBottomColor: s.divider,
              }}
            >
              <Avatar name={r.customerName} size={38} tone="neutral" />
              <View style={{ flex: 1, minWidth: 0 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <Text numberOfLines={1} style={{ flex: 1, fontSize: 14, color: s.title, fontWeight: r.unread ? '700' : '500' }}>{r.customerName}</Text>
                  <Text style={{ fontSize: 12, color: s.faint }}>{timeAgo(r.requestedAt)}</Text>
                </View>
                <Text numberOfLines={1} style={{ fontSize: 12.5, color: s.muted, marginTop: 2 }}>#{r.orderNumber} · {formatRwf(r.total)}</Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 6 }}>
                  <Text numberOfLines={1} style={{ flex: 1, fontSize: 12.5, color: s.faint }}>{r.reason}</Text>
                  {r.unread
                    ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: '#10b981' }} />
                    : tab === 'all' ? <Badge tone={meta.tone}>{meta.label}</Badge> : null}
                </View>
              </View>
            </TouchableOpacity>
          );
        }}
      />
    </View>
  );
};

export default AdminReturnsScreen;
