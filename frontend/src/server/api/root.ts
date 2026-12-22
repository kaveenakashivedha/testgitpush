import { authRouter } from "~/server/api/routers/auth";
import { bookingRouter } from "~/server/api/routers/booking";
import { reportRouter } from "~/server/api/routers/report";
import { reviewRouter } from "~/server/api/routers/review";
import { roomRouter } from "~/server/api/routers/room";
import { createCallerFactory, createTRPCRouter } from "~/server/api/trpc";

export const appRouter = createTRPCRouter({
  auth: authRouter,
  room: roomRouter,
  booking: bookingRouter,
  review: reviewRouter,
  report: reportRouter,
});

export type AppRouter = typeof appRouter;
export const createCaller = createCallerFactory(appRouter);