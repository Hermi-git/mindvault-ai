import type { Metadata } from 'next';
import { LibraryPage } from '@/components/features/library/LibraryPage';

export const metadata: Metadata = { title: 'Library' };

export default function Page() {
  return <LibraryPage />;
}
