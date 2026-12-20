import type { MetadataRoute } from "next";
import { productPath } from "@/lib/routes";
import { absoluteUrl } from "@/lib/seo";
import { productSitemapCount, productsForSitemap, sitemapImages } from "@/lib/sitemaps";

/**
 * Product sitemaps: `/sitemaps/products/sitemap/{n}.xml`, 5,000 products
 * each, with image entries. Listed in robots.txt (see `lib/sitemaps.ts`).
 */
export const revalidate = 3600;

export async function generateSitemaps() {
  const count = await productSitemapCount();
  return Array.from({ length: count }, (_, id) => ({ id }));
}

export default async function sitemap(props: {
  id: Promise<string>;
}): Promise<MetadataRoute.Sitemap> {
  const index = Number(await props.id) || 0;
  const products = await productsForSitemap(index).catch(() => []);
  return products.map((product) => ({
    url: absoluteUrl(productPath(product.slug)),
    lastModified: new Date(product.updatedAt),
    changeFrequency: "daily",
    priority: 0.8,
    images: sitemapImages(product),
  }));
}
