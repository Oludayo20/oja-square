/**
 * schema.org JSON-LD builders. Pure functions: pages pass data in, get a
 * plain object out, and render it with `<JsonLd>`.
 *
 * Rule for everything here: describe only what is true and visible on the
 * page. Google's structured-data policy treats markup that doesn't match
 * the visible content as spam (a manual action can strip every rich
 * result on the domain), so there is no invented shipping cost, return
 * policy, rating or stock level.
 */

import { getMediaUrl, getPrimaryImageUrl } from "./ecom-api";
import { getStorefrontUrl } from "./oja-links";
import { productPath, storePath } from "./routes";
import { absoluteUrl, getSiteUrl, machinePrice, stripHtml, truncate } from "./seo";
import type { MarketplaceProductDetail, MarketplaceStoreDetail } from "./types";

const ORG_ID = () => `${getSiteUrl()}/#organization`;

export interface Crumb {
  name: string;
  path: string;
}

export function breadcrumbJsonLd(crumbs: Crumb[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: crumbs.map((crumb, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: crumb.name,
      item: absoluteUrl(crumb.path),
    })),
  };
}

export function itemListJsonLd(items: Array<{ name: string; path: string }>, name?: string) {
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    ...(name ? { name } : {}),
    numberOfItems: items.length,
    itemListElement: items.map((item, i) => ({
      "@type": "ListItem",
      position: i + 1,
      url: absoluteUrl(item.path),
      name: item.name,
    })),
  };
}

export function faqJsonLd(faq: ReadonlyArray<{ question: string; answer: string }>) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faq.map(({ question, answer }) => ({
      "@type": "Question",
      name: question,
      acceptedAnswer: { "@type": "Answer", text: answer },
    })),
  };
}

/** All gallery images as absolute URLs, thumbnail first, no duplicates. */
export function productImages(product: Pick<MarketplaceProductDetail, "thumbnail" | "imageUrls">): string[] {
  const urls = [getPrimaryImageUrl(product), ...product.imageUrls.map(getMediaUrl)].filter(Boolean);
  return [...new Set(urls)];
}

/**
 * Product + Offer, the markup behind price, stock and star snippets in
 * search results and Google's free Shopping listings ("merchant listing"
 * experiences). The offer's seller is the store, not Oja: the store is who
 * the buyer actually pays.
 */
export function productJsonLd(product: MarketplaceProductDetail) {
  const url = absoluteUrl(productPath(product.slug));
  const price = product.discountedPrice ?? product.price;
  const description = truncate(
    stripHtml(product.longDescription) ||
      stripHtml(product.shortDescription) ||
      `${product.name} from ${product.store.name}, sold on Oja Square.`,
    5000,
  );

  const data: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "Product",
    "@id": `${url}#product`,
    name: product.name,
    url,
    sku: product.id,
    description,
    image: productImages(product),
    ...(product.category ? { category: product.category.name } : {}),
    ...(product.brand ? { brand: { "@type": "Brand", name: product.brand.name } } : {}),
    offers: {
      "@type": "Offer",
      url,
      priceCurrency: product.currency,
      price: machinePrice(price),
      availability: product.inStock
        ? "https://schema.org/InStock"
        : "https://schema.org/OutOfStock",
      itemCondition:
        product.condition === "USED"
          ? "https://schema.org/UsedCondition"
          : "https://schema.org/NewCondition",
      seller: {
        "@type": "Organization",
        name: product.store.name,
        url: absoluteUrl(storePath(product.store.slug)),
      },
      // On sale: the original price, which Google can show struck through.
      ...(product.discountedPrice && Number(product.discountedPrice) < Number(product.price)
        ? {
            priceSpecification: {
              "@type": "UnitPriceSpecification",
              priceType: "https://schema.org/StrikethroughPrice",
              price: machinePrice(product.price),
              priceCurrency: product.currency,
            },
          }
        : {}),
    },
  };

  // Only real reviews, and only when there are some: an aggregateRating
  // with zero reviews is invalid and a common reason for a manual action.
  if (product.reviewCount > 0 && product.rating > 0) {
    data.aggregateRating = {
      "@type": "AggregateRating",
      ratingValue: product.rating.toFixed(1),
      reviewCount: product.reviewCount,
      bestRating: 5,
      worstRating: 1,
    };
    const written = product.reviews.filter((r) => r.comment).slice(0, 5);
    if (written.length) {
      data.review = written.map((r) => ({
        "@type": "Review",
        reviewRating: { "@type": "Rating", ratingValue: r.rating, bestRating: 5, worstRating: 1 },
        author: { "@type": "Person", name: r.authorName },
        datePublished: r.createdAt.slice(0, 10),
        reviewBody: r.comment,
      }));
    }
  }

  return data;
}

/** A seller page: OnlineStore, linked to its own storefront and to Oja as the platform. */
export function storeJsonLd(store: MarketplaceStoreDetail, productCount: number) {
  const url = absoluteUrl(storePath(store.slug));
  const logo = getMediaUrl(store.logoUrl);
  return {
    "@context": "https://schema.org",
    "@type": "OnlineStore",
    "@id": `${url}#store`,
    name: store.name,
    url,
    sameAs: [getStorefrontUrl(store.slug)],
    ...(logo ? { logo, image: logo } : {}),
    ...(store.description ? { description: truncate(stripHtml(store.description), 500) } : {}),
    ...(store.city
      ? {
          address: {
            "@type": "PostalAddress",
            addressLocality: store.city,
            addressCountry: "NG",
          },
        }
      : {}),
    parentOrganization: { "@id": ORG_ID() },
    ...(productCount > 0
      ? {
          hasOfferCatalog: {
            "@type": "OfferCatalog",
            name: `${store.name} products`,
            numberOfItems: productCount,
          },
        }
      : {}),
  };
}
