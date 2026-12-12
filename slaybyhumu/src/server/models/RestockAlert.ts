import { Schema, model, models, type Model, type Types } from 'mongoose';

export interface IRestockAlert {
  _id: Types.ObjectId;
  product: Types.ObjectId;
  email: string;
  user?: Types.ObjectId | null;
  notifiedAt?: Date | null;
  createdAt?: Date;
  updatedAt?: Date;
}

const restockAlertSchema = new Schema<IRestockAlert>(
  {
    product: {
      type: Schema.Types.ObjectId,
      ref: 'Product',
      required: true,
      index: true,
    },
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
    },
    user: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    notifiedAt: {
      type: Date,
      default: null,
      index: true,
    },
  },
  { timestamps: true },
);

restockAlertSchema.index({ product: 1, notifiedAt: 1 });
restockAlertSchema.index({ product: 1, email: 1, notifiedAt: 1 });

export const RestockAlert: Model<IRestockAlert> =
  (models.RestockAlert as Model<IRestockAlert>) ||
  model<IRestockAlert>('RestockAlert', restockAlertSchema);
