import { CatalogProductsService } from '../catalog/catalog-products.service';
import { CatalogServicesService } from '../catalog/catalog-services.service';
import { CatalogProductDto } from '../catalog/dto/catalog-product.dto';
import {
  CatalogServiceDto,
  UnavailableReason,
} from '../catalog/dto/catalog-service.dto';

export type QuoterUnavailableReason = UnavailableReason | 'PRODUCT_INACTIVE';

export interface CatalogSnapshot {
  products: Map<number, CatalogProductDto>;
  services: Map<number, CatalogServiceDto>;
}

export const readCatalog = async (
  products: CatalogProductsService,
  services: CatalogServicesService,
): Promise<CatalogSnapshot> => {
  const [allProducts, allServices] = await Promise.all([
    products.findAll({}),
    services.findAll({}),
  ]);
  return {
    products: new Map(allProducts.map((product) => [product.id, product])),
    services: new Map(allServices.map((service) => [service.id, service])),
  };
};
