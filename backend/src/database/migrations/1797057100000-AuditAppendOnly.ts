import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Makes audit_logs append-only at the database level: any UPDATE or DELETE is
 * rejected by a trigger. The only allowed update is the FK action
 * "actorId SET NULL" when a user row is removed. (TRUNCATE, used only by the
 * seed --reset command, is not a row-level operation.)
 */
export class AuditAppendOnly1797057100000 implements MigrationInterface {
  name = 'AuditAppendOnly1797057100000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE OR REPLACE FUNCTION audit_logs_append_only() RETURNS trigger AS $$
      BEGIN
        IF TG_OP = 'UPDATE'
           AND NEW."actorId" IS NULL AND OLD."actorId" IS NOT NULL
           AND NEW."action" = OLD."action" AND NEW."entityType" = OLD."entityType"
           AND NEW."entityId" = OLD."entityId" AND NEW."summary" = OLD."summary"
           AND NEW."changes" IS NOT DISTINCT FROM OLD."changes"
           AND NEW."createdAt" = OLD."createdAt" THEN
          RETURN NEW;
        END IF;
        RAISE EXCEPTION 'audit_logs is append-only (% is not allowed)', TG_OP;
      END;
      $$ LANGUAGE plpgsql`);
    await queryRunner.query(`
      CREATE TRIGGER trg_audit_logs_append_only
      BEFORE UPDATE OR DELETE ON audit_logs
      FOR EACH ROW EXECUTE FUNCTION audit_logs_append_only()`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TRIGGER IF EXISTS trg_audit_logs_append_only ON audit_logs`);
    await queryRunner.query(`DROP FUNCTION IF EXISTS audit_logs_append_only()`);
  }
}
