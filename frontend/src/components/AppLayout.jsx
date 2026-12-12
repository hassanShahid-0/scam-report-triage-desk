import { Outlet } from 'react-router-dom';
import Navbar from './Navbar';

/** Shared shell for every logged-in screen. */
export default function AppLayout() {
  return (
    <>
      <a href="#main" className="skip-link">Skip to main content</a>
      <Navbar />
      <main id="main" className="container-xl py-4" tabIndex={-1}>
        <Outlet />
      </main>
      <footer className="app-footer">
        <div className="container-xl py-3 d-flex flex-wrap justify-content-between gap-2">
          <span>Scam-Report Triage Desk — CS-301L academic project.</span>
          <span>Simulation only: no bank, police or telecom system is contacted. Demo data is synthetic.</span>
        </div>
      </footer>
    </>
  );
}
