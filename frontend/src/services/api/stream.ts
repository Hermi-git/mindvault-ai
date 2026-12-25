import { TokenStorage } from '@/lib/auth/storage';
import { API_URL, endSession, refreshAccessToken } from './client';
import type { Style } from '@/stores/uiStore';
import type { Citation } from './index';

export interface AskOptions {
  documentIds: string[];
  style: Style;
  /** "provider:model". Null leaves the choice to the server. */
  model: string | null;
}

type AnswerEvent =
  | { type: 'citations'; citations: Citation[]; model: string }
  | { type: 'token'; content: string }
  | { type: 'saved'; message_id: string }
  | { type: 'error'; message: string; reason?: AnswerProblem };

/** What stood in the way: a missing or refused key, this model, or a passing problem. */
export type AnswerProblem = 'key' | 'model' | 'busy';

export class AnswerError extends Error {
  constructor(
    message: string,
    readonly reason?: AnswerProblem,
  ) {
    super(message);
  }
}

/**
 * Ask a question and yield the answer as it is written. axios cannot stream in
 * the browser, so this uses fetch and repeats the refresh-once rule itself.
 */
export async function* streamAnswer(
  sessionId: string,
  message: string,
  { documentIds, style, model }: AskOptions,
  signal: AbortSignal,
): AsyncGenerator<AnswerEvent> {
  const send = (token: string | null) =>
    fetch(`${API_URL}/chats/${sessionId}/ask`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ message, document_ids: documentIds, style, model }),
      signal,
    });

  const token = TokenStorage.getAccessToken();
  let response = await connect(() => send(token));
  if (response.status === 401) {
    let fresh: string;
    try {
      fresh = await refreshAccessToken(token);
    } catch {
      endSession();
      throw new Error('Your session has ended. Sign in again.');
    }
    response = await connect(() => send(fresh));
  }
  if (response.status === 409) {
    const { detail } = await response.json();
    throw new AnswerError(detail.message, detail.reason);
  }
  if (!response.ok || !response.body) throw new Error(failure(response.status));

  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = '';
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += value;
    // Events end with a blank line; keep a half-received one for later.
    const events = buffer.split('\n\n');
    buffer = events.pop() ?? '';
    for (const event of events) {
      const data = event.replace(/^data: /, '');
      if (data === '[DONE]') return;
      if (data) yield JSON.parse(data) as AnswerEvent;
    }
  }
  throw new Error('The connection dropped before the answer was finished.');
}

async function connect(send: () => Promise<Response>): Promise<Response> {
  try {
    return await send();
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    throw new Error('MindVault can’t be reached. Check your connection and try again.');
  }
}

function failure(status: number): string {
  if (status === 429) return 'Too many questions just now. Wait a minute and try again.';
  if (status === 404) return 'This chat no longer exists.';
  return 'MindVault had a problem answering. Try again in a moment.';
}
