import { cityOf } from "../cities";
import { EcomApiError, ecomFetch } from "../ecom-api";
import type {
  ApiResponse,
  MarketplaceStore,
  MarketplaceStoreDetail,
  Paginated,
  StoreSearchParams,
} from "../types";

/**
 * `GET /store` (`getAll`). Has no eligibility filter of its own: returns
 * every store regardless of product count (§3.3). Filtering to stores with
 * ≥1 eligible product belongs server-side (§8.4); this fetch doesn't
 * attempt a client-side substitute for the same pagination-integrity reason
 * documented in `lib/api/products.ts`.
 */
export async function searchStores(
  params: StoreSearchParams = {},
): Promise<Paginated<MarketplaceStore>> {
  const qs = new URLSearchParams();
  if (params.search) qs.set("search", params.search);
  qs.set("sortBy", params.sortBy || "createdAt:desc");
  qs.set("page", String(params.page || 1));
  qs.set("limit", String(params.limit || 12));

  const res = await ecomFetch<ApiResponse<Paginated<MarketplaceStore>>>(
    `/store?${qs.toString()}`,
    { method: "GET", revalidateSeconds: 120 },
  );

  return res.data;
}

/** Raw `GET /store/details/:slug` fields this app reads (the response also has the owner's email: never copied). */
interface RawStoreDetail {
  id: string;
  name: string;
  slug: string;
  status?: string;
  description?: string | null;
  logoUrl?: string | null;
  bannerUrl?: string | null;
  businessCity?: string | null;
  createdAt: string;
  updatedAt: string;
}

/**
 * One store by slug, for its Oja Square page. Same 4xx-is-null,
 * 5xx-throws rule as `getProduct`. The backend's public-store gate already
 * 404s/403s stores that aren't LIVE for anonymous callers; the status check
 * here is a second guard, not the only one.
 */
export async function getStore(slug: string): Promise<MarketplaceStoreDetail | null> {
  try {
    const res = await ecomFetch<ApiResponse<RawStoreDetail>>(
      `/store/details/${encodeURIComponent(slug)}`,
      { method: "GET", revalidateSeconds: 300 },
    );
    const raw = res.data;
    if (!raw || (raw.status && raw.status !== "LIVE")) return null;
    return {
      id: raw.id,
      name: raw.name,
      slug: raw.slug,
      description: raw.description ?? null,
      logoUrl: raw.logoUrl ?? null,
      bannerUrl: raw.bannerUrl ?? null,
      // The KYC address is private (the API no longer sends it); the city
      // the merchant chose to show is public.
      city: cityOf(raw.businessCity)?.name ?? (raw.businessCity?.trim() || null),
      createdAt: raw.createdAt,
      updatedAt: raw.updatedAt,
    };
  } catch (error) {
    if (error instanceof EcomApiError && error.status >= 400 && error.status < 500) {
      return null;
    }
    throw error;
  }
}
