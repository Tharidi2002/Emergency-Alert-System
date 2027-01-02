import {
  findNotificationUserRole,
  findNotificationsForAudience,
  userExists,
} from '../../src/modules/communication/communication.repository';
import { listNotificationsForUser } from '../../src/modules/communication/communication.service';
import {
  notificationAudiences,
  type NotificationResponse,
  type NotificationUserRole,
} from '../../src/modules/communication/communication.types';
import {
  CommunicationReferenceNotFoundError,
  InvalidNotificationQueryError,
} from '../../src/modules/communication/communication.validation';

jest.mock('../../src/modules/communication/communication.repository', () => ({
  findChatRoomByDisasterId: jest.fn(),
  findChatRoomById: jest.fn(),
  disasterExists: jest.fn(),
  findChatMessagesAfterCursor: jest.fn(),
  getOrCreateChatRoomForFirstMessage: jest.fn(),
  insertChatMessage: jest.fn(),
  insertAnnouncement: jest.fn(),
  findActiveAnnouncementsAfterCursor: jest.fn(),
  setAnnouncementInactive: jest.fn(),
  announcementExists: jest.fn(),
  findAnnouncementRead: jest.fn(),
  findAnnouncementReadEligibility: jest.fn(),
  insertAnnouncementReadIfEligible: jest.fn(),
  countUnreadAnnouncements: jest.fn(),
  insertNotificationWithAudiences: jest.fn(),
  findNotificationUserRole: jest.fn(),
  findNotificationsForAudience: jest.fn(),
  userExists: jest.fn(),
  incidentExists: jest.fn(),
}));

const mockUserExists = jest.mocked(userExists);
const mockFindNotificationUserRole = jest.mocked(findNotificationUserRole);
const mockFindNotificationsForAudience = jest.mocked(findNotificationsForAudience);

function notification(
  nfId: number,
  audiences: (typeof notificationAudiences)[number][],
): NotificationResponse {
  return {
    nfId,
    createdBy: 7,
    createdAt: '2026-01-01T10:00:00.000Z',
    message: `Notification ${nfId}`,
    event: 'Announcement' as const,
    anId: null,
    diId: null,
    inId: null,
    audiences,
  };
}

describe('M08 notification audience service', () => {
  beforeEach(() => {
    mockUserExists.mockResolvedValue(true);
    mockFindNotificationUserRole.mockResolvedValue('Civilian');
    mockFindNotificationsForAudience.mockResolvedValue([]);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it.each([
    'Administrator',
    'Civilian',
    'Government_Officer',
    'Emergency_Team',
  ] as const)(
    'uses the exact %s role without elevating audience visibility',
    async (userType: NotificationUserRole) => {
      mockFindNotificationUserRole.mockResolvedValue(userType);
      await listNotificationsForUser(7, { limit: '10', cursor: '20' });

      expect(mockFindNotificationUserRole).toHaveBeenCalledWith(7);
      expect(mockFindNotificationsForAudience).toHaveBeenCalledWith(userType, 20, 11);
    },
  );

  it('lets users without a user_info role receive only All-targeted notifications', async () => {
    mockFindNotificationUserRole.mockResolvedValue(null);
    mockFindNotificationsForAudience.mockResolvedValue([notification(5, ['All'])]);

    await expect(listNotificationsForUser(7)).resolves.toMatchObject({
      items: [notification(5, ['All'])],
      pagination: { nextCursor: null, hasMore: false },
    });
    expect(mockFindNotificationsForAudience).toHaveBeenCalledWith(null, 0, 21);
  });

  it('returns one notification row when multiple matching audiences apply', async () => {
    mockFindNotificationsForAudience.mockResolvedValue([
      notification(9, ['All', 'Civilian']),
    ]);

    await expect(listNotificationsForUser(7)).resolves.toMatchObject({
      items: [notification(9, ['All', 'Civilian'])],
    });
  });

  it('uses the last returned notification ID as the next-page cursor', async () => {
    mockFindNotificationsForAudience.mockResolvedValue([
      notification(10, ['Civilian']),
      notification(11, ['All']),
      notification(12, ['Civilian']),
    ]);

    await expect(listNotificationsForUser(7, { limit: '2' })).resolves.toEqual({
      items: [notification(10, ['Civilian']), notification(11, ['All'])],
      pagination: { nextCursor: 11, hasMore: true },
    });
    expect(mockFindNotificationsForAudience).toHaveBeenCalledWith('Civilian', 0, 3);
  });

  it('rejects a missing user identity before reading role-targeted notifications', async () => {
    mockUserExists.mockResolvedValue(false);

    await expect(listNotificationsForUser(404)).rejects.toBeInstanceOf(
      CommunicationReferenceNotFoundError,
    );
    expect(mockFindNotificationUserRole).not.toHaveBeenCalled();
    expect(mockFindNotificationsForAudience).not.toHaveBeenCalled();
  });

  it('rejects invalid pagination before querying the user role', async () => {
    await expect(listNotificationsForUser(7, { limit: '101' })).rejects.toBeInstanceOf(
      InvalidNotificationQueryError,
    );
    await expect(listNotificationsForUser(7, { cursor: '-1' })).rejects.toBeInstanceOf(
      InvalidNotificationQueryError,
    );
    expect(mockUserExists).not.toHaveBeenCalled();
  });
});
