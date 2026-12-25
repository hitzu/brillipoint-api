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
  CreateQuoteTemplateDto,
  QuoteTemplateItemDto,
  UpdateQuoteTemplateDto,
} from './dto/quote-template.dto';
import { QuoteTemplateItem } from './entities/quote-template-item.entity';
import { QuoteTemplate } from './entities/quote-template.entity';
import { QuoterPromotion } from './entities/quoter-promotion.entity';

const byId = <T extends { id: number }>(rows: T[] = []) =>
  [...rows].sort((a, b) => a.id - b.id);

const toItem = (item: QuoteTemplateItem, catalog: CatalogSnapshot) => {
  const product = item.productId
    ? (catalog.products.get(item.productId) ?? null)
    : null;
  const service = item.serviceId
    ? (catalog.services.get(item.serviceId) ?? null)
    : null;
  const components = item.customComponents
    ? byId(item.components).map(({ productId, quantity, text }) => ({
        productId,
        quantity,
        text,
        product: productId ? (catalog.products.get(productId) ?? null) : null,
      }))
    : null;

  const reasons = new Set<QuoterUnavailableReason>(service?.unavailableReasons);
  if (product?.active === false) {
    reasons.add('PRODUCT_INACTIVE');
  }
  if (components?.some((component) => component.product?.active === false)) {
    reasons.add('INACTIVE_PRODUCT');
  }

  return {
    productId: item.productId,
    serviceId: item.serviceId,
    quantity: item.quantity,
    components,
    product,
    service,
    unavailableReasons: [...reasons],
  };
};

// A promotion may stop being a gift after a template stored its units.
const giftUnits = ({ expoPromotion, expoGiftUnits }: QuoteTemplate) =>
  expoPromotion?.type === 'gift' ? (expoGiftUnits ?? null) : null;

const toDto = (template: QuoteTemplate, catalog: CatalogSnapshot) => ({
  id: template.id,
  name: template.name,
  active: template.active,
  expoPromotionId: template.expoPromotionId ?? null,
  expoGiftUnits: giftUnits(template),
  items: byId(template.items).map((item) => toItem(item, catalog)),
});

@Injectable()
export class QuoteTemplatesService {
  constructor(
    @InjectRepository(QuoteTemplate)
    private readonly templatesRepository: Repository<QuoteTemplate>,
    private readonly products: CatalogProductsService,
    private readonly services: CatalogServicesService,
    @InjectRepository(QuoterPromotion)
    private readonly promotionsRepository: Repository<QuoterPromotion>,
  ) {}

  async create(dto: CreateQuoteTemplateDto) {
    const items = await this.validateItems(dto.items);
    const expoPromotionId = dto.expoPromotionId ?? null;
    const expoGiftUnits = dto.expoGiftUnits ?? null;
    await this.validateExpoPromotion(expoPromotionId, expoGiftUnits);
    const { id } = await this.templatesRepository.save(
      this.templatesRepository.create({
        name: dto.name,
        items,
        expoPromotionId,
        expoGiftUnits,
      }),
    );
    return this.findOne(id);
  }

  async findAll() {
    const [templates, catalog] = await Promise.all([
      this.templatesRepository.find({
        relations: { items: { components: true }, expoPromotion: true },
        order: { name: 'ASC', id: 'ASC' },
      }),
      readCatalog(this.products, this.services),
    ]);
    return templates.map((template) => toDto(template, catalog));
  }

  async findOne(id: number) {
    const template = await this.findEntity(id);
    return toDto(template, await readCatalog(this.products, this.services));
  }

  async update(id: number, dto: UpdateQuoteTemplateDto) {
    const current = await this.findEntity(id);
    const { items: inputs, expoPromotionId, expoGiftUnits, ...values } = dto;
    if (expoPromotionId !== undefined || expoGiftUnits !== undefined) {
      const promotionId =
        expoPromotionId === undefined
          ? (current.expoPromotionId ?? null)
          : expoPromotionId;
      // Units belong to one promotion: choosing another one discards them.
      const keptUnits =
        promotionId === current.expoPromotionId ? giftUnits(current) : null;
      const units = expoGiftUnits === undefined ? keptUnits : expoGiftUnits;
      await this.validateExpoPromotion(promotionId, units);
      Object.assign(values, {
        expoPromotionId: promotionId,
        expoGiftUnits: units,
      });
    }
    const items = inputs && (await this.validateItems(inputs));

    await this.templatesRepository.manager.transaction(async (manager) => {
      if (Object.keys(values).length > 0) {
        await manager.update(QuoteTemplate, id, values);
      }
      if (items) {
        await manager.delete(QuoteTemplateItem, { templateId: id });
        // One by one so ids follow the order the seller chose.
        for (const item of items) {
          await manager.save(
            manager.create(QuoteTemplateItem, { ...item, templateId: id }),
          );
        }
      }
    });
    return this.findOne(id);
  }

  /** Items and their contents go with it; the database cascades them. */
  async remove(id: number) {
    await this.findEntity(id);
    await this.templatesRepository.delete(id);
  }

  private async findEntity(id: number) {
    const template = await this.templatesRepository.findOne({
      where: { id },
      relations: { items: { components: true }, expoPromotion: true },
    });
    if (!template) {
      throw new NotFoundException(EXCEPTION_RESPONSE.QUOTE_TEMPLATE_NOT_FOUND);
    }
    return template;
  }

  private async validateExpoPromotion(
    promotionId: number | null,
    giftUnits: number | null,
  ) {
    const promotion =
      promotionId === null
        ? null
        : await this.promotionsRepository.findOneBy({ id: promotionId });
    if (promotionId !== null && !promotion) {
      throw new BadRequestException(
        EXCEPTION_RESPONSE.QUOTER_PROMOTION_NOT_FOUND,
      );
    }
    if ((promotion?.type === 'gift') !== (giftUnits !== null)) {
      throw new BadRequestException(
        EXCEPTION_RESPONSE.QUOTE_TEMPLATE_PROMOTION_INVALID,
      );
    }
  }

  private async validateItems(inputs: QuoteTemplateItemDto[]) {
    const catalog = await readCatalog(this.products, this.services);

    return Promise.all(
      inputs.map(async (input) => {
        const productId = input.productId ?? null;
        const serviceId = input.serviceId ?? null;
        const customComponents = !!input.components;

        if (
          (productId === null) === (serviceId === null) ||
          (productId !== null && customComponents)
        ) {
          throw new BadRequestException(
            EXCEPTION_RESPONSE.QUOTE_TEMPLATE_ITEM_INVALID,
          );
        }
        if (productId !== null && !catalog.products.has(productId)) {
          throw new BadRequestException(
            EXCEPTION_RESPONSE.CATALOG_PRODUCT_NOT_FOUND,
          );
        }
        if (serviceId !== null && !catalog.services.has(serviceId)) {
          throw new BadRequestException(
            EXCEPTION_RESPONSE.CATALOG_SERVICE_NOT_FOUND,
          );
        }

        return {
          productId,
          serviceId,
          quantity: input.quantity,
          customComponents,
          components: await this.services.validateComponents(
            input.components ?? [],
          ),
        };
      }),
    );
  }
}
