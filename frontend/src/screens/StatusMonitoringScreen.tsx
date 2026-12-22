import axios from 'axios';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { RoleSelectorBar } from '../components/RoleSelectorBar';
import { StatusBadge } from '../components/StatusBadge';
import {
  computeSampleDerivedStatus,
  createInitialSampleState,
  extractSampleIncidentList,
  extractSampleResponderAssignments,
  ROLE_PRESETS,
  type SampleStatusState,
} from '../constants/sampleStatusData';
import {
  createStatusType,
  getAuthorityAllocations,
  getDisasterStatusById,
  getDisasterStatuses,
  getIncidentProgress,
  getIncidents,
  getResponderAssignments,
  getStatusTypes,
  updateAllocationStatus,
  updateDisasterStatus,
  updateIncidentStatus,
  updateStatusTypeState,
  updateTeamAllocationStatus,
} from '../services/api';
import type {
  ActorSession,
  AllocationStatusValue,
  AuthorityAllocationItem,
  Coordinates,
  DisasterStatusDetail,
  DisasterStatusOverview,
  IncidentListItem,
  IncidentProgressDetail,
  ResponderAssignmentItem,
  StatusScope,
  StatusTypeItem,
} from '../types/status';

type MonitorTab = 'disasters' | 'incidents' | 'allocations' | 'responder' | 'catalog';
type ScopeFilter = 'All' | StatusScope;
type SeverityFilter = 'All' | 'High' | 'Medium' | 'Low';

const SCOPE_OPTIONS: ReadonlyArray<ScopeFilter> = ['All', 'Administrator', 'Authorities', 'Team'];
const SEVERITY_OPTIONS: ReadonlyArray<SeverityFilter> = ['All', 'High', 'Medium', 'Low'];
const ALLOCATION_STATUS_OPTIONS: ReadonlyArray<AllocationStatusValue> = [
  'Assigned',
  'Accepted',
  'Active',
  'Released',
  'Cancelled',
];

function getErrorMessage(error: unknown, fallback: string): string {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data as { error?: unknown } | undefined;
    if (typeof data?.error === 'string' && data.error.trim().length > 0) {
      return data.error;
    }
  }
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message;
  }
  return fallback;
}

function formatTimestamp(isoString: string): string {
  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) {
    return isoString;
  }
  return parsed.toLocaleString();
}

function formatCoordinates(location: Coordinates | null): string {
  if (!location) {
    return 'Not recorded';
  }
  return `${location.latitude.toFixed(4)}, ${location.longitude.toFixed(4)}`;
}

function getAllowedTabsForRole(role: ActorSession['role']): ReadonlyArray<{ id: MonitorTab; label: string }> {
  switch (role) {
    case 'Civilian':
      return [
        { id: 'disasters', label: 'Disasters' },
        { id: 'incidents', label: 'Incident Progress' },
      ];
    case 'Emergency_Team':
      return [
        { id: 'responder', label: 'My Assignments' },
        { id: 'incidents', label: 'Incidents' },
        { id: 'disasters', label: 'Disasters' },
      ];
    case 'Government_Officer':
      return [
        { id: 'allocations', label: 'Allocations' },
        { id: 'disasters', label: 'Disasters' },
        { id: 'incidents', label: 'Incidents' },
        { id: 'catalog', label: 'Catalog' },
      ];
    case 'Administrator':
      return [
        { id: 'disasters', label: 'Disasters' },
        { id: 'incidents', label: 'Incidents' },
        { id: 'allocations', label: 'Allocations' },
        { id: 'responder', label: 'Responder View' },
        { id: 'catalog', label: 'Status Catalog' },
      ];
  }
}

