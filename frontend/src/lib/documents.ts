import type { Query } from '@tanstack/react-query';
import type { DocumentStatus, Role, VaultDocument } from '@/services/api';

export const STATUS_LABEL: Record<DocumentStatus, string> = {
  pending: 'Waiting',
  processing: 'Reading',
  ready: 'Ready',
  failed: 'Failed',
};

const TYPE_LABEL: Record<string, string> = {
  pdf: 'PDF',
  docx: 'Word',
  markdown: 'Markdown',
  text: 'Text',
};

export const canManage = (role: Role) => role === 'owner' || role === 'admin';

export const isUnfinished = ({ status }: VaultDocument) =>
  status === 'pending' || status === 'processing';

/** Ready, but nothing can be found in it: usually a scan without text. */
export const hasNoText = ({ status, chunk_count }: VaultDocument) =>
  status === 'ready' && chunk_count === 0;

export function describeDocument(document: VaultDocument): string {
  const { source_type, status, chunk_count, created_at } = document;
  return [
    TYPE_LABEL[source_type] ?? source_type,
    status === 'ready' && chunk_count > 0
      ? `${chunk_count} ${chunk_count === 1 ? 'passage' : 'passages'}`
      : null,
    created_at
      ? `added ${new Date(created_at).toLocaleDateString(undefined, { dateStyle: 'medium' })}`
      : null,
  ]
    .filter(Boolean)
    .join(' · ');
}

/** Ask again every 3 seconds while `unfinished` holds for the latest answer. */
export const pollWhile =
  <T>(unfinished: (data: T) => boolean) =>
  (query: Query<T, Error, T, readonly unknown[]>) =>
    query.state.data !== undefined && unfinished(query.state.data) ? 3000 : false;
