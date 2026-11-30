import { ecomFetch } from "../ecom-api";
import type { ApiResponse } from "../types";

/** An upcoming event from a live Oja store (KHAIME_VS_OJA.md section 3). */
export interface SquareEvent {
  id: string;
  title: string;
  imageUrl: string | null;
  venue: string;
  city: string;
  startsAt: string;
  store: { name: string; slug: string };
  fromPrice: number | null;
  /** The event's page on the store's own site, where tickets are sold. */
  url: string;
}

/**
 * `GET /public/square/events`: published events the merchant left on "show
 * on Oja Square", soonest first. Never fails the page: a home page without
 * the events strip is better than no home page.
 */
export async function upcomingEvents(limit = 8): Promise<SquareEvent[]> {
  try {
    const res = await ecomFetch<ApiResponse<SquareEvent[]>>(`/public/square/events?take=${limit}`, { method: "GET", revalidateSeconds: 120 });
    return res.data ?? [];
  } catch {
    return [];
  }
}
