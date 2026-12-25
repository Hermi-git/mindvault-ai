'use client';

import { MotionConfig } from 'framer-motion';
import { Menu as MenuIcon, X } from 'lucide-react';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { KeysDialog } from '@/components/features/models/KeysDialog';
import { Logo } from '@/components/shared/Logo';
import { Button } from '@/components/ui/button';
import { ErrorNotice, Loading } from '@/components/ui/feedback';
import { useAuth } from '@/hooks/useAuth';
import { cn } from '@/lib/utils';
import { useUiStore } from '@/stores/uiStore';
import { CommandPalette } from './CommandPalette';
import { ShortcutsDialog, useShortcuts } from './Shortcuts';
import { Sidebar } from './Sidebar';

export function AppShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { user, status, retry } = useAuth();
  const sidebarOpen = useUiStore((state) => state.sidebarOpen);
  const [menuOpenOn, setMenuOpenOn] = useState<string | null>(null);
  // Tied to the page it was opened on, so following a link closes it.
  const menuOpen = menuOpenOn === pathname;
  useShortcuts(!!user);

  useEffect(() => {
    if (status === 'signed-out') {
      router.replace(`/login?next=${encodeURIComponent(pathname)}`);
    }
  }, [status, pathname, router]);

  if (status === 'unreachable') {
    return (
      <main className="mx-auto max-w-xl px-5 py-20">
        <ErrorNotice
          message="MindVault can’t be reached. Check your connection."
          onRetry={() => void retry()}
        />
      </main>
    );
  }
  if (!user) {
    return (
      <main className="mx-auto max-w-xl px-5 py-20">
        <Loading label="Opening your workspace…" />
      </main>
    );
  }

  return (
    <MotionConfig reducedMotion="user" transition={{ duration: 0.2 }}>
      <div className="flex min-h-dvh flex-col md:flex-row">
        <header className="sticky top-0 z-30 flex items-center justify-between border-b bg-background px-4 py-2 md:hidden">
          <Logo href="/home" />
          <Button
            variant="ghost"
            size="icon"
            aria-expanded={menuOpen}
            aria-controls="menu"
            aria-label={menuOpen ? 'Close menu' : 'Open menu'}
            onClick={() => setMenuOpenOn(menuOpen ? null : pathname)}
          >
            {menuOpen ? <X /> : <MenuIcon />}
          </Button>
        </header>
        <div
          id="menu"
          className={cn(
            'shrink-0 bg-background transition-[width] duration-200 max-md:fixed max-md:inset-x-0 max-md:top-[61px] max-md:bottom-0 max-md:z-30 md:sticky md:top-0 md:flex md:h-dvh md:border-r',
            sidebarOpen ? 'md:w-66' : 'md:w-16',
            menuOpen ? 'flex' : 'hidden',
          )}
        >
          <Sidebar user={user} pathname={pathname} />
        </div>
        <main className="min-w-0 flex-1">{children}</main>
      </div>
      <CommandPalette />
      <ShortcutsDialog />
      <KeysDialog />
    </MotionConfig>
  );
}
