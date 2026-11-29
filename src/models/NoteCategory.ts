import mongoose, { Schema, Document, Model, Types } from 'mongoose';
import type { NoteCategory as NoteCategoryType } from '@/types';

export interface INoteCategoryDocument extends Omit<NoteCategoryType, 'id' | 'createdBy'>, Document {
  createdBy: Types.ObjectId;
}

const NoteCategorySchema = new Schema<INoteCategoryDocument>(
  {
    name: { type: String, required: true, trim: true },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  {
    timestamps: true,
    toJSON: {
      virtuals: true,
      transform: function (_doc, ret: Record<string, any>) {
        ret.id = ret._id.toString();
        delete ret._id;
        delete ret.__v;
        if (ret.createdAt) ret.createdAt = new Date(ret.createdAt).toISOString();
      },
    },
    toObject: {
      virtuals: true,
      transform: function (_doc, ret: Record<string, any>) {
        ret.id = ret._id.toString();
        delete ret._id;
        delete ret.__v;
        if (ret.createdAt) ret.createdAt = new Date(ret.createdAt).toISOString();
      },
    },
  }
);

NoteCategorySchema.virtual('id').get(function () {
  return this._id.toHexString();
});

const NoteCategoryModel =
  mongoose.models.NoteCategory ||
  mongoose.model<INoteCategoryDocument>('NoteCategory', NoteCategorySchema);

export default NoteCategoryModel as Model<INoteCategoryDocument>;
