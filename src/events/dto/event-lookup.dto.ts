import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsInt, IsNotEmpty, IsOptional, IsString, Min } from 'class-validator';

export type EventLookupSessionResult = 'found' | 'not_found' | 'ambiguous' | 'not_requested';

export class EventLookupQueryDto {
  @ApiProperty({ description: 'Event key as the guest typed it (case and surrounding spaces ignored)' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty()
  key!: string;

  @ApiPropertyOptional({ description: 'Per-event session number shown on the photobooth result screen', example: 12 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  session?: number;
}

export class EventLookupResponseDto {
  @ApiProperty({ description: 'Token of the matching private event' })
  eventToken!: string;

  @ApiProperty({
    description: 'Session token, only when the number matches exactly one session of the event',
    nullable: true,
    type: String,
  })
  sessionToken!: string | null;

  @ApiProperty({ enum: ['found', 'not_found', 'ambiguous', 'not_requested'] })
  session!: EventLookupSessionResult;
}
