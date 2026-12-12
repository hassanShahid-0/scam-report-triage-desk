/** Search box + filter controls + reset, laid out on the Bootstrap grid. */
export default function SearchFilterBar({ search, onSearch, placeholder = 'Search', children, onReset, label = 'Search' }) {
  return (
    <form className="panel mb-3" role="search" onSubmit={(e) => e.preventDefault()}>
      <div className="panel-body">
        <div className="row g-2 align-items-end">
          <div className="col-12 col-lg-4">
            <label htmlFor="list-search" className="form-label small fw-semibold mb-1">{label}</label>
            <div className="input-group">
              <span className="input-group-text bg-white"><i className="bi bi-search" aria-hidden="true" /></span>
              <input id="list-search" type="search" className="form-control" value={search} placeholder={placeholder} onChange={(e) => onSearch(e.target.value)} />
            </div>
          </div>
          {children}
          {onReset && (
            <div className="col-12 col-sm-auto ms-auto">
              <button type="button" className="btn btn-outline-secondary w-100" onClick={onReset}>
                Clear filters
              </button>
            </div>
          )}
        </div>
      </div>
    </form>
  );
}
