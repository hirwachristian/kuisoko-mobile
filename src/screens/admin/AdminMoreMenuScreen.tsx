import React, { useCallback, useState } from 'react';
import { View, Text, TouchableOpacity, ScrollView, Alert, Image } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import {
  Layers, Tag, RotateCcw, Mail, MessageCircle, Store, Megaphone, ShieldCheck, ChevronRight, LogOut,
} from 'lucide-react-native';
import { useAuth } from '../../context/AuthContext';
import { useAdminNotifications } from '../../context/AdminNotificationsContext';
import { useAppTheme } from '../../context/ThemeContext';
import { fetchReturns } from '../../api/admin';
import { Card, CountPill, Avatar, IconChip, SegmentedControl, Tone, useAdminSurface } from '../../components/admin/ui';
import type { AdminMoreStackParamList } from '../../navigation/AdminNavigator';

type Props = NativeStackScreenProps<AdminMoreStackParamList, 'MoreMenu'>;
type BadgeKey = 'chat' | 'enquiry' | 'returns';
type Item = { key: keyof AdminMoreStackParamList; label: string; description: string; icon: any; tone: Tone; badgeKey?: BadgeKey };

const GROUPS: { title: string; items: Item[] }[] = [
  {
    title: 'Catalog',
    items: [
      { key: 'Categories', label: 'Categories', description: 'Sections and sub-categories shoppers browse', icon: Layers, tone: 'green' },
      { key: 'Coupons', label: 'Coupons', description: 'Discount codes and promotions', icon: Tag, tone: 'violet' },
    ],
  },
  {
    title: 'Customers',
    items: [
      { key: 'Messages', label: 'Messages', description: 'Live chat with shoppers', icon: MessageCircle, tone: 'sky', badgeKey: 'chat' },
      { key: 'Enquiries', label: 'Enquiries', description: 'Contact Us form messages', icon: Mail, tone: 'blue', badgeKey: 'enquiry' },
      { key: 'Returns', label: 'Returns', description: 'Return requests to approve or reject', icon: RotateCcw, tone: 'amber', badgeKey: 'returns' },
    ],
  },
  {
    title: 'Settings',
    items: [
      { key: 'StoreConfig', label: 'Store', description: 'Shipping zones and free shipping', icon: Store, tone: 'neutral' },
      { key: 'Business', label: 'Business & notifications', description: 'Payments, announcements and banners', icon: Megaphone, tone: 'orange' },
      { key: 'AccountSecurity', label: 'Account & security', description: 'Your profile, password and 2FA', icon: ShieldCheck, tone: 'neutral' },
    ],
  },
];

const AdminMoreMenuScreen: React.FC<Props> = ({ navigation }) => {
  const { user, token, logout } = useAuth();
  const { mode, setMode } = useAppTheme();
  const s = useAdminSurface();
  const { chatUnreadCount, enquiryUnreadCount } = useAdminNotifications();
  const [pendingReturns, setPendingReturns] = useState(0);

  useFocusEffect(useCallback(() => {
    if (!token) return;
    fetchReturns(token)
      .then(({ returnRequests }) => setPendingReturns(returnRequests.filter((r) => r.status === 'pending').length))
      .catch(() => {});
  }, [token]));

  const badgeCounts: Record<BadgeKey, number> = { chat: chatUnreadCount, enquiry: enquiryUnreadCount, returns: pendingReturns };

  const handleSignOut = () => {
    Alert.alert('Sign out?', 'You will need to sign in again to manage the store.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign out', style: 'destructive', onPress: logout },
    ]);
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: s.canvas }} contentContainerStyle={{ padding: 16, paddingBottom: 40, gap: 20 }}>
      {user ? (
        <TouchableOpacity activeOpacity={0.8} onPress={() => navigation.navigate('AccountSecurity')}>
          <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            {user.profileImage
              ? <Image source={{ uri: user.profileImage }} style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: s.subtle }} />
              : <Avatar name={user.name} size={46} />}
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text numberOfLines={1} style={{ fontSize: 15, fontWeight: '700', color: s.title }}>{user.name}</Text>
              <Text numberOfLines={1} style={{ fontSize: 13, color: s.muted, marginTop: 2 }}>{user.email}</Text>
            </View>
            <ChevronRight size={18} color={s.faint} />
          </Card>
        </TouchableOpacity>
      ) : null}

      {GROUPS.map((group) => (
        <View key={group.title}>
          <Text style={{ fontSize: 12, fontWeight: '600', color: s.muted, marginBottom: 8, marginLeft: 4 }}>{group.title}</Text>
          <Card padded={false}>
            {group.items.map(({ key, label, description, icon, tone, badgeKey }, i) => {
              const count = badgeKey ? badgeCounts[badgeKey] : 0;
              return (
                <TouchableOpacity
                  key={key}
                  activeOpacity={0.7}
                  onPress={() => navigation.navigate(key as any)}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 12, borderTopWidth: i === 0 ? 0 : 1, borderTopColor: s.divider }}
                >
                  <IconChip icon={icon} tone={tone} size={36} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={{ fontSize: 14.5, fontWeight: '600', color: s.title }}>{label}</Text>
                    <Text numberOfLines={1} style={{ fontSize: 12.5, color: s.muted, marginTop: 1 }}>{description}</Text>
                  </View>
                  {count > 0 ? <CountPill count={count} tone={badgeKey === 'returns' ? 'amber' : 'green'} /> : null}
                  <ChevronRight size={18} color={s.faint} />
                </TouchableOpacity>
              );
            })}
          </Card>
        </View>
      ))}

      <View>
        <Text style={{ fontSize: 12, fontWeight: '600', color: s.muted, marginBottom: 8, marginLeft: 4 }}>Appearance</Text>
        <SegmentedControl
          stretch
          value={mode}
          onChange={setMode}
          options={[
            { value: 'light', label: 'Light' },
            { value: 'dark', label: 'Dark' },
            { value: 'system', label: 'System' },
          ]}
        />
      </View>

      <TouchableOpacity activeOpacity={0.8} onPress={handleSignOut}>
        <Card style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 14 }}>
          <LogOut size={17} color={s.danger} />
          <Text style={{ fontSize: 15, fontWeight: '600', color: s.danger }}>Sign out</Text>
        </Card>
      </TouchableOpacity>
    </ScrollView>
  );
};

export default AdminMoreMenuScreen;
