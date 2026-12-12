import { Injectable } from '@nestjs/common';
import { DataSource, In } from 'typeorm';
import { CaseAction } from '../actions/action.entity';
import { AuditLog } from '../audit/audit-log.entity';
import { Case } from '../cases/entities/case.entity';
import { CaseSeverity, CaseStatus, ReportStatus, Role } from '../common/enums';
import { AuthUser } from '../common/types';
import { Report } from '../reports/entities/report.entity';

const ACTION_LABEL: Record<string, string> = {
  ACCOUNT_FREEZE_REQUESTED: 'Account freeze requested',
  ESCALATED_TO_POLICE: 'Escalated to police',
  ESCALATED_TO_BANK: 'Escalated to bank',
  PLATFORM_TAKEDOWN_REQUESTED: 'Platform takedown requested',
  VICTIM_CONTACTED: 'Victim contacted',
  ADVISORY_ISSUED: 'Advisory issued',
};

/** Read-only aggregation queries (withdrawn reports are excluded everywhere). */
@Injectable()
export class DashboardService {
  constructor(private readonly dataSource: DataSource) {}

  async summary(user: AuthUser) {
    return user.role === Role.OFFICER ? this.officerSummary() : this.reporterSummary(user);
  }

  private async countsByStatus(reporterId?: string) {
    const qb = this.dataSource
      .getRepository(Report)
      .createQueryBuilder('r')
      .select('r.status', 'status')
      .addSelect('COUNT(*)', 'count')
      .addSelect('COALESCE(SUM(r.amountLost), 0)', 'loss')
      .groupBy('r.status');
    if (reporterId) qb.where('r.reporterId = :reporterId', { reporterId });
    const rows: { status: ReportStatus; count: string; loss: string }[] = await qb.getRawMany();
    const counts = Object.fromEntries(Object.values(ReportStatus).map((s) => [s, 0])) as Record<
      ReportStatus,
      number
    >;
    let total = 0;
    let totalLoss = 0;
    rows.forEach((r) => {
      counts[r.status] = Number(r.count);
      total += Number(r.count);
      totalLoss += Number(r.loss);
    });
    return { counts, total, totalLoss };
  }

  private async officerSummary() {
    const reports = this.dataSource.getRepository(Report);
    const { counts, total, totalLoss } = await this.countsByStatus();
    const flaggedCount = await reports.count({ where: { flagged: true } });
    const newlyFlagged = await reports.find({
      where: { flagged: true, status: In([ReportStatus.SUBMITTED, ReportStatus.UNDER_REVIEW]) },
      relations: { scamType: true },
      order: { createdAt: 'DESC' },
      take: 6,
    });
    const newlyFlaggedCount = await reports.count({
      where: { flagged: true, status: In([ReportStatus.SUBMITTED, ReportStatus.UNDER_REVIEW]) },
    });

    const severityRows: { severity: CaseSeverity; count: string }[] = await this.dataSource
      .getRepository(Case)
      .createQueryBuilder('c')
      .select('c.severity', 'severity')
      .addSelect('COUNT(*)', 'count')
      .where('c.status NOT IN (:...done)', { done: [CaseStatus.RESOLVED, CaseStatus.CLOSED] })
      .groupBy('c.severity')
      .getRawMany();
    const openCasesBySeverity = Object.fromEntries(
      Object.values(CaseSeverity).map((s) => [s, 0]),
    ) as Record<CaseSeverity, number>;
    severityRows.forEach((r) => (openCasesBySeverity[r.severity] = Number(r.count)));

    const caseStatusRows: { status: CaseStatus; count: string }[] = await this.dataSource
      .getRepository(Case)
      .createQueryBuilder('c')
      .select('c.status', 'status')
      .addSelect('COUNT(*)', 'count')
      .groupBy('c.status')
      .getRawMany();
    const casesByStatus = Object.fromEntries(
      Object.values(CaseStatus).map((s) => [s, 0]),
    ) as Record<CaseStatus, number>;
    caseStatusRows.forEach((r) => (casesByStatus[r.status] = Number(r.count)));

    const recentActivity = await this.dataSource.getRepository(AuditLog).find({
      relations: { actor: true },
      order: { createdAt: 'DESC' },
      take: 8,
    });

    return {
      role: Role.OFFICER,
      reports: {
        total,
        byStatus: counts,
        flagged: flaggedCount,
        newlyFlagged: newlyFlaggedCount,
        totalLoss,
      },
      cases: {
        open: Object.values(openCasesBySeverity).reduce((a, b) => a + b, 0),
        openBySeverity: openCasesBySeverity,
        byStatus: casesByStatus,
      },
      newlyFlaggedReports: newlyFlagged.map((r) => ({
        id: r.id,
        referenceNo: r.referenceNo,
        title: r.title,
        status: r.status,
        matchScore: r.matchScore,
        amountLost: r.amountLost,
        scamType: r.scamType?.name ?? null,
        createdAt: r.createdAt,
      })),
      recentActivity: recentActivity.map((a) => ({
        id: a.id,
        action: a.action,
        entityType: a.entityType,
        summary: a.summary,
        actor: a.actor?.fullName ?? 'System',
        createdAt: a.createdAt,
      })),
    };
  }

