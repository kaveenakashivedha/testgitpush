import { BookingStatus, PaymentStatus, type Prisma } from "@prisma/client";
import { randomBytes } from "crypto";
import { db } from "~/server/db";

export function generateConfirmationCode() {
  return `HB${randomBytes(4).toString("hex").toUpperCase()}`;
}

export async function getPolicy() {
  let policy = await db.hotelPolicy.findFirst();
  if (!policy) {
    policy = await db.hotelPolicy.create({ data: {} });
  }
  return policy;
}

export function nightsBetween(checkIn: Date, checkOut: Date) {
  const ms = checkOut.getTime() - checkIn.getTime();
  return Math.max(1, Math.ceil(ms / (1000 * 60 * 60 * 24)));
}

export async function getActiveRate(roomTypeId: number, date: Date) {
  return db.rate.findFirst({
    where: {
      roomTypeId,
      active: true,
      validFrom: { lte: date },
      OR: [{ validTo: null }, { validTo: { gte: date } }],
    },
    orderBy: { validFrom: "desc" },
  });
}

export async function roomsAvailableForStay(params: {
  checkIn: Date;
  checkOut: Date;
  roomTypeId?: number;
  guests: number;
  excludeBookingId?: number;
}) {
  const { checkIn, checkOut, roomTypeId, guests, excludeBookingId } = params;

  const overlappingStatuses: BookingStatus[] = [
    BookingStatus.RESERVED,
    BookingStatus.CONFIRMED,
    BookingStatus.CHECKED_IN,
  ];

  const bookedRoomIds = await db.bookingRoom.findMany({
    where: {
      booking: {
        status: { in: overlappingStatuses },
        id: excludeBookingId ? { not: excludeBookingId } : undefined,
        AND: [{ checkIn: { lt: checkOut } }, { checkOut: { gt: checkIn } }],
      },
    },
    select: { roomId: true },
  });
  const bookedIds = new Set(bookedRoomIds.map((b) => b.roomId));

  const rooms = await db.room.findMany({
    where: {
      active: true,
      status: { in: ["AVAILABLE", "CLEANING"] },
      roomTypeId: roomTypeId ?? undefined,
      roomType: guests ? { capacity: { gte: guests } } : undefined,
      id: { notIn: [...bookedIds] },
    },
    include: {
      roomType: true,
      photos: { orderBy: { displayOrder: "asc" }, take: 1 },
      amenities: { include: { amenity: true } },
    },
  });

  return rooms;
}

export async function calculateStayTotal(
  roomTypeId: number,
  checkIn: Date,
  checkOut: Date,
  roomCount: number,
) {
  const policy = await getPolicy();
  const nights = nightsBetween(checkIn, checkOut);
  const rate = await getActiveRate(roomTypeId, checkIn);
  if (!rate) throw new Error("No rate available for selected dates");
  const subtotal = Number(rate.nightlyPrice) * nights * roomCount;
  const tax = subtotal * (Number(policy.taxRatePercent) / 100);
  return {
    subtotal,
    tax,
    total: subtotal + tax,
    nightlyPrice: Number(rate.nightlyPrice),
    nights,
    currency: rate.currency,
  };
}

export function canModifyOrCancel(booking: { checkIn: Date; status: BookingStatus }, hoursBefore: number) {
  if (
    booking.status === BookingStatus.CANCELLED ||
    booking.status === BookingStatus.CHECKED_OUT
  ) {
    return false;
  }
  if (booking.status === BookingStatus.CHECKED_IN) return false;
  const deadline = booking.checkIn.getTime() - hoursBefore * 60 * 60 * 1000;
  return Date.now() < deadline;
}