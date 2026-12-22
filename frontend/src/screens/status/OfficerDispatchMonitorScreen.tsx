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
import { DisasterCard } from '../../components/status/DisasterCard';
import { FilterBar, type SeverityFilter } from '../../components/status/FilterBar';
import { IncidentCard } from '../../components/status/IncidentCard';
import { LiveStatusBadge } from '../../components/status/LiveStatusBadge';
import { SplitWorkspace, WIDE_BREAKPOINT } from '../../components/status/SplitWorkspace';
import { StatusTimeline, TeamNotesTimeline } from '../../components/status/StatusTimeline';
import { extractSampleIncidentList } from '../../constants/sampleStatusData';
import { useSampleStatus } from '../../context/SampleStatusContext';
import { useLiveStatusSync } from '../../hooks/useLiveStatusSync';
import {
  getAuthorityAllocations,
  getDisasterStatusById,
  getDisasterStatuses,
  getIncidentProgress,
  getIncidents,
  getStatusTypes,
  updateAllocationStatus,
  updateTeamAllocationStatus,
} from '../../services/api';
import type {
  AllocationStatusValue,
  AuthorityAllocationItem,
  DisasterStatusDetail,
  DisasterStatusOverview,
  IncidentListItem,
  IncidentProgressDetail,
  StatusTypeItem,
} from '../../types/status';
import {
  formatCoordinates,
  getAllocationBadgeTone,
  getErrorMessage,
  getStatusBadgeTone,
} from '../../utils/statusFormatters';
import type { RoleStatusScreenProps } from './AdminStatusDashboardScreen';

type OfficerTab = 'allocations' | 'disasters' | 'incidents';

const ALLOCATION_OPTIONS: ReadonlyArray<AllocationStatusValue> = [
  'Assigned',
  'Accepted',
  'Active',
  'Released',
  'Cancelled',
];

