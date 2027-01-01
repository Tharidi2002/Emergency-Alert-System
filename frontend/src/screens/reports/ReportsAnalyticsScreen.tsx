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
import {
  CategoryGroupedChart,
  ResponseTimeBarChart,
  SeverityDistributionChart,
  TrendColumnChart,
} from '../../components/reports/AnalyticsCharts';
import { SelectBox } from '../../components/reports/SelectBox';
import { LiveStatusBadge } from '../../components/status/LiveStatusBadge';
import { useLiveStatusSync } from '../../hooks/useLiveStatusSync';
import { downloadReportExport, getAnalyticsDashboard } from '../../services/reportsApi';
import type {
  AnalyticsDashboardResponse,
  ReportFilters,
  ReportType,
} from '../../types/reports';
import type { ActorSession } from '../../types/status';
import { saveBlobFile } from '../../utils/fileDownload';
import {
  formatCoordinates,
  formatTimestamp,
  getErrorMessage,
  getSeverityColor,
  getStatusBadgeTone,
} from '../../utils/statusFormatters';

export interface ReportsAnalyticsScreenProps {
  actor: ActorSession;
}

type ReportTab = 'overview' | 'response' | 'resources' | 'regions' | 'records';
type PeriodPreset = 'all' | '7d' | '30d' | '90d' | 'custom';

const PERIOD_OPTIONS = [
  { value: 'all', label: 'All Time' },
  { value: '7d', label: 'Last 7 Days' },
  { value: '30d', label: 'Last 30 Days' },
  { value: '90d', label: 'Last 90 Days' },
  { value: 'custom', label: 'Custom Range' },
];

const EXPORT_SCOPES = [
  { value: 'summary', label: 'Disaster & Event Summary' },
  { value: 'categories', label: 'Categories & Severity' },
  { value: 'response-times', label: 'Response Times' },
  { value: 'regions', label: 'Affected Regions' },
  { value: 'incidents', label: 'Incident Records' },
  { value: 'resources', label: 'Resource Utilisation' },
];

function daysAgoIso(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() - days);
  return date.toISOString().slice(0, 10);
}

function formatMinutes(value: number | null): string {
  if (value === null) {
    return 'N/A';
  }
  if (value >= 60) {
    const hrs = Math.floor(value / 60);
    const mins = Math.round(value % 60);
    return `${hrs}h ${mins}m`;
  }
  return `${value} min`;
}

