/** Two-column shell for the login and registration screens. */
export default function AuthLayout({ children }) {
  return (
    <div className="auth-shell">
      <aside className="auth-aside">
        <div className="d-flex align-items-center gap-2">
          <img src="/favicon.svg" width="36" height="36" alt="" />
          <span className="fw-bold text-white">Scam-Report Triage Desk</span>
        </div>
        <div>
          <h1>Report a scam. See what happens next.</h1>
          <p className="lead">
            Tell us how you were contacted and which numbers, accounts or websites the scammer used. Case officers connect
            your report with others about the same scammer and record every step they take.
          </p>
          <ol>
            <li>File a report with the scammer&apos;s phone numbers, accounts and links.</li>
            <li>An officer reviews it and checks it against earlier reports.</li>
            <li>Follow progress on your report&apos;s timeline.</li>
          </ol>
        </div>
        <p className="small mb-0" style={{ color: '#9fb0c4' }}>
          Academic simulation for CS-301L. No real bank, police or telecom system is contacted.
        </p>
      </aside>
      <main className="auth-main" id="main">
        <div className="auth-card">{children}</div>
      </main>
    </div>
  );
}
