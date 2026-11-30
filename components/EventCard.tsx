import { CalendarDays, MapPin } from "lucide-react";
import { getMediaUrl } from "@/lib/ecom-api";
import type { SquareEvent } from "@/lib/api/events";

const day = (iso: string) =>
  new Date(iso).toLocaleString("en-NG", { timeZone: "Africa/Lagos", weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

/** An upcoming show on Oja Square. Tickets are bought on the store's own site. */
export default function EventCard({ event }: { event: SquareEvent }) {
  const image = event.imageUrl ? getMediaUrl(event.imageUrl) : "";
  return (
    <a
      href={event.url}
      className="group flex flex-col overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
    >
      <div className="aspect-[16/9] bg-gradient-to-br from-teal-600 to-emerald-400">
        {image ? (
          // eslint-disable-next-line @next/next/no-img-element -- poster URLs come from many hosts
          <img src={image} alt="" loading="lazy" className="h-full w-full object-cover" />
        ) : null}
      </div>
      <div className="flex flex-1 flex-col gap-1 p-4">
        <p className="line-clamp-2 font-bold text-gray-900 group-hover:text-teal-700">{event.title}</p>
        <p className="flex items-center gap-1.5 text-sm text-gray-600">
          <CalendarDays className="h-3.5 w-3.5 text-teal-600" aria-hidden /> {day(event.startsAt)}
        </p>
        <p className="flex items-center gap-1.5 text-sm text-gray-600">
          <MapPin className="h-3.5 w-3.5 text-teal-600" aria-hidden /> {event.venue === "Online" ? "Online" : `${event.venue}, ${event.city}`}
        </p>
        <p className="mt-auto pt-2 text-sm font-semibold text-gray-900">
          {event.fromPrice == null ? "" : event.fromPrice === 0 ? "Free" : `From ₦${event.fromPrice.toLocaleString("en-NG")}`}
          <span className="font-normal text-gray-500"> · {event.store.name}</span>
        </p>
      </div>
    </a>
  );
}
