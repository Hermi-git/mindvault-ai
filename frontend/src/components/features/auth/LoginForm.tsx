'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Button } from '@/components/ui/button';
import { ErrorNotice } from '@/components/ui/feedback';
import { Field, PasswordField } from '@/components/ui/field';
import { safeNext, useAuth, useSession } from '@/hooks/useAuth';
import { loginSchema, type LoginInput } from '@/lib/validation/login-schema';
import { authApi, errorMessage, type MfaChallenge } from '@/services/api';

export function LoginForm() {
  const router = useRouter();
  const next = safeNext(useSearchParams().get('next'));
  const { status } = useAuth();
  const { enter } = useSession();
  const [challenge, setChallenge] = useState<MfaChallenge | null>(null);
  const form = useForm<LoginInput>({ resolver: zodResolver(loginSchema) });
  const { errors } = form.formState;

  const login = useMutation({
    mutationFn: async ({ org_slug, ...credentials }: LoginInput) => {
      const result = await authApi.login({
        ...credentials,
        ...(org_slug?.trim() ? { org_slug: org_slug.trim() } : {}),
      });
      if ('mfa_attempt_token' in result) setChallenge(result);
      else await enter(result, next);
    },
  });

  useEffect(() => {
    if (status === 'signed-in') router.replace(next);
  }, [status, next, router]);

  if (challenge) {
    return (
      <CodeForm
        challenge={challenge}
        next={next}
        onBack={() => {
          setChallenge(null);
          form.resetField('password');
        }}
      />
    );
  }

  return (
    <>
      <h1 className="text-4xl">Sign in</h1>
      <form
        noValidate
        className="flex flex-col gap-5"
        onSubmit={form.handleSubmit((input) => login.mutate(input))}
      >
        <Field
          label="Email"
          type="email"
          autoComplete="username"
          error={errors.email?.message}
          {...form.register('email')}
        />
        <PasswordField
          label="Password"
          autoComplete="current-password"
          error={errors.password?.message}
          {...form.register('password')}
        />
        <details>
          <summary className="min-h-8 text-[15px] underline underline-offset-4">
            Sign in to a particular organisation
          </summary>
          <Field
            className="mt-3"
            label="Organisation address"
            hint="For example harbour-pine"
            autoCapitalize="none"
            {...form.register('org_slug')}
          />
        </details>
        {login.isError && <ErrorNotice message={errorMessage(login.error)} />}
        <Button type="submit" size="lg" disabled={login.isPending}>
          {login.isPending ? 'Signing in…' : 'Sign in'}
        </Button>
      </form>
      <p>
        New here?{' '}
        <Link href="/register" className="underline underline-offset-4">
          Create a workspace
        </Link>
      </p>
    </>
  );
}

function CodeForm({
  challenge,
  next,
  onBack,
}: {
  challenge: MfaChallenge;
  next: string;
  onBack: () => void;
}) {
  const { enter } = useSession();
  const [code, setCode] = useState('');
  const verify = useMutation({
    mutationFn: async () => {
      const tokens = await authApi.verifyMfa({
        mfa_attempt_token: challenge.mfa_attempt_token,
        code,
      });
      await enter(tokens, next);
    },
  });

  return (
    <>
      <div className="flex flex-col gap-3">
        <h1 className="text-4xl">Enter your code</h1>
        <p className="text-muted-foreground">
          Open your authenticator app and type the 6-digit code for MindVault.
        </p>
      </div>
      <form
        className="flex flex-col gap-5"
        onSubmit={(event) => {
          event.preventDefault();
          verify.mutate();
        }}
      >
        <Field
          label="Code"
          autoFocus
          required
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9]{6}"
          title="The 6 digits shown in your app"
          maxLength={6}
          value={code}
          onChange={(event) => setCode(event.target.value.replace(/\D/g, ''))}
        />
        {verify.isError && <ErrorNotice message={errorMessage(verify.error)} />}
        <Button type="submit" size="lg" disabled={verify.isPending}>
          {verify.isPending ? 'Checking…' : 'Continue'}
        </Button>
        <Button type="button" variant="ghost" onClick={onBack}>
          Use another account
        </Button>
      </form>
    </>
  );
}
