import { TRPCError } from "@trpc/server";
import bcrypt from "bcryptjs";
import { randomBytes } from "crypto";
import { z } from "zod";
import { createTRPCRouter, publicProcedure } from "~/server/api/trpc";
import { sendEmail } from "~/server/services/email";

const passwordSchema = z
  .string()
  .min(8, "Password must be at least 8 characters")
  .regex(/[A-Z]/, "Must include uppercase letter")
  .regex(/[0-9]/, "Must include a number");

export const authRouter = createTRPCRouter({
  register: publicProcedure
    .input(
      z.object({
        email: z.string().email(),
        password: passwordSchema,
        firstName: z.string().min(1),
        lastName: z.string().min(1),
        acceptTerms: z.literal(true),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const email = input.email.toLowerCase();
      const existing = await ctx.db.guest.findUnique({ where: { email } });
      if (existing) {
        throw new TRPCError({
          code: "CONFLICT",
          message: "An account with this email already exists",
        });
      }
      const passwordHash = await bcrypt.hash(input.password, 12);
      const guest = await ctx.db.guest.create({
        data: {
          email,
          passwordHash,
          firstName: input.firstName,
          lastName: input.lastName,
          active: false,
        },
      });
      const token = randomBytes(32).toString("hex");
      const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
      await ctx.db.emailVerificationToken.create({
        data: { guestId: guest.id, token, expiresAt },
      });
      const baseUrl = process.env.NEXTAUTH_URL ?? process.env.NEXT_PUBLIC_APP_URL ?? "";
      await sendEmail({
        to: email,
        subject: "Verify your Hotel Booking account",
        body: `Welcome! Verify your account: ${baseUrl}/verify/${token}`,
      });
      return { ok: true, message: "Check your email to verify your account" };
    }),

  verifyEmail: publicProcedure
    .input(z.object({ token: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const record = await ctx.db.emailVerificationToken.findUnique({
        where: { token: input.token },
        include: { guest: true },
      });
      if (!record || record.usedAt) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Invalid or used token" });
      }
      if (record.expiresAt < new Date()) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Token expired" });
      }
      await ctx.db.$transaction([
        ctx.db.guest.update({
          where: { id: record.guestId },
          data: { active: true },
        }),
        ctx.db.emailVerificationToken.update({
          where: { id: record.id },
          data: { usedAt: new Date() },
        }),
      ]);
      return { ok: true };
    }),

  resendVerification: publicProcedure
    .input(z.object({ email: z.string().email() }))
    .mutation(async ({ ctx, input }) => {
      const guest = await ctx.db.guest.findUnique({
        where: { email: input.email.toLowerCase() },
      });
      if (!guest || guest.active) return { ok: true };
      const token = randomBytes(32).toString("hex");
      await ctx.db.emailVerificationToken.create({
        data: {
          guestId: guest.id,
          token,
          expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
        },
      });
      const baseUrl = process.env.NEXTAUTH_URL ?? "";
      await sendEmail({
        to: guest.email,
        subject: "Verify your Hotel Booking account",
        body: `Verify: ${baseUrl}/verify/${token}`,
      });
      return { ok: true };
    }),
});