import mongoose, { Schema, model, models, type Model, type Types } from 'mongoose';

export interface IProduct {
  _id: Types.ObjectId;
  name: string;
  description: string;
  price: number;
  // Optional discounted price. When set it must be below `price`; customers
  // pay this instead of `price` (see src/server/pricing.ts).
  salePrice: number | null;
  category: string;
  stock: number;
  images: string[]; // Cloudinary image URLs
  brand?: string;
  texture: string;
  lace: string;
  longevity: string;
  styling: string;
  badge: string;
  isFeatured: boolean;
  isSoldOut: boolean;
  averageRating: number;
  numReviews: number;
  createdAt?: Date;
  updatedAt?: Date;
}

const productSchema = new Schema<IProduct>(
  {
    name: { type: String, required: true },
    description: { type: String, required: true },
    price: { type: Number, required: true },
    salePrice: {
      type: Number,
      default: null,
      validate: {
        validator: function (this: unknown, value: number | null | undefined) {
          if (value === null || value === undefined) return true;
          if (value <= 0) return false;
          // Cross-field check only when validating a document (create/save);
          // update paths are validated in the route handler.
          if (!(this instanceof mongoose.Document)) return true;
          return value < (this as unknown as IProduct).price;
        },
        message: 'Sale price must be greater than 0 and lower than the regular price',
      },
    },
    category: { type: String, required: true },
    stock: { type: Number, default: 0 },
    images: [{ type: String }],
    brand: { type: String },
    texture: { type: String, default: 'Raw, Unprocessed' },
    lace: { type: String, default: 'Ultra-Thin HD' },
    longevity: { type: String, default: '2-3+ Years' },
    styling: { type: String, default: 'Takes Bleach & Heat' },
    badge: { type: String, default: '100% Raw Hair' },
    isFeatured: { type: Boolean, default: false },
    isSoldOut: { type: Boolean, default: false },
    averageRating: { type: Number, default: 0 },
    numReviews: { type: Number, default: 0 },
  },
  { timestamps: true },
);

export const Product: Model<IProduct> =
  (models.Product as Model<IProduct>) || model<IProduct>('Product', productSchema);
