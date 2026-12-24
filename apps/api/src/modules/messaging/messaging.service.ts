import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';

@Injectable()
export class MessagingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notificationsService: NotificationsService,
  ) {}

  /** Persist a message. Blocked-user checks happen here so both the REST
   * fallback and the WebSocket gateway share the same guarantees. */
  async sendMessage(senderId: string, receiverId: string, content: string) {
    if (senderId === receiverId) {
      throw new ForbiddenException('Cannot message yourself');
    }

    const isBlocked = await this.prisma.block.findFirst({
      where: {
        OR: [
          { blockerId: senderId, blockedId: receiverId },
          { blockerId: receiverId, blockedId: senderId },
        ],
      },
    });

    if (isBlocked) {
      throw new ForbiddenException('Unable to send message to this user');
    }

    const receiver = await this.prisma.user.findUnique({
      where: { id: receiverId },
      select: { id: true, isActive: true },
    });
    if (!receiver) {
      throw new NotFoundException('Recipient not found');
    }
    if (!receiver.isActive) {
      throw new ForbiddenException('Unable to message this user');
    }

    const sender = await this.prisma.user.findUnique({
      where: { id: senderId },
      select: { displayName: true },
    });

    const message = await this.prisma.message.create({
      data: { senderId, receiverId, content, isDelivered: true, deliveredAt: new Date() },
      include: {
        sender: {
          select: {
            id: true,
            username: true,
            displayName: true,
            profile: { select: { avatarUrl: true } },
          },
        },
        receiver: {
          select: {
            id: true,
            username: true,
            displayName: true,
            profile: { select: { avatarUrl: true } },
          },
        },
      },
    });

    await this.notificationsService.create({
      userId: receiverId,
      actorId: senderId,
      type: 'MESSAGE',
      title: `New message from ${sender?.displayName ?? 'A user'}`,
      body: content.slice(0, 100),
      data: { senderId, messageId: message.id, conversationId: senderId },
    });

    return message;
  }

  /** List of conversations for a user, most recent first, with unread counts. */
  async getConversations(userId: string) {
    const messages = await this.prisma.message.findMany({
      where: { OR: [{ senderId: userId }, { receiverId: userId }] },
      orderBy: { createdAt: 'desc' },
      include: {
        sender: {
          select: {
            id: true,
            username: true,
            displayName: true,
            profile: { select: { avatarUrl: true } },
          },
        },
        receiver: {
          select: {
            id: true,
            username: true,
            displayName: true,
            profile: { select: { avatarUrl: true } },
          },
        },
      },
    });

    const conversationMap = new Map<string, any>();

    for (const msg of messages) {
      const otherUser = msg.senderId === userId ? msg.receiver : msg.sender;
      if (!conversationMap.has(otherUser.id)) {
        conversationMap.set(otherUser.id, {
          user: otherUser,
          lastMessage: msg.content,
          lastMessageAt: msg.createdAt,
          unreadCount: 0,
        });
      }
      if (msg.receiverId === userId && !msg.isRead) {
        conversationMap.get(otherUser.id).unreadCount += 1;
      }
    }

    return Array.from(conversationMap.values());
  }

  async getConversationMessages(userId: string, otherUserId: string, take = 50, cursor?: string) {
    const safeTake = Math.min(Math.max(take, 1), 100);
    const messages = await this.prisma.message.findMany({
      where: {
        OR: [
          { senderId: userId, receiverId: otherUserId },
          { senderId: otherUserId, receiverId: userId },
        ],
      },
      orderBy: { createdAt: 'desc' },
      take: safeTake + 1,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      include: {
        sender: {
          select: {
            id: true,
            username: true,
            displayName: true,
            profile: { select: { avatarUrl: true } },
          },
        },
        receiver: {
          select: {
            id: true,
            username: true,
            displayName: true,
            profile: { select: { avatarUrl: true } },
          },
        },
      },
    });
    const hasMore = messages.length > safeTake;
    const items = messages.slice(0, safeTake);
    const nextCursor = hasMore ? items[items.length - 1].id : null;
    return { items: items.reverse(), nextCursor };
  }

  async markConversationRead(userId: string, otherUserId: string) {
    return this.prisma.message.updateMany({
      where: { senderId: otherUserId, receiverId: userId, isRead: false },
      data: { isRead: true, readAt: new Date() },
    });
  }

  async getUnreadCount(userId: string) {
    return this.prisma.message.count({ where: { receiverId: userId, isRead: false } });
  }
}
