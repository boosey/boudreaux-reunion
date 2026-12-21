"use client";

import { ArrowRight, KeyRound } from "lucide-react";
import { useActionState } from "react";
import { enter } from "../actions";

export default function SignInCard() {
  const [error, action, busy] = useActionState(enter, "");
  return (
    <form action={action}>
      <div className="access-bar">
        <label>
          <KeyRound size={20} aria-hidden />
          <span className="sr-only">Family passcode</span>
          <input type="password" name="code" required autoComplete="current-password" placeholder="Family passcode" />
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
