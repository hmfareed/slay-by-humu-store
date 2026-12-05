import { Schema, model, models, type Model, type Types } from 'mongoose';

export interface IWishlist {
  _id: Types.ObjectId;
  user: Types.ObjectId;
  items: { product: Types.ObjectId }[];
  createdAt?: Date;
  updatedAt?: Date;
}

const wishlistSchema = new Schema<IWishlist>(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    items: [{ product: { type: Schema.Types.ObjectId, ref: 'Product', required: true } }],
  },
  { timestamps: true },
);

export const Wishlist: Model<IWishlist> =
  (models.Wishlist as Model<IWishlist>) || model<IWishlist>('Wishlist', wishlistSchema);
