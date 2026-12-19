"use client";

import { useEffect, useRef, useState } from "react";
import { commodityPrices, CommodityPrice } from "@/lib/news-data";
import { TrendingUp, TrendingDown, Activity } from "lucide-react";

const POLL_INTERVAL_MS = 15_000;

const marketClock = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Tehran",
  weekday: "short",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

export function isMarketOpen(now: Date): boolean {
  const parts = marketClock.formatToParts(now);
  const part = (type: string) => parts.find((p) => p.type === type)?.value;
  const minutes = Number(part("hour")) * 60 + Number(part("minute"));
  return ["Sat", "Sun", "Mon", "Tue", "Wed"].includes(part("weekday") ?? "")
    && minutes >= 9 * 60 && minutes < 12 * 60 + 30;
}

function toFaDigits(s: string | number): string {
  return String(s).replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[+d]);
}

function isIconUrl(icon: string): boolean {
  return /^(https?:)?\/\//i.test(icon) || icon.startsWith("/");
}

function CommodityIcon({ icon, alt }: { icon: string; alt: string }) {
  const src = isIconUrl(icon) ? icon : `/icons/commodities/${icon}.svg`;
  return (
    <img
      src={src}
      alt={alt}
      width={44}
      height={44}
      loading="lazy"
      decoding="async"
      className="w-10 h-10 sm:w-11 sm:h-11 rounded-lg object-contain bg-white ring-1 ring-black/10 shadow-sm flex-shrink-0"
    />
  );
}

