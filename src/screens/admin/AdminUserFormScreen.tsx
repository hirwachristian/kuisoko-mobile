import React, { useEffect, useLayoutEffect, useState } from 'react';
import { View, Text, ScrollView, Alert, KeyboardAvoidingView, Platform, TouchableOpacity } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Eye, EyeOff, Trash2 } from 'lucide-react-native';
import { useAuth } from '../../context/AuthContext';
import { fetchUsers, createUser, updateUser, deleteUser } from '../../api/admin';
import {
  Card, CardHeader, FieldLabel, TextField, Button, LinkButton, SegmentedControl, ToggleRow, LoadingScreen, useAdminSurface,
} from '../../components/admin/ui';
import type { AdminUsersStackParamList } from '../../navigation/AdminNavigator';

type Props = NativeStackScreenProps<AdminUsersStackParamList, 'UserForm'>;
type Role = 'user' | 'admin' | 'rider';

const ROLE_HINT: Record<Role, string> = {
  user: 'Can shop, track orders and chat with support.',
  rider: 'Sees the deliveries assigned to them in the rider app.',
  admin: 'Full access to this admin area. Give this role with care.',
};

const AdminUserFormScreen: React.FC<Props> = ({ route, navigation }) => {
  const { userId } = route.params;
  const isEditing = !!userId;
  const { token, user: currentUser } = useAuth();
  const s = useAdminSurface();

  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [address, setAddress] = useState('');
  const [role, setRole] = useState<Role>('user');
  const [isActive, setIsActive] = useState(true);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(isEditing);
  const [isSaving, setIsSaving] = useState(false);

  useLayoutEffect(() => {
    navigation.setOptions({ title: isEditing ? 'Edit user' : 'Add user' });
  }, [navigation, isEditing]);

  useEffect(() => {
    if (!userId || !token) return;
    fetchUsers(token)
      .then(({ users }) => {
        const u = users.find((x) => x.id === userId);
        if (u) {
          setName(u.name);
          setUsername(u.username);
          setEmail(u.email);
          setPhoneNumber(u.phoneNumber ?? '');
          setAddress(u.address ?? '');
          setRole(u.role);
          setIsActive(u.isActive !== false);
        }
      })
      .catch(() => Alert.alert('Could not load user', 'Please go back and try again.'))
      .finally(() => setIsLoading(false));
  }, [userId, token]);

  const handleSave = async () => {
    if (!token) return;
    if (!name.trim() || !email.trim() || (!isEditing && !password)) {
      Alert.alert('Missing details', isEditing ? 'Name and email are required.' : 'Name, email and a password are required.');
      return;
    }
    setIsSaving(true);
    try {
      if (isEditing) {
        await updateUser(userId!, {
          name: name.trim(), username: username.trim() || undefined, email: email.trim(),
          phoneNumber: phoneNumber.trim(), address: address.trim(), role, isActive,
          ...(password ? { password } : {}),
        }, token);
      } else {
        await createUser({
          name: name.trim(), username: username.trim() || undefined, email: email.trim(),
          phoneNumber: phoneNumber.trim(), address: address.trim(), role, password,
        }, token);
      }
      navigation.goBack();
    } catch (e) {
      Alert.alert('Could not save user', e instanceof Error ? e.message : 'Please try again.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = () => {
    Alert.alert('Delete user?', `${name || 'This account'} will be permanently removed. This cannot be undone.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete', style: 'destructive', onPress: async () => {
          if (!token || !userId) return;
          try {
            await deleteUser(userId, token);
            navigation.goBack();
          } catch (e) {
            Alert.alert('Could not delete user', e instanceof Error ? e.message : 'Please try again.');
          }
        },
      },
    ]);
  };

  const isSelf = currentUser?.id === userId;

  if (isLoading) return <LoadingScreen />;

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={90}>
      <ScrollView style={{ flex: 1, backgroundColor: s.canvas }} contentContainerStyle={{ padding: 16, paddingBottom: 40, gap: 14 }} keyboardShouldPersistTaps="handled">
        <Card>
          <CardHeader title="Profile" description="How this person appears across the store." style={{ marginBottom: 0 }} />
          <FieldLabel>Full name</FieldLabel>
          <TextField value={name} onChangeText={setName} placeholder="Enter full name" autoCapitalize="words" />
          <FieldLabel hint="Leave blank to create one automatically.">Username</FieldLabel>
          <TextField value={username} onChangeText={setUsername} placeholder="e.g. jdoe" autoCapitalize="none" autoCorrect={false} />
        </Card>

        <Card>
          <CardHeader title="Contact" style={{ marginBottom: 0 }} />
          <FieldLabel>Email</FieldLabel>
          <TextField value={email} onChangeText={setEmail} placeholder="example@kuisoko.com" autoCapitalize="none" keyboardType="email-address" autoCorrect={false} />
          <FieldLabel>Phone number</FieldLabel>
          <TextField value={phoneNumber} onChangeText={setPhoneNumber} placeholder="e.g. 0783655163" keyboardType="phone-pad" />
          <FieldLabel>Address</FieldLabel>
          <TextField value={address} onChangeText={setAddress} placeholder="Street, district" />
        </Card>

        <Card>
          <CardHeader title="Access" style={{ marginBottom: 12 }} />
          <SegmentedControl
            stretch
            value={role}
            onChange={setRole}
            options={[
              { value: 'user', label: 'Customer' },
              { value: 'rider', label: 'Rider' },
              { value: 'admin', label: 'Admin' },
            ]}
          />
          <Text style={{ fontSize: 12.5, color: s.muted, marginTop: 8, lineHeight: 17 }}>{ROLE_HINT[role]}</Text>

          <FieldLabel hint={isEditing ? 'Leave blank to keep the current password.' : undefined}>{isEditing ? 'New password' : 'Password'}</FieldLabel>
          <View>
            <TextField
              value={password}
              onChangeText={setPassword}
              placeholder={isEditing ? '••••••••' : 'Enter a password for the user'}
              secureTextEntry={!showPassword}
              autoCapitalize="none"
              autoCorrect={false}
              style={{ paddingRight: 44 }}
            />
            <TouchableOpacity
              onPress={() => setShowPassword((v) => !v)}
              style={{ position: 'absolute', right: 6, top: 0, bottom: 0, width: 36, alignItems: 'center', justifyContent: 'center' }}
              accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
            >
              {showPassword ? <EyeOff size={18} color={s.faint} /> : <Eye size={18} color={s.faint} />}
            </TouchableOpacity>
          </View>

          {isEditing ? (
            <View style={{ marginTop: 6, borderTopWidth: 1, borderTopColor: s.divider }}>
              <ToggleRow
                label="Account active"
                description={isSelf ? 'You cannot deactivate your own account.' : isActive ? 'This person can sign in.' : 'Deactivated: this person cannot sign in.'}
                value={isActive}
                onToggle={() => setIsActive((v) => !v)}
                disabled={isSelf}
              />
            </View>
          ) : null}
        </Card>

        <Button label={isEditing ? 'Save changes' : 'Create user'} onPress={handleSave} loading={isSaving} />
        {isEditing && !isSelf ? (
          <View style={{ alignItems: 'center' }}>
            <LinkButton label="Delete this user" icon={Trash2} tone="danger" onPress={handleDelete} />
          </View>
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

export default AdminUserFormScreen;
