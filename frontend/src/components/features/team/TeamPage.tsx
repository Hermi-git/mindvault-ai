'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Face, faceFor } from '@/components/shared/Marks';
import { Button } from '@/components/ui/button';
import { ConfirmButton } from '@/components/ui/confirm';
import { EmptyState, ErrorNotice, Loading, PageHeader } from '@/components/ui/feedback';
import { Field, inputClass } from '@/components/ui/field';
import { Pager } from '@/components/ui/pager';
import { useAuth } from '@/hooks/useAuth';
import { canManage } from '@/lib/documents';
import { cn } from '@/lib/utils';
import { errorMessage, memberApi, type Member, type Profile } from '@/services/api';

const ROLES = [
  { value: 'MEMBER', label: 'Member' },
  { value: 'ADMIN', label: 'Admin' },
  { value: 'OWNER', label: 'Owner' },
];

const rolesFor = (user: Profile) =>
  ROLES.filter(({ value }) => value !== 'OWNER' || user.role === 'owner');

export function TeamPage() {
  const { user } = useAuth();
  if (!user) return null;
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-8 px-5 py-10 lg:px-8">
      <PageHeader title="Team" intro={`People who can ask questions in ${user.org_name}.`} />
      {canManage(user.role) ? (
        <>
          <Invite user={user} />
          <Members user={user} />
        </>
      ) : (
        <EmptyState title="Only owners and admins see the team" face={6}>
          <p className="text-muted-foreground">Ask one of them to invite or remove someone.</p>
        </EmptyState>
      )}
    </div>
  );
}

function Invite({ user }: { user: Profile }) {
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('MEMBER');
  const [copied, setCopied] = useState(false);
  const invite = useMutation({
    mutationFn: () => memberApi.invite(user.org_id, { email: email.trim(), role }),
    onSuccess: () => setCopied(false),
  });

  return (
    <section className="flex flex-col gap-4 rounded-xl border bg-card p-6">
      <h2 className="text-[22px]">Invite someone</h2>
      <form
        className="flex flex-wrap items-end gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          invite.mutate();
        }}
      >
        <Field
          className="flex-1 basis-60"
          label="Email"
          type="email"
          required
          value={email}
          onChange={(event) => {
            setEmail(event.target.value);
            invite.reset();
          }}
        />
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          Role
          <select
            value={role}
            onChange={(event) => setRole(event.target.value)}
            className={cn(inputClass, 'font-normal')}
          >
            {rolesFor(user).map(({ value, label }) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <Button type="submit" size="lg" disabled={invite.isPending}>
          {invite.isPending ? 'Inviting…' : 'Send invitation'}
        </Button>
      </form>
      <p className="text-sm text-muted-foreground">
        Members ask, search and add documents. Admins also manage people and delete documents.
      </p>
      {invite.isError && <ErrorNotice message={errorMessage(invite.error)} />}
      {invite.data && (
        <div role="status" className="flex flex-col gap-2 border-t pt-4">
          <p className="break-words">
            {email} is invited. You can also send this link yourself. It works for that email
            address only.
          </p>
          <div className="flex flex-wrap gap-2">
            <input
              readOnly
              aria-label="Invitation link"
              value={invite.data.invite_url}
              onFocus={(event) => event.target.select()}
              className={cn(inputClass, 'flex-1 basis-60')}
            />
            <Button
              size="lg"
              variant="outline"
              onClick={() =>
                navigator.clipboard.writeText(invite.data.invite_url).then(
                  () => setCopied(true),
                  () => setCopied(false),
                )
              }
            >
              {copied ? 'Copied' : 'Copy link'}
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}

function Members({ user }: { user: Profile }) {
  const [page, setPage] = useState(1);
  const members = useQuery({
    queryKey: ['members', user.org_id, page],
    queryFn: () => memberApi.list(user.org_id, page),
    staleTime: 0,
  });

  return (
    <section className="flex flex-col gap-4">
      <h2 className="text-[22px]">People</h2>
      {members.isPending && <Loading label="Loading the team…" />}
      {members.isError && (
        <ErrorNotice
          message={errorMessage(members.error)}
          onRetry={() => void members.refetch()}
        />
      )}
      {members.data && (
        <>
          <ul className="divide-y rounded-xl border bg-card px-5">
            {members.data.items.map((member) => (
              <MemberRow key={member.user_id} member={member} user={user} />
            ))}
          </ul>
          <Pager page={page} pageSize={50} total={members.data.total} onChange={setPage} />
        </>
      )}
    </section>
  );
}

function MemberRow({ member, user }: { member: Member; user: Profile }) {
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['members'] });
  const change = useMutation({
    mutationFn: (body: { role?: string; status?: string }) =>
      memberApi.update(user.org_id, member.user_id, body),
    onSuccess: refresh,
  });

  const name = member.full_name || member.email || 'This person';
  const self = member.user_id === user.user_id;
  const suspended = member.status === 'SUSPENDED';
  // Admins leave owners alone, and nobody can lock themselves out.
  const editable = !self && (member.role !== 'OWNER' || user.role === 'owner');

  return (
    <li className="flex flex-col gap-3 py-4">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <Face variant={faceFor(member.user_id)} className="size-11" />
        <div className="min-w-0 flex-1 basis-48">
          <p className="font-medium break-words">
            {name}
            {self && ' (you)'}
          </p>
          <p className="text-sm break-words text-muted-foreground">{member.email}</p>
          {suspended && (
            <span className="mt-1 inline-block rounded-full bg-marigold px-2.5 py-0.5 text-xs font-medium">
              Suspended
            </span>
          )}
        </div>
        {editable ? (
          <div className="flex flex-wrap gap-2">
            <select
              aria-label={`Role of ${name}`}
              value={member.role}
              disabled={change.isPending}
              onChange={(event) => change.mutate({ role: event.target.value })}
              className="h-9 rounded-lg border border-black/15 bg-card px-2.5 text-sm pointer-coarse:h-11"
            >
              {member.role === 'VIEWER' && <option value="VIEWER">Viewer</option>}
              {rolesFor(user).map(({ value, label }) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
            {suspended ? (
              <Button
                variant="outline"
                disabled={change.isPending}
                onClick={() => change.mutate({ status: 'ACTIVE' })}
              >
                Restore
              </Button>
            ) : (
              <ConfirmButton
                variant="outline"
                title={`Suspend ${name}?`}
                text="They can’t sign in to this organisation until you restore them."
                confirm="Suspend"
                onConfirm={() => change.mutateAsync({ status: 'SUSPENDED' })}
              >
                Suspend
              </ConfirmButton>
            )}
            <ConfirmButton
              variant="ghost"
              className="text-destructive"
              title={`Remove ${name}?`}
              text="They leave this organisation. To come back, they need a new invitation."
              confirm="Remove"
              onConfirm={async () => {
                await memberApi.remove(user.org_id, member.user_id);
                await refresh();
              }}
            >
              Remove
            </ConfirmButton>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            {ROLES.find(({ value }) => value === member.role)?.label ?? 'Viewer'}
          </p>
        )}
      </div>
      {change.isError && <ErrorNotice message={errorMessage(change.error)} />}
    </li>
  );
}
