import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddQuoterTemplatesAndPromotions1798002131398
  implements MigrationInterface
{
  name = 'AddQuoterTemplatesAndPromotions1798002131398';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "quoter_promotions" ("id" SERIAL NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "name" text NOT NULL, "type" text NOT NULL, "value" numeric, "gift_product_id" integer, "gift_service_id" integer, "active" boolean NOT NULL DEFAULT true, CONSTRAINT "chk_quoter_promotion_benefit" CHECK (("type" = 'percent' AND "value" IS NOT NULL AND "value" > 0 AND "value" <= 100 AND "gift_product_id" IS NULL AND "gift_service_id" IS NULL) OR ("type" = 'amount' AND "value" IS NOT NULL AND "value" > 0 AND "gift_product_id" IS NULL AND "gift_service_id" IS NULL) OR ("type" = 'gift' AND "value" IS NULL AND (("gift_product_id" IS NULL) <> ("gift_service_id" IS NULL)))), CONSTRAINT "PK_c23794b95df8c403540b802fc04" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "quote_template_item_components" ("id" SERIAL NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "item_id" integer NOT NULL, "product_id" integer, "quantity" integer, "text" text, CONSTRAINT "chk_quote_template_item_component_kind" CHECK (("product_id" IS NOT NULL AND "quantity" IS NOT NULL AND "quantity" > 0 AND "text" IS NULL) OR ("product_id" IS NULL AND "quantity" IS NULL AND "text" IS NOT NULL)), CONSTRAINT "PK_8a500ff7b6114c47527db4035ab" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "quote_template_items" ("id" SERIAL NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "template_id" integer NOT NULL, "product_id" integer, "service_id" integer, "quantity" integer NOT NULL, "custom_components" boolean NOT NULL DEFAULT false, CONSTRAINT "chk_quote_template_item_target" CHECK ((("product_id" IS NULL) <> ("service_id" IS NULL)) AND "quantity" > 0 AND ("service_id" IS NOT NULL OR NOT "custom_components")), CONSTRAINT "PK_3e9bc10e4befee48e5561feff29" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "quote_templates" ("id" SERIAL NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "name" text NOT NULL, "active" boolean NOT NULL DEFAULT true, CONSTRAINT "PK_2e8d667d054d3744028936f9c33" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `ALTER TABLE "quoter_promotions" ADD CONSTRAINT "FK_5dcb403b20b6b875e4dd8e0af36" FOREIGN KEY ("gift_product_id") REFERENCES "catalog_products"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "quoter_promotions" ADD CONSTRAINT "FK_9a8437676bb9598efc2b29c7c85" FOREIGN KEY ("gift_service_id") REFERENCES "catalog_services"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "quote_template_item_components" ADD CONSTRAINT "FK_96b9fa45c4d3f747ca120e09bb2" FOREIGN KEY ("item_id") REFERENCES "quote_template_items"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "quote_template_item_components" ADD CONSTRAINT "FK_3ffa1e6fedc103b15c5b074d691" FOREIGN KEY ("product_id") REFERENCES "catalog_products"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "quote_template_items" ADD CONSTRAINT "FK_6c4a1d26c87304365ec6001c6cf" FOREIGN KEY ("template_id") REFERENCES "quote_templates"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "quote_template_items" ADD CONSTRAINT "FK_3b1506324bde2b0e6756ad350c3" FOREIGN KEY ("product_id") REFERENCES "catalog_products"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "quote_template_items" ADD CONSTRAINT "FK_07bab2bc1cd884278a93492c16b" FOREIGN KEY ("service_id") REFERENCES "catalog_services"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "quote_template_items" DROP CONSTRAINT "FK_07bab2bc1cd884278a93492c16b"`,
    );
    await queryRunner.query(
      `ALTER TABLE "quote_template_items" DROP CONSTRAINT "FK_3b1506324bde2b0e6756ad350c3"`,
    );
    await queryRunner.query(
      `ALTER TABLE "quote_template_items" DROP CONSTRAINT "FK_6c4a1d26c87304365ec6001c6cf"`,
    );
    await queryRunner.query(
      `ALTER TABLE "quote_template_item_components" DROP CONSTRAINT "FK_3ffa1e6fedc103b15c5b074d691"`,
    );
    await queryRunner.query(
      `ALTER TABLE "quote_template_item_components" DROP CONSTRAINT "FK_96b9fa45c4d3f747ca120e09bb2"`,
    );
    await queryRunner.query(
      `ALTER TABLE "quoter_promotions" DROP CONSTRAINT "FK_9a8437676bb9598efc2b29c7c85"`,
    );
    await queryRunner.query(
      `ALTER TABLE "quoter_promotions" DROP CONSTRAINT "FK_5dcb403b20b6b875e4dd8e0af36"`,
    );
    await queryRunner.query(`DROP TABLE "quote_templates"`);
    await queryRunner.query(`DROP TABLE "quote_template_items"`);
    await queryRunner.query(`DROP TABLE "quote_template_item_components"`);
    await queryRunner.query(`DROP TABLE "quoter_promotions"`);
  }
}
