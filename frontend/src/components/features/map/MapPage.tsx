'use client';

import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import Link from 'next/link';
import { useMemo, useState, useSyncExternalStore } from 'react';
import { FileMark } from '@/components/shared/FileMark';
import { Button } from '@/components/ui/button';
import { EmptyState, ErrorNotice, Loading, PageHeader } from '@/components/ui/feedback';
import { useAsk } from '@/hooks/useAsk';
import { documentApi, errorMessage, type TopicMap } from '@/services/api';
import { layOut, radiusOf, TALL, WIDE } from './layout';

type MapDocument = TopicMap['documents'][number];

const FILLS: Record<string, string> = {
  pdf: 'var(--coral)',
  docx: 'var(--signal)',
  markdown: 'var(--saffron)',
  text: 'var(--saffron)',
};
const LEGEND = [
  ['PDF', FILLS.pdf],
  ['Word', FILLS.docx],
  ['Markdown and text', FILLS.text],
];

export function MapPage() {
  const map = useQuery({
    queryKey: ['documents', 'map'],
    queryFn: documentApi.map,
    staleTime: 0,
  });

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-8 px-5 py-10 lg:px-8">
      <PageHeader
        title="Map"
        intro="Documents that use the same words are drawn together. Pick one to see what connects it, or pick a topic to see where it comes up."
      />
      {map.isPending && <Loading label="Comparing your documents…" />}
      {map.isError && (
        <ErrorNotice message={errorMessage(map.error)} onRetry={() => void map.refetch()} />
      )}
      {map.data && !map.data.documents.length && (
        <EmptyState title="There is nothing to draw yet" face={4}>
          <p className="text-muted-foreground">
            Add at least two documents. They appear here once they have been read.
          </p>
          <Button asChild>
            <Link href="/library">Add documents</Link>
          </Button>
        </EmptyState>
      )}
      {map.data && map.data.documents.length > 0 && <Explorer map={map.data} />}
    </div>
  );
}

const PHONE = '(max-width: 639px)';
const onResize = (changed: () => void) => {
  const query = window.matchMedia(PHONE);
  query.addEventListener('change', changed);
  return () => query.removeEventListener('change', changed);
};

