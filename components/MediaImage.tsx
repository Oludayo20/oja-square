"use client";

import Image from "next/image";
import { Package, Store, Tag, type LucideIcon } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/cn";

/**
 * A merchant image that falls back to an icon when it's missing *or* fails
 * to load (expired S3 key, deleted file, proxy error). Without the onError
 * half, a broken image shows the browser's torn-picture glyph and alt text
 * in the middle of a card.
 *
 * One icon per kind, so a blank tile still says what it is at a glance:
 * a package for products, a tag for categories, a shop for stores.
 *
 * Always `fill`: the parent sets the size and must be `relative`.
 */
export type MediaKind = "product" | "category" | "store";

const ICONS: Record<MediaKind, LucideIcon> = {
  product: Package,
  category: Tag,
  store: Store,
};

const FALLBACK_BG: Record<MediaKind, string> = {
  product: "bg-gray-50 text-gray-300",
  category: "bg-teal-50 text-teal-300",
  store: "bg-teal-50 text-teal-300",
};

export default function MediaImage({
  kind,
  src,
  alt,
  sizes,
  priority = false,
  className,
  iconClassName = "h-10 w-10",
}: {
  kind: MediaKind;
  src: string | null | undefined;
  alt: string;
  sizes?: string;
  priority?: boolean;
  /** Classes for the image itself (object-fit, hover transforms). */
  className?: string;
  /** Size of the fallback icon, matched to the container. */
  iconClassName?: string;
}) {
  // Remember which URL failed, not just "failed": if the card is reused
  // with a different product, its new image gets a fresh try.
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const url = src?.trim() || "";

  if (!url || failedSrc === url) {
    const Icon = ICONS[kind];
    return (
      <span
        role="img"
        aria-label={alt}
        className={cn("absolute inset-0 flex items-center justify-center", FALLBACK_BG[kind])}
      >
        <Icon className={iconClassName} aria-hidden />
      </span>
    );
  }

  return (
    <Image
      src={url}
      alt={alt}
      fill
      sizes={sizes}
      priority={priority}
      className={className}
      onError={() => setFailedSrc(url)}
    />
  );
}
