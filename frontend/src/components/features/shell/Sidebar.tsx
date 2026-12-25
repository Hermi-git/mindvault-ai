'use client';

import { useQuery } from '@tanstack/react-query';
import { ChevronsUpDown, LogOut, PanelLeft, Pin, Plus, Search, Settings } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Logo } from '@/components/shared/Logo';
import { Face, faceFor } from '@/components/shared/Marks';
import { Button } from '@/components/ui/button';
import { Menu, MenuContent, MenuItem, MenuTrigger } from '@/components/ui/menu';
import { useSession } from '@/hooks/useAuth';
import { periodOf } from '@/lib/time';
import { cn } from '@/lib/utils';
import { chatApi, type ChatSession, type Profile } from '@/services/api';
import { useConversationStore } from '@/stores/conversationStore';
import { useUiStore } from '@/stores/uiStore';
import { PAGES } from './pages';

export function Sidebar({ user, pathname }: { user: Profile; pathname: string }) {
  const open = useUiStore((state) => state.sidebarOpen);
  const setUi = useUiStore((state) => state.set);
  // On phones the menu is always shown in full.
  const label = cn(!open && 'md:sr-only');

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-4 overflow-y-auto p-3 md:overflow-visible">
      <div className="hidden items-center justify-between pt-1 pl-1.5 md:flex">
        {open && <Logo href="/home" />}
        <Button
          variant="ghost"
          size="icon"
          className="text-muted-foreground"
          aria-label={open ? 'Collapse the sidebar' : 'Expand the sidebar'}
          aria-expanded={open}
          onClick={() => setUi({ sidebarOpen: !open })}
        >
          <PanelLeft />
        </Button>
      </div>

      <div className="flex flex-col gap-1.5">
        <button
          type="button"
          onClick={() => setUi({ panel: 'palette' })}
          className="flex h-9 items-center gap-2.5 rounded-lg border bg-card px-2.5 text-sm text-muted-foreground transition-colors duration-200 hover:border-black/20 pointer-coarse:h-11"
        >
          <Search size={16} aria-hidden className="shrink-0" />
          <span className={cn('flex-1 text-left', label)}>Search or jump to</span>
          <kbd className={cn('font-sans text-xs', !open && 'md:hidden')}>⌘K</kbd>
        </button>
        <Link
          href="/ask"
          className="flex h-9 items-center gap-2.5 rounded-lg bg-secondary px-2.5 text-sm font-medium text-secondary-foreground transition-colors duration-200 hover:bg-[#d3e9fd] pointer-coarse:h-11"
        >
          <Plus size={16} aria-hidden className="shrink-0" />
          <span className={label}>New question</span>
        </Link>
      </div>

      <nav aria-label="Main" className="flex flex-col gap-0.5">
        {PAGES.map(({ href, label: name, icon: Icon }) => {
          const current = pathname === href || pathname.startsWith(`${href}/`);
          return (
            <Link
              key={href}
              href={href}
              title={open ? undefined : name}
              aria-current={current ? 'page' : undefined}
              className={cn(
                'flex h-9 items-center gap-2.5 rounded-lg px-2.5 text-sm font-medium transition-colors duration-200 pointer-coarse:h-11',
                current
                  ? 'bg-black/[0.06] text-foreground'
                  : 'text-black/60 hover:bg-muted hover:text-foreground',
              )}
            >
              <Icon
                size={17}
                aria-hidden
                className={cn('shrink-0', current && 'text-primary')}
              />
              <span className={label}>{name}</span>
            </Link>
          );
        })}
      </nav>

      <div className={cn('flex min-h-0 flex-1 flex-col', !open && 'md:invisible')}>
        <Chats pathname={pathname} />
      </div>
      <Account user={user} open={open} />
    </div>
  );
}

