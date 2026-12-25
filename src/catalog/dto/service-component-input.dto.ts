import { IsInt, IsOptional, IsString } from 'class-validator';

export class ServiceComponentInputDto {
  @IsOptional()
  @IsInt()
  productId?: number | null;

  @IsOptional()
  @IsInt()
  quantity?: number | null;

  @IsOptional()
  @IsString()
  text?: string | null;
}
