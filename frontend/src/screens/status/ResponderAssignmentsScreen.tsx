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
import {
  computeSampleDerivedStatus,
  extractSampleResponderAssignments,
} from '../../constants/sampleStatusData';
import { useSampleStatus } from '../../context/SampleStatusContext';
import { useLiveStatusSync } from '../../hooks/useLiveStatusSync';
import {
  getIncidentProgress,
  getResponderAssignments,
  getStatusTypes,
  updateIncidentStatus,
} from '../../services/api';
import type {
  IncidentProgressDetail,
  ResponderAssignmentItem,
  StatusTypeItem,
} from '../../types/status';
import {
  formatCoordinates,
  getErrorMessage,
  getStatusBadgeTone,
} from '../../utils/statusFormatters';
import type { RoleStatusScreenProps } from './AdminStatusDashboardScreen';

export function ResponderAssignmentsScreen({
  actor,
  previewMode = false,
}: RoleStatusScreenProps): React.JSX.Element {
  const { width } = useWindowDimensions();
  const isWide = width >= WIDE_BREAKPOINT;
  const { sampleState, setSampleState } = useSampleStatus();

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

      if (previewMode) {
        setAssignments(extractSampleResponderAssignments(sampleState, actor.userId));
        setLoading(false);
        return;
      }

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
    [actor, previewMode, sampleState],
  );

  const loadTeamStatuses = useCallback(async (): Promise<void> => {
    if (previewMode) {
      setStatusTypes(sampleState.statusTypes);
      return;
    }

    try {
      const res = await getStatusTypes('Team');
      setStatusTypes(res.items);
    } catch {
      setStatusTypes([]);
    }
  }, [previewMode, sampleState.statusTypes]);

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

  const liveState = useLiveStatusSync(syncFromServer, previewMode);

  const teamStatuses = useMemo(
    () => statusTypes.filter((st) => st.isActive && st.scope === 'Team'),
    [statusTypes],
  );

  const openTimeline = async (incidentId: number): Promise<void> => {
    setTimelineLoading(true);
    setFeedback(null);

    if (previewMode) {
      setSelectedIncident(sampleState.incidents[incidentId] ?? null);
      setTimelineLoading(false);
      return;
    }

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

  const saveOperationalStatus = async (incidentId: number): Promise<void> => {
    const statusId = pickedStatus[incidentId];
    if (!statusId) {
      setFeedback({ kind: 'error', message: 'Select a new operational status first.' });
      return;
    }

    const noteText = notesMap[incidentId]?.trim() || undefined;
    setSaving(true);
    setFeedback(null);

    if (previewMode) {
      const target = sampleState.statusTypes.find((st) => st.id === statusId);
      const current = sampleState.incidents[incidentId];
      if (!target || !current) {
        setSaving(false);
        return;
      }

      const now = new Date().toISOString();
      const updatedIncident: IncidentProgressDetail = {
        ...current,
        currentStatusId: target.id,
        currentStatus: target.name,
        allocations: current.allocations.map((alloc) =>
          alloc.allocatedToUserId === actor.userId
            ? { ...alloc, currentTeamStatusId: target.id, currentTeamStatus: target.name }
            : alloc,
        ),
        history: [
          ...current.history,
          {
            historyId: Date.now(),
            statusName: target.name,
            statusScope: target.scope,
            previousStatus: current.currentStatus,
            effectedAt: now,
            changedByUserId: actor.userId,
            changedByName: actor.displayName,
          },
        ],
        teamHistory: [
          ...current.teamHistory,
          {
            historyId: Date.now() + 1,
            teamAllocationId: current.allocations[0]?.teamAllocationId ?? 5,
            statusName: target.name,
            previousStatus: current.allocations[0]?.currentTeamStatus ?? null,
            changedByUserId: actor.userId,
            changedByName: actor.displayName,
            changedAt: now,
            notes: noteText ?? null,
          },
        ],
      };

      let derivedMsg = '';
      setSampleState((prev) => {
        const nextDisasters = { ...prev.disasters };
        if (current.linkedDisaster) {
          const parent = nextDisasters[current.linkedDisaster.disasterId];
          if (parent) {
            const nextChildren = parent.incidents.map((child) =>
              child.incidentId === incidentId ? { ...child, status: target.name } : child,
            );
            const derived = computeSampleDerivedStatus(
              parent.directStatus,
              nextChildren.map((child) => child.status),
            );
            nextDisasters[parent.disasterId] = {
              ...parent,
              incidents: nextChildren,
              displayStatus: derived.displayStatus,
              statusSource: derived.statusSource,
              eligibleForClosure: derived.eligibleForClosure,
            };
            derivedMsg = ` | Parent disaster #${parent.disasterId} is now "${derived.displayStatus}"`;
          }
        }

        const nextAllocations = prev.allocations.map((alloc) =>
          alloc.incidentId === incidentId
            ? {
                ...alloc,
                incidentStatus: target.name,
                teams: alloc.teams.map((t) =>
                  t.allocatedToUserId === actor.userId
                    ? { ...t, currentTeamStatusId: target.id, currentTeamStatus: target.name }
                    : t,
                ),
              }
            : alloc,
        );

        return {
          ...prev,
          disasters: nextDisasters,
          incidents: { ...prev.incidents, [incidentId]: updatedIncident },
          allocations: nextAllocations,
        };
      });

      if (selectedIncident?.incidentId === incidentId) {
        setSelectedIncident(updatedIncident);
      }

      setNotesMap((prev) => ({ ...prev, [incidentId]: '' }));
      setFeedback({
        kind: 'success',
        message: `Incident #${incidentId}: ${current.currentStatus} -> ${target.name}${derivedMsg}`,
      });
      setSaving(false);
      return;
    }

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

  const completedCount = assignments.filter((item) => {
    const key = item.incidentStatus.trim().toLowerCase();
    return key === 'resolved' || key === 'closed' || key === 'completed';
  }).length;
  const activeCount = assignments.length - completedCount;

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
        <View className="mb-4 rounded-xl border border-slate-200 border-l-4 border-l-cobalt bg-white p-4">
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
            <View className="min-w-[150px] flex-1 rounded-xl border border-slate-200 border-t-4 border-t-cobalt bg-slate-50 px-3.5 py-3">
              <Text className="text-2xl font-extrabold text-cobalt">{assignments.length}</Text>
              <Text className="mt-0.5 text-xs font-semibold text-slate-500">
                Assigned Incidents
              </Text>
            </View>
            <View className="min-w-[150px] flex-1 rounded-xl border border-slate-200 border-t-4 border-t-alertOrange bg-slate-50 px-3.5 py-3">
              <Text className="text-2xl font-extrabold text-cobalt">{activeCount}</Text>
              <Text className="mt-0.5 text-xs font-semibold text-slate-500">Active Tasks</Text>
            </View>
            <View className="min-w-[150px] flex-1 rounded-xl border border-slate-200 border-t-4 border-t-sky-600 bg-slate-50 px-3.5 py-3">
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
                const chosenId = pickedStatus[item.incidentId];
                const noteValue = notesMap[item.incidentId] ?? '';
                const isSelected = selectedIncident?.incidentId === item.incidentId;

                return (
                  <View
                    className={`rounded-xl border border-l-4 p-4 ${
                      isSelected
                        ? 'border-cobalt border-l-signalCyan bg-sky-50'
                        : 'border-slate-200 border-l-slate-300 bg-white'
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
                          customBackground={item.severityColor || '#475569'}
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

                    <View className="mt-3 gap-2 rounded-xl border border-sky-300 border-l-4 border-l-alertOrange bg-white p-3.5">
                      <Text className="text-xs font-extrabold text-cobalt">
                        Update Operational Status (FR-SM-03 / US-SM-002)
                      </Text>
                      <View className="flex-row flex-wrap gap-2">
                        {teamStatuses.map((st) => {
                          const active = chosenId === st.id;
                          return (
                            <Pressable
                              accessibilityRole="button"
                              className={`rounded-full border px-3 py-1.5 ${
                                active ? 'border-cobalt bg-cobalt' : 'border-slate-300 bg-white'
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
                          className="rounded-lg bg-alertOrange px-3.5 py-2"
                          disabled={saving}
                          onPress={() => void saveOperationalStatus(item.incidentId)}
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
                          <Text className="text-xs font-semibold text-cobalt">View Timeline</Text>
                        </Pressable>
                      </View>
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
