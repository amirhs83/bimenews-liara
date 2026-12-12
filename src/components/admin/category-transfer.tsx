"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";

type Category = { id: string; name: string };
type Preview = { source: Category; target: Category; revision: string; total: number; published: number; draft: number; scheduled: number };

export default function CategoryTransfer({ categories, onTransferred }: { categories: Category[]; onTransferred: () => void }) {
  const [sourceId, setSource] = useState("");
  const [targetId, setTarget] = useState("");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function run(confirm: boolean) {
    if (busy || (confirm && !preview)) return;
    setBusy(true); setMessage("");
    try {
      const path = "/api/admin/categories/transfer";
      const res = confirm
        ? await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ sourceId, targetId, revision: preview!.revision }) })
        : await fetch(`${path}?${new URLSearchParams({ sourceId, targetId })}`, { cache: "no-store" });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || "بررسی انتقال ناموفق بود");
      if (confirm) {
        setPreview(null);
        const text = `${data.transferred.toLocaleString("fa-IR")} پست منتقل شد؛ تاریخ و محتوای خبرها حفظ شد.`;
        setMessage(text); toast.success(text); onTransferred();
      } else setPreview(data.preview);
    } catch (error) {
      setPreview(null);
      setMessage(error instanceof Error ? error.message : "ارتباط برقرار نشد؛ دوباره بررسی کنید");
    } finally { setBusy(false); }
  }

  return (
    <section className="bg-white border border-zinc-200 rounded-xl p-4 mb-5" aria-labelledby="category-transfer-heading">
      <h2 id="category-transfer-heading" className="font-bold text-zinc-900 mb-2">انتقال گروهی پست‌ها</h2>
      <p className="text-sm text-zinc-600 leading-7 mb-3">
        همهٔ پست‌های مبدأ به مقصد منتقل می‌شوند. تاریخ انتشار و ویرایش، محتوا، تصاویر و جایگاه صفحهٔ اصلی تغییر نمی‌کنند؛ ترتیب زمانی خبرها حفظ می‌شود.
        دسته‌های دیگر هر پست و خود دستهٔ مبدأ حذف نمی‌شوند.
      </p>
      <div className="flex flex-col sm:flex-row gap-3 sm:items-end">
        <label className="flex-1 text-sm">از دسته‌بندی
          <select value={sourceId} disabled={busy} onChange={e => { setSource(e.target.value); setPreview(null); setMessage(""); }} className="block w-full mt-1 rounded-md border border-zinc-300 bg-white p-2">
            <option value="">انتخاب مبدأ</option>
            {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
        <label className="flex-1 text-sm">به دسته‌بندی
          <select value={targetId} disabled={busy} onChange={e => { setTarget(e.target.value); setPreview(null); setMessage(""); }} className="block w-full mt-1 rounded-md border border-zinc-300 bg-white p-2">
            <option value="">انتخاب مقصد</option>
            {categories.filter(c => c.id !== sourceId).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
        <button type="button" disabled={busy || !sourceId || !targetId || sourceId === targetId} onClick={() => run(false)} className="rounded-lg bg-blue-600 text-white px-4 py-2 text-sm font-bold disabled:opacity-50">بررسی تعداد پست‌ها</button>
      </div>
      {preview && (
        <div className="mt-4 border border-blue-100 rounded-lg bg-blue-50 p-3 text-sm leading-7">
          <p>انتقال {preview.total.toLocaleString("fa-IR")} پست از «{preview.source.name}» به «{preview.target.name}»</p>
          <p>{preview.published.toLocaleString("fa-IR")} منتشرشده، {preview.draft.toLocaleString("fa-IR")} پیش‌نویس و {preview.scheduled.toLocaleString("fa-IR")} زمان‌بندی‌شده؛ وضعیت انتشار آن‌ها تغییر نمی‌کند.</p>
          <div className="flex gap-3 mt-2">
            <button type="button" disabled={busy || preview.total === 0} onClick={() => run(true)} className="rounded-lg bg-blue-600 text-white px-4 py-2 font-bold disabled:opacity-50">تأیید و انتقال</button>
            <button type="button" disabled={busy} onClick={() => setPreview(null)}>انصراف</button>
          </div>
        </div>
      )}
      <div role="status" aria-live="polite" className="text-sm mt-2">
        {busy ? <span className="inline-flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin" />در حال بررسی درخواست…</span> : message}
      </div>
    </section>
  );
}
