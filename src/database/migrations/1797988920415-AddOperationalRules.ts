import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddOperationalRules1797988920415 implements MigrationInterface {
  name = 'AddOperationalRules1797988920415';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "operational_rule_brands" ("id" SERIAL NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "rule_id" integer NOT NULL, "brand_id" integer NOT NULL, CONSTRAINT "UQ_7cfb06b43791a9e532210492859" UNIQUE ("rule_id", "brand_id"), CONSTRAINT "PK_d61daa12d231cd19bc8b8e2eb81" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "operational_rule_categories" ("id" SERIAL NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "name" text NOT NULL, "active" boolean NOT NULL DEFAULT true, CONSTRAINT "PK_a25a0193e4d25e8f990785e5d7f" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "operational_rule_products" ("id" SERIAL NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "rule_id" integer NOT NULL, "product_id" integer NOT NULL, CONSTRAINT "UQ_c5dddeacc24077924fda4c96d76" UNIQUE ("rule_id", "product_id"), CONSTRAINT "PK_f229def0bf9c94f73e95cbf206f" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "operational_rules" ("id" SERIAL NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "title" text NOT NULL, "content" text NOT NULL, "example" text, "summary" text, "category_id" integer NOT NULL, "modality" text NOT NULL, "active" boolean NOT NULL DEFAULT true, CONSTRAINT "chk_operational_rule_modality" CHECK ("modality" IN ('global', 'specific')), CONSTRAINT "PK_3950103975f50ce50f6ed665fd2" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "operational_rule_services" ("id" SERIAL NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "rule_id" integer NOT NULL, "service_id" integer NOT NULL, CONSTRAINT "UQ_6709ab1bdcd69a789e7b2c27bb7" UNIQUE ("rule_id", "service_id"), CONSTRAINT "PK_325cb50ce578aeb25704a2e7253" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "operational_rule_group_items" ("id" SERIAL NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "group_id" integer NOT NULL, "rule_id" integer NOT NULL, CONSTRAINT "UQ_554353abe62ae81139c08efebb0" UNIQUE ("group_id", "rule_id"), CONSTRAINT "PK_add0a4353112b3e23af8cce76c6" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "operational_rule_groups" ("id" SERIAL NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "name" text NOT NULL, "active" boolean NOT NULL DEFAULT true, CONSTRAINT "PK_d3d0de85eb369086e0aa97201a4" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `ALTER TABLE "operational_rule_brands" ADD CONSTRAINT "FK_6fa2a098620a75dbce282d17c1e" FOREIGN KEY ("rule_id") REFERENCES "operational_rules"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "operational_rule_brands" ADD CONSTRAINT "FK_ac64751ca7f0d8d5af648d50acc" FOREIGN KEY ("brand_id") REFERENCES "brands"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "operational_rule_products" ADD CONSTRAINT "FK_1875b7e8e62be1bae04049f4304" FOREIGN KEY ("rule_id") REFERENCES "operational_rules"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "operational_rule_products" ADD CONSTRAINT "FK_6dbbf047e69eea5f7b5cd040022" FOREIGN KEY ("product_id") REFERENCES "catalog_products"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "operational_rules" ADD CONSTRAINT "FK_9cc9914bbdb15ccf60609bd42db" FOREIGN KEY ("category_id") REFERENCES "operational_rule_categories"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "operational_rule_services" ADD CONSTRAINT "FK_7a40af10e314711f1b2a4b43571" FOREIGN KEY ("rule_id") REFERENCES "operational_rules"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "operational_rule_services" ADD CONSTRAINT "FK_dc2a2944972b75f0c728850905b" FOREIGN KEY ("service_id") REFERENCES "catalog_services"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "operational_rule_group_items" ADD CONSTRAINT "FK_d61477bad5ef49361bf87c8c7f4" FOREIGN KEY ("group_id") REFERENCES "operational_rule_groups"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "operational_rule_group_items" ADD CONSTRAINT "FK_093838abade2629db6fa755e659" FOREIGN KEY ("rule_id") REFERENCES "operational_rules"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "operational_rule_group_items" DROP CONSTRAINT "FK_093838abade2629db6fa755e659"`,
    );
    await queryRunner.query(
      `ALTER TABLE "operational_rule_group_items" DROP CONSTRAINT "FK_d61477bad5ef49361bf87c8c7f4"`,
    );
    await queryRunner.query(
      `ALTER TABLE "operational_rule_services" DROP CONSTRAINT "FK_dc2a2944972b75f0c728850905b"`,
    );
    await queryRunner.query(
      `ALTER TABLE "operational_rule_services" DROP CONSTRAINT "FK_7a40af10e314711f1b2a4b43571"`,
    );
    await queryRunner.query(
      `ALTER TABLE "operational_rules" DROP CONSTRAINT "FK_9cc9914bbdb15ccf60609bd42db"`,
    );
    await queryRunner.query(
      `ALTER TABLE "operational_rule_products" DROP CONSTRAINT "FK_6dbbf047e69eea5f7b5cd040022"`,
    );
    await queryRunner.query(
      `ALTER TABLE "operational_rule_products" DROP CONSTRAINT "FK_1875b7e8e62be1bae04049f4304"`,
    );
    await queryRunner.query(
      `ALTER TABLE "operational_rule_brands" DROP CONSTRAINT "FK_ac64751ca7f0d8d5af648d50acc"`,
    );
    await queryRunner.query(
      `ALTER TABLE "operational_rule_brands" DROP CONSTRAINT "FK_6fa2a098620a75dbce282d17c1e"`,
    );
    await queryRunner.query(`DROP TABLE "operational_rule_groups"`);
    await queryRunner.query(`DROP TABLE "operational_rule_group_items"`);
    await queryRunner.query(`DROP TABLE "operational_rule_services"`);
    await queryRunner.query(`DROP TABLE "operational_rules"`);
    await queryRunner.query(`DROP TABLE "operational_rule_products"`);
    await queryRunner.query(`DROP TABLE "operational_rule_categories"`);
    await queryRunner.query(`DROP TABLE "operational_rule_brands"`);
  }
}
