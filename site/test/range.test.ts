import { test } from "node:test";
import assert from "node:assert/strict";
import { hideTestSite, withRange } from "../src/files.ts";

const body = Uint8Array.from({ length: 1000 }, (_, i) => i % 251);
const full = (etag = '"v1"') => new Response(body.slice(), { headers: { "Content-Type": "video/mp4", ETag: etag } });
const ask = (range?: string, extra = {}) =>
  withRange(new Request("https://x.test/v.mp4", { headers: { ...(range ? { Range: range } : {}), ...extra } }), full());

for (const [range, start, end] of [["bytes=0-99", 0, 99], ["bytes=900-", 900, 999], ["bytes=-50", 950, 999], ["bytes=990-5000", 990, 999], ["bytes=0-", 0, 999], ["bytes=-5000", 0, 999]] as const) {
  test(`${range} returns bytes ${start}-${end}`, async () => {
    const res = await ask(range);
    assert.equal(res.status, 206);
    assert.equal(res.headers.get("Content-Range"), `bytes ${start}-${end}/1000`);
    assert.equal(res.headers.get("Content-Length"), String(end - start + 1));
    assert.equal(res.headers.get("Content-Type"), "video/mp4");
    assert.deepEqual(new Uint8Array(await res.arrayBuffer()), body.slice(start, end + 1));
  });
}
for (const range of ["bytes=1000-", "bytes=5000-6000", "bytes=-0"]) {
  test(`${range} is past the end`, async () => {
    const res = await ask(range);
    assert.equal(res.status, 416);
    assert.equal(res.headers.get("Content-Range"), "bytes */1000");
  });
}
for (const range of [undefined, "bytes=0-1,5-6", "bytes=9-3", "bytes=-", "items=0-1"]) {
  test(`${range} returns the whole file`, async () => {
    const res = await ask(range);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("Accept-Ranges"), "bytes");
    assert.equal((await res.arrayBuffer()).byteLength, 1000);
  });
}
test("a changed file is sent whole, not spliced", async () => {
  assert.equal((await ask("bytes=0-9", { "If-Range": '"old"' })).status, 200);
  assert.equal((await ask("bytes=0-9", { "If-Range": '"v1"' })).status, 206);
});
test("not-modified and missing pass through", async () => {
  const r = new Request("https://x.test/v.mp4", { headers: { Range: "bytes=0-1" } });
  assert.equal((await withRange(r, new Response(null, { status: 304 }))).status, 304);
  assert.equal((await withRange(r, new Response("no", { status: 404 }))).status, 404);
});

test("the workers.dev address stays out of search results, the real domain does not", async () => {
  const on = (host: string) => hideTestSite(new Request(`https://${host}/raisin.html`), new Response("gate", { status: 404 }));
  const hidden = on("portfolio-site.vipul-saxena01.workers.dev");
  assert.equal(hidden.headers.get("X-Robots-Tag"), "noindex");
  assert.equal(hidden.status, 404);
  assert.equal(await hidden.text(), "gate");
  for (const host of ["vipulsaxena.com", "workers.dev.example.com"]) assert.equal(on(host).headers.get("X-Robots-Tag"), null);
});
