import { Clock, Flame } from "lucide-react";
import SmartImage from "./smart-image";
import styles from "./top-news-strip.module.css";
import type { HomePost } from "@/lib/home-data";
import { faRelativeTime } from "@/lib/post-format";

interface Props {
  breaking: HomePost[];
  hero: HomePost | null;
}

export default function TopNewsStrip({ breaking, hero }: Props) {
  if (!hero && breaking.length === 0) return null;

  return (
    <section className="bg-white border-b border-zinc-200">
      <div className="max-w-[1440px] mx-auto px-4 lg:px-6 pb-8 sm:pb-6 pt-2.5">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-[19px] sm:gap-6">
          {/* Breaking headlines list (left side on desktop) */}
          <div className={`${hero ? "lg:col-span-6 order-2 lg:order-2" : "lg:col-span-12 order-2 lg:order-1"} ${styles.refSection}`}>
            <div className="flex items-center gap-3 mb-4">
              <div className="breaking-badge">
                <span className="live-dot"></span>
                TOP NEWS
              </div>
              <div className="hidden sm:flex items-center gap-2 text-xs text-zinc-500">
                <Flame className="w-3.5 h-3.5 text-red-500" />
                <span>اخبار فوری · لحظه به لحظه</span>
              </div>
              <div className="flex-1 h-px bg-gradient-to-l from-zinc-200 to-transparent"></div>
            </div>

            {/* Mobile reference cards (photo right, title top, category badge
                bottom-left, clock+time bottom-right). Tailwind classes below
                carry the desktop values; the mobile reference-exact values
                live in top-news-strip.module.css under @media <640px, keyed
                by refCard/refThumb/refBody/refTitle/refMeta/refBadge. */}
            <div className={`-mx-2 flex flex-col sm:mx-0 ${styles.refList}`}>
              {breaking.map((item) => (
                <a
                  key={item.id}
                  href={item.href ?? undefined}
                  className={`group flex items-stretch overflow-hidden rounded-[14px] bg-white shadow-[0_2px_8px_rgba(0,0,0,0.08)] transition-shadow hover:shadow-[0_4px_14px_rgba(0,0,0,0.12)] ${styles.refCard}`}
                >
                  {/* Photo — right side (first child in RTL flow). 165x110
                      (3:2) landscape frame, cover-filled */}
                  <div
                    className={`mt-[7px] mb-[18px] mr-[7px] w-[165px] h-[110px] shrink-0 overflow-hidden rounded-[8px] bg-zinc-100 max-[400px]:w-[132px] max-[400px]:h-[88px] ${styles.refThumb}`}
                  >
                    <SmartImage
                      src={item.imageUrl}
                      alt={item.imageAlt}
                      ratio="auto"
                      category={item.categoryKey}
                      sizes="165px"
                      className={`!w-full !h-full ${styles.cardImg}`}
                    />
                  </div>

                  {/* Text — headline pinned to the TOP; bottom row pinned to
                      the bottom: clock + relative time beside the photo
                      (clock rightmost), category badge (#C9CDCE)
                      bottom-left */}
                  <div className={`flex min-w-0 flex-1 flex-col pt-[13px] pb-[18px] pl-[10px] pr-[10px] ${styles.refBody}`}>
                    <h3 className={`line-clamp-2 text-right font-bold text-[18px] leading-[32px] text-[#263C5A] group-hover:text-[#263C5A] transition-colors ${styles.refTitle}`}>
                      {item.title}
                    </h3>
                    <div className="mt-auto flex items-center justify-between gap-3">
                      <span className={`flex shrink-0 items-center gap-1.5 text-[13px] leading-[18px] text-zinc-400 ${styles.refMeta}`}>
                        <Clock className="h-[17px] w-[17px] shrink-0" strokeWidth={1.8} />
                        <time dateTime={item.publishedAt} className="tabular-nums">
                          {item.publishedAt ? faRelativeTime(new Date(item.publishedAt)) : item.date}
                        </time>
                      </span>
                      {item.category ? (
                        <span className={`shrink-0 rounded-[8px] bg-[#C9CDCE] px-[10px] py-[11px] text-[13px] font-bold leading-[16px] text-white ${styles.refBadge}`}>
                          {item.category}
                        </span>
                      ) : null}
                    </div>
                  </div>
                </a>
              ))}
            </div>
          </div>

          {/* Featured photo (right side on desktop) */}
          {hero && (
            <div className="lg:col-span-6 order-1 lg:order-1">
              {/* Hero card — white reference card on sm+ (unchanged).
                  On mobile only, a flat Entekhab-style lead story via the
                  scoped `flatRoot` modifier (see top-news-strip.module.css).
                  Same site font (IRANSans), inset photo with sharp 90° corners. */}
              <a
                href={hero.href ?? undefined}
                className={`flex relative flex-col overflow-hidden rounded-[14px] border border-[#ECECF0] bg-white ${styles.flatRoot}`}
              >
                {/* Photo — inset inside the card, sharp 90° corners */}
                <div className={`p-2.5 sm:p-3 shrink-0 ${styles.imgWrap}`}>
                  <div className="relative">
                    <SmartImage
                      src={hero.imageUrl}
                      alt={hero.imageAlt}
                      ratio="auto"
                      category={hero.categoryKey}
                      priority
                      sizes="(min-width: 1440px) 658px, (min-width: 1024px) calc(50vw - 62px), (min-width: 640px) calc(100vw - 58px), calc(100vw - 20px)"
                      className={`aspect-video w-full ${styles.heroImg}`}
                    />

                    {/* «ویژه» badge — top-right of the photo, small size */}
                    <span
                      className={`absolute top-2 right-2 sm:top-2.5 sm:right-2.5 lg:top-3 lg:right-3 bg-[#E00018] text-white text-[12px] sm:text-[13px] lg:text-[15px] font-bold leading-[16px] sm:leading-[18px] lg:leading-[20px] px-2 sm:px-2.5 lg:px-3.5 py-0.5 sm:py-1 rounded-[5px] sm:rounded-[6px] lg:rounded-[7px] ${styles.heroBadge}`}
                    >
                      ویژه
                    </span>
                  </div>
                </div>

                {/* Text body */}
                <div className={`flex flex-1 flex-col px-4 sm:px-5 lg:px-6 pb-3 sm:pb-3.5 ${styles.txtBody}`}>
                  {/* روتیتر — only when the post actually has one (mobile variant).
                      null / undefined / empty / whitespace-only are treated as empty. */}
                  {hero.kicker?.trim() ? <div className={styles.rutitr}>{hero.kicker}</div> : null}
                  <h2
                    className={`mt-1 sm:mt-2 text-[18px] font-bold leading-[29px] text-[#263C5A] line-clamp-3 ${styles.heroTitle}`}
                  >
                    {hero.title}
                  </h2>
                  <p
                    className={`mt-1.5 sm:mt-2 text-[13px] font-light leading-[25px] text-[#77777F] line-clamp-4 ${styles.heroLead}`}
                  >
                    {hero.lead}
                  </p>
                  {/* Date + clock — pinned bottom-left (time added on mobile variant only) */}
                  <time
                    dateTime={hero.publishedAt}
                    className={`mt-auto flex items-center justify-end gap-1.5 lg:gap-2 pt-3 lg:pt-4 text-[12px] lg:text-[14px] text-zinc-400 ${styles.heroMeta}`}
                  >
                    <Clock className="w-[15px] h-[15px] lg:w-[17px] lg:h-[17px] shrink-0" strokeWidth={1.5} />
                    <span className="tabular-nums">{hero.date}</span>
                    <span className={`tabular-nums ${styles.metaTime}`}>{hero.time}</span>
                  </time>
                </div>
              </a>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
