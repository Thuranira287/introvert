'use client';

import Link from 'next/link';
import { FormEvent, useState, useEffect, useCallback, useRef } from 'react';
import { useParams } from 'next/navigation';
import { Card, CardBody, Avatar, Button, Badge, Spinner } from '@/components/ui';
import { Header } from '@/components/Header';
import { MediaFeed } from '@/components/MediaFeed';
import { VerificationBadge } from '@/components/VerificationBadge';
import { AchievementsGrid } from '@/components/AchievementsGrid';
import { AnalyticsDashboard } from '@/components/AnalyticsDashboard';
import { EarningsPanel } from '@/components/EarningsPanel';
import { AdUnit } from '@/components/ads/AdUnit';
import { AD_SLOTS } from '@/components/ads/ad-slots';
import { useRequireAuth } from '@/hooks/useRequireAuth';
import { useAuth } from '@/context/AuthContext';
import api from '@/lib/api';
import { Globe2, Heart, ImagePlus, MapPin, Pencil, Phone, Sparkles } from 'lucide-react';
import { logger } from '@/lib/logger';
import { getErrorMessage } from '@/lib/errors';

interface ProfileData {
  id: string;
  username: string;
  displayName: string;
  isFollowing: boolean;
  friendshipStatus?: 'NONE' | 'REQUEST_SENT' | 'REQUEST_RECEIVED' | 'FRIENDS';
  friendshipId?: string | null;
  isVerified?: boolean;
  verificationType?: 'ADMIN_GRANTED' | 'PREMIUM' | null;
  profile?: {
    bio?: string;
    phone?: string;
    phonePublic?: boolean;
    websiteUrl?: string;
    avatarUrl?: string;
    interests?: string[];
    location?: string;
    adsEnabled?: boolean;
  };
  _count: { followers: number; following: number; blogs: number };
}

interface UserBlog {
  id: string;
  title: string;
  excerpt?: string;
  slug: string;
  createdAt: string;
  _count: { likes: number };
}

type Tab = 'posts' | 'blogs' | 'achievements' | 'about' | 'dashboard' | 'earnings';

function initialsOf(name: string) {
  return name.split(' ').map((n) => n[0]).join('').toUpperCase();
}

