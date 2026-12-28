import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Put,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';

import { CreateOperationalRuleDto } from './dto/create-operational-rule.dto';
import {
  CreateRuleCategoryDto,
  ReorderRuleCategoriesDto,
  UpdateRuleCategoryDto,
} from './dto/rule-category.dto';
import { CreateRuleGroupDto, UpdateRuleGroupDto } from './dto/rule-group.dto';
import { PreviewOperationalRulesDto } from './dto/preview-operational-rules.dto';
import { SetRulesDto } from './dto/set-rules.dto';
import { UpdateOperationalRuleDto } from './dto/update-operational-rule.dto';
import { OperationalRulesResolver } from './operational-rules.resolver';
import { OperationalRulesService } from './operational-rules.service';
import { RuleCategoriesService } from './rule-categories.service';
import { RuleGroupsService } from './rule-groups.service';

@ApiTags('operational-rules')
@ApiBearerAuth('access-token')
@Controller('operational-rules/categories')
export class RuleCategoriesController {
  constructor(private readonly categories: RuleCategoriesService) {}

  @Post()
  @ApiOperation({ summary: 'Create a rule category' })
  create(@Body() dto: CreateRuleCategoryDto) {
    return this.categories.create(dto);
  }

  @Get()
  @ApiOperation({ summary: 'List categories' })
  findAll() {
    return this.categories.findAll();
  }

  @Put('order')
  @ApiOperation({ summary: 'Replace the order of every rule category' })
  reorder(@Body() dto: ReorderRuleCategoriesDto) {
    return this.categories.reorder(dto.categoryIds);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Edit, deactivate or reactivate a rule category' })
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateRuleCategoryDto,
  ) {
    return this.categories.update(id, dto);
  }
}

@ApiTags('operational-rules')
@ApiBearerAuth('access-token')
@Controller('operational-rules/rules')
export class OperationalRulesController {
  constructor(private readonly rules: OperationalRulesService) {}

  @Post()
  @ApiOperation({ summary: 'Create a rule' })
  create(@Body() dto: CreateOperationalRuleDto) {
    return this.rules.create(dto);
  }

  @Get()
  @ApiOperation({ summary: 'List rules' })
  findAll() {
    return this.rules.findAll();
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a rule' })
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.rules.findOne(id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Edit, deactivate or reactivate a rule' })
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateOperationalRuleDto,
  ) {
    return this.rules.update(id, dto);
  }
}

@ApiTags('operational-rules')
@ApiBearerAuth('access-token')
@Controller('operational-rules/groups')
export class RuleGroupsController {
  constructor(private readonly groups: RuleGroupsService) {}

  @Post()
  @ApiOperation({ summary: 'Create a rule group' })
  create(@Body() dto: CreateRuleGroupDto) {
    return this.groups.create(dto);
  }

  @Get()
  @ApiOperation({ summary: 'List groups' })
  findAll() {
    return this.groups.findAll();
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a rule group' })
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.groups.findOne(id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Edit, deactivate or reactivate a rule group' })
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateRuleGroupDto,
  ) {
    return this.groups.update(id, dto);
  }
}

@ApiTags('operational-rules')
@ApiBearerAuth('access-token')
@Controller('operational-rules/services/:serviceId/rules')
export class ServiceRulesController {
  constructor(private readonly rules: OperationalRulesService) {}

  @Get()
  @ApiOperation({ summary: 'List the rule ids assigned to a service' })
  find(@Param('serviceId', ParseIntPipe) serviceId: number) {
    return this.rules.findServiceRuleIds(serviceId);
  }

  @Put()
  @ApiOperation({ summary: 'Replace the rules assigned to a service' })
  replace(
    @Param('serviceId', ParseIntPipe) serviceId: number,
    @Body() dto: SetRulesDto,
  ) {
    return this.rules.setServiceRules(serviceId, dto.ruleIds);
  }
}

@ApiTags('operational-rules')
@ApiBearerAuth('access-token')
@Controller('operational-rules/products/:productId/rules')
export class ProductRulesController {
  constructor(private readonly rules: OperationalRulesService) {}

  @Get()
  @ApiOperation({ summary: 'List the rule ids assigned to a product' })
  find(@Param('productId', ParseIntPipe) productId: number) {
    return this.rules.findProductRuleIds(productId);
  }

  @Put()
  @ApiOperation({ summary: 'Replace the rules assigned to a product' })
  replace(
    @Param('productId', ParseIntPipe) productId: number,
    @Body() dto: SetRulesDto,
  ) {
    return this.rules.setProductRules(productId, dto.ruleIds);
  }
}

@ApiTags('operational-rules')
@ApiBearerAuth('access-token')
@Controller('operational-rules/preview')
export class RulesPreviewController {
  constructor(private readonly resolver: OperationalRulesResolver) {}

  @Post()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Preview the rules of an unsaved composition' })
  preview(@Body() dto: PreviewOperationalRulesDto) {
    return this.resolver.resolve(dto);
  }
}