function Explorer({ map }: { map: TopicMap }) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [topic, setTopic] = useState<string | null>(null);
  const phone = useSyncExternalStore(
    onResize,
    () => window.matchMedia(PHONE).matches,
    () => false,
  );
  const size = phone ? TALL : WIDE;
  const places = useMemo(() => layOut(map, size), [map, size]);
  const byId = useMemo(() => new Map(map.documents.map((d) => [d.id, d])), [map]);
  const topics = useMemo(() => commonTopics(map), [map]);

  const selected = selectedId ? byId.get(selectedId) : undefined;
  const near = map.links
    .filter((link) => link.source === selectedId || link.target === selectedId)
    .map((link) => ({
      document: byId.get(link.source === selectedId ? link.target : link.source)!,
      topics: link.topics,
    }));

  const lit = (id: string) => {
    if (topic) return mentions(map, id, topic);
    return !selected || id === selectedId || near.some(({ document }) => document.id === id);
  };
  const pick = (id: string | null) => {
    setSelectedId(id === selectedId ? null : id);
    setTopic(null);
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_22rem]">
      <div className="flex min-w-0 flex-col gap-3 rounded-xl border bg-card p-4">
        {topics.length > 0 && (
          <div role="group" aria-label="Topics" className="flex flex-wrap gap-1.5">
            {topics.map((name) => (
              <button
                key={name}
                type="button"
                aria-pressed={topic === name}
                onClick={() => {
                  setTopic(topic === name ? null : name);
                  setSelectedId(null);
                }}
                className="min-h-7 rounded-full bg-black/[0.045] px-3 text-sm transition-colors duration-200 hover:bg-peach aria-pressed:bg-marigold pointer-coarse:min-h-11"
              >
                {name}
              </button>
            ))}
          </div>
        )}
        <svg
          viewBox={`0 0 ${size.width} ${size.height}`}
          role="group"
          aria-label="Map of documents"
          className="w-full"
        >
          {/* A click on empty paper clears the choice. */}
          <rect {...size} fill="transparent" onClick={() => pick(null)} />
          {map.links.map(({ source, target, strength }) => {
            const [from, to] = [places.get(source)!, places.get(target)!];
            const on = topic
              ? lit(source) && lit(target)
              : !selected || source === selectedId || target === selectedId;
            return (
              <motion.line
                key={`${source}-${target}`}
                x1={from.x}
                y1={from.y}
                x2={to.x}
                y2={to.y}
                stroke="#02093a"
                strokeWidth={1 + strength * 6}
                strokeLinecap="round"
                initial={{ opacity: 0 }}
                animate={{ opacity: on ? (selected || topic ? 0.45 : 0.2) : 0.05 }}
              />
            );
          })}
          {/* What joins each pair, while there is room to say it. */}
          {map.links.length <= 12 &&
            map.links.map(({ source, target, topics: shared }) => {
              const [from, to] = [places.get(source)!, places.get(target)!];
              if (!shared[0] || Math.hypot(from.x - to.x, from.y - to.y) < 170) return null;
              return (
                <motion.text
                  key={`${source}-${target}-topic`}
                  x={(from.x + to.x) / 2}
                  y={(from.y + to.y) / 2 + 4}
                  textAnchor="middle"
                  className="pointer-events-none fill-black/60 text-[13px] max-sm:hidden"
                  stroke="#fff"
                  strokeWidth="5"
                  paintOrder="stroke"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: lit(source) && lit(target) ? 1 : 0.1 }}
                >
                  {shared[0]}
                </motion.text>
              );
            })}
          {map.documents.map((document, index) => {
            const { x, y } = places.get(document.id)!;
            const radius = radiusOf(document.chunk_count);
            const chosen = document.id === selectedId;
            return (
              <motion.g
                key={document.id}
                role="button"
                tabIndex={0}
                aria-label={document.title}
                aria-pressed={chosen}
                onClick={() => pick(document.id)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    pick(document.id);
                  }
                }}
                initial={{ opacity: 0, scale: 0.3 }}
                animate={{ opacity: lit(document.id) ? 1 : 0.2, scale: 1 }}
                whileHover={{ scale: 1.08 }}
                transition={{
                  scale: { type: 'spring', bounce: 0.5, delay: Math.min(index * 0.03, 0.5) },
                }}
                className="group cursor-pointer outline-none"
              >
                <circle
                  cx={x}
                  cy={y}
                  r={radius}
                  fill={FILLS[document.source_type] ?? FILLS.text}
                  stroke={chosen ? '#000' : '#fff'}
                  strokeWidth={chosen ? 3 : 2}
                  className="group-focus-visible:stroke-primary group-focus-visible:stroke-[4px]"
                />
                <text
                  x={x}
                  y={y + radius + 19}
                  textAnchor="middle"
                  className="fill-black/85 text-[15px] font-medium max-sm:text-[16px]"
                  stroke="#fff"
                  strokeWidth="4"
                  paintOrder="stroke"
                >
                  {shorten(document.title)}
                </text>
              </motion.g>
            );
          })}
        </svg>
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
          {LEGEND.map(([name, fill]) => (
            <li key={name} className="flex items-center gap-1.5">
              <span className="size-2.5 rounded-full" style={{ background: fill }} />
              {name}
            </li>
          ))}
          <li>A bigger dot has more passages. A thicker line means more in common.</li>
        </ul>
      </div>

      <aside aria-live="polite" className="rounded-xl border bg-card p-5">
        {selected ? (
          <Details
            document={selected}
            near={near}
            onPick={pick}
            onTopic={(name) => {
              setTopic(name);
              setSelectedId(null);
            }}
          />
        ) : (
          <Overview map={map} topic={topic} onPick={pick} />
        )}
      </aside>
    </div>
  );
}

