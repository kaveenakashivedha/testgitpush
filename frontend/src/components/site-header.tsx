"use client";

import Link from "next/link";
import { useSession, signOut } from "next-auth/react";
import { Button } from "~/components/ui";

export function SiteHeader() {
  const { data: session } = useSession();
  const user = session?.user;

  return (
    <header className="sticky top-0 z-50 border-b border-brand-100/80 bg-white/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-4">
        <Link href="/" className="group flex items-center gap-2">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-700 font-display text-lg text-white">
            H
          </span>
          <span className="font-display text-xl font-semibold text-brand-900 group-hover:text-brand-700">
            Harborline Hotel
          </span>
        </Link>
        <nav className="hidden items-center gap-6 text-sm font-medium text-brand-700 md:flex">
          <Link href="/search" className="hover:text-brand-900">
            Find rooms
          </Link>
          {user?.userType === "guest" && (
            <Link href="/bookings" className="hover:text-brand-900">
              My bookings
            </Link>
          )}
          {user?.role === "ADMIN" && (
            <Link href="/admin" className="hover:text-brand-900">
              Admin
            </Link>
          )}
          {(user?.role === "ADMIN" || user?.role === "FRONT_DESK") && (
            <Link href="/desk" className="hover:text-brand-900">
              Front desk
            </Link>
          )}
        </nav>
        <div className="flex items-center gap-2">
          {user ? (
            <>
              <span className="hidden text-sm text-brand-600 sm:inline">{user.name}</span>
              <Button variant="ghost" type="button" onClick={() => signOut({ callbackUrl: "/" })}>
                Sign out
              </Button>
            </>
          ) : (
            <>
              <Link href="/login">
                <Button variant="ghost" type="button">
                  Sign in
                </Button>
              </Link>
              <Link href="/register">
                <Button type="button">Register</Button>
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}