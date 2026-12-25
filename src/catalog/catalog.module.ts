import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { CatalogProductsService } from './catalog-products.service';
import { CatalogServicesService } from './catalog-services.service';
import {
  CatalogProductsController,
  CatalogServicesController,
} from './catalog.controller';
import { CatalogProduct } from './entities/catalog-product.entity';
import { CatalogService } from './entities/catalog-service.entity';
import { ServiceComponent } from './entities/service-component.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      CatalogProduct,
      CatalogService,
      ServiceComponent,
    ]),
  ],
  controllers: [CatalogProductsController, CatalogServicesController],
  providers: [CatalogProductsService, CatalogServicesService],
  exports: [CatalogProductsService, CatalogServicesService],
})
export class CatalogModule {}
