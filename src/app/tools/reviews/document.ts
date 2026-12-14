import { createElement, type ReactNode } from "react";

// Reports are inert data, not raw HTML. Reject unexpected markup both on
// import and at render time; never pass arbitrary properties through to React.
const tags = new Set([
  "header", "div", "section", "h1", "h2", "h3", "p", "span", "small", "strong",
  "br", "details", "summary", "a", "ol", "ul", "li", "table", "thead", "tbody",
  "tr", "th", "td", "svg", "line", "text", "polyline", "circle", "rect",
]);
const classes = new Set([
  "eyebrow", "subtle", "pill", "grid", "card kpi", "value", "two",
  "card", "tablewrap", "note", "alert", "card history",
]);
const geometry = new Set([
  "viewBox", "x1", "x2", "y1", "y2", "x", "y", "width", "height",
  "rx", "points", "stroke-width", "cx", "cy", "r",
]);

function allowed(tag: string, name: string, value: string) {
  if (name === "class") return classes.has(value);
  if (name === "href" && tag === "a") {
    return value === "/tools/kpi-command" ||
      /^\/tools\/reviews\?month=\d{4}-(0[1-9]|1[0-2])&view=[a-z0-9-]{1,64}$/.test(value);
  }
  if (name === "role") return tag === "svg" && value === "img";
  if (name === "aria-label") return tag === "svg";
  if (name === "stroke" || name === "fill") return /^(none|#[a-f0-9]{6})$/i.test(value);
  if (name === "text-anchor") return /^(start|middle|end)$/.test(value);
  return geometry.has(name) && /^[0-9., \-]+$/.test(value);
}

export function renderReport(nodes: unknown): ReactNode {
  if (!Array.isArray(nodes)) throw new Error("Invalid report");
  return nodes.map((node, key): ReactNode => {
    if (typeof node === "string") return node;
    const { tag, attrs, children } = node;
    if (!tags.has(tag)) throw new Error("Unsupported report element");
    const props: Record<string, string | number> = { key };
    for (const [name, value] of Object.entries(attrs)) {
      if (typeof value !== "string" || !allowed(tag, name, value)) {
        throw new Error("Unsupported report attribute");
      }
      const prop = name === "class" ? "className" : name === "text-anchor" ? "textAnchor" :
        name === "stroke-width" ? "strokeWidth" : name;
      props[prop] = value;
    }
    return tag === "br" ? createElement(tag, props) : createElement(tag, props, renderReport(children));
  });
}
