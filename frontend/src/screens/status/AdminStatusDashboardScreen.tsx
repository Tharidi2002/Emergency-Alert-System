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
  createStatusType,
  getDisasterStatusById,
  getDisasterStatuses,
  getIncidentProgress,
  getIncidents,
  getStatusTypes,
  updateDisasterStatus,
  updateStatusTypeState,
} from '../../services/api';
import type {
  ActorSession,
  DisasterStatusDetail,
  DisasterStatusOverview,
  IncidentListItem,
  IncidentProgressDetail,
  StatusScope,
  StatusTypeItem,
} from '../../types/status';
import {
  formatCoordinates,
  formatTimestamp,
  getErrorMessage,
  getStatusBadgeTone,
} from '../../utils/statusFormatters';

export interface RoleStatusScreenProps {
  actor: ActorSession;
  previewMode?: boolean;
}

type AdminTab = 'disasters' | 'incidents' | 'catalog';
type ScopeFilter = 'All' | StatusScope;

const SCOPE_OPTIONS: ReadonlyArray<ScopeFilter> = ['All', 'Administrator', 'Authorities', 'Team'];

export function AdminStatusDashboardScreen({
  actor,
  previewMode = false,
}: RoleStatusScreenProps): React.JSX.Element {
  const { width } = useWindowDimensions();
  const isWide = width >= WIDE_BREAKPOINT;
  const { sampleState, setSampleState } = useSampleStatus();

  const [activeTab, setActiveTab] = useState<AdminTab>('disasters');
  const [searchQuery, setSearchQuery] = useState('');
  const [severityFilter, setSeverityFilter] = useState<SeverityFilter>('All');
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error'; message: string } | null>(
    null,
  );
  const [saving, setSaving] = useState(false);

  const [disasters, setDisasters] = useState<DisasterStatusOverview[]>([]);
  const [disastersLoading, setDisastersLoading] = useState(true);
  const [disastersError, setDisastersError] = useState<string | null>(null);
  const [selectedDisaster, setSelectedDisaster] = useState<DisasterStatusDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [chosenStatusId, setChosenStatusId] = useState<number | null>(null);

  const [incidents, setIncidents] = useState<IncidentListItem[]>([]);
  const [incidentsLoading, setIncidentsLoading] = useState(false);
  const [incidentsError, setIncidentsError] = useState<string | null>(null);
  const [selectedIncident, setSelectedIncident] = useState<IncidentProgressDetail | null>(null);
  const [incidentLoading, setIncidentLoading] = useState(false);

  const [statusTypes, setStatusTypes] = useState<StatusTypeItem[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [scopeFilter, setScopeFilter] = useState<ScopeFilter>('All');
  const [newStatusName, setNewStatusName] = useState('');
  const [newStatusScope, setNewStatusScope] = useState<StatusScope>('Team');

  const loadDisasters = useCallback(
    async (silent = false): Promise<void> => {
      if (!silent) {
        setDisastersLoading(true);
      }
      setDisastersError(null);

      if (previewMode) {
        const q = searchQuery.trim().toLowerCase();
        const filtered = Object.values(sampleState.disasters).filter((item) => {
          const textMatch =
            q.length === 0 ||
            `${item.disasterName} ${item.disasterType} ${item.displayStatus}`
              .toLowerCase()
              .includes(q);
          const sevMatch = severityFilter === 'All' || item.severityLevel === severityFilter;
          return textMatch && sevMatch;
        });
        setDisasters(filtered);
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
          setDisastersError(getErrorMessage(err, 'Unable to load disaster statuses.'));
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
        const filtered = extractSampleIncidentList(sampleState).filter((item) => {
          const textMatch =
            q.length === 0 ||
            `${item.name} ${item.disasterType} ${item.currentStatus}`.toLowerCase().includes(q);
          const sevMatch = severityFilter === 'All' || item.severityLevel === severityFilter;
          return textMatch && sevMatch;
        });
        setIncidents(filtered);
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

  const loadCatalog = useCallback(
    async (silent = false): Promise<void> => {
      if (!silent) {
        setCatalogLoading(true);
      }
      setCatalogError(null);

      if (previewMode) {
        setStatusTypes(sampleState.statusTypes);
        setCatalogLoading(false);
        return;
      }

      try {
        const res = await getStatusTypes(undefined, true);
        setStatusTypes(res.items);
      } catch (err) {
        if (!silent) {
          setStatusTypes([]);
          setCatalogError(getErrorMessage(err, 'Unable to load status catalog.'));
        }
      } finally {
        setCatalogLoading(false);
      }
    },
    [previewMode, sampleState.statusTypes],
  );

  useEffect(() => {
    void loadDisasters();
  }, [loadDisasters]);

  useEffect(() => {
    void loadCatalog();
  }, [loadCatalog]);

  useEffect(() => {
    if (activeTab === 'incidents') {
      void loadIncidents();
    }
  }, [activeTab, loadIncidents]);

  const syncFromServer = useCallback((): void => {
    void loadDisasters(true);
    void loadCatalog(true);
    if (activeTab === 'incidents') {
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
    loadCatalog,
    loadDisasters,
    loadIncidents,
    selectedDisaster,
    selectedIncident,
  ]);

  const liveState = useLiveStatusSync(syncFromServer, previewMode);

  const openDisaster = async (disasterId: number, keepMessage = false): Promise<void> => {
    setDetailLoading(true);
    if (!keepMessage) {
      setFeedback(null);
    }

    if (previewMode) {
      const found = sampleState.disasters[disasterId] ?? null;
      setSelectedDisaster(found);
      setChosenStatusId(found?.directStatusId ?? null);
      setDetailLoading(false);
      return;
    }

    try {
      const detail = await getDisasterStatusById(disasterId);
      setSelectedDisaster(detail);
      setChosenStatusId(detail.directStatusId);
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

  const applyDisasterStatus = async (): Promise<void> => {
    if (!selectedDisaster || chosenStatusId === null) {
      setFeedback({ kind: 'error', message: 'Select a disaster status before saving.' });
      return;
    }

    setSaving(true);
    setFeedback(null);

    if (previewMode) {
      const target = sampleState.statusTypes.find((st) => st.id === chosenStatusId);
      if (!target) {
        setSaving(false);
        return;
      }

      if (selectedDisaster.linkedIncidentCount > 0 && !selectedDisaster.eligibleForClosure) {
        setFeedback({
          kind: 'error',
          message:
            'Blocked by BR-10: status is derived from active linked incidents until all incidents are closed.',
        });
        setSaving(false);
        return;
      }

      const updated: DisasterStatusDetail = {
        ...selectedDisaster,
        directStatusId: target.id,
        directStatus: target.name,
        displayStatus: target.name,
        eligibleForClosure: false,
        history: [
          ...selectedDisaster.history,
          {
            historyId: Date.now(),
            statusName: target.name,
            statusScope: target.scope,
            previousStatus: selectedDisaster.directStatus,
            effectedAt: new Date().toISOString(),
            changedByUserId: actor.userId,
            changedByName: actor.displayName,
          },
        ],
      };

      setSampleState((prev) => ({
        ...prev,
        disasters: { ...prev.disasters, [selectedDisaster.disasterId]: updated },
      }));
      setSelectedDisaster(updated);
      setFeedback({
        kind: 'success',
        message: `Disaster #${selectedDisaster.disasterId} updated to ${target.name}.`,
      });
      setSaving(false);
      return;
    }

    try {
      const result = await updateDisasterStatus(selectedDisaster.disasterId, chosenStatusId, actor);
      setFeedback({
        kind: 'success',
        message: `Disaster #${result.entityId} updated: ${result.previousStatus ?? 'None'} -> ${result.newStatus}`,
      });
      await loadDisasters(true);
      await openDisaster(selectedDisaster.disasterId, true);
    } catch (err) {
      setFeedback({
        kind: 'error',
        message: getErrorMessage(err, 'Failed to update disaster status.'),
      });
    } finally {
      setSaving(false);
    }
  };

  const addStatusType = async (): Promise<void> => {
    const trimmed = newStatusName.trim();
    if (trimmed.length < 2) {
      setFeedback({ kind: 'error', message: 'Status name must be at least 2 characters.' });
      return;
    }

    setSaving(true);
    setFeedback(null);

    if (previewMode) {
      const exists = sampleState.statusTypes.some(
        (st) => st.scope === newStatusScope && st.name.toLowerCase() === trimmed.toLowerCase(),
      );
      if (exists) {
        setFeedback({
          kind: 'error',
          message: `Status "${trimmed}" already exists under ${newStatusScope}.`,
        });
        setSaving(false);
        return;
      }
      const nextId = sampleState.statusTypes.reduce((max, st) => Math.max(max, st.id), 0) + 1;
      setSampleState((prev) => ({
        ...prev,
        statusTypes: [
          ...prev.statusTypes,
          { id: nextId, name: trimmed, scope: newStatusScope, isActive: true },
        ],
      }));
      setNewStatusName('');
      setFeedback({ kind: 'success', message: `Created status "${trimmed}" (${newStatusScope}).` });
      setSaving(false);
      return;
    }

    try {
      const created = await createStatusType(
        { name: trimmed, scope: newStatusScope, isActive: true },
        actor,
      );
      setNewStatusName('');
      setFeedback({ kind: 'success', message: `Created status "${created.name}".` });
      await loadCatalog(true);
    } catch (err) {
      setFeedback({
        kind: 'error',
        message: getErrorMessage(err, 'Failed to create status type.'),
      });
    } finally {
      setSaving(false);
    }
  };

  const toggleStatusType = async (item: StatusTypeItem): Promise<void> => {
    setSaving(true);
    setFeedback(null);

    if (previewMode) {
      setSampleState((prev) => ({
        ...prev,
        statusTypes: prev.statusTypes.map((st) =>
          st.id === item.id ? { ...st, isActive: !st.isActive } : st,
        ),
      }));
      setFeedback({
        kind: 'success',
        message: `${item.name} is now ${!item.isActive ? 'Active' : 'Inactive'}.`,
      });
      setSaving(false);
      return;
    }

    try {
      const updated = await updateStatusTypeState(item.id, !item.isActive, actor);
      setFeedback({
        kind: 'success',
        message: `${updated.name} is now ${updated.isActive ? 'Active' : 'Inactive'}.`,
      });
      await loadCatalog(true);
    } catch (err) {
      setFeedback({
        kind: 'error',
        message: getErrorMessage(err, 'Failed to update status state.'),
      });
    } finally {
      setSaving(false);
    }
  };

  const adminStatuses = useMemo(
    () => statusTypes.filter((st) => st.isActive && st.scope === 'Administrator'),
    [statusTypes],
  );

  const visibleCatalog = useMemo(
    () =>
      scopeFilter === 'All'
        ? statusTypes
        : statusTypes.filter((st) => st.scope === scopeFilter),
    [statusTypes, scopeFilter],
  );

  const totalLinked = disasters.reduce((sum, item) => sum + item.linkedIncidentCount, 0);
  const closureReady = disasters.filter((item) => item.eligibleForClosure).length;

  const disasterDetailPanel = detailLoading ? (
    <InspectorEmptyState
      description="Fetching disaster status, linked incidents, and history."
      loading
      loadingLabel="Loading disaster detail"
      title="Loading Disaster"
    />
  ) : selectedDisaster ? (
    <DetailInspector
      eyebrow={`Disaster Inspector | #${selectedDisaster.disasterId}`}
      onClose={() => setSelectedDisaster(null)}
      statusLabel={selectedDisaster.displayStatus}
      statusTone={getStatusBadgeTone(
        selectedDisaster.displayStatus,
        selectedDisaster.eligibleForClosure,
      )}
      subtitle={`${selectedDisaster.disasterType} | Severity: ${selectedDisaster.severityLevel} | Location: ${formatCoordinates(selectedDisaster.location)}`}
      title={selectedDisaster.disasterName}
    >
      <View className="mt-1.5 gap-2 rounded-xl border border-sky-300 border-l-4 border-l-alertOrange bg-white p-3.5">
        <Text className="text-xs font-extrabold text-cobalt">
          Direct Status & Closure Control (FR-SM-07 / BR-10)
        </Text>
        {selectedDisaster.linkedIncidentCount > 0 && !selectedDisaster.eligibleForClosure ? (
          <Text className="text-sm leading-5 text-slate-500">
            Status is automatically derived from active linked incidents. Close or resolve all
            linked incidents before closing this disaster.
          </Text>
        ) : (
          <>
            <Text className="text-sm leading-5 text-slate-500">
              {selectedDisaster.eligibleForClosure
                ? 'All linked incidents are closed. Select a closure status below.'
                : 'No linked incidents. Select a direct disaster status below.'}
            </Text>
            <View className="flex-row flex-wrap gap-2">
              {adminStatuses.map((st) => {
                const active = chosenStatusId === st.id;
                return (
                  <Pressable
                    accessibilityRole="button"
                    className={`rounded-full border px-3 py-1.5 ${
                      active ? 'border-cobalt bg-cobalt' : 'border-slate-300 bg-white'
                    }`}
                    key={st.id}
                    onPress={() => setChosenStatusId(st.id)}
                  >
                    <Text
                      className={`text-xs font-semibold ${active ? 'text-white' : 'text-slate-700'}`}
                    >
                      {st.name}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <Pressable
              accessibilityRole="button"
              className="mt-1 self-start rounded-lg bg-alertOrange px-3.5 py-2"
              disabled={saving}
              onPress={() => void applyDisasterStatus()}
            >
              <Text className="text-xs font-bold text-white">
                {saving ? 'Saving...' : 'Apply Disaster Status'}
              </Text>
            </Pressable>
          </>
        )}
      </View>

      <Text className="mb-1.5 mt-3.5 text-xs font-extrabold uppercase tracking-wide text-cobalt">
        Linked Incidents ({selectedDisaster.incidents.length})
      </Text>
      {selectedDisaster.incidents.length === 0 ? (
        <Text className="text-sm text-slate-500">No incidents linked to this disaster.</Text>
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
              Incident #{incident.incidentId} | Severity: {incident.severityLevel} | Open incident
              timeline {'->'}
            </Text>
          </Pressable>
        ))
      )}

      <StatusTimeline
        emptyText="No direct disaster status changes recorded yet."
        entries={selectedDisaster.history}
        heading="Disaster Status History"
      />
    </DetailInspector>
  ) : (
    <InspectorEmptyState
      description="Select any disaster card on the left to inspect its BR-10 derived status, linked incidents, closure controls, and history."
      title="No Disaster Selected"
    />
  );

  const incidentDetailPanel = incidentLoading ? (
    <InspectorEmptyState
      description="Fetching responder allocations and status transitions."
      loading
      loadingLabel="Loading incident progress"
      title="Loading Incident"
    />
  ) : selectedIncident ? (
    <DetailInspector
      eyebrow={`Incident Inspector | #${selectedIncident.incidentId}`}
      onClose={() => setSelectedIncident(null)}
      statusLabel={selectedIncident.currentStatus}
      statusTone={getStatusBadgeTone(selectedIncident.currentStatus)}
      subtitle={`${selectedIncident.disasterType} | Severity: ${selectedIncident.severityLevel}`}
      title={selectedIncident.name}
    >
      {selectedIncident.description ? (
        <Text className="mt-1 text-sm leading-5 text-slate-700">
          {selectedIncident.description}
        </Text>
      ) : null}

      <Text className="mb-1.5 mt-3.5 text-xs font-extrabold uppercase tracking-wide text-cobalt">
        Assigned Response Teams
      </Text>
      {selectedIncident.allocations.length === 0 ? (
        <Text className="text-sm text-slate-500">No response teams allocated yet.</Text>
      ) : (
        selectedIncident.allocations.map((alloc) => (
          <View
            className="mt-2 rounded-lg border border-slate-300 bg-white p-3"
            key={alloc.teamAllocationId}
          >
            <View className="flex-row flex-wrap items-start justify-between gap-2">
              <Text className="text-sm font-bold text-slate-800">
                {alloc.responderName ?? `Responder #${alloc.allocatedToUserId ?? ''}`}
              </Text>
              <StatusBadge
                label={alloc.currentTeamStatus}
                tone={getStatusBadgeTone(alloc.currentTeamStatus)}
              />
            </View>
            <Text className="mt-1 text-xs text-slate-500">
              Allocation: {alloc.allocationStatus} | Assigned: {formatTimestamp(alloc.addedAt)}
            </Text>
          </View>
        ))
      )}

      <StatusTimeline entries={selectedIncident.history} heading="Incident Status History" />
      <TeamNotesTimeline entries={selectedIncident.teamHistory} />
    </DetailInspector>
  ) : (
    <InspectorEmptyState
      description="Select any incident on the left to view assigned response teams, field notes, and status history."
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
              <Text className="text-xl font-extrabold text-cobalt">Disaster Status Oversight</Text>
              <Text className="mt-1 text-xs text-slate-500">
                Administrator console for BR-10 derived disaster monitoring, closures, and status
                catalog management
              </Text>
            </View>
            <LiveStatusBadge state={liveState} />
          </View>

          <View className="mt-4 flex-row flex-wrap gap-3">
            <View className="min-w-[150px] flex-1 rounded-xl border border-slate-200 border-t-4 border-t-cobalt bg-slate-50 px-3.5 py-3">
              <Text className="text-2xl font-extrabold text-cobalt">{disasters.length}</Text>
              <Text className="mt-0.5 text-xs font-semibold text-slate-500">Disasters</Text>
            </View>
            <View className="min-w-[150px] flex-1 rounded-xl border border-slate-200 border-t-4 border-t-alertOrange bg-slate-50 px-3.5 py-3">
              <Text className="text-2xl font-extrabold text-cobalt">{totalLinked}</Text>
              <Text className="mt-0.5 text-xs font-semibold text-slate-500">Linked Incidents</Text>
            </View>
            <View className="min-w-[150px] flex-1 rounded-xl border border-slate-200 border-t-4 border-t-sky-600 bg-slate-50 px-3.5 py-3">
              <Text className="text-2xl font-extrabold text-cobalt">{closureReady}</Text>
              <Text className="mt-0.5 text-xs font-semibold text-slate-500">
                Eligible for Closure
              </Text>
            </View>
            <View className="min-w-[150px] flex-1 rounded-xl border border-slate-200 border-t-4 border-t-cobalt bg-slate-50 px-3.5 py-3">
              <Text className="text-2xl font-extrabold text-cobalt">
                {statusTypes.filter((s) => s.isActive).length}
              </Text>
              <Text className="mt-0.5 text-xs font-semibold text-slate-500">Active Statuses</Text>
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
              { id: 'disasters', label: 'Disasters' },
              { id: 'incidents', label: 'All Incidents' },
              { id: 'catalog', label: 'Status Catalog' },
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

        {activeTab === 'disasters' ? (
          <SplitWorkspace
            detail={disasterDetailPanel}
            hasActiveDetail={Boolean(detailLoading || selectedDisaster)}
            master={
              <>
                <FilterBar
                  onChangeSearch={setSearchQuery}
                  onChangeSeverity={setSeverityFilter}
                  placeholder="Search disasters by name, type, or status..."
                  searchQuery={searchQuery}
                  severityFilter={severityFilter}
                />
                {disastersLoading ? (
                  <View className="items-center gap-2 py-7">
                    <ActivityIndicator accessibilityLabel="Loading disaster statuses" />
                    <Text className="text-sm text-slate-500">Loading disaster statuses...</Text>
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
                      No disasters recorded yet.
                    </Text>
                    <Text className="text-sm text-slate-500">
                      Disaster cards will appear here once records are created and verified.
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
                  placeholder="Search incidents by name, type, or status..."
                  searchQuery={searchQuery}
                  severityFilter={severityFilter}
                />
                {incidentsLoading ? (
                  <View className="items-center gap-2 py-7">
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
                    <Text className="mb-1 text-base font-bold text-cobalt">
                      No incidents found.
                    </Text>
                    <Text className="text-sm text-slate-500">
                      Adjust filters or check back once reports arrive.
                    </Text>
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

        {activeTab === 'catalog' ? (
          <View className={isWide ? 'w-full flex-row items-start gap-5' : 'w-full gap-3.5'}>
            <View className={isWide ? 'w-[36%] min-w-0 gap-3' : 'gap-3'}>
              <View className="gap-2.5 rounded-xl border border-sky-300 border-l-4 border-l-alertOrange bg-white p-4">
                <Text className="text-xs font-extrabold text-cobalt">
                  Add Predefined Status (FR-SM-01)
                </Text>
                <Text className="text-sm text-slate-500">
                  Create operational statuses scoped to Administrators, Authorities, or Response
                  Teams.
                </Text>
                <TextInput
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800"
                  onChangeText={setNewStatusName}
                  placeholder="Status name (e.g. Contained)"
                  placeholderTextColor="#94A3B8"
                  value={newStatusName}
                />
                <View className="flex-row flex-wrap gap-2">
                  {(['Administrator', 'Authorities', 'Team'] as const).map((scope) => {
                    const active = newStatusScope === scope;
                    return (
                      <Pressable
                        accessibilityRole="button"
                        className={`rounded-full border px-3 py-1.5 ${
                          active ? 'border-cobalt bg-cobalt' : 'border-slate-300 bg-white'
                        }`}
                        key={scope}
                        onPress={() => setNewStatusScope(scope)}
                      >
                        <Text
                          className={`text-xs font-semibold ${
                            active ? 'text-white' : 'text-slate-700'
                          }`}
                        >
                          Scope: {scope}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
                <Pressable
                  accessibilityRole="button"
                  className="mt-1 self-start rounded-lg bg-alertOrange px-3.5 py-2"
                  disabled={saving}
                  onPress={() => void addStatusType()}
                >
                  <Text className="text-xs font-bold text-white">Add Status</Text>
                </Pressable>
              </View>
            </View>

            <View className={isWide ? 'min-w-0 flex-1 gap-3' : 'gap-3'}>
              <View className="gap-2.5 rounded-xl border border-slate-200 bg-white p-3.5">
                <Text className="text-xs font-extrabold text-cobalt">Filter by Scope</Text>
                <View className="flex-row flex-wrap gap-2">
                  {SCOPE_OPTIONS.map((scope) => {
                    const active = scopeFilter === scope;
                    return (
                      <Pressable
                        accessibilityRole="button"
                        className={`rounded-full border px-3 py-1.5 ${
                          active ? 'border-cobalt bg-cobalt' : 'border-slate-300 bg-white'
                        }`}
                        key={scope}
                        onPress={() => setScopeFilter(scope)}
                      >
                        <Text
                          className={`text-xs font-semibold ${
                            active ? 'text-white' : 'text-slate-700'
                          }`}
                        >
                          {scope}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              {catalogLoading ? (
                <View className="items-center py-7">
                  <ActivityIndicator accessibilityLabel="Loading status catalog" />
                </View>
              ) : catalogError ? (
                <View className="rounded-xl border border-red-300 bg-red-50 p-3.5">
                  <Text accessibilityRole="alert" className="text-sm font-semibold text-red-700">
                    {catalogError}
                  </Text>
                </View>
              ) : visibleCatalog.length === 0 ? (
                <View className="rounded-xl border border-slate-200 bg-white p-5">
                  <Text className="mb-1 text-base font-bold text-cobalt">
                    No predefined status types configured.
                  </Text>
                  <Text className="text-sm text-slate-500">
                    Add status definitions to populate this scope.
                  </Text>
                </View>
              ) : (
                <View className={isWide ? 'flex-row flex-wrap gap-3' : 'gap-3'}>
                  {visibleCatalog.map((statusType) => (
                    <View
                      className={`rounded-lg border border-slate-300 bg-white p-3 ${
                        isWide ? 'min-w-[260px] basis-[48%] grow' : ''
                      }`}
                      key={statusType.id}
                    >
                      <View className="flex-row flex-wrap items-start justify-between gap-2">
                        <View className="shrink">
                          <Text className="text-sm font-bold text-slate-800">
                            {statusType.name}
                          </Text>
                          <Text className="mt-1 text-xs text-slate-500">
                            Status ID #{statusType.id} |{' '}
                            {statusType.isActive ? 'Active' : 'Inactive'}
                          </Text>
                        </View>
                        <View className="flex-row flex-wrap items-center gap-1.5">
                          <StatusBadge label={statusType.scope} tone="info" />
                          <Pressable
                            accessibilityRole="button"
                            className="rounded-md border border-slate-300 bg-slate-50 px-2 py-1"
                            onPress={() => void toggleStatusType(statusType)}
                          >
                            <Text className="text-[11px] font-bold text-slate-700">
                              {statusType.isActive ? 'Deactivate' : 'Activate'}
                            </Text>
                          </Pressable>
                        </View>
                      </View>
                    </View>
                  ))}
                </View>
              )}
            </View>
          </View>
        ) : null}
      </View>
    </ScrollView>
  );
}
