'use client';

import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { ArrowRight } from 'lucide-react';
import Link from 'next/link';
import { Composer } from '@/components/features/ask/Composer';
import { StatusBadge } from '@/components/features/library/StatusBadge';
import { ActivityChart } from '@/components/shared/ActivityChart';
import { FileMark } from '@/components/shared/FileMark';
import { Face, faceFor, Flower, Sparkle, Squiggle } from '@/components/shared/Marks';
import { useAsk } from '@/hooks/useAsk';
import { useAuth } from '@/hooks/useAuth';
import { isUnfinished, pollWhile } from '@/lib/documents';
import { greeting, timeAgo } from '@/lib/time';
import { cn } from '@/lib/utils';
import { chatApi, documentApi, type Page, type VaultDocument } from '@/services/api';

export function HomePage() {
  const { user } = useAuth();
  const { askNew } = useAsk();
  if (!user) return null;
  const firstName = user.full_name.trim().split(/\s+/)[0];

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-5 py-10 lg:px-8">
      <header className="flex flex-col gap-6">
        <div className="flex items-center gap-4">
          <motion.div
            initial={{ scale: 0.4, rotate: -20 }}
            animate={{ scale: 1, rotate: 0 }}
            transition={{ type: 'spring', bounce: 0.6 }}
          >
            <Face variant={faceFor(user.user_id)} className="size-14" />
          </motion.div>
          <div className="min-w-0">
            <h1 className="text-[2rem] leading-tight break-words sm:text-[2.5rem]">
              {greeting()}
              {firstName && `, ${firstName}`}
            </h1>
            <p className="font-serif text-lg text-muted-foreground">
              What would you like to find out in {user.org_name}?
            </p>
          </div>
          <Squiggle className="ml-auto hidden text-sky md:block" />
        </div>
        <Composer
          label="Ask about your documents, or type @ to pick a file"
          onAsk={(text) => askNew(text)}
        />
      </header>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <section aria-label="Activity" className="rounded-xl border bg-card p-6 lg:col-span-2">
          <ActivityChart />
        </section>
        <Tiles />
        <RecentQuestions />
        <RecentDocuments />
      </div>
    </div>
  );
}

const count = (status?: 'ready' | 'failed') => ({
  queryKey: ['documents', 'count', status ?? 'all'],
  queryFn: () => documentApi.list({ status, page_size: 1 }),
  staleTime: 0,
});

function Tiles() {
  const ready = useQuery(count('ready'));
  const failed = useQuery(count('failed'));
  const saved = useQuery({ queryKey: ['saved'], queryFn: chatApi.saved });
  const files = ready.data?.total;
  const answers = saved.data?.items.length;

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 lg:grid-cols-1">
      <Tile
        href="/library"
        look="bg-marigold"
        value={files}
        label={files === 1 ? 'document ready to ask' : 'documents ready to ask'}
        note={failed.data?.total ? `${failed.data.total} could not be read` : undefined}
        mark={<Sparkle className="size-8" />}
      />
      <Tile
        href="/notebook"
        look="bg-sky"
        value={answers}
        label={answers === 1 ? 'answer in your notebook' : 'answers in your notebook'}
        mark={<Flower className="size-8" />}
      />
      <Tile
        href="/map"
        look="bg-midnight text-white"
        value="Map"
        label="See how your documents connect"
        mark={<Squiggle className="w-14 text-marigold" />}
      />
    </div>
  );
}

function Tile({
  href,
  look,
  value,
  label,
  note,
  mark,
}: {
  href: string;
  look: string;
  value: number | string | undefined;
  label: string;
  note?: string;
  mark: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      className={cn(
        'flex items-start justify-between gap-3 rounded-xl p-5 transition-transform duration-200 hover:-translate-y-0.5',
        look,
      )}
    >
      <span>
        <span className="block text-[32px] leading-none font-bold tracking-[-0.03em]">
          {value ?? '–'}
        </span>
        <span className="mt-2 block text-sm">{label}</span>
        {note && <span className="mt-1 block text-sm font-medium">{note}</span>}
      </span>
      {mark}
    </Link>
  );
}

function Panel({
  title,
  href,
  link,
  children,
}: {
  title: string;
  href: string;
  link: string;
  children: React.ReactNode;
}) {
  return (
    <>
      <div className="mb-2 flex items-center justify-between gap-3">
        <h2 className="text-[22px] leading-tight">{title}</h2>
        <Link
          href={href}
          className="flex shrink-0 items-center gap-1 py-1 text-sm font-medium text-secondary-foreground hover:underline"
        >
          {link}
          <ArrowRight size={14} aria-hidden />
        </Link>
      </div>
      {children}
    </>
  );
}

function RecentQuestions() {
  const chats = useQuery({ queryKey: ['chats'], queryFn: chatApi.list });
  const items = chats.data?.items.slice(0, 5);
  return (
    <section className="rounded-xl border bg-card p-6 lg:col-span-1">
      <Panel title="Pick up again" href="/ask" link="New">
        {items?.length === 0 && (
          <p className="text-muted-foreground">Your questions will be listed here.</p>
        )}
        <ul className="-mx-2">
          {items?.map((chat) => (
            <li key={chat.id}>
              <Link
                href={`/ask/${chat.id}`}
                className="flex min-h-11 flex-col justify-center rounded-lg px-2 py-1.5 transition-colors duration-200 hover:bg-muted"
              >
                <span className="truncate text-[15px] font-medium">{chat.title}</span>
                <span className="text-xs text-muted-foreground">
                  {timeAgo(chat.last_message_at ?? chat.created_at)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </Panel>
    </section>
  );
}

function RecentDocuments() {
  const documents = useQuery({
    queryKey: ['documents', 'recent'],
    queryFn: () => documentApi.list({ page_size: 5 }),
    staleTime: 0,
    refetchInterval: pollWhile<Page<VaultDocument>>(({ items }) => items.some(isUnfinished)),
  });
  return (
    <section className="rounded-xl border bg-card p-6 lg:col-span-2">
      <Panel title="New in the library" href="/library" link="All documents">
        {documents.data?.items.length === 0 && (
          <p className="text-muted-foreground">
            Nothing yet. Add a handbook, a policy or a runbook to begin.
          </p>
        )}
        <ul className="-mx-2">
          {documents.data?.items.map((document) => (
            <li key={document.id}>
              <Link
                href={`/library/${document.id}`}
                className="flex min-h-11 items-center gap-3 rounded-lg px-2 py-2 transition-colors duration-200 hover:bg-muted"
              >
                <FileMark type={document.source_type} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-medium">
                    {document.title}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    Added {timeAgo(document.created_at)}
                  </span>
                </span>
                <StatusBadge document={document} />
              </Link>
            </li>
          ))}
        </ul>
      </Panel>
    </section>
  );
}
