"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "~/trpc/react";
import { Button, Input, Label } from "~/components/ui";

export function SearchForm({ compact }: { compact?: boolean }) {
  const router = useRouter();
  const { data: types } = api.room.listTypes.useQuery();
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  const dayAfter = new Date(tomorrow);
  dayAfter.setDate(dayAfter.getDate() + 1);
  const fmt = (d: Date) => d.toISOString().slice(0, 10);

  const [checkIn, setCheckIn] = useState(fmt(tomorrow));
  const [checkOut, setCheckOut] = useState(fmt(dayAfter));
  const [guests, setGuests] = useState(2);
  const [roomTypeId, setRoomTypeId] = useState<string>("");

  const onSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const params = new URLSearchParams({
      checkIn,
      checkOut,
      guests: String(guests),
    });
    if (roomTypeId) params.set("roomTypeId", roomTypeId);
    router.push(`/search?${params.toString()}`);
  };

  return (
    <form
      onSubmit={onSearch}
      className={`grid gap-4 ${compact ? "md:grid-cols-5" : "md:grid-cols-2 lg:grid-cols-5"}`}
    >
      <div>
        <Label htmlFor="checkIn">Check-in</Label>
        <Input
          id="checkIn"
          type="date"
          required
          value={checkIn}
          onChange={(e) => setCheckIn(e.target.value)}
        />
      </div>
      <div>
        <Label htmlFor="checkOut">Check-out</Label>
        <Input
          id="checkOut"
          type="date"
          required
          value={checkOut}
          onChange={(e) => setCheckOut(e.target.value)}
        />
      </div>
      <div>
        <Label htmlFor="guests">Guests</Label>
        <Input
          id="guests"
          type="number"
          min={1}
          max={20}
          required
          value={guests}
          onChange={(e) => setGuests(parseInt(e.target.value, 10))}
        />
      </div>
      <div>
        <Label htmlFor="type">Room type</Label>
        <select
          id="type"
          className="w-full rounded-lg border border-brand-200 bg-white px-3 py-2.5 text-sm"
          value={roomTypeId}
          onChange={(e) => setRoomTypeId(e.target.value)}
        >
          <option value="">Any</option>
          {types?.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
      </div>
      <div className="flex items-end">
        <Button type="submit" className="w-full">
          Search availability
        </Button>
      </div>
    </form>
  );
}