import type { Metadata, Viewport } from 'next';
import { Geist, Geist_Mono } from 'next/font/google';
import { PWARuntime } from '@/components/pwa/PWARuntime';
import './globals.css';

const geistSans = Geist({
  variable: '--font-geist-sans',
  subsets: ['latin'],
});

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
});

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#F8FAFC' },
    { media: '(prefers-color-scheme: dark)', color: '#111216' },
  ],
  width: 'device-width',
  initialScale: 1,
};

export const metadata: Metadata = {
  title: 'Taldra AP — Vendor Compliance Ledger',
  description: 'Zero-touch inbound compliance verification and document extraction pipeline with Slack alerts.',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'Taldra',
  },
  icons: {
    icon: [
      { url: '/taldra-logo-light.png', media: '(prefers-color-scheme: light)' },
      { url: '/taldra-logo-dark.png', media: '(prefers-color-scheme: dark)' },
    ],
    apple: '/apple-touch-icon.png',
  },
  openGraph: {
    title: 'Taldra AP — Vendor Compliance Ledger',
    description: 'Zero-touch inbound compliance verification and document extraction pipeline with Slack alerts.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Taldra AP — Vendor Compliance Ledger',
    description: 'Zero-touch inbound compliance verification and document extraction pipeline with Slack alerts.',
  },
};

const themeInitScript = `
(function() {
  try {
    var stored = window.localStorage.getItem('taldra_theme');
    var isDark = stored === 'dark';
    var root = document.documentElement;
    root.classList.toggle('dark', isDark);
    root.setAttribute('data-theme', isDark ? 'dark' : 'light');
    if (document.body) {
      document.body.classList.toggle('dark', isDark);
    }
  } catch (e) {}
})();
`;

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="font-sans antialiased bg-[#F8FAFC] dark:bg-[#111216] text-[#0F172A] dark:text-zinc-100 selection:bg-slate-900 selection:text-white dark:selection:bg-white dark:selection:text-black" suppressHydrationWarning>
        <PWARuntime>{children}</PWARuntime>
      </body>
    </html>
  );
}
