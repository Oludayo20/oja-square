import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { cache } from "react";
import { BadgeCheck, ShieldCheck, Star, Store as StoreIcon } from "lucide-react";
import { getProduct, searchProducts } from "@/lib/api/products";
import { getDepartment, departmentSlugFor } from "@/lib/departments";
import { keywordsForProduct } from "@/lib/keywords";
import { getStoreHandoffCheckoutUrl } from "@/lib/oja-links";
import { isLikelyRealProduct } from "@/lib/quality";
import { categoryPath, keywordPath, productPath, storePath } from "@/lib/routes";
import { formatNaira, stripHtml, toParagraphs, truncate } from "@/lib/seo";
import { productImages, productJsonLd, type Crumb } from "@/lib/structured-data";
import { sortProductsImageFirst } from "@/lib/sort";
import type { MarketplaceProductDetail } from "@/lib/types";
import Breadcrumbs from "@/components/Breadcrumbs";
import ProductCard from "@/components/ProductCard";
import { JsonLd } from "@/components/JsonLd";
import MediaImage from "@/components/MediaImage";

/**
 * A product's own page on Oja Square: the page that ranks.
 *
 * This is the core of marketplace SEO. Jumia and Temu get most of their
 * search traffic from product pages ("tecno spark 20 price", "ankara gown
 * for sale"); before this page existed, every Oja Square card linked out
 * to the store subdomain, so oja.com.ng had nothing of its own to rank and
 * passed all its link value away.
 *
 * Built on first visit, then cached and refreshed every 5 minutes (ISR):
 * crawlers always get full HTML, and the API sees one fetch per product
 * per window, not one per crawl.
 */
export const revalidate = 300;

export function generateStaticParams() {
  return [];
}

interface Props {
  params: Promise<{ slug: string }>;
}

// generateMetadata and the page both need the product; `cache` makes it one fetch.
const loadProduct = cache(getProduct);

function priceOf(product: MarketplaceProductDetail) {
  return product.discountedPrice ?? product.price;
}

function discountPercent(product: MarketplaceProductDetail): number {
  if (!product.discountedPrice) return 0;
  const was = Number(product.price);
  const now = Number(product.discountedPrice);
  if (!(was > 0) || !(now < was)) return 0;
  return Math.round(((was - now) / was) * 100);
}

/** Drafts, paused and archived products have no public page. Sold-out ones keep theirs. */
function isPublic(product: MarketplaceProductDetail): boolean {
  return product.status === "ACTIVE" || product.status === "SOLD_OUT";
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const product = await loadProduct(slug);
  if (!product || !isPublic(product)) {
    return { title: "Product not found", robots: { index: false, follow: true } };
  }

  const price = formatNaira(priceOf(product));
  const off = discountPercent(product);

  // Merchant-written SEO title wins: it's their product and their words.
  // Otherwise lead with the name and the price, which is what a shopper
  // scans for in results (Jumia and Temu both put price-led copy here).
  const title = product.seoTitle || `${product.name}: ${price} at ${product.store.name}`;

  const summary = stripHtml(product.shortDescription) || stripHtml(product.longDescription);
  const description = truncate(
    product.seoDescription ||
      `Buy ${product.name} in Nigeria for ${price}${off ? ` (${off}% off)` : ""} from ${product.store.name} on Oja Square.` +
        (summary ? ` ${summary}` : " Pay securely and buy directly from the store."),
    158,
  );

  const canonical = productPath(product.slug);
  const images = productImages(product).slice(0, 4);

  // Index real, in-catalogue products. Seed/test-looking listings render
  // for anyone with the link but stay out of the index, so they can't drag
  // down the site's overall quality score.
  const indexable = isLikelyRealProduct(product);

  return {
    title,
    description,
    alternates: { canonical },
    robots: indexable ? { index: true, follow: true } : { index: false, follow: true },
    openGraph: {
      type: "website",
      url: canonical,
      title: `${title} | Oja Square`,
      description,
      images: images.map((url) => ({ url, alt: product.name })),
    },
    twitter: {
      card: images.length ? "summary_large_image" : "summary",
      title,
      description,
      images,
    },
  };
}

