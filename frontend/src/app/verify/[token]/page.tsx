"use client";

import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api } from "~/trpc/react";
import { Card, PageHeader } from "~/components/ui";

export default function VerifyPage() {
  const params = useParams();
  const router = useRouter();
  const token = String(params.token ?? "");
  const verify = api.auth.verifyEmail.useMutation();
  const [status, setStatus] = useState<"loading" | "ok" | "error">("loading");

  useEffect(() => {
    verify
      .mutateAsync({ token })
      .then(() => {
        setStatus("ok");
        setTimeout(() => router.push("/login"), 2000);
      })
      .catch(() => setStatus("error"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  return (
    <div className="mx-auto max-w-md">
      <PageHeader title="Email verification" />
      <Card>
        {status === "loading" && <p>Verifying your email…</p>}
        {status === "ok" && <p className="text-emerald-700">Account activated! Redirecting to sign in…</p>}
        {status === "error" && (
          <p className="text-red-600">Invalid or expired link. Request a new verification email from login.</p>
        )}
      </Card>
    </div>
  );
}