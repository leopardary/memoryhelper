import { NextResponse } from "next/server";
import crypto from "crypto";
import bcrypt from "bcryptjs";
import { connectDB } from "@/lib/db/utils";
import PasswordResetToken from "@/lib/db/model/PasswordResetToken";
import User from "@/lib/db/model/User";
import { generateAccessToken, generateRefreshToken } from "@/lib/utils/jwt";
import { corsPreflight, withCors } from "@/lib/utils/cors";

export const OPTIONS = corsPreflight;

// POST /api/auth/reset-password {token, password}
// On success returns login tokens so the client signs in immediately.
async function handler(req: Request) {
  const { token, password } = await req.json();
  if (!token || typeof token !== "string") {
    return NextResponse.json({ error: "Invalid token" }, { status: 400 });
  }
  if (!password || typeof password !== "string" || password.length < 8) {
    return NextResponse.json(
      { error: "Password must be at least 8 characters" },
      { status: 400 }
    );
  }
  await connectDB();
  const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
  const record = await PasswordResetToken.findOne({ tokenHash });
  if (!record || record.usedAt || record.expiresAt.getTime() < Date.now()) {
    return NextResponse.json(
      { error: "Reset link is invalid or expired" },
      { status: 400 }
    );
  }
  const user = await User.findById(record.userId);
  if (!user) {
    return NextResponse.json({ error: "User not found" }, { status: 400 });
  }
  user.password = await bcrypt.hash(password, 10);
  await user.save();
  record.usedAt = new Date();
  await record.save();
  // Invalidate any other outstanding reset links for this account.
  await PasswordResetToken.updateMany(
    { userId: user.id, usedAt: { $exists: false } },
    { usedAt: new Date() }
  );

  const tokenPayload = { userId: user.id, email: user.email };
  return NextResponse.json({
    message: "Password updated",
    accessToken: generateAccessToken(tokenPayload),
    refreshToken: generateRefreshToken(tokenPayload),
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      imageUrl: user.imageUrl,
    },
  });
}

export async function POST(req: Request) {
  return withCors(req, await handler(req));
}
