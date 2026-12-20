import type { MetadataRoute } from "next";
import { getSiteUrl } from "@/lib/seo";
import { sitemapUrls } from "@/lib/sitemaps";

/**
 * Own robots setup, pointed at `oja.com.ng`, not `oja-frontend`'s
 * `sitemap.ts` (which defaults to `useoja.com` and is irrelevant here once
 * `oja-frontend`'s cross-store pages are deprecated). See §5.2a.
 *
 * Explicit allow-rules for AI crawlers/answer engines mirror
 * `oja-landing-page/app/robots.ts`. Search and assistant citation is a real
 * acquisition channel now, not just traditional search.
 */
export const revalidate = 3600;

export default async function robots(): Promise<MetadataRoute.Robots> {
  const base = getSiteUrl();
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        // Sort orders are the same products reordered: an endless URL space
        // with nothing new, so they're blocked to save crawl budget for
        // product pages. Search results and price filters are NOT blocked
        // here on purpose: they carry `noindex` on the page, and Google can
        // only see that tag if it's allowed to crawl the URL.
        disallow: ["/api/", "/*?*sortBy="],
      },
      // Explicit allow for AI crawlers/answer engines (search + assistant citation).
      { userAgent: "GPTBot", allow: "/" },
      { userAgent: "ChatGPT-User", allow: "/" },
      { userAgent: "OAI-SearchBot", allow: "/" },
      { userAgent: "ClaudeBot", allow: "/" },
      { userAgent: "Claude-Web", allow: "/" },
      { userAgent: "anthropic-ai", allow: "/" },
      { userAgent: "PerplexityBot", allow: "/" },
      { userAgent: "Perplexity-User", allow: "/" },
      { userAgent: "Google-Extended", allow: "/" },
      { userAgent: "Applebot-Extended", allow: "/" },
      { userAgent: "CCBot", allow: "/" },
      { userAgent: "cohere-ai", allow: "/" },
      { userAgent: "Amazonbot", allow: "/" },
      { userAgent: "Bytespider", allow: "/" },
      { userAgent: "Meta-ExternalAgent", allow: "/" },
    ],
    // Main sitemap plus every product sitemap file (no sitemap index in Next.js).
    sitemap: await sitemapUrls(),
    host: base,
  };
}
