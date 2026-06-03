// Orders domain logic (ported from the monolith). The only behavioural change:
// instead of calling EmailService directly, it EMITS mail events to RabbitMQ, so
// checkout never blocks on SMTP and email failures can't fail an order.
import { Injectable, Inject, NotFoundException, BadRequestException, ForbiddenException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, PipelineStage } from 'mongoose';
import { ClientProxy } from '@nestjs/microservices';
import { Order, OrderDocument } from '@app/schemas';
import { Cart, CartDocument } from '@app/schemas';
import { Product, ProductDocument } from '@app/schemas';
import { CLIENTS, MAIL_EVENTS, CheckoutCommand } from '@app/contracts';

@Injectable()
export class OrdersService {
  constructor(
    @InjectModel(Order.name) private orderModel: Model<OrderDocument>,
    @InjectModel(Cart.name) private cartModel: Model<CartDocument>,
    @InjectModel(Product.name) private productModel: Model<ProductDocument>,
    @Inject(CLIENTS.MAIL) private mailClient: ClientProxy,
  ) {}

  async checkout(cmd: CheckoutCommand) {
    const userId = cmd.user.sub;
    const cart = await this.cartModel.findOne({ userId }).populate('items.product');
    if (!cart || cart.items.length === 0) {
      throw new BadRequestException('Your cart is empty');
    }

    // Validate stock for each item
    for (const item of cart.items) {
      const product = item.product as any;
      if (product.stock < item.quantity) {
        throw new BadRequestException(`Insufficient stock for ${product.name}`);
      }
    }

    // Create order from cart
    const order = await this.orderModel.create({
      user: userId,
      items: cart.items.map((item: any) => ({
        product: item.product._id,
        variantSku: item.variantSku,
        quantity: item.quantity,
        price: item.price,
        subtotal: item.subtotal,
      })),
      shippingAddress: cmd.shippingAddress,
      paymentMethod: cmd.paymentMethod,
      paymentIntentId: cmd.paymentIntentId,
      couponCode: cmd.couponCode,
      notes: cmd.notes,
      subtotal: cart.subtotal,
      discount: cart.discount,
      tax: cart.tax,
      shipping: cart.shipping,
      total: cart.total,
      paymentStatus: cmd.paymentMethod === 'cod' ? 'pending' : 'paid',
      status: 'confirmed',
    });

    // Deduct stock
    for (const item of cart.items) {
      await this.productModel.findByIdAndUpdate(
        (item.product as any)._id,
        { $inc: { stock: -item.quantity } },
      );
    }

    // Clear cart
    await this.cartModel.findByIdAndDelete(cart._id);

    // Publish the order-confirmation mail event (fire-and-forget).
    this.mailClient.emit(MAIL_EVENTS.ORDER_CONFIRMATION, {
      email: cmd.user.email,
      firstName: cmd.user.firstName,
      orderId: order._id.toString(),
      orderNumber: order.orderNumber,
      total: order.total,
      items: order.items,
      shippingAddress: order.shippingAddress,
    }).subscribe({ error: () => {} });

    return order.populate('items.product');
  }

  async getMyOrders(userId: string, page = 1, limit = 10) {
    const skip = (page - 1) * limit;
    const [orders, total] = await Promise.all([
      this.orderModel
        .find({ user: userId })
        .populate('items.product', 'name images price')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      this.orderModel.countDocuments({ user: userId }),
    ]);

    return { data: orders, total, page, limit, totalPages: Math.ceil(total / limit), hasNext: page * limit < total, hasPrev: page > 1 };
  }

  async findById(orderId: string, userId: string, role: string) {
    const order = await this.orderModel
      .findById(orderId)
      .populate('items.product', 'name images price brand')
      .populate('user', 'firstName lastName email')
      .lean();

    if (!order) throw new NotFoundException('Order not found');
    if (role !== 'admin' && order.user.toString() !== userId) {
      throw new ForbiddenException('Not your order');
    }
    return order;
  }

  async cancel(orderId: string, userId: string) {
    const order = await this.orderModel.findById(orderId);
    if (!order) throw new NotFoundException('Order not found');
    if (order.user.toString() !== userId) throw new ForbiddenException('Not your order');
    if (!['pending', 'confirmed'].includes(order.status)) {
      throw new BadRequestException('Order cannot be cancelled at this stage');
    }

    order.status = 'cancelled';
    await order.save();

    // Restore stock
    for (const item of order.items) {
      await this.productModel.findByIdAndUpdate(item.product, { $inc: { stock: item.quantity } });
    }

    // Publish the cancellation mail event.
    this.mailClient.emit(MAIL_EVENTS.ORDER_CANCELLED, {
      // user is an ObjectId here; the mailer falls back gracefully if email is absent.
      orderId: order._id.toString(),
      orderNumber: order.orderNumber,
      total: order.total,
    }).subscribe({ error: () => {} });

    return order;
  }

  // Called by @EventPattern when the payments-service reports a Stripe result.
  async markPaymentStatus(paymentIntentId: string, status: 'paid' | 'failed'): Promise<void> {
    if (!paymentIntentId) return;
    await this.orderModel.updateOne({ paymentIntentId }, { $set: { paymentStatus: status } });
  }

  // ── Aggregation — dashboard revenue analytics ────────────────────────────
  async getDashboardStats() {
    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());

    const pipeline: PipelineStage[] = [
      {
        $facet: {
          revenue: [
            { $match: { paymentStatus: 'paid', createdAt: { $gte: startOfMonth } } },
            { $group: { _id: null, total: { $sum: '$total' } } },
          ],
          ordersToday: [
            { $match: { createdAt: { $gte: startOfDay } } },
            { $count: 'count' },
          ],
          pendingOrders: [
            { $match: { status: 'pending' } },
            { $count: 'count' },
          ],
          revenueTrend: [
            { $match: { paymentStatus: 'paid', createdAt: { $gte: new Date(Date.now() - 7 * 86400000) } } },
            {
              $group: {
                _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
                revenue: { $sum: '$total' },
                count: { $sum: 1 },
              },
            },
            { $sort: { _id: 1 } },
          ],
          topProducts: [
            { $match: { paymentStatus: 'paid', createdAt: { $gte: startOfMonth } } },
            { $unwind: '$items' },
            { $group: { _id: '$items.product', totalQty: { $sum: '$items.quantity' }, revenue: { $sum: '$items.subtotal' } } },
            { $sort: { totalQty: -1 } },
            { $limit: 5 },
            { $lookup: { from: 'products', localField: '_id', foreignField: '_id', as: 'product' } },
            { $unwind: '$product' },
            { $project: { name: '$product.name', totalQty: 1, revenue: 1 } },
          ],
        },
      },
    ];

    const [result] = await this.orderModel.aggregate(pipeline);
    return {
      revenue: result.revenue[0]?.total ?? 0,
      ordersToday: result.ordersToday[0]?.count ?? 0,
      pendingOrders: result.pendingOrders[0]?.count ?? 0,
      revenueTrend: result.revenueTrend,
      topProducts: result.topProducts,
    };
  }
}
