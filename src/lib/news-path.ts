// Public aliases only. Existing posts, newsroom IDs and view counters keep their stored keys.
const legacySlugs = new Map([
  ["لطفا-تیتر-انگلیسی-مورد-نظر-خود-را-برای-ترجمه-ارسال-کنید-nw9", "شرکت-های-بیمه-اتکایی-در-ژاپن-nw9"],
  ["لوگوی-مونیخ-ری-munich-re-در-این-تصویر-که-در-تاریخ-۳-فوریه-۲۰۲۵-گرفته-شده-دیده-می-شود-رویترز-reuters-دادو-روویچ-dado-ruvic-تصویرسازی-خرید-حقوق-نشر-باز-شدن-در-برگه-جدید-nw7", "مونیخ-ری-در-سال-۲۰۲۷-nw7"],
]);
const storedSlugs = new Map([...legacySlugs].map(([old, current]) => [current, old]));

export function newsPath(slug: string): string {
  return `/news/${legacySlugs.get(slug) ?? slug}`;
}

export function storedNewsSlug(slug: string): string {
  return storedSlugs.get(slug) ?? slug;
}

export function legacyNewsRedirect(slug: string) {
  return legacySlugs.get(slug);
}
