import nodemailer from "nodemailer";

/**
 * Outgoing mail via SMTP. Configure in environment:
 *   SMTP_USER  - mailbox address (e.g. mandarinlearner56@gmail.com)
 *   SMTP_PASS  - app password (Gmail: requires 2-Step Verification,
 *                create one at myaccount.google.com/apppasswords)
 *   SMTP_HOST  - optional, default smtp.gmail.com
 *   SMTP_PORT  - optional, default 465
 *   MAIL_FROM  - optional, default SMTP_USER
 */
export function isMailConfigured(): boolean {
  return Boolean(process.env.SMTP_USER && process.env.SMTP_PASS);
}

export async function sendMail(to: string, subject: string, text: string) {
  if (!isMailConfigured()) {
    throw new Error("SMTP_USER / SMTP_PASS not configured");
  }
  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST || "smtp.gmail.com",
    port: Number(process.env.SMTP_PORT || 465),
    secure: Number(process.env.SMTP_PORT || 465) === 465,
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });
  await transporter.sendMail({
    from: process.env.MAIL_FROM || process.env.SMTP_USER,
    to,
    subject,
    text,
  });
}
