import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { plainToInstance } from 'class-transformer';
import { In, Repository } from 'typeorm';

import { EXCEPTION_RESPONSE } from '../config/errors/exception-response.config';
import {
  CatalogServiceDto,
  UnavailableReason,
} from './dto/catalog-service.dto';
import { CreateCatalogServiceDto } from './dto/create-catalog-service.dto';
import { FindCatalogQueryDto } from './dto/find-catalog-query.dto';
import { ServiceComponentInputDto } from './dto/service-component-input.dto';
import { UpdateCatalogServiceDto } from './dto/update-catalog-service.dto';
import { CatalogProduct } from './entities/catalog-product.entity';
import { CatalogService } from './entities/catalog-service.entity';
import { ServiceComponent } from './entities/service-component.entity';

type ComponentValues = Pick<
  ServiceComponent,
  'productId' | 'quantity' | 'text'
>;

const toDto = (service: CatalogService): CatalogServiceDto => {
  const components = [...(service.components ?? [])].sort(
    (a, b) => a.id - b.id,
  );
  const unavailableReasons: UnavailableReason[] = [];
  if (!service.active) {
    unavailableReasons.push('SERVICE_INACTIVE');
  }
  if (components.some((component) => component.product?.active === false)) {
    unavailableReasons.push('INACTIVE_PRODUCT');
  }

  return plainToInstance(
    CatalogServiceDto,
    {
      ...service,
      components,
      unavailableReasons,
      availableForSale: unavailableReasons.length === 0,
    },
    { excludeExtraneousValues: true },
  );
};

@Injectable()
export class CatalogServicesService {
  constructor(
    @InjectRepository(CatalogService)
    private readonly servicesRepository: Repository<CatalogService>,
    @InjectRepository(CatalogProduct)
    private readonly productsRepository: Repository<CatalogProduct>,
  ) {}

  async create(dto: CreateCatalogServiceDto): Promise<CatalogServiceDto> {
    const { components: inputs = [], ...values } = dto;
    const components = await this.validateComponents(inputs);

    const id = await this.servicesRepository.manager.transaction(
      async (manager) => {
        const service = await manager.save(
          manager.create(CatalogService, values),
        );
        await manager.insert(
          ServiceComponent,
          components.map((component) => ({
            ...component,
            serviceId: service.id,
          })),
        );
        return service.id;
      },
    );
    return this.findOne(id);
  }

  async findAll(query: FindCatalogQueryDto): Promise<CatalogServiceDto[]> {
    const builder = this.servicesRepository
      .createQueryBuilder('service')
      .leftJoinAndSelect('service.components', 'component')
      .leftJoinAndSelect('component.product', 'product')
      .orderBy('service.name', 'ASC')
      .addOrderBy('service.id', 'ASC');

    if (query.q) {
      builder.andWhere(
        '(service.name ILIKE :q OR service.description ILIKE :q)',
        { q: `%${query.q}%` },
      );
    }

    const services = (await builder.getMany()).map(toDto);
    return query.availableForSale === undefined
      ? services
      : services.filter(
          (service) => service.availableForSale === query.availableForSale,
        );
  }

  async findOne(id: number): Promise<CatalogServiceDto> {
    const service = await this.servicesRepository.findOne({
      where: { id },
      relations: { components: { product: true } },
    });
    if (!service) {
      throw new NotFoundException(EXCEPTION_RESPONSE.CATALOG_SERVICE_NOT_FOUND);
    }
    return toDto(service);
  }

  async update(
    id: number,
    dto: UpdateCatalogServiceDto,
  ): Promise<CatalogServiceDto> {
    await this.findOne(id);
    const { components: inputs, ...values } = dto;
    const components = inputs && (await this.validateComponents(inputs));

    await this.servicesRepository.manager.transaction(async (manager) => {
      if (Object.keys(values).length > 0) {
        await manager.update(CatalogService, id, values);
      }
      if (components) {
        await manager.delete(ServiceComponent, { serviceId: id });
        await manager.insert(
          ServiceComponent,
          components.map((component) => ({ ...component, serviceId: id })),
        );
      }
    });
    return this.findOne(id);
  }

  async validateComponents(
    inputs: ServiceComponentInputDto[],
  ): Promise<ComponentValues[]> {
    const components = inputs.map((input) => this.toComponentValues(input));

    const productIds = [
      ...new Set(components.flatMap((component) => component.productId ?? [])),
    ];
    if (productIds.length > 0) {
      const found = await this.productsRepository.countBy({
        id: In(productIds),
      });
      if (found !== productIds.length) {
        throw new BadRequestException(
          EXCEPTION_RESPONSE.CATALOG_PRODUCT_NOT_FOUND,
        );
      }
    }
    return components;
  }

  private toComponentValues(input: ServiceComponentInputDto): ComponentValues {
    const productId = input.productId ?? null;
    const quantity = input.quantity ?? null;
    const text = input.text?.trim() || null;

    const isProduct =
      productId !== null &&
      text === null &&
      Number.isInteger(quantity) &&
      Number(quantity) > 0;
    const isText = productId === null && quantity === null && text !== null;

    if (!isProduct && !isText) {
      throw new BadRequestException(
        EXCEPTION_RESPONSE.CATALOG_COMPONENT_INVALID,
      );
    }
    return { productId, quantity, text };
  }
}