export function StatusMonitoringScreen(): React.JSX.Element {
  const [activeActor, setActiveActor] = useState<ActorSession>(ROLE_PRESETS[0]);
  const [activeTab, setActiveTab] = useState<MonitorTab>('disasters');
  const [previewMode, setPreviewMode] = useState(false);
  const [sampleState, setSampleState] = useState<SampleStatusState>(() => createInitialSampleState());
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error'; message: string } | null>(
    null,
  );

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [severityFilter, setSeverityFilter] = useState<SeverityFilter>('All');

  // Disasters state
  const [disasters, setDisasters] = useState<DisasterStatusOverview[]>([]);
  const [disastersLoading, setDisastersLoading] = useState(true);
  const [disastersError, setDisastersError] = useState<string | null>(null);
  const [selectedDisaster, setSelectedDisaster] = useState<DisasterStatusDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [selectedDisasterStatusId, setSelectedDisasterStatusId] = useState<number | null>(null);

  // Incidents state
  const [incidents, setIncidents] = useState<IncidentListItem[]>([]);
  const [incidentsLoading, setIncidentsLoading] = useState(false);
  const [incidentsError, setIncidentsError] = useState<string | null>(null);
  const [selectedIncident, setSelectedIncident] = useState<IncidentProgressDetail | null>(null);
  const [incidentDetailLoading, setIncidentDetailLoading] = useState(false);

  // Responder assignments state
  const [responderUserIdInput, setResponderUserIdInput] = useState('42');
  const [assignments, setAssignments] = useState<ResponderAssignmentItem[]>([]);
  const [assignmentsLoading, setAssignmentsLoading] = useState(false);
  const [assignmentsError, setAssignmentsError] = useState<string | null>(null);
  const [responderUpdateNotes, setResponderUpdateNotes] = useState('');
  const [selectedIncidentUpdateStatusId, setSelectedIncidentUpdateStatusId] = useState<number | null>(
    null,
  );

  // Officer allocations state
  const [allocations, setAllocations] = useState<AuthorityAllocationItem[]>([]);
  const [allocationsLoading, setAllocationsLoading] = useState(false);
  const [allocationsError, setAllocationsError] = useState<string | null>(null);
  const [dispatchNotes, setDispatchNotes] = useState('');

  // Status catalog state
  const [scopeFilter, setScopeFilter] = useState<ScopeFilter>('All');
  const [statusTypes, setStatusTypes] = useState<StatusTypeItem[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [newStatusName, setNewStatusName] = useState('');
  const [newStatusScope, setNewStatusScope] = useState<StatusScope>('Team');
  const [submittingAction, setSubmittingAction] = useState(false);

  const visibleTabs = useMemo(() => getAllowedTabsForRole(activeActor.role), [activeActor.role]);

  const handleSelectRole = (actor: ActorSession): void => {
    setActiveActor(actor);
    setFeedback(null);
    const allowed = getAllowedTabsForRole(actor.role);
    setActiveTab(allowed[0].id);
    if (actor.role === 'Emergency_Team') {
      setResponderUserIdInput(String(actor.userId));
    }
  };

  const loadDisasters = useCallback(
    async (usePreview: boolean, currentSample: SampleStatusState): Promise<void> => {
      setDisastersLoading(true);
      setDisastersError(null);

      if (usePreview) {
        const list = Object.values(currentSample.disasters).filter((item) => {
          const matchesSearch =
            searchQuery.trim().length === 0 ||
            `${item.disasterName} ${item.disasterType} ${item.displayStatus}`
              .toLowerCase()
              .includes(searchQuery.trim().toLowerCase());
          const matchesSeverity =
            severityFilter === 'All' || item.severityLevel === severityFilter;
          return matchesSearch && matchesSeverity;
        });
        setDisasters(list);
        setDisastersLoading(false);
        return;
      }

      try {
        const response = await getDisasterStatuses({
          search: searchQuery.trim() || undefined,
          severity: severityFilter === 'All' ? undefined : severityFilter,
        });
        setDisasters(response.items);
      } catch (error) {
        setDisasters([]);
        setDisastersError(getErrorMessage(error, 'Unable to load disaster statuses.'));
      } finally {
        setDisastersLoading(false);
      }
    },
    [searchQuery, severityFilter],
  );

  const loadIncidents = useCallback(
    async (usePreview: boolean, currentSample: SampleStatusState): Promise<void> => {
      setIncidentsLoading(true);
      setIncidentsError(null);

      if (usePreview) {
        const list = extractSampleIncidentList(currentSample).filter((item) => {
          const matchesSearch =
            searchQuery.trim().length === 0 ||
            `${item.name} ${item.disasterType} ${item.currentStatus}`
              .toLowerCase()
              .includes(searchQuery.trim().toLowerCase());
          const matchesSeverity =
            severityFilter === 'All' || item.severityLevel === severityFilter;
          return matchesSearch && matchesSeverity;
        });
        setIncidents(list);
        setIncidentsLoading(false);
        return;
      }

      try {
        const response = await getIncidents({
          search: searchQuery.trim() || undefined,
          severity: severityFilter === 'All' ? undefined : severityFilter,
        });
        setIncidents(response.items);
      } catch (error) {
        setIncidents([]);
        setIncidentsError(getErrorMessage(error, 'Unable to load incidents.'));
      } finally {
        setIncidentsLoading(false);
      }
    },
    [searchQuery, severityFilter],
  );

  const loadStatusCatalog = useCallback(
    async (usePreview: boolean, currentSample: SampleStatusState): Promise<void> => {
      setCatalogLoading(true);
      setCatalogError(null);

      if (usePreview) {
        setStatusTypes(currentSample.statusTypes);
        setCatalogLoading(false);
        return;
      }

      try {
        const response = await getStatusTypes(undefined, activeActor.role === 'Administrator');
        setStatusTypes(response.items);
      } catch (error) {
        setStatusTypes([]);
        setCatalogError(getErrorMessage(error, 'Unable to load status catalog.'));
      } finally {
        setCatalogLoading(false);
      }
    },
    [activeActor.role],
  );

  const loadResponderQueue = useCallback(
    async (
      targetUserId: number,
      usePreview: boolean,
      currentSample: SampleStatusState,
    ): Promise<void> => {
      setAssignmentsLoading(true);
      setAssignmentsError(null);

      if (usePreview) {
        setAssignments(extractSampleResponderAssignments(currentSample, targetUserId));
        setAssignmentsLoading(false);
        return;
      }

      try {
        const response = await getResponderAssignments(targetUserId, activeActor);
        setAssignments(response.items);
      } catch (error) {
        setAssignments([]);
        setAssignmentsError(getErrorMessage(error, 'Unable to load responder assignments.'));
      } finally {
        setAssignmentsLoading(false);
      }
    },
    [activeActor],
  );

  const loadAllocations = useCallback(
    async (usePreview: boolean, currentSample: SampleStatusState): Promise<void> => {
      setAllocationsLoading(true);
      setAllocationsError(null);

      if (usePreview) {
        setAllocations(currentSample.allocations);
        setAllocationsLoading(false);
        return;
      }

      try {
        const response = await getAuthorityAllocations(activeActor);
        setAllocations(response.items);
      } catch (error) {
        setAllocations([]);
        setAllocationsError(getErrorMessage(error, 'Unable to load authority allocations.'));
      } finally {
        setAllocationsLoading(false);
      }
    },
    [activeActor],
  );

  useEffect(() => {
    void loadDisasters(previewMode, sampleState);
  }, [loadDisasters, previewMode, sampleState]);

  useEffect(() => {
    void loadStatusCatalog(previewMode, sampleState);
  }, [loadStatusCatalog, previewMode, sampleState]);

  useEffect(() => {
    if (activeTab === 'incidents') {
      void loadIncidents(previewMode, sampleState);
    } else if (activeTab === 'allocations') {
      void loadAllocations(previewMode, sampleState);
    } else if (activeTab === 'responder') {
      const targetId =
        activeActor.role === 'Emergency_Team'
          ? activeActor.userId
          : Number(responderUserIdInput) || 42;
      void loadResponderQueue(targetId, previewMode, sampleState);
    }
  }, [
    activeTab,
    activeActor,
    previewMode,
    sampleState,
    responderUserIdInput,
    loadIncidents,
    loadAllocations,
    loadResponderQueue,
  ]);

  const handleSelectDisaster = async (
    disasterId: number,
    preserveFeedback = false,
  ): Promise<void> => {
    setDetailLoading(true);
    if (!preserveFeedback) {
      setFeedback(null);
    }

    if (previewMode) {
      const detail = sampleState.disasters[disasterId] ?? null;
      setSelectedDisaster(detail);
      setSelectedDisasterStatusId(detail?.directStatusId ?? null);
      setDetailLoading(false);
      return;
    }

    try {
      const detail = await getDisasterStatusById(disasterId);
      setSelectedDisaster(detail);
      setSelectedDisasterStatusId(detail.directStatusId);
    } catch (error) {
      setFeedback({
        kind: 'error',
        message: getErrorMessage(error, `Unable to load disaster #${disasterId}.`),
      });
    } finally {
      setDetailLoading(false);
    }
  };

  const handleSelectIncident = async (incidentId: number): Promise<void> => {
    setIncidentDetailLoading(true);
    setFeedback(null);

    if (previewMode) {
      const detail = sampleState.incidents[incidentId] ?? null;
      setSelectedIncident(detail);
      setIncidentDetailLoading(false);
      return;
    }

    try {
      const detail = await getIncidentProgress(incidentId, activeActor);
      setSelectedIncident(detail);
    } catch (error) {
      setFeedback({
        kind: 'error',
        message: getErrorMessage(error, `Unable to load incident #${incidentId}.`),
      });
    } finally {
      setIncidentDetailLoading(false);
    }
  };

  const handleOpenIncidentFromDisaster = (incidentId: number): void => {
    setActiveTab('incidents');
    void handleSelectIncident(incidentId);
  };

  const handleUpdateDisasterDirectStatus = async (): Promise<void> => {
    if (!selectedDisaster || selectedDisasterStatusId === null) {
      setFeedback({ kind: 'error', message: 'Choose a status before updating.' });
      return;
    }

    setSubmittingAction(true);
    setFeedback(null);

    if (previewMode) {
      const target = sampleState.statusTypes.find((s) => s.id === selectedDisasterStatusId);
      if (!target) {
        setSubmittingAction(false);
        return;
      }

      if (selectedDisaster.linkedIncidentCount > 0 && !selectedDisaster.eligibleForClosure) {
        setFeedback({
          kind: 'error',
          message:
            'Blocked by BR-10: disaster status is derived from active associated incidents until all incidents are closed.',
        });
        setSubmittingAction(false);
        return;
      }

      const now = new Date().toISOString();
      const updatedDetail: DisasterStatusDetail = {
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
            effectedAt: now,
            changedByUserId: activeActor.userId,
            changedByName: activeActor.displayName,
          },
        ],
      };

      const nextSample: SampleStatusState = {
        ...sampleState,
        disasters: {
          ...sampleState.disasters,
          [selectedDisaster.disasterId]: updatedDetail,
        },
      };
      setSampleState(nextSample);
      setSelectedDisaster(updatedDetail);
      setFeedback({
        kind: 'success',
        message: `Disaster #${selectedDisaster.disasterId} updated to ${target.name}.`,
      });
      setSubmittingAction(false);
      return;
    }

    try {
      const result = await updateDisasterStatus(
        selectedDisaster.disasterId,
        selectedDisasterStatusId,
        activeActor,
      );
      setFeedback({
        kind: 'success',
        message: `Disaster #${result.entityId} updated: ${result.previousStatus ?? 'None'} -> ${result.newStatus}`,
      });
      await loadDisasters(false, sampleState);
      await handleSelectDisaster(selectedDisaster.disasterId, true);
    } catch (error) {
      setFeedback({
        kind: 'error',
        message: getErrorMessage(error, 'Failed to update disaster status.'),
      });
    } finally {
      setSubmittingAction(false);
    }
  };

  const handleResponderUpdateIncident = async (incidentId: number): Promise<void> => {
    if (selectedIncidentUpdateStatusId === null) {
      setFeedback({ kind: 'error', message: 'Select a new operational status first.' });
      return;
    }

    setSubmittingAction(true);
    setFeedback(null);

    if (previewMode) {
      const target = sampleState.statusTypes.find((s) => s.id === selectedIncidentUpdateStatusId);
      const currentIncident = sampleState.incidents[incidentId];
      if (!target || !currentIncident) {
        setSubmittingAction(false);
        return;
      }

      const now = new Date().toISOString();
      const updatedIncident: IncidentProgressDetail = {
        ...currentIncident,
        currentStatusId: target.id,
        currentStatus: target.name,
        allocations: currentIncident.allocations.map((alloc) =>
          alloc.allocatedToUserId === activeActor.userId || activeActor.role === 'Administrator'
            ? { ...alloc, currentTeamStatusId: target.id, currentTeamStatus: target.name }
            : alloc,
        ),
        history: [
          ...currentIncident.history,
          {
            historyId: Date.now(),
            statusName: target.name,
            statusScope: target.scope,
            previousStatus: currentIncident.currentStatus,
            effectedAt: now,
            changedByUserId: activeActor.userId,
            changedByName: activeActor.displayName,
          },
        ],
        teamHistory: [
          ...currentIncident.teamHistory,
          {
            historyId: Date.now() + 1,
            teamAllocationId: currentIncident.allocations[0]?.teamAllocationId ?? 5,
            statusName: target.name,
            previousStatus: currentIncident.allocations[0]?.currentTeamStatus ?? null,
            changedByUserId: activeActor.userId,
            changedByName: activeActor.displayName,
            changedAt: now,
            notes: responderUpdateNotes.trim() || null,
          },
        ],
      };

      const nextDisasters = { ...sampleState.disasters };
      let derivedNote = '';
      if (currentIncident.linkedDisaster) {
        const parent = nextDisasters[currentIncident.linkedDisaster.disasterId];
        if (parent) {
          const updatedChildren = parent.incidents.map((child) =>
            child.incidentId === incidentId ? { ...child, status: target.name } : child,
          );
          const derived = computeSampleDerivedStatus(
            parent.directStatus,
            updatedChildren.map((c) => c.status),
          );
          nextDisasters[parent.disasterId] = {
            ...parent,
            incidents: updatedChildren,
            displayStatus: derived.displayStatus,
            statusSource: derived.statusSource,
            eligibleForClosure: derived.eligibleForClosure,
          };
          derivedNote = ` | Disaster #${parent.disasterId} recalculated to "${derived.displayStatus}"`;
        }
      }

      const nextAllocations = sampleState.allocations.map((alloc) =>
        alloc.incidentId === incidentId
          ? {
              ...alloc,
              incidentStatus: target.name,
              teams: alloc.teams.map((t) => ({
                ...t,
                currentTeamStatusId: target.id,
                currentTeamStatus: target.name,
              })),
            }
          : alloc,
      );

      setSampleState({
        ...sampleState,
        disasters: nextDisasters,
        incidents: { ...sampleState.incidents, [incidentId]: updatedIncident },
        allocations: nextAllocations,
      });
      setResponderUpdateNotes('');
      setFeedback({
        kind: 'success',
        message: `Incident #${incidentId}: ${currentIncident.currentStatus} -> ${target.name}${derivedNote}`,
      });
      setSubmittingAction(false);
      return;
    }

    try {
      const result = await updateIncidentStatus(
        incidentId,
        {
          statusId: selectedIncidentUpdateStatusId,
          notes: responderUpdateNotes.trim() || undefined,
        },
        activeActor,
      );
      const derivedMessage = result.derivedDisasterStatus
        ? ` | Parent disaster #${result.derivedDisasterStatus.disasterId} is now "${result.derivedDisasterStatus.displayStatus}"`
        : '';
      setFeedback({
        kind: 'success',
        message: `Incident #${incidentId}: ${result.previousStatus ?? 'None'} -> ${result.newStatus}${derivedMessage}`,
      });
      setResponderUpdateNotes('');
      const targetId =
        activeActor.role === 'Emergency_Team'
          ? activeActor.userId
          : Number(responderUserIdInput) || 42;
      await loadResponderQueue(targetId, false, sampleState);
      await loadDisasters(false, sampleState);
    } catch (error) {
      setFeedback({
        kind: 'error',
        message: getErrorMessage(error, 'Failed to update operational status.'),
      });
    } finally {
      setSubmittingAction(false);
    }
  };

  const handleUpdateAllocation = async (
    allocationId: number,
    nextStatus: AllocationStatusValue,
  ): Promise<void> => {
    setSubmittingAction(true);
    setFeedback(null);

    if (previewMode) {
      const nextAllocations = sampleState.allocations.map((alloc) =>
        alloc.allocationId === allocationId ? { ...alloc, allocationStatus: nextStatus } : alloc,
      );
      const nextIncidents = { ...sampleState.incidents };
      for (const key of Object.keys(nextIncidents)) {
        const incId = Number(key);
        const inc = nextIncidents[incId];
        nextIncidents[incId] = {
          ...inc,
          allocations: inc.allocations.map((a) =>
            a.allocationId === allocationId ? { ...a, allocationStatus: nextStatus } : a,
          ),
        };
      }
      setSampleState({
        ...sampleState,
        allocations: nextAllocations,
        incidents: nextIncidents,
      });
      setFeedback({
        kind: 'success',
        message: `Allocation #${allocationId} status updated to ${nextStatus}.`,
      });
      setSubmittingAction(false);
      return;
    }

    try {
      const result = await updateAllocationStatus(allocationId, nextStatus, activeActor);
      setFeedback({
        kind: 'success',
        message: `Allocation #${result.entityId}: ${result.previousStatus ?? 'None'} -> ${result.newStatus}`,
      });
      await loadAllocations(false, sampleState);
    } catch (error) {
      setFeedback({
        kind: 'error',
        message: getErrorMessage(error, 'Failed to update allocation status.'),
      });
    } finally {
      setSubmittingAction(false);
    }
  };

  const handleOfficerUpdateTeamStatus = async (
    teamAllocationId: number,
    statusId: number,
  ): Promise<void> => {
    setSubmittingAction(true);
    setFeedback(null);

    if (previewMode) {
      const target = sampleState.statusTypes.find((s) => s.id === statusId);
      if (!target) {
        setSubmittingAction(false);
        return;
      }
      const nextAllocations = sampleState.allocations.map((alloc) => ({
        ...alloc,
        teams: alloc.teams.map((t) =>
          t.teamAllocationId === teamAllocationId
            ? { ...t, currentTeamStatusId: target.id, currentTeamStatus: target.name }
            : t,
        ),
      }));
      setSampleState({ ...sampleState, allocations: nextAllocations });
      setDispatchNotes('');
      setFeedback({
        kind: 'success',
        message: `Team deployment #${teamAllocationId} set to ${target.name}.`,
      });
      setSubmittingAction(false);
      return;
    }

    try {
      const result = await updateTeamAllocationStatus(
        teamAllocationId,
        { statusId, notes: dispatchNotes.trim() || undefined },
        activeActor,
      );
      setFeedback({
        kind: 'success',
        message: `Team deployment #${result.entityId}: ${result.previousStatus ?? 'None'} -> ${result.newStatus}`,
      });
      setDispatchNotes('');
      await loadAllocations(false, sampleState);
    } catch (error) {
      setFeedback({
        kind: 'error',
        message: getErrorMessage(error, 'Failed to update team dispatch status.'),
      });
    } finally {
      setSubmittingAction(false);
    }
  };

  const handleCreateStatusType = async (): Promise<void> => {
    const trimmed = newStatusName.trim();
    if (trimmed.length < 2) {
      setFeedback({ kind: 'error', message: 'Status name must be at least 2 characters.' });
      return;
    }

    setSubmittingAction(true);
    setFeedback(null);

    if (previewMode) {
      const duplicate = sampleState.statusTypes.some(
        (item) =>
          item.scope === newStatusScope && item.name.toLowerCase() === trimmed.toLowerCase(),
      );
      if (duplicate) {
        setFeedback({
          kind: 'error',
          message: `Status "${trimmed}" already exists under ${newStatusScope}.`,
        });
        setSubmittingAction(false);
        return;
      }
      const nextId =
        sampleState.statusTypes.reduce((max, item) => Math.max(max, item.id), 0) + 1;
      const created: StatusTypeItem = {
        id: nextId,
        name: trimmed,
        scope: newStatusScope,
        isActive: true,
      };
      setSampleState({
        ...sampleState,
        statusTypes: [...sampleState.statusTypes, created],
      });
      setNewStatusName('');
      setFeedback({ kind: 'success', message: `Added status "${trimmed}" (${newStatusScope}).` });
      setSubmittingAction(false);
      return;
    }

    try {
      const created = await createStatusType(
        { name: trimmed, scope: newStatusScope, isActive: true },
        activeActor,
      );
      setNewStatusName('');
      setFeedback({ kind: 'success', message: `Created status "${created.name}".` });
      await loadStatusCatalog(false, sampleState);
    } catch (error) {
      setFeedback({
        kind: 'error',
        message: getErrorMessage(error, 'Failed to create status type.'),
      });
    } finally {
      setSubmittingAction(false);
    }
  };

  const handleToggleStatusType = async (item: StatusTypeItem): Promise<void> => {
    setSubmittingAction(true);
    setFeedback(null);

    if (previewMode) {
      setSampleState({
        ...sampleState,
        statusTypes: sampleState.statusTypes.map((st) =>
          st.id === item.id ? { ...st, isActive: !st.isActive } : st,
        ),
      });
      setFeedback({
        kind: 'success',
        message: `${item.name} is now ${!item.isActive ? 'Active' : 'Inactive'}.`,
      });
      setSubmittingAction(false);
      return;
    }

    try {
      const updated = await updateStatusTypeState(item.id, !item.isActive, activeActor);
      setFeedback({
        kind: 'success',
        message: `${updated.name} is now ${updated.isActive ? 'Active' : 'Inactive'}.`,
      });
      await loadStatusCatalog(false, sampleState);
    } catch (error) {
      setFeedback({
        kind: 'error',
        message: getErrorMessage(error, 'Failed to toggle status state.'),
      });
    } finally {
      setSubmittingAction(false);
    }
  };

  const adminStatuses = useMemo(
    () => statusTypes.filter((st) => st.isActive && st.scope === 'Administrator'),
    [statusTypes],
  );
  const teamStatuses = useMemo(
    () => statusTypes.filter((st) => st.isActive && st.scope === 'Team'),
    [statusTypes],
  );
  const dispatchStatuses = useMemo(
    () =>
      statusTypes.filter(
        (st) => st.isActive && (st.scope === 'Authorities' || st.scope === 'Team'),
      ),
    [statusTypes],
  );
  const visibleCatalogStatuses = useMemo(
    () =>
      scopeFilter === 'All'
        ? statusTypes
        : statusTypes.filter((st) => st.scope === scopeFilter),
    [statusTypes, scopeFilter],
  );

  const totalLinkedIncidents = disasters.reduce((sum, item) => sum + item.linkedIncidentCount, 0);
  const closureReadyCount = disasters.filter((item) => item.eligibleForClosure).length;

  return (
    <ScrollView contentContainerStyle={styles.scrollContent} style={styles.screen}>
      <View style={styles.pageContainer}>
        <View style={styles.headerCard}>
          <View style={styles.headerRow}>
            <View style={styles.headerTitleBlock}>
              <Text style={styles.title}>Disaster Status Monitoring</Text>
              <Text style={styles.subtitle}>
                Module 04 operational status tracking, role workflows, and BR-10 derived overview
              </Text>
            </View>
            <View style={styles.headerActions}>
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  const next = !previewMode;
                  setPreviewMode(next);
                  setSelectedDisaster(null);
                  setSelectedIncident(null);
                  setFeedback(null);
                }}
                style={[styles.secondaryButton, previewMode && styles.previewButtonActive]}
              >
                <Text
                  style={[
                    styles.secondaryButtonText,
                    previewMode && styles.previewButtonTextActive,
                  ]}
                >
                  {previewMode ? 'Back to Live API' : 'Preview Sample Data'}
                </Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  setFeedback(null);
                  void loadDisasters(previewMode, sampleState);
                }}
                style={styles.primaryButton}
              >
                <Text style={styles.primaryButtonText}>Refresh</Text>
              </Pressable>
            </View>
          </View>

          {previewMode ? (
            <View style={styles.previewBanner}>
              <Text style={styles.previewBannerText}>
                Interactive Preview Mode: test status updates, derived disaster recalculation, and
                role permissions safely in memory without writing to the shared database.
              </Text>
            </View>
          ) : null}

          <View style={styles.metricsRow}>
            <View style={styles.metricBox}>
              <Text style={styles.metricValue}>{disasters.length}</Text>
              <Text style={styles.metricLabel}>Disasters</Text>
            </View>
            <View style={styles.metricBox}>
              <Text style={styles.metricValue}>{totalLinkedIncidents}</Text>
              <Text style={styles.metricLabel}>Linked Incidents</Text>
            </View>
            <View style={styles.metricBox}>
              <Text style={styles.metricValue}>{closureReadyCount}</Text>
              <Text style={styles.metricLabel}>Eligible for Closure</Text>
            </View>
            <View style={styles.metricBox}>
              <Text style={styles.metricValue}>{statusTypes.filter((s) => s.isActive).length}</Text>
              <Text style={styles.metricLabel}>Active Statuses</Text>
            </View>
          </View>
        </View>

        <RoleSelectorBar activeActor={activeActor} onSelectActor={handleSelectRole} />

        {feedback ? (
          <View
            style={[
              styles.feedbackBanner,
              feedback.kind === 'success' ? styles.feedbackSuccess : styles.feedbackError,
            ]}
          >
            <Text
              accessibilityRole="alert"
              style={
                feedback.kind === 'success' ? styles.feedbackSuccessText : styles.feedbackErrorText
              }
            >
              {feedback.message}
            </Text>
          </View>
        ) : null}

        <View style={styles.tabBar}>
          {visibleTabs.map((tab) => {
            const selected = activeTab === tab.id;
            return (
              <Pressable
                accessibilityRole="tab"
                accessibilityState={{ selected }}
                key={tab.id}
                onPress={() => {
                  setActiveTab(tab.id);
                  setFeedback(null);
                }}
                style={[styles.tabButton, selected && styles.tabButtonActive]}
              >
                <Text style={[styles.tabText, selected && styles.tabTextActive]}>{tab.label}</Text>
              </Pressable>
            );
          })}
        </View>

        {activeTab === 'disasters' || activeTab === 'incidents' ? (
          <View style={styles.filterCard}>
            <TextInput
              onChangeText={setSearchQuery}
              placeholder="Search by disaster, incident, type, or status..."
              placeholderTextColor="#94A3B8"
              style={styles.input}
              value={searchQuery}
            />
            <View style={styles.filterRow}>
              {SEVERITY_OPTIONS.map((sev) => {
                const active = severityFilter === sev;
                return (
                  <Pressable
                    accessibilityRole="button"
                    key={sev}
                    onPress={() => setSeverityFilter(sev)}
                    style={[styles.filterChip, active && styles.filterChipActive]}
                  >
                    <Text style={[styles.filterChipText, active && styles.filterChipTextActive]}>
                      {sev === 'All' ? 'All Severities' : sev}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : null}

        {/* TAB 1: DISASTERS */}
        {activeTab === 'disasters' ? (
          <View style={styles.section}>
            {disastersLoading ? (
              <View style={styles.centerBox}>
                <ActivityIndicator accessibilityLabel="Loading disaster statuses" />
                <Text style={styles.mutedText}>Loading disaster statuses...</Text>
              </View>
            ) : disastersError ? (
              <View style={styles.errorCard}>
                <Text accessibilityRole="alert" style={styles.errorText}>
                  {disastersError}
                </Text>
              </View>
            ) : disasters.length === 0 ? (
              <View style={styles.emptyCard}>
                <Text style={styles.emptyTitle}>No disasters recorded yet.</Text>
                <Text style={styles.mutedText}>
                  Connected to the live API. Seed disasters and lookup tables, or click Preview
                  Sample Data above to explore all Module 04 workflows.
                </Text>
              </View>
            ) : (
              disasters.map((disaster) => (
                <Pressable
                  accessibilityRole="button"
                  key={disaster.disasterId}
                  onPress={() => void handleSelectDisaster(disaster.disasterId)}
                  style={[
                    styles.card,
                    selectedDisaster?.disasterId === disaster.disasterId && styles.cardSelected,
                  ]}
                >
                  <View style={styles.cardHeader}>
                    <View style={styles.cardTitleGroup}>
                      <Text style={styles.cardTitle}>{disaster.disasterName}</Text>
                      <Text style={styles.cardMeta}>
                        #{disaster.disasterId} | {disaster.disasterType} |{' '}
                        {disaster.linkedIncidentCount} linked incident(s)
                      </Text>
                    </View>
                    <View style={styles.badgeGroup}>
                      <StatusBadge
                        customBackground={disaster.severityColor || '#475569'}
                        label={disaster.severityLevel}
                      />
                      <StatusBadge
                        label={disaster.displayStatus}
                        tone={disaster.eligibleForClosure ? 'success' : 'info'}
                      />
                    </View>
                  </View>

                  {disaster.description ? (
                    <Text style={styles.bodyText}>{disaster.description}</Text>
                  ) : null}

                  <View style={styles.metaFooter}>
                    <Text style={styles.metaChip}>
                      Source:{' '}
                      {disaster.statusSource === 'derived'
                        ? 'Derived from incidents (BR-10)'
                        : 'Direct admin status'}
                    </Text>
                    <Text style={styles.metaChip}>
                      Location: {formatCoordinates(disaster.location)}
                    </Text>
                  </View>
                </Pressable>
              ))
            )}

            {detailLoading ? (
              <View style={styles.centerBox}>
                <ActivityIndicator accessibilityLabel="Loading disaster detail" />
              </View>
            ) : selectedDisaster ? (
              <View style={styles.detailPanel}>
                <Text style={styles.sectionHeading}>
                  Disaster Detail: {selectedDisaster.disasterName}
                </Text>

                {activeActor.role === 'Administrator' ? (
                  <View style={styles.actionBox}>
                    <Text style={styles.actionTitle}>
                      Administrator Direct Status Control (FR-SM-07 / US-SM-004)
                    </Text>
                    {selectedDisaster.linkedIncidentCount > 0 &&
                    !selectedDisaster.eligibleForClosure ? (
                      <Text style={styles.mutedText}>
                        Status is currently derived from active linked incidents (BR-10). Close or
                        resolve all associated incidents to make this disaster eligible for closure.
                      </Text>
                    ) : (
                      <>
                        <Text style={styles.mutedText}>
                          {selectedDisaster.eligibleForClosure
                            ? 'All associated incidents are closed. Select a closure status below.'
                            : 'No associated incidents. Select a direct disaster status below.'}
                        </Text>
                        <View style={styles.filterRow}>
                          {adminStatuses.map((st) => {
                            const selected = selectedDisasterStatusId === st.id;
                            return (
                              <Pressable
                                accessibilityRole="button"
                                key={st.id}
                                onPress={() => setSelectedDisasterStatusId(st.id)}
                                style={[styles.filterChip, selected && styles.filterChipActive]}
                              >
                                <Text
                                  style={[
                                    styles.filterChipText,
                                    selected && styles.filterChipTextActive,
                                  ]}
                                >
                                  {st.name}
                                </Text>
                              </Pressable>
                            );
                          })}
                        </View>
                        <Pressable
                          accessibilityRole="button"
                          disabled={submittingAction}
                          onPress={() => void handleUpdateDisasterDirectStatus()}
                          style={[styles.primaryButton, styles.inlineActionButton]}
                        >
                          <Text style={styles.primaryButtonText}>
                            {submittingAction ? 'Saving...' : 'Apply Disaster Status'}
                          </Text>
                        </Pressable>
                      </>
                    )}
                  </View>
                ) : null}

                <Text style={styles.sectionHeading}>Linked Incidents</Text>
                {selectedDisaster.incidents.length === 0 ? (
                  <Text style={styles.mutedText}>No incidents linked to this disaster.</Text>
                ) : (
                  selectedDisaster.incidents.map((incident) => (
                    <Pressable
                      accessibilityRole="button"
                      key={incident.incidentId}
                      onPress={() => handleOpenIncidentFromDisaster(incident.incidentId)}
                      style={styles.subCard}
                    >
                      <View style={styles.cardHeader}>
                        <Text style={styles.subCardTitle}>{incident.name}</Text>
                        <StatusBadge label={incident.status} tone="info" />
                      </View>
                      <Text style={styles.cardMeta}>
                        Incident #{incident.incidentId} | Severity: {incident.severityLevel} | Tap
                        to view full timeline
                      </Text>
                    </Pressable>
                  ))
                )}

                <Text style={styles.sectionHeading}>Disaster Status History</Text>
                {selectedDisaster.history.length === 0 ? (
                  <Text style={styles.mutedText}>No direct status changes recorded yet.</Text>
                ) : (
                  selectedDisaster.history.map((entry) => (
                    <View key={entry.historyId} style={styles.timelineItem}>
                      <Text style={styles.subCardTitle}>
                        {entry.previousStatus
                          ? `${entry.previousStatus} -> ${entry.statusName}`
                          : `Initial: ${entry.statusName}`}
                      </Text>
                      <Text style={styles.cardMeta}>
                        By: {entry.changedByName ?? `User #${entry.changedByUserId}`} |{' '}
                        {formatTimestamp(entry.effectedAt)}
                      </Text>
                    </View>
                  ))
                )}
              </View>
            ) : null}
          </View>
        ) : null}

        {/* TAB 2: INCIDENTS (Browsable list + Timeline + Team Notes) */}
        {activeTab === 'incidents' ? (
          <View style={styles.section}>
            {incidentsLoading ? (
              <View style={styles.centerBox}>
                <ActivityIndicator accessibilityLabel="Loading incidents" />
              </View>
            ) : incidentsError ? (
              <View style={styles.errorCard}>
                <Text accessibilityRole="alert" style={styles.errorText}>
                  {incidentsError}
                </Text>
              </View>
            ) : incidents.length === 0 ? (
              <View style={styles.emptyCard}>
                <Text style={styles.emptyTitle}>No incidents found.</Text>
                <Text style={styles.mutedText}>
                  Try clearing your filters or enabling Preview Sample Data.
                </Text>
              </View>
            ) : (
              incidents.map((item) => (
                <Pressable
                  accessibilityRole="button"
                  key={item.incidentId}
                  onPress={() => void handleSelectIncident(item.incidentId)}
                  style={[
                    styles.card,
                    selectedIncident?.incidentId === item.incidentId && styles.cardSelected,
                  ]}
                >
                  <View style={styles.cardHeader}>
                    <View style={styles.cardTitleGroup}>
                      <Text style={styles.cardTitle}>{item.name}</Text>
                      <Text style={styles.cardMeta}>
                        Incident #{item.incidentId} | {item.disasterType} |{' '}
                        {item.linkedDisaster
                          ? item.linkedDisaster.disasterName
                          : 'Unlinked incident'}
                      </Text>
                    </View>
                    <View style={styles.badgeGroup}>
                      <StatusBadge
                        customBackground={item.severityColor || '#475569'}
                        label={item.severityLevel}
                      />
                      <StatusBadge label={item.currentStatus} tone="info" />
                    </View>
                  </View>
                  <Text style={styles.cardMeta}>
                    Location: {formatCoordinates(item.location)} | Recorded:{' '}
                    {formatTimestamp(item.recordedAt)}
                  </Text>
                </Pressable>
              ))
            )}

            {incidentDetailLoading ? (
              <View style={styles.centerBox}>
                <ActivityIndicator accessibilityLabel="Loading incident progress" />
              </View>
            ) : selectedIncident ? (
              <View style={styles.detailPanel}>
                <View style={styles.cardHeader}>
                  <View style={styles.cardTitleGroup}>
                    <Text style={styles.cardTitle}>{selectedIncident.name}</Text>
                    <Text style={styles.cardMeta}>
                      Incident #{selectedIncident.incidentId} | {selectedIncident.disasterType} |{' '}
                      {selectedIncident.severityLevel}
                    </Text>
                  </View>
                  <StatusBadge label={selectedIncident.currentStatus} tone="info" />
                </View>

                {selectedIncident.description ? (
                  <Text style={styles.bodyText}>{selectedIncident.description}</Text>
                ) : null}

                <Text style={styles.sectionHeading}>Assigned Response Teams</Text>
                {selectedIncident.allocations.length === 0 ? (
                  <Text style={styles.mutedText}>No response teams allocated yet.</Text>
                ) : (
                  selectedIncident.allocations.map((alloc) => (
                    <View key={alloc.teamAllocationId} style={styles.subCard}>
                      <View style={styles.cardHeader}>
                        <Text style={styles.subCardTitle}>
                          {alloc.responderName ?? `Responder #${alloc.allocatedToUserId ?? ''}`}
                        </Text>
                        <StatusBadge label={alloc.currentTeamStatus} tone="info" />
                      </View>
                      <Text style={styles.cardMeta}>
                        Allocation Status: {alloc.allocationStatus} | Assigned:{' '}
                        {formatTimestamp(alloc.addedAt)}
                      </Text>
                    </View>
                  ))
                )}

                <Text style={styles.sectionHeading}>Incident Status Timeline (FR-SM-04)</Text>
                {selectedIncident.history.length === 0 ? (
                  <Text style={styles.mutedText}>No status transitions recorded yet.</Text>
                ) : (
                  selectedIncident.history.map((entry) => (
                    <View key={entry.historyId} style={styles.timelineItem}>
                      <Text style={styles.subCardTitle}>
                        {entry.previousStatus
                          ? `${entry.previousStatus} -> ${entry.statusName}`
                          : `Initial: ${entry.statusName}`}
                      </Text>
                      <Text style={styles.cardMeta}>
                        Scope: {entry.statusScope} | By:{' '}
                        {entry.changedByName ?? `User #${entry.changedByUserId ?? 'Staff'}`}
                      </Text>
                      <Text style={styles.cardMeta}>{formatTimestamp(entry.effectedAt)}</Text>
                    </View>
                  ))
                )}

                {selectedIncident.teamHistory.length > 0 ? (
                  <>
                    <Text style={styles.sectionHeading}>Team Deployment & Field Notes</Text>
                    {selectedIncident.teamHistory.map((entry) => (
                      <View key={entry.historyId} style={styles.timelineItem}>
                        <Text style={styles.subCardTitle}>
                          {entry.previousStatus
                            ? `${entry.previousStatus} -> ${entry.statusName}`
                            : `Initial: ${entry.statusName}`}
                        </Text>
                        {entry.notes ? <Text style={styles.bodyText}>{entry.notes}</Text> : null}
                        <Text style={styles.cardMeta}>
                          By: {entry.changedByName ?? 'Responder'} |{' '}
                          {formatTimestamp(entry.changedAt)}
                        </Text>
                      </View>
                    ))}
                  </>
                ) : null}
              </View>
            ) : null}
          </View>
        ) : null}

        {/* TAB 3: ALLOCATIONS (Government Officer / Admin - FR-SM-02 & US-SM-003) */}
        {activeTab === 'allocations' ? (
          <View style={styles.section}>
            <View style={styles.filterCard}>
              <Text style={styles.actionTitle}>Optional Dispatch Note</Text>
              <TextInput
                onChangeText={setDispatchNotes}
                placeholder="Add deployment note before updating team dispatch status..."
                placeholderTextColor="#94A3B8"
                style={styles.input}
                value={dispatchNotes}
              />
            </View>

            {allocationsLoading ? (
              <View style={styles.centerBox}>
                <ActivityIndicator accessibilityLabel="Loading authority allocations" />
              </View>
            ) : allocationsError ? (
              <View style={styles.errorCard}>
                <Text accessibilityRole="alert" style={styles.errorText}>
                  {allocationsError}
                </Text>
              </View>
            ) : allocations.length === 0 ? (
              <View style={styles.emptyCard}>
                <Text style={styles.emptyTitle}>No authority allocations found.</Text>
                <Text style={styles.mutedText}>
                  No incident allocations are currently assigned to this authority.
                </Text>
              </View>
            ) : (
              allocations.map((alloc) => (
                <View key={alloc.allocationId} style={styles.card}>
                  <View style={styles.cardHeader}>
                    <View style={styles.cardTitleGroup}>
                      <Text style={styles.cardTitle}>{alloc.incidentName}</Text>
                      <Text style={styles.cardMeta}>
                        Allocation #{alloc.allocationId} | Incident #{alloc.incidentId} |{' '}
                        {alloc.disasterType} | Incident Status: {alloc.incidentStatus}
                      </Text>
                    </View>
                    <StatusBadge label={alloc.allocationStatus} tone="warning" />
                  </View>

                  <Text style={styles.fieldLabel}>Update Allocation Status (US-SM-003)</Text>
                  <View style={styles.filterRow}>
                    {ALLOCATION_STATUS_OPTIONS.map((statusOption) => {
                      const active = alloc.allocationStatus === statusOption;
                      return (
                        <Pressable
                          accessibilityRole="button"
                          disabled={submittingAction}
                          key={statusOption}
                          onPress={() =>
                            void handleUpdateAllocation(alloc.allocationId, statusOption)
                          }
                          style={[styles.filterChip, active && styles.filterChipActive]}
                        >
                          <Text
                            style={[styles.filterChipText, active && styles.filterChipTextActive]}
                          >
                            {statusOption}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>

                  <Text style={styles.fieldLabel}>Assigned Response Teams</Text>
                  {alloc.teams.length === 0 ? (
                    <Text style={styles.mutedText}>No response teams assigned yet.</Text>
                  ) : (
                    alloc.teams.map((team) => (
                      <View key={team.teamAllocationId} style={styles.subCard}>
                        <View style={styles.cardHeader}>
                          <Text style={styles.subCardTitle}>
                            {team.responderName ?? `Team User #${team.allocatedToUserId}`}
                          </Text>
                          <StatusBadge label={team.currentTeamStatus} tone="info" />
                        </View>
                        <View style={[styles.filterRow, styles.compactTop]}>
                          {dispatchStatuses.map((st) => (
                            <Pressable
                              accessibilityRole="button"
                              disabled={submittingAction}
                              key={st.id}
                              onPress={() =>
                                void handleOfficerUpdateTeamStatus(team.teamAllocationId, st.id)
                              }
                              style={[
                                styles.filterChip,
                                team.currentTeamStatusId === st.id && styles.filterChipActive,
                              ]}
                            >
                              <Text
                                style={[
                                  styles.filterChipText,
                                  team.currentTeamStatusId === st.id &&
                                    styles.filterChipTextActive,
                                ]}
                              >
                                {st.name}
                              </Text>
                            </Pressable>
                          ))}
                        </View>
                      </View>
                    ))
                  )}
                </View>
              ))
            )}
          </View>
        ) : null}

        {/* TAB 4: RESPONDER ASSIGNMENTS (US-SM-001 & US-SM-002) */}
        {activeTab === 'responder' ? (
          <View style={styles.section}>
            {activeActor.role === 'Administrator' ? (
              <View style={styles.searchRow}>
                <TextInput
                  keyboardType="numeric"
                  onChangeText={setResponderUserIdInput}
                  placeholder="Responder User ID (e.g. 42)"
                  placeholderTextColor="#94A3B8"
                  style={styles.input}
                  value={responderUserIdInput}
                />
                <Pressable
                  accessibilityRole="button"
                  onPress={() =>
                    void loadResponderQueue(
                      Number(responderUserIdInput) || 42,
                      previewMode,
                      sampleState,
                    )
                  }
                  style={styles.primaryButton}
                >
                  <Text style={styles.primaryButtonText}>Load Queue</Text>
                </Pressable>
              </View>
            ) : null}

            {assignmentsLoading ? (
              <View style={styles.centerBox}>
                <ActivityIndicator accessibilityLabel="Loading responder assignments" />
              </View>
            ) : assignmentsError ? (
              <View style={styles.errorCard}>
                <Text accessibilityRole="alert" style={styles.errorText}>
                  {assignmentsError}
                </Text>
              </View>
            ) : assignments.length === 0 ? (
              <View style={styles.emptyCard}>
                <Text style={styles.emptyTitle}>No assigned incidents.</Text>
                <Text style={styles.mutedText}>
                  This responder currently has no active emergency assignments.
                </Text>
              </View>
            ) : (
              assignments.map((item) => (
                <View key={item.teamAllocationId} style={styles.card}>
                  <View style={styles.cardHeader}>
                    <View style={styles.cardTitleGroup}>
                      <Text style={styles.cardTitle}>{item.incidentName}</Text>
                      <Text style={styles.cardMeta}>
                        Incident #{item.incidentId} | {item.disasterType} | {item.severityLevel}
                      </Text>
                    </View>
                    <View style={styles.badgeGroup}>
                      <StatusBadge
                        customBackground={item.severityColor || '#475569'}
                        label={item.severityLevel}
                      />
                      <StatusBadge label={item.currentTeamStatus} tone="info" />
                    </View>
                  </View>

                  {item.description ? <Text style={styles.bodyText}>{item.description}</Text> : null}

                  <Text style={styles.cardMeta}>
                    Allocation: {item.allocationStatus} | Incident Status: {item.incidentStatus} |
                    Location: {formatCoordinates(item.location)}
                  </Text>

                  <View style={styles.actionBox}>
                    <Text style={styles.actionTitle}>
                      Update Operational Status (FR-SM-03 / US-SM-002)
                    </Text>
                    <View style={styles.filterRow}>
                      {teamStatuses.map((st) => {
                        const selected = selectedIncidentUpdateStatusId === st.id;
                        return (
                          <Pressable
                            accessibilityRole="button"
                            key={st.id}
                            onPress={() => setSelectedIncidentUpdateStatusId(st.id)}
                            style={[styles.filterChip, selected && styles.filterChipActive]}
                          >
                            <Text
                              style={[
                                styles.filterChipText,
                                selected && styles.filterChipTextActive,
                              ]}
                            >
                              {st.name}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                    <TextInput
                      onChangeText={setResponderUpdateNotes}
                      placeholder="Operational progress note (optional)..."
                      placeholderTextColor="#94A3B8"
                      style={[styles.input, styles.compactTop]}
                      value={responderUpdateNotes}
                    />
                    <Pressable
                      accessibilityRole="button"
                      disabled={submittingAction}
                      onPress={() => void handleResponderUpdateIncident(item.incidentId)}
                      style={[styles.primaryButton, styles.inlineActionButton]}
                    >
                      <Text style={styles.primaryButtonText}>
                        {submittingAction ? 'Updating...' : 'Save Operational Status'}
                      </Text>
                    </Pressable>
                  </View>
                </View>
              ))
            )}
          </View>
        ) : null}

        {/* TAB 5: STATUS CATALOG (FR-SM-01) */}
        {activeTab === 'catalog' ? (
          <View style={styles.section}>
            <View style={styles.filterRow}>
              {SCOPE_OPTIONS.map((scope) => {
                const active = scopeFilter === scope;
                return (
                  <Pressable
                    accessibilityRole="button"
                    key={scope}
                    onPress={() => setScopeFilter(scope)}
                    style={[styles.filterChip, active && styles.filterChipActive]}
                  >
                    <Text style={[styles.filterChipText, active && styles.filterChipTextActive]}>
                      {scope}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {activeActor.role === 'Administrator' ? (
              <View style={styles.actionBox}>
                <Text style={styles.actionTitle}>Add Predefined Status (FR-SM-01)</Text>
                <View style={styles.searchRow}>
                  <TextInput
                    onChangeText={setNewStatusName}
                    placeholder="Status name (e.g. Contained)"
                    placeholderTextColor="#94A3B8"
                    style={styles.input}
                    value={newStatusName}
                  />
                  <Pressable
                    accessibilityRole="button"
                    disabled={submittingAction}
                    onPress={() => void handleCreateStatusType()}
                    style={styles.primaryButton}
                  >
                    <Text style={styles.primaryButtonText}>Add Status</Text>
                  </Pressable>
                </View>
                <View style={[styles.filterRow, styles.compactTop]}>
                  {(['Administrator', 'Authorities', 'Team'] as const).map((scope) => (
                    <Pressable
                      accessibilityRole="button"
                      key={scope}
                      onPress={() => setNewStatusScope(scope)}
                      style={[styles.filterChip, newStatusScope === scope && styles.filterChipActive]}
                    >
                      <Text
                        style={[
                          styles.filterChipText,
                          newStatusScope === scope && styles.filterChipTextActive,
                        ]}
                      >
                        Scope: {scope}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            ) : null}

            {catalogLoading ? (
              <View style={styles.centerBox}>
                <ActivityIndicator accessibilityLabel="Loading status types" />
              </View>
            ) : catalogError ? (
              <View style={styles.errorCard}>
                <Text accessibilityRole="alert" style={styles.errorText}>
                  {catalogError}
                </Text>
              </View>
            ) : visibleCatalogStatuses.length === 0 ? (
              <View style={styles.emptyCard}>
                <Text style={styles.emptyTitle}>No predefined status types configured.</Text>
                <Text style={styles.mutedText}>
                  The status_types table currently has 0 rows for this filter.
                </Text>
              </View>
            ) : (
              visibleCatalogStatuses.map((statusType) => (
                <View key={statusType.id} style={styles.subCard}>
                  <View style={styles.cardHeader}>
                    <View style={styles.cardTitleGroup}>
                      <Text style={styles.subCardTitle}>{statusType.name}</Text>
                      <Text style={styles.cardMeta}>
                        Status ID #{statusType.id} | {statusType.isActive ? 'Active' : 'Inactive'}
                      </Text>
                    </View>
                    <View style={styles.badgeGroup}>
                      <StatusBadge label={statusType.scope} tone="info" />
                      {activeActor.role === 'Administrator' ? (
                        <Pressable
                          accessibilityRole="button"
                          onPress={() => void handleToggleStatusType(statusType)}
                          style={styles.smallToggleButton}
                        >
                          <Text style={styles.smallToggleText}>
                            {statusType.isActive ? 'Deactivate' : 'Activate'}
                          </Text>
                        </Pressable>
                      ) : null}
                    </View>
                  </View>
                </View>
              ))
            )}
          </View>
        ) : null}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    backgroundColor: '#F8FAFC',
    flex: 1,
  },
  scrollContent: {
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 20,
  },
  pageContainer: {
    maxWidth: 960,
    width: '100%',
  },
  headerCard: {
    backgroundColor: '#FFFFFF',
    borderColor: '#E2E8F0',
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 14,
    padding: 18,
  },
  headerRow: {
    alignItems: 'flex-start',
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    justifyContent: 'space-between',
  },
  headerTitleBlock: {
    flexShrink: 1,
    minWidth: 220,
  },
  headerActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  title: {
    color: '#0F172A',
    fontSize: 22,
    fontWeight: '700',
  },
  subtitle: {
    color: '#475569',
    fontSize: 13,
    marginTop: 4,
  },
  previewBanner: {
    backgroundColor: '#FEF3C7',
    borderColor: '#F59E0B',
    borderRadius: 8,
    borderWidth: 1,
    marginTop: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  previewBannerText: {
    color: '#92400E',
    fontSize: 12,
    fontWeight: '600',
  },
  feedbackBanner: {
    borderRadius: 10,
    borderWidth: 1,
    marginBottom: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  feedbackSuccess: {
    backgroundColor: '#F0FDF4',
    borderColor: '#86EFAC',
  },
  feedbackError: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FCA5A5',
  },
  feedbackSuccessText: {
    color: '#166534',
    fontSize: 13,
    fontWeight: '600',
  },
  feedbackErrorText: {
    color: '#B91C1C',
    fontSize: 13,
    fontWeight: '600',
  },
  metricsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 14,
  },
  metricBox: {
    backgroundColor: '#F8FAFC',
    borderColor: '#E2E8F0',
    borderRadius: 8,
    borderWidth: 1,
    flexGrow: 1,
    minWidth: 110,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  metricValue: {
    color: '#0F172A',
    fontSize: 20,
    fontWeight: '700',
  },
  metricLabel: {
    color: '#64748B',
    fontSize: 12,
    marginTop: 2,
  },
  tabBar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 14,
  },
  tabButton: {
    backgroundColor: '#FFFFFF',
    borderColor: '#CBD5E1',
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  tabButtonActive: {
    backgroundColor: '#0F172A',
    borderColor: '#0F172A',
  },
  tabText: {
    color: '#334155',
    fontSize: 13,
    fontWeight: '600',
  },
  tabTextActive: {
    color: '#FFFFFF',
  },
  filterCard: {
    backgroundColor: '#FFFFFF',
    borderColor: '#E2E8F0',
    borderRadius: 10,
    borderWidth: 1,
    gap: 10,
    marginBottom: 14,
    padding: 14,
  },
  section: {
    gap: 12,
  },
  sectionHeading: {
    color: '#0F172A',
    fontSize: 15,
    fontWeight: '700',
    marginBottom: 6,
    marginTop: 12,
  },
  fieldLabel: {
    color: '#334155',
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 6,
    marginTop: 12,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderColor: '#E2E8F0',
    borderRadius: 10,
    borderWidth: 1,
    padding: 16,
  },
  cardSelected: {
    borderColor: '#2563EB',
    borderWidth: 2,
  },
  cardHeader: {
    alignItems: 'flex-start',
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    justifyContent: 'space-between',
  },
  cardTitleGroup: {
    flexShrink: 1,
  },
  cardTitle: {
    color: '#0F172A',
    fontSize: 16,
    fontWeight: '700',
  },
  cardMeta: {
    color: '#64748B',
    fontSize: 12,
    marginTop: 4,
  },
  bodyText: {
    color: '#334155',
    fontSize: 14,
    marginTop: 8,
  },
  badgeGroup: {
    alignItems: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  metaFooter: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginTop: 10,
  },
  metaChip: {
    color: '#475569',
    fontSize: 12,
  },
  detailPanel: {
    backgroundColor: '#FFFFFF',
    borderColor: '#CBD5E1',
    borderRadius: 10,
    borderWidth: 1,
    padding: 16,
  },
  actionBox: {
    backgroundColor: '#F8FAFC',
    borderColor: '#CBD5E1',
    borderRadius: 10,
    borderWidth: 1,
    gap: 8,
    marginTop: 12,
    padding: 14,
  },
  actionTitle: {
    color: '#0F172A',
    fontSize: 13,
    fontWeight: '700',
  },
  inlineActionButton: {
    alignSelf: 'flex-start',
    marginTop: 4,
  },
  compactTop: {
    marginTop: 6,
  },
  subCard: {
    backgroundColor: '#F8FAFC',
    borderColor: '#E2E8F0',
    borderRadius: 8,
    borderWidth: 1,
    marginTop: 8,
    padding: 12,
  },
  subCardTitle: {
    color: '#0F172A',
    fontSize: 14,
    fontWeight: '600',
  },
  timelineItem: {
    borderLeftColor: '#2563EB',
    borderLeftWidth: 3,
    marginTop: 8,
    paddingLeft: 12,
    paddingVertical: 4,
  },
  searchRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  input: {
    backgroundColor: '#FFFFFF',
    borderColor: '#CBD5E1',
    borderRadius: 8,
    borderWidth: 1,
    color: '#0F172A',
    flexGrow: 1,
    fontSize: 14,
    minWidth: 200,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  primaryButton: {
    backgroundColor: '#0F172A',
    borderRadius: 8,
    justifyContent: 'center',
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '600',
  },
  secondaryButton: {
    backgroundColor: '#FFFFFF',
    borderColor: '#CBD5E1',
    borderRadius: 8,
    borderWidth: 1,
    justifyContent: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  secondaryButtonText: {
    color: '#0F172A',
    fontSize: 13,
    fontWeight: '600',
  },
  previewButtonActive: {
    backgroundColor: '#FEF3C7',
    borderColor: '#F59E0B',
  },
  previewButtonTextActive: {
    color: '#92400E',
  },
  smallToggleButton: {
    backgroundColor: '#FFFFFF',
    borderColor: '#CBD5E1',
    borderRadius: 6,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  smallToggleText: {
    color: '#334155',
    fontSize: 11,
    fontWeight: '600',
  },
  filterRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  filterChip: {
    backgroundColor: '#FFFFFF',
    borderColor: '#CBD5E1',
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  filterChipActive: {
    backgroundColor: '#2563EB',
    borderColor: '#2563EB',
  },
  filterChipText: {
    color: '#334155',
    fontSize: 12,
    fontWeight: '600',
  },
  filterChipTextActive: {
    color: '#FFFFFF',
  },
  centerBox: {
    alignItems: 'center',
    gap: 8,
    paddingVertical: 28,
  },
  emptyCard: {
    backgroundColor: '#FFFFFF',
    borderColor: '#E2E8F0',
    borderRadius: 10,
    borderWidth: 1,
    padding: 20,
  },
  emptyTitle: {
    color: '#0F172A',
    fontSize: 15,
    fontWeight: '700',
    marginBottom: 4,
  },
  mutedText: {
    color: '#64748B',
    fontSize: 13,
  },
  errorCard: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FCA5A5',
    borderRadius: 10,
    borderWidth: 1,
    padding: 14,
  },
  errorText: {
    color: '#B91C1C',
    fontSize: 13,
    fontWeight: '600',
  },
});
