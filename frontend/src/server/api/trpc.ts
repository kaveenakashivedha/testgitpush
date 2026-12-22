import { initTRPC, TRPCError } from "@trpc/server";
import superjson from "superjson";
import { ZodError } from "zod";
import { getServerSession } from "next-auth";
import { authOptions } from "~/server/auth";
import { db } from "~/server/db";

export const createTRPCContext = async (opts: { headers: Headers }) => {
  const session = await getServerSession(authOptions);
  return { db, session, headers: opts.headers };
};

const t = initTRPC.context<typeof createTRPCContext>().create({
  transformer: superjson,
  errorFormatter({ shape, error }) {
    return {
      ...shape,
      data: {
        ...shape.data,
        zodError: error.cause instanceof ZodError ? error.cause.flatten() : null,
      },
    };
  },
});

export const createCallerFactory = t.createCallerFactory;
export const createTRPCRouter = t.router;
export const publicProcedure = t.procedure;

const enforceGuest = t.middleware(({ ctx, next }) => {
  if (!ctx.session?.user || ctx.session.user.userType !== "guest") {
    throw new TRPCError({ code: "UNAUTHORIZED" });
  }
  return next({
    ctx: { session: { ...ctx.session, user: ctx.session.user } },
  });
});

const enforceStaff = (roles?: ("ADMIN" | "FRONT_DESK")[]) =>
  t.middleware(({ ctx, next }) => {
    if (!ctx.session?.user || ctx.session.user.userType !== "staff") {
      throw new TRPCError({ code: "UNAUTHORIZED" });
    }
    if (
      roles?.length &&
      ctx.session.user.role &&
      !roles.includes(ctx.session.user.role as "ADMIN" | "FRONT_DESK")
    ) {
      throw new TRPCError({ code: "FORBIDDEN" });
    }
    return next({
      ctx: { session: { ...ctx.session, user: ctx.session.user } },
    });
  });

export const guestProcedure = t.procedure.use(enforceGuest);
export const staffProcedure = t.procedure.use(enforceStaff());
export const adminProcedure = t.procedure.use(enforceStaff(["ADMIN"]));
export const frontDeskProcedure = t.procedure.use(enforceStaff(["ADMIN", "FRONT_DESK"]));