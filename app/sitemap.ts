import type { MetadataRoute } from "next";
import { listDepartments } from "@/lib/departments";
import { listCategoryCities, listKeywords, type CityFacet } from "@/lib/keywords";
import { categoryCityPath, categoryPath, keywordCityPath, keywordPath, storePath } from "@/lib/routes";
import { absoluteUrl } from "@/lib/seo";
import { storesForSitemap } from "@/lib/sitemaps";

/**
 * Main sitemap: listings, every marketplace category and every store.
 * Products are in their own split sitemaps (`app/sitemaps/products/`).
 *
 * Deliberately left out: `/search` and `?q=`/price-filter URLs (noindexed,
 * see each page's `robots`), sort orders and page 2+ (reachable through
 * links; submitting them is noise Google advises against).
 *
 * Each source fails on its own: if the API is down the sitemap still
 * serves the static routes rather than erroring as a whole.
 */
export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();
  const [departments, stores, keywords, categoryCities] = await Promise.all([
    listDepartments().catch(() => []),
    storesForSitemap().catch(() => []),
    listKeywords().catch(() => []),
    listCategoryCities().catch(() => new Map<string, CityFacet[]>()),
  ]);
  // "{thing} in {city}" pages: only combinations the indexes found real products for.
  const cityPages = [
    ...keywords.flatMap((k) => k.cities.map((c) => keywordCityPath(k.slug, c.slug))),
    ...[...categoryCities].flatMap(([slug, facets]) =>
      facets.map((c) => categoryCityPath(slug, c.slug)),
    ),
  ];

  return [
    { url: absoluteUrl("/"), lastModified: now, changeFrequency: "hourly", priority: 1 },
    { url: absoluteUrl("/products"), lastModified: now, changeFrequency: "hourly", priority: 0.9 },
    { url: absoluteUrl("/categories"), lastModified: now, changeFrequency: "daily", priority: 0.8 },
    { url: absoluteUrl("/stores"), lastModified: now, changeFrequency: "daily", priority: 0.8 },
    { url: absoluteUrl("/shop"), lastModified: now, changeFrequency: "daily", priority: 0.7 },
    ...keywords.map((k) => ({
      url: absoluteUrl(keywordPath(k.slug)),
      lastModified: now,
      changeFrequency: "daily" as const,
      priority: 0.7,
    })),
    ...departments
      .filter((d) => d.productCount >= 2)
      .map((d) => ({
        url: absoluteUrl(categoryPath(d.slug)),
        lastModified: new Date(d.updatedAt),
        changeFrequency: "daily" as const,
        priority: 0.8,
      })),
    ...cityPages.map((path) => ({
      url: absoluteUrl(path),
      lastModified: now,
      changeFrequency: "daily" as const,
      priority: 0.6,
    })),
    ...stores.map((s) => ({
      url: absoluteUrl(storePath(s.slug)),
      lastModified: new Date(s.updatedAt),
      changeFrequency: "daily" as const,
      priority: 0.6,
    })),
  ];
}
