import { getMediaUrl, getPrimaryImageUrl } from "@/lib/ecom-api";
import { productPath } from "@/lib/routes";
import { absoluteUrl, machinePrice, stripHtml, truncate } from "@/lib/seo";
import { productSitemapCount, productsForSitemap } from "@/lib/sitemaps";
import type { MarketplaceProduct } from "@/lib/types";

/**
 * Google Merchant Center product feed (RSS 2.0 + `g:` namespace) at
 * `/feeds/google-shopping.xml`.
 *
 * Submitting this in Merchant Center puts Oja products in Google's free
 * Shopping listings, the Shopping tab and Images: the channel behind a
 * large share of Jumia's and Temu's search traffic. Every value matches
 * what the product page shows (Merchant Center rejects price or stock
 * mismatches), and every link is the product's Oja Square page.
 *
 * Rebuilt at most hourly. Products without an image are skipped: Google
 * requires one.
 */
export const revalidate = 3600;

function xml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;")
    // Characters XML 1.0 forbids (stray control bytes in merchant copy).
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "");
}

function inStock(p: MarketplaceProduct): boolean {
  const inv = p.inventory;
  return p.status === "ACTIVE" && (!inv || !inv.trackQuantity || inv.quantity > 0);
}

function item(p: MarketplaceProduct): string | null {
  const image = getPrimaryImageUrl(p);
  if (!image) return null;
  const extra = [...new Set(p.imageUrls.map(getMediaUrl).filter((u) => u && u !== image))].slice(0, 10);
  const description = truncate(
    stripHtml(p.shortDescription) || `${p.name} from ${p.store.name}, sold on Oja Square.`,
    5000,
  );
  const sale =
    p.discountedPrice && Number(p.discountedPrice) < Number(p.price)
      ? `<g:sale_price>${machinePrice(p.discountedPrice)} ${xml(p.currency)}</g:sale_price>`
      : "";
  const lines = [
    `<g:id>${xml(p.id)}</g:id>`,
    `<g:title>${xml(truncate(p.name, 150))}</g:title>`,
    `<g:description>${xml(description)}</g:description>`,
    `<g:link>${xml(absoluteUrl(productPath(p.slug)))}</g:link>`,
    `<g:image_link>${xml(image)}</g:image_link>`,
    ...extra.map((u) => `<g:additional_image_link>${xml(u)}</g:additional_image_link>`),
    `<g:availability>${inStock(p) ? "in_stock" : "out_of_stock"}</g:availability>`,
    `<g:price>${machinePrice(p.price)} ${xml(p.currency)}</g:price>`,
    sale,
    `<g:condition>${p.productType === "SECOND_HAND" ? "used" : "new"}</g:condition>`,
    p.brand ? `<g:brand>${xml(p.brand.name)}</g:brand>` : "",
    // Independent merchants rarely have GTINs; saying so avoids disapprovals.
    `<g:identifier_exists>no</g:identifier_exists>`,
    p.category ? `<g:product_type>${xml(p.category.name)}</g:product_type>` : "",
    `<g:custom_label_0>${xml(p.store.name)}</g:custom_label_0>`,
  ].filter(Boolean);
  return `<item>${lines.join("")}</item>`;
}

export async function GET() {
  const count = await productSitemapCount();
  const files = await Promise.all(
    Array.from({ length: count }, (_, i) => productsForSitemap(i).catch(() => [])),
  );
  const items = files.flat().map(item).filter(Boolean).join("\n");

  const body = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">
<channel>
<title>Oja Square</title>
<link>${xml(absoluteUrl("/"))}</link>
<description>Products from independent Nigerian stores on Oja Square</description>
${items}
</channel>
</rss>`;

  return new Response(body, {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, max-age=0, s-maxage=3600, stale-while-revalidate=86400",
    },
  });
}
