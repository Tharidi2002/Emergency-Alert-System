// The screen where the admin sees new reports waiting to be checked.

import { isAxiosError } from 'axios';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { AppHeader } from '../components/AppHeader';
import { MessageBox } from '../components/MessageBox';
import { RejectBox } from '../components/RejectBox';
import { getNewIncidents, rejectIncident, type IncidentSummary } from '../services/incidentApi';

// Red for High, amber for Medium, and grey for anything else.
function severityColour(severity: string): string {
  if (severity === 'High') return 'bg-red-600';
  if (severity === 'Medium') return 'bg-amber-700';
  return 'bg-slate-600';
}

export function NewReportsScreen(): React.JSX.Element {
  // null means the list is still loading.
  const [reports, setReports] = useState<IncidentSummary[] | null>(null);
  const [loadError, setLoadError] = useState(false);

  // The report being rejected. null means the box is closed.
  const [rejecting, setRejecting] = useState<IncidentSummary | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Runs once when the screen opens, to load the reports from the backend.
  useEffect(() => {
    getNewIncidents()
      .then(setReports)
      .catch(() => setLoadError(true));
  }, []);

  async function confirmReject(report: IncidentSummary, reason: string): Promise<void> {
    setSending(true);
    try {
      await rejectIncident(report.id, reason);
      // Remove the rejected report from the list.
      setReports((list) => list?.filter((item) => item.id !== report.id) ?? null);
      setSuccess(`Report #${report.id} was rejected.`);
    } catch (problem) {
      const message = isAxiosError(problem) ? problem.response?.data?.error : undefined;
      setError(message ?? 'Could not reject the report. Please try again.');
    } finally {
      setSending(false);
      setRejecting(null);
    }
  }

  return (
    <View className="flex-1 bg-page">
      <AppHeader />

      <ScrollView contentContainerClassName="w-full max-w-3xl self-center p-4">
        {/* Title card */}
        <View className="rounded-xl border border-slate-200 bg-white p-5">
          <Text className="text-xl font-bold text-navy">New Incident Reports</Text>
          <Text className="mt-1 text-sm text-slate-600">
            Reports from civilians that are waiting to be checked.
          </Text>
        </View>

        {loadError && (
          <Text role="alert" className="mt-6 text-center text-red-700">
            Could not load the reports. Please refresh the page.
          </Text>
        )}

        {!loadError && reports === null && <ActivityIndicator className="mt-6" color="#0A2540" />}

        {reports?.length === 0 && (
          <Text className="mt-6 text-center text-slate-600">There are no new reports.</Text>
        )}

        {/* One card for each report */}
        {reports?.map((report) => (
          <View key={report.id} className="mt-4 rounded-xl border border-slate-200 bg-white p-5">
            <View className="flex-row items-start justify-between gap-3">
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

            <Pressable
              role="button"
              onPress={() => setRejecting(report)}
              className="mt-4 self-end rounded-lg border border-red-700 px-5 py-2"
            >
              <Text className="font-bold text-red-700">Reject</Text>
            </Pressable>
          </View>
        ))}
      </ScrollView>

      {rejecting && (
        <RejectBox
          reportName={rejecting.name}
          sending={sending}
          onCancel={() => setRejecting(null)}
          onConfirm={(reason) => confirmReject(rejecting, reason)}
        />
      )}
      <MessageBox
        type="error"
        title="Report not rejected"
        messages={error ? [error] : []}
        onClose={() => setError('')}
      />
      <MessageBox
        type="success"
        title="Report rejected"
        messages={success ? [success] : []}
        onClose={() => setSuccess('')}
      />
    </View>
  );
}
