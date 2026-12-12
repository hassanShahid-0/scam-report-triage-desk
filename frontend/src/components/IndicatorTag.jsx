import { INDICATOR_TYPES } from '../utils/constants';

/** Evidence tag for one indicator (phone, account, URL...). */
export default function IndicatorTag({ indicator, showFull = false, shared = false }) {
  const meta = INDICATOR_TYPES[indicator.type] ?? { label: indicator.type, icon: 'tag' };
  const value = showFull && indicator.value ? indicator.value : indicator.maskedValue;
  return (
    <span className={`evidence-tag ${shared ? 'is-shared' : ''}`} title={`${meta.label}: ${value}`}>
      <i className={`bi bi-${meta.icon}`} aria-hidden="true" />
      <span className="tag-type">{meta.label}</span>
      <span className="tag-value">{value}</span>
      {shared && <span className="visually-hidden">(shared with this report)</span>}
    </span>
  );
}
