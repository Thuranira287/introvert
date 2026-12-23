import Link from 'next/link';
import { Header } from '@/components/Header';
import { AdUnit } from '@/components/ads/AdUnit';
import { AD_SLOTS } from '@/components/ads/ad-slots';
import {
  ArrowRight,
  BookOpen,
  CalendarDays,
  Compass,
  Feather,
  Heart,
  LockKeyhole,
  MessageCircle,
  Plus,
  Sparkles,
  Users,
} from 'lucide-react';

const navigation = [
  { label: 'Your corner', href: '/register', icon: Feather, active: true },
  { label: 'Discover people', href: '/discover', icon: Compass },
  { label: 'Communities', href: '/communities', icon: Users },
  { label: 'Stories & blogs', href: '/blogs', icon: BookOpen },
  { label: 'Gentle gatherings', href: '/events', icon: CalendarDays },
];

const stories = [
  { name: 'Maya', initials: 'MC', tone: 'from-rose-200 to-orange-100', note: 'small wins' },
  { name: 'Theo', initials: 'TN', tone: 'from-sky-200 to-indigo-100', note: 'slow sunday' },
  { name: 'Ari', initials: 'AP', tone: 'from-emerald-200 to-teal-100', note: 'a thought' },
  { name: 'June', initials: 'JL', tone: 'from-amber-200 to-yellow-100', note: 'made space' },
];

const posts = [
  {
    name: 'Maya Chen',
    initials: 'MC',
    handle: '@mayamakesroom',
    time: '18 min ago',
    tone: 'from-rose-200 to-orange-100',
    text: 'Today I said “I need a minute to think about that” instead of answering right away. Turns out, the world didn’t end. I’m counting that as a win.',
    topic: 'Small wins',
    likes: '24',
    replies: '6',
    artwork: false,
  },
  {
    name: 'Theo Nguyen',
    initials: 'TN',
    handle: '@quietlytheo',
    time: '1 hr ago',
    tone: 'from-sky-200 to-indigo-100',
    text: 'A reminder for anyone who needs it: being quiet is not the same as having nothing to say. Sometimes you’re just listening carefully.',
    topic: 'A gentle reminder',
    likes: '38',
    replies: '9',
    artwork: true,
  },
];

const circles = [
  { name: 'Quiet book club', detail: 'A chapter at a time', color: 'bg-[#e6ede1]', initials: 'QB' },
  { name: 'Little life updates', detail: 'Share the small stuff', color: 'bg-[#f4e8df]', initials: 'LU' },
  { name: 'Slow mornings', detail: 'No rush, just company', color: 'bg-[#e4e9f4]', initials: 'SM' },
];

