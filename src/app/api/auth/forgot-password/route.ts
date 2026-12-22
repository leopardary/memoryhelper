import { NextResponse } from "next/server";
import crypto from "crypto";
import { getUserByEmail } from "@/lib/db/api/user";
import { connectDB } from "@/lib/db/utils";
import PasswordResetToken from "@/lib/db/model/PasswordResetToken";
import { isMailConfigured, sendMail } from "@/lib/utils/mail";
import { corsPreflight, withCors } from "@/lib/utils/cors";

export const OPTIONS = corsPreflight;

const RESET_PAGE =
  process.env.PASSWORD_RESET_URL ||
  "https://mandarinleopardary.vercel.app/reset.html";

// POST /api/auth/forgot-password {email}
// Always returns the same generic response so the endpoint cannot be used
// to probe which emails are registered.
async function handler(req: Request) {
  const generic = NextResponse.json({
    message: "If this email is registered, a reset link has been sent.",
  });
  try {
    const { email } = await req.json();
    if (!email || typeof email !== "string") return generic;
    if (!isMailConfigured()) {
      console.error("forgot-password: SMTP not configured");
      return generic;
    }
    const user = await getUserByEmail(email.trim());
    if (!user) return generic;

    await connectDB();
    // Rate limit: at most 3 reset emails per account per hour.
    const hourAgo = new Date(Date.now() - 60 * 60 * 1000);
    const recent = await PasswordResetToken.countDocuments({
      userId: user.id,
      createdAt: { $gte: hourAgo },
    });
    if (recent >= 3) return generic;

    const token = crypto.randomBytes(32).toString("hex");
    const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
    await PasswordResetToken.create({
      userId: user.id,
      tokenHash,
      expiresAt: new Date(Date.now() + 60 * 60 * 1000), // 1 hour
    });

    const link = `${RESET_PAGE}?token=${token}`;
    await sendMail(
      user.email,
      "MandarinLearner 密码重置 / Reset your password",
      [
        "您好，",
        "",
        "我们收到了重置 MandarinLearner 账号密码的请求。点击下面的链接设置新密码（1 小时内有效，只能使用一次）：",
        "",
        link,
        "",
        "如果这不是您本人的操作，请忽略这封邮件，您的密码不会被更改。",
        "",
        "MandarinLearner",
      ].join("\n")
    );
    return generic;
  } catch (error) {
    console.error("forgot-password error:", error);
    return generic;
  }
}

export async function POST(req: Request) {
  return withCors(req, await handler(req));
}
