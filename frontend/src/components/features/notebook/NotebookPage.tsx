'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'framer-motion';
import { BookmarkX, Copy, Download } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Button } from '@/components/ui/button';
import { EmptyState, ErrorNotice, Loading, PageHeader } from '@/components/ui/feedback';
import { inputClass } from '@/components/ui/field';
import { downloadText, withSources } from '@/lib/download';
import { citedNumbers } from '@/lib/passage';
import { timeAgo } from '@/lib/time';
import { cn } from '@/lib/utils';
import { chatApi, errorMessage, type SavedAnswer } from '@/services/api';
import { useConversationStore } from '@/stores/conversationStore';
import { useUiStore } from '@/stores/uiStore';

export function NotebookPage() {
  const saved = useQuery({ queryKey: ['saved'], queryFn: chatApi.saved, staleTime: 0 });
  const toast = useUiStore((state) => state.toast);
  const [filter, setFilter] = useState('');
  const wanted = filter.trim().toLowerCase();
  const all = saved.data?.items ?? [];
  const items = all.filter((item) =>
    `${item.question} ${item.answer}`.toLowerCase().includes(wanted),
  );

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-5 py-10 lg:px-8">
      <PageHeader
        title="Notebook"
        intro="Answers you saved, with the sources they came from. Only you see them."
        action={
          all.length > 0 && (
            <Button
              variant="secondary"
              onClick={() => {
                const text = items
                  .map((item) => `## ${item.question}\n\n${withSources(item)}`)
                  .join('\n\n');
                downloadText('MindVault notebook', `# Notebook\n\n${text}\n`);
                toast('Downloaded your notebook');
              }}
            >
              <Download aria-hidden />
              Download
            </Button>
          )
        }
      />
      {saved.isPending && <Loading label="Opening your notebook…" />}
      {saved.isError && (
        <ErrorNotice message={errorMessage(saved.error)} onRetry={() => void saved.refetch()} />
      )}
      {saved.isSuccess && !all.length && (
        <EmptyState title="Nothing saved yet" face={5}>
          <p className="max-w-prose text-muted-foreground">
            When an answer is worth keeping, press Save under it. It will be here, with its
            sources, ready to copy or download.
          </p>
          <Button asChild>
            <Link href="/ask">Ask something</Link>
          </Button>
        </EmptyState>
      )}
      {all.length > 3 && (
        <input
          type="search"
          aria-label="Filter your notebook"
          placeholder="Filter by any word"
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
          className={cn(inputClass, 'max-w-sm')}
        />
      )}
      {all.length > 0 && !items.length && <p>No saved answer has those words.</p>}
      <ul className="gap-4 md:columns-2 xl:columns-3">
        <AnimatePresence>
          {items.map((item) => (
            <motion.li
              key={item.id}
              exit={{ opacity: 0, scale: 0.96 }}
              className="mb-4 break-inside-avoid"
            >
              <Note item={item} />
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>
    </div>
  );
}

function Note({ item }: { item: SavedAnswer }) {
  const queryClient = useQueryClient();
  const toast = useUiStore((state) => state.toast);
  const forget = useConversationStore((state) => state.forget);
  const remove = useMutation({
    mutationFn: () => chatApi.save(item.session_id, item.id, false),
    onSuccess: () => {
      // The open copy of the chat still says "Saved": load it again next time.
      forget(item.session_id);
      toast('Taken out of your notebook');
      return queryClient.invalidateQueries({ queryKey: ['saved'] });
    },
    onError: (error) => toast(errorMessage(error), 'bad'),
  });
  const cited = new Set(citedNumbers(item.answer));
  const files = [
    ...new Set(item.citations.filter((c) => cited.has(c.number)).map((c) => c.source)),
  ];

  return (
    <article className="flex flex-col gap-3 rounded-xl border bg-card p-5">
      <h2 className="text-lg leading-snug break-words">
        <Link href={`/ask/${item.session_id}`} className="hover:underline">
          {item.question}
        </Link>
      </h2>
      <div className="answer line-clamp-[14] text-[15px] leading-relaxed break-words">
        <Markdown remarkPlugins={[remarkGfm]} disallowedElements={['img']}>
          {item.answer}
        </Markdown>
      </div>
      {files.length > 0 && (
        <ul aria-label="Sources" className="flex flex-wrap gap-1.5">
          {files.map((file) => (
            <li
              key={file}
              className="max-w-full truncate rounded-full bg-marigold/25 px-2.5 py-0.5 text-xs"
            >
              {file}
            </li>
          ))}
        </ul>
      )}
      <div className="-mx-2 -mb-2 flex items-center gap-1 text-muted-foreground">
        <span className="flex-1 pl-2 text-xs">Saved {timeAgo(item.saved_at)}</span>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Copy with sources"
          onClick={() =>
            navigator.clipboard.writeText(withSources(item)).then(
              () => toast('Copied with its sources'),
              () => toast('Your browser blocked copying', 'bad'),
            )
          }
        >
          <Copy />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Take out of the notebook"
          disabled={remove.isPending}
          onClick={() => remove.mutate()}
        >
          <BookmarkX />
        </Button>
      </div>
    </article>
  );
}