function Chats({ pathname }: { pathname: string }) {
  const { data } = useQuery({ queryKey: ['chats'], queryFn: chatApi.list });
  const pinned = useUiStore((state) => state.pinnedChats);
  const [filter, setFilter] = useState('');
  if (!data?.items.length) return null;

  const wanted = filter.trim().toLowerCase();
  const groups = new Map<string, ChatSession[]>();
  // Pinned ones first, then by when they were last used.
  if (data.items.some((chat) => pinned.includes(chat.id))) groups.set('Pinned', []);
  for (const chat of data.items) {
    if (wanted && !chat.title.toLowerCase().includes(wanted)) continue;
    const group = pinned.includes(chat.id)
      ? 'Pinned'
      : periodOf(chat.last_message_at ?? chat.created_at);
    groups.set(group, [...(groups.get(group) ?? []), chat]);
  }

  return (
    <nav aria-label="Your questions" className="flex min-h-0 flex-1 flex-col gap-1">
      {data.items.length > 8 && (
        <input
          type="search"
          aria-label="Filter your questions"
          placeholder="Filter your questions"
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
          className="mb-1 h-8 shrink-0 rounded-lg bg-black/[0.045] px-2.5 text-sm placeholder:text-muted-foreground pointer-coarse:h-11"
        />
      )}
      <div className="-mx-1 min-h-0 overflow-y-auto px-1">
        {[...groups].map(([name, chats]) =>
          chats.length ? (
            <section key={name} className="pb-3">
              <h2 className="flex items-center gap-1.5 px-2.5 pb-1 text-xs font-medium tracking-[0.01em] text-muted-foreground">
                {name === 'Pinned' && <Pin size={11} aria-hidden />}
                {name}
              </h2>
              <ul>
                {chats.map((chat) => (
                  <ChatLink key={chat.id} chat={chat} pathname={pathname} />
                ))}
              </ul>
            </section>
          ) : null,
        )}
        {wanted && ![...groups.values()].some((chats) => chats.length) && (
          <p className="px-2.5 text-sm text-muted-foreground">No question matches.</p>
        )}
      </div>
    </nav>
  );
}

function ChatLink({ chat, pathname }: { chat: ChatSession; pathname: string }) {
  const href = `/ask/${chat.id}`;
  const writing = useConversationStore(
    (state) => state.conversations[chat.id]?.at(-1)?.status === 'writing',
  );
  return (
    <li>
      <Link
        href={href}
        aria-current={pathname === href ? 'page' : undefined}
        className="flex min-h-8 items-center gap-2 rounded-lg px-2.5 text-sm text-black/70 transition-colors duration-200 hover:bg-muted hover:text-foreground aria-[current=page]:bg-black/[0.06] aria-[current=page]:text-foreground pointer-coarse:min-h-11"
      >
        <span className="truncate">{chat.title}</span>
        {writing && (
          <span className="ml-auto size-2 shrink-0 animate-pulse rounded-full bg-marigold">
            <span className="sr-only">Being answered</span>
          </span>
        )}
      </Link>
    </li>
  );
}

function Account({ user, open }: { user: Profile; open: boolean }) {
  const router = useRouter();
  const { leave } = useSession();
  return (
    <Menu>
      <MenuTrigger className="flex shrink-0 items-center gap-2.5 rounded-lg p-1.5 text-left text-sm transition-colors duration-200 hover:bg-muted data-[state=open]:bg-muted">
        <Face variant={faceFor(user.user_id)} className="size-8" />
        <span className={cn('min-w-0 flex-1', !open && 'md:sr-only')}>
          <span className="block truncate font-medium">{user.full_name || user.email}</span>
          <span className="block truncate text-xs text-muted-foreground">{user.org_name}</span>
        </span>
        <ChevronsUpDown
          size={15}
          aria-hidden
          className={cn('text-muted-foreground', !open && 'md:hidden')}
        />
      </MenuTrigger>
      <MenuContent side="top" align="start">
        <MenuItem onSelect={() => router.push('/workspace')}>
          <Settings />
          Workspace and account
        </MenuItem>
        <MenuItem onSelect={() => void leave()}>
          <LogOut />
          Sign out
        </MenuItem>
      </MenuContent>
    </Menu>
  );
}
