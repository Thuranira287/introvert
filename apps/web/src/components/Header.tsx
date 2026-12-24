'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { Bell, Menu, X } from 'lucide-react';
import { Avatar, Button } from './ui';
import { useAuth } from '../context/AuthContext';
import { VerificationBadge } from './VerificationBadge';
import { useNotificationsSocket } from '@/hooks/useNotificationsSocket';
import api from '@/lib/api';

const appLinks = [
  { label: 'Home', href: '/dashboard' },
  { label: 'Discover', href: '/discover' },
  { label: 'Blogs', href: '/blogs' },
  { label: 'Communities', href: '/communities' },
  { label: 'Events', href: '/events' },
  { label: 'Following', href: '/dashboard?feed=following' },
  { label: 'Friends', href: '/friends' },
  { label: 'Messages', href: '/messages' },
  { label: 'AI Assistant', href: '/ai-chat' },
];

export const Header: React.FC = () => {
  const { user, logout } = useAuth();
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isNavOpen, setIsNavOpen] = useState(false);
  const [notificationCount, setNotificationCount] = useState(0);
  const notificationSocket = useNotificationsSocket(Boolean(user));

  useEffect(() => {
    if (!user) return;
    api.get('/notifications/unread-count')
      .then((response) => setNotificationCount(response.data.data.count))
      .catch(() => setNotificationCount(0));
  }, [user]);

  useEffect(() => {
    if (!notificationSocket) return;
    const handleUnread = (payload: { count: number }) => setNotificationCount(payload.count);
    notificationSocket.on('unreadCount', handleUnread);
    return () => {
      notificationSocket.off('unreadCount', handleUnread);
    };
  }, [notificationSocket]);

  const initials =
    user?.displayName
      ?.split(' ')
      .map((n) => n[0])
      .join('')
      .toUpperCase() || '?';
  const canAccessAdmin = user?.role === 'ADMIN' || user?.role === 'SUPER_ADMIN';

  return (
    <header className="bg-white border-b border-gray-200 sticky top-0 z-40">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between items-center h-16">
          <Link href="/" className="flex items-center gap-2">
            <Image src="/icon.png" alt="Introvert Corner" width={32} height={32} className="rounded-lg" priority />
            <span className="font-bold text-lg text-gray-900">Introvert Corner</span>
          </Link>

          {user && (
            <nav className="hidden xl:flex items-center gap-4">
              {appLinks.map(({ label, href }) => (
                <Link key={href} href={href} className="text-gray-600 hover:text-gray-900 font-medium">
                  {label}
                </Link>
              ))}
            </nav>
          )}

          <div className="flex items-center gap-4">
            {user ? (
              <>
                <Link
                  href="/notifications"
                  aria-label={`Notifications${notificationCount ? `, ${notificationCount} unread` : ''}`}
                  className="relative rounded-lg p-2 text-gray-600 hover:bg-gray-100"
                >
                  <Bell size={20} />
                  {notificationCount > 0 && (
                    <span className="absolute -right-1 -top-1 min-w-5 rounded-full bg-red-600 px-1 text-center text-[10px] leading-5 text-white">
                      {notificationCount > 99 ? '99+' : notificationCount}
                    </span>
                  )}
                </Link>
                <button
                  type="button"
                  aria-label={isNavOpen ? 'Close navigation menu' : 'Open navigation menu'}
                  aria-expanded={isNavOpen}
                  onClick={() => setIsNavOpen((open) => !open)}
                  className="rounded-lg p-2 text-gray-600 hover:bg-gray-100 xl:hidden"
                >
                  {isNavOpen ? <X size={20} /> : <Menu size={20} />}
                </button>
                <div className="relative">
                  <button
                    type="button"
                    aria-label="Open account menu"
                    aria-expanded={isMenuOpen}
                    onClick={() => setIsMenuOpen(!isMenuOpen)}
                    className="flex items-center gap-2 hover:opacity-80"
                  >
                    <Avatar size="md" initials={initials} src={user.profile?.avatarUrl} />
                    <span className="hidden sm:inline-flex items-center gap-1 text-sm font-medium text-gray-700">
                      {user.displayName}
                      <VerificationBadge verificationType={user.verificationType} size={14} />
                    </span>
                  </button>

                  {isMenuOpen && (
                    <>
                      <div
                        className="fixed inset-0 z-40"
                        onClick={() => setIsMenuOpen(false)}
                      />
                      <div className="absolute right-0 mt-2 w-48 overflow-hidden rounded-lg border border-gray-200 bg-white shadow-lg z-50">
                        <Link
                          href={`/profile/${user.username}`}
                          className="block px-4 py-2 hover:bg-gray-50"
                          onClick={() => setIsMenuOpen(false)}
                        >
                          Profile
                        </Link>
                        <Link
                          href="/settings"
                          className="block px-4 py-2 hover:bg-gray-50"
                          onClick={() => setIsMenuOpen(false)}
                        >
                          Settings
                        </Link>
                        {canAccessAdmin && (
                          <Link
                            href="/admin"
                            className="block px-4 py-2 hover:bg-gray-50"
                            onClick={() => setIsMenuOpen(false)}
                          >
                            Admin dashboard
                          </Link>
                        )}
                        <hr className="my-2" />
                        <button
                          type="button"
                          onClick={() => {
                            setIsMenuOpen(false);
                            logout();
                          }}
                          className="w-full px-4 py-2 text-left text-red-600 hover:bg-red-50"
                        >
                          Logout
                        </button>
                      </div>
                    </>
                  )}
                </div>
              </>
            ) : (
              <>
                <Button variant="outline" size="sm" asChild>
                  <Link href="/login">Login</Link>
                </Button>
                <Button size="sm" asChild>
                  <Link href="/register">Sign Up</Link>
                </Button>
              </>
            )}
          </div>
        </div>
        {user && isNavOpen && (
          <nav aria-label="Mobile navigation" className="grid gap-1 border-t border-gray-100 py-3 xl:hidden">
            {appLinks.map(({ label, href }) => (
              <Link
                key={href}
                href={href}
                onClick={() => setIsNavOpen(false)}
                className="rounded-lg px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
              >
                {label}
              </Link>
            ))}
          </nav>
        )}
      </div>
    </header>
  );
};
