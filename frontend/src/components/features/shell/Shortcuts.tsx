'use client';

import { X } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { Dialog } from 'radix-ui';
import { useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { useUiStore } from '@/stores/uiStore';
import { PAGES } from './pages';

/** App-wide keys. Single letters are left alone while someone is typing. */
export function useShortcuts(active: boolean) {
  const router = useRouter();
  useEffect(() => {
    if (!active) return;
    let goPressedAt = 0;

    const onKeyDown = (event: KeyboardEvent) => {
      const { panel, sidebarOpen, set } = useUiStore.getState();
      const key = event.key.toLowerCase();
      if (event.metaKey || event.ctrlKey) {
        if (event.shiftKey || event.altKey) return;
        if (key === 'k') {
          event.preventDefault();
          set({ panel: panel === 'palette' ? null : 'palette' });
        } else if (key === 'b') {
          event.preventDefault();
          set({ sidebarOpen: !sidebarOpen });
        }
        return;
      }
      const target = event.target as HTMLElement;
      const typing = target.closest(
        'input, textarea, select, [contenteditable], [role=dialog]',
      );
      if (typing || panel || event.altKey) return;

      if (key === '?') set({ panel: 'shortcuts' });
      if (key === '/') {
        const box = document.querySelector<HTMLElement>('[data-composer]');
        event.preventDefault();
        if (box) box.focus();
        else router.push('/ask');
      }
      if (key === 'g') {
        goPressedAt = Date.now();
      } else if (Date.now() - goPressedAt < 1200) {
        goPressedAt = 0;
        const page = PAGES.find((p) => p.key === key);
        if (page) router.push(page.href);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [active, router]);
}

const KEYS: [string, string[]][] = [
  ['Search or jump to anything', ['⌘ or Ctrl', 'K']],
  ['Write a question', ['/']],
  ['Limit a question to a file, while writing', ['@']],
  ['Send', ['Enter']],
  ['New line', ['Shift', 'Enter']],
  ['Collapse the sidebar', ['⌘ or Ctrl', 'B']],
  ['Close a source or a window', ['Esc']],
  ['Show this list', ['?']],
];

export function ShortcutsDialog() {
  const open = useUiStore((state) => state.panel === 'shortcuts');
  const setUi = useUiStore((state) => state.set);
  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => setUi({ panel: next ? 'shortcuts' : null })}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/40 data-[state=open]:animate-in data-[state=open]:fade-in-0" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed top-1/2 left-1/2 z-50 max-h-[85dvh] w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-xl border bg-card p-6"
        >
          <div className="mb-4 flex items-center justify-between">
            <Dialog.Title className="text-[22px]">Keyboard shortcuts</Dialog.Title>
            <Dialog.Close asChild>
              <Button variant="ghost" size="icon" aria-label="Close">
                <X />
              </Button>
            </Dialog.Close>
          </div>
          <dl className="divide-y text-sm">
            {KEYS.map(([what, keys]) => (
              <Row key={what} what={what} keys={keys} />
            ))}
            {PAGES.map(({ label, key }) => (
              <Row key={key} what={`Go to ${label}`} keys={['G', key.toUpperCase()]} />
            ))}
          </dl>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function Row({ what, keys }: { what: string; keys: string[] }) {
  return (
    <div className="flex items-center justify-between gap-4 py-2">
      <dt>{what}</dt>
      <dd className="flex shrink-0 gap-1">
        {keys.map((key) => (
          <kbd key={key} className="rounded border bg-background px-2 py-0.5 font-sans text-xs">
            {key}
          </kbd>
        ))}
      </dd>
    </div>
  );
}
