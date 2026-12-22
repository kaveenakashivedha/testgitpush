"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Card, PageHeader } from "~/components/ui";

export default function ConfirmationPage() {
  const sp = useSearchParams();
  const code = sp.get("code");
  return (
    <Card className="max-w-lg text-center">
      <PageHeader title="Booking confirmed" subtitle="A confirmation email has been sent." />
      <p className="font-mono text-2xl text-brand-800">{code}</p>
      <Link href="/bookings" className="mt-6 inline-block text-brand-700 underline">
        View my bookings
      </Link>
    </Card>
  );
}