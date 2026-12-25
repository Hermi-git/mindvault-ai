import type { Metadata } from 'next';
import { HomePage } from '@/components/features/home/HomePage';

export const metadata: Metadata = { title: 'Home' };

export default function Page() {
  return <HomePage />;
}
