/**
 * Search-phrase landing pages ("keyword pages"), e.g. `/shop/oxford-shoe`.
 *
 * Why: a product page only ranks for its own name. When someone googles a
 * product Oja doesn't carry exactly ("tecno spark 20 pro") but related
 * products exist ("Tecno Spark 10", "Tecno Spark Go"), the page that can
 * rank is one about the shared phrase ("tecno spark"), listing every
 * matching product. Temu (`/w/...`) and Jumia (catalogue search pages) get
 * a large share of their long-tail traffic this way.
 *
 * Where the phrases come from: the live catalogue only, never from what
 * visitors type. Every phrase is a run of words that appears in at least
 * `MIN_PRODUCTS` real product names (plus brand names and merchant tags).
 * A keyword page whose slug isn't in this index is a 404, so nobody can
 * mint `/shop/<anything>` URLs and get thin or spammy pages indexed, the
 * classic way marketplace search pages earn a Google penalty.
 */

import { cache } from "react";
import { cityOf } from "./cities";
import { departmentSlugFor, listDepartments } from "./departments";
import { slugify } from "./routes";
import { productSitemapCount, productsForSitemap } from "./sitemaps";
import type { MarketplaceProduct } from "./types";

/** A phrase needs this many real products before it gets a page. Fewer is a thin page. */
export const MIN_PRODUCTS = 3;
/** Products in one city before "{phrase} in {city}" gets a page. */
export const MIN_CITY_PRODUCTS = 3;
/** Upper bound on keyword pages, biggest first: crawl budget goes to the phrases with the most behind them. */
const MAX_KEYWORDS = 3000;

/** Words that carry no search intent on their own, and never start or end a phrase. */
const STOPWORDS = new Set(
  (
    "a an and or for with the of in on to by from at as is are new set sets pcs pc piece pieces pack packs " +
    "size sizes inch inches cm mm kg g ml l x plus per each your our my free sale hot best top high " +
    "quality original genuine authentic latest design designs style styles classic premium luxury " +
    "unisex men mens women womens ladies lady kids kid boys girls baby adult adults " +
    "black white red blue green yellow pink purple brown grey gray gold silver orange beige navy cream multicolor " +
    "small medium large xl xxl xs"
  ).split(" "),
);

export interface Keyword {
  slug: string;
  /** Display phrase, e.g. "Oxford shoe". */
  phrase: string;
  /** Text the product search API is asked for (the lowercase phrase). Empty for brand pages. */
  query: string;
  /** Brand pages filter by brand id: the backend's text search doesn't look at brand names. */
  brandIds?: string[];
  productCount: number;
  storeCount: number;
  minPrice: number;
  maxPrice: number;
  /** Ids of the matched products, for related-keyword and product-page links. */
  productIds: string[];
  /** Cities with at least `MIN_CITY_PRODUCTS` of these products: each gets an "in {city}" page. */
  cities: CityFacet[];
}

export interface CityFacet {
  slug: string;
  productCount: number;
  /** The exact `businessCity` spellings behind this city, sent to the API's `cities` filter. */
  rawCities: string[];
}

/** How a set of products spreads across cities, keeping only cities with enough of them. */
export function cityFacets(products: MarketplaceProduct[]): CityFacet[] {
  const byCity = new Map<string, { count: number; raw: Set<string> }>();
  for (const p of products) {
    const raw = p.store.businessCity?.trim();
    const city = cityOf(raw);
    if (!city || !raw) continue;
    const entry = byCity.get(city.slug) ?? { count: 0, raw: new Set<string>() };
    entry.count += 1;
    entry.raw.add(raw);
    byCity.set(city.slug, entry);
  }
  return [...byCity]
    .filter(([, e]) => e.count >= MIN_CITY_PRODUCTS)
    .map(([slug, e]) => ({ slug, productCount: e.count, rawCities: [...e.raw].slice(0, 50) }))
    .sort((a, b) => b.productCount - a.productCount);
}

function tokens(name: string): string[] {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .split(" ")
    .filter(Boolean);
}

