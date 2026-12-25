import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type Style = 'balanced' | 'brief' | 'detailed' | 'steps';
export interface ScopeDocument {
  id: string;
  title: string;
}
export interface Toast {
  id: number;
  text: string;
  tone: 'good' | 'bad';
}

interface UiState {
  sidebarOpen: boolean;
  libraryView: 'grid' | 'list';
  pinnedChats: string[];
  style: Style;
  /** The chosen "provider:model", or null for the default. */
  model: string | null;
  /** Documents the next question is limited to. Empty means the whole library. */
  scope: ScopeDocument[];
  panel: 'palette' | 'shortcuts' | 'keys' | null;
  toasts: Toast[];
  set: (
    change: Partial<
      Pick<UiState, 'sidebarOpen' | 'libraryView' | 'style' | 'model' | 'scope' | 'panel'>
    >,
  ) => void;
  togglePin: (chatId: string) => void;
  toast: (text: string, tone?: Toast['tone']) => void;
}

let nextToast = 0;

export const useUiStore = create<UiState>()(
  persist(
    (set) => ({
      sidebarOpen: true,
      libraryView: 'grid',
      pinnedChats: [],
      style: 'balanced',
      model: null,
      scope: [],
      panel: null,
      toasts: [],
      set,
      togglePin: (chatId) =>
        set(({ pinnedChats }) => ({
          pinnedChats: pinnedChats.includes(chatId)
            ? pinnedChats.filter((id) => id !== chatId)
            : [chatId, ...pinnedChats],
        })),
      toast: (text, tone = 'good') => {
        const id = ++nextToast;
        set(({ toasts }) => ({ toasts: [...toasts, { id, text, tone }] }));
        setTimeout(
          () => set(({ toasts }) => ({ toasts: toasts.filter((t) => t.id !== id) })),
          tone === 'bad' ? 7000 : 3500,
        );
      },
    }),
    {
      name: 'mindvault-ui',
      partialize: ({ sidebarOpen, libraryView, pinnedChats, style, model }) => ({
        sidebarOpen,
        libraryView,
        pinnedChats,
        style,
        model,
      }),
    },
  ),
);
