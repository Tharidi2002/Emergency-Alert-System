// The screen where the admin sees and edits the disasters and their reports (US-DR-005).

import { isAxiosError } from 'axios';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { AlertDeliveries } from '../components/AlertDeliveries';
import { DisasterForm } from '../components/DisasterForm';
import { DisasterTypeIcon } from '../components/DisasterTypeIcon';
import { EvidenceList } from '../components/EvidenceList';
import { MessageBox } from '../components/MessageBox';
import { MoveBox } from '../components/MoveBox';
import { SeverityBadge } from '../components/SeverityBadge';
import {
  getDisaster,
  getDisasters,
  moveReport,
  updateDisaster,
  type DisasterDetails,
  type DisasterRecord,
  type IncidentReport,
  type LinkedReport,
} from '../services/incidentApi';

const cardStyle = 'rounded-xl border border-slate-200 bg-white p-5';

export function ManageDisastersScreen(): React.JSX.Element {
  // null means the list is still loading.
  const [disasters, setDisasters] = useState<DisasterRecord[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  // The disaster that is open. null means the list is showing.
  const [opened, setOpened] = useState<DisasterDetails | null>(null);
  const [editing, setEditing] = useState(false); // True while the form is showing
  // The report in the Move box. null means the box is closed.
  const [moving, setMoving] = useState<LinkedReport | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Runs once when the screen opens.
  useEffect(() => {
    getDisasters()
      .then(setDisasters)
      .catch(() => {
        setLoadFailed(true);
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

  async function saveChanges(id: number, changes: IncidentReport): Promise<void> {
    await updateDisaster(id, changes); // The form shows the message if this fails
    setEditing(false);
    setSuccess(`Disaster #${id} was updated.`);
    await refresh(id);
  }

  async function confirmMove(report: LinkedReport, from: number, to: number): Promise<void> {
    setSending(true);
    try {
      await moveReport(report.id, to);
      setSuccess(`Report #${report.id} was moved to disaster #${to}.`);
      await refresh(from);
    } catch (problem) {
      const message = isAxiosError(problem) ? problem.response?.data?.error : undefined;
      setError(message ?? 'Could not move the report. Please try again.');
    } finally {
      setSending(false);
      setMoving(null);
    }
  }

  // Loads the new details for this page and for the list.
  async function refresh(id: number): Promise<void> {
    await openDisaster(id);
    await getDisasters()
      .then(setDisasters)
      .catch(() => setError('Could not refresh the list. Please refresh the page.'));
  }

  return (
    <View className="flex-1 bg-page">
      {/* The key makes the page start at the top when something else is opened */}
      <ScrollView
        key={`${opened?.id ?? 'list'}-${editing}`}
        contentContainerClassName="w-full max-w-3xl self-center p-4"
      >
        {opened && editing ? (
          <>
            <BackButton text="Cancel editing" onPress={() => setEditing(false)} />
            <View className={cardStyle}>
              <Text className="text-xl font-bold text-navy">Edit disaster #{opened.id}</Text>
              <Text className="mt-1 text-sm text-slate-600">
                Change the details below, then save.
              </Text>
            </View>
            <DisasterForm
              start={{
                name: opened.name,
                description: opened.description ?? '',
                disasterTypeId: opened.typeId,
                severityLevelId: opened.severityId,
                latitude: opened.latitude,
                longitude: opened.longitude,
              }}
              buttonText="Save Changes"
              onSave={(changes) => saveChanges(opened.id, changes)}
            />
          </>
        ) : opened ? (
          <DisasterPage
            disaster={opened}
            onBack={() => setOpened(null)}
            onEdit={() => setEditing(true)}
            onMove={setMoving}
            onError={setError}
          />
        ) : (
          <>
            <View className={cardStyle}>
              <Text className="text-xl font-bold text-navy">Manage Disasters</Text>
              <Text className="mt-1 text-sm text-slate-600">
                Choose a disaster to see its details and reports.
              </Text>
            </View>

            {disasters === null && !loadFailed && (
              <ActivityIndicator className="mt-6" color="#0A2540" />
            )}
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
                <View className="flex-row items-center justify-between gap-3">
                  <DisasterTypeIcon type={disaster.type} />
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

      {opened && moving && (
        <MoveBox
          reportName={moving.name}
          disasters={disasters?.filter((disaster) => disaster.id !== opened.id) ?? []}
          sending={sending}
          onCancel={() => setMoving(null)}
          onConfirm={(disasterId) => confirmMove(moving, opened.id, disasterId)}
        />
      )}
      <MessageBox
        type="error"
        title="Something went wrong"
        messages={error ? [error] : []}
        onClose={() => setError('')}
      />
      <MessageBox
        type="success"
        title="Done"
        messages={success ? [success] : []}
        onClose={() => setSuccess('')}
      />
    </View>
  );
}

function BackButton({ text, onPress }: { text: string; onPress: () => void }): React.JSX.Element {
  return (
    <Pressable
      role="button"
      onPress={onPress}
      className="mb-4 self-start rounded-lg border border-navy bg-white px-4 py-2"
    >
      <Text className="font-bold text-navy">← {text}</Text>
    </Pressable>
  );
}

interface DisasterPageProps {
  disaster: DisasterDetails;
  onBack: () => void;
  onEdit: () => void;
  onMove: (report: LinkedReport) => void;
  onError: (message: string) => void;
}

// Shows one disaster and all the reports that belong to it.
function DisasterPage({
  disaster,
  onBack,
  onEdit,
  onMove,
  onError,
}: DisasterPageProps): React.JSX.Element {
  const hasLocation = disaster.latitude !== null && disaster.longitude !== null;

  return (
    <>
      <BackButton text="Back to all disasters" onPress={onBack} />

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
        <Pressable
          role="button"
          onPress={onEdit}
          className="mt-4 self-end rounded-lg bg-navy px-5 py-2"
        >
          <Text className="font-bold text-white">Edit</Text>
        </Pressable>
      </View>

      <AlertDeliveries disasterId={disaster.id} onError={onError} />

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
          <Pressable
            role="button"
            onPress={() => onMove(report)}
            className="mt-4 self-end rounded-lg border border-navy bg-white px-5 py-2"
          >
            <Text className="font-bold text-navy">Move</Text>
          </Pressable>
        </View>
      ))}
    </>
  );
}
