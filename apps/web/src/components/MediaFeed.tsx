'use client';

import { FormEvent, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowUp, ImagePlus, LoaderCircle, LockKeyhole, MessageCircle, Video } from 'lucide-react';
import { Avatar, Button, Card, CardBody } from '@/components/ui';
import api from '@/lib/api';
import { logger } from '@/lib/logger';

interface MediaPost {
  id: string;
  caption?: string | null;
  mediaUrl: string;
  mediaType: 'IMAGE' | 'VIDEO';
  createdAt: string;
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

function initialsOf(name: string) {
  return name.split(' ').map((part) => part[0]).join('').toUpperCase();
}

export function MediaFeed({ userId, canPost = true }: MediaFeedProps) {
  const [posts, setPosts] = useState<MediaPost[]>([]);
  const [caption, setCaption] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isPosting, setIsPosting] = useState(false);
  const [error, setError] = useState('');
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let active = true;
    const endpoint = userId ? `/media/users/${userId}` : '/media/feed';
    api.get(endpoint)
      .then((response) => {
        if (active) setPosts(response.data.data);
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
  }, [userId]);

  const submitPost = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    if (!selectedFile) {
      setError('Choose a photo or short video first.');
      return;
    }
    if (selectedFile.size > MAX_UPLOAD_BYTES) {
      setError('Photos and videos must be 10 MB or smaller.');
      return;
    }

    const formData = new FormData();
    formData.append('file', selectedFile);
    if (caption.trim()) formData.append('caption', caption.trim());

    setIsPosting(true);
    try {
      const response = await api.post('/media/posts', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setPosts((current) => [response.data.data, ...current]);
      setCaption('');
      setSelectedFile(null);
      if (fileInput.current) fileInput.current.value = '';
    } catch (err) {
      logger.error('Media post upload failed', err);
      setError('Your post couldn’t be uploaded. Check your connection and try again.');
    } finally {
      setIsPosting(false);
    }
  };

  return (
    <div className="space-y-4">
      {canPost && (
        <Card className="overflow-hidden border-[#e7e9e2]">
          <CardBody className="p-4 sm:p-5">
            <form onSubmit={submitPost}>
              <label htmlFor="media-caption" className="mb-3 block text-sm font-semibold text-[#374338]">
                Share a little moment
              </label>
              <textarea
                id="media-caption"
                value={caption}
                onChange={(event) => setCaption(event.target.value)}
                maxLength={500}
                rows={2}
                placeholder="A thought, a photo, or a short clip — at your own pace."
                className="w-full resize-y rounded-xl border border-[#e6e9e1] bg-[#fafbf8] p-3 text-sm text-gray-800 outline-none transition placeholder:text-gray-400 focus:border-[#9aaa91] focus:ring-2 focus:ring-[#e7ede3]"
              />
              <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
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
                    <span className="max-w-40 truncate text-xs text-gray-500" title={selectedFile.name}>
                      {selectedFile.name}
                    </span>
                  )}
                  <span className="hidden items-center gap-1 text-[11px] text-gray-400 sm:inline-flex">
                    <LockKeyhole size={12} /> Max 10 MB
                  </span>
                </div>
                <Button type="submit" size="sm" isLoading={isPosting} disabled={isPosting || !selectedFile}>
                  <ArrowUp size={15} /> Share
                </Button>
              </div>
              {error && <p role="alert" className="mt-3 text-xs text-red-600">{error}</p>}
            </form>
          </CardBody>
        </Card>
      )}

      {isLoading && (
        <div className="flex justify-center py-8 text-[#75836f]">
          <LoaderCircle size={22} className="animate-spin" aria-label="Loading posts" />
        </div>
      )}
      {!isLoading && posts.length === 0 && (
        <Card className="border-[#e7e9e2]">
          <CardBody className="py-8 text-center">
            <Video size={24} className="mx-auto text-[#8b9b84]" />
            <p className="mt-3 text-sm font-medium text-[#555d52]">No moments shared yet.</p>
            {canPost && <p className="mt-1 text-xs text-gray-500">Your first post can be small.</p>}
          </CardBody>
        </Card>
      )}
      {posts.map((post) => (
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
                @{post.user.username} · {new Date(post.createdAt).toLocaleDateString()}
              </p>
            </div>
          </div>
          {post.caption && <p className="px-4 pb-4 text-sm leading-6 text-[#555d52]">{post.caption}</p>}
          {post.mediaType === 'VIDEO' ? (
            <video controls playsInline preload="metadata" className="max-h-[560px] w-full bg-black">
              <source src={post.mediaUrl} />
              Your browser does not support video playback.
            </video>
          ) : (
            // Media URLs are served by Cloudinary and are not statically known to Next Image.
            // eslint-disable-next-line @next/next/no-img-element
            <img src={post.mediaUrl} alt={post.caption || 'Shared moment'} className="max-h-[560px] w-full bg-[#f5f6f2] object-contain" loading="lazy" />
          )}
          <div className="flex items-center justify-between border-t border-[#f0f1ec] px-4 py-3 text-[11px] text-gray-400">
            <span className="flex items-center gap-1.5"><MessageCircle size={13} /> A moment from the community</span>
            <span>{post.mediaType === 'VIDEO' ? 'Short video' : 'Photo'}</span>
          </div>
        </article>
      ))}
    </div>
  );
}
