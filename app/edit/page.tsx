"use client";

import { useActionState } from "react";
import { resume } from "../auth/actions";

export default function EditPage() {
  const [error, action, pending] = useActionState(async (previous: string, form: FormData) => {
    form.set("token", location.hash.slice(1));
    return resume(previous, form);
  }, "");
  return (
    <section className="mx-auto grid max-w-md gap-5 rounded-3xl bg-white p-8">
      <h1 className="font-display text-3xl">Open your response</h1>
      <p>Only continue if this is your household’s private link. This will replace any current session on this device.</p>
      <form action={action}>
        <button disabled={pending} className="rounded-full bg-ink px-6 py-3 text-white">Edit my response</button>
      </form>
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
