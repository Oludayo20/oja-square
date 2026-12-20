import Link from "next/link";
import type { City } from "@/lib/cities";
import type { CityFacet } from "@/lib/keywords";
import { productPath } from "@/lib/routes";
import { formatNaira } from "@/lib/seo";
import { faqJsonLd, itemListJsonLd, type Crumb } from "@/lib/structured-data";
import type { MarketplaceProduct, PaginationMeta } from "@/lib/types";
import Breadcrumbs from "./Breadcrumbs";
import Pagination from "./Pagination";
import ProductCard from "./ProductCard";
import SellBanner from "./SellBanner";
import { JsonLd } from "./JsonLd";

/**
 * A "{thing} in {city}" page (Jiji's pattern), shared by keyword and
 * category city pages: products from stores in that city, a price list,
 * questions answered from those products, and links to the same thing in
 * other cities and to the nationwide page.
 */
export default function CityListing({
  thing,
  city,
  crumbs,
  basePath,
  products,
  pagination,
  page,
  otherCities,
  otherCityHref,
  nationwide,
}: {
  /** What's sold, as a shopper says it: "Oxford Shoe", "Shoes". */
  thing: string;
  city: City;
  crumbs: Crumb[];
  basePath: string;
  products: MarketplaceProduct[];
  pagination: PaginationMeta;
  page: number;
  otherCities: Array<{ city: City; facet: CityFacet }>;
  otherCityHref: (citySlug: string) => string;
  nationwide: { href: string; label: string };
}) {
  const lower = thing.toLowerCase();
  const prices = products.map((p) => Number(p.discountedPrice ?? p.price)).filter((n) => n > 0);
  const min = prices.length ? Math.min(...prices) : 0;
  const max = prices.length ? Math.max(...prices) : 0;
  const stores = [...new Set(products.map((p) => p.store.name))];
  const updated = new Date().toLocaleDateString("en-NG", { month: "long", year: "numeric" });

  const faq = [
    min > 0 && {
      question: `What is the price of ${lower} in ${city.name}?`,
      answer: `On Oja Square, prices for ${lower} from stores in ${city.name} range from ${formatNaira(min)}${max > min ? ` to ${formatNaira(max)}` : ""} (${updated}). Each store sets its own price.`,
    },
    stores.length > 0 && {
      question: `Where can I buy ${lower} in ${city.name}?`,
      answer: `${stores.slice(0, 5).join(", ")}${stores.length > 5 ? " and more" : ""} sell ${lower} in ${city.name} on Oja Square. Every product links to its store, so you buy straight from a seller in ${city.name}.`,
    },
  ].filter(Boolean) as Array<{ question: string; answer: string }>;

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 py-8 sm:px-6 lg:px-8">
      <Breadcrumbs crumbs={crumbs} />

      <header className="space-y-2">
        <h1 className="oja-display text-2xl font-800 text-gray-900 sm:text-3xl">
          {thing} in {city.name}
        </h1>
        <p className="max-w-3xl text-sm leading-relaxed text-gray-600">
          {pagination.total} {lower} listing{pagination.total === 1 ? "" : "s"} from stores in {city.name}
          {min > 0 && (
            <>
              , from <strong>{formatNaira(min)}</strong>
              {max > min && (
                <>
                  {" "}to <strong>{formatNaira(max)}</strong>
                </>
              )}
            </>
          )}
          . Buy from a seller near you.
        </p>
      </header>

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
        {products.map((product, i) => (
          <ProductCard key={product.id} product={product} priority={i < 4} />
        ))}
      </div>

      <Pagination pagination={pagination} basePath={basePath} searchParams={{}} />

      {page === 1 && products.length > 0 && (
        <section aria-labelledby="city-price-list" className="space-y-3">
          <h2 id="city-price-list" className="oja-display text-xl font-800 text-gray-900">
            {thing} prices in {city.name} ({updated})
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
                      {formatNaira(p.discountedPrice ?? p.price)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {page === 1 && faq.length > 0 && (
        <section aria-labelledby="city-faq" className="max-w-3xl space-y-4">
          <h2 id="city-faq" className="oja-display text-xl font-800 text-gray-900">
            Buying {lower} in {city.name}
          </h2>
          {faq.map((item) => (
            <div key={item.question}>
              <h3 className="font-bold text-gray-900">{item.question}</h3>
              <p className="mt-1 text-sm leading-relaxed text-gray-600">{item.answer}</p>
            </div>
          ))}
        </section>
      )}

      <section aria-labelledby="city-more" className="space-y-3">
        <h2 id="city-more" className="oja-display text-lg font-800 text-gray-900">
          {thing} in other cities
        </h2>
        <ul className="flex flex-wrap gap-2">
          {otherCities.map(({ city: other, facet }) => (
            <li key={other.slug}>
              <Link
                href={otherCityHref(other.slug)}
                className="block rounded-full border border-gray-200 px-3 py-1.5 text-sm text-gray-700 hover:border-teal-400 hover:text-teal-700"
              >
                {other.name} <span className="text-gray-400">({facet.productCount})</span>
              </Link>
            </li>
          ))}
          <li>
            <Link
              href={nationwide.href}
              className="block rounded-full bg-teal-50 px-3 py-1.5 text-sm font-semibold text-teal-800 hover:bg-teal-100"
            >
              {nationwide.label}
            </Link>
          </li>
        </ul>
      </section>

      <SellBanner />

      {products.length > 0 && (
        <JsonLd
          data={itemListJsonLd(
            products.map((p) => ({ name: p.name, path: productPath(p.slug) })),
            `${thing} in ${city.name}`,
          )}
        />
      )}
      {page === 1 && faq.length > 0 && <JsonLd data={faqJsonLd(faq)} />}
    </div>
  );
}
