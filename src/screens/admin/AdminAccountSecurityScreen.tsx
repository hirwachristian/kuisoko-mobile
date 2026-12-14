import React, { useState } from 'react';
import { View, Text, ScrollView, Alert, TouchableOpacity, Image, ActivityIndicator, KeyboardAvoidingView, Platform } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Camera, Eye, EyeOff, ShieldCheck } from 'lucide-react-native';
import { useAuth } from '../../context/AuthContext';
import { updateMe, start2FAEnable, confirm2FAEnable, uploadFile } from '../../api/admin';
import {
  ScreenHeader, Card, CardHeader, FieldLabel, TextField, Button, Badge, Sheet, Avatar,
  useAdminSurface, toneColors,
} from '../../components/admin/ui';

const AdminAccountSecurityScreen: React.FC = () => {
  const { user, token, updateLocalUser, adoptToken } = useAuth();
  const s = useAdminSurface();
  const [name, setName] = useState(user?.name ?? '');
  const [username, setUsername] = useState(user?.username ?? '');
  const [phoneNumber, setPhoneNumber] = useState(user?.phoneNumber ?? '');
  const [address, setAddress] = useState(user?.address ?? '');
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [isSavingPassword, setIsSavingPassword] = useState(false);

  const [twoFASheet, setTwoFASheet] = useState(false);
  const [twoFACode, setTwoFACode] = useState('');
  const [isSending2FA, setIsSending2FA] = useState(false);

  if (!user) return null;

  const profileDirty =
    name.trim() !== (user.name ?? '') ||
    username.trim() !== (user.username ?? '') ||
    phoneNumber.trim() !== (user.phoneNumber ?? '') ||
    address.trim() !== (user.address ?? '');

  const handleChangePhoto = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert('Permission needed', 'Allow photo library access to change your profile photo.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8, allowsEditing: true, aspect: [1, 1] });
    if (result.canceled || !token) return;
    const asset = result.assets[0];
    setIsUploadingPhoto(true);
    try {
      const fileName = asset.fileName ?? `profile-${Date.now()}.jpg`;
      const { url } = await uploadFile(asset.uri, fileName, asset.mimeType ?? 'image/jpeg', token);
      const { user: updated } = await updateMe({ profileImage: url }, token);
      updateLocalUser(updated);
    } catch (e) {
      Alert.alert('Could not update your photo', e instanceof Error ? e.message : 'Please try again.');
    } finally {
      setIsUploadingPhoto(false);
    }
  };

  const handleSaveProfile = async () => {
    if (!token) return;
    if (!name.trim()) {
      Alert.alert('Name required', 'Enter your full name.');
      return;
    }
    setIsSavingProfile(true);
    try {
      const { user: updated } = await updateMe({ name: name.trim(), username: username.trim(), phoneNumber: phoneNumber.trim(), address: address.trim() }, token);
      updateLocalUser(updated);
      Alert.alert('Profile saved', 'Your details have been updated.');
    } catch (e) {
      Alert.alert('Could not save your profile', e instanceof Error ? e.message : 'Please try again.');
    } finally {
      setIsSavingProfile(false);
    }
  };

  const passwordTooShort = newPassword.length > 0 && newPassword.length < 8;

  const handleChangePassword = async () => {
    if (!token || !currentPassword || !newPassword) return;
    setIsSavingPassword(true);
    try {
      const result = await updateMe({ currentPassword, password: newPassword }, token);
      // The new password ends every earlier session; stay signed in here with the fresh token.
      if (result.token) await adoptToken(result.token);
      setCurrentPassword('');
      setNewPassword('');
      Alert.alert('Password changed', 'Use your new password next time you sign in.');
    } catch (e) {
      Alert.alert('Could not change your password', e instanceof Error ? e.message : 'Please try again.');
    } finally {
      setIsSavingPassword(false);
    }
  };

  const handleStart2FA = async () => {
    if (!token) return;
    setIsSending2FA(true);
    try {
      await start2FAEnable(token);
      setTwoFASheet(true);
    } catch (e) {
      Alert.alert('Could not send the code', e instanceof Error ? e.message : 'Please try again.');
    } finally {
      setIsSending2FA(false);
    }
  };

  const handleConfirm2FA = async () => {
    if (!token || twoFACode.length !== 6) return;
    setIsSending2FA(true);
    try {
      const { user: updated } = await confirm2FAEnable(twoFACode, token);
      updateLocalUser(updated);
      setTwoFASheet(false);
      setTwoFACode('');
      Alert.alert('Two-factor is on', 'You will be asked for an emailed code when you sign in.');
    } catch (e) {
      Alert.alert('That code did not work', e instanceof Error ? e.message : 'It may be wrong or expired.');
    } finally {
      setIsSending2FA(false);
    }
  };

  const twoFAOn = user.role === 'admin' || !!user.twoFactorEnabled;
  const green = toneColors('green', s.isDark);
  const EyeIcon = showPasswords ? EyeOff : Eye;

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: s.canvas }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}>
      <ScrollView contentContainerStyle={{ paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        <ScreenHeader description="Your admin profile, photo and sign-in protection." />

        <View style={{ padding: 16, gap: 16 }}>
          <Card>
            <CardHeader title="Profile" />
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 8 }}>
              <TouchableOpacity onPress={handleChangePhoto} disabled={isUploadingPhoto} activeOpacity={0.8} accessibilityLabel="Change profile photo">
                <View style={{ width: 68, height: 68, borderRadius: 34, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: s.subtle }}>
                  {user.profileImage
                    ? <Image source={{ uri: user.profileImage }} style={{ width: 68, height: 68 }} />
                    : <Avatar name={user.name} size={68} />}
                </View>
                <View style={{ position: 'absolute', bottom: -2, right: -2, width: 26, height: 26, borderRadius: 13, backgroundColor: s.primary, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: s.card }}>
                  {isUploadingPhoto ? <ActivityIndicator size="small" color="#ffffff" /> : <Camera size={12} color="#ffffff" />}
                </View>
              </TouchableOpacity>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text numberOfLines={1} style={{ fontSize: 15, fontWeight: '700', color: s.title }}>{user.name}</Text>
                <Text numberOfLines={1} style={{ fontSize: 13, color: s.muted, marginTop: 2 }}>{user.email}</Text>
                <Text style={{ fontSize: 12, color: s.faint, marginTop: 4 }}>Tap the photo to change it</Text>
              </View>
            </View>
            <FieldLabel>Full name</FieldLabel>
            <TextField value={name} onChangeText={setName} placeholder="Full name" />
            <FieldLabel>Username</FieldLabel>
            <TextField value={username} onChangeText={setUsername} placeholder="Username" autoCapitalize="none" autoCorrect={false} />
            <FieldLabel>Phone number</FieldLabel>
            <TextField value={phoneNumber} onChangeText={setPhoneNumber} placeholder="+250…" keyboardType="phone-pad" />
            <FieldLabel>Address</FieldLabel>
            <TextField value={address} onChangeText={setAddress} placeholder="Address" />
            <Button label="Save profile" onPress={handleSaveProfile} loading={isSavingProfile} disabled={!profileDirty} style={{ marginTop: 14 }} />
          </Card>

          <Card>
            <CardHeader
              title="Password"
              actions={
                <TouchableOpacity onPress={() => setShowPasswords((v) => !v)} style={{ flexDirection: 'row', alignItems: 'center', gap: 5, padding: 4 }}>
                  <EyeIcon size={15} color={s.muted} />
                  <Text style={{ fontSize: 12.5, color: s.muted, fontWeight: '600' }}>{showPasswords ? 'Hide' : 'Show'}</Text>
                </TouchableOpacity>
              }
            />
            <FieldLabel>Current password</FieldLabel>
            <TextField value={currentPassword} onChangeText={setCurrentPassword} placeholder="••••••••" secureTextEntry={!showPasswords} autoCapitalize="none" />
            <FieldLabel hint="At least 8 characters">New password</FieldLabel>
            <TextField value={newPassword} onChangeText={setNewPassword} placeholder="••••••••" secureTextEntry={!showPasswords} autoCapitalize="none" />
            {passwordTooShort ? <Text style={{ fontSize: 12, color: s.danger, marginTop: 6 }}>Use at least 8 characters.</Text> : null}
            <Button
              label="Change password"
              variant="secondary"
              onPress={handleChangePassword}
              loading={isSavingPassword}
              disabled={!currentPassword || !newPassword || passwordTooShort}
              style={{ marginTop: 14 }}
            />
          </Card>

          <Card>
            <CardHeader
              title="Two-factor authentication"
              description="We email you a 6-digit code every time you sign in."
              actions={<Badge tone={twoFAOn ? 'green' : 'neutral'} dot>{twoFAOn ? 'On' : 'Off'}</Badge>}
            />
            {twoFAOn ? (
              <View style={{ flexDirection: 'row', gap: 10, borderRadius: 10, borderWidth: 1, borderColor: green.border, backgroundColor: green.bg, padding: 12 }}>
                <ShieldCheck size={16} color={green.fg} />
                <Text style={{ flex: 1, fontSize: 13, lineHeight: 18, color: green.fg }}>
                  {user.role === 'admin' ? 'Required for every admin account, so it stays on.' : 'Your account is protected.'}
                </Text>
              </View>
            ) : (
              <Button label="Turn on two-factor" icon={ShieldCheck} onPress={handleStart2FA} loading={isSending2FA} />
            )}
          </Card>
        </View>
      </ScrollView>

      <Sheet
        visible={twoFASheet}
        onClose={() => setTwoFASheet(false)}
        title="Enter the code"
        description={`We emailed a 6-digit code to ${user.email}.`}
        footer={
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button label="Cancel" variant="secondary" onPress={() => setTwoFASheet(false)} style={{ flex: 1 }} />
            <Button label="Confirm" onPress={handleConfirm2FA} loading={isSending2FA} disabled={twoFACode.length !== 6} style={{ flex: 1 }} />
          </View>
        }
      >
        <TextField
          value={twoFACode}
          onChangeText={(t) => setTwoFACode(t.replace(/\D/g, '').slice(0, 6))}
          placeholder="000000"
          keyboardType="number-pad"
          maxLength={6}
          autoFocus
          style={{ textAlign: 'center', fontSize: 22, letterSpacing: 8 }}
        />
      </Sheet>
    </KeyboardAvoidingView>
  );
};

export default AdminAccountSecurityScreen;
