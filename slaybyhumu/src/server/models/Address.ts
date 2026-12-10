import { Schema, model, models, type Model, type Types } from 'mongoose';

export interface IAddress {
  _id: Types.ObjectId;
  user: Types.ObjectId;
  name: string;
  phone: string;
  region: string;
  city: string;
  street: string;
  gpsAddress: string;
  isDefault: boolean;
  createdAt?: Date;
  updatedAt?: Date;
}

const addressSchema = new Schema<IAddress>(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    name: { type: String, required: true },
    phone: { type: String, required: true },
    region: { type: String, required: true },
    city: { type: String, required: true },
    street: { type: String, required: true },
    gpsAddress: { type: String, default: '' },
    isDefault: { type: Boolean, default: false },
  },
  { timestamps: true },
);

// Ensure only one default per user
addressSchema.pre('save', async function () {
  if (this.isDefault) {
    await (this.constructor as Model<IAddress>).updateMany(
      { user: this.user, _id: { $ne: this._id } },
      { isDefault: false },
    );
  }
});

export const Address: Model<IAddress> =
  (models.Address as Model<IAddress>) || model<IAddress>('Address', addressSchema);
