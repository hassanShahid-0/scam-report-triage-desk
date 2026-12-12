import { INDICATOR_TYPES } from '../utils/constants';

/**
 * Editable list of indicators (type + value). Controlled: the parent owns `value`.
 * errors use keys like "indicators.0.value" so server messages map straight on.
 */
export default function IndicatorInput({ value, onChange, errors = {} }) {
  const update = (index, patch) => onChange(value.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  const remove = (index) => onChange(value.filter((_, i) => i !== index));
  const add = () => onChange([...value, { type: 'PHONE', value: '' }]);

  return (
    <fieldset className="mb-3">
      <legend className="form-label fw-semibold fs-6 mb-1">Scammer details</legend>
      <p className="form-text mt-0 mb-2">
        Add every phone number, account, website, email or social handle the scammer used. These are how we connect your
        report to others about the same scammer.
      </p>
      {value.length === 0 && <p className="small text-muted-strong fst-italic mb-2">No details added yet.</p>}
      {value.map((row, i) => {
        const err = errors[`indicators.${i}.value`] || errors[`indicators.${i}.type`];
        const meta = INDICATOR_TYPES[row.type];
        return (
          <div className="row g-2 align-items-start mb-2" key={i}>
            <div className="col-12 col-sm-4">
              <label className="visually-hidden" htmlFor={`field-indicators-${i}-type`}>Detail {i + 1} type</label>
              <select id={`field-indicators-${i}-type`} className="form-select" value={row.type} onChange={(e) => update(i, { type: e.target.value })}>
                {Object.entries(INDICATOR_TYPES).map(([k, m]) => (
                  <option key={k} value={k}>{m.label}</option>
                ))}
              </select>
            </div>
            <div className="col">
              <label className="visually-hidden" htmlFor={`field-indicators-${i}-value`}>Detail {i + 1} value</label>
              <input
                id={`field-indicators-${i}-value`}
                className={`form-control ${err ? 'is-invalid' : ''}`}
                value={row.value}
                placeholder={meta?.placeholder}
                aria-invalid={err ? 'true' : undefined}
                aria-describedby={err ? `field-indicators-${i}-error` : undefined}
                onChange={(e) => update(i, { value: e.target.value })}
              />
              {err && <div id={`field-indicators-${i}-error`} className="invalid-feedback d-block">{err}</div>}
            </div>
            <div className="col-auto">
              <button type="button" className="btn btn-outline-danger" onClick={() => remove(i)} aria-label={`Remove detail ${i + 1}`}>
                <i className="bi bi-x-lg" aria-hidden="true" />
              </button>
            </div>
          </div>
        );
      })}
      <button type="button" className="btn btn-outline-primary btn-sm" onClick={add} disabled={value.length >= 20}>
        <i className="bi bi-plus-lg me-1" aria-hidden="true" />
        Add a detail
      </button>
    </fieldset>
  );
}
