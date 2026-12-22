"use client";

import { useSession } from "next-auth/react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { CardForm, type CardFields } from "~/components/card-form";
import { Button, Card, Input, Label, PageHeader } from "~/components/ui";
import { api } from "~/trpc/react";

export default function BookPage() {
  const { data: session } = useSession();
  const router = useRouter();
  const sp = useSearchParams();
  const roomId = parseInt(sp.get("roomId") ?? "0", 10);
  const checkIn = sp.get("checkIn") ?? "";
  const checkOut = sp.get("checkOut") ?? "";
  const guests = parseInt(sp.get("guests") ?? "2", 10);

  const { data: room } = api.room.getById.useQuery({
    roomId,
    checkIn: new Date(checkIn),
    checkOut: new Date(checkOut),
  });

  const create = api.booking.create.useMutation();
  const [specialRequests, setSpecialRequests] = useState("");
  const [card, setCard] = useState<CardFields>({
    number: "",
    expiryMonth: "",
    expiryYear: "",
    cvv: "",
  });
  const [error, setError] = useState("");

  if (!session?.user || session.user.userType !== "guest") {
    return (
      <Card>
        <p>Please sign in as a guest to book.</p>
        <Link href={`/login?callbackUrl=/book?${sp.toString()}`} className="text-brand-700 underline">
          Sign in
        </Link>
      </Card>
    );
  }

  const pricing = room?.pricing as { total?: number; tax?: number; nightlyPrice?: number } | null;

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    try {
      const res = await create.mutateAsync({
        checkIn: new Date(checkIn),
        checkOut: new Date(checkOut),
        numberOfGuests: guests,
        roomIds: [roomId],
        specialRequests,
        card,
      });
      router.push(`/bookings/confirmation?code=${res.confirmationCode}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Booking failed");
    }
  };

  return (
    <div>
      <PageHeader title="Complete your booking" subtitle={room ? `Room ${room.roomNumber}` : undefined} />
      <form onSubmit={onSubmit} className="grid gap-8 lg:grid-cols-2">
        <Card className="space-y-4">
          <p className="text-sm text-brand-600">
            {checkIn} → {checkOut} · {guests} guests
          </p>
          {pricing?.total != null ? (
            <p className="text-xl font-semibold text-brand-900">
              Total ${pricing.total.toFixed(2)}{" "}
              <span className="text-sm font-normal">(tax ${pricing.tax?.toFixed(2)})</span>
            </p>
          ) : null}
          <div>
            <Label>Special requests</Label>
            <Input value={specialRequests} onChange={(e) => setSpecialRequests(e.target.value)} />
          </div>
        </Card>
        <Card>
          <h2 className="mb-4 font-medium text-brand-900">Payment</h2>
          <CardForm value={card} onChange={setCard} />
          {error ? <p className="mt-3 text-sm text-red-600">{error}</p> : null}
          <Button type="submit" className="mt-6 w-full" disabled={create.isPending}>
            {create.isPending ? "Processing…" : "Confirm booking"}
          </Button>
        </Card>
      </form>
    </div>
  );
}