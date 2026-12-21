"use client";

import { signOut } from "@/app/auth/actions";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef } from "react";
import { ChartColumn, CalendarCheck, Trees, Users, X, CircleHelp } from "lucide-react";

const links = [
  { href: "/vote", title: "My response", Icon: CalendarCheck },
  { href: "/tree", title: "Family tree", Icon: Users },
  { href: "/results", title: "Results", Icon: ChartColumn },
];

export default function Navigation() {
  const path = usePathname();
  const help = useRef<HTMLDialogElement>(null);
  const landing = path === "/" || path === "/auth/sign-in" || path === "/edit";
  return (
    <header className="border-b border-line bg-paper">
      <nav className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-y-2 px-4 py-4 sm:px-10">
        <Link href="/" className="flex items-center gap-2 font-display text-xl font-semibold tracking-tight sm:text-2xl">
          <Trees aria-hidden size={34} strokeWidth={1.6} /> Boudreaux
        </Link>
        {landing ? (
          <button onClick={() => help.current?.showModal()} className="flex min-h-11 items-center gap-2 text-sm font-semibold hover:underline">
            <CircleHelp size={17} aria-hidden /> How it works
          </button>
        ) : (
          <div className="flex w-full flex-wrap items-center justify-between gap-1 text-sm font-semibold sm:w-auto sm:gap-3">
            {links.map(({href,title,Icon}) => (
              <Link key={href} href={href} aria-current={path.startsWith(href) ? "page" : undefined}
                className="flex min-h-11 items-center gap-2 rounded-full px-2 hover:bg-blush aria-[current]:bg-ink aria-[current]:text-white sm:px-4">
                <Icon aria-hidden size={17} className="hidden sm:block" />{title}
              </Link>
            ))}
            <form action={signOut}><button className="min-h-11 underline">Sign out</button></form>
          </div>
        )}
      </nav>
      <dialog ref={help} aria-labelledby="help-title" className="m-auto w-[min(92vw,480px)] rounded-3xl bg-paper p-7 text-ink shadow-xl backdrop:bg-black/45">
        <div className="mb-5 flex items-center justify-between">
          <h2 id="help-title" className="font-display text-3xl">How it works</h2>
          <button aria-label="Close" onClick={() => help.current?.close()} className="rounded-full bg-sage p-3"><X size={20}/></button>
        </div>
        <p>We’re bringing together Alex and Iola’s family across the Irving, Jerry, Calvin and Clara Mae branches. Friends are welcome too.</p>
        <ol className="my-5 list-decimal space-y-3 pl-5">
          <li>Enter the family passcode from your invitation.</li>
          <li>Find yourself or enter your name. Add parents and relatives, even if they aren’t attending. It’s fine to leave gaps.</li>
          <li>Check who’s coming. Choose which contact details to share and who wants reunion emails.</li>
          <li>Mark all the weekends you can attend from March through May. Rank up to three favorites and save.</li>
        </ol>
        <p>Save your private edit link to return on another device. If you lose it, ask an organizer.</p>
      </dialog>
    </header>
  );
}
