import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { OperationalRule } from './entities/operational-rule.entity';
import { RuleBrand } from './entities/rule-brand.entity';
import { RuleCategory } from './entities/rule-category.entity';
import { RuleGroup } from './entities/rule-group.entity';
import { RuleGroupItem } from './entities/rule-group-item.entity';
import { RuleProduct } from './entities/rule-product.entity';
import { RuleService } from './entities/rule-service.entity';
import {
  OperationalRulesController,
  ProductRulesController,
  RuleCategoriesController,
  RuleGroupsController,
  RulesPreviewController,
  ServiceRulesController,
} from './operational-rules.controller';
import { OperationalRulesResolver } from './operational-rules.resolver';
import { OperationalRulesService } from './operational-rules.service';
import { RuleCategoriesService } from './rule-categories.service';
import { RuleGroupsService } from './rule-groups.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      OperationalRule,
      RuleBrand,
      RuleCategory,
      RuleGroup,
      RuleGroupItem,
      RuleProduct,
      RuleService,
    ]),
  ],
  controllers: [
    RuleCategoriesController,
    OperationalRulesController,
    RuleGroupsController,
    ServiceRulesController,
    ProductRulesController,
    RulesPreviewController,
  ],
  providers: [
    OperationalRulesService,
    RuleCategoriesService,
    RuleGroupsService,
    OperationalRulesResolver,
  ],
  exports: [OperationalRulesResolver],
})
export class OperationalRulesModule {}
