import { signOut } from "./auth/actions";
import Link from "next/link";
import { session } from "@/lib/auth/server";
import Hero from "@/components/hero";
import SignInCard from "@/app/auth/sign-in/sign-in-card";

export const dynamic = "force-dynamic";

export default async function Home() {
  const user = await session();

  return (
    <Hero>
      {user ? (
        <div className="grid gap-3 rounded-3xl bg-paper p-5 shadow-lg">
          <div>
            <h2 className="mb-2 font-display text-[28px] font-medium">Welcome back</h2>
            <p className="leading-normal text-muted">
              {user.admin ? "Organizer access" : "You can update your household’s response anytime."}
            </p>
          </div>
          <Link
            href="/vote"
            className="flex h-[50px] items-center justify-center rounded-[10px] bg-rust font-semibold text-white hover:bg-rust-dark"
          >
            Go to my response
          </Link>
          <Link href="/tree" className="font-semibold text-rust hover:text-rust-dark">
            Family tree
          </Link>
          {user.admin && <Link className="font-semibold text-rust" href="/organizer">Organizer dashboard</Link>}
          <Link href="/results" className="font-semibold text-rust">Weekend results</Link>
          <form action={signOut}><button className="underline">Sign out</button></form>
        </div>
      ) : (
        <SignInCard />
      )}
    </Hero>
  );
}
