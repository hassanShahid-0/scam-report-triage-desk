import { CaseStatus, ReportStatus } from './enums';
import { canMoveCase, canOfficerMoveReport } from './lifecycle';

describe('status lifecycles', () => {
  it('allows the documented report transitions only', () => {
    expect(canOfficerMoveReport(ReportStatus.SUBMITTED, ReportStatus.UNDER_REVIEW)).toBe(true);
    expect(canOfficerMoveReport(ReportStatus.UNDER_REVIEW, ReportStatus.CLOSED)).toBe(true);
    expect(canOfficerMoveReport(ReportStatus.SUBMITTED, ReportStatus.CLOSED)).toBe(false);
    expect(canOfficerMoveReport(ReportStatus.REJECTED, ReportStatus.UNDER_REVIEW)).toBe(false);
    expect(canOfficerMoveReport(ReportStatus.CLOSED, ReportStatus.SUBMITTED)).toBe(false);
  });

  it('allows the documented case transitions only', () => {
    expect(canMoveCase(CaseStatus.OPEN, CaseStatus.INVESTIGATING)).toBe(true);
    expect(canMoveCase(CaseStatus.RESOLVED, CaseStatus.INVESTIGATING)).toBe(true);
    expect(canMoveCase(CaseStatus.OPEN, CaseStatus.ESCALATED)).toBe(false);
    expect(canMoveCase(CaseStatus.CLOSED, CaseStatus.OPEN)).toBe(false);
  });
});
