import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import type { TokenPair } from '@/services/api';
import { useAuthStore } from '@/stores/authStore';
import { useConversationStore } from '@/stores/conversationStore';
import { useUiStore } from '@/stores/uiStore';

/** The signed-in person, checked with the server once per page load. */
export function useAuth() {
  const user = useAuthStore((state) => state.user);
  const status = useAuthStore((state) => state.status);
  const load = useAuthStore((state) => state.load);

  useEffect(() => {
    if (status === 'loading') void load();
  }, [status, load]);

  return { user, status, retry: load };
}

/** Start or end a session, dropping everything cached for the previous one. */
export function useSession() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const signIn = useAuthStore((state) => state.signIn);
  const signOut = useAuthStore((state) => state.signOut);
  const resetConversations = useConversationStore((state) => state.reset);

  const clear = () => {
    queryClient.clear();
    resetConversations();
    useUiStore.getState().set({ scope: [], panel: null });
  };

  return {
    enter: async (tokens: TokenPair, next = '/home') => {
      clear();
      await signIn(tokens);
      router.replace(next);
    },
    leave: async () => {
      await signOut();
      clear();
      router.replace('/login');
    },
  };
}

/** Only ever follow `next` to a page of this app. */
export function safeNext(next: string | null): string {
  return next && /^\/(?![/\\])/.test(next) ? next : '/home';
}
