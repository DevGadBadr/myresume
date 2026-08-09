import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import { DialogProvider } from '@/context/DialogContext';
import './globals.css';

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
});

export const metadata: Metadata = {
  title: 'Engineer Gad Badr Resume',
  description: 'Interactive resume editor for Gad Badr Saad Sanad',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={inter.variable}>
      <body className="min-h-screen antialiased">
        <DialogProvider>{children}</DialogProvider>
      </body>
    </html>
  );
}
