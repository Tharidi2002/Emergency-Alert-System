// The screen where a civilian reports an incident.

import { useState } from 'react';
import { ScrollView, Text, TextInput, View } from 'react-native';
import { AppHeader } from '../components/AppHeader';

// The same design is used for every text box, so it is written once here.
const inputStyle = 'rounded-lg border border-slate-400 bg-white p-3 text-base text-navy';
const labelStyle = 'mb-2 mt-5 text-sm font-semibold text-navy';

export function ReportIncidentScreen(): React.JSX.Element {
  // useState remembers what the user types.
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');

  return (
    <View className="flex-1 bg-page">
      <AppHeader />

      {/* max-w-2xl stops the form from becoming too wide on a computer */}
      <ScrollView contentContainerClassName="w-full max-w-2xl self-center p-4">
        {/* Title card */}
        <View className="rounded-xl border border-slate-200 bg-white p-5">
          <Text className="text-xl font-bold text-navy">Report an Incident</Text>
          <Text className="mt-1 text-sm text-slate-600">
            Tell us what is happening so help can be sent.
          </Text>
        </View>

        {/* Form card */}
        <View className="mt-4 rounded-xl border border-slate-200 bg-white px-5 pb-5">
          <Text className={labelStyle}>What happened?</Text>
          <TextInput
            accessibilityLabel="What happened?"
            className={inputStyle}
            value={name}
            onChangeText={setName}
            placeholder="Example: Flood on Main Street"
            placeholderTextColor="#64748B"
            maxLength={100} // Same limit as the database
          />

          <Text className={labelStyle}>Description</Text>
          <TextInput
            accessibilityLabel="Description"
            className={`${inputStyle} min-h-[120px]`}
            value={description}
            onChangeText={setDescription}
            placeholder="Tell us more about the situation"
            placeholderTextColor="#64748B"
            multiline
            textAlignVertical="top"
          />
        </View>
      </ScrollView>
    </View>
  );
}
