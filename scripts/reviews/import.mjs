// Usage (Node 24): node scripts/reviews/import.mjs <private-folder> [--publish]
// Dry runs need no credentials. Publishing is insert-only, in one transaction.
import { JSDOM } from "jsdom";
import postgres from "postgres";
import { renderReport } from "../../src/app/tools/reviews/document.ts";
import { prepareReviews } from "./prepare.mjs";

function encode(node) {
  if (node.nodeType === 3) return node.nodeValue;
  if (node.nodeType !== 1) throw new Error("Unexpected document node");
  return {
    tag: node.localName,
    attrs: Object.fromEntries([...node.attributes].map(({ name, value }) => [name, value])),
    children: [...node.childNodes].map(encode),
  };
}

const [dir, mode] = process.argv.slice(2);
if (!dir || (mode && mode !== "--publish")) throw new Error("Expected a review package path and optional --publish");

const rows = prepareReviews(dir).map(({ html, ...meta }) => {
  const content = [...JSDOM.fragment(html).childNodes].map(encode);
  renderReport(content);
  return { ...meta, content };
});
console.log("Validated reports:", rows.length);

if (mode === "--publish") {
  if (!process.env.DATABASE_URL) throw new Error("Missing database configuration");
  const db = postgres(process.env.DATABASE_URL, { prepare: false, max: 1, ssl: "require" });
  try {
    await db.begin(async tx => {
      for (const row of rows) {
        const inserted = await tx`
          insert into t1f_reviews.reports (month, slug, label, content)
          values (${row.month}, ${row.slug}, ${row.label}, ${tx.json(row.content)})
          returning content = ${tx.json(row.content)}::jsonb as matches`;
        if (!inserted[0]?.matches) throw new Error();
      }
    });
    console.log("Saved and verified reports:", rows.length);
  } catch {
    // Database diagnostics can include row data.
    console.error("Import failed. Check the target, schema and existing months.");
    process.exitCode = 1;
  } finally {
    await db.end();
  }
}
