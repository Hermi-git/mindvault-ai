'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'framer-motion';
import { Bookmark, Check, ChevronDown, Copy, FileText, Square, Volume2 } from 'lucide-react';
import { HoverCard } from 'radix-ui';
import { createContext, useContext, useEffect, useState, type ComponentProps } from 'react';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { ModelMenu } from '@/components/features/models/ModelMenu';
import { Passage } from '@/components/shared/Passage';
import { Button } from '@/components/ui/button';
import { ErrorNotice } from '@/components/ui/feedback';
import { useReveal } from '@/hooks/useReveal';
import { useModels } from '@/hooks/useModels';
import { withSources } from '@/lib/download';
import { citedNumbers, claimFor, describePosition, linkCitations } from '@/lib/passage';
import { modelName } from '@/lib/models';
import { seconds } from '@/lib/time';
import { cn } from '@/lib/utils';
import { chatApi, errorMessage } from '@/services/api';
import { useConversationStore, type Question, type Turn } from '@/stores/conversationStore';
import { useUiStore } from '@/stores/uiStore';
import { STYLES } from './Composer';

interface AnswerProps {
  turn: Turn;
  sessionId: string;
  newest: boolean;
  fillsScreen: boolean;
  openNumber: number | null;
  onOpen: (number: number, element: HTMLElement) => void;
  /** Ask the same question again, differently. Missing while something is written. */
  onAsk?: (options: Partial<Omit<Question, 'text'>>, replaces?: string) => void;
}

const Sources = createContext<Pick<AnswerProps, 'turn' | 'openNumber' | 'onOpen'> | null>(null);

// Defined once: a new component on every render would replace the buttons while
// the answer is being written, and drop keyboard focus.
const MARKDOWN = { a: AnswerLink };

export function Answer(props: AnswerProps) {
  const { turn, sessionId, newest, fillsScreen, openNumber, onOpen, onAsk } = props;
  const shown = useReveal(turn.answer, turn.status === 'writing');
  const writing = turn.status === 'writing' || shown.length < turn.answer.length;
  const finished = !writing && turn.status !== 'failed' && !!turn.answer;

  return (
    <article
      id={`turn-${turn.id}`}
      className={cn(
        'flex scroll-mt-20 flex-col gap-5 max-md:scroll-mt-34',
        fillsScreen && 'min-h-[calc(100dvh-15rem)]',
      )}
    >
      <header className="flex flex-col gap-2">
        <h2 className="text-[26px] leading-tight break-words whitespace-pre-line">
          {turn.question}
        </h2>
        <Conditions turn={turn} />
      </header>

      <Progress turn={turn} writing={writing} />

      {shown && (
        <div
          className={cn('answer text-[17px] leading-[1.65] break-words', writing && 'writing')}
        >
          <Sources value={{ turn, openNumber, onOpen }}>
            <Markdown
              remarkPlugins={[remarkGfm]}
              // An image address in an answer would be fetched without asking.
              disallowedElements={['img']}
              components={MARKDOWN}
            >
              {linkCitations(shown, turn.citations)}
            </Markdown>
          </Sources>
        </div>
      )}
      <p role="status" className="sr-only">
        {finished && 'Answer finished'}
      </p>

      {turn.status === 'stopped' && !writing && (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Square size={11} fill="currentColor" aria-hidden />
          You stopped this answer
        </p>
      )}
      {turn.status === 'failed' && (
        <ErrorNotice
          message={turn.error ?? 'The answer could not be written.'}
          onRetry={onAsk && (() => onAsk({ scope: turn.scope, style: turn.style }, turn.id))}
        >
          {turn.problem === 'key' && <KeysButton />}
        </ErrorNotice>
      )}

      {finished && (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex flex-col gap-5"
        >
          <CitedSources {...{ turn, openNumber, onOpen }} />
          <Actions turn={turn} sessionId={sessionId} />
          {newest && onAsk && <AskDifferently turn={turn} onAsk={onAsk} />}
        </motion.div>
      )}
    </article>
  );
}

