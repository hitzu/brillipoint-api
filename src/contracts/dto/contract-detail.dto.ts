import { Expose, Type } from 'class-transformer';
import { IsArray, IsNumber } from 'class-validator';

import type { toPublicItem } from '../../quoter/quote.presenter';
import type { QuotesService } from '../../quoter/quotes.service';
import type { Contract } from '../entities/contract.entity';
import { SlotDto } from '../../slots/dto/slot.dto';
import { PaymentResponseDto } from '../../payments/dto/payment-response.dto';
import { ContractDto } from './contract.dto';
import { ContractExtraDto } from './contract-extra.dto';
import { ContractPackageDto } from './contract-package.dto';
import { ContractSlotDto } from './contractSlot.dto';
import { ContractBookingSummaryDto } from './contract-booking-summary.dto';

export type ContractSaleDto = Awaited<
  ReturnType<QuotesService['describeSale']>
> & {
  items: ReturnType<typeof toPublicItem>[];
  discounts: Contract['discounts'];
  discountAmounts: Contract['discountAmounts'];
};

export class ContractDetailDto {
  @Expose()
  @Type(() => ContractDto)
  contract!: ContractDto;

  @Expose()
  @Type(() => SlotDto)
  slot!: SlotDto;

  @Expose()
  @IsArray()
  @Type(() => ContractPackageDto)
  items!: ContractPackageDto[];

  @Expose()
  @IsArray()
  @Type(() => ContractPackageDto)
  packages!: ContractPackageDto[];

  @Expose()
  @IsArray()
  @Type(() => ContractExtraDto)
  extras!: ContractExtraDto[];

  @Expose()
  @IsArray()
  @Type(() => PaymentResponseDto)
  payments!: PaymentResponseDto[];

  @Expose()
  @IsNumber()
  paidAmount!: number;

  /** `total + transportAmount - paidAmount`, never below zero. */
  @Expose()
  @IsNumber()
  balanceDue!: number;

  @Expose()
  @IsArray()
  @Type(() => ContractSlotDto)
  contractSlots!: ContractSlotDto[];

  @Expose()
  @IsArray()
  @Type(() => ContractBookingSummaryDto)
  bookings!: ContractBookingSummaryDto[];

  /** Public link of a quoter contract only; older contracts never carry it. */
  sale?: ContractSaleDto;
}
