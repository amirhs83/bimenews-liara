"use client";

import { useState } from "react";
import Image from "next/image";

type Ratio = "16x9" | "4x3" | "1x1" | "auto";

interface SmartImageProps {
  src?: string;
  alt: string;
  ratio?: Ratio;
  category?: string;
  className?: string;
  priority?: boolean;
  eager?: boolean; // force eager loading even if not priority
  sizes?: string;
  retryPublicImage?: boolean;
}

const ratioClasses: Record<Ratio, string> = {
  "16x9": "aspect-[16/9]",
  "4x3": "aspect-[4/3]",
  "1x1": "aspect-square",
  auto: "",
};

const DEFAULT_SIZES = "(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 680px";

function NewsImage({
  src, alt, priority, eager, sizes, retryPublicImage,
}: SmartImageProps & { src: string }) {
  const [state, setState] = useState<"loading" | "loaded" | "failed">("loading");
  const [direct, setDirect] = useState(false);

  // Keep the frame empty on failure. Never substitute a different photograph.
  if (state === "failed") return null;

  return (
    <>
      {state === "loading" && !priority && (
        <div className="absolute inset-0 bg-gradient-to-br from-zinc-200 via-zinc-100 to-zinc-200 animate-pulse" />
      )}
      <div
        className={`w-full h-full transition-opacity duration-300 ${
          state === "loaded" || priority ? "opacity-100" : "opacity-0"
        }`}
      >
        <Image
          key={direct ? "direct" : "optimized"}
          src={src}
          alt={alt}
          fill
          sizes={sizes}
          priority={priority || eager}
          fetchPriority={priority ? "high" : undefined}
          unoptimized={direct}
          referrerPolicy={direct ? "no-referrer" : undefined}
          onLoad={() => setState("loaded")}
          onError={() => {
            if (retryPublicImage && !direct) setDirect(true);
            else setState("failed");
          }}
          className="w-full h-full object-contain transition-transform duration-300"
        />
      </div>
    </>
  );
}

export default function SmartImage({
  src,
  alt,
  ratio = "16x9",
  className = "",
  priority = false,
  eager = false,
  sizes = DEFAULT_SIZES,
  retryPublicImage = false,
}: SmartImageProps) {
  const imageUrl = src?.trim();
  // Older sample posts can also have a Picsum URL stored as the source.
  const showImage = imageUrl && !/^https?:\/\/(?:[\w-]+\.)*picsum\.photos(?:[/?#:]|$)/i.test(imageUrl);

  return (
    <div
      className={`relative overflow-hidden bg-zinc-100 ${ratioClasses[ratio]} ${className}`}
    >
      {showImage && (
        <NewsImage
          key={imageUrl}
          src={imageUrl}
          alt={alt}
          priority={priority}
          eager={eager}
          sizes={sizes}
          retryPublicImage={retryPublicImage}
        />
      )}
    </div>
  );
}
