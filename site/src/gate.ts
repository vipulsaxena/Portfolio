/** The password page shown in place of a locked page, at the same address. */
import heads from "../../.site/gate-heads.json";
import template from "./gate.html";

type Project = "raisin" | "olx" | "n26" | "portfolio27";
const HEADS: Record<string, string> = heads;

const TEXT: Record<Project, { page: string; deck: string }> = {
  raisin: {
    page: "The Raisin brand evolution case study is password-protected. Enter the password to continue.",
    deck: "The Raisin presentation is password-protected. Use the same password as the case study.",
  },
  olx: {
    page: "This OLX Ad Package case study is password-protected. Enter the password to continue.",
    deck: "The OLX presentation is password-protected. Use the same password as the case study.",
  },
  n26: {
    page: "This N26 case study is password-protected. Enter the password to continue.",
    deck: "The N26 presentation is password-protected. Use the same password as the case study.",
  },
  portfolio27: {
    page: "",
    deck: "This presentation is unlisted and password-protected. Enter the password to continue.",
  },
};
const PREVIEWS: Partial<Record<Project, { name: string; height: number }>> = {
  raisin: { name: "R", height: 356 },
  olx: { name: "OLX0", height: 360 },
  n26: { name: "N260", height: 360 },
};

function preview(project: Project): string {
  const set = PREVIEWS[project];
  if (!set) return "";
  const slides = [1, 2, 3].map((i) => {
    const file = `/images/previews/${set.name}${i}`;
    return `<div class="pw-preview__slide"><picture><source type="image/webp" srcset="${file}.webp"><img class="is-loaded" src="${file}.jpg" alt="" width="640" height="${set.height}" decoding="async" draggable="false"></picture></div>`;
  });
  return `<div class="pw-preview" aria-hidden="true"><div class="pw-preview__track">${slides.join("")}</div></div>`;
}

/** Null when the path is locked but is not one of the pages people visit. */
export function gatePage(path: string): Response | null {
  const head = HEADS[path];
  if (!head) return null;
  const project = path.match(/^(raisin|olx|n26|portfolio27)/)![1] as Project;
  const deck = project === "portfolio27" || path.includes("-presentation");
  const strip = preview(project);
  const slots: Record<string, string> = {
    HEAD: head,
    CARD: strip ? "pw-card pw-card--preview" : "pw-card",
    PREVIEW: strip,
    EYEBROW: deck ? "Protected presentation" : "Protected case study",
    DESCRIPTION: TEXT[project][deck ? "deck" : "page"],
  };
  const html = template.replace(/\{\{(\w+)\}\}/g, (_, name) => slots[name]);
  return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
}
