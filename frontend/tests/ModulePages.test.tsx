// Tests the dashboards and the menu (BR-02), the bell, and that a read alert is saved.

import { fireEvent, render, screen } from '@testing-library/react-native';
import { AlertPopup } from '../src/components/AlertPopup';
import { AppShell } from '../src/components/layout/AppShell';
import { NotificationBell } from '../src/components/NotificationBell';
import { NotificationList } from '../src/components/NotificationList';
import CivilianDashboardScreen from '../src/module07/screens/CivilianDashboardScreen';
import TeamDashboardScreen from '../src/module07/screens/TeamDashboardScreen';
import { getMenu } from '../src/navigation/menuConfig';
import type { UserRole, UserSession } from '../src/module07/services/api';
import * as alertApi from '../src/services/alertApi';
import * as api from '../src/services/incidentApi';

jest.mock('../src/module07/services/api', () => ({ apiClient: {} }));
jest.mock('../src/services/incidentApi');
jest.mock('../src/services/alertApi');

const mockApi = jest.mocked(api);
const mockAlerts = jest.mocked(alertApi.getMyAlerts);
const mockRead = jest.mocked(alertApi.markAlertsRead);

beforeEach(() => {
  mockApi.getNewIncidents.mockResolvedValue([]);
  mockApi.getDisasters.mockResolvedValue([]);
  mockApi.markReportViewed.mockResolvedValue();
  mockApi.getNotifications.mockResolvedValue([
    {
      id: 1,
      message: 'New incident report: Flood',
      incidentId: 9,
      createdAt: '2026-12-30T08:00:00Z',
      viewed: false,
    },
  ]);
});

function sessionFor(role: UserRole): UserSession {
  return {
    accessToken: 'token',
    mustResetPassword: false,
    user: { userId: 7, username: 'jane', role, authorityTypeId: null },
  };
}

it('opens the report form for a civilian', () => {
  const onReportIncident = jest.fn();
  render(
    <CivilianDashboardScreen
      session={sessionFor('Civilian')}
      profile={null}
      notifications={[]}
      onProfile={jest.fn()}
      onLocation={jest.fn()}
      onReportIncident={onReportIncident}
      onDelete={jest.fn()}
    />,
  );

  fireEvent.press(screen.getByText('Report incident'));
  expect(onReportIncident).toHaveBeenCalledTimes(1);
});

function renderTeamDashboard(role: UserRole, onAdminPage = jest.fn()): jest.Mock {
  render(
    <TeamDashboardScreen
      session={sessionFor(role)}
      notifications={[]}
      onLocation={jest.fn()}
      onAdminPage={onAdminPage}
    />,
  );
  return onAdminPage;
}

it('shows the admin pages to an administrator', async () => {
  const onAdminPage = renderTeamDashboard('Administrator');
  await screen.findAllByText('0'); // The numbers are loaded

  fireEvent.press(screen.getByText('New reports'));
  fireEvent.press(screen.getByText('Manage disasters'));
  fireEvent.press(screen.getByText('Create a disaster'));
  expect(onAdminPage.mock.calls).toEqual([
    ['new-reports'],
    ['manage-disasters'],
    ['create-disaster'],
  ]);
});

it.each<UserRole>(['Government_Officer', 'Emergency_Team'])('hides them from %s', (role) => {
  renderTeamDashboard(role);

  expect(screen.queryByText('New reports')).toBeNull();
  expect(screen.queryByText('Manage disasters')).toBeNull();
});

it('opens a report from the bell', async () => {
  const onOpen = jest.fn();
  render(<NotificationBell busy={false} reportCount={0} onOpen={onOpen} />);

  fireEvent.press(await screen.findByLabelText('Notifications, 1 new'));
  fireEvent.press(screen.getByText('New incident report: Flood'));
  expect(onOpen).toHaveBeenCalledWith(9);
});

it.each<[UserRole, string[]]>([
  [
    'Administrator',
    [
      'new-reports',
      'manage-disasters',
      'create-disaster',
      'report-incident',
      'status-monitoring',
      'reports-analytics',
      'communication',
      'location',
    ],
  ],
  ['Civilian', ['report-incident', 'status-monitoring', 'emergency-locations', 'communication', 'location', 'profile']],
  ['Government_Officer', ['status-monitoring', 'reports-analytics', 'response-team-locations', 'communication', 'location']],
  ['Emergency_Team', ['status-monitoring', 'communication', 'location']],
])('gives %s only their own menu', (role, keys) => {
  expect(getMenu(role).map(({ key }) => key)).toEqual(['dashboard', ...keys]);
});

it('opens a page from the menu on a small screen, then closes the menu', () => {
  const onSelect = jest.fn();
  render(
    <AppShell
      user={sessionFor('Civilian').user}
      activeKey="dashboard"
      onSelect={onSelect}
      onSignOut={jest.fn()}
    >
      {null}
    </AppShell>,
  );

  expect(screen.queryByText('My profile')).toBeNull(); // The menu starts closed
  fireEvent.press(screen.getByLabelText('Open menu'));
  fireEvent.press(screen.getByText('My profile'));
  expect(onSelect).toHaveBeenCalledWith('profile');
  expect(screen.queryByText('My profile')).toBeNull();
});

it('shows 3 notifications until "Show all" is pressed', () => {
  const notifications = [1, 2, 3, 4, 5].map((id) => ({
    notificationId: id,
    message: `Message ${id}`,
    event: 'Announcement',
    createdAt: '',
  }));
  render(<NotificationList notifications={notifications} emptyText="None" />);

  expect(screen.queryByText('Message 4')).toBeNull();
  fireEvent.press(screen.getByText('Show all (5)'));
  expect(screen.getByText('Message 5')).toBeTruthy();
});

it('saves that an alert was read, and does not show it again', async () => {
  const oldAlert = { id: 1, message: 'Old flood.', createdAt: '' };
  mockAlerts.mockResolvedValue([oldAlert]);
  mockRead.mockResolvedValue();

  render(<AlertPopup />);
  await screen.findByText('Old flood.');
  fireEvent.press(screen.getByText('OK'));

  expect(mockRead).toHaveBeenCalledWith([1]);
  expect(screen.queryByText('Old flood.')).toBeNull();
});
