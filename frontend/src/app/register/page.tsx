"use client";

import Link from "next/link";
import { useState } from "react";
import { api } from "~/trpc/react";
import { Button, Card, Input, Label, PageHeader } from "~/components/ui";

export default function RegisterPage() {
  const register = api.auth.register.useMutation();
  const [form, setForm] = useState({
    firstName: "",
    lastName: "",
    email: "",
    password: "",
    acceptTerms: false,
  });
  const [message, setMessage] = useState("");

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.acceptTerms) return;
    try {
      const res = await register.mutateAsync({
        ...form,
        acceptTerms: true,
      });
      setMessage(res.message);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Registration failed");
    }
  };

  return (
    <div className="mx-auto max-w-md">
      <PageHeader title="Create your account" subtitle="Register to book and manage stays." />
      <Card>
        {message ? (
          <p className="text-sm text-brand-700">{message}</p>
        ) : (
          <form onSubmit={onSubmit} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label>First name</Label>
                <Input
                  required
                  value={form.firstName}
                  onChange={(e) => setForm({ ...form, firstName: e.target.value })}
                />
              </div>
              <div>
                <Label>Last name</Label>
                <Input
                  required
                  value={form.lastName}
                  onChange={(e) => setForm({ ...form, lastName: e.target.value })}
                />
              </div>
            </div>
            <div>
              <Label>Email</Label>
              <Input
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />
            </div>
            <div>
              <Label>Password</Label>
              <Input
                type="password"
                required
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
              />
            </div>
            <label className="flex items-start gap-2 text-sm text-brand-700">
              <input
                type="checkbox"
                checked={form.acceptTerms}
                onChange={(e) => setForm({ ...form, acceptTerms: e.target.checked })}
                className="mt-1"
              />
              I accept the terms and privacy policy
            </label>
            <Button type="submit" className="w-full" disabled={register.isPending}>
              Register
            </Button>
          </form>
        )}
        <p className="mt-4 text-center text-sm">
          <Link href="/login" className="text-brand-700 hover:underline">
            Already have an account?
          </Link>
        </p>
      </Card>
    </div>
  );
}