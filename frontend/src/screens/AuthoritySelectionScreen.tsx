import { useState } from 'react';
import { Button, ScrollView, StyleSheet, Text, TextInput } from 'react-native';

interface AuthorityOption {
  id: number;
  name: string;
}

interface Suggestions {
  suggested: AuthorityOption[];
  available: AuthorityOption[];
}

interface AuthorityConfirmation {
  additionalIds: number[];
  reviewedIds: number[];
  confirmed: true;
}

interface Props {
  getSuggestions: (disasterId: number) => Promise<Suggestions>;
  confirmAllocation: (disasterId: number, selection: AuthorityConfirmation) => Promise<number[]>;
}

export function AuthoritySelectionScreen({
  getSuggestions, confirmAllocation,
}: Props): React.JSX.Element {
  const [disasterId, setDisasterId] = useState('');
  const [result, setResult] = useState<Suggestions | null>(null);
  const [additionalIds, setAdditionalIds] = useState<number[]>([]);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [complete, setComplete] = useState(false);

  function changeDisasterId(value: string): void {
    setDisasterId(value);
    setResult(null);
    setAdditionalIds([]);
    setMessage('');
    setComplete(false);
  }

  async function loadSuggestions(): Promise<void> {
    const id = Number(disasterId);
    if (!Number.isSafeInteger(id) || id <= 0) {
      setMessage('Enter a valid disaster ID.');
      return;
    }
    setBusy(true);
    setResult(null);
    setAdditionalIds([]);
    setComplete(false);
    setMessage('');
    try {
      setResult(await getSuggestions(id));
    } catch {
      setMessage('Unable to retrieve suggested authorities.');
    } finally {
      setBusy(false);
    }
  }

  function toggleAuthority(id: number): void {
    setAdditionalIds(previous => previous.includes(id)
      ? previous.filter(item => item !== id) : [...previous, id]);
  }

  async function confirmSelection(): Promise<void> {
    if (!result || complete || busy) return;
    setBusy(true);
    try {
      const ids = await confirmAllocation(Number(disasterId), {
        additionalIds,
        reviewedIds: [...result.suggested.map(item => item.id), ...additionalIds],
        confirmed: true,
      });
      setComplete(true);
      setMessage(`Confirmed authority IDs: ${ids.join(', ')}`);
    } catch (error) {
      const conflict = error as { status?: number; response?: { status?: number } } | null;
      if (conflict?.status === 409 || conflict?.response?.status === 409) {
        setResult(null);
        setAdditionalIds([]);
        setMessage('Selection out of date. Tap Find authorities to review again.');
      } else {
        setMessage('Unable to confirm allocation.');
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title}>Authority Selection</Text>
      <Text>Verified disaster ID</Text>
      <TextInput style={styles.input} accessibilityLabel="Disaster ID" keyboardType="numeric"
        editable={!busy} value={disasterId} onChangeText={changeDisasterId} />
      <Button title="Find authorities" disabled={busy} onPress={() => { void loadSuggestions(); }} />
      {result && (
        <>
          <Text style={styles.heading}>Suggested authorities</Text>
          {result.suggested.map(item => <Text key={item.id}>{item.name}</Text>)}
          {result.suggested.length === 0 && <Text>No matches found.</Text>}
          <Text style={styles.heading}>Additional authorities</Text>
          {result.available.filter(item => !result.suggested.some(suggested => suggested.id === item.id))
            .map(item => (
              <Button key={item.id} disabled={busy || complete}
                title={`${additionalIds.includes(item.id) ? 'Remove' : 'Add'} ${item.name}`}
                onPress={() => toggleAuthority(item.id)} />
            ))}
          <Text>Selected authorities: {result.suggested.length + additionalIds.length}</Text>
          <Button title="Confirm allocation" disabled={busy || complete || result.suggested.length + additionalIds.length === 0}
            onPress={() => { void confirmSelection(); }} />
        </>
      )}
      <Text accessibilityRole="alert" style={styles.message}>{message}</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 24, gap: 12 },
  title: { fontSize: 24, fontWeight: '700' },
  heading: { fontSize: 18, fontWeight: '600', marginTop: 8 },
  input: { borderWidth: 1, borderColor: '#777', borderRadius: 8, padding: 12 },
  message: { fontSize: 16, marginTop: 12 },
});