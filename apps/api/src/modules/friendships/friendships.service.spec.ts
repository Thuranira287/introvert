import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { FriendshipsService } from './friendships.service';

describe('FriendshipsService', () => {
  const prisma = {
    user: { findUnique: jest.fn(), findMany: jest.fn() },
    block: { findFirst: jest.fn() },
    friendship: {
      findFirst: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      deleteMany: jest.fn(),
      findMany: jest.fn(),
    },
  };
  const notifications = { create: jest.fn() };
  const service = new FriendshipsService(
    prisma as unknown as PrismaService,
    notifications as unknown as NotificationsService,
  );

  beforeEach(() => jest.clearAllMocks());

  it('creates a friend request with the dedicated notification type', async () => {
    prisma.user.findUnique.mockResolvedValue({ id: 'user2' });
    prisma.block.findFirst.mockResolvedValue(null);
    prisma.friendship.findFirst.mockResolvedValue(null);
    prisma.friendship.create.mockResolvedValue({ id: 'friendship1', requesterId: 'user1', addresseeId: 'user2' });

    await service.sendRequest('user1', 'user2');

    expect(notifications.create).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'user2',
        actorId: 'user1',
        type: 'FRIEND_REQUEST',
      }),
    );
  });

  it('lists safe people with their relationship status and paginates results', async () => {
    prisma.user.findMany.mockResolvedValue([
      { id: 'user2', username: 'friend', displayName: 'Friend' },
      { id: 'user3', username: 'person', displayName: 'Person' },
      { id: 'user4', username: 'next', displayName: 'Next' },
    ]);
    prisma.friendship.findMany.mockResolvedValue([
      { id: 'request1', requesterId: 'user1', addresseeId: 'user2', status: 'PENDING' },
      { id: 'friendship1', requesterId: 'user3', addresseeId: 'user1', status: 'ACCEPTED' },
    ]);

    await expect(service.discoverPeople('user1', '', 0, 2)).resolves.toEqual({
      items: [
        {
          id: 'user2',
          username: 'friend',
          displayName: 'Friend',
          relationship: 'REQUEST_SENT',
          friendshipId: 'request1',
        },
        {
          id: 'user3',
          username: 'person',
          displayName: 'Person',
          relationship: 'FRIENDS',
          friendshipId: 'friendship1',
        },
      ],
      nextSkip: 2,
    });
  });

  it('prevents sending a request to oneself or through a block', async () => {
    await expect(service.sendRequest('user1', 'user1')).rejects.toBeInstanceOf(BadRequestException);
    prisma.user.findUnique.mockResolvedValue({ id: 'user2' });
    prisma.block.findFirst.mockResolvedValue({ id: 'block1' });
    await expect(service.sendRequest('user1', 'user2')).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('allows only the requester to cancel an outgoing pending request', async () => {
    prisma.friendship.findUnique.mockResolvedValue({
      id: 'friendship1',
      requesterId: 'user1',
      status: 'PENDING',
    });
    prisma.friendship.delete.mockResolvedValue({});

    await expect(service.cancelRequest('user1', 'friendship1')).resolves.toEqual({ cancelled: true });
  });

  it('notifies the requester with accepted friend request type', async () => {
    prisma.friendship.findUnique.mockResolvedValue({
      id: 'friendship1',
      requesterId: 'user1',
      addresseeId: 'user2',
      status: 'PENDING',
    });
    prisma.friendship.update.mockResolvedValue({ id: 'friendship1', status: 'ACCEPTED' });

    await service.respond('user2', 'friendship1', true);

    expect(notifications.create).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'user1',
        actorId: 'user2',
        type: 'FRIEND_REQUEST_ACCEPTED',
      }),
    );
  });
});
