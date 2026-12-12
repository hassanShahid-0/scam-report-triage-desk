import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  StreamableFile,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { createReadStream, existsSync } from 'fs';
import { join, resolve } from 'path';
import { Brackets, DataSource, EntityManager, In, Repository } from 'typeorm';
import { CaseAction } from '../actions/action.entity';
import { AuditLog } from '../audit/audit-log.entity';
import { AuditService, escapeLike } from '../audit/audit.service';
import { diffChanges, snapshotChanges } from '../audit/audit.util';
import { PaginatedResult } from '../common/dto/paginated-result';
import { AuditAction, ReportStatus, Role } from '../common/enums';
import { STATUSES_REQUIRING_REASON, canOfficerMoveReport } from '../common/lifecycle';
import { AuthUser } from '../common/types';
import { parseSort } from '../common/utils/sort.util';
import { Indicator } from '../indicators/indicator.entity';
import { IndicatorsService } from '../indicators/indicators.service';
import { MatchingService } from '../indicators/matching.service';
import { ScamType } from '../scam-types/scam-type.entity';
import { CreateReportDto } from './dto/create-report.dto';
import { ReportQueryDto } from './dto/report-query.dto';
import { UpdateReportStatusDto } from './dto/update-report-status.dto';
import { UpdateReportDto } from './dto/update-report.dto';
import { Evidence } from './entities/evidence.entity';
import { Report } from './entities/report.entity';
import {
  removeStoredFile,
  safeFileName,
  storeEvidence,
  validateEvidence,
} from './evidence-storage';
import { toIndicatorView, toReportDetail, toReportListItem } from './report.mapper';

export interface TimelineEvent {
  at: Date;
  kind: 'REPORT' | 'CASE' | 'ACTION';
  title: string;
  detail?: string | null;
  status?: string | null;
  actor?: string | null;
}

const STATUS_LABEL: Record<string, string> = {
  SUBMITTED: 'Submitted',
  UNDER_REVIEW: 'Under review',
  LINKED: 'Linked to case',
  CLOSED: 'Closed',
  REJECTED: 'Rejected',
  OPEN: 'Open',
  INVESTIGATING: 'Investigating',
  ESCALATED: 'Escalated',
  RESOLVED: 'Resolved',
};
const pretty = (status: string) => STATUS_LABEL[status] ?? status;

const LABEL: Record<string, string> = {
  ACCOUNT_FREEZE_REQUESTED: 'Account freeze requested',
  ESCALATED_TO_POLICE: 'Escalated to police',
  ESCALATED_TO_BANK: 'Escalated to bank',
  PLATFORM_TAKEDOWN_REQUESTED: 'Platform takedown requested',
  VICTIM_CONTACTED: 'Victim contacted',
  ADVISORY_ISSUED: 'Advisory issued',
};

