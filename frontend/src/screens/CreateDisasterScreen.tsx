// The screen where an admin creates a disaster without waiting for a report (FR-DR-02).

import { isAxiosError } from 'axios';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { AppHeader } from '../components/AppHeader';
import { LocationPicker } from '../components/LocationPicker';
import { MessageBox } from '../components/MessageBox';
import { OptionPills } from '../components/OptionPills';
import { createDisaster, getReportOptions, type DisasterTypeOption } from '../services/incidentApi';

const inputStyle = 'rounded-lg border border-slate-400 bg-white p-3 text-base text-navy';
const labelStyle = 'mb-2 mt-5 text-sm font-semibold text-navy';

interface Message {
  type: 'success' | 'error';
  title: string;
  lines: string[];
}

// An empty box must not be read as 0, because 0 is a real place on the map.
function toNumber(text: string): number {
  return text.trim() === '' ? NaN : Number(text);
}

export function CreateDisasterScreen(): React.JSX.Element {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [types, setTypes] = useState<DisasterTypeOption[]>([]);
  const [typeId, setTypeId] = useState<number | null>(null);
  const [severityId, setSeverityId] = useState<number | null>(null);
  const [latitude, setLatitude] = useState('');
  const [longitude, setLongitude] = useState('');
  const [sending, setSending] = useState(false);
  const [message, setMessage] = useState<Message | null>(null); // null means no box is open

  // Loads the disaster types and severity levels when the screen opens.
  useEffect(() => {
    getReportOptions()
      .then(setTypes)
      .catch(() =>
        setMessage({
          type: 'error',
          title: 'Something went wrong',
          lines: ['Could not load the disaster types. Please refresh the page.'],
        }),
      );
  }, []);

  const selectedType = types.find((type) => type.id === typeId);

  function chooseType(id: number): void {
    setTypeId(id);
    // Each type has its own severity levels, so clear the old choice.
    setSeverityId(null);
  }

  function clearForm(): void {
    setName('');
    setDescription('');
    setTypeId(null);
    setSeverityId(null);
    setLatitude('');
    setLongitude('');
  }

  async function handleCreate(): Promise<void> {
    setSending(true);
    try {
      const id = await createDisaster({
        name,
        description,
        latitude: toNumber(latitude),
        longitude: toNumber(longitude),
        disasterTypeId: typeId,
        severityLevelId: severityId,
      });
      setMessage({
        type: 'success',
        title: 'Disaster created',
        lines: [`The disaster number is ${id}.`, 'You can now link reports to it.'],
      });
      clearForm();
    } catch (error) {
      // The backend sends a list of mistakes when the form is not correct.
      const details = isAxiosError(error) ? error.response?.data?.details : undefined;
      setMessage({
        type: 'error',
        title: 'Please check the form',
        lines: details ?? ['Could not create the disaster. Please try again.'],
      });
    } finally {
      setSending(false);
    }
  }

  return (
    <View className="flex-1 bg-page">
      <AppHeader />

      <ScrollView contentContainerClassName="w-full max-w-2xl self-center p-4">
        {/* Title card */}
        <View className="rounded-xl border border-slate-200 bg-white p-5">
          <Text className="text-xl font-bold text-navy">Create a Disaster</Text>
          <Text className="mt-1 text-sm text-slate-600">
            For a disaster you already know about, before any reports arrive.
          </Text>
        </View>

        {/* Form card */}
        <View className="mt-4 rounded-xl border border-slate-200 bg-white px-5 pb-5">
          <Text className={labelStyle}>Disaster name</Text>
          <TextInput
            accessibilityLabel="Disaster name"
            className={inputStyle}
            value={name}
            onChangeText={setName}
            placeholder="Example: Colombo Flood"
            placeholderTextColor="#64748B"
            maxLength={100}
          />

          <Text className={labelStyle}>Disaster type</Text>
          <OptionPills options={types} selectedId={typeId} onSelect={chooseType} />

          {/* Severity appears only after a disaster type is chosen */}
          {selectedType && (
            <>
              <Text className={labelStyle}>Official severity</Text>
              <OptionPills
                options={selectedType.severities}
                selectedId={severityId}
                onSelect={setSeverityId}
              />
            </>
          )}

          <Text className={labelStyle}>Location</Text>
          <LocationPicker
            latitude={latitude}
            longitude={longitude}
            onChange={(newLatitude, newLongitude) => {
              setLatitude(newLatitude);
              setLongitude(newLongitude);
            }}
          />

          <Text className={labelStyle}>Description</Text>
          <TextInput
            accessibilityLabel="Description"
            className={`${inputStyle} min-h-[120px]`}
            value={description}
            onChangeText={setDescription}
            placeholder="What is known about this disaster"
            placeholderTextColor="#64748B"
            multiline
            textAlignVertical="top"
          />

          {/* Turned off while sending, so the same disaster is not created twice */}
          <Pressable
            role="button"
            disabled={sending}
            onPress={handleCreate}
            className="mt-5 items-center rounded-lg bg-brand p-4"
          >
            {sending ? (
              <ActivityIndicator color="#0A2540" />
            ) : (
              <Text className="text-base font-bold text-navy">Create Disaster</Text>
            )}
          </Pressable>
        </View>
      </ScrollView>

      <MessageBox
        type={message?.type ?? 'success'}
        title={message?.title ?? ''}
        messages={message?.lines ?? []}
        onClose={() => setMessage(null)}
      />
    </View>
  );
}
