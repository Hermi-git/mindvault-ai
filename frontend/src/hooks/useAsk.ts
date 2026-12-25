import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { modelsQuery } from './useModels';
import { usableModel } from '@/lib/models';
import { useConversationStore, type Question } from '@/stores/conversationStore';
import { useUiStore } from '@/stores/uiStore';

/** Ask in a chat, or start a new one, and keep the list of chats up to date. */
export function useAsk() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const ask = useConversationStore((state) => state.ask);

  const askIn = async (
    sessionId: string,
    text: string,
    options: Partial<Omit<Question, 'text'>> = {},
    replaces?: string,
  ) => {
    const { scope, style, model: chosen } = useUiStore.getState();
    const models = queryClient.getQueryData<Awaited<ReturnType<typeof modelsQuery.queryFn>>>(
      modelsQuery.queryKey,
    );
    const model = usableModel(models?.providers, chosen);
    const answered = ask(sessionId, { text, scope, style, model, ...options }, replaces);
    // The server creates the chat as it starts to answer: list it soon after.
    setTimeout(() => void queryClient.invalidateQueries({ queryKey: ['chats'] }), 800);
    await answered;
    void queryClient.invalidateQueries({ queryKey: ['chats'] });
    void queryClient.invalidateQueries({ queryKey: ['usage'] });
  };

  return {
    askIn,
    askNew: (text: string, options?: Partial<Omit<Question, 'text'>>) => {
      const sessionId = crypto.randomUUID();
      void askIn(sessionId, text, options);
      router.push(`/ask/${sessionId}`);
    },
  };
}
