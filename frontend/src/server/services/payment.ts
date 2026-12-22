import { randomBytes } from "crypto";

export type CardInput = {
  number: string;
  expiryMonth: string;
  expiryYear: string;
  cvv: string;
};

function luhnCheck(num: string): boolean {
  const digits = num.replace(/\D/g, "");
  if (digits.length < 13) return false;
  let sum = 0;
  let alt = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let n = parseInt(digits[i]!, 10);
    if (alt) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
    alt = !alt;
  }
  return sum % 10 === 0;
}

export async function processPayment(amount: number, card: CardInput) {
  const num = card.number.replace(/\s/g, "");
  if (!luhnCheck(num)) {
    return { success: false as const, error: "Invalid card number" };
  }
  if (num.endsWith("0000")) {
    return { success: false as const, error: "Payment declined by gateway" };
  }
  await new Promise((r) => setTimeout(r, 300));
  return {
    success: true as const,
    transactionId: `txn_${randomBytes(8).toString("hex")}`,
    amount,
  };
}

export async function refundPayment(transactionId: string, amount: number) {
  await new Promise((r) => setTimeout(r, 200));
  return {
    success: true as const,
    refundId: `ref_${transactionId}_${amount}`,
  };
}