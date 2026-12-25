'use client';

import { AnimatePresence, motion, MotionConfig, useReducedMotion } from 'framer-motion';
import { Check } from 'lucide-react';
import { useEffect, useState } from 'react';
import { FileMark } from '@/components/shared/FileMark';
import { cn } from '@/lib/utils';

/** Made-up files, played in the browser. No request is sent. */
const EXAMPLES = [
  {
    question: 'Can I work from abroad for a month?',
    answer: 'Yes, for up to 30 working days a year, once your manager agrees in writing.',
    file: 'Remote work policy.pdf',
    type: 'pdf',
    place: 'Page 4, lines 14–17',
    before: 'Employees may ask to work temporarily from another country. ',
    mark: 'Such work is limited to thirty (30) working days in any calendar year and requires the written agreement of the employee’s manager.',
    after: ' Requests must reach the People team three weeks before the first day abroad.',
  },
  {
    question: 'Who do I call when the site goes down?',
    answer:
      'Page the on-call engineer first. If nobody replies in 10 minutes, call the duty manager.',
    file: 'Incident runbook.md',
    type: 'markdown',
    place: 'Lines 22–25',
    before: 'Open an incident channel and post what you see. ',
    mark: 'Page the on-call engineer. If the page is not acknowledged within ten minutes, telephone the duty manager.',
    after: ' Do not restart the database before someone from Platform has joined.',
  },
  {
    question: 'How long is parental leave?',
    answer: 'Sixteen weeks at full pay, for every parent, taken within the first year.',
    file: 'Benefits handbook.pdf',
    type: 'pdf',
    place: 'Page 11, lines 3–6',
    before: 'This section applies to birth and adoption alike. ',
    mark: 'Every parent is entitled to sixteen weeks of leave at full pay, to be taken within twelve months.',
    after: ' Leave may be split into two periods with the agreement of the team.',
  },
];
const STEP_MS = 45;
const PAUSE_WORDS = 90;

export function LiveDemo() {
  const still = useReducedMotion();
  const [chosen, setChosen] = useState(0);
  const [tick, setTick] = useState(0);
  const [playing, setPlaying] = useState(true);
  const example = EXAMPLES[chosen];
  const words = example.answer.split(' ');

  // Ticks: a short search, one per word, then a pause before the next example.
  const start = 14;
  const written = still ? words.length : Math.max(0, tick - start);
  const finished = written >= words.length;

  useEffect(() => {
    if (still || (finished && !playing)) return;
    const timer = setInterval(() => setTick((n) => n + 1), STEP_MS);
    return () => clearInterval(timer);
  }, [still, finished, playing]);

  if (!still && playing && tick > start + words.length + PAUSE_WORDS) {
    setChosen((chosen + 1) % EXAMPLES.length);
    setTick(0);
  }

  return (
    <MotionConfig reducedMotion="user">
      <figure className="w-full">
        <div className="overflow-hidden rounded-xl border bg-card text-left shadow-[0_4px_12px_rgba(0,0,0,0.1)]">
          <div className="grid md:grid-cols-[17rem_1fr]">
            <div
              role="group"
              aria-label="Example questions"
              className="flex flex-col gap-1 border-b bg-background p-3 md:border-r md:border-b-0"
            >
              <p className="px-2.5 pt-1 pb-2 text-xs font-medium text-muted-foreground">
                Try a question
              </p>
              {EXAMPLES.map(({ question }, index) => (
                <button
                  key={question}
                  type="button"
                  aria-pressed={chosen === index}
                  onClick={() => {
                    setChosen(index);
                    setTick(0);
                    setPlaying(false);
                  }}
                  className="min-h-11 rounded-lg px-2.5 py-2 text-left text-sm text-black/70 transition-colors duration-200 hover:bg-muted aria-pressed:bg-card aria-pressed:font-medium aria-pressed:text-foreground"
                >
                  {question}
                </button>
              ))}
            </div>

            <div className="flex min-h-[27rem] min-w-0 flex-col gap-5 p-6 sm:min-h-96 sm:p-8">
              <p className="text-[22px] leading-tight font-bold tracking-[-0.02em]">
                {example.question}
              </p>
              <p className="flex items-center gap-2 text-sm text-muted-foreground">
                {written ? (
                  <Check size={15} aria-hidden className="text-primary" />
                ) : (
                  <span
                    aria-hidden
                    className="size-2.5 animate-pulse rounded-full bg-marigold"
                  />
                )}
                {written ? 'Read 5 passages in 3 files' : 'Searching the documents'}
              </p>
              <p className={cn('answer text-lg leading-relaxed', !finished && 'writing')}>
                <span>
                  {words.slice(0, written).join(' ')}{' '}
                  {finished && (
                    <span className="inline-grid size-6 place-items-center rounded-full bg-marigold text-[13px] font-medium">
                      1
                    </span>
                  )}
                </span>
              </p>
              <AnimatePresence mode="wait">
                {finished && (
                  <motion.div
                    key={chosen}
                    initial={{ opacity: 0, y: 14 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ type: 'spring', bounce: 0.35 }}
                    className="mt-auto flex flex-col gap-3 rounded-xl border bg-background p-5"
                  >
                    <div className="flex items-center gap-3 text-sm">
                      <FileMark type={example.type} className="size-9" />
                      <span className="min-w-0">
                        <span className="block font-medium">{example.file}</span>
                        <span className="block text-muted-foreground">{example.place}</span>
                      </span>
                    </div>
                    <p className="font-serif text-[17px] leading-[1.6]">
                      {example.before}
                      <mark>{example.mark}</mark>
                      {example.after}
                    </p>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </div>
        <figcaption className="mt-3 text-center text-sm text-muted-foreground">
          An example with made-up documents.
        </figcaption>
      </figure>
    </MotionConfig>
  );
}
