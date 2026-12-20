import type { Metadata } from "next";
import Link from "next/link";
import { listKeywords } from "@/lib/keywords";
import { keywordPath } from "@/lib/routes";
import { itemListJsonLd } from "@/lib/structured-data";
import Breadcrumbs from "@/components/Breadcrumbs";
import { JsonLd } from "@/components/JsonLd";

/**
 * `/shop`: every search-phrase page, A to Z. The crawl path into the
 * keyword pages (Jumia's and Temu's "popular searches" hubs do the same
 * job): one link from the footer reaches all of them within two clicks.
 */
export const revalidate = 3600;

export const metadata: Metadata = {
  title: "Popular Searches: Product Prices in Nigeria",
  description:
    "Browse what Nigerians shop for on Oja Square, from A to Z. Each search shows live prices across independent Nigerian stores.",
  alternates: { canonical: "/shop" },
};

export default async function ShopIndexPage() {
  const keywords = (await listKeywords().catch(() => [])).sort((a, b) =>
    a.phrase.localeCompare(b.phrase),
  );
  const groups = new Map<string, typeof keywords>();
  for (const k of keywords) {
    const letter = /[a-z]/i.test(k.phrase[0]) ? k.phrase[0].toUpperCase() : "#";
    groups.set(letter, [...(groups.get(letter) ?? []), k]);
  }

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 py-8 sm:px-6 lg:px-8">
      <Breadcrumbs
        crumbs={[
          { name: "Oja Square", path: "/" },
          { name: "Popular searches", path: "/shop" },
        ]}
      />
      <header className="space-y-2">
        <h1 className="oja-display text-2xl font-800 text-gray-900 sm:text-3xl">Popular searches</h1>
        <p className="max-w-3xl text-sm text-gray-600">
          What shoppers look for on Oja Square, with live prices from independent Nigerian stores.
        </p>
      </header>
      {keywords.length === 0 ? (
        <p className="py-16 text-center text-gray-500">Nothing here yet.</p>
      ) : (
        [...groups].map(([letter, list]) => (
          <section key={letter} aria-labelledby={`letter-${letter}`} className="space-y-2">
            <h2 id={`letter-${letter}`} className="oja-display text-lg font-800 text-gray-900">
              {letter}
            </h2>
            <ul className="grid grid-cols-2 gap-x-6 gap-y-1.5 sm:grid-cols-3 lg:grid-cols-4">
              {list.map((k) => (
                <li key={k.slug}>
                  <Link href={keywordPath(k.slug)} className="text-sm text-gray-700 hover:text-teal-700 hover:underline">
                    {k.phrase} <span className="text-gray-400">({k.productCount})</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
      {keywords.length > 0 && (
        <JsonLd
          data={itemListJsonLd(
            keywords.slice(0, 200).map((k) => ({ name: k.phrase, path: keywordPath(k.slug) })),
            "Popular searches on Oja Square",
          )}
        />
      )}
    </div>
  );
}
