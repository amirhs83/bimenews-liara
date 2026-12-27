// Category and related-news cards share a 1440px container and a 1/2/4-column grid.
// Account for horizontal padding, gaps and the card borders at each breakpoint.
export const newsGridSizes =
  "(min-width: 1440px) 331px, (min-width: 1024px) calc(25vw - 29px), (min-width: 640px) calc(50vw - 28px), calc(100vw - 34px)";

// A failed thumbnail must never be replaced by a different photo or an uncropped
// parent. Only small, public files from our own media bucket can be retried directly.
export function canRetryPublicImage(image: { url: string; size: number } | null) {
  return !!image && image.size > 0 && image.size <= 512 * 1024 &&
    /^https:\/\/c267562\.parspack\.net\/[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}\.(?:jpe?g|png|webp|avif)$/i.test(image.url);
}
