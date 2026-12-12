import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import { PaginatedResult } from '../common/dto/paginated-result';
import { AuditAction } from '../common/enums';
import { AuthUser } from '../common/types';
import { parseSort } from '../common/utils/sort.util';
import { AuditLog } from './audit-log.entity';
import { sanitizeChanges } from './audit.util';
import { AuditQueryDto } from './dto/audit-query.dto';

export interface AuditEntryInput {
  actor: Pick<AuthUser, 'id' | 'role'> | null;
  action: AuditAction;
  entityType: string;
  entityId: string;
  summary: string;
  changes?: Record<string, unknown> | null;
}

@Injectable()
export class AuditService {
  constructor(@InjectRepository(AuditLog) private readonly repo: Repository<AuditLog>) {}

  /**
   * Writes an audit entry. Callers pass the transaction's EntityManager so the
   * entry commits (or rolls back) together with the change it describes.
   */
  async record(manager: EntityManager | null, entry: AuditEntryInput): Promise<AuditLog> {
    const repo = manager ? manager.getRepository(AuditLog) : this.repo;
    const log = repo.create({
      actorId: entry.actor?.id ?? null,
      actorRole: entry.actor?.role ?? 'SYSTEM',
      action: entry.action,
      entityType: entry.entityType,
      entityId: entry.entityId,
      summary: entry.summary.slice(0, 500),
      changes: sanitizeChanges(entry.entityType, entry.changes ?? null),
    });
    return repo.save(log);
  }

  async findAll(query: AuditQueryDto): Promise<PaginatedResult<unknown>> {
    const qb = this.repo
      .createQueryBuilder('a')
      .leftJoin('a.actor', 'u')
      .addSelect(['u.id', 'u.fullName', 'u.email', 'u.role']);

    if (query.actorId) qb.andWhere('a.actorId = :actorId', { actorId: query.actorId });
    if (query.entityType)
      qb.andWhere('a.entityType = :entityType', { entityType: query.entityType });
    if (query.entityId) qb.andWhere('a.entityId = :entityId', { entityId: query.entityId });
    if (query.action) qb.andWhere('a.action = :action', { action: query.action });
    if (query.from) qb.andWhere('a.createdAt >= :from', { from: query.from });
    if (query.to)
      qb.andWhere(`a.createdAt < (CAST(:to AS date) + INTERVAL '1 day')`, { to: query.to });
    if (query.search) {
      qb.andWhere('a.summary ILIKE :q', { q: `%${escapeLike(query.search)}%` });
    }

    const [column, order] = parseSort(
      query.sort,
      { createdAt: 'a.createdAt', action: 'a.action', entityType: 'a.entityType' },
      ['a.createdAt', 'DESC'],
    );
    qb.orderBy(column, order).addOrderBy('a.id', 'DESC');
    qb.skip((query.page - 1) * query.limit).take(query.limit);

    const [rows, total] = await qb.getManyAndCount();
    const items = rows.map((a) => ({
      id: a.id,
      action: a.action,
      entityType: a.entityType,
      entityId: a.entityId,
      summary: a.summary,
      changes: a.changes,
      actorRole: a.actorRole,
      actor: a.actor ? { id: a.actor.id, fullName: a.actor.fullName, email: a.actor.email } : null,
      createdAt: a.createdAt,
    }));
    return new PaginatedResult(items, total, query.page, query.limit);
  }
}

export function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (c) => `\\${c}`);
}
