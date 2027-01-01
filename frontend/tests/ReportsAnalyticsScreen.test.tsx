jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn().mockResolvedValue(null),
  setItem: jest.fn().mockResolvedValue(undefined),
  multiSet: jest.fn().mockResolvedValue(undefined),
  multiRemove: jest.fn().mockResolvedValue(undefined),
}));

import { fireEvent, render, screen } from '@testing-library/react-native';
import { SeverityDistributionChart, TrendColumnChart } from '../src/components/reports/AnalyticsCharts';
import { ReportsAnalyticsScreen } from '../src/screens/reports';
import { downloadReportExport, getAnalyticsDashboard } from '../src/services/reportsApi';
import { saveBlobFile } from '../src/utils/fileDownload';

jest.mock('../src/utils/fileDownload', () => ({
  saveBlobFile: jest.fn(() => true),
}));

const mockSaveBlobFile = jest.mocked(saveBlobFile);
import type { ActorSession } from '../src/types/status';

jest.mock('../src/services/reportsApi', () => ({
  downloadReportExport: jest.fn(),
  getAnalyticsDashboard: jest.fn(),
}));

const mockGetAnalyticsDashboard = jest.mocked(getAnalyticsDashboard);
const mockDownloadReportExport = jest.mocked(downloadReportExport);

const OFFICER_ACTOR: ActorSession = {
  userId: 19,
  role: 'Government_Officer',
  displayName: 'Colombo DMC Officer',
  authorityTypeId: 3,
};

const CIVILIAN_ACTOR: ActorSession = {
  userId: 99,
  role: 'Civilian',
  displayName: 'Civilian Viewer',
};

const SAMPLE_RESPONSE = {
  generatedAt: '2026-12-23T02:00:00.000Z',
  filters: {},
  summary: {
    totalDisasters: 2,
    totalIncidents: 3,
    resolvedIncidents: 2,
    activeIncidents: 1,
    affectedRegions: 2,
    avgVerificationMinutes: 10,
    avgAllocationMinutes: 18,
    avgDispatchMinutes: 28,
    avgResolutionMinutes: 135,
  },
  byCategory: [
    {
      category: 'Flood',
      disasterCount: 1,
      incidentCount: 2,
      highSeverityCount: 1,
      avgResolutionMinutes: 120,
    },
  ],
  bySeverity: [
    {
      severity: 'High',
      levelNo: 3,
      color: '#DC2626',
      disasterCount: 1,
      incidentCount: 2,
      sharePercent: 60,
    },
  ],
  trends: [{ period: '2026-12', disasterCount: 2, incidentCount: 3 }],
  responseTimes: {
    avgVerificationMinutes: 10,
    avgAllocationMinutes: 18,
    avgDispatchMinutes: 28,
    avgResolutionMinutes: 135,
    measuredCount: 3,
    byCategory: [
      {
        category: 'Flood',
        incidentCount: 2,
        avgVerificationMinutes: 10,
        avgDispatchMinutes: 25,
        avgResolutionMinutes: 120,
      },
    ],
    records: [
      {
        incidentId: 101,
        name: 'Bridge Submerged',
        category: 'Flood',
        severity: 'High',
        severityColor: '#DC2626',
        status: 'Resolved',
        disasterName: 'Kelani River Flood',
        regionName: 'Colombo North',
        recordedAt: '2026-12-18T08:15:00.000Z',
        viewedAt: '2026-12-18T08:25:00.000Z',
        allocatedAt: '2026-12-18T08:33:00.000Z',
        dispatchedAt: '2026-12-18T08:43:00.000Z',
        resolvedAt: '2026-12-18T10:30:00.000Z',
        verificationMinutes: 10,
        allocationMinutes: 18,
        dispatchMinutes: 28,
        resolutionMinutes: 135,
      },
    ],
  },
  regions: [
    {
      regionName: 'Colombo North',
      disasterCount: 1,
      incidentCount: 2,
      highestSeverity: 'High',
      coordinates: { latitude: 6.9271, longitude: 79.8612 },
    },
  ],
  resources: {
    totalRegisteredTeams: 2,
    deployedTeams: 1,
    currentlyDeployedTeams: 0,
    availableTeams: 2,
    idleTeams: 1,
    utilisationRatePercent: 50,
    activeUtilisationRatePercent: 0,
    totalAllocations: 1,
    activeAllocations: 0,
    totalDispatches: 1,
    activeDispatches: 0,
    completedDispatches: 1,
    releasedDispatches: 0,
    byAuthority: [
      {
        authorityTypeId: 3,
        authorityName: 'Disaster Management Centre',
        registeredTeams: 2,
        deployedTeams: 1,
        currentlyDeployedTeams: 0,
        availableTeams: 2,
        allocationCount: 1,
        activeAllocations: 0,
        dispatchCount: 1,
        activeDispatches: 0,
        completedDispatches: 1,
        releasedDispatches: 0,
        utilisationRatePercent: 50,
        activeUtilisationRatePercent: 0,
      },
    ],
    teams: [
      {
        responderUserId: 42,
        responderName: 'Alpha Rescue Team',
        authorityName: 'Disaster Management Centre',
        totalAssignments: 1,
        activeAssignments: 0,
        completedAssignments: 1,
        releasedAssignments: 0,
        latestStatus: 'Resolved',
        avgHandlingMinutes: 90,
      },
    ],
  },
  disasters: [
    {
      disasterId: 10,
      disasterName: 'Kelani River Flood',
      category: 'Flood',
      severity: 'High',
      severityColor: '#DC2626',
      status: 'In Progress',
      regionName: 'Colombo North',
      linkedIncidentCount: 2,
      createdAt: '2026-12-18T08:00:00.000Z',
      coordinates: { latitude: 6.9271, longitude: 79.8612 },
    },
  ],
  filterOptions: {
    categories: ['Flood'],
    severities: ['High', 'Medium', 'Low'],
    regions: ['Colombo North'],
  },
};

