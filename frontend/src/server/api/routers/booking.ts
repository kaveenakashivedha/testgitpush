import { BookingStatus, PaymentStatus } from "@prisma/client";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import {
  createTRPCRouter,
  frontDeskProcedure,
  guestProcedure,
  publicProcedure,
} from "~/server/api/trpc";
import {
  calculateStayTotal,
  canModifyOrCancel,
  generateConfirmationCode,
  getPolicy,
  roomsAvailableForStay,
} from "~/server/services/booking";
import { sendEmail } from "~/server/services/email";
import { processPayment, refundPayment } from "~/server/services/payment";

const cardSchema = z.object({
  number: z.string().min(13),
  expiryMonth: z.string().length(2),
  expiryYear: z.string().min(2),
  cvv: z.string().min(3).max(4),
});

async function sendBookingConfirmation(bookingId: number) {
  const booking = await dbGetBooking(bookingId);
  if (!booking) return;
  await sendEmail({
    to: booking.guest.email,
    subject: `Booking confirmed — ${booking.confirmationCode}`,
    body: `Your stay ${booking.checkIn.toISOString().slice(0, 10)} to ${booking.checkOut.toISOString().slice(0, 10)}. Total: $${booking.totalAmount}. Code: ${booking.confirmationCode}`,
    bookingId: booking.id,
  });
}

async function dbGetBooking(id: number) {
  const { db } = await import("~/server/db");
  return db.booking.findUnique({
    where: { id },
    include: {
      guest: true,
      bookingRooms: { include: { room: { include: { roomType: true } } } },
      payments: true,
    },
  });
}

