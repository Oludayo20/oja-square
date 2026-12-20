import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { ExternalLink, MapPin } from "lucide-react";
import { getStore } from "@/lib/api/stores";
import { searchProducts } from "@/lib/api/products";
import { departmentSlugFor } from "@/lib/departments";
import { getMediaUrl } from "@/lib/ecom-api";
import { getStorefrontUrl } from "@/lib/oja-links";
import { isLikelyRealProduct, isLikelyRealStore } from "@/lib/quality";
import { categoryPath, paginatedPath, parsePage, productPath, storePath } from "@/lib/routes";
import { stripHtml, toParagraphs, truncate } from "@/lib/seo";
import { itemListJsonLd, storeJsonLd } from "@/lib/structured-data";
import Breadcrumbs from "@/components/Breadcrumbs";
import Pagination from "@/components/Pagination";
import ProductCard from "@/components/ProductCard";
import { JsonLd } from "@/components/JsonLd";
import MediaImage from "@/components/MediaImage";

/**
 * A seller's page on Oja Square (Jumia's and Temu's seller pages are the
 * model): who they are, where they are, and everything they sell, with
 * each product linking to its own Oja Square page. It ranks for the
 * store's name and gives every product page a second internal link.
 *
 * It complements, not copies, the store's own site at `{slug}.useoja.com`,
 * which it links to (and lists as `sameAs` in the JSON-LD).
 */
export const revalidate = 300;

const PAGE_SIZE = 24;

interface Props {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ page?: string }>;
}

const loadStore = cache(getStore);

/** First page of the store's products, shared by metadata (count) and the page. */
const loadProducts = cache((storeId: string, page: number) =>
  searchProducts({ storeId, sortBy: "soldCount:desc", page, limit: PAGE_SIZE }, 300),
);

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const store = await loadStore(slug);
  if (!store) return { title: "Store not found", robots: { index: false, follow: true } };

  const page = parsePage(query.page);
  const { pagination } = await loadProducts(store.id, page);
  const count = pagination.total;

  const base = `${store.name}: Shop ${count} Product${count === 1 ? "" : "s"} Online`;
  const title = page > 1 ? `${base} (Page ${page})` : base;
  const about = stripHtml(store.description);
  const description = truncate(
    `Shop ${store.name} on Oja Square${store.city ? `, based in ${store.city}` : ""}. ` +
      (about || `Browse ${count} products and buy directly from the store.`),
    158,
  );
  const canonical = paginatedPath(storePath(store.slug), page);
  const logo = getMediaUrl(store.logoUrl);

  // A store with nothing for sale, or that looks like test data, stays out of the index.
  const indexable = count > 0 && isLikelyRealStore(store);

  return {
    title,
    description,
    alternates: { canonical },
    robots: indexable ? { index: true, follow: true } : { index: false, follow: true },
    openGraph: {
      title: `${title} | Oja Square`,
      description,
      url: canonical,
      ...(logo ? { images: [{ url: logo, alt: `${store.name} logo` }] } : {}),
    },
  };
}

export default async function StorePage({ params, searchParams }: Props) {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const store = await loadStore(slug);
  if (!store) notFound();

  const page = parsePage(query.page);
  const { items, pagination } = await loadProducts(store.id, page);
  if (page > 1 && items.length === 0) notFound();

  // `storeId` search skips the backend's live-store filter, so filter to ACTIVE here.
  const products = items.filter((p) => p.status === "ACTIVE" && isLikelyRealProduct(p));
  const logo = getMediaUrl(store.logoUrl);
  const about = toParagraphs(store.description);
  const categories = [
    ...new Map(
      products
        .filter((p) => p.category)
        .map((p) => [departmentSlugFor(p.category!.name), p.category!.name]),
    ),
  ].filter(([key]) => key);

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 py-8 sm:px-6 lg:px-8">
      <Breadcrumbs
        crumbs={[
          { name: "Oja Square", path: "/" },
          { name: "Stores", path: "/stores" },
          { name: store.name, path: storePath(store.slug) },
        ]}
      />

      <header className="flex flex-col gap-5 rounded-3xl border border-gray-100 bg-white p-6 shadow-sm sm:flex-row sm:items-center">
        <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-full bg-teal-50 ring-4 ring-white">
          <MediaImage
            kind="store"
            src={logo}
            alt={`${store.name} logo`}
            priority
            sizes="80px"
            className="object-cover"
            iconClassName="h-8 w-8"
          />
        </div>
        <div className="min-w-0 flex-1 space-y-1.5">
          <h1 className="oja-display text-2xl font-800 text-gray-900">{store.name}</h1>
          {store.city && (
            <p className="flex items-center gap-1 text-sm text-gray-500">
              <MapPin className="h-4 w-4 shrink-0" />
              {store.city}
            </p>
          )}
          <p className="text-sm text-gray-600">
            {pagination.total} product{pagination.total === 1 ? "" : "s"} on Oja Square · Selling on Oja since{" "}
            {new Date(store.createdAt).toLocaleDateString("en-NG", { month: "long", year: "numeric" })}
          </p>
        </div>
        <a
          href={getStorefrontUrl(store.slug)}
          className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full border border-teal-600 px-5 py-2.5 text-sm font-bold text-teal-700 hover:bg-teal-50"
        >
          Visit their store <ExternalLink className="h-4 w-4" />
        </a>
      </header>

      {about.length > 0 && page === 1 && (
        <section aria-labelledby="about-store" className="max-w-3xl space-y-2">
          <h2 id="about-store" className="oja-display text-lg font-800 text-gray-900">
            About {store.name}
          </h2>
          {about.map((p, i) => (
            <p key={i} className="text-sm leading-relaxed text-gray-700">
              {p}
            </p>
          ))}
        </section>
      )}

      {categories.length > 1 && (
        <nav aria-label={`${store.name} categories`} className="flex flex-wrap gap-2">
          {categories.map(([key, name]) => (
            <Link
              key={key}
              href={categoryPath(key)}
              className="rounded-full border border-gray-200 px-3 py-1.5 text-sm text-gray-700 hover:border-teal-400 hover:text-teal-700"
            >
              {name}
            </Link>
          ))}
        </nav>
      )}

      <section aria-labelledby="store-products" className="space-y-4">
        <h2 id="store-products" className="oja-display text-xl font-800 text-gray-900">
          Products from {store.name}
        </h2>
        {products.length > 0 ? (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {products.map((product, i) => (
              <ProductCard key={product.id} product={product} priority={i < 4} />
            ))}
          </div>
        ) : (
          <p className="py-16 text-center text-gray-500">This store has nothing listed right now.</p>
        )}
      </section>

      <Pagination pagination={pagination} basePath={storePath(store.slug)} searchParams={{}} />

      <JsonLd data={storeJsonLd(store, pagination.total)} />
      {products.length > 0 && (
        <JsonLd
          data={itemListJsonLd(
            products.map((p) => ({ name: p.name, path: productPath(p.slug) })),
            `Products from ${store.name}`,
          )}
        />
      )}
    </div>
  );
}
