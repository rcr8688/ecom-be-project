import {
  Controller, Get, Post, Patch, Delete, Param, Query, Body, UseGuards, Req
} from '@nestjs/common';
import { ProductsService, ProductFilterDto } from './products.service';
import { Roles } from '../../common/decorators/roles.decorator';
import { Role } from '../../common/enums/role.enum';
import { RolesGuard } from '../../common/guards/roles.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { ParseObjectIdPipe } from '../../common/pipes/parse-object-id.pipe';
import { SetMetadata } from '@nestjs/common';
import { IS_PUBLIC_KEY } from '../../common/guards/jwt-auth.guard';

const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

@Controller('products')
export class ProductsController {
  constructor(private readonly productsService: ProductsService) {}

  @Public()
  @Get()
  findAll(@Query() filters: ProductFilterDto) {
    return this.productsService.findAll(filters);
  }

  @Public()
  @Get('featured')
  getFeatured() {
    return this.productsService.findFeatured();
  }

  @Public()
  @Get(':slug')
  findOne(@Param('slug') slug: string) {
    return this.productsService.findBySlug(slug);
  }

  @Public()
  @Get(':id/related')
  getRelated(@Param('id', ParseObjectIdPipe) id: string) {
    return this.productsService.findRelated(id);
  }

  @Post(':id/reviews')
  addReview(
    @Param('id', ParseObjectIdPipe) id: string,
    @CurrentUser('sub') userId: string,
    @Body() body: { rating: number; comment: string }
  ) {
    return this.productsService.addReview(id, userId, body);
  }

  @Post()
  @UseGuards(RolesGuard)
  @Roles(Role.Admin, Role.Vendor)
  create(@Body() body: any) {
    return this.productsService.create(body);
  }

  @Patch(':id')
  @UseGuards(RolesGuard)
  @Roles(Role.Admin, Role.Vendor)
  update(@Param('id', ParseObjectIdPipe) id: string, @Body() body: any) {
    return this.productsService.update(id, body);
  }

  @Delete(':id')
  @UseGuards(RolesGuard)
  @Roles(Role.Admin)
  remove(@Param('id', ParseObjectIdPipe) id: string) {
    return this.productsService.remove(id);
  }
}
