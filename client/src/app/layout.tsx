import type { Metadata, Viewport } from 'next';
import { Footer } from '@/components/footer';
import { Navbar } from '@/components/navbar';
import './globals.css';

export const metadata: Metadata = {
  // Absolute base for canonical + Open Graph URLs.
  metadataBase: new URL(process.env.SITE_URL ?? 'http://localhost:3000'),
  title: { default: 'MovieBox — discover movies', template: '%s · MovieBox' },
  description:
    'Trending, new and top-rated movies with trailers, cast and where to watch.',
};

export const viewport: Viewport = { themeColor: '#0a0c11', colorScheme: 'dark' };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className="flex min-h-dvh flex-col font-sans antialiased">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded focus:bg-accent focus:px-4 focus:py-2 focus:text-bg"
        >
          Skip to content
        </a>
        <Navbar />
        <main id="main" className="flex-1">
          {children}
        </main>
        <Footer />
      </body>
    </html>
  );
}
