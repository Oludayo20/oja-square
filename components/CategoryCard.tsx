import Link from "next/link";
import { getMediaUrl } from "@/lib/ecom-api";
import type { Department } from "@/lib/departments";
import { categoryPath } from "@/lib/routes";
import MediaImage from "@/components/MediaImage";

/**
 * Fixed layout, same reasoning as `ProductCard`: `h-full` + a fixed avatar
 * size + single-line truncated name means every category card in a row
 * ends up the same size regardless of name length or whether it has an
 * image.
 */
export default function CategoryCard({
  category,
  priority = false,
}: {
  /** A marketplace category: every store's rows with this name, merged (`lib/departments.ts`). */
  category: Department;
  priority?: boolean;
}) {
  const image = getMediaUrl(category.imageUrl);

  return (
    <Link
      href={categoryPath(category.slug)}
      className="oja-card-hover group flex h-full flex-col items-center gap-2 rounded-2xl border border-gray-100 bg-white p-4 text-center shadow-sm"
    >
      <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-full bg-teal-50 ring-2 ring-white transition-transform group-hover:scale-105">
        {/* Missing or broken image: Tag icon (see MediaImage). */}
        <MediaImage
          kind="category"
          src={image}
          alt={`${category.name} category on Oja Square`}
          sizes="64px"
          priority={priority}
          className="object-cover"
          iconClassName="h-6 w-6"
        />
      </div>
      <p className="line-clamp-2 min-h-[2.25rem] text-sm font-bold text-gray-900 group-hover:text-teal-700">
        {category.name}
      </p>
      <p className="mt-auto truncate text-xs text-gray-500">
        {category.productCount} product{category.productCount === 1 ? "" : "s"}
      </p>
    </Link>
  );
}
