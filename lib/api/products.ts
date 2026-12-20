import { EcomApiError, ecomFetch } from "../ecom-api";
import type {
  ApiResponse,
  ItemCondition,
  MarketplaceProduct,
  MarketplaceProductDetail,
  Paginated,
  ProductReview,
  ProductSearchParams,
} from "../types";

/**
 * `POST /product/search` (`getAllProducts`). Deliberately sends
 * `status: "ACTIVE"` explicitly: don't rely on the endpoint's own default,
 * which (as of writing) has none, and returns every status including
 * DRAFT/PAUSED/ARCHIVED and the invisible Oja Flash snapshot products if the
 * caller omits it. See `oja-docs/OJA_MARKETPLACE_FEATURE.md` §3.1.
 *
 * The in-stock half of §3.1's eligibility rule (`inventory.quantity > 0` or
 * untracked) has **no query param on this endpoint at all**: it can only be
 * enforced correctly in the database query, because filtering client-side
 * after the fact would desync `pagination.total`/`totalPages` from what's
 * actually shown (a page could render fewer than `limit` items, or a "next
 * page" button that leads to an empty page). That backend fix (§3.1, §8.4)
 * is a prerequisite for this page being fully correct, not an enhancement.
 * This function does not attempt to paper over it client-side.
 *
 * `revalidateSeconds` defaults to 60 (§2.1c's "listings can be shorter"
 * guidance): pass it explicitly, don't drop it. `ecomFetch` treats a
 * missing value as `cache: "no-store"`, which forces whole-route dynamic
 * rendering in any page that calls this: including ones like the home
 * page that have no other reason to be dynamic.
 */
export async function searchProducts(
  params: ProductSearchParams,
  revalidateSeconds = 60,
): Promise<Paginated<MarketplaceProduct>> {
  const res = await ecomFetch<ApiResponse<Paginated<MarketplaceProduct>>>(
    "/product/search",
    {
      method: "POST",
      revalidateSeconds,
      body: JSON.stringify({
        status: "ACTIVE",
        search: params.search || undefined,
        storeId: params.storeId || undefined,
        brandIds: params.brandIds?.length ? params.brandIds : undefined,
        cities: params.cities?.length ? params.cities : undefined,
        categoryIds: params.categoryIds?.length ? params.categoryIds : undefined,
        minPrice: params.minPrice,
        maxPrice: params.maxPrice,
        hasDiscount: params.hasDiscount || undefined,
        sortBy: params.sortBy || "createdAt:desc",
        page: params.page || 1,
        limit: params.limit || 24,
      }),
    },
  );

  return res.data;
}

/**
 * ACTIVE + in stock (or not stock-tracked): §3.1's eligibility rule,
 * evaluated per item for display-time decisions (e.g. hiding a stale card),
 * not as a page-level list filter (see the caveat above).
 */
export function isEligible(product: MarketplaceProduct): boolean {
  if (product.status !== "ACTIVE") return false;
  const inv = product.inventory;
  if (!inv) return true;
  if (!inv.trackQuantity) return true;
  return inv.quantity > 0;
}

/** Raw `GET /product/:slug` fields this app reads. Everything else in the response is ignored. */
interface RawProductDetail {
  id: string;
  name: string;
  slug: string;
  seoTitle?: string | null;
  seoDescription?: string | null;
  shortDescription?: string | null;
  longDescription?: string | null;
  productType?: string;
  status: MarketplaceProduct["status"];
  price: string | number;
  discountedPrice?: string | number | null;
  currency?: string;
  imageUrls?: string[] | null;
  thumbnail?: string | null;
  tags?: string[] | null;
  rating?: string | number | null;
  totalReviews?: number | null;
  soldCount?: number | null;
  store: { id: string; name: string; slug: string; logoUrl?: string | null };
  category?: { id: string; name: string } | null;
  brand?: { id: string; name: string } | null;
  inventory?: { quantity: number; trackQuantity: boolean } | null;
  secondHandDetails?: { condition?: string | null } | null;
  reviews?: Array<{
    id: string;
    rating: number;
    comment?: string | null;
    verified?: boolean;
    createdAt: string;
    user?: { name?: string | null } | null;
  }> | null;
  _count?: { reviews?: number } | null;
  updatedAt: string;
}

function conditionOf(raw: RawProductDetail): ItemCondition {
  if (raw.productType !== "SECOND_HAND") return "NEW";
  // `NEW` on a second-hand listing means unused-with-tags; anything else was owned.
  return raw.secondHandDetails?.condition === "NEW" ? "NEW" : "USED";
}

/** First name and last initial only: a review page is public, a buyer's full name doesn't need to be. */
function reviewerName(name: string | null | undefined): string {
  const parts = (name ?? "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "Oja shopper";
  return parts.length === 1 ? parts[0] : `${parts[0]} ${parts[parts.length - 1][0]}.`;
}

function toProductDetail(raw: RawProductDetail): MarketplaceProductDetail {
  const reviews: ProductReview[] = (raw.reviews ?? []).map((r) => ({
    id: r.id,
    rating: r.rating,
    comment: r.comment?.trim() || null,
    verified: Boolean(r.verified),
    createdAt: r.createdAt,
    authorName: reviewerName(r.user?.name),
  }));
  const inv = raw.inventory;
  return {
    id: raw.id,
    name: raw.name,
    slug: raw.slug,
    seoTitle: raw.seoTitle?.trim() || null,
    seoDescription: raw.seoDescription?.trim() || null,
    shortDescription: raw.shortDescription ?? null,
    longDescription: raw.longDescription ?? null,
    productType: raw.productType ?? "PHYSICAL",
    status: raw.status,
    price: String(raw.price),
    discountedPrice: raw.discountedPrice == null ? null : String(raw.discountedPrice),
    currency: raw.currency || "NGN",
    imageUrls: (raw.imageUrls ?? []).filter((u) => u?.trim()),
    thumbnail: raw.thumbnail ?? null,
    tags: raw.tags ?? [],
    rating: Number(raw.rating) || 0,
    reviewCount: raw._count?.reviews ?? raw.totalReviews ?? reviews.length,
    soldCount: raw.soldCount ?? 0,
    inStock:
      raw.status === "ACTIVE" && (!inv || !inv.trackQuantity || inv.quantity > 0),
    condition: conditionOf(raw),
    store: {
      id: raw.store.id,
      name: raw.store.name,
      slug: raw.store.slug,
      logoUrl: raw.store.logoUrl ?? null,
    },
    category: raw.category ? { id: raw.category.id, name: raw.category.name } : null,
    brand: raw.brand ? { id: raw.brand.id, name: raw.brand.name } : null,
    reviews,
    updatedAt: raw.updatedAt,
  };
}

/**
 * One product by slug, for its Oja Square page. `null` when it doesn't
 * exist or isn't public (hidden by plan, store not live): the backend
 * answers those with a 4xx. A 5xx is thrown, not turned into `null`, so a
 * backend outage renders an error page instead of a 404, and Google
 * doesn't drop a real product from its index because the API blinked.
 *
 * No `countView`: crawler and ISR fetches must never inflate view counts.
 */
export async function getProduct(slug: string): Promise<MarketplaceProductDetail | null> {
  try {
    const res = await ecomFetch<ApiResponse<RawProductDetail>>(
      `/product/${encodeURIComponent(slug)}`,
      { method: "GET", revalidateSeconds: 300 },
    );
    return res.data ? toProductDetail(res.data) : null;
  } catch (error) {
    if (error instanceof EcomApiError && error.status >= 400 && error.status < 500) {
      return null;
    }
    throw error;
  }
}
