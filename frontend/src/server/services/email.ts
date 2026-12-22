import { db } from "~/server/db";

export async function sendEmail(params: {
  to: string;
  subject: string;
  body: string;
  bookingId?: number;
}) {
  const status = process.env.EMAIL_SERVICE_URL ? "queued" : "logged";
  await db.emailLog.create({
    data: {
      toEmail: params.to,
      subject: params.subject,
      body: params.body,
      status,
      bookingId: params.bookingId,
    },
  });
  if (process.env.NODE_ENV === "development") {
    console.log(`[Email] To: ${params.to} | ${params.subject}`);
  }
  return { ok: true, status };
}