/** What the question was limited to, when it was. */
function Conditions({ turn: { scope = [], style = 'balanced' } }: { turn: Turn }) {
  if (!scope.length && style === 'balanced') return null;
  return (
    <ul className="flex flex-wrap gap-1.5 text-sm">
      {scope.map((document) => (
        <li key={document.id} className="max-w-full truncate rounded-full bg-peach px-3 py-0.5">
          {document.title}
        </li>
      ))}
      {style !== 'balanced' && (
        <li className="rounded-full bg-secondary px-3 py-0.5 text-secondary-foreground">
          {STYLES[style].label}
        </li>
      )}
    </ul>
  );
}

/** The stages of the answer while it is made, and what it read afterwards. */
function Progress({ turn, writing }: { turn: Turn; writing: boolean }) {
  const { citations, times, answer } = turn;
  const files = new Set(citations.map((c) => c.source)).size;
  const read = `${citations.length} ${citations.length === 1 ? 'passage' : 'passages'} in ${files} ${files === 1 ? 'file' : 'files'}`;
  const cited = citedNumbers(answer);

  if (writing) {
    const stages = [
      {
        text: times?.found ? 'Searched your documents' : 'Searching your documents',
        done: !!times?.found,
      },
      ...(times?.found
        ? [
            {
              text: citations.length ? `Reading ${read}` : 'Nothing relevant was found',
              done: !!times.writing,
            },
          ]
        : []),
      ...(times?.writing
        ? [
            {
              text: turn.model ? `${modelName(turn.model)} is writing` : 'Writing the answer',
              done: false,
            },
          ]
        : []),
    ];
    return (
      <ol role="status" className="flex flex-col gap-1.5 text-sm">
        <AnimatePresence initial={false}>
          {stages.map((stage, index) => (
            <motion.li
              key={index}
              initial={{ opacity: 0, x: -6 }}
              animate={{ opacity: 1, x: 0 }}
              className={cn('flex items-center gap-2.5', stage.done && 'text-muted-foreground')}
            >
              {stage.done ? (
                <Check size={15} aria-hidden className="text-primary" />
              ) : (
                <span aria-hidden className="grid size-[15px] place-items-center">
                  <span className="size-2.5 animate-pulse rounded-full bg-marigold" />
                </span>
              )}
              {stage.text}
            </motion.li>
          ))}
        </AnimatePresence>
      </ol>
    );
  }
  if (!citations.length) return null;
  return (
    <details className="group rounded-xl border bg-card text-sm">
      <summary className="flex min-h-11 list-none items-center gap-2.5 px-4 text-muted-foreground [&::-webkit-details-marker]:hidden">
        <FileText size={15} aria-hidden />
        <span className="flex-1">
          Read {read}, cited {cited.length}
          {turn.model && ` · ${modelName(turn.model)}`}
          {times?.finished && ` · ${seconds(times.asked, times.finished)}`}
        </span>
        <ChevronDown
          size={16}
          aria-hidden
          className="transition-transform duration-200 group-open:rotate-180"
        />
      </summary>
      <ol className="divide-y border-t">
        {citations.map((citation) => (
          <li key={citation.number} className="flex gap-3 px-4 py-3">
            <span
              className={cn(
                'grid size-6 shrink-0 place-items-center rounded-full text-xs font-medium',
                cited.includes(citation.number) ? 'bg-marigold' : 'bg-black/[0.06]',
              )}
            >
              {citation.number}
            </span>
            <span className="min-w-0">
              <span className="block break-words">
                <span className="font-medium">{citation.source}</span>{' '}
                <span className="text-muted-foreground">{describePosition(citation)}</span>
              </span>
              <span className="line-clamp-2 text-muted-foreground">{citation.text}</span>
            </span>
          </li>
        ))}
      </ol>
    </details>
  );
}

