'use client';

import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import Link from 'next/link';
import { Face, Sparkle, Squiggle } from '@/components/shared/Marks';
import { Button } from '@/components/ui/button';
import { EmptyState, ErrorNotice } from '@/components/ui/feedback';
import { useAsk } from '@/hooks/useAsk';
import { hasNoText } from '@/lib/documents';
import { cn } from '@/lib/utils';
import { documentApi, errorMessage, type VaultDocument } from '@/services/api';
import type { Style } from '@/stores/uiStore';
import { Composer } from './Composer';

/** Starting points. Each one limits itself to the file it names. */
const STARTERS: { ask: string; text: string; style: Style; look: string }[] = [
  {
    ask: 'Summarise it',
    text: 'What are the main points of',
    style: 'balanced',
    look: 'bg-marigold',
  },
  {
    ask: 'Turn it into steps',
    text: 'What has to be done, and in what order, according to',
    style: 'steps',
    look: 'bg-sky',
  },
  {
    ask: 'Find the rules and limits',
    text: 'What rules, limits and deadlines are in',
    style: 'detailed',
    look: 'bg-peach',
  },
  {
    ask: 'Get the gist',
    text: 'In short, what is the purpose of',
    style: 'brief',
    look: 'bg-midnight text-white',
  },
];

export function NewQuestion() {
  const { askNew } = useAsk();
  const ready = useQuery({
    queryKey: ['documents', 'suggestions'],
    queryFn: () => documentApi.list({ status: 'ready', page_size: 20 }),
    staleTime: 0,
  });
  const documents = (ready.data?.items ?? []).filter((d) => !hasNoText(d)).slice(0, 4);

  return (
    <div className="mx-auto flex min-h-[90dvh] w-full max-w-3xl flex-col justify-center gap-8 px-5 py-12">
      <div className="flex flex-col items-center gap-5 text-center">
        <div className="relative flex">
          {[0, 3, 1, 5, 2].map((variant, index) => (
            <motion.div
              key={variant}
              initial={{ y: 24, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ type: 'spring', bounce: 0.55, delay: index * 0.06 }}
              className={cn(index && '-ml-2.5')}
            >
              <Face variant={variant} className="size-12" />
            </motion.div>
          ))}
          <Sparkle className="absolute -top-3 -right-6 size-5 text-marigold" />
          <Squiggle className="absolute top-5 -left-16 hidden w-12 text-coral sm:block" />
        </div>
        <h1 className="text-4xl leading-[1.08] tracking-[-0.035em] sm:text-[3.375rem]">
          What do you want to know?
        </h1>
      </div>

      <Composer
        label="Ask about your documents, or type @ to pick a file"
        autoFocus
        onAsk={(text) => askNew(text)}
      />

      {ready.isError && (
        <ErrorNotice message={errorMessage(ready.error)} onRetry={() => void ready.refetch()} />
      )}
      {ready.isSuccess && !documents.length && (
        <EmptyState title="There is nothing to answer from yet" face={3}>
          <p className="text-muted-foreground">
            MindVault answers only from your organisation’s documents. Add one, and ask as soon
            as it has been read.
          </p>
          <Button asChild>
            <Link href="/library">Add a document</Link>
          </Button>
        </EmptyState>
      )}
      {documents.length > 0 && <Starters documents={documents} />}
    </div>
  );
}

function Starters({ documents }: { documents: VaultDocument[] }) {
  const { askNew } = useAsk();
  return (
    <ul className="grid gap-2 sm:grid-cols-2">
      {STARTERS.map(({ ask, text, style, look }, index) => {
        const { id, title } = documents[index % documents.length];
        return (
          <li key={ask}>
            <button
              type="button"
              onClick={() => askNew(`${text} ${title}?`, { scope: [{ id, title }], style })}
              className={cn(
                'flex h-full w-full flex-col gap-1 rounded-xl p-5 text-left transition-transform duration-200 hover:-translate-y-0.5',
                look,
              )}
            >
              <span className="text-lg leading-snug font-bold tracking-[-0.015em]">{ask}</span>
              <span className="w-full truncate text-sm opacity-80">{title}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
