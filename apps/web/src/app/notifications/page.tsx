'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Header } from '@/components/Header';
import { Avatar, Button, Card, CardBody, Spinner } from '@/components/ui';
import { useRequireAuth } from '@/hooks/useRequireAuth';
import { useNotificationsSocket } from '@/hooks/useNotificationsSocket';
import api from '@/lib/api';
import { getErrorMessage } from '@/lib/errors';

interface NotificationItem {
  id: string;
  type: string;
  title: string;
  body?: string;
  data?: Record<string, unknown>;
  isRead: boolean;
  createdAt: string;
  actor?: {
    id: string;
    username: string;
    displayName: string;
    isVerified: boolean;
    profile?: { avatarUrl?: string | null } | null;
  } | null;
}

function initialsOf(name: string) {
  return name.split(' ').map((part) => part[0]).join('').slice(0, 2).toUpperCase();
}

export default function NotificationsPage() {
  const { user, isLoading: authLoading } = useRequireAuth();
  const socket = useNotificationsSocket(Boolean(user));
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const [handledFriendRequests, setHandledFriendRequests] = useState<Set<string>>(new Set());

  const fetchNotifications = useCallback(async (cursor?: string) => {
    if (cursor) setIsLoadingMore(true);
    else setIsLoading(true);
    setError('');
    try {
      const response = await api.get('/notifications', {
        params: { take: 20, ...(cursor ? { cursor } : {}) },
      });
      const payload = response.data.data;
      setNotifications((current) => cursor ? [...current, ...payload.items] : payload.items);
      setNextCursor(payload.nextCursor);
    } catch (err) {
      setError(getErrorMessage(err, 'Notifications couldn’t be loaded.'));
    } finally {
      setIsLoading(false);
      setIsLoadingMore(false);
    }
  }, []);

  useEffect(() => {
    if (user) fetchNotifications();
  }, [user, fetchNotifications]);

  useEffect(() => {
    if (!socket) return;
    const handleNotification = (notification: NotificationItem) => {
      setNotifications((current) =>
        current.some((item) => item.id === notification.id) ? current : [notification, ...current],
      );
    };
    socket.on('notification', handleNotification);
    return () => {
      socket.off('notification', handleNotification);
    };
  }, [socket]);

  const markRead = async (id: string) => {
    try {
      await api.post(`/notifications/${id}/read`);
      setNotifications((current) => current.map((item) => item.id === id ? { ...item, isRead: true } : item));
    } catch (err) {
      setError(getErrorMessage(err, 'This notification couldn’t be marked as read.'));
    }
  };

  const markAllRead = async () => {
    setError('');
    try {
      await api.post('/notifications/read-all');
      setNotifications((current) => current.map((item) => ({ ...item, isRead: true })));
    } catch (err) {
      setError(getErrorMessage(err, 'Notifications couldn’t be marked as read.'));
    }
  };

  const respondToFriendRequest = async (notification: NotificationItem, accept: boolean) => {
    const friendshipId = notification.data?.friendshipId;
    if (typeof friendshipId !== 'string') return;
    setError('');
    try {
      await api.post(`/friendships/${friendshipId}/respond`, { accept });
      await markRead(notification.id);
      setHandledFriendRequests((current) => new Set(current).add(notification.id));
    } catch (err) {
      setError(getErrorMessage(err, 'That friend request couldn’t be updated.'));
    }
  };

  if (authLoading || !user) {
    return <div className="flex min-h-screen items-center justify-center"><Spinner size="lg" /></div>;
  }

  return (
    <>
      <Header />
      <main className="min-h-screen bg-gray-50 px-4 py-8">
        <div className="mx-auto max-w-2xl">
          <div className="mb-5 flex items-center justify-between">
            <div>
              <h1 className="text-3xl font-bold text-gray-900">Notifications</h1>
              <p className="mt-1 text-sm text-gray-600">Messages, friendships, and activity.</p>
            </div>
            <Button variant="outline" size="sm" onClick={markAllRead}>Mark all read</Button>
          </div>

          {error && <p role="alert" className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}

          <Card>
            <CardBody className="divide-y divide-gray-100 p-0">
              {isLoading ? (
                <div className="flex justify-center py-12"><Spinner /></div>
              ) : notifications.length === 0 ? (
                <div className="px-6 py-12 text-center">
                  <p className="font-medium text-gray-900">You’re all caught up</p>
                  <p className="mt-1 text-sm text-gray-500">New activity will appear here.</p>
                </div>
              ) : notifications.map((notification) => {
                const actor = notification.actor;
                const target =
                  notification.type === 'MESSAGE'
                    ? `/messages${actor ? `?to=${actor.id}` : ''}`
                    : actor
                      ? `/profile/${actor.username}`
                      : '/discover';

                return (
                  <article
                    key={notification.id}
                    className={`flex gap-3 px-4 py-4 sm:px-6 ${notification.isRead ? '' : 'bg-indigo-50/60'}`}
                  >
                    {actor ? (
                      <Link href={`/profile/${actor.username}`} aria-label={`View ${actor.displayName}'s profile`}>
                        <Avatar
                          size="md"
                          src={actor.profile?.avatarUrl || undefined}
                          alt={`${actor.displayName}'s profile picture`}
                          initials={initialsOf(actor.displayName)}
                        />
                      </Link>
                    ) : (
                      <Avatar size="md" initials="IC" alt="Introvert Corner notification" />
                    )}
                    <div className="min-w-0 flex-1">
                      <Link
                        href={target}
                        onClick={() => !notification.isRead && void markRead(notification.id)}
                        className="block"
                      >
                        <p className="text-sm font-semibold text-gray-900">{notification.title}</p>
                        {notification.body && <p className="mt-1 line-clamp-2 text-sm text-gray-600">{notification.body}</p>}
                        <p className="mt-1 text-xs text-gray-500">
                          {new Date(notification.createdAt).toLocaleString()}
                        </p>
                      </Link>
                      {notification.type === 'FRIEND_REQUEST' && !handledFriendRequests.has(notification.id) && (
                        <div className="mt-3 flex gap-2">
                          <Button size="sm" onClick={() => void respondToFriendRequest(notification, true)}>Accept</Button>
                          <Button size="sm" variant="outline" onClick={() => void respondToFriendRequest(notification, false)}>Decline</Button>
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
              {nextCursor && (
                <div className="flex justify-center p-4">
                  <Button variant="outline" isLoading={isLoadingMore} onClick={() => fetchNotifications(nextCursor)}>
                    Load more
                  </Button>
                </div>
              )}
            </CardBody>
          </Card>
        </div>
      </main>
    </>
  );
}
