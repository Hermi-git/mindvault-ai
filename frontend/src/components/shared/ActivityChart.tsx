'use client';

import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { ErrorNotice, Loading } from '@/components/ui/feedback';
import { cn } from '@/lib/utils';
import { errorMessage, usageApi, type ActivityDay } from '@/services/api';

const MEASURES = {
  questions: { label: 'Questions', one: 'question', many: 'questions' },
  uploads: { label: 'Uploads', one: 'upload', many: 'uploads' },
  tokens: { label: 'Tokens', one: 'token', many: 'tokens' },
};
type Measure = keyof typeof MEASURES;
const DAYS = 28;

const dayName = (date: string) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString('en', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });

/** What the organisation did each day. One measure at a time, on one scale. */
export function ActivityChart() {
  const [measure, setMeasure] = useState<Measure>('questions');
  const activity = useQuery({
    queryKey: ['usage', 'activity', DAYS],
    queryFn: () => usageApi.activity(DAYS),
    staleTime: 0,
  });
  const days = activity.data?.items ?? [];
  const total = days.reduce((sum, day) => sum + day[measure], 0);
  const { one, many } = MEASURES[measure];

  return (
    <div className="flex h-full flex-col gap-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[40px] leading-none font-bold tracking-[-0.03em]">
            {total.toLocaleString('en')}
          </p>
          <p className="mt-1.5 text-sm text-muted-foreground">
            {total === 1 ? one : many} in the last {DAYS} days
          </p>
        </div>
        <div role="group" aria-label="Show" className="flex rounded-lg bg-black/[0.045] p-0.5">
          {(Object.keys(MEASURES) as Measure[]).map((key) => (
            <button
              key={key}
              type="button"
              aria-pressed={measure === key}
              onClick={() => setMeasure(key)}
              className="h-7 rounded-md px-2.5 text-sm text-muted-foreground transition-colors duration-200 aria-pressed:bg-card aria-pressed:text-foreground pointer-coarse:h-10"
            >
              {MEASURES[key].label}
            </button>
          ))}
        </div>
      </div>
      {activity.isPending && <Loading label="Counting…" />}
      {activity.isError && (
        <ErrorNotice
          message={errorMessage(activity.error)}
          onRetry={() => void activity.refetch()}
        />
      )}
      {days.length > 0 && <Bars days={days} measure={measure} />}
    </div>
  );
}

function Bars({ days, measure }: { days: ActivityDay[]; measure: Measure }) {
  const [active, setActive] = useState<number | null>(null);
  const top = niceTop(Math.max(...days.map((day) => day[measure])));
  const { label, one, many } = MEASURES[measure];
  const shown = active === null ? null : days[active];

  return (
    <div className="mt-auto">
      <div className="relative h-40 pl-8" onPointerLeave={() => setActive(null)}>
        {[1, 0.5, 0].map((share) => (
          <div
            key={share}
            aria-hidden
            className={cn(
              'absolute right-0 left-8 border-t',
              share === 0 ? 'border-black/25' : 'border-black/[0.07]',
            )}
            style={{ bottom: `${share * 100}%` }}
          >
            <span className="absolute right-full -translate-y-1/2 pr-2 text-xs text-muted-foreground tabular-nums">
              {short(top * share)}
            </span>
          </div>
        ))}
        <div aria-hidden className="relative flex h-full items-end gap-0.5">
          {days.map((day, index) => (
            <div
              key={day.date}
              onPointerEnter={() => setActive(index)}
              onPointerDown={() => setActive(index)}
              className="flex h-full flex-1 items-end justify-center"
            >
              <div
                className={cn(
                  'w-full max-w-6 rounded-t bg-signal transition-[height,opacity] duration-200',
                  active !== null && active !== index && 'opacity-40',
                )}
                style={{
                  height: `${(day[measure] / top) * 100}%`,
                  minHeight: day[measure] ? 3 : 0,
                }}
              />
            </div>
          ))}
        </div>
        {shown && active !== null && (
          <p
            aria-hidden
            className="pointer-events-none absolute -top-2 z-10 rounded-lg bg-midnight px-2.5 py-1.5 text-xs whitespace-nowrap text-white"
            style={{
              left: `calc(2rem + (100% - 2rem) * ${(active + 0.5) / days.length})`,
              transform: `translateX(-${Math.round((active / (days.length - 1)) * 100)}%)`,
            }}
          >
            <span className="font-medium">
              {shown[measure].toLocaleString('en')} {shown[measure] === 1 ? one : many}
            </span>{' '}
            {dayName(shown.date)}
          </p>
        )}
      </div>
      <div aria-hidden className="flex justify-between pt-2 pl-8 text-xs text-muted-foreground">
        <span>{dayName(days[0].date)}</span>
        <span>{dayName(days[Math.floor(days.length / 2)].date)}</span>
        <span>Today</span>
      </div>
      <table className="sr-only">
        <caption>{label} per day</caption>
        <thead>
          <tr>
            <th scope="col">Day</th>
            <th scope="col">{label}</th>
          </tr>
        </thead>
        <tbody>
          {days.map((day) => (
            <tr key={day.date}>
              <th scope="row">{dayName(day.date)}</th>
              <td>{day[measure]}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** The next even 1, 2 or 5 above the largest value, so the middle line is whole. */
function niceTop(largest: number): number {
  if (largest <= 2) return 2;
  const size = 10 ** Math.floor(Math.log10(largest));
  return [1, 2, 4, 6, 8, 10].map((n) => n * size).find((n) => n >= largest) ?? largest;
}

const short = (value: number) =>
  value.toLocaleString('en', { notation: 'compact', maximumFractionDigits: 1 });
