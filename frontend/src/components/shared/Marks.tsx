import { cn } from '@/lib/utils';

/* Decorative marks. They never carry information, so every one of
   them is hidden from screen readers. */

const RINGS = ['#097fe8', '#f64932', '#ffb110', '#62aef0'];

/** Hair, face and detail of each character, drawn on a 48 x 48 grid. */
const CHARACTERS: { skin: string; hair: React.ReactNode; extra?: React.ReactNode }[] = [
  {
    skin: '#f6d5b8',
    hair: <path d="M12 21c0-8 5-12 12-12s12 4 12 12c-3-5-8-7-12-7s-9 2-12 7Z" fill="#111" />,
  },
  {
    skin: '#b18164',
    hair: (
      <g fill="#02093a">
        <circle cx="15" cy="15" r="5" />
        <circle cx="24" cy="11" r="6" />
        <circle cx="33" cy="15" r="5" />
      </g>
    ),
  },
  {
    skin: '#f6d5b8',
    hair: (
      <path d="M11 35V21C11 13 16 9 24 9s13 4 13 12v14h-4V21l-9-5-9 5v14Z" fill="#f64932" />
    ),
  },
  {
    skin: '#ffe3cf',
    hair: <path d="M13 19c0-7 5-10 11-10s11 3 11 10H13Z" fill="#097fe8" />,
    extra: (
      <g fill="none" stroke="#111" strokeWidth="1.4">
        <circle cx="19.5" cy="24" r="3.4" />
        <circle cx="28.5" cy="24" r="3.4" />
        <path d="M22.9 24h2.2" />
      </g>
    ),
  },
  {
    skin: '#8d5a3c',
    hair: <path d="M12 20 24 8l12 12c-4-2-8-3-12-3s-8 1-12 3Z" fill="#ffb110" />,
  },
  {
    skin: '#f6d5b8',
    hair: (
      <path
        d="M13 20c1-8 6-11 11-11 6 0 11 4 11 11-5 0-9-2-12-6-2 4-5 6-10 6Z"
        fill="#b18164"
      />
    ),
    extra: <path d="M19 32c3 5 7 5 10 0-3 1.4-7 1.4-10 0Z" fill="#b18164" />,
  },
  {
    skin: '#b18164',
    hair: (
      <g fill="#111">
        <circle cx="24" cy="8" r="4" />
        <path d="M13 20c0-7 5-10 11-10s11 3 11 10c-7-3-15-3-22 0Z" />
      </g>
    ),
  },
];

interface MarkProps {
  className?: string;
}

/** A round character in a coloured ring. */
export function Face({ variant, className }: MarkProps & { variant: number }) {
  const { skin, hair, extra } = CHARACTERS[variant % CHARACTERS.length];
  return (
    <svg
      viewBox="0 0 48 48"
      aria-hidden
      className={cn(
        'size-10 shrink-0 rounded-full border-2 bg-white transition-transform duration-300 ease-[cubic-bezier(.34,1.8,.64,1)] hover:-rotate-6 hover:scale-110',
        className,
      )}
      style={{ borderColor: RINGS[variant % RINGS.length] }}
    >
      <circle cx="24" cy="25" r="12" fill={skin} />
      {hair}
      <g className="eyes" fill="#111" style={{ animationDelay: `${(variant * 0.7) % 4}s` }}>
        <circle cx="19.5" cy="24.5" r="1.5" />
        <circle cx="28.5" cy="24.5" r="1.5" />
      </g>
      <path
        d="M20 30c2.4 2.4 5.6 2.4 8 0"
        fill="none"
        stroke="#111"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      {extra}
    </svg>
  );
}

/** Always the same character for the same person. */
export function faceFor(id: string): number {
  return [...id].reduce((sum, letter) => sum + letter.charCodeAt(0), 0);
}

export function Squiggle({ className }: MarkProps) {
  return (
    <svg viewBox="0 0 80 16" aria-hidden className={cn('h-4 w-20', className)}>
      <path
        d="M3 10c6-10 12-10 18 0s12 10 18 0 12-10 18 0 12 10 18 0"
        fill="none"
        stroke="currentColor"
        strokeWidth="4"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function Sparkle({ className }: MarkProps) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={cn('size-6', className)}>
      <path
        d="M12 1c1 7 4 10 11 11-7 1-10 4-11 11-1-7-4-10-11-11 7-1 10-4 11-11Z"
        fill="currentColor"
      />
    </svg>
  );
}

export function Flower({ className }: MarkProps) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={cn('size-6', className)}>
      <g fill="currentColor">
        {[0, 72, 144, 216, 288].map((turn) => (
          <circle key={turn} cx="12" cy="6.5" r="4.2" transform={`rotate(${turn} 12 12)`} />
        ))}
      </g>
      <circle cx="12" cy="12" r="3" fill="#fff" />
    </svg>
  );
}

export function Arrow({ className }: MarkProps) {
  return (
    <svg viewBox="0 0 48 40" aria-hidden className={cn('h-10 w-12', className)}>
      <path
        d="M4 6c14-4 32 4 34 26M28 24l10 9 6-13"
        fill="none"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
