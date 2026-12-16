import { getSessionPayload } from "@/lib/auth/session-server";

const headers = {
  "Cache-Control": "private, no-store",
  "Referrer-Policy": "no-referrer",
};

// Only ever send the browser to the published guide root. In particular,
// never carry a deal URL, search parameters or a user-supplied destination.
export async function GET() {
  if (!(await getSessionPayload())) {
    return new Response(null, {
      status: 303,
      headers: { ...headers, Location: "/login?next=%2Ftools%2Flender-call-guide" },
    });
  }

  const url = process.env.T1F_LENDER_CALL_GUIDE_URL?.trim();
  if (!url || !/^https:\/\/t1f-lender-call-guide\.[a-z0-9-]+\.chatgpt\.site\/?$/.test(url)) {
    return new Response("The Lender Call Guide is unavailable. Return to the Tool Hub and try again later.", {
      status: 503,
      headers,
    });
  }
  return new Response(null, { status: 303, headers: { ...headers, Location: url } });
}