export const bookingRouter = createTRPCRouter({
  create: guestProcedure
    .input(
      z.object({
        checkIn: z.coerce.date(),
        checkOut: z.coerce.date(),
        numberOfGuests: z.number().int().min(1),
        roomIds: z.array(z.number().int()).min(1),
        specialRequests: z.string().optional(),
        card: cardSchema,
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const guestId = parseInt(ctx.session.user.id, 10);
      const available = await roomsAvailableForStay({
        checkIn: input.checkIn,
        checkOut: input.checkOut,
        guests: input.numberOfGuests,
      });
      const availIds = new Set(available.map((r) => r.id));
      for (const rid of input.roomIds) {
        if (!availIds.has(rid)) {
          throw new TRPCError({ code: "CONFLICT", message: "Room no longer available" });
        }
      }

      const firstRoom = available.find((r) => r.id === input.roomIds[0])!;
      const pricing = await calculateStayTotal(
        firstRoom.roomTypeId,
        input.checkIn,
        input.checkOut,
        input.roomIds.length,
      );

      const payment = await processPayment(pricing.total, input.card);
      if (!payment.success) {
        throw new TRPCError({ code: "BAD_REQUEST", message: payment.error });
      }

      const confirmationCode = generateConfirmationCode();
      const booking = await ctx.db.$transaction(async (tx) => {
        const b = await tx.booking.create({
          data: {
            guestId,
            checkIn: input.checkIn,
            checkOut: input.checkOut,
            numberOfGuests: input.numberOfGuests,
            status: BookingStatus.CONFIRMED,
            confirmationCode,
            specialRequests: input.specialRequests,
            totalAmount: pricing.total,
            taxAmount: pricing.tax,
          },
        });
        for (const roomId of input.roomIds) {
          const room = available.find((r) => r.id === roomId)!;
          const rate = await calculateStayTotal(
            room.roomTypeId,
            input.checkIn,
            input.checkOut,
            1,
          );
          await tx.bookingRoom.create({
            data: {
              bookingId: b.id,
              roomId,
              nightlyRate: rate.nightlyPrice,
            },
          });
        }
        await tx.payment.create({
          data: {
            bookingId: b.id,
            amount: pricing.total,
            paymentMethod: "card",
            paymentStatus: PaymentStatus.COMPLETED,
            transactionId: payment.transactionId,
            paidAt: new Date(),
          },
        });
        return b;
      });

      await sendBookingConfirmation(booking.id);
      return { confirmationCode: booking.confirmationCode, bookingId: booking.id };
    }),

  myBookings: guestProcedure.query(({ ctx }) => {
    const guestId = parseInt(ctx.session.user.id, 10);
    return ctx.db.booking.findMany({
      where: { guestId },
      include: {
        bookingRooms: { include: { room: { include: { roomType: true } } } },
        payments: true,
      },
      orderBy: { createdAt: "desc" },
    });
  }),

  getByCode: publicProcedure
    .input(z.object({ confirmationCode: z.string() }))
    .query(async ({ ctx, input }) => {
      const booking = await ctx.db.booking.findUnique({
        where: { confirmationCode: input.confirmationCode.toUpperCase() },
        include: {
          guest: { select: { firstName: true, lastName: true, email: true } },
          bookingRooms: { include: { room: { include: { roomType: true } } } },
          payments: true,
        },
      });
      if (!booking) throw new TRPCError({ code: "NOT_FOUND" });
      return booking;
    }),

  getById: guestProcedure
    .input(z.object({ id: z.number().int() }))
    .query(async ({ ctx, input }) => {
      const guestId = parseInt(ctx.session.user.id, 10);
      const booking = await ctx.db.booking.findFirst({
        where: { id: input.id, guestId },
        include: {
          bookingRooms: { include: { room: { include: { roomType: true, photos: true } } } },
          payments: true,
        },
      });
      if (!booking) throw new TRPCError({ code: "NOT_FOUND" });
      const policy = await getPolicy();
      return {
        booking,
        canModify: canModifyOrCancel(booking, policy.modificationHoursBefore),
        canCancel: canModifyOrCancel(booking, policy.cancellationHoursBefore),
      };
    }),

  modify: guestProcedure
    .input(
      z.object({
        bookingId: z.number().int(),
        checkIn: z.coerce.date().optional(),
        checkOut: z.coerce.date().optional(),
        numberOfGuests: z.number().int().optional(),
        specialRequests: z.string().optional(),
        card: cardSchema.optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const guestId = parseInt(ctx.session.user.id, 10);
      const booking = await ctx.db.booking.findFirst({
        where: { id: input.bookingId, guestId },
        include: { bookingRooms: true, payments: true },
      });
      if (!booking) throw new TRPCError({ code: "NOT_FOUND" });
      const policy = await getPolicy();
      if (!canModifyOrCancel(booking, policy.modificationHoursBefore)) {
        throw new TRPCError({ code: "FORBIDDEN", message: "Modification not allowed" });
      }

      const newCheckIn = input.checkIn ?? booking.checkIn;
      const newCheckOut = input.checkOut ?? booking.checkOut;
      const roomIds = booking.bookingRooms.map((br) => br.roomId);
      const available = await roomsAvailableForStay({
        checkIn: newCheckIn,
        checkOut: newCheckOut,
        guests: input.numberOfGuests ?? booking.numberOfGuests,
        excludeBookingId: booking.id,
      });
      for (const rid of roomIds) {
        if (!available.some((r) => r.id === rid)) {
          throw new TRPCError({ code: "CONFLICT", message: "Rooms not available for new dates" });
        }
      }

      const firstRoom = await ctx.db.room.findUnique({
        where: { id: roomIds[0] },
      });
      if (!firstRoom) throw new TRPCError({ code: "NOT_FOUND" });

      const newPricing = await calculateStayTotal(
        firstRoom.roomTypeId,
        newCheckIn,
        newCheckOut,
        roomIds.length,
      );
      const oldTotal = Number(booking.totalAmount);
      const diff = newPricing.total - oldTotal;

      if (diff > 0 && input.card) {
        const pay = await processPayment(diff, input.card);
        if (!pay.success) throw new TRPCError({ code: "BAD_REQUEST", message: pay.error });
        await ctx.db.payment.create({
          data: {
            bookingId: booking.id,
            amount: diff,
            paymentMethod: "card",
            paymentStatus: PaymentStatus.COMPLETED,
            transactionId: pay.transactionId,
            paidAt: new Date(),
          },
        });
      } else if (diff < 0) {
        const completed = booking.payments.find((p) => p.paymentStatus === "COMPLETED");
        if (completed?.transactionId) {
          await refundPayment(completed.transactionId, Math.abs(diff));
        }
      }

      const updated = await ctx.db.booking.update({
        where: { id: booking.id },
        data: {
          checkIn: newCheckIn,
          checkOut: newCheckOut,
          numberOfGuests: input.numberOfGuests ?? booking.numberOfGuests,
          specialRequests: input.specialRequests ?? booking.specialRequests,
          totalAmount: newPricing.total,
          taxAmount: newPricing.tax,
        },
      });

      await sendEmail({
        to: ctx.session.user.email!,
        subject: `Booking updated — ${booking.confirmationCode}`,
        body: `Your booking was updated. New total: $${newPricing.total}`,
        bookingId: booking.id,
      });
      return updated;
    }),

  cancel: guestProcedure
    .input(z.object({ bookingId: z.number().int() }))
    .mutation(async ({ ctx, input }) => {
      const guestId = parseInt(ctx.session.user.id, 10);
      const booking = await ctx.db.booking.findFirst({
        where: { id: input.bookingId, guestId },
        include: { payments: true },
      });
      if (!booking) throw new TRPCError({ code: "NOT_FOUND" });
      const policy = await getPolicy();
      if (!canModifyOrCancel(booking, policy.cancellationHoursBefore)) {
        throw new TRPCError({ code: "FORBIDDEN", message: "Cancellation not allowed" });
      }

      const feePercent = Number(policy.cancellationFeePercent);
      const fee = (Number(booking.totalAmount) * feePercent) / 100;
      const refundAmount = Number(booking.totalAmount) - fee;
      const payment = booking.payments.find((p) => p.paymentStatus === "COMPLETED");
      if (payment?.transactionId && refundAmount > 0) {
        await refundPayment(payment.transactionId, refundAmount);
      }

      const updated = await ctx.db.booking.update({
        where: { id: booking.id },
        data: {
          status: BookingStatus.CANCELLED,
          cancellationFee: fee,
        },
      });

      await sendEmail({
        to: ctx.session.user.email!,
        subject: `Booking cancelled — ${booking.confirmationCode}`,
        body: `Cancelled. Fee: $${fee.toFixed(2)}. Refund: $${refundAmount.toFixed(2)}`,
        bookingId: booking.id,
      });
      return updated;
    }),

  resendConfirmation: guestProcedure
    .input(z.object({ bookingId: z.number().int() }))
    .mutation(async ({ ctx, input }) => {
      const guestId = parseInt(ctx.session.user.id, 10);
      const booking = await ctx.db.booking.findFirst({
        where: { id: input.bookingId, guestId },
      });
      if (!booking) throw new TRPCError({ code: "NOT_FOUND" });
      await sendBookingConfirmation(booking.id);
      return { ok: true };
    }),

  staffSearch: frontDeskProcedure
    .input(
      z.object({
        query: z.string().min(1),
      }),
    )
    .query(({ ctx, input }) => {
      const q = input.query.trim();
      return ctx.db.booking.findMany({
        where: {
          OR: [
            { confirmationCode: { contains: q.toUpperCase() } },
            { guest: { email: { contains: q, mode: "insensitive" } } },
            { guest: { lastName: { contains: q, mode: "insensitive" } } },
            { bookingRooms: { some: { room: { roomNumber: q } } } },
          ],
        },
        include: {
          guest: true,
          bookingRooms: { include: { room: true } },
        },
        take: 20,
      });
    }),

  checkIn: frontDeskProcedure
    .input(
      z.object({
        bookingId: z.number().int(),
        roomId: z.number().int(),
        card: cardSchema.optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const booking = await ctx.db.booking.findUnique({
        where: { id: input.bookingId },
        include: { payments: true, bookingRooms: true },
      });
      if (!booking || booking.status !== BookingStatus.CONFIRMED) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Booking not eligible for check-in" });
      }
      const room = await ctx.db.room.findUnique({ where: { id: input.roomId } });
      if (!room || room.status !== "AVAILABLE") {
        throw new TRPCError({ code: "CONFLICT", message: "Room not ready" });
      }

      const paid = booking.payments.some((p) => p.paymentStatus === "COMPLETED");
      if (!paid && input.card) {
        const pay = await processPayment(Number(booking.totalAmount), input.card);
        if (!pay.success) throw new TRPCError({ code: "BAD_REQUEST", message: pay.error });
        await ctx.db.payment.create({
          data: {
            bookingId: booking.id,
            amount: Number(booking.totalAmount),
            paymentMethod: "card",
            paymentStatus: PaymentStatus.COMPLETED,
            transactionId: pay.transactionId,
            paidAt: new Date(),
          },
        });
      }

      const staffId = parseInt(ctx.session.user.id, 10);
      await ctx.db.$transaction(async (tx) => {
        await tx.booking.update({
          where: { id: booking.id },
          data: { status: BookingStatus.CHECKED_IN, userAccountId: staffId },
        });
        if (!booking.bookingRooms.some((br) => br.roomId === input.roomId)) {
          const br = await tx.bookingRoom.findFirst({ where: { bookingId: booking.id } });
          if (br) {
            await tx.bookingRoom.update({
              where: { id: br.id },
              data: { roomId: input.roomId },
            });
          }
        }
        await tx.room.update({
          where: { id: input.roomId },
          data: { status: "OCCUPIED" },
        });
      });

      const full = await dbGetBooking(booking.id);
      if (full) {
        await sendEmail({
          to: full.guest.email,
          subject: `Checked in — room ${room.roomNumber}`,
          body: `Welcome! Room ${room.roomNumber} is ready.`,
          bookingId: booking.id,
        });
      }
      return { ok: true };
    }),

  checkOut: frontDeskProcedure
    .input(
      z.object({
        bookingId: z.number().int(),
        card: cardSchema.optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const booking = await ctx.db.booking.findUnique({
        where: { id: input.bookingId },
        include: { bookingRooms: true, payments: true, guest: true },
      });
      if (!booking || booking.status !== BookingStatus.CHECKED_IN) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Not checked in" });
      }

      const paidTotal = booking.payments
        .filter((p) => p.paymentStatus === "COMPLETED")
        .reduce((s, p) => s + Number(p.amount), 0);
      const due = Number(booking.totalAmount) - paidTotal;
      if (due > 0 && input.card) {
        const pay = await processPayment(due, input.card);
        if (!pay.success) throw new TRPCError({ code: "BAD_REQUEST", message: pay.error });
        await ctx.db.payment.create({
          data: {
            bookingId: booking.id,
            amount: due,
            paymentMethod: "card",
            paymentStatus: PaymentStatus.COMPLETED,
            transactionId: pay.transactionId,
            paidAt: new Date(),
          },
        });
      }

      await ctx.db.$transaction(async (tx) => {
        await tx.booking.update({
          where: { id: booking.id },
          data: { status: BookingStatus.CHECKED_OUT },
        });
        for (const br of booking.bookingRooms) {
          await tx.room.update({
            where: { id: br.roomId },
            data: { status: "CLEANING" },
          });
        }
      });

      await sendEmail({
        to: booking.guest.email,
        subject: `Checkout complete — ${booking.confirmationCode}`,
        body: `Thank you for staying with us!`,
        bookingId: booking.id,
      });
      return { ok: true };
    }),

  payOnline: guestProcedure
    .input(
      z.object({
        bookingId: z.number().int(),
        card: cardSchema,
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const guestId = parseInt(ctx.session.user.id, 10);
      const policy = await getPolicy();
      if (!policy.onlinePaymentEnabled) {
        throw new TRPCError({ code: "FORBIDDEN", message: "Online payment disabled" });
      }
      const booking = await ctx.db.booking.findFirst({
        where: { id: input.bookingId, guestId },
        include: { payments: true },
      });
      if (!booking || booking.status === BookingStatus.CANCELLED) {
        throw new TRPCError({ code: "NOT_FOUND" });
      }
      const paid = booking.payments
        .filter((p) => p.paymentStatus === "COMPLETED")
        .reduce((s, p) => s + Number(p.amount), 0);
      const due = Number(booking.totalAmount) - paid;
      if (due <= 0) throw new TRPCError({ code: "BAD_REQUEST", message: "Already paid" });

      const pay = await processPayment(due, input.card);
      if (!pay.success) throw new TRPCError({ code: "BAD_REQUEST", message: pay.error });

      await ctx.db.payment.create({
        data: {
          bookingId: booking.id,
          amount: due,
          paymentMethod: "card",
          paymentStatus: PaymentStatus.COMPLETED,
          transactionId: pay.transactionId,
          paidAt: new Date(),
        },
      });

      await sendEmail({
        to: ctx.session.user.email!,
        subject: `Payment received — ${booking.confirmationCode}`,
        body: `Payment of $${due.toFixed(2)} confirmed.`,
        bookingId: booking.id,
      });
      return { ok: true, amount: due };
    }),
});