export function OfficerDispatchMonitorScreen({
  actor,
  previewMode = false,
}: RoleStatusScreenProps): React.JSX.Element {
  const { width } = useWindowDimensions();
  const isWide = width >= WIDE_BREAKPOINT;
  const { sampleState, setSampleState } = useSampleStatus();

  const [activeTab, setActiveTab] = useState<OfficerTab>('allocations');
  const [searchQuery, setSearchQuery] = useState('');
  const [severityFilter, setSeverityFilter] = useState<SeverityFilter>('All');
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error'; message: string } | null>(
    null,
  );
  const [saving, setSaving] = useState(false);

  const [allocations, setAllocations] = useState<AuthorityAllocationItem[]>([]);
  const [allocationsLoading, setAllocationsLoading] = useState(true);
  const [allocationsError, setAllocationsError] = useState<string | null>(null);
  const [dispatchNotes, setDispatchNotes] = useState('');
  const [statusTypes, setStatusTypes] = useState<StatusTypeItem[]>([]);

  const [disasters, setDisasters] = useState<DisasterStatusOverview[]>([]);
  const [disastersLoading, setDisastersLoading] = useState(false);
  const [disastersError, setDisastersError] = useState<string | null>(null);
  const [selectedDisaster, setSelectedDisaster] = useState<DisasterStatusDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const [incidents, setIncidents] = useState<IncidentListItem[]>([]);
  const [incidentsLoading, setIncidentsLoading] = useState(false);
  const [incidentsError, setIncidentsError] = useState<string | null>(null);
  const [selectedIncident, setSelectedIncident] = useState<IncidentProgressDetail | null>(null);
  const [incidentLoading, setIncidentLoading] = useState(false);

  const loadAllocations = useCallback(
    async (silent = false): Promise<void> => {
      if (!silent) {
        setAllocationsLoading(true);
      }
      setAllocationsError(null);

      if (previewMode) {
        setAllocations(sampleState.allocations);
        setAllocationsLoading(false);
        return;
      }

      try {
        const res = await getAuthorityAllocations(actor);
        setAllocations(res.items);
      } catch (err) {
        if (!silent) {
          setAllocations([]);
          setAllocationsError(getErrorMessage(err, 'Unable to load authority allocations.'));
        }
      } finally {
        setAllocationsLoading(false);
      }
    },
    [actor, previewMode, sampleState.allocations],
  );

  const loadStatuses = useCallback(async (): Promise<void> => {
    if (previewMode) {
      setStatusTypes(sampleState.statusTypes);
      return;
    }

    try {
      const res = await getStatusTypes();
      setStatusTypes(res.items);
    } catch {
      setStatusTypes([]);
    }
  }, [previewMode, sampleState.statusTypes]);

  const loadDisasters = useCallback(
    async (silent = false): Promise<void> => {
      if (!silent) {
        setDisastersLoading(true);
      }
      setDisastersError(null);

      if (previewMode) {
        const q = searchQuery.trim().toLowerCase();
        setDisasters(
          Object.values(sampleState.disasters).filter((item) => {
            const textMatch =
              q.length === 0 ||
              `${item.disasterName} ${item.disasterType} ${item.displayStatus}`
                .toLowerCase()
                .includes(q);
            const sevMatch = severityFilter === 'All' || item.severityLevel === severityFilter;
            return textMatch && sevMatch;
          }),
        );
        setDisastersLoading(false);
        return;
      }

      try {
        const res = await getDisasterStatuses({
          search: searchQuery.trim() || undefined,
          severity: severityFilter === 'All' ? undefined : severityFilter,
        });
        setDisasters(res.items);
      } catch (err) {
        if (!silent) {
          setDisasters([]);
          setDisastersError(getErrorMessage(err, 'Unable to load disasters.'));
        }
      } finally {
        setDisastersLoading(false);
      }
    },
    [previewMode, sampleState.disasters, searchQuery, severityFilter],
  );

  const loadIncidents = useCallback(
    async (silent = false): Promise<void> => {
      if (!silent) {
        setIncidentsLoading(true);
      }
      setIncidentsError(null);

      if (previewMode) {
        const q = searchQuery.trim().toLowerCase();
        setIncidents(
          extractSampleIncidentList(sampleState).filter((item) => {
            const textMatch =
              q.length === 0 ||
              `${item.name} ${item.disasterType} ${item.currentStatus}`.toLowerCase().includes(q);
            const sevMatch = severityFilter === 'All' || item.severityLevel === severityFilter;
            return textMatch && sevMatch;
          }),
        );
        setIncidentsLoading(false);
        return;
      }

      try {
        const res = await getIncidents({
          search: searchQuery.trim() || undefined,
          severity: severityFilter === 'All' ? undefined : severityFilter,
        });
        setIncidents(res.items);
      } catch (err) {
        if (!silent) {
          setIncidents([]);
          setIncidentsError(getErrorMessage(err, 'Unable to load incidents.'));
        }
      } finally {
        setIncidentsLoading(false);
      }
    },
    [previewMode, sampleState, searchQuery, severityFilter],
  );

  useEffect(() => {
    void loadAllocations();
    void loadStatuses();
  }, [loadAllocations, loadStatuses]);

  useEffect(() => {
    if (activeTab === 'disasters') {
      void loadDisasters();
    } else if (activeTab === 'incidents') {
      void loadIncidents();
    }
  }, [activeTab, loadDisasters, loadIncidents]);

  const syncFromServer = useCallback((): void => {
    void loadAllocations(true);
    void loadStatuses();
    if (activeTab === 'disasters') {
      void loadDisasters(true);
    } else if (activeTab === 'incidents') {
      void loadIncidents(true);
    }
    if (selectedDisaster) {
      void getDisasterStatusById(selectedDisaster.disasterId)
        .then((detail) => setSelectedDisaster(detail))
        .catch(() => undefined);
    }
    if (selectedIncident) {
      void getIncidentProgress(selectedIncident.incidentId, actor)
        .then((detail) => setSelectedIncident(detail))
        .catch(() => undefined);
    }
  }, [
    activeTab,
    actor,
    loadAllocations,
    loadDisasters,
    loadIncidents,
    loadStatuses,
    selectedDisaster,
    selectedIncident,
  ]);

  const liveState = useLiveStatusSync(syncFromServer, previewMode);

  const changeAllocationStatus = async (
    allocationId: number,
    nextStatus: AllocationStatusValue,
  ): Promise<void> => {
    setSaving(true);
    setFeedback(null);

    if (previewMode) {
      setSampleState((prev) => {
        const nextAllocations = prev.allocations.map((alloc) =>
          alloc.allocationId === allocationId ? { ...alloc, allocationStatus: nextStatus } : alloc,
        );
        const nextIncidents = { ...prev.incidents };
        for (const key of Object.keys(nextIncidents)) {
          const id = Number(key);
          const inc = nextIncidents[id];
          nextIncidents[id] = {
            ...inc,
            allocations: inc.allocations.map((a) =>
              a.allocationId === allocationId ? { ...a, allocationStatus: nextStatus } : a,
            ),
          };
        }
        return { ...prev, allocations: nextAllocations, incidents: nextIncidents };
      });
      setFeedback({
        kind: 'success',
        message: `Allocation #${allocationId} status updated to ${nextStatus}.`,
      });
      setSaving(false);
      return;
    }

    try {
      const result = await updateAllocationStatus(allocationId, nextStatus, actor);
      setFeedback({
        kind: 'success',
        message: `Allocation #${result.entityId}: ${result.previousStatus ?? 'None'} -> ${result.newStatus}`,
      });
      await loadAllocations(true);
    } catch (err) {
      setFeedback({
        kind: 'error',
        message: getErrorMessage(err, 'Failed to update allocation status.'),
      });
    } finally {
      setSaving(false);
    }
  };

  const changeTeamDispatch = async (teamAllocationId: number, statusId: number): Promise<void> => {
    setSaving(true);
    setFeedback(null);

    if (previewMode) {
      const target = sampleState.statusTypes.find((st) => st.id === statusId);
      if (!target) {
        setSaving(false);
        return;
      }
      const note = dispatchNotes.trim() || null;
      const now = new Date().toISOString();

      setSampleState((prev) => {
        const nextAllocations = prev.allocations.map((alloc) => ({
          ...alloc,
          teams: alloc.teams.map((t) =>
            t.teamAllocationId === teamAllocationId
              ? { ...t, currentTeamStatusId: target.id, currentTeamStatus: target.name }
              : t,
          ),
        }));
        const nextIncidents = { ...prev.incidents };
        for (const key of Object.keys(nextIncidents)) {
          const incId = Number(key);
          const inc = nextIncidents[incId];
          const matched = inc.allocations.find((a) => a.teamAllocationId === teamAllocationId);
          if (matched) {
            nextIncidents[incId] = {
              ...inc,
              allocations: inc.allocations.map((a) =>
                a.teamAllocationId === teamAllocationId
                  ? { ...a, currentTeamStatusId: target.id, currentTeamStatus: target.name }
                  : a,
              ),
              teamHistory: [
                ...inc.teamHistory,
                {
                  historyId: Date.now(),
                  teamAllocationId,
                  statusName: target.name,
                  previousStatus: matched.currentTeamStatus,
                  changedByUserId: actor.userId,
                  changedByName: actor.displayName,
                  changedAt: now,
                  notes: note,
                },
              ],
            };
          }
        }
        return { ...prev, allocations: nextAllocations, incidents: nextIncidents };
      });
      setDispatchNotes('');
      setFeedback({
        kind: 'success',
        message: `Team deployment #${teamAllocationId} updated to ${target.name}.`,
      });
      setSaving(false);
      return;
    }

    try {
      const result = await updateTeamAllocationStatus(
        teamAllocationId,
        { statusId, notes: dispatchNotes.trim() || undefined },
        actor,
      );
      setDispatchNotes('');
      setFeedback({
        kind: 'success',
        message: `Team deployment #${result.entityId}: ${result.previousStatus ?? 'None'} -> ${result.newStatus}`,
      });
      await loadAllocations(true);
    } catch (err) {
      setFeedback({
        kind: 'error',
        message: getErrorMessage(err, 'Failed to update team dispatch status.'),
      });
    } finally {
      setSaving(false);
    }
  };

  const openDisaster = async (disasterId: number): Promise<void> => {
    setDetailLoading(true);
    setFeedback(null);

    if (previewMode) {
      setSelectedDisaster(sampleState.disasters[disasterId] ?? null);
      setDetailLoading(false);
      return;
    }

    try {
      const detail = await getDisasterStatusById(disasterId);
      setSelectedDisaster(detail);
    } catch (err) {
      setFeedback({
        kind: 'error',
        message: getErrorMessage(err, `Unable to load disaster #${disasterId}.`),
      });
    } finally {
      setDetailLoading(false);
    }
  };

  const openIncident = async (incidentId: number): Promise<void> => {
    setIncidentLoading(true);
    setFeedback(null);

    if (previewMode) {
      setSelectedIncident(sampleState.incidents[incidentId] ?? null);
      setIncidentLoading(false);
      return;
    }

    try {
      const detail = await getIncidentProgress(incidentId, actor);
      setSelectedIncident(detail);
    } catch (err) {
      setFeedback({
        kind: 'error',
        message: getErrorMessage(err, `Unable to load incident #${incidentId}.`),
      });
    } finally {
      setIncidentLoading(false);
    }
  };

  const dispatchStatuses = useMemo(
    () =>
      statusTypes.filter(
        (st) => st.isActive && (st.scope === 'Authorities' || st.scope === 'Team'),
      ),
    [statusTypes],
  );

  const deployedTeams = allocations.reduce((sum, item) => sum + item.teams.length, 0);
  const activeCount = allocations.filter(
    (item) => item.allocationStatus === 'Active' || item.allocationStatus === 'Assigned',
  ).length;

  const disasterDetailPanel = detailLoading ? (
    <InspectorEmptyState
      description="Loading linked incidents and disaster status summary."
      loading
      loadingLabel="Loading disaster detail"
      title="Loading Disaster"
    />
  ) : selectedDisaster ? (
    <DetailInspector
      eyebrow={`Disaster Overview | #${selectedDisaster.disasterId}`}
      onClose={() => setSelectedDisaster(null)}
      statusLabel={selectedDisaster.displayStatus}
      statusTone={getStatusBadgeTone(
        selectedDisaster.displayStatus,
        selectedDisaster.eligibleForClosure,
      )}
      subtitle={`${selectedDisaster.disasterType} | Severity: ${selectedDisaster.severityLevel} | Location: ${formatCoordinates(selectedDisaster.location)}`}
      title={selectedDisaster.disasterName}
    >
      <Text className="mb-1.5 mt-2 text-xs font-extrabold uppercase tracking-wide text-cobalt">
        Linked Incidents ({selectedDisaster.incidents.length})
      </Text>
      {selectedDisaster.incidents.length === 0 ? (
        <Text className="text-sm text-slate-500">No linked incidents recorded.</Text>
      ) : (
        selectedDisaster.incidents.map((incident) => (
          <Pressable
            accessibilityRole="button"
            className="mt-2 rounded-lg border border-slate-300 bg-white p-3"
            key={incident.incidentId}
            onPress={() => {
              setActiveTab('incidents');
              void openIncident(incident.incidentId);
            }}
          >
            <View className="flex-row flex-wrap items-start justify-between gap-2">
              <Text className="text-sm font-bold text-slate-800">{incident.name}</Text>
              <StatusBadge label={incident.status} tone={getStatusBadgeTone(incident.status)} />
            </View>
            <Text className="mt-1 text-xs text-slate-500">
              Incident #{incident.incidentId} | Severity: {incident.severityLevel} | Tap for full
              timeline {'->'}
            </Text>
          </Pressable>
        ))
      )}
    </DetailInspector>
  ) : (
    <InspectorEmptyState
      description="Select a disaster on the left to inspect its linked incidents and live operational status."
      title="No Disaster Selected"
    />
  );

  const incidentDetailPanel = incidentLoading ? (
    <InspectorEmptyState
      description="Fetching incident status timeline and team deployment notes."
      loading
      loadingLabel="Loading incident timeline"
      title="Loading Incident"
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
      description="Select an incident on the left to inspect its status transitions and team field notes."
      title="No Incident Selected"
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
                Authority Dispatch & Status Monitor
              </Text>
              <Text className="mt-1 text-xs text-slate-500">
                Manage authority allocation statuses, track deployed teams, and monitor incident
                progress
              </Text>
            </View>
            <LiveStatusBadge state={liveState} />
          </View>

          <View className="mt-4 flex-row flex-wrap gap-3">
            <View className="min-w-[150px] flex-1 rounded-xl border border-slate-200 border-t-4 border-t-cobalt bg-slate-50 px-3.5 py-3">
              <Text className="text-2xl font-extrabold text-cobalt">{allocations.length}</Text>
              <Text className="mt-0.5 text-xs font-semibold text-slate-500">
                Authority Allocations
              </Text>
            </View>
            <View className="min-w-[150px] flex-1 rounded-xl border border-slate-200 border-t-4 border-t-alertOrange bg-slate-50 px-3.5 py-3">
              <Text className="text-2xl font-extrabold text-cobalt">{activeCount}</Text>
              <Text className="mt-0.5 text-xs font-semibold text-slate-500">Active / Assigned</Text>
            </View>
            <View className="min-w-[150px] flex-1 rounded-xl border border-slate-200 border-t-4 border-t-sky-600 bg-slate-50 px-3.5 py-3">
              <Text className="text-2xl font-extrabold text-cobalt">{deployedTeams}</Text>
              <Text className="mt-0.5 text-xs font-semibold text-slate-500">Response Teams</Text>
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

        <View className="mb-4 flex-row flex-wrap gap-2">
          {(
            [
              { id: 'allocations', label: 'Authority Allocations' },
              { id: 'disasters', label: 'Disasters' },
              { id: 'incidents', label: 'Incidents' },
            ] as const
          ).map((tab) => {
            const active = activeTab === tab.id;
            return (
              <Pressable
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                className={`rounded-lg border px-4 py-2 ${
                  active ? 'border-cobalt bg-cobalt' : 'border-slate-300 bg-white'
                }`}
                key={tab.id}
                onPress={() => {
                  setActiveTab(tab.id);
                  setFeedback(null);
                }}
              >
                <Text
                  className={`text-xs font-semibold ${active ? 'text-white' : 'text-slate-700'}`}
                >
                  {tab.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {activeTab === 'allocations' ? (
          <View className={isWide ? 'w-full flex-row items-start gap-5' : 'w-full gap-3.5'}>
            <View className={isWide ? 'min-w-0 flex-1 gap-3' : 'gap-3'}>
              {allocationsLoading ? (
                <View className="items-center py-7">
                  <ActivityIndicator accessibilityLabel="Loading authority allocations" />
                </View>
              ) : allocationsError ? (
                <View className="rounded-xl border border-red-300 bg-red-50 p-3.5">
                  <Text accessibilityRole="alert" className="text-sm font-semibold text-red-700">
                    {allocationsError}
                  </Text>
                </View>
              ) : allocations.length === 0 ? (
                <View className="rounded-xl border border-slate-200 bg-white p-5">
                  <Text className="mb-1 text-base font-bold text-cobalt">
                    No authority allocations found.
                  </Text>
                  <Text className="text-sm text-slate-500">
                    Incident assignments allocated to your authority will appear here.
                  </Text>
                </View>
              ) : (
                allocations.map((alloc) => (
                  <View
                    className="rounded-xl border border-slate-200 border-l-4 border-l-slate-300 bg-white p-4"
                    key={alloc.allocationId}
                  >
                    <View className="flex-row flex-wrap items-start justify-between gap-2">
                      <View className="shrink">
                        <Text className="text-base font-bold text-slate-800">
                          {alloc.incidentName}
                        </Text>
                        <Text className="mt-1 text-xs text-slate-500">
                          Allocation #{alloc.allocationId} | Incident #{alloc.incidentId} |{' '}
                          {alloc.disasterType} | Incident Status: {alloc.incidentStatus}
                        </Text>
                      </View>
                      <StatusBadge
                        label={alloc.allocationStatus}
                        tone={getAllocationBadgeTone(alloc.allocationStatus)}
                      />
                    </View>

                    <Text className="mb-1.5 mt-3 text-xs font-bold text-slate-700">
                      Update Allocation Status (US-SM-003)
                    </Text>
                    <View className="flex-row flex-wrap gap-2">
                      {ALLOCATION_OPTIONS.map((option) => {
                        const active = alloc.allocationStatus === option;
                        return (
                          <Pressable
                            accessibilityRole="button"
                            className={`rounded-full border px-3 py-1.5 ${
                              active ? 'border-cobalt bg-cobalt' : 'border-slate-300 bg-white'
                            }`}
                            disabled={saving}
                            key={option}
                            onPress={() => void changeAllocationStatus(alloc.allocationId, option)}
                          >
                            <Text
                              className={`text-xs font-semibold ${
                                active ? 'text-white' : 'text-slate-700'
                              }`}
                            >
                              {option}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>

                    <Text className="mb-1.5 mt-3 text-xs font-bold text-slate-700">
                      Assigned Response Teams
                    </Text>
                    {alloc.teams.length === 0 ? (
                      <Text className="text-sm text-slate-500">No response teams assigned yet.</Text>
                    ) : (
                      alloc.teams.map((team) => (
                        <View
                          className="mt-2 rounded-lg border border-slate-300 bg-white p-3"
                          key={team.teamAllocationId}
                        >
                          <View className="flex-row flex-wrap items-start justify-between gap-2">
                            <Text className="text-sm font-bold text-slate-800">
                              {team.responderName ?? `Team User #${team.allocatedToUserId}`}
                            </Text>
                            <StatusBadge
                              label={team.currentTeamStatus}
                              tone={getStatusBadgeTone(team.currentTeamStatus)}
                            />
                          </View>
                          <View className="mt-2 flex-row flex-wrap gap-2">
                            {dispatchStatuses.map((st) => {
                              const active = team.currentTeamStatusId === st.id;
                              return (
                                <Pressable
                                  accessibilityRole="button"
                                  className={`rounded-full border px-3 py-1.5 ${
                                    active
                                      ? 'border-cobalt bg-cobalt'
                                      : 'border-slate-300 bg-white'
                                  }`}
                                  disabled={saving}
                                  key={st.id}
                                  onPress={() =>
                                    void changeTeamDispatch(team.teamAllocationId, st.id)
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
                        </View>
                      ))
                    )}
                  </View>
                ))
              )}
            </View>

            <View className={isWide ? 'w-[38%] min-w-0 gap-3' : 'gap-3'}>
              <DetailInspector
                eyebrow="Dispatch Controls"
                subtitle="Attached automatically to your next team status change"
                title="Deployment Note & Guide"
              >
                <View className="gap-2 rounded-xl border border-sky-300 border-l-4 border-l-alertOrange bg-white p-3.5">
                  <Text className="text-xs font-extrabold text-cobalt">Optional Dispatch Note</Text>
                  <TextInput
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800"
                    multiline
                    numberOfLines={3}
                    onChangeText={setDispatchNotes}
                    placeholder="Add deployment note before updating team dispatch status..."
                    placeholderTextColor="#94A3B8"
                    value={dispatchNotes}
                  />
                </View>

                <View className="mt-2.5 rounded-lg border border-slate-300 bg-white p-3">
                  <Text className="text-sm font-bold text-slate-800">
                    Allocation Lifecycle (FR-SM-02)
                  </Text>
                  <Text className="mt-1 text-xs text-slate-500">
                    Assigned {'->'} Accepted {'->'} Active {'->'} Released / Cancelled. Changes
                    apply only to teams within your authority.
                  </Text>
                </View>
              </DetailInspector>
            </View>
          </View>
        ) : null}

        {activeTab === 'disasters' ? (
          <SplitWorkspace
            detail={disasterDetailPanel}
            hasActiveDetail={Boolean(detailLoading || selectedDisaster)}
            master={
              <>
                <FilterBar
                  onChangeSearch={setSearchQuery}
                  onChangeSeverity={setSeverityFilter}
                  placeholder="Search disasters..."
                  searchQuery={searchQuery}
                  severityFilter={severityFilter}
                />
                {disastersLoading ? (
                  <View className="items-center py-7">
                    <ActivityIndicator accessibilityLabel="Loading disasters" />
                  </View>
                ) : disastersError ? (
                  <View className="rounded-xl border border-red-300 bg-red-50 p-3.5">
                    <Text accessibilityRole="alert" className="text-sm font-semibold text-red-700">
                      {disastersError}
                    </Text>
                  </View>
                ) : disasters.length === 0 ? (
                  <View className="rounded-xl border border-slate-200 bg-white p-5">
                    <Text className="mb-1 text-base font-bold text-cobalt">
                      No disasters found.
                    </Text>
                    <Text className="text-sm text-slate-500">
                      Try adjusting your search or severity filter.
                    </Text>
                  </View>
                ) : (
                  disasters.map((disaster) => (
                    <DisasterCard
                      disaster={disaster}
                      key={disaster.disasterId}
                      onPress={() => void openDisaster(disaster.disasterId)}
                      selected={selectedDisaster?.disasterId === disaster.disasterId}
                    />
                  ))
                )}
              </>
            }
          />
        ) : null}

        {activeTab === 'incidents' ? (
          <SplitWorkspace
            detail={incidentDetailPanel}
            hasActiveDetail={Boolean(incidentLoading || selectedIncident)}
            master={
              <>
                <FilterBar
                  onChangeSearch={setSearchQuery}
                  onChangeSeverity={setSeverityFilter}
                  placeholder="Search incidents..."
                  searchQuery={searchQuery}
                  severityFilter={severityFilter}
                />
                {incidentsLoading ? (
                  <View className="items-center py-7">
                    <ActivityIndicator accessibilityLabel="Loading incidents" />
                  </View>
                ) : incidentsError ? (
                  <View className="rounded-xl border border-red-300 bg-red-50 p-3.5">
                    <Text accessibilityRole="alert" className="text-sm font-semibold text-red-700">
                      {incidentsError}
                    </Text>
                  </View>
                ) : incidents.length === 0 ? (
                  <View className="rounded-xl border border-slate-200 bg-white p-5">
                    <Text className="text-base font-bold text-cobalt">No incidents found.</Text>
                  </View>
                ) : (
                  incidents.map((incident) => (
                    <IncidentCard
                      incident={incident}
                      key={incident.incidentId}
                      onPress={() => void openIncident(incident.incidentId)}
                      selected={selectedIncident?.incidentId === incident.incidentId}
                    />
                  ))
                )}
              </>
            }
          />
        ) : null}
      </View>
    </ScrollView>
  );
}
