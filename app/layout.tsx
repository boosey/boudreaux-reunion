import type { Metadata } from "next";
import Navigation from "@/components/navigation";
import "@fontsource-variable/dm-sans";
import "@fontsource-variable/fraunces";
import "@fontsource-variable/fraunces/wght-italic.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "Boudreaux Family Reunion 2027",
  description: "Help pick the weekend for the Boudreaux family reunion and fill in the family tree.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="flex min-h-full flex-col font-sans text-[17px]">
        <Navigation />
        <main className="shell">{children}</main>
        <footer className="px-5 py-8 text-center text-sm text-muted">
          Descendants of Alex and Iola Boudreaux · Spring 2027
        </footer>
      </body>
    </html>
  );
}
