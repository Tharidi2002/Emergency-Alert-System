import { render, screen } from '@testing-library/react-native';
import { StatusScreen } from '../src/screens/StatusScreen';
import { getHealth } from '../src/module07/services/api';

jest.mock('../src/module07/services/api', () => ({
  getHealth: jest.fn(),
}));

const mockGetHealth = jest.mocked(getHealth);

describe('StatusScreen', () => {
  afterEach(() => {
    jest.clearAllMocks();
  });

  it('renders the backend and database status from the health response', async () => {
    mockGetHealth.mockResolvedValue({
      status: 'ok',
      api: 'ok',
      database: 'ok',
    });

    render(<StatusScreen />);

    expect(await screen.findByText('Backend API: ok')).toBeTruthy();
    expect(screen.getByText('MySQL DB: ok')).toBeTruthy();
    expect(mockGetHealth).toHaveBeenCalledTimes(1);
  });
});
