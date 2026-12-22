import mongoose, { Model } from 'mongoose';

export interface PasswordResetTokenProps {
  _id?: mongoose.Types.ObjectId | string;
  userId: mongoose.Types.ObjectId | string;
  tokenHash: string; // sha256 of the token sent by email; raw token never stored
  expiresAt: Date;
  usedAt?: Date;
  createdAt?: Date;
  updatedAt?: Date;
}

let PasswordResetToken: Model<PasswordResetTokenProps>;
if (!mongoose.models.PasswordResetToken) {
  const schema = new mongoose.Schema<PasswordResetTokenProps>(
    {
      userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
      tokenHash: { type: String, required: true, unique: true },
      expiresAt: { type: Date, required: true },
      usedAt: { type: Date },
    },
    { timestamps: true, collection: 'passwordResetTokens' }
  );
  schema.index({ userId: 1, createdAt: -1 });
  PasswordResetToken = mongoose.model<PasswordResetTokenProps>(
    'PasswordResetToken',
    schema
  );
} else {
  PasswordResetToken = mongoose.models
    .PasswordResetToken as Model<PasswordResetTokenProps>;
}

export default PasswordResetToken;
