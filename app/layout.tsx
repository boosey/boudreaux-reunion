import type { Metadata } from "next";
import { Geist } from "next/font/google";
import Link from "next/link";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Boudreaux Family Reunion 2027",
  description: "Help pick the weekend for the Boudreaux family reunion.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col font-sans text-[17px]">
        <header className="border-b border-amber-900/15 bg-amber-50">
          <nav className="mx-auto flex max-w-3xl flex-wrap items-center gap-x-6 gap-y-2 px-5 py-4">
            <Link href="/" className="text-lg font-semibold text-amber-950">
              Boudreaux Reunion 2027
            </Link>
            <div className="flex gap-5 text-amber-900">
              <Link href="/vote" className="hover:underline">Vote</Link>
              <Link href="/results" className="hover:underline">Results</Link>
            </div>
          </nav>
        </header>
        <main className="mx-auto w-full max-w-3xl flex-1 px-5 py-8">{children}</main>
        <footer className="px-5 py-6 text-center text-sm text-amber-900/60">
          Descendants of Alex and Iola Boudreaux
        </footer>
      </body>
    </html>
  );
}
