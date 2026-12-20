/**
 * Every public URL Oja Square owns, built in one place.
 *
 * Why this matters for search: a marketplace ranks on its own product,
 * store and category pages (how Jumia and Temu win long-tail searches like
 * "ankara gown price in Nigeria"). Every card, breadcrumb, sitemap entry
 * and JSON-LD `url` must point at the *same* canonical URL, or link value
 * splits across duplicates. Never hand-build these paths in a component.
 */

export function productPath(slug: string): string {
  return `/products/${encodeURIComponent(slug)}`;
}

export function storePath(slug: string): string {
  return `/stores/${encodeURIComponent(slug)}`;
}

/** A search-phrase landing page, e.g. `/shop/oxford-shoe` (see `lib/keywords.ts`). */
export function keywordPath(slug: string): string {
  return `/shop/${encodeURIComponent(slug)}`;
}

/** "{phrase} in {city}", e.g. `/shop/oxford-shoe/lagos` (see `lib/cities.ts`). */
export function keywordCityPath(slug: string, city: string): string {
  return `${keywordPath(slug)}/${encodeURIComponent(city)}`;
}

/** "{category} in {city}", e.g. `/categories/shoes/lagos`. */
export function categoryCityPath(slug: string, city: string): string {
  return `${categoryPath(slug)}/${encodeURIComponent(city)}`;
}

export function categoryPath(slug: string): string {
  return `/categories/${encodeURIComponent(slug)}`;
}

/**
 * Lowercase, ASCII, hyphenated: "Home & Kitchen" -> "home-and-kitchen".
 * Used to merge per-store category rows that share a name into one
 * marketplace category page (see `lib/departments.ts`).
 */
export function slugify(input: string): string {
  return input
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

/**
 * Page number from a query string. Anything that isn't a whole number from
 * 1 up is page 1, so `?page=abc` or `?page=-3` can't mint a new URL.
 */
export function parsePage(raw: string | undefined): number {
  const n = Number(raw);
  return Number.isInteger(n) && n > 1 ? n : 1;
}

/**
 * Self-referencing canonical for a paginated list. Google's guidance is
 * that page 2+ canonicalize to *themselves*, not to page 1: pointing every
 * page at page 1 tells Google the products on later pages don't exist.
 */
export function paginatedPath(path: string, page: number): string {
  if (page <= 1) return path;
  return `${path}${path.includes("?") ? "&" : "?"}page=${page}`;
}