function CitedSources({
  turn,
  openNumber,
  onOpen,
}: Pick<AnswerProps, 'turn' | 'openNumber' | 'onOpen'>) {
  const cited = citedNumbers(turn.answer).flatMap(
    (number) => turn.citations.find((citation) => citation.number === number) ?? [],
  );
  if (!cited.length) return null;
  return (
    <ul aria-label="Sources" className="grid gap-2 sm:grid-cols-2">
      {cited.map((citation) => {
        const open = openNumber === citation.number;
        return (
          <li key={citation.number} className="min-w-0">
            <button
              type="button"
              aria-pressed={open}
              onClick={(event) => onOpen(citation.number, event.currentTarget)}
              className={cn(
                'flex h-full w-full items-start gap-3 rounded-xl border p-3 text-left text-sm transition-colors duration-200',
                open ? 'border-marigold bg-marigold/15' : 'bg-card hover:border-black/20',
              )}
            >
              <span
                className={cn(
                  'grid size-6 shrink-0 place-items-center rounded-full text-xs font-medium',
                  open ? 'bg-marigold' : 'bg-black/[0.06]',
                )}
              >
                {citation.number}
              </span>
              <span className="min-w-0">
                <span className="block truncate font-medium">{citation.source}</span>
                <span className="block text-muted-foreground">
                  {describePosition(citation) ?? 'Open the passage'}
                </span>
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function Actions({ turn, sessionId }: { turn: Turn; sessionId: string }) {
  const queryClient = useQueryClient();
  const markSaved = useConversationStore((state) => state.markSaved);
  const toast = useUiStore((state) => state.toast);
  const save = useMutation({
    mutationFn: async (saved: boolean) => {
      await chatApi.save(sessionId, turn.messageId!, saved);
      return saved;
    },
    onSuccess: (saved) => {
      markSaved(sessionId, turn.id, saved);
      void queryClient.invalidateQueries({ queryKey: ['saved'] });
      toast(saved ? 'Saved to your notebook' : 'Taken out of your notebook');
    },
    onError: (error) => toast(errorMessage(error), 'bad'),
  });

  return (
    <div className="-ml-2 flex flex-wrap gap-1 text-muted-foreground">
      <Button
        variant="ghost"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(withSources(turn));
            toast('Copied with its sources');
          } catch {
            toast('Your browser blocked copying', 'bad');
          }
        }}
      >
        <Copy aria-hidden />
        Copy with sources
      </Button>
      {turn.messageId && (
        <Button
          variant="ghost"
          aria-pressed={!!turn.saved}
          disabled={save.isPending}
          onClick={() => save.mutate(!turn.saved)}
        >
          <Bookmark aria-hidden className={cn(turn.saved && 'fill-marigold text-marigold')} />
          {turn.saved ? 'Saved' : 'Save'}
        </Button>
      )}
      <ReadAloud text={turn.answer} />
    </div>
  );
}

function ReadAloud({ text }: { text: string }) {
  const [reading, setReading] = useState(false);
  useEffect(() => {
    if (reading) return () => speechSynthesis.cancel();
  }, [reading]);
  if (!('speechSynthesis' in window)) return null;
  return (
    <Button
      variant="ghost"
      aria-pressed={reading}
      onClick={() => {
        if (reading) {
          setReading(false);
          return;
        }
        const speech = new SpeechSynthesisUtterance(text.replace(/\[\d+\]|[*#`_|]/g, ''));
        speech.onend = speech.onerror = () => setReading(false);
        speechSynthesis.speak(speech);
        setReading(true);
      }}
    >
      {reading ? (
        <Square aria-hidden fill="currentColor" className="size-3!" />
      ) : (
        <Volume2 aria-hidden />
      )}
      {reading ? 'Stop reading' : 'Read aloud'}
    </Button>
  );
}

/** The same question again, in another form or from one file only. */
function AskDifferently({
  turn,
  onAsk,
}: {
  turn: Turn;
  onAsk: NonNullable<AnswerProps['onAsk']>;
}) {
  const { data } = useModels();
  const several = (data?.providers.flatMap((p) => p.models).length ?? 0) > 1;
  const style = turn.style ?? 'balanced';
  const scope = turn.scope ?? [];
  const files = new Map(turn.citations.map((c) => [c.document_id, c.source]));
  const options = [
    ...(['brief', 'detailed', 'steps'] as const)
      .filter((other) => other !== style)
      .map((other) => ({
        label: { brief: 'Shorter', detailed: 'In more detail', steps: 'As steps' }[other],
        ask: { style: other, scope },
      })),
    ...(files.size > 1
      ? [...files]
          .slice(0, 2)
          .flatMap(([id, title]) =>
            id ? [{ label: `Only from ${title}`, ask: { style, scope: [{ id, title }] } }] : [],
          )
      : []),
  ];
  return (
    <div className="flex flex-col gap-2 border-t pt-5">
      <h3 className="text-sm font-medium tracking-normal text-muted-foreground">
        Ask it again
      </h3>
      <ul className="flex flex-wrap gap-2">
        {options.map(({ label, ask }) => (
          <li key={label} className="max-w-full">
            <Button
              variant="outline"
              className="max-w-full rounded-full font-normal"
              onClick={() => onAsk(ask)}
            >
              <span className="truncate">{label}</span>
            </Button>
          </li>
        ))}
        {several && (
          <li>
            <ModelMenu value={null} onPick={(model) => onAsk({ style, scope, model })}>
              <Button variant="outline" className="rounded-full font-normal">
                With another model
                <ChevronDown aria-hidden />
              </Button>
            </ModelMenu>
          </li>
        )}
      </ul>
    </div>
  );
}

function KeysButton() {
  const setUi = useUiStore((state) => state.set);
  return (
    <Button variant="outline" onClick={() => setUi({ panel: 'keys' })}>
      AI models and keys
    </Button>
  );
}

function AnswerLink({ href, children }: ComponentProps<'a'>) {
  const context = useContext(Sources);
  const source = href?.match(/^#source-(\d+)$/);
  if (!source || !context) {
    return (
      <a href={href} target="_blank" rel="noreferrer" className="text-primary underline">
        {children}
      </a>
    );
  }
  const { turn, openNumber, onOpen } = context;
  const number = Number(source[1]);
  const citation = turn.citations.find((c) => c.number === number);
  const open = openNumber === number;
  return (
    <HoverCard.Root openDelay={250} closeDelay={100}>
      <HoverCard.Trigger asChild>
        <button
          type="button"
          aria-label={`Open source ${number}`}
          aria-pressed={open}
          onClick={(event) => onOpen(number, event.currentTarget)}
          className={cn(
            'mx-0.5 inline-flex h-6 min-w-6 items-center justify-center rounded-full px-1.5 align-[0.1em] text-[13px] leading-none font-medium transition-colors duration-200',
            open ? 'bg-marigold' : 'bg-marigold/25 hover:bg-marigold',
          )}
        >
          {number}
        </button>
      </HoverCard.Trigger>
      {citation && !open && (
        <HoverCard.Portal>
          <HoverCard.Content
            sideOffset={8}
            collisionPadding={16}
            className="z-20 w-88 max-w-[calc(100vw-2rem)] rounded-xl border bg-card p-4 shadow-[0_4px_12px_rgba(0,0,0,0.1)] data-[state=open]:animate-in data-[state=open]:fade-in-0"
          >
            <p className="mb-2 text-sm">
              <span className="font-medium">{citation.source}</span>{' '}
              <span className="text-muted-foreground">{describePosition(citation)}</span>
            </p>
            <div className="line-clamp-6">
              <Passage text={citation.text} claim={claimFor(turn.answer, number)} />
            </div>
          </HoverCard.Content>
        </HoverCard.Portal>
      )}
    </HoverCard.Root>
  );
}
