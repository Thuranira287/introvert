'use client';

import { FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowUp,
  Heart,
  ImagePlus,
  LoaderCircle,
  LockKeyhole,
  Pencil,
  Share2,
  Trash2,
  Video,
  X,
} from 'lucide-react';
import { Avatar, Button, Card, CardBody } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import api from '@/lib/api';
import { logger } from '@/lib/logger';

type Audience = 'PUBLIC' | 'FOLLOWERS' | 'PRIVATE';
type FeedTab = 'for-you' | 'following' | 'latest';

interface MediaPost {
  id: string;
  caption?: string | null;
  mediaUrl?: string | null;
  mediaType?: 'IMAGE' | 'VIDEO' | null;
  audience: Audience;
  createdAt: string;
  likeCount: number;
  likedByMe: boolean;
  user: {
    id: string;
    username: string;
    displayName: string;
    profile?: { avatarUrl?: string | null };
  };
}

interface MediaFeedProps {
  userId?: string;
  canPost?: boolean;
}

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
const TABS: { id: FeedTab; label: string }[] = [
  { id: 'for-you', label: 'For you' },
  { id: 'following', label: 'Following' },
  { id: 'latest', label: 'Latest' },
];

function initialsOf(name: string) {
  return name.split(' ').map((part) => part[0]).join('').toUpperCase();
}

function normalizePost(post: MediaPost & { _count?: { likes: number } }): MediaPost {
  return {
    ...post,
    likeCount: post.likeCount ?? post._count?.likes ?? 0,
    likedByMe: post.likedByMe ?? false,
  };
}

