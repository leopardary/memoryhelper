// Sign in with Apple — server-side verification, code exchange, revocation.
// Dependency-free (Node 18+ crypto + fetch), adapted from the prepared
// apple-signin-backend.ts module (2026-12-13) and extended to accept both
// app bundle IDs as audiences:
//   com.mandarinlearner.ios  (MandarinLearner iOS)
//   com.memory-helper.app    (MemoryHelper iOS)
// Override with APPLE_CLIENT_IDS (comma-separated) if bundle IDs change.
//
// Identity-token verification needs no configuration. Exchanging the
// authorization code for a refresh token (needed to revoke Apple tokens on
// account deletion, Guideline 5.1.1(v) / TN3194) additionally needs:
//   APPLE_TEAM_ID      Apple Developer Team ID, e.g. VK8SP32TUT
//   APPLE_KEY_ID       Key ID of the Sign in with Apple key (.p8)
//   APPLE_PRIVATE_KEY  Contents of that .p8 file (PKCS#8 PEM); literal \n
//                      escapes or real newlines both work.
// Create the key at developer.apple.com > Certificates, Identifiers &
// Profiles > Keys > + > enable "Sign in with Apple" > download the .p8
// (downloadable only once; never commit it). Set the three vars in Vercel
// project settings. When they are unset, code exchange / revocation are
// skipped silently and sign-in still works via the identity token.

import { createPublicKey, createSign, createVerify } from "node:crypto";

export const DEFAULT_APPLE_CLIENT_IDS = [
  "com.mandarinlearner.ios",
  "com.memory-helper.app",
];

const APPLE_ISSUER = "https://appleid.apple.com";
const APPLE_JWKS_URL = "https://appleid.apple.com/auth/keys";
const APPLE_TOKEN_URL = "https://appleid.apple.com/auth/token";
const APPLE_REVOKE_URL = "https://appleid.apple.com/auth/revoke";

