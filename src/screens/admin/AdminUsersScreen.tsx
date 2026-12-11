import React, { useCallback, useMemo, useState } from 'react';
import { View, Text, FlatList, Pressable, RefreshControl, Image, Alert } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Plus, Users as UsersIcon, ChevronRight } from 'lucide-react-native';
import { useAuth } from '../../context/AuthContext';
import { useAdminNotifications } from '../../context/AdminNotificationsContext';
import { fetchUsers, markUserRead, updateUser } from '../../api/admin';
import { User } from '../../types';
import {
  ScreenHeader, SearchField, Tabs, SegmentedControl, Badge, EmptyState, LoadingScreen, Button, Switch, Avatar,
  useAdminSurface, Tone,
} from '../../components/admin/ui';
import type { AdminUsersStackParamList } from '../../navigation/AdminNavigator';

type Props = NativeStackScreenProps<AdminUsersStackParamList, 'UsersList'>;
type RoleFilter = 'all' | User['role'];
type StatusFilter = 'all' | 'active' | 'inactive';
type Sort = 'newest' | 'oldest' | 'name';

const ROLE_TABS: { value: RoleFilter; label: string }[] = [
  { value: 'all', label: 'All users' },
  { value: 'user', label: 'Customers' },
  { value: 'rider', label: 'Riders' },
  { value: 'admin', label: 'Admins' },
];

const ROLE_META: Record<User['role'], { label: string; tone: Tone }> = {
  user: { label: 'Customer', tone: 'neutral' },
  rider: { label: 'Rider', tone: 'amber' },
  admin: { label: 'Admin', tone: 'green' },
};

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** "12 Mar 2026", or "Today" / "Yesterday" / "3 days ago" for recent sign-ups. */
const joinedLabel = (iso?: string) => {
  if (!iso) return '—';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '—';
  const days = Math.floor((Date.now() - d.getTime()) / 86_400_000);
  if (days < 1) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < 7) return `${days} days ago`;
  return d.toLocaleDateString('en-GB', { timeZone: 'Africa/Kigali', day: 'numeric', month: 'short', year: 'numeric' });
};

