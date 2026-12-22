import { BookingStatus, ReportType, type PrismaClient } from "@prisma/client";
import { z } from "zod";
import { adminProcedure, createTRPCRouter, frontDeskProcedure } from "~/server/api/trpc";

async function computeMetrics(db: PrismaClient, start: Date, end: Date) {
  const totalRooms = await db.room.count({ where: { active: true } });
  const days = Math.max(
    1,
    Math.ceil((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)),
  );
  const roomNightsAvailable = totalRooms * days;

  const bookings = await db.booking.findMany({
    where: {
      status: { in: [BookingStatus.CONFIRMED, BookingStatus.CHECKED_IN, BookingStatus.CHECKED_OUT] },
      checkIn: { lt: end },
      checkOut: { gt: start },
    },
    include: { bookingRooms: true },
  });

  let occupiedNights = 0;
  for (const b of bookings) {
    const nights = Math.ceil(
      (Math.min(b.checkOut.getTime(), end.getTime()) -
        Math.max(b.checkIn.getTime(), start.getTime())) /
        (1000 * 60 * 60 * 24),
    );
    occupiedNights += nights * b.bookingRooms.length;
  }

  const payments = await db.payment.findMany({
    where: {
      paymentStatus: "COMPLETED",
      paidAt: { gte: start, lte: end },
    },
  });
  const totalRevenue = payments.reduce((s, p) => s + Number(p.amount), 0);
  const occupancyRate =
    roomNightsAvailable > 0 ? (occupiedNights / roomNightsAvailable) * 100 : 0;
  const adr = occupiedNights > 0 ? totalRevenue / occupiedNights : 0;
  const revpar = totalRooms > 0 ? totalRevenue / (totalRooms * days) : 0;

  return {
    totalRooms,
    days,
    occupiedNights,
    roomNightsAvailable,
    occupancyRate: Math.round(occupancyRate * 100) / 100,
    totalRevenue: Math.round(totalRevenue * 100) / 100,
    adr: Math.round(adr * 100) / 100,
    revpar: Math.round(revpar * 100) / 100,
    bookingCount: bookings.length,
  };
}

export const reportRouter = createTRPCRouter({
  occupancyRevenue: frontDeskProcedure
    .input(
      z.object({
        start: z.coerce.date(),
        end: z.coerce.date(),
        roomTypeId: z.number().int().optional(),
        save: z.boolean().default(false),
      }),
    )
    .query(async ({ ctx, input }) => {
      if (input.end <= input.start) throw new Error("Invalid date range");
      const metrics = await computeMetrics(ctx.db, input.start, input.end);

      if (input.save && ctx.session.user.userType === "staff" && ctx.session.user.role === "ADMIN") {
        await ctx.db.report.create({
          data: {
            userAccountId: parseInt(ctx.session.user.id, 10),
            start: input.start,
            end: input.end,
            type: ReportType.COMBINED,
            totalRevenue: metrics.totalRevenue,
            occupancyRate: metrics.occupancyRate,
          },
        });
      }

      return metrics;
    }),

  history: adminProcedure.query(({ ctx }) =>
    ctx.db.report.findMany({
      orderBy: { generatedAt: "desc" },
      take: 50,
      include: { userAccount: { select: { firstName: true, lastName: true } } },
    }),
  ),
});