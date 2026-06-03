// Orders collection — owned by the orders-service. (Shared lib so the contract
// is defined once; the gateway no longer touches orders directly.)
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export type OrderDocument = Order & Document;

@Schema({ _id: false })
class ShippingAddress {
  @Prop({ required: true }) fullName: string;
  @Prop({ required: true }) phone: string;
  @Prop({ required: true }) addressLine1: string;
  @Prop() addressLine2: string;
  @Prop({ required: true }) city: string;
  @Prop({ required: true }) state: string;
  @Prop({ required: true }) postalCode: string;
  @Prop({ required: true, default: 'US' }) country: string;
}

@Schema({ _id: false })
class OrderItem {
  @Prop({ type: Types.ObjectId, ref: 'Product', required: true }) product: Types.ObjectId;
  @Prop() variantSku: string;
  @Prop({ required: true, min: 1 }) quantity: number;
  @Prop({ required: true, min: 0 }) price: number;
  @Prop({ required: true, min: 0 }) subtotal: number;
}

@Schema({ _id: false })
class TrackingInfo {
  @Prop() carrier: string;
  @Prop() number: string;
  @Prop() url: string;
}

@Schema({ timestamps: true, toJSON: { virtuals: true, transform: (_d, r) => { delete r.__v; return r; } } })
export class Order {
  @Prop({ required: true, unique: true }) orderNumber: string;
  @Prop({ type: Types.ObjectId, ref: 'User', required: true }) user: Types.ObjectId;
  @Prop([SchemaFactory.createForClass(OrderItem)]) items: OrderItem[];
  @Prop({ type: SchemaFactory.createForClass(ShippingAddress), required: true }) shippingAddress: ShippingAddress;
  @Prop({ enum: ['pending','confirmed','processing','shipped','delivered','cancelled','refunded'], default: 'pending' }) status: string;
  @Prop({ enum: ['pending','paid','failed','refunded'], default: 'pending' }) paymentStatus: string;
  @Prop({ enum: ['card','paypal','bank_transfer','cod'], required: true }) paymentMethod: string;
  @Prop() paymentIntentId: string;
  @Prop({ required: true, min: 0 }) subtotal: number;
  @Prop({ default: 0, min: 0 }) discount: number;
  @Prop({ default: 0, min: 0 }) tax: number;
  @Prop({ default: 0, min: 0 }) shipping: number;
  @Prop({ required: true, min: 0 }) total: number;
  @Prop() couponCode: string;
  @Prop() notes: string;
  @Prop({ type: SchemaFactory.createForClass(TrackingInfo) }) tracking: TrackingInfo;
}

export const OrderSchema = SchemaFactory.createForClass(Order);
OrderSchema.index({ user: 1, createdAt: -1 });
OrderSchema.index({ orderNumber: 1 }, { unique: true });
OrderSchema.index({ status: 1 });
OrderSchema.index({ paymentStatus: 1 });
OrderSchema.index({ createdAt: -1 });

// Auto-generate order number
OrderSchema.pre('save', function (next) {
  if (this.isNew) {
    const timestamp = Date.now().toString(36).toUpperCase();
    const random = Math.random().toString(36).substring(2, 6).toUpperCase();
    this.orderNumber = `ORD-${timestamp}-${random}`;
  }
  next();
});
