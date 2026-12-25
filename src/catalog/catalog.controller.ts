import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';

import { CatalogProductsService } from './catalog-products.service';
import { CatalogServicesService } from './catalog-services.service';
import { CreateCatalogProductDto } from './dto/create-catalog-product.dto';
import { CreateCatalogServiceDto } from './dto/create-catalog-service.dto';
import { FindCatalogQueryDto } from './dto/find-catalog-query.dto';
import { UpdateCatalogProductDto } from './dto/update-catalog-product.dto';
import { UpdateCatalogServiceDto } from './dto/update-catalog-service.dto';

@ApiTags('catalog')
@ApiBearerAuth('access-token')
@Controller('catalog/products')
export class CatalogProductsController {
  constructor(private readonly products: CatalogProductsService) {}

  @Post()
  @ApiOperation({ summary: 'Create a catalog product' })
  create(@Body() dto: CreateCatalogProductDto) {
    return this.products.create(dto);
  }

  @Get()
  @ApiOperation({ summary: 'List or search catalog products' })
  findAll(@Query() query: FindCatalogQueryDto) {
    return this.products.findAll(query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a catalog product' })
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.products.findOne(id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Edit, deactivate or reactivate a product' })
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateCatalogProductDto,
  ) {
    return this.products.update(id, dto);
  }
}

@ApiTags('catalog')
@ApiBearerAuth('access-token')
@Controller('catalog/services')
export class CatalogServicesController {
  constructor(private readonly services: CatalogServicesService) {}

  @Post()
  @ApiOperation({ summary: 'Create a service with its components' })
  create(@Body() dto: CreateCatalogServiceDto) {
    return this.services.create(dto);
  }

  @Get()
  @ApiOperation({ summary: 'List or search catalog services' })
  findAll(@Query() query: FindCatalogQueryDto) {
    return this.services.findAll(query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a service with its components' })
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.services.findOne(id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Edit, deactivate or reactivate a service' })
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateCatalogServiceDto,
  ) {
    return this.services.update(id, dto);
  }
}
