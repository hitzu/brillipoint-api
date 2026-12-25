import { IsArray, IsInt } from 'class-validator';

export class SetRulesDto {
  @IsArray()
  @IsInt({ each: true })
  ruleIds!: number[];
}