export default function ProfilePage() {
  const { user: currentUser, isLoading: authLoading } = useRequireAuth();
  const { refreshUser } = useAuth();
  const params = useParams<{ username: string }>();
  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [blogs, setBlogs] = useState<UserBlog[]>([]);
  const [activeTab, setActiveTab] = useState<Tab>('blogs');
  const [isLoading, setIsLoading] = useState(true);
  const [isFriendActionLoading, setIsFriendActionLoading] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const [profileError, setProfileError] = useState('');
  const [profileForm, setProfileForm] = useState({ bio: '', phone: '', phonePublic: false, websiteUrl: '' });
  const avatarInput = useRef<HTMLInputElement>(null);

  const isOwnProfile = currentUser?.username === params.username;

  const fetchProfile = useCallback(async () => {
    setIsLoading(true);
    try {
      const profileRes = await api.get(`/users/${params.username}`);
      setProfile(profileRes.data.data);
    } catch (err) {
      logger.error('Failed to load profile', err);
    } finally {
      setIsLoading(false);
    }
  }, [params.username]);

  useEffect(() => {
    if (!currentUser || !params.username) return;
    fetchProfile();
  }, [currentUser, params.username, fetchProfile]);

  // Blog listing endpoint is keyed by userId, not username — fetch once we
  // know the profile's id.
  useEffect(() => {
    if (!profile) return;
    api
      .get(`/blogs/user/${profile.id}/blogs`)
      .then((res) => setBlogs(res.data.data))
      .catch((err) => logger.error('Failed to load user blogs', err));
  }, [profile]);

  // Record a profile view (for the owner's earnings estimate) whenever a
  // different, signed-in user visits — never counts self-views, matching
  // the backend's own guard, but skipping the call here too avoids noise.
  useEffect(() => {
    if (!profile || isOwnProfile) return;
    api.post(`/profile-views/${profile.id}`).catch(() => {
      // Non-critical — don't disrupt the page if this fails.
    });
  }, [profile, isOwnProfile]);

  const toggleFollow = async () => {
    if (!profile) return;
    const wasFollowing = profile.isFollowing;
    setProfile({
      ...profile,
      isFollowing: !wasFollowing,
      _count: { ...profile._count, followers: profile._count.followers + (wasFollowing ? -1 : 1) },
    });
    try {
      wasFollowing ? await api.delete(`/users/${profile.id}/follow`) : await api.post(`/users/${profile.id}/follow`);
      if (isOwnProfile) await refreshUser();
    } catch (err) {
      logger.error('Follow toggle failed', err);
      fetchProfile(); // resync on failure
    }
  };

  const sendFriendRequest = async () => {
    if (!profile) return;
    setIsFriendActionLoading(true);
    setProfileError('');
    try {
      if (profile.friendshipStatus === 'REQUEST_RECEIVED' && profile.friendshipId) {
        await api.post(`/friendships/${profile.friendshipId}/respond`, { accept: true });
      } else if (profile.friendshipStatus === 'REQUEST_SENT' && profile.friendshipId) {
        await api.delete(`/friendships/requests/${profile.friendshipId}`);
      } else if (profile.friendshipStatus === 'FRIENDS') {
        await api.delete(`/friendships/${profile.id}`);
      } else {
        await api.post(`/friendships/${profile.id}/request`);
      }
      await fetchProfile();
    } catch (err) {
      logger.error('Friend action failed', err);
      setProfileError(getErrorMessage(err, 'Could not update this friendship. Please try again.'));
    } finally {
      setIsFriendActionLoading(false);
    }
  };

  const startEditing = () => {
    if (!profile) return;
    setProfileForm({
      bio: profile.profile?.bio ?? '',
      phone: profile.profile?.phone ?? '',
      phonePublic: profile.profile?.phonePublic ?? false,
      websiteUrl: profile.profile?.websiteUrl ?? '',
    });
    setProfileError('');
    setIsEditing(true);
  };

  const saveProfile = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsSavingProfile(true);
    setProfileError('');
    try {
      await api.patch('/users/me/profile', {
        bio: profileForm.bio || null,
        phone: profileForm.phone || null,
        phonePublic: profileForm.phonePublic,
        websiteUrl: profileForm.websiteUrl || null,
      });
      setIsEditing(false);
      await fetchProfile();
      await refreshUser();
    } catch (err) {
      setProfileError(getErrorMessage(err, 'Could not save your profile. Please try again.'));
    } finally {
      setIsSavingProfile(false);
    }
  };

  const uploadAvatar = async (file?: File) => {
    if (!file) return;
    setProfileError('');
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setProfileError('Choose a JPG, PNG, or WebP profile photo.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setProfileError('Profile photos must be 5 MB or smaller.');
      return;
    }

    const formData = new FormData();
    formData.append('file', file);
    setIsUploadingAvatar(true);
    try {
      await api.post('/media/profile/avatar', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      await fetchProfile();
      await refreshUser();
    } catch (err) {
      setProfileError(getErrorMessage(err, 'Could not upload your profile photo.'));
    } finally {
      setIsUploadingAvatar(false);
      if (avatarInput.current) avatarInput.current.value = '';
    }
  };

  if (authLoading || !currentUser || isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Spinner size="lg" />
      </div>
    );
  }

  if (!profile) {
    return (
      <>
        <Header />
        <main className="max-w-3xl mx-auto py-16 px-4 text-center text-gray-600">User not found.</main>
      </>
    );
  }

  const initials = initialsOf(profile.displayName);
  const tabs: Array<{ key: Tab; label: string }> = [
    { key: 'posts', label: 'Moments' },
    { key: 'blogs', label: `Blogs (${blogs.length})` },
    { key: 'achievements', label: 'Achievements' },
    { key: 'about', label: 'About' },
    ...(isOwnProfile ? ([{ key: 'dashboard', label: 'My Progress' }, { key: 'earnings', label: 'Earnings' }] as const) : []),
  ];

  return (
    <>
      <Header />

      <main className="bg-gray-50 min-h-screen py-8 px-4">
        <div className="max-w-4xl mx-auto">
          <Card className="mb-6">
            <CardBody className="p-8">
              <div className="flex flex-col sm:flex-row items-center sm:items-start gap-6">
                <div className="relative">
                  <Avatar size="xl" initials={initials} src={profile.profile?.avatarUrl} />
                  {isOwnProfile && (
                    <>
                      <input
                        ref={avatarInput}
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        className="sr-only"
                        onChange={(event) => void uploadAvatar(event.target.files?.[0])}
                        aria-label="Upload profile photo"
                      />
                      <button
                        type="button"
                        onClick={() => avatarInput.current?.click()}
                        disabled={isUploadingAvatar}
                        className="absolute -bottom-1 -right-1 flex h-8 w-8 items-center justify-center rounded-full border-2 border-white bg-[#344737] text-white shadow-sm hover:bg-[#26372a] disabled:opacity-60"
                        aria-label={isUploadingAvatar ? 'Uploading profile photo' : 'Change profile photo'}
                      >
                        {isUploadingAvatar ? <Spinner size="sm" /> : <ImagePlus size={14} />}
                      </button>
                    </>
                  )}
                </div>

                <div className="flex-1 text-center sm:text-left">
                  <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2 justify-center sm:justify-start">
                    {profile.displayName}
                    <VerificationBadge verificationType={profile.verificationType} size={20} />
                  </h1>
                  <p className="text-gray-600 mb-3">@{profile.username}</p>
                  {profile.profile?.bio && <p className="text-gray-700 mb-4 max-w-lg">{profile.profile.bio}</p>}

                  {profile.profile?.interests && profile.profile.interests.length > 0 && (
                    <div className="flex flex-wrap gap-2 justify-center sm:justify-start mb-4">
                      {profile.profile.interests.map((interest) => (
                        <Badge key={interest} variant="info" size="sm">
                          {interest}
                        </Badge>
                      ))}
                    </div>
                  )}

                  <div className="flex gap-6 justify-center sm:justify-start text-sm">
                    <span>
                      <strong className="text-gray-900">{profile._count.followers}</strong>{' '}
                      <span className="text-gray-600">Followers</span>
                    </span>
                    <span>
                      <strong className="text-gray-900">{profile._count.following}</strong>{' '}
                      <span className="text-gray-600">Following</span>
                    </span>
                  </div>
                </div>

                <div className="flex flex-col gap-2 w-full sm:w-auto">
                  {isOwnProfile ? (
                    <>
                      <Button variant="outline" onClick={startEditing}>
                        <Pencil size={15} /> Edit profile
                      </Button>
                      <Button variant="ghost" asChild>
                        <Link href="/dashboard">Back to Dashboard</Link>
                      </Button>
                      {!profile.verificationType && (
                        <Button asChild>
                          <Link href="/premium" className="flex items-center gap-1.5 justify-center">
                            <Sparkles size={16} /> Get Verified
                          </Link>
                        </Button>
                      )}
                    </>
                  ) : (
                    <>
                      <Button variant={profile.isFollowing ? 'secondary' : 'primary'} onClick={toggleFollow}>
                        {profile.isFollowing ? 'Following' : 'Follow'}
                      </Button>
                      <Button variant="outline" asChild>
                        <Link href={`/messages?to=${profile.id}`}>Message</Link>
                      </Button>
                      <Button
                        variant={profile.friendshipStatus === 'FRIENDS' ? 'secondary' : 'ghost'}
                        onClick={() => void sendFriendRequest()}
                        disabled={isFriendActionLoading}
                        isLoading={isFriendActionLoading}
                      >
                        {profile.friendshipStatus === 'FRIENDS'
                          ? 'Friends · Remove'
                          : profile.friendshipStatus === 'REQUEST_SENT'
                            ? 'Request Sent · Cancel'
                            : profile.friendshipStatus === 'REQUEST_RECEIVED'
                              ? 'Accept Friend Request'
                              : 'Add Friend'}
                      </Button>
                    </>
                  )}
                </div>
              </div>
              {profileError && <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{profileError}</p>}
              {isEditing && (
                <form onSubmit={saveProfile} className="mt-6 grid gap-4 border-t border-gray-100 pt-5">
                  <label className="grid gap-1.5 text-sm font-medium text-gray-700">
                    Bio
                    <textarea
                      maxLength={500}
                      rows={3}
                      value={profileForm.bio}
                      onChange={(event) => setProfileForm((current) => ({ ...current, bio: event.target.value }))}
                      className="rounded-lg border border-gray-300 px-3 py-2 font-normal outline-none focus:border-[#71806c] focus:ring-2 focus:ring-[#e8ede4]"
                    />
                  </label>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <label className="grid gap-1.5 text-sm font-medium text-gray-700">
                      Phone number
                      <input
                        type="tel"
                        maxLength={30}
                        value={profileForm.phone}
                        onChange={(event) => setProfileForm((current) => ({ ...current, phone: event.target.value }))}
                        className="rounded-lg border border-gray-300 px-3 py-2 font-normal outline-none focus:border-[#71806c] focus:ring-2 focus:ring-[#e8ede4]"
                      />
                    </label>
                    <label className="grid gap-1.5 text-sm font-medium text-gray-700">
                      Website
                      <input
                        type="url"
                        maxLength={2048}
                        placeholder="https://example.com"
                        value={profileForm.websiteUrl}
                        onChange={(event) => setProfileForm((current) => ({ ...current, websiteUrl: event.target.value }))}
                        className="rounded-lg border border-gray-300 px-3 py-2 font-normal outline-none focus:border-[#71806c] focus:ring-2 focus:ring-[#e8ede4]"
                      />
                    </label>
                  </div>
                  <label className="flex items-start gap-2 text-sm text-gray-600">
                    <input
                      type="checkbox"
                      checked={profileForm.phonePublic}
                      onChange={(event) => setProfileForm((current) => ({ ...current, phonePublic: event.target.checked }))}
                      className="mt-1 accent-[#52664e]"
                    />
                    Show my phone number on my public profile
                  </label>
                  <div className="flex flex-wrap gap-2">
                    <Button type="submit" isLoading={isSavingProfile} disabled={isSavingProfile}>Save profile</Button>
                    <Button type="button" variant="outline" onClick={() => setIsEditing(false)} disabled={isSavingProfile}>Cancel</Button>
                  </div>
                </form>
              )}
            </CardBody>
          </Card>

          {!isOwnProfile && profile.isVerified && profile.profile?.adsEnabled && (
            <Card bordered={false} className="p-2 mb-6">
              <p className="text-[10px] uppercase tracking-wide text-gray-400 mb-1 px-1">Advertisement</p>
              <AdUnit slot={AD_SLOTS.dashboardSidebar} style={{ minHeight: 120 }} />
            </Card>
          )}

          <div className="flex gap-2 mb-6 border-b border-gray-200 overflow-x-auto">
            {tabs.map((tab) => (
              <button
                key={tab.key}
                onClick={() => setActiveTab(tab.key)}
                className={`px-4 py-3 font-medium border-b-2 transition-colors whitespace-nowrap ${
                  activeTab === tab.key ? 'border-indigo-600 text-indigo-600' : 'border-transparent text-gray-600 hover:text-gray-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {activeTab === 'blogs' && (
            <div className="space-y-4">
              {blogs.length === 0 ? (
                <Card>
                  <CardBody className="text-center py-8 text-gray-500">No blogs published yet.</CardBody>
                </Card>
              ) : (
                blogs.map((blog) => (
                  <Card key={blog.id} hoverable>
                    <CardBody>
                      <Link href={`/blogs/${blog.slug}`}>
                        <h3 className="text-lg font-bold text-gray-900 hover:text-indigo-600 mb-2">{blog.title}</h3>
                      </Link>
                      <p className="text-gray-600 text-sm mb-3">{blog.excerpt}</p>
                      <div className="flex items-center gap-4 text-sm text-gray-500">
                        <span>{new Date(blog.createdAt).toLocaleDateString()}</span>
                        <span className="flex items-center gap-1">
                          <Heart size={14} /> {blog._count.likes}
                        </span>
                      </div>
                    </CardBody>
                  </Card>
                ))
              )}
            </div>
          )}

          {activeTab === 'posts' && <MediaFeed userId={profile.id} canPost={isOwnProfile} />}

          {activeTab === 'achievements' && <AchievementsGrid userId={profile.id} isOwnProfile={isOwnProfile} />}

          {activeTab === 'about' && (
            <Card>
              <CardBody>
                <h3 className="font-bold text-gray-900 mb-3">About {profile.displayName}</h3>
                <p className="text-gray-700 leading-relaxed">
                  {profile.profile?.bio || 'No bio yet.'}
                </p>
                {profile.profile?.location && (
                  <p className="text-gray-500 text-sm mt-3 flex items-center gap-1">
                    <MapPin size={14} /> {profile.profile.location}
                  </p>
                )}
                {profile.profile?.phone && (
                  <p className="mt-3 flex items-center gap-1 text-sm text-gray-500">
                    <Phone size={14} /> {profile.profile.phone}
                    {!profile.profile.phonePublic && isOwnProfile && <span className="text-xs">(private)</span>}
                  </p>
                )}
                {profile.profile?.websiteUrl && (
                  <a
                    href={profile.profile.websiteUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-3 inline-flex items-center gap-1 text-sm text-indigo-600 hover:text-indigo-700"
                  >
                    <Globe2 size={14} /> {profile.profile.websiteUrl}
                  </a>
                )}
              </CardBody>
            </Card>
          )}

          {activeTab === 'dashboard' && isOwnProfile && <AnalyticsDashboard userId={profile.id} />}
          {activeTab === 'earnings' && isOwnProfile && <EarningsPanel />}
        </div>
      </main>
    </>
  );
}
