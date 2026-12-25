'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  Cpu,
  FileText,
  Keyboard,
  MessageCircle,
  PanelLeft,
  Search,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { Dialog } from 'radix-ui';
import { useEffect, useRef, useState } from 'react';
import { useAsk } from '@/hooks/useAsk';
import { chatApi, documentApi } from '@/services/api';
import { useUiStore } from '@/stores/uiStore';
import { PAGES } from './pages';

interface Command {
  id: string;
  group: string;
  label: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
  run: () => void;
}

export function CommandPalette() {
  const open = useUiStore((state) => state.panel === 'palette');
  const setUi = useUiStore((state) => state.set);
  return (
    <Dialog.Root open={open} onOpenChange={(next) => setUi({ panel: next ? 'palette' : null })}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/40 data-[state=open]:animate-in data-[state=open]:fade-in-0" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed top-[12dvh] left-1/2 z-50 w-[calc(100%-2rem)] max-w-xl -translate-x-1/2 overflow-hidden rounded-xl border bg-card data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95"
        >
          <Dialog.Title className="sr-only">Search or jump to</Dialog.Title>
          <Palette onClose={() => setUi({ panel: null })} />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function Palette({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const { askNew } = useAsk();
  const setUi = useUiStore((state) => state.set);
  const [text, setText] = useState('');
  const [active, setActive] = useState(0);
  const list = useRef<HTMLDivElement>(null);
  const wanted = text.trim();
  const matches = (value: string) => value.toLowerCase().includes(wanted.toLowerCase());

  const chats = useQuery({ queryKey: ['chats'], queryFn: chatApi.list });
  const documents = useQuery({
    queryKey: ['documents', 'palette', wanted],
    queryFn: () => documentApi.list({ title: wanted || undefined, page_size: 5 }),
    placeholderData: keepPreviousData,
  });

  const go = (href: string) => () => router.push(href);
  const commands: Command[] = [
    ...(wanted
      ? [
          {
            id: 'ask',
            group: 'Your words',
            label: `Ask “${wanted}”`,
            icon: MessageCircle,
            run: () => askNew(wanted),
          },
          {
            id: 'search',
            group: 'Your words',
            label: `Find passages about “${wanted}”`,
            icon: Search,
            run: go(`/search?q=${encodeURIComponent(wanted)}`),
          },
        ]
      : []),
    ...PAGES.filter((page) => matches(page.label)).map((page) => ({
      id: page.href,
      group: 'Go to',
      label: page.label,
      icon: page.icon,
      run: go(page.href),
    })),
    ...(documents.data?.items ?? []).map((document) => ({
      id: document.id,
      group: 'Documents',
      label: document.title,
      icon: FileText,
      run: go(`/library/${document.id}`),
    })),
    ...(chats.data?.items ?? [])
      .filter((chat) => matches(chat.title))
      .slice(0, 6)
      .map((chat) => ({
        id: chat.id,
        group: 'Your questions',
        label: chat.title,
        icon: ArrowRight,
        run: go(`/ask/${chat.id}`),
      })),
    ...[
      {
        id: 'models',
        group: 'Actions',
        label: 'AI models and keys',
        icon: Cpu,
        run: () => setUi({ panel: 'keys' }),
      },
      {
        id: 'sidebar',
        group: 'Actions',
        label: 'Show or hide the sidebar',
        icon: PanelLeft,
        run: () => setUi({ sidebarOpen: !useUiStore.getState().sidebarOpen }),
      },
      {
        id: 'keys',
        group: 'Actions',
        label: 'Keyboard shortcuts',
        icon: Keyboard,
        run: () => setUi({ panel: 'shortcuts' }),
      },
    ].filter((command) => matches(command.label)),
  ];
  const current = Math.min(active, commands.length - 1);

  useEffect(() => {
    list.current?.querySelector('[aria-selected=true]')?.scrollIntoView({ block: 'nearest' });
  }, [current]);

  const run = (command: Command | undefined) => {
    if (!command) return;
    onClose();
    command.run();
  };

  return (
    <>
      <div className="flex items-center gap-3 border-b px-4">
        <Search size={18} aria-hidden className="shrink-0 text-muted-foreground" />
        <input
          autoFocus
          role="combobox"
          aria-expanded
          aria-controls="commands"
          aria-activedescendant={commands.length ? `command-${current}` : undefined}
          aria-label="Search documents, questions and pages"
          placeholder="Search documents, questions and pages, or ask"
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            setActive(0);
          }}
          onKeyDown={(event) => {
            const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
            if (step) {
              event.preventDefault();
              setActive((current + step + commands.length) % commands.length);
            } else if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
              event.preventDefault();
              run(commands[current]);
            }
          }}
          className="h-14 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground"
        />
      </div>
      <div
        ref={list}
        id="commands"
        role="listbox"
        aria-label="Results"
        className="max-h-[55dvh] overflow-y-auto p-2"
      >
        {commands.map((command, index) => {
          const Icon = command.icon;
          return (
            <div key={command.id} role="presentation">
              {command.group !== commands[index - 1]?.group && (
                <p
                  aria-hidden
                  className="px-2.5 pt-2.5 pb-1 text-xs font-medium text-muted-foreground"
                >
                  {command.group}
                </p>
              )}
              <div
                id={`command-${index}`}
                role="option"
                aria-selected={index === current}
                onPointerMove={() => setActive(index)}
                onClick={() => run(command)}
                className="flex min-h-10 cursor-pointer items-center gap-3 rounded-lg px-2.5 text-sm aria-selected:bg-secondary pointer-coarse:min-h-11"
              >
                <Icon size={16} className="shrink-0 text-muted-foreground" />
                <span className="truncate">{command.label}</span>
              </div>
            </div>
          );
        })}
        {!commands.length && (
          <p className="p-4 text-sm text-muted-foreground">Nothing found.</p>
        )}
      </div>
    </>
  );
}
