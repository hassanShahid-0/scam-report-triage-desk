import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Initial schema: 8 entities + report_indicators join table, enums, unique/check
 * constraints, foreign keys (RESTRICT / CASCADE / SET NULL) and filter indexes.
 * Generated with `npm run migration:generate` and reviewed by hand.
 */

export class InitialSchema1797057078497 implements MigrationInterface {
  name = 'InitialSchema1797057078497';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // pg_trgm powers the optional description-similarity signal (trusted extension, PG13+).
    await queryRunner.query(`CREATE EXTENSION IF NOT EXISTS pg_trgm`);
    // Sequences behind SRD-2026-000123 and CASE-2026-0042 (safe under concurrency).
    await queryRunner.query(`CREATE SEQUENCE IF NOT EXISTS report_ref_seq START 1`);
    await queryRunner.query(`CREATE SEQUENCE IF NOT EXISTS case_ref_seq START 1`);
    await queryRunner.query(
      `CREATE TYPE "public"."action_type_enum" AS ENUM('ACCOUNT_FREEZE_REQUESTED', 'ESCALATED_TO_POLICE', 'ESCALATED_TO_BANK', 'PLATFORM_TAKEDOWN_REQUESTED', 'VICTIM_CONTACTED', 'ADVISORY_ISSUED')`,
    );
    await queryRunner.query(`CREATE TYPE "public"."action_status_enum" AS ENUM('PENDING', 'DONE')`);
    await queryRunner.query(
      `CREATE TABLE "actions" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "caseId" uuid NOT NULL, "type" "public"."action_type_enum" NOT NULL, "status" "public"."action_status_enum" NOT NULL DEFAULT 'PENDING', "note" text NOT NULL, "visibleToReporter" boolean NOT NULL DEFAULT false, "performedById" uuid NOT NULL, "completedAt" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_7bfb822f56be449c0b8adbf83cf" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(`CREATE INDEX "IDX_actions_case_id" ON "actions" ("caseId") `);
    await queryRunner.query(
      `CREATE TYPE "public"."audit_action_enum" AS ENUM('CREATE', 'UPDATE', 'DELETE')`,
    );
    await queryRunner.query(
      `CREATE TABLE "audit_logs" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "actorId" uuid, "actorRole" character varying(20), "action" "public"."audit_action_enum" NOT NULL, "entityType" character varying(40) NOT NULL, "entityId" uuid NOT NULL, "summary" text NOT NULL, "changes" jsonb, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_1bb179d048bbc581caa3b013439" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(`CREATE INDEX "IDX_audit_logs_actor_id" ON "audit_logs" ("actorId") `);
    await queryRunner.query(
      `CREATE INDEX "IDX_audit_logs_created_at" ON "audit_logs" ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_audit_logs_entity" ON "audit_logs" ("entityType", "entityId") `,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."case_severity_enum" AS ENUM('LOW', 'MEDIUM', 'HIGH', 'CRITICAL')`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."case_status_enum" AS ENUM('OPEN', 'INVESTIGATING', 'ESCALATED', 'RESOLVED', 'CLOSED')`,
    );
    await queryRunner.query(
      `CREATE TABLE "cases" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "caseNumber" character varying(20) NOT NULL, "title" character varying(150) NOT NULL, "summary" text, "severity" "public"."case_severity_enum" NOT NULL DEFAULT 'MEDIUM', "status" "public"."case_status_enum" NOT NULL DEFAULT 'OPEN', "assignedOfficerId" uuid NOT NULL, "createdById" uuid NOT NULL, CONSTRAINT "PK_264acb3048c240fb89aa34626db" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_cases_case_number" ON "cases" ("caseNumber") `,
    );
    await queryRunner.query(`CREATE INDEX "IDX_cases_severity" ON "cases" ("severity") `);
    await queryRunner.query(`CREATE INDEX "IDX_cases_status" ON "cases" ("status") `);
    await queryRunner.query(
      `CREATE TYPE "public"."indicator_type_enum" AS ENUM('PHONE', 'BANK_ACCOUNT', 'WALLET', 'URL', 'EMAIL', 'SOCIAL_HANDLE')`,
    );
    await queryRunner.query(
      `CREATE TABLE "indicators" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "type" "public"."indicator_type_enum" NOT NULL, "normalizedValue" character varying(255) NOT NULL, "maskedValue" character varying(255) NOT NULL, CONSTRAINT "UQ_indicators_type_value" UNIQUE ("type", "normalizedValue"), CONSTRAINT "PK_6e24383c110600564187e92042e" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_indicators_normalized_value" ON "indicators" ("normalizedValue") `,
    );
    await queryRunner.query(
      `CREATE TABLE "evidence" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "reportId" uuid NOT NULL, "uploadedById" uuid NOT NULL, "originalName" character varying(255) NOT NULL, "storedName" character varying(255) NOT NULL, "url" character varying(500), "mimeType" character varying(100) NOT NULL, "sizeBytes" integer NOT NULL, CONSTRAINT "PK_b864cb5d49854f89917fc0b44b9" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(`CREATE INDEX "IDX_evidence_report_id" ON "evidence" ("reportId") `);
    await queryRunner.query(
      `CREATE TYPE "public"."contact_method_enum" AS ENUM('CALL', 'SMS', 'WHATSAPP', 'EMAIL', 'SOCIAL', 'WEBSITE', 'OTHER')`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."report_status_enum" AS ENUM('SUBMITTED', 'UNDER_REVIEW', 'LINKED', 'CLOSED', 'REJECTED')`,
    );
    await queryRunner.query(
      `CREATE TABLE "reports" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "referenceNo" character varying(20) NOT NULL, "reporterId" uuid NOT NULL, "scamTypeId" uuid NOT NULL, "title" character varying(120) NOT NULL, "description" text NOT NULL, "incidentDate" date NOT NULL, "contactMethod" "public"."contact_method_enum" NOT NULL, "amountLost" numeric(12,2) NOT NULL DEFAULT '0', "status" "public"."report_status_enum" NOT NULL DEFAULT 'SUBMITTED', "flagged" boolean NOT NULL DEFAULT false, "matchScore" integer NOT NULL DEFAULT '0', "suggestedCaseId" uuid, "caseId" uuid, "statusReason" text, "officerNotes" text, "deletedAt" TIMESTAMP WITH TIME ZONE, CONSTRAINT "CHK_reports_match_score" CHECK ("matchScore" BETWEEN 0 AND 100), CONSTRAINT "CHK_reports_amount_lost" CHECK ("amountLost" >= 0), CONSTRAINT "PK_d9013193989303580053c0b5ef6" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_reports_reference_no" ON "reports" ("referenceNo") `,
    );
    await queryRunner.query(`CREATE INDEX "IDX_reports_reporter_id" ON "reports" ("reporterId") `);
    await queryRunner.query(`CREATE INDEX "IDX_reports_scam_type_id" ON "reports" ("scamTypeId") `);
    await queryRunner.query(`CREATE INDEX "IDX_reports_status" ON "reports" ("status") `);
    await queryRunner.query(`CREATE INDEX "IDX_reports_case_id" ON "reports" ("caseId") `);
    await queryRunner.query(`CREATE INDEX "IDX_reports_created_at" ON "reports" ("createdAt") `);
    await queryRunner.query(
      `CREATE TYPE "public"."risk_level_enum" AS ENUM('LOW', 'MEDIUM', 'HIGH')`,
    );
    await queryRunner.query(
      `CREATE TABLE "scam_types" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "name" character varying(80) NOT NULL, "description" text, "riskLevel" "public"."risk_level_enum" NOT NULL DEFAULT 'MEDIUM', "isActive" boolean NOT NULL DEFAULT true, CONSTRAINT "PK_84b089ef4a2793e9f631edb76c4" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(`CREATE UNIQUE INDEX "UQ_scam_types_name" ON "scam_types" ("name") `);
    await queryRunner.query(`CREATE TYPE "public"."user_role_enum" AS ENUM('REPORTER', 'OFFICER')`);
    await queryRunner.query(
      `CREATE TABLE "users" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "fullName" character varying(100) NOT NULL, "email" character varying(160) NOT NULL, "passwordHash" character varying NOT NULL, "role" "public"."user_role_enum" NOT NULL DEFAULT 'REPORTER', "tokenVersion" integer NOT NULL DEFAULT '0', "isActive" boolean NOT NULL DEFAULT true, CONSTRAINT "PK_a3ffb1c0c8416b9fc6f907b7433" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(`CREATE UNIQUE INDEX "UQ_users_email" ON "users" ("email") `);
    await queryRunner.query(
      `CREATE TABLE "report_indicators" ("reportId" uuid NOT NULL, "indicatorId" uuid NOT NULL, CONSTRAINT "PK_6cc927ddd8a6b6d18c4f8c0b71e" PRIMARY KEY ("reportId", "indicatorId"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_8203a42c927ee406e0f4767178" ON "report_indicators" ("reportId") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_4170db452a1b72713977a8211a" ON "report_indicators" ("indicatorId") `,
    );
    await queryRunner.query(
      `ALTER TABLE "actions" ADD CONSTRAINT "FK_1384688ce94e4402fad74db7dd1" FOREIGN KEY ("caseId") REFERENCES "cases"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "actions" ADD CONSTRAINT "FK_10a55e4fa2eb7d7fd0baad0e7ac" FOREIGN KEY ("performedById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "audit_logs" ADD CONSTRAINT "FK_2dc33f7f3c22e2e7badafca1d12" FOREIGN KEY ("actorId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "cases" ADD CONSTRAINT "FK_5a218071835a066f9262b77212d" FOREIGN KEY ("assignedOfficerId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "cases" ADD CONSTRAINT "FK_5983985ad937d07488a0445cf04" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "evidence" ADD CONSTRAINT "FK_6d74345ffc9c4a862415fb8b386" FOREIGN KEY ("reportId") REFERENCES "reports"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "evidence" ADD CONSTRAINT "FK_d4e8f68b3d968ae779f99df7b58" FOREIGN KEY ("uploadedById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "reports" ADD CONSTRAINT "FK_4353be8309ce86650def2f8572d" FOREIGN KEY ("reporterId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "reports" ADD CONSTRAINT "FK_d40a9940d43edfc25300dd70f01" FOREIGN KEY ("scamTypeId") REFERENCES "scam_types"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "reports" ADD CONSTRAINT "FK_c51afc98fddeffa6e08f963d8d4" FOREIGN KEY ("suggestedCaseId") REFERENCES "cases"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "reports" ADD CONSTRAINT "FK_e5e37e02fed27b7b0821af71681" FOREIGN KEY ("caseId") REFERENCES "cases"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "report_indicators" ADD CONSTRAINT "FK_8203a42c927ee406e0f47671785" FOREIGN KEY ("reportId") REFERENCES "reports"("id") ON DELETE CASCADE ON UPDATE CASCADE`,
    );
    await queryRunner.query(
      `ALTER TABLE "report_indicators" ADD CONSTRAINT "FK_4170db452a1b72713977a8211a5" FOREIGN KEY ("indicatorId") REFERENCES "indicators"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP SEQUENCE IF EXISTS case_ref_seq`);
    await queryRunner.query(`DROP SEQUENCE IF EXISTS report_ref_seq`);
    await queryRunner.query(
      `ALTER TABLE "report_indicators" DROP CONSTRAINT "FK_4170db452a1b72713977a8211a5"`,
    );
    await queryRunner.query(
      `ALTER TABLE "report_indicators" DROP CONSTRAINT "FK_8203a42c927ee406e0f47671785"`,
    );
    await queryRunner.query(
      `ALTER TABLE "reports" DROP CONSTRAINT "FK_e5e37e02fed27b7b0821af71681"`,
    );
    await queryRunner.query(
      `ALTER TABLE "reports" DROP CONSTRAINT "FK_c51afc98fddeffa6e08f963d8d4"`,
    );
    await queryRunner.query(
      `ALTER TABLE "reports" DROP CONSTRAINT "FK_d40a9940d43edfc25300dd70f01"`,
    );
    await queryRunner.query(
      `ALTER TABLE "reports" DROP CONSTRAINT "FK_4353be8309ce86650def2f8572d"`,
    );
    await queryRunner.query(
      `ALTER TABLE "evidence" DROP CONSTRAINT "FK_d4e8f68b3d968ae779f99df7b58"`,
    );
    await queryRunner.query(
      `ALTER TABLE "evidence" DROP CONSTRAINT "FK_6d74345ffc9c4a862415fb8b386"`,
    );
    await queryRunner.query(`ALTER TABLE "cases" DROP CONSTRAINT "FK_5983985ad937d07488a0445cf04"`);
    await queryRunner.query(`ALTER TABLE "cases" DROP CONSTRAINT "FK_5a218071835a066f9262b77212d"`);
    await queryRunner.query(
      `ALTER TABLE "audit_logs" DROP CONSTRAINT "FK_2dc33f7f3c22e2e7badafca1d12"`,
    );
    await queryRunner.query(
      `ALTER TABLE "actions" DROP CONSTRAINT "FK_10a55e4fa2eb7d7fd0baad0e7ac"`,
    );
    await queryRunner.query(
      `ALTER TABLE "actions" DROP CONSTRAINT "FK_1384688ce94e4402fad74db7dd1"`,
    );
    await queryRunner.query(`DROP INDEX "public"."IDX_4170db452a1b72713977a8211a"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_8203a42c927ee406e0f4767178"`);
    await queryRunner.query(`DROP TABLE "report_indicators"`);
    await queryRunner.query(`DROP INDEX "public"."UQ_users_email"`);
    await queryRunner.query(`DROP TABLE "users"`);
    await queryRunner.query(`DROP TYPE "public"."user_role_enum"`);
    await queryRunner.query(`DROP INDEX "public"."UQ_scam_types_name"`);
    await queryRunner.query(`DROP TABLE "scam_types"`);
    await queryRunner.query(`DROP TYPE "public"."risk_level_enum"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_reports_created_at"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_reports_case_id"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_reports_status"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_reports_scam_type_id"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_reports_reporter_id"`);
    await queryRunner.query(`DROP INDEX "public"."UQ_reports_reference_no"`);
    await queryRunner.query(`DROP TABLE "reports"`);
    await queryRunner.query(`DROP TYPE "public"."report_status_enum"`);
    await queryRunner.query(`DROP TYPE "public"."contact_method_enum"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_evidence_report_id"`);
    await queryRunner.query(`DROP TABLE "evidence"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_indicators_normalized_value"`);
    await queryRunner.query(`DROP TABLE "indicators"`);
    await queryRunner.query(`DROP TYPE "public"."indicator_type_enum"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_cases_status"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_cases_severity"`);
    await queryRunner.query(`DROP INDEX "public"."UQ_cases_case_number"`);
    await queryRunner.query(`DROP TABLE "cases"`);
    await queryRunner.query(`DROP TYPE "public"."case_status_enum"`);
    await queryRunner.query(`DROP TYPE "public"."case_severity_enum"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_audit_logs_entity"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_audit_logs_created_at"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_audit_logs_actor_id"`);
    await queryRunner.query(`DROP TABLE "audit_logs"`);
    await queryRunner.query(`DROP TYPE "public"."audit_action_enum"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_actions_case_id"`);
    await queryRunner.query(`DROP TABLE "actions"`);
    await queryRunner.query(`DROP TYPE "public"."action_status_enum"`);
    await queryRunner.query(`DROP TYPE "public"."action_type_enum"`);
  }
}
