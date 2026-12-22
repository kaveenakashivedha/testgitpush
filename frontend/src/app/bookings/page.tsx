"use client";

import Link from "next/link";
import { useSession } from "next-auth/react";
import { Badge, Card, PageHeader } from "~/components/ui";
import { api } from "~/trpc/react";

export default function MyBookingsPage() {
  const { data: session } = useSession();
  const { data, isLoading } = api.booking.myBookings.useQuery(undefined, {
    enabled: session?.user?.userType === "guest",
  });

  if (!session?.user || session.user.userType !== "guest") {
    return <Card>Sign in as a guest to view your bookings.</Card>;
  }

  return (
    <div className="space-y-6">
      <PageHeader title="My bookings" />
      {isLoading ? (
        <p>Loading…</p>
      ) : !data?.length ? (
        <Card>No bookings yet. <Link href="/search" className="text-brand-700 underline">Search rooms</Link></Card>
      ) : (
        <div className="grid gap-4">
          {data.map((b) => (
            <Card key={b.id} className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="font-mono text-sm text-brand-500">{b.confirmationCode}</p>
                <p className="font-medium text-brand-900">
                  {new Date(b.checkIn).toLocaleDateString()} – {new Date(b.checkOut).toLocaleDateString()}
                </p>
                <Badge>{b.status}</Badge>
              </div>
              <div className="text-right">
                <p className="font-semibold">${Number(b.totalAmount).toFixed(2)}</p>
                <Link href={`/bookings/${b.id}`} className="text-sm text-brand-700 hover:underline">
                  View details
                </Link>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}