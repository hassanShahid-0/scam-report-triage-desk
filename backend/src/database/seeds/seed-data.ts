import {
  ActionStatus,
  ActionType,
  CaseSeverity,
  CaseStatus,
  ContactMethod,
  IndicatorType,
  RiskLevel,
} from '../../common/enums';

/*
 * SYNTHETIC DATA ONLY. Phone numbers use the 555 block, IBANs contain "SYNT",
 * and every domain ends in .example - none of it belongs to a real person.
 */

export const SCAM_TYPES = [
  {
    name: 'Fake payment request',
    riskLevel: RiskLevel.HIGH,
    description:
      'Prize, lucky-draw or refund messages that ask the victim to send money or an OTP.',
  },
  {
    name: 'Voice-clone call',
    riskLevel: RiskLevel.HIGH,
    description: 'AI-cloned voice of a relative or boss asking for urgent money.',
  },
  {
    name: 'Fake job offer',
    riskLevel: RiskLevel.MEDIUM,
    description: 'Jobs that require a registration, visa or training fee up front.',
  },
  {
    name: 'Investment/crypto',
    riskLevel: RiskLevel.HIGH,
    description: 'Guaranteed-return trading, crypto signals or doubling schemes.',
  },
  {
    name: 'Impersonation',
    riskLevel: RiskLevel.MEDIUM,
    description: 'Caller pretends to be a bank, telecom or government officer.',
  },
  {
    name: 'Online shopping fraud',
    riskLevel: RiskLevel.MEDIUM,
    description: 'Fake stores or sellers that take payment and never deliver.',
  },
  {
    name: 'Romance scam',
    riskLevel: RiskLevel.MEDIUM,
    description: 'Online relationship used to extract gifts or money.',
  },
  {
    name: 'Phishing / OTP theft',
    riskLevel: RiskLevel.HIGH,
    description: 'Links or calls that steal login details, card numbers or one-time codes.',
  },
];

export const OFFICERS = [
  { fullName: 'Imran Qureshi', email: 'officer1@srtd.test' },
  { fullName: 'Nadia Hussain', email: 'officer2@srtd.test' },
];

export const REPORTERS = [
  { fullName: 'Ayesha Khan', email: 'reporter1@srtd.test' },
  { fullName: 'Bilal Ahmed', email: 'reporter2@srtd.test' },
  { fullName: 'Sana Malik', email: 'reporter3@srtd.test' },
  { fullName: 'Usman Tariq', email: 'reporter4@srtd.test' },
  { fullName: 'Hira Shah', email: 'reporter5@srtd.test' },
];

type Ind = [IndicatorType, string];
const P = IndicatorType.PHONE;
const B = IndicatorType.BANK_ACCOUNT;
const W = IndicatorType.WALLET;
const U = IndicatorType.URL;
const E = IndicatorType.EMAIL;
const S = IndicatorType.SOCIAL_HANDLE;

export interface SeedReport {
  key: string;
  reporter: number;
  scamType: number;
  title: string;
  description: string;
  contactMethod: ContactMethod;
  amountLost: number;
  daysAgo: number;
  indicators: Ind[];
  /** Officer triage applied after submission (linked reports are handled by their case). */
  triage?: { status: 'UNDER_REVIEW' | 'REJECTED' | 'CLOSED'; reason?: string; notes?: string };
}

