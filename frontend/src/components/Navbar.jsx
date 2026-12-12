import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';

/** Role-aware, collapsible top navigation. */
export default function Navbar() {
  const { user, isOfficer, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => setOpen(false), [location.pathname]);

  const links = [
    { to: '/dashboard', label: 'Dashboard', icon: 'speedometer2' },
    { to: '/reports', label: isOfficer ? 'Reports' : 'My reports', icon: 'file-earmark-text', end: true },
    ...(!isOfficer ? [{ to: '/reports/new', label: 'Report a scam', icon: 'plus-square' }] : []),
    ...(isOfficer
      ? [
          { to: '/cases', label: 'Cases', icon: 'folder2' },
          { to: '/scam-types', label: 'Scam types', icon: 'tags' },
          { to: '/audit-log', label: 'Activity log', icon: 'journal-text' },
        ]
      : []),
  ];

  const onLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  return (
    <nav className="navbar navbar-expand-xl navbar-dark srtd-navbar sticky-top" aria-label="Main">
      <div className="container-xl">
        <Link className="navbar-brand" to="/dashboard">
          <img src="/favicon.svg" width="30" height="30" alt="" />
          <span>
            SRTD <span className="brand-sub d-none d-sm-inline d-xl-none d-xxl-inline">Scam-Report Triage Desk</span>
          </span>
        </Link>
        <button
          className="navbar-toggler"
          type="button"
          aria-controls="main-nav"
          aria-expanded={open}
          aria-label="Toggle navigation"
          onClick={() => setOpen((o) => !o)}
        >
          <span className="navbar-toggler-icon" />
        </button>
        <div className={`collapse navbar-collapse ${open ? 'show' : ''}`} id="main-nav">
          <ul className="navbar-nav me-auto gap-xl-1 mt-2 mt-xl-0">
            {links.map((l) => (
              <li className="nav-item" key={l.to}>
                <NavLink className="nav-link d-flex align-items-center gap-2" to={l.to} end={l.end}>
                  <i className={`bi bi-${l.icon}`} aria-hidden="true" />
                  {l.label}
                </NavLink>
              </li>
            ))}
          </ul>
          <div className="d-flex flex-wrap align-items-center gap-2 py-2 py-xl-0">
            <NavLink to="/profile" className="nav-link user-chip d-flex align-items-center gap-2">
              <i className="bi bi-person-circle" aria-hidden="true" />
              <span className="text-truncate" style={{ maxWidth: '12rem' }}>{user?.fullName}</span>
              <span className={`badge ${isOfficer ? 'bg-warning text-dark' : 'bg-light text-dark'}`}>
                {isOfficer ? 'Case officer' : 'Reporter'}
              </span>
            </NavLink>
            <button type="button" className="btn btn-sm btn-outline-light" onClick={onLogout}>
              <i className="bi bi-box-arrow-right me-1" aria-hidden="true" />
              Log out
            </button>
          </div>
        </div>
      </div>
    </nav>
  );
}
