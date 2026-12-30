import type { Metadata } from 'next';
import { Geist, Geist_Mono } from 'next/font/google';
import './globals.css';

const geistSans = Geist({
  variable: '--font-geist-sans',
  subsets: ['latin'],
});

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
});

export const metadata: Metadata = {
  title: 'Taldra',
  description: 'Zero-touch inbound compliance verification and document extraction pipeline with Slack alerts.',
  icons: {
    icon: [
      { url: '/taldra-logo-light.png', media: '(prefers-color-scheme: light)' },
      { url: '/taldra-logo-dark.png', media: '(prefers-color-scheme: dark)' },
    ],
    apple: '/taldra-logo-light.png',
  },
  openGraph: {
    title: 'Taldra',
    description: 'Zero-touch inbound compliance verification and document extraction pipeline with Slack alerts.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Taldra',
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
        {children}
      </body>
    </html>
  );
}
