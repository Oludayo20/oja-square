/**
 * Marketplace categories ("departments").
 *
 * The backend has no shared taxonomy: every store owns its own category
 * rows, so ten stores selling shoes means ten "Shoes" rows with ten ids.
 * Linking each row separately (the old `/products?categoryIds=<id>`) gave
 * Google ten thin, near-identical pages, none of which could rank for
 * "shoes".
 *
 * Jumia and Temu win category searches with one strong page per category
 * at a clean URL. This builds that: rows are grouped by the slug of their
 * name, so every store's "Shoes" and "shoes " land on `/categories/shoes`,
 * which lists products from all of them.
 */

import { listMarketplaceCategories } from "./api/categories";
import { isLikelyRealCategory } from "./quality";
import { slugify } from "./routes";
import type { MarketplaceCategory } from "./types";

export interface Department {
  slug: string;
  /** The most common spelling across stores, e.g. "Shoes" over "shoes". */
  name: string;
  categoryIds: string[];
  storeIds: string[];
  productCount: number;
  imageUrl: string | null;
  /** Newest change across the merged rows, for sitemap `lastModified`. */
  updatedAt: string;
}

function isCapitalised(name: string): boolean {
  return /^[A-Z]/.test(name);
}

/** "shoes" -> "Shoes": a category name leads titles and headings. Mixed case is the merchant's choice and kept. */
function displayName(name: string): string {
  return name === name.toLowerCase() ? name.charAt(0).toUpperCase() + name.slice(1) : name;
}

/** Pure grouping, separate from the fetch so it can be reasoned about (and tested) on its own. */
export function groupDepartments(categories: MarketplaceCategory[]): Department[] {
  const groups = new Map<
    string,
    { rows: MarketplaceCategory[]; spellings: Map<string, number> }
  >();

  for (const category of categories) {
    if (!isLikelyRealCategory(category)) continue;
    const slug = slugify(category.name);
    if (!slug) continue;
    let group = groups.get(slug);
    if (!group) {
      group = { rows: [], spellings: new Map() };
      groups.set(slug, group);
    }
    group.rows.push(category);
    // Weighted by products, so the spelling shoppers see most often wins.
    const spelling = category.name.trim().replace(/\s+/g, " ");
    group.spellings.set(
      spelling,
      (group.spellings.get(spelling) ?? 0) + 1 + category._count.products,
    );
  }

  const departments: Department[] = [];
  for (const [slug, { rows, spellings }] of groups) {
    const name = displayName(
      [...spellings.entries()].sort(
        // Ties go to the capitalised spelling ("Shoes" over "shoes").
        (a, b) => b[1] - a[1] || Number(isCapitalised(b[0])) - Number(isCapitalised(a[0])),
      )[0][0],
    );
    // Best image: the row with the most products that has one.
    const withImage = rows
      .filter((r) => r.imageUrl)
      .sort((a, b) => b._count.products - a._count.products)[0];
    departments.push({
      slug,
      name,
      categoryIds: rows.map((r) => r.id),
      storeIds: [...new Set(rows.map((r) => r.storeId))],
      productCount: rows.reduce((sum, r) => sum + r._count.products, 0),
      imageUrl: withImage?.imageUrl ?? null,
      updatedAt: rows.reduce(
        (latest, r) => (r.updatedAt > latest ? r.updatedAt : latest),
        rows[0].updatedAt,
      ),
    });
  }

  return departments.sort(
    (a, b) => b.productCount - a.productCount || a.name.localeCompare(b.name),
  );
}

/** All marketplace categories, biggest first. 300 rows is the backend's cap. */
export async function listDepartments(): Promise<Department[]> {
  return groupDepartments(await listMarketplaceCategories(300));
}

export async function getDepartment(slug: string): Promise<Department | null> {
  return (await listDepartments()).find((d) => d.slug === slug) ?? null;
}

/** The department a store category row belongs to, for links from a product's category. */
export function departmentSlugFor(categoryName: string): string {
  return slugify(categoryName);
}
