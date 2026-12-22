import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { StatusBadge } from '../../components/StatusBadge';
import { DetailInspector, InspectorEmptyState } from '../../components/status/DetailInspector';
import { DisasterCard } from '../../components/status/DisasterCard';
import { FilterBar, type SeverityFilter } from '../../components/status/FilterBar';
import { IncidentCard } from '../../components/status/IncidentCard';
import { SplitWorkspace, WIDE_BREAKPOINT } from '../../components/status/SplitWorkspace';
import { StatusTimeline } from '../../components/status/StatusTimeline';
import { statusStyles as styles } from '../../components/status/statusStyles';
import { extractSampleIncidentList } from '../../constants/sampleStatusData';
import { useSampleStatus } from '../../context/SampleStatusContext';
import {
  getDisasterStatusById,
  getDisasterStatuses,
  getIncidentProgress,
  getIncidents,
} from '../../services/api';
import type {
  DisasterStatusDetail,
  DisasterStatusOverview,
  IncidentListItem,
  IncidentProgressDetail,
} from '../../types/status';
import {
  formatCoordinates,
  formatTimestamp,
  getErrorMessage,
  getStatusBadgeTone,
} from '../../utils/statusFormatters';
import type { RoleStatusScreenProps } from './AdminStatusDashboardScreen';

type CivilianTab = 'disasters' | 'incidents';

function sanitizeForCivilian(detail: IncidentProgressDetail): IncidentProgressDetail {
  return {
    ...detail,
    allocations: detail.allocations.map((alloc) => ({
      ...alloc,
      allocatedToUserId: null,
      responderName: 'Assigned Response Team',
    })),
    history: detail.history.map((entry) => ({
      ...entry,
      changedByUserId: null,
      changedByName: entry.statusScope,
    })),
    teamHistory: [],
  };
}

