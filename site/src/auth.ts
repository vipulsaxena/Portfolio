/** /auth/*: the password check. */
import { clearCookies, createSession, sessionCookies, type Scope, type Secrets } from "./session.ts";

export interface AuthEnv extends Secrets {
  ATTEMPTS: { limit(options: { key: string }): Promise<{ success: boolean }> };
}

const TTL: Record<Scope, number> = { all: 7 * 24 * 60 * 60, follow: 2 * 60 * 60 };
const MAX_LENGTH = 200;

export function reply(status: number, body: unknown = null, cookies: string[] = []): Response {
  const headers = new Headers({ "Cache-Control": "no-store" });
  if (body) headers.set("Content-Type", "application/json");
  for (const cookie of cookies) headers.append("Set-Cookie", cookie);
  return new Response(body ? JSON.stringify(body) : null, { status, headers });
}

export async function signIn(scope: Scope, env: Secrets): Promise<string[]> {
  return sessionCookies(await createSession(scope, TTL[scope], env), TTL[scope], scope);
}

export async function overLimit(request: Request, env: AuthEnv): Promise<boolean> {
  const key = request.headers.get("CF-Connecting-IP") || "unknown";
  return !(await env.ATTEMPTS.limit({ key })).success;
}

async function sameText(a: string, b: string): Promise<boolean> {
  const digest = async (s: string) => new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
  const [x, y] = await Promise.all([digest(a), digest(b)]);
  let difference = 0;
  for (let i = 0; i < x.length; i++) difference |= x[i] ^ y[i];
  return difference === 0;
}

/** As typed, or without the spaces a paste can bring along. */
export async function checkPassword(input: unknown, env: Secrets): Promise<boolean> {
  if (typeof input !== "string" || !input || input.length > MAX_LENGTH || !env.PORTFOLIO_PASSWORD) return false;
  const typed = await sameText(input, env.PORTFOLIO_PASSWORD);
  const trimmed = await sameText(input.trim(), env.PORTFOLIO_PASSWORD);
  return typed || trimmed;
}

export async function handleAuth(request: Request, env: AuthEnv): Promise<Response | null> {
  const url = new URL(request.url);
  if (!url.pathname.startsWith("/auth/")) return null;
  if (request.method !== "POST") return reply(405, { error: "method_not_allowed" });
  const origin = request.headers.get("Origin");
  if (origin && origin !== url.origin) return reply(403, { error: "forbidden" });

  if (url.pathname === "/auth/lock") return reply(204, null, clearCookies());
  if (url.pathname === "/auth/unlock") {
    if (await overLimit(request, env)) return reply(429, { error: "too_many_attempts" });
    const body = (await request.json().catch(() => null)) as { password?: unknown } | null;
    if (!(await checkPassword(body?.password, env))) return reply(401, { error: "wrong_password" });
    return reply(204, null, await signIn("all", env));
  }
  return reply(404, { error: "not_found" });
}
