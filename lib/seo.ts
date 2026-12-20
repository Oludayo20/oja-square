/**
 * Shared SEO constants/helpers, one source of truth for the site URL,
 * brand copy, and keyword set so every page's metadata/JSON-LD stays
 * consistent instead of hand-typing the same strings per file.
 */

export function getSiteUrl(): string {
  const explicit = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (explicit) return explicit.replace(/\/$/, "");
  if (process.env.NODE_ENV !== "production") return "http://localhost:3000";
  return "https://oja.com.ng";
}

/** Absolute URL for a path. JSON-LD and social meta need absolute, not relative, URLs. */
export function absoluteUrl(path: string): string {
  const base = getSiteUrl();
  if (!path || path === "/") return base;
  return `${base}${path.startsWith("/") ? path : `/${path}`}`;
}

export const SITE_NAME = "Oja Square";

/**
 * Base description, reused (with page-specific variants layered on top) so
 * every page shares the same core positioning rather than drifting.
 */
export const SITE_DESCRIPTION =
  "Oja Square is Oja's cross-store online marketplace in Nigeria. Browse products from every independent Nigerian merchant on Oja in one place, then buy directly from the store that sells it.";

/**
 * Natural, non-stuffed keyword set covering how a Nigerian buyer actually
 * searches (marketplace/shopping intent) plus the brand terms themselves.
 * Used as a seed list for per-page `keywords` arrays, not pasted verbatim
 * everywhere. Each page should still lead with what's specific to it.
 */
export const CORE_KEYWORDS = [
  "Oja Square",
  "Oja marketplace",
  "online marketplace Nigeria",
  "shop Nigerian stores online",
  "Nigerian online shopping",
  "buy from Nigerian merchants",
  "compare prices Nigeria",
  "Nigeria ecommerce marketplace",
];

/** Official Oja social profiles, reused for JSON-LD `sameAs` (same brand as oja-landing-page/oja-frontend). */
export const OJA_SAME_AS = [
  "https://www.facebook.com/ojacomng",
  "https://www.instagram.com/oja.com.ng",
  "https://x.com/Ojacomng",
  "https://www.tiktok.com/@ojacomng",
  "https://www.linkedin.com/in/oja-nigeria-40a13a400",
  "https://youtube.com/@ojacomng",
];

/** "Plain text" from merchant HTML: tags dropped, entities for the common few decoded, whitespace collapsed. */
export function stripHtml(html: string | null | undefined): string {
  return String(html ?? "")
    .replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();
}

/** Cut at a word boundary and add an ellipsis. Search snippets show ~155-160 characters. */
export function truncate(text: string, max: number): string {
  const t = text.trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max - 1);
  const lastSpace = cut.lastIndexOf(" ");
  return `${(lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut).replace(/[\s,.;:–-]+$/, "")}…`;
}

export function formatNaira(value: string | number | null | undefined): string {
  const n = typeof value === "string" ? Number(value) : (value ?? 0);
  return new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    maximumFractionDigits: 0,
  }).format(Number.isFinite(n) ? n : 0);
}

/** "12500.00" for schema.org/Merchant Center: dot decimal, no symbol, no grouping. */
export function machinePrice(value: string | number): string {
  const n = typeof value === "string" ? Number(value) : value;
  return (Number.isFinite(n) ? n : 0).toFixed(2);
}

/**
 * Merchant HTML as plain paragraphs for display. Never render merchant
 * HTML raw (script/iframe injection); block-level breaks survive as
 * paragraph boundaries so long descriptions stay readable and crawlable.
 */
export function toParagraphs(html: string | null | undefined): string[] {
  const withBreaks = String(html ?? "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|h[1-6]|tr)>/gi, "\n")
    .replace(/<li[^>]*>/gi, "• ");
  return withBreaks
    .split(/\n+/)
    .map((line) => stripHtml(line))
    .filter(Boolean);
}
