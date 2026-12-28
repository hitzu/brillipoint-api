import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { plainToInstance } from 'class-transformer';
import { Repository } from 'typeorm';

import { EXCEPTION_RESPONSE } from '../config/errors/exception-response.config';
import {
  CreateRuleCategoryDto,
  RuleCategoryDto,
  UpdateRuleCategoryDto,
} from './dto/rule-category.dto';
import { RuleCategory } from './entities/rule-category.entity';

const toDto = (category: RuleCategory): RuleCategoryDto =>
  plainToInstance(RuleCategoryDto, category, { excludeExtraneousValues: true });

@Injectable()
export class RuleCategoriesService {
  constructor(
    @InjectRepository(RuleCategory)
    private readonly categoriesRepository: Repository<RuleCategory>,
  ) {}

  async create(dto: CreateRuleCategoryDto): Promise<RuleCategoryDto> {
    const last = await this.categoriesRepository.maximum('sortOrder');
    const category = this.categoriesRepository.create({
      ...dto,
      sortOrder: (last ?? 0) + 1,
    });
    return toDto(await this.categoriesRepository.save(category));
  }

  async findAll(): Promise<RuleCategoryDto[]> {
    const categories = await this.categoriesRepository.find({
      order: { sortOrder: 'ASC', id: 'ASC' },
    });
    return categories.map(toDto);
  }

  /** Takes every category, active or not, and saves the whole order at once. */
  async reorder(categoryIds: number[]): Promise<RuleCategoryDto[]> {
    return this.categoriesRepository.manager.transaction(async (manager) => {
      const repository = manager.getRepository(RuleCategory);
      const categories = await repository.find({
        order: { id: 'ASC' },
        lock: { mode: 'pessimistic_write' },
      });
      const byId = new Map(categories.map((item) => [item.id, item]));
      const ordered = [...new Set(categoryIds)].flatMap(
        (id) => byId.get(id) ?? [],
      );
      if (
        ordered.length !== categories.length ||
        categoryIds.length !== categories.length
      ) {
        throw new BadRequestException(
          EXCEPTION_RESPONSE.RULE_CATEGORY_ORDER_INVALID,
        );
      }
      ordered.forEach((category, index) => {
        category.sortOrder = index + 1;
      });
      return (await repository.save(ordered)).map(toDto);
    });
  }

  async update(
    id: number,
    dto: UpdateRuleCategoryDto,
  ): Promise<RuleCategoryDto> {
    const category = await this.categoriesRepository.findOneBy({ id });
    if (!category) {
      throw new NotFoundException(EXCEPTION_RESPONSE.RULE_CATEGORY_NOT_FOUND);
    }
    return toDto(
      await this.categoriesRepository.save(
        this.categoriesRepository.merge(category, dto),
      ),
    );
  }
}
