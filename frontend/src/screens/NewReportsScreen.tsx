// The screen where the admin sees new reports waiting to be checked.

import { isAxiosError } from 'axios';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { DisasterTypeIcon } from '../components/DisasterTypeIcon';
import { EvidenceList } from '../components/EvidenceList';
import { MessageBox } from '../components/MessageBox';
import { RejectBox } from '../components/RejectBox';
import { VerifyBox } from '../components/VerifyBox';
import {
  getNewIncidents,
  rejectIncident,
  verifyIncident,
  type IncidentSummary,
} from '../services/incidentApi';

// Red for High, amber for Medium, and grey for anything else.
function severityColour(severity: string): string {
  if (severity === 'High') return 'bg-red-600';
  if (severity === 'Medium') return 'bg-amber-700';
  return 'bg-slate-600';
}

interface NewReportsScreenProps {
  openReportId?: number | null; // A report chosen from the bell
  // Tells the bell when a box is open here, and how many reports are waiting.
  onChange?: (boxOpen: boolean, reportCount: number) => void;
}

export function NewReportsScreen({
  openReportId = null,
  onChange,
}: NewReportsScreenProps): React.JSX.Element {
  // null means the list is still loading.
  const [reports, setReports] = useState<IncidentSummary[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);

  // The report in the open box. null means the box is closed.
  const [verifying, setVerifying] = useState<IncidentSummary | null>(null);
  const [rejecting, setRejecting] = useState<IncidentSummary | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // The report opened from a notification. It is shown first, with an orange border.
  const [openedId, setOpenedId] = useState<number | null>(null);

  // Runs once when the screen opens, to load the reports from the backend.
  useEffect(() => {
    getNewIncidents()
      .then((list) => {
        // The report chosen from the bell goes first.
        const chosen = list.filter((report) => report.id === openReportId);
        setReports([...chosen, ...list.filter((report) => report.id !== openReportId)]);
        setOpenedId(openReportId);
        if (openReportId !== null && chosen.length === 0) {
          setError('This report was already processed.');
        }
      })
      .catch(() => {
        setLoadFailed(true);
        setError('Could not load the reports. Please refresh the page.');
      });
  }, [openReportId]);

  // Verify and Reject work the same way, so they share this code.
  async function processReport(
    report: IncidentSummary,
    send: () => Promise<void>,
    result: string,
  ): Promise<void> {
    setSending(true);
    try {
      await send();
      // The report is processed, so remove it from the list.
      setReports((list) => list?.filter((item) => item.id !== report.id) ?? null);
      setSuccess(`Report #${report.id} was ${result}.`);
    } catch (problem) {
      const message = isAxiosError(problem) ? problem.response?.data?.error : undefined;
      setError(message ?? 'Could not save your decision. Please try again.');
    } finally {
      setSending(false);
      setVerifying(null);
      setRejecting(null);
    }
  }

  // A new notification waits until these boxes are closed.
  const boxOpen = Boolean(verifying || rejecting || error || success);
  const reportCount = reports?.length ?? 0;
  useEffect(() => {
    onChange?.(boxOpen, reportCount);
    return () => onChange?.(false, reportCount); // The box closes when the page closes
  }, [onChange, boxOpen, reportCount]);

  return (
    <View className="flex-1 bg-page">
      <ScrollView contentContainerClassName="w-full max-w-3xl self-center p-4">
        {/* Title card */}
        <View className="rounded-xl border border-slate-200 bg-white p-5">
          <Text className="text-xl font-bold text-navy">New Incident Reports</Text>
          <Text className="mt-1 text-sm text-slate-600">
            Reports from civilians that are waiting to be checked.
          </Text>
        </View>

        {reports === null && !loadFailed && <ActivityIndicator className="mt-6" color="#0A2540" />}

        {reports?.length === 0 && (
          <Text className="mt-6 text-center text-slate-600">There are no new reports.</Text>
        )}

        {/* One card for each report */}
        {reports?.map((report) => (
          <View
            key={report.id}
            className={`mt-4 rounded-xl border bg-white p-5 ${
              report.id === openedId ? 'border-brand' : 'border-slate-200'
            }`}
          >
            <View className="flex-row items-center justify-between gap-3">
              <DisasterTypeIcon type={report.type} />
              <Text className="flex-1 text-base font-bold text-navy">{report.name}</Text>
              <View className={`rounded-full px-3 py-1 ${severityColour(report.severity)}`}>
                <Text className="text-xs font-bold text-white">{report.severity}</Text>
              </View>
            </View>

            {/* toLocaleString shows the time in the user's own time zone */}
            <Text className="mt-1 text-xs text-slate-600">
              #{report.id} | {report.type} | {new Date(report.reportedAt).toLocaleString()}
            </Text>
            <Text className="mt-3 text-sm text-slate-700">{report.description}</Text>
            <Text className="mt-3 text-xs text-slate-600">
              Location: {report.latitude}, {report.longitude}
            </Text>
            <EvidenceList incidentId={report.id} onError={setError} />

            <View className="mt-4 flex-row justify-end gap-3">
              <Pressable
                role="button"
                onPress={() => setRejecting(report)}
                className="rounded-lg border border-red-700 px-5 py-2"
              >
                <Text className="font-bold text-red-700">Reject</Text>
              </Pressable>
              <Pressable
                role="button"
                onPress={() => setVerifying(report)}
                className="rounded-lg border border-navy bg-navy px-5 py-2"
              >
                <Text className="font-bold text-white">Verify</Text>
              </Pressable>
            </View>
          </View>
        ))}
      </ScrollView>

      {verifying && (
        <VerifyBox
          report={verifying}
          sending={sending}
          onCancel={() => setVerifying(null)}
          onConfirm={(choice) =>
            processReport(verifying, () => verifyIncident(verifying.id, choice), 'verified')
          }
        />
      )}
      {rejecting && (
        <RejectBox
          reportName={rejecting.name}
          sending={sending}
          onCancel={() => setRejecting(null)}
          onConfirm={(reason) =>
            processReport(rejecting, () => rejectIncident(rejecting.id, reason), 'rejected')
          }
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
