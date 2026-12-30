import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import ProfileScreen from '../../src/module07/screens/ProfileScreen';

const profile = {
  userId: 42,
  username: 'jane42',
  firstName: 'Jane',
  middleName: null,
  lastName: 'Doe',
  userType: 'Civilian' as const,
  authorityTypeId: null,
};

describe('ProfileScreen', () => {
  it('validates required names', async () => {
    const onSave = jest.fn<Promise<void>, [Record<string, string | null>]>().mockResolvedValue(undefined);
    render(<ProfileScreen profile={profile} onBack={jest.fn()} onSave={onSave} onDelete={jest.fn()} />);

    fireEvent.changeText(screen.getByDisplayValue('Jane'), '');
    fireEvent.press(screen.getByText('Save changes'));

    expect(await screen.findByText('First name and last name are required.')).toBeTruthy();
    expect(onSave).not.toHaveBeenCalled();
  });

  it('submits updated personal information', async () => {
    const onSave = jest.fn<Promise<void>, [Record<string, string | null>]>().mockResolvedValue(undefined);
    render(<ProfileScreen profile={profile} onBack={jest.fn()} onSave={onSave} onDelete={jest.fn()} />);

    fireEvent.changeText(screen.getByDisplayValue('Jane'), 'Janet');
    fireEvent.changeText(screen.getByDisplayValue('Doe'), 'Smith');
    fireEvent.press(screen.getByText('Save changes'));

    await waitFor(() => expect(onSave).toHaveBeenCalledWith({
      firstName: 'Janet',
      middleName: null,
      lastName: 'Smith',
    }));
  });
});
