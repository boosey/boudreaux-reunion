"use client";

import { useState } from "react";
import { authClient } from "@/lib/auth/client";

// Sign-in uses a 6-digit code sent by email. The code is typed into this same
// page, so it works even when the email opens in a different browser or app
// (a magic link only works in the browser that asked for it).
export default function SignInCard() {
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

  const button =
    "flex h-[50px] items-center justify-center rounded-[10px] bg-rust font-semibold text-white hover:bg-rust-dark disabled:opacity-60";
  const link = "min-h-11 self-start text-[15px] font-semibold text-rust hover:text-rust-dark disabled:opacity-60";
  const errorBox = error && (
    <p role="alert" className="rounded-lg border border-red-800/20 bg-red-50 px-3 py-2 text-[15px] text-red-800">
      {error}
    </p>
  );

  if (step === "code") {
    return (
      <form onSubmit={verify} className="flex flex-col gap-5">
        <div>
          <h2 className="mb-2 font-display text-[28px] font-medium">Check your email</h2>
          <p className="text-[15px] leading-normal text-muted">
            We sent a 6-digit code to <strong className="text-ink">{email}</strong>. If you don&apos;t see it in a
            minute or two, check your spam or junk folder.
          </p>
        </div>
        <label className="flex flex-col gap-2">
          <span className="text-sm font-semibold">6-digit code</span>
          <input
            inputMode="numeric"
            autoComplete="one-time-code"
            required
            placeholder="000000"
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
            className="field h-[60px] px-[18px] text-[28px] tracking-[0.4em]"
          />
        </label>
        {errorBox}
        <button type="submit" disabled={busy || code.length < 6} className={button}>
          {busy ? "Checking…" : "Sign in"}
        </button>
        <div className="flex flex-wrap gap-x-6">
          <button type="button" disabled={busy} onClick={() => sendCode()} className={link}>
            Send a new code
          </button>
          <button
            type="button"
            onClick={() => {
              setStep("email");
              setError("");
            }}
            className={link}
          >
            Use a different email
          </button>
        </div>
      </form>
    );
  }

  return (
    <form onSubmit={sendCode} className="flex flex-col gap-5">
      <div>
        <h2 className="mb-2 font-display text-[28px] font-medium">Sign in</h2>
        <p className="text-[15px] leading-normal text-muted">Enter your email and we&apos;ll send you a 6-digit code.</p>
      </div>
      <label className="flex flex-col gap-2">
        <span className="text-sm font-semibold">Email address</span>
        <input
          type="email"
          required
          autoComplete="email"
          placeholder="you@example.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="field h-12"
        />
      </label>
      {errorBox}
      <button type="submit" disabled={busy} className={button}>
        {busy ? "Sending…" : "Email me a code"}
      </button>
      <p className="text-[13px] leading-normal text-muted">First time here? The same code creates your account.</p>
    </form>
  );
}
