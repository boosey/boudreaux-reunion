import type { Metadata } from "next";
import { Fraunces, Public_Sans } from "next/font/google";
import Link from "next/link";
import BrandMark from "@/components/brand-mark";
import "./globals.css";

const publicSans = Public_Sans({ variable: "--font-public-sans", subsets: ["latin"] });
const fraunces = Fraunces({ variable: "--font-fraunces", subsets: ["latin"], weight: ["500", "600"] });

export const metadata: Metadata = {
  title: "Boudreaux Family Reunion 2027",
  description: "Help pick the weekend for the Boudreaux family reunion and fill in the family tree.",
};

const navLink =
  "flex min-h-10 items-center rounded-full px-3.5 text-muted hover:bg-blush hover:text-ink";

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${publicSans.variable} ${fraunces.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col font-sans text-[17px]">
        <header className="border-b border-line bg-paper">
          <nav className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-2 px-5 py-3 sm:px-8">
            <Link href="/" className="flex items-center gap-3 text-ink">
              <BrandMark />
              <span className="font-display text-[19px] font-semibold">Boudreaux Reunion</span>
            </Link>
            <div className="flex flex-wrap gap-1 text-[15px]">
              <Link href="/vote" className={navLink}>My response</Link>
              <Link href="/tree" className={navLink}>Family tree</Link>
              <Link href="/results" className={navLink}>Results</Link>
            </div>
          </nav>
        </header>
        <main className="mx-auto w-full max-w-6xl flex-1 px-5 py-10 sm:px-8 sm:py-12">{children}</main>
        <footer className="px-5 py-8 text-center text-sm text-muted">
          Descendants of Alex and Iola Boudreaux · Spring 2027
        </footer>
      </body>
    </html>
  );
}
