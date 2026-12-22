"use server";

import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { checkCode, clearSession, readEditToken, signIn } from "@/lib/auth/server";
import { sql } from "@/lib/db";

// Best-effort burst protection per warm Vercel instance.
const attempts = new Map<string, { until: number; count: number }>();

export async function enter(_: string, form: FormData) {
  const ip = (await headers()).get("x-vercel-forwarded-for") ?? "local";
  const now = Date.now();
  for (const [k, v] of attempts) if (v.until <= now) attempts.delete(k);
  const bucket = attempts.get(ip) ?? { until: now + 60000, count: 0 };
  attempts.set(ip, bucket);
  if (++bucket.count > 10) return "Too many attempts. Try again in a minute.";
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200) return "Enter a valid email address.";
  const role = checkCode(String(form.get("code") ?? "").trim());
  if (role === "unconfigured") return "Access is not set up yet. Please contact the organizer.";
  if (role === "invalid") return "That code didn’t match. Check your invitation and try again.";
  attempts.delete(ip);
  if (role === "family") {
    // Someone who already responded with this email picks up their saved response, just like their private link.
    const [saved] = await sql`
      SELECT user_id FROM ballots WHERE lower(trim(user_email)) = ${email}
      ORDER BY updated_at DESC LIMIT 1`;
    if (saved) {
      await signIn({ id: String(saved.user_id), admin: false, email, link: true });
      redirect("/vote");
    }
  }
  await signIn({ id: crypto.randomUUID(), admin: role === "organizer", email });
  redirect(role === "organizer" ? "/organizer" : "/vote");
}

export async function resume(_: string, form: FormData) {
  const user = await readEditToken(String(form.get("token") ?? ""));
  if (!user) return "This link is invalid or expired. Ask the organizer for a new link.";
  await signIn({ ...user, link: true });
  redirect("/vote");
}

export async function signOut() {
  await clearSession();
  redirect("/");
}
