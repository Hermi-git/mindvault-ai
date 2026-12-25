import type { Metadata } from 'next';
import { Suspense } from 'react';
import { AcceptInvitation } from '@/components/features/auth/AcceptInvitation';

export const metadata: Metadata = {
  title: 'Accept an invitation',
  // The address holds the invitation token.
  referrer: 'no-referrer',
};

export default function AcceptInvitationPage() {
  return (
    <Suspense>
      <AcceptInvitation />
    </Suspense>
  );
}
