import { IndicatorType, MatchLevel } from '../common/enums';
import { ScorableReport, levelFor, scoreCandidate } from './match-scorer';
import { MATCH_CONFIG } from './matching.config';

const phone = {
  id: 'p1',
  type: IndicatorType.PHONE,
  normalizedValue: '923001234567',
  maskedValue: '03..67',
};
const wallet = {
  id: 'w1',
  type: IndicatorType.WALLET,
  normalizedValue: '923001234567',
  maskedValue: '03..67',
};
const iban = {
  id: 'b1',
  type: IndicatorType.BANK_ACCOUNT,
  normalizedValue: 'PK00X',
  maskedValue: 'PK..',
};
const url = {
  id: 'u1',
  type: IndicatorType.URL,
  normalizedValue: 'scam.example',
  maskedValue: 'scam.example',
};
const email = {
  id: 'e1',
  type: IndicatorType.EMAIL,
  normalizedValue: 'a@b.example',
  maskedValue: 'a..',
};

const report = (over: Partial<ScorableReport>): ScorableReport => ({
  id: 'r',
  scamTypeId: 'type-a',
  incidentDate: '2026-01-01',
  indicators: [],
  ...over,
});

describe('scoreCandidate', () => {
  it('gives 50 or more for a shared phone number', () => {
    const r = scoreCandidate(
      report({ id: 'new', indicators: [phone], scamTypeId: 'x' }),
      report({ id: 'old', indicators: [phone], scamTypeId: 'y', incidentDate: '2025-01-01' }),
    );
    expect(r.score).toBe(50);
    expect(r.level).toBe(MatchLevel.HIGH);
    expect(r.sharedIndicators).toHaveLength(1);
  });

  it('adds 10 for the same scam type and 5 for incidents within 14 days', () => {
    const base = report({ id: 'new', indicators: [phone] });
    const sameType = scoreCandidate(
      base,
      report({ id: 'old', indicators: [phone], incidentDate: '2025-06-01' }),
    );
    expect(sameType.score).toBe(60);
    const close = scoreCandidate(
      base,
      report({ id: 'old', indicators: [phone], incidentDate: '2026-01-10' }),
    );
    expect(close.score).toBe(65);
  });

  it('gives 0 when no indicator overlaps, even with the same scam type', () => {
    const r = scoreCandidate(
      report({ indicators: [phone] }),
      report({ id: 'o', indicators: [url] }),
    );
    expect(r.score).toBe(0);
    expect(r.level).toBe(MatchLevel.NONE);
  });

  it('matches a phone against a wallet with the same number', () => {
    const r = scoreCandidate(
      report({ indicators: [phone] }),
      report({ id: 'o', indicators: [wallet], scamTypeId: 'z', incidentDate: '2020-01-01' }),
    );
    expect(r.score).toBe(50);
  });

  it('adds description similarity points above the threshold and caps at 100', () => {
    const r = scoreCandidate(
      report({ indicators: [phone, iban, url, email] }),
      report({ id: 'o', indicators: [phone, iban, url, email] }),
      0.8,
    );
    expect(r.score).toBe(MATCH_CONFIG.maxScore);
    expect(r.reasons.some((x) => x.includes('Similar description'))).toBe(true);
  });

  it('uses the configured weights per indicator type', () => {
    const urlOnly = scoreCandidate(
      report({ indicators: [url] }),
      report({ id: 'o', indicators: [url], scamTypeId: 'z', incidentDate: '2020-01-01' }),
    );
    const emailOnly = scoreCandidate(
      report({ indicators: [email] }),
      report({ id: 'o', indicators: [email], scamTypeId: 'z', incidentDate: '2020-01-01' }),
    );
    expect(urlOnly.score).toBe(40);
    expect(emailOnly.score).toBe(30);
    expect(emailOnly.level).toBe(MatchLevel.MEDIUM);
  });

  it('maps scores to levels', () => {
    expect(levelFor(50)).toBe(MatchLevel.HIGH);
    expect(levelFor(20)).toBe(MatchLevel.MEDIUM);
    expect(levelFor(19)).toBe(MatchLevel.NONE);
  });
});
