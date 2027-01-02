import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { CommunicationScreen } from '../../src/screens/CommunicationScreen';
import {
  createAnnouncement,
  createNotification,
  deactivateAnnouncement,
  getAnnouncements,
  getChatHistory,
  getChatRoom,
  getNotifications,
  markAnnouncementRead,
  sendChatMessage,
} from '../../src/services/communicationApi';
import { connectToDisasterChat } from '../../src/services/chatRealtime';
import { connectToCommunicationRealtime } from '../../src/services/communicationRealtime';

jest.mock('../../src/module07/services/api', () => ({
  getStoredSession: jest.fn().mockResolvedValue({
    accessToken: 'test-access-token',
    user: { userId: 7, username: 'test-user', role: 'Civilian', authorityTypeId: null },
  }),
}));

jest.mock('../../src/module07/services/notifications', () => ({
  registerForEmergencyNotifications: jest.fn().mockResolvedValue(undefined),
}));
jest.mock('../../src/services/communicationPush', () => ({
  setupEmergencyPushNotifications: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('../../src/services/communicationApi', () => ({
  createAnnouncement: jest.fn(),
  createNotification: jest.fn(),
  deactivateAnnouncement: jest.fn(),
  getAnnouncements: jest.fn(),
  getChatHistory: jest.fn(),
  getChatRoom: jest.fn(),
  getNotifications: jest.fn(),
  markAnnouncementRead: jest.fn(),
  sendChatMessage: jest.fn(),
  registerDevice: jest.fn(),
}));

jest.mock('../../src/services/chatRealtime', () => ({
  connectToDisasterChat: jest.fn(),
}));

jest.mock('../../src/services/communicationRealtime', () => ({
  connectToCommunicationRealtime: jest.fn(),
}));

const mockCreateAnnouncement = jest.mocked(createAnnouncement);
const mockCreateNotification = jest.mocked(createNotification);
const mockDeactivateAnnouncement = jest.mocked(deactivateAnnouncement);
const mockGetAnnouncements = jest.mocked(getAnnouncements);
const mockGetChatHistory = jest.mocked(getChatHistory);
const mockGetChatRoom = jest.mocked(getChatRoom);
const mockGetNotifications = jest.mocked(getNotifications);
const mockMarkAnnouncementRead = jest.mocked(markAnnouncementRead);
const mockSendChatMessage = jest.mocked(sendChatMessage);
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

  it('uses cursor pages for announcements and notifications', async () => {
    mockGetChatRoom.mockRejectedValue(new Error('offline'));
    mockGetAnnouncements.mockResolvedValue({
      items: [],
      pagination: { nextCursor: null, hasMore: false },
    });
    mockGetNotifications
      .mockResolvedValueOnce({
        items: [
          {
            nfId: 11,
            createdBy: 7,
            createdAt: '2026-01-01T10:00:00.000Z',
            message: 'First notification',
            event: 'Announcement',
            anId: null,
            diId: null,
            inId: null,
            audiences: ['All'],
          },
        ],
        pagination: { nextCursor: 11, hasMore: true },
      })
      .mockResolvedValueOnce({
        items: [
          {
            nfId: 12,
            createdBy: 7,
            createdAt: '2026-01-01T10:01:00.000Z',
            message: 'Next notification',
            event: 'Announcement',
            anId: null,
            diId: null,
            inId: null,
            audiences: ['All'],
          },
        ],
        pagination: { nextCursor: null, hasMore: false },
      });

    render(<CommunicationScreen />);
    fireEvent.press(screen.getByRole('button', { name: 'Notifications' }));
    fireEvent.press(await screen.findByRole('button', { name: 'Load more notifications' }));

    expect(await screen.findByText('Next notification')).toBeTruthy();
    expect(mockGetNotifications).toHaveBeenNthCalledWith(2, 11);
  });

  it('loads additional chat history with the returned cursor', async () => {
    mockGetChatRoom.mockResolvedValue({
      dciId: 10,
      diId: 1,
      startedAt: '2026-01-01T10:00:00.000Z',
      endedAt: null,
    });
    mockGetChatHistory
      .mockResolvedValueOnce({
        items: [{
          dcId: 10,
          dciId: 10,
          sentBy: 7,
          sentAt: '2026-01-01T10:00:00.000Z',
          message: 'First chat message',
        }],
        pagination: { nextCursor: 10, hasMore: true },
      })
      .mockResolvedValueOnce({
        items: [{
          dcId: 11,
          dciId: 10,
          sentBy: 7,
          sentAt: '2026-01-01T10:01:00.000Z',
          message: 'Next chat message',
        }],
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

    render(<CommunicationScreen />);
    expect(await screen.findByText('First chat message')).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Load more messages' }));

    expect(await screen.findByText('Next chat message')).toBeTruthy();
    expect(mockGetChatHistory).toHaveBeenNthCalledWith(2, 1, 10);
  });

  it('loads additional announcements with the returned cursor', async () => {
    mockGetChatRoom.mockRejectedValue(new Error('offline'));
    mockGetAnnouncements
      .mockResolvedValueOnce({
        items: [{
          anId: 10,
          createdBy: 7,
          createdAt: '2026-01-01T10:00:00.000Z',
          title: 'First announcement',
          message: 'First announcement message',
          isActive: true,
          expiresAt: null,
        }],
        pagination: { nextCursor: 10, hasMore: true },
      })
      .mockResolvedValueOnce({
        items: [{
          anId: 11,
          createdBy: 7,
          createdAt: '2026-01-01T10:01:00.000Z',
          title: 'Next announcement',
          message: 'Next announcement message',
          isActive: true,
          expiresAt: null,
        }],
        pagination: { nextCursor: null, hasMore: false },
      });
    mockGetNotifications.mockResolvedValue({
      items: [],
      pagination: { nextCursor: null, hasMore: false },
    });
    mockConnectCommunication.mockReturnValue(jest.fn());

    render(<CommunicationScreen />);
    fireEvent.press(screen.getByRole('button', { name: 'Announcements' }));
    expect(await screen.findByText('First announcement')).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Load more announcements' }));

    expect(await screen.findByText('Next announcement')).toBeTruthy();
    expect(mockGetAnnouncements).toHaveBeenNthCalledWith(2, 10);
  });

  it('refreshes announcements from the server so deactivated items disappear', async () => {
    mockGetChatRoom.mockRejectedValue(new Error('offline'));
    mockGetAnnouncements
      .mockResolvedValueOnce({
        items: [{
          anId: 3,
          createdBy: 7,
          createdAt: '2026-01-01T10:00:00.000Z',
          title: 'Old update',
          message: 'No longer active',
          isActive: true,
          expiresAt: null,
        }],
        pagination: { nextCursor: null, hasMore: false },
      })
      .mockResolvedValueOnce({
        items: [],
        pagination: { nextCursor: null, hasMore: false },
      });
    mockGetNotifications.mockResolvedValue({
      items: [],
      pagination: { nextCursor: null, hasMore: false },
    });
    mockConnectCommunication.mockReturnValue(jest.fn());

    render(<CommunicationScreen />);
    fireEvent.press(screen.getByRole('button', { name: 'Announcements' }));
    expect(await screen.findByText('No longer active')).toBeTruthy();
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Refresh announcements' }));
      await mockGetAnnouncements.mock.results[1].value;
    });
    expect(mockGetAnnouncements).toHaveBeenCalledTimes(2);
    expect(screen.queryByText('No longer active')).toBeNull();
    expect(screen.getByText('No announcements.')).toBeTruthy();
  });

  it('shows announcement administration only to administrators and updates read state', async () => {
    const { getStoredSession } = jest.requireMock('../../src/module07/services/api') as {
      getStoredSession: jest.Mock;
    };
    getStoredSession.mockResolvedValueOnce({
      accessToken: 'admin-access-token',
      user: { userId: 7, username: 'admin', role: 'Administrator', authorityTypeId: null },
    });
    mockGetChatRoom.mockRejectedValue(new Error('offline'));
    mockGetAnnouncements.mockResolvedValue({
      items: [
        {
          anId: 3,
          createdBy: 7,
          createdAt: '2026-01-01T10:00:00.000Z',
          title: 'Update',
          message: 'Existing update',
          isActive: true,
          expiresAt: null,
        },
      ],
      pagination: { nextCursor: null, hasMore: false },
    });
    mockGetNotifications.mockResolvedValue({
      items: [],
      pagination: { nextCursor: null, hasMore: false },
    });
    mockMarkAnnouncementRead.mockResolvedValue({
      anId: 3,
      uId: 7,
      readAt: '2026-01-01T10:01:00.000Z',
    });
    mockDeactivateAnnouncement.mockResolvedValue(false);
    mockCreateAnnouncement.mockResolvedValue({
      resource: {
        anId: 4,
        createdBy: 7,
        createdAt: '2026-01-01T10:02:00.000Z',
        title: 'New update',
        message: 'Published update',
        isActive: true,
        expiresAt: null,
      },
      realtimePublishFailed: false,
    });
    mockConnectCommunication.mockReturnValue(jest.fn());

    render(<CommunicationScreen />);
    fireEvent.press(screen.getByRole('button', { name: 'Announcements' }));

    expect(await screen.findByText('Existing update')).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Mark read' }));
    expect(await screen.findByRole('button', { name: 'Marked as read' })).toBeTruthy();

    fireEvent.changeText(screen.getByLabelText('Announcement title'), 'New update');
    fireEvent.changeText(screen.getByLabelText('Announcement message'), 'Published update');
    fireEvent.press(screen.getByRole('button', { name: 'Publish announcement' }));
    expect(await screen.findByText('Published update')).toBeTruthy();
    expect(mockCreateAnnouncement).toHaveBeenCalledWith({
      title: 'New update',
      message: 'Published update',
    });

    fireEvent.press(screen.getAllByRole('button', { name: 'Deactivate' })[0]);
    await waitFor(() => expect(mockDeactivateAnnouncement).toHaveBeenCalledWith(3));
    await waitFor(() => expect(screen.queryByText('Existing update')).toBeNull());
  });

  it('does not expose raw device-token entry in the communication screen', async () => {
    mockGetChatRoom.mockRejectedValue(new Error('offline'));
    mockGetAnnouncements.mockResolvedValue({
      items: [],
      pagination: { nextCursor: null, hasMore: false },
    });
    mockGetNotifications.mockResolvedValue({
      items: [],
      pagination: { nextCursor: null, hasMore: false },
    });
    render(<CommunicationScreen />);

    fireEvent.press(screen.getByRole('button', { name: 'Device' }));
    expect(screen.queryByLabelText('Device token')).toBeNull();
    const enableButton = await screen.findByRole('button', {
      name: 'Enable emergency push notifications',
    });
    fireEvent.press(enableButton);
    expect(await screen.findByText(/The app requested emergency push setup/)).toBeTruthy();
    const { setupEmergencyPushNotifications } = jest.requireMock(
      '../../src/services/communicationPush',
    ) as { setupEmergencyPushNotifications: jest.Mock };
    expect(setupEmergencyPushNotifications).toHaveBeenCalled();
  });

  it('allows administrators to create notifications for selected role audiences', async () => {
    const { getStoredSession } = jest.requireMock('../../src/module07/services/api') as {
      getStoredSession: jest.Mock;
    };
    getStoredSession.mockResolvedValueOnce({
      accessToken: 'admin-access-token',
      user: { userId: 7, username: 'admin', role: 'Administrator', authorityTypeId: null },
    });
    mockGetChatRoom.mockRejectedValue(new Error('offline'));
    mockGetAnnouncements.mockResolvedValue({
      items: [],
      pagination: { nextCursor: null, hasMore: false },
    });
    mockGetNotifications.mockResolvedValue({
      items: [],
      pagination: { nextCursor: null, hasMore: false },
    });
    mockCreateNotification.mockResolvedValue({
      resource: {
        nfId: 56,
        createdBy: 7,
        createdAt: '2026-01-01T10:00:00.000Z',
        message: 'Coordination notice',
        event: 'Announcement',
        anId: null,
        diId: null,
        inId: null,
        audiences: ['All'],
      },
      realtimePublishFailed: false,
    });
    mockConnectCommunication.mockReturnValue(jest.fn());

    render(<CommunicationScreen />);
    fireEvent.press(screen.getByRole('button', { name: 'Notifications' }));
    await screen.findByLabelText('Notification message');
    fireEvent.changeText(screen.getByLabelText('Notification message'), 'Coordination notice');
    fireEvent.press(screen.getByRole('button', { name: 'All' }));
    fireEvent.press(screen.getByRole('button', { name: 'Create notification' }));

    expect(await screen.findByText('Coordination notice')).toBeTruthy();
    expect(mockCreateNotification).toHaveBeenCalledWith({
      message: 'Coordination notice',
      event: 'Announcement',
      audiences: ['All'],
    });
  });

  it('starts realtime chat after the first message creates a room', async () => {
    mockGetChatRoom.mockRejectedValue({ response: { status: 404 } });
    mockGetAnnouncements.mockResolvedValue({
      items: [],
      pagination: { nextCursor: null, hasMore: false },
    });
    mockGetNotifications.mockResolvedValue({
      items: [],
      pagination: { nextCursor: null, hasMore: false },
    });
    mockSendChatMessage.mockResolvedValue({
      resource: {
        dcId: 31,
        dciId: 10,
        sentBy: 7,
        sentAt: '2026-01-01T10:00:00.000Z',
        message: 'First message',
      },
      realtimePublishFailed: true,
    });
    mockConnectChat.mockReturnValue(jest.fn());

    render(<CommunicationScreen />);
    await screen.findByText('No messages yet.');
    fireEvent.changeText(screen.getByLabelText('Chat message'), 'First message');
    fireEvent.press(screen.getByRole('button', { name: 'Send' }));

    await waitFor(() => {
      expect(mockConnectChat).toHaveBeenCalledWith(
        expect.objectContaining({ initialCursor: 31, initialMessageIds: [31] }),
      );
    });
    expect(await screen.findByText('Message saved, but live delivery failed; refresh to catch up.')).toBeTruthy();
    expect(screen.getByText('First message')).toBeTruthy();
  });
});
