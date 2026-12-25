'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import { ChevronDown, ChevronUp, MessageCircleQuestion } from 'lucide-react';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { FileMark } from '@/components/shared/FileMark';
import { Button } from '@/components/ui/button';
import { ConfirmButton } from '@/components/ui/confirm';
import { ErrorNotice, Loading } from '@/components/ui/feedback';
import { inputClass } from '@/components/ui/field';
import { useAuth } from '@/hooks/useAuth';
import {
  canManage,
  describeDocument,
  hasNoText,
  isUnfinished,
  pollWhile,
} from '@/lib/documents';
import { describePosition } from '@/lib/passage';
import { cn } from '@/lib/utils';
import { documentApi, errorMessage, type Passage, type VaultDocument } from '@/services/api';
import { useUiStore } from '@/stores/uiStore';
import { StatusBadge } from './StatusBadge';

const WORDS_PER_MINUTE = 220;

export function DocumentPage() {
  const { documentId } = useParams<{ documentId: string }>();
  const passage = useSearchParams().get('passage');
  const [deleted, setDeleted] = useState(false);

  const document = useQuery({
    queryKey: ['documents', documentId],
    queryFn: () => documentApi.get(documentId),
    enabled: !deleted,
    staleTime: 0,
    refetchInterval: pollWhile<VaultDocument>(isUnfinished),
    retry: (count, error) => count < 2 && !(isAxiosError(error) && error.response),
  });
  const ready = document.data?.status === 'ready';
  const passages = useQuery({
    queryKey: ['documents', documentId, 'passages'],
    queryFn: () => documentApi.passages(documentId),
    enabled: ready && !deleted,
    staleTime: 0,
  });

  const frame = 'mx-auto flex w-full max-w-6xl flex-col gap-6 px-5 py-8 lg:px-8';
  const back = (
    <Link
      href="/library"
      className="self-start py-1 text-sm text-muted-foreground hover:text-foreground"
    >
      Library /
    </Link>
  );

  if (!document.data) {
    return (
      <div className={frame}>
        {back}
        {document.isError ? (
          <ErrorNotice
            message={errorMessage(document.error)}
            onRetry={() => void document.refetch()}
          />
        ) : (
          <Loading label="Opening the document…" />
        )}
      </div>
    );
  }

  const file = document.data;
  return (
    <div className={frame}>
      <div>
        {back}
        <Header file={file} onDeleted={() => setDeleted(true)} />
      </div>
      {file.status === 'failed' && (
        <ErrorNotice message={file.error_message ?? 'This file could not be read.'} />
      )}
      {isUnfinished(file) && (
        <Loading label="MindVault is reading this file. Its text appears here when it’s done." />
      )}
      {hasNoText(file) && (
        <p className="max-w-prose text-muted-foreground">
          No text was found in this file, so it can’t be used in answers. If it is a scan, run
          it through text recognition (OCR) and add it again.
        </p>
      )}
      {ready && passages.isPending && <Loading label="Loading the text…" />}
      {ready && passages.isError && (
        <ErrorNotice
          message={errorMessage(passages.error)}
          onRetry={() => void passages.refetch()}
        />
      )}
      {ready && !!passages.data?.items.length && (
        <Reader
          file={file}
          passages={passages.data.items}
          wanted={passage ? Number(passage) : null}
        />
      )}
    </div>
  );
}

