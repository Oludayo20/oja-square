import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { JsonLd } from "./JsonLd";
import { breadcrumbJsonLd, type Crumb } from "@/lib/structured-data";

/**
 * Visible breadcrumbs plus the matching BreadcrumbList JSON-LD, from one
 * list so the two can never disagree. Google shows this trail in place of
 * the raw URL in results ("Oja Square › Categories › Shoes"); the visible
 * links are also the internal links that pass authority up the tree.
 */
export default function Breadcrumbs({ crumbs }: { crumbs: Crumb[] }) {
  return (
    <>
      <nav aria-label="Breadcrumb" className="text-xs text-gray-500">
        <ol className="flex flex-wrap items-center gap-1">
          {crumbs.map((crumb, i) => {
            const last = i === crumbs.length - 1;
            return (
              <li key={crumb.path} className="flex min-w-0 items-center gap-1">
                {last ? (
                  <span aria-current="page" className="max-w-[16rem] truncate font-semibold text-gray-700">
                    {crumb.name}
                  </span>
                ) : (
                  <>
                    <Link href={crumb.path} className="hover:text-teal-700 hover:underline">
                      {crumb.name}
                    </Link>
                    <ChevronRight className="h-3 w-3 shrink-0 text-gray-300" />
                  </>
                )}
              </li>
            );
          })}
        </ol>
      </nav>
      <JsonLd data={breadcrumbJsonLd(crumbs)} />
    </>
  );
}
