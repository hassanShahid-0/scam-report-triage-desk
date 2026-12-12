import { IndicatorType } from '../common/enums';

/**
 * All matching weights live in this one constant so they can be explained and
 * tuned in the viva (Section 5.3).
 */
export const MATCH_CONFIG = {
  indicatorPoints: {
    [IndicatorType.PHONE]: 50,
    [IndicatorType.BANK_ACCOUNT]: 50,
    [IndicatorType.WALLET]: 50,
    [IndicatorType.URL]: 40,
    [IndicatorType.EMAIL]: 30,
    [IndicatorType.SOCIAL_HANDLE]: 20,
  } as Record<IndicatorType, number>,
  sameScamTypePoints: 10,
  incidentWindowDays: 14,
  incidentWindowPoints: 5,
  descriptionSimilarityThreshold: 0.4,
  descriptionSimilarityPoints: 10,
  maxScore: 100,
  highThreshold: 50,
  mediumThreshold: 20,
  maxCandidates: 50,
} as const;

/** PHONE and phone-number WALLET values are compared with each other. */
export const PHONE_LIKE_TYPES: IndicatorType[] = [IndicatorType.PHONE, IndicatorType.WALLET];
