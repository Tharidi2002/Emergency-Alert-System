import { fireEvent, render, screen } from '@testing-library/react-native';
import CivilianDashboardScreen from '../../src/module07/screens/CivilianDashboardScreen';
import TeamDashboardScreen from '../../src/module07/screens/TeamDashboardScreen';
import type { PersonalProfile, UserSession } from '../../src/module07/services/api';

const session: UserSession = {
  accessToken: 'token',
  mustResetPassword: false,
  user: { userId: 7, username: 'jane', role: 'Civilian', authorityTypeId: null },
};

describe('dashboards', () => {
  it('renders civilian emergency information and actions', () => {
    const onProfile = jest.fn();
    const onLocation = jest.fn();
    const onDelete = jest.fn();
    const onLogout = jest.fn();

    // Issue: The test used as never to bypass a profile type mismatch.
    // This fix constructs a typed PersonalProfile and keeps the test type-safe.
    const profile: PersonalProfile = {
      userId: session.user.userId,
      username: session.user.username,
      firstName: 'Jane',
      middleName: null,
      lastName: 'Doe',
      userType: 'Civilian',
      authorityTypeId: null,
    };
    render(
      <CivilianDashboardScreen
        session={session}
        /*
        profile={{ ...session.user, firstName: 'Jane', middleName: null, lastName: 'Doe', userType: 'Civilian' } as never}
        */
        profile={profile}
        notifications={[{ notificationId: 1, message: 'Flood warning', event: 'Disaster_Alert', createdAt: 'now' }]}
        onProfile={onProfile}
        onLocation={onLocation}
        onDelete={onDelete}
        onLogout={onLogout}
      />,
    );

    expect(screen.getByText('Hello, Jane')).toBeTruthy();
    expect(screen.getByText('Flood warning')).toBeTruthy();
    fireEvent.press(screen.getByText('My profile'));
    fireEvent.press(screen.getByText('My location'));
    fireEvent.press(screen.getByText('Delete account'));
    fireEvent.press(screen.getByText('Sign out'));
    expect(onProfile).toHaveBeenCalled();
    expect(onLocation).toHaveBeenCalled();
    expect(onDelete).toHaveBeenCalled();
    expect(onLogout).toHaveBeenCalled();
  });

  it('renders a restricted team dashboard', () => {
    render(
      <TeamDashboardScreen
        session={{ ...session, user: { ...session.user, role: 'Emergency_Team' } }}
        notifications={[]}
        onLocation={jest.fn()}
        onLogout={jest.fn()}
      />,
    );

    expect(screen.getByText('Emergency Team')).toBeTruthy();
    expect(screen.getByText(/Your access is limited to permissions assigned to this account/)).toBeTruthy();
  });
});
