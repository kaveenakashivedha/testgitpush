"use client";

import { useSession } from "next-auth/react";
import { useState } from "react";
import { CardForm, type CardFields } from "~/components/card-form";
import { Badge, Button, Card, Input, PageHeader } from "~/components/ui";
import { api } from "~/trpc/react";

export default function DeskPage() {
  const { data: session } = useSession();
  const [query, setQuery] = useState("");
  const search = api.booking.staffSearch.useQuery({ query }, { enabled: query.length >= 2 });
  const board = api.room.housekeepingBoard.useQuery(undefined, {
    enabled: session?.user?.role === "ADMIN" || session?.user?.role === "FRONT_DESK",
  });
  const checkIn = api.booking.checkIn.useMutation();
  const checkOut = api.booking.checkOut.useMutation();
  const updateStatus = api.room.updateStatus.useMutation({ onSuccess: () => board.refetch() });
  const [card, setCard] = useState<CardFields>({
    number: "4242424242424242",
    expiryMonth: "12",
    expiryYear: "30",
    cvv: "123",
  });
  const [assignRoomId, setAssignRoomId] = useState(0);

  if (session?.user?.role !== "ADMIN" && session?.user?.role !== "FRONT_DESK") {
    return <Card>Front desk access required.</Card>;
  }

  return (
    <div className="space-y-8">
      <PageHeader title="Front desk" subtitle="Check-in, check-out, and room status" />
      <Card>
        <h2 className="font-medium">Find reservation</h2>
        <Input
          className="mt-2"
          placeholder="Confirmation code, email, name, or room #"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <ul className="mt-4 space-y-3">
          {search.data?.map((b) => (
            <li key={b.id} className="rounded-lg border border-brand-100 p-4">
              <div className="flex flex-wrap justify-between gap-2">
                <span className="font-mono text-sm">{b.confirmationCode}</span>
                <Badge>{b.status}</Badge>
              </div>
              <p className="text-sm text-brand-700">
                {b.guest.firstName} {b.guest.lastName} · {b.guest.email}
              </p>
              <p className="text-xs text-brand-500">
                {new Date(b.checkIn).toLocaleDateString()} – {new Date(b.checkOut).toLocaleDateString()}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Input
                  type="number"
                  placeholder="Room ID to assign"
                  className="max-w-[140px]"
                  value={assignRoomId || ""}
                  onChange={(e) => setAssignRoomId(parseInt(e.target.value, 10))}
                />
                <Button
                  type="button"
                  onClick={() =>
                    checkIn.mutate({
                      bookingId: b.id,
                      roomId: assignRoomId,
                      card,
                    })
                  }
                >
                  Check in
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => checkOut.mutate({ bookingId: b.id, card })}
                >
                  Check out
                </Button>
              </div>
            </li>
          ))}
        </ul>
      </Card>

      <Card>
        <h2 className="mb-4 font-medium">Room board</h2>
        <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {board.data?.map((r) => (
            <div key={r.id} className="rounded-lg border border-brand-100 p-3">
              <p className="font-medium">
                {r.roomNumber} · {r.roomType.name}
              </p>
              <Badge>{r.status}</Badge>
              <select
                className="mt-2 w-full rounded border px-2 py-1 text-sm"
                value={r.status}
                onChange={(e) =>
                  updateStatus.mutate({
                    roomId: r.id,
                    status: e.target.value as "AVAILABLE" | "OCCUPIED" | "CLEANING" | "OUT_OF_SERVICE",
                  })
                }
              >
                <option value="AVAILABLE">Available</option>
                <option value="OCCUPIED">Occupied</option>
                <option value="CLEANING">Cleaning</option>
                <option value="OUT_OF_SERVICE">Out of service</option>
              </select>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}