@Injectable()
export class ReportsService {
  private readonly uploadDir: string;
  private readonly maxUploadMb: number;

  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(Report) private readonly reports: Repository<Report>,
    private readonly indicators: IndicatorsService,
    private readonly matching: MatchingService,
    private readonly audit: AuditService,
    config: ConfigService,
  ) {
    this.uploadDir = config.get<string>('UPLOAD_DIR', 'uploads');
    this.maxUploadMb = Number(config.get('MAX_UPLOAD_MB', 5));
  }

  // ------------------------------------------------------------------ create
  /**
   * Core workflow step 2-4: validate, normalise indicators, create or reuse
   * indicator rows, save the report, run matching and write the audit entry -
   * all in ONE transaction, so a failure leaves no partial data and no audit row.
   */
  async create(dto: CreateReportDto, user: AuthUser) {
    const prepared = this.indicators.prepare(dto.indicators ?? []);

    const id = await this.dataSource.transaction(async (manager) => {
      await this.assertActiveScamType(manager, dto.scamTypeId);
      const referenceNo = await this.nextReferenceNo(manager);
      const indicatorRows = await this.indicators.findOrCreate(manager, prepared);

      const report = manager.create(Report, {
        referenceNo,
        reporterId: user.id,
        scamTypeId: dto.scamTypeId,
        title: dto.title,
        description: dto.description,
        incidentDate: dto.incidentDate.slice(0, 10),
        contactMethod: dto.contactMethod,
        amountLost: dto.amountLost ?? 0,
        status: ReportStatus.SUBMITTED,
      });
      report.indicators = indicatorRows;
      await manager.save(report);

      const match = await this.matching.applySnapshot(manager, report);

      await this.audit.record(manager, {
        actor: user,
        action: AuditAction.CREATE,
        entityType: 'Report',
        entityId: report.id,
        summary:
          `${user.fullName} submitted ${referenceNo}` +
          (report.flagged
            ? ` (flagged: matches ${match.candidates.length} report(s), score ${match.score})`
            : ''),
        changes: snapshotChanges('Report', {
          ...report,
          indicators: indicatorRows.map((i) => `${i.type} ${i.maskedValue}`),
        }),
      });
      return report.id;
    });

    return this.findOne(id, user);
  }

  // ------------------------------------------------------------------ list
  async findAll(query: ReportQueryDto, user: AuthUser) {
    const officer = user.role === Role.OFFICER;
    const qb = this.reports
      .createQueryBuilder('r')
      .leftJoinAndSelect('r.scamType', 'st')
      .leftJoinAndSelect('r.indicators', 'ind')
      .leftJoinAndSelect('r.case', 'c')
      .leftJoin('r.reporter', 'rep')
      .addSelect(['rep.id', 'rep.fullName']);

    if (!officer) qb.andWhere('r.reporterId = :me', { me: user.id });
    if (query.status) qb.andWhere('r.status = :status', { status: query.status });
    if (query.scamTypeId)
      qb.andWhere('r.scamTypeId = :scamTypeId', { scamTypeId: query.scamTypeId });
    if (query.from) qb.andWhere('r.incidentDate >= :from', { from: query.from.slice(0, 10) });
    if (query.to) qb.andWhere('r.incidentDate <= :to', { to: query.to.slice(0, 10) });
    if (officer && query.flagged !== undefined)
      qb.andWhere('r.flagged = :flagged', { flagged: query.flagged });
    if (officer && query.caseId) qb.andWhere('r.caseId = :caseId', { caseId: query.caseId });
    if (officer && query.unlinked) qb.andWhere('r.caseId IS NULL');

    if (query.search?.trim()) {
      const raw = `%${escapeLike(query.search.trim())}%`;
      const normalised = `%${escapeLike(this.indicators.normalizer.normalizeSearchTerm(query.search))}%`;
      qb.andWhere(
        new Brackets((b) => {
          b.where('r.title ILIKE :raw', { raw })
            .orWhere('r.referenceNo ILIKE :raw', { raw })
            .orWhere(
              `EXISTS (SELECT 1 FROM report_indicators ri INNER JOIN indicators si ON si.id = ri."indicatorId"
                 WHERE ri."reportId" = r.id AND (si."normalizedValue" ILIKE :normalised OR si."normalizedValue" ILIKE :raw))`,
              { normalised },
            );
        }),
      );
    }

    const sortable: Record<string, string> = {
      createdAt: 'r.createdAt',
      incidentDate: 'r.incidentDate',
      amountLost: 'r.amountLost',
      referenceNo: 'r.referenceNo',
      title: 'r.title',
      status: 'r.status',
      ...(officer ? { matchScore: 'r.matchScore' } : {}),
    };
    const [column, order] = parseSort(query.sort, sortable, ['r.createdAt', 'DESC']);
    qb.orderBy(column, order).addOrderBy('r.id', 'DESC');
    qb.skip((query.page - 1) * query.limit).take(query.limit);

    const [rows, total] = await qb.getManyAndCount();
    return new PaginatedResult(
      rows.map((r) => toReportListItem(r, user)),
      total,
      query.page,
      query.limit,
    );
  }

  // ------------------------------------------------------------------ details
  async findOne(id: string, user: AuthUser) {
    const report = await this.reports.findOne({
      where: { id },
      relations: {
        scamType: true,
        indicators: true,
        evidence: { uploadedBy: true },
        case: true,
        suggestedCase: true,
        reporter: true,
      },
    });
    if (!report) throw new NotFoundException('Report not found');
    this.assertCanView(report, user);
    const timeline = await this.buildTimeline(report, user);
    return toReportDetail(report, user, timeline);
  }

  // ------------------------------------------------------------------ reporter edit
  async update(id: string, dto: UpdateReportDto, user: AuthUser) {
    const prepared = dto.indicators !== undefined ? this.indicators.prepare(dto.indicators) : null;

    await this.dataSource.transaction(async (manager) => {
      const report = await this.lockReport(manager, id);
      if (report.reporterId !== user.id)
        throw new ForbiddenException('You can only edit your own reports');
      if (report.status !== ReportStatus.SUBMITTED) {
        throw new ConflictException('A report can only be edited while it is SUBMITTED');
      }
      report.indicators = await manager
        .getRepository(Indicator)
        .createQueryBuilder('i')
        .innerJoin('report_indicators', 'ri', 'ri."indicatorId" = i.id')
        .where('ri."reportId" = :id', { id })
        .getMany();

      const before = {
        ...report,
        indicators: report.indicators.map((i) => `${i.type} ${i.maskedValue}`).sort(),
      };
      if (dto.scamTypeId && dto.scamTypeId !== report.scamTypeId) {
        await this.assertActiveScamType(manager, dto.scamTypeId);
      }
      if (dto.title !== undefined) report.title = dto.title;
      if (dto.description !== undefined) report.description = dto.description;
      if (dto.scamTypeId !== undefined) report.scamTypeId = dto.scamTypeId;
      if (dto.incidentDate !== undefined) report.incidentDate = dto.incidentDate.slice(0, 10);
      if (dto.contactMethod !== undefined) report.contactMethod = dto.contactMethod;
      if (dto.amountLost !== undefined) report.amountLost = dto.amountLost;
      if (prepared) report.indicators = await this.indicators.findOrCreate(manager, prepared);

      await manager.save(report);
      await this.matching.applySnapshot(manager, report);

      const changes = diffChanges('Report', before, {
        ...report,
        indicators: report.indicators.map((i) => `${i.type} ${i.maskedValue}`).sort(),
      });
      if (Object.keys(changes).length) {
        await this.audit.record(manager, {
          actor: user,
          action: AuditAction.UPDATE,
          entityType: 'Report',
          entityId: report.id,
          summary: `${user.fullName} edited ${report.referenceNo} (${Object.keys(changes).join(', ')})`,
          changes,
        });
      }
    });
    return this.findOne(id, user);
  }

  // ------------------------------------------------------------------ officer triage
  async updateStatus(id: string, dto: UpdateReportStatusDto, user: AuthUser) {
    await this.dataSource.transaction(async (manager) => {
      const report = await this.lockReport(manager, id);
      const before = { ...report, officerNotesUpdated: false };
      const statusChange = dto.status !== undefined && dto.status !== report.status;

      if (!statusChange && dto.officerNotes === undefined && dto.statusReason === undefined) {
        throw new BadRequestException(['Provide a new status, a statusReason or officerNotes']);
      }

      if (statusChange) {
        const to = dto.status as ReportStatus;
        if (to === ReportStatus.LINKED) {
          throw new ConflictException(
            'Reports become LINKED by linking them to a case (POST /cases/:id/reports)',
          );
        }
        if (!canOfficerMoveReport(report.status, to)) {
          throw new ConflictException(`Invalid status transition ${report.status} -> ${to}`);
        }
        if (STATUSES_REQUIRING_REASON.includes(to) && !dto.statusReason) {
          throw new BadRequestException([
            `statusReason: A reason is required to mark a report ${to}`,
          ]);
        }
        report.status = to;
      }
      if (dto.statusReason !== undefined) report.statusReason = dto.statusReason;
      if (dto.officerNotes !== undefined) report.officerNotes = dto.officerNotes;

      await manager.save(report);
      const changes = diffChanges('Report', before, {
        ...report,
        officerNotesUpdated:
          dto.officerNotes !== undefined && dto.officerNotes !== before.officerNotes,
      });
      if (Object.keys(changes).length) {
        await this.audit.record(manager, {
          actor: user,
          action: AuditAction.UPDATE,
          entityType: 'Report',
          entityId: report.id,
          summary: statusChange
            ? `${user.fullName} moved ${report.referenceNo} from ${before.status} to ${report.status}`
            : `${user.fullName} updated triage notes on ${report.referenceNo}`,
          changes,
        });
      }
    });
    return this.findOne(id, user);
  }

  // ------------------------------------------------------------------ withdraw / delete
  async remove(id: string, user: AuthUser): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      const report = await this.lockReport(manager, id);
      if (user.role === Role.REPORTER) {
        if (report.reporterId !== user.id)
          throw new ForbiddenException('You can only withdraw your own reports');
        if (report.status !== ReportStatus.SUBMITTED) {
          throw new ConflictException('A report can only be withdrawn while it is SUBMITTED');
        }
      } else if (report.caseId) {
        throw new ConflictException('Unlink the report from its case before deleting it');
      }
      await manager.softDelete(Report, { id });
      await this.audit.record(manager, {
        actor: user,
        action: AuditAction.DELETE,
        entityType: 'Report',
        entityId: id,
        summary:
          user.role === Role.REPORTER
            ? `${user.fullName} withdrew ${report.referenceNo}`
            : `${user.fullName} deleted ${report.referenceNo}`,
        changes: { status: { old: report.status, new: 'WITHDRAWN' } },
      });
    });
  }

  // ------------------------------------------------------------------ evidence
  async addEvidence(id: string, file: Express.Multer.File | undefined, user: AuthUser) {
    const report = await this.reports.findOne({ where: { id } });
    if (!report) throw new NotFoundException('Report not found');
    this.assertCanView(report, user);
    if ([ReportStatus.REJECTED, ReportStatus.CLOSED].includes(report.status)) {
      throw new ConflictException(`Evidence cannot be added to a ${report.status} report`);
    }
    const ext = validateEvidence(file, this.maxUploadMb);
    const upload = file as Express.Multer.File;
    const storedName = await storeEvidence(this.uploadDir, upload.buffer, ext);

    try {
      return await this.dataSource.transaction(async (manager) => {
        const evidence = manager.create(Evidence, {
          reportId: id,
          uploadedById: user.id,
          originalName: safeFileName(upload.originalname),
          storedName,
          url: null,
          mimeType: upload.mimetype,
          sizeBytes: upload.size,
        });
        await manager.save(evidence);
        await this.audit.record(manager, {
          actor: user,
          action: AuditAction.CREATE,
          entityType: 'Evidence',
          entityId: evidence.id,
          summary: `${user.fullName} attached evidence "${evidence.originalName}" to ${report.referenceNo}`,
          changes: snapshotChanges('Evidence', { ...evidence }),
        });
        return {
          id: evidence.id,
          reportId: id,
          originalName: evidence.originalName,
          mimeType: evidence.mimeType,
          sizeBytes: evidence.sizeBytes,
          createdAt: evidence.createdAt,
        };
      });
    } catch (err) {
      await removeStoredFile(this.uploadDir, storedName);
      throw err;
    }
  }

  async downloadEvidence(id: string, evidenceId: string, user: AuthUser): Promise<StreamableFile> {
    const report = await this.reports.findOne({ where: { id } });
    if (!report) throw new NotFoundException('Report not found');
    this.assertCanView(report, user);
    const evidence = await this.dataSource
      .getRepository(Evidence)
      .findOne({ where: { id: evidenceId, reportId: id } });
    if (!evidence) throw new NotFoundException('Evidence not found');
    const path = join(resolve(this.uploadDir), evidence.storedName);
    if (!existsSync(path)) throw new NotFoundException('Evidence file is no longer available');
    return new StreamableFile(createReadStream(path), {
      type: evidence.mimeType,
      disposition: `inline; filename="${safeFileName(evidence.originalName)}"`,
      length: evidence.sizeBytes,
    });
  }

  // ------------------------------------------------------------------ matches (officer)
  /** Recomputed live, so officers always see current overlaps (Section 5.3). */
  async getMatches(id: string) {
    const report = await this.reports.findOne({
      where: { id },
      relations: { indicators: true, suggestedCase: true },
    });
    if (!report) throw new NotFoundException('Report not found');
    const summary = await this.matching.findMatches(this.dataSource.manager, report);
    const best = summary.candidates.find((c) => c.report.caseId);
    return {
      reportId: report.id,
      referenceNo: report.referenceNo,
      snapshotScore: report.matchScore,
      liveScore: summary.score,
      level: summary.level,
      trigramEnabled: this.matching.usesTrigram,
      suggestedCase: best?.report.case
        ? {
            id: best.report.case.id,
            caseNumber: best.report.case.caseNumber,
            title: best.report.case.title,
            status: best.report.case.status,
          }
        : null,
      indicators: (report.indicators ?? []).map((i) => toIndicatorView(i, true)),
      matches: summary.candidates.map((c) => ({
        score: c.score,
        level: c.level,
        reasons: c.reasons,
        descriptionSimilarity: c.descriptionSimilarity,
        sharedIndicators: c.sharedIndicators.map((s) => ({
          id: s.id,
          type: s.type,
          value: s.normalizedValue,
          maskedValue: s.maskedValue,
        })),
        report: {
          id: c.report.id,
          referenceNo: c.report.referenceNo,
          title: c.report.title,
          status: c.report.status,
          incidentDate: c.report.incidentDate,
          amountLost: c.report.amountLost,
          scamType: c.report.scamType
            ? { id: c.report.scamType.id, name: c.report.scamType.name }
            : null,
          case: c.report.case
            ? {
                id: c.report.case.id,
                caseNumber: c.report.case.caseNumber,
                status: c.report.case.status,
              }
            : null,
        },
      })),
    };
  }

  // ------------------------------------------------------------------ helpers
  private assertCanView(report: Report, user: AuthUser): void {
    if (user.role === Role.REPORTER && report.reporterId !== user.id) {
      throw new ForbiddenException('You can only access your own reports');
    }
  }

  /** Pessimistic write lock on the report row (no joins - FOR UPDATE cannot lock outer joins). */
  private async lockReport(manager: EntityManager, id: string): Promise<Report> {
    const report = await manager.findOne(Report, {
      where: { id },
      lock: { mode: 'pessimistic_write' },
    });
    if (!report) throw new NotFoundException('Report not found');
    return report;
  }

  private async assertActiveScamType(manager: EntityManager, scamTypeId: string): Promise<void> {
    const exists = await manager.exists(ScamType, { where: { id: scamTypeId, isActive: true } });
    if (!exists) throw new BadRequestException(['scamTypeId: Choose an active scam type']);
  }

  /** SRD-2026-000123 from a PostgreSQL sequence: unique even under concurrent inserts. */
  private async nextReferenceNo(manager: EntityManager): Promise<string> {
    const [{ n }] = await manager.query(`SELECT nextval('report_ref_seq') AS n`);
    return `SRD-${new Date().getFullYear()}-${String(n).padStart(6, '0')}`;
  }

  /** Report status changes, case status changes and (public) actions, oldest first. */
  private async buildTimeline(report: Report, user: AuthUser): Promise<TimelineEvent[]> {
    const officer = user.role === Role.OFFICER;
    const where: { entityType: string; entityId: string }[] = [
      { entityType: 'Report', entityId: report.id },
    ];
    if (report.caseId) where.push({ entityType: 'Case', entityId: report.caseId });
    const logs = await this.dataSource.getRepository(AuditLog).find({
      where,
      relations: { actor: true },
      order: { createdAt: 'ASC' },
    });

    const who = (log: AuditLog) => {
      if (officer) return log.actor?.fullName ?? 'System';
      if (log.actorId === user.id) return 'You';
      return log.actorRole === 'OFFICER' ? 'Case officer' : 'System';
    };
    const events: TimelineEvent[] = [];

    for (const log of logs) {
      const changes = (log.changes ?? {}) as Record<string, { old: unknown; new: unknown }>;
      if (log.entityType === 'Report') {
        if (log.action === AuditAction.CREATE) {
          events.push({
            at: log.createdAt,
            kind: 'REPORT',
            title: 'Report submitted',
            status: 'SUBMITTED',
            actor: who(log),
          });
        } else if (changes.status) {
          const to = String(changes.status.new);
          let title = `Status changed to ${pretty(to).toLowerCase()}`;
          if (to === 'LINKED') title = 'Linked to an investigation case';
          if (changes.status.old === 'LINKED' && to === 'UNDER_REVIEW')
            title = 'Unlinked from case, back under review';
          events.push({
            at: log.createdAt,
            kind: 'REPORT',
            title,
            status: to,
            detail: (changes.statusReason?.new as string | undefined) ?? null,
            actor: who(log),
          });
        } else if (officer || log.actorId === user.id) {
          events.push({
            at: log.createdAt,
            kind: 'REPORT',
            title: 'Report details updated',
            actor: who(log),
          });
        }
      } else if (log.entityType === 'Case') {
        if (log.action === AuditAction.CREATE) {
          events.push({
            at: log.createdAt,
            kind: 'CASE',
            title: 'Case opened',
            status: 'OPEN',
            actor: who(log),
          });
        } else if (changes.status) {
          events.push({
            at: log.createdAt,
            kind: 'CASE',
            title: `Case moved to ${pretty(String(changes.status.new)).toLowerCase()}`,
            status: String(changes.status.new),
            actor: who(log),
          });
        }
      }
    }

    if (report.caseId) {
      const actions = await this.dataSource.getRepository(CaseAction).find({
        where: officer
          ? { caseId: report.caseId }
          : { caseId: report.caseId, visibleToReporter: true },
        relations: { performedBy: true },
        order: { createdAt: 'ASC' },
      });
      for (const action of actions) {
        events.push({
          at: action.createdAt,
          kind: 'ACTION',
          title: LABEL[action.type] ?? action.type,
          detail: action.note,
          status: action.status,
          actor: officer ? (action.performedBy?.fullName ?? null) : 'Case officer',
        });
      }
    }
    return events.sort((a, b) => new Date(a.at).getTime() - new Date(b.at).getTime());
  }

  /** Used by the cases module to show linked reports. */
  findByIds(ids: string[]) {
    return this.reports.find({ where: { id: In(ids) } });
  }
}
