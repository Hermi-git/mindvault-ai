import type { Metadata } from 'next';
import { NotebookPage } from '@/components/features/notebook/NotebookPage';

export const metadata: Metadata = { title: 'Notebook' };

export default function Page() {
  return <NotebookPage />;
}
