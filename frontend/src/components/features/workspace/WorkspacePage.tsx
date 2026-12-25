'use client';

import { useMutation, useQuery } from '@tanstack/react-query';
import { ModelKeys } from '@/components/features/models/ModelKeys';
import { ActivityChart } from '@/components/shared/ActivityChart';
import { Face, faceFor } from '@/components/shared/Marks';
import { Button } from '@/components/ui/button';
import { ErrorNotice, Loading, PageHeader } from '@/components/ui/feedback';
import { useAuth, useSession } from '@/hooks/useAuth';
import { authApi, errorMessage, usageApi, type Profile } from '@/services/api';
import { TwoStepSetup } from './TwoStepSetup';

export function WorkspacePage() {
  const { user } = useAuth();
  const { leave } = useSession();
  const signOut = useMutation({ mutationFn: leave });
  if (!user) return null;

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-8 px-5 py-10 lg:px-8">
      <PageHeader title={user.org_name} intro="Usage, organisations and your account." />
      <section aria-label="Activity" className="rounded-xl border bg-card p-6">
        <ActivityChart />
      </section>
      <div className="grid gap-4 lg:grid-cols-2">
        <Usage />
        <Organisations user={user} />
        <Section title="AI models and keys">
          <ModelKeys />
        </Section>
        <Section title="Two-step sign-in">
          <TwoStepSetup enabled={user.mfa_enabled} />
        </Section>
        <Section title="Your account">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <Face variant={faceFor(user.user_id)} className="size-12" />
            <div className="min-w-40 flex-1 break-words">
              <p className="font-medium">{user.full_name}</p>
              <p className="text-muted-foreground">{user.email}</p>
            </div>
            <Button
              variant="outline"
              disabled={signOut.isPending}
              onClick={() => signOut.mutate()}
            >
              Sign out
            </Button>
          </div>
        </Section>
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-4 rounded-xl border bg-card p-6">
      <h2 className="text-[22px]">{title}</h2>
      {children}
    </section>
  );
}

function Usage() {
  const usage = useQuery({
    queryKey: ['usage', 'month'],
    queryFn: usageApi.month,
    staleTime: 0,
  });
  return (
    <Section title="This month">
      {usage.isPending && <Loading label="Counting…" />}
      {usage.isError && (
        <ErrorNotice message={errorMessage(usage.error)} onRetry={() => void usage.refetch()} />
      )}
      {usage.data && (
        <dl className="grid gap-x-8 gap-y-5 sm:grid-cols-3 lg:grid-cols-1 xl:grid-cols-3">
          <Figure label="Documents added" value={usage.data.total_documents} />
          <Figure label="Uploads and questions" value={usage.data.total_events} />
          <Figure label="Tokens used" value={usage.data.total_tokens} />
        </dl>
      )}
    </Section>
  );
}

function Figure({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex flex-col-reverse justify-end">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="text-[26px] leading-tight font-bold tracking-[-0.025em]">
        {value.toLocaleString()}
      </dd>
    </div>
  );
}

function Organisations({ user }: { user: Profile }) {
  const { enter } = useSession();
  const organisations = useQuery({
    queryKey: ['organisations'],
    queryFn: authApi.organizations,
    staleTime: 0,
  });
  const change = useMutation({
    mutationFn: async (orgId: string) => enter(await authApi.switchOrg(orgId)),
  });

  return (
    <Section title="Your organisations">
      {organisations.isPending && <Loading label="Loading organisations…" />}
      {organisations.isError && (
        <ErrorNotice
          message={errorMessage(organisations.error)}
          onRetry={() => void organisations.refetch()}
        />
      )}
      {change.isError && <ErrorNotice message={errorMessage(change.error)} />}
      <ul className="flex flex-col gap-4">
        {organisations.data?.items.map((org) => (
          <li key={org.id} className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0 break-words">
              <p className="font-medium">{org.name}</p>
              <p className="text-sm text-muted-foreground">
                {org.slug} · {org.role.toLowerCase()}
              </p>
            </div>
            {org.id === user.org_id ? (
              <span className="rounded-full bg-secondary px-2.5 py-0.5 text-xs font-medium text-secondary-foreground">
                Open now
              </span>
            ) : (
              <Button
                variant="outline"
                disabled={change.isPending}
                onClick={() => change.mutate(org.id)}
              >
                Switch to this
              </Button>
            )}
          </li>
        ))}
      </ul>
    </Section>
  );
}
