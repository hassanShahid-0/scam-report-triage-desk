/**
 * Table on desktop, stacked cards below 768px.
 * columns: [{ key, header, render?(row), sortKey?, className?, hideOnCard? }]
 */
export default function DataTable({ columns, rows, rowKey = 'id', caption, sort, onSort, rowClassName, cardTitle }) {
  const current = sort?.replace(/^-/, '');
  const desc = sort?.startsWith('-');

  const header = (col) => {
    if (!col.sortKey || !onSort) return col.header;
    const active = current === col.sortKey;
    const next = active && !desc ? `-${col.sortKey}` : col.sortKey;
    return (
      <button type="button" className="sort-btn" onClick={() => onSort(next)}>
        {col.header}
        <i className={`bi ${active ? (desc ? 'bi-sort-down' : 'bi-sort-up') : 'bi-arrow-down-up opacity-50'}`} aria-hidden="true" />
      </button>
    );
  };

  const cell = (col, row) => (col.render ? col.render(row) : row[col.key] ?? '—');

  return (
    <>
      <div className="table-wrap d-none d-md-block">
        <div className="table-responsive">
          <table className="table table-hover align-middle">
            {caption && <caption className="visually-hidden">{caption}</caption>}
            <thead>
              <tr>
                {columns.map((col) => (
                  <th
                    key={col.key}
                    scope="col"
                    className={col.className}
                    aria-sort={col.sortKey && current === col.sortKey ? (desc ? 'descending' : 'ascending') : undefined}
                  >
                    {header(col)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row[rowKey]} className={rowClassName?.(row)}>
                  {columns.map((col) => (
                    <td key={col.key} className={col.className}>
                      {cell(col, row)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <ul className="data-cards d-md-none list-unstyled mb-0" aria-label={caption}>
        {rows.map((row) => (
          <li key={row[rowKey]} className={`data-card ${rowClassName?.(row) ?? ''}`}>
            {cardTitle && <div className="mb-2">{cardTitle(row)}</div>}
            {columns
              .filter((c) => !c.hideOnCard)
              .map((col) => (
                <div key={col.key} className="dc-row">
                  <span className="dc-label">{col.header}</span>
                  <span className="dc-value">{cell(col, row)}</span>
                </div>
              ))}
          </li>
        ))}
      </ul>
    </>
  );
}