function Header({ file, onDeleted }: { file: VaultDocument; onDeleted: () => void }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { set, toast } = useUiStore();
  const reread = useMutation({
    mutationFn: () => documentApi.reprocess(file.id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['documents'] }),
    onError: (error) => toast(errorMessage(error), 'bad'),
  });

  return (
    <header className="flex flex-wrap items-start gap-4">
      <FileMark type={file.source_type} className="mt-1 size-12" />
      <div className="min-w-0 flex-1 basis-72">
        <h1 className="text-[2rem] leading-tight break-words">{file.title}</h1>
        <div className="mt-2 flex flex-wrap items-center gap-2.5 text-sm">
          <StatusBadge document={file} />
          <p className="text-muted-foreground">{describeDocument(file)}</p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        {file.status === 'ready' && !hasNoText(file) && (
          <Button asChild>
            <Link
              href="/ask"
              onClick={() => set({ scope: [{ id: file.id, title: file.title }] })}
            >
              <MessageCircleQuestion aria-hidden />
              Ask about it
            </Link>
          </Button>
        )}
        {user && canManage(user.role) && (
          <>
            <Button
              variant="outline"
              disabled={reread.isPending || isUnfinished(file)}
              onClick={() => reread.mutate()}
            >
              Read again
            </Button>
            <ConfirmButton
              variant="ghost"
              className="text-destructive"
              title={`Delete ${file.title}?`}
              text="MindVault stops using it in answers and searches, for everyone. This can’t be undone."
              confirm="Delete document"
              onConfirm={async () => {
                await documentApi.remove(file.id);
                onDeleted();
                toast('Document deleted');
                router.replace('/library');
              }}
            >
              Delete
            </ConfirmButton>
          </>
        )}
      </div>
    </header>
  );
}

interface ReaderProps {
  file: VaultDocument;
  passages: Passage[];
  wanted: number | null;
}