/** Bundle IDs accepted as identity-token audiences. */
export function appleClientIds(): string[] {
  const fromEnv = (process.env.APPLE_CLIENT_IDS ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  return fromEnv.length > 0 ? fromEnv : DEFAULT_APPLE_CLIENT_IDS;
}

/** True when the .p8-based server credentials are configured. */
export function isAppleServerConfigured(): boolean {
  return Boolean(
    process.env.APPLE_TEAM_ID &&
      process.env.APPLE_KEY_ID &&
      process.env.APPLE_PRIVATE_KEY
  );
}

export interface AppleIdentity {
  /** Stable per-team user identifier. Key accounts by this, not by email. */
  sub: string;
  /** Audience (bundle ID) the token was issued for. */
  aud: string;
  /** May be absent, or a Hide My Email relay address. */
  email?: string;
  /** Apple sends this as the string "true"/"false" in some flows. */
  emailVerified: boolean;
  /** True when email is a Hide My Email relay address. */
  isPrivateEmail: boolean;
}

function b64urlDecode(segment: string): Buffer {
  return Buffer.from(segment.replace(/-/g, "+").replace(/_/g, "/"), "base64");
}
function b64urlEncode(data: Buffer | string): string {
  return (typeof data === "string" ? Buffer.from(data) : data)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}
function parseJwtPart<T>(segment: string): T {
  return JSON.parse(b64urlDecode(segment).toString("utf8")) as T;
}

// --- Identity token verification -------------------------------------------

interface Jwk {
  kty: string;
  kid: string;
  alg?: string;
  n: string;
  e: string;
}
let jwksCache: { keys: Jwk[]; fetchedAt: number } | null = null;

async function appleKeys(forceRefresh = false): Promise<Jwk[]> {
  const fresh = jwksCache && Date.now() - jwksCache.fetchedAt < 60 * 60 * 1000;
  if (fresh && !forceRefresh) return jwksCache!.keys;
  const res = await fetch(APPLE_JWKS_URL);
  if (!res.ok) throw new Error(`Apple JWKS fetch failed: ${res.status}`);
  const body = (await res.json()) as { keys: Jwk[] };
  jwksCache = { keys: body.keys, fetchedAt: Date.now() };
  return body.keys;
}

/**
 * Verify an Apple identity token from the iOS app and return its identity.
 * Checks RS256 signature against Apple's JWKS, iss, aud (must be one of
 * `allowedAudiences`), exp and iat. Throws on any failure — treat a throw
 * as a 401.
 */
export async function verifyAppleIdToken(
  idToken: string,
  allowedAudiences: string[] = appleClientIds()
): Promise<AppleIdentity> {
  const parts = idToken.split(".");
  if (parts.length !== 3) throw new Error("Malformed Apple identity token");
  const [headerSeg, payloadSeg, signatureSeg] = parts;

  const header = parseJwtPart<{ alg: string; kid: string }>(headerSeg);
  if (header.alg !== "RS256") throw new Error(`Unexpected alg: ${header.alg}`);

  let key = (await appleKeys()).find((k) => k.kid === header.kid);
  if (!key) key = (await appleKeys(true)).find((k) => k.kid === header.kid);
  if (!key) throw new Error("Unknown Apple signing key");

  const publicKey = createPublicKey({ key: key as never, format: "jwk" });
  const valid = createVerify("RSA-SHA256")
    .update(`${headerSeg}.${payloadSeg}`)
    .verify(publicKey, b64urlDecode(signatureSeg));
  if (!valid) throw new Error("Apple identity token signature invalid");

  const claims = parseJwtPart<{
    iss: string;
    aud: string;
    exp: number;
    iat: number;
    sub: string;
    email?: string;
    email_verified?: boolean | string;
    is_private_email?: boolean | string;
  }>(payloadSeg);

  const now = Math.floor(Date.now() / 1000);
  if (claims.iss !== APPLE_ISSUER) throw new Error("Wrong issuer");
  if (!allowedAudiences.includes(claims.aud)) {
    throw new Error("Wrong audience");
  }
  if (!claims.sub) throw new Error("Missing sub");
  if (claims.exp <= now) throw new Error("Apple identity token expired");
  if (claims.iat > now + 300) {
    throw new Error("Apple identity token from the future");
  }

  return {
    sub: claims.sub,
    aud: claims.aud,
    email: claims.email,
    emailVerified:
      claims.email_verified === true || claims.email_verified === "true",
    isPrivateEmail:
      claims.is_private_email === true || claims.is_private_email === "true",
  };
}

// --- Client secret, code exchange, revocation -------------------------------

/** Short-lived ES256 JWT Apple requires as `client_secret`. */
export function makeAppleClientSecret(clientId: string): string {
  const teamId = process.env.APPLE_TEAM_ID;
  const keyId = process.env.APPLE_KEY_ID;
  const privateKeyPem = process.env.APPLE_PRIVATE_KEY;
  if (!teamId || !keyId || !privateKeyPem) {
    throw new Error("APPLE_TEAM_ID / APPLE_KEY_ID / APPLE_PRIVATE_KEY not set");
  }
  const now = Math.floor(Date.now() / 1000);
  const header = b64urlEncode(JSON.stringify({ alg: "ES256", kid: keyId }));
  const payload = b64urlEncode(
    JSON.stringify({
      iss: teamId,
      iat: now,
      exp: now + 300,
      aud: APPLE_ISSUER,
      sub: clientId,
    })
  );
  const signer = createSign("SHA256");
  signer.update(`${header}.${payload}`);
  // dsaEncoding ieee-p1363 gives the raw r||s signature JWS requires.
  const signature = signer.sign({
    key: privateKeyPem.replace(/\\n/g, "\n"),
    dsaEncoding: "ieee-p1363",
  });
  return `${header}.${payload}.${b64urlEncode(signature)}`;
}

export interface AppleTokenResponse {
  access_token: string;
  token_type: string;
  expires_in: number;
  refresh_token: string;
  id_token: string;
}

/**
 * Exchange the one-time authorization code from iOS for tokens.
 * `clientId` must be the bundle ID the code was issued for (the identity
 * token's aud). Store `refresh_token` against the user for later revocation,
 * and verify the returned id_token's `sub` matches before trusting it.
 */
export async function exchangeAppleAuthCode(
  authorizationCode: string,
  clientId: string
): Promise<AppleTokenResponse> {
  const res = await fetch(APPLE_TOKEN_URL, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: makeAppleClientSecret(clientId),
      code: authorizationCode,
      grant_type: "authorization_code",
    }),
  });
  if (!res.ok) {
    throw new Error(
      `Apple code exchange failed: ${res.status} ${await res.text()}`
    );
  }
  return (await res.json()) as AppleTokenResponse;
}

/**
 * Revoke a stored refresh token. Call this in the account-deletion path
 * BEFORE deleting the user row (afterwards the token is gone and the app
 * stays linked to the user's Apple ID). Apple returns 200 even if the
 * token was already invalid.
 */
export async function revokeAppleToken(
  refreshToken: string,
  clientId: string
): Promise<void> {
  const res = await fetch(APPLE_REVOKE_URL, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: makeAppleClientSecret(clientId),
      token: refreshToken,
      token_type_hint: "refresh_token",
    }),
  });
  if (!res.ok) {
    throw new Error(
      `Apple token revocation failed: ${res.status} ${await res.text()}`
    );
  }
}