function isUsefulPhrase(words: string[]): boolean {
  const first = words[0];
  const last = words[words.length - 1];
  if (STOPWORDS.has(first) || STOPWORDS.has(last)) return false;
  if (/^\d/.test(first)) return false;
  // At least one real word: "iphone 13" yes, "13 2" no.
  if (!words.some((w) => /^[a-z]{3,}$/.test(w) && !STOPWORDS.has(w))) return false;
  if (words.length === 1 && words[0].length < 4) return false;
  return true;
}

/** Candidate phrases in one product name: every useful run of 1 to 3 consecutive words. */
function phrasesIn(name: string): string[] {
  const words = tokens(name);
  const out = new Set<string>();
  for (let n = 1; n <= 3; n++) {
    for (let i = 0; i + n <= words.length; i++) {
      const run = words.slice(i, i + n);
      if (isUsefulPhrase(run)) out.add(run.join(" "));
    }
  }
  return [...out];
}

/** "oxford shoe" -> "Oxford Shoe": a keyword leads titles and headings, the way shoppers see product names. */
function capitalise(phrase: string): string {
  return phrase.replace(/\b[a-z]/g, (c) => c.toUpperCase());
}

function priceOf(p: MarketplaceProduct): number {
  return Number(p.discountedPrice ?? p.price) || 0;
}

const WORD_RANK: Record<number, number> = { 2: 3, 3: 2, 1: 1 };

/** Higher is the better page name for a set of products (see the dedupe note in `buildKeywordIndex`). */
function preference(k: Keyword, items: MarketplaceProduct[]): number {
  if (k.brandIds?.length) return 10; // a brand is always what shoppers type
  const phrase = k.query;
  const words = phrase.split(" ").length;
  // Average relative position of the phrase in the names: 0 = start, 1 = end.
  const position =
    items.reduce((sum, p) => {
      const name = p.name.toLowerCase();
      const at = name.indexOf(phrase);
      return sum + (at < 0 ? 0 : (at + phrase.length) / name.length);
    }, 0) / items.length;
  return (WORD_RANK[words] ?? 0) + position * 0.9;
}

/**
 * Builds the keyword index from a product list. Pure, so it can be reasoned
 * about without the API.
 *
 * A phrase only counts a product when the lowercase name literally contains
 * it, which is exactly how the backend's case-insensitive `contains` search
 * matches. So the page for a phrase is guaranteed to find those products.
 */
export function buildKeywordIndex(
  products: MarketplaceProduct[],
  reservedSlugs: Set<string> = new Set(),
): Keyword[] {
  const buckets = new Map<
    string,
    { query: string; phrase: string; brandIds: Set<string>; items: Map<string, MarketplaceProduct> }
  >();
  const add = (slug: string, query: string, phrase: string, p: MarketplaceProduct, brandId?: string) => {
    if (!slug || reservedSlugs.has(slug)) return;
    let b = buckets.get(slug);
    if (!b) {
      b = { query, phrase, brandIds: new Set(), items: new Map() };
      buckets.set(slug, b);
    }
    // A brand and a name phrase can share a slug ("nike"): the text match wins, it's broader.
    if (brandId && !b.query) b.brandIds.add(brandId);
    if (!brandId && !b.query) {
      b.query = query;
      b.brandIds.clear();
    }
    b.items.set(p.id, p);
  };

  for (const p of products) {
    const lower = p.name.toLowerCase();
    for (const phrase of phrasesIn(p.name)) {
      // Punctuation between words ("Leather-Oxford") breaks a substring match: skip those.
      if (lower.includes(phrase)) add(slugify(phrase), phrase, capitalise(phrase), p);
    }
    if (p.brand?.name && isUsefulPhrase(tokens(p.brand.name))) {
      add(slugify(p.brand.name), "", p.brand.name, p, p.brand.id);
    }
  }

  // One page per distinct set of products: "leather", "oxford shoe" and
  // "leather oxford shoe" matching the same three products would be
  // duplicate pages. Keep the phrase shoppers most likely type: two words
  // first (specific enough to mean one thing, broad enough to be searched),
  // then the one sitting later in the names, where the product noun usually
  // is ("leather OXFORD SHOE"), not the leading adjective.
  const bySignature = new Map<string, Keyword>();
  for (const [slug, b] of buckets) {
    if (b.items.size < MIN_PRODUCTS) continue;
    const items = [...b.items.values()];
    const prices = items.map(priceOf).filter((n) => n > 0);
    const keyword: Keyword = {
      slug,
      phrase: b.phrase,
      query: b.query,
      ...(b.query ? {} : { brandIds: [...b.brandIds] }),
      productCount: items.length,
      storeCount: new Set(items.map((p) => p.store.id)).size,
      minPrice: prices.length ? Math.min(...prices) : 0,
      maxPrice: prices.length ? Math.max(...prices) : 0,
      productIds: items.map((p) => p.id),
      cities: cityFacets(items),
    };
    const signature = [...keyword.productIds].sort().join(",");
    const existing = bySignature.get(signature);
    if (!existing || preference(keyword, items) > preference(existing, items)) {
      bySignature.set(signature, keyword);
    }
  }

  return [...bySignature.values()]
    .sort((a, b) => b.productCount - a.productCount || a.slug.localeCompare(b.slug))
    .slice(0, MAX_KEYWORDS);
}

