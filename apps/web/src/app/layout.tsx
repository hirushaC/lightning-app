import type { Metadata, Viewport } from 'next';
import { Fredoka } from 'next/font/google';
import './globals.css';
import { ServiceWorker } from '@/components/install-app';
import { Providers } from './providers';

const fredoka = Fredoka({ subsets: ['latin'], weight: ['400', '500', '600'], variable: '--font-fredoka', display: 'swap' });

export const metadata: Metadata = {
  title: { default: 'lightning', template: '%s · lightning' },
  description: 'Check in to your run and find your clan.',
  applicationName: 'Lightning',
  // Icons come from the files beside this one (favicon.ico, icon.svg, apple-icon.png); the manifest from manifest.ts.
  appleWebApp: { capable: true, title: 'Lightning', statusBarStyle: 'default' },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#C62E2E' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={fredoka.variable}>
      <body>
        <Providers>{children}</Providers>
        <ServiceWorker />
      </body>
    </html>
  );
}
