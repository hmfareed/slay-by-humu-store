import { Schema, model, models, type Model, type Types } from 'mongoose';

export interface IUserNotificationPreferences {
  orderUpdates: boolean;
  promotions: boolean;
}

export const DEFAULT_USER_NOTIFICATION_PREFERENCES: IUserNotificationPreferences = {
  orderUpdates: true,
  promotions: true,
};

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
  // SHA-256 hash of a one-time self-service password reset token (raw token is never stored)
  passwordResetTokenHash?: string;
  passwordResetExpiresAt?: Date;
  // Customer in-app notification preferences (honored by src/server/notifications.ts)
  notificationPreferences?: IUserNotificationPreferences;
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
    passwordResetTokenHash: { type: String, select: false, index: true },
    passwordResetExpiresAt: { type: Date, select: false },
    notificationPreferences: {
      orderUpdates: { type: Boolean, default: true },
      promotions: { type: Boolean, default: true },
    },
  },
  { timestamps: true },
);

export const User: Model<IUser> = (models.User as Model<IUser>) || model<IUser>('User', userSchema);
