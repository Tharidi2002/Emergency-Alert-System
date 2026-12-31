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
import { LiveStatusBadge } from '../../components/status/LiveStatusBadge';
import { SplitWorkspace, WIDE_BREAKPOINT } from '../../components/status/SplitWorkspace';
import { StatusTimeline } from '../../components/status/StatusTimeline';
import { useLiveStatusSync } from '../../hooks/useLiveStatusSync';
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

type CivilianTab = 'disasters' | 'incidents' | 'myReports';

const CLOSED_OR_REJECTED_STATUSES = new Set([
  'closed',
  'resolved',
  'completed',
  'cancelled',
  'rejected',
]);

const HIDDEN_PUBLIC_INCIDENT_STATUSES = new Set([
  'reported',
  'incident recorded',
  'pending',
  'rejected',
  'cancelled',
  'closed',
]);

function isPublicActiveDisaster(disaster: DisasterStatusOverview): boolean {
  if (disaster.eligibleForClosure) {
    return false;
  }
  return !CLOSED_OR_REJECTED_STATUSES.has(disaster.displayStatus.trim().toLowerCase());
}

// M01 verifies by linking the report. Keep the original status in storage.
function civilianStatus(status: string, linked: boolean): string {
  return linked && status.trim().toLowerCase() === 'incident recorded' ? 'Verified' : status;
}

function asCivilianDisaster<T extends DisasterStatusOverview>(item: T): T {
  return {
    ...item,
    displayStatus: civilianStatus(item.displayStatus, item.linkedIncidentCount > 0),
  };
}

function asCivilianReport<T extends IncidentListItem | IncidentProgressDetail>(item: T): T {
  return { ...item, currentStatus: civilianStatus(item.currentStatus, item.linkedDisaster != null) };
}

function isPublicVerifiedIncident(incident: IncidentListItem): boolean {
  return !HIDDEN_PUBLIC_INCIDENT_STATUSES.has(incident.currentStatus.trim().toLowerCase());
}

function ReportAttachments({
  files,
}: {
  files: NonNullable<IncidentProgressDetail['attachments']>;
}): React.JSX.Element {
  return (
    <View className="mt-3.5 gap-2">
      <Text className="text-xs font-extrabold uppercase tracking-wide text-cobalt">
        Attachments ({files.length})
      </Text>
      {files.length === 0 ? (
        <Text className="text-sm text-slate-500">No attachments recorded.</Text>
      ) : null}
      {files.map((file, index) => (
        <View
          className="flex-row flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3"
          key={`${index}-${file.name}`}
        >
          <View className="min-w-[120px] flex-1">
            <Text className="text-sm font-bold text-slate-800">{file.name}</Text>
            <Text className="mt-0.5 text-xs text-slate-500">
              {file.format ? `${file.type} (${file.format})` : file.type}
            </Text>
          </View>
          <Text
            className={`text-xs font-bold ${
              file.status === 'Failed' ? 'text-red-700' :
                file.status === 'Pending' ? 'text-amber-700' : 'text-emerald-700'
            }`}
          >
            {file.status === 'Failed' ? 'Upload failed' : file.status}
          </Text>
        </View>
      ))}
    </View>
  );
}

