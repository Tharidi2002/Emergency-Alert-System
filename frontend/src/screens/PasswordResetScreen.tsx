import React, { useState } from 'react';
import { ActivityIndicator, Pressable, Text, TextInput, View } from 'react-native';

interface PasswordResetScreenProps {
  onSubmit: (currentPassword: string, newPassword: string) => Promise<void>;
  loading?: boolean;
  error?: string;
}

export default function PasswordResetScreen({
  onSubmit,
  loading = false,
  error = '',
}: PasswordResetScreenProps): React.JSX.Element {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [validationError, setValidationError] = useState('');

  const submit = async () => {
    setValidationError('');
    if (!currentPassword || newPassword.length < 8) {
      setValidationError('Enter your current password and a new password with at least 8 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setValidationError('The new passwords do not match.');
      return;
    }
    await onSubmit(currentPassword, newPassword);
  };

  return (
    <View className="flex-1 justify-center bg-dmeas-navy px-6">
      <View className="mx-auto w-full max-w-md rounded-3xl bg-white p-7">
        <Text className="text-2xl font-bold text-dmeas-navy">Reset your password</Text>
        <Text className="mt-2 text-sm leading-5 text-slate-500">
          This team account must change its temporary password before continuing.
        </Text>

        <TextInput
          value={currentPassword}
          onChangeText={setCurrentPassword}
          placeholder="Current password"
          secureTextEntry
          editable={!loading}
          className="mt-6 h-14 rounded-xl border border-slate-200 bg-slate-50 px-4 text-base"
        />
        <TextInput
          value={newPassword}
          onChangeText={setNewPassword}
          placeholder="New password"
          secureTextEntry
          editable={!loading}
          className="mt-3 h-14 rounded-xl border border-slate-200 bg-slate-50 px-4 text-base"
        />
        <TextInput
          value={confirmPassword}
          onChangeText={setConfirmPassword}
          placeholder="Confirm new password"
          secureTextEntry
          editable={!loading}
          className="mt-3 h-14 rounded-xl border border-slate-200 bg-slate-50 px-4 text-base"
        />

        {!!(validationError || error) && (
          <Text className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">
            {validationError || error}
          </Text>
        )}

        <Pressable
          onPress={submit}
          disabled={loading}
          className="mt-5 h-14 items-center justify-center rounded-xl bg-dmeas-orange"
        >
          {loading ? <ActivityIndicator color="white" /> : <Text className="font-bold text-white">Save new password</Text>}
        </Pressable>
      </View>
    </View>
  );
}
