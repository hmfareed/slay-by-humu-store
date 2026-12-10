import { Schema, model, models, type Model, type Types } from 'mongoose';

export interface IUser {
  _id: Types.ObjectId;
  name: string;
  email: string;
  password: string;
  phone: string;
  avatar: string;
  role: 'user' | 'admin';
  isActive: boolean;
  // Set when an admin gives the account a temporary password; the customer is
  // sent to choose their own before using the site, and it clears when they do.
  mustChangePassword?: boolean;
  // Sessions issued before this time are refused, so changing or resetting a
  // password signs out every other device
  passwordChangedAt?: Date;
  createdAt?: Date;
  updatedAt?: Date;
}

const userSchema = new Schema<IUser>(
  {
    name: { type: String, required: true },
    email: { type: String, required: true, unique: true },
    password: { type: String, required: true },
    phone: { type: String, default: '' },
    avatar: { type: String, default: '' },
    role: { type: String, enum: ['user', 'admin'], default: 'user' },
    isActive: { type: Boolean, default: true },
    mustChangePassword: { type: Boolean, default: false },
    passwordChangedAt: { type: Date },
  },
  { timestamps: true },
);

export const User: Model<IUser> = (models.User as Model<IUser>) || model<IUser>('User', userSchema);
