import { EncryptJWT, jwtDecrypt } from "jose";
import { cookies } from "next/headers";
import { createHash, timingSafeEqual } from "node:crypto";

const cookie = "reunion-session";
export type Session = { id: string; admin: boolean; email?: string; link?: boolean };

function key() {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) throw new Error("Configure SESSION_SECRET with at least 32 random characters.");
  return createHash("sha256").update(secret).digest();
}

export function checkCode(input: string) {
  const family = process.env.FAMILY_PASSCODE;
  const organizer = process.env.ORGANIZER_PASSCODE;
  if (!family || family.length < 8 || family === organizer || !process.env.SESSION_SECRET ||
      process.env.SESSION_SECRET.length < 32) return "unconfigured";
  const digest = (value: string) => createHash("sha256").update(value).digest();
  const supplied = digest(input);
  if (organizer && organizer.length >= 16 && timingSafeEqual(supplied, digest(organizer))) return "organizer";
  // The family code ignores capital letters; the organizer passcode stays exact.
  return timingSafeEqual(digest(input.toLowerCase()), digest(family.toLowerCase())) ? "family" : "invalid";
}

async function issue({ id, admin, email, link }: Session, purpose: "edit" | "session", seconds: number) {
  return new EncryptJWT({ admin, ...(email ? { email } : {}), ...(link ? { link } : {}) }).setProtectedHeader({ alg: "dir", enc: "A256GCM" })
    .setSubject(id).setAudience(purpose).setIssuedAt().setExpirationTime(Math.floor(Date.now()/1000) + seconds)
    .encrypt(key());
}

async function read(token: string, audience: "edit" | "session"): Promise<Session | null> {
  if (!token || token.length > 2048) return null;
  try {
    const { payload } = await jwtDecrypt(token, key(), {
      audience, keyManagementAlgorithms: ["dir"], contentEncryptionAlgorithms: ["A256GCM"],
    });
    if (!payload.sub || !payload.exp) return null;
    const email = typeof payload.email === "string" ? payload.email : undefined;
    return { id: payload.sub, admin: audience === "session" && payload.admin === true, ...(email ? { email } : {}), ...(payload.link === true ? { link: true } : {}) };
  } catch {
    return null;
  }
}

export async function session() {
  const s = await read((await cookies()).get(cookie)?.value ?? "", "session");
  // Sessions from before email sign-in (no email, not opened from an edit link) must sign in again.
  return s && (s.email || s.link) ? s : null;
}

export async function signIn(user: Session) {
  const maxAge = user.admin ? 8 * 3600 : 30 * 86400;
  (await cookies()).set(cookie, await issue(user, "session", maxAge), {
    httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge,
  });
}

export async function clearSession() {
  (await cookies()).delete(cookie);
}

export function editToken(id: string) {
  return issue({ id, admin: false }, "edit", 365 * 86400);
}

export function readEditToken(token: string) {
  return read(token, "edit");
}