function Details({
  document,
  near,
  onPick,
  onTopic,
}: {
  document: MapDocument;
  near: { document: MapDocument; topics: string[] }[];
  onPick: (id: string) => void;
  onTopic: (topic: string) => void;
}) {
  const { askNew } = useAsk();
  const scopeOf = ({ id, title }: MapDocument) => ({ id, title });
  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-start gap-3">
        <FileMark type={document.source_type} />
        <div className="min-w-0">
          <h2 className="text-lg leading-snug break-words">{document.title}</h2>
          <Link
            href={`/library/${document.id}`}
            className="text-sm font-medium text-secondary-foreground hover:underline"
          >
            Open the document
          </Link>
        </div>
      </div>
      {document.topics.length > 0 && (
        <section className="flex flex-col gap-2">
          <h3 className="text-sm font-medium tracking-normal text-muted-foreground">Topics</h3>
          <ul className="flex flex-wrap gap-1.5">
            {document.topics.map((name) => (
              <li key={name}>
                <button
                  type="button"
                  onClick={() => onTopic(name)}
                  className="min-h-7 rounded-full bg-peach px-3 text-sm hover:bg-marigold pointer-coarse:min-h-11"
                >
                  {name}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      <section className="flex flex-col gap-2">
        <h3 className="text-sm font-medium tracking-normal text-muted-foreground">
          {near.length ? 'Has something in common with' : 'Shares no topics with the others'}
        </h3>
        <ul className="flex flex-col divide-y">
          {near.map(({ document: other, topics }) => (
            <li key={other.id} className="flex flex-col items-start gap-1.5 py-3 first:pt-0">
              <button
                type="button"
                onClick={() => onPick(other.id)}
                className="text-left text-[15px] font-medium break-words hover:underline"
              >
                {other.title}
              </button>
              <p className="text-sm text-muted-foreground">{topics.join(', ')}</p>
              <Button
                variant="secondary"
                onClick={() =>
                  askNew(
                    `Compare ${document.title} and ${other.title} on ${topics.slice(0, 3).join(', ')}. Where do they agree, and where do they differ?`,
                    { scope: [scopeOf(document), scopeOf(other)], style: 'detailed' },
                  )
                }
              >
                Compare the two
              </Button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

/** The same documents as a list, for those who would rather read than look. */
function Overview({
  map,
  topic,
  onPick,
}: {
  map: TopicMap;
  topic: string | null;
  onPick: (id: string) => void;
}) {
  const documents = topic
    ? map.documents.filter(({ id }) => mentions(map, id, topic))
    : map.documents;
  return (
    <div className="flex flex-col gap-3">
      <h2 className="text-lg">
        {topic ? `“${topic}” comes up in` : `${documents.length} documents`}
      </h2>
      <ul className="-mx-2 max-h-[60dvh] overflow-y-auto">
        {documents.map((document) => (
          <li key={document.id}>
            <button
              type="button"
              onClick={() => onPick(document.id)}
              className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left transition-colors duration-200 hover:bg-muted"
            >
              <FileMark type={document.source_type} className="size-9" />
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium">{document.title}</span>
                <span className="block truncate text-xs text-muted-foreground">
                  {document.topics.slice(0, 3).join(', ') || 'No clear topic'}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** A document has a topic of its own, or shares it through a link. */
function mentions(map: TopicMap, id: string, topic: string): boolean {
  return (
    !!map.documents.find((d) => d.id === id)?.topics.includes(topic) ||
    map.links.some((l) => (l.source === id || l.target === id) && l.topics.includes(topic))
  );
}

/** Topics that connect the most documents, up to ten. */
function commonTopics(map: TopicMap): string[] {
  const documents = new Map<string, Set<string>>();
  for (const { source, target, topics } of map.links) {
    for (const topic of topics) {
      documents.set(topic, (documents.get(topic) ?? new Set()).add(source).add(target));
    }
  }
  return [...documents]
    .sort(([a, one], [b, two]) => two.size - one.size || a.localeCompare(b))
    .slice(0, 10)
    .map(([topic]) => topic);
}

const shorten = (title: string) => {
  const name = title.replace(/\.[a-z]{2,8}$/i, '').replace(/_/g, ' ');
  return name.length > 26 ? `${name.slice(0, 25)}…` : name;
};
