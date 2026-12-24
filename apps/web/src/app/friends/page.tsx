'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Avatar, Button, Card, CardBody, Spinner } from '@/components/ui';
import { Header } from '@/components/Header';
import { useRequireAuth } from '@/hooks/useRequireAuth';
import api from '@/lib/api';
import { getErrorMessage } from '@/lib/errors';

type Relationship = 'NONE' | 'REQUEST_SENT' | 'REQUEST_RECEIVED' | 'FRIENDS';
type FriendsTab = 'people' | 'friends' | 'requests';

interface Person {
  id: string;
  username: string;
  displayName: string;
  profile?: { avatarUrl?: string | null; bio?: string | null } | null;
  relationship?: Relationship;
  friendshipId?: string | null;
}

interface FriendshipRequest {
  id: string;
  requesterId: string;
  addresseeId: string;
  requester?: Person;
  addressee?: Person;
}

function initialsOf(name: string) {
  return name.split(' ').map((part) => part[0]).join('').slice(0, 2).toUpperCase();
}

export default function FriendsPage() {
  const { user, isLoading: authLoading } = useRequireAuth();
  const [activeTab, setActiveTab] = useState<FriendsTab>('people');
  const [people, setPeople] = useState<Person[]>([]);
  const [friends, setFriends] = useState<Person[]>([]);
  const [incoming, setIncoming] = useState<FriendshipRequest[]>([]);
  const [outgoing, setOutgoing] = useState<FriendshipRequest[]>([]);
  const [search, setSearch] = useState('');
  const [nextSkip, setNextSkip] = useState<number | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [busyIds, setBusyIds] = useState<Set<string>>(new Set());

  const loadPeople = useCallback(async (query: string, skip = 0) => {
    if (skip === 0) setIsLoading(true);
    else setIsLoadingMore(true);
    setError('');
    try {
      const response = await api.get('/friendships/people', {
        params: { q: query.trim(), skip, take: 20 },
      });
      const result = response.data.data;
      setPeople((current) => skip ? [...current, ...result.items] : result.items);
      setNextSkip(result.nextSkip);
    } catch (err) {
      setError(getErrorMessage(err, 'People couldn’t be loaded.'));
    } finally {
      setIsLoading(false);
      setIsLoadingMore(false);
    }
  }, []);

  const loadRelationships = useCallback(async () => {
    setError('');
    try {
      const [friendsResponse, incomingResponse, outgoingResponse] = await Promise.all([
        api.get('/friendships'),
        api.get('/friendships/requests/pending'),
        api.get('/friendships/requests/sent'),
      ]);
      setFriends(friendsResponse.data.data);
      setIncoming(incomingResponse.data.data);
      setOutgoing(outgoingResponse.data.data);
    } catch (err) {
      setError(getErrorMessage(err, 'Friend requests couldn’t be loaded.'));
    }
  }, []);

  useEffect(() => {
    if (!user) return;
    const timer = window.setTimeout(() => {
      void loadPeople(search);
    }, search ? 250 : 0);
    return () => window.clearTimeout(timer);
  }, [user, search, loadPeople]);

  useEffect(() => {
    if (user) void loadRelationships();
  }, [user, loadRelationships]);

  const withBusy = async (id: string, action: () => Promise<void>) => {
    setActionError('');
    setBusyIds((current) => new Set(current).add(id));
    try {
      await action();
      await Promise.all([loadPeople(search), loadRelationships()]);
    } catch (err) {
      setActionError(getErrorMessage(err, 'That friendship action couldn’t be completed.'));
    } finally {
      setBusyIds((current) => {
        const next = new Set(current);
        next.delete(id);
        return next;
      });
    }
  };

  const sendRequest = (person: Person) => withBusy(person.id, async () => {
    if (person.relationship === 'REQUEST_RECEIVED' && person.friendshipId) {
      await api.post(`/friendships/${person.friendshipId}/respond`, { accept: true });
    } else {
      await api.post(`/friendships/${person.id}/request`);
    }
  });

  const cancelRequest = (friendshipId: string) => withBusy(friendshipId, async () => {
    await api.delete(`/friendships/requests/${friendshipId}`);
  });

  const respondToRequest = (request: FriendshipRequest, accept: boolean) => withBusy(request.id, async () => {
    await api.post(`/friendships/${request.id}/respond`, { accept });
  });

  const removeFriend = (personId: string) => withBusy(personId, async () => {
    await api.delete(`/friendships/${personId}`);
  });

  if (authLoading || !user) {
    return <div className="flex min-h-screen items-center justify-center"><Spinner size="lg" /></div>;
  }

  const tabs: Array<{ key: FriendsTab; label: string; count?: number }> = [
    { key: 'people', label: 'Find people' },
    { key: 'friends', label: 'Friends', count: friends.length },
    { key: 'requests', label: 'Requests', count: incoming.length },
  ];

  const renderPerson = (person: Person, actions: React.ReactNode) => (
    <Card key={person.id}>
      <CardBody className="flex items-center gap-3 p-4">
        <Link href={`/profile/${person.username}`} className="shrink-0">
          <Avatar
            size="lg"
            src={person.profile?.avatarUrl || undefined}
            alt={`${person.displayName}'s profile picture`}
            initials={initialsOf(person.displayName)}
          />
        </Link>
        <div className="min-w-0 flex-1">
          <Link href={`/profile/${person.username}`} className="font-semibold text-gray-900 hover:text-indigo-600">
            {person.displayName}
          </Link>
          <p className="text-sm text-gray-500">@{person.username}</p>
          {person.profile?.bio && <p className="mt-1 line-clamp-2 text-sm text-gray-600">{person.profile.bio}</p>}
        </div>
        <div className="flex shrink-0 flex-col gap-2 sm:flex-row">{actions}</div>
      </CardBody>
    </Card>
  );

  const requestUser = (request: FriendshipRequest, isIncoming: boolean) =>
    isIncoming ? request.requester : request.addressee;

  return (
    <>
      <Header />
      <main className="min-h-screen bg-gray-50 px-4 py-8">
        <div className="mx-auto max-w-4xl">
          <div className="mb-6">
            <h1 className="text-3xl font-bold text-gray-900">Friends</h1>
            <p className="mt-1 text-sm text-gray-600">Find people, manage requests, and see your friends.</p>
          </div>

          <div className="mb-5 flex gap-2 overflow-x-auto border-b border-gray-200">
            {tabs.map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={`whitespace-nowrap border-b-2 px-4 py-3 text-sm font-medium ${
                  activeTab === tab.key
                    ? 'border-indigo-600 text-indigo-700'
                    : 'border-transparent text-gray-600 hover:text-gray-900'
                }`}
              >
                {tab.label}{tab.count ? ` (${tab.count})` : ''}
              </button>
            ))}
          </div>

          {activeTab === 'people' && (
            <div className="mb-5">
              <label htmlFor="friends-search" className="sr-only">Search people</label>
              <input
                id="friends-search"
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search by name or username..."
                className="w-full rounded-lg border border-gray-300 bg-white px-4 py-3 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
              />
            </div>
          )}

          {error && <p role="alert" className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
          {actionError && <p role="alert" className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{actionError}</p>}

          {isLoading && activeTab === 'people' ? (
            <div className="flex justify-center py-16"><Spinner size="lg" /></div>
          ) : activeTab === 'people' ? (
            <div className="space-y-3">
              {people.length === 0 ? (
                <Card><CardBody className="py-12 text-center text-sm text-gray-600">No people found.</CardBody></Card>
              ) : people.map((person) => {
                const busy = busyIds.has(person.id);
                const relationship = person.relationship ?? 'NONE';
                return renderPerson(person, relationship === 'FRIENDS' ? (
                  <Button size="sm" variant="secondary" disabled>Friends</Button>
                ) : relationship === 'REQUEST_SENT' ? (
                  <Button size="sm" variant="outline" disabled={busy} isLoading={busy}
                    onClick={() => person.friendshipId && void cancelRequest(person.friendshipId)}>
                    Request sent · Cancel
                  </Button>
                ) : (
                  <Button size="sm" disabled={busy} isLoading={busy} onClick={() => void sendRequest(person)}>
                    {relationship === 'REQUEST_RECEIVED' ? 'Accept request' : 'Add friend'}
                  </Button>
                ));
              })}
              {nextSkip !== null && (
                <div className="flex justify-center pt-3">
                  <Button variant="outline" isLoading={isLoadingMore} onClick={() => void loadPeople(search, nextSkip)}>
                    Load more
                  </Button>
                </div>
              )}
            </div>
          ) : activeTab === 'friends' ? (
            friends.length ? (
              <div className="space-y-3">
                {friends.map((person) => renderPerson(person, (
                  <Button size="sm" variant="outline" disabled={busyIds.has(person.id)} isLoading={busyIds.has(person.id)}
                    onClick={() => void removeFriend(person.id)}>
                    Remove friend
                  </Button>
                )))}
              </div>
            ) : <Card><CardBody className="py-12 text-center text-sm text-gray-600">You haven’t added any friends yet. Find people to get started.</CardBody></Card>
          ) : (
            <div className="space-y-6">
              <section>
                <h2 className="mb-3 text-lg font-semibold text-gray-900">Incoming requests</h2>
                {incoming.length ? (
                  <div className="space-y-3">
                    {incoming.map((request) => {
                      const person = requestUser(request, true);
                      return person && renderPerson({ ...person }, (
                        <>
                          <Button size="sm" disabled={busyIds.has(request.id)} isLoading={busyIds.has(request.id)}
                            onClick={() => void respondToRequest(request, true)}>Accept</Button>
                          <Button size="sm" variant="outline" disabled={busyIds.has(request.id)}
                            onClick={() => void respondToRequest(request, false)}>Decline</Button>
                        </>
                      ));
                    })}
                  </div>
                ) : <p className="rounded-lg bg-white p-4 text-sm text-gray-500">No incoming requests.</p>}
              </section>
              <section>
                <h2 className="mb-3 text-lg font-semibold text-gray-900">Sent requests</h2>
                {outgoing.length ? (
                  <div className="space-y-3">
                    {outgoing.map((request) => {
                      const person = requestUser(request, false);
                      return person && renderPerson({ ...person }, (
                        <Button size="sm" variant="outline" disabled={busyIds.has(request.id)} isLoading={busyIds.has(request.id)}
                          onClick={() => void cancelRequest(request.id)}>Cancel request</Button>
                      ));
                    })}
                  </div>
                ) : <p className="rounded-lg bg-white p-4 text-sm text-gray-500">No sent requests.</p>}
              </section>
            </div>
          )}
        </div>
      </main>
    </>
  );
}
