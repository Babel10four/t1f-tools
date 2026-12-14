import { sql } from "drizzle-orm";
import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { getSessionPayload } from "@/lib/auth/session-server";

type Report = { month: string; slug: string; label: string; content: unknown };
export type ReviewQuery = { month?: string | string[]; view?: string | string[] };

export async function loadLibrary(query: ReviewQuery) {
  // Layout checks alone don't protect server component data requests.
  if (!(await getSessionPayload())) redirect("/login?next=%2Ftools%2Freviews");

  // Preview deployments may share the database, but not the production audience.
  if (process.env.VERCEL_ENV && process.env.VERCEL_ENV !== "production") return null;

  const month = typeof query.month === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(query.month)
    ? query.month : null;
  const view = typeof query.view === "string" && /^[a-z0-9-]{1,64}$/.test(query.view)
    ? query.view : null;
  try {
    // Fetch just navigation metadata and the one requested document, never
    // the entire library. The newest published month is the default.
    const rows = await getDb().execute<Report>(sql`
      select month, slug, label,
        case when month = coalesce(${month}::text, max(month) over ())
          and slug = ${view} then content end as content
      from t1f_reviews.reports
      order by month desc, label
    `);
    if (!rows.length) return null;
    const current = month ?? rows[0].month;
    const roster = rows.filter(row => row.month === current);
    return {
      current, view,
      months: [...new Set(rows.map(row => row.month))],
      roster: roster.filter(row => row.slug !== "manager"),
      selected: roster.find(row => row.slug === view),
    };
  } catch {
    console.error("Monthly reviews unavailable");
    return null;
  }
}
