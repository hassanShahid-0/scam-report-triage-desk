import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Brackets, DataSource, EntityManager, In } from 'typeorm';
import { MatchLevel, ReportStatus } from '../common/enums';
import { Report } from '../reports/entities/report.entity';
import { MATCH_CONFIG, PHONE_LIKE_TYPES } from './matching.config';
import { ScorableReport, ScoreResult, levelFor, scoreCandidate } from './match-scorer';

export interface MatchCandidate extends ScoreResult {
  report: Report;
  descriptionSimilarity: number | null;
}

export interface MatchSummary {
  score: number;
  level: MatchLevel;
  suggestedCaseId: string | null;
  candidates: MatchCandidate[];
}

/**
 * Finds earlier reports that share at least one indicator with a report and
 * scores them (Section 5.3). Excludes withdrawn and REJECTED reports and the
 * same reporter's own reports, so re-reporting never inflates a score.
 */
@Injectable()
export class MatchingService implements OnModuleInit {
  private readonly logger = new Logger(MatchingService.name);
  private trigramAvailable = false;

  constructor(
    private readonly dataSource: DataSource,
    private readonly config: ConfigService,
  ) {}

  async onModuleInit(): Promise<void> {
    if (!this.config.get<boolean>('MATCH_USE_TRGM', true)) return;
    try {
      const rows = await this.dataSource.query(
        `SELECT 1 FROM pg_extension WHERE extname = 'pg_trgm'`,
      );
      this.trigramAvailable = rows.length > 0;
    } catch {
      this.trigramAvailable = false;
    }
    if (!this.trigramAvailable) {
      this.logger.warn('pg_trgm is not installed - description similarity is disabled');
    }
  }

  get usesTrigram(): boolean {
    return this.trigramAvailable;
  }

  async findMatches(manager: EntityManager, report: Report): Promise<MatchSummary> {
    const indicators = report.indicators ?? [];
    const empty: MatchSummary = {
      score: 0,
      level: MatchLevel.NONE,
      suggestedCaseId: null,
      candidates: [],
    };
    if (indicators.length === 0) return empty;

    const ids = indicators.map((i) => i.id);
    const phoneValues = indicators
      .filter((i) => PHONE_LIKE_TYPES.includes(i.type))
      .map((i) => i.normalizedValue);

    const idRows = await manager
      .getRepository(Report)
      .createQueryBuilder('r')
      .innerJoin('r.indicators', 'i')
      .select('DISTINCT r.id', 'id')
      .where('r.id <> :id', { id: report.id })
      .andWhere('r.reporterId <> :reporterId', { reporterId: report.reporterId })
      .andWhere('r.status <> :rejected', { rejected: ReportStatus.REJECTED })
      .andWhere(
        new Brackets((b) => {
          b.where('i.id IN (:...ids)', { ids });
          if (phoneValues.length) {
            b.orWhere('(i.type IN (:...phoneTypes) AND i.normalizedValue IN (:...phoneValues))', {
              phoneTypes: PHONE_LIKE_TYPES,
              phoneValues,
            });
          }
        }),
      )
      .limit(MATCH_CONFIG.maxCandidates)
      .getRawMany<{ id: string }>();

    if (idRows.length === 0) return empty;
    const candidateIds = idRows.map((r) => r.id);

    const candidates = await manager.getRepository(Report).find({
      where: { id: In(candidateIds) },
      relations: { indicators: true, scamType: true, case: true },
    });

    const similarity = await this.descriptionSimilarity(manager, report.description, candidateIds);
    const base = this.toScorable(report);

    const scored: MatchCandidate[] = candidates
      .map((candidate) => {
        const sim = similarity.get(candidate.id) ?? null;
        return {
          ...scoreCandidate(base, this.toScorable(candidate), sim),
          report: candidate,
          descriptionSimilarity: sim,
        };
      })
      .filter((c) => c.score > 0)
      .sort((a, b) => b.score - a.score || Number(!!b.report.caseId) - Number(!!a.report.caseId));

    const best = scored[0];
    const score = best?.score ?? 0;
    return {
      score,
      level: levelFor(score),
      suggestedCaseId: best?.report.caseId ?? null,
      candidates: scored,
    };
  }

  /**
   * Stores the snapshot on the report (flagged, matchScore, suggestedCaseId) and
   * raises the score of the earlier reports it matched, so a whole cluster is visible.
   */
  async applySnapshot(manager: EntityManager, report: Report): Promise<MatchSummary> {
    const summary = await this.findMatches(manager, report);
    report.matchScore = summary.score;
    report.flagged = summary.score >= MATCH_CONFIG.mediumThreshold;
    report.suggestedCaseId = summary.suggestedCaseId;
    await manager.update(
      Report,
      { id: report.id },
      {
        matchScore: report.matchScore,
        flagged: report.flagged,
        suggestedCaseId: report.suggestedCaseId,
      },
    );

    for (const candidate of summary.candidates) {
      if (candidate.score > candidate.report.matchScore) {
        await manager.update(
          Report,
          { id: candidate.report.id },
          {
            matchScore: candidate.score,
            flagged: candidate.score >= MATCH_CONFIG.mediumThreshold || candidate.report.flagged,
          },
        );
      }
    }
    return summary;
  }

  private async descriptionSimilarity(
    manager: EntityManager,
    description: string,
    ids: string[],
  ): Promise<Map<string, number>> {
    const map = new Map<string, number>();
    if (!this.trigramAvailable || !description || ids.length === 0) return map;
    const rows: { id: string; sim: string }[] = await manager.query(
      `SELECT id, similarity(description, $1) AS sim FROM reports WHERE id = ANY($2::uuid[])`,
      [description, ids],
    );
    rows.forEach((r) => map.set(r.id, Number(r.sim)));
    return map;
  }

  private toScorable(report: Report): ScorableReport {
    return {
      id: report.id,
      scamTypeId: report.scamTypeId,
      incidentDate: String(report.incidentDate),
      indicators: (report.indicators ?? []).map((i) => ({
        id: i.id,
        type: i.type,
        normalizedValue: i.normalizedValue,
        maskedValue: i.maskedValue,
      })),
    };
  }
}
