import type { Metadata } from 'next';
import { NewQuestion } from '@/components/features/ask/NewQuestion';

export const metadata: Metadata = { title: 'Ask' };

export default function Page() {
  return <NewQuestion />;
}
