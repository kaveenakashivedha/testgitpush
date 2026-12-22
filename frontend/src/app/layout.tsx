import "~/styles/globals.css";
import { DM_Sans, Fraunces } from "next/font/google";
import { Suspense } from "react";
import { Providers } from "~/components/providers";
import { SiteHeader } from "~/components/site-header";

const sans = DM_Sans({ subsets: ["latin"], variable: "--font-sans" });
const display = Fraunces({ subsets: ["latin"], variable: "--font-display" });

export const metadata = {
  title: "Harborline Hotel — Book Your Stay",
  description: "Search, book, and manage your hotel reservations",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${sans.variable} ${display.variable}`}>
      <body className="font-sans">
        <Providers>
          <SiteHeader />
          <main className="mx-auto max-w-6xl px-4 py-8 md:py-12">
            <Suspense fallback={<p className="text-brand-600">Loading…</p>}>{children}</Suspense>
          </main>
        </Providers>
      </body>
    </html>
  );
}