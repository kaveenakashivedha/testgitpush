"use client";

import { Input, Label } from "~/components/ui";

export type CardFields = {
  number: string;
  expiryMonth: string;
  expiryYear: string;
  cvv: string;
};

export function CardForm({
  value,
  onChange,
}: {
  value: CardFields;
  onChange: (v: CardFields) => void;
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div className="sm:col-span-2">
        <Label>Card number</Label>
        <Input
          placeholder="4242 4242 4242 4242"
          value={value.number}
          onChange={(e) => onChange({ ...value, number: e.target.value })}
        />
        <p className="mt-1 text-xs text-brand-500">Test: any valid Luhn number; ends in 0000 declines.</p>
      </div>
      <div>
        <Label>Expiry month</Label>
        <Input
          placeholder="MM"
          maxLength={2}
          value={value.expiryMonth}
          onChange={(e) => onChange({ ...value, expiryMonth: e.target.value })}
        />
      </div>
      <div>
        <Label>Expiry year</Label>
        <Input
          placeholder="YY"
          maxLength={2}
          value={value.expiryYear}
          onChange={(e) => onChange({ ...value, expiryYear: e.target.value })}
        />
      </div>
      <div>
        <Label>CVV</Label>
        <Input
          type="password"
          maxLength={4}
          value={value.cvv}
          onChange={(e) => onChange({ ...value, cvv: e.target.value })}
        />
      </div>
    </div>
  );
}