export default function HomePage() {
  return (
    <>
      <Header />

      <main className="min-h-screen bg-[#f6f6f3] px-4 pb-12 pt-6 sm:px-6">
        <div className="mx-auto grid max-w-7xl grid-cols-1 gap-6 lg:grid-cols-[220px_minmax(0,1fr)_286px] lg:gap-8">
          <aside className="hidden lg:block">
            <div className="sticky top-24 space-y-5">
              <section className="rounded-2xl border border-[#e9e9e3] bg-white p-3 shadow-[0_3px_14px_rgba(34,41,34,0.03)]">
                <p className="px-3 pb-2 pt-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-[#94988f]">
                  Find your way
                </p>
                <nav aria-label="Explore Introvert Corner" className="space-y-1">
                  {navigation.map(({ label, href, icon: Icon, active }) => (
                    <Link
                      key={label}
                      href={href}
                      className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                        active
                          ? 'bg-[#edf1e9] text-[#344737]'
                          : 'text-[#62685f] hover:bg-[#f5f6f2] hover:text-[#344737]'
                      }`}
                    >
                      <Icon size={18} strokeWidth={1.8} />
                      {label}
                    </Link>
                  ))}
                </nav>
              </section>

              <section className="rounded-2xl bg-[#344737] p-5 text-white">
                <div className="mb-4 flex h-9 w-9 items-center justify-center rounded-full bg-white/10">
                  <LockKeyhole size={17} />
                </div>
                <h2 className="text-sm font-semibold">Your pace, your space.</h2>
                <p className="mt-2 text-xs leading-5 text-white/70">
                  Share as much or as little as feels right. You’re always in control.
                </p>
                <Link
                  href="/register"
                  className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-[#d9e3d2] hover:text-white"
                >
                  Make it yours <ArrowRight size={14} />
                </Link>
              </section>

              <p className="px-2 text-[11px] leading-5 text-[#969a92]">
                A quieter corner of the internet ·
                <Link href="/login" className="ml-1 underline decoration-[#c6c9c1] underline-offset-2 hover:text-[#596052]">
                  Sign in
                </Link>
              </p>
            </div>
          </aside>

          <section className="mx-auto w-full max-w-[660px] space-y-5">
            <div className="relative overflow-hidden rounded-[26px] bg-[#e8ede4] px-6 py-7 sm:px-8 sm:py-8">
              <div className="pointer-events-none absolute -right-8 -top-16 h-56 w-56 rounded-full border-[34px] border-white/35" />
              <div className="pointer-events-none absolute -bottom-20 right-28 h-40 w-40 rounded-full bg-[#d8e3d2]/60 blur-2xl" />
              <div className="relative max-w-[450px]">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/70 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#596e56]">
                  <Sparkles size={13} /> A softer kind of social
                </span>
                <h1 className="mt-4 text-[28px] font-semibold leading-tight tracking-[-0.04em] text-[#28382c] sm:text-[34px]">
                  Good to see you
                  <br className="hidden sm:block" /> in your corner.
                </h1>
                <p className="mt-2 max-w-sm text-sm leading-6 text-[#687267]">
                  A little space to share a thought, find your people, or simply be here.
                </p>
                <Link
                  href="/register"
                  className="mt-5 inline-flex items-center gap-2 rounded-full bg-[#344737] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#26372a]"
                >
                  Find your people <ArrowRight size={15} />
                </Link>
              </div>
              <span className="absolute bottom-5 right-6 hidden -rotate-6 font-serif text-sm italic text-[#72806e] sm:block">
                take your time
              </span>
            </div>

            <section aria-labelledby="stories-heading" className="rounded-2xl border border-[#e9e9e3] bg-white p-4 shadow-[0_3px_14px_rgba(34,41,34,0.03)] sm:p-5">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h2 id="stories-heading" className="text-sm font-semibold text-[#343a33]">
                    From around the corner
                  </h2>
                  <p className="mt-0.5 text-xs text-[#92968e]">Little moments, shared gently</p>
                </div>
                <Link href="/discover" className="text-xs font-semibold text-[#667b62] hover:text-[#344737]">
                  See all
                </Link>
              </div>
              <div className="grid grid-cols-4 gap-2 sm:gap-3">
                <Link
                  href="/register"
                  className="group flex min-h-[116px] flex-col items-center justify-center rounded-2xl border border-dashed border-[#d6dbd1] bg-[#fafbf8] px-2 text-center transition hover:border-[#9eae99] hover:bg-[#f5f7f2]"
                >
                  <span className="mb-2 flex h-9 w-9 items-center justify-center rounded-full bg-[#e9eee5] text-[#60745c] transition group-hover:bg-[#dce6d7]">
                    <Plus size={19} />
                  </span>
                  <span className="text-[11px] font-semibold text-[#62685f]">Your moment</span>
                  <span className="mt-1 text-[10px] text-[#a0a49c]">Add a story</span>
                </Link>
                {stories.map((story) => (
                  <Link
                    key={story.name}
                    href="/register"
                    className="group relative flex min-h-[116px] flex-col items-center justify-center overflow-hidden rounded-2xl border border-[#f0f0eb] bg-[#fafaf8] px-2 text-center transition hover:-translate-y-0.5 hover:shadow-sm"
                  >
                    <span className={`mb-2 flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br ${story.tone} text-xs font-bold text-[#4c514a] ring-2 ring-white`}>
                      {story.initials}
                    </span>
                    <span className="text-[11px] font-semibold text-[#4f554d]">{story.name}</span>
                    <span className="mt-1 text-[10px] text-[#999d95]">{story.note}</span>
                    <span className="absolute left-2 top-2 h-1.5 w-1.5 rounded-full bg-[#8ba181]" />
                  </Link>
                ))}
              </div>
            </section>

            <section aria-label="Create a post" className="rounded-2xl border border-[#e9e9e3] bg-white p-4 shadow-[0_3px_14px_rgba(34,41,34,0.03)] sm:p-5">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#e8ede4] text-[#60745c]">
                  <Feather size={17} />
                </div>
                <Link
                  href="/register"
                  className="flex h-10 flex-1 items-center rounded-full bg-[#f5f6f3] px-4 text-sm text-[#969a92] transition hover:bg-[#eef0eb]"
                >
                  What’s on your mind? No rush.
                </Link>
              </div>
              <div className="mt-4 flex items-center justify-between border-t border-[#f0f0ec] pt-3">
                <span className="flex items-center gap-1.5 text-[11px] text-[#979b93]">
                  <LockKeyhole size={13} /> Your space is yours
                </span>
                <Link
                  href="/register"
                  className="rounded-full bg-[#f0f3ed] px-3.5 py-1.5 text-xs font-semibold text-[#52664e] hover:bg-[#e6ece1]"
                >
                  Write a note
                </Link>
              </div>
            </section>

            <div className="flex items-center justify-between px-1 pt-1">
              <h2 className="text-base font-semibold tracking-tight text-[#343a33]">A little from the community</h2>
              <Link href="/blogs" className="flex items-center gap-1 text-xs font-semibold text-[#667b62] hover:text-[#344737]">
                More notes <ArrowRight size={14} />
              </Link>
            </div>

            {posts.map((post) => (
              <article key={post.name} className="overflow-hidden rounded-2xl border border-[#e9e9e3] bg-white shadow-[0_3px_14px_rgba(34,41,34,0.03)]">
                <div className="flex items-start gap-3 p-4 sm:p-5">
                  <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-gradient-to-br ${post.tone} text-xs font-bold text-[#4c514a]`}>
                    {post.initials}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-[#343a33]">{post.name}</p>
                        <p className="mt-0.5 truncate text-[11px] text-[#9a9e96]">{post.handle} · {post.time}</p>
                      </div>
                      <span className="shrink-0 rounded-full bg-[#f4f6f1] px-2.5 py-1 text-[10px] font-medium text-[#71806c]">
                        {post.topic}
                      </span>
                    </div>
                    <p className="mt-4 text-[13px] leading-[1.75] text-[#555b53]">{post.text}</p>
                  </div>
                </div>
                {post.artwork && (
                  <div className="relative mx-4 mb-4 overflow-hidden rounded-xl bg-[#e7edf0] px-6 py-7 sm:mx-5">
                    <div className="absolute -right-4 -top-12 h-36 w-36 rounded-full bg-[#cbdbe2] opacity-70" />
                    <div className="absolute -bottom-16 right-16 h-32 w-32 rounded-full bg-[#d9e5e3] opacity-80" />
                    <p className="relative max-w-sm font-serif text-lg italic leading-7 text-[#52666a]">
                      “There is no deadline for becoming yourself.”
                    </p>
                    <p className="relative mt-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#819195]">
                      a note to keep
                    </p>
                  </div>
                )}
                <div className="mx-4 flex items-center justify-between border-t border-[#f0f0ec] py-3 text-[11px] text-[#92968e] sm:mx-5">
                  <span className="flex items-center gap-1.5">
                    <Heart size={14} className="text-[#b6877d]" /> {post.likes} kind reactions
                  </span>
                  <span>{post.replies} thoughtful replies</span>
                </div>
                <div className="mx-4 grid grid-cols-2 border-t border-[#f0f0ec] py-1 sm:mx-5">
                  <Link href="/register" className="flex items-center justify-center gap-2 rounded-lg py-2 text-xs font-medium text-[#777d74] transition hover:bg-[#f7f8f5] hover:text-[#52664e]">
                    <Heart size={15} /> Leave a little love
                  </Link>
                  <Link href="/register" className="flex items-center justify-center gap-2 rounded-lg py-2 text-xs font-medium text-[#777d74] transition hover:bg-[#f7f8f5] hover:text-[#52664e]">
                    <MessageCircle size={15} /> Join the conversation
                  </Link>
                </div>
              </article>
            ))}

            <div className="rounded-2xl border border-[#e5e9e0] bg-[#f0f3ed] px-5 py-4 text-center">
              <p className="text-sm font-medium text-[#4d5e49]">There’s no pressure to keep scrolling.</p>
              <p className="mt-1 text-xs text-[#828b7d]">Come back whenever you feel like it.</p>
            </div>
          </section>

          <aside className="hidden lg:block">
            <div className="sticky top-24 space-y-5">
              <section className="rounded-2xl border border-[#e9e9e3] bg-white p-5 shadow-[0_3px_14px_rgba(34,41,34,0.03)]">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-sm font-semibold text-[#343a33]">Find your circle</h2>
                    <p className="mt-1 text-xs text-[#92968e]">A few friendly places to start</p>
                  </div>
                  <Users size={17} className="text-[#8b9b84]" />
                </div>
                <div className="mt-4 space-y-4">
                  {circles.map((circle) => (
                    <Link key={circle.name} href="/communities" className="group flex items-center gap-3">
                      <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${circle.color} text-[10px] font-bold text-[#5b6258]`}>
                        {circle.initials}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-xs font-semibold text-[#4a5048] group-hover:text-[#52664e]">{circle.name}</span>
                        <span className="mt-1 block truncate text-[10px] text-[#9a9e96]">{circle.detail}</span>
                      </span>
                      <ArrowRight size={14} className="text-[#adb2a8] transition group-hover:translate-x-0.5 group-hover:text-[#71806c]" />
                    </Link>
                  ))}
                </div>
                <Link href="/communities" className="mt-5 flex items-center justify-center gap-1 rounded-full bg-[#f2f4ef] py-2 text-xs font-semibold text-[#60745c] transition hover:bg-[#e8ede4]">
                  Explore communities <ArrowRight size={14} />
                </Link>
              </section>

              <section className="rounded-2xl border border-[#e9e9e3] bg-white p-5 shadow-[0_3px_14px_rgba(34,41,34,0.03)]">
                <div className="flex items-center gap-2">
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#f2ece4] text-[#9a7857]">
                    <Sparkles size={15} />
                  </span>
                  <h2 className="text-sm font-semibold text-[#343a33]">A gentle prompt</h2>
                </div>
                <p className="mt-4 font-serif text-[15px] leading-6 text-[#676c63]">
                  What’s one small thing that made today feel a little more like yours?
                </p>
                <Link href="/register" className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-[#667b62] hover:text-[#344737]">
                  Answer in your own time <ArrowRight size={14} />
                </Link>
              </section>

              <section className="rounded-2xl border border-[#e9e9e3] bg-white p-4 shadow-[0_3px_14px_rgba(34,41,34,0.03)]">
                <p className="mb-2 px-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#a0a49c]">
                  A little support
                </p>
                <Link href="/ai-chat" className="flex items-center justify-between rounded-xl bg-[#f7f7f3] p-3 transition hover:bg-[#f0f3ed]">
                  <span>
                    <span className="block text-xs font-semibold text-[#555d52]">Talk it out</span>
                    <span className="mt-1 block text-[10px] text-[#969a92]">Your AI companion is here</span>
                  </span>
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-[#71806c]">
                    <MessageCircle size={15} />
                  </span>
                </Link>
              </section>

              <div className="rounded-2xl border border-[#e9e9e3] bg-white p-3 shadow-[0_3px_14px_rgba(34,41,34,0.03)]">
                <p className="mb-1 px-1 text-[10px] uppercase tracking-wide text-[#a0a49c]">Advertisement</p>
                <AdUnit slot={AD_SLOTS.landingBanner} style={{ minHeight: 90 }} />
              </div>

              <p className="px-2 text-[10px] leading-5 text-[#a0a49c]">
                <Link href="/premium" className="hover:text-[#62685f]">About</Link>
                <span className="px-1.5">·</span>
                <Link href="/premium" className="hover:text-[#62685f]">Privacy</Link>
                <span className="px-1.5">·</span>
                <span>Introvert Corner © 2026</span>
              </p>
            </div>
          </aside>
        </div>

        <div className="mx-auto mt-8 max-w-7xl border-t border-[#e8e9e3] pt-5 text-center text-xs text-[#92968e] lg:hidden">
          <div className="mb-3 flex justify-center gap-5">
            <Link href="/discover" className="hover:text-[#52664e]">Discover</Link>
            <Link href="/communities" className="hover:text-[#52664e]">Communities</Link>
            <Link href="/blogs" className="hover:text-[#52664e]">Stories</Link>
          </div>
          <span>Introvert Corner · Your pace, your space.</span>
        </div>
      </main>
    </>
  );
}
