// TOPIC: Mongoose Aggregations — complex multi-stage pipelines for product queries
import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, PipelineStage, Types } from 'mongoose';
import { Product, ProductDocument } from '../../database/schemas/product.schema';
import { Review, ReviewDocument } from '../../database/schemas/review.schema';

export interface ProductFilterDto {
  search?: string;
  category?: string;
  minPrice?: number;
  maxPrice?: number;
  rating?: number;
  inStock?: boolean;
  sort?: 'price_asc' | 'price_desc' | 'newest' | 'popular' | 'rating';
  page?: number;
  limit?: number;
}

@Injectable()
export class ProductsService {
  constructor(
    @InjectModel(Product.name) private productModel: Model<ProductDocument>,
    @InjectModel(Review.name) private reviewModel: Model<ReviewDocument>,
  ) {}

  // ── TOPIC: Aggregation — paginated, filtered, sorted product list ─────────
  async findAll(filters: ProductFilterDto) {
    const {
      search, category, minPrice, maxPrice, rating,
      inStock, sort = 'newest', page = 1, limit = 20,
    } = filters;

    const matchStage: Record<string, unknown> = { status: 'active' };

    if (search) matchStage['$text'] = { $search: search };
    if (category) matchStage['category'] = new Types.ObjectId(category);
    if (minPrice !== undefined || maxPrice !== undefined) {
      matchStage['price'] = {
        ...(minPrice !== undefined && { $gte: Number(minPrice) }),
        ...(maxPrice !== undefined && { $lte: Number(maxPrice) }),
      };
    }
    if (rating) matchStage['rating'] = { $gte: Number(rating) };
    if (inStock === true || (inStock as any) === 'true') matchStage['stock'] = { $gt: 0 };

    const sortMap: Record<string, Record<string, 1 | -1>> = {
      price_asc:  { price: 1 },
      price_desc: { price: -1 },
      newest:     { createdAt: -1 },
      popular:    { reviewCount: -1 },
      rating:     { rating: -1 },
    };

    const pipeline: PipelineStage[] = [
      { $match: matchStage },

      // Join with Category collection
      {
        $lookup: {
          from: 'categories',
          localField: 'category',
          foreignField: '_id',
          as: 'category',
        },
      },
      { $unwind: '$category' },

      // Compute effective price (apply discount)
      {
        $addFields: {
          effectivePrice: {
            $cond: {
              if: { $and: [{ $gt: ['$discount', 0] }, { $gt: ['$comparePrice', 0] }] },
              then: { $multiply: ['$price', { $subtract: [1, { $divide: ['$discount', 100] }] }] },
              else: '$price',
            },
          },
        },
      },

      { $sort: sortMap[sort] },

      // Facet: parallel branches for data + count
      {
        $facet: {
          data: [{ $skip: (page - 1) * limit }, { $limit: limit }],
          total: [{ $count: 'count' }],
        },
      },
    ];

    const [result] = await this.productModel.aggregate(pipeline);
    const total = result.total[0]?.count ?? 0;

    return {
      data: result.data,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
      hasNext: page * limit < total,
      hasPrev: page > 1,
    };
  }

  async findBySlug(slug: string) {
    // TOPIC: Aggregation — join reviews, compute average rating in DB
    const pipeline: PipelineStage[] = [
      { $match: { slug } },
      {
        $lookup: {
          from: 'categories',
          localField: 'category',
          foreignField: '_id',
          as: 'category',
        },
      },
      { $unwind: '$category' },
      {
        $lookup: {
          from: 'reviews',
          localField: '_id',
          foreignField: 'product',
          pipeline: [
            { $sort: { createdAt: -1 } },
            { $limit: 10 },
          ],
          as: 'reviews',
        },
      },
      {
        $addFields: {
          rating: {
            $cond: {
              if: { $gt: [{ $size: '$reviews' }, 0] },
              then: { $round: [{ $avg: '$reviews.rating' }, 1] },
              else: 0,
            },
          },
          reviewCount: { $size: '$reviews' },
        },
      },
    ];

    const [product] = await this.productModel.aggregate(pipeline);
    if (!product) throw new NotFoundException('Product not found');
    return product;
  }

  async findFeatured() {
    return this.productModel
      .find({ isFeatured: true, status: 'active' })
      .populate('category', 'name slug')
      .sort({ createdAt: -1 })
      .limit(12)
      .lean();
  }

  async findRelated(productId: string) {
    const product = await this.productModel.findById(productId).lean();
    if (!product) throw new NotFoundException('Product not found');

    return this.productModel.find({
      _id: { $ne: product._id },
      category: product.category,
      status: 'active',
    }).limit(8).lean();
  }

  async addReview(productId: string, userId: string, data: { rating: number; comment: string }) {
    // Check if user purchased this product (verified purchase)
    const review = await this.reviewModel.findOneAndUpdate(
      { product: productId, user: userId },
      { ...data, isVerifiedPurchase: false },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    // TOPIC: Aggregation — recalculate product rating after new review
    const [stats] = await this.reviewModel.aggregate([
      { $match: { product: new Types.ObjectId(productId) } },
      { $group: { _id: null, avgRating: { $avg: '$rating' }, count: { $sum: 1 } } },
    ]);

    await this.productModel.findByIdAndUpdate(productId, {
      rating: Math.round((stats?.avgRating ?? 0) * 10) / 10,
      reviewCount: stats?.count ?? 0,
    });

    return review;
  }

  // ── TOPIC: Aggregation — analytics: sales by category ────────────────────
  async getSalesByCategory(startDate: Date, endDate: Date) {
    return this.productModel.aggregate([
      {
        $lookup: {
          from: 'orders',
          let: { productId: '$_id' },
          pipeline: [
            { $match: { $expr: { $in: ['$$productId', '$items.product'] } } },
            { $match: { createdAt: { $gte: startDate, $lte: endDate }, paymentStatus: 'paid' } },
          ],
          as: 'orders',
        },
      },
      {
        $group: {
          _id: '$category',
          totalSales: { $sum: { $size: '$orders' } },
          totalRevenue: { $sum: { $multiply: ['$price', { $size: '$orders' }] } },
          productCount: { $sum: 1 },
        },
      },
      {
        $lookup: { from: 'categories', localField: '_id', foreignField: '_id', as: 'category' },
      },
      { $unwind: '$category' },
      { $sort: { totalRevenue: -1 } },
    ]);
  }

  // ── Admin CRUD ────────────────────────────────────────────────────────────
  async create(data: Partial<Product>): Promise<ProductDocument> {
    return this.productModel.create(data);
  }

  async update(id: string, data: Partial<Product>): Promise<ProductDocument> {
    const product = await this.productModel.findByIdAndUpdate(id, data, { new: true });
    if (!product) throw new NotFoundException('Product not found');
    return product;
  }

  async remove(id: string): Promise<void> {
    const result = await this.productModel.findByIdAndDelete(id);
    if (!result) throw new NotFoundException('Product not found');
  }
}
