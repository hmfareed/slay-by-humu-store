import { Schema, model, models, type Model, type Types } from 'mongoose';

export interface ISubscriber {
  _id: Types.ObjectId;
  email: string;
  source: string;
  user?: Types.ObjectId | null;
  isActive: boolean;
  createdAt?: Date;
  updatedAt?: Date;
}

const subscriberSchema = new Schema<ISubscriber>(
  {
    email: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
      index: true,
    },
    source: {
      type: String,
      trim: true,
      default: 'footer',
    },
    user: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true },
);

export const Subscriber: Model<ISubscriber> =
  (models.Subscriber as Model<ISubscriber>) ||
  model<ISubscriber>('Subscriber', subscriberSchema);