export const REPORTS: SeedReport[] = [
  // ---- Cluster A: lucky-draw prize calls (phone 0311-5550101 + JazzCash-style wallet 0345-5550202)
  {
    key: 'A1',
    reporter: 0,
    scamType: 0,
    daysAgo: 70,
    contactMethod: ContactMethod.CALL,
    amountLost: 15000,
    title: 'Caller said I won a lucky draw and asked for a fee',
    description:
      'A man called claiming I had won a mobile network lucky draw of Rs 500,000. He asked me to send a processing fee to a mobile wallet before the prize could be released.',
    indicators: [
      [P, '0311-5550101'],
      [W, '0345-5550202'],
    ],
  },
  {
    key: 'A2',
    reporter: 1,
    scamType: 0,
    daysAgo: 63,
    contactMethod: ContactMethod.CALL,
    amountLost: 8500,
    title: 'Prize call asking for tax payment before release',
    description:
      'Received a call saying my number was selected for a prize. The caller was very polite and asked me to pay income tax on the prize amount first. I paid and he stopped answering.',
    indicators: [[P, '+92 311 5550101']],
  },
  {
    key: 'A3',
    reporter: 2,
    scamType: 0,
    daysAgo: 55,
    contactMethod: ContactMethod.SMS,
    amountLost: 22000,
    title: 'SMS about prize followed by a call demanding money',
    description:
      'Got an SMS saying congratulations you won a prize, call this number. When I called they told me to transfer money to a wallet for courier and documentation charges.',
    indicators: [
      [P, '0311 555 0101'],
      [W, '03455550202'],
    ],
  },
  {
    key: 'A4',
    reporter: 3,
    scamType: 0,
    daysAgo: 47,
    contactMethod: ContactMethod.WHATSAPP,
    amountLost: 5000,
    title: 'WhatsApp lucky draw message with wallet number',
    description:
      'A WhatsApp message with a fake logo said I won a car in a lucky draw. They sent a wallet number for the registration charges and kept asking for more money.',
    indicators: [[W, '+92-345-5550202']],
  },
  {
    key: 'A5',
    reporter: 4,
    scamType: 0,
    daysAgo: 40,
    contactMethod: ContactMethod.CALL,
    amountLost: 30000,
    title: 'Lucky draw caller took money for prize clearance',
    description:
      'Caller claimed to be from the prize department and said my prize would be cancelled unless I paid clearance charges within one hour. I sent the money in two parts.',
    indicators: [[P, '0311-5550101']],
  },
  {
    key: 'A6',
    reporter: 2,
    scamType: 0,
    daysAgo: 12,
    contactMethod: ContactMethod.CALL,
    amountLost: 12000,
    title: 'Same prize caller again with a claim form link',
    description:
      'The same kind of prize call happened to my mother. This time they also sent a link to a claim form that asked for her CNIC and wallet PIN before transferring the prize.',
    indicators: [
      [P, '0311-5550101'],
      [U, 'https://luckydraw-claim.example/form?id=77'],
    ],
  },

  // ---- Cluster B: fake overseas job offers (email, phone 0322-5550303, IBAN ...0303)
  {
    key: 'B1',
    reporter: 3,
    scamType: 2,
    daysAgo: 60,
    contactMethod: ContactMethod.EMAIL,
    amountLost: 7000,
    title: 'Overseas job offer asking for visa processing fee',
    description:
      'I received an email offering a warehouse job abroad with a high salary. They asked me to deposit a visa processing fee into a bank account before the interview.',
    indicators: [
      [E, 'hr@globalcareers-hiring.example'],
      [B, 'PK00SYNT0000000000000303'],
    ],
  },
  {
    key: 'B2',
    reporter: 4,
    scamType: 2,
    daysAgo: 52,
    contactMethod: ContactMethod.WHATSAPP,
    amountLost: 9500,
    title: 'WhatsApp recruiter demanded registration fee',
    description:
      'A recruiter on WhatsApp promised a hotel job in the Gulf. After a short chat he demanded a registration fee and medical test charges into a bank account.',
    indicators: [
      [P, '0322-5550303'],
      [B, 'pk00 synt 0000 0000 0000 0303'],
    ],
  },
  {
    key: 'B3',
    reporter: 0,
    scamType: 2,
    daysAgo: 44,
    contactMethod: ContactMethod.EMAIL,
    amountLost: 0,
    title: 'Suspicious job offer email asking for documents and fee',
    description:
      'Received a job offer email for a position I never applied for. They asked for my passport copy and a training fee. I did not pay but want to report it.',
    indicators: [[E, 'HR@GlobalCareers-Hiring.example']],
  },
  {
    key: 'B4',
    reporter: 1,
    scamType: 2,
    daysAgo: 30,
    contactMethod: ContactMethod.SOCIAL,
    amountLost: 12000,
    title: 'Instagram job page took training fee',
    description:
      'An Instagram page advertised online data entry jobs. After I contacted them, they asked for a training fee and then a security deposit. They blocked me after payment.',
    indicators: [
      [P, '+92 322 5550303'],
      [S, '@globalcareers_hr_desk'],
    ],
  },
  {
    key: 'B5',
    reporter: 2,
    scamType: 2,
    daysAgo: 9,
    contactMethod: ContactMethod.EMAIL,
    amountLost: 6000,
    title: 'Job offer email followed by call asking for fee',
    description:
      'Got a job offer email and then a call from the same company asking for an urgent visa fee. The call came from a number that other people online also complained about.',
    indicators: [
      [E, 'hr@globalcareers-hiring.example'],
      [P, '0322-5550303'],
    ],
  },

  // ---- Cluster C: crypto investment scheme (URL, social handle, wallet)
  {
    key: 'C1',
    reporter: 1,
    scamType: 3,
    daysAgo: 58,
    contactMethod: ContactMethod.SOCIAL,
    amountLost: 150000,
    title: 'Crypto signals group promised double returns',
    description:
      'Joined a crypto signals group that promised to double my investment in two weeks. The website showed fake profits and never allowed withdrawal of funds.',
    indicators: [
      [U, 'https://www.quickprofit-crypto.example/invest?ref=123'],
      [S, '@quickprofit_signals'],
    ],
  },
  {
    key: 'C2',
    reporter: 3,
    scamType: 3,
    daysAgo: 35,
    contactMethod: ContactMethod.WEBSITE,
    amountLost: 85000,
    title: 'Investment website blocked withdrawal',
    description:
      'I invested through a trading website that showed my balance growing every day. When I tried to withdraw, they asked for a withdrawal tax and then blocked my account.',
    indicators: [
      [U, 'quickprofit-crypto.example/invest/'],
      [W, 'USDT-TRC20-QPDEMO0001'],
    ],
  },
  {
    key: 'C3',
    reporter: 4,
    scamType: 3,
    daysAgo: 21,
    contactMethod: ContactMethod.SOCIAL,
    amountLost: 40000,
    title: 'Instagram trader asked me to send USDT',
    description:
      'An Instagram account posting luxury lifestyle photos offered account management. I sent USDT to their wallet and they stopped replying after showing fake profits.',
    indicators: [
      [S, 'instagram.com/quickprofit_signals'],
      [W, 'usdt trc20 qpdemo0001'],
    ],
  },
  {
    key: 'C4',
    reporter: 0,
    scamType: 3,
    daysAgo: 6,
    contactMethod: ContactMethod.WEBSITE,
    amountLost: 220000,
    title: 'Lost savings on a crypto investment site',
    description:
      'My brother invested our savings on a crypto investment website recommended by a friend. Withdrawal has been pending for weeks and support no longer replies.',
    indicators: [[U, 'http://quickprofit-crypto.example/invest']],
  },
  {
    key: 'C5',
    reporter: 2,
    scamType: 3,
    daysAgo: 3,
    contactMethod: ContactMethod.SOCIAL,
    amountLost: 0,
    title: 'Crypto signals account messaging students',
    description:
      'A social media account is messaging students offering guaranteed crypto profits. I did not invest but the pattern looks like the scheme people are warning about.',
    indicators: [[S, '@QuickProfit_Signals']],
  },

  // ---- Cluster D: voice-clone calls (phone 0333-5550404, IBAN ...0404) - awaiting a case
  {
    key: 'D1',
    reporter: 2,
    scamType: 1,
    daysAgo: 20,
    contactMethod: ContactMethod.CALL,
    amountLost: 50000,
    title: 'Voice sounded exactly like my son asking for money',
    description:
      'I got a call where the voice sounded exactly like my son saying he was arrested and needed money urgently for bail. I transferred money to the account the caller gave.',
    indicators: [
      [P, '0333-5550404'],
      [B, 'PK00SYNT0000000000000404'],
    ],
    triage: {
      status: 'UNDER_REVIEW',
      notes: 'Likely voice-clone; check for similar reports this month.',
    },
  },
  {
    key: 'D2',
    reporter: 3,
    scamType: 1,
    daysAgo: 14,
    contactMethod: ContactMethod.WHATSAPP,
    amountLost: 35000,
    title: 'WhatsApp voice note from fake boss asking transfer',
    description:
      'A WhatsApp voice note that sounded like my manager asked me to urgently transfer money for a client payment. My manager later confirmed he never sent it.',
    indicators: [[P, '+923335550404']],
  },
  {
    key: 'D3',
    reporter: 4,
    scamType: 1,
    daysAgo: 8,
    contactMethod: ContactMethod.CALL,
    amountLost: 60000,
    title: 'Cloned voice of uncle asking for hospital payment',
    description:
      'Caller used what sounded like my uncle voice saying he had an accident and needed money for the hospital. The bank account they gave was in a stranger name.',
    indicators: [[B, 'PK00 SYNT 0000 0000 0000 0404']],
  },
  {
    key: 'D4',
    reporter: 1,
    scamType: 1,
    daysAgo: 2,
    contactMethod: ContactMethod.CALL,
    amountLost: 25000,
    title: 'AI voice call pretending to be my daughter',
    description:
      'Received a crying call that sounded like my daughter asking for money urgently. She was safe at home. The caller insisted on a transfer to a bank account immediately.',
    indicators: [
      [P, '0333 5550404'],
      [B, 'PK00SYNT0000000000000404'],
    ],
  },

  // ---- Cluster E: fake bank officer (phone 0300-5550505) - resolved case
  {
    key: 'E1',
    reporter: 0,
    scamType: 4,
    daysAgo: 68,
    contactMethod: ContactMethod.CALL,
    amountLost: 18000,
    title: 'Fake bank officer asked for card PIN',
    description:
      'Caller claimed to be from my bank fraud department and said my card was blocked. He asked for the card PIN and the code sent by SMS, then money was withdrawn.',
    indicators: [[P, '0300-5550505']],
  },
  {
    key: 'E2',
    reporter: 3,
    scamType: 4,
    daysAgo: 61,
    contactMethod: ContactMethod.CALL,
    amountLost: 0,
    title: 'Call from fake bank helpline about ATM card',
    description:
      'Someone called saying they were from the bank helpline and needed to verify my ATM card. I became suspicious and disconnected but they called several times.',
    indicators: [[P, '+92 300 5550505']],
  },

  // ---- Cluster F: fake online store (URL) - closed case
  {
    key: 'F1',
    reporter: 1,
    scamType: 5,
    daysAgo: 75,
    contactMethod: ContactMethod.WEBSITE,
    amountLost: 45000,
    title: 'Paid for a phone that never arrived',
    description:
      'Ordered a phone from a website offering very low prices. They only accepted advance bank transfer and the parcel never arrived. The website stopped responding.',
    indicators: [[U, 'http://cheap-iphones-pk.example/']],
  },
  {
    key: 'F2',
    reporter: 4,
    scamType: 5,
    daysAgo: 72,
    contactMethod: ContactMethod.WEBSITE,
    amountLost: 38000,
    title: 'Online store took advance payment and vanished',
    description:
      'A website selling phones at half price took my advance payment and sent a fake tracking number. Customer support email bounced after a few days.',
    indicators: [
      [U, 'cheap-iphones-pk.example'],
      [E, 'orders@cheap-iphones-pk.example'],
    ],
  },

  // ---- Standalone reports (unique indicators, various statuses)
  {
    key: 'S1',
    reporter: 0,
    scamType: 6,
    daysAgo: 50,
    contactMethod: ContactMethod.SOCIAL,
    amountLost: 70000,
    title: 'Online friend asked for money for customs clearance',
    description:
      'A person I met online said they had sent me a gift parcel that was stuck in customs. They asked me to pay customs clearance charges several times.',
    indicators: [[S, '@sweet_heart_demo_01']],
    triage: { status: 'UNDER_REVIEW' },
  },
  {
    key: 'S2',
    reporter: 1,
    scamType: 7,
    daysAgo: 45,
    contactMethod: ContactMethod.SMS,
    amountLost: 0,
    title: 'SMS link asking to verify bank account',
    description:
      'Received an SMS saying my bank account will be blocked unless I verify it through a link. I did not open it but I am reporting the message here.',
    indicators: [[U, 'secure-bank-verify.example/login']],
    triage: {
      status: 'REJECTED',
      reason:
        'No loss occurred and the link is already on the public phishing advisory list. Thank you for reporting.',
    },
  },
  {
    key: 'S3',
    reporter: 2,
    scamType: 7,
    daysAgo: 38,
    contactMethod: ContactMethod.SMS,
    amountLost: 3000,
    title: 'OTP shared with caller pretending to be telecom',
    description:
      'A caller said my SIM would be blocked unless I shared a verification code. After I shared it, a small amount was deducted from my mobile account.',
    indicators: [[P, '0301-5550606']],
    triage: {
      status: 'CLOSED',
      reason:
        'Your mobile operator confirmed the deducted amount was reversed. The report is now closed.',
    },
  },
  {
    key: 'S4',
    reporter: 3,
    scamType: 5,
    daysAgo: 27,
    contactMethod: ContactMethod.SOCIAL,
    amountLost: 4500,
    title: 'Facebook page sold fake branded shoes',
    description:
      'A Facebook page selling branded shoes took advance payment and delivered low quality fake shoes. They refused a refund and blocked me on messenger.',
    indicators: [[S, 'https://facebook.com/demo.shop.deals']],
  },
  {
    key: 'S5',
    reporter: 4,
    scamType: 6,
    daysAgo: 18,
    contactMethod: ContactMethod.WHATSAPP,
    amountLost: 25000,
    title: 'Romance contact asked for emergency loan',
    description:
      'Someone I was chatting with for months suddenly needed an emergency loan for a family member in hospital. After sending money the number stopped responding.',
    indicators: [[P, '0312-5550707']],
    triage: { status: 'UNDER_REVIEW' },
  },
  {
    key: 'S6',
    reporter: 0,
    scamType: 7,
    daysAgo: 11,
    contactMethod: ContactMethod.EMAIL,
    amountLost: 0,
    title: 'Email pretending to be a payment service',
    description:
      'Received an email saying my payment account was limited and asking me to log in through a link. The sender address had a number 1 instead of the letter l.',
    indicators: [[E, 'support@paypa1-security.example']],
  },
  {
    key: 'S7',
    reporter: 1,
    scamType: 0,
    daysAgo: 5,
    contactMethod: ContactMethod.SMS,
    amountLost: 2000,
    title: 'Refund SMS asked to send money first',
    description:
      'An SMS said I would receive a refund from a government scheme but I had to send a small verification amount to a wallet number first.',
    indicators: [[W, '0346-5550808']],
  },
  {
    key: 'S8',
    reporter: 3,
    scamType: 4,
    daysAgo: 1,
    contactMethod: ContactMethod.CALL,
    amountLost: 0,
    title: 'Caller claimed to be from a government office',
    description:
      'A caller said he was from a government office and that my national ID needed re-verification. He asked for personal details. The number was hidden.',
    indicators: [],
  },
];

