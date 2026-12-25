import { Logo } from '@/components/shared/Logo';
import { Face, Flower, Sparkle, Squiggle } from '@/components/shared/Marks';

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      <div className="mx-auto flex w-full max-w-md flex-col px-5 py-6">
        <Logo />
        <main className="flex flex-1 flex-col justify-center gap-7 py-10">{children}</main>
      </div>
      {/* Decoration with a sample of what is inside. */}
      <aside
        aria-hidden
        className="relative m-3 hidden flex-col justify-center gap-8 overflow-hidden rounded-xl bg-marigold p-12 lg:flex"
      >
        <Squiggle className="absolute top-14 right-14 w-28 text-coral" />
        <Flower className="absolute bottom-14 left-12 size-16 text-midnight" />
        <Sparkle className="absolute right-20 bottom-24 size-12 text-white" />
        <p className="max-w-md text-[40px] leading-[1.1] font-bold tracking-[-0.035em]">
          Every answer comes with the page it was read on.
        </p>
        <div className="flex max-w-md flex-col gap-3 rounded-xl bg-white p-6 shadow-[0_4px_12px_rgba(0,0,0,0.1)]">
          <p className="text-sm text-muted-foreground">Remote work policy.pdf, page 4</p>
          <p className="font-serif text-lg leading-[1.6]">
            Such work is limited to <mark>thirty working days in any calendar year</mark> and
            requires the written agreement of the employee’s manager.
          </p>
        </div>
        <div className="flex -space-x-2.5">
          {[0, 1, 2, 3].map((variant) => (
            <Face key={variant} variant={variant} className="size-12" />
          ))}
        </div>
      </aside>
    </div>
  );
}