describe('ReportsAnalyticsScreen', () => {
  afterEach(() => {
    jest.clearAllMocks();
  });

  it('loads dashboard graphs, switches tabs, and triggers PDF exports for authorized officers', async () => {
    mockGetAnalyticsDashboard.mockResolvedValue(SAMPLE_RESPONSE);
    mockDownloadReportExport.mockResolvedValue({
      blob: new Blob(['%PDF-1.4']),
      filename: 'dmeas-summary-report-2026-12-23.pdf',
    });

    render(<ReportsAnalyticsScreen actor={OFFICER_ACTOR} />);

    expect(await screen.findByText('Monthly Disaster & Incident Trends')).toBeTruthy();
    expect(screen.getByText('28 min')).toBeTruthy();

    fireEvent.press(screen.getByRole('tab', { name: 'Affected Regions' }));
    expect(await screen.findByText('Geographical & Affected Regions (1)')).toBeTruthy();

    fireEvent.press(screen.getByText('Generate PDF Report'));
    expect(
      await screen.findByText('PDF report downloaded: dmeas-summary-report-2026-12-23.pdf'),
    ).toBeTruthy();
    expect(mockDownloadReportExport).toHaveBeenCalledWith('pdf', 'summary', {}, OFFICER_ACTOR);
  });

  it('shows a clear empty message when no records match selected criteria', async () => {
    mockGetAnalyticsDashboard.mockResolvedValue({
      ...SAMPLE_RESPONSE,
      summary: {
        ...SAMPLE_RESPONSE.summary,
        totalDisasters: 0,
        totalIncidents: 0,
      },
      byCategory: [],
      bySeverity: [],
      trends: [],
      regions: [],
      disasters: [],
      responseTimes: {
        ...SAMPLE_RESPONSE.responseTimes,
        records: [],
        byCategory: [],
      },
    });

    render(<ReportsAnalyticsScreen actor={OFFICER_ACTOR} />);
    expect(
      await screen.findByText('No matching records found for the selected criteria.'),
    ).toBeTruthy();
  });

  it('blocks unauthorized users such as civilians from viewing reports', () => {
    render(<ReportsAnalyticsScreen actor={CIVILIAN_ACTOR} />);
    expect(screen.getByText('Access Restricted')).toBeTruthy();
    expect(mockGetAnalyticsDashboard).not.toHaveBeenCalled();
  });

  it('renders resource utilisation breakdown when selecting the Resource Utilisation tab', async () => {
    mockGetAnalyticsDashboard.mockResolvedValueOnce(SAMPLE_RESPONSE);
    render(<ReportsAnalyticsScreen actor={OFFICER_ACTOR} />);

    const tab = await screen.findByText('Resource Utilisation');
    fireEvent.press(tab);

    expect(await screen.findByText('50%')).toBeTruthy();
    expect(screen.getByText('Alpha Rescue Team')).toBeTruthy();
    expect(screen.getByText('50% utilised')).toBeTruthy();
  });

  it('shows an accurate notice instead of a false download success when direct browser download is unavailable', async () => {
    mockGetAnalyticsDashboard.mockResolvedValue(SAMPLE_RESPONSE);
    mockDownloadReportExport.mockResolvedValue({
      blob: new Blob(['csv']),
      filename: 'dmeas-summary-report-2026-12-23.csv',
    });
    mockSaveBlobFile.mockReturnValueOnce(false);

    render(<ReportsAnalyticsScreen actor={OFFICER_ACTOR} />);
    expect(await screen.findByText('Export CSV')).toBeTruthy();

    fireEvent.press(screen.getByText('Export CSV'));
    expect(
      await screen.findByText(
        'Report generated (dmeas-summary-report-2026-12-23.csv), but direct CSV file download is only supported in the web browser.',
      ),
    ).toBeTruthy();
  });

  it('uses the same severity fallback for chart segments and keys and honours explicit colours', () => {
    const counts = { disasterCount: 1, incidentCount: 0, sharePercent: 25 };
    render(
      <SeverityDistributionChart items={[
        { ...counts, levelNo: 1, severity: 'Low', color: null },
        { ...counts, levelNo: 2, severity: 'Medium', color: '  ' },
        { ...counts, levelNo: 3, severity: 'High', color: null },
        { ...counts, levelNo: 4, severity: 'Critical', color: '#123456' },
      ]} />,
    );
    ['#2563EB', '#D97706', '#DC2626', '#123456'].forEach((backgroundColor, index) => {
      expect(screen.getByTestId(`severity-segment-${index + 1}`)).toHaveStyle({ backgroundColor });
      expect(screen.getByTestId(`severity-key-${index + 1}`)).toHaveStyle({ backgroundColor });
    });
  });

  it('avoids duplicate ticks for single incidents and keeps exact integer midpoints', () => {
    const renderTrend = (count: number) => (
      <TrendColumnChart trends={[{ period: '2026-11', disasterCount: count, incidentCount: 0 }]} />
    );
    const chart = render(renderTrend(1));
    // One maximum tick and one value on the bar.
    expect(screen.getAllByText('1')).toHaveLength(2);
    chart.rerender(renderTrend(3));
    expect(screen.queryByText('2')).toBeNull();
    chart.rerender(renderTrend(12));
    expect(screen.getByText('6')).toBeTruthy();
  });
});
