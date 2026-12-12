import { z } from "zod";
import { db } from "@/lib/db";
import { requireAdmin, isErrorResponse } from "@/lib/security";
import { CategoryTransferError, previewCategoryTransfer, transferCategoryPosts } from "@/lib/category-transfer";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const pair = z.object({ sourceId: z.string().min(1).max(100), targetId: z.string().min(1).max(100) });
const confirmation = pair.extend({ revision: z.string().regex(/^[a-f0-9]{64}$/) });
const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

function failure(error: unknown) {
  if (error instanceof CategoryTransferError) return reply({ ok: false, error: error.message }, error.status);
  if (error && typeof error === "object" && "code" in error && error.code === "P2034") {
    return reply({ ok: false, error: "هم‌زمان خبرها تغییر کرده‌اند؛ دوباره بررسی و تأیید کنید" }, 409);
  }
  return reply({ ok: false, error: "انتقال انجام نشد؛ دوباره وضعیت دسته‌بندی‌ها را بررسی کنید" }, 500);
}

export async function GET(req: Request) {
  const guard = await requireAdmin(req);
  if (isErrorResponse(guard)) return guard.response;
  const parsed = pair.safeParse(Object.fromEntries(new URL(req.url).searchParams));
  if (!parsed.success) return reply({ ok: false, error: "مبدأ و مقصد را انتخاب کنید" }, 400);
  try {
    const preview = await db.$transaction(tx => previewCategoryTransfer(tx, parsed.data.sourceId, parsed.data.targetId), { isolationLevel: "RepeatableRead" });
    return reply({ ok: true, preview });
  } catch (error) { return failure(error); }
}

export async function POST(req: Request) {
  const guard = await requireAdmin(req);
  if (isErrorResponse(guard)) return guard.response;
  const parsed = confirmation.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return reply({ ok: false, error: "ابتدا تعداد خبرها را بررسی و انتقال را تأیید کنید" }, 400);
  try {
    const { sourceId, targetId, revision } = parsed.data;
    const result = await db.$transaction(tx => transferCategoryPosts(tx, sourceId, targetId, revision), {
      isolationLevel: "Serializable", timeout: 15000,
    });
    return reply({ ok: true, transferred: result.total });
  } catch (error) { return failure(error); }
}
