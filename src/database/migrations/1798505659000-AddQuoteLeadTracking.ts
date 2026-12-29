import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddQuoteLeadTracking1798505659000 implements MigrationInterface {
  name = 'AddQuoteLeadTracking1798505659000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TYPE "public"."quote_follow_up_reason" AS ENUM('price', 'other_service', 'date', 'comparing', 'no_answer', 'other')`,
    );
    await queryRunner.query(
      `CREATE TABLE "quote_follow_ups" ("id" SERIAL NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "quote_id" integer NOT NULL, "reason" "public"."quote_follow_up_reason" NOT NULL, "comment" text, "author_id" integer NOT NULL, CONSTRAINT "PK_9eebfa4b064a142ee6acfc1f2e2" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_quote_follow_ups_quote" ON "quote_follow_ups" ("quote_id") `,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."quote_lead_source" AS ENUM('facebook', 'instagram', 'bodas_com', 'referral', 'past_event', 'expo', 'other')`,
    );
    await queryRunner.query(
      `ALTER TABLE "quotes" ADD "lead_source" "public"."quote_lead_source"`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."contract_lead_source" AS ENUM('facebook', 'instagram', 'bodas_com', 'referral', 'past_event', 'expo', 'other')`,
    );
    await queryRunner.query(
      `ALTER TABLE "contracts" ADD "lead_source" "public"."contract_lead_source"`,
    );
    await queryRunner.query(
      `ALTER TABLE "quote_follow_ups" ADD CONSTRAINT "FK_feca39eceeb3f79f32fc54aa07a" FOREIGN KEY ("quote_id") REFERENCES "quotes"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "quote_follow_ups" ADD CONSTRAINT "FK_c8f0285e2479b7ff51b0581d629" FOREIGN KEY ("author_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "quote_follow_ups" DROP CONSTRAINT "FK_c8f0285e2479b7ff51b0581d629"`,
    );
    await queryRunner.query(
      `ALTER TABLE "quote_follow_ups" DROP CONSTRAINT "FK_feca39eceeb3f79f32fc54aa07a"`,
    );
    await queryRunner.query(
      `ALTER TABLE "contracts" DROP COLUMN "lead_source"`,
    );
    await queryRunner.query(`DROP TYPE "public"."contract_lead_source"`);
    await queryRunner.query(`ALTER TABLE "quotes" DROP COLUMN "lead_source"`);
    await queryRunner.query(`DROP TYPE "public"."quote_lead_source"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_quote_follow_ups_quote"`);
    await queryRunner.query(`DROP TABLE "quote_follow_ups"`);
    await queryRunner.query(`DROP TYPE "public"."quote_follow_up_reason"`);
  }
}
