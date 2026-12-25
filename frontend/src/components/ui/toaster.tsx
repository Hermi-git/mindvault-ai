'use client';

import { AnimatePresence, motion } from 'framer-motion';
import { useUiStore } from '@/stores/uiStore';

export function Toaster() {
  const toasts = useUiStore((state) => state.toasts);
  return (
    <div
      role="status"
      className="pointer-events-none fixed inset-x-0 top-4 z-50 flex flex-col items-center gap-2 px-4"
    >
      <AnimatePresence>
        {toasts.map((toast) => (
          <motion.p
            key={toast.id}
            layout
            initial={{ opacity: 0, y: -16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2 }}
            className="flex max-w-md items-center gap-2.5 rounded-lg bg-midnight px-4 py-2.5 text-sm text-white"
          >
            <span
              aria-hidden
              className={`size-2 shrink-0 rounded-full ${toast.tone === 'bad' ? 'bg-coral' : 'bg-marigold'}`}
            />
            {toast.text}
          </motion.p>
        ))}
      </AnimatePresence>
    </div>
  );
}
