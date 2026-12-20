import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { searchProducts } from "@/lib/api/products";
import { getCity } from "@/lib/cities";
import { getDepartment } from "@/lib/departments";
import { listCategoryCities } from "@/lib/keywords";
import { isLikelyRealProduct } from "@/lib/quality";
import { categoryCityPath, categoryPath, paginatedPath, parsePage } from "@/lib/routes";
import { formatNaira } from "@/lib/seo";
import { sortProductsImageFirst } from "@/lib/sort";
import CityListing from "@/components/CityListing";

/**
 * "{category} in {city}", e.g. `/categories/shoes/lagos`: Jiji's
 * highest-volume pattern ("phones in lagos"). Exists only when at least
 * MIN_CITY_PRODUCTS of the category's products come from stores in that
 * city; anything else is a 404.
 */
export const revalidate = 600;

const PAGE_SIZE = 24;

interface Props {
  params: Promise<{ slug: string; city: string }>;
  searchParams: Promise<{ page?: string }>;
}

const resolve = cache(async (slug: string, citySlug: string) => {
  const [department, facets] = await Promise.all([getDepartment(slug), listCategoryCities()]);
  const city = getCity(citySlug);
  const all = facets.get(slug) ?? [];
  const facet = all.find((c) => c.slug === citySlug);
  return department && city && facet ? { department, city, facet, all } : null;
});

const load = cache((slug: string, citySlug: string, page: number) =>
  resolve(slug, citySlug).then((r) =>
    r
      ? searchProducts(
          { categoryIds: r.department.categoryIds, cities: r.facet.rawCities, sortBy: "soldCount:desc", page, limit: PAGE_SIZE },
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
  const name = r.department.name;
  const base = `${name} in ${r.city.name}: Buy ${name} Online in ${r.city.name}`;
  const title = page > 1 ? `${base} (Page ${page})` : base;
  const description =
    `Shop ${r.facet.productCount} ${name.toLowerCase()} listings from stores in ${r.city.name}` +
    (prices.length ? `, from ${formatNaira(Math.min(...prices))}` : "") +
    ". Compare prices and buy directly from a seller near you on Oja Square.";
  const canonical = paginatedPath(categoryCityPath(r.department.slug, r.city.slug), page);
  return {
    title,
    description,
    alternates: { canonical },
    openGraph: { title: `${title} | Oja Square`, description, url: canonical },
  };
}

export default async function CategoryCityPage({ params, searchParams }: Props) {
  const [{ slug, city: citySlug }, query] = await Promise.all([params, searchParams]);
  const r = await resolve(slug, citySlug);
  if (!r) notFound();
  const page = parsePage(query.page);
  const result = await load(slug, citySlug, page);
  if (!result || result.items.length === 0) notFound();

  const { department, city } = r;
  const otherCities = r.all
    .filter((c) => c.slug !== city.slug)
    .map((facet) => ({ city: getCity(facet.slug)!, facet }))
    .filter((c) => c.city);

  return (
    <CityListing
      thing={department.name}
      city={city}
      crumbs={[
        { name: "Oja Square", path: "/" },
        { name: "Categories", path: "/categories" },
        { name: department.name, path: categoryPath(department.slug) },
        { name: city.name, path: categoryCityPath(department.slug, city.slug) },
      ]}
      basePath={categoryCityPath(department.slug, city.slug)}
      products={sortProductsImageFirst(result.items.filter(isLikelyRealProduct))}
      pagination={result.pagination}
      page={page}
      otherCities={otherCities}
      otherCityHref={(c) => categoryCityPath(department.slug, c)}
      nationwide={{ href: categoryPath(department.slug), label: `${department.name} across Nigeria` }}
    />
  );
}
