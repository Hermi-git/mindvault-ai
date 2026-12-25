'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, LayoutGrid, List, Upload as UploadIcon, X } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { FileMark, kindOf } from '@/components/shared/FileMark';
import { Button } from '@/components/ui/button';
import { ConfirmButton } from '@/components/ui/confirm';
import { EmptyState, ErrorNotice, Loading, PageHeader } from '@/components/ui/feedback';
import { inputClass } from '@/components/ui/field';
import { Pager } from '@/components/ui/pager';
import { useAsk } from '@/hooks/useAsk';
import { useAuth } from '@/hooks/useAuth';
import {
  canManage,
  describeDocument,
  isUnfinished,
  pollWhile,
  STATUS_LABEL,
} from '@/lib/documents';
import { cn } from '@/lib/utils';
import {
  documentApi,
  errorMessage,
  type DocumentStatus,
  type Page,
  type VaultDocument,
} from '@/services/api';
import { useUiStore } from '@/stores/uiStore';
import { StatusBadge } from './StatusBadge';
import { TYPES, useUploads, type Upload } from './useUploads';

const PAGE_SIZE = 24;
const FILTERS: (DocumentStatus | undefined)[] = [
  undefined,
  'ready',
  'processing',
  'pending',
  'failed',
];

export function LibraryPage() {
  const { uploads, busy, send, dismiss } = useUploads();
  const view = useUiStore((state) => state.libraryView);
  const setUi = useUiStore((state) => state.set);
  const [status, setStatus] = useState<DocumentStatus | undefined>();
  const [title, setTitle] = useState('');
  const [page, setPage] = useState(1);
  const [dragging, setDragging] = useState(false);
  const [selected, setSelected] = useState<VaultDocument[]>([]);

  const filters = { status, page, title: title.trim() || undefined };
  const documents = useQuery({
    queryKey: ['documents', filters],
    queryFn: () => documentApi.list({ ...filters, page_size: PAGE_SIZE }),
    placeholderData: keepPreviousData,
    staleTime: 0,
    refetchInterval: pollWhile<Page<VaultDocument>>(({ items }) => items.some(isUnfinished)),
  });
  const { data } = documents;

  const add = (files: FileList | null) => {
    if (files?.length && !busy) void send([...files]);
  };
  const toggle = (document: VaultDocument) =>
    setSelected((all) =>
      all.some((d) => d.id === document.id)
        ? all.filter((d) => d.id !== document.id)
        : [...all, document],
    );

  return (
    <div
      className="mx-auto flex min-h-[90dvh] w-full max-w-6xl flex-col gap-8 px-5 py-10 lg:px-8"
      onDragOver={(event) => {
        event.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setDragging(false);
        }
      }}
      onDrop={(event) => {
        event.preventDefault();
        setDragging(false);
        add(event.dataTransfer.files);
      }}
    >
      <PageHeader title="Library" intro="Everything MindVault can answer from." />

      <label
        className={cn(
          'flex cursor-pointer flex-wrap items-center gap-x-4 gap-y-2 rounded-xl p-5 transition-colors duration-200 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-disabled:cursor-default',
          dragging ? 'bg-marigold' : 'bg-peach hover:bg-[#f3caa5]',
        )}
      >
        <motion.span
          animate={dragging ? { y: -4, scale: 1.1 } : { y: 0, scale: 1 }}
          transition={{ type: 'spring', bounce: 0.6 }}
          className="grid size-11 place-items-center rounded-full bg-white"
        >
          <UploadIcon size={19} aria-hidden />
        </motion.span>
        <span className="min-w-0 flex-1">
          <span className="block text-lg font-bold tracking-[-0.015em]">
            {dragging ? 'Let go to add them' : 'Add documents'}
          </span>
          <span className="block text-sm">
            Choose files or drop them anywhere on this page. PDF, Word, Markdown or text, up to
            25 MB each.
          </span>
        </span>
        <input
          type="file"
          multiple
          accept={TYPES.join(',')}
          disabled={busy}
          className="sr-only"
          onChange={(event) => {
            add(event.target.files);
            event.target.value = '';
          }}
        />
      </label>

      {uploads.length > 0 && <Uploads uploads={uploads} onDismiss={dismiss} />}

      <section aria-label="Documents" className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="search"
            aria-label="Filter by name"
            placeholder="Filter by name"
            value={title}
            onChange={(event) => {
              setTitle(event.target.value);
              setPage(1);
            }}
            className={cn(inputClass, 'h-9 text-sm sm:max-w-64 pointer-coarse:h-11')}
          />
          <div role="group" aria-label="Show" className="flex flex-wrap gap-1.5">
            {FILTERS.map((filter) => (
              <button
                key={filter ?? 'all'}
                type="button"
                aria-pressed={status === filter}
                onClick={() => {
                  setStatus(filter);
                  setPage(1);
                }}
                className="h-9 rounded-full px-3.5 text-sm font-medium text-black/60 transition-colors duration-200 hover:bg-muted aria-pressed:bg-midnight aria-pressed:text-white pointer-coarse:h-11"
              >
                {filter ? STATUS_LABEL[filter] : 'All'}
              </button>
            ))}
          </div>
          <div role="group" aria-label="Layout" className="ml-auto flex gap-0.5">
            {(
              [
                ['grid', LayoutGrid, 'Cards'],
                ['list', List, 'List'],
              ] as const
            ).map(([value, Icon, label]) => (
              <Button
                key={value}
                variant="ghost"
                size="icon"
                aria-label={label}
                aria-pressed={view === value}
                className="text-black/50 aria-pressed:bg-black/[0.06] aria-pressed:text-foreground"
                onClick={() => setUi({ libraryView: value })}
              >
                <Icon />
              </Button>
            ))}
          </div>
        </div>

        {documents.isPending && <Loading label="Opening the library…" />}
        {documents.isError && (
          <ErrorNotice
            message={errorMessage(documents.error)}
            onRetry={() => void documents.refetch()}
          />
        )}
        {data && !data.items.length && (
          <EmptyState
            title={status || filters.title ? 'No documents here' : 'Your library is empty'}
            face={2}
          >
            <p className="text-muted-foreground">
              {status || filters.title
                ? 'Nothing matches what you chose above.'
                : 'Add a handbook, a policy or a runbook. You can ask about it once it says Ready.'}
            </p>
          </EmptyState>
        )}
        {data && data.items.length > 0 && (
          <ul
            className={cn(
              view === 'grid'
                ? 'grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4'
                : 'divide-y rounded-xl border bg-card',
            )}
          >
            {data.items.map((document) => {
              const Item = view === 'grid' ? Card : Row;
              return (
                <Item
                  key={document.id}
                  document={document}
                  selected={selected.some((d) => d.id === document.id)}
                  onToggle={() => toggle(document)}
                />
              );
            })}
          </ul>
        )}
        {data && (
          <Pager page={page} pageSize={PAGE_SIZE} total={data.total} onChange={setPage} />
        )}
      </section>

      <AnimatePresence>
        {selected.length > 0 && (
          <SelectionBar documents={selected} onClear={() => setSelected([])} />
        )}
      </AnimatePresence>
    </div>
  );
}

