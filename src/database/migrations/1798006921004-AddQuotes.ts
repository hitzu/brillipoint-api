import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddQuotes1798006921004 implements MigrationInterface {
  name = 'AddQuotes1798006921004';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "quote_item_components" ("id" SERIAL NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "item_id" integer NOT NULL, "product_id" integer, "name" text, "quantity" integer, "text" text, CONSTRAINT "chk_quote_item_component_kind" CHECK (("product_id" IS NOT NULL AND "name" IS NOT NULL AND "quantity" IS NOT NULL AND "quantity" > 0 AND "text" IS NULL) OR ("product_id" IS NULL AND "name" IS NULL AND "quantity" IS NULL AND "text" IS NOT NULL)), CONSTRAINT "PK_053a99b321f2d4a82c8a07ebfb2" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "quote_items" ("id" SERIAL NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "quote_id" integer NOT NULL, "position" integer NOT NULL, "product_id" integer, "service_id" integer, "name" text NOT NULL, "quantity" integer NOT NULL, "unit_price" numeric(18,2) NOT NULL, "gift_units" integer NOT NULL DEFAULT '0', "promotional" boolean NOT NULL DEFAULT false, "discounts" jsonb NOT NULL DEFAULT '[]', "discount_amounts" jsonb NOT NULL DEFAULT '[]', "initial" numeric(18,2) NOT NULL, "gift" numeric(18,2) NOT NULL, "total" numeric(18,2) NOT NULL, CONSTRAINT "chk_quote_item_target" CHECK ((("product_id" IS NULL) <> ("service_id" IS NULL)) AND "quantity" > 0), CONSTRAINT "PK_135ad3f02b5abcf65fb5cb20ad2" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."quote_status" AS ENUM('active', 'cancelled')`,
    );
    await queryRunner.query(
      `CREATE TABLE "quotes" ("id" SERIAL NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "token" uuid NOT NULL, "brand_id" integer NOT NULL, "customer_name" text NOT NULL, "customer_phone" text, "customer_email" text, "event_date" date, "start_time" TIME, "end_time" TIME, "valid_until" date NOT NULL, "status" "public"."quote_status" NOT NULL DEFAULT 'active', "discounts" jsonb NOT NULL DEFAULT '[]', "discount_amounts" jsonb NOT NULL DEFAULT '[]', "initial" numeric(18,2) NOT NULL, "savings" numeric(18,2) NOT NULL, "total" numeric(18,2) NOT NULL, CONSTRAINT "PK_99a0e8bcbcd8719d3a41f23c263" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_quotes_token" ON "quotes" ("token") `,
    );
    await queryRunner.query(
      `ALTER TABLE "quote_item_components" ADD CONSTRAINT "FK_20b8239a09a07bf1d1b383e7e40" FOREIGN KEY ("item_id") REFERENCES "quote_items"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "quote_item_components" ADD CONSTRAINT "FK_eda2426803994972c082d02a42b" FOREIGN KEY ("product_id") REFERENCES "catalog_products"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "quote_items" ADD CONSTRAINT "FK_c11d594b8cf436caaee20122fd8" FOREIGN KEY ("quote_id") REFERENCES "quotes"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "quote_items" ADD CONSTRAINT "FK_d7d549103d96596ae10c47dca40" FOREIGN KEY ("product_id") REFERENCES "catalog_products"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "quote_items" ADD CONSTRAINT "FK_bec9ec34858f23e40731f7a717d" FOREIGN KEY ("service_id") REFERENCES "catalog_services"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "quotes" ADD CONSTRAINT "FK_e723dcf649084f98b1f975308ae" FOREIGN KEY ("brand_id") REFERENCES "brands"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "quotes" DROP CONSTRAINT "FK_e723dcf649084f98b1f975308ae"`,
    );
    await queryRunner.query(
      `ALTER TABLE "quote_items" DROP CONSTRAINT "FK_bec9ec34858f23e40731f7a717d"`,
    );
    await queryRunner.query(
      `ALTER TABLE "quote_items" DROP CONSTRAINT "FK_d7d549103d96596ae10c47dca40"`,
    );
    await queryRunner.query(
      `ALTER TABLE "quote_items" DROP CONSTRAINT "FK_c11d594b8cf436caaee20122fd8"`,
    );
    await queryRunner.query(
      `ALTER TABLE "quote_item_components" DROP CONSTRAINT "FK_eda2426803994972c082d02a42b"`,
    );
    await queryRunner.query(
      `ALTER TABLE "quote_item_components" DROP CONSTRAINT "FK_20b8239a09a07bf1d1b383e7e40"`,
    );
    await queryRunner.query(`DROP INDEX "public"."UQ_quotes_token"`);
    await queryRunner.query(`DROP TABLE "quotes"`);
    await queryRunner.query(`DROP TYPE "public"."quote_status"`);
    await queryRunner.query(`DROP TABLE "quote_items"`);
    await queryRunner.query(`DROP TABLE "quote_item_components"`);
  }
}
