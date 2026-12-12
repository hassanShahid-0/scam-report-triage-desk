import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, DataSource, EntityManager, Repository } from 'typeorm';
import { CaseAction } from '../actions/action.entity';
import { CreateActionDto, UpdateActionDto } from '../actions/dto/action.dto';
import { AuditService, escapeLike } from '../audit/audit.service';
import { diffChanges, snapshotChanges } from '../audit/audit.util';
import { PaginatedResult } from '../common/dto/paginated-result';
import { ActionStatus, AuditAction, CaseStatus, ReportStatus, Role } from '../common/enums';
import { CASE_TRANSITIONS, LINKABLE_REPORT_STATUSES, canMoveCase } from '../common/lifecycle';
import { AuthUser } from '../common/types';
import { parseSort } from '../common/utils/sort.util';
import { levelFor } from '../indicators/match-scorer';
import { Report } from '../reports/entities/report.entity';
import { User } from '../users/user.entity';
import { CaseQueryDto, CreateCaseDto, UpdateCaseDto } from './dto/case.dto';
import { Case } from './entities/case.entity';

@Injectable()
export class CasesService {
  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(Case) private readonly cases: Repository<Case>,
    private readonly audit: AuditService,
  ) {}

  // ------------------------------------------------------------------ create
  async create(dto: CreateCaseDto, user: AuthUser) {
    const id = await this.dataSource.transaction(async (manager) => {
      const assignedOfficerId = dto.assignedOfficerId ?? user.id;
      await this.assertOfficer(manager, assignedOfficerId);
      const caseNumber = await this.nextCaseNumber(manager);
      const entity = manager.create(Case, {
        caseNumber,
        title: dto.title,
        summary: dto.summary ?? null,
        severity: dto.severity,
        status: CaseStatus.OPEN,
        assignedOfficerId,
        createdById: user.id,
      });
      await manager.save(entity);
      await this.audit.record(manager, {
        actor: user,
        action: AuditAction.CREATE,
        entityType: 'Case',
        entityId: entity.id,
        summary: `${user.fullName} opened ${caseNumber} "${entity.title}" (${entity.severity})`,
        changes: snapshotChanges('Case', { ...entity }),
      });
      if (dto.fromReportId) await this.linkInTransaction(manager, entity, dto.fromReportId, user);
      return entity.id;
    });
    return this.findOne(id);
  }

  // ------------------------------------------------------------------ list
  async findAll(query: CaseQueryDto) {
    const qb = this.cases
      .createQueryBuilder('c')
      .leftJoin('c.assignedOfficer', 'o')
      .addSelect(['o.id', 'o.fullName'])
      .loadRelationCountAndMap('c.reportCount', 'c.reports')
      .loadRelationCountAndMap('c.actionCount', 'c.actions');

    if (query.status) qb.andWhere('c.status = :status', { status: query.status });
    if (query.severity) qb.andWhere('c.severity = :severity', { severity: query.severity });
    if (query.assignedOfficerId) {
      qb.andWhere('c.assignedOfficerId = :officer', { officer: query.assignedOfficerId });
    }
    if (query.search?.trim()) {
      const q = `%${escapeLike(query.search.trim())}%`;
      qb.andWhere(
        new Brackets((b) =>
          b.where('c.title ILIKE :q', { q }).orWhere('c.caseNumber ILIKE :q', { q }),
        ),
      );
    }
    const [column, order] = parseSort(
      query.sort,
      {
        createdAt: 'c.createdAt',
        updatedAt: 'c.updatedAt',
        caseNumber: 'c.caseNumber',
        title: 'c.title',
        severity: 'c.severity',
        status: 'c.status',
      },
      ['c.createdAt', 'DESC'],
    );
    qb.orderBy(column, order).addOrderBy('c.id', 'DESC');
    qb.skip((query.page - 1) * query.limit).take(query.limit);
    const [rows, total] = await qb.getManyAndCount();

    const losses = await this.lossByCase(rows.map((r) => r.id));
    const items = rows.map((c) => {
      const counted = c as Case & { reportCount?: number; actionCount?: number };
      return {
        id: c.id,
        caseNumber: c.caseNumber,
        title: c.title,
        severity: c.severity,
        status: c.status,
        assignedOfficer: c.assignedOfficer
          ? { id: c.assignedOfficer.id, fullName: c.assignedOfficer.fullName }
          : null,
        reportCount: counted.reportCount ?? 0,
        actionCount: counted.actionCount ?? 0,
        totalLoss: losses.get(c.id) ?? 0,
        createdAt: c.createdAt,
        updatedAt: c.updatedAt,
      };
    });
    return new PaginatedResult(items, total, query.page, query.limit);
  }

  // ------------------------------------------------------------------ details
  async findOne(id: string) {
    const entity = await this.cases.findOne({
      where: { id },
      relations: {
        assignedOfficer: true,
        createdBy: true,
        reports: { indicators: true, scamType: true, reporter: true },
        actions: { performedBy: true },
      },
    });
    if (!entity) throw new NotFoundException('Case not found');

    const reports = (entity.reports ?? []).sort(
      (a, b) => a.createdAt.getTime() - b.createdAt.getTime(),
    );
    const actions = (entity.actions ?? []).sort(
      (a, b) => a.createdAt.getTime() - b.createdAt.getTime(),
    );

    // Indicators that appear in two or more linked reports.
    const indicatorUse = new Map<
      string,
      { id: string; type: string; value: string; maskedValue: string; reportCount: number }
    >();
    for (const r of reports) {
      for (const i of r.indicators ?? []) {
        const entry = indicatorUse.get(i.id) ?? {
          id: i.id,
          type: i.type,
          value: i.normalizedValue,
          maskedValue: i.maskedValue,
          reportCount: 0,
        };
        entry.reportCount += 1;
        indicatorUse.set(i.id, entry);
      }
    }
    const sharedIndicators = [...indicatorUse.values()]
      .filter((i) => i.reportCount >= 2)
      .sort((a, b) => b.reportCount - a.reportCount);

    return {
      id: entity.id,
      caseNumber: entity.caseNumber,
      title: entity.title,
      summary: entity.summary,
      severity: entity.severity,
      status: entity.status,
      allowedTransitions: CASE_TRANSITIONS[entity.status],
      canDelete: actions.length === 0,
      assignedOfficer: entity.assignedOfficer
        ? {
            id: entity.assignedOfficer.id,
            fullName: entity.assignedOfficer.fullName,
            email: entity.assignedOfficer.email,
          }
        : null,
      createdBy: entity.createdBy
        ? { id: entity.createdBy.id, fullName: entity.createdBy.fullName }
        : null,
      createdAt: entity.createdAt,
      updatedAt: entity.updatedAt,
      stats: {
        reportCount: reports.length,
        totalLoss: reports.reduce((sum, r) => sum + Number(r.amountLost ?? 0), 0),
        actionCount: actions.length,
        pendingActions: actions.filter((a) => a.status === ActionStatus.PENDING).length,
      },
      sharedIndicators,
      reports: reports.map((r) => ({
        id: r.id,
        referenceNo: r.referenceNo,
        title: r.title,
        status: r.status,
        incidentDate: r.incidentDate,
        amountLost: r.amountLost,
        matchScore: r.matchScore,
        matchLevel: levelFor(r.matchScore),
        scamType: r.scamType ? { id: r.scamType.id, name: r.scamType.name } : null,
        reporter: r.reporter ? { id: r.reporter.id, fullName: r.reporter.fullName } : null,
        indicators: (r.indicators ?? []).map((i) => ({
          id: i.id,
          type: i.type,
          value: i.normalizedValue,
          maskedValue: i.maskedValue,
        })),
      })),
      actions: actions.map((a) => this.toActionView(a)),
    };
  }

  // ------------------------------------------------------------------ update (fields + lifecycle)
  async update(id: string, dto: UpdateCaseDto, user: AuthUser) {
    await this.dataSource.transaction(async (manager) => {
      const entity = await manager.findOne(Case, {
        where: { id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!entity) throw new NotFoundException('Case not found');
      const before = { ...entity };
      const statusChange = dto.status !== undefined && dto.status !== entity.status;

      if (entity.status === CaseStatus.CLOSED && (statusChange || this.hasFieldChanges(dto))) {
        throw new ConflictException('A CLOSED case can no longer be changed');
      }
      if (statusChange && !canMoveCase(entity.status, dto.status as CaseStatus)) {
        throw new ConflictException(
          `Invalid case transition ${entity.status} -> ${dto.status}. Allowed: ${
            CASE_TRANSITIONS[entity.status].join(', ') || 'none'
          }`,
        );
      }
      if (dto.assignedOfficerId && dto.assignedOfficerId !== entity.assignedOfficerId) {
        await this.assertOfficer(manager, dto.assignedOfficerId);
      }

      if (dto.title !== undefined) entity.title = dto.title;
      if (dto.summary !== undefined) entity.summary = dto.summary;
      if (dto.severity !== undefined) entity.severity = dto.severity;
      if (dto.assignedOfficerId !== undefined) entity.assignedOfficerId = dto.assignedOfficerId;
      if (statusChange) entity.status = dto.status as CaseStatus;

      const changes = diffChanges('Case', before, { ...entity });
      if (Object.keys(changes).length === 0) return;
      await manager.save(entity);
      await this.audit.record(manager, {
        actor: user,
        action: AuditAction.UPDATE,
        entityType: 'Case',
        entityId: entity.id,
        summary: statusChange
          ? `${user.fullName} moved ${entity.caseNumber} from ${before.status} to ${entity.status}`
          : `${user.fullName} updated ${entity.caseNumber} (${Object.keys(changes).join(', ')})`,
        changes,
      });

      // System transition: LINKED reports become CLOSED when their case closes.
      if (statusChange && entity.status === CaseStatus.CLOSED) {
        const linked = await manager.find(Report, {
          where: { caseId: entity.id, status: ReportStatus.LINKED },
        });
        for (const report of linked) {
          report.status = ReportStatus.CLOSED;
          report.statusReason = report.statusReason ?? `Case ${entity.caseNumber} was closed`;
          await manager.save(report);
          await this.audit.record(manager, {
            actor: user,
            action: AuditAction.UPDATE,
            entityType: 'Report',
            entityId: report.id,
            summary: `System closed ${report.referenceNo} because ${entity.caseNumber} was closed`,
            changes: {
              status: { old: ReportStatus.LINKED, new: ReportStatus.CLOSED },
              statusReason: { old: null, new: report.statusReason },
            },
          });
        }
      }
    });
    return this.findOne(id);
  }

  // ------------------------------------------------------------------ delete
  /** 409 if the case has actions; otherwise its reports go back to UNDER_REVIEW. */
  async remove(id: string, user: AuthUser): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      const entity = await manager.findOne(Case, {
        where: { id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!entity) throw new NotFoundException('Case not found');
      const actionCount = await manager.count(CaseAction, { where: { caseId: id } });
      if (actionCount > 0) {
        throw new ConflictException(
          `${entity.caseNumber} has ${actionCount} action(s) and cannot be deleted`,
        );
      }
      const linked = await manager.find(Report, { where: { caseId: id }, withDeleted: true });
      for (const report of linked) {
        const oldStatus = report.status;
        report.caseId = null;
        if (report.status === ReportStatus.LINKED) report.status = ReportStatus.UNDER_REVIEW;
        await manager.save(report);
        await this.audit.record(manager, {
          actor: user,
          action: AuditAction.UPDATE,
          entityType: 'Report',
          entityId: report.id,
          summary: `System returned ${report.referenceNo} to review because ${entity.caseNumber} was deleted`,
          changes: {
            caseId: { old: id, new: null },
            status: { old: oldStatus, new: report.status },
          },
        });
      }
      await manager.update(Report, { suggestedCaseId: id }, { suggestedCaseId: null });
      await manager.delete(Case, { id });
      await this.audit.record(manager, {
        actor: user,
        action: AuditAction.DELETE,
        entityType: 'Case',
        entityId: id,
        summary: `${user.fullName} deleted ${entity.caseNumber} "${entity.title}"`,
        changes: {
          caseNumber: { old: entity.caseNumber, new: null },
          status: { old: entity.status, new: null },
        },
      });
    });
  }

  // ------------------------------------------------------------------ link / unlink
  async linkReport(caseId: string, reportId: string, user: AuthUser) {
    await this.dataSource.transaction(async (manager) => {
      const entity = await manager.findOne(Case, { where: { id: caseId } });
      if (!entity) throw new NotFoundException('Case not found');
      await this.linkInTransaction(manager, entity, reportId, user);
    });
    return this.findOne(caseId);
  }

  /**
   * Locks the report row (SELECT ... FOR UPDATE) and re-checks caseId, so if two
   * officers link the same report at once, the second request gets 409.
   */
  private async linkInTransaction(
    manager: EntityManager,
    entity: Case,
    reportId: string,
    user: AuthUser,
  ) {
    if (entity.status === CaseStatus.CLOSED)
      throw new ConflictException('Reports cannot be linked to a CLOSED case');
    const report = await manager.findOne(Report, {
      where: { id: reportId },
      lock: { mode: 'pessimistic_write' },
    });
    if (!report) throw new NotFoundException('Report not found');
    if (report.caseId) {
      throw new ConflictException(
        report.caseId === entity.id
          ? 'Report is already linked to this case'
          : 'Report is already linked to another case',
      );
    }
    if (!LINKABLE_REPORT_STATUSES.includes(report.status)) {
      throw new ConflictException(`A ${report.status} report cannot be linked to a case`);
    }
    const oldStatus = report.status;
    report.caseId = entity.id;
    report.status = ReportStatus.LINKED;
    if (report.suggestedCaseId === entity.id) report.suggestedCaseId = null;
    await manager.save(report);
    await this.audit.record(manager, {
      actor: user,
      action: AuditAction.UPDATE,
      entityType: 'Report',
      entityId: report.id,
      summary: `${user.fullName} linked ${report.referenceNo} to ${entity.caseNumber}`,
      changes: {
        caseId: { old: null, new: entity.id },
        status: { old: oldStatus, new: ReportStatus.LINKED },
      },
    });
    await this.audit.record(manager, {
      actor: user,
      action: AuditAction.UPDATE,
      entityType: 'Case',
      entityId: entity.id,
      summary: `${user.fullName} added ${report.referenceNo} to ${entity.caseNumber}`,
      changes: { reportId: { old: null, new: report.id } },
    });
  }

  async unlinkReport(caseId: string, reportId: string, user: AuthUser): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      const entity = await manager.findOne(Case, { where: { id: caseId } });
      if (!entity) throw new NotFoundException('Case not found');
      if (entity.status === CaseStatus.CLOSED) {
        throw new ConflictException('Reports cannot be unlinked from a CLOSED case');
      }
      const report = await manager.findOne(Report, {
        where: { id: reportId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!report || report.caseId !== caseId)
        throw new NotFoundException('Report is not linked to this case');
      const oldStatus = report.status;
      report.caseId = null;
      report.status = ReportStatus.UNDER_REVIEW;
      await manager.save(report);
      await this.audit.record(manager, {
        actor: user,
        action: AuditAction.UPDATE,
        entityType: 'Report',
        entityId: report.id,
        summary: `${user.fullName} unlinked ${report.referenceNo} from ${entity.caseNumber}`,
        changes: {
          caseId: { old: caseId, new: null },
          status: { old: oldStatus, new: report.status },
        },
      });
      await this.audit.record(manager, {
        actor: user,
        action: AuditAction.UPDATE,
        entityType: 'Case',
        entityId: entity.id,
        summary: `${user.fullName} removed ${report.referenceNo} from ${entity.caseNumber}`,
        changes: { reportId: { old: report.id, new: null } },
      });
    });
  }

  // ------------------------------------------------------------------ actions
  async addAction(caseId: string, dto: CreateActionDto, user: AuthUser) {
    return this.dataSource.transaction(async (manager) => {
      const entity = await manager.findOne(Case, { where: { id: caseId } });
      if (!entity) throw new NotFoundException('Case not found');
      if (entity.status === CaseStatus.CLOSED)
        throw new ConflictException('Actions cannot be added to a CLOSED case');
      const status = dto.status ?? ActionStatus.PENDING;
      const action = manager.create(CaseAction, {
        caseId,
        type: dto.type,
        note: dto.note,
        status,
        visibleToReporter: dto.visibleToReporter ?? false,
        performedById: user.id,
        completedAt: status === ActionStatus.DONE ? new Date() : null,
      });
      await manager.save(action);
      await this.audit.record(manager, {
        actor: user,
        action: AuditAction.CREATE,
        entityType: 'CaseAction',
        entityId: action.id,
        summary: `${user.fullName} added ${action.type} (${action.status}) to ${entity.caseNumber}`,
        changes: snapshotChanges('CaseAction', { ...action }),
      });
      action.performedBy = { id: user.id, fullName: user.fullName } as User;
      return this.toActionView(action);
    });
  }

  async updateAction(actionId: string, dto: UpdateActionDto, user: AuthUser) {
    return this.dataSource.transaction(async (manager) => {
      const action = await manager.findOne(CaseAction, {
        where: { id: actionId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!action) throw new NotFoundException('Action not found');
      const entity = await manager.findOne(Case, { where: { id: action.caseId } });
      if (entity?.status === CaseStatus.CLOSED) {
        throw new ConflictException('Actions on a CLOSED case can no longer be changed');
      }
      const before = { ...action };
      if (dto.type !== undefined) action.type = dto.type;
      if (dto.note !== undefined) action.note = dto.note;
      if (dto.visibleToReporter !== undefined) action.visibleToReporter = dto.visibleToReporter;
      if (dto.status !== undefined && dto.status !== action.status) {
        action.status = dto.status;
        action.completedAt = dto.status === ActionStatus.DONE ? new Date() : null;
      }
      const changes = diffChanges('CaseAction', before, { ...action });
      if (Object.keys(changes).length === 0) {
        throw new BadRequestException(['Nothing to update']);
      }
      await manager.save(action);
      await this.audit.record(manager, {
        actor: user,
        action: AuditAction.UPDATE,
        entityType: 'CaseAction',
        entityId: action.id,
        summary: `${user.fullName} updated ${action.type} on ${entity?.caseNumber ?? 'case'} (${Object.keys(changes).join(', ')})`,
        changes,
      });
      const performedBy = await manager.findOne(User, { where: { id: action.performedById } });
      action.performedBy = performedBy ?? undefined;
      return this.toActionView(action);
    });
  }

  // ------------------------------------------------------------------ helpers
  private toActionView(a: CaseAction) {
    return {
      id: a.id,
      caseId: a.caseId,
      type: a.type,
      status: a.status,
      note: a.note,
      visibleToReporter: a.visibleToReporter,
      completedAt: a.completedAt,
      performedBy: a.performedBy
        ? { id: a.performedBy.id, fullName: a.performedBy.fullName }
        : null,
      createdAt: a.createdAt,
      updatedAt: a.updatedAt,
    };
  }

  private hasFieldChanges(dto: UpdateCaseDto): boolean {
    return ['title', 'summary', 'severity', 'assignedOfficerId'].some(
      (k) => (dto as Record<string, unknown>)[k] !== undefined,
    );
  }

  private async assertOfficer(manager: EntityManager, userId: string): Promise<void> {
    const ok = await manager.exists(User, {
      where: { id: userId, role: Role.OFFICER, isActive: true },
    });
    if (!ok) throw new BadRequestException(['assignedOfficerId: Must be an active case officer']);
  }

  /** CASE-2026-0042 from a PostgreSQL sequence. */
  private async nextCaseNumber(manager: EntityManager): Promise<string> {
    const [{ n }] = await manager.query(`SELECT nextval('case_ref_seq') AS n`);
    return `CASE-${new Date().getFullYear()}-${String(n).padStart(4, '0')}`;
  }

  private async lossByCase(ids: string[]): Promise<Map<string, number>> {
    if (ids.length === 0) return new Map();
    const rows: { caseId: string; total: string }[] = await this.dataSource
      .getRepository(Report)
      .createQueryBuilder('r')
      .select('r.caseId', 'caseId')
      .addSelect('COALESCE(SUM(r.amountLost), 0)', 'total')
      .where('r.caseId IN (:...ids)', { ids })
      .groupBy('r.caseId')
      .getRawMany();
    return new Map(rows.map((r) => [r.caseId, Number(r.total)]));
  }
}
