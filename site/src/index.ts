/**
 * vipulsaxena.com. Public files are served before this runs; everything else
 * arrives here. Locked files are not in this Worker at all: they live in
 * portfolio-vault, which only this Worker can reach.
 */
import { classify } from "../files.mjs";
import { checkPassword, follow, handleAuth, overLimit, reply, signIn, type AuthEnv } from "./auth.ts";
import { candidates, cleanPath, fetchFile, hideTestSite, withHeaders, withRange } from "./files.ts";
import { gatePage } from "./gate.ts";
import { readSession, type Scope } from "./session.ts";

interface Env extends AuthEnv {
  ASSETS: Fetcher;
  VAULT: Fetcher;
  CHAT: Fetcher;
}

function isLocked(path: string): boolean {
  try {
    return classify(path) === "locked";
  } catch {
    return false;
  }
}

/** Following a live presentation opens the case studies, not portfolio27. */
const opens = (scope: Scope | null, path: string) =>
  scope === "all" || (scope === "follow" && !path.startsWith("portfolio27/"));

const redirect = (location: string, status: number, cookies: string[] = []) => {
  const response = reply(status, null, cookies);
  response.headers.set("Location", location);
  return response;
};

/** ?password= links: check it, then take it out of the address either way. */
async function passwordLink(request: Request, env: Env, url: URL, path: string): Promise<Response> {
  const password = url.searchParams.get("password");
  url.searchParams.delete("password");
  const ok = !(await overLimit(request, env.ATTEMPTS)) && (await checkPassword(password, env));
  // From the cleaned path: a raw one such as //other.site/ would leave this site.
  return redirect(`/${path.replace(/(^|\/)index\.html$/, "$1")}${url.search}`, 302, ok ? await signIn("all", env) : []);
}

async function lockedFile(request: Request, env: Env, url: URL, path: string): Promise<Response | null> {
  const gate = gatePage(path);
  if (gate && url.searchParams.has("password")) return passwordLink(request, env, url, path);
  if (!opens(await readSession(request, env), path)) return gate ?? reply(401, { error: "locked" });

  const file = await fetchFile(env.VAULT, path, request);
  if (file.status === 404) return null;
  const cache = path.endsWith(".html") ? "private, no-cache" : "private, max-age=86400";
  return withRange(request, withHeaders(file, { "Cache-Control": cache }));
}

/** Calls that depend on the cookie, which only this address receives. */
async function chatApi(request: Request, env: Env, path: string): Promise<Response | null> {
  if (request.method !== "POST") return null;
  // Followers may not start sessions: that would let them pass access on.
  if (path === "/api/present/start") {
    return (await readSession(request, env)) === "all" ? env.CHAT.fetch(request) : reply(401, { error: "locked" });
  }
  return path === "/api/chat/complete" ? env.CHAT.fetch(request) : null;
}

/** /f/CODE, the link the presenter shares. */
async function followLink(request: Request, env: Env, code: string): Promise<Response> {
  const access = await follow(request, env, code);
  return redirect(`/?f=${code.toUpperCase()}`, 302, access.headers.getSetCookie());
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    return hideTestSite(request, await respond(request, env));
  },
};

async function respond(request: Request, env: Env): Promise<Response> {
  const auth = await handleAuth(request, env);
  if (auth) return auth;
  const url = new URL(request.url);
  const chat = await chatApi(request, env, url.pathname);
  if (chat) return chat;
  if (request.method !== "GET" && request.method !== "HEAD") return reply(405, { error: "method_not_allowed" });

  const code = url.pathname.match(/^\/f\/([a-z0-9]{6,16})\/?$/i)?.[1];
  if (code) return followLink(request, env, code);
  const path = cleanPath(url.pathname);
  if (path !== null) {
    for (const candidate of candidates(path)) {
      const file = isLocked(candidate)
        ? await lockedFile(request, env, url, candidate)
        : await withRange(request, await fetchFile(env.ASSETS, candidate, request));
      if (file && file.status !== 404) return file;
    }
    const folder = path + "/index.html";
    if (isLocked(folder) ? gatePage(folder) : path && (await fetchFile(env.ASSETS, folder, request)).ok) {
      return redirect(`/${path.split("/").map(encodeURIComponent).join("/")}/${url.search}`, 301);
    }
  }
  return notFound(env, request);
}

async function notFound(env: Env, request: Request): Promise<Response> {
  const page = await fetchFile(env.ASSETS, "404.html", new Request(request.url));
  return new Response(page.body, { status: 404, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
}
