import type { Metadata } from 'next';
import { Conversation } from '@/components/features/ask/Conversation';

export const metadata: Metadata = { title: 'Ask' };

export default function Page() {
  return <Conversation />;
}
