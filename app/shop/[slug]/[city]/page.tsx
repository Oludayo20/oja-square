import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { searchProducts } from "@/lib/api/products";
import { getCity } from "@/lib/cities";
import { getKeyword } from "@/lib/keywords";
import { isLikelyRealProduct } from "@/lib/quality";
import { keywordCityPath, keywordPath, paginatedPath, parsePage } from "@/lib/routes";
import { formatNaira } from "@/lib/seo";
import { sortProductsImageFirst } from "@/lib/sort";
import CityListing from "@/components/CityListing";

/**
 * "{phrase} in {city}", e.g. `/shop/oxford-shoe/lagos`. Only exists when
 * the keyword index found at least MIN_CITY_PRODUCTS matching products from
 * stores in that city; any other combination is a 404 (`lib/keywords.ts`).
 */
export const revalidate = 600;

const PAGE_SIZE = 24;

interface Props {
  params: Promise<{ slug: string; city: string }>;
  searchParams: Promise<{ page?: string }>;
}

const resolve = cache(async (slug: string, citySlug: string) => {
  const [keyword, city] = [await getKeyword(slug), getCity(citySlug)];
  const facet = keyword?.cities.find((c) => c.slug === citySlug);
  return keyword && city && facet ? { keyword, city, facet } : null;
});

const load = cache((slug: string, citySlug: string, page: number) =>
  resolve(slug, citySlug).then((r) =>
    r
      ? searchProducts(
          r.keyword.brandIds?.length
            ? { brandIds: r.keyword.brandIds, cities: r.facet.rawCities, sortBy: "soldCount:desc", page, limit: PAGE_SIZE }
            : { search: r.keyword.query, cities: r.facet.rawCities, sortBy: "soldCount:desc", page, limit: PAGE_SIZE },
          600,
        )
      : null,
  ),
);

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const [{ slug, city: citySlug }, query] = await Promise.all([params, searchParams]);
  const r = await resolve(slug, citySlug);
  if (!r) return { title: "Not found", robots: { index: false, follow: true } };
  const page = parsePage(query.page);
  const result = await load(slug, citySlug, page);
  const prices = (result?.items ?? []).map((p) => Number(p.discountedPrice ?? p.price)).filter((n) => n > 0);
  const from = prices.length ? `: from ${formatNaira(Math.min(...prices))}` : "";
  const base = `${r.keyword.phrase} in ${r.city.name}${from}`;
  const title = page > 1 ? `${base} (Page ${page})` : base;
  const description =
    `Buy ${r.keyword.phrase.toLowerCase()} in ${r.city.name}: ${r.facet.productCount} listings from stores in ${r.city.name}` +
    (prices.length ? `, from ${formatNaira(Math.min(...prices))}` : "") +
    ". Compare prices and buy directly from a seller near you on Oja Square.";
  const canonical = paginatedPath(keywordCityPath(r.keyword.slug, r.city.slug), page);
  return {
    title,
    description,
    alternates: { canonical },
    openGraph: { title: `${title} | Oja Square`, description, url: canonical },
  };
}

export default async function KeywordCityPage({ params, searchParams }: Props) {
  const [{ slug, city: citySlug }, query] = await Promise.all([params, searchParams]);
  const r = await resolve(slug, citySlug);
  if (!r) notFound();
  const page = parsePage(query.page);
  const result = await load(slug, citySlug, page);
  if (!result || result.items.length === 0) notFound();

  const { keyword, city } = r;
  const otherCities = keyword.cities
    .filter((c) => c.slug !== city.slug)
    .map((facet) => ({ city: getCity(facet.slug)!, facet }))
    .filter((c) => c.city);

  return (
    <CityListing
      thing={keyword.phrase}
      city={city}
      crumbs={[
        { name: "Oja Square", path: "/" },
        { name: keyword.phrase, path: keywordPath(keyword.slug) },
        { name: city.name, path: keywordCityPath(keyword.slug, city.slug) },
      ]}
      basePath={keywordCityPath(keyword.slug, city.slug)}
      products={sortProductsImageFirst(result.items.filter(isLikelyRealProduct))}
      pagination={result.pagination}
      page={page}
      otherCities={otherCities}
      otherCityHref={(c) => keywordCityPath(keyword.slug, c)}
      nationwide={{ href: keywordPath(keyword.slug), label: `${keyword.phrase} across Nigeria` }}
    />
  );
}
