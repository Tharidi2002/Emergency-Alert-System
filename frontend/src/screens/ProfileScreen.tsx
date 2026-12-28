import React, { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import type { PersonalProfile } from '../services/api';

interface ProfileScreenProps {
  profile: PersonalProfile;
  onBack: () => void;
  onSave: (data: { firstName: string; middleName: string | null; lastName: string }) => Promise<void>;
  onDelete: () => void;
  loading?: boolean;
  error?: string;
}

export default function ProfileScreen({ profile, onBack, onSave, onDelete, loading = false, error = '' }: ProfileScreenProps): React.JSX.Element {
  const [firstName, setFirstName] = useState(profile.firstName);
  const [middleName, setMiddleName] = useState(profile.middleName || '');
  const [lastName, setLastName] = useState(profile.lastName);
  const [validationError, setValidationError] = useState('');

  const save = async () => {
    setValidationError('');
    if (!firstName.trim() || !lastName.trim()) {
      setValidationError('First name and last name are required.');
      return;
    }
    await onSave({ firstName: firstName.trim(), middleName: middleName.trim() || null, lastName: lastName.trim() });
  };

  return (
    <ScrollView className="flex-1 bg-slate-50" contentContainerStyle={{ padding: 20 }}>
      <View className="mx-auto w-full max-w-xl rounded-3xl bg-white p-6">
        <Pressable onPress={onBack}><Text className="font-semibold text-dmeas-orange">‹ Back to dashboard</Text></Pressable>
        <Text className="mt-5 text-2xl font-bold text-dmeas-navy">My personal information</Text>
        <Text className="mt-2 text-sm text-slate-500">Username and role are managed by the system.</Text>

        <Text className="mt-6 text-xs font-bold uppercase text-slate-400">Username</Text>
        <Text className="mt-1 rounded-xl bg-slate-100 p-4 text-dmeas-navy">{profile.username}</Text>
        {([['First name', firstName, setFirstName], ['Middle name', middleName, setMiddleName], ['Last name', lastName, setLastName]] as const).map(([label, value, setter]) => (
          <View key={label} className="mt-4">
            <Text className="mb-2 text-sm font-semibold text-dmeas-navy">{label}</Text>
            <TextInput value={value} onChangeText={setter} editable={!loading} className="h-13 rounded-xl border border-slate-200 bg-slate-50 px-4" />
          </View>
        ))}
        {!!(validationError || error) && <Text className="mt-4 text-sm text-red-600">{validationError || error}</Text>}
        <Pressable onPress={save} disabled={loading} className="mt-6 h-14 items-center justify-center rounded-xl bg-dmeas-orange">
          {loading ? <ActivityIndicator color="white" /> : <Text className="font-bold text-white">Save changes</Text>}
        </Pressable>
        <Pressable onPress={onDelete} disabled={loading} className="mt-5 items-center">
          <Text className="font-semibold text-red-600">Request account deletion</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}
