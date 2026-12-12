import { IndicatorType, MatchLevel } from '../common/enums';
import { MATCH_CONFIG, PHONE_LIKE_TYPES } from './matching.config';

export interface ScorableIndicator {
  id: string;
  type: IndicatorType;
  normalizedValue: string;
  maskedValue: string;
}

export interface ScorableReport {
  id: string;
  scamTypeId: string;
  incidentDate: string;
  indicators: ScorableIndicator[];
}

export interface ScoreResult {
  score: number;
  level: MatchLevel;
  sharedIndicators: ScorableIndicator[];
  reasons: string[];
}

export function levelFor(score: number): MatchLevel {
  if (score >= MATCH_CONFIG.highThreshold) return MatchLevel.HIGH;
  if (score >= MATCH_CONFIG.mediumThreshold) return MatchLevel.MEDIUM;
  return MatchLevel.NONE;
}

function sameIndicator(a: ScorableIndicator, b: ScorableIndicator): boolean {
  if (a.id === b.id) return true;
  return (
    a.normalizedValue === b.normalizedValue &&
    PHONE_LIKE_TYPES.includes(a.type) &&
    PHONE_LIKE_TYPES.includes(b.type)
  );
}

function daysBetween(a: string, b: string): number {
  const ms = Math.abs(new Date(a).getTime() - new Date(b).getTime());
  return ms / 86_400_000;
}

/**
 * Pure scoring function (unit tested). Adds points for every shared indicator,
 * same scam type, close incident dates and (optionally) similar descriptions.
 */
export function scoreCandidate(
  base: ScorableReport,
  candidate: ScorableReport,
  descriptionSimilarity?: number | null,
): ScoreResult {
  let score = 0;
  const reasons: string[] = [];
  const shared: ScorableIndicator[] = [];

  for (const mine of base.indicators) {
    const match = candidate.indicators.find((theirs) => sameIndicator(mine, theirs));
    if (match && !shared.some((s) => s.id === match.id)) {
      const points = MATCH_CONFIG.indicatorPoints[mine.type] ?? 0;
      score += points;
      shared.push(match);
      reasons.push(`Same ${mine.type.replace('_', ' ').toLowerCase()} (+${points})`);
    }
  }

  // Context signals only count when at least one indicator overlaps.
  if (shared.length > 0) {
    if (base.scamTypeId === candidate.scamTypeId) {
      score += MATCH_CONFIG.sameScamTypePoints;
      reasons.push(`Same scam type (+${MATCH_CONFIG.sameScamTypePoints})`);
    }
    if (daysBetween(base.incidentDate, candidate.incidentDate) <= MATCH_CONFIG.incidentWindowDays) {
      score += MATCH_CONFIG.incidentWindowPoints;
      reasons.push(
        `Incidents within ${MATCH_CONFIG.incidentWindowDays} days (+${MATCH_CONFIG.incidentWindowPoints})`,
      );
    }
    if (
      descriptionSimilarity !== undefined &&
      descriptionSimilarity !== null &&
      descriptionSimilarity > MATCH_CONFIG.descriptionSimilarityThreshold
    ) {
      score += MATCH_CONFIG.descriptionSimilarityPoints;
      reasons.push(`Similar description (+${MATCH_CONFIG.descriptionSimilarityPoints})`);
    }
  }

  score = Math.min(score, MATCH_CONFIG.maxScore);
  return { score, level: levelFor(score), sharedIndicators: shared, reasons };
}
