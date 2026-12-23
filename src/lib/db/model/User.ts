import mongoose, {Model} from 'mongoose';
import { UserProps } from '@/lib/db/model/types/User.types';

let User: Model<UserProps>;

if (!mongoose.models.User) {
  const userSchema = new mongoose.Schema<UserProps>(
    {
      name: { type: String, required: true },
      email: { type: String, required: true, unique: true },
      imageUrl: { type: String },
      password: { type: String },
      // Sign in with Apple `sub`. sparse + unique: existing users have no
      // appleId field at all and are excluded from the index, so no
      // migration is needed; never store null here (sparse indexes do
      // include explicit nulls and would collide).
      appleId: { type: String, unique: true, sparse: true },
      // Server-side only (revoke on account deletion); excluded from query
      // results unless explicitly selected with '+appleRefreshToken'.
      appleRefreshToken: { type: String, select: false },
      appleClientId: { type: String },
      defaultRole: {
        type: String,
        enum: ['visitor', 'student', 'teacher', 'administrator'],
        default: 'visitor'
      }
    },
    { timestamps: true, collection: 'users' }
  );

  userSchema.virtual('accounts', {
    ref: 'Account',
    localField: '_id',
    foreignField: 'userId',
  });

  userSchema.virtual('sessions', {
    ref: 'Session',
    localField: '_id',
    foreignField: 'userId',
  });

  userSchema.virtual('memoryChecks', {
    ref: 'MemoryCheck',
    localField: '_id',
    foreignField: 'userId',
  });

  userSchema.virtual('userRoles', {
    ref: 'UserRole',
    localField: '_id',
    foreignField: 'userId',
  });

  User = mongoose.model<UserProps>('User', userSchema);
} else {
  User = mongoose.models.User as Model<UserProps>;
}

export default User;
