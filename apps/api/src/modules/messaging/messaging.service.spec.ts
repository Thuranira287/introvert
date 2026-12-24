import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { MessagingService } from './messaging.service';

describe('MessagingService', () => {
  const prisma = {
    block: { findFirst: jest.fn() },
    user: { findUnique: jest.fn() },
    message: {
      create: jest.fn(),
      findMany: jest.fn(),
      count: jest.fn(),
      updateMany: jest.fn(),
    },
  };
  const notifications = { create: jest.fn() };
  const service = new MessagingService(
    prisma as unknown as PrismaService,
    notifications as unknown as NotificationsService,
  );

  beforeEach(() => jest.clearAllMocks());

  it('persists a message and creates a recipient message notification', async () => {
    prisma.block.findFirst.mockResolvedValue(null);
    prisma.user.findUnique
      .mockResolvedValueOnce({ id: 'receiver1', isActive: true })
      .mockResolvedValueOnce({ displayName: 'Sender Name' });
    prisma.message.create.mockResolvedValue({
      id: 'message1',
      senderId: 'sender1',
      receiverId: 'receiver1',
      content: 'Hello',
    });

    await expect(service.sendMessage('sender1', 'receiver1', 'Hello')).resolves.toMatchObject({
      id: 'message1',
    });

    expect(prisma.message.create).toHaveBeenCalled();
    expect(notifications.create).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'receiver1',
        actorId: 'sender1',
        type: 'MESSAGE',
      }),
    );
  });

  it('rejects messaging oneself and blocked users', async () => {
    await expect(service.sendMessage('sender1', 'sender1', 'Hello')).rejects.toBeInstanceOf(ForbiddenException);
    prisma.block.findFirst.mockResolvedValue({ id: 'block1' });
    await expect(service.sendMessage('sender1', 'receiver1', 'Hello')).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('rejects a missing recipient', async () => {
    prisma.block.findFirst.mockResolvedValue(null);
    prisma.user.findUnique.mockResolvedValue(null);

    await expect(service.sendMessage('sender1', 'missing', 'Hello')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('returns paginated conversation messages and unread count', async () => {
    prisma.message.findMany.mockResolvedValue([{ id: 'm1', createdAt: new Date() }]);
    prisma.message.count.mockResolvedValue(3);

    await expect(service.getConversationMessages('user1', 'user2', 50)).resolves.toEqual({
      items: [{ id: 'm1', createdAt: expect.any(Date) }],
      nextCursor: null,
    });
    await expect(service.getUnreadCount('user1')).resolves.toBe(3);
  });

  it('uses the oldest returned message as the next-page cursor', async () => {
    prisma.message.findMany.mockResolvedValue([
      { id: 'newest' },
      { id: 'middle' },
      { id: 'oldest' },
    ]);

    await expect(service.getConversationMessages('user1', 'user2', 2)).resolves.toEqual({
      items: [{ id: 'middle' }, { id: 'newest' }],
      nextCursor: 'middle',
    });
  });

  it('marks only the recipient conversation messages as read', async () => {
    await service.markConversationRead('user1', 'user2');
    expect(prisma.message.updateMany).toHaveBeenCalledWith({
      where: { senderId: 'user2', receiverId: 'user1', isRead: false },
      data: { isRead: true, readAt: expect.any(Date) },
    });
  });
});
