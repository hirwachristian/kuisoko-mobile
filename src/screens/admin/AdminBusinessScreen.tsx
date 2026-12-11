import React, { useCallback, useState } from 'react';
import { View, Text, ScrollView, Alert, RefreshControl } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Trash2, Send, Megaphone } from 'lucide-react-native';
import { useAuth } from '../../context/AuthContext';
import { fetchAppSettings, updateAppSettings, sendAnnouncement, fetchBanners, deactivateBanner } from '../../api/admin';
import { AnnouncementBanner } from '../../types';
import {
  ScreenHeader, LoadingScreen, Card, CardHeader, FieldLabel, TextField, Button, IconButton, EmptyState,
  ToggleRow, Tabs, useAdminSurface, toneColors, shortDate,
} from '../../components/admin/ui';
import AdminPaymentMethods from '../../components/admin/AdminPaymentMethods';

type Duration = 'none' | '1' | '6' | '24' | '72' | '168';
const DURATIONS: { value: Duration; label: string }[] = [
  { value: '1', label: '1 hour' },
  { value: '6', label: '6 hours' },
  { value: '24', label: '24 hours' },
  { value: '72', label: '3 days' },
  { value: '168', label: '7 days' },
  { value: 'none', label: 'No expiry' },
];

const AdminBusinessScreen: React.FC = () => {
  const { token } = useAuth();
  const s = useAdminSurface();
  const [marketingEnabled, setMarketingEnabled] = useState(false);
  const [banners, setBanners] = useState<AnnouncementBanner[]>([]);
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [showAsBanner, setShowAsBanner] = useState(false);
  const [duration, setDuration] = useState<Duration>('24');
  const [isLoading, setIsLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [isSavingToggle, setIsSavingToggle] = useState(false);
  const [isSending, setIsSending] = useState(false);

  const load = useCallback(async () => {
    const [settings, { banners: fetched }] = await Promise.all([fetchAppSettings(), fetchBanners()]);
    setMarketingEnabled(settings.marketingEmailsEnabled);
    setBanners(fetched);
  }, []);

  useFocusEffect(useCallback(() => { load().catch(() => {}).finally(() => setIsLoading(false)); }, [load]));

  const onRefresh = async () => {
    setRefreshing(true);
    await load().catch(() => {});
    setRefreshing(false);
  };

  const handleToggleMarketing = async () => {
    if (!token || isSavingToggle) return;
    const value = !marketingEnabled;
    setMarketingEnabled(value);
    setIsSavingToggle(true);
    try {
      await updateAppSettings({ marketingEmailsEnabled: value }, token);
    } catch (e) {
      setMarketingEnabled(!value);
      Alert.alert('Could not update the setting', e instanceof Error ? e.message : 'Please try again.');
    } finally {
      setIsSavingToggle(false);
    }
  };

  const canSend = marketingEnabled && !!subject.trim() && !!message.trim();

  const handleSend = () => {
    if (!token || !canSend) return;
    Alert.alert('Send this announcement?', 'It will be emailed to every active newsletter subscriber.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Send', onPress: async () => {
          setIsSending(true);
          try {
            const result = await sendAnnouncement({
              subject: subject.trim(), message: message.trim(), showAsBanner,
              bannerDurationHours: showAsBanner && duration !== 'none' ? Number(duration) : null,
            }, token);
            Alert.alert('Announcement sent', `Emailed ${result.sent} of ${result.total} subscribers.`);
            setSubject('');
            setMessage('');
            setShowAsBanner(false);
            await load();
          } catch (e) {
            Alert.alert('Could not send the announcement', e instanceof Error ? e.message : 'Please try again.');
          } finally {
            setIsSending(false);
          }
        },
      },
    ]);
  };

  const handleDeactivateBanner = (b: AnnouncementBanner) => {
    Alert.alert('Turn off this banner?', 'Visitors will stop seeing it right away.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Turn off', style: 'destructive', onPress: async () => {
          if (!token) return;
          setBanners((prev) => prev.filter((x) => x.id !== b.id));
          try {
            await deactivateBanner(b.id, token);
          } catch (e) {
            Alert.alert('Could not turn off the banner', e instanceof Error ? e.message : 'Please try again.');
          }
          load().catch(() => {});
        },
      },
    ]);
  };

  if (isLoading) return <LoadingScreen />;

  const amber = toneColors('amber', s.isDark);

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: s.canvas }}
      contentContainerStyle={{ paddingBottom: 40 }}
      keyboardShouldPersistTaps="handled"
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={s.primary} />}
    >
      <ScreenHeader description="Payment methods, newsletter announcements and site banners." />

      <View style={{ padding: 16, gap: 16 }}>
        <AdminPaymentMethods />

        <Card>
          <CardHeader title="Notifications" />
          <ToggleRow
            label="Push alerts"
            description="Lets you email discounts and specials to everyone on the newsletter."
            value={marketingEnabled}
            onToggle={handleToggleMarketing}
            disabled={isSavingToggle}
          />
        </Card>

        <Card>
          <CardHeader
            title="Send announcement"
            description="Email a discount or special offer to every active newsletter subscriber."
          />
          {!marketingEnabled ? (
            <View style={{ borderRadius: 10, borderWidth: 1, borderColor: amber.border, backgroundColor: amber.bg, padding: 12, marginBottom: 12 }}>
              <Text style={{ fontSize: 13, color: amber.fg, lineHeight: 18 }}>Turn on Push alerts above to send announcements.</Text>
            </View>
          ) : null}
          <FieldLabel>Subject</FieldLabel>
          <TextField value={subject} onChangeText={setSubject} placeholder="20% off this weekend only!" />
          <FieldLabel>Message</FieldLabel>
          <TextField
            value={message}
            onChangeText={setMessage}
            placeholder="Tell your subscribers what's new…"
            multiline
            style={{ minHeight: 110, textAlignVertical: 'top' }}
          />
          <ToggleRow
            label="Also show as a site banner"
            description="Shown above the navbar to every visitor as “Subject: Message”."
            value={showAsBanner}
            onToggle={() => setShowAsBanner((v) => !v)}
          />
          {showAsBanner ? (
            <View style={{ marginBottom: 4 }}>
              <FieldLabel hint="Visitors can't dismiss it">Banner duration</FieldLabel>
              <Tabs value={duration} onChange={setDuration} items={DURATIONS} />
            </View>
          ) : null}
          <Button label={isSending ? 'Sending…' : 'Send announcement'} icon={Send} onPress={handleSend} loading={isSending} disabled={!canSend} style={{ marginTop: 12 }} />
        </Card>

        <Card>
          <CardHeader
            title={`Live site banners${banners.length ? ` · ${banners.length}` : ''}`}
            description="Several can be live at once. Only you can remove one early."
          />
          {banners.length === 0 ? (
            <EmptyState compact icon={Megaphone} title="No live banners" description="Send an announcement with “Also show as a site banner” turned on." />
          ) : (
            <View style={{ borderWidth: 1, borderColor: s.border, borderRadius: 12, overflow: 'hidden' }}>
              {banners.map((b, i) => (
                <View key={b.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderTopWidth: i === 0 ? 0 : 1, borderTopColor: s.divider }}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text numberOfLines={3} style={{ fontSize: 13.5, color: s.body, lineHeight: 19 }}>{b.message}</Text>
                    <Text style={{ fontSize: 12, color: s.faint, marginTop: 3 }}>{b.expiresAt ? `Expires ${shortDate(b.expiresAt)}` : 'No expiry'}</Text>
                  </View>
                  <IconButton icon={Trash2} label="Turn off banner" variant="danger" size={34} onPress={() => handleDeactivateBanner(b)} />
                </View>
              ))}
            </View>
          )}
        </Card>
      </View>
    </ScrollView>
  );
};

export default AdminBusinessScreen;
