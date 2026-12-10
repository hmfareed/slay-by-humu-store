import { Schema, model, models, type Model, type Types } from 'mongoose';

export type NotificationType = 'order' | 'system' | 'account';

export interface INotification {
  _id: Types.ObjectId;
  user: Types.ObjectId;
  title: string;
  message: string;
  isRead: boolean;
  type: NotificationType;
  createdAt?: Date;
  updatedAt?: Date;
}

const notificationSchema = new Schema<INotification>(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    title: { type: String, required: true },
    message: { type: String, required: true },
    isRead: { type: Boolean, default: false },
    type: { type: String, enum: ['order', 'system', 'account'], default: 'system' },
  },
  { timestamps: true },
);

// Serves the notifications list and the polling query (newest for a user)
notificationSchema.index({ user: 1, createdAt: -1 });

export const Notification: Model<INotification> =
  (models.Notification as Model<INotification>) ||
  model<INotification>('Notification', notificationSchema);
