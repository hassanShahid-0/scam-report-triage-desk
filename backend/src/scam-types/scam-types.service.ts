import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { diffChanges, snapshotChanges } from '../audit/audit.util';
import { AuditAction, Role } from '../common/enums';
import { AuthUser } from '../common/types';
import { Report } from '../reports/entities/report.entity';
import { CreateScamTypeDto, UpdateScamTypeDto } from './dto/scam-type.dto';
import { ScamType } from './scam-type.entity';

@Injectable()
export class ScamTypesService {
  constructor(
    @InjectRepository(ScamType) private readonly repo: Repository<ScamType>,
    private readonly dataSource: DataSource,
    private readonly audit: AuditService,
  ) {}

  async findAll(user: AuthUser, includeInactive = false) {
    const officer = user.role === Role.OFFICER;
    const qb = this.repo.createQueryBuilder('st').orderBy('st.name', 'ASC');
    if (!(officer && includeInactive)) qb.where('st.isActive = true');
    const types = await qb.getMany();
    if (!officer) {
      return types.map((t) => ({
        id: t.id,
        name: t.name,
        description: t.description,
        riskLevel: t.riskLevel,
      }));
    }
    const counts: { scamTypeId: string; count: string }[] = await this.dataSource
      .getRepository(Report)
      .createQueryBuilder('r')
      .select('r.scamTypeId', 'scamTypeId')
      .addSelect('COUNT(*)', 'count')
      .groupBy('r.scamTypeId')
      .getRawMany();
    const byId = new Map(counts.map((c) => [c.scamTypeId, Number(c.count)]));
    return types.map((t) => ({ ...t, reportCount: byId.get(t.id) ?? 0 }));
  }

  async findOne(id: string): Promise<ScamType> {
    const type = await this.repo.findOne({ where: { id } });
    if (!type) throw new NotFoundException('Scam type not found');
    return type;
  }

  async create(dto: CreateScamTypeDto, user: AuthUser): Promise<ScamType> {
    await this.ensureUniqueName(dto.name);
    return this.dataSource.transaction(async (manager) => {
      const type = manager.create(ScamType, {
        name: dto.name,
        description: dto.description ?? null,
        riskLevel: dto.riskLevel,
        isActive: dto.isActive ?? true,
      });
      await manager.save(type);
      await this.audit.record(manager, {
        actor: user,
        action: AuditAction.CREATE,
        entityType: 'ScamType',
        entityId: type.id,
        summary: `${user.fullName} created scam type "${type.name}"`,
        changes: snapshotChanges('ScamType', { ...type }),
      });
      return type;
    });
  }

  async update(id: string, dto: UpdateScamTypeDto, user: AuthUser): Promise<ScamType> {
    return this.dataSource.transaction(async (manager) => {
      const type = await manager.findOne(ScamType, { where: { id } });
      if (!type) throw new NotFoundException('Scam type not found');
      if (dto.name && dto.name.toLowerCase() !== type.name.toLowerCase()) {
        await this.ensureUniqueName(dto.name, id);
      }
      const before = { ...type };
      Object.assign(type, {
        ...(dto.name !== undefined && { name: dto.name }),
        ...(dto.description !== undefined && { description: dto.description }),
        ...(dto.riskLevel !== undefined && { riskLevel: dto.riskLevel }),
        ...(dto.isActive !== undefined && { isActive: dto.isActive }),
      });
      const changes = diffChanges('ScamType', before, { ...type });
      if (Object.keys(changes).length === 0) return type;
      await manager.save(type);
      await this.audit.record(manager, {
        actor: user,
        action: AuditAction.UPDATE,
        entityType: 'ScamType',
        entityId: type.id,
        summary: `${user.fullName} updated scam type "${type.name}"`,
        changes,
      });
      return type;
    });
  }

  /** 409 when any report (including withdrawn ones) still references the type. */
  async remove(id: string, user: AuthUser): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      const type = await manager.findOne(ScamType, { where: { id } });
      if (!type) throw new NotFoundException('Scam type not found');
      const inUse = await manager.count(Report, { where: { scamTypeId: id }, withDeleted: true });
      if (inUse > 0) {
        throw new ConflictException(
          `Scam type "${type.name}" is used by ${inUse} report(s); deactivate it instead of deleting`,
        );
      }
      await manager.delete(ScamType, { id });
      await this.audit.record(manager, {
        actor: user,
        action: AuditAction.DELETE,
        entityType: 'ScamType',
        entityId: id,
        summary: `${user.fullName} deleted scam type "${type.name}"`,
        changes: { name: { old: type.name, new: null } },
      });
    });
  }

  private async ensureUniqueName(name: string, exceptId?: string): Promise<void> {
    const qb = this.repo.createQueryBuilder('st').where('LOWER(st.name) = LOWER(:name)', { name });
    if (exceptId) qb.andWhere('st.id <> :id', { id: exceptId });
    if (await qb.getExists())
      throw new ConflictException(`A scam type named "${name}" already exists`);
  }
}
