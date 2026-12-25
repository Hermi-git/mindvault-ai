'use client';

import { useId, useState, type ComponentProps } from 'react';
import { cn } from '@/lib/utils';

export const inputClass =
  'h-11 w-full min-w-0 rounded-lg border border-input bg-card px-3.5 text-base transition-colors duration-200 hover:border-black/45 placeholder:text-muted-foreground aria-invalid:border-destructive';

interface FieldProps extends ComponentProps<'input'> {
  label: string;
  hint?: string;
  error?: string;
}

/** A labelled input. Its hint or error is read out with it. */
export function Field({ label, hint, error, className, ...props }: FieldProps) {
  const id = useId();
  const note = error ?? hint;
  return (
    <div className={cn('flex min-w-0 flex-col gap-1.5', className)}>
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <input
        id={id}
        className={inputClass}
        aria-invalid={!!error}
        aria-describedby={note ? `${id}-note` : undefined}
        {...props}
      />
      {note && (
        <p
          id={`${id}-note`}
          className={cn('text-sm', error ? 'text-destructive' : 'text-muted-foreground')}
        >
          {note}
        </p>
      )}
    </div>
  );
}

export function PasswordField(props: FieldProps) {
  const [shown, setShown] = useState(false);
  return (
    <div className="flex flex-col gap-1">
      <Field {...props} type={shown ? 'text' : 'password'} />
      <button
        type="button"
        aria-pressed={shown}
        onClick={() => setShown(!shown)}
        className="min-h-8 self-start text-sm underline underline-offset-4"
      >
        {shown ? 'Hide password' : 'Show password'}
      </button>
    </div>
  );
}
