import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export type CartDocument = Cart & Document;

@Schema({ _id: false })
class CartItem {
  @Prop({ type: Types.ObjectId, ref: 'Product', required: true }) product: Types.ObjectId;
  @Prop() variantSku: string;
  @Prop({ required: true, min: 1 }) quantity: number;
  @Prop({ required: true, min: 0 }) price: number;
  @Prop({ required: true, min: 0 }) subtotal: number;
}

@Schema({ timestamps: true, toJSON: { virtuals: true } })
export class Cart {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true, unique: true }) userId: Types.ObjectId;
  @Prop([SchemaFactory.createForClass(CartItem)]) items: CartItem[];
  @Prop({ default: 0 }) subtotal: number;
  @Prop({ default: 0 }) discount: number;
  @Prop({ default: 0 }) tax: number;
  @Prop({ default: 0 }) shipping: number;
  @Prop({ default: 0 }) total: number;
  @Prop() couponCode: string;
  @Prop({ default: () => new Date(Date.now() + 30 * 24 * 3600 * 1000) }) expiresAt: Date;
}

export const CartSchema = SchemaFactory.createForClass(Cart);
CartSchema.index({ userId: 1 }, { unique: true });
CartSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 }); // TTL index
