import type { Metadata } from 'next';

import './globals.css';

export const metadata: Metadata = {
  title: { default: 'Jarvis Labs', template: '%s | Jarvis Labs' },
  description: 'Inteligência operacional para empresas que querem construir e crescer.',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="pt-BR">
      <body className="font-[var(--font-inter)] antialiased">{children}</body>
    </html>
  );
}
