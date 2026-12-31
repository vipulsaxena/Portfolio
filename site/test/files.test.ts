import { test } from "node:test";
import assert from "node:assert/strict";
import { classify } from "../files.mjs";

const cases: Record<string, string[]> = {
  locked: [
    "raisin.html", "olx-presentation.html", "portfolio27/index.html", "assets/olx/va-1.png",
    "raisin-assets/assets/img/hero-bento/dell-desk.png",
    "raisin-assets/prototypes/web-parity-dashboard/index.html",
    "admin/prototypes/mobile-dashboard-ideation/index.html", "js/raisin-present.js",
  ],
  public: [
    "index.html", "gomart.html", "gomart-presentation.html", "raisin-assets/assets/css/base.css",
    "raisin-assets/assets/js/main.js", "images/previews/R1.webp", "admin/index.html", "template.js",
    "assets/olx/olx_cover.png",
  ],
  excluded: [
    "t.html", "worker/src/index.ts", "portfolio27/src/shell.html", "portfolio27/build.mjs",
    ".cursor-tmp-visual.html", "assets/goplay/goplay_vid1.mp4", "README.md", "raisin-assets/COMMIT-PREP.md",
  ],
};
for (const [kind, paths] of Object.entries(cases)) {
  for (const path of paths) test(`${path} is ${kind}`, () => assert.equal(classify(path), kind));
}
test("a file no rule covers stops the build", () => {
  assert.throws(() => classify("brand-new.html"), /Unclassified: brand-new\.html/);
});
