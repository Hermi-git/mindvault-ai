import type { Metadata } from 'next';
import { Geist_Mono, Inter, Source_Serif_4 } from 'next/font/google';
import './globals.css';
import { QueryProvider } from '@/infrastructure/providers';
import { Toaster } from '@/components/ui/toaster';

const inter = Inter({ variable: '--font-inter', subsets: ['latin'] });
// Quoted source text is always set in the serif, so it never reads as an answer.
const sourceSerif = Source_Serif_4({
  variable: '--font-source-serif',
  subsets: ['latin'],
});
const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
});

export const metadata: Metadata = {
  title: { default: 'MindVault', template: '%s | MindVault' },
  description:
    'Ask questions about your team’s documents and see the page behind every answer.',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${sourceSerif.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full">
        <QueryProvider>{children}</QueryProvider>
        <Toaster />
      </body>
    </html>
  );
}
