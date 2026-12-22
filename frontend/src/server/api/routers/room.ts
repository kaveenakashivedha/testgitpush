import { z } from "zod";
import {
  adminProcedure,
  createTRPCRouter,
  frontDeskProcedure,
  publicProcedure,
} from "~/server/api/trpc";
import {
  calculateStayTotal,
  getActiveRate,
  nightsBetween,
  roomsAvailableForStay,
} from "~/server/services/booking";

export const roomRouter = createTRPCRouter({
  search: publicProcedure
    .input(
      z.object({
        checkIn: z.coerce.date(),
        checkOut: z.coerce.date(),
        guests: z.number().int().min(1).max(20),
        roomTypeId: z.number().int().optional(),
        minPrice: z.number().optional(),
        maxPrice: z.number().optional(),
      }),
    )
    .query(async ({ ctx, input }) => {
      const now = new Date();
      now.setHours(0, 0, 0, 0);
      if (input.checkIn < now) {
        throw new Error("Check-in must be in the future");
      }
      if (input.checkOut <= input.checkIn) {
        throw new Error("Check-out must be after check-in");
      }
      const policy = await ctx.db.hotelPolicy.findFirst();
      const maxNights = policy?.maxStayNights ?? 30;
      if (nightsBetween(input.checkIn, input.checkOut) > maxNights) {
        throw new Error(`Maximum stay is ${maxNights} nights`);
      }

      const rooms = await roomsAvailableForStay({
        checkIn: input.checkIn,
        checkOut: input.checkOut,
        guests: input.guests,
        roomTypeId: input.roomTypeId,
      });

      const byType = new Map<number, (typeof rooms)[0][]>();
      for (const room of rooms) {
        const list = byType.get(room.roomTypeId) ?? [];
        list.push(room);
        byType.set(room.roomTypeId, list);
      }

      const results = [];
      for (const [typeId, typeRooms] of byType) {
        const rate = await getActiveRate(typeId, input.checkIn);
        if (!rate) continue;
        const pricing = await calculateStayTotal(typeId, input.checkIn, input.checkOut, 1);
        if (input.minPrice && pricing.total < input.minPrice) continue;
        if (input.maxPrice && pricing.total > input.maxPrice) continue;
        const sample = typeRooms[0]!;
        results.push({
          roomTypeId: typeId,
          roomTypeName: sample.roomType.name,
          description: sample.roomType.description,
          capacity: sample.roomType.capacity,
          availableCount: typeRooms.length,
          nightlyPrice: Number(rate.nightlyPrice),
          totalForStay: pricing.total,
          tax: pricing.tax,
          currency: rate.currency,
          photoUrl: sample.photos[0]?.url,
          amenities: sample.amenities.map((a) => a.amenity.name),
          roomIds: typeRooms.map((r) => r.id),
        });
      }

      results.sort((a, b) => a.totalForStay - b.totalForStay);
      return results;
    }),

  getById: publicProcedure
    .input(
      z.object({
        roomId: z.number().int(),
        checkIn: z.coerce.date().optional(),
        checkOut: z.coerce.date().optional(),
      }),
    )
    .query(async ({ ctx, input }) => {
      const room = await ctx.db.room.findUnique({
        where: { id: input.roomId },
        include: {
          roomType: true,
          photos: { orderBy: { displayOrder: "asc" } },
          amenities: { include: { amenity: true } },
        },
      });
      if (!room || !room.active) throw new Error("Room not found");

      let pricing = null;
      let stillAvailable = true;
      if (input.checkIn && input.checkOut) {
        pricing = await calculateStayTotal(room.roomTypeId, input.checkIn, input.checkOut, 1);
        const avail = await roomsAvailableForStay({
          checkIn: input.checkIn,
          checkOut: input.checkOut,
          guests: 1,
        });
        stillAvailable = avail.some((r) => r.id === room.id);
      } else {
        const rate = await getActiveRate(room.roomTypeId, new Date());
        if (rate) {
          pricing = {
            nightlyPrice: Number(rate.nightlyPrice),
            currency: rate.currency,
          };
        }
      }

      return {
        ...room,
        amenities: room.amenities.map((a) => a.amenity),
        pricing,
        stillAvailable,
      };
    }),

  listTypes: publicProcedure.query(({ ctx }) =>
    ctx.db.roomType.findMany({ orderBy: { name: "asc" } }),
  ),

  adminListRooms: adminProcedure.query(({ ctx }) =>
    ctx.db.room.findMany({
      include: { roomType: true, photos: { take: 1 } },
      orderBy: { roomNumber: "asc" },
    }),
  ),

  adminCreateRoom: adminProcedure
    .input(
      z.object({
        roomNumber: z.string(),
        floor: z.number().int(),
        roomTypeId: z.number().int(),
      }),
    )
    .mutation(({ ctx, input }) =>
      ctx.db.room.create({
        data: {
          ...input,
          userAccountId: parseInt(ctx.session.user.id, 10),
        },
      }),
    ),

  adminUpdateRoom: adminProcedure
    .input(
      z.object({
        id: z.number().int(),
        roomNumber: z.string().optional(),
        floor: z.number().int().optional(),
        roomTypeId: z.number().int().optional(),
        active: z.boolean().optional(),
      }),
    )
    .mutation(({ ctx, input }) => {
      const { id, ...data } = input;
      return ctx.db.room.update({ where: { id }, data });
    }),

  adminUpsertRoomType: adminProcedure
    .input(
      z.object({
        id: z.number().int().optional(),
        name: z.string(),
        description: z.string(),
        capacity: z.number().int().min(1),
      }),
    )
    .mutation(({ ctx, input }) => {
      if (input.id) {
        const { id, ...data } = input;
        return ctx.db.roomType.update({ where: { id }, data });
      }
      const { id: _, ...data } = input;
      return ctx.db.roomType.create({ data });
    }),

  adminUpsertRate: adminProcedure
    .input(
      z.object({
        roomTypeId: z.number().int(),
        nightlyPrice: z.number().positive(),
        currency: z.string().length(3).default("USD"),
        validFrom: z.coerce.date(),
        validTo: z.coerce.date().optional().nullable(),
      }),
    )
    .mutation(({ ctx, input }) =>
      ctx.db.rate.create({
        data: {
          roomTypeId: input.roomTypeId,
          nightlyPrice: input.nightlyPrice,
          currency: input.currency,
          validFrom: input.validFrom,
          validTo: input.validTo ?? null,
        },
      }),
    ),

  updateStatus: frontDeskProcedure
    .input(
      z.object({
        roomId: z.number().int(),
        status: z.enum(["AVAILABLE", "OCCUPIED", "CLEANING", "OUT_OF_SERVICE"]),
        notes: z.string().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const room = await ctx.db.room.findUnique({ where: { id: input.roomId } });
      if (!room) throw new Error("Room not found");
      if (room.status === "OCCUPIED" && input.status === "AVAILABLE") {
        const active = await ctx.db.bookingRoom.findFirst({
          where: {
            roomId: room.id,
            booking: { status: "CHECKED_IN" },
          },
        });
        if (active) {
          throw new Error("Cannot mark vacant while guest is checked in — check out first");
        }
      }
      const staffId = parseInt(ctx.session.user.id, 10);
      return ctx.db.$transaction(async (tx) => {
        const updated = await tx.room.update({
          where: { id: input.roomId },
          data: { status: input.status },
        });
        await tx.roomStatusHistory.create({
          data: {
            roomId: input.roomId,
            status: input.status,
            notes: input.notes,
            changedBy: staffId,
          },
        });
        return updated;
      });
    }),

  housekeepingBoard: frontDeskProcedure.query(({ ctx }) =>
    ctx.db.room.findMany({
      where: { active: true },
      include: { roomType: true },
      orderBy: [{ floor: "asc" }, { roomNumber: "asc" }],
    }),
  ),
});