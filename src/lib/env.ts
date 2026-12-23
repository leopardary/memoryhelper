import zod from "zod";

const envSchema = zod.object({
  DATABASE_URL: zod.string().nonempty(),
  GOOGLE_CLIENT_ID: zod.string().nonempty(),
  GOOGLE_CLIENT_SECRET: zod.string().nonempty(),
  GOOGLE_IOS_CLIENT_ID: zod.string().optional(),
  // Sign in with Apple server credentials (optional: identity-token
  // verification works without them; only authorization-code exchange and
  // token revocation on account deletion need them). See
  // src/lib/utils/apple.ts for how to create the .p8 key.
  APPLE_TEAM_ID: zod.string().optional(),
  APPLE_KEY_ID: zod.string().optional(),
  APPLE_PRIVATE_KEY: zod.string().optional(),
  // Optional comma-separated override of accepted Apple audiences
  // (defaults to both app bundle IDs).
  APPLE_CLIENT_IDS: zod.string().optional(),
  IMAGE_BASE_PATH: zod.string().nonempty(),
  SECRET: zod.string().nonempty(),
  NEXTAUTH_SECRET: zod.string().nonempty(),
  NEXTAUTH_URL: zod.string().nonempty()
});

export const env = envSchema.parse(process.env);
