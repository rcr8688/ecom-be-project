import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export type ReviewDocument = Review & Document;

@Schema({ timestamps: true, toJSON: { virtuals: true } })
export class Review {
  @Prop({ type: Types.ObjectId, ref: 'Product', required: true, index: true }) product: Types.ObjectId;
  @Prop({ type: Types.ObjectId, ref: 'User', required: true }) user: Types.ObjectId;
  @Prop({ required: true, trim: true }) userName: string;
  @Prop({ required: true, min: 1, max: 5 }) rating: number;
  @Prop({ required: true, minlength: 10, maxlength: 1000 }) comment: string;
  @Prop({ default: 0 }) helpful: number;
  @Prop({ default: false }) isVerifiedPurchase: boolean;
}

export const ReviewSchema = SchemaFactory.createForClass(Review);
ReviewSchema.index({ product: 1, createdAt: -1 });
// One review per user per product
ReviewSchema.index({ product: 1, user: 1 }, { unique: true });