function Uploads({
  uploads,
  onDismiss,
}: {
  uploads: Upload[];
  onDismiss: (id: number) => void;
}) {
  return (
    <ul aria-label="Uploads" className="divide-y rounded-xl border bg-card">
      {uploads.map(({ id, name, progress, status, reason }) => (
        <li key={id} className="flex items-center gap-4 px-4 py-3 text-sm">
          <div className="min-w-0 flex-1">
            <p className="truncate font-medium">{name}</p>
            {status === 'refused' ? (
              <p role="alert" className="text-destructive">
                Not added. {reason}
              </p>
            ) : (
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-black/[0.06]">
                <div
                  role="progressbar"
                  aria-label={`Uploading ${name}`}
                  aria-valuenow={Math.round(progress * 100)}
                  className="h-full rounded-full bg-signal transition-[width] duration-200"
                  style={{ width: `${progress * 100}%` }}
                />
              </div>
            )}
          </div>
          {status === 'sent' && <Check size={18} className="text-primary" aria-label="Added" />}
          {status === 'waiting' && <span className="text-muted-foreground">Waiting</span>}
          {status === 'sending' && (
            <span className="text-muted-foreground tabular-nums">
              {Math.round(progress * 100)}%
            </span>
          )}
          {status === 'refused' && (
            <Button
              variant="ghost"
              size="icon"
              aria-label={`Dismiss ${name}`}
              onClick={() => onDismiss(id)}
            >
              <X />
            </Button>
          )}
        </li>
      ))}
    </ul>
  );
}

interface ItemProps {
  document: VaultDocument;
  selected: boolean;
  onToggle: () => void;
}

function Pick({ document, selected, onToggle }: ItemProps) {
  return (
    <input
      type="checkbox"
      aria-label={`Select ${document.title}`}
      checked={selected}
      onChange={onToggle}
      className="relative z-10 size-5 shrink-0 cursor-pointer accent-primary"
    />
  );
}