function Reader({ file, passages, wanted }: ReaderProps) {
  const [find, setFind] = useState('');
  const [hit, setHit] = useState(0);
  const needle = find.trim();

  const hits = useMemo(() => {
    if (needle.length < 2) return [];
    return passages.flatMap((passage) =>
      Array.from({ length: split(passage.content, needle).length - 1 }, (_, nth) => ({
        passage: passage.chunk_index,
        nth,
      })),
    );
  }, [passages, needle]);
  const current = hits.length ? hits[hit % hits.length] : undefined;

  useEffect(() => {
    if (wanted !== null) show(`passage-${wanted}`);
  }, [wanted]);
  useEffect(() => {
    if (current) show('current-hit');
  }, [current]);

  const words = passages.reduce((sum, p) => sum + p.content.split(/\s+/).length, 0);
  const minutes = Math.max(1, Math.round(words / WORDS_PER_MINUTE));
  const step = (by: number) => hits.length && setHit((hit + by + hits.length) % hits.length);

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[15rem_1fr]">
      <aside className="flex flex-col gap-5 lg:sticky lg:top-6 lg:max-h-[calc(100dvh-3rem)]">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="find" className="text-sm font-medium">
            Find in this document
          </label>
          <input
            id="find"
            type="search"
            value={find}
            onChange={(event) => {
              setFind(event.target.value);
              setHit(0);
            }}
            onKeyDown={(event) => event.key === 'Enter' && step(event.shiftKey ? -1 : 1)}
            className={cn(inputClass, 'h-9 text-sm pointer-coarse:h-11')}
          />
          {needle.length >= 2 && (
            <div className="flex items-center text-sm text-muted-foreground">
              <p role="status" className="flex-1">
                {hits.length ? `${(hit % hits.length) + 1} of ${hits.length}` : 'Not found'}
              </p>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Previous match"
                disabled={!hits.length}
                onClick={() => step(-1)}
              >
                <ChevronUp />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Next match"
                disabled={!hits.length}
                onClick={() => step(1)}
              >
                <ChevronDown />
              </Button>
            </div>
          )}
        </div>
        <dl className="grid grid-cols-2 gap-2 text-sm">
          <Fact label="words" value={words.toLocaleString('en')} />
          <Fact label="min to read" value={String(minutes)} />
        </dl>
        <Related id={file.id} />
        {passages.length > 1 && <Contents passages={passages} wanted={wanted} />}
      </aside>

      <ol aria-label="Text of the document" className="min-w-0 rounded-xl border bg-card">
        {passages.map((passage) => {
          const open = passage.chunk_index === wanted;
          return (
            <li
              key={passage.id}
              id={`passage-${passage.chunk_index}`}
              aria-current={open || undefined}
              className={cn(
                'relative scroll-mt-24 border-b px-6 py-6 last:border-b-0 sm:px-10',
                open &&
                  'before:absolute before:inset-y-0 before:left-0 before:w-1 before:bg-marigold',
              )}
            >
              <p className="mb-2 text-xs text-muted-foreground">{positionOf(passage)}</p>
              <p className="max-w-[68ch] font-serif text-lg leading-[1.65] break-words whitespace-pre-line">
                {open && !needle ? (
                  <mark>{passage.content}</mark>
                ) : (
                  <Found
                    text={passage.content}
                    needle={needle}
                    current={current?.passage === passage.chunk_index ? current.nth : undefined}
                  />
                )}
              </p>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col-reverse rounded-xl border bg-card px-3 py-2.5">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-lg font-bold tracking-[-0.02em]">{value}</dd>
    </div>
  );
}

/** The strongest neighbours on the map. */
function Related({ id }: { id: string }) {
  const map = useQuery({ queryKey: ['documents', 'map'], queryFn: documentApi.map });
  const links = map.data?.links.filter((l) => l.source === id || l.target === id).slice(0, 3);
  if (!links?.length) return null;
  return (
    <nav aria-label="Related documents" className="flex flex-col gap-1 text-sm">
      <h2 className="text-sm font-medium tracking-normal">Related</h2>
      <ul>
        {links.map((link) => {
          const other = map.data?.documents.find(
            (d) => d.id === (link.source === id ? link.target : link.source),
          );
          return (
            other && (
              <li key={other.id}>
                <Link
                  href={`/library/${other.id}`}
                  className="-mx-2 block rounded-lg px-2 py-1.5 hover:bg-muted"
                >
                  <span className="block truncate">{other.title}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {link.topics.join(', ')}
                  </span>
                </Link>
              </li>
            )
          );
        })}
      </ul>
    </nav>
  );
}

/** One entry per page, or per passage where the format has no pages. */
function Contents({ passages, wanted }: { passages: Passage[]; wanted: number | null }) {
  const entries = passages.filter(
    (passage, index) =>
      passage.page_start === null || passage.page_start !== passages[index - 1]?.page_start,
  );
  return (
    <nav
      aria-label="In this document"
      className="hidden min-h-0 flex-col gap-1 text-sm lg:flex"
    >
      <h2 className="text-sm font-medium tracking-normal">In this document</h2>
      <ol className="-mx-2 overflow-y-auto">
        {entries.map((passage) => (
          <li key={passage.id}>
            <a
              href={`#passage-${passage.chunk_index}`}
              aria-current={passage.chunk_index === wanted || undefined}
              className="flex gap-2 rounded-lg px-2 py-1.5 text-muted-foreground hover:bg-muted hover:text-foreground aria-[current=true]:text-foreground"
            >
              {passage.page_start !== null && (
                <span className="w-5 shrink-0 text-right tabular-nums">
                  {passage.page_start}
                </span>
              )}
              <span className="truncate">
                {passage.content
                  .split('\n')
                  .find((line) => line.trim())
                  ?.replace(/^#+\s*/, '')}
              </span>
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}

/** Text with every occurrence of `needle` marked, the current one more strongly. */
function Found({ text, needle, current }: { text: string; needle: string; current?: number }) {
  if (needle.length < 2) return text;
  let at = 0;
  return split(text, needle).map((part, index, parts) => {
    at += part.length;
    const match = text.slice(at, at + needle.length);
    at += needle.length;
    const now = index === current;
    return (
      <span key={index}>
        {part}
        {index < parts.length - 1 && (
          <mark id={now ? 'current-hit' : undefined} className={cn(now && 'bg-marigold')}>
            {match}
          </mark>
        )}
      </span>
    );
  });
}

function split(text: string, needle: string): string[] {
  const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return text.split(new RegExp(escaped, 'giu'));
}

function show(id: string) {
  window.document.getElementById(id)?.scrollIntoView({ block: 'center' });
}

function positionOf(passage: Passage): string {
  return (
    describePosition({
      page_number: passage.page_start,
      line_from: passage.line_start,
      line_to: passage.line_end,
    }) ?? `Passage ${passage.chunk_index + 1}`
  );
}
