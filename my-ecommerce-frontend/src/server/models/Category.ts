import { Schema, model, models, type Model, type Types } from 'mongoose';

export interface ICategory {
  _id: Types.ObjectId;
  name: string;
  description?: string;
  createdAt?: Date;
  updatedAt?: Date;
}

const categorySchema = new Schema<ICategory>(
  {
    name: { type: String, required: true, unique: true },
    description: { type: String },
  },
  { timestamps: true },
);

export const Category: Model<ICategory> =
  (models.Category as Model<ICategory>) || model<ICategory>('Category', categorySchema);
