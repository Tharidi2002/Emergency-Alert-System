import { useState } from 'react';
import { Button, ScrollView, StyleSheet, Text, TextInput } from 'react-native';

interface RadiusSettingsProps {
  saveConfiguration: (typeId: number, severityId: number, radius: number) => Promise<void>;
  saveOverride: (disasterId: number, radius: number) => Promise<void>;
  getRadius: (typeId: number, severityId: number, disasterId?: number) => Promise<number>;
}

export function RadiusSettingsScreen({
  saveConfiguration, saveOverride, getRadius,
}: RadiusSettingsProps): React.JSX.Element {
  const [typeId, setTypeId] = useState('');
  const [severityId, setSeverityId] = useState('');
  const [disasterId, setDisasterId] = useState('');
  const [radius, setRadius] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const validId = (value: number): boolean =>
    Number.isSafeInteger(value) && value > 0;

  async function handleAction(action: 'save' | 'override' | 'retrieve'): Promise<void> {
    const type = Number(typeId);
    const severity = Number(severityId);
    const disaster = disasterId.trim() === '' ? undefined : Number(disasterId);
    const distance = Number(radius);

    if (action !== 'override' && (!validId(type) || !validId(severity))) {
      setMessage('Enter valid disaster type and severity IDs.');
      return;
    }
    if (action === 'override' && (disaster === undefined || !validId(disaster))) {
      setMessage('Enter a valid disaster ID.');
      return;
    }
    if (action === 'retrieve' && disaster !== undefined && !validId(disaster)) {
      setMessage('Enter a valid disaster ID or leave it empty.');
      return;
    }
    if (action !== 'retrieve' && (!Number.isFinite(distance) || distance <= 0)) {
      setMessage('Enter a positive radius.');
      return;
    }

    setBusy(true);
    try {
      if (action === 'save') {
        await saveConfiguration(type, severity, distance);
        setMessage('Configuration saved.');
      } else if (action === 'override' && disaster !== undefined) {
        await saveOverride(disaster, distance);
        setMessage('Override saved.');
      } else {
        const result = await getRadius(type, severity, disaster);
        setMessage(`Effective radius: ${result}`);
      }
    } catch {
      setMessage('Unable to complete the operation.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title}>Notification Radius Settings</Text>
      <Text>Disaster type ID</Text>
      <TextInput style={styles.input} accessibilityLabel="Disaster type ID" keyboardType="numeric" value={typeId} onChangeText={setTypeId} />
      <Text>Severity ID</Text>
      <TextInput style={styles.input} accessibilityLabel="Severity ID" keyboardType="numeric" value={severityId} onChangeText={setSeverityId} />
      <Text>Disaster ID (optional for retrieval)</Text>
      <TextInput style={styles.input} accessibilityLabel="Disaster ID" keyboardType="numeric" value={disasterId} onChangeText={setDisasterId} />
      <Text>Notification radius</Text>
      <TextInput style={styles.input} accessibilityLabel="Notification radius" keyboardType="decimal-pad" value={radius} onChangeText={setRadius} />
      <Button title="Save configuration" disabled={busy} onPress={() => { void handleAction('save'); }} />
      <Button title="Save override" disabled={busy} onPress={() => { void handleAction('override'); }} />
      <Button title="Retrieve radius" disabled={busy} onPress={() => { void handleAction('retrieve'); }} />
      <Text accessibilityRole="alert" style={styles.message}>{message}</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 24, gap: 12 },
  title: { fontSize: 24, fontWeight: '700', marginBottom: 12 },
  input: { borderWidth: 1, borderColor: '#777', borderRadius: 8, padding: 12 },
  message: { fontSize: 16, marginTop: 12 },
});