function Card(props: ItemProps) {
  const { document, selected } = props;
  const { letters, tile } = kindOf(document.source_type);
  return (
    <li
      className={cn(
        'group relative flex flex-col overflow-hidden rounded-xl border bg-card transition-[transform,border-color] duration-200 hover:-translate-y-0.5 hover:border-black/20',
        selected && 'border-primary',
      )}
    >
      {/* A little cover: the first page, as lines on coloured paper. */}
      <div aria-hidden className={cn('relative h-28 overflow-hidden', tile)}>
        <span className="absolute top-4 left-5 text-[22px] font-bold tracking-[-0.02em]">
          {letters}
        </span>
        <div className="absolute right-5 -bottom-3 flex h-24 w-20 flex-col gap-1.5 rounded-t-md bg-white p-3 transition-transform duration-300 ease-[cubic-bezier(.34,1.8,.64,1)] group-hover:-translate-y-2">
          {[80, 100, 65, 90, 45].map((width, index) => (
            <span
              key={index}
              className={cn('h-1.5 rounded-full', index === 2 ? 'bg-marigold' : 'bg-black/10')}
              style={{ width: `${width}%` }}
            />
          ))}
        </div>
      </div>
      <div className="flex flex-1 flex-col gap-3 p-4">
        <div className="flex items-start gap-2">
          <h2 className="min-w-0 flex-1 text-[15px] leading-snug tracking-[-0.01em]">
            <Link
              href={`/library/${document.id}`}
              className="line-clamp-2 break-words after:absolute after:inset-0"
            >
              {document.title}
            </Link>
          </h2>
          <Pick {...props} />
        </div>
        <p className="text-xs text-muted-foreground">{describeDocument(document)}</p>
        {document.status === 'failed' && document.error_message && (
          <p className="line-clamp-2 text-xs text-destructive">{document.error_message}</p>
        )}
        <div className="mt-auto">
          <StatusBadge document={document} />
        </div>
      </div>
      {document.status === 'processing' && (
        <div
          aria-hidden
          className="absolute inset-x-0 bottom-0 h-1 overflow-hidden bg-black/[0.06]"
        >
          <div className="working h-full w-1/3 bg-marigold" />
        </div>
      )}
    </li>
  );
}

function Row(props: ItemProps) {
  const { document, selected } = props;
  return (
    <li
      className={cn(
        'relative flex flex-wrap items-center gap-x-4 gap-y-2 p-4 transition-colors duration-200 hover:bg-muted',
        selected && 'bg-secondary',
      )}
    >
      <Pick {...props} />
      <FileMark type={document.source_type} />
      <div className="min-w-0 flex-1 basis-48">
        <h2 className="text-[15px] tracking-[-0.01em]">
          <Link
            href={`/library/${document.id}`}
            className="break-words after:absolute after:inset-0"
          >
            {document.title}
          </Link>
        </h2>
        <p className="text-sm text-muted-foreground">{describeDocument(document)}</p>
        {document.status === 'failed' && document.error_message && (
          <p className="text-sm break-words text-destructive">{document.error_message}</p>
        )}
      </div>
      <StatusBadge document={document} />
    </li>
  );
}

/** What can be done with the ticked documents, at the bottom of the screen. */
function SelectionBar({
  documents,
  onClear,
}: {
  documents: VaultDocument[];
  onClear: () => void;
}) {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { askNew } = useAsk();
  const { set, toast } = useUiStore();
  const scope = documents.map(({ id, title }) => ({ id, title }));
  const ready = documents.every((d) => d.status === 'ready');
  const many = `${documents.length} ${documents.length === 1 ? 'document' : 'documents'}`;

  const each = async (action: (id: string) => Promise<unknown>) => {
    try {
      for (const { id } of documents) await action(id);
      onClear();
    } finally {
      await queryClient.invalidateQueries({ queryKey: ['documents'] });
    }
  };
  const reread = useMutation({
    mutationFn: () => each(documentApi.reprocess),
    onSuccess: () => toast(`Reading ${many} again`),
    onError: (error) => toast(errorMessage(error), 'bad'),
  });

  return (
    <motion.div
      role="region"
      aria-label="Selected documents"
      initial={{ y: 80, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      exit={{ y: 80, opacity: 0 }}
      className="sticky bottom-4 z-20 mt-auto flex flex-wrap items-center gap-2 rounded-xl border border-black/20 bg-card p-3"
    >
      <p className="px-2 text-sm font-medium">{many} selected</p>
      <Button asChild className={cn(!ready && 'pointer-events-none opacity-50')}>
        <Link
          href="/ask"
          aria-disabled={!ready}
          onClick={() => set({ scope: scope.slice(0, 20) })}
        >
          Ask about {documents.length === 1 ? 'it' : 'them'}
        </Link>
      </Button>
      {documents.length === 2 && (
        <Button
          variant="secondary"
          disabled={!ready}
          onClick={() =>
            askNew(
              `Compare ${scope[0].title} and ${scope[1].title}. Where do they agree, and where do they differ?`,
              { scope, style: 'detailed' },
            )
          }
        >
          Compare
        </Button>
      )}
      {user && canManage(user.role) && (
        <>
          <Button variant="ghost" disabled={reread.isPending} onClick={() => reread.mutate()}>
            Read again
          </Button>
          <ConfirmButton
            variant="ghost"
            className="text-destructive"
            title={`Delete ${many}?`}
            text="MindVault stops using them in answers and searches, for everyone. This can’t be undone."
            confirm={`Delete ${many}`}
            onConfirm={() => each(documentApi.remove)}
          >
            Delete
          </ConfirmButton>
        </>
      )}
      <Button
        variant="ghost"
        size="icon"
        aria-label="Clear the selection"
        className="ml-auto"
        onClick={onClear}
      >
        <X />
      </Button>
    </motion.div>
  );
}