export interface SeedCase {
  key: string;
  title: string;
  summary: string;
  severity: CaseSeverity;
  officer: number;
  reports: string[];
  statusPath: CaseStatus[];
  actions: { type: ActionType; status: ActionStatus; note: string; visibleToReporter: boolean }[];
}

export const CASES: SeedCase[] = [
  {
    key: 'A',
    title: 'Lucky-draw prize call ring (0311-5550101)',
    severity: CaseSeverity.CRITICAL,
    officer: 0,
    summary:
      'Repeated prize/lucky-draw calls from one number; money collected through one mobile wallet.',
    reports: ['A1', 'A2', 'A3', 'A4', 'A5'],
    statusPath: [CaseStatus.INVESTIGATING, CaseStatus.ESCALATED],
    actions: [
      {
        type: ActionType.ACCOUNT_FREEZE_REQUESTED,
        status: ActionStatus.DONE,
        visibleToReporter: true,
        note: 'Freeze request recorded for the receiving mobile wallet (simulation - no real system contacted).',
      },
      {
        type: ActionType.VICTIM_CONTACTED,
        status: ActionStatus.DONE,
        visibleToReporter: false,
        note: 'Called two victims to confirm transaction times and amounts.',
      },
      {
        type: ActionType.ESCALATED_TO_POLICE,
        status: ActionStatus.PENDING,
        visibleToReporter: true,
        note: 'Case file prepared for the cybercrime unit (simulation).',
      },
    ],
  },
  {
    key: 'B',
    title: 'Fake overseas job offers - registration fee',
    severity: CaseSeverity.HIGH,
    officer: 1,
    summary:
      'Recruiter email, WhatsApp number and one bank account used to collect visa and training fees.',
    reports: ['B1', 'B2', 'B3', 'B4'],
    statusPath: [CaseStatus.INVESTIGATING],
    actions: [
      {
        type: ActionType.ADVISORY_ISSUED,
        status: ActionStatus.DONE,
        visibleToReporter: true,
        note: 'Public advisory issued: genuine employers never ask for fees before an interview.',
      },
      {
        type: ActionType.PLATFORM_TAKEDOWN_REQUESTED,
        status: ActionStatus.PENDING,
        visibleToReporter: false,
        note: 'Takedown request drafted for the social media recruiting page.',
      },
    ],
  },
  {
    key: 'C',
    title: 'QuickProfit crypto investment scheme',
    severity: CaseSeverity.CRITICAL,
    officer: 0,
    summary: 'Website, signals account and one USDT wallet promising guaranteed returns.',
    reports: ['C1', 'C2', 'C3'],
    statusPath: [],
    actions: [],
  },
  {
    key: 'D',
    title: 'Fake bank officer calls asking for card PIN',
    severity: CaseSeverity.MEDIUM,
    officer: 1,
    summary: 'Caller impersonates a bank fraud department and asks for PIN and SMS codes.',
    reports: ['E1', 'E2'],
    statusPath: [CaseStatus.INVESTIGATING, CaseStatus.RESOLVED],
    actions: [
      {
        type: ActionType.VICTIM_CONTACTED,
        status: ActionStatus.DONE,
        visibleToReporter: true,
        note: 'Victims contacted and advised to block their cards and change PINs.',
      },
      {
        type: ActionType.ESCALATED_TO_BANK,
        status: ActionStatus.DONE,
        visibleToReporter: true,
        note: 'Bank notified about the impersonated helpline number (simulation).',
      },
    ],
  },
  {
    key: 'E',
    title: 'Fake online phone store',
    severity: CaseSeverity.HIGH,
    officer: 0,
    summary: 'Store website took advance bank transfers and never delivered.',
    reports: ['F1', 'F2'],
    statusPath: [
      CaseStatus.INVESTIGATING,
      CaseStatus.ESCALATED,
      CaseStatus.RESOLVED,
      CaseStatus.CLOSED,
    ],
    actions: [
      {
        type: ActionType.PLATFORM_TAKEDOWN_REQUESTED,
        status: ActionStatus.DONE,
        visibleToReporter: true,
        note: 'Hosting provider takedown requested for the store domain (simulation).',
      },
    ],
  },
];
