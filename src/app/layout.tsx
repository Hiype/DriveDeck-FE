import type { Metadata, Viewport } from 'next';
import { JetBrains_Mono, Outfit, Plus_Jakarta_Sans } from 'next/font/google';
import { Providers } from '@/src/components/Providers';
import './globals.css';

const outfit = Outfit({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  variable: '--font-outfit',
  display: 'swap',
});

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-plus-jakarta',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-jetbrains-mono',
  display: 'swap',
});

export const viewport: Viewport = {
  themeColor: '#0B0D11',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export const metadata: Metadata = {
  title: 'DriveDeck',
  description:
    'Self-hosted collaborative car listing discovery and group swiping PWA powered by PostgreSQL, Better Auth, and Gemini AI.',
  openGraph: {
    title: 'DriveDeck',
    description:
      'Self-hosted collaborative car listing discovery and group swiping PWA powered by PostgreSQL, Better Auth, and Gemini AI.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'DriveDeck',
    description:
      'Self-hosted collaborative car listing discovery and group swiping PWA powered by PostgreSQL, Better Auth, and Gemini AI.',
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'DriveDeck',
  },
  icons: {
    icon: [{ url: '/icon.svg', type: 'image/svg+xml' }],
    apple: '/apple-touch-icon.png',
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      data-theme="dark"
      className={`${outfit.variable} ${plusJakarta.variable} ${jetbrainsMono.variable}`}
      suppressHydrationWarning
    >
      <body className="bg-[#0B0D11] text-[#F4F5F7] antialiased selection:bg-[#F59E0B]/30 selection:text-[#F4F5F7]">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
