import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { searchProducts } from "@/lib/api/products";
import { listDepartments, departmentSlugFor } from "@/lib/departments";
import { getKeyword, relatedKeywords, type Keyword } from "@/lib/keywords";
import { isLikelyRealProduct } from "@/lib/quality";
import { getCity } from "@/lib/cities";
import { categoryPath, keywordCityPath, keywordPath, paginatedPath, parsePage, productPath } from "@/lib/routes";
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
 * A search-phrase landing page, e.g. `/shop/oxford-shoe`: the page that
 * ranks when someone googles a product Oja has (or has close relatives
 * of). See `lib/keywords.ts` for where phrases come from and why unknown
 * slugs 404.
 *
 * Shaped around how Nigerians search for products: "{thing} price in
 * Nigeria", "buy {thing} in Nigeria", "{thing} for sale". Title, H1 and
 * intro say that plainly; the price list and live price range answer it;
 * every product, related search and category is a crawlable link.
 */
export const revalidate = 600;

const PAGE_SIZE = 24;

interface Props {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ page?: string }>;
}

const loadKeyword = cache(getKeyword);

function priceOf(p: MarketplaceProduct): number {
  return Number(p.discountedPrice ?? p.price);
}

function headline(k: Keyword): string {
  return `${k.phrase} Price in Nigeria`;
}

function searchFor(k: Keyword, page: number) {
  return searchProducts(
    k.brandIds?.length
      ? { brandIds: k.brandIds, sortBy: "soldCount:desc", page, limit: PAGE_SIZE }
      : { search: k.query, sortBy: "soldCount:desc", page, limit: PAGE_SIZE },
    600,
  );
}

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const keyword = await loadKeyword(slug);
  if (!keyword) return { title: "Not found", robots: { index: false, follow: true } };

  const page = parsePage(query.page);
  const range =
    keyword.minPrice > 0
      ? keyword.minPrice === keyword.maxPrice
        ? formatNaira(keyword.minPrice)
        : `${formatNaira(keyword.minPrice)} to ${formatNaira(keyword.maxPrice)}`
      : null;
  const base = `${headline(keyword)}${range ? `: ${range}` : ""}`;
  const title = page > 1 ? `${base} (Page ${page})` : base;
  const description =
    `Compare ${keyword.productCount} ${keyword.phrase.toLowerCase()} listings from ` +
    `${keyword.storeCount} Nigerian store${keyword.storeCount === 1 ? "" : "s"}` +
    (range ? `, ${range}` : "") +
    ". See today's prices and buy directly from the seller on Oja Square.";
  const canonical = paginatedPath(keywordPath(keyword.slug), page);

  return {
    title,
    description,
    alternates: { canonical },
    robots: { index: true, follow: true },
    openGraph: { title: `${title} | Oja Square`, description, url: canonical },
  };
}

