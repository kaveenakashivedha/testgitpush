import { BookingStatus } from "@prisma/client";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { createTRPCRouter, guestProcedure } from "~/server/api/trpc";
import { sendEmail } from "~/server/services/email";

export const reviewRouter = createTRPCRouter({
  submit: guestProcedure
    .input(
      z.object({
        bookingId: z.number().int(),
        roomId: z.number().int(),
        rating: z.number().int().min(1).max(5),
        comment: z.string().max(2000).optional(),
        acceptTerms: z.literal(true),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const guestId = parseInt(ctx.session.user.id, 10);
      const booking = await ctx.db.booking.findFirst({
        where: { id: input.bookingId, guestId },
        include: { bookingRooms: true },
      });
      if (!booking || booking.status !== BookingStatus.CHECKED_OUT) {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "Reviews allowed only after completed stay",
        });
      }
      if (!booking.bookingRooms.some((br) => br.roomId === input.roomId)) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Room not in booking" });
      }
      const existing = await ctx.db.review.findUnique({
        where: { bookingId_guestId: { bookingId: input.bookingId, guestId } },
      });
      if (existing) {
        throw new TRPCError({ code: "CONFLICT", message: "Review already submitted" });
      }

      const review = await ctx.db.review.create({
        data: {
          bookingId: input.bookingId,
          guestId,
          roomId: input.roomId,
          rating: input.rating,
          comment: input.comment,
        },
      });

      await sendEmail({
        to: ctx.session.user.email!,
        subject: "Thank you for your review",
        body: `We received your ${input.rating}-star review.`,
        bookingId: booking.id,
      });
      return review;
    }),

  forRoom: guestProcedure
    .input(z.object({ roomId: z.number().int() }))
    .query(({ ctx, input }) =>
      ctx.db.review.findMany({
        where: { roomId: input.roomId, published: true },
        include: { guest: { select: { firstName: true } } },
        orderBy: { createdAt: "desc" },
        take: 10,
      }),
    ),
});