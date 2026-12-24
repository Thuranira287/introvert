'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, BookOpen, Compass, Feather, Users } from 'lucide-react';
import { Header } from '@/components/Header';
import { Card, CardBody } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import api from '@/lib/api';
import { logger } from '@/lib/logger';

interface FeaturedBlog {
  id: string;
  title: string;
  excerpt?: string | null;
  slug: string;
  author: { displayName: string; username: string };
}

const features = [
  {
    icon: Feather,
    title: 'Share at your pace',
    description: 'Post a thought, photo, or short video, with control over who can see it.',
  },
  {
    icon: Compass,
    title: 'Find your people',
    description: 'Discover members and conversations that feel like a good fit.',
  },
  {
    icon: Users,
    title: 'Join a community',
    description: 'Explore groups built around shared interests and quieter connection.',
  },
  {
    icon: BookOpen,
    title: 'Read thoughtful stories',
    description: 'Browse longer-form writing from people in the community.',
  },
];

export default function HomePage() {
  const { user, isLoading } = useAuth();
  const router = useRouter();
  const [featuredBlogs, setFeaturedBlogs] = useState<FeaturedBlog[]>([]);
  const [isLoadingBlogs, setIsLoadingBlogs] = useState(true);
  const [featuredError, setFeaturedError] = useState('');

  const loadFeaturedBlogs = useCallback(async () => {
    setIsLoadingBlogs(true);
    setFeaturedError('');
    try {
      const response = await api.get('/blogs/featured');
      setFeaturedBlogs(response.data.data);
    } catch (err) {
      logger.error('Failed to load featured public stories', err);
      setFeaturedError('Featured stories couldn’t be loaded right now.');
    } finally {
      setIsLoadingBlogs(false);
    }
  }, []);

  useEffect(() => {
    if (isLoading) return;
    if (user) {
      router.replace('/dashboard');
      return;
    }

    void loadFeaturedBlogs();
  }, [isLoading, user, router, loadFeaturedBlogs]);

  if (isLoading || user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f6f6f3]">
        <span className="text-sm text-[#687267]">Opening your corner…</span>
      </div>
    );
  }

  return (
    <>
      <Header />
      <main className="min-h-screen bg-[#f6f6f3] px-4 pb-14 pt-8 sm:px-6">
        <div className="mx-auto max-w-6xl">
          <section className="relative overflow-hidden rounded-[30px] bg-[#e8ede4] px-6 py-12 sm:px-12 sm:py-16">
            <div className="pointer-events-none absolute -right-12 -top-20 h-72 w-72 rounded-full border-[42px] border-white/35" />
            <div className="relative max-w-2xl">
              <span className="inline-flex items-center rounded-full bg-white/70 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#596e56]">
                A softer kind of social
              </span>
              <h1 className="mt-5 text-4xl font-semibold leading-tight tracking-[-0.04em] text-[#28382c] sm:text-5xl">
                Make room for connection, at your own pace.
              </h1>
              <p className="mt-4 max-w-xl text-base leading-7 text-[#687267]">
                Introvert Corner is a calmer place to share a thought, meet like-minded people,
                and take part when it feels right.
              </p>
              <div className="mt-7 flex flex-wrap gap-3">
                <Link
                  href="/register"
                  className="inline-flex items-center gap-2 rounded-full bg-[#344737] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#26372a]"
                >
                  Create your account <ArrowRight size={16} />
                </Link>
                <Link
                  href="/blogs"
                  className="inline-flex items-center gap-2 rounded-full border border-[#cbd4c6] bg-white/70 px-5 py-3 text-sm font-semibold text-[#52664e] transition hover:bg-white"
                >
                  Explore public stories
                </Link>
              </div>
            </div>
          </section>

          <section className="mt-10" aria-labelledby="features-heading">
            <div className="mb-5">
              <h2 id="features-heading" className="text-xl font-semibold text-[#343a33]">
                A little space for what matters to you
              </h2>
              <p className="mt-1 text-sm text-[#82897e]">Join in, look around, or simply take your time.</p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {features.map(({ icon: Icon, title, description }) => (
                <Card key={title} className="border-[#e8e9e3]">
                  <CardBody className="h-full p-5">
                    <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#edf1e9] text-[#596e56]">
                      <Icon size={18} />
                    </span>
                    <h3 className="mt-4 text-sm font-semibold text-[#343a33]">{title}</h3>
                    <p className="mt-2 text-xs leading-5 text-[#777d74]">{description}</p>
                  </CardBody>
                </Card>
              ))}
            </div>
          </section>

          <section className="mt-12" aria-labelledby="featured-heading">
            <div className="mb-5 flex items-center justify-between gap-3">
              <div>
                <h2 id="featured-heading" className="text-xl font-semibold text-[#343a33]">
                  Featured stories
                </h2>
                <p className="mt-1 text-sm text-[#82897e]">Public writing from the community.</p>
              </div>
              <Link href="/blogs" className="inline-flex items-center gap-1 text-sm font-semibold text-[#667b62] hover:text-[#344737]">
                Browse stories <ArrowRight size={15} />
              </Link>
            </div>
            {isLoadingBlogs ? (
              <Card><CardBody className="py-8 text-center text-sm text-[#82897e]">Loading featured stories…</CardBody></Card>
            ) : featuredError ? (
              <Card>
                <CardBody className="flex flex-col items-center gap-3 py-8 text-center">
                  <p role="alert" className="text-sm text-red-600">{featuredError}</p>
                  <button
                    type="button"
                    onClick={() => void loadFeaturedBlogs()}
                    className="text-sm font-semibold text-[#596e56] hover:underline"
                  >
                    Try again
                  </button>
                </CardBody>
              </Card>
            ) : featuredBlogs.length === 0 ? (
              <Card>
                <CardBody className="py-8 text-center text-sm text-[#82897e]">
                  No featured stories yet. You can still browse all public writing.
                </CardBody>
              </Card>
            ) : (
              <div className="grid gap-4 md:grid-cols-3">
                {featuredBlogs.slice(0, 3).map((blog) => (
                  <Card key={blog.id} hoverable>
                    <CardBody className="flex h-full flex-col p-5">
                      <Link href={`/blogs/${blog.slug}`} className="font-semibold text-[#343a33] hover:text-[#667b62]">
                        {blog.title}
                      </Link>
                      {blog.excerpt && <p className="mt-2 line-clamp-3 text-sm leading-6 text-[#777d74]">{blog.excerpt}</p>}
                      <Link href={`/profile/${blog.author.username}`} className="mt-auto pt-4 text-xs text-[#8a9086] hover:text-[#52664e]">
                        By {blog.author.displayName}
                      </Link>
                    </CardBody>
                  </Card>
                ))}
              </div>
            )}
          </section>

          <section className="mt-12 flex flex-col items-start justify-between gap-4 rounded-2xl border border-[#e5e9e0] bg-white px-5 py-6 sm:flex-row sm:items-center sm:px-8">
            <div>
              <h2 className="text-lg font-semibold text-[#344737]">Find the way that feels right.</h2>
              <p className="mt-1 text-sm text-[#82897e]">Create an account to join conversations and connect with the community.</p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link href="/login" className="inline-flex items-center rounded-full bg-[#f0f3ed] px-4 py-2.5 text-sm font-medium text-[#52664e] hover:bg-[#e6ece1]">
                Log in
              </Link>
              <Link href="/register" className="inline-flex items-center gap-2 rounded-full bg-[#344737] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#26372a]">
                Sign up <ArrowRight size={15} />
              </Link>
            </div>
          </section>
        </div>
      </main>
    </>
  );
}
