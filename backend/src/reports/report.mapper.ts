import { CASE_TRANSITIONS, OFFICER_REPORT_TRANSITIONS } from '../common/lifecycle';
import { Role } from '../common/enums';
import { AuthUser } from '../common/types';
import { levelFor } from '../indicators/match-scorer';
import { Indicator } from '../indicators/indicator.entity';
import { Report } from './entities/report.entity';

/**
 * Explicit response mapping per role (data minimisation, Section 3):
 * - lists always show masked indicators;
 * - officer-only fields (officerNotes, flags, match score, reporter identity)
 *   are never included for reporters.
 */
export function toIndicatorView(indicator: Indicator, includeFullValue: boolean) {
  return {
    id: indicator.id,
    type: indicator.type,
    maskedValue: indicator.maskedValue,
    ...(includeFullValue ? { value: indicator.normalizedValue } : {}),
  };
}

export function toReportListItem(report: Report, user: AuthUser) {
  const officer = user.role === Role.OFFICER;
  const base = {
    id: report.id,
    referenceNo: report.referenceNo,
    title: report.title,
    status: report.status,
    statusReason: report.statusReason,
    incidentDate: report.incidentDate,
    contactMethod: report.contactMethod,
    amountLost: report.amountLost,
    createdAt: report.createdAt,
    updatedAt: report.updatedAt,
    scamType: report.scamType ? { id: report.scamType.id, name: report.scamType.name } : null,
    indicators: (report.indicators ?? []).map((i) => toIndicatorView(i, false)),
  };
  if (!officer) return base;
  return {
    ...base,
    flagged: report.flagged,
    matchScore: report.matchScore,
    matchLevel: levelFor(report.matchScore),
    caseId: report.caseId,
    case: report.case
      ? { id: report.case.id, caseNumber: report.case.caseNumber, status: report.case.status }
      : null,
    reporter: report.reporter
      ? { id: report.reporter.id, fullName: report.reporter.fullName }
      : null,
  };
}

export function toReportDetail(report: Report, user: AuthUser, timeline: unknown[]) {
  const officer = user.role === Role.OFFICER;
  const owner = report.reporterId === user.id;
  const base = {
    ...toReportListItem(report, user),
    description: report.description,
    indicators: (report.indicators ?? []).map((i) => toIndicatorView(i, officer || owner)),
    evidence: (report.evidence ?? [])
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
      .map((e) => ({
        id: e.id,
        originalName: e.originalName,
        mimeType: e.mimeType,
        sizeBytes: e.sizeBytes,
        createdAt: e.createdAt,
        uploadedBy: officer
          ? { id: e.uploadedById, fullName: e.uploadedBy?.fullName ?? null }
          : { label: e.uploadedById === user.id ? 'You' : 'Case officer' },
      })),
    canEdit: owner && report.status === 'SUBMITTED',
    canWithdraw: owner && report.status === 'SUBMITTED',
    timeline,
  };
  if (!officer) {
    return {
      ...base,
      case: report.case ? { caseNumber: report.case.caseNumber, status: report.case.status } : null,
    };
  }
  return {
    ...base,
    officerNotes: report.officerNotes,
    suggestedCaseId: report.suggestedCaseId,
    suggestedCase: report.suggestedCase
      ? {
          id: report.suggestedCase.id,
          caseNumber: report.suggestedCase.caseNumber,
          title: report.suggestedCase.title,
          status: report.suggestedCase.status,
        }
      : null,
    reporter: report.reporter
      ? { id: report.reporter.id, fullName: report.reporter.fullName, email: report.reporter.email }
      : null,
    allowedStatusTransitions: OFFICER_REPORT_TRANSITIONS[report.status],
    canDelete: !report.caseId,
    caseAllowedTransitions: report.case ? CASE_TRANSITIONS[report.case.status] : [],
  };
}
