// The screen where a civilian reports an incident.

import { isAxiosError } from 'axios';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { AppHeader } from '../components/AppHeader';
import { EvidencePicker, type EvidenceFile } from '../components/EvidencePicker';
import { MessageBox } from '../components/MessageBox';
import { OptionPills } from '../components/OptionPills';
import {
  getReportOptions,
  submitIncident,
  uploadEvidence,
  type DisasterTypeOption,
} from '../services/incidentApi';

// The same design is used for every text box, so it is written once here.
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

export function ReportIncidentScreen(): React.JSX.Element {
  // useState remembers what the user types and chooses.
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [types, setTypes] = useState<DisasterTypeOption[]>([]);
  const [typeId, setTypeId] = useState<number | null>(null);
  const [severityId, setSeverityId] = useState<number | null>(null);
  const [latitude, setLatitude] = useState('');
  const [longitude, setLongitude] = useState('');
  const [files, setFiles] = useState<EvidenceFile[]>([]);
  const [sending, setSending] = useState(false);
  const [message, setMessage] = useState<Message | null>(null); // null means no box is open

  // Runs once when the screen opens, to load the choices from the backend.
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
    setFiles([]);
  }

  // Sends the files one by one. The report is already saved, so it is always safe.
  async function uploadFiles(incidentId: number, chosen: EvidenceFile[]): Promise<void> {
    const failed: string[] = [];
    for (const file of chosen) {
      try {
        await uploadEvidence(incidentId, file);
      } catch {
        failed.push(file.fileName ?? 'A file');
      }
    }

    if (failed.length > 0) {
      setMessage({
        type: 'error',
        title: 'Some files were not uploaded',
        lines: [`Report number ${incidentId} is saved, but these files failed:`, ...failed],
      });
    } else {
      setMessage({
        type: 'success',
        title: 'Upload finished',
        lines: [`All your files were added to report number ${incidentId}.`],
      });
    }
  }

  async function handleSubmit(): Promise<void> {
    setSending(true);
    setMessage(null);
    try {
      const id = await submitIncident({
        name,
        description,
        latitude: toNumber(latitude),
        longitude: toNumber(longitude),
        disasterTypeId: typeId,
        severityLevelId: severityId,
      });

      // Confirm straight away, without waiting for the files (FR-DR-05).
      const lines = [`Report submitted. Your reference number is ${id}.`];
      if (files.length > 0) {
        lines.push('Your files are uploading. Please keep this page open.');
        void uploadFiles(id, files);
      }
      setMessage({ type: 'success', title: 'Thank you', lines });
      clearForm();
    } catch (error) {
      // The backend sends a list of mistakes when the form is not correct.
      const details = isAxiosError(error) ? error.response?.data?.details : undefined;
      setMessage({
        type: 'error',
        title: 'Please check your report',
        lines: details ?? ['Could not send the report. Please try again.'],
      });
    } finally {
      setSending(false);
    }
  }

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

          <Text className={labelStyle}>Disaster type</Text>
          <OptionPills options={types} selectedId={typeId} onSelect={chooseType} />

          {/* Severity appears only after a disaster type is chosen */}
          {selectedType && (
            <>
              <Text className={labelStyle}>Severity</Text>
              <OptionPills
                options={selectedType.severities}
                selectedId={severityId}
                onSelect={setSeverityId}
              />
            </>
          )}

          {/* TEMPORARY: replace with the location picker from Module 5 */}
          <Text className={labelStyle}>Location</Text>
          <View className="flex-row gap-3">
            <TextInput
              accessibilityLabel="Latitude"
              className={`${inputStyle} min-w-0 flex-1`}
              value={latitude}
              onChangeText={setLatitude}
              placeholder="Latitude"
              placeholderTextColor="#64748B"
            />
            <TextInput
              accessibilityLabel="Longitude"
              className={`${inputStyle} min-w-0 flex-1`}
              value={longitude}
              onChangeText={setLongitude}
              placeholder="Longitude"
              placeholderTextColor="#64748B"
            />
          </View>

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

          <Text className={labelStyle}>Photos and videos</Text>
          <EvidencePicker files={files} onChange={setFiles} />

          <MessageBox
            type={message?.type ?? 'success'}
            title={message?.title ?? ''}
            messages={message?.lines ?? []}
            onClose={() => setMessage(null)}
          />

          {/* Turned off while sending, so the same report is not sent twice */}
          <Pressable
            role="button"
            disabled={sending}
            onPress={handleSubmit}
            className="mt-5 items-center rounded-lg bg-brand p-4"
          >
            {sending ? (
              <ActivityIndicator color="#0A2540" />
            ) : (
              <Text className="text-base font-bold text-navy">Submit Report</Text>
            )}
          </Pressable>
        </View>
      </ScrollView>
    </View>
  );
}
