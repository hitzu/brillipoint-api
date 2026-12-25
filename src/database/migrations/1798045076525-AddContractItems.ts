import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddContractItems1798045076525 implements MigrationInterface {
  name = 'AddContractItems1798045076525';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "contract_item_components" ("id" SERIAL NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "item_id" integer NOT NULL, "product_id" integer, "name" text, "quantity" integer, "text" text, CONSTRAINT "chk_contract_item_component_kind" CHECK (("product_id" IS NOT NULL AND "name" IS NOT NULL AND "quantity" IS NOT NULL AND "quantity" > 0 AND "text" IS NULL) OR ("product_id" IS NULL AND "name" IS NULL AND "quantity" IS NULL AND "text" IS NOT NULL)), CONSTRAINT "PK_f8afaaaed7ee3a386c91eeaf1c1" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "contract_items" ("id" SERIAL NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "contract_id" integer NOT NULL, "position" integer NOT NULL, "product_id" integer, "service_id" integer, "name" text NOT NULL, "quantity" integer NOT NULL, "unit_price" numeric(18,2) NOT NULL, "gift_units" integer NOT NULL DEFAULT '0', "promotional" boolean NOT NULL DEFAULT false, "discounts" jsonb NOT NULL DEFAULT '[]', "discount_amounts" jsonb NOT NULL DEFAULT '[]', "initial" numeric(18,2) NOT NULL, "gift" numeric(18,2) NOT NULL, "total" numeric(18,2) NOT NULL, CONSTRAINT "chk_contract_item_target" CHECK ((("product_id" IS NULL) <> ("service_id" IS NULL)) AND "quantity" > 0), CONSTRAINT "PK_490c7394f3b09ee92c41668a156" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."contract_origin" AS ENUM('legacy', 'quoter')`,
    );
    await queryRunner.query(
      `ALTER TABLE "contracts" ADD "origin" "public"."contract_origin" NOT NULL DEFAULT 'legacy'`,
    );
    await queryRunner.query(`ALTER TABLE "contracts" ADD "quote_id" integer`);
    await queryRunner.query(
      `ALTER TABLE "contracts" ADD CONSTRAINT "UQ_contracts_quote" UNIQUE ("quote_id")`,
    );
    await queryRunner.query(
      `ALTER TABLE "contracts" ADD "discounts" jsonb NOT NULL DEFAULT '[]'`,
    );
    await queryRunner.query(
      `ALTER TABLE "contracts" ADD "discount_amounts" jsonb NOT NULL DEFAULT '[]'`,
    );
    await queryRunner.query(
      `ALTER TABLE "contracts" ADD "confirmation_key" uuid`,
    );
    await queryRunner.query(
      `ALTER TABLE "contracts" ADD CONSTRAINT "UQ_contracts_confirmation_key" UNIQUE ("confirmation_key")`,
    );
    await queryRunner.query(
      `ALTER TABLE "contract_item_components" ADD CONSTRAINT "FK_746234dee5f12d0bdc7670958fd" FOREIGN KEY ("item_id") REFERENCES "contract_items"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "contract_item_components" ADD CONSTRAINT "FK_60bd1a1eae5292837580513cd82" FOREIGN KEY ("product_id") REFERENCES "catalog_products"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "contract_items" ADD CONSTRAINT "FK_4978fbb3adb83d6973d56e71227" FOREIGN KEY ("contract_id") REFERENCES "contracts"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "contract_items" ADD CONSTRAINT "FK_9c83d58ecc67dd638802592c469" FOREIGN KEY ("product_id") REFERENCES "catalog_products"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "contract_items" ADD CONSTRAINT "FK_ab0e3c06e2abfd4f02c880a1324" FOREIGN KEY ("service_id") REFERENCES "catalog_services"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "contracts" ADD CONSTRAINT "FK_7a47f68f5d8440793d2660b937b" FOREIGN KEY ("quote_id") REFERENCES "quotes"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "contracts" DROP CONSTRAINT "FK_7a47f68f5d8440793d2660b937b"`,
    );
    await queryRunner.query(
      `ALTER TABLE "contract_items" DROP CONSTRAINT "FK_ab0e3c06e2abfd4f02c880a1324"`,
    );
    await queryRunner.query(
      `ALTER TABLE "contract_items" DROP CONSTRAINT "FK_9c83d58ecc67dd638802592c469"`,
    );
    await queryRunner.query(
      `ALTER TABLE "contract_items" DROP CONSTRAINT "FK_4978fbb3adb83d6973d56e71227"`,
    );
    await queryRunner.query(
      `ALTER TABLE "contract_item_components" DROP CONSTRAINT "FK_60bd1a1eae5292837580513cd82"`,
    );
    await queryRunner.query(
      `ALTER TABLE "contract_item_components" DROP CONSTRAINT "FK_746234dee5f12d0bdc7670958fd"`,
    );
    await queryRunner.query(
      `ALTER TABLE "contracts" DROP CONSTRAINT "UQ_contracts_confirmation_key"`,
    );
    await queryRunner.query(
      `ALTER TABLE "contracts" DROP COLUMN "confirmation_key"`,
    );
    await queryRunner.query(
      `ALTER TABLE "contracts" DROP COLUMN "discount_amounts"`,
    );
    await queryRunner.query(`ALTER TABLE "contracts" DROP COLUMN "discounts"`);
    await queryRunner.query(
      `ALTER TABLE "contracts" DROP CONSTRAINT "UQ_contracts_quote"`,
    );
    await queryRunner.query(`ALTER TABLE "contracts" DROP COLUMN "quote_id"`);
    await queryRunner.query(`ALTER TABLE "contracts" DROP COLUMN "origin"`);
    await queryRunner.query(`DROP TYPE "public"."contract_origin"`);
    await queryRunner.query(`DROP TABLE "contract_items"`);
    await queryRunner.query(`DROP TABLE "contract_item_components"`);
  }
}
