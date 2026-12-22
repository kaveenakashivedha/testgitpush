"use client";

import { useParams } from "next/navigation";
import { useState } from "react";
import { CardForm, type CardFields } from "~/components/card-form";
import { Badge, Button, Card, Input, Label, PageHeader } from "~/components/ui";
import { api } from "~/trpc/react";

export default function BookingDetailPage() {
  const params = useParams();
  const id = parseInt(String(params.id), 10);
  const { data, refetch } = api.booking.getById.useQuery({ id });
  const cancel = api.booking.cancel.useMutation();
  const modify = api.booking.modify.useMutation();
  const pay = api.booking.payOnline.useMutation();
  const resend = api.booking.resendConfirmation.useMutation();
  const review = api.review.submit.useMutation();

  const [card, setCard] = useState<CardFields>({
    number: "",
    expiryMonth: "",
    expiryYear: "",
    cvv: "",
  });
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [newCheckOut, setNewCheckOut] = useState("");

  if (!data) return <p>Loading…</p>;
  const { booking, canCancel, canModify } = data;
  const roomId = booking.bookingRooms[0]?.roomId;
  const paid = booking.payments
    .filter((p) => p.paymentStatus === "COMPLETED")
    .reduce((s, p) => s + Number(p.amount), 0);
  const due = Number(booking.totalAmount) - paid;

  return (
    <div className="space-y-6">
      <PageHeader title={`Booking ${booking.confirmationCode}`} />
      <Card>
        <div className="flex flex-wrap gap-2">
          <Badge>{booking.status}</Badge>
          <span className="text-sm text-brand-600">
            {booking.bookingRooms.map((br) => br.room.roomNumber).join(", ")}
          </span>
        </div>
        <p className="mt-4">
          {new Date(booking.checkIn).toLocaleDateString()} – {new Date(booking.checkOut).toLocaleDateString()}
        </p>
        <p className="text-lg font-semibold">${Number(booking.totalAmount).toFixed(2)}</p>
        {due > 0 && booking.status !== "CANCELLED" ? (
          <p className="text-amber-700">Balance due: ${due.toFixed(2)}</p>
        ) : null}
      </Card>

      {due > 0 && booking.status !== "CANCELLED" ? (
        <Card>
          <h2 className="font-medium">Pay online</h2>
          <CardForm value={card} onChange={setCard} />
          <Button
            type="button"
            className="mt-4"
            onClick={() => pay.mutate({ bookingId: booking.id, card }, { onSuccess: () => refetch() })}
          >
            Pay ${due.toFixed(2)}
          </Button>
        </Card>
      ) : null}

      {canModify ? (
        <Card>
          <h2 className="font-medium">Modify stay</h2>
          <Label>New check-out</Label>
          <Input type="date" value={newCheckOut} onChange={(e) => setNewCheckOut(e.target.value)} />
          <Button
            type="button"
            className="mt-3"
            variant="secondary"
            onClick={() =>
              modify.mutate(
                { bookingId: booking.id, checkOut: new Date(newCheckOut), card },
                { onSuccess: () => refetch() },
              )
            }
          >
            Save changes
          </Button>
        </Card>
      ) : null}

      {canCancel ? (
        <Button
          type="button"
          variant="danger"
          onClick={() => cancel.mutate({ bookingId: booking.id }, { onSuccess: () => refetch() })}
        >
          Cancel booking
        </Button>
      ) : null}

      <Button type="button" variant="ghost" onClick={() => resend.mutate({ bookingId: booking.id })}>
        Resend confirmation email
      </Button>

      {booking.status === "CHECKED_OUT" && roomId ? (
        <Card>
          <h2 className="font-medium">Leave a review</h2>
          <Label>Rating (1–5)</Label>
          <Input
            type="number"
            min={1}
            max={5}
            value={rating}
            onChange={(e) => setRating(parseInt(e.target.value, 10))}
          />
          <Label>Comment</Label>
          <Input value={comment} onChange={(e) => setComment(e.target.value)} />
          <Button
            type="button"
            className="mt-3"
            onClick={() =>
              review.mutate({
                bookingId: booking.id,
                roomId,
                rating,
                comment,
                acceptTerms: true,
              })
            }
          >
            Submit review
          </Button>
        </Card>
      ) : null}
    </div>
  );
}