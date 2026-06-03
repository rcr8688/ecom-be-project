// Product collection — the orders-service needs it to validate stock and deduct
// inventory at checkout. (The gateway keeps its own copy for the products module.)
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export type ProductDocument = Product & Document;

@Schema({ _id: false })
class ProductVariant {
  @Prop({ required: true }) sku: string;
  @Prop() size: string;
  @Prop() color: string;
  @Prop({ required: true, min: 0 }) price: number;
  @Prop({ required: true, min: 0, default: 0 }) stock: number;
  @Prop([String]) images: string[];
}
const ProductVariantSchema = SchemaFactory.createForClass(ProductVariant);

@Schema({ timestamps: true, toJSON: { virtuals: true, transform: (_d, r) => { delete r.__v; return r; } } })
export class Product {
  @Prop({ required: true, trim: true }) name: string;
  @Prop({ required: true, unique: true, lowercase: true }) slug: string;
  @Prop({ required: true }) description: string;
  @Prop({ required: true }) shortDescription: string;
  @Prop({ required: true, min: 0 }) price: number;
  @Prop({ min: 0 }) comparePrice: number;
  @Prop([String]) images: string[];
  @Prop({ type: Types.ObjectId, ref: 'Category', required: true }) category: Types.ObjectId;
  @Prop([String]) tags: string[];
  @Prop([ProductVariantSchema]) variants: ProductVariant[];
  @Prop({ enum: ['active', 'inactive', 'out_of_stock', 'discontinued'], default: 'active' }) status: string;
  @Prop({ required: true, min: 0, default: 0 }) stock: number;
  @Prop({ required: true, unique: true }) sku: string;
  @Prop({ required: true }) brand: string;
  @Prop({ min: 0, max: 5, default: 0 }) rating: number;
  @Prop({ default: 0 }) reviewCount: number;
  @Prop({ default: false }) isFeatured: boolean;
  @Prop({ min: 0, max: 100 }) discount: number;
  @Prop({ type: Types.ObjectId, ref: 'User' }) createdBy: Types.ObjectId;
}

export const ProductSchema = SchemaFactory.createForClass(Product);

ProductSchema.index({ name: 'text', description: 'text', brand: 'text', tags: 'text' });
ProductSchema.index({ category: 1, status: 1 });
ProductSchema.index({ price: 1 });
ProductSchema.index({ rating: -1 });
ProductSchema.index({ isFeatured: 1 });
ProductSchema.index({ createdAt: -1 });
ProductSchema.index({ slug: 1 }, { unique: true });
