import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddSharedCatalog1797988669538 implements MigrationInterface {
  name = 'AddSharedCatalog1797988669538';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "catalog_products" ("id" SERIAL NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "name" text NOT NULL, "description" text NOT NULL, "suggested_price" numeric, "active" boolean NOT NULL DEFAULT true, CONSTRAINT "PK_9f7a978657257a0bb575a174f0a" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "catalog_services" ("id" SERIAL NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "name" text NOT NULL, "description" text NOT NULL, "suggested_price" numeric, "active" boolean NOT NULL DEFAULT true, CONSTRAINT "PK_9e4aadc97608aa2eb56b027ae7e" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "catalog_service_components" ("id" SERIAL NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "service_id" integer NOT NULL, "product_id" integer, "quantity" integer, "text" text, CONSTRAINT "chk_catalog_service_component_kind" CHECK (("product_id" IS NOT NULL AND "quantity" IS NOT NULL AND "quantity" > 0 AND "text" IS NULL) OR ("product_id" IS NULL AND "quantity" IS NULL AND "text" IS NOT NULL)), CONSTRAINT "PK_118deb64dabf7c2f2e1f1f9cf0c" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `ALTER TABLE "catalog_service_components" ADD CONSTRAINT "FK_fe0ac2c8c56a3c7bf0655aaefae" FOREIGN KEY ("service_id") REFERENCES "catalog_services"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "catalog_service_components" ADD CONSTRAINT "FK_264b2a7b9deadf059bf4213192b" FOREIGN KEY ("product_id") REFERENCES "catalog_products"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "catalog_service_components" DROP CONSTRAINT "FK_264b2a7b9deadf059bf4213192b"`,
    );
    await queryRunner.query(
      `ALTER TABLE "catalog_service_components" DROP CONSTRAINT "FK_fe0ac2c8c56a3c7bf0655aaefae"`,
    );
    await queryRunner.query(`DROP TABLE "catalog_service_components"`);
    await queryRunner.query(`DROP TABLE "catalog_services"`);
    await queryRunner.query(`DROP TABLE "catalog_products"`);
  }
}
