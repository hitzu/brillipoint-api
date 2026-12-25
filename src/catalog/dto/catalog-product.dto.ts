import { Expose } from 'class-transformer';

export class CatalogProductDto {
  @Expose()
  id!: number;

  @Expose()
  name!: string;

  @Expose()
  description!: string;

  @Expose()
  suggestedPrice!: number | null;

  @Expose()
  active!: boolean;
}
