import type { Metadata } from 'next';
import { WorkspacePage } from '@/components/features/workspace/WorkspacePage';

export const metadata: Metadata = { title: 'Workspace' };

export default function Page() {
  return <WorkspacePage />;
}
