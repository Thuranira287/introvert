import { PrismaService } from '../../prisma/prisma.service';
import { PushService } from './push.service';
import { NotificationsService } from './notifications.service';

describe('NotificationsService', () => {
  const prisma = {
    notification: {
      findFirst: jest.fn(),
      create: jest.fn(),
      findMany: jest.fn(),
      count: jest.fn(),
      updateMany: jest.fn(),
    },
  };
  const push = { sendToUser: jest.fn().mockResolvedValue({ sent: 0 }) };
  const service = new NotificationsService(
    prisma as unknown as PrismaService,
    push as unknown as PushService,
  );

  beforeEach(() => jest.clearAllMocks());

  it('deduplicates recent message notifications from the same actor', async () => {
    prisma.notification.findFirst.mockResolvedValue({ id: 'existing1' });

    await expect(service.create({
      userId: 'user2',
      actorId: 'user1',
      type: 'MESSAGE',
      title: 'New message',
    })).resolves.toEqual({ id: 'existing1' });
    expect(prisma.notification.create).not.toHaveBeenCalled();
  });

  it('paginates owned notifications and returns a cursor', async () => {
    prisma.notification.findMany.mockResolvedValue([
      { id: 'n1' },
      { id: 'n2' },
      { id: 'n3' },
    ]);

    await expect(service.getForUser('user1', false, undefined, 2)).resolves.toEqual({
      items: [{ id: 'n1' }, { id: 'n2' }],
      nextCursor: 'n2',
    });
  });

  it('marks only notifications owned by the requesting user', async () => {
    prisma.notification.updateMany.mockResolvedValue({ count: 1 });
    prisma.notification.count.mockResolvedValue(0);

    await service.markRead('user1', 'notification1');

    expect(prisma.notification.updateMany).toHaveBeenCalledWith({
      where: { id: 'notification1', userId: 'user1' },
      data: { isRead: true },
    });
  });
});
