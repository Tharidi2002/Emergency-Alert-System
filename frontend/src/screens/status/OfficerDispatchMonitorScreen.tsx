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

const ALLOCATION_STATUS_OPTIONS: ReadonlyArray<AllocationStatusValue> = [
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
  const [submitting, setSubmitting] = useState(false);

  // Allocations
  const [allocations, setAllocations] = useState<AuthorityAllocationItem[]>([]);
  const [allocationsLoading, setAllocationsLoading] = useState(true);
  const [allocationsError, setAllocationsError] = useState<string | null>(null);
  const [dispatchNotes, setDispatchNotes] = useState('');
  const [statusTypes, setStatusTypes] = useState<StatusTypeItem[]>([]);

  // Disasters
  const [disasters, setDisasters] = useState<DisasterStatusOverview[]>([]);
  const [disastersLoading, setDisastersLoading] = useState(false);
  const [disastersError, setDisastersError] = useState<string | null>(null);
  const [selectedDisaster, setSelectedDisaster] = useState<DisasterStatusDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  // Incidents
  const [incidents, setIncidents] = useState<IncidentListItem[]>([]);
  const [incidentsLoading, setIncidentsLoading] = useState(false);
  const [incidentsError, setIncidentsError] = useState<string | null>(null);
  const [selectedIncident, setSelectedIncident] = useState<IncidentProgressDetail | null>(null);
  const [incidentDetailLoading, setIncidentDetailLoading] = useState(false);

  const loadAllocations = useCallback(async (): Promise<void> => {
    setAllocationsLoading(true);
    setAllocationsError(null);

    if (previewMode) {
      setAllocations(sampleState.allocations);
      setAllocationsLoading(false);
      return;
    }

    try {
      const response = await getAuthorityAllocations(actor);
      setAllocations(response.items);
    } catch (error) {
      setAllocations([]);
      setAllocationsError(getErrorMessage(error, 'Unable to load authority allocations.'));
    } finally {
      setAllocationsLoading(false);
    }
  }, [actor, previewMode, sampleState.allocations]);

  const loadStatuses = useCallback(async (): Promise<void> => {
    if (previewMode) {
      setStatusTypes(sampleState.statusTypes);
      return;
    }

    try {
      const response = await getStatusTypes();
      setStatusTypes(response.items);
    } catch {
      setStatusTypes([]);
    }
  }, [previewMode, sampleState.statusTypes]);

  const loadDisasters = useCallback(async (): Promise<void> => {
    setDisastersLoading(true);
    setDisastersError(null);

    if (previewMode) {
      const needle = searchQuery.trim().toLowerCase();
      setDisasters(
        Object.values(sampleState.disasters).filter((item) => {
          const matchesSearch =
            needle.length === 0 ||
            `${item.disasterName} ${item.disasterType} ${item.displayStatus}`
              .toLowerCase()
              .includes(needle);
          const matchesSeverity = severityFilter === 'All' || item.severityLevel === severityFilter;
          return matchesSearch && matchesSeverity;
        }),
      );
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
      setDisastersError(getErrorMessage(error, 'Unable to load disasters.'));
    } finally {
      setDisastersLoading(false);
    }
  }, [previewMode, sampleState.disasters, searchQuery, severityFilter]);

  const loadIncidents = useCallback(async (): Promise<void> => {
    setIncidentsLoading(true);
    setIncidentsError(null);

    if (previewMode) {
      const needle = searchQuery.trim().toLowerCase();
      setIncidents(
        extractSampleIncidentList(sampleState).filter((item) => {
          const matchesSearch =
            needle.length === 0 ||
            `${item.name} ${item.disasterType} ${item.currentStatus}`.toLowerCase().includes(needle);
          const matchesSeverity = severityFilter === 'All' || item.severityLevel === severityFilter;
          return matchesSearch && matchesSeverity;
        }),
      );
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

  const handleUpdateAllocation = async (
    allocationId: number,
    nextStatus: AllocationStatusValue,
  ): Promise<void> => {
    setSubmitting(true);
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
      setSubmitting(false);
      return;
    }

    try {
      const result = await updateAllocationStatus(allocationId, nextStatus, actor);
      setFeedback({
        kind: 'success',
        message: `Allocation #${result.entityId}: ${result.previousStatus ?? 'None'} -> ${result.newStatus}`,
      });
      await loadAllocations();
    } catch (error) {
      setFeedback({
        kind: 'error',
        message: getErrorMessage(error, 'Failed to update allocation status.'),
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateTeamDispatch = async (
    teamAllocationId: number,
    statusId: number,
  ): Promise<void> => {
    setSubmitting(true);
    setFeedback(null);

    if (previewMode) {
      const target = sampleState.statusTypes.find((st) => st.id === statusId);
      if (!target) {
        setSubmitting(false);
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
          const matchedTeam = inc.allocations.find((a) => a.teamAllocationId === teamAllocationId);
          if (matchedTeam) {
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
                  previousStatus: matchedTeam.currentTeamStatus,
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
      setSubmitting(false);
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
      await loadAllocations();
    } catch (error) {
      setFeedback({
        kind: 'error',
        message: getErrorMessage(error, 'Failed to update team dispatch status.'),
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleSelectDisaster = async (disasterId: number): Promise<void> => {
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

  const dispatchStatuses = useMemo(
    () =>
      statusTypes.filter(
        (st) => st.isActive && (st.scope === 'Authorities' || st.scope === 'Team'),
      ),
    [statusTypes],
  );

  const deployedTeamsCount = allocations.reduce((sum, item) => sum + item.teams.length, 0);
  const activeAllocationsCount = allocations.filter(
    (item) => item.allocationStatus === 'Active' || item.allocationStatus === 'Assigned',
  ).length;

  const disasterInspectorNode = detailLoading ? (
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
      <Text style={styles.sectionHeading}>Linked Incidents ({selectedDisaster.incidents.length})</Text>
      {selectedDisaster.incidents.length === 0 ? (
        <Text style={styles.mutedText}>No linked incidents recorded.</Text>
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
              Incident #{incident.incidentId} | Severity: {incident.severityLevel} | Tap for full
              timeline -&gt;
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

  const incidentInspectorNode = incidentDetailLoading ? (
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
      description="Select an incident on the left to inspect its chronological status transitions and team field notes."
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
              <Text style={styles.title}>Authority Dispatch & Status Monitor</Text>
              <Text style={styles.subtitle}>
                Manage authority allocation statuses, track deployed teams, and monitor incident
                progress
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                setFeedback(null);
                void loadAllocations();
              }}
              style={styles.primaryButton}
            >
              <Text style={styles.primaryButtonText}>Refresh</Text>
            </Pressable>
          </View>

          <View style={styles.metricsRow}>
            <View style={styles.metricBox}>
              <Text style={styles.metricValue}>{allocations.length}</Text>
              <Text style={styles.metricLabel}>Authority Allocations</Text>
            </View>
            <View style={[styles.metricBox, styles.metricBoxAlert]}>
              <Text style={styles.metricValue}>{activeAllocationsCount}</Text>
              <Text style={styles.metricLabel}>Active / Assigned</Text>
            </View>
            <View style={[styles.metricBox, styles.metricBoxCyan]}>
              <Text style={styles.metricValue}>{deployedTeamsCount}</Text>
              <Text style={styles.metricLabel}>Response Teams</Text>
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
              { id: 'allocations', label: 'Authority Allocations' },
              { id: 'disasters', label: 'Disasters' },
              { id: 'incidents', label: 'Incidents' },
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

        {activeTab === 'allocations' ? (
          <View style={isWide ? styles.splitRow : styles.splitColumn}>
            <View style={isWide ? styles.mainGridPaneWide : styles.section}>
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
                    Incident assignments allocated to your authority will appear here.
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
                      <StatusBadge
                        label={alloc.allocationStatus}
                        tone={getAllocationBadgeTone(alloc.allocationStatus)}
                      />
                    </View>

                    <Text style={styles.fieldLabel}>Update Allocation Status (US-SM-003)</Text>
                    <View style={styles.filterRow}>
                      {ALLOCATION_STATUS_OPTIONS.map((option) => {
                        const active = alloc.allocationStatus === option;
                        return (
                          <Pressable
                            accessibilityRole="button"
                            disabled={submitting}
                            key={option}
                            onPress={() => void handleUpdateAllocation(alloc.allocationId, option)}
                            style={[styles.filterChip, active && styles.filterChipActive]}
                          >
                            <Text
                              style={[
                                styles.filterChipText,
                                active && styles.filterChipTextActive,
                              ]}
                            >
                              {option}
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
                            <StatusBadge
                              label={team.currentTeamStatus}
                              tone={getStatusBadgeTone(team.currentTeamStatus)}
                            />
                          </View>
                          <View style={[styles.filterRow, styles.compactTop]}>
                            {dispatchStatuses.map((st) => (
                              <Pressable
                                accessibilityRole="button"
                                disabled={submitting}
                                key={st.id}
                                onPress={() =>
                                  void handleUpdateTeamDispatch(team.teamAllocationId, st.id)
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

            <View style={isWide ? styles.sidebarPaneWide : styles.section}>
              <DetailInspector
                eyebrow="Dispatch Controls"
                subtitle="Attached automatically to your next team status change"
                title="Deployment Note & Guide"
              >
                <View style={styles.actionBox}>
                  <Text style={styles.actionTitle}>Optional Dispatch Note</Text>
                  <TextInput
                    multiline
                    numberOfLines={3}
                    onChangeText={setDispatchNotes}
                    placeholder="Add deployment note before updating team dispatch status..."
                    placeholderTextColor="#94A3B8"
                    style={styles.input}
                    value={dispatchNotes}
                  />
                </View>

                <View style={styles.subCard}>
                  <Text style={styles.subCardTitle}>Allocation Lifecycle (FR-SM-02)</Text>
                  <Text style={styles.cardMeta}>
                    Assigned -&gt; Accepted -&gt; Active -&gt; Released / Cancelled. Changes apply
                    only to teams within your authority.
                  </Text>
                </View>
              </DetailInspector>
            </View>
          </View>
        ) : null}

        {activeTab === 'disasters' ? (
          <SplitWorkspace
            detail={disasterInspectorNode}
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
                  <View style={styles.centerBox}>
                    <ActivityIndicator accessibilityLabel="Loading disasters" />
                  </View>
                ) : disastersError ? (
                  <View style={styles.errorCard}>
                    <Text accessibilityRole="alert" style={styles.errorText}>
                      {disastersError}
                    </Text>
                  </View>
                ) : disasters.length === 0 ? (
                  <View style={styles.emptyCard}>
                    <Text style={styles.emptyTitle}>No disasters found.</Text>
                    <Text style={styles.mutedText}>
                      Try adjusting your search or severity filter.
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
                  placeholder="Search incidents..."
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
      </View>
    </ScrollView>
  );
}
