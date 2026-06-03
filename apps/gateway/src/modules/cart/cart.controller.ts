import { Controller, Get, Post, Patch, Delete, Param, Body } from '@nestjs/common';
import { CartService } from './cart.service';
import { CurrentUser } from '../../common/decorators/current-user.decorator';

@Controller('cart')
export class CartController {
  constructor(private readonly cartService: CartService) {}

  @Get() getCart(@CurrentUser('sub') userId: string) {
    return this.cartService.getCart(userId);
  }

  @Post('items')
  addItem(
    @CurrentUser('sub') userId: string,
    @Body() body: { productId: string; quantity: number; variantSku?: string }
  ) {
    return this.cartService.addItem(userId, body.productId, body.quantity, body.variantSku);
  }

  @Patch('items/:itemId')
  updateItem(
    @CurrentUser('sub') userId: string,
    @Param('itemId') itemId: string,
    @Body('quantity') quantity: number
  ) {
    return this.cartService.updateItem(userId, itemId, quantity);
  }

  @Delete('items/:itemId')
  removeItem(
    @CurrentUser('sub') userId: string,
    @Param('itemId') itemId: string,
  ) {
    return this.cartService.removeItem(userId, itemId);
  }

  @Post('coupon')
  applyCoupon(
    @CurrentUser('sub') userId: string,
    @Body('code') code: string
  ) {
    return this.cartService.applyCoupon(userId, code);
  }

  @Delete()
  clearCart(@CurrentUser('sub') userId: string) {
    return this.cartService.clearCart(userId);
  }
}
