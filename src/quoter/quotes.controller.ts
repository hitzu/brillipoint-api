import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiQuery, ApiTags } from '@nestjs/swagger';

import { AuthUser } from '../auth/decorators/auth-user.decorator';
import { Public } from '../auth/decorators/public.decorator';
import {
  CreateQuoteDto,
  QuoteFollowUpDto,
  QuoteValidityDto,
  UpdateQuoteDto,
} from './dto/quote.dto';
import { QuotesService } from './quotes.service';

@ApiTags('quoter')
@ApiBearerAuth('access-token')
@Controller('quoter/quotes')
export class QuotesController {
  constructor(private readonly quotes: QuotesService) {}

  @Post()
  create(@Body() dto: CreateQuoteDto) {
    return this.quotes.create(dto);
  }

  @Get()
  @ApiQuery({ name: 'search', required: false })
  findAll(@Query('search') search?: string) {
    return this.quotes.findAll(search);
  }

  @Public()
  @Get('public/:token')
  findPublic(@Param('token', ParseUUIDPipe) token: string) {
    return this.quotes.findPublic(token);
  }

  @Get(':id')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.quotes.findOne(id);
  }

  @Put(':id')
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateQuoteDto) {
    return this.quotes.update(id, dto);
  }

  @Post(':id/renew')
  @HttpCode(200)
  renew(@Param('id', ParseIntPipe) id: number, @Body() dto: QuoteValidityDto) {
    return this.quotes.renew(id, dto);
  }

  @Post(':id/reactivate')
  @HttpCode(200)
  reactivate(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: QuoteValidityDto,
  ) {
    return this.quotes.reactivate(id, dto);
  }

  @Post(':id/cancel')
  @HttpCode(200)
  cancel(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: QuoteFollowUpDto,
    @AuthUser('id') userId: number,
  ) {
    return this.quotes.cancel(id, dto, userId);
  }

  @Post(':id/follow-ups')
  addFollowUp(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: QuoteFollowUpDto,
    @AuthUser('id') userId: number,
  ) {
    return this.quotes.addFollowUp(id, dto, userId);
  }
}
