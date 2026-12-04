import type { Metadata, Viewport } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'GemaMusic — Streaming Musik Tanpa Login',
  description:
    'Streaming musik tanpa login bergaya Apple Music dengan desain glassmorphism, latar blur dinamis, lirik tersinkronisasi, dan playlist pribadi.',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'GemaMusic',
  },
  icons: {
    icon: [
      { url: '/icon.svg', type: 'image/svg+xml' },
      { url: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' },
    ],
    apple: [
      { url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' },
    ],
  },
  openGraph: {
    title: 'GemaMusic — Streaming Musik Tanpa Login',
    description:
      'Streaming musik tanpa login bergaya Apple Music dengan desain glassmorphism, latar blur dinamis, lirik tersinkronisasi, dan playlist pribadi.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'GemaMusic — Streaming Musik Tanpa Login',
    description:
      'Streaming musik tanpa login bergaya Apple Music dengan desain glassmorphism, latar blur dinamis, lirik tersinkronisasi, dan playlist pribadi.',
  },
};

export const viewport: Viewport = {
  themeColor: '#0B0B0E',
  colorScheme: 'dark',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="id" className="dark" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap"
        />
      </head>
      <body
        suppressHydrationWarning
        className="bg-[#0B0B0E] text-white font-sans antialiased selection:bg-[#FA243C]/35 selection:text-white overflow-x-hidden"
      >
        {children}
      </body>
    </html>
  );
}
