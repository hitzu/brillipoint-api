import { Expose, Type } from 'class-transformer';

import { CatalogProductDto } from './catalog-product.dto';

export type UnavailableReason = 'SERVICE_INACTIVE' | 'INACTIVE_PRODUCT';

export class ServiceComponentDto {
  @Expose()
  id!: number;

  @Expose()
  productId!: number | null;

  @Expose()
  quantity!: number | null;

  @Expose()
  text!: string | null;

  @Expose()
  @Type(() => CatalogProductDto)
  product!: CatalogProductDto | null;
}

export class CatalogServiceDto {
  @Expose()
  id!: number;

  @Expose()
  name!: string;

  @Expose()
  description!: string;

  @Expose()
  suggestedPrice!: number | null;

  @Expose()
  active!: boolean;

  @Expose()
  @Type(() => ServiceComponentDto)
  components!: ServiceComponentDto[];

  @Expose()
  availableForSale!: boolean;

  @Expose()
  unavailableReasons!: UnavailableReason[];
}