  private async reporterSummary(user: AuthUser) {
    const { counts, total, totalLoss } = await this.countsByStatus(user.id);
    const mine = await this.dataSource.getRepository(Report).find({
      where: { reporterId: user.id },
      select: { id: true, referenceNo: true, title: true, caseId: true },
    });
    const byId = new Map(mine.map((r) => [r.id, r]));
    const updates: {
      at: Date;
      reportId: string;
      referenceNo: string;
      title: string;
      text: string;
    }[] = [];

    if (mine.length) {
      const logs = await this.dataSource.getRepository(AuditLog).find({
        where: { entityType: 'Report', entityId: In(mine.map((r) => r.id)) },
        order: { createdAt: 'DESC' },
        take: 30,
      });
      for (const log of logs) {
        const report = byId.get(log.entityId);
        const status = (log.changes as Record<string, { new: unknown }> | null)?.status?.new;
        if (!report) continue;
        let text: string | null = null;
        if (log.action === 'CREATE') text = 'You submitted this report';
        else if (status === 'LINKED') text = 'Linked to an investigation case';
        else if (status)
          text = `Status changed to ${String(status).replace('_', ' ').toLowerCase()}`;
        if (text)
          updates.push({
            at: log.createdAt,
            reportId: report.id,
            referenceNo: report.referenceNo,
            title: report.title,
            text,
          });
      }
      const caseIds = [...new Set(mine.map((r) => r.caseId).filter((id): id is string => !!id))];
      if (caseIds.length) {
        const actions = await this.dataSource.getRepository(CaseAction).find({
          where: { caseId: In(caseIds), visibleToReporter: true },
          order: { createdAt: 'DESC' },
          take: 20,
        });
        for (const action of actions) {
          for (const report of mine.filter((r) => r.caseId === action.caseId)) {
            updates.push({
              at: action.createdAt,
              reportId: report.id,
              referenceNo: report.referenceNo,
              title: report.title,
              text: `${ACTION_LABEL[action.type] ?? action.type} (${action.status})`,
            });
          }
        }
      }
    }
    updates.sort((a, b) => b.at.getTime() - a.at.getTime());
    return {
      role: Role.REPORTER,
      reports: { total, byStatus: counts, totalLoss },
      latestUpdates: updates.slice(0, 8),
    };
  }

  async hotspots(minReports = 3, weeks = 8) {
    const repeatedIndicators: Record<string, string>[] = await this.dataSource.query(
      `SELECT i.id, i.type, i."normalizedValue" AS value, i."maskedValue",
              COUNT(DISTINCT r.id)::int AS "reportCount",
              COUNT(DISTINCT r."reporterId")::int AS "reporterCount",
              COALESCE(SUM(r."amountLost"), 0)::float AS "totalLoss",
              MAX(r."createdAt") AS "lastSeen"
         FROM indicators i
         JOIN report_indicators ri ON ri."indicatorId" = i.id
         JOIN reports r ON r.id = ri."reportId" AND r."deletedAt" IS NULL
        GROUP BY i.id
       HAVING COUNT(DISTINCT r.id) >= $1
        ORDER BY "reportCount" DESC, "totalLoss" DESC
        LIMIT 15`,
      [minReports],
    );

    const trendRows: { week: string; scamType: string; count: number }[] =
      await this.dataSource.query(
        `SELECT to_char(date_trunc('week', r."createdAt"), 'YYYY-MM-DD') AS week, st.name AS "scamType", COUNT(*)::int AS count
         FROM reports r
         JOIN scam_types st ON st.id = r."scamTypeId"
        WHERE r."deletedAt" IS NULL
          AND r."createdAt" >= date_trunc('week', now()) - (($1::int - 1) * INTERVAL '1 week')
        GROUP BY 1, 2
        ORDER BY 1`,
        [weeks],
      );
    const weekLabels: string[] = [];
    const start = new Date();
    start.setUTCHours(0, 0, 0, 0);
    const day = (start.getUTCDay() + 6) % 7; // Monday = 0 (matches date_trunc('week'))
    start.setUTCDate(start.getUTCDate() - day - (weeks - 1) * 7);
    for (let i = 0; i < weeks; i++) {
      const d = new Date(start);
      d.setUTCDate(start.getUTCDate() + i * 7);
      weekLabels.push(d.toISOString().slice(0, 10));
    }
    const types = [...new Set(trendRows.map((r) => r.scamType))].sort();
    const series = types.map((type) => ({
      scamType: type,
      counts: weekLabels.map(
        (w) => trendRows.find((r) => r.week === w && r.scamType === type)?.count ?? 0,
      ),
    }));

    const lossByScamType: { scamType: string; reportCount: number; totalLoss: number }[] =
      await this.dataSource.query(
        `SELECT st.name AS "scamType", COUNT(r.id)::int AS "reportCount", COALESCE(SUM(r."amountLost"), 0)::float AS "totalLoss"
         FROM scam_types st
         LEFT JOIN reports r ON r."scamTypeId" = st.id AND r."deletedAt" IS NULL
        GROUP BY st.name
        ORDER BY "totalLoss" DESC, st.name`,
      );

    return {
      minReports,
      repeatedIndicators,
      weeklyTrend: { weeks: weekLabels, series },
      lossByScamType,
    };
  }
}
