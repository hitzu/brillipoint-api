import { Type } from 'class-transformer';
import { IsArray, ValidateIf, ValidateNested } from 'class-validator';

import { ServiceComponentInputDto } from './service-component-input.dto';
import { UpdateCatalogProductDto } from './update-catalog-product.dto';

export class UpdateCatalogServiceDto extends UpdateCatalogProductDto {
  @ValidateIf((_, value) => value !== undefined)
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ServiceComponentInputDto)
  components?: ServiceComponentInputDto[];
}
