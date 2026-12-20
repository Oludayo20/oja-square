/**
 * Sitemap data, shared by the sitemap files and robots.txt.
 *
 * Layout (how large marketplaces split theirs):
 * - `/sitemap.xml`: home, listings, every category and every store.
 * - `/sitemaps/products/sitemap/{n}.xml`: products, 5,000 per file, with
 *   image entries so product photos rank in Google Images.
 *
 * Next.js doesn't emit a sitemap index, so robots.txt lists every file
 * (`sitemapUrls()`); Search Console accepts that the same way.
 */

import { searchProducts } from "./api/products";
import { searchStores } from "./api/stores";
import { getPrimaryImageUrl, getMediaUrl } from "./ecom-api";
import { isLikelyRealProduct, isLikelyRealStore } from "./quality";
import { getSiteUrl } from "./seo";
import type { MarketplaceProduct, MarketplaceStore } from "./types";

/** URLs per product sitemap. Google's cap is 50,000; smaller files regenerate faster and fail smaller. */
export const PRODUCTS_PER_SITEMAP = 5000;
/** The backend's page cap for product and store search. */
const API_PAGE = 100;
/** Parallel API calls while paging, so a sitemap build doesn't flood the API. */
const BATCH = 5;
/** Sitemaps are rebuilt at most hourly. */
const SITEMAP_REVALIDATE = 3600;

/**
 * Oldest first, so a product's position (and so its sitemap file) stays
 * put as new products are added at the end. Newest-first would shuffle
 * every file on every new listing.
 */
const STABLE_SORT = "createdAt:asc";

export async function productSitemapCount(): Promise<number> {
  try {
    const { pagination } = await searchProducts(
      { sortBy: STABLE_SORT, limit: 1 },
      SITEMAP_REVALIDATE,
    );
    return Math.max(1, Math.ceil(pagination.total / PRODUCTS_PER_SITEMAP));
  } catch {
    return 1;
  }
}

async function inBatches<T>(pages: number[], load: (page: number) => Promise<T[]>): Promise<T[]> {
  const out: T[] = [];
  for (let i = 0; i < pages.length; i += BATCH) {
    const chunk = await Promise.all(pages.slice(i, i + BATCH).map(load));
    for (const items of chunk) out.push(...items);
    // A short page means the end of the catalogue: stop asking.
    if (chunk.some((items) => items.length < API_PAGE)) break;
  }
  return out;
}

/** Products for sitemap file `index` (0-based). */
export async function productsForSitemap(index: number): Promise<MarketplaceProduct[]> {
  const pagesPerFile = PRODUCTS_PER_SITEMAP / API_PAGE;
  const first = index * pagesPerFile + 1;
  const pages = Array.from({ length: pagesPerFile }, (_, i) => first + i);
  const products = await inBatches(pages, (page) =>
    searchProducts({ sortBy: STABLE_SORT, page, limit: API_PAGE }, SITEMAP_REVALIDATE).then(
      (r) => r.items,
    ),
  );
  return products.filter(isLikelyRealProduct);
}

/** Every live store with at least one product. */
export async function storesForSitemap(): Promise<MarketplaceStore[]> {
  const first = await searchStores({ sortBy: STABLE_SORT, page: 1, limit: API_PAGE });
  const rest = Array.from(
    { length: Math.max(0, first.pagination.totalPages - 1) },
    (_, i) => i + 2,
  );
  const more = await inBatches(rest, (page) =>
    searchStores({ sortBy: STABLE_SORT, page, limit: API_PAGE }).then((r) => r.items),
  );
  return [...first.items, ...more].filter(
    (s) => isLikelyRealStore(s) && (s._count?.products ?? 1) > 0,
  );
}

/** Up to 5 absolute image URLs for a product's sitemap entry. */
export function sitemapImages(product: MarketplaceProduct): string[] {
  const urls = [getPrimaryImageUrl(product), ...product.imageUrls.map(getMediaUrl)].filter(Boolean);
  return [...new Set(urls)].slice(0, 5);
}

export async function sitemapUrls(): Promise<string[]> {
  const base = getSiteUrl();
  const count = await productSitemapCount();
  return [
    `${base}/sitemap.xml`,
    ...Array.from({ length: count }, (_, i) => `${base}/sitemaps/products/sitemap/${i}.xml`),
  ];
}
