import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Expose, Type } from 'class-transformer';
import {
  IsDate,
  IsEnum,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
} from 'class-validator';
import { EventThemeDto } from './event-theme/event-theme.dto';
import { ServiceTypeDto } from './service-types/service-types.dto';
import type { JsonValue } from './json-value';
import type { ThemeOverrides } from '../theme/theme.types';
import { GALLERY_STATUS } from '../constants/gallery_status.enum';
import { GALLERY_VISIBILITY } from '../constants/gallery_visibility.enum';

export class EventResponseDto {
  @Expose()
  @ApiProperty()
  @IsNumber()
  id!: number;

  @Expose()
  @ApiProperty()
  @IsString()
  key!: string;

  @Expose()
  @ApiProperty()
  @IsString()
  token!: string;

  @Expose()
  @ApiProperty()
  @IsNumber()
  contractId!: number;

  @Expose()
  @ApiPropertyOptional({
    type: Number,
    description: 'Event type id',
    nullable: true,
  })
  @IsNumber()
  @IsOptional()
  eventTypeId?: number | null;

  /** @deprecated Use booking (v2 events) instead. Removed in phase 2. */
  @Expose()
  @ApiPropertyOptional({
    type: Number,
    description: 'Service type id',
    nullable: true,
    deprecated: true,
  })
  @IsNumber()
  @IsOptional()
  serviceTypeId?: number | null;

  @Expose()
  @ApiPropertyOptional({ nullable: true })
  @IsString()
  @IsOptional()
  honoreesNames?: string | null;

  @Expose()
  @ApiPropertyOptional({ nullable: true })
  @IsString()
  @IsOptional()
  albumPhrase?: string | null;

  /** @deprecated Use booking (v2 events) instead. Removed in phase 2. */
  @Expose()
  @ApiPropertyOptional({ nullable: true, deprecated: true })
  @IsString()
  @IsOptional()
  venueName?: string | null;

  /** @deprecated Use booking (v2 events) instead. Removed in phase 2. */
  @Expose()
  @ApiPropertyOptional({ nullable: true, deprecated: true })
  @IsString()
  @IsOptional()
  serviceLocationUrl?: string | null;

  /** @deprecated Use the contract's EVENT booking (v2 events) instead. Removed in phase 2. */
  @Expose()
  @ApiPropertyOptional({ nullable: true, deprecated: true })
  @IsDate()
  @IsOptional()
  serviceStartsAt?: Date | null;

  /** @deprecated Use booking (v2 events) instead. Removed in phase 2. */
  @Expose()
  @ApiPropertyOptional({ nullable: true, deprecated: true })
  @IsDate()
  @IsOptional()
  serviceEndsAt?: Date | null;

  @Expose()
  @ApiPropertyOptional({ nullable: true })
  @IsString()
  @IsOptional()
  delegateName?: string | null;

  @Expose()
  @ApiProperty({ type: Number, description: 'Fotos por sesión', default: 2 })
  @IsNumber()
  photoCount!: number;

  @Expose()
  @ApiPropertyOptional({
    type: Number,
    description: 'Event theme id',
    nullable: true,
  })
  @IsNumber()
  @IsOptional()
  eventThemeId?: number | null;

  /** @deprecated Use booking (v2 events) instead. Removed in phase 2. */
  @Expose()
  @ApiProperty({
    type: String,
    description: 'Print template',
    default: 'polaroid_2',
    deprecated: true,
  })
  @IsString()
  printTemplate!: string;

  @Expose()
  @ApiPropertyOptional({
    type: Object,
    description: 'Per-event theme overrides',
    nullable: true,
  })
  @IsObject()
  @IsOptional()
  themeOverrides?: ThemeOverrides | null;

  /** @deprecated Use booking (v2 events) instead. Removed in phase 2. */
  @Expose()
  @ApiPropertyOptional({
    type: Object,
    description: 'Any valid JSON payload for print templates.',
    nullable: true,
    deprecated: true,
  })
  @IsOptional()
  printTemplates?: JsonValue;

  @Expose()
  @ApiPropertyOptional({
    enum: GALLERY_STATUS,
    description:
      "Manual override of the public gallery status ('auto' | 'demo'). Admin-only: omitted from the public token read.",
  })
  @IsEnum(GALLERY_STATUS)
  @IsOptional()
  galleryStatus?: GALLERY_STATUS;

  @Expose()
  @ApiPropertyOptional({
    enum: GALLERY_VISIBILITY,
    description:
      "Who the gallery is meant for ('private' | 'public'). Not a secret: it also reaches /mis-fotos.",
  })
  @IsEnum(GALLERY_VISIBILITY)
  @IsOptional()
  galleryVisibility?: GALLERY_VISIBILITY;

  @Expose()
  @ApiProperty()
  createdAt!: Date;

  @Expose()
  @ApiProperty()
  updatedAt!: Date;

  @Expose()
  @ApiProperty()
  @Type(() => EventThemeDto)
  eventTheme: EventThemeDto;

  /** @deprecated Use booking (v2 events) instead. Removed in phase 2. */
  @Expose()
  @ApiProperty({ deprecated: true })
  @Type(() => ServiceTypeDto)
  serviceType: ServiceTypeDto;
}
