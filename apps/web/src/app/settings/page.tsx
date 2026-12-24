'use client';

import { FormEvent, useEffect, useState } from 'react';
import { Card, CardBody, Button, Spinner } from '@/components/ui';
import { Header } from '@/components/Header';
import { useAuth } from '@/context/AuthContext';
import { useRequireAuth } from '@/hooks/useRequireAuth';
import api from '@/lib/api';
import { getErrorMessage } from '@/lib/errors';
import { logger } from '@/lib/logger';

interface UserSettings {
  email: string;
  username: string;
  displayName: string;
  profile: {
    bio: string;
    phone: string;
    phonePublic: boolean;
    websiteUrl: string;
    location: string;
    interests: string[];
    isPublic: boolean;
    allowAnonymousMessages: boolean;
  };
}

const EMPTY_SETTINGS: UserSettings = {
  email: '',
  username: '',
  displayName: '',
  profile: {
    bio: '',
    phone: '',
    phonePublic: false,
    websiteUrl: '',
    location: '',
    interests: [],
    isPublic: true,
    allowAnonymousMessages: true,
  },
};

const inputClass = 'mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100';

export default function SettingsPage() {
  const { user, isLoading: authLoading } = useRequireAuth();
  const { refreshUser, logout } = useAuth();
  const [settings, setSettings] = useState<UserSettings>(EMPTY_SETTINGS);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isChangingPassword, setIsChangingPassword] = useState(false);
  const [accountError, setAccountError] = useState('');

  useEffect(() => {
    if (!user) return;
    let active = true;

    api.get('/users/me/profile')
      .then((response) => {
        if (!active) return;
        const account = response.data.data;
        const profile = account.profile ?? {};
        setSettings({
          email: account.email,
          username: account.username,
          displayName: account.displayName,
          profile: {
            bio: profile.bio ?? '',
            phone: profile.phone ?? '',
            phonePublic: profile.phonePublic ?? false,
            websiteUrl: profile.websiteUrl ?? '',
            location: profile.location ?? '',
            interests: profile.interests ?? [],
            isPublic: profile.isPublic ?? true,
            allowAnonymousMessages: profile.allowAnonymousMessages ?? true,
          },
        });
      })
      .catch((err) => {
        logger.error('Failed to load account settings', err);
        if (active) setError('Account settings couldn’t be loaded.');
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [user]);

  const updateProfileField = <K extends keyof UserSettings['profile']>(
    key: K,
    value: UserSettings['profile'][K],
  ) => {
    setSettings((current) => ({
      ...current,
      profile: { ...current.profile, [key]: value },
    }));
  };

  const saveSettings = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    setNotice('');
    setIsSaving(true);
    try {
      await api.patch('/users/me/profile', {
        displayName: settings.displayName.trim(),
        bio: settings.profile.bio || null,
        phone: settings.profile.phone || null,
        phonePublic: settings.profile.phonePublic,
        websiteUrl: settings.profile.websiteUrl || null,
        location: settings.profile.location || null,
        interests: settings.profile.interests,
        isPublic: settings.profile.isPublic,
        allowAnonymousMessages: settings.profile.allowAnonymousMessages,
      });
      await refreshUser();
      setNotice('Your profile and privacy settings were saved.');
    } catch (err) {
      logger.error('Failed to save account settings', err);
      setError(getErrorMessage(err, 'Your settings couldn’t be saved.'));
    } finally {
      setIsSaving(false);
    }
  };

  const changePassword = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setAccountError('');
    setNotice('');
    if (newPassword !== confirmPassword) {
      setAccountError('The new passwords do not match.');
      return;
    }

    setIsChangingPassword(true);
    try {
      await api.post('/auth/change-password', { currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setNotice('Your password has been changed. Other active sessions have been signed out.');
    } catch (err) {
      logger.error('Failed to change password', err);
      setAccountError(getErrorMessage(err, 'Your password couldn’t be changed.'));
    } finally {
      setIsChangingPassword(false);
    }
  };

  const deactivateAccount = async () => {
    if (!window.confirm('Deactivate your account? You will be signed out and will need support to restore access.')) {
      return;
    }
    setAccountError('');
    try {
      await api.delete('/users/me/account');
      await logout();
    } catch (err) {
      logger.error('Failed to deactivate account', err);
      setAccountError(getErrorMessage(err, 'Your account couldn’t be deactivated.'));
    }
  };

  if (authLoading || !user || isLoading) {
    return <div className="flex min-h-screen items-center justify-center"><Spinner size="lg" /></div>;
  }

  return (
    <>
      <Header />
      <main className="min-h-screen bg-gray-50 px-4 py-8">
        <div className="mx-auto max-w-3xl space-y-6">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">Settings</h1>
            <p className="mt-1 text-sm text-gray-600">Manage your profile, privacy, and account security.</p>
          </div>

          {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
          {notice && <p role="status" className="rounded-lg bg-green-50 p-3 text-sm text-green-700">{notice}</p>}

          <Card>
            <CardBody className="p-6 sm:p-8">
              <form onSubmit={saveSettings} className="space-y-5">
                <h2 className="text-lg font-semibold text-gray-900">Profile and privacy</h2>
                <div>
                  <label htmlFor="settings-display-name" className="text-sm font-medium text-gray-700">Display name</label>
                  <input
                    id="settings-display-name"
                    className={inputClass}
                    value={settings.displayName}
                    onChange={(event) => setSettings((current) => ({ ...current, displayName: event.target.value }))}
                    maxLength={100}
                    required
                  />
                </div>
                <div>
                  <label htmlFor="settings-bio" className="text-sm font-medium text-gray-700">Bio</label>
                  <textarea
                    id="settings-bio"
                    className={inputClass}
                    value={settings.profile.bio}
                    onChange={(event) => updateProfileField('bio', event.target.value)}
                    maxLength={500}
                    rows={3}
                  />
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="settings-location" className="text-sm font-medium text-gray-700">Location</label>
                    <input
                      id="settings-location"
                      className={inputClass}
                      value={settings.profile.location}
                      onChange={(event) => updateProfileField('location', event.target.value)}
                      maxLength={100}
                    />
                  </div>
                  <div>
                    <label htmlFor="settings-website" className="text-sm font-medium text-gray-700">Website</label>
                    <input
                      id="settings-website"
                      type="url"
                      className={inputClass}
                      value={settings.profile.websiteUrl}
                      onChange={(event) => updateProfileField('websiteUrl', event.target.value)}
                      placeholder="https://example.com"
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor="settings-interests" className="text-sm font-medium text-gray-700">Interests</label>
                  <input
                    id="settings-interests"
                    className={inputClass}
                    value={settings.profile.interests.join(', ')}
                    onChange={(event) => updateProfileField(
                      'interests',
                      event.target.value.split(',').map((interest) => interest.trim()).filter(Boolean),
                    )}
                    placeholder="Reading, nature, music"
                  />
                  <p className="mt-1 text-xs text-gray-500">Separate interests with commas.</p>
                </div>

                <div className="space-y-3 rounded-xl bg-gray-50 p-4">
                  <label className="flex items-start gap-3 text-sm text-gray-700">
                    <input
                      type="checkbox"
                      checked={settings.profile.isPublic}
                      onChange={(event) => updateProfileField('isPublic', event.target.checked)}
                      className="mt-0.5"
                    />
                    <span><strong>Public profile</strong><span className="block text-xs text-gray-500">Turn off to make your profile and public posts visible only to you and people who follow you.</span></span>
                  </label>
                  <label className="flex items-start gap-3 text-sm text-gray-700">
                    <input
                      type="checkbox"
                      checked={settings.profile.allowAnonymousMessages}
                      onChange={(event) => updateProfileField('allowAnonymousMessages', event.target.checked)}
                      className="mt-0.5"
                    />
                    <span><strong>Allow anonymous messages</strong><span className="block text-xs text-gray-500">You can change this whenever you like.</span></span>
                  </label>
                  <label className="flex items-start gap-3 text-sm text-gray-700">
                    <input
                      type="checkbox"
                      checked={settings.profile.phonePublic}
                      onChange={(event) => updateProfileField('phonePublic', event.target.checked)}
                      className="mt-0.5"
                    />
                    <span><strong>Show my phone number on my profile</strong><span className="block text-xs text-gray-500">Only applies when a phone number is set.</span></span>
                  </label>
                </div>
                <div>
                  <label htmlFor="settings-phone" className="text-sm font-medium text-gray-700">Phone number</label>
                  <input
                    id="settings-phone"
                    type="tel"
                    className={inputClass}
                    value={settings.profile.phone}
                    onChange={(event) => updateProfileField('phone', event.target.value)}
                    maxLength={30}
                  />
                </div>
                <Button type="submit" isLoading={isSaving} disabled={isSaving}>
                  Save settings
                </Button>
              </form>
            </CardBody>
          </Card>

          <Card>
            <CardBody className="p-6 sm:p-8">
              <h2 className="text-lg font-semibold text-gray-900">Account details</h2>
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <div><p className="text-xs text-gray-500">Username</p><p className="mt-1 text-sm font-medium">@{settings.username}</p></div>
                <div><p className="text-xs text-gray-500">Email</p><p className="mt-1 text-sm font-medium">{settings.email}</p></div>
              </div>
              <p className="mt-3 text-xs text-gray-500">Username and email changes aren’t available here yet.</p>
            </CardBody>
          </Card>

          <Card>
            <CardBody className="p-6 sm:p-8">
              <form onSubmit={changePassword} className="space-y-4">
                <h2 className="text-lg font-semibold text-gray-900">Change password</h2>
                {accountError && <p role="alert" className="text-sm text-red-600">{accountError}</p>}
                <div>
                  <label htmlFor="current-password" className="text-sm font-medium text-gray-700">Current password</label>
                  <input id="current-password" type="password" autoComplete="current-password" className={inputClass} value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} required />
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="new-password" className="text-sm font-medium text-gray-700">New password</label>
                    <input id="new-password" type="password" autoComplete="new-password" className={inputClass} value={newPassword} onChange={(event) => setNewPassword(event.target.value)} minLength={8} maxLength={100} required />
                  </div>
                  <div>
                    <label htmlFor="confirm-password" className="text-sm font-medium text-gray-700">Confirm new password</label>
                    <input id="confirm-password" type="password" autoComplete="new-password" className={inputClass} value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} minLength={8} maxLength={100} required />
                  </div>
                </div>
                <Button type="submit" variant="outline" isLoading={isChangingPassword} disabled={isChangingPassword}>
                  Update password
                </Button>
              </form>
            </CardBody>
          </Card>

          <Card className="border-red-200">
            <CardBody className="flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between sm:p-8">
              <div>
                <h2 className="font-semibold text-red-700">Deactivate account</h2>
                <p className="mt-1 text-sm text-gray-600">You’ll be signed out and your account will be disabled.</p>
              </div>
              <Button variant="outline" onClick={deactivateAccount} className="border-red-300 text-red-700 hover:bg-red-50">
                Deactivate
              </Button>
            </CardBody>
          </Card>
        </div>
      </main>
    </>
  );
}
