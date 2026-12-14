import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { rateLimit, getClientIp } from "@/lib/rate-limit";
import { recordView } from "@/lib/record-view";
import { storedNewsSlug } from "@/lib/news-path";

export const runtime = "nodejs";

type Ctx = { params: Promise<{ slug: string }> };

// POST /api/view/[slug] — public view counter (pinged once per page view from the client)
// Abuse protection: global per-IP cap + one counted view per (IP, slug) per hour.
export async function POST(req: Request, { params }: Ctx) {
  const slug = storedNewsSlug((await params).slug);
  const ip = getClientIp(req);

  const global = rateLimit(`view:${ip}`, 60, 60_000);
  if (!global.success) {
    return NextResponse.json(
      { ok: false, error: "rate_limited" },
      { status: 429 }
    );
  }

  const result = await recordView(db.post, slug, () =>
    rateLimit(`view:${ip}:${slug}`, 1, 60 * 60_000).success,
  );
  if (!result) return NextResponse.json({ ok: false }, { status: 404 });
  return NextResponse.json({ ok: true, ...result });
}