export default function CommodityTicker() {
  const [marketOpen, setMarketOpen] = useState<boolean | null>(null);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const update = () => {
      clearTimeout(timer);
      setMarketOpen(isMarketOpen(new Date()));
      timer = setTimeout(update, 60_000 - (Date.now() % 60_000));
    };
    update();
    window.addEventListener("focus", update);
    document.addEventListener("visibilitychange", update);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("focus", update);
      document.removeEventListener("visibilitychange", update);
    };
  }, []);
  const [prices, setPrices] = useState<CommodityPrice[]>(commodityPrices);
  const [dragging, setDragging] = useState(false);
  const trackRef = useRef<HTMLDivElement>(null);
  const offsetRef = useRef(0);
  const halfRef = useRef(0);
  const draggingRef = useRef(false);
  const hoverRef = useRef(false);
  const lastXRef = useRef<number | null>(null);

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    const ro = new ResizeObserver(() => {
      halfRef.current = track.scrollWidth / 2;
    });
    ro.observe(track);
    halfRef.current = track.scrollWidth / 2;

    let raf = 0;
    let last = performance.now();
    const tick = (t: number) => {
      const dt = Math.min(t - last, 100);
      last = t;
      const half = halfRef.current;
      if (half > 0) {
        if (!draggingRef.current && !hoverRef.current) {
          // same speed as the old CSS animation: one loop per 50s
          offsetRef.current += (half / 50000) * dt;
        }
        const x = ((offsetRef.current % half) + half) % half;
        track.style.transform = `translateX(${x}px)`;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, []);

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    draggingRef.current = true;
    setDragging(true);
    lastXRef.current = e.clientX;
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current || lastXRef.current === null) return;
    offsetRef.current += e.clientX - lastXRef.current;
    lastXRef.current = e.clientX;
  };
  const onPointerEnd = () => {
    draggingRef.current = false;
    setDragging(false);
    lastXRef.current = null;
  };

  useEffect(() => {
    let timer: number | undefined;
    let pending: AbortController | undefined;

    const load = async () => {
      if (document.hidden || pending) return;
      const request = new AbortController();
      pending = request;
      // Allow the price service its 20s timeout plus network time.
      const timeout = window.setTimeout(() => request.abort(), 25_000);
      try {
        const res = await fetch("/api/prices", {
          cache: "no-store",
          signal: request.signal,
        });
        if (!res.ok) return;
        const data = await res.json();
        if (request.signal.aborted) return;
        if (Array.isArray(data?.prices) && data.prices.length > 0) {
          setPrices(data.prices);
        }
      } catch {
        // Keep the latest prices if the request fails or is cancelled.
      } finally {
        window.clearTimeout(timeout);
        if (pending === request) pending = undefined;
      }
    };

    const stop = () => {
      window.clearInterval(timer);
      timer = undefined;
      pending?.abort();
      pending = undefined;
    };
    const sync = () => {
      if (document.hidden) return stop();
      if (timer !== undefined) return;
      timer = window.setInterval(load, POLL_INTERVAL_MS);
      void load();
    };

    document.addEventListener("visibilitychange", sync);
    window.addEventListener("pagehide", stop);
    window.addEventListener("pageshow", sync);
    sync();
    return () => {
      document.removeEventListener("visibilitychange", sync);
      window.removeEventListener("pagehide", stop);
      window.removeEventListener("pageshow", sync);
      stop();
    };  }, []);

  const display = [...prices, ...prices];

  return (
    <div className="bg-white border-b border-zinc-200 overflow-hidden ticker-pause relative">
      {/* subtle gradient fade on edges */}
      <div className="absolute right-0 top-0 bottom-0 w-12 bg-gradient-to-l from-white to-transparent z-10 pointer-events-none"></div>
      <div className="absolute left-0 top-0 bottom-0 w-12 bg-gradient-to-r from-white to-transparent z-10 pointer-events-none"></div>

      <div className="max-w-[1440px] mx-auto px-4 lg:px-6">
        <div className="flex items-stretch">
          {/* Right label - sticky */}
          <div className="flex items-center gap-2 flex-shrink-0 pl-4 py-1.5 border-l border-zinc-200">
            <div className="w-7 h-7 rounded-md bg-gradient-to-br from-zinc-900 to-petro-black flex items-center justify-center">
              <Activity className="w-3.5 h-3.5 text-blue-400" />
            </div>
            <div className="leading-tight">
              <div className="text-[10px] text-zinc-500 font-bold flex items-center gap-1" style={{ visibility: marketOpen === null ? "hidden" : "visible" }}>
                <span className={marketOpen ? "live-dot" : "w-1.5 h-1.5 rounded-full bg-zinc-400"}></span>
                <span dir={marketOpen ? "rtl" : "ltr"}>{marketOpen ? "بازار زنده" : "Market Closed"}</span>
              </div>
              <div className="text-[9px] text-zinc-400">Real-time</div>
            </div>
          </div>

          {/* Scrolling prices */}
          <div
            className={`flex-1 overflow-hidden relative py-1.5 select-none ${
              dragging ? "cursor-grabbing" : "cursor-grab"
            }`}
            style={{ touchAction: "pan-y" }}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerEnd}
            onPointerCancel={onPointerEnd}
            onPointerEnter={(e) => {
              if (e.pointerType === "mouse") hoverRef.current = true;
            }}
            onPointerLeave={(e) => {
              if (e.pointerType === "mouse") hoverRef.current = false;
            }}
          >
            <div
              ref={trackRef}
              className="flex gap-1 w-max items-center will-change-transform"
            >
              {display.map((item, i) => (
                <div
                  key={i}
                  className="flex items-center gap-3 whitespace-nowrap px-4 border-l border-zinc-100 first:border-l-0 group"
                >
                  {/* Real commodity icon */}
                  <CommodityIcon icon={item.icon} alt={item.name} />
                  <div className="leading-tight">
                    <div className="text-xs font-bold text-zinc-900 group-hover:text-blue-700 transition-colors">
                      {item.name}
                    </div>
                    <div className="text-[10px] text-zinc-500">{item.nameFa}</div>
                  </div>
                  <div className="leading-tight text-left">
                    <div className="text-sm font-bold text-zinc-900 tabular-nums">
                      {item.price}{" "}
                      <span className="text-[9px] font-normal text-zinc-500">ریال</span>
                    </div>
                    <div
                      className={`text-[11px] font-semibold tabular-nums flex items-center gap-0.5 ${
                        item.up ? "text-up" : "text-down"
                      }`}
                    >
                      {item.up ? (
                        <TrendingUp className="w-3 h-3" />
                      ) : (
                        <TrendingDown className="w-3 h-3" />
                      )}
                      {item.changePercent}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Left: live time */}
          <div className="hidden md:flex items-center gap-2 flex-shrink-0 pr-4 py-1.5 border-r border-zinc-200">
            <div className="leading-tight text-left">
              <div className="text-[10px] uppercase text-zinc-500 font-bold">
                به‌روزرسانی
              </div>
              <div className="text-xs font-bold text-zinc-800 tabular-nums" suppressHydrationWarning>
                {toFaDigits(new Date().toLocaleTimeString("fa-IR", { timeZone: "Asia/Tehran" }))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
