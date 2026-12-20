import Link from "next/link";
import { auth } from "@/lib/auth/server";

export const dynamic = "force-dynamic";

export default async function Home() {
  const { data } = await auth.getSession();
  const signedIn = !!data?.user;

  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold text-amber-950">
        The Boudreaux family is getting together in spring 2027
      </h1>
      <p>
        We&apos;re planning a reunion for all the descendants of Alex and Iola
        Boudreaux and the families of Irving, Jerry, Calvin and Clara Mae. First
        we need to pick a weekend. Each weekend runs Friday through Sunday, and
        you can check every one that works for you and your family.
      </p>
      <div className="rounded-lg border border-amber-900/15 bg-white p-5">
        <h2 className="mb-2 text-xl font-semibold">How to vote</h2>
        <ol className="list-decimal space-y-1 pl-5">
          <li>Enter your email address. We&apos;ll email you a 6-digit code, so there&apos;s no password.</li>
          <li>Type the code from the email into the sign-in page.</li>
          <li>Say how many people you&apos;re voting for and, if you can, their names.</li>
          <li>Check every weekend that works, then save. You can come back and change it.</li>
        </ol>
      </div>
      <Link
        href={signedIn ? "/vote" : "/auth/sign-in"}
        className="inline-block rounded-md bg-amber-800 px-5 py-3 font-semibold text-white hover:bg-amber-700"
      >
        {signedIn ? "Go to my vote" : "Sign in to vote"}
      </Link>
    </div>
  );
}