export function MediaFeed({ userId, canPost = true }: MediaFeedProps) {
  const { user } = useAuth();
  const [posts, setPosts] = useState<MediaPost[]>([]);
  const [caption, setCaption] = useState('');
  const [audience, setAudience] = useState<Audience>('PUBLIC');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [tab, setTab] = useState<FeedTab>('for-you');
  const [sharedPostId, setSharedPostId] = useState<string | null>(null);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [isPosting, setIsPosting] = useState(false);
  const [pendingLikes, setPendingLikes] = useState<Set<string>>(new Set());
  const [editingPostId, setEditingPostId] = useState<string | null>(null);
  const [editCaption, setEditCaption] = useState('');
  const [editAudience, setEditAudience] = useState<Audience>('PUBLIC');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [reloadVersion, setReloadVersion] = useState(0);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let active = true;
    setIsLoading(true);
    setError('');
    setPosts([]);

    const sharedId = userId ? null : new URLSearchParams(window.location.search).get('post');
    setSharedPostId(sharedId);
    if (!userId && !sharedId) {
      const requestedTab = new URLSearchParams(window.location.search).get('feed');
      if (
        (requestedTab === 'for-you' || requestedTab === 'following' || requestedTab === 'latest')
        && requestedTab !== tab
      ) {
        setTab(requestedTab);
        return () => {
          active = false;
        };
      }
    }

    const request = userId
      ? api.get(`/media/users/${userId}`)
      : sharedId
        ? api.get(`/media/posts/${encodeURIComponent(sharedId)}`)
        : api.get('/media/feed', { params: { tab, limit: 10 } });

    request
      .then((response) => {
        if (!active) return;
        if (userId) {
          setPosts(response.data.data.map((post: MediaPost & { _count?: { likes: number } }) => normalizePost(post)));
          setNextCursor(null);
        } else if (sharedId) {
          setPosts([normalizePost(response.data.data)]);
          setNextCursor(null);
        } else {
          const page = response.data.data;
          setPosts(page.items.map((post: MediaPost) => normalizePost(post)));
          setNextCursor(page.nextCursor);
        }
      })
      .catch((err) => {
        logger.error('Failed to load media posts', err);
        if (active) setError('Posts couldn’t be loaded right now.');
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [userId, tab, reloadVersion]);

  const loadMore = async () => {
    if (!nextCursor || isLoadingMore) return;
    setIsLoadingMore(true);
    setError('');
    try {
      const response = await api.get('/media/feed', { params: { tab, limit: 10, cursor: nextCursor } });
      const page = response.data.data;
      setPosts((current) => [...current, ...page.items.map((post: MediaPost) => normalizePost(post))]);
      setNextCursor(page.nextCursor);
    } catch (err) {
      logger.error('Failed to load more feed posts', err);
      setError('More posts couldn’t be loaded. Please try again.');
    } finally {
      setIsLoadingMore(false);
    }
  };

  const submitPost = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    setNotice('');
    if (!caption.trim() && !selectedFile) {
      setError('Write a note or choose a photo or short video.');
      return;
    }
    if (selectedFile && selectedFile.size > MAX_UPLOAD_BYTES) {
      setError('Photos and videos must be 10 MB or smaller.');
      return;
    }

    const formData = new FormData();
    if (selectedFile) formData.append('file', selectedFile);
    if (caption.trim()) formData.append('caption', caption.trim());
    formData.append('audience', audience);

    setIsPosting(true);
    try {
      const response = await api.post('/media/posts', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setPosts((current) => [normalizePost(response.data.data), ...current]);
      setCaption('');
      setAudience('PUBLIC');
      setSelectedFile(null);
      if (fileInput.current) fileInput.current.value = '';
      setNotice('Your post is live.');
    } catch (err) {
      logger.error('Post creation failed', err);
      setError('Your post couldn’t be shared. Check your connection and try again.');
    } finally {
      setIsPosting(false);
    }
  };

  const toggleLike = async (post: MediaPost) => {
    if (pendingLikes.has(post.id)) return;
    setPendingLikes((current) => new Set(current).add(post.id));
    setPosts((current) => current.map((item) => item.id === post.id
      ? { ...item, likedByMe: !item.likedByMe, likeCount: item.likeCount + (item.likedByMe ? -1 : 1) }
      : item));

    try {
      const response = await api.post(`/media/posts/${post.id}/like`);
      if (response.data.data.liked === post.likedByMe) {
        setPosts((current) => current.map((item) => item.id === post.id
          ? { ...item, likedByMe: response.data.data.liked, likeCount: item.likeCount + (response.data.data.liked ? 1 : -1) }
          : item));
      }
    } catch (err) {
      logger.error('Post reaction failed', err);
      setPosts((current) => current.map((item) => item.id === post.id
        ? { ...item, likedByMe: post.likedByMe, likeCount: post.likeCount }
        : item));
      setError('Your reaction couldn’t be saved.');
    } finally {
      setPendingLikes((current) => {
        const next = new Set(current);
        next.delete(post.id);
        return next;
      });
    }
  };

  const startEditing = (post: MediaPost) => {
    setEditingPostId(post.id);
    setEditCaption(post.caption ?? '');
    setEditAudience(post.audience);
    setError('');
  };

  const saveEdit = async (event: FormEvent<HTMLFormElement>, post: MediaPost) => {
    event.preventDefault();
    if (!editCaption.trim() && !post.mediaUrl) {
      setError('A post needs text or media.');
      return;
    }
    setError('');
    try {
      const response = await api.patch(`/media/posts/${post.id}`, {
        caption: editCaption,
        audience: editAudience,
      });
      setPosts((current) => current.map((item) => item.id === post.id
        ? normalizePost({ ...item, ...response.data.data })
        : item));
      setEditingPostId(null);
      setNotice('Your post was updated.');
    } catch (err) {
      logger.error('Post update failed', err);
      setError('Your post couldn’t be updated.');
    }
  };

  const deletePost = async (post: MediaPost) => {
    if (!window.confirm('Delete this post? This can’t be undone.')) return;
    setError('');
    try {
      await api.delete(`/media/posts/${post.id}`);
      setPosts((current) => current.filter((item) => item.id !== post.id));
      setNotice('Your post was deleted.');
    } catch (err) {
      logger.error('Post deletion failed', err);
      setError('Your post couldn’t be deleted.');
    }
  };

  const sharePost = useCallback(async (post: MediaPost) => {
    const url = `${window.location.origin}/dashboard?post=${encodeURIComponent(post.id)}`;
    setError('');
    try {
      if (navigator.share) {
        await navigator.share({ title: 'Introvert Corner', url });
      } else {
        await navigator.clipboard.writeText(url);
        setNotice('Post link copied.');
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      logger.error('Post sharing failed', err);
      setError('The post link couldn’t be shared from this browser.');
    }
  }, []);

  const selectTab = (nextTab: FeedTab) => {
    setTab(nextTab);
    setNextCursor(null);
    setNotice('');
    if (!userId && !sharedPostId) {
      const url = new URL(window.location.href);
      url.searchParams.set('feed', nextTab);
      window.history.replaceState(null, '', url.toString());
    }
  };

  return (
    <div className="space-y-4">
      {canPost && (
        <Card className="overflow-hidden border-[#e7e9e2]">
          <CardBody className="p-4 sm:p-5">
            <form onSubmit={submitPost}>
              <div className="flex items-start gap-3">
                <Avatar
                  size="md"
                  initials={user ? initialsOf(user.displayName) : '?'}
                  src={user?.profile?.avatarUrl}
                />
                <div className="min-w-0 flex-1">
                  <label htmlFor="media-caption" className="mb-2 block text-sm font-semibold text-[#374338]">
                    Share a little moment
                  </label>
                  <textarea
                    id="media-caption"
                    value={caption}
                    onChange={(event) => setCaption(event.target.value)}
                    maxLength={500}
                    rows={3}
                    placeholder="A thought, a photo, or a short clip — at your own pace."
                    className="w-full resize-y rounded-xl border border-[#e6e9e1] bg-[#fafbf8] p-3 text-sm text-gray-800 outline-none transition placeholder:text-gray-400 focus:border-[#9aaa91] focus:ring-2 focus:ring-[#e7ede3]"
                  />
                </div>
              </div>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    ref={fileInput}
                    type="file"
                    accept="image/jpeg,image/png,image/webp,video/mp4,video/webm"
                    onChange={(event) => setSelectedFile(event.target.files?.[0] ?? null)}
                    className="sr-only"
                    id="media-file"
                    aria-label="Choose a photo or video"
                  />
                  <label
                    htmlFor="media-file"
                    className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-[#f0f3ed] px-3 py-2 text-xs font-semibold text-[#596e56] transition hover:bg-[#e6ece1]"
                  >
                    <ImagePlus size={15} /> Photo or video
                  </label>
                  {selectedFile && (
                    <span className="inline-flex max-w-48 items-center gap-1 text-xs text-gray-500">
                      <span className="truncate" title={selectedFile.name}>{selectedFile.name}</span>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedFile(null);
                          if (fileInput.current) fileInput.current.value = '';
                        }}
                        aria-label="Remove selected media"
                        className="rounded-full p-1 hover:bg-gray-100"
                      >
                        <X size={13} />
                      </button>
                    </span>
                  )}
                  <label htmlFor="post-audience" className="sr-only">Who can see this post?</label>
                  <select
                    id="post-audience"
                    value={audience}
                    onChange={(event) => setAudience(event.target.value as Audience)}
                    className="rounded-full border border-[#e6e9e1] bg-white px-3 py-2 text-xs text-[#596e56] outline-none focus:ring-2 focus:ring-[#e7ede3]"
                  >
                    <option value="PUBLIC">Everyone</option>
                    <option value="FOLLOWERS">People who follow me</option>
                    <option value="PRIVATE">Only me</option>
                  </select>
                </div>
                <Button type="submit" size="sm" isLoading={isPosting} disabled={isPosting || (!caption.trim() && !selectedFile)}>
                  <ArrowUp size={15} /> Share
                </Button>
              </div>
              {error && <p role="alert" className="mt-3 text-xs text-red-600">{error}</p>}
              {notice && <p role="status" className="mt-3 text-xs text-[#596e56]">{notice}</p>}
            </form>
          </CardBody>
        </Card>
      )}

      {sharedPostId && (
        <div className="flex items-center justify-between rounded-xl bg-[#f0f3ed] px-4 py-2.5 text-xs text-[#596e56]">
          <span>You’re viewing a shared post.</span>
          <Link href="/dashboard" className="font-semibold hover:underline">Back to your feed</Link>
        </div>
      )}

      {!userId && !sharedPostId && (
        <div className="flex gap-1 border-b border-[#e5e8e1]" role="tablist" aria-label="Feed selection">
          {TABS.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              onClick={() => selectTab(id)}
              className={`rounded-t-lg border-b-2 px-4 py-2.5 text-sm font-medium transition ${
                tab === id
                  ? 'border-[#596e56] text-[#344737]'
                  : 'border-transparent text-[#82897e] hover:text-[#596e56]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      )}

      {error && !canPost && (
        <div role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
          <button type="button" onClick={() => setReloadVersion((version) => version + 1)} className="ml-2 underline">
            Try again
          </button>
        </div>
      )}

      {isLoading && (
        <div className="flex justify-center py-8 text-[#75836f]">
          <LoaderCircle size={22} className="animate-spin" aria-label="Loading posts" />
        </div>
      )}
      {!isLoading && posts.length === 0 && !error && (
        <Card className="border-[#e7e9e2]">
          <CardBody className="py-8 text-center">
            <Video size={24} className="mx-auto text-[#8b9b84]" />
            <p className="mt-3 text-sm font-medium text-[#555d52]">
              {tab === 'following' && !userId
                ? 'Your following feed is quiet for now.'
                : tab === 'for-you' && !userId
                  ? 'No new moments to discover just yet.'
                  : 'No moments shared yet.'}
            </p>
            {canPost && <p className="mt-1 text-xs text-gray-500">Your first post can be small.</p>}
            {tab === 'following' && !userId && (
              <Link href="/discover" className="mt-3 inline-block text-xs font-semibold text-[#596e56] hover:underline">
                Discover people to follow
              </Link>
            )}
          </CardBody>
        </Card>
      )}
      {!isLoading && posts.map((post) => (
        <article key={post.id} className="overflow-hidden rounded-2xl border border-[#e7e9e2] bg-white shadow-[0_3px_14px_rgba(34,41,34,0.03)]">
          <div className="flex items-center gap-3 p-4">
            <Avatar
              size="md"
              initials={initialsOf(post.user.displayName)}
              src={post.user.profile?.avatarUrl ?? undefined}
            />
            <div className="min-w-0 flex-1">
              <Link href={`/profile/${post.user.username}`} className="block truncate text-sm font-semibold text-[#374338] hover:text-[#667b62]">
                {post.user.displayName}
              </Link>
              <p className="text-[11px] text-gray-400">
                @{post.user.username} · {new Date(post.createdAt).toLocaleString()}
              </p>
            </div>
            <span className="hidden items-center gap-1 rounded-full bg-[#f4f6f1] px-2.5 py-1 text-[10px] text-[#71806c] sm:inline-flex">
              <LockKeyhole size={11} />
              {post.audience === 'PUBLIC' ? 'Everyone' : post.audience === 'FOLLOWERS' ? 'Followers' : 'Only me'}
            </span>
            {user?.id === post.user.id && editingPostId !== post.id && (
              <div className="flex items-center gap-1">
                <button type="button" onClick={() => startEditing(post)} aria-label="Edit post" className="rounded-full p-2 text-gray-400 hover:bg-gray-100 hover:text-[#596e56]">
                  <Pencil size={15} />
                </button>
                <button type="button" onClick={() => deletePost(post)} aria-label="Delete post" className="rounded-full p-2 text-gray-400 hover:bg-red-50 hover:text-red-600">
                  <Trash2 size={15} />
                </button>
              </div>
            )}
          </div>

          {editingPostId === post.id ? (
            <form onSubmit={(event) => saveEdit(event, post)} className="space-y-3 px-4 pb-4">
              <textarea
                value={editCaption}
                onChange={(event) => setEditCaption(event.target.value)}
                maxLength={500}
                rows={3}
                aria-label="Edit post text"
                className="w-full rounded-xl border border-[#e6e9e1] p-3 text-sm outline-none focus:ring-2 focus:ring-[#e7ede3]"
              />
              <div className="flex items-center justify-between gap-3">
                <select
                  value={editAudience}
                  onChange={(event) => setEditAudience(event.target.value as Audience)}
                  aria-label="Post audience"
                  className="rounded-full border border-[#e6e9e1] bg-white px-3 py-2 text-xs text-[#596e56]"
                >
                  <option value="PUBLIC">Everyone</option>
                  <option value="FOLLOWERS">People who follow me</option>
                  <option value="PRIVATE">Only me</option>
                </select>
                <div className="flex gap-2">
                  <button type="button" onClick={() => setEditingPostId(null)} className="rounded-full px-3 py-2 text-xs text-gray-500 hover:bg-gray-100">
                    Cancel
                  </button>
                  <Button type="submit" size="sm">Save changes</Button>
                </div>
              </div>
            </form>
          ) : (
            <>
              {post.caption && <p className="whitespace-pre-wrap px-4 pb-4 text-sm leading-6 text-[#555d52]">{post.caption}</p>}
              {post.mediaUrl && post.mediaType === 'VIDEO' ? (
                <video controls playsInline preload="metadata" className="max-h-[560px] w-full bg-black">
                  <source src={post.mediaUrl} />
                  Your browser does not support video playback.
                </video>
              ) : post.mediaUrl ? (
                // Media URLs are served by Cloudinary and are not statically known to Next Image.
                // eslint-disable-next-line @next/next/no-img-element
                <img src={post.mediaUrl} alt={post.caption || 'Shared moment'} className="max-h-[560px] w-full bg-[#f5f6f2] object-contain" loading="lazy" />
              ) : null}
              <div className="flex items-center justify-between border-t border-[#f0f1ec] px-4 py-2">
                <button
                  type="button"
                  onClick={() => toggleLike(post)}
                  disabled={pendingLikes.has(post.id)}
                  aria-pressed={post.likedByMe}
                  className={`inline-flex items-center gap-2 rounded-lg px-2 py-2 text-xs font-medium transition ${
                    post.likedByMe ? 'text-rose-600' : 'text-[#777d74] hover:bg-[#f7f8f5] hover:text-rose-600'
                  }`}
                >
                  <Heart size={15} fill={post.likedByMe ? 'currentColor' : 'none'} />
                  {post.likeCount} {post.likeCount === 1 ? 'kind reaction' : 'kind reactions'}
                </button>
                <button
                  type="button"
                  onClick={() => sharePost(post)}
                  className="inline-flex items-center gap-2 rounded-lg px-2 py-2 text-xs font-medium text-[#777d74] transition hover:bg-[#f7f8f5] hover:text-[#52664e]"
                >
                  <Share2 size={15} /> Share
                </button>
              </div>
            </>
          )}
        </article>
      ))}

      {!isLoading && nextCursor && (
        <div className="flex justify-center py-2">
          <Button variant="outline" onClick={loadMore} isLoading={isLoadingMore} disabled={isLoadingMore}>
            Load more
          </Button>
        </div>
      )}

    </div>
  );
}
