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
import { SplitWorkspace, WIDE_BREAKPOINT } from '../../components/status/SplitWorkspace';
import { StatusTimeline, TeamNotesTimeline } from '../../components/status/StatusTimeline';
import { statusStyles as styles } from '../../components/status/statusStyles';
import { extractSampleIncidentList } from '../../constants/sampleStatusData';
import { useSampleStatus } from '../../context/SampleStatusContext';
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
  const [submitting, setSubmitting] = useState(false);

  // Disasters
  const [disasters, setDisasters] = useState<DisasterStatusOverview[]>([]);
  const [disastersLoading, setDisastersLoading] = useState(true);
  const [disastersError, setDisastersError] = useState<string | null>(null);
  const [selectedDisaster, setSelectedDisaster] = useState<DisasterStatusDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [selectedDisasterStatusId, setSelectedDisasterStatusId] = useState<number | null>(null);

  // Incidents
  const [incidents, setIncidents] = useState<IncidentListItem[]>([]);
  const [incidentsLoading, setIncidentsLoading] = useState(false);
  const [incidentsError, setIncidentsError] = useState<string | null>(null);
  const [selectedIncident, setSelectedIncident] = useState<IncidentProgressDetail | null>(null);
  const [incidentDetailLoading, setIncidentDetailLoading] = useState(false);

  // Status catalog
  const [statusTypes, setStatusTypes] = useState<StatusTypeItem[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [scopeFilter, setScopeFilter] = useState<ScopeFilter>('All');
  const [newStatusName, setNewStatusName] = useState('');
  const [newStatusScope, setNewStatusScope] = useState<StatusScope>('Team');

  const loadDisasters = useCallback(async (): Promise<void> => {
    setDisastersLoading(true);
    setDisastersError(null);

    if (previewMode) {
      const needle = searchQuery.trim().toLowerCase();
      const filtered = Object.values(sampleState.disasters).filter((item) => {
        const matchesSearch =
          needle.length === 0 ||
          `${item.disasterName} ${item.disasterType} ${item.displayStatus}`
            .toLowerCase()
            .includes(needle);
        const matchesSeverity = severityFilter === 'All' || item.severityLevel === severityFilter;
        return matchesSearch && matchesSeverity;
      });
      setDisasters(filtered);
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
  }, [previewMode, sampleState.disasters, searchQuery, severityFilter]);

  const loadIncidents = useCallback(async (): Promise<void> => {
    setIncidentsLoading(true);
    setIncidentsError(null);

    if (previewMode) {
      const needle = searchQuery.trim().toLowerCase();
      const filtered = extractSampleIncidentList(sampleState).filter((item) => {
        const matchesSearch =
          needle.length === 0 ||
          `${item.name} ${item.disasterType} ${item.currentStatus}`.toLowerCase().includes(needle);
        const matchesSeverity = severityFilter === 'All' || item.severityLevel === severityFilter;
        return matchesSearch && matchesSeverity;
      });
      setIncidents(filtered);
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
  }, [previewMode, sampleState, searchQuery, severityFilter]);

  const loadCatalog = useCallback(async (): Promise<void> => {
    setCatalogLoading(true);
    setCatalogError(null);

    if (previewMode) {
      setStatusTypes(sampleState.statusTypes);
      setCatalogLoading(false);
      return;
    }

    try {
      const response = await getStatusTypes(undefined, true);
      setStatusTypes(response.items);
    } catch (error) {
      setStatusTypes([]);
      setCatalogError(getErrorMessage(error, 'Unable to load status catalog.'));
    } finally {
      setCatalogLoading(false);
    }
  }, [previewMode, sampleState.statusTypes]);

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
      setSelectedIncident(sampleState.incidents[incidentId] ?? null);
      setIncidentDetailLoading(false);
      return;
    }

    try {
      const detail = await getIncidentProgress(incidentId, actor);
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

  const handleApplyDisasterStatus = async (): Promise<void> => {
    if (!selectedDisaster || selectedDisasterStatusId === null) {
      setFeedback({ kind: 'error', message: 'Select a disaster status before saving.' });
      return;
    }

    setSubmitting(true);
    setFeedback(null);

    if (previewMode) {
      const target = sampleState.statusTypes.find((st) => st.id === selectedDisasterStatusId);
      if (!target) {
        setSubmitting(false);
        return;
      }

      if (selectedDisaster.linkedIncidentCount > 0 && !selectedDisaster.eligibleForClosure) {
        setFeedback({
          kind: 'error',
          message:
            'Blocked by BR-10: status is derived from active linked incidents until all incidents are closed.',
        });
        setSubmitting(false);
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
            changedByUserId: actor.userId,
            changedByName: actor.displayName,
          },
        ],
      };

      setSampleState((prev) => ({
        ...prev,
        disasters: { ...prev.disasters, [selectedDisaster.disasterId]: updatedDetail },
      }));
      setSelectedDisaster(updatedDetail);
      setFeedback({
        kind: 'success',
        message: `Disaster #${selectedDisaster.disasterId} updated to ${target.name}.`,
      });
      setSubmitting(false);
      return;
    }

    try {
      const result = await updateDisasterStatus(
        selectedDisaster.disasterId,
        selectedDisasterStatusId,
        actor,
      );
      setFeedback({
        kind: 'success',
        message: `Disaster #${result.entityId} updated: ${result.previousStatus ?? 'None'} -> ${result.newStatus}`,
      });
      await loadDisasters();
      await handleSelectDisaster(selectedDisaster.disasterId, true);
    } catch (error) {
      setFeedback({
        kind: 'error',
        message: getErrorMessage(error, 'Failed to update disaster status.'),
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateStatusType = async (): Promise<void> => {
    const trimmed = newStatusName.trim();
    if (trimmed.length < 2) {
      setFeedback({ kind: 'error', message: 'Status name must be at least 2 characters.' });
      return;
    }

    setSubmitting(true);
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
        setSubmitting(false);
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
      setSubmitting(false);
      return;
    }

    try {
      const created = await createStatusType(
        { name: trimmed, scope: newStatusScope, isActive: true },
        actor,
      );
      setNewStatusName('');
      setFeedback({ kind: 'success', message: `Created status "${created.name}".` });
      await loadCatalog();
    } catch (error) {
      setFeedback({
        kind: 'error',
        message: getErrorMessage(error, 'Failed to create status type.'),
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleStatusType = async (item: StatusTypeItem): Promise<void> => {
    setSubmitting(true);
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
      setSubmitting(false);
      return;
    }

    try {
      const updated = await updateStatusTypeState(item.id, !item.isActive, actor);
      setFeedback({
        kind: 'success',
        message: `${updated.name} is now ${updated.isActive ? 'Active' : 'Inactive'}.`,
      });
      await loadCatalog();
    } catch (error) {
      setFeedback({
        kind: 'error',
        message: getErrorMessage(error, 'Failed to update status state.'),
      });
    } finally {
      setSubmitting(false);
    }
  };

  const adminStatuses = useMemo(
    () => statusTypes.filter((st) => st.isActive && st.scope === 'Administrator'),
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

  const disasterInspectorNode = detailLoading ? (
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
      <View style={styles.actionBox}>
        <Text style={styles.actionTitle}>
          Direct Status & Closure Control (FR-SM-07 / BR-10)
        </Text>
        {selectedDisaster.linkedIncidentCount > 0 && !selectedDisaster.eligibleForClosure ? (
          <Text style={styles.mutedText}>
            Status is automatically derived from active linked incidents. Close or resolve all
            linked incidents before closing this disaster.
          </Text>
        ) : (
          <>
            <Text style={styles.mutedText}>
              {selectedDisaster.eligibleForClosure
                ? 'All linked incidents are closed. Select a closure status below.'
                : 'No linked incidents. Select a direct disaster status below.'}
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
                    <Text style={[styles.filterChipText, selected && styles.filterChipTextActive]}>
                      {st.name}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <Pressable
              accessibilityRole="button"
              disabled={submitting}
              onPress={() => void handleApplyDisasterStatus()}
              style={[styles.accentButton, styles.inlineActionButton]}
            >
              <Text style={styles.accentButtonText}>
                {submitting ? 'Saving...' : 'Apply Disaster Status'}
              </Text>
            </Pressable>
          </>
        )}
      </View>

      <Text style={styles.sectionHeading}>Linked Incidents ({selectedDisaster.incidents.length})</Text>
      {selectedDisaster.incidents.length === 0 ? (
        <Text style={styles.mutedText}>No incidents linked to this disaster.</Text>
      ) : (
        selectedDisaster.incidents.map((incident) => (
          <Pressable
            accessibilityRole="button"
            key={incident.incidentId}
            onPress={() => {
              setActiveTab('incidents');
              void handleSelectIncident(incident.incidentId);
            }}
            style={styles.subCard}
          >
            <View style={styles.cardHeader}>
              <Text style={styles.subCardTitle}>{incident.name}</Text>
              <StatusBadge label={incident.status} tone={getStatusBadgeTone(incident.status)} />
            </View>
            <Text style={styles.cardMeta}>
              Incident #{incident.incidentId} | Severity: {incident.severityLevel} | Open incident
              timeline -&gt;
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

  const incidentInspectorNode = incidentDetailLoading ? (
    <InspectorEmptyState
      description="Fetching responder allocations and chronological status transitions."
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
              <StatusBadge
                label={alloc.currentTeamStatus}
                tone={getStatusBadgeTone(alloc.currentTeamStatus)}
              />
            </View>
            <Text style={styles.cardMeta}>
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
      description="Select any incident on the left to view assigned response teams, field notes, and full status transition history."
      title="No Incident Selected"
    />
  );

  return (
    <ScrollView
      contentContainerStyle={[styles.scrollContent, isWide && styles.scrollContentWide]}
      style={styles.screen}
    >
      <View style={styles.pageContainer}>
        <View style={styles.headerCard}>
          <View style={styles.headerRow}>
            <View style={styles.headerTitleBlock}>
              <Text style={styles.title}>Disaster Status Oversight</Text>
              <Text style={styles.subtitle}>
                Administrator console for BR-10 derived disaster monitoring, closures, and status
                catalog management
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                setFeedback(null);
                void loadDisasters();
                void loadCatalog();
              }}
              style={styles.primaryButton}
            >
              <Text style={styles.primaryButtonText}>Refresh</Text>
            </Pressable>
          </View>

          <View style={styles.metricsRow}>
            <View style={styles.metricBox}>
              <Text style={styles.metricValue}>{disasters.length}</Text>
              <Text style={styles.metricLabel}>Disasters</Text>
            </View>
            <View style={[styles.metricBox, styles.metricBoxAlert]}>
              <Text style={styles.metricValue}>{totalLinkedIncidents}</Text>
              <Text style={styles.metricLabel}>Linked Incidents</Text>
            </View>
            <View style={[styles.metricBox, styles.metricBoxCyan]}>
              <Text style={styles.metricValue}>{closureReadyCount}</Text>
              <Text style={styles.metricLabel}>Eligible for Closure</Text>
            </View>
            <View style={styles.metricBox}>
              <Text style={styles.metricValue}>{statusTypes.filter((s) => s.isActive).length}</Text>
              <Text style={styles.metricLabel}>Active Statuses</Text>
            </View>
          </View>
        </View>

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
          {(
            [
              { id: 'disasters', label: 'Disasters' },
              { id: 'incidents', label: 'All Incidents' },
              { id: 'catalog', label: 'Status Catalog' },
            ] as const
          ).map((tab) => {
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

        {activeTab === 'disasters' ? (
          <SplitWorkspace
            detail={disasterInspectorNode}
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
                      Disaster cards will appear here once records are created and verified.
                    </Text>
                  </View>
                ) : (
                  disasters.map((disaster) => (
                    <DisasterCard
                      disaster={disaster}
                      key={disaster.disasterId}
                      onPress={() => void handleSelectDisaster(disaster.disasterId)}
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
            detail={incidentInspectorNode}
            hasActiveDetail={Boolean(incidentDetailLoading || selectedIncident)}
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
                      Adjust filters or check back once reports arrive.
                    </Text>
                  </View>
                ) : (
                  incidents.map((incident) => (
                    <IncidentCard
                      incident={incident}
                      key={incident.incidentId}
                      onPress={() => void handleSelectIncident(incident.incidentId)}
                      selected={selectedIncident?.incidentId === incident.incidentId}
                    />
                  ))
                )}
              </>
            }
          />
        ) : null}

        {activeTab === 'catalog' ? (
          <View style={isWide ? styles.splitRow : styles.splitColumn}>
            <View style={isWide ? styles.sidebarPaneWide : styles.section}>
              <View style={styles.actionBox}>
                <Text style={styles.actionTitle}>Add Predefined Status (FR-SM-01)</Text>
                <Text style={styles.mutedText}>
                  Create operational statuses scoped to Administrators, Authorities, or Response
                  Teams.
                </Text>
                <TextInput
                  onChangeText={setNewStatusName}
                  placeholder="Status name (e.g. Contained)"
                  placeholderTextColor="#94A3B8"
                  style={styles.input}
                  value={newStatusName}
                />
                <View style={styles.filterRow}>
                  {(['Administrator', 'Authorities', 'Team'] as const).map((scope) => (
                    <Pressable
                      accessibilityRole="button"
                      key={scope}
                      onPress={() => setNewStatusScope(scope)}
                      style={[
                        styles.filterChip,
                        newStatusScope === scope && styles.filterChipActive,
                      ]}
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
                <Pressable
                  accessibilityRole="button"
                  disabled={submitting}
                  onPress={() => void handleCreateStatusType()}
                  style={[styles.accentButton, styles.inlineActionButton]}
                >
                  <Text style={styles.accentButtonText}>Add Status</Text>
                </Pressable>
              </View>
            </View>

            <View style={isWide ? styles.mainGridPaneWide : styles.section}>
              <View style={styles.filterCard}>
                <Text style={styles.actionTitle}>Filter by Scope</Text>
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
              </View>

              {catalogLoading ? (
                <View style={styles.centerBox}>
                  <ActivityIndicator accessibilityLabel="Loading status catalog" />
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
                    Add status definitions to populate this scope.
                  </Text>
                </View>
              ) : (
                <View style={isWide ? styles.gridTwoCol : styles.section}>
                  {visibleCatalogStatuses.map((statusType) => (
                    <View
                      key={statusType.id}
                      style={[styles.subCard, isWide && styles.gridTwoColItem]}
                    >
                      <View style={styles.cardHeader}>
                        <View style={styles.cardTitleGroup}>
                          <Text style={styles.subCardTitle}>{statusType.name}</Text>
                          <Text style={styles.cardMeta}>
                            Status ID #{statusType.id} |{' '}
                            {statusType.isActive ? 'Active' : 'Inactive'}
                          </Text>
                        </View>
                        <View style={styles.badgeGroup}>
                          <StatusBadge label={statusType.scope} tone="info" />
                          <Pressable
                            accessibilityRole="button"
                            onPress={() => void handleToggleStatusType(statusType)}
                            style={styles.smallToggleButton}
                          >
                            <Text style={styles.smallToggleText}>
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
