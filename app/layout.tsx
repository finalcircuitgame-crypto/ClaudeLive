import type { Metadata, Viewport } from 'next';
import Link from 'next/link';
import './globals.css';

export const metadata: Metadata = {
  title: 'ClaudeLive — Your stream. Your space.',
  description: 'Peer-to-peer live streaming with chat. No accounts, no database.',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#09090d',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <nav>
          <Link href="/" className="logo" aria-label="ClaudeLive home">
            Claude<span>Live</span>
          </Link>
        </nav>
        {children}
      </body>
    </html>
  );
}
