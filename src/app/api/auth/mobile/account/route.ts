import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { authenticateMobile, isAuthError } from "@/lib/utils/mobileAuth";
import { corsPreflight, withCors } from "@/lib/utils/cors";
import { connectDB } from "@/lib/db/utils";
import User from "@/lib/db/model/User";
import {
  TextbookCharProgress,
  TextbookLessonProgress,
  TextbookCheck,
} from "@/lib/db/model/TextbookProgress";
import Subscription from "@/lib/db/model/Subscription";
import MemoryCheck from "@/lib/db/model/MemoryCheck";
import UserRole from "@/lib/db/model/UserRole";
import PasswordResetToken from "@/lib/db/model/PasswordResetToken";
import Account from "@/lib/db/model/Account";
import Session from "@/lib/db/model/Session";
import VerificationToken from "@/lib/db/model/VerificationToken";
import { APPLE_PLACEHOLDER_EMAIL_SUFFIX } from "@/lib/db/api/user";
import {
  appleClientIds,
  isAppleServerConfigured,
  revokeAppleToken,
} from "@/lib/utils/apple";

export const OPTIONS = corsPreflight;

/**
 * DELETE /api/auth/mobile/account
 *
 * In-app account deletion (App Store Guideline 5.1.1(v)).
 * Auth: Authorization: Bearer <accessToken>. No request body; the client
 * is responsible for confirming with the user before calling.
 *
 * Deletes the user and every collection keyed by that user:
 *   textbookCharProgress, textbookLessonProgress, textbookChecks,
 *   memoryChecks (via the user's subscriptions — MemoryCheck has no
 *   userId field, it references Subscription), subscriptions, userRoles,
 *   passwordResetTokens, accounts, sessions, verificationtokens
 *   (by email identifier), and finally users.
 * Shared content collections (memoryPieces, units, subjects, roles) carry
 * no userId and are not touched.
 *
 * For Sign in with Apple users with a stored refresh token, Apple token
 * revocation is attempted BEFORE the user row is deleted. Revocation is
 * best-effort: if it fails (or APPLE_* env vars are unset) the account is
 * still deleted, and the response reports appleTokenRevoked: false.
 *
 * Response 200: { success, message, appleTokenRevoked, deleted: {...} }
 * Note: mobile JWTs are stateless, so an already-issued access token
 * remains technically valid until it expires (1h); clients must discard
 * their tokens after deletion.
 */
async function handler(req: Request) {
  const auth = await authenticateMobile(req);
  if (isAuthError(auth)) return auth;

  try {
    if (!mongoose.Types.ObjectId.isValid(auth.userId)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await connectDB();
    // appleRefreshToken is select: false in the schema; opt in explicitly.
    const user = await User.findById(auth.userId).select(
      "+appleRefreshToken"
    );
    if (!user) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }
    const userId = new mongoose.Types.ObjectId(auth.userId);

    // 1. Revoke Apple tokens first — after the user row is gone the stored
    //    refresh token is unrecoverable. Try the bundle ID the token was
    //    issued for first, then the other known bundle IDs.
    let appleTokenRevoked = false;
    if (user.appleRefreshToken && isAppleServerConfigured()) {
      const clientIds = [
        ...new Set(
          [user.appleClientId, ...appleClientIds()].filter(
            (id): id is string => Boolean(id)
          )
        ),
      ];
      for (const clientId of clientIds) {
        try {
          await revokeAppleToken(user.appleRefreshToken, clientId);
          appleTokenRevoked = true;
          break;
        } catch (error) {
          console.error(
            `Apple token revocation failed for client ${clientId}:`,
            error
          );
        }
      }
    }

    // 2. Delete associated data, children before parents.
    const deleted: Record<string, number> = {};

    const subscriptions = await Subscription.find({ userId })
      .select("_id")
      .lean();
    const subscriptionIds = subscriptions.map((s) => s._id);
    deleted.memoryChecks = (
      await MemoryCheck.deleteMany({
        subscription: { $in: subscriptionIds },
      })
    ).deletedCount;
    deleted.subscriptions = (
      await Subscription.deleteMany({ userId })
    ).deletedCount;

    deleted.textbookCharProgress = (
      await TextbookCharProgress.deleteMany({ userId })
    ).deletedCount;
    deleted.textbookLessonProgress = (
      await TextbookLessonProgress.deleteMany({ userId })
    ).deletedCount;
    deleted.textbookChecks = (
      await TextbookCheck.deleteMany({ userId })
    ).deletedCount;

    deleted.userRoles = (await UserRole.deleteMany({ userId })).deletedCount;
    deleted.passwordResetTokens = (
      await PasswordResetToken.deleteMany({ userId })
    ).deletedCount;
    deleted.accounts = (await Account.deleteMany({ userId })).deletedCount;
    deleted.sessions = (await Session.deleteMany({ userId })).deletedCount;
    deleted.verificationTokens = user.email.endsWith(
      APPLE_PLACEHOLDER_EMAIL_SUFFIX
    )
      ? 0
      : (await VerificationToken.deleteMany({ identifier: user.email }))
          .deletedCount;

    // 3. Finally the user row itself.
    await User.findByIdAndDelete(userId);
    deleted.users = 1;

    return NextResponse.json({
      success: true,
      message: "Account and all associated data have been deleted",
      appleTokenRevoked,
      deleted,
    });
  } catch (error) {
    console.error("Mobile account deletion error:", error);
    return NextResponse.json(
      { error: "Failed to delete account" },
      { status: 500 }
    );
  }
}

export async function DELETE(req: Request) {
  return withCors(req, await handler(req));
}
