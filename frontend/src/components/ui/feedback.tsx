import { Face } from '@/components/shared/Marks';
import { Button } from './button';

export function ErrorNotice({
  message,
  onRetry,
  children,
}: {
  message: string;
  onRetry?: () => void;
  /** Another way out, next to trying again. */
  children?: React.ReactNode;
}) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-destructive/40 bg-card px-4 py-3 text-[15px] text-destructive"
    >
      <span className="min-w-0 break-words">{message}</span>
      <span className="flex flex-wrap gap-2 empty:hidden">
        {children}
        {onRetry && (
          <Button variant="outline" onClick={onRetry}>
            Try again
          </Button>
        )}
      </span>
    </div>
  );
}

export function Loading({ label }: { label: string }) {
  return (
    <div role="status" className="flex flex-col gap-3 py-8 text-muted-foreground">
      <p>{label}</p>
      <div aria-hidden className="h-1 w-40 overflow-hidden rounded-full bg-black/10">
        <div className="working h-full w-1/3 rounded-full bg-marigold" />
      </div>
    </div>
  );
}

export function EmptyState({
  title,
  face = 1,
  children,
}: {
  title: string;
  face?: number;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-start gap-3 rounded-xl border bg-card p-6">
      <Face variant={face} className="size-12" />
      <h2 className="text-xl">{title}</h2>
      {children}
    </div>
  );
}

export function PageHeader({
  title,
  intro,
  action,
}: {
  title: string;
  intro?: string;
  action?: React.ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div className="flex min-w-0 flex-col gap-2">
        <h1 className="text-[2rem] leading-tight break-words sm:text-[2.5rem]">{title}</h1>
        {intro && <p className="max-w-prose text-muted-foreground">{intro}</p>}
      </div>
      {action}
    </header>
  );
}
