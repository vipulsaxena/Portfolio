/** Path clean-up, vault access, byte ranges and cache headers. */

/** Repo path for a request, or null when it is malformed. No leading slash; "" is the home page. */
export function cleanPath(pathname: string): string | null {
  let decoded: string;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return null;
  }
  if (/[\0\\]/.test(decoded)) return null;
  const out: string[] = [];
  for (const part of decoded.split("/")) {
    if (part === "..") out.pop();
    else if (part && part !== ".") out.push(part);
  }
  return out.join("/") + (out.length && /\/\.{0,2}$/.test(decoded) ? "/" : "");
}

/** The files a path can mean, as GitHub Pages resolved them. */
export function candidates(path: string): string[] {
  if (path === "" || path.endsWith("/")) return [path + "index.html"];
  return /\.[^/]+$/.test(path) ? [path] : [path, path + ".html"];
}

export function fetchFile(from: Fetcher, path: string, request: Request): Promise<Response> {
  const url = new URL("https://files.local/");
  url.pathname = "/" + path.split("/").map(encodeURIComponent).join("/");
  const headers = new Headers();
  const known = request.headers.get("If-None-Match");
  if (known) headers.set("If-None-Match", known);
  return from.fetch(new Request(url, { method: request.method, headers }));
}

/** Static Assets has no byte ranges, and Safari will not play video without them. */
export async function withRange(request: Request, full: Response): Promise<Response> {
  if (full.status !== 200) return full;
  const headers = new Headers(full.headers);
  headers.set("Accept-Ranges", "bytes");
  const whole = () => new Response(full.body, { status: 200, headers });

  const range = request.headers.get("Range")?.match(/^bytes=(\d*)-(\d*)$/);
  if (request.method !== "GET" || !range || (!range[1] && !range[2])) return whole();
  if (range[1] && range[2] && Number(range[2]) < Number(range[1])) return whole();
  const expected = request.headers.get("If-Range");
  if (expected && expected !== full.headers.get("ETag")) return whole();

  const bytes = await full.arrayBuffer();
  const size = bytes.byteLength;
  const start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
  const end = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
  if (start >= size) {
    return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${size}`, "Accept-Ranges": "bytes" } });
  }
  headers.set("Content-Range", `bytes ${start}-${end}/${size}`);
  headers.set("Content-Length", String(end - start + 1));
  return new Response(start === 0 && end === size - 1 ? bytes : bytes.slice(start, end + 1), { status: 206, headers });
}

export function withHeaders(response: Response, extra: Record<string, string>): Response {
  const headers = new Headers(response.headers);
  for (const [name, value] of Object.entries(extra)) headers.set(name, value);
  return new Response(response.body, { status: response.status, headers });
}

/** Keeps the test address (workers.dev) out of search results. */
export function hideTestSite(request: Request, response: Response): Response {
  return new URL(request.url).hostname.endsWith(".workers.dev") ? withHeaders(response, { "X-Robots-Tag": "noindex" }) : response;
}
