// Human-readable labels for API enums. Badges always show text (never colour alone).

export const REPORT_STATUS = {
  SUBMITTED: { label: 'Submitted', variant: 'secondary', icon: 'inbox' },
  UNDER_REVIEW: { label: 'Under review', variant: 'info', icon: 'search' },
  LINKED: { label: 'Linked to case', variant: 'primary', icon: 'link-45deg' },
  CLOSED: { label: 'Closed', variant: 'success', icon: 'check2-circle' },
  REJECTED: { label: 'Rejected', variant: 'danger', icon: 'x-circle' },
};

export const CASE_STATUS = {
  OPEN: { label: 'Open', variant: 'secondary', icon: 'folder2-open' },
  INVESTIGATING: { label: 'Investigating', variant: 'info', icon: 'search' },
  ESCALATED: { label: 'Escalated', variant: 'warning', icon: 'arrow-up-circle' },
  RESOLVED: { label: 'Resolved', variant: 'success', icon: 'check2-circle' },
  CLOSED: { label: 'Closed', variant: 'dark', icon: 'archive' },
};

export const ACTION_STATUS = {
  PENDING: { label: 'Pending', variant: 'warning', icon: 'hourglass-split' },
  DONE: { label: 'Done', variant: 'success', icon: 'check2' },
};

export const SEVERITY = {
  LOW: { label: 'Low', variant: 'secondary' },
  MEDIUM: { label: 'Medium', variant: 'info' },
  HIGH: { label: 'High', variant: 'warning' },
  CRITICAL: { label: 'Critical', variant: 'danger' },
};

export const RISK_LEVEL = { LOW: 'Low', MEDIUM: 'Medium', HIGH: 'High' };

export const CONTACT_METHODS = {
  CALL: 'Phone call',
  SMS: 'SMS',
  WHATSAPP: 'WhatsApp',
  EMAIL: 'Email',
  SOCIAL: 'Social media',
  WEBSITE: 'Website',
  OTHER: 'Other',
};

export const INDICATOR_TYPES = {
  PHONE: { label: 'Phone', icon: 'telephone', placeholder: 'e.g. 0300-123 4567' },
  BANK_ACCOUNT: { label: 'Bank account / IBAN', icon: 'bank', placeholder: 'e.g. PK36 SCBL 0000 0011 2345 6702' },
  WALLET: { label: 'Mobile wallet', icon: 'wallet2', placeholder: 'Wallet phone number or ID' },
  URL: { label: 'Website', icon: 'globe2', placeholder: 'e.g. fake-store.example/pay' },
  EMAIL: { label: 'Email', icon: 'envelope', placeholder: 'e.g. hr@fake-jobs.example' },
  SOCIAL_HANDLE: { label: 'Social handle', icon: 'at', placeholder: 'e.g. @fake_page or profile link' },
};

export const ACTION_TYPES = {
  ACCOUNT_FREEZE_REQUESTED: 'Account freeze requested',
  ESCALATED_TO_POLICE: 'Escalated to police',
  ESCALATED_TO_BANK: 'Escalated to bank',
  PLATFORM_TAKEDOWN_REQUESTED: 'Platform takedown requested',
  VICTIM_CONTACTED: 'Victim contacted',
  ADVISORY_ISSUED: 'Advisory issued',
};

export const AUDIT_ENTITY_TYPES = {
  Report: 'Report',
  Case: 'Case',
  CaseAction: 'Action',
  ScamType: 'Scam type',
  Evidence: 'Evidence',
  User: 'User',
};

export const MAX_UPLOAD_MB = 5;
export const ALLOWED_UPLOAD_TYPES = ['image/png', 'image/jpeg', 'application/pdf'];
export const PAGE_SIZES = [10, 20, 50];
