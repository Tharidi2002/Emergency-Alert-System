// The form for a disaster's details. It is used to create and to edit a disaster.

import { isAxiosError } from 'axios';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, Text, TextInput, View } from 'react-native';
import {
  getReportOptions,
  type DisasterTypeOption,
  type IncidentReport,
} from '../services/incidentApi';
import { LocationPicker } from './LocationPicker';
import { MessageBox } from './MessageBox';
import { OptionPills } from './OptionPills';

const inputStyle = 'rounded-lg border border-slate-400 bg-white p-3 text-base text-navy';
const labelStyle = 'mb-2 mt-5 text-sm font-semibold text-navy';

// The details to show when the form opens. Latitude and longitude can be missing.
export type DisasterFormStart = Omit<IncidentReport, 'latitude' | 'longitude'> & {
  latitude: number | null;
  longitude: number | null;
};

interface DisasterFormProps {
  start?: DisasterFormStart; // Left out when creating a new disaster
  buttonText: string;
  onSave: (disaster: IncidentReport) => Promise<void>;
}

// An empty box must not be read as 0, because 0 is a real place on the map.
function toNumber(text: string): number {
  return text.trim() === '' ? NaN : Number(text);
}

export function DisasterForm({ start, buttonText, onSave }: DisasterFormProps): React.JSX.Element {
  const [name, setName] = useState(start?.name ?? '');
  const [description, setDescription] = useState(start?.description ?? '');
  const [types, setTypes] = useState<DisasterTypeOption[]>([]);
  const [typeId, setTypeId] = useState(start?.disasterTypeId ?? null);
  const [severityId, setSeverityId] = useState(start?.severityLevelId ?? null);
  const [latitude, setLatitude] = useState(start?.latitude?.toString() ?? '');
  const [longitude, setLongitude] = useState(start?.longitude?.toString() ?? '');
  const [sending, setSending] = useState(false);
  const [mistakes, setMistakes] = useState<string[]>([]);

  // Loads the disaster types and severity levels when the form opens.
  useEffect(() => {
    getReportOptions()
      .then(setTypes)
      .catch(() => setMistakes(['Could not load the disaster types. Please refresh the page.']));
  }, []);

  const selectedType = types.find((type) => type.id === typeId);

  function chooseType(id: number): void {
    setTypeId(id);
    // Each type has its own severity levels, so clear the old choice.
    if (id !== typeId) setSeverityId(null);
  }

  async function save(): Promise<void> {
    setSending(true);
    try {
      await onSave({
        name,
        description,
        latitude: toNumber(latitude),
        longitude: toNumber(longitude),
        disasterTypeId: typeId,
        severityLevelId: severityId,
      });
    } catch (error) {
      // The backend sends a list of mistakes, or one message.
      const data = isAxiosError(error) ? error.response?.data : undefined;
      setMistakes(data?.details ?? [data?.error ?? 'Could not save. Please try again.']);
    } finally {
      setSending(false);
    }
  }

  return (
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
      <OptionPills options={types} selectedId={typeId} onSelect={chooseType} showIcons />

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

      {/* Turned off while sending, so the same thing is not saved twice */}
      <Pressable
        role="button"
        disabled={sending}
        onPress={save}
        className="mt-5 items-center rounded-lg bg-brand p-4"
      >
        {sending ? (
          <ActivityIndicator color="#0A2540" />
        ) : (
          <Text className="text-base font-bold text-navy">{buttonText}</Text>
        )}
      </Pressable>

      <MessageBox
        type="error"
        title="Please check the form"
        messages={mistakes}
        onClose={() => setMistakes([])}
      />
    </View>
  );
}
