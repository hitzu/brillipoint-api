import { MigrationInterface, QueryRunner } from "typeorm";

export class AddSessionNumber1796900000000 implements MigrationInterface {
    name = 'AddSessionNumber1796900000000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "sessions" ADD "session_number" integer`);
        await queryRunner.query(`CREATE INDEX "IDX_sessions_event_id_session_number" ON "sessions" ("event_id", "session_number") `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP INDEX "public"."IDX_sessions_event_id_session_number"`);
        await queryRunner.query(`ALTER TABLE "sessions" DROP COLUMN "session_number"`);
    }

}
