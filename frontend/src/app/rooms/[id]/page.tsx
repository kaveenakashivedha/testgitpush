"use client";

import Image from "next/image";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { Badge, Button, Card, PageHeader } from "~/components/ui";
import { api } from "~/trpc/react";

export default function RoomDetailPage() {
  const params = useParams();
  const sp = useSearchParams();
  const roomId = parseInt(String(params.id), 10);
  const checkIn = sp.get("checkIn");
  const checkOut = sp.get("checkOut");
  const guests = sp.get("guests") ?? "2";

  const { data, isLoading, error } = api.room.getById.useQuery({
    roomId,
    checkIn: checkIn ? new Date(checkIn) : undefined,
    checkOut: checkOut ? new Date(checkOut) : undefined,
  });

  if (isLoading) return <p>Loading room…</p>;
  if (error || !data) return <p className="text-red-600">Room not found</p>;

  const bookHref =
    checkIn && checkOut
      ? `/book?roomId=${roomId}&checkIn=${checkIn}&checkOut=${checkOut}&guests=${guests}`
      : `/search`;

  const pricing = data.pricing as {
    nightlyPrice: number;
    currency?: string;
    total?: number;
    tax?: number;
  } | null;

  return (
    <div className="space-y-8">
      <PageHeader title={`Room ${data.roomNumber}`} subtitle={data.roomType.name} />
      {checkIn && !data.stillAvailable ? (
        <p className="text-amber-700">This room may no longer be available for selected dates.</p>
      ) : null}
      <div className="grid gap-8 lg:grid-cols-2">
        <div className="grid gap-3 sm:grid-cols-2">
          {data.photos.length ? (
            data.photos.map((p) => (
              <div key={p.id} className="relative h-40 overflow-hidden rounded-xl">
                <Image src={p.url} alt={p.caption ?? data.roomType.name} fill className="object-cover" sizes="50vw" />
              </div>
            ))
          ) : (
            <div className="col-span-2 h-64 rounded-xl bg-brand-100" />
          )}
        </div>
        <Card>
          <p className="text-brand-700">{data.roomType.description}</p>
          <dl className="mt-4 grid grid-cols-2 gap-2 text-sm">
            <dt className="text-brand-500">Capacity</dt>
            <dd>{data.roomType.capacity} guests</dd>
            <dt className="text-brand-500">Floor</dt>
            <dd>{data.floor}</dd>
            <dt className="text-brand-500">Status</dt>
            <dd>
              <Badge>{data.status}</Badge>
            </dd>
          </dl>
          {pricing ? (
            <div className="mt-6 border-t border-brand-100 pt-4">
              <p className="text-2xl font-semibold">
                ${pricing.nightlyPrice.toFixed(2)}
                <span className="text-sm font-normal text-brand-500"> / night</span>
              </p>
              {"total" in pricing && pricing.total != null ? (
                <p className="text-sm text-brand-600">
                  Est. total ${pricing.total.toFixed(2)} incl. tax ${pricing.tax?.toFixed(2)}
                </p>
              ) : null}
            </div>
          ) : (
            <p className="mt-4 text-sm text-brand-500">Select dates on search for pricing.</p>
          )}
          <h3 className="mt-6 font-medium text-brand-900">Amenities</h3>
          <div className="mt-2 flex flex-wrap gap-2">
            {data.amenities.map((a) => (
              <Badge key={a.id}>{a.name}</Badge>
            ))}
          </div>
          <div className="mt-8 flex gap-3">
            <Link href={bookHref}>
              <Button type="button">Book this room</Button>
            </Link>
            <Link href="/search">
              <Button type="button" variant="secondary">
                Back to search
              </Button>
            </Link>
          </div>
        </Card>
      </div>
    </div>
  );
}
