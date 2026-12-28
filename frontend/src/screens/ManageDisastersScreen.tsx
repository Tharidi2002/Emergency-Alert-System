// The screen where the admin sees the disasters and their reports.

import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { AppHeader } from '../components/AppHeader';
import { EvidenceList } from '../components/EvidenceList';
import { MessageBox } from '../components/MessageBox';
import { SeverityBadge } from '../components/SeverityBadge';
import {
  getDisaster,
  getDisasters,
  type DisasterDetails,
  type DisasterRecord,
} from '../services/incidentApi';

const cardStyle = 'rounded-xl border border-slate-200 bg-white p-5';

export function ManageDisastersScreen(): React.JSX.Element {
  // null means the list is still loading.
  const [disasters, setDisasters] = useState<DisasterRecord[] | null>(null);
  // The disaster that is open. null means the list is showing.
  const [opened, setOpened] = useState<DisasterDetails | null>(null);
  const [error, setError] = useState('');

  // Runs once when the screen opens.
  useEffect(() => {
    getDisasters()
      .then(setDisasters)
      .catch(() => {
        setDisasters([]);
        setError('Could not load the disasters. Please refresh the page.');
      });
  }, []);

  async function openDisaster(id: number): Promise<void> {
    try {
      setOpened(await getDisaster(id));
    } catch {
      setError('Could not open this disaster. Please try again.');
    }
  }

  return (
    <View className="flex-1 bg-page">
      <AppHeader />

      {/* The key makes the page start at the top when another disaster is opened */}
      <ScrollView
        key={opened?.id ?? 'list'}
        contentContainerClassName="w-full max-w-3xl self-center p-4"
      >
        {opened ? (
          <DisasterPage disaster={opened} onBack={() => setOpened(null)} onError={setError} />
        ) : (
          <>
            <View className={cardStyle}>
              <Text className="text-xl font-bold text-navy">Manage Disasters</Text>
              <Text className="mt-1 text-sm text-slate-600">
                Choose a disaster to see its details and reports.
              </Text>
            </View>

            {disasters === null && <ActivityIndicator className="mt-6" color="#0A2540" />}
            {disasters?.length === 0 && (
              <Text className="mt-6 text-center text-slate-600">There are no disasters.</Text>
            )}

            {/* One card for each disaster */}
            {disasters?.map((disaster) => (
              <Pressable
                key={disaster.id}
                role="button"
                onPress={() => openDisaster(disaster.id)}
                className={`mt-4 ${cardStyle}`}
              >
                <View className="flex-row items-start justify-between gap-3">
                  <Text className="flex-1 text-base font-bold text-navy">{disaster.name}</Text>
                  <SeverityBadge severity={disaster.severity} />
                </View>
                <Text className="mt-1 text-xs text-slate-600">
                  #{disaster.id} | {disaster.type} | {new Date(disaster.createdAt).toLocaleString()}
                </Text>
                <Text className="mt-3 text-sm font-semibold text-navy">
                  Reports: {disaster.reportCount}
                </Text>
              </Pressable>
            ))}
          </>
        )}
      </ScrollView>

      <MessageBox
        type="error"
        title="Something went wrong"
        messages={error ? [error] : []}
        onClose={() => setError('')}
      />
    </View>
  );
}

interface DisasterPageProps {
  disaster: DisasterDetails;
  onBack: () => void;
  onError: (message: string) => void;
}

// Shows one disaster and all the reports that belong to it.
function DisasterPage({ disaster, onBack, onError }: DisasterPageProps): React.JSX.Element {
  const hasLocation = disaster.latitude !== null && disaster.longitude !== null;

  return (
    <>
      <Pressable
        role="button"
        onPress={onBack}
        className="mb-4 self-start rounded-lg border border-navy bg-white px-4 py-2"
      >
        <Text className="font-bold text-navy">← Back to all disasters</Text>
      </Pressable>

      <View className={cardStyle}>
        <View className="flex-row items-start justify-between gap-3">
          <Text className="flex-1 text-xl font-bold text-navy">{disaster.name}</Text>
          <SeverityBadge severity={disaster.severity} />
        </View>
        <Text className="mt-1 text-xs text-slate-600">
          #{disaster.id} | {disaster.type} | {new Date(disaster.createdAt).toLocaleString()}
        </Text>
        <Text className="mt-3 text-sm text-slate-700">
          {disaster.description || 'No description.'}
        </Text>
        <Text className="mt-3 text-xs text-slate-600">
          Location: {hasLocation ? `${disaster.latitude}, ${disaster.longitude}` : 'Not set'}
        </Text>
      </View>

      <Text className="mt-6 text-lg font-bold text-navy">Reports ({disaster.reports.length})</Text>
      {disaster.reports.length === 0 && (
        <Text className="mt-2 text-sm text-slate-600">No reports are linked to this disaster.</Text>
      )}

      {disaster.reports.map((report) => (
        <View key={report.id} className={`mt-4 ${cardStyle}`}>
          <View className="flex-row items-start justify-between gap-3">
            <Text className="flex-1 text-base font-bold text-navy">{report.name}</Text>
            <SeverityBadge severity={report.severity} />
          </View>
          <Text className="mt-1 text-xs text-slate-600">
            #{report.id} | {report.type} | {new Date(report.reportedAt).toLocaleString()}
          </Text>
          <Text className="mt-3 text-sm text-slate-700">{report.description}</Text>
          <EvidenceList incidentId={report.id} onError={onError} />
        </View>
      ))}
    </>
  );
}
