import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddTemplateExpoPromotion1798083806452
  implements MigrationInterface
{
  name = 'AddTemplateExpoPromotion1798083806452';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "quote_templates" ADD "expo_promotion_id" integer`,
    );
    await queryRunner.query(
      `ALTER TABLE "quote_templates" ADD "expo_gift_units" integer`,
    );
    await queryRunner.query(
      `ALTER TABLE "quote_templates" ADD CONSTRAINT "FK_3e10d1930bc21a45f4b298c5591" FOREIGN KEY ("expo_promotion_id") REFERENCES "quoter_promotions"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "quote_templates" DROP CONSTRAINT "FK_3e10d1930bc21a45f4b298c5591"`,
    );
    await queryRunner.query(
      `ALTER TABLE "quote_templates" DROP COLUMN "expo_gift_units"`,
    );
    await queryRunner.query(
      `ALTER TABLE "quote_templates" DROP COLUMN "expo_promotion_id"`,
    );
  }
}
