'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import { ArrowDown, Download, Ellipsis, Pencil, Pin, PinOff, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm';
import { ErrorNotice, Loading } from '@/components/ui/feedback';
import { Menu, MenuContent, MenuItem, MenuTrigger } from '@/components/ui/menu';
import { useAsk } from '@/hooks/useAsk';
import { chatAsMarkdown, downloadText } from '@/lib/download';
import { claimFor } from '@/lib/passage';
import { chatApi, errorMessage } from '@/services/api';
import { useConversationStore, type Turn } from '@/stores/conversationStore';
import { useUiStore } from '@/stores/uiStore';
import { Answer } from './Answer';
import { Composer } from './Composer';
import { SourcePanel } from './SourcePanel';

export function Conversation() {
  const { sessionId } = useParams<{ sessionId: string }>();
  const { askIn } = useAsk();
  const turns = useConversationStore((state) => state.conversations[sessionId]);
  const seed = useConversationStore((state) => state.seed);
  const stop = useConversationStore((state) => state.stop);
  const [deleted, setDeleted] = useState(false);
  const [open, setOpen] = useState<{ turnId: string; number: number } | null>(null);
  const opener = useRef<HTMLElement | null>(null);

  const saved = useQuery({
    queryKey: ['chat', sessionId],
    queryFn: () => chatApi.get(sessionId),
    enabled: !turns && !deleted,
    staleTime: 0,
    gcTime: 0,
    retry: (count, error) => count < 2 && !isNotFound(error),
  });

  useEffect(() => {
    if (saved.data && !deleted) seed(sessionId, saved.data.messages);
  }, [saved.data, deleted, seed, sessionId]);

  const newestId = turns?.at(-1)?.id;
  useEffect(() => {
    if (newestId) document.getElementById(`turn-${newestId}`)?.scrollIntoView();
  }, [newestId]);

  if (saved.isError && !turns) {
    return (
      <div className="mx-auto flex max-w-2xl flex-col items-start gap-5 px-5 py-16">
        {isNotFound(saved.error) ? (
          <>
            <h1 className="text-3xl">This chat isn’t here</h1>
            <p className="text-muted-foreground">
              It was deleted, or it belongs to another person or organisation.
            </p>
            <Button asChild>
              <Link href="/ask">Ask something new</Link>
            </Button>
          </>
        ) : (
          <ErrorNotice
            message={errorMessage(saved.error)}
            onRetry={() => void saved.refetch()}
          />
        )}
      </div>
    );
  }
  if (!turns) {
    return (
      <div className="mx-auto max-w-2xl px-5 py-10">
        <Loading label="Opening this chat…" />
      </div>
    );
  }

  const busy = turns.at(-1)?.status === 'writing';
  const openTurn = turns.find((turn) => turn.id === open?.turnId);
  const citation = openTurn?.citations.find((c) => c.number === open?.number);

  return (
    <div className="flex">
      <div className="flex min-h-[calc(100dvh-3.8rem)] min-w-0 flex-1 flex-col md:min-h-dvh">
        <ChatHeader sessionId={sessionId} turns={turns} onDeleted={() => setDeleted(true)} />
        <div className="mx-auto flex w-full max-w-[50.5rem] flex-1 flex-col gap-14 px-5 pt-6 pb-12">
          {turns.map((turn, index) => (
            <Answer
              key={turn.id}
              turn={turn}
              sessionId={sessionId}
              newest={index === turns.length - 1}
              // Room for the newest question to scroll to the top, clear of the box.
              fillsScreen={index > 0 && index === turns.length - 1}
              openNumber={turn.id === open?.turnId ? open.number : null}
              onOpen={(number, element) => {
                opener.current = element;
                setOpen({ turnId: turn.id, number });
              }}
              onAsk={
                busy
                  ? undefined
                  : (options, replaces) =>
                      void askIn(sessionId, turn.question, options, replaces)
              }
            />
          ))}
        </div>
        <div className="sticky bottom-0 bg-background px-5 pt-2 pb-4">
          <ToNewest />
          <div className="mx-auto max-w-3xl">
            <Composer
              label="Ask a follow-up"
              onAsk={(question) => void askIn(sessionId, question)}
              onStop={busy ? () => stop(sessionId) : undefined}
            />
          </div>
        </div>
      </div>
      {openTurn && citation && (
        <SourcePanel
          citation={citation}
          citations={openTurn.citations}
          claim={claimFor(openTurn.answer, citation.number)}
          onOpen={(number) => setOpen({ turnId: openTurn.id, number })}
          onClose={() => {
            setOpen(null);
            opener.current?.focus();
          }}
        />
      )}
    </div>
  );
}

