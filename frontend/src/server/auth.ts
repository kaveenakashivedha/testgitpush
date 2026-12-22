import type { NextAuthOptions, Session, User } from "next-auth";
import type { JWT } from "next-auth/jwt";
import CredentialsProvider from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { db } from "~/server/db";

export type AuthUserType = "guest" | "staff";

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      email: string;
      name: string;
      userType: AuthUserType;
      role?: string;
    };
  }
  interface User {
    userType: AuthUserType;
    role?: string;
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    userType?: AuthUserType;
    role?: string;
    uid?: string;
  }
}

const failedAttempts = new Map<string, { count: number; lockedUntil?: number }>();

export const authOptions: NextAuthOptions = {
  session: { strategy: "jwt", maxAge: 60 * 60 * 24 * 7 },
  pages: { signIn: "/login" },
  providers: [
    CredentialsProvider({
      name: "credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        const email = credentials?.email?.toLowerCase().trim();
        const password = credentials?.password ?? "";
        if (!email || !password) return null;

        const lock = failedAttempts.get(email);
        if (lock?.lockedUntil && lock.lockedUntil > Date.now()) {
          await db.loginAudit.create({
            data: { email, success: false, userType: "locked" },
          });
          return null;
        }

        const staff = await db.userAccount.findUnique({ where: { email } });
        if (staff) {
          if (!staff.active) return null;
          const ok = await bcrypt.compare(password, staff.passwordHash);
          await db.loginAudit.create({
            data: { email, success: ok, userType: "staff" },
          });
          if (!ok) {
            const entry = failedAttempts.get(email) ?? { count: 0 };
            entry.count += 1;
            if (entry.count >= 5) entry.lockedUntil = Date.now() + 15 * 60 * 1000;
            failedAttempts.set(email, entry);
            return null;
          }
          failedAttempts.delete(email);
          return {
            id: String(staff.id),
            email: staff.email,
            name: `${staff.firstName} ${staff.lastName}`,
            userType: "staff" as const,
            role: staff.role,
          };
        }

        const guest = await db.guest.findUnique({ where: { email } });
        if (guest) {
          if (!guest.active) return null;
          const ok = await bcrypt.compare(password, guest.passwordHash);
          await db.loginAudit.create({
            data: { email, success: ok, userType: "guest" },
          });
          if (!ok) {
            const entry = failedAttempts.get(email) ?? { count: 0 };
            entry.count += 1;
            if (entry.count >= 5) entry.lockedUntil = Date.now() + 15 * 60 * 1000;
            failedAttempts.set(email, entry);
            return null;
          }
          failedAttempts.delete(email);
          return {
            id: String(guest.id),
            email: guest.email,
            name: `${guest.firstName} ${guest.lastName}`,
            userType: "guest" as const,
          };
        }

        await db.loginAudit.create({
          data: { email, success: false, userType: "unknown" },
        });
        return null;
      },
    }),
  ],
  callbacks: {
    jwt({ token, user }) {
      if (user) {
        token.uid = user.id;
        token.userType = user.userType;
        token.role = user.role;
      }
      return token;
    },
    session({ session, token }) {
      if (session.user && token.uid) {
        session.user.id = token.uid;
        session.user.userType = token.userType ?? "guest";
        session.user.role = token.role;
      }
      return session;
    },
  },
  secret: process.env.NEXTAUTH_SECRET,
};

export function requireGuest(session: Session | null) {
  if (!session?.user || session.user.userType !== "guest") {
    throw new Error("Guest authentication required");
  }
  return session;
}

export function requireStaff(session: Session | null, roles?: string[]) {
  if (!session?.user || session.user.userType !== "staff") {
    throw new Error("Staff authentication required");
  }
  if (roles?.length && session.user.role && !roles.includes(session.user.role)) {
    throw new Error("Insufficient permissions");
  }
  return session;
}