export default async function ProductPage({ params }: Props) {
  const { slug } = await params;
  const product = await loadProduct(slug);
  if (!product || !isPublic(product)) notFound();

  // The API also finds a product by id. Send any such URL to the one
  // canonical slug URL (308) so links and old shares consolidate on it.
  if (product.slug !== slug) permanentRedirect(productPath(product.slug));

  const department = product.category
    ? await getDepartment(departmentSlugFor(product.category.name))
    : null;

  const [related, fromStore, searches] = await Promise.all([
    department
      ? searchProducts({ categoryIds: department.categoryIds, sortBy: "soldCount:desc", limit: 13 }, 300)
          .then((r) => r.items)
          .catch(() => [])
      : Promise.resolve([]),
    searchProducts({ storeId: product.store.id, sortBy: "soldCount:desc", limit: 9 }, 300)
      .then((r) => r.items)
      .catch(() => []),
    keywordsForProduct(product.id).catch(() => []),
  ]);

  const relatedItems = sortProductsImageFirst(
    related.filter((p) => p.id !== product.id && isLikelyRealProduct(p)),
  ).slice(0, 12);
  const storeItems = fromStore
    .filter((p) => p.id !== product.id && p.status === "ACTIVE" && isLikelyRealProduct(p))
    .slice(0, 8);

  const images = productImages(product);
  const off = discountPercent(product);
  const paragraphs = toParagraphs(product.longDescription || product.shortDescription);
  const crumbs: Crumb[] = [
    { name: "Oja Square", path: "/" },
    department
      ? { name: department.name, path: categoryPath(department.slug) }
      : { name: "Products", path: "/products" },
    { name: product.name, path: productPath(product.slug) },
  ];

  return (
    <div className="mx-auto max-w-7xl space-y-10 px-4 py-8 sm:px-6 lg:px-8">
      <Breadcrumbs crumbs={crumbs} />

      <div className="grid gap-8 lg:grid-cols-2">
        <section aria-label="Product images" className="space-y-3">
          <div className="relative aspect-square overflow-hidden rounded-3xl border border-gray-100 bg-gray-50">
            <MediaImage
              kind="product"
              src={images[0]}
              alt={`${product.name} from ${product.store.name}`}
              priority
              sizes="(min-width: 1024px) 50vw, 100vw"
              className="object-cover"
              iconClassName="h-16 w-16"
            />
          </div>
          {images.length > 1 && (
            <ul className="grid grid-cols-5 gap-2">
              {images.slice(1, 6).map((src, i) => (
                <li key={src} className="relative aspect-square overflow-hidden rounded-xl border border-gray-100 bg-gray-50">
                  <MediaImage
                    kind="product"
                    src={src}
                    alt={`${product.name}, photo ${i + 2}`}
                    sizes="20vw"
                    className="object-cover"
                    iconClassName="h-6 w-6"
                  />
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="space-y-5">
          <Link
            href={storePath(product.store.slug)}
            className="inline-flex items-center gap-1.5 text-xs font-black uppercase tracking-wide text-teal-700 hover:underline"
          >
            <StoreIcon className="h-3.5 w-3.5" />
            {product.store.name}
          </Link>

          <h1 className="oja-display text-2xl font-800 leading-tight text-gray-900 sm:text-3xl">
            {product.name}
          </h1>

          {product.reviewCount > 0 && product.rating > 0 && (
            <a href="#reviews" className="flex items-center gap-1.5 text-sm text-gray-600">
              <Star className="h-4 w-4 fill-amber-500 text-amber-500" />
              <span className="font-bold text-gray-900">{product.rating.toFixed(1)}</span>
              <span>
                ({product.reviewCount} review{product.reviewCount === 1 ? "" : "s"})
              </span>
            </a>
          )}

          <div className="flex flex-wrap items-baseline gap-3">
            <span className="oja-display text-3xl font-800 text-gray-900">
              {formatNaira(priceOf(product))}
            </span>
            {off > 0 && (
              <>
                <span className="text-base text-gray-400 line-through">{formatNaira(product.price)}</span>
                <span className="rounded-full bg-orange-500 px-2.5 py-0.5 text-xs font-800 text-white">
                  -{off}%
                </span>
              </>
            )}
          </div>

          <p className={`text-sm font-semibold ${product.inStock ? "text-teal-700" : "text-red-600"}`}>
            {product.inStock ? "In stock" : "Sold out"}
            {product.soldCount > 0 && (
              <span className="font-normal text-gray-500"> · {product.soldCount} sold</span>
            )}
          </p>

          {product.inStock ? (
            <a
              href={getStoreHandoffCheckoutUrl({ storeSlug: product.store.slug, productId: product.id })}
              className="block w-full rounded-full bg-teal-600 px-6 py-3.5 text-center font-bold text-white shadow-sm shadow-teal-600/20 hover:bg-teal-700 sm:w-auto sm:min-w-64"
            >
              Buy now
            </a>
          ) : (
            <Link
              href={storePath(product.store.slug)}
              className="block w-full rounded-full border border-teal-600 px-6 py-3.5 text-center font-bold text-teal-700 hover:bg-teal-50 sm:w-auto sm:min-w-64"
            >
              See what else {product.store.name} sells
            </Link>
          )}

          <p className="flex items-start gap-2 text-xs text-gray-500">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-teal-600" />
            You check out on {product.store.name}&rsquo;s own Oja store and pay securely with Paystack.
          </p>

          <dl className="grid grid-cols-2 gap-x-4 gap-y-2 rounded-2xl border border-gray-100 bg-gray-50 p-4 text-sm">
            <dt className="text-gray-500">Sold by</dt>
            <dd>
              <Link href={storePath(product.store.slug)} className="font-semibold text-teal-700 hover:underline">
                {product.store.name}
              </Link>
            </dd>
            {department && (
              <>
                <dt className="text-gray-500">Category</dt>
                <dd>
                  <Link href={categoryPath(department.slug)} className="font-semibold text-teal-700 hover:underline">
                    {department.name}
                  </Link>
                </dd>
              </>
            )}
            {product.brand && (
              <>
                <dt className="text-gray-500">Brand</dt>
                <dd className="font-semibold text-gray-800">{product.brand.name}</dd>
              </>
            )}
            <dt className="text-gray-500">Condition</dt>
            <dd className="font-semibold text-gray-800">{product.condition === "USED" ? "Used" : "New"}</dd>
          </dl>
        </section>
      </div>

      {paragraphs.length > 0 && (
        <section aria-labelledby="about-title" className="max-w-3xl space-y-3">
          <h2 id="about-title" className="oja-display text-xl font-800 text-gray-900">
            About this product
          </h2>
          {paragraphs.map((p, i) => (
            <p key={i} className="text-sm leading-relaxed text-gray-700">
              {p}
            </p>
          ))}
        </section>
      )}

      {product.reviews.length > 0 && (
        <section id="reviews" aria-labelledby="reviews-title" className="max-w-3xl space-y-4">
          <h2 id="reviews-title" className="oja-display text-xl font-800 text-gray-900">
            Customer reviews
          </h2>
          <ul className="space-y-3">
            {product.reviews.map((review) => (
              <li key={review.id} className="rounded-2xl border border-gray-100 p-4">
                <div className="flex items-center gap-2 text-sm">
                  <span className="flex" aria-label={`${review.rating} out of 5 stars`}>
                    {Array.from({ length: 5 }, (_, i) => (
                      <Star
                        key={i}
                        className={`h-3.5 w-3.5 ${i < review.rating ? "fill-amber-500 text-amber-500" : "text-gray-200"}`}
                      />
                    ))}
                  </span>
                  <span className="font-semibold text-gray-800">{review.authorName}</span>
                  {review.verified && (
                    <span className="flex items-center gap-0.5 text-xs text-teal-700">
                      <BadgeCheck className="h-3.5 w-3.5" /> Verified buyer
                    </span>
                  )}
                  <time dateTime={review.createdAt} className="ml-auto text-xs text-gray-400">
                    {new Date(review.createdAt).toLocaleDateString("en-NG", { dateStyle: "medium" })}
                  </time>
                </div>
                {review.comment && <p className="mt-2 text-sm text-gray-700">{review.comment}</p>}
              </li>
            ))}
          </ul>
        </section>
      )}

      {storeItems.length > 0 && (
        <ProductRail title={`More from ${product.store.name}`} href={storePath(product.store.slug)} items={storeItems} />
      )}

      {relatedItems.length > 0 && department && (
        <ProductRail
          title={`More ${department.name} on Oja Square`}
          href={categoryPath(department.slug)}
          items={relatedItems}
        />
      )}

      {searches.length > 0 && (
        <section aria-labelledby="related-searches" className="space-y-3">
          <h2 id="related-searches" className="oja-display text-lg font-800 text-gray-900">
            Related searches
          </h2>
          <ul className="flex flex-wrap gap-2">
            {searches.map((k) => (
              <li key={k.slug}>
                <Link
                  href={keywordPath(k.slug)}
                  className="block rounded-full border border-gray-200 px-3 py-1.5 text-sm text-gray-700 hover:border-teal-400 hover:text-teal-700"
                >
                  {k.phrase} price in Nigeria
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <JsonLd data={productJsonLd(product)} />
    </div>
  );
}

function ProductRail({
  title,
  href,
  items,
}: {
  title: string;
  href: string;
  items: Awaited<ReturnType<typeof searchProducts>>["items"];
}) {
  return (
    <section className="space-y-4">
      <div className="flex items-end justify-between gap-4">
        <h2 className="oja-display text-xl font-800 text-gray-900">{title}</h2>
        <Link href={href} className="shrink-0 text-sm font-semibold text-teal-700 hover:underline">
          See all
        </Link>
      </div>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
        {items.map((item) => (
          <ProductCard key={item.id} product={item} />
        ))}
      </div>
    </section>
  );
}
