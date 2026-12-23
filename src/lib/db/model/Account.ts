import mongoose from 'mongoose';

const accountSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    type: { type: String, required: true },
    provider: { type: String, required: true },
    providerAccountId: { type: String, required: true },
    refresh_token: { type: String },
    access_token: { type: String },
    expires_at: { type: Number },
    token_type: { type: String },
    scope: { type: String },
    id_token: { type: String },
    session_state: { type: String },
  },
  { timestamps: true, collection: 'accounts' }
);

accountSchema.index({ provider: 1, providerAccountId: 1 }, { unique: true });

// Guard against OverwriteModelError on hot reload / double import,
// matching the other models in this folder.
const Account =
  mongoose.models.Account || mongoose.model('Account', accountSchema);
export default Account;
