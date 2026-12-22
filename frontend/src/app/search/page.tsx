"use client";

import Image from "next/image";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { SearchForm } from "~/components/search-form";
import { Badge, Card, PageHeader } from "~/components/ui";
import { api } from "~/trpc/react";

export default function SearchPage() {
  const sp = useSearchParams();
  const checkIn = sp.get("checkIn") ?? new Date().toISOString().slice(0, 10);
  const checkOut = sp.get("checkOut") ?? checkIn;
  const guests = parseInt(sp.get("guests") ?? "2", 10);
  const roomTypeId = sp.get("roomTypeId") ? parseInt(sp.get("roomTypeId")!, 10) : undefined;

  const { data, isLoading, error } = api.room.search.useQuery(
    {
      checkIn: new Date(checkIn),
      checkOut: new Date(checkOut),
      guests,
      roomTypeId,
    },
    { enabled: Boolean(sp.get("checkIn")) },
  );

  return (
    <div className="space-y-8">
      <PageHeader title="Find your room" subtitle="Filter by dates, guests, and room type." />
      <Card>
        <SearchForm compact />
      </Card>
      {!sp.get("checkIn") ? (
        <p className="text-brand-600">Enter search criteria above to see results.</p>
      ) : isLoading ? (
        <p>Searching…</p>
      ) : error ? (
        <p className="text-red-600">{error.message}</p>
      ) : data?.length === 0 ? (
        <Card>No rooms match your criteria. Try different dates or room type.</Card>
      ) : (
        <div className="grid gap-6">
          {data?.map((item) => {
            const roomId = item.roomIds[0]!;
            const q = new URLSearchParams({ checkIn, checkOut, guests: String(guests) });
            return (
              <Card key={item.roomTypeId} className="flex flex-col gap-6 md:flex-row">
                <div className="relative h-48 w-full shrink-0 overflow-hidden rounded-xl bg-brand-100 md:h-40 md:w-56">
                  {item.photoUrl ? (
                    <Image
                      src={item.photoUrl}
                      alt={item.roomTypeName}
                      fill
                      className="object-cover"
                      sizes="224px"
                    />
                  ) : null}
                </div>
                <div className="flex flex-1 flex-col">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-display text-xl text-brand-900">{item.roomTypeName}</h2>
                    <Badge tone="success">Up to {item.capacity} guests</Badge>
                  </div>
                  <p className="mt-2 line-clamp-2 text-sm text-brand-600">{item.description}</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {item.amenities.slice(0, 4).map((a) => (
                      <Badge key={a}>{a}</Badge>
                    ))}
                  </div>
                  <div className="mt-auto flex flex-wrap items-end justify-between gap-4 pt-4">
                    <div>
                      <p className="text-2xl font-semibold text-brand-900">
                        ${item.totalForStay.toFixed(2)}
                      </p>
                      <p className="text-xs text-brand-500">
                        ${item.nightlyPrice.toFixed(2)}/night · {item.availableCount} rooms left
                      </p>
                    </div>
                    <Link
                      href={`/rooms/${roomId}?${q.toString()}`}
                      className="rounded-lg bg-brand-700 px-4 py-2 text-sm font-medium text-white hover:bg-brand-800"
                    >
                      View details
                    </Link>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}