// Builds css/tailwind-case.css for the case-study pages that used the
// Tailwind Play CDN (cdn.tailwindcss.com). Same theme as their inline config.
// Rebuild after changing classes in those pages:
//   npx tailwindcss@3 -c tools/tailwind/tailwind.config.js -i tools/tailwind/input.css -o css/tailwind-case.css --minify
module.exports = {
  content: [
    "./goplay.html",
    "./instalively.html",
    "./silent-ninja-redesign.html",
    "./template.js",
  ],
  theme: {
    extend: {
      colors: {
        base: "#ffffff", elev: "#f7f7f7", card: "#ffffff", line: "#e7e7e7",
        ink: "#262626", mute: "#6e6e6e", accent: "#ffda08", accink: "#262626",
      },
      fontFamily: { sans: ["Inter", "system-ui", "sans-serif"] },
      borderRadius: { "2xl": "1.25rem", "3xl": "1.75rem" },
      maxWidth: { content: "80rem" },
    },
  },
};
