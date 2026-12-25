import { create } from 'zustand';
import type { ChatMessage, Citation } from '@/services/api';
import {
  AnswerError,
  streamAnswer,
  type AnswerProblem,
  type AskOptions,
} from '@/services/api/stream';
import type { ScopeDocument, Style } from './uiStore';

export interface Turn {
  id: string;
  question: string;
  answer: string;
  citations: Citation[];
  status: 'writing' | 'done' | 'stopped' | 'failed';
  error?: string;
  problem?: AnswerProblem;
  /** The model that wrote it. */
  model?: string | null;
  /** Set once the answer is stored, which is what lets it be saved. */
  messageId?: string;
  saved?: boolean;
  scope?: ScopeDocument[];
  style?: Style;
  /** When each stage began, for answers written while this page was open. */
  times?: { asked: number; found?: number; writing?: number; finished?: number };
}

export interface Question {
  text: string;
  scope: ScopeDocument[];
  style: Style;
  model: string | null;
}

interface ConversationState {
  conversations: Record<string, Turn[]>;
  /** Fill a conversation from the server, unless it is already open here. */
  seed: (sessionId: string, messages: ChatMessage[]) => void;
  /** Ask a question. `replaces` is a failed turn this one takes the place of. */
  ask: (sessionId: string, question: Question, replaces?: string) => Promise<void>;
  stop: (sessionId: string) => void;
  markSaved: (sessionId: string, turnId: string, saved: boolean) => void;
  forget: (sessionId: string) => void;
  reset: () => void;
}

/** What is being written now, by chat, so it can be stopped. */
const running = new Map<string, AbortController>();

/**
 * Conversations live outside the page, so an answer keeps arriving while the
 * person looks something up elsewhere in the app.
 */
export const useConversationStore = create<ConversationState>()((set) => {
  const update = (sessionId: string, turnId: string, change: (turn: Turn) => Partial<Turn>) =>
    set(({ conversations }) => {
      const turns = conversations[sessionId];
      if (!turns) return {};
      return {
        conversations: {
          ...conversations,
          [sessionId]: turns.map((turn) =>
            turn.id === turnId ? { ...turn, ...change(turn) } : turn,
          ),
        },
      };
    });

  return {
    conversations: {},

    seed: (sessionId, messages) =>
      set(({ conversations }) =>
        conversations[sessionId]
          ? {}
          : { conversations: { ...conversations, [sessionId]: toTurns(messages) } },
      ),

    ask: async (sessionId, { text, scope, style, model }, replaces) => {
      const id = crypto.randomUUID();
      const controller = new AbortController();
      const options: AskOptions = { documentIds: scope.map((d) => d.id), style, model };
      const turn: Turn = {
        id,
        question: text,
        answer: '',
        citations: [],
        status: 'writing',
        scope,
        style,
        times: { asked: Date.now() },
      };
      running.set(sessionId, controller);
      set(({ conversations }) => ({
        conversations: {
          ...conversations,
          [sessionId]: [
            ...(conversations[sessionId] ?? []).filter((t) => t.id !== replaces),
            turn,
          ],
        },
      }));
      const reached = (t: Turn, stage: 'found' | 'writing' | 'finished') => ({
        ...t.times!,
        [stage]: t.times?.[stage] ?? Date.now(),
      });
      try {
        for await (const event of streamAnswer(sessionId, text, options, controller.signal)) {
          if (event.type === 'error') throw new AnswerError(event.message, event.reason);
          update(sessionId, id, (t) => {
            if (event.type === 'citations') {
              return {
                citations: event.citations,
                model: event.model,
                times: reached(t, 'found'),
              };
            }
            if (event.type === 'saved') return { messageId: event.message_id };
            return { answer: t.answer + event.content, times: reached(t, 'writing') };
          });
        }
        update(sessionId, id, (t) => ({ status: 'done', times: reached(t, 'finished') }));
      } catch (error) {
        update(sessionId, id, (t) =>
          controller.signal.aborted
            ? { status: 'stopped', times: reached(t, 'finished') }
            : {
                status: 'failed',
                error: error instanceof Error ? error.message : 'Something went wrong.',
                problem: error instanceof AnswerError ? error.reason : undefined,
              },
        );
      } finally {
        running.delete(sessionId);
      }
    },

    stop: (sessionId) => running.get(sessionId)?.abort(),

    markSaved: (sessionId, turnId, saved) => update(sessionId, turnId, () => ({ saved })),

    forget: (sessionId) => {
      running.get(sessionId)?.abort();
      set(({ conversations }) => {
        const rest = { ...conversations };
        delete rest[sessionId];
        return { conversations: rest };
      });
    },

    reset: () => {
      running.forEach((controller) => controller.abort());
      set({ conversations: {} });
    },
  };
});

function toTurns(messages: ChatMessage[]): Turn[] {
  const turns: Turn[] = [];
  for (const message of messages) {
    if (message.role === 'user') {
      turns.push({
        id: message.id,
        question: message.content,
        answer: '',
        citations: [],
        status: 'failed',
        error: 'This question was never answered.',
      });
    } else {
      const turn = turns.at(-1);
      if (!turn) continue;
      Object.assign(turn, {
        answer: message.content,
        citations: message.citations,
        model: message.model,
        status: message.stopped ? 'stopped' : 'done',
        error: undefined,
        messageId: message.id,
        saved: message.saved,
      });
    }
  }
  return turns;
}
