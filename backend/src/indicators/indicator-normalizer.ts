import { IndicatorType } from '../common/enums';

export interface NormalizedIndicator {
  type: IndicatorType;
  normalizedValue: string;
  maskedValue: string;
}

const SOCIAL_PREFIXES = [
  'facebook.com/',
  'fb.com/',
  'instagram.com/',
  'twitter.com/',
  'x.com/',
  'tiktok.com/',
  't.me/',
  'telegram.me/',
  'linkedin.com/in/',
  'youtube.com/',
  'snapchat.com/add/',
  'threads.net/',
];

const BULLET = '•';

/**
 * Pure, dependency-free normaliser (Section 5.2). Two spellings of the same
 * identifier always produce the same canonical value, e.g.
 * '0300-123 4567' and '+92 300 1234567' both become '923001234567'.
 */
export class IndicatorNormalizer {
  constructor(private readonly countryCode: string = '92') {}

  normalize(type: IndicatorType, raw: string): string {
    const value = (raw ?? '').trim();
    switch (type) {
      case IndicatorType.PHONE:
        return this.normalizePhone(value);
      case IndicatorType.WALLET:
        // Mobile-wallet accounts (JazzCash, Easypaisa...) are identified by a phone number.
        return this.looksLikePhone(value)
          ? this.normalizePhone(value)
          : this.normalizeAccount(value);
      case IndicatorType.BANK_ACCOUNT:
        return this.normalizeAccount(value);
      case IndicatorType.URL:
        return this.normalizeUrl(value);
      case IndicatorType.EMAIL:
        return value.toLowerCase();
      case IndicatorType.SOCIAL_HANDLE:
        return this.normalizeHandle(value);
      default:
        return value;
    }
  }

  /** Returns an error message when the normalised value is not plausible for its type. */
  validate(type: IndicatorType, normalized: string): string | null {
    switch (type) {
      case IndicatorType.PHONE:
        return /^\d{8,15}$/.test(normalized) ? null : 'Phone number must contain 8 to 15 digits';
      case IndicatorType.WALLET:
        return /^[A-Z0-9]{6,34}$/.test(normalized) || /^\d{8,15}$/.test(normalized)
          ? null
          : 'Wallet must be a phone number or 6 to 34 letters/digits';
      case IndicatorType.BANK_ACCOUNT:
        if (!/^[A-Z0-9]{6,34}$/.test(normalized))
          return 'Account number must be 6 to 34 letters/digits';
        if (/^PK\d{2}/.test(normalized) && normalized.length !== 24) {
          return 'A Pakistani IBAN must be PK followed by 22 characters';
        }
        return null;
      case IndicatorType.URL:
        return /^[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}(:\d{1,5})?(\/\S*)?$/.test(normalized)
          ? null
          : 'Website must be a valid address such as example.com/page';
      case IndicatorType.EMAIL:
        return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(normalized)
          ? null
          : 'Email address is not valid';
      case IndicatorType.SOCIAL_HANDLE:
        return /^[a-z0-9._-]{2,100}$/.test(normalized)
          ? null
          : 'Social handle may only contain letters, digits, dot, dash and underscore';
      default:
        return 'Unknown indicator type';
    }
  }

  /** Masked form used in lists and the audit log (e.g. 03•••••••67). */
  mask(type: IndicatorType, normalized: string): string {
    switch (type) {
      case IndicatorType.PHONE:
        return this.maskMiddle(this.toLocalPhone(normalized), 2, 2);
      case IndicatorType.WALLET:
        return /^\d+$/.test(normalized)
          ? this.maskMiddle(this.toLocalPhone(normalized), 2, 2)
          : this.maskAccount(normalized);
      case IndicatorType.BANK_ACCOUNT:
        return this.maskAccount(normalized);
      case IndicatorType.EMAIL: {
        const [local, domain] = normalized.split('@');
        return `${local.charAt(0)}${BULLET.repeat(3)}@${domain ?? ''}`;
      }
      case IndicatorType.URL: {
        const slash = normalized.indexOf('/');
        return slash === -1 ? normalized : `${normalized.slice(0, slash)}/…`;
      }
      case IndicatorType.SOCIAL_HANDLE:
        return `@${normalized}`;
      default:
        return this.maskMiddle(normalized, 2, 2);
    }
  }

  build(type: IndicatorType, raw: string): NormalizedIndicator {
    const normalizedValue = this.normalize(type, raw);
    return { type, normalizedValue, maskedValue: this.mask(type, normalizedValue) };
  }

  /** Normalises free-text search so '0300-1234567' finds '923001234567'. */
  normalizeSearchTerm(term: string): string {
    const compact = term
      .trim()
      .toLowerCase()
      .replace(/[\s\-()]/g, '');
    if (/^\+?\d{6,}$/.test(compact) || /^00\d+$/.test(compact)) return this.normalizePhone(compact);
    return compact
      .replace(/^https?:\/\//, '')
      .replace(/^www\./, '')
      .replace(/^@/, '');
  }

  looksLikePhone(value: string): boolean {
    return /^(\+|0)[\d\s\-()]{7,}$/.test(value.trim());
  }

  private normalizePhone(value: string): string {
    let s = value.replace(/[\s\-().]/g, '');
    if (s.startsWith('+')) s = s.slice(1);
    else if (s.startsWith('00')) s = s.slice(2);
    else if (s.startsWith('0')) s = this.countryCode + s.slice(1);
    return s.replace(/\D/g, '');
  }

  private normalizeAccount(value: string): string {
    return value.replace(/[\s-]/g, '').toUpperCase();
  }

  private normalizeUrl(value: string): string {
    let s = value.toLowerCase();
    s = s.replace(/^[a-z][a-z0-9+.-]*:\/\//, '');
    s = s.replace(/^www\./, '');
    s = s.split('#')[0].split('?')[0];
    return s.replace(/\/+$/, '');
  }

  private normalizeHandle(value: string): string {
    let s = value.toLowerCase();
    s = s.replace(/^[a-z]+:\/\//, '').replace(/^(www\.|m\.|mobile\.)/, '');
    for (const prefix of SOCIAL_PREFIXES) {
      if (s.startsWith(prefix)) {
        s = s.slice(prefix.length);
        break;
      }
    }
    s = s.split(/[?#]/)[0].replace(/\/+$/, '');
    return s.replace(/^@+/, '');
  }

  private toLocalPhone(digits: string): string {
    if (digits.startsWith(this.countryCode) && digits.length >= this.countryCode.length + 7) {
      return `0${digits.slice(this.countryCode.length)}`;
    }
    return digits;
  }

  private maskAccount(value: string): string {
    return value.length > 8 ? this.maskMiddle(value, 4, 4) : this.maskMiddle(value, 2, 2);
  }

  private maskMiddle(value: string, keepStart: number, keepEnd: number): string {
    if (value.length <= keepStart + keepEnd) return BULLET.repeat(value.length);
    const hidden = value.length - keepStart - keepEnd;
    return value.slice(0, keepStart) + BULLET.repeat(hidden) + value.slice(value.length - keepEnd);
  }
}
