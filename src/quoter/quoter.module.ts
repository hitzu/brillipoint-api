import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { Brand } from '../brands/entities/brand.entity';
import { CatalogModule } from '../catalog/catalog.module';
import { OperationalRulesModule } from '../operational-rules/operational-rules.module';
import { QuoteTemplateItemComponent } from './entities/quote-template-item-component.entity';
import { QuoteTemplateItem } from './entities/quote-template-item.entity';
import { QuoteTemplate } from './entities/quote-template.entity';
import { QuoteFollowUp } from './entities/quote-follow-up.entity';
import { QuoteItemComponent } from './entities/quote-item-component.entity';
import { QuoteItem } from './entities/quote-item.entity';
import { Quote } from './entities/quote.entity';
import { QuoterPromotion } from './entities/quoter-promotion.entity';
import { QuoteTemplatesService } from './quote-templates.service';
import { QuoterPromotionsService } from './quoter-promotions.service';
import {
  QuoteTemplatesController,
  QuoterController,
  QuoterPromotionsController,
} from './quoter.controller';
import { QuotesController } from './quotes.controller';
import { QuotesService } from './quotes.service';

@Module({
  imports: [
    CatalogModule,
    OperationalRulesModule,
    TypeOrmModule.forFeature([
      QuoteTemplate,
      QuoteTemplateItem,
      QuoteTemplateItemComponent,
      QuoterPromotion,
      Quote,
      QuoteItem,
      QuoteItemComponent,
      QuoteFollowUp,
      Brand,
    ]),
  ],
  controllers: [
    QuoterController,
    QuoteTemplatesController,
    QuoterPromotionsController,
    QuotesController,
  ],
  providers: [QuoteTemplatesService, QuoterPromotionsService, QuotesService],
  exports: [QuotesService],
})
export class QuoterModule {}