/**
 * The live index: every product in the catalogue (the same cached pages the
 * product sitemaps fetch, refreshed hourly), minus phrases a category page
 * already owns ("shoes" is `/categories/shoes`, not a keyword page).
 * Memoized per request.
 */
/** Every real product in the catalogue (cached hourly via the sitemap fetches), memoized per request. */
const loadCatalogue = cache(async (): Promise<MarketplaceProduct[]> => {
  const count = await productSitemapCount();
  const files = await Promise.all(
    Array.from({ length: count }, (_, i) => productsForSitemap(i).catch(() => [])),
  );
  return files.flat();
});

/** "{category} in {city}" pages: per category slug, the cities with enough of its products. */
export const listCategoryCities = cache(async (): Promise<Map<string, CityFacet[]>> => {
  const byCategory = new Map<string, MarketplaceProduct[]>();
  for (const p of await loadCatalogue()) {
    if (!p.category) continue;
    const slug = departmentSlugFor(p.category.name);
    byCategory.set(slug, [...(byCategory.get(slug) ?? []), p]);
  }
  return new Map([...byCategory].map(([slug, items]) => [slug, cityFacets(items)]));
});

export const listKeywords = cache(async (): Promise<Keyword[]> => {
  const [catalogue, departments] = await Promise.all([
    loadCatalogue(),
    listDepartments().catch(() => []),
  ]);
  // Category slugs and their singular/plural twins ("shoes" and "shoe").
  const reserved = new Set(
    departments.flatMap((d) => [d.slug, d.slug.replace(/s$/, ""), `${d.slug}s`]),
  );
  return buildKeywordIndex(catalogue, reserved);
});

export async function getKeyword(slug: string): Promise<Keyword | null> {
  return (await listKeywords()).find((k) => k.slug === slug) ?? null;
}

/** Keyword pages a product appears on, biggest first: its "related searches". */
export async function keywordsForProduct(productId: string, limit = 8): Promise<Keyword[]> {
  return (await listKeywords()).filter((k) => k.productIds.includes(productId)).slice(0, limit);
}

/** Keywords that share products with this one: "related searches" on a keyword page. */
export async function relatedKeywords(keyword: Keyword, limit = 12): Promise<Keyword[]> {
  const ids = new Set(keyword.productIds);
  return (await listKeywords())
    .filter((k) => k.slug !== keyword.slug && k.productIds.some((id) => ids.has(id)))
    .slice(0, limit);
}

/** Keywords whose products include any of these: "popular searches" on a category page. */
export async function keywordsForProducts(productIds: string[], limit = 12): Promise<Keyword[]> {
  const ids = new Set(productIds);
  return (await listKeywords()).filter((k) => k.productIds.some((id) => ids.has(id))).slice(0, limit);
}
