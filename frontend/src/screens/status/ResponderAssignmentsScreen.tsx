import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { StatusBadge } from '../../components/StatusBadge';
import { DetailInspector, InspectorEmptyState } from '../../components/status/DetailInspector';
import { LiveStatusBadge } from '../../components/status/LiveStatusBadge';
import { SplitWorkspace, WIDE_BREAKPOINT } from '../../components/status/SplitWorkspace';
import { StatusTimeline, TeamNotesTimeline } from '../../components/status/StatusTimeline';
import { useLiveStatusSync } from '../../hooks/useLiveStatusSync';
import {
  getIncidentProgress,
  getResponderAssignments,
  getStatusTypes,
  updateIncidentStatus,
  updateTeamAllocationStatus,
} from '../../services/api';
import type {
  IncidentProgressDetail,
  ResponderAssignmentItem,
  StatusTypeItem,
} from '../../types/status';
import {
  formatCoordinates,
  getErrorMessage,
  getSeverityColor,
  getStatusBadgeTone,
} from '../../utils/statusFormatters';
import type { RoleStatusScreenProps } from './AdminStatusDashboardScreen';

const CLOSED_INCIDENT_STATUSES = new Set([
  'resolved',
  'closed',
  'completed',
  'cancelled',
  'rejected',
]);

const INACTIVE_DEPLOYMENT_STATUSES = new Set(['released', 'cancelled']);

function isIncidentClosed(item: ResponderAssignmentItem): boolean {
  return CLOSED_INCIDENT_STATUSES.has(item.incidentStatus.trim().toLowerCase());
}

function isDeploymentInactive(item: ResponderAssignmentItem): boolean {
  return (
    INACTIVE_DEPLOYMENT_STATUSES.has(item.allocationStatus.trim().toLowerCase()) ||
    INACTIVE_DEPLOYMENT_STATUSES.has(item.currentTeamStatus.trim().toLowerCase())
  );
}

