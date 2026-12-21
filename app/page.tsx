import Link from "next/link";
import { auth } from "@/lib/auth/server";
import Hero from "@/components/hero";
import SignInCard from "@/app/auth/sign-in/sign-in-card";

export const dynamic = "force-dynamic";

export default async function Home() {
  const { data } = await auth.getSession();
  const user = data?.user;

  return (
    <Hero>
      {user ? (
        <div className="flex flex-col gap-5">
          <div>
            <h2 className="mb-2 font-display text-[28px] font-medium">Welcome back</h2>
            <p className="leading-normal text-muted">
              You&apos;re signed in as <strong className="text-ink">{user.email}</strong>. You can change your
              answers any time.
            </p>
          </div>
          <Link
            href="/vote"
            className="flex h-[50px] items-center justify-center rounded-[10px] bg-rust font-semibold text-white hover:bg-rust-dark"
          >
            Go to my response
          </Link>
          <Link href="/tree" className="self-start font-semibold text-rust hover:text-rust-dark">
            See the family tree
          </Link>
        </div>
      ) : (
        <SignInCard />
      )}
    </Hero>
  );
}
