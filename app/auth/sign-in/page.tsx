"use client";

import { useState } from "react";
import { authClient } from "@/lib/auth/client";

// Sign-in uses a 6-digit code sent by email. The code is typed into this same
// page, so it works even when the email opens in a different browser or app
// (a magic link only works in the browser that asked for it).
export default function SignInPage() {
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"email" | "code">("email");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  function message(err: unknown) {
    const text = err instanceof Error ? err.message : "";
    if (/otp|code/i.test(text)) return "That code didn't work. Check it, or tap \"Send a new code\".";
    if (/too many/i.test(text)) return "Too many tries. Tap \"Send a new code\" and use the newest one.";
    return text || "Something went wrong. Please try again.";
  }

  async function sendCode(e?: React.FormEvent) {
    e?.preventDefault();
    setBusy(true);
    setError("");
    try {
      await authClient.emailOtp.sendVerificationOtp({ email: email.trim(), type: "sign-in" });
      setStep("code");
      setCode("");
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
    }
  }

  async function verify(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await authClient.signIn.emailOtp({ email: email.trim(), otp: code.trim() });
      // Full page load, not router.push: the client router may still hold
      // the signed-out redirect for /vote from a prefetch, which would bounce
      // the person straight back to this page with the button stuck.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign("/vote");
    } catch (err) {
      setError(message(err));
      setBusy(false);
    }
  }

  const input = "w-full rounded-md border border-amber-900/30 bg-white px-3 py-2";
  const button =
    "rounded-md bg-amber-800 px-5 py-2.5 font-semibold text-white hover:bg-amber-700 disabled:opacity-60";

  if (step === "code") {
    return (
      <form onSubmit={verify} className="max-w-md space-y-4">
        <h1 className="text-2xl font-bold">Enter your code</h1>
        <p>
          We emailed a 6-digit code to <strong>{email}</strong>. Type it below. If you don&apos;t
          see the email in a minute or two, check your spam or junk folder.
        </p>
        <label className="block">
          <span className="mb-1 block font-medium">Code</span>
          <input
            inputMode="numeric"
            autoComplete="one-time-code"
            required
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
            className={`${input} max-w-40 text-center text-2xl tracking-[0.3em]`}
          />
        </label>
        {error && <p className="text-red-700">{error}</p>}
        <div className="flex flex-wrap items-center gap-4">
          <button type="submit" disabled={busy || code.length < 6} className={button}>
            {busy ? "Checking…" : "Sign in"}
          </button>
          <button type="button" disabled={busy} onClick={() => sendCode()} className="text-amber-800 underline">
            Send a new code
          </button>
          <button
            type="button"
            onClick={() => {
              setStep("email");
              setError("");
            }}
            className="text-amber-800 underline"
          >
            Use a different email
          </button>
        </div>
      </form>
    );
  }

  return (
    <form onSubmit={sendCode} className="max-w-md space-y-4">
      <h1 className="text-2xl font-bold">Sign in to vote</h1>
      <p>Enter your email and we&apos;ll send you a 6-digit code. No password needed.</p>
      <label className="block">
        <span className="mb-1 block font-medium">Email address</span>
        <input
          type="email"
          required
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className={input}
        />
      </label>
      {error && <p className="text-red-700">{error}</p>}
      <button type="submit" disabled={busy} className={button}>
        {busy ? "Sending…" : "Email me a code"}
      </button>
    </form>
  );
}