export function CivilianIncidentProgressScreen({
  actor,
  previewMode = false,
}: RoleStatusScreenProps): React.JSX.Element {
  const { width } = useWindowDimensions();
  const isWide = width >= WIDE_BREAKPOINT;
  const { sampleState } = useSampleStatus();

  const [activeTab, setActiveTab] = useState<CivilianTab>('disasters');
  const [searchQuery, setSearchQuery] = useState('');
  const [severityFilter, setSeverityFilter] = useState<SeverityFilter>('All');

  const [disasters, setDisasters] = useState<DisasterStatusOverview[]>([]);
  const [disastersLoading, setDisastersLoading] = useState(true);
  const [disastersError, setDisastersError] = useState<string | null>(null);
  const [selectedDisaster, setSelectedDisaster] = useState<DisasterStatusDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const [incidents, setIncidents] = useState<IncidentListItem[]>([]);
  const [incidentsLoading, setIncidentsLoading] = useState(false);
  const [incidentsError, setIncidentsError] = useState<string | null>(null);
  const [selectedIncident, setSelectedIncident] = useState<IncidentProgressDetail | null>(null);
  const [incidentDetailLoading, setIncidentDetailLoading] = useState(false);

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
      setDisastersError(getErrorMessage(error, 'Unable to load public disaster status updates.'));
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
      setIncidentsError(getErrorMessage(error, 'Unable to load incident progress.'));
    } finally {
      setIncidentsLoading(false);
    }
  }, [previewMode, sampleState, searchQuery, severityFilter]);

  useEffect(() => {
    void loadDisasters();
  }, [loadDisasters]);

  useEffect(() => {
    if (activeTab === 'incidents') {
      void loadIncidents();
    }
  }, [activeTab, loadIncidents]);

  const handleSelectDisaster = async (disasterId: number): Promise<void> => {
    setDetailLoading(true);

    if (previewMode) {
      setSelectedDisaster(sampleState.disasters[disasterId] ?? null);
      setDetailLoading(false);
      return;
    }

    try {
      const detail = await getDisasterStatusById(disasterId);
      setSelectedDisaster(detail);
    } catch {
      setSelectedDisaster(null);
    } finally {
      setDetailLoading(false);
    }
  };

  const handleSelectIncident = async (incidentId: number): Promise<void> => {
    setIncidentDetailLoading(true);

    if (previewMode) {
      const found = sampleState.incidents[incidentId];
      setSelectedIncident(found ? sanitizeForCivilian(found) : null);
      setIncidentDetailLoading(false);
      return;
    }

    try {
      const detail = await getIncidentProgress(incidentId, actor);
      setSelectedIncident(detail);
    } catch {
      setSelectedIncident(null);
    } finally {
      setIncidentDetailLoading(false);
    }
  };

  const disasterInspectorNode = detailLoading ? (
    <InspectorEmptyState
      description="Loading reported incidents for this emergency."
      loading
      loadingLabel="Loading linked incidents"
      title="Loading Emergency Details"
    />
  ) : selectedDisaster ? (
    <DetailInspector
      eyebrow="Public Emergency Brief"
      onClose={() => setSelectedDisaster(null)}
      statusLabel={selectedDisaster.displayStatus}
      statusTone={getStatusBadgeTone(
        selectedDisaster.displayStatus,
        selectedDisaster.eligibleForClosure,
      )}
      subtitle={`${selectedDisaster.disasterType} | Severity: ${selectedDisaster.severityLevel} | Location: ${formatCoordinates(selectedDisaster.location)}`}
      title={selectedDisaster.disasterName}
    >
      {selectedDisaster.description ? (
        <Text style={styles.bodyText}>{selectedDisaster.description}</Text>
      ) : null}

      <Text style={styles.sectionHeading}>
        Reported Incidents ({selectedDisaster.incidents.length})
      </Text>
      {selectedDisaster.incidents.length === 0 ? (
        <Text style={styles.mutedText}>
          Monitoring is underway. No separate field incidents are listed yet.
        </Text>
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
              Severity: {incident.severityLevel} | Tap to track response progress -&gt;
            </Text>
          </Pressable>
        ))
      )}
    </DetailInspector>
  ) : (
    <InspectorEmptyState
      description="Select any active disaster on the left to see verified updates and related field incidents."
      title="Select an Emergency"
    />
  );

  const incidentInspectorNode = incidentDetailLoading ? (
    <InspectorEmptyState
      description="Loading response status and progress timeline."
      loading
      loadingLabel="Loading incident progress"
      title="Loading Incident Progress"
    />
  ) : selectedIncident ? (
    <DetailInspector
      eyebrow="Public Incident Progress"
      onClose={() => setSelectedIncident(null)}
      statusLabel={selectedIncident.currentStatus}
      statusTone={getStatusBadgeTone(selectedIncident.currentStatus)}
      subtitle={`${selectedIncident.disasterType} | Severity: ${selectedIncident.severityLevel}`}
      title={selectedIncident.name}
    >
      {selectedIncident.description ? (
        <Text style={styles.bodyText}>{selectedIncident.description}</Text>
      ) : null}

      <Text style={styles.cardMeta}>
        Location: {formatCoordinates(selectedIncident.location)} | Reported:{' '}
        {formatTimestamp(selectedIncident.recordedAt)}
      </Text>

      <Text style={styles.sectionHeading}>Response Status</Text>
      {selectedIncident.allocations.length === 0 ? (
        <Text style={styles.mutedText}>Awaiting emergency team deployment.</Text>
      ) : (
        selectedIncident.allocations.map((alloc) => (
          <View key={alloc.teamAllocationId} style={styles.subCard}>
            <View style={styles.cardHeader}>
              <Text style={styles.subCardTitle}>
                {alloc.responderName ?? 'Assigned Response Team'}
              </Text>
              <StatusBadge
                label={alloc.currentTeamStatus}
                tone={getStatusBadgeTone(alloc.currentTeamStatus)}
              />
            </View>
          </View>
        ))
      )}

      <StatusTimeline entries={selectedIncident.history} heading="Progress Timeline" />
    </DetailInspector>
  ) : (
    <InspectorEmptyState
      description="Select an incident on the left to view live response status and chronological progress updates."
      title="Select an Incident"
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
              <Text style={styles.title}>Emergency Status & Incident Progress</Text>
              <Text style={styles.subtitle}>
                Public view of verified disasters and real-time response progress (FR-SM-05)
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                void loadDisasters();
                if (activeTab === 'incidents') {
                  void loadIncidents();
                }
              }}
              style={styles.primaryButton}
            >
              <Text style={styles.primaryButtonText}>Refresh</Text>
            </Pressable>
          </View>
        </View>

        <View style={styles.tabBar}>
          {(
            [
              { id: 'disasters', label: 'Active Disasters' },
              { id: 'incidents', label: 'Incident Progress' },
            ] as const
          ).map((tab) => {
            const selected = activeTab === tab.id;
            return (
              <Pressable
                accessibilityRole="tab"
                accessibilityState={{ selected }}
                key={tab.id}
                onPress={() => setActiveTab(tab.id)}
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
                  placeholder="Search active disasters..."
                  searchQuery={searchQuery}
                  severityFilter={severityFilter}
                />
                {disastersLoading ? (
                  <View style={styles.centerBox}>
                    <ActivityIndicator accessibilityLabel="Loading public disaster status" />
                  </View>
                ) : disastersError ? (
                  <View style={styles.errorCard}>
                    <Text accessibilityRole="alert" style={styles.errorText}>
                      {disastersError}
                    </Text>
                  </View>
                ) : disasters.length === 0 ? (
                  <View style={styles.emptyCard}>
                    <Text style={styles.emptyTitle}>No active disasters reported.</Text>
                    <Text style={styles.mutedText}>
                      Verified public emergency alerts and updates will appear here.
                    </Text>
                  </View>
                ) : (
                  disasters.map((disaster) => (
                    <DisasterCard
                      disaster={disaster}
                      key={disaster.disasterId}
                      onPress={() => void handleSelectDisaster(disaster.disasterId)}
                      selected={selectedDisaster?.disasterId === disaster.disasterId}
                      showSourceDetail={false}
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
                  placeholder="Search incident updates..."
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
                    <Text style={styles.emptyTitle}>No incident updates available.</Text>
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
