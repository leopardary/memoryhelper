import { NextResponse } from "next/server";
import { getUserByEmail, findOrCreateUser } from "@/lib/db/api/user"
import bcrypt from "bcryptjs";
import { generateAccessToken, generateRefreshToken } from "@/lib/utils/jwt";
import { corsPreflight, withCors } from "@/lib/utils/cors";

export const OPTIONS = corsPreflight;

async function handler(req: Request) {
  const { name, email, password, imageUrl } = await req.json();

  if (!email || typeof email !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: "Invalid email" }, { status: 400 });
  }
  if (!password || typeof password !== "string" || password.length < 8) {
    return NextResponse.json(
      { error: "Password must be at least 8 characters" },
      { status: 400 }
    );
  }

  const existingUser = await getUserByEmail(email);
  if (existingUser) {
    return NextResponse.json({ error: "User already exists" }, { status: 400 });
  }

  const hashedPassword = await bcrypt.hash(password, 10);
  const user = await findOrCreateUser({
    name: name || "",
    email,
    password: hashedPassword,
    imageUrl: imageUrl || undefined,
    defaultRole: 'visitor'
  });

  // Return tokens so browser clients (textbook site) can sign in
  // immediately after registering.
  const tokenPayload = { userId: user.id, email: user.email };
  return NextResponse.json({
    message: "User created",
    accessToken: generateAccessToken(tokenPayload),
    refreshToken: generateRefreshToken(tokenPayload),
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      imageUrl: user.imageUrl,
    },
  }, { status: 200 });
}

// CORS wrapper so the textbook static site can register cross-origin.
export async function POST(req: Request) {
  return withCors(req, await handler(req));
}
