import type { Metadata } from "next";
import Link from "next/link";
import { Tag } from "lucide-react";
import { listDepartments } from "@/lib/departments";
import { categoryPath } from "@/lib/routes";
import { getSiteUrl } from "@/lib/seo";
import { itemListJsonLd } from "@/lib/structured-data";
import CategoryCard from "@/components/CategoryCard";
import { JsonLd } from "@/components/JsonLd";

export const revalidate = 300;

const TITLE = "Categories: Shop by Category Across Every Store on Oja";
const DESCRIPTION =
  "Explore product categories aggregated from every independent merchant on Oja. Sort orders (popularity, A-Z) don't change what's here, just how it's arranged.";

// `sortBy` only reorders the same set of categories, same content either
// way, so canonical always collapses to the base URL rather than treating
// each sort order as a distinct indexable page.
export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/categories" },
  openGraph: { title: `${TITLE} | Oja Square`, description: DESCRIPTION, url: "/categories" },
};

const SORT_OPTIONS = [
  { value: "popular", label: "Most products" },
  { value: "name", label: "Name: A-Z" },
];

interface Props {
  searchParams: Promise<{ sortBy?: string }>;
}

export default async function CategoriesPage({ searchParams }: Props) {
  const { sortBy = "popular" } = await searchParams;
  // Merged across stores (`lib/departments.ts`), biggest first: each card
  // is one category page, not one store's row.
  const all = await listDepartments();
  const categories =
    sortBy === "name" ? [...all].sort((a, b) => a.name.localeCompare(b.name)) : all;

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <Tag className="h-5 w-5 text-teal-600" />
          <h1 className="oja-display text-xl font-800 text-gray-900">
            All categories <span className="font-normal text-gray-400">({categories.length})</span>
          </h1>
        </div>

        <div className="flex gap-2 text-sm">
          {SORT_OPTIONS.map((option) => (
            <Link
              key={option.value}
              href={`/categories?sortBy=${option.value}`}
              className={
                sortBy === option.value
                  ? "font-bold text-teal-700 underline"
                  : "text-gray-500 hover:text-gray-800"
              }
            >
              {option.label}
            </Link>
          ))}
        </div>
      </div>

      {categories.length > 0 ? (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
          {categories.map((category, i) => (
            <CategoryCard key={category.slug} category={category} priority={i < 5} />
          ))}
        </div>
      ) : (
        <p className="py-20 text-center text-gray-500">No categories yet.</p>
      )}

      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: "Oja Square", item: getSiteUrl() },
            { "@type": "ListItem", position: 2, name: "Categories", item: `${getSiteUrl()}/categories` },
          ],
        }}
      />
      {categories.length > 0 && (
        <JsonLd
          data={itemListJsonLd(
            categories.slice(0, 100).map((c) => ({ name: c.name, path: categoryPath(c.slug) })),
            "Categories on Oja Square",
          )}
        />
      )}
    </div>
  );
}
