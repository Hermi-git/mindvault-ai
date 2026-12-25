'use client';

import { useQuery } from '@tanstack/react-query';
import { MessageCircleQuestion } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { Passage } from '@/components/shared/Passage';
import { Button } from '@/components/ui/button';
import { EmptyState, ErrorNotice, Loading, PageHeader } from '@/components/ui/feedback';
import { inputClass } from '@/components/ui/field';
import { useAsk } from '@/hooks/useAsk';
import { describePosition } from '@/lib/passage';
import { errorMessage, searchApi, type SearchHit } from '@/services/api';

const RESULTS = 30;

export function SearchPage() {
  const router = useRouter();
  const query = useSearchParams().get('q')?.trim() ?? '';
  const results = useQuery({
    queryKey: ['search', query],
    queryFn: () => searchApi.search(query, RESULTS),
    enabled: !!query,
  });

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-8 px-5 py-10 lg:px-8">
      <PageHeader
        title="Search"
        intro="Read the passages themselves, without a written answer."
      />
      <form
        role="search"
        className="flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          const next = String(new FormData(event.currentTarget).get('q')).trim();
          if (next) router.push(`/search?q=${encodeURIComponent(next)}`);
        }}
      >
        <input
          key={query}
          name="q"
          type="search"
          aria-label="Search your documents"
          placeholder="Words or a question"
          maxLength={500}
          defaultValue={query}
          className={inputClass}
        />
        <Button type="submit" size="lg">
          Search
        </Button>
      </form>

      {results.isFetching && <Loading label="Searching…" />}
      {results.isError && !results.isFetching && (
        <ErrorNotice
          message={errorMessage(results.error)}
          onRetry={() => void results.refetch()}
        />
      )}
      {results.data &&
        !results.isFetching &&
        (results.data.items.length ? (
          <Results key={query} hits={results.data.items} query={query} />
        ) : (
          <EmptyState title="Nothing matches" face={6}>
            <p className="text-muted-foreground">
              Try other words, or check in the library that the document has been read.
            </p>
          </EmptyState>
        ))}
    </div>
  );
}

function Results({ hits, query }: { hits: SearchHit[]; query: string }) {
  const { askNew } = useAsk();
  const [file, setFile] = useState<string | null>(null);
  const files = new Map<string, number>();
  for (const { citation } of hits) {
    files.set(citation.source, (files.get(citation.source) ?? 0) + 1);
  }
  const shown = file ? hits.filter((hit) => hit.citation.source === file) : hits;

  return (
    <section aria-label="Results" className="grid items-start gap-6 lg:grid-cols-[1fr_16rem]">
      <div className="flex min-w-0 flex-col gap-3">
        <p role="status" className="text-sm text-muted-foreground">
          {shown.length === 1 ? '1 passage' : `${shown.length} passages`}, best first
        </p>
        <ol className="flex flex-col gap-3">
          {shown.map((hit) => (
            <Hit key={hit.id} hit={hit} query={query} />
          ))}
        </ol>
      </div>
      <aside className="flex flex-col gap-4 max-lg:order-first lg:sticky lg:top-6">
        <button
          type="button"
          onClick={() => askNew(query)}
          className="flex flex-col gap-3 rounded-xl bg-marigold p-5 text-left transition-transform duration-200 hover:-translate-y-0.5"
        >
          <MessageCircleQuestion aria-hidden />
          <span className="text-lg leading-snug font-bold tracking-[-0.015em]">
            Get a written answer instead
          </span>
        </button>
        {files.size > 1 && (
          <div role="group" aria-label="Show results from" className="flex flex-col gap-0.5">
            <FileFilter
              name="All files"
              count={hits.length}
              on={!file}
              onPick={() => setFile(null)}
            />
            {[...files].map(([name, count]) => (
              <FileFilter
                key={name}
                name={name}
                count={count}
                on={file === name}
                onPick={() => setFile(name)}
              />
            ))}
          </div>
        )}
      </aside>
    </section>
  );
}

function FileFilter({
  name,
  count,
  on,
  onPick,
}: {
  name: string;
  count: number;
  on: boolean;
  onPick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onPick}
      className="flex min-h-9 items-center gap-3 rounded-lg px-3 text-left text-sm text-muted-foreground transition-colors duration-200 hover:bg-muted aria-pressed:bg-black/[0.06] aria-pressed:text-foreground pointer-coarse:min-h-11"
    >
      <span className="min-w-0 flex-1 truncate">{name}</span>
      <span className="tabular-nums">{count}</span>
    </button>
  );
}

const REASONS: Record<string, { label: string; look: string }> = {
  vector: { label: 'Same meaning', look: 'bg-secondary text-secondary-foreground' },
  key: { label: 'Same words', look: 'bg-peach' },
};

function Hit({ hit, query }: { hit: SearchHit; query: string }) {
  const { citation, retrieval_sources: found } = hit;
  return (
    <li className="flex flex-col gap-3 rounded-xl border bg-card p-6">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <h2 className="min-w-0 text-[15px] tracking-[-0.01em] break-words">
          {citation.document_id ? (
            <Link
              className="hover:underline"
              href={`/library/${citation.document_id}?passage=${citation.chunk_index ?? ''}`}
            >
              {citation.source}
            </Link>
          ) : (
            citation.source
          )}
        </h2>
        <p className="text-sm text-muted-foreground">{describePosition(citation)}</p>
        <ul aria-label="Why it matches" className="ml-auto flex gap-1.5">
          {found.map(
            (reason) =>
              REASONS[reason] && (
                <li
                  key={reason}
                  className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${REASONS[reason].look}`}
                >
                  {REASONS[reason].label}
                </li>
              ),
          )}
        </ul>
      </div>
      <Passage text={hit.text} claim={query} />
    </li>
  );
}
