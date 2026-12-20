import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { searchProducts } from "@/lib/api/products";
import { getDepartment, listDepartments } from "@/lib/departments";
import { keywordsForProducts, listCategoryCities, type CityFacet } from "@/lib/keywords";
import { getCity } from "@/lib/cities";
import { isLikelyRealProduct } from "@/lib/quality";
import { categoryCityPath, categoryPath, keywordPath, paginatedPath, parsePage, productPath } from "@/lib/routes";
import { formatNaira } from "@/lib/seo";
import { faqJsonLd, itemListJsonLd } from "@/lib/structured-data";
import { sortProductsImageFirst } from "@/lib/sort";
import type { MarketplaceProduct } from "@/lib/types";
import Breadcrumbs from "@/components/Breadcrumbs";
import Pagination from "@/components/Pagination";
import ProductCard from "@/components/ProductCard";
import SellBanner from "@/components/SellBanner";
import { JsonLd } from "@/components/JsonLd";

/**
 * One page per marketplace category, e.g. `/categories/shoes`: the page
 * that answers "buy shoes online in Nigeria" and "shoes price in Nigeria".
 *
 * Patterned on how Jumia's and Temu's category pages rank: a keyword-led
 * title and H1, a short intro with real counts and a real price range, a
 * price list (the "X price in Nigeria" table Jumia is known for), the
 * products themselves, questions answered from live data, and links to
 * neighbouring categories. Every number on the page comes from the API.
 */
export const revalidate = 300;

const PAGE_SIZE = 24;

const SORTS = [
  { value: "soldCount:desc", label: "Best selling" },
  { value: "createdAt:desc", label: "Newest" },
  { value: "price:asc", label: "Price: low to high" },
  { value: "price:desc", label: "Price: high to low" },
] as const;
const DEFAULT_SORT = SORTS[0].value;

interface Props {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ page?: string; sortBy?: string }>;
}

function effectivePrice(p: MarketplaceProduct): number {
  return Number(p.discountedPrice ?? p.price);
}

const loadDepartment = cache(getDepartment);

/** Cheapest and dearest product in the whole category (not just this page). */
const loadPriceRange = cache(async (slug: string) => {
  const department = await loadDepartment(slug);
  if (!department) return null;
  const [low, high] = await Promise.all(
    (["price:asc", "price:desc"] as const).map((sortBy) =>
      searchProducts({ categoryIds: department.categoryIds, sortBy, limit: 1 }, 300)
        .then((r) => r.items[0])
        .catch(() => undefined),
    ),
  );
  if (!low || !high) return null;
  return { min: effectivePrice(low), max: effectivePrice(high) };
});

function headline(name: string): string {
  return `${name}: Buy ${name} Online in Nigeria`;
}

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const department = await loadDepartment(slug);
  if (!department) return { title: "Category not found", robots: { index: false, follow: true } };

  const page = parsePage(query.page);
  const range = await loadPriceRange(department.slug);
  const stores = department.storeIds.length;

  const title = page > 1 ? `${headline(department.name)} (Page ${page})` : headline(department.name);
  const description =
    `Shop ${department.productCount} ${department.name.toLowerCase()} products from ` +
    `${stores} Nigerian store${stores === 1 ? "" : "s"} on Oja Square` +
    (range ? `, from ${formatNaira(range.min)} to ${formatNaira(range.max)}` : "") +
    ". Compare prices and buy directly from the seller.";

  // Sort order reorders the same products, so it never gets its own
  // canonical. Page 2+ canonicalize to themselves (see `paginatedPath`).
  const canonical = paginatedPath(categoryPath(department.slug), page);

  return {
    title,
    description,
    alternates: { canonical },
    // A category with a single product is thin: keep it reachable, don't index it yet.
    robots: department.productCount >= 2 ? { index: true, follow: true } : { index: false, follow: true },
    openGraph: { title: `${title} | Oja Square`, description, url: canonical },
  };
}

