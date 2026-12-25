import Link from 'next/link';

export function Logo({ href = '/' }: { href?: string }) {
  return (
    <Link
      href={href}
      className="flex items-center gap-2 text-[17px] font-bold tracking-[-0.02em]"
    >
      <svg viewBox="0 0 24 24" aria-hidden className="size-6">
        <rect width="24" height="24" rx="6" fill="#02093a" />
        <rect x="5" y="6" width="14" height="2.4" rx="1.2" fill="#fff" opacity=".55" />
        <rect x="5" y="10.8" width="11" height="2.8" rx="1.2" fill="#ffb110" />
        <rect x="5" y="16" width="8" height="2.4" rx="1.2" fill="#fff" opacity=".55" />
      </svg>
      MindVault
    </Link>
  );
}
