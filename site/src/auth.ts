/** /auth/*: the password check, and access for people following a live presentation. */
import { isValidSessionId } from "../../worker/src/presentation-protocol.ts";
import { clearCookies, createSession, readSession, sessionCookies, type Scope, type Secrets } from "./session.ts";

interface Limiter {
  limit(options: { key: string }): Promise<{ success: boolean }>;
}

export interface AuthEnv extends Secrets {
  ATTEMPTS: Limiter;
  /** Looser than ATTEMPTS: a whole audience can share one office address. */
  FOLLOWS: Limiter;
  CHAT: { fetch(input: string | Request): Promise<Response> };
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

export async function overLimit(request: Request, limiter: Limiter): Promise<boolean> {
  const key = request.headers.get("CF-Connecting-IP") || "unknown";
  return !(await limiter.limit({ key })).success;
}

async function isLive(session: string, env: AuthEnv): Promise<boolean> {
  try {
    const res = await env.CHAT.fetch(`https://chat.local/api/present/live?session=${session}`);
    return ((await res.json()) as { live?: boolean }).live === true;
  } catch {
    return false;
  }
}

/** Opens the case studies to someone with the code of a live presentation. */
export async function follow(request: Request, env: AuthEnv, code: unknown): Promise<Response> {
  if ((await readSession(request, env)) === "all") return reply(204);
  if (await overLimit(request, env.FOLLOWS)) return reply(429, { error: "too_many_attempts" });
  const session = typeof code === "string" ? code.toUpperCase() : "";
  if (!isValidSessionId(session) || !(await isLive(session, env))) return reply(403, { error: "not_live" });
  return reply(204, null, await signIn("follow", env));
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
  const body = (await request.json().catch(() => null)) as { password?: unknown; session?: unknown } | null;
  if (url.pathname === "/auth/follow") return follow(request, env, body?.session);
  if (url.pathname === "/auth/unlock") {
    if (await overLimit(request, env.ATTEMPTS)) return reply(429, { error: "too_many_attempts" });
    if (!(await checkPassword(body?.password, env))) return reply(401, { error: "wrong_password" });
    return reply(204, null, await signIn("all", env));
  }
  return reply(404, { error: "not_found" });
}