const AdminUsersScreen: React.FC<Props> = ({ navigation }) => {
  const { token, user: me } = useAuth();
  const s = useAdminSurface();
  const { refresh: refreshAdminNotifications } = useAdminNotifications();
  const [users, setUsers] = useState<User[]>([]);
  const [query, setQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [sort, setSort] = useState<Sort>('newest');
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  // Same as the website: landing on this list clears every unread sign-up's badge.
  const load = useCallback(async () => {
    if (!token) return;
    const { users: fetched } = await fetchUsers(token);
    setUsers(fetched);
    const unread = fetched.filter((u) => u.unread);
    if (unread.length > 0) {
      await Promise.all(unread.map((u) => markUserRead(u.id, token).catch(() => {})));
      setUsers((prev) => prev.map((u) => (u.unread ? { ...u, unread: false } : u)));
      refreshAdminNotifications();
    }
  }, [token, refreshAdminNotifications]);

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

  const handleToggleActive = async (target: User) => {
    if (!token) return;
    if (me?.id === target.id) {
      Alert.alert('Not allowed', 'You cannot deactivate your own account.');
      return;
    }
    const next = target.isActive === false;
    setTogglingId(target.id);
    setUsers((prev) => prev.map((u) => (u.id === target.id ? { ...u, isActive: next } : u)));
    try {
      await updateUser(target.id, { isActive: next }, token);
    } catch (e) {
      setUsers((prev) => prev.map((u) => (u.id === target.id ? { ...u, isActive: !next } : u)));
      Alert.alert('Could not update user', e instanceof Error ? e.message : 'Please try again.');
    } finally {
      setTogglingId(null);
    }
  };

  const roleCounts = useMemo(() => {
    const c = { all: users.length, user: 0, rider: 0, admin: 0 };
    users.forEach((u) => { c[u.role] += 1; });
    return c;
  }, [users]);
  const inactiveCount = useMemo(() => users.filter((u) => u.isActive === false).length, [users]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = users.filter((u) => {
      if (roleFilter !== 'all' && u.role !== roleFilter) return false;
      if (statusFilter === 'active' && u.isActive === false) return false;
      if (statusFilter === 'inactive' && u.isActive !== false) return false;
      if (!q) return true;
      return [u.name, u.email, u.username, u.phoneNumber, u.role].some((v) => v?.toLowerCase().includes(q));
    });
    const time = (u: User) => (u.registrationDate ? new Date(u.registrationDate).getTime() : 0) || 0;
    if (sort === 'name') return list.sort((a, b) => a.name.localeCompare(b.name));
    if (sort === 'oldest') return list.sort((a, b) => time(a) - time(b));
    return list.sort((a, b) => time(b) - time(a));
  }, [users, query, roleFilter, statusFilter, sort]);

  if (isLoading) return <LoadingScreen />;

  const filtered = !!query.trim() || roleFilter !== 'all' || statusFilter !== 'all';
  const description = [
    plural(roleCounts.all, 'account'), plural(roleCounts.user, 'customer'), plural(roleCounts.rider, 'rider'), plural(roleCounts.admin, 'admin'),
    ...(inactiveCount ? [`${inactiveCount} deactivated`] : []),
  ].join(' · ');

  return (
    <View style={{ flex: 1, backgroundColor: s.canvas }}>
      <FlatList
        data={visible}
        keyExtractor={(u) => u.id}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={{ paddingBottom: 24 }}
        refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={handleRefresh} tintColor={s.primary} />}
        ListHeaderComponent={
          <>
            <ScreenHeader description={description}>
              <Button label="Add user" icon={Plus} onPress={() => navigation.navigate('UserForm', {})} />
              <SearchField value={query} onChangeText={setQuery} placeholder="Search name, email, phone or username" />
              <Tabs value={roleFilter} onChange={setRoleFilter} items={ROLE_TABS.map((t) => ({ value: t.value, label: t.label, count: roleCounts[t.value] }))} />
            </ScreenHeader>
            <View style={{ paddingHorizontal: 16, paddingTop: 14, paddingBottom: 8, gap: 8 }}>
              <SegmentedControl
                stretch
                value={statusFilter}
                onChange={setStatusFilter}
                options={[
                  { value: 'all', label: 'All' },
                  { value: 'active', label: 'Active' },
                  { value: 'inactive', label: 'Deactivated' },
                ]}
              />
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <Text style={{ fontSize: 12.5, color: s.muted }}>{plural(visible.length, 'user')}</Text>
                <SegmentedControl
                  value={sort}
                  onChange={setSort}
                  options={[
                    { value: 'newest', label: 'Newest' },
                    { value: 'oldest', label: 'Oldest' },
                    { value: 'name', label: 'A–Z' },
                  ]}
                />
              </View>
            </View>
          </>
        }
        ListEmptyComponent={
          <EmptyState
            icon={UsersIcon}
            title={filtered ? 'No users match these filters' : 'No users yet'}
            description={filtered ? 'Try another search or clear the filters.' : 'Accounts appear here as customers sign up.'}
            action={filtered ? <Button size="sm" variant="secondary" label="Clear filters" onPress={() => { setQuery(''); setRoleFilter('all'); setStatusFilter('all'); }} /> : undefined}
          />
        }
        renderItem={({ item }) => {
          const isSelf = me?.id === item.id;
          const active = item.isActive !== false;
          const role = ROLE_META[item.role] ?? { label: item.role, tone: 'neutral' as Tone };
          const contact = [item.phoneNumber, item.address].filter(Boolean).join(' · ');
          return (
            <View style={{ marginHorizontal: 16, marginBottom: 10, backgroundColor: s.card, borderRadius: 14, borderWidth: 1, borderColor: s.border, opacity: active ? 1 : 0.85 }}>
              <Pressable
                onPress={() => navigation.navigate('UserForm', { userId: item.id })}
                style={({ pressed }) => ({ flexDirection: 'row', gap: 12, padding: 14, opacity: pressed ? 0.8 : 1 })}
                accessibilityRole="button"
                accessibilityLabel={`Edit ${item.name}`}
              >
                {item.profileImage ? (
                  <Image source={{ uri: item.profileImage }} style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: s.subtle }} />
                ) : (
                  <Avatar name={item.name} size={42} />
                )}
                <View style={{ flex: 1, minWidth: 0 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                    <Text style={{ fontSize: 14.5, fontWeight: '600', color: s.title, flexShrink: 1 }}>{item.name}</Text>
                    {isSelf ? <Badge tone="sky">You</Badge> : null}
                  </View>
                  <Text style={{ fontSize: 12.5, color: s.muted, marginTop: 1 }}>@{item.username}</Text>
                  <Text style={{ fontSize: 13, color: s.body, marginTop: 4 }}>{item.email}</Text>
                  <Text style={{ fontSize: 12.5, color: s.faint, marginTop: 1 }}>{contact || 'No phone or address'}</Text>
                </View>
                <View style={{ alignItems: 'flex-end', gap: 6 }}>
                  <Badge tone={role.tone}>{role.label}</Badge>
                  <ChevronRight size={16} color={s.faint} />
                </View>
              </Pressable>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, paddingHorizontal: 14, paddingVertical: 10, borderTopWidth: 1, borderTopColor: s.divider }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Switch
                    value={active}
                    onValueChange={() => handleToggleActive(item)}
                    disabled={isSelf || togglingId === item.id}
                    accessibilityLabel={active ? `Deactivate ${item.name}` : `Reactivate ${item.name}`}
                  />
                  <Text style={{ fontSize: 13, fontWeight: '500', color: active ? s.body : s.faint }}>{active ? 'Active' : 'Deactivated'}</Text>
                </View>
                <Text style={{ fontSize: 12, color: s.faint }}>Joined {joinedLabel(item.registrationDate)}</Text>
              </View>
            </View>
          );
        }}
      />
    </View>
  );
};

export default AdminUsersScreen;
