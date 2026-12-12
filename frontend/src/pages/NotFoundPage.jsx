import { Link } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';

export default function NotFoundPage() {
  const { isAuthenticated } = useAuth();
  return (
    <main id="main" className="container py-5">
      <div className="panel mx-auto" style={{ maxWidth: '34rem' }}>
        <div className="panel-body text-center py-5">
          <p className="display-5 fw-bold mb-0" style={{ color: 'var(--srtd-ink)' }}>404</p>
          <h1 className="h4">This page does not exist</h1>
          <p className="text-muted-strong">Check the address, or go back to where you started.</p>
          <Link to={isAuthenticated ? '/dashboard' : '/login'} className="btn btn-primary">
            {isAuthenticated ? 'Go to your dashboard' : 'Go to log in'}
          </Link>
        </div>
      </div>
    </main>
  );
}