export default async function KeywordPage({ params, searchParams }: Props) {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const keyword = await loadKeyword(slug);
  if (!keyword) notFound();

  const page = parsePage(query.page);
  const [{ items, pagination }, related, departments] = await Promise.all([
    searchFor(keyword, page),
    relatedKeywords(keyword),
    listDepartments().catch(() => []),
  ]);
  if (items.length === 0) notFound();

  const products = sortProductsImageFirst(items.filter(isLikelyRealProduct));
  const lower = keyword.phrase.toLowerCase();
  const categorySlugs = new Set(
    products.filter((p) => p.category).map((p) => departmentSlugFor(p.category!.name)),
  );
  const categories = departments.filter((d) => categorySlugs.has(d.slug)).slice(0, 8);
  const updated = new Date().toLocaleDateString("en-NG", { month: "long", year: "numeric" });
  const cheapest = [...products].sort((a, b) => priceOf(a) - priceOf(b))[0];
  const byCity = keyword.cities
    .map((facet) => ({ city: getCity(facet.slug)!, facet }))
    .filter((c) => c.city);

  const faq = [
    keyword.minPrice > 0 && {
      question: `What is the price of ${lower} in Nigeria?`,
      answer: `On Oja Square, prices for ${lower} range from ${formatNaira(keyword.minPrice)}${keyword.maxPrice > keyword.minPrice ? ` to ${formatNaira(keyword.maxPrice)}` : ""} as of ${updated}, across ${keyword.productCount} listings from ${keyword.storeCount} independent Nigerian store${keyword.storeCount === 1 ? "" : "s"}. Each store sets its own price.`,
    },
    cheapest && {
      question: `Where can I buy ${lower} in Nigeria?`,
      answer: `${[...new Set(products.map((p) => p.store.name))].slice(0, 5).join(", ")} sell ${lower} on Oja Square. The lowest price right now is ${formatNaira(priceOf(cheapest))} for ${cheapest.name} from ${cheapest.store.name}.`,
    },
    {
      question: `How do I pay for ${lower} on Oja Square?`,
      answer:
        "Tap Buy on any product. You check out on the seller's own Oja store and pay securely with Paystack. Your order goes straight to the store that sells it.",
    },
  ].filter(Boolean) as Array<{ question: string; answer: string }>;

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 py-8 sm:px-6 lg:px-8">
      <Breadcrumbs
        crumbs={[
          { name: "Oja Square", path: "/" },
          { name: "Popular searches", path: "/shop" },
          { name: keyword.phrase, path: keywordPath(keyword.slug) },
        ]}
      />

      <header className="space-y-2">
        <h1 className="oja-display text-2xl font-800 text-gray-900 sm:text-3xl">{headline(keyword)}</h1>
        <p className="max-w-3xl text-sm leading-relaxed text-gray-600">
          {keyword.productCount} {lower} listing{keyword.productCount === 1 ? "" : "s"} from{" "}
          {keyword.storeCount} Nigerian store{keyword.storeCount === 1 ? "" : "s"}
          {keyword.minPrice > 0 && (
            <>
              , priced from <strong>{formatNaira(keyword.minPrice)}</strong>
              {keyword.maxPrice > keyword.minPrice && (
                <>
                  {" "}to <strong>{formatNaira(keyword.maxPrice)}</strong>
                </>
              )}
            </>
          )}
          . Prices updated {updated}. Compare, then buy directly from the seller.
        </p>
      </header>

      {products.length > 0 && (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {products.map((product, i) => (
            <ProductCard key={product.id} product={product} priority={i < 4} />
          ))}
        </div>
      )}

      <Pagination pagination={pagination} basePath={keywordPath(keyword.slug)} searchParams={{}} />

      {page === 1 && products.length > 0 && (
        <section aria-labelledby="kw-price-list" className="space-y-3">
          <h2 id="kw-price-list" className="oja-display text-xl font-800 text-gray-900">
            {keyword.phrase} price list ({updated})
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
                {products.slice(0, 15).map((p) => (
                  <tr key={p.id}>
                    <td className="px-4 py-3">
                      <Link href={productPath(p.slug)} className="font-semibold text-gray-900 hover:text-teal-700">
                        {p.name}
                      </Link>
                    </td>
                    <td className="px-4 py-3 text-gray-600">{p.store.name}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-right font-semibold text-gray-900">
                      {formatNaira(priceOf(p))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {page === 1 && (
        <section aria-labelledby="kw-faq" className="max-w-3xl space-y-4">
          <h2 id="kw-faq" className="oja-display text-xl font-800 text-gray-900">
            Buying {lower} in Nigeria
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
        <section aria-labelledby="kw-cities" className="space-y-3">
          <h2 id="kw-cities" className="oja-display text-lg font-800 text-gray-900">
            {keyword.phrase} by city
          </h2>
          <ul className="flex flex-wrap gap-2">
            {byCity.map(({ city, facet }) => (
              <li key={city.slug}>
                <Link
                  href={keywordCityPath(keyword.slug, city.slug)}
                  className="block rounded-full border border-gray-200 px-3 py-1.5 text-sm text-gray-700 hover:border-teal-400 hover:text-teal-700"
                >
                  {keyword.phrase} in {city.name} <span className="text-gray-400">({facet.productCount})</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {(related.length > 0 || categories.length > 0) && (
        <section aria-labelledby="kw-related" className="space-y-3">
          <h2 id="kw-related" className="oja-display text-lg font-800 text-gray-900">
            Related searches
          </h2>
          <ul className="flex flex-wrap gap-2">
            {related.map((k) => (
              <li key={k.slug}>
                <Link
                  href={keywordPath(k.slug)}
                  className="block rounded-full border border-gray-200 px-3 py-1.5 text-sm text-gray-700 hover:border-teal-400 hover:text-teal-700"
                >
                  {k.phrase}
                </Link>
              </li>
            ))}
            {categories.map((d) => (
              <li key={d.slug}>
                <Link
                  href={categoryPath(d.slug)}
                  className="block rounded-full bg-teal-50 px-3 py-1.5 text-sm font-semibold text-teal-800 hover:bg-teal-100"
                >
                  All {d.name}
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
            headline(keyword),
          )}
        />
      )}
      {page === 1 && <JsonLd data={faqJsonLd(faq)} />}
    </div>
  );
}
