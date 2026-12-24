import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { PushService } from './push.service';

export interface CreateNotificationInput {
  userId: string;
  type:
    | 'LIKE'
    | 'COMMENT'
    | 'FOLLOW'
    | 'FRIEND_REQUEST'
    | 'FRIEND_REQUEST_ACCEPTED'
    | 'MESSAGE'
    | 'ANONYMOUS_MESSAGE'
    | 'COMMUNITY_INVITE'
    | 'COMMUNITY_POST'
    | 'EVENT_REMINDER'
    | 'EVENT_RSVP'
    | 'MENTION'
    | 'SYSTEM';
  title: string;
  body?: string;
  data?: Record<string, unknown>;
  actorId?: string;
}

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  // Injected lazily by NotificationsGateway to avoid a circular import
  // (Gateway needs the service to persist; service needs the gateway to
  // push in real time). Set once at gateway bootstrap.
  private emitter?: (userId: string, event: string, payload: unknown) => void;

  constructor(
    private readonly prisma: PrismaService,
    private readonly pushService: PushService,
  ) {}

  registerEmitter(emitter: (userId: string, event: string, payload: unknown) => void) {
    this.emitter = emitter;
  }

  async create(input: CreateNotificationInput) {
    if (input.type === 'MESSAGE' && input.actorId) {
      const recent = await this.prisma.notification.findFirst({
        where: {
          userId: input.userId,
          type: 'MESSAGE',
          isRead: false,
          createdAt: { gte: new Date(Date.now() - 30_000) },
          actorId: input.actorId,
        },
      });
      if (recent) return recent;
    }

    const notification = await this.prisma.notification.create({
      data: {
        userId: input.userId,
        type: input.type,
        title: input.title,
        body: input.body,
        data: input.data as any,
        actorId: input.actorId,
      },
      include: {
        actor: {
          select: {
            id: true,
            username: true,
            displayName: true,
            isVerified: true,
            profile: { select: { avatarUrl: true } },
          },
        },
      },
    });

    // Real-time push to any connected socket
    this.emitter?.(input.userId, 'notification', notification);
    const unreadCount = await this.getUnreadCount(input.userId);
    this.emitter?.(input.userId, 'unreadCount', { count: unreadCount });

    // Mobile push notification (FCM) for offline users
    await this.pushService.sendToUser(input.userId, {
      title: input.title,
      body: input.body ?? '',
      data: input.data,
    });

    return notification;
  }

  async getForUser(userId: string, unreadOnly = false, cursor?: string, take = 20) {
    const safeTake = Math.min(Math.max(take, 1), 50);
    const notifications = await this.prisma.notification.findMany({
      where: { userId, ...(unreadOnly ? { isRead: false } : {}) },
      orderBy: { createdAt: 'desc' },
      take: safeTake + 1,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      include: {
        actor: {
          select: {
            id: true,
            username: true,
            displayName: true,
            isVerified: true,
            profile: { select: { avatarUrl: true } },
          },
        },
      },
    });
    const hasMore = notifications.length > safeTake;
    const items = notifications.slice(0, safeTake);
    return {
      items,
      nextCursor: hasMore ? items[items.length - 1].id : null,
    };
  }

  async getUnreadCount(userId: string) {
    return this.prisma.notification.count({ where: { userId, isRead: false } });
  }

  async markRead(userId: string, notificationId: string) {
    const result = await this.prisma.notification.updateMany({
      where: { id: notificationId, userId },
      data: { isRead: true },
    });
    if (result.count > 0) {
      const unreadCount = await this.getUnreadCount(userId);
      this.emitter?.(userId, 'unreadCount', { count: unreadCount });
    }
    return result;
  }

  async markAllRead(userId: string) {
    const result = await this.prisma.notification.updateMany({
      where: { userId, isRead: false },
      data: { isRead: true },
    });
    this.emitter?.(userId, 'unreadCount', { count: 0 });
    return result;
  }
}
