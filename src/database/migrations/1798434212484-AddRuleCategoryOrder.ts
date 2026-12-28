import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddRuleCategoryOrder1798434212484 implements MigrationInterface {
  name = 'AddRuleCategoryOrder1798434212484';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "operational_rule_categories" ADD "sort_order" integer NOT NULL DEFAULT '0'`,
    );
    // Existing categories start in the alphabetical order the team already sees.
    await queryRunner.query(
      `UPDATE "operational_rule_categories" AS "category" SET "sort_order" = "ranked"."position" FROM (SELECT "id", row_number() OVER (ORDER BY "name", "id") AS "position" FROM "operational_rule_categories") AS "ranked" WHERE "category"."id" = "ranked"."id"`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "operational_rule_categories" DROP COLUMN "sort_order"`,
    );
  }
}
