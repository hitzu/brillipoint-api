import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { plainToInstance } from 'class-transformer';
import { EntityManager, In, Repository } from 'typeorm';

import { Brand } from '../brands/entities/brand.entity';
import { CatalogProduct } from '../catalog/entities/catalog-product.entity';
import { CatalogService } from '../catalog/entities/catalog-service.entity';
import { EXCEPTION_RESPONSE } from '../config/errors/exception-response.config';
import { CreateOperationalRuleDto } from './dto/create-operational-rule.dto';
import { OperationalRuleDto } from './dto/operational-rule.dto';
import { UpdateOperationalRuleDto } from './dto/update-operational-rule.dto';
import {
  OperationalRule,
  RuleModality,
} from './entities/operational-rule.entity';
import { RuleBrand } from './entities/rule-brand.entity';
import { RuleCategory } from './entities/rule-category.entity';
import { RuleProduct } from './entities/rule-product.entity';
import { RuleService } from './entities/rule-service.entity';

type Assignments = {
  brandIds: number[];
  serviceIds: number[];
  productIds: number[];
};

const unique = (ids: number[]) => [...new Set(ids)];
const sorted = (ids: number[]) => ids.sort((a, b) => a - b);
const optionalText = (value: string | null | undefined) =>
  value?.trim() || null;

const toAssignments = (rule: OperationalRule): Assignments => ({
  brandIds: sorted((rule.brands ?? []).map((item) => item.brandId)),
  serviceIds: sorted((rule.services ?? []).map((item) => item.serviceId)),
  productIds: sorted((rule.products ?? []).map((item) => item.productId)),
});

const toDto = (rule: OperationalRule): OperationalRuleDto =>
  plainToInstance(
    OperationalRuleDto,
    { ...rule, ...toAssignments(rule) },
    { excludeExtraneousValues: true },
  );

const assertModality = (modality: RuleModality, assignments: Assignments) => {
  const assigned = Object.values(assignments).some((ids) => ids.length > 0);
  if (assigned !== (modality === 'specific')) {
    throw new BadRequestException(EXCEPTION_RESPONSE.RULE_ASSIGNMENT_INVALID);
  }
};

const RELATIONS = {
  category: true,
  brands: true,
  services: true,
  products: true,
} as const;

@Injectable()
export class OperationalRulesService {
  constructor(
    @InjectRepository(OperationalRule)
    private readonly rulesRepository: Repository<OperationalRule>,
    @InjectRepository(RuleService)
    private readonly ruleServicesRepository: Repository<RuleService>,
  ) {}

  async create(dto: CreateOperationalRuleDto): Promise<OperationalRuleDto> {
    const { brandIds = [], serviceIds = [], productIds = [], ...values } = dto;
    const assignments = {
      brandIds: unique(brandIds),
      serviceIds: unique(serviceIds),
      productIds: unique(productIds),
    };
    assertModality(values.modality, assignments);

    const id = await this.rulesRepository.manager.transaction(
      async (manager) => {
        await this.assertReferences(manager, values.categoryId, assignments);
        const rule = await manager.save(
          manager.create(OperationalRule, {
            ...values,
            example: optionalText(values.example),
            summary: optionalText(values.summary),
          }),
        );
        await this.replaceAssignments(manager, rule.id, assignments);
        return rule.id;
      },
    );
    return this.findOne(id);
  }

  async findAll(): Promise<OperationalRuleDto[]> {
    const rules = await this.rulesRepository.find({
      relations: RELATIONS,
      order: { title: 'ASC', id: 'ASC' },
    });
    return rules.map(toDto);
  }

  async findOne(id: number): Promise<OperationalRuleDto> {
    return toDto(await this.load(id));
  }

  async update(
    id: number,
    dto: UpdateOperationalRuleDto,
  ): Promise<OperationalRuleDto> {
    const rule = await this.load(id);
    const { brandIds, serviceIds, productIds, ...values } = dto;
    const modality = values.modality ?? rule.modality;
    const current =
      modality === 'global'
        ? { brandIds: [], serviceIds: [], productIds: [] }
        : toAssignments(rule);
    const assignments = {
      brandIds: unique(brandIds ?? current.brandIds),
      serviceIds: unique(serviceIds ?? current.serviceIds),
      productIds: unique(productIds ?? current.productIds),
    };
    assertModality(modality, assignments);

    if (values.example !== undefined) {
      values.example = optionalText(values.example);
    }
    if (values.summary !== undefined) {
      values.summary = optionalText(values.summary);
    }

    await this.rulesRepository.manager.transaction(async (manager) => {
      await this.assertReferences(manager, values.categoryId, assignments);
      if (Object.keys(values).length > 0) {
        await manager.update(OperationalRule, id, values);
      }
      await this.replaceAssignments(manager, id, assignments);
    });
    return this.findOne(id);
  }