export default async function CategoryPage({ params, searchParams }: Props) {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const department = await loadDepartment(slug);
  if (!department) notFound();

  const page = parsePage(query.page);
  const sortBy = SORTS.some((s) => s.value === query.sortBy) ? query.sortBy! : DEFAULT_SORT;

  const [{ items, pagination }, range, departments] = await Promise.all([
    searchProducts({ categoryIds: department.categoryIds, sortBy, page, limit: PAGE_SIZE }, 300),
    loadPriceRange(department.slug),
    listDepartments(),
  ]);

  // Past the last page is an empty page, which Google reports as a soft 404. Make it a real one.
  if (page > 1 && items.length === 0) notFound();

  const products = sortProductsImageFirst(items.filter(isLikelyRealProduct));
  const [searches, categoryCities] = await Promise.all([
    keywordsForProducts(products.map((p) => p.id), 16).catch(() => []),
    listCategoryCities().catch(() => new Map<string, CityFacet[]>()),
  ]);
  const byCity = (categoryCities.get(department.slug) ?? [])
    .map((facet) => ({ city: getCity(facet.slug)!, facet }))
    .filter((c) => c.city);
  const name = department.name;
  const lower = name.toLowerCase();
  const storeNames = [...new Set(products.map((p) => p.store.name))].slice(0, 6);
  const priceList = page === 1 ? products.slice(0, 10) : [];
  const updated = new Date().toLocaleDateString("en-NG", { month: "long", year: "numeric" });

  const faq = [
    range && {
      question: `What is the price of ${lower} in Nigeria?`,
      answer: `On Oja Square, ${lower} currently range from ${formatNaira(range.min)} to ${formatNaira(range.max)}, across ${department.productCount} listings from ${department.storeIds.length} independent Nigerian store${department.storeIds.length === 1 ? "" : "s"}. Prices are set by each store and shown in naira.`,
    },
    storeNames.length > 0 && {
      question: `Which stores sell ${lower} on Oja Square?`,
      answer: `${storeNames.join(", ")}${department.storeIds.length > storeNames.length ? " and more" : ""}. Every product links to the store that sells it, so you buy directly from the seller.`,
    },
    {
      question: `How do I pay for ${lower} on Oja Square?`,
      answer:
        "Tap Buy on any product. You check out on the seller's own Oja store and pay securely with Paystack. Your order goes straight to the store that sells it.",
    },
  ].filter(Boolean) as Array<{ question: string; answer: string }>;

  const neighbours = departments.filter((d) => d.slug !== department.slug).slice(0, 16);
  const pageParams: Record<string, string | undefined> = {
    sortBy: sortBy === DEFAULT_SORT ? undefined : sortBy,
  };

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 py-8 sm:px-6 lg:px-8">
      <Breadcrumbs
        crumbs={[
          { name: "Oja Square", path: "/" },
          { name: "Categories", path: "/categories" },
          { name, path: categoryPath(department.slug) },
        ]}
      />

      <header className="space-y-2">
        <h1 className="oja-display text-2xl font-800 text-gray-900 sm:text-3xl">{headline(name)}</h1>
        <p className="max-w-3xl text-sm leading-relaxed text-gray-600">
          {department.productCount} {lower} product{department.productCount === 1 ? "" : "s"} from{" "}
          {department.storeIds.length} independent Nigerian store{department.storeIds.length === 1 ? "" : "s"}
          {range && (
            <>
              , priced from <strong>{formatNaira(range.min)}</strong> to <strong>{formatNaira(range.max)}</strong>
            </>
          )}
          . Compare prices across stores, then buy directly from the seller.
        </p>
      </header>

      <nav aria-label="Sort products" className="flex flex-wrap gap-2 text-sm">
        {SORTS.map((option) => {
          const active = option.value === sortBy;
          const href =
            option.value === DEFAULT_SORT
              ? categoryPath(department.slug)
              : `${categoryPath(department.slug)}?sortBy=${encodeURIComponent(option.value)}`;
          return (
            <Link
              key={option.value}
              href={href}
              // Sort variants are the same products reordered: no need for crawlers to follow them.
              rel="nofollow"
              aria-current={active ? "true" : undefined}
              className={
                active
                  ? "rounded-full bg-teal-600 px-3 py-1 font-semibold text-white"
                  : "rounded-full border border-gray-200 px-3 py-1 text-gray-600 hover:border-teal-400"
              }
            >
              {option.label}
            </Link>
          );
        })}
      </nav>

      {products.length > 0 ? (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {products.map((product, i) => (
            <ProductCard key={product.id} product={product} priority={i < 4} />
          ))}
        </div>
      ) : (
        <p className="py-20 text-center text-gray-500">No {lower} in stock right now.</p>
      )}

      <Pagination pagination={pagination} basePath={categoryPath(department.slug)} searchParams={pageParams} />

      {priceList.length > 0 && (
        <section aria-labelledby="price-list-title" className="space-y-3">
          <h2 id="price-list-title" className="oja-display text-xl font-800 text-gray-900">
            {name} prices in Nigeria ({updated})
          </h2>
          <div className="overflow-x-auto rounded-2xl border border-gray-100">
            <table className="w-full text-left text-sm">
              <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
                <tr>
                  <th scope="col" className="px-4 py-3">Product</th>
                  <th scope="col" className="px-4 py-3">Store</th>
                  <th scope="col" className="px-4 py-3 text-right">Price</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {priceList.map((p) => (
                  <tr key={p.id}>
                    <td className="px-4 py-3">
                      <Link href={productPath(p.slug)} className="font-semibold text-gray-900 hover:text-teal-700">
                        {p.name}
                      </Link>
                    </td>
                    <td className="px-4 py-3 text-gray-600">{p.store.name}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-right font-semibold text-gray-900">
                      {formatNaira(effectivePrice(p))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {page === 1 && (
        <section aria-labelledby="faq-title" className="max-w-3xl space-y-4">
          <h2 id="faq-title" className="oja-display text-xl font-800 text-gray-900">
            Buying {lower} on Oja Square
          </h2>
          {faq.map((item) => (
            <div key={item.question}>
              <h3 className="font-bold text-gray-900">{item.question}</h3>
              <p className="mt-1 text-sm leading-relaxed text-gray-600">{item.answer}</p>
            </div>
          ))}
        </section>
      )}

      {byCity.length > 0 && (
        <section aria-labelledby="category-cities" className="space-y-3">
          <h2 id="category-cities" className="oja-display text-lg font-800 text-gray-900">
            Shop {name} by city
          </h2>
          <ul className="flex flex-wrap gap-2">
            {byCity.map(({ city, facet }) => (
              <li key={city.slug}>
                <Link
                  href={categoryCityPath(department.slug, city.slug)}
                  className="block rounded-full border border-gray-200 px-3 py-1.5 text-sm text-gray-700 hover:border-teal-400 hover:text-teal-700"
                >
                  {name} in {city.name} <span className="text-gray-400">({facet.productCount})</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {searches.length > 0 && (
        <section aria-labelledby="category-searches" className="space-y-3">
          <h2 id="category-searches" className="oja-display text-lg font-800 text-gray-900">
            Popular {lower} searches
          </h2>
          <ul className="flex flex-wrap gap-2">
            {searches.map((k) => (
              <li key={k.slug}>
                <Link
                  href={keywordPath(k.slug)}
                  className="block rounded-full border border-gray-200 px-3 py-1.5 text-sm text-gray-700 hover:border-teal-400 hover:text-teal-700"
                >
                  {k.phrase}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {neighbours.length > 0 && (
        <section aria-labelledby="more-categories-title" className="space-y-3">
          <h2 id="more-categories-title" className="oja-display text-lg font-800 text-gray-900">
            More categories
          </h2>
          <ul className="flex flex-wrap gap-2">
            {neighbours.map((d) => (
              <li key={d.slug}>
                <Link
                  href={categoryPath(d.slug)}
                  className="block rounded-full border border-gray-200 px-3 py-1.5 text-sm text-gray-700 hover:border-teal-400 hover:text-teal-700"
                >
                  {d.name}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <SellBanner />

      {products.length > 0 && (
        <JsonLd
          data={itemListJsonLd(
            products.map((p) => ({ name: p.name, path: productPath(p.slug) })),
            headline(name),
          )}
        />
      )}
      {page === 1 && <JsonLd data={faqJsonLd(faq)} />}
    </div>
  );
}
