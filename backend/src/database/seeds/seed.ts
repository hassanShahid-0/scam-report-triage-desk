/* eslint-disable no-console */
import 'reflect-metadata';
import * as dotenv from 'dotenv';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcryptjs';
import { DataSource, EntityManager } from 'typeorm';
import { CaseAction } from '../../actions/action.entity';
import { AuditLog } from '../../audit/audit-log.entity';
import { snapshotChanges } from '../../audit/audit.util';
import { Case } from '../../cases/entities/case.entity';
import { ActionStatus, AuditAction, CaseStatus, ReportStatus, Role } from '../../common/enums';
import { buildTypeOrmOptions } from '../../config/typeorm.config';
import { IndicatorsService } from '../../indicators/indicators.service';
import { MatchingService } from '../../indicators/matching.service';
import { Report } from '../../reports/entities/report.entity';
import { ScamType } from '../../scam-types/scam-type.entity';
import { User } from '../../users/user.entity';
import { CASES, OFFICERS, REPORTERS, REPORTS, SCAM_TYPES } from './seed-data';

dotenv.config();

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/**
 * Seed script - the ONLY way officer accounts are created (no API endpoint does it).
 *   npm run seed          -> seeds an empty database, does nothing if users exist
 *   npm run seed:reset    -> wipes all data first, then seeds
 */
