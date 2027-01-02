import {
  announcementExists,
  disasterExists,
  incidentExists,
  insertNotificationWithAudiences,
  userExists,
} from '../../src/modules/communication/communication.repository';
import { createNotification as createNotificationService } from '../../src/modules/communication/communication.service';
import {
  notificationAudiences,
  notificationEvents,
  type NotificationAudience,
  type NotificationEvent,
} from '../../src/modules/communication/communication.types';
import {
  CommunicationReferenceNotFoundError,
  InvalidNotificationError,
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
  userExists: jest.fn(),
  incidentExists: jest.fn(),
}));

const mockUserExists = jest.mocked(userExists);
const mockAnnouncementExists = jest.mocked(announcementExists);
const mockDisasterExists = jest.mocked(disasterExists);
const mockIncidentExists = jest.mocked(incidentExists);
const mockInsertNotification = jest.mocked(insertNotificationWithAudiences);

function notificationInput(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    message: '  Emergency information  ',
    event: 'Announcement',
    anId: null,
    diId: null,
    inId: null,
    audiences: ['Administrator'],
    ...overrides,
  };
}

describe('M08 notification creation service', () => {
  beforeEach(() => {
    mockUserExists.mockResolvedValue(true);
    mockAnnouncementExists.mockResolvedValue(true);
    mockDisasterExists.mockResolvedValue(true);
    mockIncidentExists.mockResolvedValue(true);
    mockInsertNotification.mockImplementation(async (input) => ({
      nfId: 52,
      createdBy: input.createdBy,
      createdAt: '2026-01-01T10:00:00.000Z',
      message: input.message,
      event: input.event,
      anId: input.anId,
      diId: input.diId,
      inId: input.inId,
      audiences: input.audiences,
    }));
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it.each([...notificationEvents])('accepts supported event %s', async (event: NotificationEvent) => {
    const result = await createNotificationService(
      7,
      notificationInput({ event, message: '  Event message  ' }),
    );

    expect(result.event).toBe(event);
    expect(result.message).toBe('Event message');
    expect(result.audiences).toEqual(['Administrator']);
  });

  it.each([...notificationAudiences])('accepts supported audience %s', async (audience: NotificationAudience) => {
    const result = await createNotificationService(
      7,
      notificationInput({ audiences: [audience] }),
    );

    expect(result.audiences).toEqual([audience]);
  });

  it('uses the controller actor ID and preserves the caller-selected audience', async () => {
    await createNotificationService(
      7,
      notificationInput({
        createdBy: 999,
        audiences: ['Administrator', 'Civilian'],
        message: 'Targeted message',
      }),
    );

    expect(mockInsertNotification).toHaveBeenCalledWith({
      createdBy: 7,
      message: 'Targeted message',
      event: 'Announcement',
      anId: null,
      diId: null,
      inId: null,
      audiences: ['Administrator', 'Civilian'],
    });
  });

  it.each([
    ['blank message', { message: '   ' }],
    ['unknown event', { event: 'Unknown_Event' }],
    ['missing event', { event: undefined }],
    ['empty audiences', { audiences: [] }],
    ['unknown audience', { audiences: ['Unknown_Role'] }],
    ['duplicate audiences', { audiences: ['Administrator', 'Administrator'] }],
  ])('rejects %s before attempting persistence', async (_case, input) => {
    await expect(createNotificationService(7, input)).rejects.toBeInstanceOf(
      InvalidNotificationError,
    );
    expect(mockInsertNotification).not.toHaveBeenCalled();
    expect(mockUserExists).not.toHaveBeenCalled();
  });

  it('rejects a non-object request body before attempting persistence', async () => {
    await expect(createNotificationService(7, null)).rejects.toBeInstanceOf(
      InvalidNotificationError,
    );
    expect(mockUserExists).not.toHaveBeenCalled();
    expect(mockInsertNotification).not.toHaveBeenCalled();
  });

  it('validates each optional foreign key before creating notification rows', async () => {
    await createNotificationService(
      7,
      notificationInput({ anId: '4', diId: '5', inId: '6' }),
    );

    expect(mockAnnouncementExists).toHaveBeenCalledWith(4);
    expect(mockDisasterExists).toHaveBeenCalledWith(5);
    expect(mockIncidentExists).toHaveBeenCalledWith(6);
    expect(mockInsertNotification).toHaveBeenCalledWith(
      expect.objectContaining({ anId: 4, diId: 5, inId: 6 }),
    );
  });

  it.each([
    ['announcement', { anId: 404 }],
    ['disaster', { diId: 404 }],
    ['incident', { inId: 404 }],
  ])('rejects a missing %s reference without writing notification rows', async (name, ids) => {
    if (name === 'announcement') {
      mockAnnouncementExists.mockResolvedValue(false);
    } else if (name === 'disaster') {
      mockDisasterExists.mockResolvedValue(false);
    } else {
      mockIncidentExists.mockResolvedValue(false);
    }

    await expect(createNotificationService(7, notificationInput(ids))).rejects.toBeInstanceOf(
      CommunicationReferenceNotFoundError,
    );
    expect(mockInsertNotification).not.toHaveBeenCalled();
  });

  it('rejects an invalid optional ID before writing notification rows', async () => {
    await expect(
      createNotificationService(7, notificationInput({ anId: '-1' })),
    ).rejects.toThrow('Reference ID must be a positive safe integer.');
    expect(mockInsertNotification).not.toHaveBeenCalled();
  });

  it('rejects a missing creator before validating foreign references for insertion', async () => {
    mockUserExists.mockResolvedValue(false);

    await expect(createNotificationService(404, notificationInput())).rejects.toBeInstanceOf(
      CommunicationReferenceNotFoundError,
    );
    expect(mockInsertNotification).not.toHaveBeenCalled();
  });
});
