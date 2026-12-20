"use client";

import { useState } from "react";
import { authClient } from "@/lib/auth/client";

export default function SignInPage() {
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [error, setError] = useState("");

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setStatus("sending");
    setError("");
    try {
      await authClient.signIn.magicLink({ email: email.trim(), callbackURL: "/vote" });
      setStatus("sent");
    } catch (err) {
      setStatus("error");
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    }
  }

  if (status === "sent") {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-bold">Check your email</h1>
        <p>
          We sent a sign-in link to <strong>{email}</strong>. Tap it within the
          next hour to sign in. If you don&apos;t see it in a minute or two,
          check your spam or junk folder.
        </p>
        <button className="text-amber-800 underline" onClick={() => setStatus("idle")}>
          Use a different email
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="max-w-md space-y-4">
      <h1 className="text-2xl font-bold">Sign in to vote</h1>
      <p>Enter your email and we&apos;ll send you a link. No password needed.</p>
      <label className="block">
        <span className="mb-1 block font-medium">Email address</span>
        <input
          type="email"
          required
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="w-full rounded-md border border-amber-900/30 bg-white px-3 py-2"
        />
      </label>
      {status === "error" && <p className="text-red-700">{error}</p>}
      <button
        type="submit"
        disabled={status === "sending"}
        className="rounded-md bg-amber-800 px-5 py-2.5 font-semibold text-white hover:bg-amber-700 disabled:opacity-60"
      >
        {status === "sending" ? "Sending…" : "Email me a sign-in link"}
      </button>
    </form>
  );
}
