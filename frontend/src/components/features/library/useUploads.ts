import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { documentApi, errorMessage } from '@/services/api';

export const TYPES = ['.pdf', '.docx', '.md', '.markdown', '.txt'];
const MAX_BYTES = 25 * 1024 * 1024;

export interface Upload {
  id: number;
  name: string;
  /** From 0 to 1. */
  progress: number;
  status: 'waiting' | 'sending' | 'sent' | 'refused';
  reason?: string;
}

let nextId = 0;

/** Sends files one at a time, so a slow line finishes some instead of none. */
export function useUploads() {
  const queryClient = useQueryClient();
  const [uploads, setUploads] = useState<Upload[]>([]);
  const change = (id: number, next: Partial<Upload>) =>
    setUploads((all) => all.map((u) => (u.id === id ? { ...u, ...next } : u)));

  const send = async (files: File[]) => {
    const batch = files.map((file) => ({ file, id: ++nextId, reason: refusal(file) }));
    setUploads((all) => [
      ...all.filter((u) => u.status !== 'sent'),
      ...batch.map(({ file, id, reason }): Upload => ({
        id,
        name: file.name,
        progress: 0,
        status: reason ? 'refused' : 'waiting',
        reason,
      })),
    ]);
    for (const { file, id, reason } of batch) {
      if (reason) continue;
      change(id, { status: 'sending' });
      try {
        await documentApi.upload(file, (progress) => change(id, { progress }));
        change(id, { status: 'sent', progress: 1 });
        await queryClient.invalidateQueries({ queryKey: ['documents'] });
        // Long enough to notice; the document itself is in the list by now.
        setTimeout(() => setUploads((all) => all.filter((u) => u.id !== id)), 2500);
      } catch (error) {
        change(id, { status: 'refused', reason: errorMessage(error) });
      }
    }
  };

  return {
    uploads,
    busy: uploads.some((u) => u.status === 'sending' || u.status === 'waiting'),
    send,
    dismiss: (id: number) => setUploads((all) => all.filter((u) => u.id !== id)),
  };
}

function refusal(file: File): string | undefined {
  const name = file.name.toLowerCase();
  if (!TYPES.some((type) => name.endsWith(type))) {
    return 'Use PDF, Word (.docx), Markdown or text.';
  }
  if (file.size > MAX_BYTES) return 'It is larger than 25 MB.';
  if (!file.size) return 'It is empty.';
}
