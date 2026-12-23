import User from '@/lib/db/model/User';
import { connectDB } from '@/lib/db/utils';
import { CreateUserInput } from '@/lib/db/model/types/User.types'

export async function getUserByEmail(email: string) {
  try {
    await connectDB();
    return await User.findOne({ email: email });
  } catch (error) {
    console.error(`User with email ${email} Not Found:`, error);
    throw error;
  }
}

export async function getUser(id: string) {
  try {
    await connectDB();
    return await User.findById(id);
  } catch (error) {
    console.error(`User with id ${id} Not Found:`, error);
    throw error;
  }
}

export async function getUsers() {
  try {
    await connectDB();
    return await User.find().select('-password').sort({ email: 1 });
  } catch (error) {
    console.error('Error fetching users:', error);
    throw error;
  }
}

export async function findOrCreateUser(user: CreateUserInput) {
  await connectDB();
  try {
    // Check if user exists
    const existingUser = await User.findOne({ email: user.email });

    if (existingUser) {
      // User exists - only update name if it changed, don't overwrite imageUrl
      // This preserves custom profile images users have uploaded
      if (existingUser.name !== user.name) {
        existingUser.name = user.name;
        await existingUser.save();
      }
      console.log('Existing user found:', existingUser);
      return existingUser;
    } else {
      // User doesn't exist - create new user with all provided data
      const newUser = await User.create(user);
      console.log('New user created:', newUser);
      return newUser;
    }
  } catch (error) {
    console.error('Error in findOrCreateUser:', error);
    throw error;
  }
}

// --- Sign in with Apple -----------------------------------------------------

/**
 * Placeholder email domain for Apple accounts whose identity token carries
 * no email. `email` is required + unique in the schema (and assumed to be a
 * string across the codebase), so instead of relaxing that we store a
 * clearly non-deliverable placeholder derived from the Apple `sub`.
 * Clients should treat an address ending in this suffix as "no email".
 */
export const APPLE_PLACEHOLDER_EMAIL_SUFFIX = '@users.invalid';

const APPLE_DEFAULT_NAME = 'Apple 用户';

/** Thrown when the verified Apple email belongs to a different Apple ID. */
export class AppleEmailConflictError extends Error {
  constructor() {
    super('Email is already linked to a different Apple ID');
    this.name = 'AppleEmailConflictError';
  }
}

export interface AppleUserInput {
  /** Apple `sub` claim — the stable identifier accounts are keyed by. */
  appleId: string;
  /** May be absent, or a Hide My Email relay address. */
  email?: string;
  emailVerified: boolean;
  isPrivateEmail: boolean;
  /** Full name from the client; Apple only provides it on first authorization. */
  name?: string;
}

/**
 * Find or create the user for a verified Apple identity:
 * 1. Match by appleId (`sub`) — the normal returning-user path.
 * 2. Otherwise, if Apple asserts a verified, non-relay email that matches
 *    an existing account with no Apple ID linked, link this Apple ID to
 *    that account (same person who previously used Google/email).
 *    Never link on an unverified or relay email.
 * 3. Otherwise create a new account. Missing email becomes a placeholder
 *    (see APPLE_PLACEHOLDER_EMAIL_SUFFIX); missing name becomes a default.
 */
export async function findOrCreateAppleUser(input: AppleUserInput) {
  await connectDB();
  const providedName = input.name?.trim() || undefined;

  const existing = await User.findOne({ appleId: input.appleId });
  if (existing) {
    let changed = false;
    if (providedName && (!existing.name || existing.name === APPLE_DEFAULT_NAME)) {
      existing.name = providedName;
      changed = true;
    }
    // Backfill a real email if we only had the placeholder and Apple now
    // provides one that no other account owns.
    if (
      input.email &&
      existing.email.endsWith(APPLE_PLACEHOLDER_EMAIL_SUFFIX)
    ) {
      const owner = await User.findOne({ email: input.email });
      if (!owner) {
        existing.email = input.email;
        changed = true;
      }
    }
    if (changed) await existing.save();
    return existing;
  }

  if (input.email && input.emailVerified && !input.isPrivateEmail) {
    const byEmail =
      (await User.findOne({ email: input.email })) ??
      (input.email !== input.email.toLowerCase()
        ? await User.findOne({ email: input.email.toLowerCase() })
        : null);
    if (byEmail) {
      if (byEmail.appleId && byEmail.appleId !== input.appleId) {
        throw new AppleEmailConflictError();
      }
      byEmail.appleId = input.appleId;
      if (providedName && !byEmail.name) byEmail.name = providedName;
      await byEmail.save();
      return byEmail;
    }
  }

  const placeholderEmail =
    `apple-${input.appleId.replace(/[^a-zA-Z0-9]/g, '-')}` +
    APPLE_PLACEHOLDER_EMAIL_SUFFIX;
  try {
    return await User.create({
      name:
        providedName ||
        (input.email ? input.email.split('@')[0] : APPLE_DEFAULT_NAME),
      email: input.email || placeholderEmail,
      appleId: input.appleId,
      defaultRole: 'visitor',
    });
  } catch (error) {
    // Concurrent first sign-ins can race the unique appleId/email indexes;
    // if the other request won, return its user.
    const raced = await User.findOne({ appleId: input.appleId });
    if (raced) return raced;
    throw error;
  }
}