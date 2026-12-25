import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Patch,
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';

import { calculateQuote } from './calculate-quote';
import { CalculateQuoteDto } from './dto/calculate-quote.dto';
import {
  CreateQuoteTemplateDto,
  UpdateQuoteTemplateDto,
} from './dto/quote-template.dto';
import {
  CreateQuoterPromotionDto,
  UpdateQuoterPromotionDto,
} from './dto/quoter-promotion.dto';
import { QuoteTemplatesService } from './quote-templates.service';
import { QuoterPromotionsService } from './quoter-promotions.service';

@ApiTags('quoter')
@ApiBearerAuth('access-token')
@Controller('quoter')
export class QuoterController {
  @Post('calculate')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Price a quote without saving it' })
  calculate(@Body() dto: CalculateQuoteDto) {
    return calculateQuote(dto);
  }
}

@ApiTags('quoter')
@ApiBearerAuth('access-token')
@Controller('quoter/templates')
export class QuoteTemplatesController {
  constructor(private readonly templates: QuoteTemplatesService) {}

  @Post()
  @ApiOperation({ summary: 'Create a quote template' })
  create(@Body() dto: CreateQuoteTemplateDto) {
    return this.templates.create(dto);
  }

  @Get()
  @ApiOperation({ summary: 'List templates, inactive ones included' })
  findAll() {
    return this.templates.findAll();
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a quote template' })
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.templates.findOne(id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Edit, deactivate or reactivate a quote template' })
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateQuoteTemplateDto,
  ) {
    return this.templates.update(id, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a quote template for good' })
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.templates.remove(id);
  }
}

@ApiTags('quoter')
@ApiBearerAuth('access-token')
@Controller('quoter/promotions')
export class QuoterPromotionsController {
  constructor(private readonly promotions: QuoterPromotionsService) {}

  @Post()
  @ApiOperation({ summary: 'Create a quoter promotion' })
  create(@Body() dto: CreateQuoterPromotionDto) {
    return this.promotions.create(dto);
  }

  @Get()
  @ApiOperation({ summary: 'List promotions, inactive ones included' })
  findAll() {
    return this.promotions.findAll();
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a quoter promotion' })
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.promotions.findOne(id);
  }

  @Patch(':id')
  @ApiOperation({
    summary: 'Edit, deactivate or reactivate a quoter promotion',
  })
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateQuoterPromotionDto,
  ) {
    return this.promotions.update(id, dto);
  }
}
