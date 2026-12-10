import { Schema, model, models, type Model, type Types } from 'mongoose';

// Same per-item limit that checkout enforces
export const MAX_QTY_PER_ITEM = 50;

export interface ICartItem {
  product: Types.ObjectId;
  quantity: number;
}

export interface ICart {
  _id: Types.ObjectId;
  user: Types.ObjectId;
  items: ICartItem[];
  createdAt?: Date;
  updatedAt?: Date;
}

const cartSchema = new Schema<ICart>(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    items: [
      {
        product: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
        quantity: {
          type: Number,
          default: 1,
          min: 1,
          max: MAX_QTY_PER_ITEM,
          validate: { validator: Number.isInteger, message: 'Quantity must be a whole number' },
        },
      },
    ],
  },
  { timestamps: true },
);

export const Cart: Model<ICart> = (models.Cart as Model<ICart>) || model<ICart>('Cart', cartSchema);