export function ResponderAssignmentsScreen({
  actor,
}: RoleStatusScreenProps): React.JSX.Element {
  const { width } = useWindowDimensions();
  const isWide = width >= WIDE_BREAKPOINT;

  const [assignments, setAssignments] = useState<ResponderAssignmentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [statusTypes, setStatusTypes] = useState<StatusTypeItem[]>([]);

  const [pickedStatus, setPickedStatus] = useState<Record<number, number>>({});
  const [notesMap, setNotesMap] = useState<Record<number, string>>({});
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error'; message: string } | null>(
    null,
  );

  const [selectedIncident, setSelectedIncident] = useState<IncidentProgressDetail | null>(null);
  const [timelineLoading, setTimelineLoading] = useState(false);

  const loadAssignments = useCallback(
    async (silent = false): Promise<void> => {
      if (!silent) {
        setLoading(true);
      }
      setErrorText(null);

      try {
        const res = await getResponderAssignments(actor.userId, actor);
        setAssignments(res.items);
      } catch (err) {
        if (!silent) {
          setAssignments([]);
          setErrorText(getErrorMessage(err, 'Unable to load your assigned incidents.'));
        }
      } finally {
        setLoading(false);
      }
    },
    [actor],
  );

  const loadTeamStatuses = useCallback(async (): Promise<void> => {
    try {
      const res = await getStatusTypes('Team');
      setStatusTypes(res.items);
    } catch {
      setStatusTypes([]);
    }
  }, []);

  useEffect(() => {
    void loadAssignments();
    void loadTeamStatuses();
  }, [loadAssignments, loadTeamStatuses]);

  const syncFromServer = useCallback((): void => {
    void loadAssignments(true);
    void loadTeamStatuses();
    if (selectedIncident) {
      void getIncidentProgress(selectedIncident.incidentId, actor)
        .then((detail) => setSelectedIncident(detail))
        .catch(() => undefined);
    }
  }, [actor, loadAssignments, loadTeamStatuses, selectedIncident]);

  const liveState = useLiveStatusSync(syncFromServer, false);

  const teamStatuses = useMemo(
    () => statusTypes.filter((st) => st.isActive && st.scope === 'Team'),
    [statusTypes],
  );

  const openTimeline = async (incidentId: number): Promise<void> => {
    setTimelineLoading(true);
    setFeedback(null);

    try {
      const detail = await getIncidentProgress(incidentId, actor);
      setSelectedIncident(detail);
    } catch (err) {
      setFeedback({
        kind: 'error',
        message: getErrorMessage(err, `Unable to load timeline for incident #${incidentId}.`),
      });
    } finally {
      setTimelineLoading(false);
    }
  };

  const saveOperationalStatus = async (
    incidentId: number,
    currentStatusId: number | null,
  ): Promise<void> => {
    const statusId = pickedStatus[incidentId];
    if (!statusId || statusId === currentStatusId) {
      setFeedback({ kind: 'error', message: 'Select a different operational status first.' });
      return;
    }

    const noteText = notesMap[incidentId]?.trim() || undefined;
    setSaving(true);
    setFeedback(null);

    try {
      const result = await updateIncidentStatus(incidentId, { statusId, notes: noteText }, actor);
      const derivedMsg = result.derivedDisasterStatus
        ? ` | Parent disaster #${result.derivedDisasterStatus.disasterId} is now "${result.derivedDisasterStatus.displayStatus}"`
        : '';
      setFeedback({
        kind: 'success',
        message: `Incident #${incidentId}: ${result.previousStatus ?? 'None'} -> ${result.newStatus}${derivedMsg}`,
      });
      setNotesMap((prev) => ({ ...prev, [incidentId]: '' }));
      setPickedStatus((prev) => {
        const next = { ...prev };
        delete next[incidentId];
        return next;
      });
      await loadAssignments(true);
      if (selectedIncident?.incidentId === incidentId) {
        const refreshed = await getIncidentProgress(incidentId, actor);
        setSelectedIncident(refreshed);
      }
    } catch (err) {
      setFeedback({
        kind: 'error',
        message: getErrorMessage(err, 'Failed to update operational status.'),
      });
    } finally {
      setSaving(false);
    }
  };

  const saveTeamDispatchStatus = async (
    item: ResponderAssignmentItem,
    currentTeamStatusId: number | null,
  ): Promise<void> => {
    const statusId = pickedStatus[item.incidentId];
    if (!statusId || statusId === currentTeamStatusId) {
      setFeedback({ kind: 'error', message: 'Select a different team dispatch status first.' });
      return;
    }

    const noteText = notesMap[item.incidentId]?.trim() || undefined;
    setSaving(true);
    setFeedback(null);

    try {
      const result = await updateTeamAllocationStatus(
        item.teamAllocationId,
        { statusId, notes: noteText },
        actor,
      );
      setFeedback({
        kind: 'success',
        message: `Team assignment #${item.teamAllocationId}: ${result.previousStatus ?? 'None'} -> ${result.newStatus}`,
      });
      setNotesMap((prev) => ({ ...prev, [item.incidentId]: '' }));
      setPickedStatus((prev) => {
        const next = { ...prev };
        delete next[item.incidentId];
        return next;
      });
      await loadAssignments(true);
      if (selectedIncident?.incidentId === item.incidentId) {
        const refreshed = await getIncidentProgress(item.incidentId, actor);
        setSelectedIncident(refreshed);
      }
    } catch (err) {
      setFeedback({
        kind: 'error',
        message: getErrorMessage(err, 'Failed to update team dispatch status.'),
      });
    } finally {
      setSaving(false);
    }
  };

  const completedCount = assignments.filter((item) => isIncidentClosed(item)).length;
  const activeCount = assignments.filter(
    (item) => !isIncidentClosed(item) && !isDeploymentInactive(item),
  ).length;

  const timelinePanel = timelineLoading ? (
    <InspectorEmptyState
      description="Loading incident status transitions and team field notes."
      loading
      loadingLabel="Loading incident timeline"
      title="Loading Timeline"
    />
  ) : selectedIncident ? (
    <DetailInspector
      eyebrow={`Incident Timeline | #${selectedIncident.incidentId}`}
      onClose={() => setSelectedIncident(null)}
      statusLabel={selectedIncident.currentStatus}
      statusTone={getStatusBadgeTone(selectedIncident.currentStatus)}
      subtitle={`${selectedIncident.disasterType} | Severity: ${selectedIncident.severityLevel}`}
      title={selectedIncident.name}
    >
      <StatusTimeline entries={selectedIncident.history} heading="Incident Status History" />
      <TeamNotesTimeline entries={selectedIncident.teamHistory} />
    </DetailInspector>
  ) : (
    <InspectorEmptyState
      description="Click View Timeline on any assigned incident card to inspect its complete status history and field notes here."
      title="Incident Timeline Inspector"
    />
  );

  return (
    <ScrollView
      className="flex-1 bg-[#EDF2F7]"
      contentContainerStyle={{
        alignItems: 'center',
        paddingHorizontal: isWide ? 28 : 16,
        paddingVertical: isWide ? 22 : 18,
      }}
    >
      <View className="w-full max-w-[1480px]">
        <View className="mb-4 rounded-xl border border-slate-200 bg-white p-4">
          <View className="flex-row flex-wrap items-start justify-between gap-3">
            <View className="min-w-[240px] shrink">
              <Text className="text-xl font-extrabold text-cobalt">
                Responder Field Assignments
              </Text>
              <Text className="mt-1 text-xs text-slate-500">
                View incidents assigned to your team and report real-time operational progress
              </Text>
            </View>
            <LiveStatusBadge state={liveState} />
          </View>

          <View className="mt-4 flex-row flex-wrap gap-3">
            <View className="min-w-[150px] flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3">
              <Text className="text-2xl font-extrabold text-cobalt">{assignments.length}</Text>
              <Text className="mt-0.5 text-xs font-semibold text-slate-500">
                Assigned Incidents
              </Text>
            </View>
            <View className="min-w-[150px] flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3">
              <Text className="text-2xl font-extrabold text-cobalt">{activeCount}</Text>
              <Text className="mt-0.5 text-xs font-semibold text-slate-500">Active Tasks</Text>
            </View>
            <View className="min-w-[150px] flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3">
              <Text className="text-2xl font-extrabold text-cobalt">{completedCount}</Text>
              <Text className="mt-0.5 text-xs font-semibold text-slate-500">
                Resolved / Closed
              </Text>
            </View>
          </View>
        </View>

        {feedback ? (
          <View
            className={`mb-3.5 rounded-xl border px-3.5 py-2.5 ${
              feedback.kind === 'success'
                ? 'border-green-300 bg-green-50'
                : 'border-red-300 bg-red-50'
            }`}
          >
            <Text
              accessibilityRole="alert"
              className={`text-sm font-semibold ${
                feedback.kind === 'success' ? 'text-green-800' : 'text-red-700'
              }`}
            >
              {feedback.message}
            </Text>
          </View>
        ) : null}

        <SplitWorkspace
          detail={timelinePanel}
          hasActiveDetail={Boolean(timelineLoading || selectedIncident)}
          master={
            loading ? (
              <View className="items-center gap-2 py-7">
                <ActivityIndicator accessibilityLabel="Loading responder assignments" />
                <Text className="text-sm text-slate-500">Loading your assigned incidents...</Text>
              </View>
            ) : errorText ? (
              <View className="rounded-xl border border-red-300 bg-red-50 p-3.5">
                <Text accessibilityRole="alert" className="text-sm font-semibold text-red-700">
                  {errorText}
                </Text>
              </View>
            ) : assignments.length === 0 ? (
              <View className="rounded-xl border border-slate-200 bg-white p-5">
                <Text className="mb-1 text-base font-bold text-cobalt">
                  No assigned incidents.
                </Text>
                <Text className="text-sm text-slate-500">
                  You currently have no active emergency tasks allocated to your team.
                </Text>
              </View>
            ) : (
              assignments.map((item) => {
                const currentTeamStatusMatch = teamStatuses.find(
                  (st) =>
                    st.id === item.currentTeamStatusId ||
                    st.name.trim().toLowerCase() === item.currentTeamStatus.trim().toLowerCase(),
                );
                const currentIncidentStatusMatch = teamStatuses.find(
                  (st) => st.name.trim().toLowerCase() === item.incidentStatus.trim().toLowerCase(),
                );
                const currentTeamStatusId =
                  currentTeamStatusMatch?.id ?? item.currentTeamStatusId ?? null;
                const currentIncidentStatusId = currentIncidentStatusMatch?.id ?? null;
                const chosenId = pickedStatus[item.incidentId] ?? currentTeamStatusId ?? undefined;
                const canSaveTeam =
                  !saving && chosenId !== undefined && chosenId !== currentTeamStatusId;
                const canSaveIncident =
                  !saving && chosenId !== undefined && chosenId !== currentIncidentStatusId;
                const noteValue = notesMap[item.incidentId] ?? '';
                const isSelected = selectedIncident?.incidentId === item.incidentId;
                const incidentClosed = isIncidentClosed(item);
                const deploymentInactive = isDeploymentInactive(item);
                const isLocked = incidentClosed || deploymentInactive;
                const lockReason = incidentClosed
                  ? `This incident is already ${item.incidentStatus}. Operational status updates are locked.`
                  : `Your team deployment is ${
                      INACTIVE_DEPLOYMENT_STATUSES.has(item.allocationStatus.trim().toLowerCase())
                        ? item.allocationStatus
                        : item.currentTeamStatus
                    }. Operational status updates are locked.`;

                return (
                  <View
                    className={`rounded-xl border p-4 ${
                      isSelected
                        ? 'border-cobalt bg-slate-50'
                        : 'border-slate-200 bg-white'
                    }`}
                    key={item.teamAllocationId}
                  >
                    <View className="flex-row flex-wrap items-start justify-between gap-2">
                      <View className="shrink">
                        <Text className="text-base font-bold text-slate-800">
                          {item.incidentName}
                        </Text>
                        <Text className="mt-1 text-xs text-slate-500">
                          Incident #{item.incidentId} | {item.disasterType} | {item.severityLevel}
                        </Text>
                      </View>
                      <View className="flex-row flex-wrap items-center gap-1.5">
                        <StatusBadge
                          customBackground={getSeverityColor(item.severityLevel, item.severityColor)}
                          label={item.severityLevel}
                        />
                        <StatusBadge
                          label={item.currentTeamStatus}
                          tone={getStatusBadgeTone(item.currentTeamStatus)}
                        />
                      </View>
                    </View>

                    {item.description ? (
                      <Text className="mt-2 text-sm leading-5 text-slate-700">
                        {item.description}
                      </Text>
                    ) : null}

                    <Text className="mt-1.5 text-xs text-slate-500">
                      Allocation: {item.allocationStatus} | Incident Status: {item.incidentStatus} |
                      Location: {formatCoordinates(item.location)}
                    </Text>

                    <View className="mt-3 gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                      <Text className="text-xs font-extrabold text-cobalt">
                        Update Operational Status
                      </Text>
                      {isLocked ? (
                        <>
                          <Text className="text-xs font-semibold text-slate-600">{lockReason}</Text>
                          <View className="mt-1 flex-row flex-wrap gap-2">
                            <Pressable
                              accessibilityRole="button"
                              className="rounded-lg border border-slate-300 bg-white px-3 py-2"
                              onPress={() => void openTimeline(item.incidentId)}
                            >
                              <Text className="text-xs font-semibold text-cobalt">
                                View Timeline
                              </Text>
                            </Pressable>
                          </View>
                        </>
                      ) : (
                        <>
                          <View className="flex-row flex-wrap gap-2">
                            {teamStatuses.map((st) => {
                              const active = chosenId === st.id;
                              return (
                                <Pressable
                                  accessibilityRole="button"
                                  className={`rounded-full border px-3 py-1.5 ${
                                    active
                                      ? 'border-cobalt bg-cobalt'
                                      : 'border-slate-300 bg-white'
                                  }`}
                                  key={st.id}
                                  onPress={() =>
                                    setPickedStatus((prev) => ({
                                      ...prev,
                                      [item.incidentId]: st.id,
                                    }))
                                  }
                                >
                                  <Text
                                    className={`text-xs font-semibold ${
                                      active ? 'text-white' : 'text-slate-700'
                                    }`}
                                  >
                                    {st.name}
                                  </Text>
                                </Pressable>
                              );
                            })}
                          </View>
                          <TextInput
                            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800"
                            onChangeText={(text) =>
                              setNotesMap((prev) => ({ ...prev, [item.incidentId]: text }))
                            }
                            placeholder="Field progress note (optional)..."
                            placeholderTextColor="#94A3B8"
                            value={noteValue}
                          />
                          <View className="mt-1 flex-row flex-wrap gap-2">
                            <Pressable
                              accessibilityRole="button"
                              className={`rounded-lg bg-cobalt px-3.5 py-2 ${
                                canSaveTeam ? '' : 'opacity-50'
                              }`}
                              disabled={!canSaveTeam}
                              onPress={() =>
                                void saveTeamDispatchStatus(item, currentTeamStatusId)
                              }
                            >
                              <Text className="text-xs font-bold text-white">
                                {saving ? 'Updating...' : 'Update My Team Status'}
                              </Text>
                            </Pressable>
                            <Pressable
                              accessibilityRole="button"
                              className={`rounded-lg bg-alertOrange px-3.5 py-2 ${
                                canSaveIncident ? '' : 'opacity-50'
                              }`}
                              disabled={!canSaveIncident}
                              onPress={() =>
                                void saveOperationalStatus(item.incidentId, currentIncidentStatusId)
                              }
                            >
                              <Text className="text-xs font-bold text-white">
                                {saving ? 'Updating...' : 'Save Operational Status'}
                              </Text>
                            </Pressable>
                            <Pressable
                              accessibilityRole="button"
                              className="rounded-lg border border-slate-300 bg-white px-3 py-2"
                              onPress={() => void openTimeline(item.incidentId)}
                            >
                              <Text className="text-xs font-semibold text-cobalt">
                                View Timeline
                              </Text>
                            </Pressable>
                          </View>
                        </>
                      )}
                    </View>
                  </View>
                );
              })
            )
          }
        />
      </View>
    </ScrollView>
  );
}
