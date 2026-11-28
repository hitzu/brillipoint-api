import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddCatalogMediaPaths1795824000000 implements MigrationInterface {
  name = 'AddCatalogMediaPaths1795824000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('ALTER TABLE "brands" ADD COLUMN "logo_path" text');
    await queryRunner.query(
      'ALTER TABLE "carousels" ADD COLUMN "image_path" text',
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('ALTER TABLE "carousels" DROP COLUMN "image_path"');
    await queryRunner.query('ALTER TABLE "brands" DROP COLUMN "logo_path"');
  }
}
