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
import { SplitWorkspace, WIDE_BREAKPOINT } from '../../components/status/SplitWorkspace';
import { StatusTimeline, TeamNotesTimeline } from '../../components/status/StatusTimeline';
import { statusStyles as styles } from '../../components/status/statusStyles';
import {
  computeSampleDerivedStatus,
  extractSampleResponderAssignments,
} from '../../constants/sampleStatusData';
import { useSampleStatus } from '../../context/SampleStatusContext';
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

  const [selectedStatusByIncident, setSelectedStatusByIncident] = useState<Record<number, number>>(
    {},
  );
  const [notesByIncident, setNotesByIncident] = useState<Record<number, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error'; message: string } | null>(
    null,
  );

  const [selectedIncident, setSelectedIncident] = useState<IncidentProgressDetail | null>(null);
  const [timelineLoading, setTimelineLoading] = useState(false);

  const loadAssignments = useCallback(async (): Promise<void> => {
    setLoading(true);
    setErrorText(null);

    if (previewMode) {
      setAssignments(extractSampleResponderAssignments(sampleState, actor.userId));
      setLoading(false);
      return;
    }

    try {
      const response = await getResponderAssignments(actor.userId, actor);
      setAssignments(response.items);
    } catch (error) {
      setAssignments([]);
      setErrorText(getErrorMessage(error, 'Unable to load your assigned incidents.'));
    } finally {
      setLoading(false);
    }
  }, [actor, previewMode, sampleState]);

  const loadTeamStatuses = useCallback(async (): Promise<void> => {
    if (previewMode) {
      setStatusTypes(sampleState.statusTypes);
      return;
    }

    try {
      const response = await getStatusTypes('Team');
      setStatusTypes(response.items);
    } catch {
      setStatusTypes([]);
    }
  }, [previewMode, sampleState.statusTypes]);

  useEffect(() => {
    void loadAssignments();
    void loadTeamStatuses();
  }, [loadAssignments, loadTeamStatuses]);

  const teamStatuses = useMemo(
    () => statusTypes.filter((st) => st.isActive && st.scope === 'Team'),
    [statusTypes],
  );

  const handleOpenTimeline = async (incidentId: number): Promise<void> => {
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
    } catch (error) {
      setFeedback({
        kind: 'error',
        message: getErrorMessage(error, `Unable to load timeline for incident #${incidentId}.`),
      });
    } finally {
      setTimelineLoading(false);
    }
  };

  const handleSaveOperationalStatus = async (incidentId: number): Promise<void> => {
    const chosenStatusId = selectedStatusByIncident[incidentId];
    if (!chosenStatusId) {
      setFeedback({ kind: 'error', message: 'Select a new operational status first.' });
      return;
    }

    const noteText = notesByIncident[incidentId]?.trim() || undefined;
    setSubmitting(true);
    setFeedback(null);

    if (previewMode) {
      const target = sampleState.statusTypes.find((st) => st.id === chosenStatusId);
      const currentIncident = sampleState.incidents[incidentId];
      if (!target || !currentIncident) {
        setSubmitting(false);
        return;
      }

      const now = new Date().toISOString();
      const updatedIncident: IncidentProgressDetail = {
        ...currentIncident,
        currentStatusId: target.id,
        currentStatus: target.name,
        allocations: currentIncident.allocations.map((alloc) =>
          alloc.allocatedToUserId === actor.userId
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
            changedByUserId: actor.userId,
            changedByName: actor.displayName,
          },
        ],
        teamHistory: [
          ...currentIncident.teamHistory,
          {
            historyId: Date.now() + 1,
            teamAllocationId: currentIncident.allocations[0]?.teamAllocationId ?? 5,
            statusName: target.name,
            previousStatus: currentIncident.allocations[0]?.currentTeamStatus ?? null,
            changedByUserId: actor.userId,
            changedByName: actor.displayName,
            changedAt: now,
            notes: noteText ?? null,
          },
        ],
      };

      let derivedSuffix = '';
      setSampleState((prev) => {
        const nextDisasters = { ...prev.disasters };
        if (currentIncident.linkedDisaster) {
          const parent = nextDisasters[currentIncident.linkedDisaster.disasterId];
          if (parent) {
            const updatedChildren = parent.incidents.map((child) =>
              child.incidentId === incidentId ? { ...child, status: target.name } : child,
            );
            const derived = computeSampleDerivedStatus(
              parent.directStatus,
              updatedChildren.map((child) => child.status),
            );
            nextDisasters[parent.disasterId] = {
              ...parent,
              incidents: updatedChildren,
              displayStatus: derived.displayStatus,
              statusSource: derived.statusSource,
              eligibleForClosure: derived.eligibleForClosure,
            };
            derivedSuffix = ` | Parent disaster #${parent.disasterId} is now "${derived.displayStatus}"`;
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

      setNotesByIncident((prev) => ({ ...prev, [incidentId]: '' }));
      setFeedback({
        kind: 'success',
        message: `Incident #${incidentId}: ${currentIncident.currentStatus} -> ${target.name}${derivedSuffix}`,
      });
      setSubmitting(false);
      return;
    }

    try {
      const result = await updateIncidentStatus(
        incidentId,
        { statusId: chosenStatusId, notes: noteText },
        actor,
      );
      const derivedMessage = result.derivedDisasterStatus
        ? ` | Parent disaster #${result.derivedDisasterStatus.disasterId} is now "${result.derivedDisasterStatus.displayStatus}"`
        : '';
      setFeedback({
        kind: 'success',
        message: `Incident #${incidentId}: ${result.previousStatus ?? 'None'} -> ${result.newStatus}${derivedMessage}`,
      });
      setNotesByIncident((prev) => ({ ...prev, [incidentId]: '' }));
      await loadAssignments();
      if (selectedIncident?.incidentId === incidentId) {
        const refreshed = await getIncidentProgress(incidentId, actor);
        setSelectedIncident(refreshed);
      }
    } catch (error) {
      setFeedback({
        kind: 'error',
        message: getErrorMessage(error, 'Failed to update operational status.'),
      });
    } finally {
      setSubmitting(false);
    }
  };

  const completedCount = assignments.filter((item) => {
    const key = item.incidentStatus.trim().toLowerCase();
    return key === 'resolved' || key === 'closed' || key === 'completed';
  }).length;
  const activeCount = assignments.length - completedCount;

  const timelineInspectorNode = timelineLoading ? (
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
      contentContainerStyle={[styles.scrollContent, isWide && styles.scrollContentWide]}
      style={styles.screen}
    >
      <View style={styles.pageContainer}>
        <View style={styles.headerCard}>
          <View style={styles.headerRow}>
            <View style={styles.headerTitleBlock}>
              <Text style={styles.title}>Responder Field Assignments</Text>
              <Text style={styles.subtitle}>
                View incidents assigned to your team and report real-time operational progress
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                setFeedback(null);
                void loadAssignments();
              }}
              style={styles.primaryButton}
            >
              <Text style={styles.primaryButtonText}>Refresh</Text>
            </Pressable>
          </View>

          <View style={styles.metricsRow}>
            <View style={styles.metricBox}>
              <Text style={styles.metricValue}>{assignments.length}</Text>
              <Text style={styles.metricLabel}>Assigned Incidents</Text>
            </View>
            <View style={[styles.metricBox, styles.metricBoxAlert]}>
              <Text style={styles.metricValue}>{activeCount}</Text>
              <Text style={styles.metricLabel}>Active Tasks</Text>
            </View>
            <View style={[styles.metricBox, styles.metricBoxCyan]}>
              <Text style={styles.metricValue}>{completedCount}</Text>
              <Text style={styles.metricLabel}>Resolved / Closed</Text>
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

        <SplitWorkspace
          detail={timelineInspectorNode}
          hasActiveDetail={Boolean(timelineLoading || selectedIncident)}
          master={
            loading ? (
              <View style={styles.centerBox}>
                <ActivityIndicator accessibilityLabel="Loading responder assignments" />
                <Text style={styles.mutedText}>Loading your assigned incidents...</Text>
              </View>
            ) : errorText ? (
              <View style={styles.errorCard}>
                <Text accessibilityRole="alert" style={styles.errorText}>
                  {errorText}
                </Text>
              </View>
            ) : assignments.length === 0 ? (
              <View style={styles.emptyCard}>
                <Text style={styles.emptyTitle}>No assigned incidents.</Text>
                <Text style={styles.mutedText}>
                  You currently have no active emergency tasks allocated to your team.
                </Text>
              </View>
            ) : (
              assignments.map((item) => {
                const chosenStatusId = selectedStatusByIncident[item.incidentId];
                const noteValue = notesByIncident[item.incidentId] ?? '';
                const isSelected = selectedIncident?.incidentId === item.incidentId;

                return (
                  <View
                    key={item.teamAllocationId}
                    style={[styles.card, isSelected && styles.cardSelected]}
                  >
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
                        <StatusBadge
                          label={item.currentTeamStatus}
                          tone={getStatusBadgeTone(item.currentTeamStatus)}
                        />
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
                          const selected = chosenStatusId === st.id;
                          return (
                            <Pressable
                              accessibilityRole="button"
                              key={st.id}
                              onPress={() =>
                                setSelectedStatusByIncident((prev) => ({
                                  ...prev,
                                  [item.incidentId]: st.id,
                                }))
                              }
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
                        onChangeText={(text) =>
                          setNotesByIncident((prev) => ({ ...prev, [item.incidentId]: text }))
                        }
                        placeholder="Field progress note (optional)..."
                        placeholderTextColor="#94A3B8"
                        style={[styles.input, styles.compactTop]}
                        value={noteValue}
                      />
                      <View style={styles.searchRow}>
                        <Pressable
                          accessibilityRole="button"
                          disabled={submitting}
                          onPress={() => void handleSaveOperationalStatus(item.incidentId)}
                          style={styles.accentButton}
                        >
                          <Text style={styles.accentButtonText}>
                            {submitting ? 'Updating...' : 'Save Operational Status'}
                          </Text>
                        </Pressable>
                        <Pressable
                          accessibilityRole="button"
                          onPress={() => void handleOpenTimeline(item.incidentId)}
                          style={styles.secondaryButton}
                        >
                          <Text style={styles.secondaryButtonText}>View Timeline</Text>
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