export function ReportsAnalyticsScreen({
  actor,
}: ReportsAnalyticsScreenProps): React.JSX.Element {
  const { width } = useWindowDimensions();
  const isWide = width >= 960;

  const isAuthorized = actor.role === 'Administrator' || actor.role === 'Government_Officer';

  const [activeTab, setActiveTab] = useState<ReportTab>('overview');
  const [periodPreset, setPeriodPreset] = useState<PeriodPreset>('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [severityFilter, setSeverityFilter] = useState('All');
  const [regionFilter, setRegionFilter] = useState('All');
  const [exportType, setExportType] = useState<ReportType>('summary');

  const [report, setReport] = useState<AnalyticsDashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [exporting, setExporting] = useState<'csv' | 'pdf' | null>(null);
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error'; message: string } | null>(
    null,
  );

  const activeFilters = useMemo<ReportFilters>(() => {
    let from: string | undefined;
    let to: string | undefined;

    if (periodPreset === '7d') {
      from = daysAgoIso(6);
      to = new Date().toISOString().slice(0, 10);
    } else if (periodPreset === '30d') {
      from = daysAgoIso(29);
      to = new Date().toISOString().slice(0, 10);
    } else if (periodPreset === '90d') {
      from = daysAgoIso(89);
      to = new Date().toISOString().slice(0, 10);
    } else if (periodPreset === 'custom') {
      from = fromDate.trim() || undefined;
      to = toDate.trim() || undefined;
    }

    return {
      from,
      to,
      category: categoryFilter === 'All' ? undefined : categoryFilter,
      severity: severityFilter === 'All' ? undefined : severityFilter,
      region: regionFilter === 'All' ? undefined : regionFilter,
    };
  }, [categoryFilter, fromDate, periodPreset, regionFilter, severityFilter, toDate]);

  const loadAnalytics = useCallback(
    async (silent = false): Promise<void> => {
      if (!isAuthorized) {
        setLoading(false);
        return;
      }
      if (!silent) {
        setLoading(true);
      }
      setErrorText(null);

      try {
        const data = await getAnalyticsDashboard(activeFilters, actor);
        setReport(data);
      } catch (err) {
        if (!silent) {
          setReport(null);
          setErrorText(getErrorMessage(err, 'Unable to load analytics dashboard.'));
        }
      } finally {
        setLoading(false);
      }
    },
    [activeFilters, actor, isAuthorized],
  );

  useEffect(() => {
    void loadAnalytics();
  }, [loadAnalytics]);

  const syncFromServer = useCallback((): void => {
    void loadAnalytics(true);
  }, [loadAnalytics]);

  const liveState = useLiveStatusSync(syncFromServer, !isAuthorized);

  const handleExport = async (format: 'csv' | 'pdf'): Promise<void> => {
    setExporting(format);
    setFeedback(null);

    try {
      const { blob, filename } = await downloadReportExport(format, exportType, activeFilters, actor);
      const downloaded = saveBlobFile(blob, filename);
      if (downloaded) {
        setFeedback({
          kind: 'success',
          message: `${format.toUpperCase()} report downloaded: ${filename}`,
        });
      } else {
        setFeedback({
          kind: 'error',
          message: `Report generated (${filename}), but direct ${format.toUpperCase()} file download is only supported in the web browser.`,
        });
      }
    } catch (err) {
      setFeedback({
        kind: 'error',
        message: getErrorMessage(
          err,
          'No matching records found for the selected criteria.',
        ),
      });
    } finally {
      setExporting(null);
    }
  };

  if (!isAuthorized) {
    return (
      <View className="flex-1 items-center justify-center bg-[#EDF2F7] p-6">
        <View className="w-full max-w-[520px] rounded-xl border border-slate-200 bg-white p-6">
          <Text className="text-lg font-extrabold text-cobalt">Access Restricted</Text>
          <Text className="mt-2 text-sm leading-5 text-slate-600">
            Reporting and analytical exports are available only to Administrators and Government
            Officers.
          </Text>
        </View>
      </View>
    );
  }

  const categoryOptions = ['All', ...(report?.filterOptions.categories ?? [])].map((item) => ({
    value: item,
    label: item === 'All' ? 'All Categories' : item,
  }));

  const severityOptions = [
    'All',
    ...(report?.filterOptions.severities ?? ['High', 'Medium', 'Low']),
  ].map((item) => ({
    value: item,
    label: item === 'All' ? 'All Severities' : item,
  }));

  const regionOptions = ['All', ...(report?.filterOptions.regions ?? [])].map((item) => ({
    value: item,
    label: item === 'All' ? 'All Regions' : item,
  }));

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
        {/* Header & KPI Summary */}
        <View className="mb-4 rounded-xl border border-slate-200 bg-white p-5">
          <View className="flex-row flex-wrap items-start justify-between gap-3">
            <View className="min-w-[240px] shrink">
              <Text className="text-xl font-extrabold text-cobalt">
                Disaster Reporting & Analytics
              </Text>
              <Text className="mt-1 text-xs text-slate-500">
                Historical disaster trends, response-time performance, affected regions, and report
                exports
              </Text>
            </View>
            <LiveStatusBadge state={liveState} />
          </View>

          <View className="mt-4 flex-row flex-wrap gap-3">
            <View className="min-w-[150px] flex-1 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
              <Text className="text-2xl font-extrabold text-cobalt">
                {report?.summary.totalDisasters ?? 0}
              </Text>
              <Text className="mt-0.5 text-xs font-semibold text-slate-500">Total Disasters</Text>
            </View>
            <View className="min-w-[150px] flex-1 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
              <Text className="text-2xl font-extrabold text-cobalt">
                {report?.summary.totalIncidents ?? 0}
              </Text>
              <Text className="mt-0.5 text-xs font-semibold text-slate-500">Total Incidents</Text>
            </View>
            <View className="min-w-[150px] flex-1 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
              <Text className="text-2xl font-extrabold text-cobalt">
                {formatMinutes(report?.summary.avgDispatchMinutes ?? null)}
              </Text>
              <Text className="mt-0.5 text-xs font-semibold text-slate-500">Avg Dispatch Time</Text>
            </View>
            <View className="min-w-[150px] flex-1 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
              <Text className="text-2xl font-extrabold text-cobalt">
                {formatMinutes(report?.summary.avgResolutionMinutes ?? null)}
              </Text>
              <Text className="mt-0.5 text-xs font-semibold text-slate-500">
                Avg Resolution Time
              </Text>
            </View>
          </View>
        </View>

        {/* Modern Combo Box Filter & Export Toolbar */}
        <View className="mb-4 gap-4 rounded-xl border border-slate-200 bg-white p-5">
          <View className="flex-row flex-wrap items-center justify-between gap-2">
            <Text className="text-xs font-extrabold uppercase tracking-wide text-cobalt">
              Filters & Report Export
            </Text>
            <Pressable
              accessibilityRole="button"
              className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5"
              onPress={() => {
                setPeriodPreset('all');
                setFromDate('');
                setToDate('');
                setCategoryFilter('All');
                setSeverityFilter('All');
                setRegionFilter('All');
                setFeedback(null);
              }}
            >
              <Text className="text-xs font-semibold text-slate-700">Reset Filters</Text>
            </Pressable>
          </View>

          {/* 4 Combo Boxes */}
          <View className="flex-row flex-wrap gap-3">
            <SelectBox
              label="Reporting Period"
              onChange={(val) => setPeriodPreset(val as PeriodPreset)}
              options={PERIOD_OPTIONS}
              value={periodPreset}
            />
            <SelectBox
              label="Category"
              onChange={setCategoryFilter}
              options={categoryOptions}
              value={categoryFilter}
            />
            <SelectBox
              label="Severity"
              onChange={setSeverityFilter}
              options={severityOptions}
              value={severityFilter}
            />
            <SelectBox
              label="Region"
              onChange={setRegionFilter}
              options={regionOptions}
              value={regionFilter}
            />
          </View>

          {periodPreset === 'custom' ? (
            <View className="flex-row flex-wrap gap-3">
              <View className="min-w-[180px] flex-1">
                <Text className="mb-1 text-xs font-semibold text-slate-600">
                  From Date (YYYY-MM-DD)
                </Text>
                <TextInput
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800"
                  onChangeText={setFromDate}
                  placeholder="2026-01-01"
                  placeholderTextColor="#94A3B8"
                  value={fromDate}
                />
              </View>
              <View className="min-w-[180px] flex-1">
                <Text className="mb-1 text-xs font-semibold text-slate-600">
                  To Date (YYYY-MM-DD)
                </Text>
                <TextInput
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800"
                  onChangeText={setToDate}
                  placeholder="2026-12-31"
                  placeholderTextColor="#94A3B8"
                  value={toDate}
                />
              </View>
            </View>
          ) : null}

          {/* Export Combo Box + Buttons */}
          <View className="flex-row flex-wrap items-end justify-between gap-3 border-t border-slate-200 pt-3.5">
            <View className="min-w-[240px] max-w-[360px] flex-1">
              <SelectBox
                label="Report Dataset to Export"
                onChange={(val) => setExportType(val as ReportType)}
                options={EXPORT_SCOPES}
                value={exportType}
              />
            </View>

            <View className="flex-row flex-wrap gap-2">
              <Pressable
                accessibilityRole="button"
                className="rounded-lg bg-alertOrange px-4 py-2.5"
                disabled={exporting !== null}
                onPress={() => void handleExport('pdf')}
              >
                <Text className="text-xs font-bold text-white">
                  {exporting === 'pdf' ? 'Generating PDF...' : 'Generate PDF Report'}
                </Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                className="rounded-lg bg-cobalt px-4 py-2.5"
                disabled={exporting !== null}
                onPress={() => void handleExport('csv')}
              >
                <Text className="text-xs font-bold text-white">
                  {exporting === 'csv' ? 'Exporting CSV...' : 'Export CSV'}
                </Text>
              </Pressable>
            </View>
          </View>
        </View>

        {feedback ? (
          <View
            className={`mb-3.5 rounded-xl border px-4 py-2.5 ${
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

        {/* Section Tabs */}
        <View className="mb-4 flex-row flex-wrap gap-2">
          {(
            [
              { id: 'overview', label: 'Trends & Breakdown' },
              { id: 'response', label: 'Response Times' },
              { id: 'resources', label: 'Resource Utilisation' },
              { id: 'regions', label: 'Affected Regions' },
              { id: 'records', label: 'Historical Records' },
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
                onPress={() => setActiveTab(tab.id)}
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

        {loading ? (
          <View className="items-center gap-2 rounded-xl border border-slate-200 bg-white py-10">
            <ActivityIndicator accessibilityLabel="Loading analytics" color="#0c2742" />
            <Text className="text-sm text-slate-500">Loading analytical report...</Text>
          </View>
        ) : errorText ? (
          <View className="rounded-xl border border-red-300 bg-red-50 p-4">
            <Text accessibilityRole="alert" className="text-sm font-semibold text-red-700">
              {errorText}
            </Text>
          </View>
        ) : !report ||
          (activeTab !== 'resources' && report.summary.totalDisasters === 0 && report.summary.totalIncidents === 0) ||
          (activeTab === 'resources' && (report.resources?.totalRegisteredTeams ?? 0) === 0 && (report.resources?.totalAllocations ?? 0) === 0) ? (
          <View className="rounded-xl border border-slate-200 bg-white p-6">
            <Text className="text-base font-bold text-cobalt">
              No matching records found for the selected criteria.
            </Text>
            <Text className="mt-1 text-sm text-slate-500">
              Try expanding the reporting period or clearing category, severity, or region filters.
            </Text>
          </View>
        ) : (
          <>
            {/* Trends & Breakdown Graphs */}
            {activeTab === 'overview' ? (
              <View className="gap-4">
                <TrendColumnChart trends={report.trends} />
                <View className={isWide ? 'flex-row gap-4' : 'gap-4'}>
                  <CategoryGroupedChart items={report.byCategory} />
                  <SeverityDistributionChart items={report.bySeverity} />
                </View>
              </View>
            ) : null}

            {/* Response Times Tab */}
            {activeTab === 'response' ? (
              <View className="gap-4">
                <ResponseTimeBarChart report={report.responseTimes} />
                <Text className="text-xs text-slate-600">
                  Verification uses the first recorded verification or, if missing, the disaster
                  link time as an estimate. Dispatch uses the first recorded dispatch. Missing
                  times are excluded from averages.
                </Text>

                <View className="gap-2.5 rounded-xl border border-slate-200 bg-white p-4">
                  <Text className="text-sm font-extrabold text-cobalt">
                    Incident Response Breakdown ({report.responseTimes.records.length})
                  </Text>
                  {report.responseTimes.records.map((item) => (
                    <View
                      className="rounded-lg border border-slate-200 bg-slate-50 p-3"
                      key={item.incidentId}
                    >
                      <View className="flex-row flex-wrap items-start justify-between gap-2">
                        <View className="shrink">
                          <Text className="text-sm font-bold text-slate-800">{item.name}</Text>
                          <Text className="mt-0.5 text-xs text-slate-500">
                            Incident #{item.incidentId} | {item.category} | {item.regionName}
                          </Text>
                        </View>
                        <StatusBadge
                          label={item.status}
                          tone={getStatusBadgeTone(item.status)}
                        />
                      </View>
                      <Text className="mt-2 text-xs text-slate-600">
                        Verify: {formatMinutes(item.verificationMinutes)} | Dispatch:{' '}
                        {formatMinutes(item.dispatchMinutes)} | Resolve:{' '}
                        {formatMinutes(item.resolutionMinutes)}
                      </Text>
                    </View>
                  ))}
                </View>
              </View>
            ) : null}

            {/* Resource Utilisation Tab */}
            {activeTab === 'resources' ? (
              <View className="gap-4">
                <View className="flex-row flex-wrap gap-3">
                  <View className="min-w-[155px] flex-1 rounded-xl border border-slate-200 bg-white p-4">
                    <Text className="text-xs font-semibold uppercase text-slate-500">
                      Period Utilisation
                    </Text>
                    <Text className="mt-1 text-2xl font-extrabold text-cobalt">
                      {report.resources.utilisationRatePercent}%
                    </Text>
                    <Text className="mt-0.5 text-xs text-slate-500">
                      {report.resources.deployedTeams} deployed in period / {report.resources.totalRegisteredTeams} registered
                    </Text>
                  </View>
                  <View className="min-w-[155px] flex-1 rounded-xl border border-slate-200 bg-white p-4">
                    <Text className="text-xs font-semibold uppercase text-slate-500">
                      Currently Active Teams
                    </Text>
                    <Text className="mt-1 text-2xl font-extrabold text-cobalt">
                      {report.resources.currentlyDeployedTeams}
                    </Text>
                    <Text className="mt-0.5 text-xs text-slate-500">
                      {report.resources.activeUtilisationRatePercent}% active now | {report.resources.availableTeams} available
                    </Text>
                    <Text className="text-xs text-slate-500">
                      Current availability across all dates, categories and regions
                    </Text>
                  </View>
                  <View className="min-w-[155px] flex-1 rounded-xl border border-slate-200 bg-white p-4">
                    <Text className="text-xs font-semibold uppercase text-slate-500">
                      Team Dispatches
                    </Text>
                    <Text className="mt-1 text-2xl font-extrabold text-cobalt">
                      {report.resources.totalDispatches}
                    </Text>
                    <Text className="mt-0.5 text-xs text-slate-500">
                      {report.resources.activeDispatches} active | {report.resources.completedDispatches} completed | {report.resources.releasedDispatches} released
                    </Text>
                  </View>
                  <View className="min-w-[155px] flex-1 rounded-xl border border-slate-200 bg-white p-4">
                    <Text className="text-xs font-semibold uppercase text-slate-500">
                      Authority Allocations
                    </Text>
                    <Text className="mt-1 text-2xl font-extrabold text-cobalt">
                      {report.resources.totalAllocations}
                    </Text>
                    <Text className="mt-0.5 text-xs text-slate-500">
                      {report.resources.activeAllocations} active | {report.resources.idleTeams} idle in period
                    </Text>
                  </View>
                </View>

                <View className="gap-3 rounded-xl border border-slate-200 bg-white p-4">
                  <Text className="text-sm font-extrabold text-cobalt">
                    Authority Resource Breakdown ({report.resources.byAuthority.length})
                  </Text>
                  {report.resources.byAuthority.length === 0 ? (
                    <Text className="text-sm text-slate-500">
                      No authority allocations or registered teams match the current filters.
                    </Text>
                  ) : (
                    report.resources.byAuthority.map((auth) => (
                      <View
                        className="rounded-lg border border-slate-200 bg-slate-50 p-3.5"
                        key={`${auth.authorityTypeId ?? 'none'}-${auth.authorityName}`}
                      >
                        <View className="flex-row flex-wrap items-center justify-between gap-2">
                          <Text className="text-sm font-bold text-slate-800">
                            {auth.authorityName}
                          </Text>
                          <Text className="text-xs font-extrabold text-cobalt">
                            {auth.utilisationRatePercent}% utilised
                          </Text>
                        </View>
                        <View className="mt-2 h-2 overflow-hidden rounded-full bg-slate-200">
                          <View
                            className="h-full rounded-full bg-cobalt"
                            style={{ width: `${Math.min(100, Math.max(0, auth.utilisationRatePercent))}%` }}
                          />
                        </View>
                        <Text className="mt-2 text-xs text-slate-500">
                          Active now: {auth.currentlyDeployedTeams} ({auth.availableTeams} available) | Period deployed:{' '}
                          {auth.deployedTeams}/{auth.registeredTeams} | Dispatches: {auth.dispatchCount} ({auth.activeDispatches} active,{' '}
                          {auth.completedDispatches} completed, {auth.releasedDispatches} released)
                        </Text>
                      </View>
                    ))
                  )}
                </View>

                <View className="gap-3 rounded-xl border border-slate-200 bg-white p-4">
                  <Text className="text-sm font-extrabold text-cobalt">
                    Response Team Workload ({report.resources.teams.length})
                  </Text>
                  {report.resources.teams.length === 0 ? (
                    <Text className="text-sm text-slate-500">
                      No emergency response teams recorded for this scope.
                    </Text>
                  ) : (
                    report.resources.teams.map((team) => (
                      <View
                        className="rounded-lg border border-slate-200 bg-slate-50 p-3.5"
                        key={team.responderUserId}
                      >
                        <View className="flex-row flex-wrap items-center justify-between gap-2">
                          <View className="shrink">
                            <Text className="text-sm font-bold text-slate-800">
                              {team.responderName}
                            </Text>
                            <Text className="mt-0.5 text-xs text-slate-500">
                              {team.authorityName}
                            </Text>
                          </View>
                          <StatusBadge
                            label={team.latestStatus}
                            tone={getStatusBadgeTone(team.latestStatus)}
                          />
                        </View>
                        <Text className="mt-2 text-xs text-slate-600">
                          Dispatches: {team.totalAssignments} | Active: {team.activeAssignments} |{' '}
                          Completed: {team.completedAssignments} | Released: {team.releasedAssignments} | Avg Handling:{' '}
                          {formatMinutes(team.avgHandlingMinutes)}
                        </Text>
                      </View>
                    ))
                  )}
                </View>
              </View>
            ) : null}

            {/* Affected Regions Tab */}
            {activeTab === 'regions' ? (
              <View className="gap-3 rounded-xl border border-slate-200 bg-white p-4">
                <Text className="text-sm font-extrabold text-cobalt">
                  Geographical & Affected Regions ({report.regions.length})
                </Text>
                {report.regions.map((item) => (
                  <View
                    className="rounded-lg border border-slate-200 bg-slate-50 p-3.5"
                    key={item.regionName}
                  >
                    <View className="flex-row flex-wrap items-start justify-between gap-2">
                      <View className="shrink">
                        <Text className="text-base font-bold text-slate-800">
                          {item.regionName}
                        </Text>
                        <Text className="mt-1 text-xs text-slate-500">
                          {item.disasterCount} disaster(s) | {item.incidentCount} incident(s) |
                          Location: {formatCoordinates(item.coordinates)}
                        </Text>
                      </View>
                      <StatusBadge
                        label={`Peak: ${item.highestSeverity}`}
                        tone={
                          item.highestSeverity.toLowerCase() === 'high'
                            ? 'danger'
                            : item.highestSeverity.toLowerCase() === 'medium'
                              ? 'warning'
                              : 'success'
                        }
                      />
                    </View>
                  </View>
                ))}
              </View>
            ) : null}

            {/* Historical Records Tab (shows both Disasters and Incidents) */}
            {activeTab === 'records' ? (
              <View className="gap-4">
                <View className="gap-3 rounded-xl border border-slate-200 bg-white p-4">
                  <Text className="text-sm font-extrabold text-cobalt">
                    Historical Disaster Records ({report.disasters.length})
                  </Text>
                  {report.disasters.length === 0 ? (
                    <Text className="text-sm text-slate-500">
                      No classified disaster records match the current filters yet.
                    </Text>
                  ) : (
                    report.disasters.map((item) => (
                      <View
                        className="rounded-lg border border-slate-200 bg-slate-50 p-3.5"
                        key={item.disasterId}
                      >
                        <View className="flex-row flex-wrap items-start justify-between gap-2">
                          <View className="shrink">
                            <Text className="text-base font-bold text-slate-800">
                              {item.disasterName}
                            </Text>
                            <Text className="mt-1 text-xs text-slate-500">
                              Disaster #{item.disasterId} | {item.category} | {item.regionName} |{' '}
                              {item.linkedIncidentCount} linked incident(s)
                            </Text>
                          </View>
                          <View className="flex-row flex-wrap items-center gap-1.5">
                            <StatusBadge
                              customBackground={getSeverityColor(item.severity, item.severityColor)}
                              label={item.severity}
                            />
                            <StatusBadge
                              label={item.status}
                              tone={getStatusBadgeTone(item.status)}
                            />
                          </View>
                        </View>
                        <Text className="mt-2 text-xs text-slate-500">
                          Created: {formatTimestamp(item.createdAt)} | Coordinates:{' '}
                          {formatCoordinates(item.coordinates)}
                        </Text>
                      </View>
                    ))
                  )}
                </View>

                <View className="gap-3 rounded-xl border border-slate-200 bg-white p-4">
                  <Text className="text-sm font-extrabold text-cobalt">
                    Historical Incident Records ({report.responseTimes.records.length})
                  </Text>
                  {report.responseTimes.records.length === 0 ? (
                    <Text className="text-sm text-slate-500">
                      No incident records match the current filters.
                    </Text>
                  ) : (
                    report.responseTimes.records.map((item) => (
                      <View
                        className="rounded-lg border border-slate-200 bg-slate-50 p-3.5"
                        key={item.incidentId}
                      >
                        <View className="flex-row flex-wrap items-start justify-between gap-2">
                          <View className="shrink">
                            <Text className="text-base font-bold text-slate-800">{item.name}</Text>
                            <Text className="mt-1 text-xs text-slate-500">
                              Incident #{item.incidentId} | {item.category} |{' '}
                              {item.disasterName ?? 'Unlinked incident'} | {item.regionName}
                            </Text>
                          </View>
                          <View className="flex-row flex-wrap items-center gap-1.5">
                            <StatusBadge
                              customBackground={getSeverityColor(item.severity, item.severityColor)}
                              label={item.severity}
                            />
                            <StatusBadge
                              label={item.status}
                              tone={getStatusBadgeTone(item.status)}
                            />
                          </View>
                        </View>
                        <Text className="mt-2 text-xs text-slate-500">
                          Recorded: {formatTimestamp(item.recordedAt)}
                        </Text>
                      </View>
                    ))
                  )}
                </View>
              </View>
            ) : null}
          </>
        )}
      </View>
    </ScrollView>
  );
}
