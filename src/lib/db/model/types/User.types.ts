import { Types } from 'mongoose';
import { RoleName } from './Role.types';

export interface UserProps {
  _id: Types.ObjectId | string;
  name: string;
  email: string;
  imageUrl?: string;
  password?: string;
  // Sign in with Apple: `sub` claim, the stable per-team identifier.
  appleId?: string;
  // Apple refresh token from authorization-code exchange, stored only to
  // revoke on account deletion. Server-side only, never returned to clients
  // (schema sets select: false).
  appleRefreshToken?: string;
  // Bundle ID the Apple refresh token was issued for (revoke client_id).
  appleClientId?: string;
  defaultRole: RoleName;  // Fallback role when no specific assignment
  createdAt?: Date;
  updatedAt?: Date;
}

// For creating a new user
export type CreateUserInput = Omit<UserProps, '_id' | 'createdAt' | 'updatedAt'>;

// For updating an existing user
export type UpdateUserInput = Partial<CreateUserInput>; 