import { Schema, model, models, type Model, type Types } from 'mongoose';

export interface IReview {
  _id: Types.ObjectId;
  product: Types.ObjectId;
  user: Types.ObjectId;
  rating: number;
  comment: string;
  images: string[];
  verifiedPurchase: boolean;
  createdAt?: Date;
  updatedAt?: Date;
}

const reviewSchema = new Schema<IReview>(
  {
    product: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    rating: { type: Number, required: true, min: 1, max: 5 },
    comment: { type: String, required: true },
    images: [{ type: String }], // Cloudinary URLs
    verifiedPurchase: { type: Boolean, default: false },
  },
  { timestamps: true },
);

// Prevent a user from submitting more than one review per product
reviewSchema.index({ product: 1, user: 1 }, { unique: true });

export const Review: Model<IReview> =
  (models.Review as Model<IReview>) || model<IReview>('Review', reviewSchema);
