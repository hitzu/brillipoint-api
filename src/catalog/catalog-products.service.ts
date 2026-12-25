import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { plainToInstance } from 'class-transformer';
import { Repository } from 'typeorm';

import { EXCEPTION_RESPONSE } from '../config/errors/exception-response.config';
import { CatalogProductDto } from './dto/catalog-product.dto';
import { CreateCatalogProductDto } from './dto/create-catalog-product.dto';
import { FindCatalogQueryDto } from './dto/find-catalog-query.dto';
import { UpdateCatalogProductDto } from './dto/update-catalog-product.dto';
import { CatalogProduct } from './entities/catalog-product.entity';

const toDto = (product: CatalogProduct): CatalogProductDto =>
  plainToInstance(CatalogProductDto, product, {
    excludeExtraneousValues: true,
  });

@Injectable()
export class CatalogProductsService {
  constructor(
    @InjectRepository(CatalogProduct)
    private readonly productsRepository: Repository<CatalogProduct>,
  ) {}

  async create(dto: CreateCatalogProductDto): Promise<CatalogProductDto> {
    const product = await this.productsRepository.save(
      this.productsRepository.create(dto),
    );
    return this.findOne(product.id);
  }

  async findAll(query: FindCatalogQueryDto): Promise<CatalogProductDto[]> {
    const builder = this.productsRepository
      .createQueryBuilder('product')
      .orderBy('product.name', 'ASC')
      .addOrderBy('product.id', 'ASC');

    if (query.q) {
      builder.andWhere(
        '(product.name ILIKE :q OR product.description ILIKE :q)',
        { q: `%${query.q}%` },
      );
    }
    if (query.availableForSale !== undefined) {
      builder.andWhere('product.active = :active', {
        active: query.availableForSale,
      });
    }

    return (await builder.getMany()).map(toDto);
  }

  async findOne(id: number): Promise<CatalogProductDto> {
    const product = await this.productsRepository.findOne({ where: { id } });
    if (!product) {
      throw new NotFoundException(EXCEPTION_RESPONSE.CATALOG_PRODUCT_NOT_FOUND);
    }
    return toDto(product);
  }

  async update(
    id: number,
    dto: UpdateCatalogProductDto,
  ): Promise<CatalogProductDto> {
    await this.findOne(id);
    if (Object.keys(dto).length > 0) {
      await this.productsRepository.update(id, dto);
    }
    return this.findOne(id);
  }
}