  async findServiceRuleIds(serviceId: number): Promise<number[]> {
    await this.assertService(serviceId);
    const links = await this.ruleServicesRepository.findBy({ serviceId });
    return sorted(links.map((link) => link.ruleId));
  }

  async setServiceRules(
    serviceId: number,
    ruleIds: number[],
  ): Promise<number[]> {
    const current = await this.findServiceRuleIds(serviceId);
    await this.replaceTargetRules('service', serviceId, current, ruleIds);
    return this.findServiceRuleIds(serviceId);
  }

  async findProductRuleIds(productId: number): Promise<number[]> {
    await this.assertProduct(productId);
    const links = await this.rulesRepository.manager.findBy(RuleProduct, {
      productId,
    });
    return sorted(links.map((link) => link.ruleId));
  }

  async setProductRules(
    productId: number,
    ruleIds: number[],
  ): Promise<number[]> {
    const current = await this.findProductRuleIds(productId);
    await this.replaceTargetRules('product', productId, current, ruleIds);
    return this.findProductRuleIds(productId);
  }

  private async replaceTargetRules(
    target: 'service' | 'product',
    targetId: number,
    current: number[],
    ruleIds: number[],
  ): Promise<void> {
    const next = unique(ruleIds);
    const added = next.filter((id) => !current.includes(id));
    const removed = current.filter((id) => !next.includes(id));
    const list = target === 'service' ? 'serviceIds' : 'productIds';

    await this.rulesRepository.manager.transaction(async (manager) => {
      const rules = await manager.find(OperationalRule, {
        where: { id: In([...added, ...removed]) },
        relations: RELATIONS,
      });
      if (rules.length !== added.length + removed.length) {
        throw new BadRequestException(EXCEPTION_RESPONSE.RULE_NOT_FOUND);
      }
      for (const rule of rules) {
        const assignments = toAssignments(rule);
        assignments[list] = added.includes(rule.id)
          ? [...assignments[list], targetId]
          : assignments[list].filter((id) => id !== targetId);
        assertModality(rule.modality, assignments);
      }
      if (target === 'service') {
        const serviceId = targetId;
        await manager.delete(RuleService, { serviceId, ruleId: In(removed) });
        await manager.insert(
          RuleService,
          added.map((ruleId) => ({ ruleId, serviceId })),
        );
      } else {
        const productId = targetId;
        await manager.delete(RuleProduct, { productId, ruleId: In(removed) });
        await manager.insert(
          RuleProduct,
          added.map((ruleId) => ({ ruleId, productId })),
        );
      }
    });
  }

  private async load(id: number): Promise<OperationalRule> {
    const rule = await this.rulesRepository.findOne({
      where: { id },
      relations: RELATIONS,
    });
    if (!rule) {
      throw new NotFoundException(EXCEPTION_RESPONSE.RULE_NOT_FOUND);
    }
    return rule;
  }

  private async assertService(id: number): Promise<void> {
    const found = await this.rulesRepository.manager.existsBy(CatalogService, {
      id,
    });
    if (!found) {
      throw new NotFoundException(EXCEPTION_RESPONSE.CATALOG_SERVICE_NOT_FOUND);
    }
  }

  private async assertProduct(id: number): Promise<void> {
    const found = await this.rulesRepository.manager.existsBy(CatalogProduct, {
      id,
    });
    if (!found) {
      throw new NotFoundException(EXCEPTION_RESPONSE.CATALOG_PRODUCT_NOT_FOUND);
    }
  }

  private async assertReferences(
    manager: EntityManager,
    categoryId: number | undefined,
    { brandIds, serviceIds, productIds }: Assignments,
  ): Promise<void> {
    if (
      categoryId !== undefined &&
      !(await manager.existsBy(RuleCategory, { id: categoryId }))
    ) {
      throw new BadRequestException(EXCEPTION_RESPONSE.RULE_CATEGORY_NOT_FOUND);
    }
    const targets = [
      [Brand, brandIds],
      [CatalogService, serviceIds],
      [CatalogProduct, productIds],
    ] as const;
    for (const [entity, ids] of targets) {
      if (ids.length === 0) {
        continue;
      }
      const found = await manager.countBy(entity, { id: In(ids) });
      if (found !== ids.length) {
        throw new BadRequestException(EXCEPTION_RESPONSE.RULE_TARGET_NOT_FOUND);
      }
    }
  }

  private async replaceAssignments(
    manager: EntityManager,
    ruleId: number,
    { brandIds, serviceIds, productIds }: Assignments,
  ): Promise<void> {
    await manager.delete(RuleBrand, { ruleId });
    await manager.delete(RuleService, { ruleId });
    await manager.delete(RuleProduct, { ruleId });
    await manager.insert(
      RuleBrand,
      brandIds.map((brandId) => ({ ruleId, brandId })),
    );
    await manager.insert(
      RuleService,
      serviceIds.map((serviceId) => ({ ruleId, serviceId })),
    );
    await manager.insert(
      RuleProduct,
      productIds.map((productId) => ({ ruleId, productId })),
    );
  }
}
