import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import { PreviewOperationalRulesDto } from './dto/preview-operational-rules.dto';
import { OperationalRule } from './entities/operational-rule.entity';

export type ApplicableRule = {
  number: number;
  id: number;
  title: string;
  content: string;
  example: string | null;
  summary: string | null;
};

/**
 * The caller passes the effective composition: services do not expand into
 * their components, so removing an included product also removes its rules.
 */
@Injectable()
export class OperationalRulesResolver {
  constructor(
    @InjectRepository(OperationalRule)
    private readonly rulesRepository: Repository<OperationalRule>,
  ) {}

  async resolve({
    brandId,
    serviceIds = [],
    productIds = [],
    serviceRuleIds = [],
  }: PreviewOperationalRulesDto): Promise<ApplicableRule[]> {
    const rules = await this.rulesRepository.find({
      where: { active: true },
      relations: {
        category: true,
        brands: true,
        services: true,
        products: true,
      },
      order: { id: 'ASC' },
    });
    // Ordered from the most general level to the most specific one.
    const levels: ((rule: OperationalRule) => boolean)[] = [
      (rule) => rule.modality === 'global',
      (rule) => !!rule.brands?.some((item) => item.brandId === brandId),
      (rule) =>
        serviceRuleIds.includes(rule.id) ||
        !!rule.services?.some((item) => serviceIds.includes(item.serviceId)),
      (rule) =>
        !!rule.products?.some((item) => productIds.includes(item.productId)),
    ];

    // Category first, then level. The id keeps tied categories from mixing.
    return rules
      .map((rule) => ({
        rule,
        level: levels.findIndex((applies) => applies(rule)),
      }))
      .filter(({ level }) => level >= 0)
      .sort(
        (a, b) =>
          a.rule.category!.sortOrder - b.rule.category!.sortOrder ||
          a.rule.categoryId - b.rule.categoryId ||
          a.level - b.level,
      )
      .map(({ rule: { id, title, content, example, summary } }, index) => ({
        number: index + 1,
        id,
        title,
        content,
        example,
        summary,
      }));
  }
}