export function CivilianIncidentProgressScreen({
  actor,
}: RoleStatusScreenProps): React.JSX.Element {
  const { width } = useWindowDimensions();
  const isWide = width >= WIDE_BREAKPOINT;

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

  const [myReports, setMyReports] = useState<IncidentListItem[]>([]);
  const [myReportsLoading, setMyReportsLoading] = useState(false);
  const [myReportsError, setMyReportsError] = useState<string | null>(null);

  const [selectedIncident, setSelectedIncident] = useState<IncidentProgressDetail | null>(null);
  const [incidentLoading, setIncidentLoading] = useState(false);

  const loadDisasters = useCallback(
    async (silent = false): Promise<void> => {
      if (!silent) {
        setDisastersLoading(true);
      }
      setDisastersError(null);

      try {
        const res = await getDisasterStatuses({
          search: searchQuery.trim() || undefined,
          severity: severityFilter === 'All' ? undefined : severityFilter,
        });
        setDisasters(res.items.filter(isPublicActiveDisaster).map(asCivilianDisaster));
      } catch (err) {
        if (!silent) {
          setDisasters([]);
          setDisastersError(getErrorMessage(err, 'Unable to load public disaster status updates.'));
        }
      } finally {
        setDisastersLoading(false);
      }
    },
    [searchQuery, severityFilter],
  );

  const loadIncidents = useCallback(
    async (silent = false): Promise<void> => {
      if (!silent) {
        setIncidentsLoading(true);
      }
      setIncidentsError(null);

      try {
        const res = await getIncidents({
          search: searchQuery.trim() || undefined,
          severity: severityFilter === 'All' ? undefined : severityFilter,
        });
        setIncidents(res.items.map(asCivilianReport).filter(isPublicVerifiedIncident));
      } catch (err) {
        if (!silent) {
          setIncidents([]);
          setIncidentsError(getErrorMessage(err, 'Unable to load incident progress.'));
        }
      } finally {
        setIncidentsLoading(false);
      }
    },
    [searchQuery, severityFilter],
  );

  const loadMyReports = useCallback(
    async (silent = false): Promise<void> => {
      if (!silent) {
        setMyReportsLoading(true);
      }
      setMyReportsError(null);

      try {
        const res = await getIncidents({
          recordedBy: actor.userId,
          search: searchQuery.trim() || undefined,
          severity: severityFilter === 'All' ? undefined : severityFilter,
        });
        setMyReports(res.items.map(asCivilianReport));
      } catch (err) {
        if (!silent) {
          setMyReports([]);
          setMyReportsError(getErrorMessage(err, 'Unable to load your submitted reports.'));
        }
      } finally {
        setMyReportsLoading(false);
      }
    },
    [actor.userId, searchQuery, severityFilter],
  );

  useEffect(() => {
    void loadDisasters();
  }, [loadDisasters]);

  useEffect(() => {
    if (activeTab === 'incidents') {
      void loadIncidents();
    } else if (activeTab === 'myReports') {
      void loadMyReports();
    }
  }, [activeTab, loadIncidents, loadMyReports]);

  const syncFromServer = useCallback((): void => {
    void loadDisasters(true);
    if (activeTab === 'incidents') {
      void loadIncidents(true);
    } else if (activeTab === 'myReports') {
      void loadMyReports(true);
    }
    if (selectedDisaster) {
      void getDisasterStatusById(selectedDisaster.disasterId)
        .then((detail) => setSelectedDisaster(asCivilianDisaster(detail)))
        .catch(() => undefined);
    }
    if (selectedIncident) {
      void getIncidentProgress(selectedIncident.incidentId, actor)
        .then((detail) => setSelectedIncident(asCivilianReport(detail)))
        .catch(() => undefined);
    }
  }, [
    activeTab,
    actor,
    loadDisasters,
    loadIncidents,
    loadMyReports,
    selectedDisaster,
    selectedIncident,
  ]);

  const liveState = useLiveStatusSync(syncFromServer, false);

  const openDisaster = async (disasterId: number): Promise<void> => {
    setDetailLoading(true);

    try {
      const detail = await getDisasterStatusById(disasterId);
      setSelectedDisaster(asCivilianDisaster(detail));
    } catch {
      setSelectedDisaster(null);
    } finally {
      setDetailLoading(false);
    }
  };

  const openIncident = async (incidentId: number): Promise<void> => {
    setIncidentLoading(true);

    try {
      const detail = await getIncidentProgress(incidentId, actor);
      setSelectedIncident(asCivilianReport(detail));
    } catch {
      setSelectedIncident(null);
    } finally {
      setIncidentLoading(false);
    }
  };

  const disasterDetailPanel = detailLoading ? (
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
        <Text className="mt-1 text-sm leading-5 text-slate-700">
          {selectedDisaster.description}
        </Text>
      ) : null}

      <Text className="mb-1.5 mt-3.5 text-xs font-extrabold uppercase tracking-wide text-cobalt">
        Reported Incidents ({selectedDisaster.incidents.length})
      </Text>
      {selectedDisaster.incidents.length === 0 ? (
        <Text className="text-sm text-slate-500">
          Monitoring is underway. No separate field incidents are listed yet.
        </Text>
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
              <StatusBadge
                label={civilianStatus(incident.status, true)}
                tone={getStatusBadgeTone(civilianStatus(incident.status, true))}
              />
            </View>
            <Text className="mt-1 text-xs text-slate-500">
              Severity: {incident.severityLevel} | Tap to track response progress {'->'}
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

  const incidentDetailPanel = incidentLoading ? (
    <InspectorEmptyState
      description="Loading response status and progress timeline."
      loading
      loadingLabel="Loading incident progress"
      title="Loading Incident Progress"
    />
  ) : selectedIncident ? (
    <DetailInspector
      eyebrow={activeTab === 'myReports' ? 'My Report Status' : 'Public Incident Progress'}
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

      <Text className="mt-1.5 text-xs text-slate-500">
        Location: {formatCoordinates(selectedIncident.location)} | Reported:{' '}
        {formatTimestamp(selectedIncident.recordedAt)}
      </Text>

      {activeTab === 'myReports' && selectedIncident.attachments ? (
        <ReportAttachments files={selectedIncident.attachments} />
      ) : null}

      <Text className="mb-1.5 mt-3.5 text-xs font-extrabold uppercase tracking-wide text-cobalt">
        Response Status
      </Text>
      {selectedIncident.allocations.length === 0 ? (
        <Text className="text-sm text-slate-500">Awaiting emergency team deployment.</Text>
      ) : (
        selectedIncident.allocations.map((alloc) => (
          <View
            className="mt-2 rounded-lg border border-slate-300 bg-white p-3"
            key={alloc.teamAllocationId}
          >
            <View className="flex-row flex-wrap items-start justify-between gap-2">
              <Text className="text-sm font-bold text-slate-800">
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
      description={
        activeTab === 'myReports'
          ? 'Select one of your submitted reports on the left to track verification and response progress.'
          : 'Select an incident on the left to view live response status and progress updates.'
      }
      title={activeTab === 'myReports' ? 'Select a Report' : 'Select an Incident'}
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
                Emergency Status & Incident Progress
              </Text>
              <Text className="mt-1 text-xs text-slate-500">
                Public view of verified disasters, active incident progress, and your submitted
                reports
              </Text>
            </View>
            <LiveStatusBadge state={liveState} />
          </View>
        </View>

        <View className="mb-4 flex-row flex-wrap gap-2">
          {(
            [
              { id: 'disasters', label: 'Active Disasters' },
              { id: 'incidents', label: 'Incident Progress' },
              { id: 'myReports', label: 'My Reports' },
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
                  if (tab.id !== activeTab) {
                    setActiveTab(tab.id);
                    setSelectedIncident(null);
                  }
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
                  placeholder="Search active disasters..."
                  searchQuery={searchQuery}
                  severityFilter={severityFilter}
                />
                {disastersLoading ? (
                  <View className="items-center py-7">
                    <ActivityIndicator accessibilityLabel="Loading public disaster status" />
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
                      No active disasters reported.
                    </Text>
                    <Text className="text-sm text-slate-500">
                      Verified public emergency alerts and updates will appear here.
                    </Text>
                  </View>
                ) : (
                  disasters.map((disaster) => (
                    <DisasterCard
                      disaster={disaster}
                      key={disaster.disasterId}
                      onPress={() => void openDisaster(disaster.disasterId)}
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
            detail={incidentDetailPanel}
            hasActiveDetail={Boolean(incidentLoading || selectedIncident)}
            master={
              <>
                <FilterBar
                  onChangeSearch={setSearchQuery}
                  onChangeSeverity={setSeverityFilter}
                  placeholder="Search verified incident updates..."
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
                    <Text className="mb-1 text-base font-bold text-cobalt">
                      No verified incident updates available.
                    </Text>
                    <Text className="text-sm text-slate-500">
                      Verified public incident updates appear here. Check My Reports to track your
                      own submissions.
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

        {activeTab === 'myReports' ? (
          <SplitWorkspace
            detail={incidentDetailPanel}
            hasActiveDetail={Boolean(incidentLoading || selectedIncident)}
            master={
              <>
                <FilterBar
                  onChangeSearch={setSearchQuery}
                  onChangeSeverity={setSeverityFilter}
                  placeholder="Search your submitted reports..."
                  searchQuery={searchQuery}
                  severityFilter={severityFilter}
                />
                {myReportsLoading ? (
                  <View className="items-center py-7">
                    <ActivityIndicator accessibilityLabel="Loading your submitted reports" />
                  </View>
                ) : myReportsError ? (
                  <View className="rounded-xl border border-red-300 bg-red-50 p-3.5">
                    <Text accessibilityRole="alert" className="text-sm font-semibold text-red-700">
                      {myReportsError}
                    </Text>
                  </View>
                ) : myReports.length === 0 ? (
                  <View className="rounded-xl border border-slate-200 bg-white p-5">
                    <Text className="mb-1 text-base font-bold text-cobalt">
                      No reports submitted yet.
                    </Text>
                    <Text className="text-sm text-slate-500">
                      Incident reports you submit will appear here so you can track verification and
                      response progress.
                    </Text>
                  </View>
                ) : (
                  myReports.map((incident) => (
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
