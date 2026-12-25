import Link from 'next/link';
import { LiveDemo } from '@/components/features/landing/LiveDemo';
import { FileMark } from '@/components/shared/FileMark';
import { Logo } from '@/components/shared/Logo';
import { Arrow, Face, Flower, Sparkle, Squiggle } from '@/components/shared/Marks';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

const salesEmail = process.env.NEXT_PUBLIC_SALES_EMAIL;

const PLANS = [
  {
    name: 'Free',
    price: '$0',
    text: 'For trying it on your own files.',
    points: ['5 documents', '100 searches a month', 'PDF and text files'],
    action: { label: 'Start free', href: '/register' },
  },
  {
    name: 'Pro',
    price: '$29',
    unit: 'a month',
    text: 'For a team that shares one library.',
    points: [
      'Unlimited documents and searches',
      'Up to 5 people',
      'PDF, Word, Markdown and text',
      'Usage figures',
    ],
    action: { label: 'Choose Pro', href: '/register' },
    main: true,
  },
  {
    name: 'Enterprise',
    price: 'Let’s talk',
    text: 'For larger organisations with their own terms.',
    points: ['Everything in Pro', 'Unlimited people', 'Self-hosting'],
    action: salesEmail ? { label: 'Contact us', href: `mailto:${salesEmail}` } : null,
  },
];

const heading = 'text-4xl leading-[1.06] tracking-[-0.035em] sm:text-[3.375rem]';
const wide = 'mx-auto w-full max-w-6xl px-5';

export default function Home() {
  return (
    <>
      <header className="sticky top-0 z-30 border-b bg-background">
        <div className={cn(wide, 'flex h-16 items-center gap-1')}>
          <div className="mr-auto">
            <Logo />
          </div>
          <nav aria-label="Site" className="flex items-center gap-1 text-[15px] font-medium">
            <NavLink href="#features" className="hidden sm:block">
              Features
            </NavLink>
            <NavLink href="#pricing" className="hidden sm:block">
              Pricing
            </NavLink>
            <NavLink href="/login">Sign in</NavLink>
          </nav>
          <Button asChild variant="secondary" className="ml-1">
            <Link href="/register">Start free</Link>
          </Button>
        </div>
      </header>

      <main className="flex flex-col gap-20 pb-20 sm:gap-28 sm:pb-28">
        <Hero />
        <Features />
        <Honesty />
        <Pricing />
      </main>

      <footer className={cn(wide, 'pb-8')}>
        <div className="relative flex flex-wrap items-center justify-between gap-6 overflow-hidden rounded-xl bg-midnight p-8 text-white sm:p-12">
          <p className="max-w-xl text-3xl leading-tight font-bold tracking-[-0.03em] sm:text-[40px]">
            Upload one file and ask it something.
          </p>
          <Button asChild size="lg">
            <Link href="/register">Create a workspace</Link>
          </Button>
        </div>
        <p className="mt-6 text-sm text-muted-foreground">MindVault</p>
      </footer>
    </>
  );
}

function NavLink({
  href,
  className,
  children,
}: {
  href: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      className={cn(
        'rounded-lg px-3 py-2.5 text-black/60 transition-colors duration-200 hover:text-foreground',
        className,
      )}
    >
      {children}
    </Link>
  );
}

function Hero() {
  return (
    <section
      className={cn(wide, 'flex flex-col items-center gap-7 pt-12 text-center sm:pt-16')}
    >
      <div className="relative flex gap-1.5 sm:gap-3">
        {[0, 1, 2, 3, 4, 5, 6].map((variant) => (
          <Face
            key={variant}
            variant={variant}
            className={cn('size-9 sm:size-13', variant % 2 && 'translate-y-2')}
          />
        ))}
        <Sparkle className="absolute -top-5 -right-4 size-6 sm:-right-7 sm:size-7 text-marigold" />
        <Squiggle className="absolute top-6 -left-24 hidden text-coral sm:block" />
      </div>
      <h1 className="max-w-4xl text-5xl leading-[1.08] font-bold tracking-[-0.045em] sm:text-7xl lg:text-[5.25rem]">
        Answers that{' '}
        <span className="inline-block -rotate-1 rounded-full bg-marigold px-[0.32em] pb-[0.06em]">
          show
        </span>{' '}
        you the page
      </h1>
      <p className="max-w-xl font-serif text-xl leading-[1.5] text-muted-foreground">
        Upload your team’s handbooks, policies and runbooks, then ask in plain words. MindVault
        answers from those files only, and opens the passage behind every sentence.
      </p>
      <div className="flex flex-wrap justify-center gap-2">
        <Button asChild size="lg">
          <Link href="/register">Create a workspace</Link>
        </Button>
        <Button asChild size="lg" variant="secondary">
          <Link href="#features">See what it does</Link>
        </Button>
      </div>
      <div className="relative mt-4 w-full">
        <Arrow className="absolute -top-14 right-6 hidden text-coral lg:block" />
        <LiveDemo />
      </div>
    </section>
  );
}

function Feature({
  title,
  text,
  look,
  children,
}: {
  title: string;
  text: string;
  look: string;
  children?: React.ReactNode;
}) {
  return (
    <div className={cn('flex flex-col gap-6 overflow-hidden rounded-xl p-6 sm:p-8', look)}>
      <div className="flex flex-col gap-2">
        <h3 className="text-[26px] leading-tight">{title}</h3>
        <p className="max-w-md text-[17px] leading-relaxed">{text}</p>
      </div>
      {children && <div className="mt-auto">{children}</div>}
    </div>
  );
}

