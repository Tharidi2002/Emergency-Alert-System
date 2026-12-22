import axios from 'axios';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  SAMPLE_DISASTER_DETAILS,
  SAMPLE_DISASTERS,
  SAMPLE_INCIDENT_PROGRESS,
  SAMPLE_RESPONDER_ASSIGNMENTS,
  SAMPLE_STATUS_TYPES,
} from '../constants/sampleStatusData';
import {
  getDisasterStatusById,
  getDisasterStatuses,
  getIncidentProgress,
  getResponderAssignments,
  getStatusTypes,
} from '../services/api';
import type {
  Coordinates,
  DisasterStatusDetail,
  DisasterStatusOverview,
  IncidentProgressDetail,
  ResponderAssignmentItem,
  StatusScope,
  StatusTypeItem,
} from '../types/status';

type MonitorTab = 'disasters' | 'incident' | 'responder' | 'catalog';
type ScopeFilter = 'All' | StatusScope;

const SCOPE_OPTIONS: ReadonlyArray<ScopeFilter> = ['All', 'Administrator', 'Authorities', 'Team'];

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

function parsePositiveInteger(value: string): number | null {
  const trimmed = value.trim();
  if (!/^\d+$/.test(trimmed)) {
    return null;
  }
  const parsed = Number(trimmed);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

export function StatusMonitoringScreen(): React.JSX.Element {
  const [activeTab, setActiveTab] = useState<MonitorTab>('disasters');
  const [previewMode, setPreviewMode] = useState(false);

  const [disasters, setDisasters] = useState<DisasterStatusOverview[]>([]);
  const [disastersLoading, setDisastersLoading] = useState(true);
  const [disastersError, setDisastersError] = useState<string | null>(null);

  const [selectedDisaster, setSelectedDisaster] = useState<DisasterStatusDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  const [incidentIdInput, setIncidentIdInput] = useState('');
  const [incidentDetail, setIncidentDetail] = useState<IncidentProgressDetail | null>(null);
  const [incidentLoading, setIncidentLoading] = useState(false);
  const [incidentError, setIncidentError] = useState<string | null>(null);

  const [responderIdInput, setResponderIdInput] = useState('');
  const [assignments, setAssignments] = useState<ResponderAssignmentItem[]>([]);
  const [assignmentsSearched, setAssignmentsSearched] = useState(false);
  const [assignmentsLoading, setAssignmentsLoading] = useState(false);
  const [assignmentsError, setAssignmentsError] = useState<string | null>(null);

  const [scopeFilter, setScopeFilter] = useState<ScopeFilter>('All');
  const [statusTypes, setStatusTypes] = useState<StatusTypeItem[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [catalogError, setCatalogError] = useState<string | null>(null);

  const loadDisasters = useCallback(async (usePreview: boolean): Promise<void> => {
    setDisastersLoading(true);
    setDisastersError(null);
    setSelectedDisaster(null);
    setDetailError(null);

    if (usePreview) {
      setDisasters(SAMPLE_DISASTERS);
      setDisastersLoading(false);
      return;
    }

    try {
      const response = await getDisasterStatuses();
      setDisasters(response.items);
    } catch (error) {
      setDisasters([]);
      setDisastersError(getErrorMessage(error, 'Unable to load disaster statuses.'));
    } finally {
      setDisastersLoading(false);
    }
  }, []);

  const loadStatusCatalog = useCallback(
    async (scope: ScopeFilter, usePreview: boolean): Promise<void> => {
      setCatalogLoading(true);
      setCatalogError(null);

      if (usePreview) {
        const filtered =
          scope === 'All'
            ? SAMPLE_STATUS_TYPES
            : SAMPLE_STATUS_TYPES.filter((item) => item.scope === scope);
        setStatusTypes(filtered);
        setCatalogLoading(false);
        return;
      }

      try {
        const response = await getStatusTypes(scope === 'All' ? undefined : scope);
        setStatusTypes(response.items);
      } catch (error) {
        setStatusTypes([]);
        setCatalogError(getErrorMessage(error, 'Unable to load status catalog.'));
      } finally {
        setCatalogLoading(false);
      }
    },
    [],
  );

  useEffect(() => {
    void loadDisasters(previewMode);
  }, [loadDisasters, previewMode]);

  useEffect(() => {
    if (activeTab === 'catalog') {
      void loadStatusCatalog(scopeFilter, previewMode);
    }
  }, [activeTab, scopeFilter, previewMode, loadStatusCatalog]);

  const handleTogglePreview = (): void => {
    const next = !previewMode;
    setPreviewMode(next);
    setIncidentError(null);
    setAssignmentsError(null);

    if (next) {
      setIncidentIdInput('101');
      setIncidentDetail(SAMPLE_INCIDENT_PROGRESS);
      setResponderIdInput('42');
      setAssignments(SAMPLE_RESPONDER_ASSIGNMENTS);
      setAssignmentsSearched(true);
    } else {
      setIncidentIdInput('');
      setIncidentDetail(null);
      setResponderIdInput('');
      setAssignments([]);
      setAssignmentsSearched(false);
    }
  };

  const handleSelectDisaster = async (disasterId: number): Promise<void> => {
    setDetailLoading(true);
    setDetailError(null);

    if (previewMode) {
      setSelectedDisaster(SAMPLE_DISASTER_DETAILS[disasterId] ?? null);
      setDetailLoading(false);
      return;
    }

    try {
      const detail = await getDisasterStatusById(disasterId);
      setSelectedDisaster(detail);
    } catch (error) {
      setSelectedDisaster(null);
      setDetailError(getErrorMessage(error, `Unable to load disaster #${disasterId}.`));
    } finally {
      setDetailLoading(false);
    }
  };

  const handleLookupIncident = async (rawId: string): Promise<void> => {
    const parsedId = parsePositiveInteger(rawId);
    if (parsedId === null) {
      setIncidentError('Enter a valid positive Incident ID.');
      setIncidentDetail(null);
      return;
    }

    setIncidentLoading(true);
    setIncidentError(null);

    if (previewMode) {
      if (parsedId === SAMPLE_INCIDENT_PROGRESS.incidentId) {
        setIncidentDetail(SAMPLE_INCIDENT_PROGRESS);
      } else {
        setIncidentDetail(null);
        setIncidentError(`Sample preview only includes Incident #${SAMPLE_INCIDENT_PROGRESS.incidentId}.`);
      }
      setIncidentLoading(false);
      return;
    }

    try {
      const detail = await getIncidentProgress(parsedId);
      setIncidentDetail(detail);
    } catch (error) {
      setIncidentDetail(null);
      setIncidentError(getErrorMessage(error, `Unable to load incident #${parsedId}.`));
    } finally {
      setIncidentLoading(false);
    }
  };

  const handleOpenIncidentFromDisaster = (incidentId: number): void => {
    const idText = String(incidentId);
    setIncidentIdInput(idText);
    setActiveTab('incident');
    void handleLookupIncident(idText);
  };

  const handleLookupResponder = async (): Promise<void> => {
    const parsedId = parsePositiveInteger(responderIdInput);
    if (parsedId === null) {
      setAssignmentsError('Enter a valid positive Responder User ID.');
      setAssignments([]);
      setAssignmentsSearched(false);
      return;
    }

    setAssignmentsLoading(true);
    setAssignmentsError(null);
    setAssignmentsSearched(true);

    if (previewMode) {
      setAssignments(parsedId === 42 ? SAMPLE_RESPONDER_ASSIGNMENTS : []);
      setAssignmentsLoading(false);
      return;
    }

    try {
      const response = await getResponderAssignments(parsedId);
      setAssignments(response.items);
    } catch (error) {
      setAssignments([]);
      setAssignmentsError(getErrorMessage(error, 'Unable to load responder assignments.'));
    } finally {
      setAssignmentsLoading(false);
    }
  };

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
                Module 04 read-only operational monitor (BR-10 derived disaster statuses)
              </Text>
            </View>
            <View style={styles.headerActions}>
              <Pressable
                accessibilityRole="button"
                onPress={handleTogglePreview}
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
                onPress={() => void loadDisasters(previewMode)}
                style={styles.primaryButton}
              >
                <Text style={styles.primaryButtonText}>Refresh</Text>
              </Pressable>
            </View>
          </View>

          {previewMode ? (
            <View style={styles.previewBanner}>
              <Text style={styles.previewBannerText}>
                UI Preview Mode: showing sample fixtures only. Database remains untouched.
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
              <Text style={styles.metricLabel}>Ready to Close</Text>
            </View>
          </View>
        </View>

        <View style={styles.tabBar}>
          {(
            [
              { id: 'disasters', label: 'Disasters' },
              { id: 'incident', label: 'Incident' },
              { id: 'responder', label: 'Responder' },
              { id: 'catalog', label: 'Catalog' },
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
                  Connected to the live API. Once disasters and lookup tables are seeded, active
                  cards will appear here automatically.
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
                        #{disaster.disasterId} • {disaster.disasterType} •{' '}
                        {disaster.linkedIncidentCount} linked incident(s)
                      </Text>
                    </View>
                    <View style={styles.badgeGroup}>
                      <View
                        style={[
                          styles.badge,
                          { backgroundColor: disaster.severityColor || '#475569' },
                        ]}
                      >
                        <Text style={styles.badgeLightText}>{disaster.severityLevel}</Text>
                      </View>
                      <View
                        style={[
                          styles.badge,
                          disaster.eligibleForClosure
                            ? styles.closureBadge
                            : styles.statusBadge,
                        ]}
                      >
                        <Text
                          style={
                            disaster.eligibleForClosure
                              ? styles.closureBadgeText
                              : styles.statusBadgeText
                          }
                        >
                          {disaster.displayStatus}
                        </Text>
                      </View>
                    </View>
                  </View>

                  {disaster.description ? (
                    <Text style={styles.bodyText}>{disaster.description}</Text>
                  ) : null}

                  <View style={styles.metaFooter}>
                    <Text style={styles.metaChip}>
                      Source:{' '}
                      {disaster.statusSource === 'derived'
                        ? 'Derived from incidents'
                        : 'Direct admin status'}
                    </Text>
                    <Text style={styles.metaChip}>
                      Location: {formatCoordinates(disaster.location)}
                    </Text>
                    {disaster.eligibleForClosure ? (
                      <Text style={styles.closureNote}>Ready to Close</Text>
                    ) : null}
                  </View>
                </Pressable>
              ))
            )}

            {detailLoading ? (
              <View style={styles.centerBox}>
                <ActivityIndicator accessibilityLabel="Loading linked incidents" />
              </View>
            ) : detailError ? (
              <View style={styles.errorCard}>
                <Text accessibilityRole="alert" style={styles.errorText}>
                  {detailError}
                </Text>
              </View>
            ) : selectedDisaster ? (
              <View style={styles.detailPanel}>
                <Text style={styles.sectionHeading}>
                  Linked Incidents for {selectedDisaster.disasterName}
                </Text>
                {selectedDisaster.incidents.length === 0 ? (
                  <Text style={styles.mutedText}>
                    No linked incidents. Disaster status is managed directly by an administrator.
                  </Text>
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
                        <View style={[styles.badge, styles.statusBadge]}>
                          <Text style={styles.statusBadgeText}>{incident.status}</Text>
                        </View>
                      </View>
                      <Text style={styles.cardMeta}>
                        Incident #{incident.incidentId} • Severity: {incident.severityLevel} • Tap
                        to view timeline
                      </Text>
                    </Pressable>
                  ))
                )}
              </View>
            ) : null}
          </View>
        ) : null}

        {activeTab === 'incident' ? (
          <View style={styles.section}>
            <View style={styles.searchRow}>
              <TextInput
                keyboardType="numeric"
                onChangeText={setIncidentIdInput}
                placeholder="Enter Incident ID (e.g. 101)"
                placeholderTextColor="#94A3B8"
                style={styles.input}
                value={incidentIdInput}
              />
              <Pressable
                accessibilityRole="button"
                onPress={() => void handleLookupIncident(incidentIdInput)}
                style={styles.primaryButton}
              >
                <Text style={styles.primaryButtonText}>Track Incident</Text>
              </Pressable>
            </View>

            {incidentLoading ? (
              <View style={styles.centerBox}>
                <ActivityIndicator accessibilityLabel="Loading incident progress" />
              </View>
            ) : incidentError ? (
              <View style={styles.errorCard}>
                <Text accessibilityRole="alert" style={styles.errorText}>
                  {incidentError}
                </Text>
              </View>
            ) : incidentDetail ? (
              <View style={styles.detailPanel}>
                <View style={styles.cardHeader}>
                  <View style={styles.cardTitleGroup}>
                    <Text style={styles.cardTitle}>{incidentDetail.name}</Text>
                    <Text style={styles.cardMeta}>
                      Incident #{incidentDetail.incidentId} • {incidentDetail.disasterType} •{' '}
                      {incidentDetail.severityLevel}
                    </Text>
                  </View>
                  <View style={[styles.badge, styles.statusBadge]}>
                    <Text style={styles.statusBadgeText}>{incidentDetail.currentStatus}</Text>
                  </View>
                </View>

                {incidentDetail.description ? (
                  <Text style={styles.bodyText}>{incidentDetail.description}</Text>
                ) : null}

                <Text style={styles.cardMeta}>
                  Linked Disaster:{' '}
                  {incidentDetail.linkedDisaster
                    ? `${incidentDetail.linkedDisaster.disasterName} (#${incidentDetail.linkedDisaster.disasterId})`
                    : 'Not linked yet'}
                </Text>
                <Text style={styles.cardMeta}>
                  Location: {formatCoordinates(incidentDetail.location)} • Recorded:{' '}
                  {formatTimestamp(incidentDetail.recordedAt)}
                </Text>

                <Text style={styles.sectionHeading}>Assigned Responders</Text>
                {incidentDetail.allocations.length === 0 ? (
                  <Text style={styles.mutedText}>No response teams allocated yet.</Text>
                ) : (
                  incidentDetail.allocations.map((allocation) => (
                    <View key={allocation.teamAllocationId} style={styles.subCard}>
                      <Text style={styles.subCardTitle}>
                        {allocation.responderName ?? `Responder #${allocation.allocatedToUserId}`}
                      </Text>
                      <Text style={styles.cardMeta}>
                        Allocation: {allocation.allocationStatus} • Team Status:{' '}
                        {allocation.currentTeamStatus}
                      </Text>
                    </View>
                  ))
                )}

                <Text style={styles.sectionHeading}>Status Timeline</Text>
                {incidentDetail.history.length === 0 ? (
                  <Text style={styles.mutedText}>No status transitions recorded yet.</Text>
                ) : (
                  incidentDetail.history.map((entry) => (
                    <View key={entry.historyId} style={styles.timelineItem}>
                      <Text style={styles.subCardTitle}>
                        {entry.previousStatus
                          ? `${entry.previousStatus} -> ${entry.statusName}`
                          : `Initial: ${entry.statusName}`}
                      </Text>
                      <Text style={styles.cardMeta}>
                        Scope: {entry.statusScope} • By:{' '}
                        {entry.changedByName ?? `User #${entry.changedByUserId}`}
                      </Text>
                      <Text style={styles.cardMeta}>{formatTimestamp(entry.effectedAt)}</Text>
                    </View>
                  ))
                )}
              </View>
            ) : (
              <View style={styles.emptyCard}>
                <Text style={styles.emptyTitle}>Track an Incident</Text>
                <Text style={styles.mutedText}>
                  Enter an Incident ID above—or select a linked incident from the Disasters tab—to
                  inspect live progress and status history.
                </Text>
              </View>
            )}
          </View>
        ) : null}

        {activeTab === 'responder' ? (
          <View style={styles.section}>
            <View style={styles.searchRow}>
              <TextInput
                keyboardType="numeric"
                onChangeText={setResponderIdInput}
                placeholder="Enter Responder User ID (e.g. 42)"
                placeholderTextColor="#94A3B8"
                style={styles.input}
                value={responderIdInput}
              />
              <Pressable
                accessibilityRole="button"
                onPress={() => void handleLookupResponder()}
                style={styles.primaryButton}
              >
                <Text style={styles.primaryButtonText}>Load Assignments</Text>
              </Pressable>
            </View>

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
            ) : assignments.length > 0 ? (
              assignments.map((item) => (
                <View key={item.teamAllocationId} style={styles.card}>
                  <View style={styles.cardHeader}>
                    <View style={styles.cardTitleGroup}>
                      <Text style={styles.cardTitle}>{item.incidentName}</Text>
                      <Text style={styles.cardMeta}>
                        Incident #{item.incidentId} • {item.disasterType} • {item.severityLevel}
                      </Text>
                    </View>
                    <View style={[styles.badge, styles.statusBadge]}>
                      <Text style={styles.statusBadgeText}>{item.currentTeamStatus}</Text>
                    </View>
                  </View>
                  {item.description ? <Text style={styles.bodyText}>{item.description}</Text> : null}
                  <Text style={styles.cardMeta}>
                    Allocation: {item.allocationStatus} • Incident Status: {item.incidentStatus}
                  </Text>
                  <Text style={styles.cardMeta}>
                    Location: {formatCoordinates(item.location)}
                  </Text>
                </View>
              ))
            ) : assignmentsSearched ? (
              <View style={styles.emptyCard}>
                <Text style={styles.emptyTitle}>No assignments found.</Text>
                <Text style={styles.mutedText}>
                  This responder currently has no active incident allocations.
                </Text>
              </View>
            ) : (
              <View style={styles.emptyCard}>
                <Text style={styles.emptyTitle}>Responder Assignment Queue</Text>
                <Text style={styles.mutedText}>
                  Enter a responder user ID to view assigned incidents, severity, and team status.
                </Text>
              </View>
            )}
          </View>
        ) : null}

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
            ) : statusTypes.length === 0 ? (
              <View style={styles.emptyCard}>
                <Text style={styles.emptyTitle}>No active status types configured.</Text>
                <Text style={styles.mutedText}>
                  The status_types table currently has 0 rows for this filter.
                </Text>
              </View>
            ) : (
              statusTypes.map((statusType) => (
                <View key={statusType.id} style={styles.subCard}>
                  <View style={styles.cardHeader}>
                    <Text style={styles.subCardTitle}>{statusType.name}</Text>
                    <View style={[styles.badge, styles.statusBadge]}>
                      <Text style={styles.statusBadgeText}>{statusType.scope}</Text>
                    </View>
                  </View>
                  <Text style={styles.cardMeta}>Status ID #{statusType.id} • Active</Text>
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
    maxWidth: 920,
    width: '100%',
  },
  headerCard: {
    backgroundColor: '#FFFFFF',
    borderColor: '#E2E8F0',
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 16,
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
    marginBottom: 16,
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
  section: {
    gap: 12,
  },
  sectionHeading: {
    color: '#0F172A',
    fontSize: 15,
    fontWeight: '700',
    marginBottom: 6,
    marginTop: 10,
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
    marginTop: 3,
  },
  bodyText: {
    color: '#334155',
    fontSize: 14,
    marginTop: 8,
  },
  badgeGroup: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  badge: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  badgeLightText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
  statusBadge: {
    backgroundColor: '#E0F2FE',
  },
  statusBadgeText: {
    color: '#0369A1',
    fontSize: 11,
    fontWeight: '700',
  },
  closureBadge: {
    backgroundColor: '#DCFCE7',
  },
  closureBadgeText: {
    color: '#15803D',
    fontSize: 11,
    fontWeight: '700',
  },
  closureNote: {
    color: '#15803D',
    fontSize: 12,
    fontWeight: '700',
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