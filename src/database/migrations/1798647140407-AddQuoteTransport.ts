import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddQuoteTransport1798647140407 implements MigrationInterface {
  name = 'AddQuoteTransport1798647140407';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TYPE "public"."quote_transport_status" AS ENUM('included', 'pending_quote', 'quoted')`,
    );
    await queryRunner.query(
      `ALTER TABLE "quotes" ADD "transport_status" "public"."quote_transport_status" NOT NULL DEFAULT 'pending_quote'`,
    );
    await queryRunner.query(
      `ALTER TABLE "quotes" ADD "transport_amount" numeric(18,2)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "quotes" DROP COLUMN "transport_amount"`,
    );
    await queryRunner.query(
      `ALTER TABLE "quotes" DROP COLUMN "transport_status"`,
    );
    await queryRunner.query(`DROP TYPE "public"."quote_transport_status"`);
  }
}
