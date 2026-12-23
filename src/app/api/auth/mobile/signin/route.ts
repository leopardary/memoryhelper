import { NextResponse } from "next/server";
import { getUserByEmail } from "@/lib/db/api/user";
import { generateAccessToken, generateRefreshToken } from "@/lib/utils/jwt";
import bcrypt from "bcryptjs";
import { OAuth2Client } from "google-auth-library";
import { env } from "@/lib/env";
import {
  findOrCreateUser,
  findOrCreateAppleUser,
  AppleEmailConflictError,
} from "@/lib/db/api/user";
import {
  verifyAppleIdToken,
  exchangeAppleAuthCode,
  isAppleServerConfigured,
  type AppleIdentity,
} from "@/lib/utils/apple";
import { corsPreflight, withCors } from "@/lib/utils/cors";

export const OPTIONS = corsPreflight;

const googleClient = new OAuth2Client(env.GOOGLE_CLIENT_ID);

async function handler(req: Request) {
  try {
    const {
      email,
      password,
      googleIdToken,
      appleIdToken,
      appleAuthorizationCode,
      authorizationCode,
      appleFullName,
      fullName,
    } = await req.json();

    // Sign in with Apple flow
    // Request: { appleIdToken, appleAuthorizationCode?, appleFullName? }
    // (`authorizationCode` / `fullName` accepted as aliases.)
    // appleFullName is only provided by Apple on first authorization.
    if (appleIdToken) {
      if (typeof appleIdToken !== "string") {
        return NextResponse.json(
          { error: "Invalid Apple token" },
          { status: 400 }
        );
      }

      let identity: AppleIdentity;
      try {
        // Verifies RS256 signature (Apple JWKS), iss, aud (both bundle
        // IDs), and exp. See src/lib/utils/apple.ts.
        identity = await verifyAppleIdToken(appleIdToken);
      } catch {
        return NextResponse.json(
          { error: "Apple authentication failed" },
          { status: 401 }
        );
      }

      let user: Awaited<ReturnType<typeof findOrCreateAppleUser>>;
      try {
        user = await findOrCreateAppleUser({
          appleId: identity.sub,
          email: identity.email,
          emailVerified: identity.emailVerified,
          isPrivateEmail: identity.isPrivateEmail,
          name:
            typeof appleFullName === "string"
              ? appleFullName
              : typeof fullName === "string"
                ? fullName
                : undefined,
        });
      } catch (error) {
        if (error instanceof AppleEmailConflictError) {
          return NextResponse.json(
            {
              error:
                "This email is already linked to a different Apple ID",
            },
            { status: 409 }
          );
        }
        throw error;
      }

      // Best-effort: exchange the one-time authorization code for an Apple
      // refresh token so account deletion can revoke Apple access
      // (Guideline 5.1.1(v)). Skipped silently when the APPLE_* env vars
      // are not configured, and never fails sign-in.
      const authCode =
        typeof appleAuthorizationCode === "string"
          ? appleAuthorizationCode
          : typeof authorizationCode === "string"
            ? authorizationCode
            : undefined;
      if (authCode && isAppleServerConfigured()) {
        try {
          const tokens = await exchangeAppleAuthCode(authCode, identity.aud);
          const exchanged = await verifyAppleIdToken(tokens.id_token, [
            identity.aud,
          ]);
          if (exchanged.sub === identity.sub && tokens.refresh_token) {
            user.appleRefreshToken = tokens.refresh_token;
            user.appleClientId = identity.aud;
            await user.save();
          } else {
            console.error(
              "Apple code exchange sub mismatch; refresh token not stored"
            );
          }
        } catch (error) {
          console.error("Apple authorization code exchange failed:", error);
        }
      }

      const tokenPayload = { userId: user.id, email: user.email };
      return NextResponse.json({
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

    // Google Sign-In flow
    if (googleIdToken) {
      try {
        // Accept both Web and iOS client IDs
        const acceptedAudiences = [env.GOOGLE_CLIENT_ID];
        if (env.GOOGLE_IOS_CLIENT_ID) {
          acceptedAudiences.push(env.GOOGLE_IOS_CLIENT_ID);
        }

        const ticket = await googleClient.verifyIdToken({
          idToken: googleIdToken,
          audience: acceptedAudiences,
        });
        const payload = ticket.getPayload();
        if (!payload || !payload.email) {
          return NextResponse.json({ error: "Invalid Google token" }, { status: 401 });
        }

        // Find or create user from Google account
        const user = await findOrCreateUser({
          name: payload.name || "",
          email: payload.email,
          imageUrl: payload.picture || "",
          defaultRole: "visitor",
        });

        const tokenPayload = { userId: user.id, email: user.email };
        return NextResponse.json({
          accessToken: generateAccessToken(tokenPayload),
          refreshToken: generateRefreshToken(tokenPayload),
          user: {
            id: user.id,
            name: user.name,
            email: user.email,
            imageUrl: user.imageUrl,
          },
        });
      } catch {
        return NextResponse.json({ error: "Google authentication failed" }, { status: 401 });
      }
    }

    // Email/password flow
    if (!email || !password) {
      return NextResponse.json({ error: "Email and password are required" }, { status: 400 });
    }

    const user = await getUserByEmail(email);
    if (!user || !user.password) {
      return NextResponse.json({ error: "Invalid email or password" }, { status: 401 });
    }

    const isValidPassword = await bcrypt.compare(password, user.password);
    if (!isValidPassword) {
      return NextResponse.json({ error: "Invalid email or password" }, { status: 401 });
    }

    const tokenPayload = { userId: user.id, email: user.email };
    return NextResponse.json({
      accessToken: generateAccessToken(tokenPayload),
      refreshToken: generateRefreshToken(tokenPayload),
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        imageUrl: user.imageUrl,
      },
    });
  } catch (error) {
    console.error("Mobile sign-in error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

// CORS wrapper so the textbook static site can sign in cross-origin.
export async function POST(req: Request) {
  return withCors(req, await handler(req));
}
