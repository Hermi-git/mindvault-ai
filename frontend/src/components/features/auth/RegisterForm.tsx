'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import Link from 'next/link';
import { useForm } from 'react-hook-form';
import { Button } from '@/components/ui/button';
import { ErrorNotice } from '@/components/ui/feedback';
import { Field, PasswordField } from '@/components/ui/field';
import { useSession } from '@/hooks/useAuth';
import { registerSchema, type RegisterInput } from '@/lib/validation/register-schema';
import { authApi, errorMessage } from '@/services/api';

export function RegisterForm() {
  const { enter } = useSession();
  const form = useForm<RegisterInput>({ resolver: zodResolver(registerSchema) });
  const { errors } = form.formState;

  const create = useMutation({
    mutationFn: async (input: RegisterInput) => {
      await authApi.register(input);
      const result = await authApi.login({ email: input.email, password: input.password });
      // A new account has no second step yet.
      if ('access_token' in result) await enter(result, '/library');
    },
  });

  return (
    <>
      <div className="flex flex-col gap-3">
        <h1 className="text-4xl">Create a workspace</h1>
        <p className="text-muted-foreground">
          You will be its owner. Next, you’ll add your first document.
        </p>
      </div>
      <form
        noValidate
        className="flex flex-col gap-5"
        onSubmit={form.handleSubmit((input) => create.mutate(input))}
      >
        <Field
          label="Organisation name"
          autoComplete="organization"
          error={errors.organization_name?.message}
          {...form.register('organization_name')}
        />
        <Field
          label="Your name"
          autoComplete="name"
          error={errors.full_name?.message}
          {...form.register('full_name')}
        />
        <Field
          label="Work email"
          type="email"
          autoComplete="username"
          error={errors.email?.message}
          {...form.register('email')}
        />
        <PasswordField
          label="Password"
          autoComplete="new-password"
          hint="At least 8 characters, with a capital letter, a number and a symbol"
          error={errors.password?.message}
          {...form.register('password')}
        />
        {create.isError && <ErrorNotice message={errorMessage(create.error)} />}
        <Button type="submit" size="lg" disabled={create.isPending}>
          {create.isPending ? 'Creating…' : 'Create workspace'}
        </Button>
      </form>
      <p>
        Already have an account?{' '}
        <Link href="/login" className="underline underline-offset-4">
          Sign in
        </Link>
      </p>
    </>
  );
}
