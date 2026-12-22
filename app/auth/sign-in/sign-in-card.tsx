"use client";

import { ArrowRight, KeyRound, Mail } from "lucide-react";
import { useActionState, useState } from "react";
import { enter } from "../actions";

export default function SignInCard() {
  const [error, action, busy] = useActionState(enter, "");
  const [email, setEmail] = useState("");
  return (
    <form action={action}>
      <div className="access-card">
        <label>
          <Mail size={20} aria-hidden />
          <span className="sr-only">Your email address</span>
          <input type="email" name="email" required maxLength={200} autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Your email address" />
        </label>
        <label>
          <KeyRound size={20} aria-hidden />
          <span className="sr-only">Family secret code</span>
          <input type="password" name="code" required autoComplete="current-password" placeholder="Family secret code" />
        </label>
        <button type="submit" disabled={busy}>
          {busy ? "Checking…" : "Come on in"} <ArrowRight size={18} aria-hidden />
        </button>
      </div>
      {error && <p role="alert" className="rounded-xl bg-paper p-2 text-red-800">{error}</p>}
      <p className="mt-3 text-sm font-medium">Already responded? Use your private edit link.</p>
    </form>
  );
}
