import { readFileSync } from "node:fs";
import { join } from "node:path";
import { JSDOM } from "jsdom";

// Convert the approved catch-up package in memory. Never copy the source
// directory, evidence exports, or rendered documents into the public repo.
function readReview(dir, file) {
  const doc = JSDOM.fragment(readFileSync(join(dir, file), "utf8"));
  const main = doc.querySelector("main");
  if (!main?.querySelector("header h1")) throw new Error("Missing review header");

  // The workspace supplies navigation, print controls and audience context.
  main.querySelectorAll("nav, footer, script, style, button").forEach((el) => el.remove());
  for (const pill of main.querySelectorAll("header .pill")) {
    if (pill.textContent.trim() === "Private draft") pill.remove();
  }
  const subtitle = main.querySelector("header .subtle");
  if (subtitle?.textContent.startsWith("Separate manager audience · ")) {
    const text = subtitle.textContent.slice("Separate manager audience · ".length);
    subtitle.textContent = text.charAt(0).toUpperCase() + text.slice(1);
  }
  for (const p of main.querySelectorAll("p")) {
    if (p.textContent.startsWith("The adjacent JSON archive") ||
        p.querySelector('a[href$=".md"], a[href^="history/"]')) {
      p.remove();
      continue;
    }
    if (p.lastChild?.nodeType === 3) {
      p.lastChild.nodeValue = p.lastChild.nodeValue.replace(/ This run only read the results\.$/, "");
    }
  }
  for (const el of main.querySelectorAll("[style]")) {
    el.removeAttribute("style");
  }
  for (const a of main.querySelectorAll("a")) {
    const target = a.getAttribute("href") ?? "";
    if (/^https:\/\/ae-kpi-command-center\.[a-z0-9-]+\.chatgpt\.site\/$/.test(target)) {
      a.setAttribute("href", "/tools/kpi-command");
    } else if (!target.startsWith("reps/")) {
      throw new Error("Unknown link in review");
    }
  }
  return main;
}

export function prepareReviews(dir) {
  const reviews = [];
  const slugs = new Map();
  function add(month, slug, label, main) {
    if (!label || !/^[a-z][a-z0-9-]*$/.test(slug) ||
        reviews.some((r) => r.month === month && r.slug === slug)) {
      throw new Error("Missing or duplicate review identity");
    }
    if (main.querySelector('a[href^="reps/"]')) throw new Error("Unresolved rep link");
    reviews.push({ month, slug, label, html: main.innerHTML.trim() });
  }

  for (const [month, folder, file] of [
    ["2026-11", "november", "manager-overview.html"],
    ["2026-10", "october", "manager-october.html"],
  ]) {
    const manager = readReview(dir, file);
    const links = manager.querySelectorAll('a[href^="reps/"]');
    if (links.length !== 9) throw new Error("Incomplete rep roster");
    for (const link of links) {
      const path = link.getAttribute("href");
      const match = /^reps\/([a-z]+)\/([a-z][a-z0-9-]*)\.html$/.exec(path);
      if (match?.[1] !== folder) throw new Error("Invalid rep brief path");
      const slug = match[2];
      const label = link.textContent.trim();
      const rep = readReview(dir, path);
      if (rep.querySelector("h1").textContent.split(" · ")[0] !== label ||
          (slugs.has(label) && slugs.get(label) !== slug)) {
        throw new Error("Rep brief does not match roster");
      }
      slugs.set(label, slug);
      add(month, slug, label, rep);
      link.setAttribute("href", `/tools/reviews?month=${month}&view=${slug}`);
    }
    add(month, "manager", "Manager overview", manager);
  }

  // September is a single historical document. Keep its common source notes
  // with each original section, and don't assume the newer roster applies.
  const archive = readReview(dir, "history/september-reps.html");
  const sections = archive.querySelectorAll(":scope > .history");
  if (sections.length !== 7) throw new Error("Incomplete September archive");
  sections.forEach((section, index) => {
    const label = section.querySelector("h2").textContent.trim();
    const rep = archive.cloneNode(true);
    rep.querySelectorAll(":scope > .history").forEach((el, i) => {
      if (i !== index) el.remove();
    });
    add("2026-09", slugs.get(label) ?? label.toLowerCase(), label, rep);
  });
  add("2026-09", "manager", "Manager overview", readReview(dir, "history/september-manager.html"));
  return reviews;
}
