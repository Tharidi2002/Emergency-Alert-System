import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { CommunicationScreen } from '../src/screens/CommunicationScreen';
import {
  getAnnouncements,
  getChatHistory,
  getChatRoom,
  getNotifications,
} from '../src/services/communicationApi';
import { connectToDisasterChat } from '../src/services/chatRealtime';
import { connectToCommunicationRealtime } from '../src/services/communicationRealtime';

jest.mock('../src/module07/services/api', () => ({
  getStoredAccessToken: jest.fn().mockResolvedValue('test-access-token'),
}));

jest.mock('../src/services/communicationApi', () => ({
  getAnnouncements: jest.fn(),
  getChatHistory: jest.fn(),
  getChatRoom: jest.fn(),
  getNotifications: jest.fn(),
  markAnnouncementRead: jest.fn(),
  sendChatMessage: jest.fn(),
  registerDevice: jest.fn(),
}));

jest.mock('../src/services/chatRealtime', () => ({
  connectToDisasterChat: jest.fn(),
}));

jest.mock('../src/services/communicationRealtime', () => ({
  connectToCommunicationRealtime: jest.fn(),
}));

jest.mock('../src/hooks/useDeviceRegistration', () => ({
  useDeviceRegistration: () => ({
    device: null,
    loading: false,
    error: null,
    register: jest.fn(),
  }),
}));

const mockGetAnnouncements = jest.mocked(getAnnouncements);
const mockGetChatHistory = jest.mocked(getChatHistory);
const mockGetChatRoom = jest.mocked(getChatRoom);
const mockGetNotifications = jest.mocked(getNotifications);
const mockConnectChat = jest.mocked(connectToDisasterChat);
const mockConnectCommunication = jest.mocked(connectToCommunicationRealtime);

describe('M08 communication screen', () => {
  afterEach(() => {
    jest.clearAllMocks();
  });

  it('renders empty and not-tracked notification states', async () => {
    mockGetChatRoom.mockResolvedValue({
      dciId: 10,
      diId: 1,
      startedAt: '2026-01-01T10:00:00.000Z',
      endedAt: null,
    });
    mockGetChatHistory.mockResolvedValue({
      items: [],
      pagination: { nextCursor: null, hasMore: false },
    });
    mockGetAnnouncements.mockResolvedValue({
      items: [],
      pagination: { nextCursor: null, hasMore: false },
    });
    mockGetNotifications.mockResolvedValue({
      items: [],
      pagination: { nextCursor: null, hasMore: false },
    });
    mockConnectChat.mockReturnValue(jest.fn());
    mockConnectCommunication.mockReturnValue(jest.fn());

    render(<CommunicationScreen />);

    await waitFor(() => {
      expect(screen.getByText('No messages yet.')).toBeTruthy();
    });

    fireEvent.press(screen.getByRole('button', { name: 'Notifications' }));

    await waitFor(() => {
      expect(screen.getByText('No notifications.')).toBeTruthy();
    });
  });

  it('shows notification read/delivery state as not tracked', async () => {
    mockGetChatRoom.mockRejectedValue(new Error('offline'));
    mockGetAnnouncements.mockResolvedValue({
      items: [],
      pagination: { nextCursor: null, hasMore: false },
    });
    mockGetNotifications.mockResolvedValue({
      items: [
        {
          nfId: 52,
          createdBy: 7,
          createdAt: '2026-01-01T10:00:00.000Z',
          message: 'Emergency notice',
          event: 'Announcement',
          anId: null,
          diId: null,
          inId: null,
          audiences: ['All'],
        },
      ],
      pagination: { nextCursor: null, hasMore: false },
    });
    mockConnectCommunication.mockReturnValue(jest.fn());

    render(<CommunicationScreen />);
    fireEvent.press(screen.getByRole('button', { name: 'Notifications' }));

    expect(await screen.findByText('Emergency notice')).toBeTruthy();
    expect(screen.getByText('Read/delivery: not tracked')).toBeTruthy();
  });
});