const chip = 'rounded-full px-3 py-1 text-sm text-black';
const paper = 'rounded-lg bg-white p-4 text-black';

function Features() {
  return (
    <section id="features" className={cn(wide, 'flex scroll-mt-24 flex-col gap-10')}>
      <h2 className={cn(heading, 'max-w-3xl')}>What your team can do with it</h2>
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-6">
        <Feature
          look="bg-marigold lg:col-span-4"
          title="A map of what your documents share"
          text="See which files talk about the same things, pick two, and have MindVault compare them: where they agree and where they don’t."
        >
          <svg viewBox="0 0 520 170" aria-hidden className={cn(paper, 'w-full p-2')}>
            <g stroke="#02093a" strokeLinecap="round" opacity=".35">
              <path d="M110 60 240 100" strokeWidth="6" />
              <path d="M240 100 390 55" strokeWidth="3" />
              <path d="M240 100 330 140" strokeWidth="2" />
              <path d="M390 55 330 140" strokeWidth="4" />
            </g>
            <circle cx="110" cy="60" r="24" fill="#f64932" />
            <circle cx="240" cy="100" r="30" fill="#097fe8" />
            <circle cx="390" cy="55" r="22" fill="#e89d01" />
            <circle cx="330" cy="140" r="15" fill="#f64932" />
          </svg>
        </Feature>
        <Feature
          look="bg-midnight text-white lg:col-span-2"
          title="Aim a question"
          text="Type @ to answer from chosen files only, and pick how: brief, detailed, or as steps."
        >
          <div className="flex flex-wrap gap-2" aria-hidden>
            <span className={cn(chip, 'bg-peach')}>Remote work policy.pdf</span>
            <span className={cn(chip, 'bg-marigold')}>As steps</span>
          </div>
        </Feature>
        <Feature
          look="border bg-card lg:col-span-2"
          title="A notebook of good answers"
          text="Save an answer once and find it again, with its sources, ready to copy or download."
        >
          <Flower className="size-14 text-coral" />
        </Feature>
        <Feature
          look="bg-sky lg:col-span-2"
          title="Reads what you have"
          text="PDF, Word, Markdown and plain text, up to 25 MB each, in the background while you work."
        >
          <div className="flex gap-2" aria-hidden>
            {['pdf', 'docx', 'markdown', 'text'].map((type) => (
              <FileMark key={type} type={type} className="size-12 border-2 border-white" />
            ))}
          </div>
        </Feature>
        <Feature
          look="bg-coral lg:col-span-2"
          title="Closed to everyone else"
          text="Searches stay inside your organisation. Roles decide who invites, suspends and deletes, and sign-in can ask for a second step."
        >
          <div className="flex -space-x-2.5" aria-hidden>
            {[4, 2, 6].map((variant) => (
              <Face key={variant} variant={variant} className="size-12" />
            ))}
          </div>
        </Feature>
      </div>
    </section>
  );
}

function Honesty() {
  return (
    <section className={cn(wide, 'grid items-center gap-10 lg:grid-cols-2')}>
      <div className="flex flex-col gap-5">
        <h2 className={heading}>If your files don’t say, MindVault says so</h2>
        <p className="max-w-lg font-serif text-xl leading-[1.5] text-muted-foreground">
          It is told to use nothing but the passages it found. When they don’t hold the answer,
          you get a plain no. When two files disagree, you see both.
        </p>
      </div>
      <dl className="flex flex-col divide-y rounded-xl border bg-card">
        <div className="flex flex-col gap-2 p-6">
          <dt className="text-muted-foreground">What is our dental cover?</dt>
          <dd className="text-lg">I don’t have that information in my knowledge base.</dd>
        </div>
        <div className="flex flex-col gap-2 p-6">
          <dt className="text-muted-foreground">How many days can I work abroad?</dt>
          <dd className="text-lg leading-relaxed">
            The policy says <mark className="whitespace-nowrap">30 days</mark>. The onboarding
            guide says <mark className="whitespace-nowrap">20 days</mark>.
          </dd>
        </div>
      </dl>
    </section>
  );
}

function Pricing() {
  return (
    <section id="pricing" className={cn(wide, 'flex scroll-mt-24 flex-col gap-10')}>
      <h2 className={heading}>Pricing</h2>
      <div className="grid gap-4 md:grid-cols-3">
        {PLANS.map((plan) => (
          <div
            key={plan.name}
            className={cn(
              'flex flex-col gap-4 rounded-xl p-6',
              plan.main ? 'bg-peach' : 'border bg-card',
            )}
          >
            <h3 className="text-[22px]">{plan.name}</h3>
            <p className="text-[40px] leading-none font-bold tracking-[-0.035em]">
              {plan.price}
              {plan.unit && (
                <span className="text-base font-normal tracking-normal"> {plan.unit}</span>
              )}
            </p>
            <p>{plan.text}</p>
            <ul className="mb-2 flex list-disc flex-col gap-1.5 pl-5">
              {plan.points.map((point) => (
                <li key={point}>{point}</li>
              ))}
            </ul>
            {plan.action && (
              <Button asChild className="mt-auto" variant={plan.main ? 'default' : 'secondary'}>
                <Link href={plan.action.href}>{plan.action.label}</Link>
              </Button>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
