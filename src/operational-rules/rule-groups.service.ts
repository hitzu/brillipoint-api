import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { plainToInstance } from 'class-transformer';
import { EntityManager, In, Repository } from 'typeorm';

import { EXCEPTION_RESPONSE } from '../config/errors/exception-response.config';
import {
  CreateRuleGroupDto,
  RuleGroupDto,
  UpdateRuleGroupDto,
} from './dto/rule-group.dto';
import { OperationalRule } from './entities/operational-rule.entity';
import { RuleGroupItem } from './entities/rule-group-item.entity';
import { RuleGroup } from './entities/rule-group.entity';

const toDto = (group: RuleGroup): RuleGroupDto =>
  plainToInstance(
    RuleGroupDto,
    {
      ...group,
      ruleIds: (group.items ?? [])
        .map((item) => item.ruleId)
        .sort((a, b) => a - b),
    },
    { excludeExtraneousValues: true },
  );

@Injectable()
export class RuleGroupsService {
  constructor(
    @InjectRepository(RuleGroup)
    private readonly groupsRepository: Repository<RuleGroup>,
  ) {}

  async create(dto: CreateRuleGroupDto): Promise<RuleGroupDto> {
    const { ruleIds = [], ...values } = dto;
    const id = await this.groupsRepository.manager.transaction(
      async (manager) => {
        const group = await manager.save(manager.create(RuleGroup, values));
        await this.replaceItems(manager, group.id, ruleIds);
        return group.id;
      },
    );
    return this.findOne(id);
  }

  async findAll(): Promise<RuleGroupDto[]> {
    const groups = await this.groupsRepository.find({
      relations: { items: true },
      order: { name: 'ASC', id: 'ASC' },
    });
    return groups.map(toDto);
  }

  async findOne(id: number): Promise<RuleGroupDto> {
    const group = await this.groupsRepository.findOne({
      where: { id },
      relations: { items: true },
    });
    if (!group) {
      throw new NotFoundException(EXCEPTION_RESPONSE.RULE_GROUP_NOT_FOUND);
    }
    return toDto(group);
  }

  async update(id: number, dto: UpdateRuleGroupDto): Promise<RuleGroupDto> {
    await this.findOne(id);
    const { ruleIds, ...values } = dto;
    await this.groupsRepository.manager.transaction(async (manager) => {
      if (Object.keys(values).length > 0) {
        await manager.update(RuleGroup, id, values);
      }
      if (ruleIds) {
        await this.replaceItems(manager, id, ruleIds);
      }
    });
    return this.findOne(id);
  }

  private async replaceItems(
    manager: EntityManager,
    groupId: number,
    ruleIds: number[],
  ): Promise<void> {
    const ids = [...new Set(ruleIds)];
    const found = ids.length
      ? await manager.countBy(OperationalRule, { id: In(ids) })
      : 0;
    if (found !== ids.length) {
      throw new BadRequestException(EXCEPTION_RESPONSE.RULE_NOT_FOUND);
    }
    await manager.delete(RuleGroupItem, { groupId });
    await manager.insert(
      RuleGroupItem,
      ids.map((ruleId) => ({ groupId, ruleId })),
    );
  }
}
