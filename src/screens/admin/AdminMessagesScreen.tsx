import React, { useCallback, useMemo, useState } from 'react';
import { View, Text, FlatList, TouchableOpacity, RefreshControl, Image } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { MessagesSquare, Search, Paperclip } from 'lucide-react-native';
import { useAuth } from '../../context/AuthContext';
import { fetchConversations } from '../../api/admin';
import { ChatConversation } from '../../types';
import {
  ScreenHeader, LoadingScreen, SearchField, SegmentedControl, CountPill, Avatar, EmptyState, Button,
  useAdminSurface, timeAgo,
} from '../../components/admin/ui';
import type { AdminMoreStackParamList } from '../../navigation/AdminNavigator';

type Props = NativeStackScreenProps<AdminMoreStackParamList, 'Messages'>;
type Filter = 'all' | 'unread';

const AdminMessagesScreen: React.FC<Props> = ({ navigation }) => {
  const { token } = useAuth();
  const s = useAdminSurface();
  const [conversations, setConversations] = useState<ChatConversation[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');

  const load = useCallback(async () => {
    if (!token) return;
    const { conversations: fetched } = await fetchConversations(token);
    setConversations([...fetched].sort((a, b) => new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime()));
  }, [token]);

  // Refresh on focus and every 15s while the screen is open, like the website's polling.
  useFocusEffect(useCallback(() => {
    load().catch(() => {}).finally(() => setIsLoading(false));
    const t = setInterval(() => { load().catch(() => {}); }, 15000);
    return () => clearInterval(t);
  }, [load]));

  const onRefresh = async () => {
    setRefreshing(true);
    await load().catch(() => {});
    setRefreshing(false);
  };

  const unreadThreads = conversations.filter((c) => c.unreadCount > 0).length;
  const unreadMessages = conversations.reduce((n, c) => n + c.unreadCount, 0);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return conversations.filter((c) => {
      if (filter === 'unread' && c.unreadCount === 0) return false;
      if (!q) return true;
      return [c.name, c.email, c.lastMessageBody ?? ''].some((v) => v.toLowerCase().includes(q));
    });
  }, [conversations, query, filter]);

  if (isLoading) return <LoadingScreen />;

  const description = conversations.length === 0
    ? 'Chats with customers appear here.'
    : unreadMessages
      ? `${unreadMessages} unread message${unreadMessages === 1 ? '' : 's'} in ${unreadThreads} conversation${unreadThreads === 1 ? '' : 's'}`
      : `${conversations.length} conversation${conversations.length === 1 ? '' : 's'} · all caught up`;

  return (
    <View style={{ flex: 1, backgroundColor: s.canvas }}>
      <FlatList
        data={visible}
        keyExtractor={(c) => c.userId}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={s.primary} />}
        contentContainerStyle={{ paddingBottom: 32 }}
        ListHeaderComponent={
          <ScreenHeader description={description}>
            <SearchField value={query} onChangeText={setQuery} placeholder="Search name, email or message" />
            <SegmentedControl
              value={filter}
              onChange={setFilter}
              options={[
                { value: 'all', label: 'All', count: conversations.length },
                { value: 'unread', label: 'Unread', count: unreadThreads, countColor: unreadThreads ? '#059669' : undefined },
              ]}
            />
          </ScreenHeader>
        }
        ListEmptyComponent={
          conversations.length === 0 ? (
            <EmptyState icon={MessagesSquare} title="No conversations yet" description="When a customer sends a message from the shop, it shows up here." />
          ) : query.trim() ? (
            <EmptyState icon={Search} title="No matches" description={`Nothing matches “${query.trim()}”.`}
              action={<Button label="Clear search" size="sm" variant="secondary" onPress={() => setQuery('')} />} />
          ) : (
            <EmptyState icon={MessagesSquare} title="No unread messages" description="You're all caught up."
              action={<Button label="Show all" size="sm" variant="secondary" onPress={() => setFilter('all')} />} />
          )
        }
        renderItem={({ item: c }) => {
          const unread = c.unreadCount > 0;
          const preview = c.lastMessageBody ?? (c.lastMessageAttachmentType ? 'Attachment' : '');
          return (
            <TouchableOpacity
              activeOpacity={0.7}
              onPress={() => {
                setConversations((prev) => prev.map((x) => (x.userId === c.userId ? { ...x, unreadCount: 0 } : x)));
                navigation.navigate('ChatThread', { userId: c.userId, name: c.name });
              }}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 13, backgroundColor: s.card, borderBottomWidth: 1, borderBottomColor: s.divider }}
            >
              {c.profileImage ? (
                <Image source={{ uri: c.profileImage }} style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: s.subtle }} />
              ) : (
                <Avatar name={c.name} size={42} tone={unread ? 'green' : 'neutral'} />
              )}
              <View style={{ flex: 1, minWidth: 0 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <Text numberOfLines={1} style={{ flex: 1, fontSize: 14, color: s.title, fontWeight: unread ? '700' : '500' }}>{c.name}</Text>
                  <Text style={{ fontSize: 12, color: unread ? s.accent : s.faint, fontWeight: unread ? '600' : '400' }}>{timeAgo(c.lastMessageAt)}</Text>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 3 }}>
                  <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 4, minWidth: 0 }}>
                    {!c.lastMessageBody && c.lastMessageAttachmentType ? <Paperclip size={12} color={s.faint} /> : null}
                    <Text numberOfLines={1} style={{ flex: 1, fontSize: 13, color: unread ? s.body : s.muted, fontWeight: unread ? '500' : '400' }}>
                      {c.lastMessageSenderRole === 'admin' ? 'You: ' : ''}{preview}
                    </Text>
                  </View>
                  {unread ? <CountPill count={c.unreadCount} /> : null}
                </View>
              </View>
            </TouchableOpacity>
          );
        }}
      />
    </View>
  );
};

export default AdminMessagesScreen;
