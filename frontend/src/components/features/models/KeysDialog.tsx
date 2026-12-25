'use client';

import { X } from 'lucide-react';
import { Dialog } from 'radix-ui';
import { Button } from '@/components/ui/button';
import { useUiStore } from '@/stores/uiStore';
import { ModelKeys } from './ModelKeys';

export function KeysDialog() {
  const open = useUiStore((state) => state.panel === 'keys');
  const setUi = useUiStore((state) => state.set);
  return (
    <Dialog.Root open={open} onOpenChange={(next) => setUi({ panel: next ? 'keys' : null })}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/40 data-[state=open]:animate-in data-[state=open]:fade-in-0" />
        <Dialog.Content
          onCloseAutoFocus={(event) => {
            // The menu that opened this is gone, so go on with the question.
            event.preventDefault();
            document.querySelector<HTMLElement>('[data-composer]')?.focus();
          }}
          className="fixed top-1/2 left-1/2 z-50 max-h-[90dvh] w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-xl border bg-card p-6 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95"
        >
          <div className="mb-5 flex items-start justify-between gap-4">
            <div className="flex flex-col gap-1.5">
              <Dialog.Title className="text-[22px] leading-tight">
                AI models and keys
              </Dialog.Title>
              <Dialog.Description className="text-muted-foreground">
                Bring your own key to use any model it opens. Answers are then billed by that
                provider.
              </Dialog.Description>
            </div>
            <Dialog.Close asChild>
              <Button variant="ghost" size="icon" aria-label="Close" className="-mt-1.5 -mr-2">
                <X />
              </Button>
            </Dialog.Close>
          </div>
          <ModelKeys />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
