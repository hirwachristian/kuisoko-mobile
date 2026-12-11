import React, { useCallback, useLayoutEffect, useState } from 'react';
import { View, Text, ScrollView, Alert, KeyboardAvoidingView, Platform, TextInput, Linking, TouchableOpacity } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CheckCircle2, Send, Trash2 } from 'lucide-react-native';
import { useAuth } from '../../context/AuthContext';
import { useAdminNotifications } from '../../context/AdminNotificationsContext';
import { fetchEnquiry, replyToEnquiry, deleteEnquiry } from '../../api/admin';
import { Enquiry } from '../../types';
import { LoadingScreen, Badge, Avatar, Button, IconButton, useAdminSurface, toneColors } from '../../components/admin/ui';
import type { AdminMoreStackParamList } from '../../navigation/AdminNavigator';

type Props = NativeStackScreenProps<AdminMoreStackParamList, 'EnquiryDetail'>;

const fullDate = (iso?: string | null) => {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  return d.toLocaleString('en-GB', { timeZone: 'Africa/Kigali', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
};

const AdminEnquiryDetailScreen: React.FC<Props> = ({ route, navigation }) => {
  const { enquiryId } = route.params;
  const { token } = useAuth();
  const s = useAdminSurface();
  const insets = useSafeAreaInsets();
  const { refresh: refreshAdminNotifications } = useAdminNotifications();
  const [enquiry, setEnquiry] = useState<Enquiry | null>(null);
  const [replyBody, setReplyBody] = useState('');
  const [isSending, setIsSending] = useState(false);

  // GET /enquiries/:id marks it read server-side as a side effect (backend/src/routes/enquiries.ts)
  // - refresh the "More" tab badge right after so it doesn't wait for the next poll tick.
  const load = useCallback(async () => {
    if (!token) return;
    const { enquiry: fetched } = await fetchEnquiry(enquiryId, token);
    setEnquiry(fetched);
    refreshAdminNotifications();
  }, [enquiryId, token, refreshAdminNotifications]);

  useFocusEffect(useCallback(() => { load().catch(() => {}); }, [load]));

  const handleDelete = useCallback(() => {
    Alert.alert('Delete enquiry?', `The message from ${enquiry?.name ?? 'this sender'} will be removed for good.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete', style: 'destructive', onPress: async () => {
          if (!token) return;
          try {
            await deleteEnquiry(enquiryId, token);
            refreshAdminNotifications();
            navigation.goBack();
          } catch (e) {
            Alert.alert('Could not delete the enquiry', e instanceof Error ? e.message : 'Please try again.');
          }
        },
      },
    ]);
  }, [enquiry?.name, enquiryId, token, navigation, refreshAdminNotifications]);

  useLayoutEffect(() => {
    navigation.setOptions({
      title: 'Enquiry',
      headerRight: () => <IconButton icon={Trash2} label="Delete enquiry" variant="danger" size={34} onPress={handleDelete} />,
    });
  }, [navigation, handleDelete]);

  const handleReply = async () => {
    const text = replyBody.trim();
    if (!token || !text) return;
    setIsSending(true);
    try {
      const { enquiry: updated } = await replyToEnquiry(enquiryId, text, token);
      setEnquiry(updated);
      setReplyBody('');
    } catch (e) {
      Alert.alert('Could not send the reply', e instanceof Error ? e.message : 'Please try again.');
    } finally {
      setIsSending(false);
    }
  };

  if (!enquiry) return <LoadingScreen />;

  const replied = enquiry.status === 'replied';
  const green = toneColors('green', s.isDark);

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: s.canvas }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 32, gap: 14 }} keyboardShouldPersistTaps="handled">
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={{ fontSize: 17, fontWeight: '700', color: s.title }}>{enquiry.subject}</Text>
            <Text style={{ fontSize: 12.5, color: s.muted, marginTop: 3 }}>{fullDate(enquiry.createdAt)}</Text>
          </View>
          <Badge tone={replied ? 'green' : 'amber'} dot>{replied ? 'Replied' : 'Awaiting reply'}</Badge>
        </View>

        {/* Original message */}
        <View style={{ backgroundColor: s.card, borderWidth: 1, borderColor: s.border, borderRadius: 12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: s.divider }}>
            <Avatar name={enquiry.name} size={36} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text numberOfLines={1} style={{ fontSize: 14, fontWeight: '600', color: s.title }}>{enquiry.name}</Text>
              <TouchableOpacity onPress={() => Linking.openURL(`mailto:${enquiry.email}`)}>
                <Text numberOfLines={1} style={{ fontSize: 12.5, color: s.accent }}>{enquiry.email}</Text>
              </TouchableOpacity>
            </View>
          </View>
          <Text selectable style={{ padding: 14, fontSize: 14, lineHeight: 21, color: s.body }}>{enquiry.message}</Text>
        </View>

        {/* Our reply */}
        {replied && enquiry.replyBody ? (
          <View style={{ marginLeft: 24, backgroundColor: green.bg, borderWidth: 1, borderColor: green.border, borderRadius: 12 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, paddingTop: 12 }}>
              <CheckCircle2 size={14} color={green.fg} />
              <Text style={{ fontSize: 12, fontWeight: '600', color: green.fg, flex: 1 }}>
                Your reply · emailed {fullDate(enquiry.repliedAt)}
              </Text>
            </View>
            <Text selectable style={{ paddingHorizontal: 14, paddingTop: 8, paddingBottom: 14, fontSize: 14, lineHeight: 21, color: s.body }}>{enquiry.replyBody}</Text>
          </View>
        ) : null}
      </ScrollView>

      {/* Composer */}
      {!replied && (
        <View style={{ backgroundColor: s.card, borderTopWidth: 1, borderTopColor: s.border, padding: 12, paddingBottom: 12 + (Platform.OS === 'ios' ? insets.bottom : 0) }}>
          <View style={{ borderRadius: 12, borderWidth: 1, borderColor: s.inputBorder, backgroundColor: s.canvas }}>
            <Text numberOfLines={1} style={{ paddingHorizontal: 12, paddingTop: 10, fontSize: 12, color: s.faint }}>
              To: {enquiry.name} &lt;{enquiry.email}&gt;
            </Text>
            <TextInput
              value={replyBody}
              onChangeText={setReplyBody}
              placeholder={`Write your reply to ${enquiry.name.split(' ')[0]}…`}
              placeholderTextColor={s.faint}
              multiline
              editable={!isSending}
              style={{ minHeight: 80, maxHeight: 160, paddingHorizontal: 12, paddingVertical: 8, fontSize: 14.5, color: s.title, textAlignVertical: 'top' }}
            />
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingHorizontal: 10, paddingBottom: 10 }}>
              <Text style={{ flex: 1, fontSize: 11, color: s.faint }}>Sent by email from the store address</Text>
              <Button label={isSending ? 'Sending…' : 'Send reply'} icon={Send} size="sm" onPress={handleReply} loading={isSending} disabled={!replyBody.trim()} />
            </View>
          </View>
        </View>
      )}
    </KeyboardAvoidingView>
  );
};

export default AdminEnquiryDetailScreen;
