import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Shop assistant',
  description: 'AI chat that answers with React components',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
