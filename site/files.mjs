/**
 * The only list of what is public, what needs the password, and what is never
 * published. Used by the build and by the Worker. First match wins.
 */
const RULES = [
  ["excluded", [
    /(^|\/)\./,
    /^(docs|site|worker|tools|sourcemaps|node_modules)\//,
    /^(package(-lock)?\.json|pnpm-lock\.yaml|CNAME|t\.html|template(-2)?\.html)$/,
    /\.md$/,
    /^portfolio27\/(src|qa|design)\//,
    /^portfolio27\/build/,
    /^raisin-assets\/(scripts|review-screenshots)\//,
    // Unused originals over Cloudflare's 25 MiB limit; pages use assets/goplay/opt/.
    /^assets\/goplay\/(goplay_vid1|details_page)\.mp4$/,
  ]],
  ["public", [
    // GoMart is public and shares these two folders with Raisin.
    /^raisin-assets\/assets\/(css|js)\//,
    // The picture LinkedIn, Slack and others show for an OLX link.
    /^assets\/olx\/olx_cover\.png$/,
  ]],
  ["locked", [
    /^(raisin|olx|n26)(-presentation)?\.html$/,
    /^(portfolio27|raisin-assets|admin\/prototypes)\//,
    /^assets\/(olx|n26)\//,
    /^js\/(raisin-present|olx-web|n26-web)\.js$/,
    /^js\/locked\//,
  ]],
  ["public", [
    /^(admin|css|fonts|gomart-assets|images|js|present)\//,
    /^assets\/(gomart|goplay|instalively|silent-ninja)\//,
    /^(404|about|gomart|gomart-presentation|goplay|index|instalively|pinterest-7b452|present|silent-ninja-redesign)\.html$/,
    /^(fav\.png|Instalively_web_tutoria\.pdf|robots\.txt|sitemap\.xml|template\.js|_headers)$/,
  ]],
];

/** @param {string} path repo path, no leading slash @returns {"public" | "locked" | "excluded"} */
export function classify(path) {
  for (const [kind, patterns] of RULES) {
    if (patterns.some((re) => re.test(path))) return kind;
  }
  throw new Error(`Unclassified: ${path}. Add it to site/files.mjs.`);
}
