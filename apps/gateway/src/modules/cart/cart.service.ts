import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Cart, CartDocument } from '../../database/schemas/cart.schema';
import { Product, ProductDocument } from '../../database/schemas/product.schema';

const TAX_RATE = 0.08;
const FREE_SHIPPING_THRESHOLD = 100;
const SHIPPING_COST = 9.99;

@Injectable()
export class CartService {
  constructor(
    @InjectModel(Cart.name) private cartModel: Model<CartDocument>,
    @InjectModel(Product.name) private productModel: Model<ProductDocument>,
  ) {}

  async getCart(userId: string): Promise<CartDocument> {
    const cart = await this.cartModel.findOne({ userId }).populate('items.product');
    if (!cart) {
      return this.cartModel.create({ userId, items: [] });
    }
    return cart;
  }

  async addItem(userId: string, productId: string, quantity: number, variantSku?: string): Promise<CartDocument> {
    const product = await this.productModel.findById(productId);
    if (!product) throw new NotFoundException('Product not found');
    if (product.stock < quantity) throw new BadRequestException('Insufficient stock');

    let cart = await this.cartModel.findOne({ userId });
    if (!cart) cart = new this.cartModel({ userId, items: [] });

    const existingIndex = cart.items.findIndex(
      (i: any) => i.product.toString() === productId && (!variantSku || i.variantSku === variantSku)
    );

    if (existingIndex > -1) {
      cart.items[existingIndex].quantity += quantity;
      cart.items[existingIndex].subtotal = product.price * cart.items[existingIndex].quantity;
    } else {
      (cart.items as any[]).push({
        product: new Types.ObjectId(productId),
        variantSku,
        quantity,
        price: product.price,
        subtotal: product.price * quantity,
      });
    }

    this.recalculateTotals(cart);
    await cart.save();
    return cart.populate('items.product');
  }

  async updateItem(userId: string, itemId: string, quantity: number): Promise<CartDocument> {
    const cart = await this.cartModel.findOne({ userId });
    if (!cart) throw new NotFoundException('Cart not found');

    const item = cart.items.find((i: any) => i._id?.toString() === itemId) as any;
    if (!item) throw new NotFoundException('Item not found in cart');

    item.quantity = quantity;
    item.subtotal = item.price * quantity;
    this.recalculateTotals(cart);
    await cart.save();
    return cart.populate('items.product');
  }

  async removeItem(userId: string, itemId: string): Promise<CartDocument> {
    const cart = await this.cartModel.findOne({ userId });
    if (!cart) throw new NotFoundException('Cart not found');

    cart.items = cart.items.filter((i: any) => i._id?.toString() !== itemId) as any;
    this.recalculateTotals(cart);
    await cart.save();
    return cart.populate('items.product');
  }

  async applyCoupon(userId: string, code: string): Promise<CartDocument> {
    // Simple mock coupon system — extend with a Coupons collection
    const discounts: Record<string, number> = { SAVE10: 10, SAVE20: 20, WELCOME15: 15 };
    const pct = discounts[code.toUpperCase()];
    if (!pct) throw new BadRequestException('Invalid coupon code');

    const cart = await this.cartModel.findOne({ userId });
    if (!cart) throw new NotFoundException('Cart not found');

    cart.couponCode = code.toUpperCase();
    cart.discount = Math.round(cart.subtotal * (pct / 100) * 100) / 100;
    this.recalculateTotals(cart);
    await cart.save();
    return cart.populate('items.product');
  }

  async clearCart(userId: string): Promise<void> {
    await this.cartModel.findOneAndDelete({ userId });
  }

  private recalculateTotals(cart: CartDocument): void {
    const subtotal = (cart.items as any[]).reduce((sum: number, item: any) => sum + item.subtotal, 0);
    const shipping = subtotal >= FREE_SHIPPING_THRESHOLD ? 0 : SHIPPING_COST;
    const tax = Math.round(subtotal * TAX_RATE * 100) / 100;
    const total = Math.round((subtotal - cart.discount + tax + shipping) * 100) / 100;

    cart.subtotal = subtotal;
    cart.tax = tax;
    cart.shipping = shipping;
    cart.total = total;
  }
}