function ChatHeader({
  sessionId,
  turns,
  onDeleted,
}: {
  sessionId: string;
  turns: Turn[];
  onDeleted: () => void;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const forget = useConversationStore((state) => state.forget);
  const { pinnedChats, togglePin, toast } = useUiStore();
  const { data } = useQuery({ queryKey: ['chats'], queryFn: chatApi.list });
  const [renaming, setRenaming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const title =
    data?.items.find((chat) => chat.id === sessionId)?.title ?? turns[0]?.question ?? 'Chat';
  const pinned = pinnedChats.includes(sessionId);
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['chats'] });

  const rename = async (next: string) => {
    setRenaming(false);
    if (!next || next === title) return;
    try {
      await chatApi.rename(sessionId, next);
      await refresh();
    } catch (error) {
      toast(errorMessage(error), 'bad');
    }
  };

  return (
    <header className="sticky top-0 z-10 flex h-14 items-center gap-2 border-b bg-background px-5 max-md:top-[61px]">
      {renaming ? (
        <input
          autoFocus
          aria-label="Name of this chat"
          defaultValue={title}
          maxLength={255}
          onFocus={(event) => event.target.select()}
          onBlur={(event) => void rename(event.target.value.trim())}
          onKeyDown={(event) => {
            if (event.key === 'Enter') event.currentTarget.blur();
            if (event.key === 'Escape') setRenaming(false);
          }}
          className="h-9 min-w-0 flex-1 rounded-lg border border-input bg-card px-2.5 text-sm font-medium"
        />
      ) : (
        <h1 className="min-w-0 flex-1 truncate text-sm font-medium tracking-normal">{title}</h1>
      )}
      <Menu>
        <MenuTrigger asChild>
          <Button variant="ghost" size="icon" aria-label="Chat options">
            <Ellipsis />
          </Button>
        </MenuTrigger>
        <MenuContent
          align="end"
          // Leaves the focus on the name field when renaming.
          onCloseAutoFocus={(event) => renaming && event.preventDefault()}
        >
          <MenuItem onSelect={() => setRenaming(true)}>
            <Pencil />
            Rename
          </MenuItem>
          <MenuItem onSelect={() => togglePin(sessionId)}>
            {pinned ? <PinOff /> : <Pin />}
            {pinned ? 'Unpin' : 'Pin to the top'}
          </MenuItem>
          <MenuItem
            onSelect={() => {
              downloadText(title, chatAsMarkdown(title, turns));
              toast('Downloaded with its sources');
            }}
          >
            <Download />
            Download as Markdown
          </MenuItem>
          <MenuItem className="text-destructive" onSelect={() => setDeleting(true)}>
            <Trash2 />
            Delete chat
          </MenuItem>
        </MenuContent>
      </Menu>
      <ConfirmDialog
        open={deleting}
        onClose={() => setDeleting(false)}
        title="Delete this chat?"
        text="Its questions and answers are removed, also from your notebook. Your documents stay."
        confirm="Delete chat"
        onConfirm={async () => {
          await chatApi.remove(sessionId);
          onDeleted();
          forget(sessionId);
          void refresh();
          void queryClient.invalidateQueries({ queryKey: ['saved'] });
          router.replace('/ask');
        }}
      />
    </header>
  );
}

/** Offers a way back down when the end of the chat is far below. */
function ToNewest() {
  const [away, setAway] = useState(false);
  useEffect(() => {
    const check = () => {
      const { scrollHeight } = document.documentElement;
      setAway(scrollHeight - window.scrollY - window.innerHeight > 600);
    };
    window.addEventListener('scroll', check, { passive: true });
    return () => window.removeEventListener('scroll', check);
  }, []);
  if (!away) return null;
  return (
    <Button
      variant="outline"
      className="absolute -top-12 left-1/2 -translate-x-1/2 rounded-full"
      onClick={() =>
        window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'smooth' })
      }
    >
      <ArrowDown aria-hidden />
      Newest
    </Button>
  );
}

function isNotFound(error: unknown): boolean {
  // 422: the address does not hold a chat id at all.
  return isAxiosError(error) && [404, 422].includes(error.response?.status ?? 0);
}
