/**
 * Signed "unlocked" cookie: v1.<scope>.<expiry>.<signature>.
 * The signing key includes the password, so changing it signs everyone out.
 */
export type Scope = "all" | "follow";

export interface Secrets {
  SESSION_SECRET: string;
  PORTFOLIO_PASSWORD: string;
}

const SESSION = "folio_session";
/** Readable by scripts, for the Locked/Open labels only. The server ignores it. */
const LABEL = "folio_ui";
const encoder = new TextEncoder();
const HMAC = { name: "HMAC", hash: "SHA-256" };

async function signingKey(s: Secrets): Promise<CryptoKey> {
  if (!s.SESSION_SECRET || !s.PORTFOLIO_PASSWORD) {
    throw new Error("Set the SESSION_SECRET and PORTFOLIO_PASSWORD secrets");
  }
  const base = await crypto.subtle.importKey("raw", encoder.encode(s.SESSION_SECRET), HMAC, false, ["sign"]);
  const derived = await crypto.subtle.sign("HMAC", base, encoder.encode(s.PORTFOLIO_PASSWORD));
  return crypto.subtle.importKey("raw", derived, HMAC, false, ["sign", "verify"]);
}

function toBase64Url(bytes: ArrayBuffer): string {
  return btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(text: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(atob(text.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
}

export async function createSession(scope: Scope, ttlSeconds: number, s: Secrets, now = Date.now()): Promise<string> {
  const payload = `v1.${scope}.${Math.floor(now / 1000) + ttlSeconds}`;
  const signature = await crypto.subtle.sign("HMAC", await signingKey(s), encoder.encode(payload));
  return `${payload}.${toBase64Url(signature)}`;
}

export async function readSession(request: Request, s: Secrets, now = Date.now()): Promise<Scope | null> {
  const key = await signingKey(s);
  const cookie = request.headers.get("Cookie") || "";
  const value = cookie.match(/(?:^|;\s*)folio_session=([^;]*)/)?.[1] || "";
  const parts = value.match(/^(v1\.(all|follow)\.(\d{1,12}))\.([A-Za-z0-9_-]{43})$/);
  if (!parts || Number(parts[3]) * 1000 <= now) return null;
  const valid = await crypto.subtle.verify("HMAC", key, fromBase64Url(parts[4]), encoder.encode(parts[1]));
  return valid ? (parts[2] as Scope) : null;
}

export function sessionCookies(value: string, ttlSeconds: number, scope: Scope): string[] {
  const attributes = `Path=/; Max-Age=${ttlSeconds}; Secure; SameSite=Lax`;
  return [`${SESSION}=${value}; ${attributes}; HttpOnly`, `${LABEL}=${scope}; ${attributes}`];
}

export function clearCookies(): string[] {
  return [`${SESSION}=; Path=/; Max-Age=0; Secure; SameSite=Lax; HttpOnly`, `${LABEL}=; Path=/; Max-Age=0; Secure; SameSite=Lax`];
}
