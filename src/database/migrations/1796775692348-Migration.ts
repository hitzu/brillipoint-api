import { MigrationInterface, QueryRunner } from "typeorm";

export class Migration1796775692348 implements MigrationInterface {
    name = 'Migration1796775692348'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TYPE "public"."events_gallery_visibility_enum" AS ENUM('private', 'public')`);
        await queryRunner.query(`ALTER TABLE "events" ADD "gallery_visibility" "public"."events_gallery_visibility_enum" NOT NULL DEFAULT 'private'`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "events" DROP COLUMN "gallery_visibility"`);
        await queryRunner.query(`DROP TYPE "public"."events_gallery_visibility_enum"`);
    }

}
