import React, { useCallback, useMemo, useState } from 'react';
import { View, Text, FlatList, TouchableOpacity, RefreshControl } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { CheckCircle2, Inbox, CornerUpLeft } from 'lucide-react-native';
import { useAuth } from '../../context/AuthContext';
import { fetchEnquiries } from '../../api/admin';
import { Enquiry } from '../../types';
import {
  ScreenHeader, LoadingScreen, Tabs, SearchField, Avatar, EmptyState, Button,
  useAdminSurface, timeAgo,
} from '../../components/admin/ui';
import type { AdminMoreStackParamList } from '../../navigation/AdminNavigator';

type Props = NativeStackScreenProps<AdminMoreStackParamList, 'Enquiries'>;
type Tab = 'new' | 'replied' | 'all';

const TABS: { value: Tab; label: string }[] = [
  { value: 'new', label: 'Awaiting reply' },
  { value: 'replied', label: 'Replied' },
  { value: 'all', label: 'All' },
];

const AdminEnquiriesScreen: React.FC<Props> = ({ navigation }) => {
  const { token } = useAuth();
  const s = useAdminSurface();
  const [enquiries, setEnquiries] = useState<Enquiry[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [tab, setTab] = useState<Tab>('new');
  const [search, setSearch] = useState('');

  const load = useCallback(async () => {
    if (!token) return;
    const { enquiries: fetched } = await fetchEnquiries(token);
    setEnquiries(fetched);
  }, [token]);

  useFocusEffect(useCallback(() => {
    load().catch(() => {}).finally(() => setIsLoading(false));
  }, [load]));

  const onRefresh = async () => {
    setRefreshing(true);
    await load().catch(() => {});
    setRefreshing(false);
  };

  const counts = useMemo(() => ({
    new: enquiries.filter((e) => e.status !== 'replied').length,
    replied: enquiries.filter((e) => e.status === 'replied').length,
    all: enquiries.length,
  }), [enquiries]);
  const unreadCount = enquiries.filter((e) => e.unread).length;

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enquiries
      .filter((e) => tab === 'all' || (tab === 'replied' ? e.status === 'replied' : e.status !== 'replied'))
      .filter((e) => !q || [e.name, e.email, e.subject, e.message].some((v) => (v ?? '').toLowerCase().includes(q)))
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [enquiries, tab, search]);

  if (isLoading) return <LoadingScreen />;

  const description = counts.new
    ? `${counts.new} awaiting a reply${unreadCount ? ` · ${unreadCount} unread` : ''} · replies are emailed to the sender`
    : 'Messages from the Contact Us form. Replies are emailed straight to the sender.';

  return (
    <View style={{ flex: 1, backgroundColor: s.canvas }}>
      <FlatList
        data={visible}
        keyExtractor={(e) => e.id}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={s.primary} />}
        contentContainerStyle={{ paddingBottom: 32 }}
        ListHeaderComponent={
          <ScreenHeader description={description}>
            <Tabs
              value={tab}
              onChange={setTab}
              items={TABS.map((t) => ({ value: t.value, label: t.label, count: counts[t.value], highlight: t.value === 'new' }))}
            />
            <SearchField value={search} onChangeText={setSearch} placeholder="Search name, email or subject" />
          </ScreenHeader>
        }
        ListEmptyComponent={
          <EmptyState
            icon={tab === 'new' && !search ? CheckCircle2 : Inbox}
            title={search ? 'No matches' : tab === 'new' ? 'All caught up' : enquiries.length === 0 ? 'No enquiries yet' : 'Nothing here'}
            description={search
              ? 'Try a different name, email or subject.'
              : tab === 'new' ? 'Every enquiry has been answered.' : 'Messages sent through the Contact Us form appear here.'}
            action={search ? <Button label="Clear search" size="sm" variant="secondary" onPress={() => setSearch('')} /> : undefined}
          />
        }
        renderItem={({ item: e }) => (
          <TouchableOpacity
            activeOpacity={0.7}
            onPress={() => {
              setEnquiries((prev) => prev.map((x) => (x.id === e.id ? { ...x, unread: false } : x)));
              navigation.navigate('EnquiryDetail', { enquiryId: e.id });
            }}
            style={{ flexDirection: 'row', gap: 12, paddingHorizontal: 16, paddingVertical: 14, backgroundColor: s.card, borderBottomWidth: 1, borderBottomColor: s.divider }}
          >
            <Avatar name={e.name} size={38} tone={e.unread ? 'green' : 'neutral'} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <Text numberOfLines={1} style={{ flex: 1, fontSize: 14, color: s.title, fontWeight: e.unread ? '700' : '500' }}>{e.name}</Text>
                <Text style={{ fontSize: 12, color: s.faint }}>{timeAgo(e.createdAt)}</Text>
              </View>
              <Text numberOfLines={1} style={{ fontSize: 13, color: e.unread ? s.title : s.body, fontWeight: e.unread ? '600' : '400', marginTop: 2 }}>{e.subject}</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 3 }}>
                <Text numberOfLines={1} style={{ flex: 1, fontSize: 12.5, color: s.faint }}>{e.message}</Text>
                {e.unread
                  ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: '#10b981' }} />
                  : e.status === 'replied' ? <CornerUpLeft size={13} color={s.faint} /> : null}
              </View>
            </View>
          </TouchableOpacity>
        )}
      />
    </View>
  );
};

export default AdminEnquiriesScreen;
