import { Link } from 'react-router-dom';

export default function PageHeader({ title, subtitle, back, children }) {
  return (
    <header className="page-header">
      <div className="min-w-0">
        {back && (
          <Link to={back.to} className="small d-inline-flex align-items-center gap-1 mb-2 text-decoration-none">
            <i className="bi bi-chevron-left" aria-hidden="true" />
            {back.label}
          </Link>
        )}
        <h1 className="mb-0">{title}</h1>
        {subtitle && <p className="page-sub">{subtitle}</p>}
      </div>
      {children && <div className="d-flex flex-wrap gap-2">{children}</div>}
    </header>
  );
}