async function main(): Promise<void> {
  const reset = process.argv.includes('--reset');
  const dataSource = new DataSource(buildTypeOrmOptions(process.env));
  await dataSource.initialize();

  try {
    // Skip only when the demo data is already loaded (other users, e.g. from the e2e test, are fine).
    const alreadySeeded = await dataSource
      .getRepository(User)
      .exists({ where: { email: OFFICERS[0].email } });
    if (alreadySeeded && !reset) {
      console.log(
        'Demo data is already loaded - skipping seed (use "npm run seed:reset" to start over).',
      );
      return;
    }
    if (reset) {
      console.log('Resetting all data...');
      await dataSource.query(
        `TRUNCATE audit_logs, actions, evidence, report_indicators, indicators, reports, cases, scam_types, users RESTART IDENTITY CASCADE`,
      );
      await dataSource.query(`ALTER SEQUENCE report_ref_seq RESTART WITH 1`);
      await dataSource.query(`ALTER SEQUENCE case_ref_seq RESTART WITH 1`);
    }

    const config = new ConfigService({
      DEFAULT_COUNTRY_CODE: process.env.DEFAULT_COUNTRY_CODE ?? '92',
      MATCH_USE_TRGM: process.env.MATCH_USE_TRGM !== 'false',
    });
    const indicators = new IndicatorsService(config);
    const matching = new MatchingService(dataSource, config);
    await matching.onModuleInit();

    await dataSource.transaction(async (m) => {
      const now = Date.now();
      const password = process.env.SEED_DEMO_PASSWORD || 'Demo@1234';
      const hash = await bcrypt.hash(password, Number(process.env.BCRYPT_ROUNDS ?? 10));
      const at = (ms: number) => new Date(Math.min(ms, now - 60_000));

      const audit = (
        actor: User | null,
        action: AuditAction,
        entityType: string,
        entityId: string,
        summary: string,
        changes: Record<string, unknown> | null,
        when: Date,
      ) =>
        m.getRepository(AuditLog).insert({
          actorId: actor?.id ?? null,
          actorRole: actor?.role ?? 'SYSTEM',
          action,
          entityType,
          entityId,
          summary,
          changes: changes as never,
          createdAt: when,
        });

      // ---------------- users
      const mkUser = (u: { fullName: string; email: string }, role: Role, daysAgo: number) =>
        m.save(
          m.create(User, {
            ...u,
            passwordHash: hash,
            role,
            createdAt: at(now - daysAgo * DAY),
            updatedAt: at(now - daysAgo * DAY),
          }),
        );
      const officers: User[] = [];
      for (const o of OFFICERS) officers.push(await mkUser(o, Role.OFFICER, 90));
      const reporters: User[] = [];
      for (const [i, r] of REPORTERS.entries())
        reporters.push(await mkUser(r, Role.REPORTER, 85 - i * 3));

      // ---------------- scam types
      const types: ScamType[] = [];
      for (const t of SCAM_TYPES) {
        const type = await m.save(
          m.create(ScamType, {
            ...t,
            createdAt: at(now - 89 * DAY),
            updatedAt: at(now - 89 * DAY),
          }),
        );
        types.push(type);
        await audit(
          officers[0],
          AuditAction.CREATE,
          'ScamType',
          type.id,
          `${officers[0].fullName} created scam type "${type.name}"`,
          snapshotChanges('ScamType', { ...type }),
          at(now - 89 * DAY),
        );
      }

      // ---------------- reports (chronological, so matching sees earlier reports)
      const byKey = new Map<string, Report>();
      const ordered = [...REPORTS].sort((a, b) => b.daysAgo - a.daysAgo);
      for (const [i, def] of ordered.entries()) {
        const created = at(now - def.daysAgo * DAY + (i % 5) * HOUR);
        const incident = new Date(created.getTime() - (1 + (i % 3)) * DAY)
          .toISOString()
          .slice(0, 10);
        const prepared = indicators.prepare(
          def.indicators.map(([type, value]) => ({ type, value })),
        );
        const rows = await indicators.findOrCreate(m, prepared);
        const [{ n }] = await m.query(`SELECT nextval('report_ref_seq') AS n`);
        const reporter = reporters[def.reporter];
        const report = m.create(Report, {
          referenceNo: `SRD-${created.getFullYear()}-${String(n).padStart(6, '0')}`,
          reporterId: reporter.id,
          scamTypeId: types[def.scamType].id,
          title: def.title,
          description: def.description,
          incidentDate: incident,
          contactMethod: def.contactMethod,
          amountLost: def.amountLost,
          status: ReportStatus.SUBMITTED,
          createdAt: created,
          updatedAt: created,
        });
        report.indicators = rows;
        await m.save(report);
        const match = await matching.applySnapshot(m, report);
        await audit(
          reporter,
          AuditAction.CREATE,
          'Report',
          report.id,
          `${reporter.fullName} submitted ${report.referenceNo}` +
            (report.flagged
              ? ` (flagged: matches ${match.candidates.length} report(s), score ${match.score})`
              : ''),
          snapshotChanges('Report', {
            ...report,
            indicators: rows.map((r) => `${r.type} ${r.maskedValue}`),
          }),
          created,
        );
        byKey.set(def.key, report);

        if (def.triage) {
          const officer = officers[i % 2];
          const when = at(created.getTime() + 20 * HOUR);
          const steps: ReportStatus[] =
            def.triage.status === 'CLOSED'
              ? [ReportStatus.UNDER_REVIEW, ReportStatus.CLOSED]
              : [def.triage.status as ReportStatus];
          let prev = ReportStatus.SUBMITTED;
          for (const [k, step] of steps.entries()) {
            const reason =
              step === ReportStatus.REJECTED || step === ReportStatus.CLOSED
                ? (def.triage.reason ?? null)
                : null;
            await m.update(
              Report,
              { id: report.id },
              {
                status: step,
                statusReason: reason ?? report.statusReason,
                officerNotes: def.triage.notes ?? report.officerNotes,
              },
            );
            await audit(
              officer,
              AuditAction.UPDATE,
              'Report',
              report.id,
              `${officer.fullName} moved ${report.referenceNo} from ${prev} to ${step}`,
              {
                status: { old: prev, new: step },
                ...(reason ? { statusReason: { old: null, new: reason } } : {}),
              },
              at(when.getTime() + k * 6 * HOUR),
            );
            prev = step;
          }
        }
      }

      // ---------------- cases, links, actions, lifecycle
      for (const def of CASES) {
        const officer = officers[def.officer];
        const linked = def.reports.map((k) => byKey.get(k) as Report);
        const last = Math.max(...linked.map((r) => r.createdAt.getTime()));
        let clock = last + 18 * HOUR;
        const tick = (hours: number) => at((clock += hours * HOUR));

        const [{ n }] = await m.query(`SELECT nextval('case_ref_seq') AS n`);
        const created = tick(0);
        const entity = await m.save(
          m.create(Case, {
            caseNumber: `CASE-${created.getFullYear()}-${String(n).padStart(4, '0')}`,
            title: def.title,
            summary: def.summary,
            severity: def.severity,
            status: CaseStatus.OPEN,
            assignedOfficerId: officer.id,
            createdById: officer.id,
            createdAt: created,
            updatedAt: created,
          }),
        );
        await audit(
          officer,
          AuditAction.CREATE,
          'Case',
          entity.id,
          `${officer.fullName} opened ${entity.caseNumber} "${entity.title}" (${entity.severity})`,
          snapshotChanges('Case', { ...entity }),
          created,
        );

        for (const report of linked) {
          const current = await m.findOneByOrFail(Report, { id: report.id });
          const when = tick(1);
          await m.update(
            Report,
            { id: report.id },
            { caseId: entity.id, status: ReportStatus.LINKED, suggestedCaseId: null },
          );
          await audit(
            officer,
            AuditAction.UPDATE,
            'Report',
            report.id,
            `${officer.fullName} linked ${report.referenceNo} to ${entity.caseNumber}`,
            {
              caseId: { old: null, new: entity.id },
              status: { old: current.status, new: ReportStatus.LINKED },
            },
            when,
          );
          await audit(
            officer,
            AuditAction.UPDATE,
            'Case',
            entity.id,
            `${officer.fullName} added ${report.referenceNo} to ${entity.caseNumber}`,
            { reportId: { old: null, new: report.id } },
            when,
          );
        }

        const pathBeforeActions = def.statusPath.slice(0, 1);
        const pathAfterActions = def.statusPath.slice(1);
        let status = CaseStatus.OPEN;
        const move = async (to: CaseStatus) => {
          const when = tick(10);
          await m.update(Case, { id: entity.id }, { status: to, updatedAt: when });
          await audit(
            officer,
            AuditAction.UPDATE,
            'Case',
            entity.id,
            `${officer.fullName} moved ${entity.caseNumber} from ${status} to ${to}`,
            { status: { old: status, new: to } },
            when,
          );
          if (to === CaseStatus.CLOSED) {
            for (const report of linked) {
              const reason = `Case ${entity.caseNumber} was closed`;
              await m.update(
                Report,
                { id: report.id },
                { status: ReportStatus.CLOSED, statusReason: reason },
              );
              await audit(
                officer,
                AuditAction.UPDATE,
                'Report',
                report.id,
                `System closed ${report.referenceNo} because ${entity.caseNumber} was closed`,
                {
                  status: { old: ReportStatus.LINKED, new: ReportStatus.CLOSED },
                  statusReason: { old: null, new: reason },
                },
                when,
              );
            }
          }
          status = to;
        };
        for (const to of pathBeforeActions) await move(to);
        for (const a of def.actions) {
          const when = tick(14);
          const action = await m.save(
            m.create(CaseAction, {
              caseId: entity.id,
              type: a.type,
              status: a.status,
              note: a.note,
              visibleToReporter: a.visibleToReporter,
              performedById: officer.id,
              completedAt: a.status === ActionStatus.DONE ? at(when.getTime() + 4 * HOUR) : null,
              createdAt: when,
              updatedAt: when,
            }),
          );
          await audit(
            officer,
            AuditAction.CREATE,
            'CaseAction',
            action.id,
            `${officer.fullName} added ${action.type} (${action.status}) to ${entity.caseNumber}`,
            snapshotChanges('CaseAction', { ...action }),
            when,
          );
        }
        for (const to of pathAfterActions) await move(to);
      }

      // Refresh snapshots of unlinked reports so suggestedCaseId points at the new cases.
      const open = await m.find(Report, {
        where: [{ status: ReportStatus.SUBMITTED }, { status: ReportStatus.UNDER_REVIEW }],
        relations: { indicators: true },
      });
      for (const report of open) await refresh(m, matching, report);
    });

    const counts = await Promise.all(
      ['users', 'scam_types', 'reports', 'indicators', 'cases', 'actions', 'audit_logs'].map(
        async (t) => {
          const [{ c }] = await dataSource.query(`SELECT COUNT(*)::int AS c FROM ${t}`);
          return `${t}=${c}`;
        },
      ),
    );
    console.log(`Seed complete: ${counts.join(', ')}`);
    console.log(`Demo accounts (password "${process.env.SEED_DEMO_PASSWORD || 'Demo@1234'}"):`);
    console.log(`  officers : ${OFFICERS.map((o) => o.email).join(', ')}`);
    console.log(`  reporters: ${REPORTERS.map((r) => r.email).join(', ')}`);
  } finally {
    await dataSource.destroy();
  }
}

async function refresh(m: EntityManager, matching: MatchingService, report: Report): Promise<void> {
  const summary = await matching.findMatches(m, report);
  await m.update(
    Report,
    { id: report.id },
    {
      matchScore: Math.max(report.matchScore, summary.score),
      flagged: report.flagged || summary.score >= 20,
      suggestedCaseId: summary.suggestedCaseId,
    },
  );
}

main().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
