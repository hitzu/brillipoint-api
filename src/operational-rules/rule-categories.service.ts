import { Injectable, NotFoundException } from '@nestjs/common';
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
    const category = this.categoriesRepository.create(dto);
    return toDto(await this.categoriesRepository.save(category));
  }

  async findAll(): Promise<RuleCategoryDto[]> {
    const categories = await this.categoriesRepository.find({
      order: { name: 'ASC', id: 'ASC' },
    });
    return categories.map(toDto);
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
