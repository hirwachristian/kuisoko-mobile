import React, { useCallback, useMemo, useRef, useState } from 'react';
import { View, Text, FlatList, TextInput, TouchableOpacity, Image, KeyboardAvoidingView, Platform, ActivityIndicator, Alert, Linking } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import * as ImagePicker from 'expo-image-picker';
import { Send, Paperclip, FileText, MessagesSquare } from 'lucide-react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../../context/AuthContext';
import { useAdminNotifications } from '../../context/AdminNotificationsContext';
import { fetchThread, sendAdminMessage, uploadFile } from '../../api/admin';
import { ChatMessage } from '../../types';
import { LoadingScreen, EmptyState, useAdminSurface } from '../../components/admin/ui';
import type { AdminMoreStackParamList } from '../../navigation/AdminNavigator';

type Props = NativeStackScreenProps<AdminMoreStackParamList, 'ChatThread'>;

type Row = { kind: 'day'; key: string; label: string } | { kind: 'msg'; key: string; msg: ChatMessage };

const kigaliDayKey = (iso: string) =>
  new Date(iso).toLocaleDateString('en-CA', { timeZone: 'Africa/Kigali' }); // YYYY-MM-DD

const dayLabel = (iso: string) => {
  const key = kigaliDayKey(iso);
  const today = kigaliDayKey(new Date().toISOString());
  const yesterday = kigaliDayKey(new Date(Date.now() - 86400000).toISOString());
  if (key === today) return 'Today';
  if (key === yesterday) return 'Yesterday';
  return new Date(iso).toLocaleDateString('en-GB', { timeZone: 'Africa/Kigali', weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
};

const clock = (iso: string) =>
  new Date(iso).toLocaleTimeString('en-GB', { timeZone: 'Africa/Kigali', hour: '2-digit', minute: '2-digit' });

const AdminChatThreadScreen: React.FC<Props> = ({ route, navigation }) => {
  const { userId, name } = route.params;
  const { token } = useAuth();
  const s = useAdminSurface();
  const insets = useSafeAreaInsets();
  const { refresh: refreshAdminNotifications } = useAdminNotifications();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [body, setBody] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isSending, setIsSending] = useState(false);
  const listRef = useRef<FlatList<Row>>(null);

  // GET /chat/messages/:userId marks this thread's messages read server-side as a side effect
  // (backend/src/routes/chat.ts) - refresh the "More" tab badge right after so it doesn't wait for
  // the next poll tick.
  const load = useCallback(async () => {
    if (!token) return;
    const { messages: fetched } = await fetchThread(userId, token);
    setMessages(fetched);
    refreshAdminNotifications();
  }, [userId, token, refreshAdminNotifications]);

  useFocusEffect(useCallback(() => {
    if (name) navigation.setOptions({ title: name });
    load().catch(() => {}).finally(() => setIsLoading(false));
    const t = setInterval(() => { load().catch(() => {}); }, 10000);
    return () => clearInterval(t);
  }, [load, name, navigation]));

  const rows = useMemo<Row[]>(() => {
    const out: Row[] = [];
    let lastDay = '';
    [...messages]
      .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime())
      .forEach((m) => {
        const day = kigaliDayKey(m.createdAt);
        if (day !== lastDay) {
          out.push({ kind: 'day', key: `day-${day}`, label: dayLabel(m.createdAt) });
          lastDay = day;
        }
        out.push({ kind: 'msg', key: m.id, msg: m });
      });
    return out;
  }, [messages]);

  const handleSend = async () => {
    const text = body.trim();
    if (!token || !text || isSending) return;
    setIsSending(true);
    try {
      const { message } = await sendAdminMessage(userId, { body: text }, token);
      setMessages((prev) => [...prev, message]);
      setBody('');
    } catch (e) {
      Alert.alert('Could not send the message', e instanceof Error ? e.message : 'Please try again.');
    } finally {
      setIsSending(false);
    }
  };

  const handleAttach = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert('Permission needed', 'Allow photo library access to send an attachment.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 });
    if (result.canceled || !token) return;
    const asset = result.assets[0];
    setIsSending(true);
    try {
      const fileName = asset.fileName ?? `chat-${Date.now()}.jpg`;
      const mimeType = asset.mimeType ?? 'image/jpeg';
      const { url } = await uploadFile(asset.uri, fileName, mimeType, token);
      const { message } = await sendAdminMessage(userId, { attachmentUrl: url, attachmentType: mimeType, attachmentName: fileName }, token);
      setMessages((prev) => [...prev, message]);
    } catch (e) {
      Alert.alert('Could not send the attachment', e instanceof Error ? e.message : 'Please try again.');
    } finally {
      setIsSending(false);
    }
  };

  if (isLoading) return <LoadingScreen />;

  const mineBg = '#059669';
  const canSend = !!body.trim() && !isSending;

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: s.canvas }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}>
      <FlatList
        ref={listRef}
        data={rows}
        keyExtractor={(r) => r.key}
        contentContainerStyle={{ padding: 16, flexGrow: 1 }}
        onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: false })}
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={
          <EmptyState icon={MessagesSquare} title="No messages yet" description="Send the first message below." />
        }
        renderItem={({ item: row }) => {
          if (row.kind === 'day') {
            return (
              <View style={{ alignItems: 'center', marginVertical: 10 }}>
                <Text style={{ fontSize: 11.5, fontWeight: '600', color: s.muted, backgroundColor: s.subtle, paddingHorizontal: 10, paddingVertical: 3, borderRadius: 999, overflow: 'hidden' }}>
                  {row.label}
                </Text>
              </View>
            );
          }
          const m = row.msg;
          const mine = m.senderRole === 'admin';
          const isImage = !!m.attachmentUrl && !!m.attachmentType?.startsWith('image');
          return (
            <View style={{ flexDirection: 'row', justifyContent: mine ? 'flex-end' : 'flex-start', marginBottom: 6 }}>
              <View
                style={{
                  maxWidth: '80%',
                  borderRadius: 16,
                  paddingHorizontal: 12,
                  paddingVertical: 8,
                  backgroundColor: mine ? mineBg : s.card,
                  borderWidth: mine ? 0 : 1,
                  borderColor: s.border,
                  borderBottomRightRadius: mine ? 4 : 16,
                  borderBottomLeftRadius: mine ? 16 : 4,
                }}
              >
                {isImage ? (
                  <TouchableOpacity activeOpacity={0.85} onPress={() => m.attachmentUrl && Linking.openURL(m.attachmentUrl)}>
                    <Image source={{ uri: m.attachmentUrl! }} style={{ width: 200, height: 200, borderRadius: 10, marginBottom: m.body ? 6 : 2, backgroundColor: s.subtle }} resizeMode="cover" />
                  </TouchableOpacity>
                ) : m.attachmentUrl ? (
                  <TouchableOpacity onPress={() => Linking.openURL(m.attachmentUrl!)} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: m.body ? 6 : 2 }}>
                    <FileText size={16} color={mine ? '#ffffff' : s.accent} />
                    <Text numberOfLines={1} style={{ fontSize: 13.5, textDecorationLine: 'underline', color: mine ? '#ffffff' : s.accent }}>{m.attachmentName ?? 'Attachment'}</Text>
                  </TouchableOpacity>
                ) : null}
                {m.body ? <Text style={{ fontSize: 14.5, lineHeight: 20, color: mine ? '#ffffff' : s.title }}>{m.body}</Text> : null}
                <Text style={{ fontSize: 10.5, marginTop: 3, alignSelf: 'flex-end', color: mine ? 'rgba(255,255,255,0.75)' : s.faint }}>
                  {clock(m.createdAt)}{mine ? (m.readByUser ? ' · Seen' : ' · Sent') : ''}
                </Text>
              </View>
            </View>
          );
        }}
      />

      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8, paddingHorizontal: 12, paddingTop: 10, paddingBottom: 10 + (Platform.OS === 'ios' ? insets.bottom : 0), backgroundColor: s.card, borderTopWidth: 1, borderTopColor: s.border }}>
        <TouchableOpacity onPress={handleAttach} disabled={isSending} accessibilityLabel="Attach a photo" style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' }}>
          <Paperclip size={20} color={s.muted} />
        </TouchableOpacity>
        <TextInput
          value={body}
          onChangeText={setBody}
          placeholder="Write a reply…"
          placeholderTextColor={s.faint}
          multiline
          style={{
            flex: 1, minHeight: 40, maxHeight: 120,
            borderRadius: 20, borderWidth: 1, borderColor: s.inputBorder, backgroundColor: s.canvas,
            paddingHorizontal: 14, paddingTop: 10, paddingBottom: 10,
            fontSize: 14.5, color: s.title,
          }}
        />
        <TouchableOpacity
          onPress={handleSend}
          disabled={!canSend}
          accessibilityLabel="Send"
          style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: canSend ? mineBg : s.subtle }}
        >
          {isSending ? <ActivityIndicator color="#ffffff" size="small" /> : <Send size={18} color={canSend ? '#ffffff' : s.faint} />}
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
};

export default AdminChatThreadScreen;
