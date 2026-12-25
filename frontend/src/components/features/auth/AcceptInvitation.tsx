'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { Button } from '@/components/ui/button';
import { ErrorNotice, Loading } from '@/components/ui/feedback';
import { Field, PasswordField } from '@/components/ui/field';
import { useAuth, useSession } from '@/hooks/useAuth';
import { joinSchema, type JoinInput } from '@/lib/validation/register-schema';
import { authApi, errorMessage, invitationApi, type InvitationPreview } from '@/services/api';

export function AcceptInvitation() {
  const token = useSearchParams().get('token') ?? '';
  const invitation = useQuery({
    queryKey: ['invitation', token],
    queryFn: () => invitationApi.preview(token),
    enabled: !!token,
    retry: false,
  });

  if (token && invitation.isPending) return <Loading label="Opening your invitation…" />;
  if (!invitation.data) {
    return (
      <>
        <h1 className="text-4xl">This invitation can’t be used</h1>
        <p className="text-muted-foreground">
          {invitation.error ? `${errorMessage(invitation.error)}. ` : ''}
          Ask the person who invited you to send a new one.
        </p>
      </>
    );
  }

  const { organization_name, email, role, has_account } = invitation.data;
  return (
    <>
      <div className="flex flex-col gap-3">
        <h1 className="text-4xl">Join {organization_name}</h1>
        <p className="break-words text-muted-foreground">
          You are invited as {role === 'member' ? 'a member' : `an ${role}`}, using{' '}
          <span className="text-foreground">{email}</span>.
        </p>
      </div>
      {has_account ? (
        <JoinWithAccount token={token} invitation={invitation.data} />
      ) : (
        <JoinAsNewPerson token={token} email={email} />
      )}
    </>
  );
}

function JoinAsNewPerson({ token, email }: { token: string; email: string }) {
  const { enter } = useSession();
  const form = useForm<JoinInput>({ resolver: zodResolver(joinSchema) });
  const { errors } = form.formState;
  const join = useMutation({
    mutationFn: async (input: JoinInput) => {
      await invitationApi.register({ ...input, invitation_token: token });
      const result = await authApi.login({ email, password: input.password });
      if ('access_token' in result) await enter(result);
    },
  });

  return (
    <form
      noValidate
      className="flex flex-col gap-5"
      onSubmit={form.handleSubmit((input) => join.mutate(input))}
    >
      <Field
        label="Your name"
        autoComplete="name"
        error={errors.full_name?.message}
        {...form.register('full_name')}
      />
      <PasswordField
        label="Choose a password"
        autoComplete="new-password"
        hint="At least 8 characters, with a capital letter, a number and a symbol"
        error={errors.password?.message}
        {...form.register('password')}
      />
      {join.isError && <ErrorNotice message={errorMessage(join.error)} />}
      <Button type="submit" size="lg" disabled={join.isPending}>
        {join.isPending ? 'Joining…' : 'Join'}
      </Button>
    </form>
  );
}

function JoinWithAccount({
  token,
  invitation,
}: {
  token: string;
  invitation: InvitationPreview;
}) {
  const { user, status } = useAuth();
  const { enter, leave } = useSession();
  const accept = useMutation({
    mutationFn: async () => {
      await invitationApi.accept(token);
      const { items } = await authApi.organizations();
      const joined = items.find((org) => org.name === invitation.organization_name);
      if (joined) await enter(await authApi.switchOrg(joined.id));
    },
  });

  if (status === 'loading') return <Loading label="Checking your account…" />;
  if (!user) {
    const here = `/invitations/accept?token=${encodeURIComponent(token)}`;
    return (
      <Button asChild size="lg">
        <Link href={`/login?next=${encodeURIComponent(here)}`}>Sign in to accept</Link>
      </Button>
    );
  }
  if (user.email.toLowerCase() !== invitation.email.toLowerCase()) {
    return (
      <>
        <p className="break-words">
          You are signed in as {user.email}. Sign out, then open the invitation again.
        </p>
        <Button size="lg" variant="outline" onClick={() => void leave()}>
          Sign out
        </Button>
      </>
    );
  }
  return (
    <>
      {accept.isError && <ErrorNotice message={errorMessage(accept.error)} />}
      <Button size="lg" disabled={accept.isPending} onClick={() => accept.mutate()}>
        {accept.isPending ? 'Joining…' : 'Accept and open'}
      </Button>
    </>
  );
}
