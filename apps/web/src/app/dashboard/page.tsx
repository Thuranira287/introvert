'use client';

import Link from 'next/link';
import { useState, useEffect } from 'react';
import { Card, CardBody, CardHeader, Avatar, Button, Spinner } from '@/components/ui';
import { Header } from '@/components/Header';
import { EmailVerificationBanner } from '@/components/EmailVerificationBanner';
import { MediaFeed } from '@/components/MediaFeed';
import { AdUnit } from '@/components/ads/AdUnit';
import { AD_SLOTS } from '@/components/ads/ad-slots';
import { useRequireAuth } from '@/hooks/useRequireAuth';
import api from '@/lib/api';
import { BookOpen, CalendarDays, Compass, Users } from 'lucide-react';
import { logger } from '@/lib/logger';

interface SuggestedUser {
  id: string;
  username: string;
  displayName: string;
  profile?: { bio?: string };
}

function initialsOf(name: string) {
  return name.split(' ').map((n) => n[0]).join('').toUpperCase();
}

export default function DashboardPage() {
  const { user, isLoading: authLoading } = useRequireAuth();
  const [suggested, setSuggested] = useState<SuggestedUser[]>([]);
  const [stats, setStats] = useState<{ followers: number; following: number; blogs: number } | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [sidebarError, setSidebarError] = useState('');

  useEffect(() => {
    if (!user) return;

    (async () => {
      try {
        const [suggestedRes, statsRes] = await Promise.all([
          api.get('/users/me/suggested'),
          api.get('/users/me/stats'),
        ]);
        setSuggested(suggestedRes.data.data);
        setStats(statsRes.data.data);
      } catch (err) {
        logger.error('Failed to load dashboard data', err);
        setSidebarError('Some dashboard details couldn’t be loaded.');
      } finally {
        setIsLoading(false);
      }
    })();
  }, [user]);

  const followUser = async (userId: string) => {
    try {
      await api.post(`/users/${userId}/follow`);
      setSuggested((prev) => prev.filter((u) => u.id !== userId));
    } catch (err) {
      logger.error('Follow failed', err);
    }
  };

  if (authLoading || !user) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Spinner size="lg" />
      </div>
    );
  }

  return (
    <>
      <Header />

      <main className="min-h-screen bg-[#f6f6f3] px-4 py-6 sm:px-6">
        <div className="max-w-6xl mx-auto">
          {user.isEmailVerified === false && <EmailVerificationBanner />}

          <div className="mb-6">
            <h1 className="text-3xl font-semibold tracking-tight text-[#344737] mb-1">
              Welcome back, {user.displayName}!
            </h1>
            <p className="text-sm text-[#7b8178]">A little space for your people, thoughts, and good moments.</p>
          </div>

          <div className="grid gap-6 lg:grid-cols-[205px_minmax(0,1fr)_280px] lg:gap-7">
            <aside className="hidden lg:block">
              <div className="sticky top-24 space-y-4">
                <Card className="border-[#e8e9e3]">
                  <CardBody className="p-3">
                    <p className="px-2 pb-2 pt-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#969b92]">
                      Your corner
                    </p>
                    <nav aria-label="Dashboard navigation" className="space-y-1">
                      {[
                        { label: 'Discover people', href: '/discover', icon: Compass },
                        { label: 'Communities', href: '/communities', icon: Users },
                        { label: 'Stories & blogs', href: '/blogs', icon: BookOpen },
                        { label: 'Gentle gatherings', href: '/events', icon: CalendarDays },
                      ].map(({ label, href, icon: Icon }) => (
                        <Link
                          key={label}
                          href={href}
                          className="flex items-center gap-3 rounded-xl px-2.5 py-2.5 text-xs font-medium text-[#646b61] transition hover:bg-[#f1f3ee] hover:text-[#344737]"
                        >
                          <Icon size={16} strokeWidth={1.8} /> {label}
                        </Link>
                      ))}
                    </nav>
                  </CardBody>
                </Card>
                <div className="rounded-2xl bg-[#344737] p-4 text-white">
                  <p className="text-sm font-semibold">Your pace is enough.</p>
                  <p className="mt-1.5 text-xs leading-5 text-white/70">
                    Take what you need from this space, and leave the rest for later.
                  </p>
                </div>
              </div>
            </aside>

            <div className="min-w-0 space-y-5">
              <div>
                <h2 className="text-xl font-semibold text-[#344737]">Your feed</h2>
                <p className="mt-1 text-sm text-[#7b8178]">A little from the people and moments around your corner.</p>
              </div>
              <MediaFeed />
            </div>

            <aside className="space-y-5">
              <Card>
                <CardHeader>
                  <h3 className="font-bold text-gray-900">Your Story</h3>
                </CardHeader>
                <CardBody>
                  <div className="flex gap-4 mb-4">
                    <Avatar size="lg" initials={initialsOf(user.displayName)} src={user.profile?.avatarUrl} />
                    <div className="flex-1">
                      <p className="font-medium text-gray-900">{user.displayName}</p>
                      <p className="text-sm text-gray-600">@{user.username}</p>
                    </div>
                  </div>
                  <Button variant="outline" fullWidth asChild>
                    <Link href={`/profile/${user.username}`}>View Profile</Link>
                  </Button>
                  <Button variant="outline" fullWidth className="mt-2" asChild>
                    <Link href="/blogs/new">Write Blog</Link>
                  </Button>
                </CardBody>
              </Card>

              <Card>
                <CardHeader>
                  <h3 className="font-bold text-gray-900">People to Follow</h3>
                </CardHeader>
                <CardBody>
                  {suggested.length === 0 ? (
                    <p className="text-sm text-gray-500">{isLoading ? 'Loading people…' : 'No suggestions right now — check back later.'}</p>
                  ) : (
                    <div className="space-y-4">
                      {suggested.map((s) => (
                        <div key={s.id} className="flex items-center gap-3">
                          <Avatar size="md" initials={initialsOf(s.displayName)} />
                          <div className="flex-1 min-w-0">
                            <p className="font-medium text-gray-900 text-sm truncate">{s.displayName}</p>
                            <p className="text-xs text-gray-600 truncate">{s.profile?.bio}</p>
                          </div>
                          <Button variant="ghost" size="sm" onClick={() => followUser(s.id)}>
                            Follow
                          </Button>
                        </div>
                      ))}
                    </div>
                  )}
                  <Button variant="outline" fullWidth className="mt-4" asChild>
                    <Link href="/discover">Discover More</Link>
                  </Button>
                </CardBody>
              </Card>

              {stats && (
                <Card>
                  <CardHeader>
                    <h3 className="font-bold text-gray-900">Your Stats</h3>
                  </CardHeader>
                  <CardBody>
                    <div className="space-y-3">
                      <div className="flex justify-between">
                        <span className="text-gray-600">Followers</span>
                        <span className="font-bold text-gray-900">{stats.followers}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-600">Following</span>
                        <span className="font-bold text-gray-900">{stats.following}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-600">Your Blogs</span>
                        <span className="font-bold text-gray-900">{stats.blogs}</span>
                      </div>
                    </div>
                  </CardBody>
                </Card>
              )}

              {sidebarError && <p role="status" className="text-xs text-amber-700">{sidebarError}</p>}

              <Card bordered={false} className="p-2">
                <p className="text-[10px] uppercase tracking-wide text-gray-400 mb-1 px-1">Advertisement</p>
                <AdUnit slot={AD_SLOTS.dashboardSidebar} style={{ minHeight: 250 }} />
              </Card>
            </aside>
          </div>
        </div>
      </main>
    </>
  );
}
