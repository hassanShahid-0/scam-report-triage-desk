import { IndicatorType } from '../common/enums';
import { IndicatorNormalizer } from './indicator-normalizer';

describe('IndicatorNormalizer', () => {
  const n = new IndicatorNormalizer('92');

  it.each([
    '0300-123 4567',
    '+92 300 1234567',
    '0300 1234567',
    '(0300) 123-4567',
    '0092 300 1234567',
    '923001234567',
  ])('maps phone variant %p to one canonical value', (raw) => {
    expect(n.normalize(IndicatorType.PHONE, raw)).toBe('923001234567');
  });

  it('normalises bank accounts and IBANs (spaces, dashes, case)', () => {
    expect(n.normalize(IndicatorType.BANK_ACCOUNT, 'pk36 scbl-0000 0011 2345 6702')).toBe(
      'PK36SCBL0000001123456702',
    );
    expect(n.validate(IndicatorType.BANK_ACCOUNT, 'PK36SCBL0000001123456702')).toBeNull();
    expect(n.validate(IndicatorType.BANK_ACCOUNT, 'PK36SCBL00')).toMatch(/IBAN/);
  });

  it('matches mobile-wallet numbers through their phone number', () => {
    expect(n.normalize(IndicatorType.WALLET, '0345-5550202')).toBe('923455550202');
    expect(n.normalize(IndicatorType.WALLET, 'usdt-trc20 abc123')).toBe('USDTTRC20ABC123');
  });

  it.each([
    'https://www.Scam-Site.example/pay/?ref=1',
    'http://scam-site.example/pay',
    'scam-site.example/pay/',
    'WWW.SCAM-SITE.EXAMPLE/pay#top',
  ])('maps URL variant %p to host + path', (raw) => {
    expect(n.normalize(IndicatorType.URL, raw)).toBe('scam-site.example/pay');
  });

  it('lower-cases and trims emails', () => {
    expect(n.normalize(IndicatorType.EMAIL, '  HR@Example.COM ')).toBe('hr@example.com');
  });

  it.each([
    '@Quick_Profit',
    'quick_profit',
    'https://www.instagram.com/quick_profit/',
    'x.com/Quick_Profit?s=20',
    't.me/quick_profit',
  ])('maps social handle variant %p to one value', (raw) => {
    expect(n.normalize(IndicatorType.SOCIAL_HANDLE, raw)).toBe('quick_profit');
  });

  it('masks phone and account numbers for list views', () => {
    expect(n.mask(IndicatorType.PHONE, '923001234567')).toBe('03•••••••67');
    expect(n.mask(IndicatorType.BANK_ACCOUNT, 'PK36SCBL0000001123456702')).toMatch(/^PK36•+6702$/);
    expect(n.mask(IndicatorType.EMAIL, 'hr@example.com')).toBe('h•••@example.com');
  });

  it('rejects implausible values', () => {
    expect(n.validate(IndicatorType.PHONE, '123')).not.toBeNull();
    expect(n.validate(IndicatorType.URL, 'not a url')).not.toBeNull();
    expect(n.validate(IndicatorType.EMAIL, 'nobody')).not.toBeNull();
  });

  it('normalises search terms so a formatted phone finds the stored value', () => {
    expect(n.normalizeSearchTerm('0300-123 4567')).toBe('923001234567');
    expect(n.normalizeSearchTerm('SRD-2026')).toBe('srd2026');
  });
});
