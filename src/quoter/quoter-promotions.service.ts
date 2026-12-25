import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import { CatalogProductsService } from '../catalog/catalog-products.service';
import { CatalogServicesService } from '../catalog/catalog-services.service';
import { EXCEPTION_RESPONSE } from '../config/errors/exception-response.config';
import {
  CatalogSnapshot,
  QuoterUnavailableReason,
  readCatalog,
} from './catalog-snapshot';
import {
  CreateQuoterPromotionDto,
  UpdateQuoterPromotionDto,
} from './dto/quoter-promotion.dto';
import { QuoterPromotion } from './entities/quoter-promotion.entity';

type Benefit = Pick<
  QuoterPromotion,
  'type' | 'value' | 'giftProductId' | 'giftServiceId'
>;

const toDto = (promotion: QuoterPromotion, catalog: CatalogSnapshot) => {
  const { id, name, type, value, giftProductId, giftServiceId, active } =
    promotion;
  const giftProduct = giftProductId
    ? (catalog.products.get(giftProductId) ?? null)
    : null;
  const giftService = giftServiceId
    ? (catalog.services.get(giftServiceId) ?? null)
    : null;
  const unavailableReasons: QuoterUnavailableReason[] = [
    ...(giftService?.unavailableReasons ?? []),
    ...(giftProduct?.active === false ? (['PRODUCT_INACTIVE'] as const) : []),
  ];

  return {
    id,
    name,
    type,
    value,
    giftProductId,
    giftServiceId,
    active,
    giftProduct,
    giftService,
    unavailableReasons,
  };
};

@Injectable()
export class QuoterPromotionsService {
  constructor(
    @InjectRepository(QuoterPromotion)
    private readonly promotionsRepository: Repository<QuoterPromotion>,
    private readonly products: CatalogProductsService,
    private readonly services: CatalogServicesService,
  ) {}

  async create(dto: CreateQuoterPromotionDto) {
    const benefit = await this.validateBenefit(dto);
    const { id } = await this.promotionsRepository.save(
      this.promotionsRepository.create({ name: dto.name, ...benefit }),
    );
    return this.findOne(id);
  }

  async findAll() {
    const [promotions, catalog] = await Promise.all([
      this.promotionsRepository.find({ order: { name: 'ASC', id: 'ASC' } }),
      readCatalog(this.products, this.services),
    ]);
    return promotions.map((promotion) => toDto(promotion, catalog));
  }

  async findOne(id: number) {
    const promotion = await this.findEntity(id);
    return toDto(promotion, await readCatalog(this.products, this.services));
  }

  async update(id: number, dto: UpdateQuoterPromotionDto) {
    const current = await this.findEntity(id);
    const { name, active, type, value, giftProductId, giftServiceId } = dto;
    const sent = Object.fromEntries(
      Object.entries({ value, giftProductId, giftServiceId }).filter(
        ([, field]) => field !== undefined,
      ),
    );
    // A new type replaces the benefit; without it, the sent fields edit it.
    const benefit =
      type !== undefined
        ? { ...sent, type }
        : Object.keys(sent).length > 0 && { ...current, ...sent };
    const values = {
      ...(name !== undefined && { name }),
      ...(active !== undefined && { active }),
      ...(benefit && (await this.validateBenefit(benefit))),
    };
    if (Object.keys(values).length > 0) {
      await this.promotionsRepository.update(id, values);
    }
    return this.findOne(id);
  }

  private async findEntity(id: number) {
    const promotion = await this.promotionsRepository.findOne({
      where: { id },
    });
    if (!promotion) {
      throw new NotFoundException(
        EXCEPTION_RESPONSE.QUOTER_PROMOTION_NOT_FOUND,
      );
    }
    return promotion;
  }

  private async validateBenefit(
    input: Pick<CreateQuoterPromotionDto, keyof Benefit>,
  ): Promise<Benefit> {
    const benefit: Benefit = {
      type: input.type,
      value: input.value ?? null,
      giftProductId: input.giftProductId ?? null,
      giftServiceId: input.giftServiceId ?? null,
    };
    const { type, value, giftProductId, giftServiceId } = benefit;
    const gifts = [giftProductId, giftServiceId].filter((id) => id !== null);
    const valid =
      type === 'gift'
        ? value === null && gifts.length === 1
        : value !== null &&
          value > 0 &&
          (type === 'amount' || value <= 100) &&
          gifts.length === 0;
    if (!valid) {
      throw new BadRequestException(
        EXCEPTION_RESPONSE.QUOTER_PROMOTION_INVALID,
      );
    }

    if (giftProductId !== null) {
      await this.products.findOne(giftProductId);
    }
    if (giftServiceId !== null) {
      await this.services.findOne(giftServiceId);
    }
    return benefit;
  }
}
